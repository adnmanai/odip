# ODIP — Global Open Data Intelligence Platform (Tunisia-First)

Country-adapter open-data intelligence monorepo implementing the architecture from the project planning docs (`00`–`03`).

## Architecture & Layout

```
schemas/
  water_reservoirs_v1.json          Canonical global schema
pipelines/
  odip_pipelines/
    adapters/
      base.py                       Country-adapter protocol & validator
      tunisia/water_reservoirs.py   Tunisia adapter (ONAGRI CSV hook + labeled sample)
    export.py                       Hive-partitioned ZSTD Parquet exporter & manifest builder
    defs.py                         Dagster asset definitions
    mcp_server.py                   FastMCP server exposing manifests & DuckDB queries
  tests/
    test_water_reservoirs.py        Schema, Hive partitioning & DuckDB tests
apps/
  edge-api/                         Cloudflare Workers API (health, 60s HMAC range tokens)
  web/                              Vite + React + TS PWA (en/fr/ar-TN RTL, offline SW)
data/
  raw/tunisia/                      Drop real ONAGRI / data.gov.tn CSV files here
  v1/water_reservoirs/              Hive-partitioned ZSTD Parquet + manifest.json
```

## Quick Start

### Python pipelines (`~/.venvs/odip`)
```bash
PYTHONPATH=pipelines ~/.venvs/odip/bin/python -m odip_pipelines.export
~/.venvs/odip/bin/pytest -v
~/.venvs/odip/bin/ruff check pipelines
```

### Web PWA & Edge API
```bash
pnpm install
pnpm typecheck:edge
pnpm build:web
pnpm dev:web
```

## Data Status
Live dataset loaded (`is_sample=false`): **36 Tunisian large dams, 129,390 daily observations (`2014-07-02` → `2025-10-10`)** reconstructed from official DGBGTH / ONAGRI bulletins via [`tanitdata/DamLevels-Data`](https://github.com/tanitdata/DamLevels-Data) (CC BY 4.0).
- Stored as 12 ZSTD Hive Parquet partitions (`data/v1/water_reservoirs/country=TN/year={2014..2025}/part.parquet`, ~804 KB total).
- GitHub Pages PWA serves a compact monthly snapshot (latest reading per dam per month).
- If neither `data/raw/tunisia/water_reservoirs.csv` nor `data/raw/tunisia/tanitdata/` is present, the adapter falls back to a labeled prototype sample (`is_sample=true`).

## Pending External Configuration
- **Cloudflare R2 & Workers**: set `RANGE_TOKEN_SECRET` and bind `ODIP_DATA` R2 bucket.
- **Stripe / Apple Pay / Google Pay**: set `STRIPE_WEBHOOK_SECRET` and `STRIPE_SECRET_KEY`.
- **LLM Copilot**: configure inference provider credentials in the Edge Worker.
