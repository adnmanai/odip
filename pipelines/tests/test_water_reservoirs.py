from __future__ import annotations

import json
from pathlib import Path

import duckdb
from odip_pipelines.adapters.base import WATER_RESERVOIRS_V1_COLUMNS
from odip_pipelines.adapters.tunisia.water_reservoirs import TunisiaWaterReservoirsAdapter
from odip_pipelines.export import write_hive_parquet, write_manifest


def test_tunisia_adapter_schema_and_invariants() -> None:
    df = TunisiaWaterReservoirsAdapter().extract()
    assert df.height == 10 * 12 * 3  # 10 dams, 12 months, 3 years
    assert list(df.columns) == list(WATER_RESERVOIRS_V1_COLUMNS.keys())
    assert df["country"].unique().to_list() == ["TN"]
    assert df["year"].unique().sort().to_list() == [2024, 2025, 2026]
    assert df["is_sample"].all()
    assert (df["fill_ratio"] >= 0).all()
    assert (df["fill_ratio"] <= 1.25).all()


def test_hive_parquet_export_and_duckdb_query(tmp_path: Path) -> None:
    df = TunisiaWaterReservoirsAdapter().extract()
    files = write_hive_parquet(df, out_root=tmp_path)
    assert len(files) == 3
    for year in (2024, 2025, 2026):
        assert (tmp_path / "v1" / "water_reservoirs" / "country=TN" / f"year={year}" / "part.parquet").exists()

    manifest_path = write_manifest(df, files, out_root=tmp_path)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["rowCount"] == 360
    assert manifest["compression"] == "ZSTD"

    glob = str(tmp_path / "v1" / "water_reservoirs" / "country=*" / "year=*" / "part.parquet")
    con = duckdb.connect()
    count = con.execute(
        f"SELECT COUNT(*) FROM read_parquet('{glob}', hive_partitioning=true) WHERE country = 'TN' AND year = 2026"
    ).fetchone()[0]
    assert count == 120
