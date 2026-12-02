# Product Requirements Document — QuantumTrade

**وضعیت سند:** Baseline approved for Phase 0/1; product implementation remains phased  
**تاریخ مبنا:** 2026-11-05  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 0. Executive Decision

Recover the existing project as a **modular monolith with explicit domain boundaries and independently deployable adapters**, not as a premature microservice fleet. Preserve the working Next.js, FastAPI, SQLAlchemy/Alembic, PostgreSQL-compatible persistence, deterministic Quant Core, existing MT5 read-only agent, and Lightweight Charts integration. Refactor incrementally behind stable API contracts.

The platform will be built in distinct capability planes:

1. **Market Data Plane** — source adapters, normalization, quality, provenance, immutable history and real-time quote state.
2. **Research & Quant Plane** — indicators, Price Action, ICT, profiles, order flow, regime detection and MTF context.
3. **Strategy & Signal Plane** — declarative StrategySpec, deterministic strategy execution, ensemble/confluence and explainable signals.
4. **Risk Plane** — instrument-aware sizing, pre-trade checks, account/exposure limits and independent hard blocks.
5. **Execution Plane** — Paper first, then a separately approved MT5 execution bridge with idempotency and broker reconciliation.
6. **Product Plane** — Next.js workspaces, charting, strategy research, backtests, positions, news and AI analyst.
7. **Reliability Plane** — audit, event envelopes, health, metrics, backups, migrations and security gates.

**Non-negotiable default:** `ANALYSIS_ONLY`. Paper Trading is a separate simulated execution mode. Real order submission remains disabled until a new execution ADR, broker validation, risk gate, idempotency, reconciliation, kill-switch and controlled-live acceptance suite are approved.

---

## 2. Requirements Analysis & Scope Boundaries

### 2.1 Core functional domains

| Domain | Responsibility | Authoritative output |
|---|---|---|
| Instrument Registry | Canonical symbols, broker aliases, contract metadata | Versioned instrument specification |
| Market Data | Quotes, ticks, bars, depth, source health | Normalized events with provenance |
| Data Quality | Freshness, ordering, gaps, duplicates, outliers | Quality report and ingestion decision |
| Charting | Candle/tick rendering, drawings, indicators, overlays | Visual projection only; never source of truth |
| Quant Analysis | Indicators, structure, ICT, Profile, Order Flow | Deterministic feature/event records |
| Regime | Trend/range/volatility/event/illiquid state | Regime + evidence + confidence metadata |
| Strategy | Strategy DSL, versions, parameters, filters | Versioned strategy evaluations |
| Signals | Candidate/confirmed/triggered/invalidated lifecycle | Explainable signal with evidence and expiry |
| Risk | Monetary risk, exposure, margin and safety policy | Allow / warn / block decision with reason codes |
| Backtest | Event-time simulation and reproducible reports | Immutable run, trades, metrics and assumptions |
| Paper Trading | Virtual orders and fills against live market events | Simulated account/positions with explicit label |
| Execution | Broker commands and reconciliation | Broker-acknowledged order/deal/position state |
| News/Macro | Licensed headlines, event calendar and macro series | Source-attributed event/research record |
| AI Analyst | Explanations and research over saved evidence | Cited/traceable narrative, never raw market facts |

### 2.2 Important distinctions

- XAUUSD spot is OTC and broker-specific. One broker's quote, tick volume or DOM is not a consolidated world-gold feed.
- GC/MGC are exchange-traded futures. They may be correlated context, but their prices, volumes, tick sizes, timestamps and contract lifecycle remain separate instruments.
- Broker tick volume, exchange trade volume, trade count, bid/ask classified volume and L2 resting depth are different measures; every chart layer must show its source and classification.
- Volume Profile from OHLCV allocation is `ESTIMATED`; it must not be labeled exchange trade-by-trade Volume Profile.
- Delta from actual aggressor-side trades and Delta inferred by Quote/Tick Rule must be separately identified.
- Market Depth/Heatmap only describes the reporting venue/provider and must not be labeled global liquidity.
- News sentiment and observed price/volatility reaction are different measurements.
- Historical backtest, closed-bar forward test, Paper Trading and broker execution are distinct environments and must have separate ledgers/status labels.

### 2.3 Ambiguities that do not block architecture, but do block production integrations

1. Exact MT5 broker, server, account currency and exact broker symbol (including suffix/prefix).
2. Contract size, tick size/value, lot minimum/maximum/step, stop/freeze levels, execution/filling modes and margin model for the target symbol.
3. Whether that broker exposes market depth for XAUUSD and the permitted retention/display of those updates.
4. Licensed source for exchange futures, market depth, economic calendar, financial news and options data.
5. Initial user model: this blueprint assumes **local-first single workspace with the existing owner/analyst/viewer RBAC**, not production multi-tenant SaaS.
6. Live execution is not authorized by this specification alone; it remains a separately gated later phase.

---
