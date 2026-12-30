// FlyDav Lucknow - the global leaderboard (a Vercel function).
// Scores live in an Upstash Redis store connected to the Vercel project. Until one is connected,
// every request answers "off" and the game says the board is not switched on yet.
//
// Keys:  fd:pilot:<id>      one pilot's name and scores
//        fd:name:<name>     who owns a name
//        fd:board:time      pilots ordered by seconds in the air
//        fd:board:missions  pilots ordered by missions passed, then grades, then who got there first
//        fd:banned          a set of pilot ids that are kept off the board
//
// To remove a pilot in the Upstash data browser: read their id from fd:name:<their name in small
// letters without spaces>, delete fd:pilot:<id>, and add the id to the set fd:banned.

const STORE = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const TOP = 50;
const MISSIONS = 5; // how many the departures board has
const FIRST_HOURS = 10; // the most a new pilot can bring with them
const PER_MINUTE = 240; // requests from one address; many phones share one in India

const BOARDS = { time: 'fd:board:time', missions: 'fd:board:missions' };

async function redis(...commands) {
  const r = await fetch(`${STORE}/pipeline`, {
    method: 'POST', headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error(`store answered ${r.status}`);
  const out = await r.json();
  const bad = out.find(x => x.error);
  if (bad) throw new Error(bad.error);
  return out.map(x => x.result);
}
// a hash comes back as [field, value, field, value, ...]
const object = v => (Array.isArray(v) ? Object.fromEntries(v.flatMap((x, i) => (i % 2 ? [] : [[x, v[i + 1]]]))) : { ...v });

const validId = id => typeof id === 'string' && /^[a-f0-9-]{32,40}$/.test(id);
const WORDS = /(fuck|cunt|nigg|chutiy|chutia|bhosd|madarch|behench|bhench|porn|hitler)/; // anywhere in the name
const WHOLE = /(^|[^a-z])(shit|sex|rape|rapist|lund|fag|nazi|dick|bitch|gaand|randi|harami|asshole)($|[^a-z])/;
function cleanName(raw) {
  const name = String(raw ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
  const length = [...name].length;
  if (length < 2 || length > 16) return null;
  if (!/^[\p{L}\p{M}\p{N} _.-]+$/u.test(name) || !/[\p{L}\p{N}]/u.test(name)) return null;
  const low = name.toLowerCase();
  if (WORDS.test(low.replace(/[\s_.-]+/g, '')) || WHOLE.test(low)) return null;
  return name;
}
// "Sky King", "sky_king" and "SKYKING" are one name, so nobody can pose as somebody else
const nameKey = name => name.toLowerCase().replace(/[\s_.-]+/g, '');
const whole = (v, max) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));

const row = (p, rank, you) => ({ rank, name: p.name, air: +p.air || 0, done: +p.done || 0, pts: +p.pts || 0, xp: +p.xp || 0, you });

// the top of a board, kept for half a minute: the free store plan counts every command
async function top(by) {
  const key = BOARDS[by];
  const [saved] = await redis(['GET', `fd:top:${by}`]);
  if (saved) return JSON.parse(saved);
  const [ids, total] = await redis(['ZRANGE', key, 0, TOP - 1, 'REV'], ['ZCARD', key]);
  const hashes = ids.length ? (await redis(...ids.map(i => ['HGETALL', `fd:pilot:${i}`]))).map(object) : [];
  const pilots = [], gone = [];
  ids.forEach((id, i) => {
    if (hashes[i].name) pilots.push({ ...hashes[i], id });
    else if (!Object.keys(hashes[i]).length) gone.push(id); // deleted by hand: drop it from the boards too
  });
  if (gone.length) await redis(...gone.flatMap(id => [['ZREM', BOARDS.time, id], ['ZREM', BOARDS.missions, id]]));
  const list = { total: total - gone.length, pilots };
  await redis(['SET', `fd:top:${by}`, JSON.stringify(list), 'EX', 30]);
  return list;
}

async function read(by, id) {
  const { total, pilots } = await top(by);
  const rows = pilots.map((p, i) => row(p, i + 1, p.id === id)); // ids stay here
  let you = rows.find(r => r.you) || null;
  if (!you && id) {
    const [rank, flat] = await redis(['ZREVRANK', BOARDS[by], id], ['HGETALL', `fd:pilot:${id}`]);
    const p = object(flat);
    if (rank !== null && p.name) you = row(p, rank + 1, true);
  }
  return { ok: true, by, total, rows, you };
}

async function write(body) {
  const id = body?.id, name = cleanName(body?.name);
  if (!validId(id)) return [400, { ok: false, error: 'id' }];
  if (!name) return [400, { ok: false, error: 'name' }];
  const nk = nameKey(name), me = `fd:pilot:${id}`;
  const [banned] = await redis(['SISMEMBER', 'fd:banned', id]);
  if (banned) return [403, { ok: false, error: 'banned' }];
  const [, owner, flat] = await redis(['SET', `fd:name:${nk}`, id, 'NX'], ['GET', `fd:name:${nk}`], ['HGETALL', me]);
  if (owner !== id) return [409, { ok: false, error: 'taken' }];

  const was = object(flat), now = Date.now();
  // time in the air can only grow as fast as the clock does
  const before = +was.air || 0;
  const most = was.at ? before + (now - +was.at) / 1000 + 120 : FIRST_HOURS * 3600;
  const air = Math.max(before, whole(body.air, Math.floor(most)));
  const done = Math.max(+was.done || 0, whole(body.done, MISSIONS));
  const pts = Math.max(+was.pts || 0, Math.max(done, whole(body.pts, done * 5)));
  const xp = whole(body.xp, 200000);

  const commands = [['HSET', me, 'name', name, 'key', nk, 'air', air, 'done', done, 'pts', pts, 'xp', xp, 'at', now]];
  if (was.key && was.key !== nk) commands.push(['DEL', `fd:name:${was.key}`]); // free the old name
  if (air >= 60) commands.push(['ZADD', BOARDS.time, air, id]);
  const better = done > 0 && (done > (+was.done || 0) || pts > (+was.pts || 0));
  if (better) commands.push(['ZADD', BOARDS.missions, done * 1e12 + pts * 1e10 + (1e10 - Math.floor(now / 1000)), id]);
  // someone new or newly placed should not have to wait to see themselves
  if (was.name !== name || better || (before < 60 && air >= 60)) commands.push(['DEL', 'fd:top:time', 'fd:top:missions']);
  await redis(...commands);
  const [t, m] = await redis(['ZREVRANK', BOARDS.time, id], ['ZREVRANK', BOARDS.missions, id]);
  return [200, { ok: true, name, air, done, pts, rank: { time: t === null ? null : t + 1, missions: m === null ? null : m + 1 } }];
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ ok: false, error: 'method' });
  if (!STORE || !TOKEN) return res.status(200).json({ ok: false, error: 'off' }); // a setting, not a fault
  try {
    const from = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
    const [, hits] = await redis(['SET', `fd:rate:${from}`, 0, 'EX', 60, 'NX'], ['INCR', `fd:rate:${from}`]);
    if (hits > PER_MINUTE) return res.status(429).json({ ok: false, error: 'busy' });

    if (req.method === 'GET') {
      const by = req.query.by === 'missions' ? 'missions' : 'time';
      const id = req.headers['x-pilot']; // a header, so ids stay out of address logs
      return res.status(200).json(await read(by, validId(id) ? id : null));
    }
    let body = null;
    try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch (e) { /* not JSON */ }
    const [status, out] = await write(body);
    return res.status(status).json(out);
  } catch (e) {
    console.error('leaderboard:', e.message);
    return res.status(502).json({ ok: false, error: 'store' });
  }
};
