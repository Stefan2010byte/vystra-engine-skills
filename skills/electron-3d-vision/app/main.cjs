const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

const SERVER_STATE_FILE = path.join(os.tmpdir(), 'electron-3d-vision-server.json');
const DEFAULT_PORT = Number(process.env.VISION_3D_PORT || 47955);

let mainWindow = null;
let rendererReady = false;
let readyWaiters = [];
let httpServer = null;
let serverPort = DEFAULT_PORT;
let currentModelInfo = null;

// Map of token -> directory path for safely serving local 3D models & sibling textures
const assetMounts = new Map();
const pendingRequests = new Map();

const MIME_TYPES = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.obj': 'text/plain; charset=utf-8',
  '.mtl': 'text/plain; charset=utf-8',
  '.stl': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ktx2': 'image/ktx2',
  '.hdr': 'application/octet-stream',
  '.json': 'application/json'
};

function waitForRenderer(timeoutMs = 20000) {
  if (rendererReady) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Timed out waiting for Electron 3D Vision renderer to initialize'));
    }, timeoutMs);
    readyWaiters.push(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function registerAssetFile(filePath) {
  const absPath = path.resolve(filePath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`3D model file not found: ${absPath}`);
  }
  const dir = path.dirname(absPath);
  const fileName = path.basename(absPath);
  const token = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  assetMounts.set(token, dir);
  // Keep mount map bounded
  if (assetMounts.size > 30) {
    const firstKey = assetMounts.keys().next().value;
    assetMounts.delete(firstKey);
  }
  const url = `http://127.0.0.1:${serverPort}/asset/${token}/${encodeURIComponent(fileName)}`;
  return { absPath, fileName, ext: path.extname(fileName).toLowerCase(), url };
}

function httpGetJson(url, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(JSON.parse(data));
          } catch (err) {
            reject(new Error(`Invalid JSON from ${url}: ${err.message}`));
          }
        } else {
          reject(new Error(`HTTP ${res.statusCode} from ${url}`));
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout connecting to ${url}`));
    });
  });
}

function httpPostJson(url, bodyObj, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(bodyObj || {});
    const parsed = new URL(url);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      method: 'POST',
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout posting to ${url}`));
    });
    req.write(payload);
    req.end();
  });
}

async function detectVystraBridge() {
  for (let port = 47890; port <= 47910; port++) {
    try {
      const info = await httpGetJson(`http://127.0.0.1:${port}/api/scene`, 350);
      return { connected: true, port, baseUrl: `http://127.0.0.1:${port}`, scenePreview: info };
    } catch {
      // keep scanning
    }
  }
  return { connected: false, port: null, baseUrl: null };
}

