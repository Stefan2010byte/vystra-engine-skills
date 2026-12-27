#!/usr/bin/env node
const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const forcedPort = getArg('--port');
const doOptimize = args.includes('--optimize');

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
  const res = await fetch(`${base}/api/scene/eval`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: `
        return await new Promise((resolve) => {
          let frames = 0;
          const t0 = performance.now();
          const step = () => {
            frames++;
            const elapsed = performance.now() - t0;
            if (elapsed < 900) { requestAnimationFrame(step); return; }
            const fps = Math.round((frames / elapsed) * 1000);
            const info = engine && engine.renderer ? engine.renderer.info : null;
            const drawCalls = info ? info.render.calls : 0;
            const triangles = info ? info.render.triangles : 0;
            const geometries = info ? info.memory.geometries : 0;
            const textures = info ? info.memory.textures : 0;

            let lightsTotal = 0, shadowLights = 0, unculledMeshes = 0, instancedMeshes = 0, totalInstances = 0;
            let optFixed = 0;
            scene.traverse((o) => {
              if (!o.visible) return;
              if (o.isLight) {
                lightsTotal++;
                if (o.castShadow) {
                  shadowLights++;
                  if (${doOptimize ? 'true' : 'false'} && shadowLights > 2 && o.isPointLight) {
                    o.castShadow = false;
                    optFixed++;
                  }
                }
              }
              if (o.isInstancedMesh) {
                instancedMeshes++;
                totalInstances += o.count || 0;
              } else if (o.isMesh && o.frustumCulled === false) {
                unculledMeshes++;
              }
            });

            if (${doOptimize ? 'true' : 'false'} && vystra && vystra.calibrateRealism) {
              vystra.calibrateRealism();
            }

            let score = 100;
            const issues = [];
            if (fps < 35) { score -= 35; issues.push('Critical FPS (' + fps + ' FPS < 35)'); }
            else if (fps < 55) { score -= 12; issues.push('Below 55 FPS (' + fps + ' FPS)'); }
            if (drawCalls > 350) { score -= 25; issues.push('High Draw Calls (' + drawCalls + ' > 350) — batch props into InstancedMesh!'); }
            else if (drawCalls > 180) { score -= 10; issues.push('Moderate Draw Calls (' + drawCalls + ')'); }
            if (triangles > 1800000) { score -= 20; issues.push('Very high triangles (' + triangles + ')'); }
            if (shadowLights > 2) { score -= (shadowLights - 2) * 8; issues.push('Too many shadow-casting lights (' + shadowLights + ', recommended <= 2)'); }
            if (textures > 120) { score -= 10; issues.push('High GPU texture count (' + textures + ')'); }

            resolve({
              fps,
              score: Math.max(0, score),
              grade: score >= 85 ? 'A (60 FPS Ready)' : score >= 65 ? 'B (Good)' : score >= 45 ? 'C (Needs Optimization)' : 'D (Critical)',
              render: { drawCalls, triangles, geometries, textures },
              scene: { lightsTotal, shadowLights, instancedMeshes, totalInstances, unculledMeshes },
              optimizedActions: optFixed,
              issues: issues.length ? issues : ['All metrics within 60-FPS target budget!'],
            });
          };
          requestAnimationFrame(step);
        });
      `,
    }),
  }).then((r) => r.json());

  console.log(JSON.stringify({ ok: Boolean(res.ok), port, profile: res.result || null, error: res.error || null }, null, 2));
})();
