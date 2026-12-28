---
name: racing-game-power-pack
description: >-
  11-Skill Racing Game & High-Speed Vehicle Graphics Power Pack (inspired by AugmentClaude's Racing Game Power Pack)
  for Three.js, WebGL, Sculta (Pure-Rust 3D) and Vystra Engine. Covers Procedural Modeling (cars/tracks/towns),
  Clear Coat Shader (metallic flake car paint), Dynamic Reflections (CubeCamera/planar), Parallax Mapping (road cracks & relief),
  Leaf Translucency, Cascaded Shadows (CSM), Ripple Simulation (puddle splashes), Volumetric Smoke (tire/drift smoke),
  Heat Haze (exhaust distortion), God Rays (tunnel exits & sun shafts), and Motion Blur (speed sensation).
  Use whenever building or upgrading any racing game, vehicle showcase, track, tunnel, or high-speed 3D scene in Vystra Engine.
---

# Racing Game Power Pack — 11 High-Speed Vehicle & Track Graphics Skills

Never ship a racing or vehicle game with primitive boxes on a flat grey road. Systematically apply these **11 production-grade graphics skills** (targeting 60 FPS in Three.js / WebGL / Vystra Engine):

## 1. Procedural Modeling (Real Cars, Trees & Roadside Towns)
- Replace box cars with true-scale beveled silhouettes: sculpted hood, sloped windshield, wheel arches, deep-dish rims + tires, rear diffuser, spoiler, headlights/taillights, and side mirrors (`1 unit = 1 meter`, `minY = 0.00 m`).
- Build hero vehicles & modular track props with **Sculta v0.5.1** (`sculta.exe eval --scene --unit m --pivot base --smooth 35 --out "<car.glb>"`) or `THREE.ExtrudeGeometry` / `LatheGeometry` with crisp bevels.
- Populate roadsides with instanced towns, guardrails, streetlights, and branching trees so speed is felt through parallax.

## 2. Clear Coat Shader (Deep Paint + Metallic Flakes)
- Use `THREE.MeshPhysicalMaterial` for car bodywork:
  - `clearcoat: 1.0`, `clearcoatRoughness: 0.04–0.08`, `metalness: 0.55–0.85`, `roughness: 0.22–0.35`.
  - Inject or attach a high-frequency procedural **metallic flake normal/roughness map** (`repeat: [18, 18]`) so sunlight sparkles across curved fenders while keeping a glass-smooth clearcoat layer on top.

## 3. Dynamic Reflections (Live Surroundings on Paint & Glass)
- Mount a lightweight `THREE.CubeCamera(0.3, 250, cubeRenderTarget)` (`128×128` or `256×256`, `HalfFloatType`, mipmaps enabled) on the hero vehicle, updating every 2–3 frames (or staggered faces) while temporarily hiding the car mesh.
- Assign `cubeRenderTarget.texture` as `envMap` on car paint, chrome trim, and windows so tunnels, trees, skies, and buildings visibly glide across the car body.

## 4. Parallax Mapping (Asphalt Cracks, Bumps & Curbs)
- Give flat road ribbons deep physical relief without exploding triangle counts:
  - Use **Steep Parallax / Parallax Occlusion Mapping (POM)** in a custom shader chunk (`heightMap` + view tangent offset `uv -= viewDirTS.xy * height * parallaxScale`) paired with crisp normal & roughness maps.
  - Separate worn glossy tire tracks (`roughness: 0.42`) from rough cracked asphalt (`roughness: 0.85`) and painted lane markings.

## 5. Leaf Translucency (Backlit Roadside Foliage)
- Make sunlight glow warmly through roadside trees and overhanging branches:
  - Add view-dependent backlit translucency in foliage shaders:
    `float backLight = pow(clamp(dot(viewDir, -sunDir), 0.0, 1.0), 3.0) * thicknessMask;`
    `col += leafColor * sunColor * backLight * 0.65;`
  - Keep base leaf `roughness >= 0.78` (never plastic).

## 6. Cascaded Shadow Maps (CSM — Crisp Near, Smooth Far)
- A single shadow frustum either looks blocky near the car or cuts off down the road.
- Use **Cascaded Shadow Maps** (3 cascades: `0–18 m`, `18–65 m`, `65–220 m` with `PCFSoftShadowMap` and texel-snapping) so the car's undercarriage shadow is razor-sharp while distant trees and tunnels still cast stable shade across the track.

## 7. Ripple Simulation (Interactive Water & Puddle Splashes)
- When tires cross wet road puddles or shallow streams, spawn expanding radial **height-field ripples** (or ping-pong 2D wave-equation FBO `uPrev`/`uCurr`) that perturb water surface normals and trigger directional spray particles proportional to wheel slip and speed.

## 8. Volumetric Smoke (Real Tire & Drift Smoke)
- Never use solid white spheres for tire smoke.
- Render soft, depth-faded, noise-eroded **billboarded volumetric smoke puffs** (`alpha = softParticleFade * smoothstep(edge, 1.0, fbmNoise(uv, time)) * lifeFade`) lit by sun direction + ambient sky tint, expanding and swirling upward behind drifting rear tires.

## 9. Heat Haze (Exhaust & Nitro Air Distortion)
- Behind active exhaust pipes, afterburners, or nitro flames, render a localized **screen-space distortion pass / refractive heat-shimmer quad** that offsets background UVs with rising high-frequency animated noise (`uv += vec2(n1, n2) * heatStrength * fadeMask`), bending distant asphalt and scenery.

## 10. God Rays (Volumetric Light Shafts at Tunnel Exits)
- Place directional **volumetric light cones / radial screen-space crepuscular rays** where sunlight pours through tunnel portals, bridge arches, and dense tree canopies.
- Modulate intensity by `pow(max(dot(cameraForward, sunDir), 0.0), 4.0)` with soft depth fade so blinding shafts erupt naturally as the car exits a dark tunnel.

## 11. Motion Blur (Velocity Blur & Speed Sensation)
- Combine **directional/radial velocity motion blur** (half-open 180° shutter feel — strong streak on close asphalt/guardrails/trees, masked to keep the hero car body sharp) with speed-driven dynamic camera FOV (`62° → 86°`) and subtle high-speed chassis vibration.

---

## Verification Workflow in Vystra Engine
1. Apply skills progressively, keeping Draw Calls `< 120` and FPS `>= 55` (verify with `vystra-perf-profiler`).
2. Inspect live editor & gameplay visuals via `electron-editor-vision` (`GET /api/vision/snapshot?preset=current`) and record a short playtest clip via `POST /api/vision/record` to verify reflections, smoke, god rays, and motion blur in motion.
