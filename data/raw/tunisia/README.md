# Raw Tunisia Data Drops

Place real UTF-8 CSV exports from ONAGRI / `data.gov.tn` here as:

- `water_reservoirs.csv` — mapped to canonical `water_reservoirs_v1` columns (`timestamp`, `reservoir_id`, `reservoir_name`, `reservoir_name_ar`, `basin`, `admin_level_1`, `capacity_m3`, `current_volume_m3`, `fill_ratio`, `lat`, `lon`, `source`).

When `water_reservoirs.csv` is absent, the adapter falls back to its clearly labeled prototype sample dataset (`is_sample=true`) so pipelines and UI can be verified end-to-end.
