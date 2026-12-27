const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

const SERVER_STATE_FILE = path.join(os.tmpdir(), 'electron-2d-vision-server.json');
const DEFAULT_PORT = Number(process.env.VISION_2D_PORT || 47975);

let mainWindow = null;
let rendererReady = false;
let readyWaiters = [];
let httpServer = null;
let serverPort = DEFAULT_PORT;

const assetMounts = new Map();
const pendingRequests = new Map();

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif'
};

function waitForRenderer(timeoutMs = 15000) {
  if (rendererReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Timed out waiting for 2D Vision renderer')), timeoutMs);
    readyWaiters.push(() => { clearTimeout(t); resolve(); });
  });
}

function registerAssetFile(filePath) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) throw new Error(`2D asset not found: ${absPath}`);
  const dir = path.dirname(absPath);
  const fileName = path.basename(absPath);
  const token = `a_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  assetMounts.set(token, dir);
  if (assetMounts.size > 30) assetMounts.delete(assetMounts.keys().next().value);
  return {
    absPath,
    fileName,
    ext: path.extname(fileName).toLowerCase(),
    url: `http://127.0.0.1:${serverPort}/asset/${token}/${encodeURIComponent(fileName)}`
  };
}

function saveDataUrlPng(dataUrl, destPath) {
  const prefix = 'data:image/png;base64,';
  const b64 = dataUrl.startsWith(prefix) ? dataUrl.slice(prefix.length) : dataUrl;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, Buffer.from(b64, 'base64'));
  return destPath;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
    });
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(obj, null, 2));
}

async function runInspect(options) {
  await waitForRenderer();
  if (!mainWindow || mainWindow.isDestroyed()) throw new Error('2D Vision window closed');
  if (options.bringToFront !== false) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
  }

  const asset = registerAssetFile(options.filePath);
  const requestId = `r2d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  const resPayload = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('2D renderer inspect timed out'));
    }, 20000);
    pendingRequests.set(requestId, (p) => {
      clearTimeout(timer);
      if (p.error) reject(new Error(p.error));
      else resolve(p);
    });
    mainWindow.webContents.send('inspect-request', {
      requestId,
      assetUrl: asset.url,
      fileName: asset.fileName,
      ext: asset.ext,
      cols: Number(options.cols || 1),
      rows: Number(options.rows || 1),
      fps: Number(options.fps || 8),
      pixelated: Boolean(options.pixelated),
      tileMode: Boolean(options.tileMode)
    });
  });

  const slug = path.basename(asset.fileName, asset.ext).replace(/[^a-zA-Z0-9_-]/g, '_') || 'asset2d';
  const outDir = options.outDir ? path.resolve(options.outDir) : path.join(os.tmpdir(), 'electron-2d-vision-out', slug);
  fs.mkdirSync(outDir, { recursive: true });

  const files = {};
  if (resPayload.contactSheetDataUrl) {
    files.contactSheet = saveDataUrlPng(resPayload.contactSheetDataUrl, path.join(outDir, 'contact_sheet_2d.png'));
  }
  const report = {
    ok: true,
    asset: { fileName: asset.fileName, filePath: asset.absPath, ext: asset.ext },
    metrics: resPayload.metrics,
    checks: resPayload.checks,
    files,
    outDir,
    timestamp: new Date().toISOString()
  };
  const reportPath = path.join(outDir, 'report_2d.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  report.files.report = reportPath;
  return report;
}

function startServer(portToTry = DEFAULT_PORT) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const parsed = new URL(req.url, `http://127.0.0.1:${portToTry}`);
        const pathname = parsed.pathname;
        if (req.method === 'GET' && pathname === '/health') {
          return sendJson(res, 200, { ok: true, pid: process.pid, port: serverPort, ready: rendererReady });
        }
        if (req.method === 'GET' && pathname.startsWith('/asset/')) {
          const rest = pathname.slice('/asset/'.length);
          const idx = rest.indexOf('/');
          const token = rest.slice(0, idx);
          const rel = decodeURIComponent(rest.slice(idx + 1));
          const dir = assetMounts.get(token);
          if (!dir) { res.writeHead(404); return res.end('Not mounted'); }
          const target = path.resolve(dir, rel);
          if (!target.startsWith(path.resolve(dir)) || !fs.existsSync(target)) { res.writeHead(404); return res.end('Not found'); }
          const ext = path.extname(target).toLowerCase();
          res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
          return fs.createReadStream(target).pipe(res);
        }
        if (req.method === 'POST' && pathname === '/api/inspect') {
          const body = await readJsonBody(req);
          if (!body.filePath) return sendJson(res, 400, { ok: false, error: 'Missing filePath' });
          const result = await runInspect(body);
          return sendJson(res, 200, result);
        }
        if (req.method === 'POST' && pathname === '/api/quit') {
          sendJson(res, 200, { ok: true });
          setTimeout(() => app.quit(), 120);
          return;
        }
        sendJson(res, 404, { ok: false, error: 'Unknown endpoint' });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message || String(err) });
      }
    });
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && portToTry < DEFAULT_PORT + 15) resolve(startServer(portToTry + 1));
      else reject(err);
    });
    server.listen(portToTry, '127.0.0.1', () => {
      serverPort = portToTry;
      httpServer = server;
      fs.writeFileSync(SERVER_STATE_FILE, JSON.stringify({ port: serverPort, pid: process.pid }, null, 2), 'utf8');
      resolve(serverPort);
    });
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 780,
    title: 'Electron 2D Vision — Live Sprite, Tile & UI Inspector',
    backgroundColor: '#0e1117',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer.html'));
  mainWindow.on('closed', () => { mainWindow = null; rendererReady = false; });
}

ipcMain.on('renderer-ready', () => {
  rendererReady = true;
  while (readyWaiters.length) { try { readyWaiters.shift()(); } catch {} }
});
ipcMain.on('inspect-response', (_ev, payload) => {
  const cb = pendingRequests.get(payload.requestId);
  if (cb) { pendingRequests.delete(payload.requestId); cb(payload); }
});
ipcMain.handle('open-file-dialog', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: '2D-Asset / Sprite öffnen (.png, .svg, .jpg, .webp)',
    properties: ['openFile'],
    filters: [{ name: '2D Images', extensions: ['png', 'svg', 'jpg', 'jpeg', 'webp'] }]
  });
  if (res.canceled || !res.filePaths.length) return null;
  return registerAssetFile(res.filePaths[0]);
});

app.whenReady().then(async () => {
  await startServer(DEFAULT_PORT);
  createWindow();
});
app.on('window-all-closed', () => {
  try {
    if (fs.existsSync(SERVER_STATE_FILE)) {
      const s = JSON.parse(fs.readFileSync(SERVER_STATE_FILE, 'utf8'));
      if (s.pid === process.pid) fs.unlinkSync(SERVER_STATE_FILE);
    }
  } catch {}
  if (httpServer) httpServer.close();
  app.quit();
});
