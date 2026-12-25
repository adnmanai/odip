# ODIP — Global Open Data Intelligence Platform (Tunisia-First)

Country-adapter open-data intelligence monorepo implementing the architecture from the project planning docs (`00`–`03`).

## Architecture & Layout

```
schemas/
  water_reservoirs_v1.json          Canonical water reservoirs schema
  agri_oases_v1.json                Canonical date palm oases & GRACE aquifer schema
pipelines/
  odip_pipelines/
    adapters/
      base.py                       Country-adapter protocol & validator
      tunisia/water_reservoirs.py   Tunisia 36-dam adapter (DGBGTH/ONAGRI via tanitdata)
      tunisia/agri_oases.py         Tunisia date palm oases & NASA GRACE adapter (2002–2024)
    export.py                       Hive-partitioned ZSTD Parquet exporter, manifest & web mirror
    defs.py                         Dagster asset definitions
    mcp_server.py                   FastMCP server exposing manifests & DuckDB queries
  tests/
    test_water_reservoirs.py        Water schema, Hive partitioning & DuckDB tests
    test_agri_oases_and_mcp.py      Agri-oases, web Parquet mirror & MCP tool tests
apps/
  edge-api/                         Cloudflare Workers API (R2 range stream, HMAC tokens, Stripe webhook, HS256 JWT)
  web/                              Vite + React + TS PWA (en/fr/ar-TN RTL, MapLibre, DuckDB-Wasm SQL Lab, offline SW v4)
data/
  raw/tunisia/                      Real ONAGRI / tanitdata source files
  v1/water_reservoirs/              Hive-partitioned ZSTD Parquet (2014–2025) + manifest.json
  v1/agri_oases/                    Hive-partitioned ZSTD Parquet (2002–2024) + manifest.json
```

## Quick Start

### Python pipelines (`~/.venvs/odip`)
```bash
PYTHONPATH=pipelines ~/.venvs/odip/bin/python -m odip_pipelines.export
PYTHONPATH=pipelines ~/.venvs/odip/bin/python -m odip_pipelines.adapters.tunisia.agri_oases
~/.venvs/odip/bin/pytest -v
~/.venvs/odip/bin/ruff check pipelines
```

### Web PWA & Edge API
```bash
pnpm install
pnpm typecheck:edge
pnpm test:edge
pnpm build:web
pnpm dev:web
```

## Data Status
- **`water_reservoirs_v1`** (`is_sample=false`): **36 Tunisian large dams, 129,390 daily observations (`2014-07-02` → `2025-10-10`)** reconstructed from official DGBGTH / ONAGRI bulletins via [`tanitdata/DamLevels-Data`](https://github.com/tanitdata/DamLevels-Data) (CC BY 4.0) across 12 ZSTD Hive Parquet partitions (~804 KB).
- **`agri_oases_v1`**: **92 annual oasis & NASA GRACE groundwater records (`2002`–`2024`)** across Gabès, Gafsa, Kébili, and Tozeur via `tanitdata/DatePalm` across 23 ZSTD Hive Parquet partitions (~288 KB).
- Both ZSTD Parquet lakes are mirrored into `apps/web/public/data/v1/` and queried directly in-browser via **DuckDB-Wasm** in the **SQL Lab** tab.

## Pending External Configuration
- **Cloudflare R2 & Workers**: set `RANGE_TOKEN_SECRET`, `JWT_SIGNING_SECRET` and bind `ODIP_DATA` R2 bucket.
- **Stripe / Apple Pay / Google Pay**: set `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, and `STRIPE_WEBHOOK_SECRET`.
- **LLM Copilot**: configure inference provider credentials in the Edge Worker.

