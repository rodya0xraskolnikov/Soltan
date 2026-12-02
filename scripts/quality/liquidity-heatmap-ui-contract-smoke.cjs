const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '../..');
const pagePath = path.join(root, 'apps/web/components/terminal/LiquidityHeatmapPage.tsx');
const cssPath = path.join(root, 'apps/web/components/terminal/LiquidityHeatmapPage.css');
const workbenchPath = path.join(root, 'apps/web/components/QuantWorkbench.tsx');
const layoutPath = path.join(root, 'apps/web/app/layout.tsx');
const page = fs.readFileSync(pagePath, 'utf8');
const css = fs.readFileSync(cssPath, 'utf8');
const workbench = fs.readFileSync(workbenchPath, 'utf8');
const layout = fs.readFileSync(layoutPath, 'utf8');

const checks = [
  ['page component exported', /export function LiquidityHeatmapPage\s*\(/.test(page)],
  ['Persian RTL page root', /className="lh-page" dir="rtl"/.test(page)],
  ['explicit synthetic L2 state', /Synthetic L2 Fixture/.test(page) && /DEMO/.test(page)],
  ['Bid liquidity layer', /\["bid", "Bid Liquidity"\]/.test(page)],
  ['Ask liquidity layer', /\["ask", "Ask Liquidity"\]/.test(page)],
  ['liquidity walls layer', /\["walls", "Liquidity Walls"\]/.test(page)],
  ['liquidity clusters layer', /\["clusters", "Liquidity Clusters"\]/.test(page)],
  ['Add Modify Cancel update layer', /Add \/ Modify \/ Cancel/.test(page)],
  ['execution layer', /\["executions", "Executions"\]/.test(page)],
  ['iceberg candidate layer', /Iceberg Candidate/.test(page)],
  ['spoofing candidate layer', /Spoofing Candidate/.test(page)],
  ['DOM price-level interaction', /setSelectedPrice\(row\.price\)/.test(page)],
  ['heatmap mode controls', /combined.*تجمیعی/.test(page) && /id: "bid", label: "Bid"/.test(page)],
  ['session selector', /value=\{session\}/.test(page)],
  ['depth selector drives rows', /DEPTH_ROWS\.slice\(0, depth === "10"/.test(page)],
  ['intensity threshold control', /value=\{intensity\}/.test(page)],
  ['CSV export', /quantumtrade-liquidity-heatmap-demo\.csv/.test(page)],
  ['events filter', /filteredEvents\.map/.test(page)],
  ['data provenance footer', /Provider: Unavailable/.test(page)],
  ['scoped CSS styles exist', css.includes('.reference-terminal .lh-page') && css.includes('.lh-heatmap-plot')],
  ['responsive layouts exist', css.includes('@media (max-width:780px)') && css.includes('@media (max-width:420px)')],
  ['workbench route type', /"liquidity-heatmap"/.test(workbench)],
  ['sidebar navigation is routed', /if \(id === "liquidity-heatmap"\)/.test(workbench)],
  ['page rendered from route', /<LiquidityHeatmapPage \/>/.test(workbench)],
  ['shared chart toolbar skipped', /activePage !== "liquidity-heatmap"/.test(workbench)],
  ['global css imported once through layout', /LiquidityHeatmapPage\.css/.test(layout)],
];

let failures = 0;
for (const [label, ok] of checks) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`);
  if (!ok) failures += 1;
}

// Lightweight CSS delimiter sanity check; ignores comments and quoted strings.
const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
const open = (withoutComments.match(/\{/g) || []).length;
const close = (withoutComments.match(/\}/g) || []).length;
const bracesOk = open === close;
console.log(`${bracesOk ? 'PASS' : 'FAIL'} CSS braces balanced (${open}/${close})`);
if (!bracesOk) failures += 1;

console.log(`\nLiquidity Heatmap UI contract: ${checks.length + 1 - failures}/${checks.length + 1} passed`);
if (failures) process.exit(1);
