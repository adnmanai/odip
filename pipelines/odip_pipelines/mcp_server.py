"""Internal ODIP MCP server exposing schemas and DuckDB aggregates over Parquet."""

from __future__ import annotations

import json
from pathlib import Path

import duckdb

try:
    from mcp.server.mcpserver import MCPServer as _MCPServer
except ImportError:  # pragma: no cover - fallback for mcp<2
    from mcp.server.fastmcp import FastMCP as _MCPServer

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_ROOT = REPO_ROOT / "data" / "v1"

mcp = _MCPServer("odip-data")


@mcp.tool()
def list_datasets() -> str:
    """List available canonical datasets and their manifest metadata."""
    manifests = sorted(DATA_ROOT.glob("*/manifest.json"))
    return json.dumps([json.loads(p.read_text(encoding="utf-8")) for p in manifests], indent=2)


@mcp.tool()
def get_reservoir_summary(country: str = "TN", year: int | None = None) -> str:
    """Query Hive-partitioned water_reservoirs_v1 Parquet files with DuckDB."""
    glob_path = str(DATA_ROOT / "water_reservoirs" / f"country={country.upper()}" / "*" / "part.parquet")
    con = duckdb.connect()
    params: list[object] = []
    where = ""
    if year is not None:
        where = "WHERE year = ?"
        params.append(year)
    query = f"""
        SELECT
            reservoir_id,
            reservoir_name,
            basin,
            admin_level_1,
            ROUND(AVG(fill_ratio) * 100, 1) AS avg_fill_pct,
            ROUND(MIN(fill_ratio) * 100, 1) AS min_fill_pct,
            ROUND(MAX(fill_ratio) * 100, 1) AS max_fill_pct,
            ROUND(MAX(capacity_m3) / 1e6, 1) AS capacity_mm3,
            COUNT(*) AS observations
        FROM read_parquet('{glob_path}', hive_partitioning=true)
        {where}
        GROUP BY 1, 2, 3, 4
        ORDER BY capacity_mm3 DESC
    """
    rows = con.execute(query, params).fetchdf().to_dict(orient="records")
    return json.dumps(rows, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    mcp.run()
