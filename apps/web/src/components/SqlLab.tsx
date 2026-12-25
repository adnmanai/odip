import { useCallback, useEffect, useState } from "react";
import type { Locale } from "../i18n";
import { initDuckDb, runSqlQuery, type DuckDbState, type QueryResult } from "../lib/duckdb";

interface SqlLabProps {
  locale: Locale;
}

interface PresetQuery {
  id: string;
  label: Record<Locale, string>;
  sql: string;
}

const PRESET_QUERIES: PresetQuery[] = [
  {
    id: "annual-basin",
    label: {
      en: "Annual fill by basin (2014–2025)",
      fr: "Remplissage annuel par bassin (2014–2025)",
      ar: "الامتلاء السنوي حسب الحوض (2014–2025)",
    },
    sql: `SELECT
  year,
  basin,
  ROUND(SUM(current_volume_m3) / NULLIF(SUM(capacity_m3), 0) * 100, 1) AS weighted_fill_pct,
  ROUND(AVG(current_volume_m3) / 1e6, 1) AS avg_dam_vol_mm3,
  COUNT(*) AS daily_obs
FROM water_reservoirs_daily
GROUP BY year, basin
ORDER BY year DESC, weighted_fill_pct ASC
LIMIT 40;`,
  },
  {
    id: "worst-drought-days",
    label: {
      en: "15 driest days in Tunisia (all-time)",
      fr: "15 jours les plus secs (historique)",
      ar: "أجف 15 يوماً في تونس (2014–2025)",
    },
    sql: `SELECT
  CAST(timestamp AS VARCHAR) AS date,
  COUNT(DISTINCT reservoir_id) AS dams_reporting,
  ROUND(SUM(current_volume_m3) / 1e6, 1) AS national_vol_mm3,
  ROUND(SUM(capacity_m3) / 1e6, 1) AS national_cap_mm3,
  ROUND(SUM(current_volume_m3) / NULLIF(SUM(capacity_m3), 0) * 100, 2) AS national_fill_pct
FROM water_reservoirs_daily
GROUP BY timestamp
HAVING COUNT(DISTINCT reservoir_id) >= 30
ORDER BY national_fill_pct ASC
LIMIT 15;`,
  },
  {
    id: "volatile-dams",
    label: {
      en: "Most volatile dams (swing & min/max)",
      fr: "Barrages les plus volatils (min/max)",
      ar: "أكثر السدود تذبذباً (أدنى/أقصى)",
    },
    sql: `SELECT
  reservoir_name,
  basin,
  ROUND(MAX(capacity_m3) / 1e6, 1) AS capacity_mm3,
  ROUND(MIN(fill_ratio) * 100, 1) AS min_fill_pct,
  ROUND(MAX(fill_ratio) * 100, 1) AS max_fill_pct,
  ROUND((MAX(fill_ratio) - MIN(fill_ratio)) * 100, 1) AS swing_pct_pts,
  COUNT(*) AS daily_obs
FROM water_reservoirs_daily
GROUP BY reservoir_name, basin
ORDER BY swing_pct_pts DESC
LIMIT 15;`,
  },
  {
    id: "oases-aquifers",
    label: {
      en: "Oasis production vs GRACE groundwater",
      fr: "Production oasienne vs nappes GRACE",
      ar: "إنتاج الواحات مقابل المياه الجوفية (GRACE)",
    },
    sql: `SELECT
  admin_level_1 AS governorate,
  MIN(year) || '–' || MAX(year) AS span,
  ROUND(AVG(production_tonnes), 0) AS avg_tonnes_yr,
  ROUND(MAX(production_tonnes), 0) AS peak_tonnes,
  ROUND(MIN(tws_anomaly_cm), 2) AS worst_grace_cm,
  SUM(heat_stress_months) AS total_heat_months
FROM agri_oases
GROUP BY admin_level_1
ORDER BY avg_tonnes_yr DESC;`,
  },
];

const LABELS: Record<
  Locale,
  {
    title: string;
    subtitle: string;
    run: string;
    running: string;
    exportCsv: string;
    presetsLabel: string;
    tablesLabel: string;
    hint: string;
    readyPrefix: string;
    rowsReturned: string;
    showingFirst: string;
  }
> = {
  en: {
    title: "In-Browser DuckDB-Wasm SQL Lab",
    subtitle:
      "Query all 129,390 daily dam observations & 23-year oasis/GRACE aquifer ZSTD Parquet partitions directly in your browser — zero server round-trips.",
    run: "Run SQL",
    running: "Running…",
    exportCsv: "Export Result CSV",
    presetsLabel: "Curated analytical queries",
    tablesLabel: "Mounted Parquet views",
    hint: "Press Ctrl/Cmd + Enter to run",
    readyPrefix: "DuckDB-Wasm ready",
    rowsReturned: "rows",
    showingFirst: "Showing first 200 rows",
  },
  fr: {
    title: "Laboratoire SQL DuckDB-Wasm (local)",
    subtitle:
      "Interrogez les 129 390 relevés journaliers des barrages et les 23 ans de données oasiennes/GRACE au format Parquet ZSTD directement dans le navigateur.",
    run: "Exécuter SQL",
    running: "Exécution…",
    exportCsv: "Exporter CSV",
    presetsLabel: "Requêtes analytiques prêtes",
    tablesLabel: "Vues Parquet montées",
    hint: "Ctrl/Cmd + Entrée pour exécuter",
    readyPrefix: "DuckDB-Wasm prêt",
    rowsReturned: "lignes",
    showingFirst: "200 premières lignes affichées",
  },
  ar: {
    title: "مختبر SQL محلي عبر DuckDB-Wasm",
    subtitle:
      "استعلم مباشرة في متصفحك عن 129,390 قياساً يومياً للسدود و23 سنة من بيانات الواحات والمياه الجوفية (Parquet ZSTD) دون خادم.",
    run: "تنفيذ الاستعلام",
    running: "جاري التنفيذ…",
    exportCsv: "تصدير النتائج CSV",
    presetsLabel: "استعلامات تحليلية جاهزة",
    tablesLabel: "جداول Parquet المحمّلة",
    hint: "اضغط Ctrl/Cmd + Enter للتنفيذ",
    readyPrefix: "محرك DuckDB-Wasm جاهز",
    rowsReturned: "صف",
    showingFirst: "عرض أول 200 صف",
  },
};

