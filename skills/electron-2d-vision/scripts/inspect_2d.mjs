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
const STATE_FILE = path.join(os.tmpdir(), 'electron-2d-vision-server.json');

const ELECTRON_CANDIDATES = [
  '<SKILLS_DIR>\\electron-3d-vision\\node_modules\\electron\\dist\\electron.exe',
  '<USER_HOME>\\.gemini\\antigravity\\scratch\\vystra-aa-engine\\node_modules\\electron\\dist\\electron.exe'
];

function parseArgs(argv) {
  const a = { filePath: null, cols: 1, rows: 1, fps: 8, pixelated: true, tileMode: false, outDir: null, quit: false };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t === '--cols' && argv[i + 1]) a.cols = Number(argv[++i]);
    else if (t === '--rows' && argv[i + 1]) a.rows = Number(argv[++i]);
    else if (t === '--fps' && argv[i + 1]) a.fps = Number(argv[++i]);
    else if (t === '--out' && argv[i + 1]) a.outDir = argv[++i];
    else if (t === '--smooth') a.pixelated = false;
    else if (t === '--tile') a.tileMode = true;
    else if (t === '--quit') a.quit = true;
    else if (!t.startsWith('--') && !a.filePath) a.filePath = t;
  }
  return a;
}

function reqJson(method, urlStr, body = null) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const payload = body ? JSON.stringify(body) : null;
    const req = http.request({
      hostname: u.hostname, port: u.port, path: u.pathname, method, timeout: 20000,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}
    }, (res) => {
      let raw = ''; res.on('data', (c) => { raw += c; });
      res.on('end', () => { try { resolve({ status: res.statusCode, data: JSON.parse(raw) }); } catch { resolve({ status: res.statusCode, data: raw }); } });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function getServer() {
  if (!fs.existsSync(STATE_FILE)) return null;
  try {
    const s = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
    const r = await reqJson('GET', `http://127.0.0.1:${s.port}/health`);
    if (r.status === 200 && r.data?.ok) return { port: s.port, ready: r.data.ready };
  } catch {}
  return null;
}

async function ensureRunning() {
  const ex = await getServer();
  if (ex && ex.ready) return ex.port;
  if (!ex) {
    const exe = ELECTRON_CANDIDATES.find((p) => fs.existsSync(p));
    if (!exe) throw new Error('Electron binary not found');
    const child = spawn(exe, [path.join(SKILL_ROOT, 'app', 'main.cjs')], { cwd: SKILL_ROOT, detached: true, stdio: 'ignore', windowsHide: false });
    child.unref();
  }
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) {
    const s = await getServer();
    if (s && s.ready) return s.port;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for Electron 2D Vision');
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.quit) {
    const s = await getServer();
    if (s) await reqJson('POST', `http://127.0.0.1:${s.port}/api/quit`, {});
    console.log(JSON.stringify({ ok: true }));
    return;
  }
  if (!args.filePath) {
    console.error('Usage: node inspect_2d.mjs <sprite.png|svg|jpg> [--cols N] [--rows M] [--tile] [--smooth] [--out dir]');
    process.exit(1);
  }
  const port = await ensureRunning();
  const r = await reqJson('POST', `http://127.0.0.1:${port}/api/inspect`, {
    filePath: path.resolve(args.filePath),
    cols: args.cols, rows: args.rows, fps: args.fps,
    pixelated: args.pixelated, tileMode: args.tileMode, outDir: args.outDir
  });
  console.log(JSON.stringify(r.data, null, 2));
  process.exit(r.status === 200 && r.data?.ok ? 0 : 1);
}
main().catch((e) => { console.error(JSON.stringify({ ok: false, error: e.message })); process.exit(1); });
