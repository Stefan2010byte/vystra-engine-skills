const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

// Generic Electron Automated Playtest Runner
// Usage: electron runner.cjs --scenario=<scenario.json> [--out=<dir>] [--keep-open]

function parseArgs(argv) {
  const opts = { scenario: null, outDir: null, keepOpen: false };
  for (const a of argv) {
    if (a.startsWith('--scenario=')) opts.scenario = a.slice('--scenario='.length);
    else if (a.startsWith('--out=')) opts.outDir = a.slice('--out='.length);
    else if (a === '--keep-open') opts.keepOpen = true;
  }
  return opts;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg'
};

function startStaticServer(mounts) {
  // mounts: [{ prefix: '/three/', dir: '...' }, { prefix: '/', dir: '...' }]
  // Optional special mapDir for flat filename lookup (e.g. KayKit ready_models)
  return new Promise((resolve) => {
    const flatMaps = new Map();
    for (const m of mounts) {
      if (m.flatScanRoot && fs.existsSync(m.flatScanRoot)) {
        const map = new Map();
        for (const sub of fs.readdirSync(m.flatScanRoot)) {
          if (m.flatPrefix && !sub.startsWith(m.flatPrefix)) continue;
          const filesDir = path.join(m.flatScanRoot, sub, 'files');
          if (!fs.existsSync(filesDir)) continue;
          for (const f of fs.readdirSync(filesDir)) {
            if (f.toLowerCase().endsWith('.glb')) map.set(f, path.join(filesDir, f));
          }
        }
        flatMaps.set(m.prefix, map);
      }
    }

    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let filePath = null;
      for (const m of mounts) {
        if (!urlPath.startsWith(m.prefix)) continue;
        if (m.singleFile && urlPath === m.prefix) {
          filePath = m.singleFile;
          break;
        }
        if (flatMaps.has(m.prefix)) {
          const fname = urlPath.slice(m.prefix.length);
          filePath = flatMaps.get(m.prefix).get(fname) || null;
          break;
        }
        if (m.dir) {
          const rel = urlPath.slice(m.prefix.length) || 'index.html';
          filePath = path.join(m.dir, rel);
          break;
        }
      }
      if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        return res.end('Not found: ' + urlPath);
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

async function execInTarget(win, frameSelector, code) {
  if (!frameSelector) {
    return win.webContents.executeJavaScript(`(async () => { ${code} })()`);
  }
  const wrapped = `
    (async () => {
      const fr = document.querySelector(${JSON.stringify(frameSelector)});
      if (!fr || !fr.contentWindow || !fr.contentDocument) throw new Error('Frame not found: ' + ${JSON.stringify(frameSelector)});
      const win = fr.contentWindow;
      const doc = fr.contentDocument;
      ${code}
    })()
  `;
  return win.webContents.executeJavaScript(wrapped);
}

app.whenReady().then(async () => {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.scenario || !fs.existsSync(opts.scenario)) {
    console.error(JSON.stringify({ ok: false, error: 'Missing or invalid --scenario=<file.json>' }));
    app.exit(1);
    return;
  }

  const scenario = JSON.parse(fs.readFileSync(opts.scenario, 'utf8'));
  const outDir = opts.outDir || path.join(os.tmpdir(), 'electron-game-tester-out', (scenario.name || 'playtest').replace(/[^a-zA-Z0-9_-]/g, '_'));
  fs.mkdirSync(outDir, { recursive: true });

  let targetUrl = scenario.url || null;
  let srv = null;
  if (!targetUrl && scenario.mounts) {
    srv = await startStaticServer(scenario.mounts);
    const entry = scenario.entry || '/';
    targetUrl = `http://127.0.0.1:${srv.port}${entry.startsWith('/') ? entry : '/' + entry}`;
  }

  const consoleErrors = [];
  const networkFailures = [];
  const stepResults = [];

  const win = new BrowserWindow({
    width: scenario.width || 1366,
    height: scenario.height || 768,
    title: `Game Tester · ${scenario.name || 'Playtest'}`,
    backgroundColor: '#0e1117',
    webPreferences: { contextIsolation: false, nodeIntegration: false }
  });
  win.setMenuBarVisibility(false);

  win.webContents.on('console-message', (_ev, level, message, line, sourceId) => {
    if (level >= 3) {
      consoleErrors.push({ message, line, sourceId });
    }
  });
  win.webContents.on('render-process-gone', (_ev, details) => {
    consoleErrors.push({ message: 'Renderer crashed: ' + JSON.stringify(details) });
  });
  win.webContents.session.webRequest.onCompleted((details) => {
    if (details.statusCode >= 400) {
      networkFailures.push({ url: details.url, statusCode: details.statusCode });
    }
  });

  await win.loadURL(targetUrl);
  await new Promise((r) => setTimeout(r, scenario.bootWaitMs || 1500));

  // Measure real FPS over 600ms
  const fps = await win.webContents.executeJavaScript(`
    new Promise((resolve) => {
      let frames = 0;
      const t0 = performance.now();
      function step() {
        frames++;
        const dt = performance.now() - t0;
        if (dt >= 600) resolve(Math.round((frames * 1000) / dt));
        else requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    })
  `);

  // Execute scenario steps
  for (let i = 0; i < (scenario.steps || []).length; i++) {
    const s = scenario.steps[i];
    const res = { index: i + 1, name: s.name || s.action, ok: true, detail: null, screenshot: null };
    try {
      if (s.action === 'wait') {
        await new Promise((r) => setTimeout(r, s.ms || 500));
      } else if (s.action === 'click') {
        const clicked = await execInTarget(win, s.frame, `
          const d = typeof doc !== 'undefined' ? doc : document;
          const el = d.querySelector(${JSON.stringify(s.selector)});
          if (!el) throw new Error('Element not found: ' + ${JSON.stringify(s.selector)});
          el.click();
          return el.textContent?.trim()?.slice(0, 60) || 'clicked';
        `);
        res.detail = clicked;
      } else if (s.action === 'eval') {
        res.detail = await execInTarget(win, s.frame, s.code);
      } else if (s.action === 'assertText') {
        const txt = await execInTarget(win, s.frame, `
          const d = typeof doc !== 'undefined' ? doc : document;
          const el = d.querySelector(${JSON.stringify(s.selector)});
          if (!el) throw new Error('Element not found: ' + ${JSON.stringify(s.selector)});
          return el.textContent.trim();
        `);
        res.detail = txt;
        if (s.contains && !txt.includes(s.contains)) {
          throw new Error(`Expected "${txt}" to contain "${s.contains}"`);
        }
        if (s.notEquals && txt === s.notEquals) {
          throw new Error(`Expected "${txt}" to differ from "${s.notEquals}"`);
        }
      } else if (s.action === 'key') {
        win.webContents.sendInputEvent({ type: 'keyDown', keyCode: s.key });
        await new Promise((r) => setTimeout(r, s.holdMs || 180));
        win.webContents.sendInputEvent({ type: 'keyUp', keyCode: s.key });
        res.detail = `Pressed ${s.key}`;
      } else if (s.action === 'screenshot') {
        const fname = s.file || `step_${String(i + 1).padStart(2, '0')}.png`;
        const dest = path.join(outDir, fname);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(dest, img.toPNG());
        res.screenshot = dest;
      }

      if (s.waitAfterMs) await new Promise((r) => setTimeout(r, s.waitAfterMs));
      if (s.screenshot && s.action !== 'screenshot') {
        const dest = path.join(outDir, s.screenshot);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(dest, img.toPNG());
        res.screenshot = dest;
      }
    } catch (err) {
      res.ok = false;
      res.error = err.message || String(err);
    }
    stepResults.push(res);
  }

  const allPassed = stepResults.every((r) => r.ok) && consoleErrors.length === 0 && networkFailures.length === 0;
  const report = {
    ok: allPassed,
    status: allPassed ? 'PASS' : 'FAIL',
    scenario: scenario.name || path.basename(opts.scenario),
    fps,
    consoleErrorCount: consoleErrors.length,
    networkFailureCount: networkFailures.length,
    consoleErrors,
    networkFailures,
    stepsPassed: stepResults.filter((r) => r.ok).length,
    stepsTotal: stepResults.length,
    steps: stepResults,
    outDir,
    timestamp: new Date().toISOString()
  };

  const reportPath = path.join(outDir, 'playtest_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify({ ...report, reportPath }, null, 2));

  if (!opts.keepOpen) {
    if (srv) srv.server.close();
    app.exit(allPassed ? 0 : 1);
  }
});