function downloadResultCsv(result: QueryResult) {
  const lines = [
    result.columns.join(","),
    ...result.rows.map((row) =>
      result.columns
        .map((col) => {
          const val = row[col] === null || row[col] === undefined ? "" : String(row[col]);
          return val.includes(",") || val.includes('"') || val.includes("\n")
            ? `"${val.replace(/"/g, '""')}"`
            : val;
        })
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `odip_duckdb_query_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function SqlLab({ locale }: SqlLabProps) {
  const [engine, setEngine] = useState<DuckDbState | null>(null);
  const [status, setStatus] = useState<string>("Initializing DuckDB-Wasm…");
  const [initError, setInitError] = useState<string | null>(null);

  const [activePreset, setActivePreset] = useState<string>(PRESET_QUERIES[0].id);
  const [sql, setSql] = useState<string>(PRESET_QUERIES[0].sql);
  const [running, setRunning] = useState<boolean>(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [result, setResult] = useState<QueryResult | null>(null);

  const copy = LABELS[locale];

  const execute = useCallback(async (eng: DuckDbState, queryText: string) => {
    setRunning(true);
    setQueryError(null);
    try {
      const res = await runSqlQuery(eng, queryText);
      setResult(res);
    } catch (err) {
      setQueryError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    initDuckDb((msg) => {
      if (!cancelled) setStatus(msg);
    })
      .then((state) => {
        if (cancelled) return;
        setEngine(state);
        return execute(state, PRESET_QUERIES[0].sql);
      })
      .catch((err) => {
        if (!cancelled) setInitError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, [execute]);

  const handlePresetClick = (preset: PresetQuery) => {
    setActivePreset(preset.id);
    setSql(preset.sql);
    if (engine) {
      void execute(engine, preset.sql);
    }
  };

  return (
    <section className="panel sql-lab">
      <div className="panel-head">
        <div>
          <h2>{copy.title}</h2>
          <p className="panel-sub">{copy.subtitle}</p>
        </div>
        {engine && (
          <span className="engine-pill" dir="ltr">
            {copy.readyPrefix} · {engine.loadedPartitions} Parquet files ({(engine.totalBytes / 1024).toFixed(0)} KB) · {engine.initMs} ms
          </span>
        )}
      </div>

      {initError && (
        <div className="error-banner" role="alert">
          {initError}
        </div>
      )}

      {!engine && !initError && (
        <div className="source-banner" role="status">
          {status}
        </div>
      )}

      {engine && (
        <>
          <div className="schema-chips" aria-label={copy.tablesLabel}>
            <span className="schema-chip" dir="ltr">
              <strong>water_reservoirs_daily</strong> ({engine.damRows.toLocaleString()} rows · 2014–2025)
            </span>
            <span className="schema-chip" dir="ltr">
              <strong>agri_oases</strong> ({engine.oasesRows.toLocaleString()} rows · 2002–2024)
            </span>
          </div>

          <div className="preset-bar" role="group" aria-label={copy.presetsLabel}>
            {PRESET_QUERIES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={activePreset === preset.id ? "preset-btn active" : "preset-btn"}
                onClick={() => handlePresetClick(preset)}
              >
                {preset.label[locale]}
              </button>
            ))}
          </div>

          <div className="sql-editor-wrap">
            <textarea
              className="sql-editor"
              dir="ltr"
              spellCheck={false}
              rows={8}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && engine && !running) {
                  e.preventDefault();
                  void execute(engine, sql);
                }
              }}
              aria-label="SQL query editor"
            />
            <div className="sql-actions">
              <div className="sql-actions-left">
                <button
                  type="button"
                  className="export-btn primary-run"
                  disabled={running}
                  onClick={() => void execute(engine, sql)}
                >
                  {running ? copy.running : copy.run}
                </button>
                <span className="sql-hint">{copy.hint}</span>
              </div>
              {result && result.rows.length > 0 && (
                <div className="sql-actions-right">
                  <span className="sql-meta" dir="ltr">
                    {result.rowCount.toLocaleString()} {copy.rowsReturned} · {result.elapsedMs} ms
                  </span>
                  <button
                    type="button"
                    className="export-btn"
                    onClick={() => downloadResultCsv(result)}
                  >
                    {copy.exportCsv}
                  </button>
                </div>
              )}
            </div>
          </div>

          {queryError && (
            <div className="error-banner" role="alert">
              {queryError}
            </div>
          )}

          {result && (
            <div className="table-wrap sql-results">
              {result.rowCount > 200 && (
                <p className="panel-sub">{copy.showingFirst}</p>
              )}
              <table>
                <thead>
                  <tr>
                    {result.columns.map((col) => (
                      <th key={col} dir="ltr">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.slice(0, 200).map((row, idx) => (
                    <tr key={idx}>
                      {result.columns.map((col) => (
                        <td key={col} dir="ltr">
                          {row[col] === null ? "—" : String(row[col])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
