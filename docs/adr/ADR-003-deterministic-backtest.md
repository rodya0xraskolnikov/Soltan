# ADR-003: Deterministic first backtest engine

- **Status:** Accepted (scope-limited)
- **Date:** 2026-10-17

## Decision

Implement one inspectable EMA crossover strategy. A signal is derived on the close of a closed bar and any order is simulated at the next bar open. Spread, slippage, per-lot-per-side commission and contract units must be explicit. The run records dataset and strategy hashes plus engine version.

## Trade-offs

This creates a testable end-to-end baseline but is not a general engine. SL/TP, intra-bar ordering, margin, swap, partial fill, OOS and walk-forward are deferred and must not be implied as implemented.
