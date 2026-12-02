# Database Schema & Data Ownership

**وضعیت سند:** Current tables verified; target schema is incremental and not all tables exist  
**تاریخ مبنا:** 2026-11-06  
**مرجع:** [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) و کدبیس بازیابی‌شده.

> این سند معماری هدف و وضعیت پیاده‌سازی را از هم تفکیک می‌کند. هر قابلیتی که در مخزن شواهد کد/تست ندارد، در این سند طراحی‌شده یا مسدود محسوب می‌شود، نه عملیاتی.



## 12. Initial Database Schema

Existing tables are retained and evolved through additive Alembic migrations. Proposed domains:

### Identity & security

`users`, `auth_sessions`, `auth_login_attempts`, `api_credentials` (encrypted/rotatable), `role_bindings`, `audit_events`.

### Reference & provider registry

`instruments`, `instrument_aliases`, `instrument_spec_versions`, `data_providers`, `provider_connections`, `provider_capabilities`.

### Market data

`datasets`, `market_bars`, `market_ticks` (implemented by migration 0009 as an append-only broker-reported raw tick table; partitioning remains future work), `market_quotes`, `market_depth_snapshots`, `market_depth_levels`, `data_ingestion_runs`, `data_quality_events`, `source_watermarks`.

### Analysis

`indicator_definitions`, `analysis_runs`, `market_structure_events`, `ict_events`, `volume_profile_snapshots`, `tpo_profile_snapshots`, `order_flow_events`, `market_regime_snapshots`.

### Strategies & signals

`strategy_definitions`, `strategy_versions`, `strategy_runs`, `signals`, `signal_evidence`, `signal_state_events`.

### Risk & trading (future gated migrations)

`risk_profiles`, `risk_limits`, `risk_checks`, `trading_accounts`, `account_snapshots`, `orders`, `order_events`, `execution_attempts`, `deals`, `positions`, `position_events`, `idempotency_keys`, `trade_journal_entries`.

### Backtesting & optimization

Keep `backtest_runs`, `backtest_trades`, `backtest_equity_points`, `live_backtest_sessions`, `live_backtest_trades`; add `backtest_jobs`, `walk_forward_runs`, `optimization_runs`, `optimization_trials`, `report_artifacts` when their features are implemented.

### News, macro & AI

`news_sources`, `news_articles` (store only fields/retention permitted by license), `economic_events`, `economic_event_revisions`, `news_analyses`, `macro_observations`, `ai_research_sessions`, `ai_analysis_records`.

### Data design rules

- all stored timestamps are timezone-aware UTC;
- `market_ticks` stores raw broker-reported tick observations with received time, millisecond source timestamp, broker symbol, terminal version, raw flags, provenance and quality flags; UPDATE/DELETE are blocked by SQLite/PostgreSQL triggers and PostgreSQL TRUNCATE is blocked;
- prices/financial values use `NUMERIC`/Decimal with explicit scale;
- no missing volume becomes zero;
- raw provider payload retention follows contract and privacy/licensing terms;
- large tick/depth history is partitioned and retention-limited;
- every derived row references source data hash/watermark, algorithm version and classification;
- schema changes use additive migrations first; destructive migrations require a backup/rollback plan.

---
