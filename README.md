# BACKROOMS: THE HUM

A first-person VHS survival horror game in real-time 3D, in two levels. You are a videographer with a shoulder camera, a flash unit and a hazmat suit. Find five tapes recorded by Mara Voss, play them on the vintage TV in the safe alcove, and the door to the next level opens.

**Play:** https://buffyai.github.io/backrooms-the-hum/

> Headphones recommended. Flashing lights, loud sounds and sudden scares.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Move and turn |
| Mouse | Look around (click the screen to lock the pointer) |
| `Shift` | Run (louder — the Wire hears you) |
| `E` | Take tape / use TV / try door |
| `F` / left click | Camera flash (costs 20% battery, recharges) |
| `Esc` / `P` | Pause |
| TV screen | Click a cassette to insert it; `Esc` / `E` to step back |

## How to survive

- **The Wire** roams both levels. It follows sight and sound. If it touches you, you die.
- A **flash** to its face freezes it for about 4 seconds — enough time to get away.
- The **TV alcove** is safe. The Wire will not come in.
- **Tapes** are always in the same places, so a second run is faster.
- Dying sends you back to the TV. Tapes you already played stay unlocked.

## Level 0 — The Lobby

Endless yellow wallpaper, damp carpet and humming fluorescent lights. Two tapes are hidden here: *01 Welcome to the Hum* and *02 The Way Down*. Play both on the TV to open the fire door to Level 2.

## Level 2 — The Poolrooms

White tile, warm shallow water and dripping ceilings. Three tapes wait here: *03 Drowned Halls*, *04 The Thing in the Static* and *05 Mara's Last Tape*. Play all three and the exit door ends the story.

## Features

- **Real-time 3D engine** (Three.js r160, bundled locally) with a first-person camera, free mouse look, a flashlight spot light, fog, point lights, an instanced wall and pillar mesh, a shimmering water floor and a separate viewmodel pass so the arms never clip into walls.
- **Blender-made GLB models** in `models/`:
  - `wire.glb` — the monster: lumpy sack head and rusted wire limbs on a 12-bone armature with four skeletal animations (`Idle`, `Walk`, `Stalk`, `Lunge`). It walks when roaming, hunches and reaches when chasing, freezes in the flash with a cold glow, and lunges at the camera when it catches you.
  - `viewmodel.glb` — hazmat sleeves, gloves, and the shoulder camera with lens rings, viewfinder screens, REC LED and ribbed silver flash reflector. It bobs when you walk, sways when you turn, kicks on the flash and on recoil.
  - `tv.glb` — the VORTRAX wooden TV with a live CRT screen, speaker slats, knobs and VHS slot, standing on a table in the alcove.
  - `tape.glb` — the cassette tapes, floating and turning on small crates.
- **3D set pieces**: the EXIT door slides open with a green light when the archive is complete, and the death scare is a 3D camera lunge, not a picture.
- **Voice acting** (Fish Audio): narrator intro, five Mara Voss tapes, and two ending lines.
- **All sound is synthesised** with WebAudio: lobby hum, pool ambience and drips, footsteps, TV static, stings, the flash, a blood-curdling death scream and an original ending score.
- Story, subtitles, 2D vintage TV interface, ending sequence with run stats, pause and respawn.

## Run locally

The game needs to be served over HTTP (it loads GLB models, textures and MP3 voices):

```
python -m http.server 8791 --bind 127.0.0.1 --directory backrooms
# open http://127.0.0.1:8791/index.html
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page, styles, WebGL + HUD canvases, overlays |
| `story.js` | Levels, tapes, voice lines, subtitles |
| `art.js` | Procedural textures, OSD, TV screen drawing |
| `audio.js` | WebAudio synthesis, voices, scream, ending score |
| `engine.js` | Level data, collision, line of sight, monster pathfinding |
| `world3d.js` | Three.js scene, GLB models, skeletal animation, viewmodel, jumpscare |
| `game.js` | Game flow, TV, monster AI, input |
| `models/*.glb` | Blender-made 3D models and animations |
| `vendor/` | Three.js r160, GLTFLoader, BufferGeometryUtils, SkeletonUtils |
| `art/*.png` | Earlier Blender renders (promo art) |
| `audio/voice/*.mp3` | Voice lines |

## Disclaimer

A fan-made tribute to the Backrooms internet lore. Not affiliated with any original creator.
