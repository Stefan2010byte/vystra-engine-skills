---
name: cinematic-environment-pack
description: >-
  10-Technique Cinematic Environment, Water, Snow & Night-Sky Power Pack (Ridged Noise, Procedural Modeling,
  PBR Materials, Slope Masking, Gerstner Waves, Emissive Light, Volumetric Fog, Curl Noise / Aurora,
  Planar Reflection, and Color Grading) for Three.js, WebGL, Sculta (Pure-Rust 3D) and Vystra Engine.
  Use whenever turning a flat 3D draft into a moody, atmospheric outdoor, harbor, snow, night, water, or aurora scene.
---

# Cinematic Environment Pack — 10 Words That Turn a Flat 3D Draft Into Film

Apply these **10 layered environment techniques** in order whenever upgrading a flat 3D scene (harbor, snowy boatyard, mountains, forest, night town, coastal world) in **Vystra Engine** or Three.js:

## 1. Ridged Noise (Craggy Rocks & Sharp Peaks)
- Replace smooth cones or soft sine hills with **multi-octave ridged multifractal noise**:
  `float r = 1.0 - abs(snoise(p)); r = r * r;`
- Sum 4–5 octaves (`freq *= 2.1`, `amp *= 0.48`) to carve sharp rock ridges, cliffs, and jagged alpine silhouettes.

## 2. Procedural Modeling (Every Plank & Beam by Code)
- Never leave buildings, piers, boats, or props as single boxes.
- Construct real planked docks, timber ribs, roof rafters, boat hulls, railings, and weathered sheds via **Sculta v0.5.1** (`sculta.exe`) or instanced procedural planks with subtle per-plank jitter (`±0.008 m` offset, `±1.5°` tilt) so light catches individual seams.

## 3. PBR Materials (Painted Wood, Timber, Rust & Wetness)
- Give every surface distinct physical response:
  - Peeling painted wood (`roughness: 0.65–0.82`, subtle grain normal map)
  - Oxidized rust & iron fittings (`metalness: 0.25–0.75`, high roughness patches)
  - Wet shoreline rock/planks (`roughness: 0.18–0.32`, darkened albedo near waterline)
- Zero uniform plastic sheen (`vystra.calibrateRealism()`).

## 4. Slope Masking (Snow, Moss & Dust Only Where It Can Rest)
- Mask accumulation dynamically by world-space surface normal and elevation in the fragment shader:
  `float snowMask = smoothstep(0.68, 0.84, worldNormal.y) * smoothstep(minSnowY, minSnowY + 4.0, worldPos.y);`
- Steep cliffs (`worldNormal.y < 0.72`) expose bare dark rock; flat roofs, docks, and gentle terrain hold crisp snow or moss.

## 5. Gerstner Waves (Real Trochoidal Water Motion)
- Replace flat or simple vertical sine ripples with **4–6 layered directional Gerstner waves**:
  - Displace vertices in **both horizontal (X/Z) and vertical (Y)** directions to create sharp wave crests and wide troughs.
  - Compute exact analytic tangents/binormals so specular glints and reflections roll naturally over every wave.

## 6. Emissive Light („Somebody Is Still at Work“)
- Contrast cold twilight/night environments with **small, warm practical emissives** (`2600–3200 K` amber/tungsten): lit workshop windows, dock lanterns, boat cabin portholes, and hanging work bulbs.
- Pair each key emissive with a short-range `PointLight` + controlled soft bloom so interiors feel alive without blowing out the frame.

## 7. Volumetric Fog (Air You Can See)
- Add height-attenuated volumetric fog/haze (`fogDensity` thicker near cold water/valleys, thinner higher up) with localized scattering halos around dock lamps and warm windows so light visibly cuts through the night air.

## 8. Curl Noise (Flowing Aurora, Mist & Light Curtains)
- Use **divergence-free Curl Noise** (`curl(F)` via finite-difference partial derivatives of 3D simplex noise) to animate flowing organic motion without clumping:
  - **Northern Lights / Aurora Borealis:** vertical glowing ribbons drifting across the night sky with green-to-violet altitude gradients.
  - **Swirling Snow/Mist:** gentle drifting air currents around shoreline structures.

## 9. Planar Reflection (The Whole Scene Upside Down on Water)
- Enable real **planar mirror reflections** on water surfaces (`vystraShaders.water.useVystra = true` in Vystra Engine or a mirrored reflection camera render target perturbed by Gerstner wave normals + Fresnel grazing factor).
- The glowing cabin windows, dock silhouettes, and overhead aurora reflect upside-down across the moving water.

## 10. Color Grading (One Unified Mood)
- Unify the entire frame with **ACES Filmic tone mapping**, cohesive palette harmony (cool arctic blues/teals in shadows, warm amber highlights on practical lights), soft highlight glow, and a subtle edge vignette.

---

## Verification Workflow in Vystra Engine
1. Inspect live viewport via `electron-editor-vision` (`GET /api/vision/snapshot?preset=current`) and verify 60 FPS with `vystra-perf-profiler`.
2. Record a 3–5 second motion check via `POST /api/vision/record` to verify Gerstner wave motion, Curl-Noise aurora flow, and planar reflections in real time.
