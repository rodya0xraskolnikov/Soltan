# ADR-001: Modular monolith with independent runtime adapters

- **Status:** Accepted (initial)
- **Date:** 2026-10-17

## Context

The product needs a clean boundary between UI, HTTP API, data parsing, strategy evaluation, backtesting and eventual MT5/LLM runtimes. Distributed infrastructure has not been justified by traffic or measurements.

## Decision

Use Next.js for UI and FastAPI as one modular API; separate domain modules and introduce Worker/MT5 Agent as independent processes only when needed. PostgreSQL is the intended persistent store; SQLite is local test/development only.

## Consequences

Smaller initial operating burden and testable boundaries. Long-running jobs must move to a Worker before expanding dataset/job limits or multi-user workload.
