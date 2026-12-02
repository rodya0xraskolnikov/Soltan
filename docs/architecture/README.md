# Architecture Documentation Index

All documents are authoritative design records for the current product baseline as of 2026-11-06. They deliberately distinguish implemented capabilities from target-state designs.

| Document | Scope |
|---|---|
| [PRD](PRD.md) | Product goals, users, scope and release boundaries |
| [System Architecture](SYSTEM_ARCHITECTURE.md) | Application topology, runtime boundaries and technology decisions |
| [Database Schema](DATABASE_SCHEMA.md) | Current persistence and target entities |
| [API Specification](API_SPECIFICATION.md) | API conventions, versioning and endpoint contracts |
| [Data Pipeline](DATA_PIPELINE.md) | Providers, normalization, quality, provenance and events |
| [Quant Engine](QUANT_ENGINE_DESIGN.md) | Analysis, regime, MTF and signal architecture |
| [Strategy Specification](STRATEGY_SPECIFICATION.md) | Strategy DSL, versions, evaluation and current supported subset |
| [Backtest Architecture](BACKTEST_ARCHITECTURE.md) | Simulation, assumptions and statistical validation |
| [MT5 Integration](MT5_INTEGRATION.md) | Read-only integration now and gated execution target |
| [ADR-013](../adr/ADR-013-mt5-historical-tick-acquisition.md) | Bounded, immutable MT5 historical tick acquisition |
| [Charting Engine](CHARTING_ENGINE.md) | Rendering, overlays, indicators and chart data ownership |
| [Security Specification](SECURITY_SPECIFICATION.md) | Identity, authorization, audit, execution safety and reliability |
| [Testing Strategy](TESTING_STRATEGY.md) | Test layers, evidence, acceptance plans and release gates |
| [Implementation Roadmap](IMPLEMENTATION_ROADMAP.md) | Phase/task sequence and Definition of Done |
| [Master Blueprint](MASTER_BLUEPRINT.md) | Consolidated target architecture and decisions |

## Source-of-truth hierarchy

1. Executable source code and tests define current behavior.
2. Versioned OpenAPI and JSON Schema snapshots define external API contracts.
3. ADRs define accepted architecture decisions and constraints.
4. These design documents define target capabilities and explicit future work.
5. UI screenshots are visual references, not evidence of backend capability.

A design document, disabled UI control, fixture or endpoint stub is never proof that a production capability is operational.
