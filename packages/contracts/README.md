# API Contracts

These snapshots are generated from the running FastAPI application's OpenAPI schema and the Pydantic `StrategySpec` / `ExecutionModel` models.

Regenerate after any API or domain-schema change:

```bash
PYTHONPATH=services/api python scripts/export_contracts.py
```

Verify they match source (CI gate):

```bash
PYTHONPATH=services/api python scripts/export_contracts.py --check
```

Files:

- `openapi.v1.json` — REST API endpoints, request/response contracts, validation shapes.
- `strategy-spec.v1.schema.json` — StrategySpec JSON Schema.
- `execution-model.v1.schema.json` — explicit backtest execution assumptions.

The web application generates `apps/web/lib/api-schema.d.ts` from `openapi.v1.json` on every dev, lint, typecheck, build and start command using the pinned `openapi-typescript` CLI. Runtime-free frontend DTO aliases are derived from those generated schemas; the `quality_summary` type is only narrowed to the documented keys used by the UI.
