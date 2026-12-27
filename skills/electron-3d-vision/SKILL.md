---
name: electron-3d-vision
description: >-
  Live Electron + Three.js 3D visual inspection and Vystra scale verification tool.
  Use whenever creating, editing, converting, or reviewing 3D models (.glb, .gltf, .obj, .stl)
  so the agent can visually inspect multi-angle renders (6-view contact sheet + isometric closeup)
  and verify exact real-world meter scale and ground alignment for Vystra AA Engine before finishing.
---

# Electron 3D Vision — Visual Feedback Loop for 3D Models

AI models often make geometry, proportion, pivot, or scale mistakes when generating 3D assets blind.
This skill gives you **eyes**: it opens a persistent, visible **Electron + Three.js Live Studio** window (so the user can also orbit and watch live) and renders a **6-angle contact sheet PNG**, a **Hero 3/4 Isometric PNG**, and a **metric scale & geometry JSON report** against a **1.80 m Vystra Human Reference Silhouette**.

## When to Use This Skill

- Whenever you create or modify a `.glb`, `.gltf`, `.obj`, or `.stl` 3D model.
- Whenever you prepare an asset for **Vystra AA Engine** and need to guarantee that its **real-world size (1 unit = 1 meter)** and **floor alignment (`minY = 0.00 m`)** are accurate.
- Whenever the user asks you to check how a 3D model looks or why a model looks wrong.

## Visual Inspection Workflow (Mandatory Loop)

1. **Render & Measure the Model**:
   Run the CLI script (starts the visible Electron window automatically or reuses the open one):
   ```powershell
   node "<SKILLS_DIR>\electron-3d-vision\scripts\inspect_3d.mjs" "<path-to-model.glb>" --target-height <expectedMeters>
   ```
   Useful optional flags:
   - `--target-height <m>` / `--target-width <m>` / `--target-depth <m>`: validates exact real-world dimensions and computes `recommendedScale` if off.
   - `--scale <factor>`: preview the model at a candidate scale factor.
   - `--wireframe`: also outputs `wireframe_iso.png` to inspect topology/density.
   - `--normals`: switches shading to vertex normals to spot inverted faces or flat-shading artifacts.
   - `--no-mannequin`: hides the 1.80 m Vystra human reference figure (useful for huge landscapes/buildings).
   - `--out <dir>`: custom output directory (defaults to `%TEMP%\electron-3d-vision-out\<modelName>`).

2. **Look at the Rendered Images with `read_file`**:
   The script prints JSON containing `files.contactSheet` (`contact_sheet.png`) and `files.heroIso` (`hero_iso.png`).
   **ALWAYS call `read_file` on `contact_sheet.png`** (and `hero_iso.png` for fine details) so you actually *see* the 3D model from Front, Back, Left, Right, Top, and 3/4 Isometric views.

3. **Critique & Fix Visually**:
   Inspect the renders for:
   - **Silhouette & Proportions**: Does it actually resemble the intended object from all 6 angles?
   - **Floating / Clipping Parts**: Are sub-meshes properly connected? No gaps or Z-fighting?
   - **Orientation**: Does the front face `+Z`? Is it upright (`+Y` up)?
   - **Ground Alignment**: Is `minY` at `0.00 m` (±0.02 m)?
   - **Vystra Real-World Scale**: Compare directly against the translucent **1.80 m Vystra Human Reference** (amber visor = `1.75 m` eye height).

4. **Re-render After Fixes**:
   After editing the mesh or generator script, run `inspect_3d.mjs` again (it live-reloads in the open Electron window in <1s) and re-inspect `contact_sheet.png` until `scaleCheck.status` is `OK` and the visual quality is solid.

## Vystra AA Engine Scale Reference (1 Unit = 1 Meter)

| Asset Category | Typical Height (Y) | Typical Footprint (W × D) |
| :--- | :--- | :--- |
| Vystra Player / Human | `1.80 m` (Eyes `1.75 m`) | `0.50 × 0.35 m` |
| Door / Doorway | `2.10 – 2.20 m` | `0.95 – 1.10 m` wide |
| Chair / Stool | `0.85 – 0.95 m` (Seat `0.45 m`) | `0.50 × 0.50 m` |
| Table / Desk | `0.75 m` | `1.20 – 1.80 × 0.80 m` |
| Car / Sedan | `1.45 – 1.55 m` | `1.85 × 4.50 m` |
| Sword / Tool | `0.90 – 1.20 m` | `0.15 × 0.05 m` |
| Small Prop (Mug/Lamp) | `0.12 – 0.45 m` | `0.10 – 0.30 m` |
| Tree | `4.00 – 12.00 m` | `3.00 – 7.00 m` canopy |

## Built-in CC0 PBR Texture Library

