import { useEffect, useState } from "react";
import { ChevronLeft, Copy, LoaderCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useLocation, useRoute } from "wouter";
import { supabase } from "@/lib/supabase";
import { loadWithNewsAttachments } from "@/lib/newsAttachments";
import { issueFocusLabel } from "@/lib/newsNavigation";
import { normalizeIssueFocusCategory } from "@/lib/issueFocusCategories";
import { loadKakaoSdk, shareIssueOnKakao } from "@/lib/kakaoShare";
import IssueBody from "@/components/IssueBody";
import IssueThumbnail from "@/components/IssueThumbnail";
import NewsAttachment from "@/components/NewsAttachment";
import NewsBriefingSidebar from "@/components/NewsBriefingSidebar";
import RelatedFocusIssues from "@/components/RelatedFocusIssues";

type IssueDetailRecord = {
  id: string;
  title: string;
  summary: string;
  thumbnail_url: string | null;
  thumbnail_credit: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  article_title: string | null;
  article_summary: string | null;
  category: string | null;
  created_at: string;
};

export default function IssueDetail() {
  const [, params] = useRoute("/news/issues/:id");
  const [, setLocation] = useLocation();
  const [issue, setIssue] = useState<IssueDetailRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [kakaoSdkStatus, setKakaoSdkStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");

  useEffect(() => {
    const storage = supabase;
    const id = params?.id;
    if (!storage || !id) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    loadWithNewsAttachments(attachmentColumns => storage
      .from("issues")
      .select("id,title,summary,thumbnail_url,thumbnail_credit,article_title,article_summary,category,created_at" + attachmentColumns)
      .eq("id", id)
      .eq("is_published", true)
      .maybeSingle())
      .then(({ data }) => {
        if (!cancelled) {
          setIssue(data as IssueDetailRecord | null);
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [params?.id]);

  useEffect(() => {
    if (!issue || !import.meta.env.VITE_KAKAO_JAVASCRIPT_KEY) return;
    let cancelled = false;
    setKakaoSdkStatus("loading");
    loadKakaoSdk()
      .then(() => { if (!cancelled) setKakaoSdkStatus("ready"); })
      .catch(() => { if (!cancelled) setKakaoSdkStatus("error"); });
    return () => { cancelled = true; };
  }, [issue]);

  const handleCopyUrl = async () => {
    if (!issue) return;
    try {
      await navigator.clipboard.writeText(new URL(`/news/issues/${issue.id}`, "https://trendi-a.vercel.app").href);
      toast.success("URL 주소를 복사했습니다.");
    } catch {
      toast.error("주소를 복사하지 못했습니다. 브라우저의 복사 권한을 확인해 주세요.");
    }
  };

  const handleShare = async () => {
    if (!issue) return;
    if (!navigator.share) {
      await handleCopyUrl();
      return;
    }
    try {
      await navigator.share({
        title: issue.article_title || issue.title,
        url: new URL(`/news/issues/${issue.id}`, "https://trendi-a.vercel.app").href,
      });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        toast.error("공유를 시작하지 못했습니다. URL 주소 복사를 이용해 주세요.");
      }
    }
  };

  const handleKakaoShare = () => {
    if (!issue) return;
    if (kakaoSdkStatus === "error") {
      toast.error("카카오톡 공유를 불러오지 못했습니다. 페이지를 새로고침해 주세요.");
      return;
    }
    try {
      shareIssueOnKakao(issue);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "카카오톡 공유를 시작하지 못했습니다.");
    }
  };

  return (
    <div className="pageContainer issueDetailPage">
      <button type="button" className="issueBackButton" onClick={() => setLocation("/news/issues")}>
        <ChevronLeft size={15} aria-hidden="true" />
        {issueFocusLabel}
      </button>

      {isLoading || (issue && issue.id !== params?.id) ? (
        <p className="issuesStatus">{issueFocusLabel}를 불러오는 중입니다.</p>
      ) : !issue ? (
        <p className="issuesStatus">{issueFocusLabel} 글을 찾을 수 없습니다.</p>
      ) : (
        <article className="issueDetail">
          <header className="issueDetailHeader">
            <div className="headerBrandText issueDetailBrand">TREND<strong>IA</strong></div>
            <h1>{issue.article_title || issue.title}</h1>
            <div className="issueDetailMeta">
              <div className="issueDetailByline issueDetailEditorByline">
                <img className="issueDetailEditorAvatar" src="/trendia-symbol.png" alt="" width={36} height={36} />
                <div className="issueDetailEditorDetails">
                  <span>트렌디아 에디터</span>
                  <time dateTime={issue.created_at}>
                    {new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" }).format(new Date(issue.created_at))}
                  </time>
                </div>
              </div>
              <div className="issueDetailShareActions">
                <button type="button" className="issueDetailShareAction" onClick={handleShare} title="공유" aria-label="공유">
                  <Share2 size={15} aria-hidden="true" />
                </button>
                <button type="button" className="issueDetailShareAction" onClick={handleCopyUrl} title="URL 주소 복사" aria-label="URL 주소 복사">
                  <Copy size={15} aria-hidden="true" />
                </button>
              <button
                type="button"
                className="issueKakaoShareButton"
                onClick={handleKakaoShare}
                disabled={kakaoSdkStatus === "loading"}
                title="카카오톡으로 공유"
                aria-label={`카카오톡으로 ${issueFocusLabel} 공유`}
              >
                {kakaoSdkStatus === "loading" ? (
                  <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
                ) : (
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="currentColor" d="M12 3.5c-5.1 0-9.2 3.18-9.2 7.1 0 2.5 1.67 4.7 4.19 5.96l-.7 2.78c-.06.23.2.42.39.28l3.32-2.22c.65.1 1.32.15 2 .15 5.1 0 9.2-3.18 9.2-7.1s-4.1-6.95-9.2-6.95Z" />
                  </svg>
                )}
              </button>
              </div>
            </div>
          </header>
          <div className="issueDetailArticle newsBriefingLayout">
            <div className="min-w-0">
              <IssueThumbnail src={issue.thumbnail_url} credit={issue.thumbnail_credit} />
              {(issue.summary || issue.article_summary) && (
                <div className="issueDetailBody">
                  <IssueBody value={issue.summary || issue.article_summary || ""} />
                </div>
              )}
              {issue.attachment_path && issue.attachment_name && <NewsAttachment path={issue.attachment_path} name={issue.attachment_name} />}
              <footer className="issueDetailCopyright">
                © TRENDIA. 무단 전재 및 재배포 금지
              </footer>
              <RelatedFocusIssues issueId={issue.id} category={normalizeIssueFocusCategory(issue.category)} />
            </div>
            <NewsBriefingSidebar showBriefings />
          </div>
        </article>
      )}
    </div>
  );
}
