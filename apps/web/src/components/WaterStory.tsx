import type { Locale } from "../i18n";

export interface StoryChapter {
  year: number;
  title: Record<Locale, string>;
  metric: string;
  summary: Record<Locale, string>;
}

const CHAPTERS: StoryChapter[] = [
  {
    year: 2015,
    metric: "65.5% avg · 83.5% peak",
    title: {
      en: "1. The High-Water Baseline (2015)",
      fr: "1. Le niveau haut de référence (2015)",
      ar: "1. سنة الوفرة المرجعية (2015)",
    },
    summary: {
      en: "Strong northern winter rains pushed national dam storage above 80% in early 2015, keeping reserves above 54% all year.",
      fr: "Des pluies hivernales abondantes ont porté les réserves au-dessus de 80 % début 2015, restant au-delà de 54 % toute l'année.",
      ar: "رفعت أمطار الشتاء الغزيرة مخزون السدود فوق 80% بداية 2015 مع الحفاظ على مستوى يفوق 54% طوال السنة.",
    },
  },
  {
    year: 2017,
    metric: "38.3% avg · 26.4% low",
    title: {
      en: "2. First Dry Warning (2017)",
      fr: "2. Premier signal de sécheresse (2017)",
      ar: "2. أول إنذار جفاف (2017)",
    },
    summary: {
      en: "Two drier winters cut average fill nearly in half relative to 2015, brushing just above the 25% drought threshold.",
      fr: "Deux hivers plus secs ont presque divisé par deux le remplissage moyen, frôlant le seuil de sécheresse de 25 %.",
      ar: "قلّص شتاءان جافان معدل الامتلاء بنحو النصف مقارنة بسنة 2015 ليقترب من عتبة الجفاف البالغة 25%.",
    },
  },
  {
    year: 2019,
    metric: "69.3% avg · 80.0% peak",
    title: {
      en: "3. The Last Wet Winter (2019)",
      fr: "3. Le dernier hiver humide (2019)",
      ar: "3. آخر شتاء ماطر (2019)",
    },
    summary: {
      en: "A strong rebound refilled major dams to 80% peak capacity — Tunisia's highest sustained annual average in the 2014–2025 record.",
      fr: "Un fort rebond a rempli les grands barrages à 80 % — la moyenne annuelle la plus élevée de la période 2014–2025.",
      ar: "أعاد الانتعاش الكبير امتلاء السدود إلى ذروة 80% مسجلاً أعلى معدل سنوي في سلسلة 2014–2025.",
    },
  },
  {
    year: 2024,
    metric: "28.0% avg · 20.3% trough",
    title: {
      en: "4. Plunge Below 25% (2023–2024)",
      fr: "4. Chute sous les 25 % (2023–2024)",
      ar: "4. التراجع دون 25% (2023–2024)",
    },
    summary: {
      en: "Prolonged drought drove national storage down to 20.3% in 2024 — less than a third of 2019 levels.",
      fr: "La sécheresse prolongée a ramené le stock national à 20,3 % en 2024 — moins d'un tiers du niveau de 2019.",
      ar: "دفع الجفاف المتواصل المخزون الوطني إلى 20.3% في 2024 — أقل من ثلث مستوى سنة 2019.",
    },
  },
  {
    year: 2025,
    metric: "33.8% avg · 27.4% Oct 2025",
    title: {
      en: "5. Fragile Recovery (2025)",
      fr: "5. Reprise fragile (2025)",
      ar: "5. تعافٍ هشّ (2025)",
    },
    summary: {
      en: "Modest winter inflows lifted reserves to 40.1% peak, settling at 27.4% (649.3 Mm³) by Oct 2025 with half of dams still below 25%.",
      fr: "Des apports modestes ont porté le pic à 40,1 %, puis 27,4 % (649,3 Mm³) en oct. 2025 avec la moitié des barrages sous 25 %.",
      ar: "رفعت الإيرادات الشتوية المحدودة الذروة إلى 40.1% قبل أن تستقر عند 27.4% (649.3 مليون م³) في أكتوبر 2025.",
    },
  },
];

interface WaterStoryProps {
  locale: Locale;
  activeYear: number;
  onSelectYear: (year: number) => void;
  onInspectDams: (year: number) => void;
}

export function WaterStory({
  locale,
  activeYear,
  onSelectYear,
  onInspectDams,
}: WaterStoryProps) {
  const activeIdx = Math.max(
    0,
    CHAPTERS.findIndex((c) => c.year === activeYear)
  );
  const current = CHAPTERS[activeIdx];

  const heading =
    locale === "ar"
      ? "11 سنة من الإجهاد المائي في تونس (2014–2025)"
      : locale === "fr"
        ? "11 ans de stress hydrique en Tunisie (2014–2025)"
        : "11 Years of Water Stress in Tunisia (2014–2025)";

  const inspectLabel =
    locale === "ar"
      ? `استكشف خريطة سنة ${current.year}`
      : locale === "fr"
        ? `Explorer la carte ${current.year}`
        : `Explore ${current.year} on Dam Map`;

  return (
    <section className="panel story-panel">
      <h2>{heading}</h2>
      <div className="story-steps" role="tablist" aria-label="Story chapters">
        {CHAPTERS.map((ch) => (
          <button
            key={ch.year}
            type="button"
            role="tab"
            aria-selected={ch.year === activeYear}
            className={`story-step${ch.year === activeYear ? " active" : ""}`}
            onClick={() => onSelectYear(ch.year)}
          >
            <strong>{ch.year}</strong>
            <span>{ch.metric.split("·")[0].trim()}</span>
          </button>
        ))}
      </div>

      <article className="story-card">
        <div className="story-meta" dir="ltr">
          {current.metric}
        </div>
        <h3>{current.title[locale]}</h3>
        <p>{current.summary[locale]}</p>
        <div className="story-actions">
          <button
            type="button"
            className="export-btn"
            disabled={activeIdx === 0}
            onClick={() => onSelectYear(CHAPTERS[Math.max(0, activeIdx - 1)].year)}
          >
            ← Prev
          </button>
          <button
            type="button"
            className="pro-btn"
            onClick={() => onInspectDams(current.year)}
          >
            {inspectLabel}
          </button>
          <button
            type="button"
            className="export-btn"
            disabled={activeIdx === CHAPTERS.length - 1}
            onClick={() =>
              onSelectYear(CHAPTERS[Math.min(CHAPTERS.length - 1, activeIdx + 1)].year)
            }
          >
            Next →
          </button>
        </div>
      </article>
    </section>
  );
}
