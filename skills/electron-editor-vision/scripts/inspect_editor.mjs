#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};

const forcedPort = getArg('--port');
const outDir = getArg('--out', path.join(os.tmpdir(), 'electron-editor-vision-out'));
fs.mkdirSync(outDir, { recursive: true });

async function discoverPort() {
  if (forcedPort) return Number(forcedPort);
  for (let p = 47890; p <= 47910; p++) {
    try {
      const r = await fetch(`http://127.0.0.1:${p}/api/status`, { signal: AbortSignal.timeout(700) });
      if (r.ok) return p;
    } catch {}
  }
  return null;
}

(async () => {
  const port = await discoverPort();
  if (!port) {
    console.error(JSON.stringify({ ok: false, error: 'Vystra Engine not reachable on ports 47890-47910.' }, null, 2));
    process.exit(1);
  }
  const base = `http://127.0.0.1:${port}`;
  const [status, uiList, library, snap] = await Promise.all([
    fetch(`${base}/api/status`).then((r) => r.json()).catch(() => ({})),
    fetch(`${base}/api/ui/list`).then((r) => r.json()).catch(() => ({ layers: [] })),
    fetch(`${base}/api/library/ready`).then((r) => r.json()).catch(() => ({ models: [] })),
    fetch(`${base}/api/vision/snapshot?preset=current`).then((r) => r.json()).catch(() => ({})),
  ]);

  const evalRes = await fetch(`${base}/api/scene/eval`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: `
        const isPlayMode = Array.from(document.querySelectorAll('button')).some(b => b.offsetWidth > 0 && (b.textContent || '').includes('Stop'));
        let meshCount = 0, missingTex = 0, plasticMats = 0, instancedCount = 0;
        const sampleObjects = [];
        const box = new THREE.Box3();
        const sz = new THREE.Vector3();
        scene.traverse((o) => {
          if (!o.visible) return;
          if (o.isInstancedMesh) instancedCount += o.count || 0;
          if (o.isMesh && !o.isInstancedMesh) {
            const n = o.name || '';
            if (/(gizmo|helper|selection|cursor|dust|cloud|sky|sprite)/i.test(n)) return;
            meshCount++;
            const mats = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of mats) {
              if (m && m.isMeshStandardMaterial) {
                if (!m.map) missingTex++;
                if (!m.roughnessMap && m.roughness < 0.65 && m.metalness < 0.2) plasticMats++;
              }
            }
            if (sampleObjects.length < 30 && n) {
              box.setFromObject(o);
              if (!box.isEmpty()) {
                box.getSize(sz);
                sampleObjects.push({
                  name: n,
                  pos: [Number(o.position.x.toFixed(2)), Number(o.position.y.toFixed(2)), Number(o.position.z.toFixed(2))],
                  sizeM: [Number(sz.x.toFixed(2)), Number(sz.y.toFixed(2)), Number(sz.z.toFixed(2))],
                  minY: Number(box.min.y.toFixed(2))
                });
              }
            }
          }
        });
        const scatterStats = vystra && vystra.scatterBrush ? vystra.scatterBrush.getStats() : null;
        return {
          mode: isPlayMode ? 'play' : 'editor',
          hasEnvironmentIBL: Boolean(scene.environment),
          toneMapping: engine && engine.renderer ? engine.renderer.toneMapping : null,
          exposure: engine && engine.renderer ? Number(engine.renderer.toneMappingExposure.toFixed(2)) : null,
          cameraPos: [Number(camera.position.x.toFixed(2)), Number(camera.position.y.toFixed(2)), Number(camera.position.z.toFixed(2))],
          meshCount,
          instancedCount,
          missingTextureMeshes: missingTex,
          plasticRoughnessMaterials: plasticMats,
          scatterStats,
          sampleObjects
        };
      `
    })
  }).then((r) => r.json());

  const res = evalRes.result || {};
  const viewportFile = path.join(outDir, 'editor_viewport.jpg');
  const snapDataUrl = snap?.dataUrl || snap?.image || null;
  let savedViewport = null;
  if (snapDataUrl && typeof snapDataUrl === 'string') {
    const b64 = snapDataUrl.replace(/^data:image\/\w+;base64,/, '');
    fs.writeFileSync(viewportFile, Buffer.from(b64, 'base64'));
    savedViewport = viewportFile;
  } else if (snap?.filePath && fs.existsSync(snap.filePath)) {
    fs.copyFileSync(snap.filePath, viewportFile);
    savedViewport = viewportFile;
  }

  const report = {
    ok: Boolean(evalRes.ok),
    port,
    project: status.project || null,
    files: { viewport: savedViewport },
    audit: {
      mode: res.mode,
      hasEnvironmentIBL: res.hasEnvironmentIBL,
      toneMapping: res.toneMapping,
      exposure: res.exposure,
      cameraPos: res.cameraPos,
      meshCount: res.meshCount,
      instancedCount: res.instancedCount,
      missingTextureMeshes: res.missingTextureMeshes,
      plasticRoughnessMaterials: res.plasticRoughnessMaterials,
      scatterStats: res.scatterStats,
      readyLibraryCount: Array.isArray(library.models) ? library.models.length : 0,
      uiLayers: (uiList.layers || []).map((l) => ({ id: l.id, mode: l.mode, alwaysVisible: l.alwaysVisible })),
      sampleObjects: res.sampleObjects || [],
    },
  };

  const reportFile = path.join(outDir, 'editor_audit.json');
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
})();
