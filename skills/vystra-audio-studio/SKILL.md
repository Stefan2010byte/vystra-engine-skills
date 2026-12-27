---
name: vystra-audio-studio
description: >-
  AI Audio & Sound-Design Studio skill for Vystra Engine using FFmpeg/FFprobe.
  Gives AI agents "ears": inspects .wav/.mp3/.ogg files for loudness, clipping, sample rate and silence,
  normalizes OST/SFX to EBU R128 broadcast standards (zero clipping), builds seamless crossfaded ambient loops
  (forest, campfire, rain, wind), and renders visual waveform PNGs for inspection via read_file.
---

# Vystra Audio Studio — Ears & Mastering for AI Game Dev

AI agents can inspect 3D models and 2D sprites visually, but are normally blind to audio clipping, dead silence, or harsh loop seams.
This skill uses **FFmpeg / FFprobe** to analyze, master, loop, and visualize `.wav`, `.mp3`, and `.ogg` game audio for **Vystra Engine**.

## When to Use This Skill

- Whenever adding or mastering **soundtracks (OST)** or **sound effects (SFX)** for a Vystra game.
- Whenever you need to check if an audio track clips (`max_volume >= 0 dB`) or is too quiet (`mean_volume < -28 dB`).
- Whenever you need a **seamless loop** (campfire, wind, rain, forest ambience) with zero audible seam.

## Commands

1. **Inspect Audio (Loudness, Clipping, Duration, Sample Rate):**
   ```powershell
   node "<SKILLS_DIR>\vystra-audio-studio\scripts\audio_studio.mjs" --inspect "<audio.wav>"
   ```

2. **Master / Normalize Audio (EBU R128, Zero Clipping, Uncompressed WAV):**
   - For music/OST (`-18 LUFS`):
     ```powershell
     node "<SKILLS_DIR>\vystra-audio-studio\scripts\audio_studio.mjs" --normalize "<in.wav>" --out "<out.wav>" --lufs -18
     ```
   - For SFX (`-14 LUFS`):
     ```powershell
     node "<SKILLS_DIR>\vystra-audio-studio\scripts\audio_studio.mjs" --normalize "<in.wav>" --out "<out.wav>" --lufs -14
     ```

3. **Create Seamless Crossfaded Loop (Ambience / Music):**
   ```powershell
   node "<SKILLS_DIR>\vystra-audio-studio\scripts\audio_studio.mjs" --loop "<in.wav>" --out "<loop.wav>" --crossfade 2.0
   ```

4. **Render Visual Waveform PNG (Inspect with `read_file`):**
   ```powershell
   node "<SKILLS_DIR>\vystra-audio-studio\scripts\audio_studio.mjs" --waveform "<audio.wav>" --out "<wave.png>"
   ```
   Always call `read_file` on `<wave.png>` to visually verify there are no flat-topped clipped peaks or huge unwanted silent gaps!
