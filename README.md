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

## Controls

**Keyboard / PC:** W/S pitch · A/D roll · Q/E yaw · Shift/Ctrl throttle · C camera · R reset · M sound · P pause

**Mobile / touch:** left joystick (pitch + roll) · right throttle slider · yaw buttons · CAM button

## Landing

Touch down on the LKO runway (heading east–west, south-east of downtown): keep speed under ~340 km/h and sink gently. Land anywhere flat, or crash spectacularly.

## Tech

- Three.js r160 (ES module via CDN), 100% procedural geometry
- Canvas-generated city texture, instanced buildings
- Arcade-realistic flight model: coordinated turns, stall sink, takeoff/landing
- Works on laptop, phone and PC browsers
