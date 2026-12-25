from __future__ import annotations

import json
from pathlib import Path

import duckdb
from odip_pipelines.adapters.tunisia.agri_oases import load_agri_oases
from odip_pipelines.mcp_server import get_reservoir_summary, list_datasets

REPO_ROOT = Path(__file__).resolve().parents[2]


def test_agri_oases_adapter_and_manifest() -> None:
    csv_path = REPO_ROOT / "data" / "raw" / "tunisia" / "tanitdata" / "datepalm_annual.csv"
    assert csv_path.exists()

    df = load_agri_oases(csv_path)
    assert df.height == 92
    assert sorted(df["admin_level_1"].unique().to_list()) == ["Gabes", "Gafsa", "Kebili", "Tozeur"]
    assert int(df["year"].min()) == 2002
    assert int(df["year"].max()) == 2024

    manifest_path = REPO_ROOT / "data" / "v1" / "agri_oases" / "manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["schema"] == "agri_oases_v1"
    assert manifest["rowCount"] == 92
    assert len(manifest.get("partitions", [])) == 23

    glob = str(REPO_ROOT / "data" / "v1" / "agri_oases" / "country=*" / "year=*" / "part.parquet")
    con = duckdb.connect()
    count = con.execute(
        f"SELECT COUNT(*) FROM read_parquet('{glob}', hive_partitioning=true)"
    ).fetchone()[0]
    assert count == 92


def test_web_public_parquet_mirrors_synced() -> None:
    web_v1 = REPO_ROOT / "apps" / "web" / "public" / "data" / "v1"
    for domain, expected_parts in [("water_reservoirs", 12), ("agri_oases", 23)]:
        manifest_path = web_v1 / domain / "manifest.json"
        assert manifest_path.exists(), f"Missing web manifest for {domain}"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        assert len(manifest.get("partitions", [])) == expected_parts
        for part in manifest["partitions"]:
            rel = part["path"].lstrip("/")
            assert (REPO_ROOT / "apps" / "web" / "public" / "data" / rel).exists()


def test_mcp_server_tools_smoke() -> None:
    datasets = json.loads(list_datasets())
    schemas = {d["schema"] for d in datasets}
    assert {"water_reservoirs_v1", "agri_oases_v1"}.issubset(schemas)

    summary = json.loads(get_reservoir_summary(country="TN", year=2025))
    assert len(summary) == 36
    assert summary[0]["capacity_mm3"] > 0
