---
name: vystra-video-trailer
description: >-
  AI Cinematic Video & Game Trailer production skill for Vystra Engine.
  Drives smooth 3D camera rails (Dolly, Crane, Orbit, Reveal, Tracking) inside the running Vystra Engine,
  records real 3D frames, mixes uncompressed .wav/.mp3 soundtracks & SFX via FFmpeg into a 1080p/720p H.264 .mp4 trailer
  with optional cinema letterbox bars & fade transitions, and generates a 6-frame contact sheet for visual QA.
---

# Vystra Video & AI Trailer Studio

This skill lets any AI agent direct, shoot, edit, and visually verify **real 3D cinematic game trailers (`.mp4`)** directly from a live scene inside **Vystra Engine** — with smooth camera rails, mood/lighting cues, and real `.wav` music mixing via FFmpeg.

## When to Use This Skill

- Whenever the user asks for a **game trailer, teaser, showcase video, flythrough, or promo clip** from a Vystra Engine project.
- Whenever you want to record a smooth cinematic camera sequence of a 3D map, lobby, character, or VFX scene with background music.

## Trailer Production Workflow

1. **Design a Storyboard JSON** (e.g., `trailer_storyboard.json`):
   Define 3–8 cinematic shots (2–4 seconds each) with smooth `fromPos → toPos` and `fromLookAt → toLookAt` camera rails:
   ```json
   {
     "title": "THE NIGHT",
     "fps": 24,
     "letterbox": true,
     "audio": "<USER_HOME>\\OneDrive\\Documents\\VYSTRA ENGINE\\projects\\Thenight_Lobby\\audio\\Night_Explorer.wav",
     "audioStartSec": 6,
     "shots": [
       {
         "name": "Hero Reveal",
         "durationSec": 3.0,
         "fromPos": [-2.2, 1.4, 4.2],
         "toPos": [0.2, 1.5, 3.4],
         "fromLookAt": [0, 1.1, 0],
         "toLookAt": [0, 1.25, 0]
       },
       {
         "name": "Campfire Crane",
         "durationSec": 2.5,
         "fromPos": [2.8, 0.9, 3.0],
         "toPos": [3.4, 2.4, 4.6],
         "fromLookAt": [0.4, 0.8, 0.2],
         "toLookAt": [0, 1.1, 0]
       }
     ]
   }
   ```
   Optional per-shot fields:
   - `mood`: `"overgrown-tunnel" | "moody-daylight" | "rainy-night"` (calls `vystra.applyMoodPreset` before the shot)
   - `evalBefore`: JS snippet executed in the scene right before the shot starts (e.g. trigger character sprint/walk animation!)

2. **Shoot & Encode the Trailer (`.mp4`)**:
   ```powershell
   node "<SKILLS_DIR>\vystra-video-trailer\scripts\record_trailer.mjs" --storyboard "<path-to-storyboard.json>" --out "<output-dir>"
   ```
   *(If `--storyboard` is omitted, it automatically shoots a 3-shot cinematic showcase of the currently loaded Vystra scene!)*
   Useful flags:
   - `--audio "<path.wav|mp3>"`: override/add soundtrack (prefer uncompressed `.wav` when available!).
   - `--fps <24|30>`: frame rate (default `20` for fast previews, `24` or `30` for final trailers).
   - `--letterbox`: adds 2.39:1 cinematic widescreen bars.
   - `--port <47890>`: force a specific Vystra Engine bridge port.

3. **Visually Inspect the Trailer Before Delivery (Mandatory QA!)**:
   The script prints JSON containing `files.video` (`trailer.mp4`) and `files.contactSheet` (`trailer_contact_sheet.jpg`).
   **ALWAYS call `read_file` on `trailer_contact_sheet.jpg`** (or `trailer.mp4` directly) to inspect all 6 storyboard keyframes for black frames, clipping, bad framing, or Dev-Spawner leftovers before handing the trailer to the user!
