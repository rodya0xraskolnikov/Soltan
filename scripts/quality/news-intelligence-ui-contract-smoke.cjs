const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../..');
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');
const page = read('apps/web/components/terminal/NewsIntelligencePage.tsx');
const css = read('apps/web/components/terminal/NewsIntelligencePage.css');
const workbench = read('apps/web/components/QuantWorkbench.tsx');
const layout = read('apps/web/app/layout.tsx');
const sidebar = read('apps/web/components/terminal/TerminalSidebar.tsx');
const pkg = JSON.parse(read('apps/web/package.json'));
const checks = [
  ['dedicated News Intelligence page export', () => assert.match(page, /export function NewsIntelligencePage/)],
  ['typed categories and impact levels', () => { assert.match(page, /type NewsCategory/); assert.match(page, /type ImpactLevel/); }],
  ['local-only demo fixture is explicitly declared', () => assert.match(page, /DEMO · SYNTHETIC|DEMO \/ SYNTHETIC DATA/)],
  ['news search state and handler', () => { assert.match(page, /const \[search, setSearch\]/); assert.match(page, /handleSearch/); }],
  ['category filtering', () => assert.match(page, /categoryMatch/)],
  ['high-impact filter', () => assert.match(page, /highImpactOnly/)],
  ['macro-only filter', () => assert.match(page, /showMacroOnly/)],
  ['selected story detail', () => assert.match(page, /selectedNews/)],
  ['supporting and conflicting evidence', () => { assert.match(page, /evidence/); assert.match(page, /conflicts/); }],
  ['multi-horizon price reaction', () => { assert.match(page, /type Horizon/); assert.match(page, /news-candle-body/); }],
  ['economic calendar visibility control', () => assert.match(page, /showEconomicEvents/)],
  ['asset correlation matrix', () => assert.match(page, /news-correlation-table/)],
  ['local browser visual harness stored in repository', () => assert.ok(fs.existsSync(path.join(root, 'docs/preview/news-intelligence-browser-preview.html')))],
  ['historical impact chart', () => assert.match(page, /HistoricalImpact/)],
  ['CSV export', () => assert.match(page, /quantumtrade-news-demo\.csv/)],
  ['no provider is falsely labelled as live', () => assert.match(page, /منبع زنده متصل نیست/)],
  ['clear synthetic-data disclaimer', () => assert.match(page, /توصیه معاملاتی، پیش‌بینی قطعی/)],
  ['page added to Workbench state union', () => assert.match(workbench, /"news-intelligence"/)],
  ['Sidebar item routes into the page', () => assert.match(workbench, /if \(id === "news-intelligence"\)/)],
  ['page component rendered by Workbench', () => assert.match(workbench, /<NewsIntelligencePage\s*\/>/)],
  ['default chart toolbar suppressed on News', () => assert.match(workbench, /activePage !== "news-intelligence"/)],
  ['page stylesheet imported by root layout', () => assert.match(layout, /NewsIntelligencePage\.css/)],
  ['Sidebar navigation item exists', () => assert.match(sidebar, /id: "news-intelligence"/)],
  ['responsive layouts declared', () => { assert.match(css, /max-width: 1040px/); assert.match(css, /max-width: 760px/); }],
  ['keyboard focus states declared', () => assert.match(css, /:focus-visible/)],
  ['reduced-motion preference respected', () => assert.match(css, /prefers-reduced-motion/)],
];
for (const [name, run] of checks) { run(); process.stdout.write(`PASS ${name}\n`); }
assert.ok(pkg.scripts['test:news-intelligence'], 'npm test script must be registered');
process.stdout.write(`\n${checks.length + 1}/${checks.length + 1} News Intelligence contract checks passed.\n`);
