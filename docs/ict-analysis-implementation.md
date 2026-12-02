# QuantumTrade — ICT Analysis implementation

## Integration

The ICT workspace is mounted by `components/QuantWorkbench.tsx` and rendered by `components/terminal/ICTAnalysisPage.tsx`. It reuses the application-wide market header, brand, navigation, authentication/read-only state, selected Dataset and existing OHLC history. The page has no separate hard-coded market feed.

## Data and calculation boundaries

`lib/ict-analysis.ts` normalizes and validates the selected Dataset's OHLC bars before deriving chart context:

- A two-left/two-right pivot is not actionable until the two right-hand bars have closed. BOS/CHoCH processing only admits pivots at `pivot index <= current index - 3` to avoid look-ahead.
- BOS/CHoCH is a close-through of the last confirmed swing level. CHoCH marks a direction change relative to the previously detected break direction.
- A liquidity sweep requires a wick through a confirmed swing level followed by a close back across that level. Buy-side and sell-side pools are swing references, not order-book depth.
- FVG is a three-candle non-overlap gap. An Order Block candidate is the latest opposing candle in the seven-bar lookback preceding a confirmed structure break.
- ATR is a simple average of the latest true ranges. EMA20/EMA50 and volume-weighted VWAP are chart overlays derived from the same selected bars.
- Volume Profile distributes each bar's volume across the price bins touched by that bar's high-low range. It is a range-distributed OHLC estimate, not true trade-at-price / tick-by-price volume. The chart recomputes the profile for the currently visible zoom window.
- The liquidity heatmap uses volume if the Dataset provides it, otherwise candle range as an explicitly labeled proxy. It does not claim Level-2 depth, resting orders or order-book imbalance.
- ICT Confluence is a transparent rules checklist/score, not a calibrated trade-success probability. Trade Ideas are structural candidates with entry zone, ATR-buffered stop and a later structural target when available. Confidence remains unavailable until a calibrated model is provided.

## Sessions and kill zones

Asia (00:00–09:00), London (08:00–17:00), and New York (13:00–22:00) are interpreted in the selected IANA time zone. Session overlap is intentional. The Kill Zone Focus heatmap assigns candle activity to four intraday buckets per session and visually outlines the first session buckets corresponding to London / New York open windows. Daylight-saving adjustments are handled by `Intl.DateTimeFormat` with the selected IANA zone.

## Interactions

- Dataset / symbol / H1-M15-M1 selection uses the existing Workbench Dataset selection callbacks.
- The chart includes pointer crosshair, wheel/click zoom, snap-to-candle magnet modifier, and line, channel, Fibonacci, rectangle, polyline, brush, annotation, measurement and zoom tools.
- Chart SVG export and Notes attachment include embedded SVG presentation rules so exported snapshots retain candle, axis and annotation styles outside the application stylesheet.
- ICT layer toggles, right-panel tabs, session time zone, trade idea filters and layout preferences are interactive. Layout preferences and per-Dataset notes are stored in browser local storage.
- Notes support a chart snapshot and browser SpeechRecognition when available. Read-only users cannot edit, attach or save notes. Voice capture is stopped when the page unmounts.

## Responsive behavior

Desktop keeps the main chart and both context columns adjacent, with five analytics cards and the trade table / notes row. At smaller breakpoints, the right rail, analytics grid and bottom panels reflow without dropping data; the trade table remains horizontally scrollable on mobile. The ICT style rules are scoped under `.reference-page-content.is-ict-analysis-page` and include a light-theme adaptation.

## Known limits

- Actual order-book depth, a broker-specific ICT session feed, calibrated setup confidence, and trade execution are not supplied by this frontend calculation layer.
- Volume Profile and liquidity heatmaps are estimates based on available OHLC / volume data and must not be presented as exchange-grade trade-at-price or Level-2 measurements.
- Voice note availability depends on the browser's SpeechRecognition implementation and microphone permission.
- Full production `npm run typecheck`, `npm run lint`, and `npm run build` require dependency installation and the OpenAPI contract-generation step; those commands were not executed successfully in this offline work session.
