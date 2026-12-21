"""Dagster asset definitions for ODIP country-adapter pipelines."""

from __future__ import annotations

from pathlib import Path

import dagster as dg
import polars as pl

from odip_pipelines.adapters.tunisia.water_reservoirs import TunisiaWaterReservoirsAdapter
from odip_pipelines.export import write_hive_parquet, write_manifest, write_web_snapshot

REPO_ROOT = Path(__file__).resolve().parents[2]


@dg.asset(group_name="tunisia_water")
def tunisia_water_reservoirs_raw() -> pl.DataFrame:
    """Extract Tunisia dam reservoir observations into canonical water_reservoirs_v1."""
    raw_csv = REPO_ROOT / "data" / "raw" / "tunisia" / "water_reservoirs.csv"
    tanitdata_dir = REPO_ROOT / "data" / "raw" / "tunisia" / "tanitdata"
    adapter = TunisiaWaterReservoirsAdapter(
        raw_csv=raw_csv if raw_csv.exists() else None,
        tanitdata_dir=tanitdata_dir if tanitdata_dir.exists() else None,
    )
    return adapter.extract()


@dg.asset(group_name="tunisia_water")
def water_reservoirs_parquet(tunisia_water_reservoirs_raw: pl.DataFrame) -> list[str]:
    """Materialize Hive-partitioned ZSTD Parquet files under data/v1/water_reservoirs/."""
    files = write_hive_parquet(tunisia_water_reservoirs_raw, out_root=REPO_ROOT / "data")
    write_manifest(tunisia_water_reservoirs_raw, files, out_root=REPO_ROOT / "data")
    write_web_snapshot(
        tunisia_water_reservoirs_raw,
        REPO_ROOT / "apps" / "web" / "public" / "data" / "water_reservoirs_tn.json",
    )
    return [str(p.relative_to(REPO_ROOT)) for p in files]


defs = dg.Definitions(assets=[tunisia_water_reservoirs_raw, water_reservoirs_parquet])
