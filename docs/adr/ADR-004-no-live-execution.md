# ADR-004: Live order execution excluded from Release 1

- **Status:** Accepted
- **Date:** 2026-10-17

Live order submission is out of scope by default. No `order_send` endpoint or execution route is implemented. Any future live execution requires a separate decision and safety design: explicit user opt-in, contract/order validation, risk gate, idempotency, kill switch, audit trail, reconciliation and tests under disconnect/reject conditions.
