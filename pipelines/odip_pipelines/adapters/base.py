"""Country-adapter base protocols and canonical validation helpers."""

from __future__ import annotations

from typing import Protocol

import polars as pl

WATER_RESERVOIRS_V1_COLUMNS: dict[str, pl.DataType] = {
    "timestamp": pl.Date,
    "country": pl.Utf8,
    "year": pl.Int32,
    "reservoir_id": pl.Utf8,
    "reservoir_name": pl.Utf8,
    "reservoir_name_ar": pl.Utf8,
    "basin": pl.Utf8,
    "admin_level_1": pl.Utf8,
    "capacity_m3": pl.Float64,
    "current_volume_m3": pl.Float64,
    "fill_ratio": pl.Float64,
    "lat": pl.Float64,
    "lon": pl.Float64,
    "source": pl.Utf8,
    "is_sample": pl.Boolean,
}


class WaterReservoirsAdapter(Protocol):
    country_code: str

    def extract(self) -> pl.DataFrame:
        """Return raw observations mapped to canonical water_reservoirs_v1 columns."""
        ...


def normalize_water_reservoirs(df: pl.DataFrame) -> pl.DataFrame:
    """Enforce canonical column order, types, and basic invariants."""
    missing = set(WATER_RESERVOIRS_V1_COLUMNS) - set(df.columns)
    if missing:
        raise ValueError(f"Missing canonical water_reservoirs_v1 columns: {sorted(missing)}")

    normalized = df.select(
        [pl.col(col).cast(dtype) for col, dtype in WATER_RESERVOIRS_V1_COLUMNS.items()]
    ).sort(["country", "year", "timestamp", "reservoir_id"])

    if normalized.filter(pl.col("capacity_m3") <= 0).height > 0:
        raise ValueError("capacity_m3 must be strictly positive")
    if normalized.filter(pl.col("current_volume_m3") < 0).height > 0:
        raise ValueError("current_volume_m3 must be non-negative")
    if normalized.filter((pl.col("fill_ratio") < 0) | (pl.col("fill_ratio") > 1.25)).height > 0:
        raise ValueError("fill_ratio must be within [0, 1.25]")

    return normalized
