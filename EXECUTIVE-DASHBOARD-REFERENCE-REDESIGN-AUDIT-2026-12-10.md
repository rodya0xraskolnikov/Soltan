# QuantumTrade Executive Dashboard — Reference Redesign Audit

**Date:** 10 December 2026  
**Scope:** Executive Dashboard, terminal header, chart preview, dashboard-specific theme and preview-mode selection.

## 1. What was wrong

The supplied operational screenshot and the approved reference were not only different in color treatment. The main problems were structural:

- The previous wide-screen rule expanded the central workspace but did not scale the left intelligence rail and right navigation in the same proportion. This made the chart and middle panels absorb most of the extra width.
- The dashboard had accumulated several generations of terminal-specific CSS. Older sizing and alignment rules continued to affect the newer surface, especially the header, toolbar and navigation.
- The header's quote/session/regime/price groups were not sized as a coordinated composition. The flexible spacer could push the price information too far away from the quote cards.
- The operational screenshot used a synthetic M1 QA dataset. It therefore showed operational, evidence-gated empty states for signals/news instead of the explicitly illustrative H1 snapshot shown in the reference.
- The previous reference preview required a manual query parameter, so a normal reload of a synthetic demo dataset could keep showing the operational view and make the visual redesign hard to verify.

## 2. Structural and visual changes

### Proportional desktop canvas

The dashboard now uses one proportional geometry for the full three-zone composition: left intelligence rail, central workspace and right navigation. The same scale applies to the header groups, chart toolbar and outer margins. The desktop geometry has been measured in Chromium at both the target reference dimensions and the user's screenshot dimensions.

| Measured element | 1672 × 941 reference viewport | 1919 × 943 user viewport |
|---|---:|---:|
| Left intelligence rail | 302.6 px | 347.3 px |
| Central workspace | 1114.7 px | 1282.9 px |
| Right navigation | 180.6 px | 207.2 px |
| Workspace left edge | 329.7 px | 376.1 px |
| Chart panel top | 245 px | 245 px |
| Analysis row top | 537.8 px | 538.7 px |
| Lower row top | 728.3 px | 729.9 px |
| Footer top | 877 px | 879 px |

At the reference viewport, the executive content begins at x=15/y=133 and is 1429.3 × 786 px. The left rail uses the intended 237/207/158 px card rhythm with 10 px gaps. The center workspace has five explicit rows: heading, KPI cards, chart, analysis cards, and bottom news/strategy cards.

### Header and chart toolbar

- Quote cards, session block, regime block, price block and instrument identity are sized with proportional clamps instead of a fixed-width/flexible-spacer combination.
- The toolbar follows the reference's left-to-right composition: symbol search on the left, timeframe/indicators/actions through the center, and gold Publish on the right.
- Navigation and the top brand tile scale with the full viewport instead of remaining narrow while the middle expands.

### Card materials and hierarchy

- Dashboard surfaces share the same raised dark-glass material, translucent fill, 14 px radius, thin cool border, subtle upper reflection and layered shadow.
- Teal remains reserved for positive regime/data states; cyan, gold and red distinguish analytical and warning states rather than being applied decoratively to every surface.
- The left rail card heights, center analysis columns, news/strategy proportions, gutters and chart-to-analysis spacing are aligned to the reference hierarchy.
- Operational cards without source evidence use intentional empty-evidence states with a visible title and explanation. They do not imitate populated cards with invented signal/news content.

### Chart preview and data integrity

- The H1 reference preview has an explicitly labeled sample state and a dedicated illustrative candlestick chart, volume bars and right-aligned volume profile.
- The final preview candle matches the OHLC line in the chart header. Its displayed change is consistent with the final close and prior close.
- VAH, POC and VAL labels match the dashboard's corresponding level values.
- Operational mode continues to render the selected dataset's real chart and overlays. A missing strategy/news provider does not become a fabricated live signal or headline.

## 3. Preview selection behavior

A synthetic QA dataset now opens the clearly labeled reference snapshot automatically on the Executive Dashboard. This specifically addresses the supplied screenshot, which showed a `SYNTHETIC` dataset on M1. The reference snapshot is marked as sample/not live and must not be interpreted as a tradable signal.

A user-supplied dataset remains in source-backed operational mode. The dashboard heading includes a direct toggle to switch modes. The current choice is persisted in the URL:

- `?uiPreview=reference` explicitly opens the reference snapshot.
- `?uiPreview=operational` explicitly forces the operational dashboard, even for a synthetic QA dataset.
- Without either value, synthetic datasets use the sample preview automatically; user-supplied datasets use operational mode.

## 4. Validation performed

| Validation | Result |
|---|---|
| Executive Dashboard source acceptance | PASS — 45 contracts |
| `pytest -q scripts/quality` | PASS — 69 tests, 37 subtests |
| TSX syntax transpilation for QuantWorkbench, ExecutiveDashboard and ReferenceChartPreview | PASS |
| Browser CSS fixture at 1672 × 941 | PASS — measured geometry and screenshot captured |
| Browser CSS fixture at 1919 × 943 | PASS — proportional geometry and screenshot captured |
| Responsive fixture at 1366, 1280, 1024, 768 and 390 px widths | PASS — no horizontal document overflow |
| Price Action engine smoke | PASS — 15 assertions |
| Volume Profile engine smoke | PASS — 27 assertions |
| Liquidity Heatmap UI contract smoke | PASS — 27 assertions |
| Footprint UI contract smoke | PASS — 17 assertions |

The browser checks used a static DOM fixture with the project's real global/theme CSS and Chromium computed layout. They validate CSS parsing, sizing and responsive overflow; they are **not** a screenshot of the fully running Next.js/React application.

Two unrelated auxiliary smoke scripts could not complete against the supplied baseline because their expected files are absent in the original archive as well: the ICT runtime smoke expects `apps/web/lib/ict-analysis.ts`, and the News Intelligence smoke expects `docs/preview/news-intelligence-browser-preview.html`. Neither is introduced or removed by this dashboard redesign.

## 5. Build verification limitation

A full Next.js development/build and semantic project-wide TypeScript check were not completed in this environment because the npm dependency installation did not finish. TSX transpilation confirms syntax for the edited components, but does not replace full project type checking or a running-app visual review. The Docker web service uses `apps/web/package-lock.json` and can be rebuilt in the user's Docker environment.

## 6. Run the corrected web service

From the project root, after extracting the ZIP and ensuring the local `.env` file is configured as described in `.env.example`:

```bash
docker compose build --no-cache web
docker compose up -d --force-recreate web
```

Open `http://localhost:3000`. If the selected dataset is synthetic, the dashboard opens in the labeled reference snapshot. To force the live/source-backed layout, use `http://localhost:3000/?uiPreview=operational`.