function saveDataUrlPng(dataUrl, destPath) {
  const prefix = 'data:image/png;base64,';
  const base64 = dataUrl.startsWith(prefix) ? dataUrl.slice(prefix.length) : dataUrl;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, Buffer.from(base64, 'base64'));
  return destPath;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error(`Invalid JSON body: ${err.message}`));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, obj) {
  const str = JSON.stringify(obj, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(str);
}

async function runInspectInRenderer(options) {
  await waitForRenderer();
  if (!mainWindow || mainWindow.isDestroyed()) {
    throw new Error('Electron 3D Vision window is closed');
  }
  if (options.bringToFront !== false) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
  }

  const asset = registerAssetFile(options.filePath);
  const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const rendererResult = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error('Renderer inspect timed out after 30s'));
    }, 30000);

    pendingRequests.set(requestId, (resPayload) => {
      clearTimeout(timer);
      if (resPayload.error) {
        reject(new Error(resPayload.error));
      } else {
        resolve(resPayload);
      }
    });

    mainWindow.webContents.send('inspect-request', {
      requestId,
      modelUrl: asset.url,
      fileName: asset.fileName,
      filePath: asset.absPath,
      ext: asset.ext,
      scale: typeof options.scale === 'number' ? options.scale : 1,
      targetHeight: typeof options.targetHeight === 'number' ? options.targetHeight : null,
      targetWidth: typeof options.targetWidth === 'number' ? options.targetWidth : null,
      targetDepth: typeof options.targetDepth === 'number' ? options.targetDepth : null,
      showMannequin: options.showMannequin !== false,
      showGrid: options.showGrid !== false,
      showBBox: options.showBBox !== false,
      showWireframe: Boolean(options.showWireframe),
      showNormals: Boolean(options.showNormals),
      captureImages: options.captureImages !== false
    });
  });

  const safeModelSlug = path.basename(asset.fileName, asset.ext).replace(/[^a-zA-Z0-9_-]/g, '_') || 'model';
  const outDir = options.outDir
    ? path.resolve(options.outDir)
    : path.join(os.tmpdir(), 'electron-3d-vision-out', safeModelSlug);
  fs.mkdirSync(outDir, { recursive: true });

  const files = {};
  if (rendererResult.contactSheetDataUrl) {
    files.contactSheet = saveDataUrlPng(rendererResult.contactSheetDataUrl, path.join(outDir, 'contact_sheet.png'));
  }
  if (rendererResult.heroIsoDataUrl) {
    files.heroIso = saveDataUrlPng(rendererResult.heroIsoDataUrl, path.join(outDir, 'hero_iso.png'));
  }
  if (rendererResult.wireframeDataUrl) {
    files.wireframe = saveDataUrlPng(rendererResult.wireframeDataUrl, path.join(outDir, 'wireframe_iso.png'));
  }

  const vystra = await detectVystraBridge();
  const report = {
    ok: true,
    model: {
      fileName: asset.fileName,
      filePath: asset.absPath,
      ext: asset.ext
    },
    metrics: rendererResult.metrics,
    scaleCheck: rendererResult.scaleCheck,
    vystra: {
      connected: vystra.connected,
      port: vystra.port,
      unitConvention: '1 unit = 1 meter (Vystra Player = 1.80m tall, Eye Height = 1.75m)'
    },
    files,
    outDir,
    timestamp: new Date().toISOString()
  };

  const reportPath = path.join(outDir, 'report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  report.files.report = reportPath;

  currentModelInfo = report;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('vystra-status-update', { connected: vystra.connected, port: vystra.port });
  }
  return report;
}

