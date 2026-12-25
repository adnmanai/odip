"""Hive-partitioned ZSTD Parquet exporter and manifest builder."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import polars as pl


def sync_web_parquet(
    data_root: Path,
    web_data_root: Path,
    domain: str,
    version: str = "v1",
) -> Path:
    """Mirror /{version}/{domain} Parquet partitions and manifest into web public assets."""
    src_dir = data_root / version / domain
    dst_dir = web_data_root / version / domain
    if dst_dir.exists():
        shutil.rmtree(dst_dir)
    shutil.copytree(src_dir, dst_dir)
    return dst_dir


def write_hive_parquet(
    df: pl.DataFrame,
    out_root: Path,
    domain: str = "water_reservoirs",
    version: str = "v1",
) -> list[Path]:
    """Write rows to /{version}/{domain}/country={ISO2}/year={YYYY}/part.parquet."""
    written: list[Path] = []
    partitions = df.select(["country", "year"]).unique().sort(["country", "year"])

    for row in partitions.iter_rows(named=True):
        country = row["country"]
        year = row["year"]
        part_df = df.filter((pl.col("country") == country) & (pl.col("year") == year))
        part_dir = out_root / version / domain / f"country={country}" / f"year={year}"
        part_dir.mkdir(parents=True, exist_ok=True)
        part_path = part_dir / "part.parquet"
        part_df.write_parquet(part_path, compression="zstd")
        written.append(part_path)

    return written


def write_manifest(
    df: pl.DataFrame,
    written_files: list[Path],
    out_root: Path,
    domain: str = "water_reservoirs",
    version: str = "v1",
) -> Path:
    """Write manifest.json summarizing Hive partitions and schema metadata."""
    manifest_dir = out_root / version / domain
    manifest_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = manifest_dir / "manifest.json"

    partitions = []
    for path in written_files:
        rel = path.relative_to(out_root).as_posix()
        partitions.append(
            {
                "path": f"/{rel}",
                "bytes": path.stat().st_size,
            }
        )

    sources = sorted(df["source"].unique().to_list())
    payload = {
        "schema": f"{domain}_{version}",
        "version": version,
        "domain": domain,
        "compression": "ZSTD",
        "rowCount": df.height,
        "countries": sorted(df["country"].unique().to_list()),
        "years": sorted(df["year"].unique().to_list()),
        "reservoirCount": df["reservoir_id"].n_unique(),
        "isSample": bool(df["is_sample"].any()),
        "source": sources[0] if len(sources) == 1 else ", ".join(sources),
        "dateRange": {
            "min": str(df["timestamp"].min()),
            "max": str(df["timestamp"].max()),
        },
        "partitions": partitions,
    }
    manifest_path.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return manifest_path


def write_web_snapshot(df: pl.DataFrame, target_path: Path) -> Path:
    """Write a compact monthly JSON snapshot (latest reading per dam per month) for the PWA."""
    target_path.parent.mkdir(parents=True, exist_ok=True)
    monthly = (
        df.with_columns(pl.col("timestamp").dt.strftime("%Y-%m").alias("_ym"))
        .sort(["reservoir_id", "_ym", "timestamp"])
        .group_by(["reservoir_id", "_ym"], maintain_order=True)
        .last()
        .drop("_ym")
        .sort(["year", "timestamp", "reservoir_id"])
    )
    records = monthly.with_columns(pl.col("timestamp").cast(pl.Utf8)).to_dicts()
    sources = sorted(df["source"].unique().to_list())
    payload = {
        "schema": "water_reservoirs_v1",
        "country": "TN",
        "isSample": bool(df["is_sample"].any()),
        "source": sources[0] if len(sources) == 1 else ", ".join(sources),
        "rowCountDaily": df.height,
        "rowCountMonthly": monthly.height,
        "dateRange": {
            "min": str(df["timestamp"].min()),
            "max": str(df["timestamp"].max()),
        },
        "records": records,
    }
    target_path.write_text(json.dumps(payload, ensure_ascii=False) + "\n", encoding="utf-8")
    return target_path


def run_tunisia_export(repo_root: Path | None = None) -> dict[str, object]:
    """Run the Tunisia water_reservoirs_v1 export end-to-end."""
    from odip_pipelines.adapters.tunisia.water_reservoirs import TunisiaWaterReservoirsAdapter

    root = repo_root or Path(__file__).resolve().parents[2]
    raw_csv = root / "data" / "raw" / "tunisia" / "water_reservoirs.csv"
    tanitdata_dir = root / "data" / "raw" / "tunisia" / "tanitdata"
    adapter = TunisiaWaterReservoirsAdapter(
        raw_csv=raw_csv if raw_csv.exists() else None,
        tanitdata_dir=tanitdata_dir if tanitdata_dir.exists() else None,
    )
    df = adapter.extract()

    out_root = root / "data"
    files = write_hive_parquet(df, out_root=out_root)
    manifest = write_manifest(df, files, out_root=out_root)
    web_data_root = root / "apps" / "web" / "public" / "data"
    web_snapshot = write_web_snapshot(df, web_data_root / "water_reservoirs_tn.json")
    web_parquet_dir = sync_web_parquet(out_root, web_data_root, domain="water_reservoirs")
    return {
        "rows_daily": df.height,
        "reservoirs": df["reservoir_id"].n_unique(),
        "is_sample": bool(df["is_sample"].any()),
        "files": [str(p.relative_to(root)) for p in files],
        "manifest": str(manifest.relative_to(root)),
        "web_snapshot": str(web_snapshot.relative_to(root)),
        "web_parquet_dir": str(web_parquet_dir.relative_to(root)),
    }


if __name__ == "__main__":
    result = run_tunisia_export()
    print(json.dumps(result, indent=2))
