#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const BASE = process.env.VYSTRA_API_BASE || 'https://api.vis-code.com';
const API_KEY = process.env.VYSTRA_API_KEY || '';
const SESSION_TOKEN = process.env.VYSTRA_SESSION_TOKEN || '';

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const hasFlag = (flag) => args.includes(flag);

function authHeaders(extra = {}) {
  const h = { ...extra };
  if (API_KEY) h['X-Api-Key'] = API_KEY;
  else if (SESSION_TOKEN) h['Authorization'] = `Bearer ${SESSION_TOKEN}`;
  return h;
}

async function apiJson(method, endpoint, body = null) {
  const opts = { method, headers: authHeaders(body ? { 'Content-Type': 'application/json' } : {}) };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(`${BASE}${endpoint}`, opts);
  const txt = await r.text();
  try { return { status: r.status, data: JSON.parse(txt) }; }
  catch { return { status: r.status, data: { raw: txt.slice(0, 300) } }; }
}

(async () => {
  if (hasFlag('--check-api')) {
    const [stats, pubkey, platforms] = await Promise.all([
      apiJson('GET', '/api/stats'),
      apiJson('GET', '/api/licenses/pubkey'),
      apiJson('GET', '/api/platforms'),
    ]);
    console.log(JSON.stringify({
      ok: stats.status < 500 && pubkey.status < 500,
      base: BASE,
      stats: stats.data,
      hasPubKey: Boolean(pubkey.data && (pubkey.data.publicKey || pubkey.data.pubkey || pubkey.status === 200)),
      platformsStatus: platforms.status,
    }, null, 2));
    return;
  }

  if (hasFlag('--list-my-games')) {
    if (!API_KEY && !SESSION_TOKEN) {
      console.error(JSON.stringify({ ok: false, error: 'Set VYSTRA_API_KEY or VYSTRA_SESSION_TOKEN first.' }));
      process.exit(1);
    }
    const res = await apiJson('GET', '/api/my/games');
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (hasFlag('--pack')) {
    const srcDir = getArg('--pack');
    const outZip = getArg('--out');
    if (!srcDir || !outZip || !fs.existsSync(srcDir)) {
      console.error(JSON.stringify({ ok: false, error: 'Invalid --pack <dir> or --out <zip>' }));
      process.exit(1);
    }
    fs.mkdirSync(path.dirname(outZip), { recursive: true });
    if (fs.existsSync(outZip)) fs.unlinkSync(outZip);
    // Clean ZIP via PowerShell Compress-Archive excluding node_modules/.git/tmp
    const ps = `$items = Get-ChildItem -Path '${srcDir.replace(/'/g, "''")}' | Where-Object { $_.Name -notin @('node_modules','.git','tmp','dist_tmp') }; Compress-Archive -Path $items.FullName -DestinationPath '${outZip.replace(/'/g, "''")}' -CompressionLevel Optimal`;
    execFileSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'pipe' });
    const st = fs.statSync(outZip);
    console.log(JSON.stringify({ ok: true, action: 'pack', srcDir, outZip, sizeBytes: st.size }, null, 2));
    return;
  }

  if (hasFlag('--create-game')) {
    const payload = {
      name: getArg('--name', 'Vystra Game'),
      publisher: getArg('--publisher', 'Vystra Studio'),
      mini_description: getArg('--desc', 'Built with Vystra Engine'),
      priceCents: Number(getArg('--price-cents', '0')),
    };
    if (hasFlag('--dry-run')) {
      console.log(JSON.stringify({ ok: true, dryRun: true, endpoint: `${BASE}/api/upload`, payload }, null, 2));
      return;
    }
    const res = await apiJson('POST', '/api/upload', payload);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (hasFlag('--register-build')) {
    const gameId = getArg('--game-id');
    const payload = {
      platform: getArg('--platform', 'windows'),
      version: getArg('--version', '1.0.0'),
      executable: getArg('--exe', 'Game.exe'),
      notes: getArg('--notes', 'Release build'),
    };
    if (hasFlag('--dry-run')) {
      console.log(JSON.stringify({ ok: true, dryRun: true, endpoint: `${BASE}/api/games/${gameId}/platforms`, payload }, null, 2));
      return;
    }
    const res = await apiJson('POST', `/api/games/${encodeURIComponent(gameId)}/platforms`, payload);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (hasFlag('--upload-zip')) {
    const gameId = getArg('--game-id');
    const zipPath = getArg('--zip');
    if (!gameId || !zipPath || !fs.existsSync(zipPath)) {
      console.error(JSON.stringify({ ok: false, error: 'Missing --game-id or valid --zip file' }));
      process.exit(1);
    }
    if (hasFlag('--dry-run')) {
      console.log(JSON.stringify({ ok: true, dryRun: true, endpoint: `${BASE}/api/games/${gameId}/files/upload`, zipPath, sizeBytes: fs.statSync(zipPath).size }, null, 2));
      return;
    }
    const form = new FormData();
    const buf = fs.readFileSync(zipPath);
    form.append('file', new Blob([buf], { type: 'application/zip' }), path.basename(zipPath));
    const r = await fetch(`${BASE}/api/games/${encodeURIComponent(gameId)}/files/upload`, {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    });
    console.log(JSON.stringify({ status: r.status, body: await r.text() }, null, 2));
    return;
  }

  console.log('Usage: publish_vystra.mjs --check-api | --list-my-games | --pack <dir> --out <zip> | --create-game ... | --register-build ... | --upload-zip ...');
})();
