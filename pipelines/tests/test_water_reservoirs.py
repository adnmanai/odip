from __future__ import annotations

import json
from pathlib import Path

import duckdb
from odip_pipelines.adapters.base import WATER_RESERVOIRS_V1_COLUMNS
from odip_pipelines.adapters.tunisia.water_reservoirs import TunisiaWaterReservoirsAdapter
from odip_pipelines.export import write_hive_parquet, write_manifest

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_tunisia_prototype_fallback_invariants() -> None:
    df = TunisiaWaterReservoirsAdapter().extract()
    assert df.height == 10 * 12 * 3
    assert list(df.columns) == list(WATER_RESERVOIRS_V1_COLUMNS.keys())
    assert df["country"].unique().to_list() == ["TN"]
    assert df["year"].unique().sort().to_list() == [2024, 2025, 2026]
    assert df["is_sample"].all()
    assert (df["fill_ratio"] >= 0).all()
    assert (df["fill_ratio"] <= 5.0).all()


def test_real_tanitdata_adapter_and_duckdb_query(tmp_path: Path) -> None:
    tanitdata_dir = REPO_ROOT / "data" / "raw" / "tunisia" / "tanitdata"
    assert (tanitdata_dir / "dams.csv").exists()
    assert (tanitdata_dir / "storage.parquet").exists()

    df = TunisiaWaterReservoirsAdapter(tanitdata_dir=tanitdata_dir).extract()
    assert df.height == 129390
    assert df["reservoir_id"].n_unique() == 36
    assert not df["is_sample"].any()
    assert list(df.columns) == list(WATER_RESERVOIRS_V1_COLUMNS.keys())

    files = write_hive_parquet(df, out_root=tmp_path)
    assert len(files) == 12

    manifest_path = write_manifest(df, files, out_root=tmp_path)
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["rowCount"] == 129390
    assert manifest["isSample"] is False
    assert manifest["compression"] == "ZSTD"

    glob = str(tmp_path / "v1" / "water_reservoirs" / "country=*" / "year=*" / "part.parquet")
    con = duckdb.connect()
    count = con.execute(
        f"SELECT COUNT(*) FROM read_parquet('{glob}', hive_partitioning=true) WHERE country = 'TN' AND year = 2025"
    ).fetchone()[0]
    assert count > 0
