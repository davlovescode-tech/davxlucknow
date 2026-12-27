# FlyDav Lucknow

A flight simulator over Lucknow that runs in the browser. Built with Three.js, with no build step.

**Made by Daviccino**, [@chocosdealer on Instagram](https://instagram.com/chocosdealer)

## Play

Open the site, pick a start and press **Start flight**. You can install it from your browser menu to play full screen like an app.

## What is in the game

- **Free flight:** start in the air over Gomti Nagar, on runway 27, cold and dark at the stand, or on final approach. Choose the time of day and the weather, or use Lucknow's live conditions.
- **Missions:** five graded flights, from a heritage ring tour to a monsoon landing.
- **Hangar:** five aircraft and four FlyDav liveries.
- **Logbook:** flight hours, landings, best touchdown, pilot rank and achievements.
- **My house:** type an address and fly there.
- **Map:** satellite view of the city with streets and landmarks. Tap to jump to a spot.
- **Photo mode:** orbit the aircraft, pick a look and save a picture.
- **Also:** spoken radio calls, tilt steering on phones, graphics levels and instrument settings.

## Aircraft

| Aircraft | Type |
| --- | --- |
| Airbus A320neo | Single-aisle airliner |
| Airbus A380-800 | Double-deck superjumbo |
| Gulfstream G650 | Long-range business jet |
| Northrop B-2 Spirit | Flying-wing bomber |
| HAL Dhruv Mk-III | Light helicopter |

Liveries: Nawab, Chikankari, Gomti sunset and Neon night. They are FlyDav's own designs and are not affiliated with any airline.

## Controls

**Keyboard**

| Keys | Action |
| --- | --- |
| Arrow keys, or W and S | Pitch and roll |
| A and D | Rudder |
| Shift and Ctrl | Throttle up and down |
| F, Shift+F | Flaps down and up |
| G, Space, B | Gear, spoilers, brakes |
| R, Y, T | Reverse thrust, autopilot, autothrottle |
| V, C, 1 to 6 | Change view, cockpit, pick a view |
| M, O, I, H, N | Map, photo mode, ground services, my house, sound |
| P or Esc | Pause |

**Phone:** the left stick steers, the right lever is the throttle, and the buttons handle rudder, flaps, gear, spoilers, autopilot, brakes and reverse. Turn the phone sideways for the most room.

## The city

- **Satellite ground:** Esri World Imagery.
- **Buildings:** Google, Microsoft and OpenStreetMap footprints. Outlines are real; heights and facades are estimated.
- **Streets:** OpenStreetMap. The baked map loads at start. Six central tiles (`t_1_2`, `t_2_1`, `t_2_2`, `t_2_3`, `t_3_2`, `t_3_3`) are listed in `js/lko/man.json` but were never committed, so the player's browser downloads them from OpenStreetMap (Overpass) on first visit and caches them. To ship them with the site instead, add those files to `js/lko/`.
- **Landmarks:** Bara Imambara, Rumi Darwaza, the Clock Tower, the Gomti and its bridges, Janeshwar Mishra Park, Ekana stadium and the airport are modelled by hand.

## Before promoting the site

- Esri expects public apps to use an API key from a free ArcGIS developer account and to follow its terms.
- Open-Meteo's free weather service is for non-commercial use.

## Data and credits

- Streets and address search: © OpenStreetMap contributors, [Open Database License](https://osm.org/copyright). Missing areas come from the Overpass API and address search from Nominatim.
- Satellite imagery: © Esri, Maxar, Earthstar Geographics.
- Buildings: combined by [VIDA](https://source.coop/vida/google-microsoft-osm-open-buildings) (ODbL).
- Weather: [Open-Meteo](https://open-meteo.com) (CC BY 4.0).
- Fonts: Rozha One and Barlow, SIL Open Font License (`fonts/LICENSE.txt`).
