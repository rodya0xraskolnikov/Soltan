# Backtesting & Statistical Validation Architecture

**وضعیت سند:** Deterministic bar-based engine exists; event-driven/tick-level/OOS/WFA are not yet implemented  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 10. Backtesting & Research Architecture

### 10.1 Authoritative event-driven engine

Use one event-driven execution model as the authority for realistic backtests and Paper Trading. A vectorized engine may be used for screening/parameter exploration, but any promoted result must be re-run through the authoritative engine.

Components:

- Data Handler / timestamp synchronizer
- Event Clock / replay engine
- Strategy Runtime
- Portfolio & Position Manager
- Order State Machine
- Execution Simulator
- Risk Engine
- Fee / Spread / Slippage / Swap / Margin models
- Performance Analyzer
- Report & provenance generator

### 10.2 Execution modeling

At minimum support Bid/Ask, spread, commission, swap/financing, tick size/value, volume step, slippage, latency, session gaps, stop/limit/market fills, partial fills, rejection and ambiguous same-bar stop/target collisions. Tick data is mandatory for claims that need intrabar event ordering; otherwise use a documented conservative rule.

### 10.3 Reproducibility

Every run stores immutable references to dataset hash, strategy hash/version, engine version, execution model, instrument spec version, fees, provider provenance and parameter set. Reports include in-sample/out-of-sample splits and leakage checks.

### 10.4 Async jobs

Backtests and optimization move to jobs with states `QUEUED`, `RUNNING`, `CANCELLING`, `SUCCEEDED`, `FAILED`, `CANCELLED`. Store progress, heartbeat, logs, output artifact and cancellation state. Do not keep large backtests in an HTTP request lifecycle.

---
