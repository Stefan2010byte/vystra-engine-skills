---
name: electron-editor-vision
description: >-
  Live visual inspection & scene-audit skill for the running Vystra Engine Editor (Editor Mode).
  Captures what the Vystra Editor currently shows (viewport screenshot + scene hierarchy + PBR material realism audit + floating/underground checks + active UI overlays + Scatter stats)
  so the agent sees the exact live Editor state before and after every edit.
---

# Electron Editor Vision — Live Eyes Inside Vystra Engine Editor Mode

When working inside **Vystra Engine** (Editor Mode), never guess what is currently visible in the Editor viewport or why models/scenes look wrong.
This skill connects directly to the running **Vystra Engine HTTP Bridge (`127.0.0.1:47890–47910`)**, captures a live screenshot of the Editor viewport, and generates a structured **Editor & PBR Realism Audit Report**.

## When to Use This Skill

- Before making scene, lighting, terrain, scatter, or UI edits in **Vystra Engine Editor Mode**.
- Whenever the user says models look "fake", plastic, too dark, floating, underground, or misaligned in the Editor.
- After placing assets, painting with the Scatter/Vegetation Brush, or applying a Mood Preset to visually verify the live result in the Editor.

## Mandatory Visual Inspection Workflow

1. **Capture Live Editor Viewport + Scene Audit**:
   Run the CLI script (auto-discovers the active Vystra Engine port `47890–47910`):
   ```powershell
   node "<SKILLS_DIR>\electron-editor-vision\scripts\inspect_editor.mjs"
   ```
   Optional flags:
   - `--port <47890>`: force a specific bridge port.
   - `--out <dir>`: custom output folder (defaults to `%TEMP%\electron-editor-vision-out`).

2. **Inspect the Captured Editor Screenshot with `read_file`**:
   The script prints JSON containing `files.viewport` (`editor_viewport.jpg`) and `audit` (camera, mode, object count, PBR realism warnings, floating/underground objects, active HTML UI overlays, Scatter stats).
   **ALWAYS call `read_file` on `editor_viewport.jpg`** to visually inspect what the Editor currently renders!

3. **Check Realism & Scene Quality Criteria**:
   - **PBR & IBL Realism**: Is `hasEnvironmentIBL: true`? Are there `plasticRoughnessCount` or `missingTextureCount` warnings? If so, call `vystra.calibrateRealism()` or embed real CC0 PBR textures (from `electron-3d-vision/textures/`).
   - **Ground & Scale Integrity**: No floating objects (`minY > 0.25m` above floor) and no underground objects (`maxY < groundY`).
   - **Lighting & Contrast**: 2–3 well-balanced lights (`vystra.applyMoodPreset(...)`), matte foliage (`roughness >= 0.86`), crisp shadows.
   - **UI Overlays**: Confirm expected Editor/Game overlays in `uiLayers`.

4. **Re-Verify After Fixes**:
   Run `inspect_editor.mjs` again after edits and confirm visually with `read_file`.
