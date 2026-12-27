#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
};
const hasFlag = (flag) => args.includes(flag);

const forcedPort = getArg('--port');
const storyboardPath = getArg('--storyboard');
const outDir = getArg('--out', path.join(os.tmpdir(), 'vystra-video-trailer-out'));
const audioOverride = getArg('--audio');
const fpsOverride = getArg('--fps') ? Number(getArg('--fps')) : null;
const letterboxFlag = hasFlag('--letterbox');

fs.mkdirSync(outDir, { recursive: true });
const framesDir = path.join(outDir, 'frames');
fs.rmSync(framesDir, { recursive: true, force: true });
fs.mkdirSync(framesDir, { recursive: true });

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

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

(async () => {
  const port = await discoverPort();
  if (!port) {
    console.error(JSON.stringify({ ok: false, error: 'Vystra Engine not reachable on ports 47890-47910.' }, null, 2));
    process.exit(1);
  }
  const base = `http://127.0.0.1:${port}`;
  const ev = async (code) => {
    const r = await fetch(`${base}/api/scene/eval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    return r.json();
  };

  let sb = {
    title: 'VYSTRA CINEMATIC TRAILER',
    fps: 20,
    letterbox: true,
    audio: null,
    audioStartSec: 0,
    shots: [
      {
        name: 'Wide Establishing Dolly',
        durationSec: 2.0,
        fromPos: [-2.6, 1.55, 4.6],
        toPos: [0.2, 1.48, 3.55],
        fromLookAt: [0, 1.12, 0],
        toLookAt: [0, 1.18, 0],
      },
      {
        name: 'Campfire Side Orbit',
        durationSec: 1.8,
        fromPos: [2.4, 1.15, 3.1],
        toPos: [3.1, 2.05, 4.3],
        fromLookAt: [0.2, 0.95, 0.1],
        toLookAt: [0, 1.12, 0],
      },
      {
        name: 'Hero Low-Angle Reveal',
        durationSec: 1.6,
        fromPos: [-0.8, 0.95, 2.55],
        toPos: [0.35, 1.55, 3.75],
        fromLookAt: [0, 1.25, 0],
        toLookAt: [0, 1.15, 0],
      },
    ],
  };

  if (storyboardPath && fs.existsSync(storyboardPath)) {
    sb = { ...sb, ...JSON.parse(fs.readFileSync(storyboardPath, 'utf8')) };
  }
  const fps = Math.max(10, Math.min(60, fpsOverride || sb.fps || 20));
  const useLetterbox = letterboxFlag || sb.letterbox !== false;
  const audioFile = audioOverride || sb.audio || null;
  const audioStart = Number(sb.audioStartSec || 0);

  // Hide Dev Player Spawners during trailer recording so the footage is 100% pure cinema!
  await ev(`
    window.__trailerRecording = true;
    const sp = scene.getObjectByName('TheNight_Dev_PlayerSpawners');
    if (sp) { window.__trailerSavedSpawnersVis = sp.visible; sp.visible = false; }
    if (vystra && vystra.controls) vystra.controls.enabled = false;
    return { ok: true };
  `);

  let frameIdx = 0;
  for (const shot of sb.shots) {
    if (shot.mood) {
      await ev(`if (vystra && vystra.applyMoodPreset) vystra.applyMoodPreset(${JSON.stringify(shot.mood)}); return { ok: true };`);
    }
    if (shot.evalBefore) {
      await ev(String(shot.evalBefore));
    }
    const shotFrames = Math.max(4, Math.round((shot.durationSec || 2.0) * fps));
    for (let i = 0; i < shotFrames; i++) {
      const t = shotFrames > 1 ? easeInOutCubic(i / (shotFrames - 1)) : 0;
      const pos = lerp3(shot.fromPos, shot.toPos, t);
      const look = lerp3(shot.fromLookAt, shot.toLookAt, t);
      await ev(`
        camera.up.set(0, 1, 0);
        camera.position.set(${pos[0].toFixed(4)}, ${pos[1].toFixed(4)}, ${pos[2].toFixed(4)});
        camera.lookAt(${look[0].toFixed(4)}, ${look[1].toFixed(4)}, ${look[2].toFixed(4)});
        return { ok: true };
      `);
      const snap = await fetch(`${base}/api/vision/snapshot?preset=current`).then((r) => r.json());
      if (snap && snap.dataUrl) {
        const b64 = snap.dataUrl.replace(/^data:image\/\w+;base64,/, '');
        const fname = path.join(framesDir, `frame_${String(frameIdx).padStart(5, '0')}.jpg`);
        fs.writeFileSync(fname, Buffer.from(b64, 'base64'));
        frameIdx++;
      }
    }
  }

  // Restore Dev Spawners & Editor Controls
  await ev(`
    window.__trailerRecording = false;
    const sp = scene.getObjectByName('TheNight_Dev_PlayerSpawners');
    if (sp && typeof window.__trailerSavedSpawnersVis === 'boolean') sp.visible = window.__trailerSavedSpawnersVis;
    if (vystra && vystra.controls) vystra.controls.enabled = true;
    return { ok: true };
  `);

  const totalDur = frameIdx / fps;
  const videoPath = path.join(outDir, 'trailer.mp4');
  const contactPath = path.join(outDir, 'trailer_contact_sheet.jpg');

  // Build FFmpeg video filter: even dimensions + optional 2.39:1 cinema letterbox + smooth fade-in/out!
  const filters = ['scale=trunc(iw/2)*2:trunc(ih/2)*2'];
  if (useLetterbox) {
    filters.push('drawbox=x=0:y=0:w=iw:h=ih*0.10:color=black@1:t=fill');
    filters.push('drawbox=x=0:y=ih*0.90:w=iw:h=ih*0.10:color=black@1:t=fill');
  }
  const fadeOutStart = Math.max(0.2, totalDur - 0.65).toFixed(2);
  filters.push('fade=t=in:st=0:d=0.45');
  filters.push(`fade=t=out:st=${fadeOutStart}:d=0.60`);

  const ffArgs = [
    '-y',
    '-framerate', String(fps),
    '-i', path.join(framesDir, 'frame_%05d.jpg'),
  ];
  const hasAudio = audioFile && fs.existsSync(audioFile);
  if (hasAudio) {
    ffArgs.push('-ss', String(audioStart), '-i', audioFile);
  }
  ffArgs.push('-vf', filters.join(','));
  ffArgs.push('-c:v', 'libx264', '-preset', 'fast', '-crf', '19', '-pix_fmt', 'yuv420p');
  if (hasAudio) {
    const af = `afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOutStart}:d=0.6`;
    ffArgs.push('-c:a', 'aac', '-b:a', '192k', '-af', af, '-shortest');
  }
  ffArgs.push('-movflags', '+faststart', videoPath);

  execFileSync('ffmpeg', ffArgs, { stdio: 'pipe' });

  // Generate 3x2 (6-frame) Storyboard Contact Sheet for instant AI visual QA!
  const step = Math.max(1, Math.floor(frameIdx / 6));
  execFileSync('ffmpeg', [
    '-y',
    '-i', videoPath,
    '-vf', `select='not(mod(n,${step}))',scale=480:-1,tile=3x2`,
    '-frames:v', '1',
    contactPath,
  ], { stdio: 'pipe' });

  console.log(JSON.stringify({
    ok: true,
    port,
    framesCaptured: frameIdx,
    fps,
    durationSec: Number(totalDur.toFixed(2)),
    hasAudio: Boolean(hasAudio),
    letterbox: useLetterbox,
    files: {
      video: videoPath,
      contactSheet: contactPath,
    },
  }, null, 2));
})();
