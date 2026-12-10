# QuantumTrade Dashboard — Visual Refinement v12

## Scope

This pass refines the Dashboard only. The final height-normalized Dashboard overrides are isolated in `apps/web/components/terminal/DashboardReferenceTheme.css`, imported after the shared terminal theme. It does not change the analytical calculations, dataset selection, MT5 integration, signal model, or the layouts of the other workspaces.

## Findings from the latest browser capture

The macro three-column geometry was already close to the supplied 1672×941 reference. The remaining visual mismatch was primarily inside the cards:

- Panel and table typography was undersized relative to the reference, particularly labels, metadata and row text.
- Inner padding and panel gaps were too compressed, making the cards feel crowded despite the correct overall grid.
- Glass surfaces were too opaque and uniform, reading as blue-gray cards instead of layered translucent glass.
- Sample-mode connection detail lines duplicated provenance information and consumed the vertical space needed by all five connection rows.
- The Strategy Monitor needed a tighter row rhythm so all strategy entries fit while retaining legibility.
- Candlestick preview annotations and axis/date labels were too small.

## Changes

### Geometry and spacing

The reference grid is retained and normalized to the dashboard canvas height (`cqh`) so it scales consistently with the 16:9 canvas:

- Left intelligence rail: 32.09% of canvas height (302px at 941px canvas height).
- Central workspace: remaining width after the 302px rail and 12px inter-column gap.
- Right navigation: 180px at reference height.
- Central vertical tracks: 24px heading, 68px KPI row, 282px chart, 180px analysis row, 137px bottom row, with a 1% canvas-height rhythm between rows.
- Analytical and bottom-row gaps increased slightly to restore breathing room.
- Dashboard footer remains 42px at the 941px reference height and spans below the three columns.

### Typography

The Dashboard-specific v11/v12 height-normalized rules are loaded from `DashboardReferenceTheme.css`; the shared `TerminalGlassTheme.css` remains the common workspace design system. The v12 layer increases the visual hierarchy across:

- Panel titles and secondary hints.
- KPI labels, values and captions.
- Chart instrument metadata and layer chips.
- Multi-timeframe cells and market-level values.
- Signal title, score and supporting details.
- News rows, sentiment and strategy table.
- Data connection labels, AI briefing and Persian navigation.
- Footer status metadata.

The typography is still normalized to the canvas height; it is not hard-coded to one physical monitor pixel density.

### Glass material

Panel surfaces now use:

- Lower-opacity layered navy/teal fills.
- Stronger top-edge specular reflection.
- A subtle cyan/teal radial reflection.
- 2.65cqh backdrop blur with 176% saturation.
- Higher-contrast translucent borders.
- Multi-layer inner highlights and exterior shadows.
- Distinct emerald, cyan and gold KPI tints.

This material is scoped to the Dashboard; other tabs keep their own workspace components while continuing to use the shared terminal theme.

### Content fit

- Provider detail strings remain attached as row hover titles; their duplicate second lines are visually suppressed in the desktop rail so all five source rows fit, matching the reference's one-line provider/status pattern.
- Strategy Monitor uses a tighter row rhythm and a single-line header so all four strategy entries fit within the fixed bottom panel.
- News rows use explicit line heights and the sentiment gauge is sized for the bottom-row height; all three events, the gauge and reaction sparkline remain visible.
- Signal cards use a more efficient content rhythm so both full evidence cards fit without clipping.
- Reference chart labels, price-axis labels and date labels have been enlarged.

## Chromium layout measurements

A representative DOM fixture using the project's actual global CSS and terminal glass stylesheet was measured in Chromium. These measurements verify layout geometry and computed styling, not the full React data/rendering runtime.

### Reference viewport — 1672×941

| Element | X | Y | Width | Height |
|---|---:|---:|---:|---:|
| Header | 15.0 | 18.0 | 1427.1 | 50.0 |
| Toolbar | 15.0 | 81.9 | 1427.1 | 43.0 |
| Left rail | 15.0 | 131.9 | 302.0 | 729.0 |
| Central workspace | 328.9 | 131.9 | 1113.1 | 729.0 |
| Dashboard heading | 328.9 | 131.9 | 1113.1 | 24.0 |
| KPI row | 328.9 | 165.3 | 1113.1 | 68.0 |
| Main chart | 328.9 | 242.7 | 1113.1 | 282.2 |
| Analytical row | 328.9 | 534.3 | 1113.1 | 180.1 |
| News/strategy row | 328.9 | 723.8 | 1113.1 | 137.1 |
| System footer | 15.0 | 875.1 | 1619.0 | 42.0 |
| Right navigation | 1454.0 | 91.0 | 180.0 | 771.1 |

### Browser viewport — 1919×934

The 16:9 canvas is centered at X≈129.2 and measures ≈1660.6×934. The main proportions remain stable:

- Left rail: ≈299.7px.
- Central workspace: ≈1105.9px.
- Right navigation: ≈178.7px.
- Main chart: ≈1105.9×280.1px.

### 90% zoom simulation

A viewport of 2132×1038 CSS pixels at device scale factor 0.9 was also tested. After device scaling, the 16:9 canvas and its columns preserve essentially the same physical proportions. This validates the height-normalized geometry against the browser-zoom issue seen in the previous capture.

## Validation

- 14/14 project quality scripts pass.
- 69 Python tests pass, with 37 subtests.
- Executive Dashboard acceptance contracts: 40 pass.
- TypeScript/TSX transpile syntax: ExecutiveDashboard.tsx and ReferenceChartPreview.tsx pass.
- CSS parser: shared terminal theme 612 top-level rules; isolated Dashboard override stylesheet 2 top-level at-rules; zero parse errors across both.
- Chromium representative-DOM geometry verified at 1672×941, 1919×934, and a 90% zoom simulation.
- Chromium content-fit check confirmed no scroll overflow in the connections, signals, news, or strategy panels (five provider rows, two signal cards, three event rows and four strategy rows).

## Explicit limitation

The full Next.js application was not built or captured in this environment because the extracted source copy does not include installed npm dependencies. The Chromium probe validates the actual styles and measured layout against a representative DOM structure; it is not a screenshot of the running React app. A final pixel-level acceptance still requires a browser screenshot from the user's running application.

## Stylesheet isolation

The Dashboard-only v11/v12 override layer was moved out of the shared terminal stylesheet into `DashboardReferenceTheme.css`. `layout.tsx` imports it immediately after `TerminalGlassTheme.css`, so its cascade remains deterministic and it cannot leak into the other workspaces. Quality scripts were updated to validate the isolated stylesheet and import order.
