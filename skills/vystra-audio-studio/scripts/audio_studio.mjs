#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const getArg = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const inspectFile = getArg('--inspect');
const normFile = getArg('--normalize');
const loopFile = getArg('--loop');
const waveFile = getArg('--waveform');
const outFile = getArg('--out');
const targetLufs = Number(getArg('--lufs', '-16'));
const crossfadeSec = Math.max(0.25, Math.min(8, Number(getArg('--crossfade', '2.0'))));

function probeAudio(filePath) {
  const probeRaw = execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration,bit_rate,size:stream=codec_name,sample_rate,channels',
    '-of', 'json',
    filePath,
  ], { encoding: 'utf8' });
  const probe = JSON.parse(probeRaw);
  const stream = (probe.streams || [])[0] || {};
  const fmt = probe.format || {};

  // Volume & clipping check via ffmpeg volumedetect (printed to stderr)
  let volOut = '';
  try {
    execFileSync('ffmpeg', ['-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
  } catch (e) {
    volOut = String(e.stderr || '');
  }
  // When ffmpeg succeeds with exit 0, capture stderr via spawnSync? Better: run with 2>&1 or spawnSync!
  return { stream, fmt, volOut };
}

import { spawnSync } from 'node:child_process';

function detectVolume(filePath) {
  const res = spawnSync('ffmpeg', ['-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' });
  const txt = `${res.stdout || ''}\n${res.stderr || ''}`;
  const meanMatch = txt.match(/mean_volume:\s*([-\d.]+)\s*dB/i);
  const maxMatch = txt.match(/max_volume:\s*([-\d.]+)\s*dB/i);
  const meanDb = meanMatch ? Number(meanMatch[1]) : null;
  const maxDb = maxMatch ? Number(maxMatch[1]) : null;
  const clipping = maxDb !== null && maxDb >= -0.1;
  const tooQuiet = meanDb !== null && meanDb < -28;
  return { meanDb, maxDb, clipping, tooQuiet };
}

if (inspectFile) {
  if (!fs.existsSync(inspectFile)) {
    console.error(JSON.stringify({ ok: false, error: `File not found: ${inspectFile}` }));
    process.exit(1);
  }
  const { stream, fmt } = probeAudio(inspectFile);
  const vol = detectVolume(inspectFile);
  console.log(JSON.stringify({
    ok: true,
    action: 'inspect',
    file: inspectFile,
    durationSec: Number(Number(fmt.duration || 0).toFixed(2)),
    sizeBytes: Number(fmt.size || 0),
    codec: stream.codec_name || 'unknown',
    sampleRate: Number(stream.sample_rate || 0),
    channels: Number(stream.channels || 0),
    loudness: vol,
    recommendations: [
      ...(vol.clipping ? ['Audio clips (>= -0.1 dB) — run --normalize to fix peak clipping!'] : []),
      ...(vol.tooQuiet ? ['Audio is very quiet (< -28 dB mean) — run --normalize --lufs -16!'] : []),
      ...(!vol.clipping && !vol.tooQuiet ? ['Levels look healthy and ready for Vystra Engine.'] : []),
    ],
  }, null, 2));
} else if (normFile) {
  if (!outFile) {
    console.error(JSON.stringify({ ok: false, error: 'Missing --out <path.wav>' }));
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  execFileSync('ffmpeg', [
    '-y', '-i', normFile,
    '-af', `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`,
    '-ar', '48000', '-ac', '2',
    outFile,
  ], { stdio: 'pipe' });
  const volAfter = detectVolume(outFile);
  console.log(JSON.stringify({ ok: true, action: 'normalize', input: normFile, output: outFile, targetLufs, loudnessAfter: volAfter }, null, 2));
} else if (loopFile) {
  if (!outFile) {
    console.error(JSON.stringify({ ok: false, error: 'Missing --out <loop.wav>' }));
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const { fmt } = probeAudio(loopFile);
  const dur = Number(fmt.duration || 0);
  const xf = Math.min(crossfadeSec, Math.max(0.25, dur * 0.25));
  const bodyEnd = Math.max(xf + 0.5, dur - xf);
  // Split head [0..xf] and body [xf..dur], crossfade tail into head for a seamless loop!
  execFileSync('ffmpeg', [
    '-y', '-i', loopFile,
    '-filter_complex',
    `[0:a]atrim=start=${xf}:end=${dur},asetpts=PTS-STARTPTS[body];` +
    `[0:a]atrim=start=0:end=${xf},asetpts=PTS-STARTPTS[head];` +
    `[body][head]acrossfade=d=${xf.toFixed(2)}:c1=tri:c2=tri[out]`,
    '-map', '[out]',
    '-ar', '48000', '-ac', '2',
    outFile,
  ], { stdio: 'pipe' });
  console.log(JSON.stringify({ ok: true, action: 'loop', input: loopFile, output: outFile, crossfadeSec: xf, loopDurationSec: Number(bodyEnd.toFixed(2)) }, null, 2));
} else if (waveFile) {
  if (!outFile) {
    console.error(JSON.stringify({ ok: false, error: 'Missing --out <wave.png>' }));
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  execFileSync('ffmpeg', [
    '-y', '-i', waveFile,
    '-filter_complex', 'showwavespic=s=1200x320:colors=#38bdf8|#34d399:split_channels=1',
    '-frames:v', '1',
    outFile,
  ], { stdio: 'pipe' });
  console.log(JSON.stringify({ ok: true, action: 'waveform', input: waveFile, output: outFile }, null, 2));
} else {
  console.log('Usage: audio_studio.mjs --inspect <f> | --normalize <f> --out <o> [--lufs -16] | --loop <f> --out <o> [--crossfade 2.0] | --waveform <f> --out <o.png>');
}
