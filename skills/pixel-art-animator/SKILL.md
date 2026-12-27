---
name: pixel-art-animator
description: >-
  True pixel-art drawing, sprite-sheet frame animation & visual QA tool for AI agents.
  Paints crisp grid-aligned pixel-art effects (outlined muzzle flashes, pixel smoke clouds,
  glowing LEDs, fire embers, sonar rings, recoil shifts) directly onto existing base sprites
  in matching pixel scale — never smooth vector circles — and renders a checkerboard preview
  sheet for visual verification via read_file.
---

# Pixel-Art Animator — True Grid-Aligned Sprite Painting & Frame-by-Frame QA

Use this skill whenever an existing 2D pixel-art sprite needs **native frame-by-frame pixel-art animations** (smoke rising from chimneys, muzzle flashes with dark outlines, blinking command LEDs, recoiling turrets, flickering fire on ruins) drawn directly into the sprite's own pixel grid.

## Tool Location
- Engine: `<SKILLS_DIR>\pixel-art-animator\pixel_studio.py`

## Core Pixel-Art Rules
1. **Detect or match the sprite's native pixel block size** (`px_size`, typically `2px` or `3px` on upscaled AI sheets) so every newly painted pixel matches the original artwork's chunkiness.
2. **Always draw dark pixel-art outlines (`#18181b`)** around fire, muzzle flashes, and smoke clouds — never blurry radial gradients or anti-aliased circles!
3. **Never place unrelated sprites on top** — paint directly onto copies of the original base PNG so every frame stays 100% faithful to the official art.
4. **Always generate a checkerboard contact sheet** and visually inspect it with `read_file` before integrating into the game.
