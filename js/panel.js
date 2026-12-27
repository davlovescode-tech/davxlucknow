// FlyDav Lucknow - the instruments painted on the cockpit panel
import { CFG, S, WAYPTS, clamp, wrap180, rad, KTS, FT, FPM } from './g.js';

function drawPFD(c, x0, y0, size) {
  const s = S.sys, cx = x0 + size / 2, cy = y0 + size / 2;
  const ppd = size / 110;
  c.save();
  // background
  c.fillStyle = '#0b0e12'; c.fillRect(x0, y0, size, size);
  // attitude
  c.save();
  c.beginPath(); c.arc(cx, cy, size * 0.42, 0, 7); c.clip();
  c.translate(cx, cy); c.rotate(rad(-S.roll)); c.translate(0, S.pitch * ppd);
  c.fillStyle = '#2e6fbd'; c.fillRect(-size, -size * 1.5, size * 2, size * 1.5);
  c.fillStyle = '#6d4a26'; c.fillRect(-size, 0, size * 2, size * 1.5);
  c.strokeStyle = '#f2f2f2'; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(-size * 0.7, 0); c.lineTo(size * 0.7, 0); c.stroke();
  c.lineWidth = 1.6; c.font = `${Math.round(size / 22)}px Arial`; c.fillStyle = '#eee'; c.textAlign = 'center';
  for (let p = -20; p <= 20; p += 5) {
    if (!p) continue;
    const y = -p * ppd, w = p % 10 === 0 ? size * 0.16 : size * 0.09;
    c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke();
    if (p % 10 === 0) { c.fillText(Math.abs(p), w + 12, y + 4); c.fillText(Math.abs(p), -w - 12, y + 4); }
  }
  c.restore();
  // fixed symbol
  c.strokeStyle = '#ffd23f'; c.lineWidth = 3;
  c.beginPath();
  c.moveTo(cx - size * 0.22, cy); c.lineTo(cx - size * 0.08, cy); c.lineTo(cx - size * 0.04, cy + size * 0.035);
  c.moveTo(cx + size * 0.22, cy); c.lineTo(cx + size * 0.08, cy); c.lineTo(cx + size * 0.04, cy + size * 0.035);
  c.stroke();
  c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(cx, cy, 2.5, 0, 7); c.fill();
  // roll scale
  c.strokeStyle = '#dfe3e8'; c.lineWidth = 1.4;
  for (const a of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) {
    const r1 = size * 0.42, r2 = a % 30 === 0 ? size * 0.46 : size * 0.44;
    c.save(); c.translate(cx, cy); c.rotate(rad(a));
    c.beginPath(); c.moveTo(0, -r1); c.lineTo(0, -r2); c.stroke(); c.restore();
  }
  // FMA
  c.fillStyle = '#10141a'; c.fillRect(x0, y0, size, size * 0.09);
  c.font = `bold ${Math.round(size / 26)}px Arial`; c.textAlign = 'center';
  const n = S.nav;
  c.fillStyle = n.ap ? '#39e07a' : '#8a919b';
  c.fillText(n.ap ? (n.locMode ? 'APP' : 'NAV') : 'AP OFF', x0 + size * 0.18, y0 + size * 0.065);
  c.fillStyle = n.athr ? '#39e07a' : '#8a919b';
  c.fillText(n.athr ? 'SPEED' : 'THR MAN', x0 + size * 0.5, y0 + size * 0.065);
  c.fillStyle = n.appArmed ? '#f7d040' : '#8a919b';
  c.fillText(n.locMode ? 'LOC+GS' : n.appArmed ? 'APP ARM' : 'RWY 27', x0 + size * 0.82, y0 + size * 0.065);
  // speed tape
  c.fillStyle = '#10141a'; c.fillRect(x0, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.strokeStyle = '#2a323c'; c.strokeRect(x0, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.font = `${Math.round(size / 26)}px Arial`; c.textAlign = 'right'; c.fillStyle = '#cfd6de';
  const spd = S.v * KTS;
  for (let v = Math.floor((spd - 40) / 10) * 10; v <= spd + 40; v += 10) {
    if (v < 0) continue;
    const y = y0 + size * 0.485 - (v - spd) * size * 0.009;
    c.fillText(v, x0 + size * 0.15, y + 4);
    c.fillRect(x0 + size * 0.155, y - 1, 6, 2);
  }
  c.fillStyle = '#0d1117'; c.fillRect(x0, cy - size * 0.04, size * 0.2, size * 0.08);
  c.strokeStyle = '#ffd23f'; c.strokeRect(x0, cy - size * 0.04, size * 0.2, size * 0.08);
  c.fillStyle = '#ffd23f'; c.font = `bold ${Math.round(size / 22)}px Arial`; c.textAlign = 'right';
  c.fillText(Math.round(spd), x0 + size * 0.185, cy + size * 0.02);
  // alt tape
  const altF = S.p.y * FT;
  c.fillStyle = '#10141a'; c.fillRect(x0 + size * 0.83, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.strokeStyle = '#2a323c'; c.strokeRect(x0 + size * 0.83, y0 + size * 0.11, size * 0.17, size * 0.75);
  c.textAlign = 'left'; c.fillStyle = '#cfd6de'; c.font = `${Math.round(size / 26)}px Arial`;
  for (let a = Math.floor((altF - 400) / 100) * 100; a <= altF + 400; a += 100) {
    const y = y0 + size * 0.485 - (a - altF) * size * 0.0011;
    c.fillText(a / 100 * 100, x0 + size * 0.85, y + 4);
    c.fillRect(x0 + size * 0.835, y - 1, 6, 2);
  }
  c.fillStyle = '#0d1117'; c.fillRect(x0 + size * 0.8, cy - size * 0.04, size * 0.2, size * 0.08);
  c.strokeStyle = '#ffd23f'; c.strokeRect(x0 + size * 0.8, cy - size * 0.04, size * 0.2, size * 0.08);
  c.fillStyle = '#ffd23f'; c.font = `bold ${Math.round(size / 24)}px Arial`;
  c.fillText(Math.round(altF), x0 + size * 0.82, cy + size * 0.02);
  // VSI
  c.fillStyle = '#39e07a'; c.font = `${Math.round(size / 28)}px Arial`;
  c.fillText((S.vs * FPM > 0 ? '+' : '') + Math.round(S.vs * FPM / 10) * 10, x0 + size * 0.62, y0 + size * 0.14);
  // ILS diamonds
  if (S.nav.locMode || S.nav.appArmed) {
    c.fillStyle = '#f7418f';
    const dx = cx + S.nav.locDev * size * 0.38;
    c.save(); c.translate(dx, cy + size * 0.36); c.rotate(Math.PI / 4); c.fillRect(-5, -5, 10, 10); c.restore();
    const dy = cy - S.nav.gsDev * size * 0.36;
    c.save(); c.translate(cx + size * 0.36, dy); c.rotate(Math.PI / 4); c.fillRect(-5, -5, 10, 10); c.restore();
  }
  // heading strip
  c.fillStyle = '#10141a'; c.fillRect(x0 + size * 0.3, y0 + size * 0.87, size * 0.4, size * 0.11);
  c.textAlign = 'center'; c.fillStyle = '#cfd6de'; c.font = `${Math.round(size / 30)}px Arial`;
  for (let h = -40; h <= 40; h += 10) {
    const hd = (Math.round(S.hdg / 10) * 10 + h + 360) % 360;
    const off = wrap180(hd - S.hdg) * size * 0.0045;
    const px2 = cx + off;
    const lbl = hd === 0 ? 'N' : hd === 90 ? 'E' : hd === 180 ? 'S' : hd === 270 ? 'W' : String(Math.round(hd / 10)).padStart(2, '0');
    c.fillText(lbl, px2, y0 + size * 0.955);
    c.fillRect(px2 - 1, y0 + size * 0.88, 2, 5);
  }
  c.fillStyle = '#ffd23f'; c.font = `bold ${Math.round(size / 24)}px Arial`;
  c.fillText(Math.round(S.hdg) % 360, cx, y0 + size * 0.985);
  // stall flash
  if (S.stall && Math.sin(S.t * 12) > 0) {
    c.fillStyle = '#ff3b30'; c.font = `bold ${Math.round(size / 14)}px Arial`;
    c.fillText('STALL', cx, y0 + size * 0.3);
  }
  c.restore();
}

function drawND(c, x0, y0, size) {
  c.save();
  c.fillStyle = '#0b0e12'; c.fillRect(x0, y0, size, size);
  const cx = x0 + size / 2, cy = y0 + size / 2;
  const rangeM = 9000; // 9000 m half-range
  const ppm = size * 0.42 / rangeM;
  // compass ring
  c.strokeStyle = '#242c36'; c.lineWidth = 1;
  c.beginPath(); c.arc(cx, cy, size * 0.44, 0, 7); c.stroke();
  c.fillStyle = '#8a919b'; c.font = `${Math.round(size / 32)}px Arial`; c.textAlign = 'center';
  for (let a = 0; a < 360; a += 30) {
    const r = rad(a), px = cx + Math.sin(r) * size * 0.44, py = cy - Math.cos(r) * size * 0.44;
    c.fillText(String(a / 10).padStart(2, '0'), px, py + 3);
  }
  // route
  c.strokeStyle = '#39e0ff'; c.lineWidth = 2;
  c.beginPath();
  WAYPTS.forEach((w, i) => {
    const dx = cx + (w.x - S.p.x) * ppm, dy = cy + (w.z - S.p.z) * ppm;
    i ? c.lineTo(dx, dy) : c.moveTo(dx, dy);
  });
  c.stroke();
  // waypoints
  WAYPTS.forEach((w, i) => {
    const dx = cx + (w.x - S.p.x) * ppm, dy = cy + (w.z - S.p.z) * ppm;
    if (dx < x0 || dx > x0 + size || dy < y0 || dy > y0 + size) return;
    c.fillStyle = i === S.nav.wpt ? '#39e07a' : '#39e0ff';
    c.beginPath(); c.arc(dx, dy, 3, 0, 7); c.fill();
    c.fillStyle = '#cfd6de'; c.font = `${Math.round(size / 34)}px Arial`;
    c.fillText(w.n.split(' ')[0], dx, dy - 6);
  });
  // runway 27
  const rx = cx + (CFG.RWY.x1 - S.p.x) * ppm, rz = cy + (0 - S.p.z) * ppm;
  c.strokeStyle = '#f2f2f2'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(rx, rz); c.lineTo(rx - (CFG.RWY.x1 - CFG.RWY.x0) * ppm, rz); c.stroke();
  c.fillStyle = '#f2f2f2'; c.fillText('27', rx, rz - 6);
  // VOR
  const vx = cx + (CFG.VOR.x - S.p.x) * ppm, vz = cy + (CFG.VOR.z - S.p.z) * ppm;
  if (vx > x0 && vx < x0 + size && vz > y0 && vz < y0 + size) {
    c.fillStyle = '#c07bff'; c.beginPath();
    c.moveTo(vx, vz - 5); c.lineTo(vx + 4.5, vz + 3.5); c.lineTo(vx - 4.5, vz + 3.5); c.closePath(); c.fill();
    c.fillStyle = '#c07bff'; c.fillText(CFG.VOR.name, vx, vz - 8);
  }
  // aircraft symbol
  c.save(); c.translate(cx, cy); c.rotate(rad(S.hdg));
  c.strokeStyle = '#ffd23f'; c.fillStyle = '#ffd23f'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 8); c.lineTo(0, 4); c.lineTo(-5, 8); c.closePath();
  c.fill(); c.restore();
  // data block
  const w = WAYPTS[S.nav.wpt];
  c.textAlign = 'left'; c.fillStyle = '#39e07a'; c.font = `bold ${Math.round(size / 26)}px Arial`;
  if (w) c.fillText(`${w.n.split(' ')[0]}  ${S.nav.dist.toFixed(1)}NM`, x0 + 10, y0 + size - 30);
  c.fillStyle = '#8a919b'; c.font = `${Math.round(size / 32)}px Arial`;
  c.fillText(`GS ${Math.round(S.v * KTS)}kt  ${CFG.VOR.name} ${CFG.VOR.freq}`, x0 + 10, y0 + size - 12);
  c.restore();
}

// cockpit panel canvas (1024x512)
export function drawPanel(panel) {
  const c = panel.ctx, W2 = panel.canvas.width, H2 = panel.canvas.height;
  // static bezel
  c.fillStyle = '#101215'; c.fillRect(0, 0, W2, H2);
  c.fillStyle = '#1a1e24';
  const bez = (x, y, w, hh) => { c.fillRect(x - 6, y - 6, w + 12, hh + 12); c.fillStyle = '#0a0c0f'; c.fillRect(x, y, w, hh); c.fillStyle = '#1a1e24'; };
  const power = S.sys && (S.sys.power);
  if (!power) {
    bez(20, 60, 300, 300); bez(340, 60, 300, 300); bez(660, 40, 340, 420);
    c.fillStyle = '#15181c'; c.fillRect(0, 400, W2, 100);
    c.fillStyle = '#39424e'; c.font = 'bold 26px Arial'; c.textAlign = 'center';
    c.fillText('NO ELECTRICAL POWER', W2 / 2, 250);
    panel.tex.needsUpdate = true;
    return;
  }
  // PFD
  bez(20, 40, 320, 320);
  drawPFD(c, 22, 42, 316);
  // ND
  bez(360, 40, 320, 320);
  drawND(c, 362, 42, 316);
  // ECAM
  bez(700, 30, 304, 340);
  drawECAM(c, 704, 34, 296, 332);
  // annunciators row
  c.fillStyle = '#15181c'; c.fillRect(20, 386, W2 - 40, 106);
  const s = S.sys;
  const ann = [];
  if (s.bat.lvl < 20) ann.push(['BATT LOW', '#e04030']);
  if (s.apu.running) ann.push(['APU ON', '#39e07a']);
  if (s.chocks) ann.push(['CHOCKS', '#f7d040']);
  if (s.pbrk) ann.push(['PARK BRK', '#f7d040']);
  if (s.doors.some(d => d.open)) ann.push(['DOORS OPEN', '#e04030']);
  if (s.evacArmed) ann.push(['SLIDES ARMED', '#f7d040']);
  if (S.gnd.phase === 'atstand') ann.push(['ON STAND A2', '#39e0ff']);
  c.textAlign = 'left'; c.font = 'bold 22px monospace';
  ann.forEach((a, i) => { c.fillStyle = a[1]; c.fillText(a[0], 36 + (i % 4) * 250, 416 + Math.floor(i / 4) * 34); });
  c.fillStyle = '#5a6470'; c.font = '16px monospace';
  c.fillText('FLYDAV  CCS INTL (VILK)  RWY 09/27  ILS 27 ' + CFG.ILS27.freq + '  VOR ' + CFG.VOR.freq + '  QNH 1013', 36, 480);
  panel.tex.needsUpdate = true;
}

function drawECAM(c, x0, y0, w, h) {
  const s = S.sys;
  c.save();
  c.fillStyle = '#0b0e12'; c.fillRect(x0, y0, w, h);
  const nEng = S.spec.eng;
  c.textAlign = 'center';
  for (let i = 0; i < nEng; i++) {
    const ex = x0 + w * (i + 0.5) / nEng;
    // N1 arc
    const n1 = s.eng.n1[i];
    c.strokeStyle = '#242c36'; c.lineWidth = 10;
    c.beginPath(); c.arc(ex, y0 + 70, 34, Math.PI * 0.75, Math.PI * 2.25); c.stroke();
    c.strokeStyle = '#39e07a';
    c.beginPath(); c.arc(ex, y0 + 70, 34, Math.PI * 0.75, Math.PI * 0.75 + (Math.PI * 1.5) * n1 / 100); c.stroke();
    c.fillStyle = '#e6ebf0'; c.font = 'bold 20px Arial';
    c.fillText(Math.round(n1), ex, y0 + 76);
    c.fillStyle = '#8a919b'; c.font = '12px Arial';
    c.fillText('N1 ENG' + (i + 1), ex, y0 + 112);
    // EGT bar
    const egt = s.eng.egt[i];
    c.fillStyle = '#242c36'; c.fillRect(ex - 12, y0 + 124, 24, 60);
    const eh = clamp((egt - 20) / 760, 0, 1) * 60;
    c.fillStyle = egt > 700 ? '#e04030' : '#f7d040';
    c.fillRect(ex - 12, y0 + 184 - eh, 24, eh);
    c.fillStyle = '#8a919b'; c.font = '11px Arial';
    c.fillText('EGT ' + Math.round(egt), ex, y0 + 200);
    c.fillStyle = s.eng.running[i] ? '#39e07a' : '#5a6470';
    c.font = 'bold 13px Arial';
    c.fillText(s.eng.running[i] ? 'RUN' : 'OFF', ex, y0 + 218);
  }
  // left column: fuel/apu/bat
  c.textAlign = 'left'; c.font = '14px monospace';
  c.fillStyle = '#8a919b';
  c.fillText('FUEL ' + (s.fuel.kg / 1000).toFixed(2) + ' t', x0 + 14, y0 + 250);
  c.fillText('APU ' + (s.apu.running ? 'RUN ' + s.apu.rpm.toFixed(0) + '%' : s.apu.on ? 'START' : 'OFF'), x0 + 14, y0 + 272);
  c.fillText('BAT  ' + Math.round(s.bat.lvl) + '%  ' + (s.bat.v ? s.bat.v.toFixed(1) + 'V' : ''), x0 + 14, y0 + 294);
  c.fillText('GEAR ' + (S.spec.heli ? 'FIXED' : S.ctl.gear ? 'DOWN' : 'UP'), x0 + 14, y0 + 316);
  c.fillText('FLAP ' + S.ctl.flaps + '  SPLR ' + (S.ctl.spoiler ? 'OUT' : 'IN'), x0 + 14, y0 + 338 - 14);
  // right column: doors
  c.textAlign = 'right';
  const doorsOpen = s.doors.filter(d => d.open);
  c.fillStyle = doorsOpen.length ? '#e04030' : '#39e07a';
  c.fillText('DOORS ' + (doorsOpen.length ? 'OPEN' : 'CLOSED'), x0 + w - 14, y0 + 250);
  c.fillStyle = '#8a919b';
  c.fillText('PAX ' + Math.round(s.pax) + '/' + S.spec.pax, x0 + w - 14, y0 + 272);
  c.fillText('SLIDES ' + (s.evacArmed ? 'ARMED' : 'DISARM'), x0 + w - 14, y0 + 294);
  c.fillStyle = S.nav.ap ? '#39e07a' : '#5a6470';
  c.fillText(S.nav.ap ? (S.nav.locMode ? 'AP ILS' : 'AP NAV') : 'AP OFF', x0 + w - 14, y0 + 316);
  c.restore();
}
