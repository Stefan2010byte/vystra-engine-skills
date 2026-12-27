#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import os from 'os';
import http from 'http';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SKILL_ROOT = path.resolve(__dirname, '..');
const SERVER_STATE_FILE = path.join(os.tmpdir(), 'electron-3d-vision-server.json');

function parseArgs(argv) {
  const args = {
    filePath: null,
    outDir: null,
    scale: 1,
    targetHeight: null,
    targetWidth: null,
    targetDepth: null,
    showMannequin: true,
    showGrid: true,
    showBBox: true,
    showWireframe: false,
    showNormals: false,
    vystraStatus: false,
    vystraScene: false,
    quit: false
  };

  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok === '--out' && argv[i + 1]) args.outDir = argv[++i];
    else if (tok === '--scale' && argv[i + 1]) args.scale = Number(argv[++i]);
    else if (tok === '--target-height' && argv[i + 1]) args.targetHeight = Number(argv[++i]);
    else if (tok === '--target-width' && argv[i + 1]) args.targetWidth = Number(argv[++i]);
    else if (tok === '--target-depth' && argv[i + 1]) args.targetDepth = Number(argv[++i]);
    else if (tok === '--no-mannequin') args.showMannequin = false;
    else if (tok === '--no-grid') args.showGrid = false;
    else if (tok === '--no-bbox') args.showBBox = false;
    else if (tok === '--wireframe') args.showWireframe = true;
    else if (tok === '--normals') args.showNormals = true;
    else if (tok === '--vystra-status') args.vystraStatus = true;
    else if (tok === '--vystra-scene') args.vystraScene = true;
    else if (tok === '--quit') args.quit = true;
    else if (!tok.startsWith('--') && !args.filePath) args.filePath = tok;
  }
  return args;
}

function httpRequest(method, urlStr, bodyObj = null, timeoutMs = 35000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method,
      timeout: timeoutMs,
      headers: payload ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      } : {}
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(raw) });
        } catch {
          resolve({ status: res.statusCode, data: raw });
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout on ${method} ${urlStr}`));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

async function getRunningServer() {
  if (!fs.existsSync(SERVER_STATE_FILE)) return null;
  try {
    const state = JSON.parse(fs.readFileSync(SERVER_STATE_FILE, 'utf8'));
    if (!state?.port) return null;
    const res = await httpRequest('GET', `http://127.0.0.1:${state.port}/health`, null, 1200);
    if (res.status === 200 && res.data?.ok) {
      return { port: state.port, health: res.data };
    }
  } catch {
    // stale state file
  }
  return null;
}

async function ensureElectronRunning() {
  const existing = await getRunningServer();
  if (existing && existing.health.ready) return existing.port;

  if (!existing) {
    const electronExe = process.platform === 'win32'
      ? path.join(SKILL_ROOT, 'node_modules', 'electron', 'dist', 'electron.exe')
      : path.join(SKILL_ROOT, 'node_modules', '.bin', 'electron');

    if (!fs.existsSync(electronExe)) {
      throw new Error(`Electron binary not found at ${electronExe}. Run "npm install" in ${SKILL_ROOT}.`);
    }

    const child = spawn(electronExe, [path.join(SKILL_ROOT, 'app', 'main.cjs')], {
      cwd: SKILL_ROOT,
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();
  }

  // Wait up to 20s for HTTP server & Three.js renderer to become ready
  const start = Date.now();
  while (Date.now() - start < 20000) {
    const srv = await getRunningServer();
    if (srv && srv.health.ready) return srv.port;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Electron 3D Vision live window to start.');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.quit) {
    const running = await getRunningServer();
    if (!running) {
      console.log(JSON.stringify({ ok: true, message: 'Electron 3D Vision is not running.' }, null, 2));
      return;
    }
    const res = await httpRequest('POST', `http://127.0.0.1:${running.port}/api/quit`, {});
    console.log(JSON.stringify(res.data, null, 2));
    return;
  }

  const port = await ensureElectronRunning();
  const baseUrl = `http://127.0.0.1:${port}`;

  if (args.vystraStatus) {
    const res = await httpRequest('GET', `${baseUrl}/api/vystra/status`);
    console.log(JSON.stringify(res.data, null, 2));
    return;
  }

  if (args.vystraScene) {
    const res = await httpRequest('GET', `${baseUrl}/api/vystra/inspect-scene`);
    console.log(JSON.stringify(res.data, null, 2));
    return;
  }

  if (!args.filePath) {
    console.error('Usage: node inspect_3d.mjs <model.glb|gltf|obj|stl> [--target-height <m>] [--scale <n>] [--wireframe] [--normals] [--no-mannequin] [--out <dir>]');
    console.error('       node inspect_3d.mjs --vystra-status | --vystra-scene | --quit');
    process.exit(1);
  }

  const absFile = path.resolve(args.filePath);
  const res = await httpRequest('POST', `${baseUrl}/api/inspect`, {
    filePath: absFile,
    outDir: args.outDir,
    scale: args.scale,
    targetHeight: args.targetHeight,
    targetWidth: args.targetWidth,
    targetDepth: args.targetDepth,
    showMannequin: args.showMannequin,
    showGrid: args.showGrid,
    showBBox: args.showBBox,
    showWireframe: args.showWireframe,
    showNormals: args.showNormals
  }, 35000);

  if (res.status !== 200 || !res.data?.ok) {
    console.error(JSON.stringify(res.data, null, 2));
    process.exit(1);
  }

  console.log(JSON.stringify(res.data, null, 2));
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err.message || String(err) }, null, 2));
  process.exit(1);
});