Standard CC0 1.0 Public Domain PBR textures (from ambientCG, 1K resolution: Color, NormalGL, Roughness, AO, Metalness, Opacity) are pre-installed in:
`<SKILLS_DIR>\electron-3d-vision\textures\` (indexed in `textures/manifest.json`).

Available standard categories:
- `bark` (`Bark014`) — Mossy tree bark (Color, NormalGL, Roughness, AO)
- `leaves` (`LeafSet010`) — 2×2 maple leaf atlas + ready-to-embed cutout `LeafSet010_RGBA.png` (Color, NormalGL, Roughness, Opacity, RGBA)
- `foliage` (`Foliage001`) — Grass blades cutout atlas (Color, NormalGL, Roughness, Opacity)
- `wood` (`Wood099`) — Natural wood planks/grain (Color, NormalGL, Roughness)
- `rock` (`Rock064`) — Natural stone/cliff rock (Color, NormalGL, Roughness, AO)
- `bricks` (`Bricks105`) — Masonry brickwork (Color, NormalGL, Roughness, AO)
- `concrete` (`Concrete049`) — Architectural concrete (Color, NormalGL, Roughness, AO)
- `metal` (`Metal064`) — Brushed/weathered metal (Color, NormalGL, Roughness, Metalness)
- `grass` (`Grass004`) — Meadow grass ground (Color, NormalGL, Roughness, AO)
- `ground` (`Ground110`) — Forest/soil ground (Color, NormalGL, Roughness, AO)

Always embed the needed PBR textures directly inside exported `.glb` files so models render identically in Electron 3D Vision, Vystra AA Engine, and Blender.

## Direct Vystra Engine Bridge Commands

Check if Vystra AA Engine is currently running (`127.0.0.1:47890–47910`):
```powershell
node "<SKILLS_DIR>\electron-3d-vision\scripts\inspect_3d.mjs" --vystra-status
```

Inspect all live objects and their sizes inside the running Vystra scene:
```powershell
node "<SKILLS_DIR>\electron-3d-vision\scripts\inspect_3d.mjs" --vystra-scene
```

Close the live Electron 3D Vision window when completely done:
```powershell
node "<SKILLS_DIR>\electron-3d-vision\scripts\inspect_3d.mjs" --quit
```

## Sculta v0.5.1 — Pure-Rust Headless 3D Modeling Engine (Blender Alternative)

**Sculta** (`wrong-nebula/sculta`, 100% Open-Source Pure-Rust B-rep modeling engine, 70×–90× faster than headless Blender) is pre-installed directly inside this skill:
- **CLI Binary:** `<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta.exe`
- **MCP Server:** `<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta-mcp.exe`
- **HTTP Server:** `<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta-server.exe`

### Recommended Sculta + Electron 3D Vision Workflow
1. **Check Pipe Syntax:** `sculta.exe spec`
2. **Model & Export Watertight `.glb` (1 unit = 1 meter, grounded at `minY = 0`):**
   ```powershell
   "<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta.exe" eval --scene --unit m --pivot base --smooth 35 --out "<model.glb>" --render "<preview.png>" --view quad --aa "<script.sculta>"
   ```
3. **Inspect & Convert Existing Meshes:**
   ```powershell
   "<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta.exe" inspect --json "<model.glb>"
   "<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta.exe" convert --to glb --pivot base --repair "<in.obj>" "<out.glb>"
   ```
4. **Verify Scale & PBR Visually:** Run `inspect_3d.mjs "<model.glb>" --target-height <m>` and inspect `contact_sheet.png` with `read_file`.

### 10-Stage Cinema Graphics Pipeline (Video Reference Workflow)
When upgrading any 3D scene/game to cinematic realism:
1. **Procedural B-rep Modeling (`sculta.exe`):** True real-world scale & beveled silhouettes instead of raw boxes.
2. **Real Elevation Data:** Realistic multi-octave ridge terrain / Copernicus DEM profiles.
3. **Slope- & Altitude-based PBR:** Bare rock on steep slopes, soil/forest on flat ground, snow on upper slopes & pistes.
4. **Golden Hour / Blue Hour Lighting:** Low directional sun (`7°` above horizon), long soft shadows, cool open-sky fill.
5. **Directional Atmospheric Haze:** Distance + height fog that glows warm toward the sun and cool blue away from it.
6. **Volumetric Clouds + Cloud Shadows:** Sun-lit 3D-noise clouds drifting overhead and casting soft ground shadows.
7. **Dynamic Motion / Particle Trails:** Speed- & banking-driven snow spray / vapor trails (zero when idle).
8. **Emissive Practical Lights:** Warm lamps, glowing hut windows, floodlight halos with soft additive glow.
9. **Speed Motion Feel:** Dynamic FOV, peripheral speed streaks & crisp sharp subject focus.
10. **Filmic Color Grading:** ACES Filmic tone curve, cool shadows, warm highlights, controlled UnrealBloom & subtle vignette.
