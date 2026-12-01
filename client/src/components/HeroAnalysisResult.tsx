import { useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { UnifiedChart } from "@/components/UnifiedChart";
import { getLoginUrl } from "@/const";
import { getHeroAnalysisRange, heroChartUnits, type HeroAnalysisResult as AnalysisResult, type HeroChartFilters, type NaverKeywordResult } from "@/lib/heroAnalysis";
import { trpc } from "@/lib/trpc";
import { formatDecimal, formatDelta, formatNumber, formatPercent, formatRatio, getBlogCompetitionStrength, getBlogSearchRatio, getCompetitionLabel, getSeriesSummary } from "@/lib/naverKeywordMetrics";
import { naverShoppingCategories } from "@shared/naverShoppingCategories";

const PAGE_SIZE = 6;
const dateFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "numeric", day: "numeric", timeZone: "Asia/Seoul" });
const clickIndexFormat = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });
const errorClass = "text-sm leading-6 text-slate-400";

function dateLabel(value?: string) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : dateFormat.format(date);
}

function durationLabel(value?: number) {
  if (value === undefined || !Number.isFinite(value)) return "";
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor(value / 60) % 60;
  const seconds = String(value % 60).padStart(2, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}` : `${minutes}:${seconds}`;
}

function ResultList({ items }: { items: { title: string; href: string; image?: string | null; meta: string; description?: string }[] }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  return (
    <>
      <ul className="m-0 divide-y divide-white/10 p-0">
        {items.slice(0, limit).map(({ title, href, image, meta, description }, index) => (
          <li key={`${href}-${index}`} className="flex gap-3 py-3">
            {image && <img src={image} alt="" loading="lazy" className="aspect-video w-20 shrink-0 self-start rounded object-cover sm:w-28" />}
            <div className="min-w-0 flex-1">
              {/^(https?):\/\//i.test(href) ? (
                <a href={href} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-start gap-1.5 text-sm font-medium text-slate-100 hover:text-sky-300">
                  <span className="min-w-0 break-words">{title}</span>
                  <ExternalLink size={13} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
                </a>
              ) : <span className="break-words text-sm text-slate-100">{title}</span>}
              <p className="mt-1 break-words text-xs leading-5 text-slate-400">{meta}</p>
              {description && <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-slate-300">{description}</p>}
            </div>
          </li>
        ))}
      </ul>
      {limit < items.length && (
        <button type="button" className="py-2 text-xs font-medium text-sky-300 hover:underline" onClick={() => setLimit(value => value + PAGE_SIZE)}>결과 더보기</button>
      )}
    </>
  );
}

function ResultMetrics({ title, values }: { title: string; values: [string, string][] }) {
  return (
    <section>
      <h4 className="mb-2 text-xs font-medium text-slate-400">{title}</h4>
      <dl className="flex flex-wrap gap-x-5 gap-y-2">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-400">{label}</dt>
            <dd className="mt-0.5 text-sm font-medium tabular-nums text-slate-100">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ResultChart({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h4 className="mb-3 text-sm font-semibold text-slate-100">{title}</h4>
      <div className="h-60 min-w-0 sm:h-72">{children}</div>
    </section>
  );
}

const chartFilterFields = "mt-1 block h-9 w-full min-w-0 rounded border border-white/15 bg-slate-900 px-2 text-xs text-slate-100";
const trendAges = [["1", "12세 이하"], ["2", "10대"], ["3,4", "20대"], ["5,6", "30대"], ["7,8", "40대"], ["9,10", "50대"], ["11", "60대 이상"]];
const shoppingAges = [10, 20, 30, 40, 50, 60].map(age => [String(age), age === 60 ? "60대 이상" : `${age}대`]);

function ChartFilterConditions({ range, keywords, category, kind, applyFilters, busy, error }: {
  range: HeroChartFilters;
  keywords: string[];
  category?: string;
  kind: "naver" | "shopping";
  applyFilters: (filters: HeroChartFilters) => Promise<void>;
  busy: boolean;
  error: string;
}) {
  const ageChoices = kind === "shopping" ? shoppingAges : trendAges;
  const ageLabel = ageChoices.find(([value]) => value === range.ages?.join(","))?.[1] ?? "전체";
  const [invalidPeriod, setInvalidPeriod] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? "");
    const startDate = read("startDate");
    const endDate = read("endDate");
    setInvalidPeriod(startDate > endDate);
    if (startDate > endDate) return;
    const device = read("device");
    const gender = read("gender");
    const timeUnit = read("timeUnit");
    const age = read("age");
    const categoryCode = read("category");
    void applyFilters({
      startDate, endDate,
      timeUnit: timeUnit === "week" || timeUnit === "month" ? timeUnit : "date",
      device: device === "PC" || device === "모바일" ? device : undefined,
      gender: gender === "여성" || gender === "남성" ? gender : undefined,
      ages: age ? age.split(",") : undefined,
      categoryCode: categoryCode || undefined,
    });
  };

  return (
    <section>
      <h4 className="mb-2 text-xs font-medium text-slate-400">그래프 필터 조건</h4>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5 text-slate-200">
        <div className="flex gap-1.5">
          <dt className="text-slate-400">기간</dt>
          <dd>{range.startDate.replaceAll("-", ".")} ~ {range.endDate.replaceAll("-", ".")}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-slate-400">단위</dt>
          <dd>{heroChartUnits[range.timeUnit]}</dd>
        </div>
        <div className="flex gap-1.5">
          <dt className="text-slate-400">기기 · 성별 · 연령</dt>
          <dd>{range.device ?? "전체"} · {range.gender ?? "전체"} · {ageLabel}</dd>
        </div>
        {category && <div className="flex gap-1.5"><dt className="shrink-0 text-slate-400">카테고리</dt><dd className="min-w-0 break-words">{category}</dd></div>}
      </dl>
      <details className="group mt-2">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-sky-300 hover:underline [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">필터 조건 더보기</span>
          <span className="hidden group-open:inline">필터 조건 접기</span>
          <ChevronDown size={13} className="group-open:rotate-180" aria-hidden="true" />
        </summary>
        {keywords.length > 0 && <p className="mt-2 break-words text-xs text-slate-400">검색어: {keywords.join(" · ")}</p>}
        <form className="mt-3" onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy} className="grid min-w-0 grid-cols-2 gap-2 text-xs text-slate-400 sm:grid-cols-3">
            <label>시작일<input className={chartFilterFields} type="date" name="startDate" required max={getHeroAnalysisRange().endDate} defaultValue={range.startDate} /></label>
            <label>종료일<input className={chartFilterFields} type="date" name="endDate" required max={getHeroAnalysisRange().endDate} defaultValue={range.endDate} /></label>
            <label>단위<select className={chartFilterFields} name="timeUnit" defaultValue={range.timeUnit}>
              {Object.entries(heroChartUnits).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <label>기기<select className={chartFilterFields} name="device" defaultValue={range.device ?? ""}>
              <option value="">전체</option><option>PC</option><option>모바일</option>
            </select></label>
            <label>성별<select className={chartFilterFields} name="gender" defaultValue={range.gender ?? ""}>
              <option value="">전체</option><option>여성</option><option>남성</option>
            </select></label>
            <label>연령<select className={chartFilterFields} name="age" defaultValue={range.ages?.join(",") ?? ""}>
              <option value="">전체</option>
              {ageChoices.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            {kind === "shopping" && (
              <label className="col-span-2">카테고리 클릭량<select className={chartFilterFields} name="category" defaultValue={range.categoryCode ?? ""}>
                <option value="">검색어 기준 자동 선택</option>
                {Object.entries(naverShoppingCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></label>
            )}
          </fieldset>
          {invalidPeriod ? <p role="alert" className="mt-2 text-xs text-rose-300">시작일은 종료일보다 늦을 수 없습니다.</p> : error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
          <button disabled={busy} type="submit" className="mt-3 rounded bg-sky-400/15 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-400/25 disabled:opacity-50">
            {busy ? "조회 중…" : "필터 적용"}
          </button>
        </form>
      </details>
    </section>
  );
}

const searchLayer = { trend: true, shopping: false };
const shoppingLayer = { trend: false, shopping: true };

export default function HeroAnalysisResult({ result: initialResult, keyword }: { result: AnalysisResult; keyword: string }) {
  const [updatedResult, setUpdatedResult] = useState<AnalysisResult | null>(null);
  const [filterError, setFilterError] = useState("");
  const naverFilters = trpc.naver.unifiedInsight.useMutation();
  const shoppingFilters = trpc.naver.shoppingStatistics.useMutation();
  const busy = naverFilters.isPending || shoppingFilters.isPending;
  const result = updatedResult ?? initialResult;
  const applyFilters = async (range: HeroChartFilters) => {
    if (busy || (result.kind !== "naver" && result.kind !== "shopping")) return;
    setFilterError("");
    const { categoryCode, ...filters } = range;
    const request = { keywords: [keyword], ...filters };
    try {
      if (result.kind === "naver") {
        const data = await naverFilters.mutateAsync(request) as NaverKeywordResult;
        if (!data.success || !data.keywords.some(key => data.trend?.[key]?.length)) {
          setFilterError(data.error || "선택한 조건의 검색 트렌드가 없습니다.");
          return;
        }
        setUpdatedResult({ kind: "naver", data, range });
      } else {
        const data = await shoppingFilters.mutateAsync({
          requests: [request], keywordForCategory: keyword, categoryCode,
          categoryFilters: {
            ...filters,
            device: filters.device === "PC" ? "pc" : filters.device === "모바일" ? "mo" : undefined,
            gender: filters.gender === "남성" ? "m" : filters.gender === "여성" ? "f" : undefined,
          },
        });
        if (!data.category?.data.length && !Object.values(data.comparisons[0]?.shopping ?? {}).some(points => points.length)) {
          setFilterError(data.comparisons[0]?.error || data.category?.error || "선택한 조건의 쇼핑 트렌드가 없습니다.");
          return;
        }
        setUpdatedResult({ kind: "shopping", data, range });
      }
    } catch (cause) {
      setFilterError(cause instanceof Error ? cause.message : "필터 결과를 불러오지 못했습니다.");
    }
  };
  switch (result.kind) {
    case "error":
      return (
        <div className={errorClass}>
          <p>{result.message}</p>
          {result.loginRequired && <a href={getLoginUrl()} target="_blank" rel="noreferrer" className="mt-2 inline-block font-medium text-sky-300 hover:underline">로그인 / 가입</a>}
        </div>
      );
    case "youtube": {
      if (!result.data.success) {
        const message = result.data.error === "API Key not found" ? "내 정보에서 YouTube API 키를 연결해 주세요." : result.data.error;
        return <p className={errorClass}>{message || "YouTube 결과를 불러오지 못했습니다."}</p>;
      }
      if (!result.data.videos.length) return <p className={errorClass}>관련 영상을 찾지 못했습니다.</p>;
      return <ResultList items={result.data.videos.map((video: { id: string; title: string; thumbnail?: string; channelTitle: string; viewCount: number; publishedAt: string; durationSeconds?: number }) => ({
        title: video.title,
        href: `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`,
        image: video.thumbnail,
        meta: [video.channelTitle, `조회수 ${formatNumber(video.viewCount)}회`, dateLabel(video.publishedAt), durationLabel(video.durationSeconds)].filter(Boolean).join(" · "),
      }))} />;
    }
    case "news": {
      if (!result.data.length) return <p className={errorClass}>검색어에 해당하는 뉴스가 없습니다.</p>;
      return <ResultList items={result.data.map(item => ({
        title: item.title,
        href: item.link,
        image: item.thumbnail,
        description: item.description,
        meta: [item.source, dateLabel(item.publishedAt || item.pubDate)].filter(Boolean).join(" · "),
      }))} />;
    }
    case "naver": {
      const { data, range } = result;
      if (!data.success) return <p className={errorClass}>{data.error || "네이버 결과를 불러오지 못했습니다."}</p>;
      const tool = data.meta?.keywordTool;
      const metric = tool?.primary;
      const blogCount = data.meta?.contentVolume?.sources.find(source => source.key === "blog")?.totalDocuments ?? null;
      const ratio = getBlogSearchRatio(blogCount, metric?.monthlyTotalSearches);
      const trend = data.trend?.[data.keywords[0] ?? ""];
      const summary = getSeriesSummary(trend);
      const related = [...(tool?.related ?? [])].sort((a, b) => (b.similarity ?? 0) - (a.similarity ?? 0) || (b.monthlyTotalSearches ?? 0) - (a.monthlyTotalSearches ?? 0))[0];

      return (
        <div className="aiTestResultSections">
          <ResultMetrics title="월간 검색량" values={[
            ["PC", formatNumber(metric?.monthlyPcSearches)], ["모바일", formatNumber(metric?.monthlyMobileSearches)], ["전체", formatNumber(metric?.monthlyTotalSearches)],
          ]} />
          <ResultMetrics title="블로그 경쟁도" values={[
            ["블로그 발행수", formatNumber(blogCount)], ["경쟁강도", getBlogCompetitionStrength(ratio)], ["검색 비율", formatDecimal(ratio)],
          ]} />
          <ResultMetrics title="검색 관심도" values={[["현재", formatRatio(summary.latest)], ["직전 구간 대비", formatDelta(summary.delta)]]} />
          <ResultMetrics title="월간 클릭량" values={[
            ["전체", formatDecimal(metric?.monthlyTotalClicks)], ["PC", formatDecimal(metric?.monthlyPcClicks)], ["모바일", formatDecimal(metric?.monthlyMobileClicks)],
          ]} />
          <ResultMetrics title="키워드 등급" values={[
            ["등급", getCompetitionLabel(metric?.competition)], ["광고 노출 깊이", formatDecimal(metric?.averageAdDepth)],
          ]} />
          {tool?.error && <p className={errorClass}>{tool.error}</p>}
          {tool && tool.recommended.length > 0 && (
            <section>
              <h4 className="mb-2 text-xs font-medium text-slate-400">추천 키워드</h4>
              <p className="break-words text-sm leading-6 text-slate-100">{tool.recommended.map(item => item.keyword).join(" · ")}</p>
            </section>
          )}
          {related && <ResultMetrics title="연관 키워드" values={[
            ["키워드", related.keyword], ["등급", getCompetitionLabel(related.competition)], ["검색량", formatNumber(related.monthlyTotalSearches)],
            ["클릭량", formatDecimal(related.monthlyTotalClicks)], ["유사도", formatPercent(related.similarity)],
          ]} />}
          {Boolean(trend?.length) && (
            <>
              <ResultChart title="검색 트렌드 비교">
                <UnifiedChart data={{ keywords: data.keywords, trend: data.trend, shopping: {} }} visibleLayers={searchLayer} {...range} />
              </ResultChart>
              <ChartFilterConditions kind="naver" range={range} keywords={data.keywords.filter(keyword => data.trend[keyword]?.length)} applyFilters={applyFilters} busy={busy} error={filterError} />
            </>
          )}
        </div>
      );
    }
    case "shopping": {
      const { data, range } = result;
      const comparison = data.comparisons[0];
      const shopping = comparison?.shopping ?? {};
      const keywords = Object.keys(shopping).filter(keyword => shopping[keyword].length > 0);
      const category = data.category;
      const name = category && (data.categoryPath.at(-1)?.label || naverShoppingCategories[category.categoryCode as keyof typeof naverShoppingCategories] || category.categoryCode);
      const categorySeries = category && name && category.data.length ? { name, points: category.data } : undefined;
      const latest = categorySeries?.points.at(-1);
      const categoryLabel = data.categoryPath.map(item => item.label).join(" > ") || name || undefined;
      if (!keywords.length && !categorySeries) return <p className={errorClass}>{comparison?.error || category?.error || "쇼핑 클릭량 데이터를 찾지 못했습니다."}</p>;
      return (
        <div className="aiTestResultSections">
          {latest && <p className="text-xs text-slate-400">{name} · 최신 클릭 지수 <strong className="text-sky-200">{clickIndexFormat.format(latest.ratio)}</strong> · {latest.period} 기준</p>}
          <ResultChart title="쇼핑 트렌드 비교">
            <UnifiedChart data={{ keywords, trend: {}, shopping, categorySeries }} visibleLayers={shoppingLayer} {...range} />
          </ResultChart>
          <ChartFilterConditions kind="shopping" range={range} keywords={keywords} category={categoryLabel} applyFilters={applyFilters} busy={busy} error={filterError} />
        </div>
      );
    }
  }
}
