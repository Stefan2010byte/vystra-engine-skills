---
name: electron-game-tester
description: >-
  Automated Electron playtesting & QA verification skill for 3D/2D games, HTML/Three.js
  prototypes, and Vystra projects. Runs scripted player actions (clicks, WASD/E/ESC inputs,
  UI assertions), captures screenshots at every step, measures real FPS, and catches JS
  console errors and 404 asset failures automatically.
---

# Electron Game Tester — Automated AI Playtesting & QA

Use this skill whenever you want to **actually playtest a game** instead of guessing whether it works.
It launches the game in a visible Electron window, executes real player interactions, checks FPS, records JS console errors and 404 asset failures, captures step-by-step screenshots for visual inspection with `read_file`, and outputs `playtest_report.json`.

## How to Run a Playtest

1. **Create a Scenario JSON** (e.g. `playtest_scenario.json`):
   ```json
   {
     "name": "MyGame_Playtest",
     "entry": "/playable_preview.html",
     "width": 1366,
     "height": 768,
     "bootWaitMs": 1500,
     "mounts": [
       { "prefix": "/three/", "dir": "<SKILLS_DIR>/electron-3d-vision/node_modules/three" },
       { "prefix": "/", "dir": "C:/path/to/game" }
     ],
     "steps": [
       { "name": "Close Welcome Modal", "action": "click", "frame": "#uiFrame", "selector": "#btnStartGame", "waitAfterMs": 400 },
       { "name": "Walk Forward", "action": "key", "key": "W", "holdMs": 400 },
       { "name": "Verify Coins Updated", "action": "assertText", "frame": "#uiFrame", "selector": "#coinValue", "notEquals": "0" },
       { "name": "Capture Final View", "action": "screenshot", "file": "final.png" }
     ]
   }
   ```
   Supported step actions: `click`, `key`, `wait`, `eval`, `assertText`, `screenshot`.
   Each step can also include `"frame": "#uiFrame"` to target an embedded UI iframe, and `"screenshot": "name.png"` to capture right after that step.

2. **Execute the Playtest**:
   ```powershell
   node "<SKILLS_DIR>\electron-game-tester\scripts\playtest.mjs" --scenario="<path-to-scenario.json>" --out="<output-dir>"
   ```

3. **Inspect Results & Screenshots**:
   - Read `playtest_report.json` (`status: "PASS" | "FAIL"`, `fps`, `consoleErrors`, `networkFailures`, per-step results).
   - Call `read_file` on the captured screenshots to visually verify there are no UI overlaps, black screens, or broken 3D assets.
   - Fix any bugs found and re-run until `status === "PASS"`!
