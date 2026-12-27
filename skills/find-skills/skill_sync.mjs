#!/usr/bin/env node
/**
 * find-skills · Project Skill Discovery & Pre-Build Sync Tool for Antigravity
 * Compares installed skills (global + project .agents/skills) against what a
 * project or task needs, finds missing skills on skills.sh, and installs them
 * directly into the project (.agents/skills/).
 */
import fs from 'fs';
import path from 'path';
import os from 'os';
import { execSync } from 'child_process';

const HOME = os.homedir();
const GLOBAL_SKILL_DIRS = [
  path.join(HOME, '.gemini', 'config', 'skills'),
  path.join(HOME, '.agents', 'skills')
];

// Tech stack / task keyword -> { query for skills.sh, matchers against installed skill names }
const NEED_RULES = [
  { key: 'three',       query: 'threejs',      deps: ['three', '@react-three/fiber'], taskRx: /\b(three\.?js|3d|webgl|glb|gltf|shader)\b/i, coveredBy: ['electron-3d-vision', 'threejs', 'three'] },
  { key: 'react',       query: 'react',        deps: ['react', 'react-dom'],          taskRx: /\b(react|jsx|tsx)\b/i,                      coveredBy: ['react', 'vercel-react', 'next'] },
  { key: 'nextjs',      query: 'nextjs',       deps: ['next'],                        taskRx: /\b(next\.?js|app router)\b/i,               coveredBy: ['next', 'nextjs'] },
  { key: 'tailwind',    query: 'tailwind',     deps: ['tailwindcss'],                 taskRx: /\b(tailwind)\b/i,                           coveredBy: ['tailwind'] },
  { key: 'electron',    query: 'electron',     deps: ['electron', 'electron-builder'],taskRx: /\b(electron|desktop app)\b/i,               coveredBy: ['electron-game-tester', 'electron-3d-vision', 'electron-2d-vision', 'electron'] },
  { key: 'android',     query: 'android',      deps: [],                              taskRx: /\b(android|apk|kotlin|compose)\b/i,         coveredBy: ['android-cli', 'android'] },
  { key: 'cloudflare',  query: 'cloudflare',   deps: ['wrangler', 'hono'],            taskRx: /\b(cloudflare|workers|wrangler|d1|r2)\b/i,  coveredBy: ['cloudflare', 'wrangler', 'cf-cli'] },
  { key: 'testing',     query: 'playwright',   deps: ['playwright', 'vitest', 'jest'],taskRx: /\b(playwright|e2e|unit test|vitest)\b/i,    coveredBy: ['playwright', 'vitest', 'testing', 'electron-game-tester'] },
  { key: 'ui-design',   query: 'frontend-design', deps: [],                           taskRx: /\b(landing page|ui design|dashboard|figma)\b/i, coveredBy: ['frontend-design', 'ui-ux', 'design'] },
  { key: 'audio-video', query: 'ffmpeg',       deps: ['fluent-ffmpeg'],               taskRx: /\b(ffmpeg|video|trailer|audio|sound)\b/i,   coveredBy: ['vystra-audio-studio', 'vystra-video-trailer', 'ffmpeg'] },
  { key: 'supabase',    query: 'supabase',     deps: ['@supabase/supabase-js'],       taskRx: /\b(supabase|postgres)\b/i,                  coveredBy: ['supabase'] },
  { key: 'stripe',      query: 'stripe',       deps: ['stripe'],                      taskRx: /\b(stripe|payment|checkout)\b/i,            coveredBy: ['stripe'] },
  { key: 'phaser-2d',   query: 'game',         deps: ['phaser', 'pixi.js'],           taskRx: /\b(2d game|sprite|tileset|phaser|pixi)\b/i, coveredBy: ['electron-2d-vision', 'phaser', 'game'] }
];

function stripAnsi(s) {
  return String(s || '').replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
}

function listSkillsInDir(dir) {
  const out = [];
  if (!dir || !fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const skillMd = path.join(dir, entry.name, 'SKILL.md');
    if (fs.existsSync(skillMd)) out.push(entry.name.toLowerCase());
  }
  return out;
}

function getAllInstalledSkills(projectDir) {
  const globalSkills = new Set();
  for (const d of GLOBAL_SKILL_DIRS) {
    for (const s of listSkillsInDir(d)) globalSkills.add(s);
  }
  const projectSkills = new Set();
  if (projectDir) {
    for (const sub of ['.agents/skills', '.agent/skills', '.gemini/skills']) {
      for (const s of listSkillsInDir(path.join(projectDir, sub))) projectSkills.add(s);
    }
  }
  return {
    global: Array.from(globalSkills).sort(),
    project: Array.from(projectSkills).sort(),
    all: Array.from(new Set([...globalSkills, ...projectSkills])).sort()
  };
}

