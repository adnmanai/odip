"""Tunisia water reservoirs adapter (water_reservoirs_v1).

Ingestion priority:
1. Real CSV drop at data/raw/tunisia/water_reservoirs.csv (direct ONAGRI/data.gov.tn CSV).
2. Real audited DGBGTH/ONAGRI reconstruction from tanitdata/DamLevels-Data
   (data/raw/tunisia/tanitdata/{dams.csv,storage.parquet}, 36 dams, 2014–2025, CC BY 4.0).
3. Clearly labeled prototype sample dataset (is_sample=True) as offline fallback.
"""

from __future__ import annotations

import datetime as dt
import math
from pathlib import Path

import polars as pl

from odip_pipelines.adapters.base import normalize_water_reservoirs

TANITDATA_SOURCE = "tanitdata/DamLevels-Data (DGBGTH/ONAGRI bulletins, CC BY 4.0)"

# Major Tunisian dams used only by the offline prototype fallback.
TUNISIA_DAMS: list[dict[str, object]] = [
    {
        "reservoir_id": "tn_sidi_salem",
        "reservoir_name": "Sidi Salem",
        "reservoir_name_ar": "سيدي سالم",
        "basin": "Medjerda",
        "admin_level_1": "Béja",
        "capacity_m3": 580_000_000.0,
        "lat": 36.591,
        "lon": 9.397,
        "base_fill": 0.28,
        "phase": 0.0,
    },
    {
        "reservoir_id": "tn_sidi_el_barrak",
        "reservoir_name": "Sidi El Barrak",
        "reservoir_name_ar": "سيدي البراق",
        "basin": "North",
        "admin_level_1": "Béja",
        "capacity_m3": 286_000_000.0,
        "lat": 37.008,
        "lon": 8.953,
        "base_fill": 0.56,
        "phase": 0.4,
    },
    {
        "reservoir_id": "tn_sejnane",
        "reservoir_name": "Sejnane",
        "reservoir_name_ar": "سجنان",
        "basin": "North",
        "admin_level_1": "Bizerte",
        "capacity_m3": 134_000_000.0,
        "lat": 37.125,
        "lon": 9.483,
        "base_fill": 0.49,
        "phase": 0.7,
    },
    {
        "reservoir_id": "tn_joumine",
        "reservoir_name": "Joumine",
        "reservoir_name_ar": "جومين",
        "basin": "North",
        "admin_level_1": "Bizerte",
        "capacity_m3": 119_000_000.0,
        "lat": 36.993,
        "lon": 9.616,
        "base_fill": 0.44,
        "phase": 0.2,
    },
    {
        "reservoir_id": "tn_bou_heurtma",
        "reservoir_name": "Bou Heurtma",
        "reservoir_name_ar": "بوهرتمة",
        "basin": "Medjerda",
        "admin_level_1": "Jendouba",
        "capacity_m3": 112_000_000.0,
        "lat": 36.688,
        "lon": 8.798,
        "base_fill": 0.41,
        "phase": 0.5,
    },
    {
        "reservoir_id": "tn_mellegue",
        "reservoir_name": "Mellègue",
        "reservoir_name_ar": "ملاق",
        "basin": "Medjerda",
        "admin_level_1": "Le Kef",
        "capacity_m3": 51_000_000.0,
        "lat": 36.316,
        "lon": 8.702,
        "base_fill": 0.22,
        "phase": 1.1,
    },
    {
        "reservoir_id": "tn_nebhana",
        "reservoir_name": "Nebhana",
        "reservoir_name_ar": "نبهانة",
        "basin": "Center",
        "admin_level_1": "Kairouan",
        "capacity_m3": 57_000_000.0,
        "lat": 36.056,
        "lon": 9.858,
        "base_fill": 0.14,
        "phase": 0.9,
    },
    {
        "reservoir_id": "tn_bir_mcherga",
        "reservoir_name": "Bir Mcherga",
        "reservoir_name_ar": "بئر مشارقة",
        "basin": "Cap Bon & East",
        "admin_level_1": "Zaghouan",
        "capacity_m3": 42_000_000.0,
        "lat": 36.508,
        "lon": 9.972,
        "base_fill": 0.19,
        "phase": 1.4,
    },
    {
        "reservoir_id": "tn_siliana",
        "reservoir_name": "Siliana",
        "reservoir_name_ar": "سليانة",
        "basin": "Medjerda",
        "admin_level_1": "Siliana",
        "capacity_m3": 31_000_000.0,
        "lat": 36.135,
        "lon": 9.354,
        "base_fill": 0.24,
        "phase": 0.6,
    },
    {
        "reservoir_id": "tn_lakhmes",
        "reservoir_name": "Lakhmes",
        "reservoir_name_ar": "لخماس",
        "basin": "Center",
        "admin_level_1": "Siliana",
        "capacity_m3": 7_000_000.0,
        "lat": 36.012,
        "lon": 9.485,
        "base_fill": 0.17,
        "phase": 1.2,
    },
]


