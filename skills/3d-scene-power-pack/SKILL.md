---
name: 3d-scene-power-pack
description: >-
  15-Skill 3D Scene & Photorealistic Graphics Power Pack (inspired by AugmentClaude's 3D Scene Power Pack)
  for Three.js, WebGL, Sculta (Pure-Rust 3D) and Vystra AA Engine. Covers Noise Displacement, Procedural Modeling,
  Fractal Branching, GPU Instancing, PBR Materials, Weathering, Ambient Occlusion, Water Refraction, Caustics,
  Subsurface Scattering, Wind Simulation, Volumetric Light, Global Illumination, Depth of Field, and Filmic Color Grading.
  Use whenever building, upgrading, or photorealistically lighting any 3D world, game, environment, or Vystra Engine scene.
---

# 3D Scene Power Pack — 15 Photorealistic 3D & Graphics Skills

Never settle for flat, blocky primitive scenes. Whenever creating or upgrading a 3D environment, game map, or Vystra Engine scene, systematically apply these **15 production-grade graphics skills** (adapted to target 60 FPS):

## Part 1 — Geometry, Terrain & Worldbuilding

### 1. Noise Displacement (Organic Terrain & Hills)
- Never leave flat planes or geometric cones for landscapes.
- Use **Multi-Octave fBM & Ridged Noise** (`4–5` octaves, `freq *= 2.05`, `amp *= 0.48`) to sculpt rolling hills, valleys, rock cliffs, and mountain ridges.
- Smoothly flatten playable plateaus/stations with `smoothstep(rInner, rOuter, dist)` and compute smooth vertex normals (`geometry.computeVertexNormals()`).

### 2. Procedural Modeling (Real-World Silhouettes)
- Never use raw un-beveled boxes for hero architecture (bridges, arches, huts, vehicles, shrines, lift towers).
- Build watertight beveled B-rep `.glb` assets with **Sculta v0.5.1** (`<SKILLS_DIR>\electron-3d-vision\bin\sculta\sculta.exe eval --scene --unit m --pivot base --smooth 35 --out "<model.glb>"`) OR `THREE.ExtrudeGeometry` / `LatheGeometry` / `TubeGeometry` with bevels.
- Enforce **1 unit = 1 meter** and `minY = 0.00 m`.

### 3. Fractal Branching (Natural Trees & Vegetation)
- Avoid single-cone cartoon trees for hero foliage.
- Prefer real CC0 3D botanical meshes (e.g. Poly Haven `fir_sapling` / `fir_tree` with real-time index LOD) or recursive L-system / fractal branching trunks (`radius *= 0.68`, `length *= 0.74`, golden-angle yaw `137.5°` per fork) topped with alpha-cutout leaf/needle cards.

### 4. GPU Instancing (Hundreds to Thousands at 60 FPS)
- Use `THREE.InstancedMesh` for trees, grass blades, blossoms, rocks, fences, and snow/rain particles.
- Apply natural per-instance variation: random Y-rotation (`0..2π`), scale (`0.8..1.3`), slight tilt (`±0.05 rad`), and subtle per-instance tint via `setColorAt()`.
- Enable `frustumCulled = true` and pre-allocate object pools for particles/tracks (zero runtime GC stutter).

---

## Part 2 — Materials, Aging & Contact Realism

### 5. PBR Materials (Physical Albedo, Normal & Roughness)
- Always pair **Albedo/Diffuse** (`SRGBColorSpace`), **Normal Map** (`normalScale`), and **Roughness Map** (separating matte snow/bark/stone `0.80–0.95` from satin skis/paint `0.30–0.45` and metallic steel `metalness: 0.7–0.9`).
- Use bundled CC0 textures in `electron-3d-vision/textures/` or Poly Haven CC0 1K PBR sets. Zero plastic sheen!

### 6. Weathering & Slope-Based Blending
- Blend materials organically by **world normal & height** in the fragment shader:
  - Steep slopes (`wNorm.y < 0.78`) reveal bare rock/moss;
  - Crevices & lower edges accumulate dirt, dampness, moss, or snow drift;
  - Add multi-scale procedural surface noise (`vnoise`) so no large surface ever looks uniform or tiled.

### 7. Ambient Occlusion (Contact & Crevice Grounding)
- Anchor every object firmly to the ground with **contact AO darkening** where trunks, rocks, walls, and props meet terrain.
- Use `aoMap` (UV2) or shader-based crevice/cavity darkening so corners and recesses have deep, grounded shadow density.

---

## Part 3 — Water, Organic Light & Motion

### 8. Water Refraction & Planar Reflections
- Render water with translucent depth-tinted absorption (`mix(shallowCol, deepCol, depth)`), **Fresnel sky/mountain reflection** (`pow(1.0 - max(dot(V, N), 0.0), 3.0)`), and subtle UV wave refraction so underwater stones/fish remain softly visible.
- In Vystra AA Engine, enable `vystraShaders.water.useVystra = true` for live 1024×1024 planar reflections.

### 9. Animated Water Caustics
- Project animated dual-wave procedural caustics (`sin(p.x*2.1 + t) * cos(p.y*1.7 - t)`, `pow(..., 4.0)`) onto water surfaces and shallow submerged beds so sunlight dances across the floor.

### 10. Subsurface Scattering (SSS)
- On thin organic/translucent elements (leaves, cherry blossoms, snow crests, cloth, skin), add view-dependent backlit wrap translucency:
  `float sss = pow(clamp(dot(V, -sunDir) * 0.5 + 0.5, 0.0, 1.0), 2.2);`
  tinted by the material's warm-organic or glacial-blue scatter color.

### 11. Wind Simulation (Vertex Sway)
- Animate trees, foliage, grass, flags, and hanging cables in the vertex shader (or transform loop) using layered sine waves offset by world XZ position:
  `pos.x += sin(uTime * 1.8 + worldPos.x * 0.3 + worldPos.z * 0.2) * heightMask * windStrength;`

---

## Part 4 — Atmosphere, Lighting & Cinematic Post-Processing

### 12. Volumetric Light & Directional Atmospheric Haze
- Combine height-attenuated distance fog with **sun-directional haze** (warm golden glow looking toward the low sun, cool alpine blue looking away).
- Add soft additive **volumetric sun god-ray shafts** or **soft radial-gradient light halos** (`THREE.Sprite` with `AdditiveBlending`) on lamps, floodlights, and sun breaks.

### 13. Global Illumination & HDRI IBL
- Never light a scene with a single harsh directional light and pitch-black shadows.
- Load a real **HDRI environment map** (`RGBELoader` + `PMREMGenerator` / `EquirectangularReflectionMapping`) or pair warm directional sunlight (`PCFSoftShadowMap`, `2048×2048`, `shadowMap.autoUpdate = false` when using sub-passes) with cool sky/ground `HemisphereLight` bounce + subtle Fresnel rim lighting.

### 14. Depth of Field (DoF) & Optical Focus
- In Vystra AA Engine, use the built-in 0.2s → 0.1s Human Eye Autofocus (`eyeAutofocusEnabled: true`).
- In standalone Three.js scenes, apply subtle bokeh/distance softening or speed-driven dynamic FOV (`66° → 92°`) so the foreground subject stays razor-sharp against atmospheric depth.

### 15. Filmic Color Grading, Emissive Bloom & ACES Tone Mapping
- Always finish with `EffectComposer` → `RenderPass` → controlled `UnrealBloomPass` (high threshold `0.72–0.92`, gentle strength `0.24–0.56` so only practical lights/sun/highlights glow) → **Filmic Color Grading `ShaderPass`** (cool shadows, warm highlights, subtle optical vignette) → `OutputPass` with `THREE.ACESFilmicToneMapping`.

---

## Mandatory Verification Loop
After applying these 15 skills, **always visually inspect** the rendered scene (via `electron-editor-vision`, `electron-3d-vision`, or headless screenshot + `read_file`) to confirm zero JS errors, grounded objects, balanced dynamic range, and smooth 60 FPS performance.
