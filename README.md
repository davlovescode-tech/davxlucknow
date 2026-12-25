# FLY X DAV · Lucknow Flight Simulator

A high-quality 3D browser flight simulator over **Lucknow, India** — built with Three.js, no build tools, no assets: everything is procedural.

**Crafted by Daviccino · Instagram [@chocosdealer](https://instagram.com/chocosdealer)**

## Play

Open the site (deployed on Vercel), pick an aircraft and press **START FLIGHT**.

- **Start state:** *In flight* (default) puts you over Gomti Nagar at 2,500 ft. Cold & dark, lined up and ILS approach are still there.
- **Sky:** *Bright day* (default) is a fixed late-afternoon sky. *Live Lucknow* follows the city's real time and weather.
- **On screen:** compass top-left; speed, engines, fuel and angle of attack bottom-left; flaps, gear, altitude and vertical speed bottom-right; nearby landmarks are labelled with their distance.

## Aircraft

| Aircraft | Style | Top speed |
| --- | --- | --- |
| Airbus A380 | Indian livery (red/orange stripes) | ~900 km/h |
| Airbus A320neo | FLYX blue-and-white house livery | ~800 km/h |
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

The whole baked map loads at start. Six central tiles (`t_1_2`, `t_2_1`, `t_2_2`, `t_2_3`, `t_3_2`, `t_3_3`) are listed in `js/lko/man.json` but were never committed, so the player's browser downloads them from OpenStreetMap (Overpass) on first visit and caches them. To ship them with the site instead, add those files to `js/lko/`.

## Live layers

- **Satellite ground:** Esri World Imagery (© Esri, Maxar, Earthstar Geographics). Esri expects public apps to use an API key from a free ArcGIS developer account and to follow its terms; do that before promoting the site.
- **Buildings:** Google, Microsoft and OpenStreetMap footprints combined by [VIDA](https://source.coop/vida/google-microsoft-osm-open-buildings) (ODbL). Outlines are real; heights and facades are estimated.
- **Weather and time:** current Lucknow weather from [Open-Meteo](https://open-meteo.com) (CC BY 4.0; free tier is non-commercial), sun position from the clock.

## Find My House

Press the **HOUSE** button (or FIND MY HOUSE in the menu) and type any Lucknow address — a street, colony or landmark ("Ratan Khand, Lucknow"), or paste coordinates like `26.8500, 81.0080`. The sim geocodes the address, drops a glowing beacon on the exact spot, teleports you into a low pass over it, and streams in the **real OSM buildings and streets** of that neighbourhood (baked city tiles around the aircraft, live Overpass data filling the gaps). Procedural filler buildings hide themselves wherever real map data loads.

## Controls

**Keyboard / PC:** W/S pitch · A/D yaw · Shift/Ctrl throttle · ↑/↓ also pitch · ←/→ roll · F flaps (Shift+F retract) · G gear · Space spoilers · B brake · R reverse thrust · Y autopilot · V or 1–5 camera · C cockpit · M map · P pause. Find My House is the HOUSE button

**Mobile / touch:** left joystick (pitch + roll) · right throttle slider · rudder buttons · FLAP, GEAR, BRK, SPL, CAM, MAP, SYS, AP, HOUSE and MENU along the top. Moving the throttle switches the autothrottle off.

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
