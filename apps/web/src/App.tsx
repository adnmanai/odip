import { useEffect, useMemo, useState } from "react";
import { DamMap } from "./components/DamMap";
import { OasesPanel } from "./components/OasesPanel";
import { ProFeatureGate } from "./components/ProFeatureGate";
import { SqlLab } from "./components/SqlLab";
import { TrendChart } from "./components/TrendChart";
import { WaterStory } from "./components/WaterStory";
import { LOCALE_DIR, TRANSLATIONS, type Locale } from "./i18n";
import type { ReservoirDataset, ReservoirRecord } from "./types";

type ViewMode = "dams" | "story" | "oases" | "sql";

function downloadCsv(rows: ReservoirRecord[], filename: string) {
  const headers = [
    "timestamp",
    "country",
    "year",
    "reservoir_id",
    "reservoir_name",
    "basin",
    "admin_level_1",
    "capacity_m3",
    "current_volume_m3",
    "fill_ratio",
    "lat",
    "lon",
    "is_sample",
  ];
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      headers
        .map((key) => {
          const value = String(r[key as keyof ReservoirRecord] ?? "");
          return value.includes(",") ? `"${value}"` : value;
        })
        .join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [activeView, setActiveView] = useState<ViewMode>("dams");
  const [dataset, setDataset] = useState<ReservoirDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<number>(2025);
  const [selectedBasin, setSelectedBasin] = useState<string>("ALL");
  const [selectedDamId, setSelectedDamId] = useState<string | null>(null);

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = LOCALE_DIR[locale];
  }, [locale]);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/water_reservoirs_tn.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ReservoirDataset>;
      })
      .then((data) => {
        setDataset(data);
        const maxYear = Math.max(...data.records.map((r) => r.year));
        if (Number.isFinite(maxYear)) setSelectedYear(maxYear);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, []);

  const basins = useMemo(() => {
    if (!dataset) return [];
    return Array.from(new Set(dataset.records.map((r) => r.basin))).sort();
  }, [dataset]);

  const years = useMemo(() => {
    if (!dataset) return [2024, 2025, 2026];
    return Array.from(new Set(dataset.records.map((r) => r.year))).sort();
  }, [dataset]);

  const filtered = useMemo(() => {
    if (!dataset) return [];
    return dataset.records.filter(
      (r) =>
        r.year === selectedYear && (selectedBasin === "ALL" || r.basin === selectedBasin)
    );
  }, [dataset, selectedYear, selectedBasin]);

  const latestByDam = useMemo(() => {
    const map = new Map<string, ReservoirRecord>();
    for (const r of filtered) {
      const prev = map.get(r.reservoir_id);
      if (!prev || r.timestamp > prev.timestamp) {
        map.set(r.reservoir_id, r);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.capacity_m3 - a.capacity_m3);
  }, [filtered]);

  const selectedDam = useMemo(
    () => latestByDam.find((d) => d.reservoir_id === selectedDamId) ?? null,
    [latestByDam, selectedDamId]
  );

  const kpis = useMemo(() => {
    const scope = selectedDam ? [selectedDam] : latestByDam;
    const totalCap = scope.reduce((sum, r) => sum + r.capacity_m3, 0);
    const totalVol = scope.reduce((sum, r) => sum + r.current_volume_m3, 0);
    const critical = scope.filter((r) => r.fill_ratio < 0.25).length;
    return {
      fillPct: totalCap > 0 ? (totalVol / totalCap) * 100 : 0,
      volumeMm3: totalVol / 1e6,
      capacityMm3: totalCap / 1e6,
      critical,
      count: scope.length,
    };
  }, [latestByDam, selectedDam]);

  const trendPoints = useMemo(() => {
    if (!dataset) return [];
    const byDate = new Map<string, { vol: number; cap: number }>();
    for (const r of dataset.records) {
      if (selectedBasin !== "ALL" && r.basin !== selectedBasin) continue;
      if (selectedDamId && r.reservoir_id !== selectedDamId) continue;
      const cur = byDate.get(r.timestamp) ?? { vol: 0, cap: 0 };
      cur.vol += r.current_volume_m3;
      cur.cap += r.capacity_m3;
      byDate.set(r.timestamp, cur);
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, { vol, cap }]) => ({ date, fillRatio: cap > 0 ? vol / cap : 0 }));
  }, [dataset, selectedBasin, selectedDamId]);

  const tabLabels: Record<ViewMode, string> =
    locale === "ar"
      ? {
          dams: "السدود (36)",
          story: "قصة الماء (2014–2025)",
          oases: "واحات التمور والمائدة المائية",
          sql: "مختبر SQL (DuckDB)",
        }
      : locale === "fr"
        ? {
            dams: "Barrages (36)",
            story: "Récit hydrique (2014–2025)",
            oases: "Oasis & nappes",
            sql: "SQL Lab (DuckDB)",
          }
        : {
            dams: "Dams Explorer (36)",
            story: "Water Story (2014–2025)",
            oases: "Date Oases & Aquifers",
            sql: "SQL Lab (DuckDB)",
          };

  const showDamsView = activeView === "dams" || activeView === "story";

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div>
          <h1>{t.brand}</h1>
          <p className="subtitle">{t.subtitle}</p>
        </div>
        <div className="lang-switch" role="group" aria-label="Language">
          {(["en", "fr", "ar"] as Locale[]).map((code) => (
            <button
              key={code}
              type="button"
              className={locale === code ? "active" : ""}
              onClick={() => setLocale(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <nav className="view-tabs" role="tablist" aria-label="Dataset views">
        {(["dams", "story", "oases", "sql"] as ViewMode[]).map((mode) => (
          <button
            key={mode}
            type="button"
            role="tab"
            aria-selected={activeView === mode}
            className={activeView === mode ? "active" : ""}
            onClick={() => setActiveView(mode)}
          >
            {tabLabels[mode]}
          </button>
        ))}
      </nav>

      {activeView === "oases" && <OasesPanel locale={locale} />}

      {activeView === "sql" && <SqlLab locale={locale} />}

      {showDamsView && dataset && dataset.isSample && (
        <div className="sample-banner" role="note">
          {t.sampleBadge}
        </div>
      )}

      {showDamsView && dataset && !dataset.isSample && (
        <div className="source-banner" role="note">
          <span>
            <strong>DGBGTH / ONAGRI</strong> (via{" "}
            <a
              href="https://github.com/tanitdata/DamLevels-Data"
              target="_blank"
              rel="noreferrer"
            >
              tanitdata/DamLevels-Data
            </a>
            , CC BY 4.0) — {latestByDam.length > 0 ? `${dataset.dateRange?.min ?? ""} → ${dataset.dateRange?.max ?? ""}` : ""}{" "}
            ({dataset.rowCountDaily?.toLocaleString() ?? dataset.records.length} daily observations, monthly view)
          </span>
        </div>
      )}

      {activeView === "story" && dataset && (
        <WaterStory
          locale={locale}
          activeYear={selectedYear}
          onSelectYear={(y) => {
            setSelectedYear(y);
            setSelectedDamId(null);
          }}
          onInspectDams={(y) => {
            setSelectedYear(y);
            setSelectedDamId(null);
            setActiveView("dams");
          }}
        />
      )}

      {showDamsView && error && (
        <div className="error-banner" role="alert">
          {t.errorPrefix} {error}
        </div>
      )}

      {showDamsView && !dataset && !error && <p className="loading">{t.loading}</p>}

      {showDamsView && dataset && (
        <>
          <section className="controls">
            <label>
              <span>{t.yearLabel}</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>{t.basinLabel}</span>
              <select
                value={selectedBasin}
                onChange={(e) => {
                  setSelectedBasin(e.target.value);
                  setSelectedDamId(null);
                }}
              >
                <option value="ALL">{t.allBasins}</option>
                {basins.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            {selectedDam && (
              <button
                type="button"
                className="chip-reset"
                onClick={() => setSelectedDamId(null)}
              >
                {locale === "ar" ? selectedDam.reservoir_name_ar : selectedDam.reservoir_name} ×{" "}
                <span>{t.clearDam}</span>
              </button>
            )}
          </section>

          <section className="kpi-grid">
            <article className="kpi-card">
              <span className="kpi-label">{t.kpiFill}</span>
              <strong className="kpi-value" dir="ltr">
                {kpis.fillPct.toFixed(1)}%
              </strong>
            </article>
            <article className="kpi-card">
              <span className="kpi-label">{t.kpiVolume}</span>
              <strong className="kpi-value" dir="ltr">
                {kpis.volumeMm3.toFixed(1)} Mm³
              </strong>
            </article>
            <article className="kpi-card">
              <span className="kpi-label">{t.kpiCapacity}</span>
              <strong className="kpi-value" dir="ltr">
                {kpis.capacityMm3.toFixed(0)} Mm³
              </strong>
            </article>
            <article className="kpi-card warn">
              <span className="kpi-label">{t.kpiCritical}</span>
              <strong className="kpi-value" dir="ltr">
                {kpis.critical} / {kpis.count}
              </strong>
            </article>
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h2>{t.mapTitle}</h2>
                <p className="panel-sub">{t.mapSubtitle}</p>
              </div>
              <div className="map-legend">
                <span>
                  <i className="dot low" /> {t.legendLow}
                </span>
                <span>
                  <i className="dot mid" /> {t.legendMid}
                </span>
                <span>
                  <i className="dot high" /> {t.legendHigh}
                </span>
              </div>
            </div>
            <DamMap
              dams={latestByDam}
              locale={locale}
              selectedDamId={selectedDamId}
              onSelectDam={setSelectedDamId}
            />
          </section>

          <section className="panel">
            <h2>
              {t.trendTitle}
              {selectedDam
                ? ` — ${locale === "ar" ? selectedDam.reservoir_name_ar : selectedDam.reservoir_name}`
                : ""}
            </h2>
            <p className="panel-sub">{t.trendSubtitle}</p>
            <TrendChart points={trendPoints} thresholdLabel={t.thresholdLabel} />
          </section>

          <section className="panel">
            <div className="panel-head">
              <h2>{t.tableTitle}</h2>
              <button
                type="button"
                className="export-btn"
                onClick={() =>
                  downloadCsv(
                    filtered,
                    `odip_water_reservoirs_TN_${selectedYear}_${selectedBasin.toLowerCase()}.csv`
                  )
                }
              >
                {t.exportCsv}
              </button>
            </div>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{t.colDam}</th>
                    <th>{t.colBasin}</th>
                    <th>{t.colGov}</th>
                    <th>{t.colVolume}</th>
                    <th>{t.colCapacity}</th>
                    <th>{t.colFill}</th>
                  </tr>
                </thead>
                <tbody>
                  {latestByDam.map((dam) => {
                    const pct = Math.round(dam.fill_ratio * 1000) / 10;
                    const level = pct < 25 ? "low" : pct < 45 ? "mid" : "high";
                    const isSelected = dam.reservoir_id === selectedDamId;
                    return (
                      <tr
                        key={dam.reservoir_id}
                        className={`clickable-row${isSelected ? " selected-row" : ""}`}
                        onClick={() =>
                          setSelectedDamId(isSelected ? null : dam.reservoir_id)
                        }
                      >
                        <td className="dam-name">
                          {locale === "ar" ? dam.reservoir_name_ar : dam.reservoir_name}
                        </td>
                        <td>{dam.basin}</td>
                        <td>{dam.admin_level_1}</td>
                        <td>{(dam.current_volume_m3 / 1e6).toFixed(1)}</td>
                        <td>{(dam.capacity_m3 / 1e6).toFixed(0)}</td>
                        <td>
                          <div className="bar-cell">
                            <div className="bar-track">
                              <div
                                className={`bar-fill ${level}`}
                                style={{ width: `${Math.min(100, pct)}%` }}
                              />
                            </div>
                            <span>{pct.toFixed(1)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <ProFeatureGate
            title={t.proTitle}
            description={t.proDesc}
            ctaLabel={t.proCta}
            note={t.proUnlockedNote}
          />
        </>
      )}
    </div>
  );
}
export default App;