function detectNeededTopics(projectDir, taskText = '') {
  const deps = new Set();
  const files = new Set();
  if (projectDir && fs.existsSync(projectDir)) {
    const pkgPath = path.join(projectDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
        for (const k of Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) })) {
          deps.add(k.toLowerCase());
        }
      } catch {}
    }
    try {
      for (const f of fs.readdirSync(projectDir)) files.add(f.toLowerCase());
    } catch {}
  }

  const needed = [];
  for (const rule of NEED_RULES) {
    let matchedBy = null;
    for (const d of rule.deps) {
      if (deps.has(d)) { matchedBy = `dependency:${d}`; break; }
    }
    if (!matchedBy && rule.key === 'android' && (files.has('androidmanifest.xml') || files.has('build.gradle'))) {
      matchedBy = 'file:AndroidManifest.xml';
    }
    if (!matchedBy && rule.key === 'cloudflare' && (files.has('wrangler.toml') || files.has('wrangler.jsonc'))) {
      matchedBy = 'file:wrangler';
    }
    if (!matchedBy && taskText && rule.taskRx && rule.taskRx.test(taskText)) {
      matchedBy = 'task';
    }
    if (matchedBy) needed.push({ ...rule, matchedBy });
  }
  return needed;
}

function searchSkillsSh(query) {
  try {
    const raw = execSync(`npx -y skills find "${query.replace(/"/g, '')}"`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 25000
    });
    const clean = stripAnsi(raw);
    const results = [];
    const lines = clean.split(/\r?\n/);
    for (const line of lines) {
      // Format: owner/repo@skill-name 53.9K installs
      const m = line.match(/^([a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+@[a-zA-Z0-9_.-]+)\s+([\d.]+[KM]?\s+installs)/i);
      if (m) results.push({ pkg: m[1], installs: m[2] });
    }
    const parseInstalls = (s) => {
      const n = parseFloat(s) || 0;
      return /M/i.test(s) ? n * 1e6 : /K/i.test(s) ? n * 1e3 : n;
    };
    results.sort((a, b) => parseInstalls(b.installs) - parseInstalls(a.installs));
    return results;
  } catch (e) {
    return [];
  }
}

function installSkillIntoProject(projectDir, pkg) {
  fs.mkdirSync(projectDir, { recursive: true });
  execSync(`npx -y skills add "${pkg}" -y`, {
    cwd: projectDir,
    encoding: 'utf8',
    stdio: 'inherit',
    timeout: 60000
  });
}

// --- CLI Entrypoint ---
const args = process.argv.slice(2);
const cmd = args[0] || 'check';

if (cmd === 'find') {
  const q = args.slice(1).join(' ').trim();
  if (!q) { console.error('Usage: node skill_sync.mjs find <query>'); process.exit(1); }
  const hits = searchSkillsSh(q);
  console.log(JSON.stringify({ query: q, count: hits.length, results: hits.slice(0, 8) }, null, 2));
  process.exit(0);
}

const projectDir = path.resolve(args[1] || process.cwd());
const taskIdx = args.indexOf('--task');
const taskText = taskIdx >= 0 ? (args[taskIdx + 1] || '') : '';
const doInstall = args.includes('--install');

const installed = getAllInstalledSkills(projectDir);
const needed = detectNeededTopics(projectDir, taskText);

const report = {
  projectDir,
  installedCount: { global: installed.global.length, project: installed.project.length },
  projectSkills: installed.project,
  satisfied: [],
  missing: [],
  installedNow: []
};

for (const need of needed) {
  const hit = installed.all.find((s) => need.coveredBy.some((c) => s.includes(c)));
  if (hit) {
    report.satisfied.push({ topic: need.key, reason: need.matchedBy, coveredBy: hit });
  } else {
    const candidates = searchSkillsSh(need.query).slice(0, 3);
    const entry = { topic: need.key, reason: need.matchedBy, query: need.query, topMatch: candidates[0] || null, candidates };
    if (doInstall && candidates[0]) {
      try {
        installSkillIntoProject(projectDir, candidates[0].pkg);
        report.installedNow.push({ topic: need.key, pkg: candidates[0].pkg });
        entry.status = 'installed_into_project';
      } catch (err) {
        entry.status = 'install_failed';
        entry.error = String(err.message || err);
      }
    }
    report.missing.push(entry);
  }
}

console.log(JSON.stringify(report, null, 2));