function startHttpServer(portToTry = DEFAULT_PORT) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const parsed = new URL(req.url, `http://127.0.0.1:${portToTry}`);
        const pathname = parsed.pathname;

        if (req.method === 'OPTIONS') {
          res.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type'
          });
          return res.end();
        }

        if (req.method === 'GET' && pathname === '/health') {
          const vystra = await detectVystraBridge();
          return sendJson(res, 200, {
            ok: true,
            pid: process.pid,
            port: serverPort,
            ready: rendererReady,
            vystraConnected: vystra.connected,
            vystraPort: vystra.port,
            currentModel: currentModelInfo?.model || null
          });
        }

        if (req.method === 'GET' && pathname.startsWith('/asset/')) {
          const rest = pathname.slice('/asset/'.length);
          const slashIdx = rest.indexOf('/');
          if (slashIdx < 0) {
            res.writeHead(400);
            return res.end('Bad asset path');
          }
          const token = rest.slice(0, slashIdx);
          const relPath = decodeURIComponent(rest.slice(slashIdx + 1));
          const baseDir = assetMounts.get(token);
          if (!baseDir) {
            res.writeHead(404);
            return res.end('Unknown asset mount');
          }
          const targetPath = path.resolve(baseDir, relPath);
          if (!targetPath.startsWith(path.resolve(baseDir))) {
            res.writeHead(403);
            return res.end('Path traversal blocked');
          }
          if (!fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
            res.writeHead(404);
            return res.end('Asset file not found');
          }
          const ext = path.extname(targetPath).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Access-Control-Allow-Origin': '*'
          });
          return fs.createReadStream(targetPath).pipe(res);
        }

        if (req.method === 'POST' && pathname === '/api/inspect') {
          const body = await readJsonBody(req);
          if (!body.filePath) {
            return sendJson(res, 400, { ok: false, error: 'Missing required field: filePath' });
          }
          const result = await runInspectInRenderer(body);
          return sendJson(res, 200, result);
        }

        if (req.method === 'GET' && pathname === '/api/vystra/status') {
          const vystra = await detectVystraBridge();
          return sendJson(res, 200, vystra);
        }

        if (req.method === 'GET' && pathname === '/api/vystra/inspect-scene') {
          const vystra = await detectVystraBridge();
          if (!vystra.connected) {
            return sendJson(res, 503, { ok: false, error: 'Vystra Engine is not running (checked ports 47890-47910)' });
          }
          const sceneInspect = await httpGetJson(`${vystra.baseUrl}/api/scene/inspect`, 8000);
          return sendJson(res, 200, { ok: true, vystraPort: vystra.port, sceneInspect });
        }

        if (req.method === 'POST' && pathname === '/api/vystra/spawn') {
          const body = await readJsonBody(req);
          const vystra = await detectVystraBridge();
          if (!vystra.connected) {
            return sendJson(res, 503, { ok: false, error: 'Vystra Engine is not running (checked ports 47890-47910)' });
          }
          const result = await httpPostJson(`${vystra.baseUrl}/api/scene/eval`, {
            code: body.code
          }, 12000);
          return sendJson(res, 200, { ok: true, vystraPort: vystra.port, result });
        }

        if (req.method === 'POST' && pathname === '/api/quit') {
          sendJson(res, 200, { ok: true, message: 'Shutting down Electron 3D Vision' });
          setTimeout(() => app.quit(), 150);
          return;
        }

        sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${pathname}` });
      } catch (err) {
        sendJson(res, 500, { ok: false, error: err.message || String(err) });
      }
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && portToTry < DEFAULT_PORT + 15) {
        resolve(startHttpServer(portToTry + 1));
      } else {
        reject(err);
      }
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
    width: 1280,
    height: 820,
    minWidth: 860,
    minHeight: 600,
    title: 'Electron 3D Vision — Live Model Inspector & Vystra Scale Studio',
    backgroundColor: '#0e1117',
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer.html'));

  mainWindow.on('closed', () => {
    mainWindow = null;
    rendererReady = false;
  });
}

ipcMain.on('renderer-ready', () => {
  rendererReady = true;
  while (readyWaiters.length) {
    const fn = readyWaiters.shift();
    try { fn(); } catch {}
  }
});

ipcMain.on('inspect-response', (_event, payload) => {
  const cb = pendingRequests.get(payload.requestId);
  if (cb) {
    pendingRequests.delete(payload.requestId);
    cb(payload);
  }
});

ipcMain.handle('open-file-dialog', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: '3D-Modell öffnen (.glb, .gltf, .obj, .stl)',
    properties: ['openFile'],
    filters: [
      { name: '3D Models', extensions: ['glb', 'gltf', 'obj', 'stl'] },
      { name: 'All Files', extensions: ['*'] }
    ]
  });
  if (res.canceled || !res.filePaths.length) return null;
  const asset = registerAssetFile(res.filePaths[0]);
  return asset;
});

ipcMain.handle('vystra-status', async () => {
  return detectVystraBridge();
});

app.whenReady().then(async () => {
  await startHttpServer(DEFAULT_PORT);
  createWindow();

  // If launched with --file=<path>, load it immediately in the live window
  const fileArg = process.argv.find((a) => a.startsWith('--file='));
  if (fileArg) {
    const filePath = fileArg.slice('--file='.length);
    try {
      await runInspectInRenderer({ filePath, captureImages: false });
    } catch (err) {
      console.error('Initial load failed:', err.message);
    }
  }
});

app.on('window-all-closed', () => {
  try {
    if (fs.existsSync(SERVER_STATE_FILE)) {
      const state = JSON.parse(fs.readFileSync(SERVER_STATE_FILE, 'utf8'));
      if (state.pid === process.pid) fs.unlinkSync(SERVER_STATE_FILE);
    }
  } catch {}
  if (httpServer) httpServer.close();
  app.quit();
});
