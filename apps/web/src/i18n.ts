export type Locale = "en" | "fr" | "ar";

export const LOCALE_DIR: Record<Locale, "ltr" | "rtl"> = {
  en: "ltr",
  fr: "ltr",
  ar: "rtl",
};

export interface Strings {
  brand: string;
  subtitle: string;
  sampleBadge: string;
  yearLabel: string;
  basinLabel: string;
  allBasins: string;
  kpiFill: string;
  kpiVolume: string;
  kpiCapacity: string;
  kpiCritical: string;
  trendTitle: string;
  trendSubtitle: string;
  thresholdLabel: string;
  tableTitle: string;
  colDam: string;
  colBasin: string;
  colGov: string;
  colVolume: string;
  colCapacity: string;
  colFill: string;
  proTitle: string;
  proDesc: string;
  proCta: string;
  proUnlockedNote: string;
  loading: string;
  errorPrefix: string;
  mapTitle: string;
  mapSubtitle: string;
  clearDam: string;
  exportCsv: string;
  legendLow: string;
  legendMid: string;
  legendHigh: string;
}

export const TRANSLATIONS: Record<Locale, Strings> = {
  en: {
    brand: "ODIP Tunisia",
    subtitle: "Water Reserves & Agri-Resilience Intelligence",
    sampleBadge: "Prototype sample data (is_sample=true) — schema: water_reservoirs_v1",
    yearLabel: "Year",
    basinLabel: "Basin",
    allBasins: "All basins",
    kpiFill: "Weighted Fill Ratio",
    kpiVolume: "Stored Volume",
    kpiCapacity: "Total Capacity",
    kpiCritical: "Dams Below 25%",
    trendTitle: "Reservoir Fill Ratio Trajectory",
    trendSubtitle: "Monthly weighted fill ratio across selected dams (25% drought threshold shown)",
    thresholdLabel: "Drought threshold (25%)",
    tableTitle: "Major Dams — Latest Snapshot",
    colDam: "Dam",
    colBasin: "Basin",
    colGov: "Governorate",
    colVolume: "Volume (Mm³)",
    colCapacity: "Capacity (Mm³)",
    colFill: "Fill",
    proTitle: "Pro Intelligence Export",
    proDesc: "Unlock Hive-partitioned Parquet downloads, delegation drilldowns, and automated threshold alerts.",
    proCta: "Preview Pro Tier ($9–$19/mo)",
    proUnlockedNote: "Stripe / Apple Pay / Google Pay checkout connects via Edge API once configured.",
    loading: "Loading water_reservoirs_v1 snapshot…",
    errorPrefix: "Failed to load dataset:",
    mapTitle: "Tunisia Reservoir Map",
    mapSubtitle: "Marker size reflects capacity; click any dam to filter the trajectory chart.",
    clearDam: "Show all dams",
    exportCsv: "Export CSV",
    legendLow: "< 25% Critical",
    legendMid: "25–45% Watch",
    legendHigh: "≥ 45% Healthy",
  },
  fr: {
    brand: "ODIP Tunisie",
    subtitle: "Intelligence des Réserves Hydriques & Résilience Agricole",
    sampleBadge: "Données prototypes (is_sample=true) — schéma : water_reservoirs_v1",
    yearLabel: "Année",
    basinLabel: "Bassin",
    allBasins: "Tous les bassins",
    kpiFill: "Taux de remplissage pondéré",
    kpiVolume: "Volume stocké",
    kpiCapacity: "Capacité totale",
    kpiCritical: "Barrages < 25%",
    trendTitle: "Trajectoire du taux de remplissage",
    trendSubtitle: "Taux mensuel pondéré sur la sélection (seuil de sécheresse à 25 %)",
    thresholdLabel: "Seuil de sécheresse (25 %)",
    tableTitle: "Grands barrages — Dernier relevé",
    colDam: "Barrage",
    colBasin: "Bassin",
    colGov: "Gouvernorat",
    colVolume: "Volume (Mm³)",
    colCapacity: "Capacité (Mm³)",
    colFill: "Remplissage",
    proTitle: "Export Pro Intelligence",
    proDesc: "Débloquez les exports Parquet partitionnés Hive, les analyses par délégation et les alertes de seuil.",
    proCta: "Aperçu de l'offre Pro (9–19 €/mois)",
    proUnlockedNote: "Le paiement Stripe / Apple Pay / Google Pay se connecte via l'Edge API.",
    loading: "Chargement de water_reservoirs_v1…",
    errorPrefix: "Échec du chargement :",
    mapTitle: "Carte des barrages de Tunisie",
    mapSubtitle: "La taille indique la capacité ; cliquez un barrage pour filtrer la courbe.",
    clearDam: "Tous les barrages",
    exportCsv: "Exporter CSV",
    legendLow: "< 25 % Critique",
    legendMid: "25–45 % Vigilance",
    legendHigh: "≥ 45 % Satisfaisant",
  },
  ar: {
    brand: "ODIP تونس",
    subtitle: "ذكاء الموارد المائية والمرونة الفلاحية",
    sampleBadge: "بيانات نموذجية أولية (is_sample=true) — المخطط: water_reservoirs_v1",
    yearLabel: "السنة",
    basinLabel: "الحوض",
    allBasins: "جميع الأحواض",
    kpiFill: "نسبة الامتلاء المرجحة",
    kpiVolume: "المخزون الحالي",
    kpiCapacity: "السعة الجملية",
    kpiCritical: "سدود أقل من 25%",
    trendTitle: "تطور نسبة امتلاء السدود",
    trendSubtitle: "المعدل الشهري المرجح للسدود المحددة (عتبة الجفاف 25%)",
    thresholdLabel: "عتبة الجفاف (25%)",
    tableTitle: "أهم السدود — آخر وضعية",
    colDam: "السد",
    colBasin: "الحوض",
    colGov: "الولاية",
    colVolume: "المخزون (مليون م³)",
    colCapacity: "السعة (مليون م³)",
    colFill: "الامتلاء",
    proTitle: "تصدير البيانات المتقدمة (Pro)",
    proDesc: "افتح تحميل ملفات Parquet المقسمة، التحليل حسب المعتمديات، والتنبيهات الآلية.",
    proCta: "معاينة باقة Pro",
    proUnlockedNote: "يتم ربط الدفع عبر Stripe وApple Pay وGoogle Pay عند تفعيل واجهة Edge API.",
    loading: "جاري تحميل بيانات water_reservoirs_v1…",
    errorPrefix: "تعذر تحميل البيانات:",
    mapTitle: "خريطة السدود التونسية",
    mapSubtitle: "حجم العلامة يمثل السعة؛ انقر على أي سد لتصفية المنحنى.",
    clearDam: "عرض جميع السدود",
    exportCsv: "تصدير CSV",
    legendLow: "< 25% حرج",
    legendMid: "25–45% مراقبة",
    legendHigh: "≥ 45% جيد",
  },
};
