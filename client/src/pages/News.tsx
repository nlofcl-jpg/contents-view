import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { Link, useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { getIssueOpeningParagraph, stripIssueBodyFormatting } from "@shared/issueBody";
import IssueDate from "@/components/IssueDate";
import { SearchGlowForm } from "@/components/SearchGlowForm";
import NewsTrendHeader from "@/components/NewsTrendHeader";
import NewsBriefingSidebar from "@/components/NewsBriefingSidebar";
import { issueFocusCategories, matchesIssueFocusCategory, type IssueFocusCategory } from "@/lib/issueFocusCategories";
import { issueFocusLabel } from "@/lib/newsNavigation";

interface NewsItem {
  title: string;
  link: string;
  pubDate?: string;
  publishedAt?: string;
  description: string;
  source: string;
  thumbnail: string | null;
}

interface PublishedIssue {
  id: string;
  title: string;
  summary: string;
  thumbnail_url: string | null;
  article_title: string | null;
  article_summary: string | null;
  category: string | null;
  created_at: string;
}

interface NewsSessionCache {
  latest: NewsItem[];
  nation: NewsItem[];
  business: NewsItem[];
  technology: NewsItem[];
  entertainment: NewsItem[];
}

const NEWS_SESSION_CACHE_KEY = "contents-view-news-page-cache-v1";

function getInitialContentTab(): "news" | "issues" | "search" {
  if (typeof window === "undefined") return "news";
  return window.location.pathname === "/news/issues" ? "issues" : "news";
}

function getIssueDisplayTitle(issue: PublishedIssue) {
  return issue.article_title || issue.title;
}

function getIssueDisplaySummary(issue: PublishedIssue) {
  const summary = stripIssueBodyFormatting(issue.summary);
  return summary && summary !== issue.title.trim() && summary !== getIssueDisplayTitle(issue).trim()
    ? summary
    : issue.article_summary?.trim() || "";
}

function readNewsSessionCache(): NewsSessionCache | null {
  if (typeof window === "undefined") return null;

  try {
    const stored = window.sessionStorage.getItem(NEWS_SESSION_CACHE_KEY);
    if (!stored) return null;

    const cache = JSON.parse(stored) as NewsSessionCache;
    return Array.isArray(cache.latest)
      && Array.isArray(cache.nation)
      && Array.isArray(cache.business)
      && Array.isArray(cache.technology)
      && Array.isArray(cache.entertainment)
      ? cache
      : null;
  } catch {
    return null;
  }
}

export default function News() {
  const [location, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [activeContentTab, setActiveContentTab] = useState<"news" | "issues" | "search">(getInitialContentTab);
  const [newsSessionCache, setNewsSessionCache] = useState<NewsSessionCache | null>(readNewsSessionCache);
  const [issues, setIssues] = useState<PublishedIssue[]>([]);
  const [issuesPage, setIssuesPage] = useState(1);
  const [issueCategory, setIssueCategory] = useState<IssueFocusCategory>("all");
  const [isLoadingIssues, setIsLoadingIssues] = useState(false);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const shouldFetchLatestNews = !newsSessionCache || selectedCategory !== "all";
  const shouldFetchFeaturedNews = !newsSessionCache;

  useEffect(() => {
    setActiveContentTab(window.location.pathname === "/news/issues" ? "issues" : "news");
  }, [location]);

  // Category definitions
  const categories = [
    { id: 'all', label: '전체' },
    { id: 'nation', label: '정치/사회' },
    { id: 'business', label: '경제' },
    { id: 'technology', label: 'IT·과학' },
    { id: 'entertainment', label: '연예' },
    { id: 'sports', label: '스포츠' },
    { id: 'health', label: '건강' },
    { id: 'world', label: '국제' },
  ];

  // Fetch latest news for selected category
  const { data: latestNewsResponse, isLoading: isLoadingLatest } = trpc.news.getLatestNews.useQuery(
    { limit: 30, category: selectedCategory },
    {
      enabled: shouldFetchLatestNews,
      retry: 1,
      refetchOnWindowFocus: false,
    }
  );

  // Include news from these categories in the combined list.
  const { data: nationNewsResponse } = trpc.news.getLatestNews.useQuery(
    { limit: 2, category: 'nation' },
    { enabled: shouldFetchFeaturedNews, retry: 1, refetchOnWindowFocus: false }
  );

  const { data: businessNewsResponse } = trpc.news.getLatestNews.useQuery(
    { limit: 2, category: 'business' },
    { enabled: shouldFetchFeaturedNews, retry: 1, refetchOnWindowFocus: false }
  );

  const { data: technologyNewsResponse } = trpc.news.getLatestNews.useQuery(
    { limit: 2, category: 'technology' },
    { enabled: shouldFetchFeaturedNews, retry: 1, refetchOnWindowFocus: false }
  );

  const { data: entertainmentNewsResponse } = trpc.news.getLatestNews.useQuery(
    { limit: 2, category: 'entertainment' },
    { enabled: shouldFetchFeaturedNews, retry: 1, refetchOnWindowFocus: false }
  );

  const latestNewsData = selectedCategory === "all"
    ? newsSessionCache?.latest ?? latestNewsResponse
    : latestNewsResponse;
  const nationNewsData = newsSessionCache?.nation ?? nationNewsResponse;
  const businessNewsData = newsSessionCache?.business ?? businessNewsResponse;
  const technologyNewsData = newsSessionCache?.technology ?? technologyNewsResponse;
  const entertainmentNewsData = newsSessionCache?.entertainment ?? entertainmentNewsResponse;

  useEffect(() => {
    if (
      newsSessionCache
      || !Array.isArray(latestNewsResponse)
      || !Array.isArray(nationNewsResponse)
      || !Array.isArray(businessNewsResponse)
      || !Array.isArray(technologyNewsResponse)
      || !Array.isArray(entertainmentNewsResponse)
    ) {
      return;
    }

    const nextCache: NewsSessionCache = {
      latest: latestNewsResponse as NewsItem[],
      nation: nationNewsResponse as NewsItem[],
      business: businessNewsResponse as NewsItem[],
      technology: technologyNewsResponse as NewsItem[],
      entertainment: entertainmentNewsResponse as NewsItem[],
    };

    window.sessionStorage.setItem(NEWS_SESSION_CACHE_KEY, JSON.stringify(nextCache));
    setNewsSessionCache(nextCache);
  }, [
    businessNewsResponse,
    entertainmentNewsResponse,
    latestNewsResponse,
    nationNewsResponse,
    newsSessionCache,
    technologyNewsResponse,
  ]);

  useEffect(() => {
    if (activeContentTab !== "issues" || !supabase) return;

    let cancelled = false;
    setIsLoadingIssues(true);
    setIssuesError(null);

    supabase
      .from("issues")
      .select("id,title,summary,thumbnail_url,article_title,article_summary,category,created_at")
      .eq("is_published", true)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setIssuesError(error.message);
          setIssues([]);
        } else {
          setIssues((data ?? []) as PublishedIssue[]);
          setIssuesPage(1);
        }
        setIsLoadingIssues(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeContentTab]);

  const visibleNews = useMemo(() => {
    const latest = Array.isArray(latestNewsData) ? latestNewsData as NewsItem[] : [];
    if (selectedCategory !== "all") return latest;

    const categoryNews = [nationNewsData, businessNewsData, technologyNewsData, entertainmentNewsData]
      .flatMap(items => Array.isArray(items) ? items as NewsItem[] : []);
    const uniqueNews = new Map<string, NewsItem>();
    for (const news of [...latest, ...categoryNews]) {
      const key = news.link || `${news.title}:${news.source}`;
      if (!uniqueNews.has(key)) uniqueNews.set(key, news);
    }

    return Array.from(uniqueNews.values()).sort((a, b) => {
      const aTime = new Date(a.pubDate || a.publishedAt || 0).getTime() || 0;
      const bTime = new Date(b.pubDate || b.publishedAt || 0).getTime() || 0;
      return bTime - aTime;
    });
  }, [selectedCategory, latestNewsData, nationNewsData, businessNewsData, technologyNewsData, entertainmentNewsData]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedQuery = searchQuery.trim();
    if (!trimmedQuery) return;
    setLocation(`/news/search?keyword=${encodeURIComponent(trimmedQuery)}`);
  };

  const formatDate = (dateString: string | undefined) => {
    if (!dateString) return '';
    try {
      const date = new Date(dateString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 60) return `${diffMins}분 전`;
      if (diffHours < 24) return `${diffHours}시간 전`;
      if (diffDays < 7) return `${diffDays}일 전`;
      
      return date.toLocaleDateString("ko-KR");
    } catch {
      return '';
    }
  };

  const isLoadingNews = isLoadingLatest || (selectedCategory === "all" && shouldFetchFeaturedNews
    && (!nationNewsData || !businessNewsData || !technologyNewsData || !entertainmentNewsData));
  const featuredIssue = issues[0];
  const featuredExcerpt = featuredIssue
    ? getIssueOpeningParagraph(featuredIssue.summary) || getIssueOpeningParagraph(featuredIssue.article_summary ?? "")
    : "";
  const remainingIssues = issueCategory === "all"
    ? issues.slice(1)
    : issues.filter(issue => matchesIssueFocusCategory(issue.category, issueCategory));
  const issuePageCount = Math.max(1, Math.ceil(remainingIssues.length / 10));
  const visibleIssueList = remainingIssues.slice((issuesPage - 1) * 10, issuesPage * 10);
  const firstPageNumber = Math.floor((issuesPage - 1) / 10) * 10 + 1;
  const issuePageNumbers = Array.from(
    { length: Math.min(10, issuePageCount - firstPageNumber + 1) },
    (_, index) => firstPageNumber + index,
  );

  // Get the most recent update time from all news data
  const getLatestUpdateTime = useMemo(() => {
    const allNews = [
      ...(Array.isArray(nationNewsData) ? nationNewsData : []),
      ...(Array.isArray(businessNewsData) ? businessNewsData : []),
      ...(Array.isArray(technologyNewsData) ? technologyNewsData : []),
      ...(Array.isArray(entertainmentNewsData) ? entertainmentNewsData : []),
      ...(Array.isArray(latestNewsData) ? latestNewsData : []),
    ];

    if (allNews.length === 0) return null;

    const latestDate = allNews.reduce((latest, news) => {
      const newsDate = new Date((news.pubDate || (news as any).publishedAt) || 0);
      return newsDate > latest ? newsDate : latest;
    }, new Date(0));

    if (latestDate.getTime() === 0) return null;

    return latestDate;
  }, [nationNewsData, businessNewsData, technologyNewsData, entertainmentNewsData, latestNewsData]);

  const formatUpdateTime = (date: Date | null) => {
    if (!date) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${year}.${month}.${day} ${hours}:${minutes} 기준`;
  };

  return (
    <div className="pageContainer newsPageContainer">
      <NewsTrendHeader />

      {activeContentTab === "news" ? (
        <section aria-label="최신 뉴스 목록">
          {getLatestUpdateTime && (
            <p className="newsCardsUpdateTime">{formatUpdateTime(getLatestUpdateTime)}</p>
          )}

          <div className="newsBriefingLayout latestNewsLayout">
            {/* Category Tabs */}
            <div className="newsCategoryFilters mb-8 flex flex-wrap gap-2 border-b border-gray-700 pb-4">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                    selectedCategory === cat.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
            <div className="latestNewsArticles min-w-0">
              {isLoadingNews ? (
                <div className="text-center text-gray-400">뉴스를 불러오는 중...</div>
              ) : visibleNews.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 md:gap-6">
                  {visibleNews.map((news: NewsItem) => (
                    <div
                      key={news.link}
                      className="flex min-w-0 flex-col overflow-hidden rounded-lg bg-gray-900 transition-colors hover:bg-gray-800"
                    >
                      {news.thumbnail && (
                        <div className="w-full h-32 bg-gray-800 overflow-hidden">
                          <img
                            src={news.thumbnail}
                            alt={news.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex flex-1 flex-col p-3 md:p-4">
                        <div className="mb-2 flex min-w-0 items-center gap-1.5 md:gap-2">
                          <span className="min-w-0 truncate text-xs text-gray-500" title={news.source}>{news.source}</span>
                          <span className="shrink-0 whitespace-nowrap text-xs text-gray-500">{formatDate(news.publishedAt || news.pubDate)}</span>
                        </div>
                        <h3 className="mb-2 line-clamp-2 min-h-10 text-sm leading-5 font-semibold text-white md:min-h-12 md:text-base md:leading-6">
                          {news.title}
                        </h3>
                        <a
                          href={news.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-auto self-start text-sm font-medium text-blue-400 hover:text-blue-300"
                        >
                          원문 보기 →
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-gray-400">뉴스를 불러올 수 없습니다.</div>
              )}
            </div>
            <NewsBriefingSidebar collectionsOnly />
          </div>
        </section>
      ) : activeContentTab === "issues" ? (
        <section className="issuesSection" role="tabpanel" aria-label={`${issueFocusLabel} 목록`}>
          {!isLoadingIssues && !issuesError && featuredIssue && (
            <Link href={`/news/issues/${featuredIssue.id}`} className="issueFeaturedCard">
              <div className={`issueFeaturedMedia${featuredIssue.thumbnail_url ? "" : " issueCardImageFallback"}`}>
                {featuredIssue.thumbnail_url && <img className="issueFeaturedImage" src={featuredIssue.thumbnail_url} alt="" />}
              </div>
              <div className="issueFeaturedCopy">
                <h2 className="issueFeaturedTitle">{getIssueDisplayTitle(featuredIssue)}</h2>
                {featuredExcerpt && <p className="issueFeaturedExcerpt">{featuredExcerpt}</p>}
                <IssueDate value={featuredIssue.created_at} />
              </div>
            </Link>
          )}

          {isLoadingIssues ? (
            <p className="issuesStatus">{issueFocusLabel}를 불러오는 중입니다.</p>
          ) : issuesError ? (
            <p className="issuesStatus">{issueFocusLabel}를 불러오지 못했습니다.</p>
          ) : issues.length === 0 ? (
            <p className="issuesStatus">공개된 {issueFocusLabel}가 아직 없습니다.</p>
          ) : (
            <>
              <div className="tabMenu issueFocusCategoryMenu" role="group" aria-label={`${issueFocusLabel} 카테고리`}>
                {issueFocusCategories.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={`tabButton${issueCategory === id ? " active" : ""}`}
                    aria-pressed={issueCategory === id}
                    onClick={() => {
                      setIssueCategory(id);
                      setIssuesPage(1);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="issueFocusListLayout">
                <div className="issueFocusListMain">
                  {issueCategory !== "all" && remainingIssues.length === 0 && (
                    <p className="issuesStatus">이 카테고리에 등록된 글이 없습니다.</p>
                  )}
                  {remainingIssues.length > 0 && (
                    <div className="issueList" aria-label={`${issueFocusLabel} 글 목록`}>
                      {visibleIssueList.map((issue) => (
                        <Link
                          key={issue.id}
                          href={`/news/issues/${issue.id}`}
                          className="issueListItem"
                        >
                          {issue.thumbnail_url ? (
                            <img className="issueListImage" src={issue.thumbnail_url} alt="" />
                          ) : (
                            <div className="issueListImage issueCardImageFallback" aria-hidden="true" />
                          )}
                          <div className="issueListBody">
                            <h2 className="issueListTitle">{getIssueDisplayTitle(issue)}</h2>
                            {getIssueDisplaySummary(issue) && <p>{getIssueDisplaySummary(issue)}</p>}
                            <IssueDate value={issue.created_at} />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}

                  {remainingIssues.length > 10 && (
                    <nav className="issuePagination issueFocusPagination" aria-label={`${issueFocusLabel} 페이지 이동`}>
                      <button
                        type="button"
                        aria-label="이전 페이지"
                        disabled={issuesPage === 1}
                        onClick={() => setIssuesPage(page => Math.max(1, page - 1))}
                      >
                        <ChevronLeft size={16} />
                      </button>
                      {issuePageNumbers.map(page => (
                        <button
                          key={page}
                          type="button"
                          aria-label={`${page}페이지`}
                          aria-current={issuesPage === page ? "page" : undefined}
                          onClick={() => setIssuesPage(page)}
                        >
                          {page}
                        </button>
                      ))}
                      <button
                        type="button"
                        aria-label="다음 페이지"
                        disabled={issuesPage === issuePageCount}
                        onClick={() => setIssuesPage(page => Math.min(issuePageCount, page + 1))}
                      >
                        <ChevronRight size={16} />
                      </button>
                    </nav>
                  )}
                </div>
                <NewsBriefingSidebar showBriefings />
              </div>
            </>
          )}
        </section>
      ) : (
        <section className="newsSearchSection newsSearchTabPanel" role="tabpanel" aria-label="뉴스 검색">
          <SearchGlowForm onSubmit={handleSearch} className="heroSearch newsAnalysisComposer" role="search" aria-label="뉴스 검색">
            <input
              type="text"
              placeholder="관심 키워드를 검색해보세요."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="heroSearchInput"
              autoFocus
            />
            <button type="submit" className="heroSearchButton" aria-label="검색">
              <Search size={18} aria-hidden="true" />
            </button>
          </SearchGlowForm>
        </section>
      )}
    </div>
  );
}
