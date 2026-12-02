# Charting Engine Architecture

**وضعیت سند:** Lightweight Charts workspace exists; advanced drawing/MTF capabilities are incremental  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 8. Charting Architecture

### 8.1 Chart core

Keep Lightweight Charts as the default renderer in the first implementation. Add a `ChartAdapter` boundary so rendering engine changes do not leak into feature components:

- `setSeriesData`, `updateBar`, `setVisibleRange`, `setCrosshair`
- `addOverlay`, `removeOverlay`, `updateOverlay`
- `addDrawing`, `updateDrawing`, `deleteDrawing`
- `fitContent`, `screenshot`, `exportVisibleData`
- capability flags for replay, panes, custom primitives, synchronized charts

### 8.2 Overlay ownership

Analysis engines produce typed events/levels; chart components only project them to pixels/time/price coordinates. Drawing state is distinct from computed analytical overlays and both are distinct from broker positions/orders.

Every overlay carries `source`, `data_classification`, `algorithm_version`, `created_at`, `valid_from`, optional `invalidated_at`, `confidence/evidence`, and display settings.

### 8.3 Indicator registry

Each indicator definition declares:

- stable key and version
- input series (OHLC, volume class, tick/trade data)
- output series and pane/overlay type
- warm-up bars and null policy
- configurable validated parameters
- server calculation implementation
- update mode (closed bar / intrabar)
- numerical test fixtures and reference implementation

Pine Script or TradingView community scripts are not executable in Lightweight Charts. Reimplement only with explicit specification, test fixtures and license review.

### 8.4 Chart library comparison

Keep Lightweight Charts now. Build an isolated OpenAlgo Charts POC to compare drawing tools, alerts, replay, custom studies, performance, accessibility, migration effort and attribution before considering replacement. Do not introduce proprietary chart SDKs without a purchased/verified license.

---
