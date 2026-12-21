# FLY X DAV · Lucknow Flight Simulator

A high-quality 3D browser flight simulator over **Lucknow, India** — built with Three.js, no build tools, no assets: everything is procedural.

**Crafted by Daviccino · Instagram [@chocosdealer](https://instagram.com/chocosdealer)**

## Play

Open the site (deployed on Vercel) — pick an aircraft and press **START ENGINE**.

## Aircraft

| Aircraft | Style | Top speed |
| --- | --- | --- |
| Airbus A380 | Indian livery (red/orange stripes) | ~900 km/h |
| Airbus A320 | Indian livery | ~800 km/h |
| Private Jet | Nawab-style luxury | ~730 km/h |
| B-2 Spirit | Stealth wing with IAF roundels | ~860 km/h |
| Helicopter | Full collective + rotor physics | ~220 km/h |

## The world

- Bara Imambara (big dome + arched facade + minarets), Asafi Masjid
- Rumi Darwaza gateway, Husainabad Clock Tower
- Gomti river with bridges, Janeshwar Mishra Park
- Hazratganj + Gomti Nagar skylines, old city
- Ekana-style cricket stadium, TV tower
- LKO airport (Chaudhary Charan Singh Intl) — try landing on the runway!

## Find My House

Press **F** (or the FIND HOUSE button) and type any Lucknow address — a street, colony or landmark ("Ratan Khand, Lucknow"), or paste coordinates like `26.8500, 81.0080`. The sim geocodes the address, drops a glowing beacon on the exact spot, teleports you into a low pass over it, and streams in the **real OSM buildings and streets** of that neighbourhood (baked city tiles around the aircraft, live Overpass data filling the gaps). Procedural filler buildings hide themselves wherever real map data loads.

## Controls

**Keyboard / PC:** W/S pitch · A/D roll · Q/E yaw · Shift/Ctrl throttle · C camera · R reset · M sound · P pause · F find house

**Mobile / touch:** left joystick (pitch + roll) · right throttle slider · yaw buttons · CAM button · FIND button

## Landing

Touch down on the LKO runway (heading east–west, south-east of downtown): keep speed under ~340 km/h and sink gently. Land anywhere flat, or crash spectacularly.

## Tech

- Three.js r160 (ES module via CDN), 100% procedural geometry
- Canvas-generated city texture, instanced buildings
- Real-city tiles: OSM data baked per ~7×5.5 km tile, shipped gzip-compressed as base64 text (`js/lko/*.json.b64`) and decompressed in-browser via `DecompressionStream` — no build step, streams on demand
- Arcade-realistic flight model: coordinated turns, stall sink, takeoff/landing
- Works on laptop, phone and PC browsers

## Data & credits

- Buildings & streets in the Find-My-House tiles: © **OpenStreetMap contributors**, licensed under the **Open Database License (ODbL)** — [osm.org/copyright](https://osm.org/copyright)
- Address search: Nominatim (OpenStreetMap); live gap-filling: Overpass API
