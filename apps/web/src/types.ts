export interface ReservoirRecord {
  timestamp: string;
  country: string;
  year: number;
  reservoir_id: string;
  reservoir_name: string;
  reservoir_name_ar: string;
  basin: string;
  admin_level_1: string;
  capacity_m3: number;
  current_volume_m3: number;
  fill_ratio: number;
  lat: number;
  lon: number;
  source: string;
  is_sample: boolean;
}

export interface ReservoirDataset {
  schema: string;
  country: string;
  isSample: boolean;
  source: string;
  rowCountDaily?: number;
  rowCountMonthly?: number;
  dateRange?: {
    min: string;
    max: string;
  };
  records: ReservoirRecord[];
}

export interface AgriOasesRecord {
  year: number;
  country: string;
  admin_level_1: string;
  production_tonnes: number;
  tws_anomaly_cm: number;
  tws_estimated_mm3: number;
  precip_mm: number;
  heat_stress_months: number;
  ndvi_mean: number;
  source: string;
}

export interface AgriOasesDataset {
  schema: string;
  country: string;
  source: string;
  governorates: string[];
  yearRange: {
    min: number;
    max: number;
  };
  records: AgriOasesRecord[];
}
