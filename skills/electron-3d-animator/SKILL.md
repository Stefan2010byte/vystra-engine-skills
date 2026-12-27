---
name: electron-3d-animator
description: >-
  Procedural 3D skeletal & rig animation toolkit for Three.js, Electron 3D apps, and Vystra Engine.
  Provides standardized multi-state character animation rigs (walk, run, ski tuck, ski snowplow brake,
  ski pole push, snowboard stance, airborne flip/grab, gondola sit) plus smooth mechanical loops
  (cable car station deceleration & U-turn curves) and frame-by-frame visual QA verification.
---

# Electron 3D Animator — Procedural 3D Rig & Motion Skill

Use this skill whenever a 3D character, vehicle, or mechanical prop (such as ski lifts, doors, wheels, or characters) needs lifelike animations in Three.js or Vystra Engine without external mocap files.

## 1. Standard Articulated Character Rig (Metric: 1.80 m)

Always build characters with clean hierarchical pivot groups so joints rotate naturally around hips, shoulders, and ankles:
- `root` (world position + yaw)
  - `bodyTilt` (slope pitch + carving roll + airborne flips/spins)
    - `pelvis` (`y = 0.85 m`, crouches down during ski tuck / landing)
      - `torso` (leans forward in ski tuck; rotates `±55°` sideways in snowboard stance)
        - `head` (looks into turns)
        - `armLPivot` / `armRPivot` (shoulder pivots at `±0.36 m, y = 0.52 m`; animate pole-planting & balance)
      - `legLPivot` / `legRPivot` (hip pivots at `±0.14 m, y = 0.0 m`; animate walk cycle, knee bend & snowplow V-angle)
        - `skiL` / `skiR` (mounted under feet; angle inward `±0.26 rad` during snowplow braking)
        - `snowboard` (mounted centrally under pelvis when in snowboard mode)

## 2. Core Animation States

| State | Pelvis / Knees | Arms / Poles | Skis / Board |
| :--- | :--- | :--- | :--- |
| `idle` | Subtle breathing (`sin(t * 2.2) * 0.02 m`) | Relaxed at sides | Parallel |
| `walk` | Opposing leg swing `sin(phase) * 0.55 rad` | Counter-swinging arms `−sin(phase) * 0.45 rad` | Hidden |
| `ski_cruise` | Athletic crouch (`−0.10 m`), knee flex | Forward balance, subtle pole rhythm | Parallel, carve roll into turn |
| `ski_tuck` | Deep aerodynamic crouch (`−0.26 m`), torso forward `+0.48 rad` | Tucked tight, poles horizontal back | Locked parallel |
| `ski_brake` | Wide braced stance (`−0.14 m`) | Out for balance | **Snowplow V-wedge** (`+0.28 / −0.28 rad`) |
| `snowboard` | Sideways stance (`torso.y = +0.62 rad`), rhythmic knee pump | Outstretched surfer balance | Cross-aligned board, edge roll |
| `airborne` | Knees tucked (`−0.18 m`) | Arms spread / board grab | Follows `flipPitch` & `airSpin` |
| `gondola_sit` | Seated (`y = 0.42 m`), legs bent `+1.35 rad` forward | Resting on lap | Stowed vertically |

## 3. Smooth Mechanical Loops (Never Teleport or Despawn!)

For ski lifts, gondolas, or conveyors:
- Parameterize the entire closed loop as a single continuous phase `u ∈ [0, 1)`:
  - `0.00 → 0.44`: Uphill cable (`+X` side)
  - `0.44 → 0.50`: **Top Station 180° U-turn** around bullwheel (speed slows smoothly to `0.25×`!)
  - `0.50 → 0.94`: Downhill cable (`−X` side)
  - `0.94 → 1.00`: **Bottom Station 180° U-turn** around bullwheel (speed slows smoothly to `0.25×`!)
- Apply pendulum cabin sway (`rotation.z = sin(t * 2.2 + phase) * 0.04`) on open spans and damp it to `0` inside stations.

## 4. Visual Animation Verification

After implementing or updating animations, always capture at least 2 live frames (e.g. Ego view + 3rd-Person action view) via headless Chrome or `electron-game-tester` and inspect them with `read_file` to confirm zero clipping, grounded feet, and readable silhouettes.
