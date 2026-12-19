# FLY DAV — Lucknow 3D Flight Simulator

Fly over **Lucknow, the City of Nawabs**, right in your browser — no install, no build step.
Bara Imambara, Rumi Darwaza, the Husainabad Clock Tower, Chhota Imambara, Jama Masjid, La Martiniere,
Ambedkar Memorial Park, Sikandar Bagh, the Gomti river and Lucknow Airport (LKO) — all rendered in real-time 3D.

**Made by Daviccino · Instagram [@chocosdealer](https://www.instagram.com/chocosdealer)**

---

## The hangar — five flyable aircraft

| Aircraft | Livery | Character |
| --- | --- | --- |
| Airbus A380 | Air India One (red / orange, golden chakra tail) | The double-deck giant, smooth and heavy |
| Airbus A320 | Air India classic | Dependable workhorse of Indian skies |
| Private Jet | DAV Jet, navy & gold | Low, slow and luxurious sightseeing |
| Helicopter | DAV Air orange & white | Hover anywhere, spinning rotors, collective climb |
| B-2 Spirit | Stealth grey, DAV marking | Silent bat-wing bomber |

## Controls — PC / laptop

| Action | Keys |
| --- | --- |
| Climb / dive | `W` / `S` or `Up` / `Down` arrows, or drag the mouse |
| Roll | `A` / `D` or `Left` / `Right` arrows, or drag the mouse |
| Yaw (turn) | `Q` / `E` |
| Throttle | `Shift` (up) · `Ctrl` (down) |
| Camera (chase / close / cine) | `C` |
| Sound on / off | `M` |
| Menu | `Esc` |

## Controls — phone / tablet

- **Left virtual joystick** — steer (up = climb / forward, left-right = roll)
- **Right slider** — throttle (helicopter: up = climb, down = descend)
- **YAW L / YAW R buttons** — turn
- Touch UI appears automatically on touch devices

## Watch out

- Buildings are solid — pulling up is cheaper than respawning.
- The Gomti river is wet. Stay above 7 m or you will ditch.
- Too slow and you stall; too high (3,200 m) and the air gets thin.
- Fly beyond the map edge and the aircraft gently turns itself back.

## Run it

**Option A — GitHub Pages (recommended):**
Settings → Pages → Source: *Deploy from a branch* → Branch: `main` / root → Save.
Your simulator will be live at `https://davlovescode-tech.github.io/davxlucknow/`.

**Option B — locally:**
```bash
cd davxlucknow
python3 -m http.server 8000
# open http://localhost:8000
```
(Opening `index.html` directly also works; the only external dependency is the Three.js CDN.)

## Tech notes

- Three.js r128 via CDN — everything else is procedural.
- Aircraft are built from primitives with canvas-painted liveries (gradient tails, golden chakra wheel, window lines, "AIR INDIA" / "DAV" titles).
- City uses instanced meshes for performance (~800 buildings, ~700 trees) on one draw call each.
- Arcade flight model tuned per aircraft; separate hover physics for the helicopter.
- Tiny WebAudio synth engine hum, pitch follows throttle (and choppy LFO for the helicopter).

---

*FLY DAV · a Daviccino production · instagram @chocosdealer*
