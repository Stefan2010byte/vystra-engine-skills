#!/usr/bin/env node
import path from 'path';
import fs from 'fs';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RUNNER = path.join(__dirname, 'runner.cjs');

// Reuse Electron binary from electron-3d-vision skill (zero duplicate downloads!)
const ELECTRON_CANDIDATES = [
  '<SKILLS_DIR>\\electron-3d-vision\\node_modules\\electron\\dist\\electron.exe',
  '<USER_HOME>\\.gemini\\antigravity\\scratch\\vystra-aa-engine\\node_modules\\electron\\dist\\electron.exe'
];
const electronExe = ELECTRON_CANDIDATES.find((p) => fs.existsSync(p));
if (!electronExe) {
  console.error(JSON.stringify({ ok: false, error: 'Electron binary not found.' }));
  process.exit(1);
}

const res = spawnSync(electronExe, [RUNNER, ...process.argv.slice(2)], {
  stdio: 'inherit'
});
process.exit(res.status ?? 1);
