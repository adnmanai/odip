"""Tunisia Date Palm Oases & Aquifer Watch adapter (agri_oases_v1).

Reads real annual compiled data from tanitdata/DatePalm
(data/raw/tunisia/tanitdata/datepalm_annual.csv, 2002–2024, Gabès/Gafsa/Kebili/Tozeur)
combining ONAGRI date production with NASA GRACE groundwater storage anomalies.
"""

from __future__ import annotations

import json
from pathlib import Path

import polars as pl

DATEPALM_SOURCE = "tanitdata/DatePalm (ONAGRI + NASA GRACE, CC BY 4.0 / MIT)"


def load_agri_oases(csv_path: Path, country_code: str = "TN") -> pl.DataFrame:
    raw = pl.read_csv(csv_path)
    return (
        raw.select(
            [
                pl.col("year").cast(pl.Int32),
                pl.lit(country_code).alias("country"),
                pl.col("governorate").cast(pl.Utf8).alias("admin_level_1"),
                pl.col("production_tonnes").cast(pl.Float64).round(1),
                pl.col("tws_anomaly_cm_mean").cast(pl.Float64).round(3).alias("tws_anomaly_cm"),
                pl.col("tws_estimated_Mm3_mean")
                .cast(pl.Float64)
                .round(1)
                .alias("tws_estimated_mm3"),
                pl.col("precip_total_mm_mean").cast(pl.Float64).round(2).alias("precip_mm"),
                pl.col("heat_stress_months").cast(pl.Int32),
                pl.col("NDVI_mean_mean").cast(pl.Float64).round(4).alias("ndvi_mean"),
                pl.lit(DATEPALM_SOURCE).alias("source"),
            ]
        )
        .sort(["country", "year", "admin_level_1"])
    )


def export_agri_oases(repo_root: Path | None = None) -> dict[str, object]:
    root = repo_root or Path(__file__).resolve().parents[4]
    csv_path = root / "data" / "raw" / "tunisia" / "tanitdata" / "datepalm_annual.csv"
    df = load_agri_oases(csv_path)

    out_root = root / "data" / "v1" / "agri_oases"
    written: list[str] = []
    partitions: list[dict[str, object]] = []
    for row in df.select(["country", "year"]).unique().sort(["country", "year"]).iter_rows(named=True):
        c, y = row["country"], row["year"]
        part_dir = out_root / f"country={c}" / f"year={y}"
        part_dir.mkdir(parents=True, exist_ok=True)
        part_path = part_dir / "part.parquet"
        df.filter((pl.col("country") == c) & (pl.col("year") == y)).write_parquet(
            part_path, compression="zstd"
        )
        written.append(str(part_path.relative_to(root)))
        partitions.append(
            {
                "path": f"/{part_path.relative_to(root / 'data').as_posix()}",
                "bytes": part_path.stat().st_size,
            }
        )

    manifest_path = out_root / "manifest.json"
    manifest = {
        "schema": "agri_oases_v1",
        "version": "v1",
        "domain": "agri_oases",
        "compression": "ZSTD",
        "rowCount": df.height,
        "countries": sorted(df["country"].unique().to_list()),
        "governorates": sorted(df["admin_level_1"].unique().to_list()),
        "yearRange": {"min": int(df["year"].min()), "max": int(df["year"].max())},
        "source": DATEPALM_SOURCE,
        "partitions": partitions,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    from odip_pipelines.export import sync_web_parquet

    sync_web_parquet(root / "data", root / "apps" / "web" / "public" / "data", domain="agri_oases")

    web_path = root / "apps" / "web" / "public" / "data" / "agri_oases_tn.json"
    web_path.parent.mkdir(parents=True, exist_ok=True)
    web_payload = {
        "schema": "agri_oases_v1",
        "country": "TN",
        "source": DATEPALM_SOURCE,
        "governorates": sorted(df["admin_level_1"].unique().to_list()),
        "yearRange": {"min": int(df["year"].min()), "max": int(df["year"].max())},
        "records": df.to_dicts(),
    }
    web_path.write_text(json.dumps(web_payload, ensure_ascii=False) + "\n", encoding="utf-8")

    return {"rows": df.height, "partitions": len(written), "web_snapshot": str(web_path.relative_to(root))}


if __name__ == "__main__":
    print(json.dumps(export_agri_oases(), indent=2))
