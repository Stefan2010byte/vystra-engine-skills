---
name: vystra-perf-profiler
description: >-
  Real-time 60-FPS performance, draw-call, triangle-budget, VRAM-texture & lighting profiler for Vystra Engine.
  Connects to the running Vystra Engine (127.0.0.1:47890-47910), measures actual FPS, WebGL draw calls,
  triangle count, GPU geometry/texture memory, shadow-casting lights, and Scatter/InstancedMesh usage,
  returning a 0-100 Performance Score with concrete optimization recommendations.
---

# Vystra Performance Profiler — 60-FPS & Build Audit

Run this skill before exporting or publishing any Vystra game (or whenever the scene feels sluggish) to catch draw-call explosions, oversized un-instanced meshes, too many shadow-casting lights, or missing culling.

## When to Use This Skill

- Before building/exporting a game for release on Vystra Store.
- Whenever FPS drops below 50–60 FPS or GPU load spikes.
- After importing heavy Unreal/Poly Haven/Blender 3D assets or scattering large foliage fields.

## Commands

1. **Run Full Live Performance Audit (FPS, Draw Calls, Triangles, Lights, Textures, Score):**
   ```powershell
   node "<SKILLS_DIR>\vystra-perf-profiler\scripts\profile_perf.mjs"
   ```
   Optional flags:
   - `--port <47890>`: force a specific bridge port.
   - `--optimize`: automatically applies safe quick-wins (enables frustum culling on scatter layers, trims redundant shadow maps on distant point lights, runs `calibrateRealism()`).

## Target Performance Budgets (60 FPS Desktop)

| Metric | Green (Target) | Warning | Critical |
| :--- | :--- | :--- | :--- |
| **Measured FPS** | `>= 55 FPS` | `35–54 FPS` | `< 35 FPS` |
| **Draw Calls** | `<= 180` | `181–350` | `> 350` |
| **Rendered Triangles** | `<= 800k` | `800k–1.8M` | `> 1.8M` |
| **Shadow-Casting Lights** | `<= 2` | `3` | `>= 4` |
| **Loaded GPU Textures** | `<= 80` | `81–150` | `> 150` |
