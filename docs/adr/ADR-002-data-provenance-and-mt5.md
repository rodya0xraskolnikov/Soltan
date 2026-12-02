# ADR-002: Data provenance and MT5 read-only adapter

- **Status:** Accepted (target architecture)
- **Date:** 2026-10-17

## Decision

Every Dataset stores classification, source label/timezone, raw and canonical SHA-256 hashes, coverage and data-quality summary. Synthetic fixtures are opt-in and explicitly labeled. MT5 will be a standalone read-only agent and must not fabricate quotes or claim connected status without a real terminal test.

## Consequences

The UI has source/freshness context. Provider licensing/capabilities and broker contract metadata must be verified before modules depend on them. There is no production live execution in Release 1.
