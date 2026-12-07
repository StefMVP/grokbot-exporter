// README demo animation from the sample-data demo. The banner and figures are HTML in docs/readme/hero and docs/readme/figures.
// Usage: CHROMIUM=/usr/bin/chromium node scripts/readme-media.mjs   -> docs/readme/demo.webp
// Needs Node.js Playwright (NODE_PATH or a global install) and ffmpeg with libwebp.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(REPO, 'docs/readme');
const tmp = mkdtempSync(join(tmpdir(), 'grokbot-media-'));
mkdirSync(OUT, { recursive: true });
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'] });

// Real commands and real output from the demo.
run(process.env.PYTHON ?? 'python3', [join(REPO, 'scripts/demo.py'), '--transcript', join(tmp, 'steps.json')]);
const steps = JSON.parse(readFileSync(join(tmp, 'steps.json'), 'utf8'));
const step = (start, nth = 0) => steps.filter(s => s.command.startsWith(start))[nth];

const THEMES = {
  dark: { bg: '#0d1117', bar: '#161b22', border: '#30363d', fg: '#c9d1d9', dim: '#6e7681', cmd: '#f0f6fc', prompt: '#3fb950', err: '#ff7b72' },
  light: { bg: '#ffffff', bar: '#f3f4f6', border: '#d0d7de', fg: '#24292f', dim: '#8c959f', cmd: '#0d1117', prompt: '#1a7f37', err: '#cf222e' },
};
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Long output is cut to its first lines, with a marker that gives the count of hidden lines.
const lines = (s, max) => {
  const all = s.output ? s.output.split('\n') : [];
  const shown = all.slice(0, max ?? all.length).map(l => ({ text: l, cls: s.code ? 'err' : 'out' }));
  if (all.length > shown.length) shown.push({ text: `⋯ ${all.length - shown.length} more lines`, cls: 'dim' });
  return shown;
};
const css = (t, width) => `
  *{box-sizing:border-box;margin:0}
  body{background:transparent;padding:24px;width:${width + 48}px;font:14px/1.5 "JetBrainsMono NF","JetBrains Mono","Noto Sans Mono",monospace}
  .win{background:${t.bg};border:1px solid ${t.border};border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.18)}
  .bar{height:36px;background:${t.bar};border-bottom:1px solid ${t.border};display:flex;align-items:center;padding:0 14px;gap:8px}
  .bar i{width:12px;height:12px;border-radius:50%;display:block}
  .bar span{flex:1;text-align:center;color:${t.dim};font-size:12px;margin-right:52px}
  pre{padding:16px 18px;color:${t.fg};font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}
  .cmd{color:${t.cmd};font-weight:700}.cmd:before{content:"$ ";color:${t.prompt}}
  .err{color:${t.err}}.dim{color:${t.dim}}`;
const page = (t, rows, width = 820, title = 'grokbot-exporter') => `<!doctype html><meta charset="utf-8"><style>${css(t, width)}</style>
  <div class="win"><div class="bar"><i style="background:#ff5f57"></i><i style="background:#febc2e"></i><i style="background:#28c840"></i><span>${title}</span></div>
  <pre id="term">${rows.map(r => `<div class="${r.cls}">${esc(r.text) || ' '}</div>`).join('')}</pre></div>`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true });
// Demo: type each export command, then show its real output. 20 fps.
const demo = [[step('grokbot-exporter capture'), 12], [step('grokbot-exporter pull-cloud'), 8], [step('grokbot-exporter recover-files'), 6],
  [step('grokbot-exporter check', 0), 8], [step('echo')], [step('grokbot-exporter check', 1)]];
const frames = [];
const shown = [];
for (const [s, max] of demo) {
  for (let n = 0; n <= s.command.length; n += 5) frames.push([...shown, { text: s.command.slice(0, n), cls: 'cmd' }]);
  shown.push({ text: s.command, cls: 'cmd' });
  frames.push(...Array(6).fill([...shown]));
  for (const row of lines(s, max)) { shown.push(row); frames.push([...shown]); }
  frames.push(...Array(16).fill([...shown]));
}
frames.push(...Array(40).fill([...shown]));
const vctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2 });
const vtab = await vctx.newPage();
// The full frame is one terminal window.
await vtab.setContent(page(THEMES.dark, []) + `<style>body{padding:0;width:960px;background:${THEMES.dark.bg}}
  .win{height:540px;border:0;border-radius:0;box-shadow:none}pre{height:504px;overflow:hidden}</style>`);
await vtab.evaluate(() => document.fonts.ready);
const dir = join(tmp, 'frames');
mkdirSync(dir);
for (let i = 0; i < frames.length; i++) {
  await vtab.evaluate(rows => {
    const term = document.getElementById('term');
    term.innerHTML = rows.map(r => `<div class="${r.cls}"></div>`).join('');
    [...term.children].forEach((el, k) => { el.textContent = rows[k].text || ' '; });
    term.scrollTop = term.scrollHeight;
  }, frames[i]);
  await vtab.screenshot({ path: join(dir, `f${String(i).padStart(4, '0')}.png`) });
}
run('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '20', '-i', join(dir, 'f%04d.png'), '-c:v', 'libwebp_anim',
  '-lossless', '1', '-loop', '0', join(OUT, 'demo.webp')]);
await browser.close();
rmSync(tmp, { recursive: true, force: true });
console.log(`Wrote ${OUT}`);
