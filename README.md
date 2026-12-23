# BACKROOMS: THE HUM

A first-person VHS survival horror game in two levels. You are a videographer with a shoulder camera, a flash unit and a hazmat suit. Find five tapes recorded by Mara Voss, play them on the vintage TV in the safe alcove, and the door to the next level opens.

**Play:** https://buffyai.github.io/backrooms-the-hum/

> Headphones recommended. Flashing lights, loud sounds and sudden scares.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrow keys | Move |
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

- 2D canvas raycaster at 640x360 (shown at 960x540) with procedural 128px textures, floor and ceiling casting, a flashlight cone, fog, water shimmer and a VHS overlay.
- **Blender-rendered sprites**: the Wire (lumpy sack head, rusted wire limbs), the VORTRAX vintage TV, the cassette tapes and the hazmat first-person viewmodel (camera with viewfinder screens, REC LED and flash reflector).
- **Voice acting** (Fish Audio): narrator intro, five Mara Voss tapes, and two ending lines.
- **All sound is synthesised** with WebAudio: lobby hum, pool ambience and drips, footsteps, TV static, stings, the flash, a blood-curdling death scream and an original ending score.
- Story, subtitles, ending sequence with run stats, pause and respawn.

## Run locally

The game needs to be served over HTTP (it loads PNG sprites and MP3 voices with `fetch`):

```
python -m http.server 8791 --bind 127.0.0.1 --directory backrooms
# open http://127.0.0.1:8791/index.html
```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page, styles, overlays |
| `story.js` | Levels, tapes, voice lines, subtitles |
| `art.js` | Procedural textures, OSD, TV screen drawing |
| `audio.js` | WebAudio synthesis, voices, scream, ending score |
| `engine.js` | Raycaster renderer, sprites, pathfinding |
| `game.js` | Game flow, TV, monster AI, input |
| `art/*.png` | Blender renders |
| `audio/voice/*.mp3` | Voice lines |

## Disclaimer

A fan-made tribute to the Backrooms internet lore. Not affiliated with any original creator.
