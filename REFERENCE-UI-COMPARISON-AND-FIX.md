# QuantumTrade Dashboard — Reference Comparison & Correction (v5)

## Scope and source images

This revision compares the user's actual browser capture (`1919 × 940`) with the desired reference image (`1376 × 768`). The target design is the reference dashboard, while the layout is allowed to expand proportionally on larger desktop viewports.

## What was visibly wrong in the previous delivery

1. **The central chart was squeezed into a narrow column.** The dashboard DOM places the intelligence rail first and the central workspace second. A legacy desktop grid rule assigned the first column all remaining width and the second column only `335px` (`grid-template-columns: minmax(0, 1fr) 335px`). The order and direction therefore caused the large left intelligence area and narrow right chart visible in the supplied screenshot.
2. **The intended desktop rules did not cover the user's viewport.** Several reference-specific rules were bounded to a maximum width of `1440px` and maximum height of `820px`. The supplied browser capture was wider and taller, so those rules were not active.
3. **The explicit reference preview silently turned itself off when a Dataset was selected.** That prevented the reference chart, sample signal rows, Footprint and Order Book example values from appearing, even when the user explicitly opened `?uiPreview=reference`.
4. **The glass material was inconsistent.** Legacy surfaces used flat/opaque or unrelated color treatments. Card borders, highlights, blur, shadow depth and teal-tinted surfaces did not read as one coherent glass system.

## Main corrections

### 1. Corrected desktop grid and responsive geometry

The final desktop Dashboard layout is now scoped to `.reference-terminal[data-active-page="dashboard"]` and applies at desktop widths from `1081px` upward. The two main grid columns are:

- Intelligence rail: fixed `245px`
- Gap: `11px`
- Central trading workspace: remaining available width

The right navigation is fixed at `151px` with a `20px` right margin. The main area reserves `182px` on the right so the central workspace and persistent navigation do not overlap.

At the target viewport `1376 × 768`, the key reference geometry is preserved:

| Region | Target position / size |
|---|---:|
| Main content origin | `x=20, y=144` |
| Intelligence rail | `245px` wide |
| Central workspace origin | `x=276` |
| Central workspace | `918px` wide |
| Main chart | `918 × 302px` |
| Lower analytical row | `154px` high |
| Positions / Account row | `133px` high |
| Right navigation | `151px` wide; `top=91px`, `right=20px`, `bottom=12px` |

On taller desktop screens, the chart / analytics / positions row heights expand using the same reference proportions rather than leaving large blank areas or clipping content. At wide screens, the central chart receives the additional width instead of the intelligence rail.

### 2. Fixed explicit reference preview behavior

`?uiPreview=reference` now remains active on the Dashboard even when a Dataset is selected. In that explicit preview mode:

- The illustrated reference chart is rendered instead of the live chart engine.
- The market header, sample Smart Signals, Footprint and Order Book values use the reference sample values.
- Preview data is explicitly marked `REFERENCE PREVIEW · NOT LIVE` / illustrative.
- The preview does not replace or contaminate normal live/data-driven mode. Remove the query parameter to return to the actual Dataset-driven Dashboard.

### 3. Repaired visual surface language

The final scoped Dashboard styles establish a consistent material system:

- layered translucent navy and teal surfaces;
- restrained `backdrop-filter` blur and saturation;
- fine blue-gray borders;
- subtle top-edge specular highlights;
- controlled multi-layer shadows;
- teal-tinted intelligence/system cards;
- dark chart surface;
- champagne-gold active navigation state.

The correction is limited to the Dashboard and does not intentionally restyle the specialist workbench pages.

### 4. Acceptance checks updated

The reference-dashboard quality check now verifies the corrected wide-desktop grid, flexible row proportions, navigation width and explicit preview behavior even when a Dataset has been selected.

## Validation performed

- All `13` `scripts/quality/check_*.py` checks passed.
- `7` Python unit tests passed across Reference Dashboard, Workbench Shell, Live Trading UI, Price Action and Volume Profile integration.
- Price Action engine smoke test: `15` assertions passed.
- Liquidity Heatmap UI smoke test: `27/27` checks passed.
- CSS parsed with `tinycss2`: `3667` rules, `0` top-level parse errors.
- ZIP archive integrity checked after packaging.

## Remaining verification limits

A full Next.js production build and a screenshot comparison from the actual React runtime were **not** completed in this environment because this work session did not have the project's npm dependencies installed. A direct Chromium run was blocked by the environment's browser policy. Therefore, this revision has passed static/contract validation, but pixel-perfect browser output is not claimed as independently verified here.

One separate News Intelligence smoke test still expects `docs/preview/news-intelligence-browser-preview.html`, which is absent from the supplied project tree; this is unrelated to the Dashboard comparison and was not reported as a passing test.

## Run the reference preview

From the repository root, with the supported Node 22 / npm 10 environment and dependencies installed:

```bash
npm install --workspace=apps/web
npm run dev --workspace=apps/web
```

Open:

```text
http://localhost:3000/?uiPreview=reference
```

This URL intentionally displays illustrative values, not live market/account data. Remove `?uiPreview=reference` to return to the normal data-driven Dashboard.
