import * as duckdb from "@duckdb/duckdb-wasm";
import ehWorkerUrl from "@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url";
import mvpWorkerUrl from "@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url";
import ehWasmUrl from "@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url";
import mvpWasmUrl from "@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url";

export interface ParquetPartition {
  path: string;
  bytes: number;
}

export interface DatasetManifest {
  schema: string;
  version: string;
  domain: string;
  compression: string;
  rowCount: number;
  partitions?: ParquetPartition[];
}

export interface DuckDbState {
  db: duckdb.AsyncDuckDB;
  conn: duckdb.AsyncDuckDBConnection;
  loadedPartitions: number;
  totalBytes: number;
  damRows: number;
  oasesRows: number;
  initMs: number;
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, string | number | boolean | null>[];
  elapsedMs: number;
  rowCount: number;
}

let cachedPromise: Promise<DuckDbState> | null = null;

function formatCellValue(value: unknown): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") {
    const asNum = Number(value);
    return Number.isSafeInteger(asNum) ? asNum : value.toString();
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    return Number.isInteger(value) ? value : Math.round(value * 1000) / 1000;
  }
  if (typeof value === "boolean" || typeof value === "string") {
    return value;
  }
  if (typeof value === "object") {
    // Handle Apache Arrow Date/Timestamp/Decimal wrappers
    if (typeof (value as { toJSON?: () => unknown }).toJSON === "function") {
      const jsonVal = (value as { toJSON: () => unknown }).toJSON();
      if (typeof jsonVal === "string" || typeof jsonVal === "number" || typeof jsonVal === "boolean") {
        return jsonVal;
      }
    }
    return String(value);
  }
  return String(value);
}

async function fetchManifest(baseUrl: string, domain: string): Promise<DatasetManifest> {
  const res = await fetch(`${baseUrl}data/v1/${domain}/manifest.json`);
  if (!res.ok) {
    throw new Error(`Failed to fetch ${domain} manifest (HTTP ${res.status})`);
  }
  return (await res.json()) as DatasetManifest;
}

async function registerDomainParquet(
  db: duckdb.AsyncDuckDB,
  baseUrl: string,
  manifest: DatasetManifest
): Promise<{ paths: string[]; bytes: number }> {
  const partitions = manifest.partitions ?? [];
  if (partitions.length === 0) {
    throw new Error(`No Parquet partitions listed in ${manifest.domain} manifest`);
  }

  let totalBytes = 0;
  const virtualPaths: string[] = [];

  await Promise.all(
    partitions.map(async (part) => {
      const cleanPath = part.path.replace(/^\/+/, "");
      const fetchUrl = `${baseUrl}data/${cleanPath}`;
      const res = await fetch(fetchUrl);
      if (!res.ok) {
        throw new Error(`Failed to load Parquet partition ${cleanPath} (HTTP ${res.status})`);
      }
      const buffer = new Uint8Array(await res.arrayBuffer());
      totalBytes += buffer.byteLength;
      await db.registerFileBuffer(cleanPath, buffer);
      virtualPaths.push(cleanPath);
    })
  );

  virtualPaths.sort();
  return { paths: virtualPaths, bytes: totalBytes };
}

export function initDuckDb(onStatus?: (message: string) => void): Promise<DuckDbState> {
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    const start = performance.now();
    onStatus?.("Selecting DuckDB-Wasm bundle…");

    const manualBundles: duckdb.DuckDBBundles = {
      mvp: {
        mainModule: new URL(mvpWasmUrl, window.location.href).href,
        mainWorker: new URL(mvpWorkerUrl, window.location.href).href,
      },
      eh: {
        mainModule: new URL(ehWasmUrl, window.location.href).href,
        mainWorker: new URL(ehWorkerUrl, window.location.href).href,
      },
    };

    const bundle = await duckdb.selectBundle(manualBundles);
    if (!bundle.mainWorker) {
      throw new Error("DuckDB-Wasm worker bundle unavailable");
    }

    onStatus?.("Fetching DuckDB-Wasm worker…");
    const workerRes = await fetch(bundle.mainWorker);
    if (!workerRes.ok) {
      throw new Error(`Failed to fetch DuckDB worker (HTTP ${workerRes.status}): ${bundle.mainWorker}`);
    }
    const workerBlobUrl = URL.createObjectURL(
      new Blob([await workerRes.arrayBuffer()], { type: "text/javascript" })
    );

    const worker = new Worker(workerBlobUrl);
    let rejectWorkerError: ((err: Error) => void) | null = null;
    const workerErrorPromise = new Promise<never>((_, reject) => {
      rejectWorkerError = reject;
    });
    const onWorkerError = (ev: ErrorEvent) => {
      rejectWorkerError?.(new Error(`DuckDB worker error: ${ev.message || "failed to initialize"}`));
    };
    worker.addEventListener("error", onWorkerError);

    onStatus?.("Instantiating DuckDB-Wasm binary…");
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const db = new duckdb.AsyncDuckDB(logger, worker);

    await Promise.race([
      db.instantiate(bundle.mainModule, bundle.pthreadWorker),
      workerErrorPromise,
    ]);
    worker.removeEventListener("error", onWorkerError);
    URL.revokeObjectURL(workerBlobUrl);

    const conn = await db.connect();

    const baseUrl = import.meta.env.BASE_URL;
    onStatus?.("Fetching ZSTD Hive Parquet partitions…");

    const [damsManifest, oasesManifest] = await Promise.all([
      fetchManifest(baseUrl, "water_reservoirs"),
      fetchManifest(baseUrl, "agri_oases"),
    ]);

    const [damsReg, oasesReg] = await Promise.all([
      registerDomainParquet(db, baseUrl, damsManifest),
      registerDomainParquet(db, baseUrl, oasesManifest),
    ]);

    onStatus?.("Mounting SQL views over Parquet…");

    const damListSql = damsReg.paths.map((p) => `'${p}'`).join(", ");
    const oasesListSql = oasesReg.paths.map((p) => `'${p}'`).join(", ");

    await conn.query(`
      CREATE OR REPLACE VIEW water_reservoirs_daily AS
      SELECT * FROM read_parquet([${damListSql}], hive_partitioning=true);
    `);

    await conn.query(`
      CREATE OR REPLACE VIEW agri_oases AS
      SELECT * FROM read_parquet([${oasesListSql}], hive_partitioning=true);
    `);

    const initMs = Math.round(performance.now() - start);
    return {
      db,
      conn,
      loadedPartitions: damsReg.paths.length + oasesReg.paths.length,
      totalBytes: damsReg.bytes + oasesReg.bytes,
      damRows: damsManifest.rowCount,
      oasesRows: oasesManifest.rowCount,
      initMs,
    };
  })().catch((err) => {
    cachedPromise = null;
    throw err;
  });

  return cachedPromise;
}

export async function runSqlQuery(state: DuckDbState, sql: string): Promise<QueryResult> {
  const start = performance.now();
  const table = await state.conn.query(sql);
  const elapsedMs = Math.round((performance.now() - start) * 10) / 10;

  const columns = table.schema.fields.map((f) => f.name);
  const rawRows = table.toArray();
  const rows: Record<string, string | number | boolean | null>[] = rawRows.map((row) => {
    const obj: Record<string, string | number | boolean | null> = {};
    const plain = typeof row.toJSON === "function" ? row.toJSON() : row;
    for (const col of columns) {
      obj[col] = formatCellValue(plain[col]);
    }
    return obj;
  });

  return {
    columns,
    rows,
    elapsedMs,
    rowCount: rows.length,
  };
}