class TunisiaWaterReservoirsAdapter:
    """Country adapter producing canonical water_reservoirs_v1 rows for Tunisia (TN)."""

    country_code = "TN"

    def __init__(
        self,
        raw_csv: Path | None = None,
        tanitdata_dir: Path | None = None,
    ) -> None:
        self.raw_csv = raw_csv
        self.tanitdata_dir = tanitdata_dir

    def extract(self) -> pl.DataFrame:
        if self.raw_csv is not None and self.raw_csv.exists():
            raw = pl.read_csv(self.raw_csv, try_parse_dates=True)
            return normalize_water_reservoirs(
                raw.with_columns(
                    pl.lit(self.country_code).alias("country"),
                    pl.col("timestamp").dt.year().cast(pl.Int32).alias("year"),
                    pl.lit(False).alias("is_sample"),
                )
            )
        if (
            self.tanitdata_dir is not None
            and (self.tanitdata_dir / "dams.csv").exists()
            and (self.tanitdata_dir / "storage.parquet").exists()
        ):
            return normalize_water_reservoirs(self._load_tanitdata(self.tanitdata_dir))
        return normalize_water_reservoirs(self._build_prototype_sample())

    def _load_tanitdata(self, data_dir: Path) -> pl.DataFrame:
        """Load audited daily storage observations from tanitdata/DamLevels-Data."""
        dams = pl.read_csv(data_dir / "dams.csv").select(
            [
                pl.col("dam_id"),
                pl.col("name_fr"),
                pl.col("name_ar"),
                pl.col("basin"),
                pl.col("reference_capacity_mm3").cast(pl.Float64),
                pl.col("latitude").cast(pl.Float64),
                pl.col("longitude").cast(pl.Float64),
            ]
        )
        storage = pl.read_parquet(data_dir / "storage.parquet").select(
            [
                pl.col("dam_id"),
                pl.col("date").str.to_date("%Y-%m-%d").alias("date"),
                pl.col("value").cast(pl.Float64),
            ]
        )
        joined = storage.join(dams, on="dam_id", how="inner")
        return joined.select(
            [
                pl.col("date").alias("timestamp"),
                pl.lit(self.country_code).alias("country"),
                pl.col("date").dt.year().cast(pl.Int32).alias("year"),
                (pl.lit("tn_") + pl.col("dam_id")).alias("reservoir_id"),
                pl.col("name_fr").alias("reservoir_name"),
                pl.coalesce([pl.col("name_ar"), pl.col("name_fr")]).alias("reservoir_name_ar"),
                pl.coalesce([pl.col("basin"), pl.lit("Unverified")]).alias("basin"),
                pl.lit("Tunisia").alias("admin_level_1"),
                (pl.col("reference_capacity_mm3") * 1_000_000.0).alias("capacity_m3"),
                (pl.col("value") * 1_000_000.0).alias("current_volume_m3"),
                (pl.col("value") / pl.col("reference_capacity_mm3"))
                .round(4)
                .alias("fill_ratio"),
                pl.col("latitude").alias("lat"),
                pl.col("longitude").alias("lon"),
                pl.lit(TANITDATA_SOURCE).alias("source"),
                pl.lit(False).alias("is_sample"),
            ]
        )

    def _build_prototype_sample(self) -> pl.DataFrame:
        """Build monthly prototype series (2024-01 to 2026-12) marked is_sample=True."""
        rows: list[dict[str, object]] = []
        for year in (2024, 2025, 2026):
            year_trend = (year - 2024) * 0.035
            for month in range(1, 13):
                obs_date = dt.date(year, month, 1)
                seasonal = 0.12 * math.cos(2 * math.pi * (month - 3.5) / 12.0)
                for dam in TUNISIA_DAMS:
                    base = float(dam["base_fill"])
                    phase = float(dam["phase"])
                    capacity = float(dam["capacity_m3"])
                    wobble = 0.025 * math.sin((year * 12 + month) * 0.5 + phase)
                    fill_ratio = max(0.05, min(0.95, base + seasonal + year_trend + wobble))
                    current_volume = round(capacity * fill_ratio, 0)
                    rows.append(
                        {
                            "timestamp": obs_date,
                            "country": self.country_code,
                            "year": year,
                            "reservoir_id": dam["reservoir_id"],
                            "reservoir_name": dam["reservoir_name"],
                            "reservoir_name_ar": dam["reservoir_name_ar"],
                            "basin": dam["basin"],
                            "admin_level_1": dam["admin_level_1"],
                            "capacity_m3": capacity,
                            "current_volume_m3": current_volume,
                            "fill_ratio": round(current_volume / capacity, 4),
                            "lat": dam["lat"],
                            "lon": dam["lon"],
                            "source": "prototype:onagri-reference-schema",
                            "is_sample": True,
                        }
                    )
        return pl.DataFrame(rows)
