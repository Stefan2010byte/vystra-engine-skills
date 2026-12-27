---
name: electron-2d-vision
description: >-
  Live Electron 2D visual inspection studio for sprites, sprite sheets, tilesets, textures,
  icons, and 2D game UI assets (.png, .svg, .jpg, .webp). Renders a 4-panel diagnostic
  contact sheet (alpha checkerboard cutout check, sprite-sheet grid / 3x3 seamless tile
  preview, silhouette & detail zoom, and in-game scale preview) plus live animation playback.
---

# Electron 2D Vision — Visual Feedback Loop for 2D Assets & Sprites

Use this skill whenever you create, edit, slice, or review 2D game art: sprites, animation sprite sheets, seamless tiles, icons, or UI assets (`.png`, `.svg`, `.jpg`, `.webp`).

## Inspection Workflow

1. **Inspect the 2D Asset**:
   ```powershell
   node "<SKILLS_DIR>\electron-2d-vision\scripts\inspect_2d.mjs" "<path-to-asset.png>"
   ```
   Useful flags:
   - `--cols <N> --rows <M>`: slices a sprite sheet into an `N×M` grid, numbers each frame, and plays the live animation in the Electron window.
   - `--tile`: forces 3×3 seamless tiling preview (spot visible seams immediately).
   - `--smooth`: uses bilinear filtering instead of crisp nearest-neighbor pixel art mode.
   - `--out <dir>`: custom output directory for `contact_sheet_2d.png` and `report_2d.json`.
   - `--quit`: closes the live Electron 2D Vision window.

2. **Look at `contact_sheet_2d.png` with `read_file`**:
   Check all 4 diagnostic panels:
   - **Panel 1 (Alpha & Cutout)**: no white/black halo fringes, clean transparency, centered padding.
   - **Panel 2 (Sprite Grid / 3×3 Tile)**: frames align cleanly inside grid cells with zero clipping, or seamless tiles show no hard seams.
   - **Panel 3 (Silhouette & Detail)**: silhouette reads clearly at a glance on light & dark backgrounds.
   - **Panel 4 (In-Game Scale)**: sprite looks crisp and legible at `0.5×`, `1.0×`, and `1.5×` scale.
