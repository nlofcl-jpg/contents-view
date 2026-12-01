import { useAuth } from "@/_core/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { issueFocusCategories, isIssueFocusCategoryId, normalizeIssueFocusCategory, type IssueFocusCategoryId } from "@/lib/issueFocusCategories";
import { issueClippingLabel, issueFocusLabel } from "@/lib/newsNavigation";
import { ChevronDown, ChevronLeft, ChevronRight, Paperclip, RefreshCw, X } from "lucide-react";
import NaverSearchAdKeyPanel from "@/components/NaverSearchAdKeyPanel";
import CoupangPartnersKeyPanel from "@/components/CoupangPartnersKeyPanel";
import HeroKeywordsPanel from "@/components/HeroKeywordsPanel";
import SiteBannerPanel from "@/components/SiteBannerPanel";
import { getStoredIssueImagePath, removeStoredIssueMedia, uploadIssueImage, validateIssueImage, validateIssueImageUrl } from "@/lib/issueImages";
import { loadWithNewsAttachments, newsAttachmentAccept, removeUnusedNewsAttachments, uploadNewsAttachment, validateNewsAttachment } from "@/lib/newsAttachments";
import { stripIssueBodyFormatting } from "@shared/issueBody";
import { issueBodyMedia } from "@shared/issueDocument";
import { newsBodyVideoKeyFromUrl, newsImageKeyFromUrl } from "@shared/newsMedia";
import { getPageScrollTarget } from "@/lib/pageScroll";

const IssueBodyEditor = lazy(() => import("@/components/IssueBodyEditor"));

type AdminTab = "notices" | "banner" | "issues" | "newsClips" | "users" | "apiKeys" | "heroKeywords" | "partnership";

const adminTabs: Array<{ id: AdminTab; label: string }> = [
  { id: "notices", label: "공지" },
  { id: "banner", label: "배너" },
  { id: "users", label: "관리자" },
  { id: "apiKeys", label: "API 키" },
  { id: "issues", label: issueFocusLabel },
  { id: "newsClips", label: issueClippingLabel },
  { id: "heroKeywords", label: "인기 검색어" },
  { id: "partnership", label: "제휴 문의" },
];

export default function Admin() {
  const { user, loading, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const params = new URLSearchParams(useSearch());
  const activeTab = adminTabs.find(tab => tab.id === params.get("tab"))?.id ?? "notices";
  const hasEditor = activeTab === "issues" || activeTab === "newsClips";
  const editorTarget = hasEditor ? params.get("editor") || null : null;
  const isAdmin = isAuthenticated && user?.role === "admin";
  const tabListRef = useRef<HTMLDivElement>(null);

  const changeEditor = (target: string | null) => {
    const next = new URLSearchParams();
    if (activeTab !== "notices") next.set("tab", activeTab);
    if (target) next.set("editor", target);
    setLocation(next.size ? `/admin?${next}` : "/admin", { replace: target === null });
  };

  useEffect(() => {
    if (editorTarget) getPageScrollTarget(document.querySelector<HTMLElement>(".mainContent")).scrollTo({ top: 0 });
  }, [editorTarget]);

  useEffect(() => {
    const list = tabListRef.current;
    if (!isAdmin || !list || !window.matchMedia("(max-width: 639px)").matches) return;
    const selected = list.querySelector<HTMLElement>('[aria-current="page"]');
    if (!selected) return;

    const listBounds = list.getBoundingClientRect();
    const selectedBounds = selected.getBoundingClientRect();
    if (selectedBounds.left < listBounds.left) {
      list.scrollBy({ left: selectedBounds.left - listBounds.left, behavior: "smooth" });
    } else if (selectedBounds.right > listBounds.right) {
      list.scrollBy({ left: selectedBounds.right - listBounds.right, behavior: "smooth" });
    }
  }, [activeTab, editorTarget, isAdmin]);

  const handleAdminTabChange = (tab: AdminTab) => {
    setLocation(tab === "notices" ? "/admin" : `/admin?tab=${tab}`);
  };

  if (loading) {
    return (
      <div className="pageContainer">
        <div className="max-w-md rounded-lg border border-blue-500/20 bg-slate-900/60 p-6 text-sm text-slate-300">
          관리자 권한을 확인하는 중입니다.
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="pageContainer">
        <div className="pageHeader">
          <h1 className="pageTitle">관리자 센터</h1>
        </div>
        <button type="button" className="primaryButton" onClick={() => setLocation("/")}>
          홈으로 이동
          <span>→</span>
        </button>
      </div>
    );
  }

  return (
    <div className={`pageContainer${editorTarget ? " adminEditorPage" : ""}`}>
      {!editorTarget && <>
      <div className="pageHeader">
        <h1 className="pageTitle">관리자 센터</h1>
      </div>

      <div ref={tabListRef} className="mb-5 flex flex-nowrap gap-2 overflow-x-auto border-b border-slate-800 sm:flex-wrap sm:overflow-visible">
        {adminTabs.map(tab => (
          <button
            key={tab.id}
            type="button"
            aria-current={activeTab === tab.id ? "page" : undefined}
            className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition ${
              activeTab === tab.id
                ? "border-blue-400 text-white"
                : "border-transparent text-slate-400 hover:text-slate-100"
            }`}
            onClick={() => handleAdminTabChange(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      </>}

      {activeTab === "notices" && <NoticePanel />}
      {activeTab === "banner" && <SiteBannerPanel />}
      {activeTab === "issues" && <IssuesPanel key="issues" editorTarget={editorTarget} onEditorChange={changeEditor} />}
      {activeTab === "newsClips" && <IssuesPanel key="news-clips" table="news_clips" editorTarget={editorTarget} onEditorChange={changeEditor} />}
      {activeTab === "users" && <UsersPanel adminEmail={user?.email ?? ""} />}
      {activeTab === "apiKeys" && <ApiKeysPanel />}
      {activeTab === "heroKeywords" && <HeroKeywordsPanel />}
      {activeTab === "partnership" && <PartnershipInquiriesPanel />}
    </div>
  );
}

function PartnershipInquiriesPanel() {
  const { data, isLoading, error, refetch, isFetching } = trpc.partnership.list.useQuery();

  return (
    <section className="space-y-5">
      <header className="flex items-center justify-between gap-4">
        <h2 className="text-2xl font-medium text-white">제휴 문의</h2>
        <button type="button" onClick={() => void refetch()} disabled={isFetching} aria-label="제휴 문의 새로고침" title="새로고침" className="inline-flex h-8 w-8 shrink-0 items-center justify-center text-slate-400 transition-colors hover:text-white disabled:opacity-50">
          <RefreshCw size={17} className={isFetching ? "animate-spin" : ""} aria-hidden="true" />
        </button>
      </header>
      {isLoading && <p className="text-sm text-slate-400">문의 내역을 불러오는 중입니다.</p>}
      {error && <p role="alert" className="text-sm text-rose-300">문의 내역을 불러오지 못했습니다.</p>}
      {!isLoading && !error && data?.length === 0 && <p className="text-sm text-slate-400">접수된 제휴 문의가 없습니다.</p>}
      <div className="space-y-3">
        {data?.map(inquiry => (
          <article key={inquiry.id} className="rounded-md border border-slate-700 bg-slate-900/50 p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold text-white">{inquiry.name}</h3>
              <time className="text-xs text-slate-400" dateTime={inquiry.created_at}>{new Date(inquiry.created_at).toLocaleString("ko-KR")}</time>
            </div>
            <p className="mt-2 text-slate-300">{inquiry.phone} · {inquiry.email}</p>
            <p className="mt-3 whitespace-pre-wrap break-words border-t border-slate-700 pt-3 leading-6 text-slate-100">{inquiry.message}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

type IssueRecord = {
  id: string;
  title: string;
  summary: string;
  thumbnail_url: string | null;
  thumbnail_credit: string | null;
  attachment_path?: string | null;
  attachment_name?: string | null;
  is_published: boolean;
  registration_status?: "connecting" | "complete" | "failed";
  category?: string | null;
  created_at: string;
};

type VisibilityFilter = "all" | "published" | "private";
type SortDirection = "newest" | "oldest";

function AdminSelect({ className = "", wrapperClassName = "", children, ...props }: ComponentProps<"select"> & { wrapperClassName?: string }) {
  return (
    <span className={`relative inline-flex shrink-0 items-center ${wrapperClassName}`}>
      <select {...props} className={`${className} appearance-none pr-8`}>
        {children}
      </select>
      <ChevronDown size={14} aria-hidden="true" className="pointer-events-none absolute right-2 text-slate-400" />
    </span>
  );
}

type ManagementToolbarProps = {
  title: string;
  description: string;
  createLabel: string;
  visibility: VisibilityFilter;
  sortDirection: SortDirection;
  onCreate: () => void;
  onVisibilityChange: (value: VisibilityFilter) => void;
  onSortChange: (value: SortDirection) => void;
  onReset: () => void;
  placeCreateActionsInFilters?: boolean;
};

function ManagementToolbar({
  title,
  description,
  createLabel,
  visibility,
  sortDirection,
  onCreate,
  onVisibilityChange,
  onSortChange,
  onReset,
  placeCreateActionsInFilters = false,
}: ManagementToolbarProps) {
  const createActions = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        className="inline-flex h-9 items-center gap-1 rounded-md border border-blue-400/60 bg-blue-500/15 px-3 text-sm font-normal text-blue-100 transition hover:bg-blue-500/25"
        onClick={onCreate}
      >
        <span aria-hidden="true">+</span> {createLabel}
      </button>
    </div>
  );

  return (
    <header className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-medium text-white">{title}</h2>
          <p className="mt-2 text-sm font-normal text-slate-400">{description}</p>
        </div>
        {!placeCreateActionsInFilters && createActions}
      </div>

      <div className="flex flex-wrap gap-3 rounded-lg border border-slate-800 bg-slate-950/45 p-5">
        <AdminSelect
          className="h-10 w-[180px] rounded-md border border-slate-700 bg-slate-950/80 px-3 text-sm font-normal text-slate-200 outline-none focus:border-blue-400"
          value={visibility}
          onChange={event => onVisibilityChange(event.target.value as VisibilityFilter)}
        >
          <option value="all">전체 상태</option>
          <option value="published">공개</option>
          <option value="private">비공개</option>
        </AdminSelect>
        <AdminSelect
          className="h-10 w-[180px] rounded-md border border-slate-700 bg-slate-950/80 px-3 text-sm font-normal text-slate-200 outline-none focus:border-blue-400"
          value={sortDirection}
          onChange={event => onSortChange(event.target.value as SortDirection)}
        >
          <option value="newest">최신 등록순</option>
          <option value="oldest">오래된 등록순</option>
        </AdminSelect>
        <button
          type="button"
          className="h-10 w-[180px] rounded-md border border-slate-700 px-3 text-sm font-normal text-slate-300 transition hover:border-slate-500 hover:text-white"
          onClick={onReset}
        >
          필터 초기화
        </button>
        {placeCreateActionsInFilters && <div className="md:ml-auto">{createActions}</div>}
      </div>
    </header>
  );
}

const ISSUE_FOCUS_ADMIN_PAGE_SIZE = 10;

type AdminEditorProps = {
  editorTarget: string | null;
  onEditorChange: (target: string | null) => void;
};

function IssuesPanel({ table = "issues", editorTarget, onEditorChange }: AdminEditorProps & { table?: "issues" | "news_clips" }) {
  const { user } = useAuth();
  const isClip = table === "news_clips";
  const label = isClip ? issueClippingLabel : issueFocusLabel;
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [issuesPage, setIssuesPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  const isFormOpen = editorTarget !== null;
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState<IssueFocusCategoryId | "">("");
  const bodyUploadsRef = useRef<string[]>([]);
  const draftStateRef = useRef({ mounted: true, saving: false, editorTarget });
  const [bodyUploading, setBodyUploading] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const [thumbnailUrl, setThumbnailUrl] = useState("");
  const [thumbnailCredit, setThumbnailCredit] = useState("");
  const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [savedAttachment, setSavedAttachment] = useState<{ path: string; name: string } | null>(null);
  const [attachmentsAvailable, setAttachmentsAvailable] = useState(false);
  const [thumbnailPreviewUrl, setThumbnailPreviewUrl] = useState<string | null>(null);
  const [imagePreviewError, setImagePreviewError] = useState(false);
  const [isPublished, setIsPublished] = useState(!isClip);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [publicationChangingIssueId, setPublicationChangingIssueId] = useState<string | null>(null);
  const [selectedIssueIds, setSelectedIssueIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    draftStateRef.current.mounted = true;
    return () => {
      draftStateRef.current.mounted = false;
      if (!draftStateRef.current.saving) {
        void removeStoredIssueMedia(bodyUploadsRef.current).catch(error => console.error("[Issue image] Failed to remove draft media", error));
        bodyUploadsRef.current = [];
      }
    };
  }, []);

  useEffect(() => {
    if (!thumbnailFile) {
      setThumbnailPreviewUrl(null);
      return;
    }
    const previewUrl = URL.createObjectURL(thumbnailFile);
    setThumbnailPreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [thumbnailFile]);

  useEffect(() => {
    setImagePreviewError(false);
  }, [thumbnailFile, thumbnailUrl]);

  const loadIssues = async () => {
    if (!supabase) {
      setError(`${label} 저장소가 설정되지 않았습니다.`);
      return;
    }

    const source = supabase.from(table);
    const columns = `id,title,summary,thumbnail_url,thumbnail_credit,is_published,created_at${isClip ? "" : ",registration_status,category"}`;
    const { data, error: loadError, attachmentColumnsAvailable } = await loadWithNewsAttachments(attachmentColumns => source
      .select(columns + attachmentColumns)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .overrideTypes<IssueRecord[], { merge: false }>());

    if (loadError) {
      setError(isClip ? `${label}을 불러오지 못했습니다. 저장소 설정을 확인해 주세요.` : loadError.message);
      return;
    }

    setIssues(data ?? []);
    setAttachmentsAvailable(attachmentColumnsAvailable);
    setIssuesPage(current => Math.min(current, Math.max(1, Math.ceil((data?.length ?? 0) / ISSUE_FOCUS_ADMIN_PAGE_SIZE))));
    setHasLoaded(true);
  };

  const removeArticleMedia = async (urls: Array<string | null>) => {
    if (!supabase) return;
    const r2 = urls.filter((url): url is string => Boolean(url && (newsImageKeyFromUrl(url) || newsBodyVideoKeyFromUrl(url))));
    if (r2.length) await removeStoredIssueMedia(r2);
    const candidates = urls.flatMap(url => {
      const path = url && getStoredIssueImagePath(url);
      return url && path ? [{ url, path }] : [];
    });
    if (candidates.length === 0) return;

    // Published images can be reused across articles and across both lists.
    const referenced = new Set<string>();
    const pageSize = 500;
    for (const sourceTable of ["issues", "news_clips"]) {
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.from(sourceTable)
          .select("thumbnail_url,summary").order("id").range(offset, offset + pageSize - 1);
        if (error) {
          if (!isClip && sourceTable === "news_clips" && (error.code === "PGRST205" || error.code === "42P01")) break;
          throw error;
        }
        for (const article of data) {
          for (const url of [article.thumbnail_url, ...issueBodyMedia(article.summary)]) {
            const path = url && getStoredIssueImagePath(url);
            if (path) referenced.add(path);
          }
        }
        if (data.length < pageSize) break;
      }
    }
    await removeStoredIssueMedia(candidates.filter(({ path }) => !referenced.has(path)).map(({ url }) => url));
  };

  useEffect(() => {
    loadIssues();
  }, []);

  const cleanUpAttachments = (paths: Array<string | null | undefined>) =>
    removeUnusedNewsAttachments(paths).catch(error => console.error("[News attachment] Cleanup failed", error));

  const clearDraft = () => {
    const unused = bodyUploadsRef.current;
    bodyUploadsRef.current = [];
    void removeStoredIssueMedia(unused).catch(error => console.error("[Issue image] Failed to remove draft media", error));
    setEditingId(null);
    setTitle("");
    setSummary("");
    setCategory("");
    setThumbnailUrl("");
    setThumbnailCredit("");
    setThumbnailFile(null);
    setAttachmentFile(null);
    setSavedAttachment(null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    setIsPublished(!isClip);
  };

  const resetForm = () => {
    if (!bodyUploading && !isSaving) onEditorChange(null);
  };

  const populateDraft = (issue: IssueRecord) => {
    setEditingId(issue.id);
    setTitle(issue.title);
    setSummary(issue.summary);
    setCategory(normalizeIssueFocusCategory(issue.category) ?? "");
    setThumbnailUrl(issue.thumbnail_url ?? "");
    setThumbnailCredit(issue.thumbnail_credit ?? "");
    setThumbnailFile(null);
    setAttachmentFile(null);
    setSavedAttachment(issue.attachment_path && issue.attachment_name ? { path: issue.attachment_path, name: issue.attachment_name } : null);
    if (imageInputRef.current) imageInputRef.current.value = "";
    setIsPublished(issue.is_published);
    setError(null);
    setMessage(null);
  };

  useEffect(() => {
    draftStateRef.current.editorTarget = editorTarget;
    if (!draftStateRef.current.saving) clearDraft();
  }, [editorTarget]);

  const issueToEdit = editorTarget && editorTarget !== "new" ? issues.find(issue => issue.id === editorTarget) : undefined;
  useEffect(() => {
    if (issueToEdit) populateDraft(issueToEdit);
  }, [editorTarget, issueToEdit]);

  const handleCreate = () => {
    setMessage(null);
    setError(null);
    onEditorChange("new");
  };

  const handleSave = async () => {
    if (!supabase || !user || bodyUploading || isSaving) return;
    if (attachmentFile && !attachmentsAvailable) {
      setError("동영상·MP3·문서 저장소가 아직 준비되지 않았습니다.");
      return;
    }
    if (!isClip && !isIssueFocusCategoryId(category)) {
      setError("카테고리를 선택해 주세요.");
      setMessage(null);
      document.getElementById("issue-category")?.focus();
      return;
    }
    if (!title.trim() || (!stripIssueBodyFormatting(summary) && issueBodyMedia(summary).length === 0)) {
      setError("제목과 본문을 입력하세요.");
      setMessage(null);
      return;
    }
    if (!thumbnailFile) {
      const urlError = validateIssueImageUrl(thumbnailUrl);
      if (urlError) {
        setError(urlError);
        setMessage(null);
        return;
      }
    }

    setIsSaving(true);
    draftStateRef.current.saving = true;
    setError(null);
    setMessage(null);

    const previousIssue = issues.find(issue => issue.id === editingId);
    let uploadedImageUrl: string | null = null;
    let uploadedAttachment: Awaited<ReturnType<typeof uploadNewsAttachment>> | null = null;

    try {
      if (thumbnailFile) {
        const uploaded = await uploadIssueImage(thumbnailFile);
        uploadedImageUrl = uploaded.url;
      }
      if (attachmentFile) uploadedAttachment = await uploadNewsAttachment(attachmentFile);
    } catch (uploadError) {
      if (uploadedImageUrl) await removeStoredIssueMedia([uploadedImageUrl]).catch(error => console.error("[Issue image] Cleanup failed", error));
      setIsSaving(false);
      draftStateRef.current.saving = false;
      if (!draftStateRef.current.mounted) {
        void removeStoredIssueMedia(bodyUploadsRef.current).catch(error => console.error("[Issue image] Failed to remove draft media", error));
        bodyUploadsRef.current = [];
      }
      setError(uploadError instanceof Error ? uploadError.message : "파일을 업로드하지 못했습니다.");
      return;
    }

    const attachment = uploadedAttachment ?? savedAttachment;
    const values = {
      title: title.trim(),
      summary: summary.trim(),
      thumbnail_url: uploadedImageUrl || thumbnailUrl.trim() || null,
      thumbnail_credit: thumbnailCredit.trim() || null,
      ...(attachmentsAvailable ? { attachment_path: attachment?.path ?? null, attachment_name: attachment?.name ?? null } : {}),
      is_published: isPublished,
      ...(!isClip ? { article_url: null, source_name: null, article_title: null, article_summary: null, registration_status: "complete", category: category || null } : {}),
    };

    let saveErrorMessage: string | null = null;
    try {
      const insertValues = { ...values, ...(!isClip ? { registration_type: "manual", created_by: user.id } : {}) };
      const { error: saveError } = editingId
        ? await supabase.from(table).update(values).eq("id", editingId).select("id").single()
        : await supabase.from(table).insert(insertValues).select("id").single();
      saveErrorMessage = saveError?.message ?? null;
    } catch (saveError) {
      saveErrorMessage = saveError instanceof Error ? saveError.message : `${label} 저장에 실패했습니다.`;
    }

    if (saveErrorMessage) {
      draftStateRef.current.saving = false;
      if (!draftStateRef.current.mounted) {
        void removeStoredIssueMedia(bodyUploadsRef.current).catch(error => console.error("[Issue image] Failed to remove draft media", error));
        bodyUploadsRef.current = [];
      }
      if (uploadedImageUrl) {
        try { await removeStoredIssueMedia([uploadedImageUrl]); } catch (cleanupError) { console.error("[Issue image] Failed to remove unused upload", cleanupError); }
      }
      if (uploadedAttachment) await cleanUpAttachments([uploadedAttachment.path]);
      setIsSaving(false);
      setError(saveErrorMessage);
      return;
    }

    const retained = new Set([
      values.thumbnail_url, ...issueBodyMedia(values.summary),
      ...issues.filter(issue => issue.id !== editingId).flatMap(issue => [issue.thumbnail_url, ...issueBodyMedia(issue.summary)]),
    ]);
    const unused = [...bodyUploadsRef.current, ...(previousIssue ? [previousIssue.thumbnail_url, ...issueBodyMedia(previousIssue.summary)] : [])]
      .filter((url): url is string => Boolean(url) && !retained.has(url));
    bodyUploadsRef.current = [];
    try { await removeArticleMedia(Array.from(new Set(unused))); } catch (cleanupError) { console.error("[Issue image] Failed to remove unused media", cleanupError); }
    if (attachmentsAvailable && previousIssue?.attachment_path !== values.attachment_path) await cleanUpAttachments([previousIssue?.attachment_path]);

    setIsSaving(false);
    draftStateRef.current.saving = false;
    // This save is complete; resetForm's busy guard applies to user cancellation only.
    setEditingId(null);
    setTitle("");
    setSummary("");
    setCategory("");
    setThumbnailUrl("");
    setThumbnailFile(null);
    setAttachmentFile(null);
    setSavedAttachment(null);
    setIsPublished(!isClip);
    setThumbnailCredit("");
    onEditorChange(null);
    setMessage(editingId ? `${label} 수정 완료` : `${label} 등록 완료`);
    await loadIssues();
  };

  const handleDelete = async (issue: IssueRecord) => {
    if (!supabase || !window.confirm(`'${issue.title}' 글을 삭제할까요?`)) return;

    setError(null);
    setMessage(null);
    const { error: deleteError } = await supabase.from(table).delete().eq("id", issue.id).select("id").single();

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    const retainedMedia = new Set(issues.filter(item => item.id !== issue.id).flatMap(item => [item.thumbnail_url, ...issueBodyMedia(item.summary)]));
    try { await removeArticleMedia([issue.thumbnail_url, ...issueBodyMedia(issue.summary)].filter(url => !retainedMedia.has(url))); } catch (cleanupError) { console.error("[Issue image] Failed to remove deleted issue media", cleanupError); }
    await cleanUpAttachments([issue.attachment_path]);

    if (editingId === issue.id) resetForm();
    setSelectedIssueIds(current => {
      const next = new Set(current);
      next.delete(issue.id);
      return next;
    });
    setMessage(`${label} 삭제 완료`);
    await loadIssues();
  };

  const handlePublicationChange = async (issue: IssueRecord, nextPublished: boolean) => {
    if (!supabase) return;
    if (issue.is_published === nextPublished) return;

    setPublicationChangingIssueId(issue.id);
    setError(null);
    setMessage(null);

    const { error: updateError } = await supabase
      .from(table)
      .update({ is_published: nextPublished })
      .eq("id", issue.id).select("id").single();

    setPublicationChangingIssueId(null);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setMessage(nextPublished ? `'${issue.title}' 공개 완료` : `'${issue.title}' 비공개 전환 완료`);
    await loadIssues();
  };

  const formatCreatedAt = (value: string) => {
    try {
      return new Date(value).toLocaleDateString("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  const issuePageCount = Math.ceil(issues.length / ISSUE_FOCUS_ADMIN_PAGE_SIZE);
  const pageOffset = (issuesPage - 1) * ISSUE_FOCUS_ADMIN_PAGE_SIZE;
  const visibleIssues = isClip ? issues : issues.slice(pageOffset, pageOffset + ISSUE_FOCUS_ADMIN_PAGE_SIZE);
  const firstPageNumber = Math.floor((issuesPage - 1) / 5) * 5 + 1;
  const pageNumbers = Array.from(
    { length: Math.max(0, Math.min(5, issuePageCount - firstPageNumber + 1)) },
    (_, index) => firstPageNumber + index,
  );
  const isAllVisibleSelected = visibleIssues.length > 0 && visibleIssues.every(issue => selectedIssueIds.has(issue.id));

  const changeIssuesPage = (page: number) => {
    if (page === issuesPage || page < 1 || page > issuePageCount) return;
    setSelectedIssueIds(new Set());
    setIssuesPage(page);
  };

  const toggleAllIssues = () => {
    setSelectedIssueIds(current => {
      const next = new Set(current);
      if (isAllVisibleSelected) {
        visibleIssues.forEach(issue => next.delete(issue.id));
      } else {
        visibleIssues.forEach(issue => next.add(issue.id));
      }
      return next;
    });
  };

  const deleteIssues = async (ids: string[], confirmation: string) => {
    if (!supabase || ids.length === 0 || !window.confirm(confirmation)) return;

    setError(null);
    setMessage(null);
    const { data: deleted, error: deleteError } = await supabase.from(table).delete().in("id", ids).select("id");
    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    const deletedIds = new Set((deleted ?? []).map(item => item.id));
    const retainedMedia = new Set(issues.filter(issue => !deletedIds.has(issue.id)).flatMap(issue => [issue.thumbnail_url, ...issueBodyMedia(issue.summary)]));
    const deletedMediaUrls = issues.filter(issue => deletedIds.has(issue.id)).flatMap(issue => [issue.thumbnail_url, ...issueBodyMedia(issue.summary)]).filter(url => !retainedMedia.has(url));
    try { await removeArticleMedia(deletedMediaUrls); } catch (cleanupError) { console.error("[Issue image] Failed to remove deleted issue media", cleanupError); }
    await cleanUpAttachments(issues.filter(issue => deletedIds.has(issue.id)).map(issue => issue.attachment_path));

    setSelectedIssueIds(current => {
      const next = new Set(current);
      deletedIds.forEach(id => next.delete(id));
      return next;
    });
    if (deletedIds.size === 0) setError("선택한 글을 삭제하지 못했습니다.");
    else setMessage(`${deletedIds.size}개 ${label} 삭제 완료`);
    await loadIssues();
  };

  return (
    <section className="space-y-6">
      {!isFormOpen && <header>
        <h2 className="text-2xl font-medium text-white">{label} 관리</h2>
        {!isClip && <p className="mt-2 text-sm font-normal text-slate-400">등록된 {label} 글을 관리하세요.</p>}
      </header>}

      {message && <p className="text-sm text-emerald-300">{message}</p>}
      {error && <p className="text-sm text-red-300">{error}</p>}

      {isFormOpen && (
      <>
        <header className="flex flex-col items-start gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-slate-100"
            onClick={resetForm}
            disabled={isSaving || bodyUploading}
          >
            <ChevronLeft size={15} aria-hidden="true" /> 목록
          </button>
          <h1 className="text-2xl font-medium text-slate-100 sm:text-3xl">{editorTarget === "new" ? `새 ${label} 등록` : `${label} 수정`}</h1>
        </header>
      <div className="adminEditorSurface">
        {editorTarget !== "new" && editingId !== editorTarget ? (
          <p className="text-sm text-slate-400" role="status">{hasLoaded ? "게시물을 찾을 수 없습니다." : error ? "게시물을 불러오지 못했습니다." : "게시물을 불러오는 중입니다."}</p>
        ) : <>
        <div>
          <label htmlFor="issue-title" className="mb-2 block text-sm font-medium text-slate-300">제목</label>
          <div className={isClip ? "flex gap-2" : "grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:justify-end"}>
            <input
              id="issue-title"
              className={`h-10 min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950/70 px-3 text-sm text-slate-100 outline-none focus:border-blue-400 ${isClip ? "" : "col-span-2 w-full sm:w-auto"}`}
              placeholder={`${label} 제목`}
              value={title}
              onChange={event => setTitle(event.target.value)}
            />
            {!isClip && (
              <AdminSelect
                id="issue-category"
                aria-label={`${issueFocusLabel} 카테고리`}
                aria-required="true"
                required
                wrapperClassName="min-w-0"
                className="h-10 w-full min-w-0 rounded-md border border-slate-700 bg-slate-950/80 pl-2 text-sm text-slate-200 outline-none focus:border-blue-400 sm:w-[144px]"
                value={category}
                onChange={event => setCategory(event.target.value as IssueFocusCategoryId | "")}
                disabled={isSaving}
              >
                <option value="" disabled>카테고리 선택</option>
                {issueFocusCategories.map(({ id, label }) => id === "all" ? null : (
                  <option key={id} value={id}>{label}</option>
                ))}
              </AdminSelect>
            )}
            <AdminSelect
              aria-label="공개 상태"
              className="h-10 w-[88px] rounded-md border border-slate-700 bg-slate-950/80 pl-2 text-sm text-slate-200 outline-none focus:border-blue-400"
              value={isPublished ? "published" : "private"}
              onChange={event => setIsPublished(event.target.value === "published")}
            >
              <option value="private">비공개</option>
              <option value="published">공개</option>
            </AdminSelect>
          </div>
        </div>
        <div>
          <label htmlFor="issue-body" className="mb-2 block text-sm font-medium text-slate-300">본문</label>
          <Suspense fallback={<p className="text-sm text-slate-400" role="status">편집기 불러오는 중…</p>}>
            <IssueBodyEditor
              value={summary}
              disabled={isSaving}
              onChange={setSummary}
              onUpload={url => {
                if (draftStateRef.current.mounted && draftStateRef.current.editorTarget === editorTarget) bodyUploadsRef.current.push(url);
                else void removeStoredIssueMedia([url]).catch(error => console.error("[Issue image] Failed to remove draft media", error));
              }}
              onBusyChange={setBodyUploading}
            />
          </Suspense>
        </div>
        <div>
          <label htmlFor="issue-image-url" className="mb-2 block text-sm font-medium text-slate-200">대표 이미지</label>
          <div className="relative">
            <input
              id="issue-image-url"
              type="url"
              className="h-11 w-full rounded-md border border-slate-700 bg-slate-950/70 pl-3 pr-12 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-blue-400"
              placeholder={thumbnailFile?.name ?? "이미지 URL을 입력하세요"}
              value={thumbnailUrl}
              disabled={isSaving}
              onChange={event => {
                setThumbnailUrl(event.target.value);
                setThumbnailFile(null);
                setError(null);
              }}
            />
            <button
              type="button"
              title={attachmentsAvailable ? "이미지·동영상·MP3·문서 첨부" : "이미지 첨부"}
              aria-label={attachmentsAvailable ? "이미지·동영상·MP3·문서 첨부" : "이미지 첨부"}
              className="absolute inset-y-0 right-1.5 my-auto grid size-8 place-items-center rounded text-slate-400 transition-colors hover:text-sky-300 disabled:opacity-50"
              onClick={() => imageInputRef.current?.click()}
              disabled={isSaving}
            >
              <Paperclip size={17} aria-hidden="true" />
            </button>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            hidden
            disabled={isSaving}
            accept={`image/jpeg,image/png,image/webp${attachmentsAvailable ? `,${newsAttachmentAccept}` : ""}`}
            onChange={event => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const isImage = file.type.startsWith("image/");
              if (!isImage && !attachmentsAvailable) {
                setError("동영상·MP3·문서 저장소가 아직 준비되지 않았습니다.");
                return;
              }
              const validationError = isImage ? validateIssueImage(file) : validateNewsAttachment(file);
              if (validationError) {
                setError(validationError);
                return;
              }
              setError(null);
              if (isImage) {
                setThumbnailFile(file);
                setThumbnailUrl("");
              } else {
                setAttachmentFile(file);
              }
            }}
          />
          {(attachmentFile || savedAttachment) && (
            <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-slate-300">
              <Paperclip size={14} className="shrink-0" aria-hidden="true" />
              <span className="truncate" title={attachmentFile?.name ?? savedAttachment?.name}>{attachmentFile?.name ?? savedAttachment?.name}</span>
              <button
                type="button"
                title="첨부 파일 제거"
                aria-label="첨부 파일 제거"
                className="grid size-7 shrink-0 place-items-center text-slate-400 hover:text-red-300 disabled:opacity-50"
                disabled={isSaving}
                onClick={() => { if (attachmentFile) setAttachmentFile(null); else setSavedAttachment(null); }}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          <label htmlFor="issue-image-credit" className="mb-2 mt-4 block text-sm font-medium text-slate-300">이미지 출처 <span className="text-xs font-normal text-slate-500">(선택)</span></label>
          <input
            id="issue-image-credit"
            type="text"
            maxLength={200}
            className="h-10 w-full rounded-md border border-slate-700 bg-slate-950/70 px-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-blue-400"
            placeholder="예: 공식 홈페이지, 직접 촬영"
            value={thumbnailCredit}
            onChange={event => setThumbnailCredit(event.target.value)}
          />
          {(thumbnailFile || thumbnailUrl) && (
            <div className="mt-2 flex items-center gap-3">
              <button
                type="button"
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-red-300"
                onClick={() => {
                  setThumbnailFile(null);
                  setThumbnailUrl("");
                  if (imageInputRef.current) imageInputRef.current.value = "";
                }}
              >
                <X size={14} aria-hidden="true" />
                이미지 제거
              </button>
            </div>
          )}
          {(thumbnailPreviewUrl || (thumbnailUrl && !validateIssueImageUrl(thumbnailUrl))) && !imagePreviewError && (
            <img
              src={thumbnailPreviewUrl || thumbnailUrl}
              alt="썸네일 미리보기"
              className="mt-3 max-h-56 max-w-full object-contain"
              onError={() => setImagePreviewError(true)}
            />
          )}
          {imagePreviewError && <p className="mt-2 text-xs text-amber-300">이미지를 불러올 수 없습니다. 주소와 공개 설정을 확인해 주세요.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="secondaryButton issueFormAction"
            onClick={resetForm}
            disabled={isSaving || bodyUploading}
          >
            취소
          </button>
          <button
            type="button"
            className="primaryButton issueFormAction"
            onClick={handleSave}
            disabled={isSaving || bodyUploading}
          >
            {isSaving ? "저장 중" : editingId ? "수정 저장" : "등록"}
          </button>
        </div>
        </>}
      </div>
      </>
      )}

      {!isFormOpen && <div>
        <div className="mb-3 flex items-center justify-between gap-3 overflow-x-auto">
          <div className="flex shrink-0 items-center gap-2">
          {issues.length > 0 && (
            <>
            <button type="button" className="h-9 whitespace-nowrap rounded-md border border-slate-700 px-3 text-xs text-slate-300 hover:border-slate-500 hover:text-white" onClick={toggleAllIssues}>
              {isAllVisibleSelected ? "전체 선택 해제" : "전체 선택"}
            </button>
            <button
              type="button"
              className="h-9 whitespace-nowrap rounded-md border border-red-400/50 px-3 text-xs text-red-200 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              disabled={selectedIssueIds.size === 0}
              onClick={() => deleteIssues(Array.from(selectedIssueIds), `선택한 글 ${selectedIssueIds.size}개를 삭제할까요?`)}
            >
              선택 삭제{selectedIssueIds.size > 0 ? ` (${selectedIssueIds.size})` : ""}
            </button>
            </>
          )}
          </div>
          <button
            type="button"
            className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-blue-400/60 bg-blue-500/15 px-3 text-sm font-normal text-blue-100 transition hover:bg-blue-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            onClick={handleCreate}
            disabled={isClip && !hasLoaded}
          >
            <span aria-hidden="true">+</span> 새 {label} 등록
          </button>
        </div>
        {issues.length > 0 ? (
          <div className="overflow-x-auto rounded-md border border-slate-800">
            <div className="min-w-[850px]">
            <div className="grid grid-cols-[28px_minmax(260px,1fr)_112px_120px_210px] gap-4 border-b border-slate-800 bg-slate-950/70 px-4 py-3 text-xs text-slate-500">
              <span aria-hidden="true" />
              <span>제목</span>
              <span>등록 상태</span>
              <span>생성일</span>
              <span className="text-right">관리</span>
            </div>
            {visibleIssues.map(issue => (
              <article key={issue.id} className="grid grid-cols-[28px_minmax(260px,1fr)_112px_120px_210px] items-center gap-4 border-b border-slate-800/80 px-4 py-3 last:border-b-0">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-blue-500"
                  checked={selectedIssueIds.has(issue.id)}
                  onChange={() => setSelectedIssueIds(current => {
                    const next = new Set(current);
                    next.has(issue.id) ? next.delete(issue.id) : next.add(issue.id);
                    return next;
                  })}
                  aria-label={`${issue.title} 선택`}
                />
                <div className="min-w-0">
                  {isClip && issue.is_published ? (
                    <Link href={`/news/clips/${issue.id}`} className="block truncate text-sm text-blue-200 hover:underline">{issue.title}</Link>
                  ) : <p className="truncate text-sm text-slate-100">{issue.title}</p>}
                  <p className="mt-1 text-xs text-slate-500">{issue.is_published ? "공개" : "비공개"}</p>
                </div>
                <span className="flex items-center gap-2 whitespace-nowrap text-xs text-slate-400">
                  <span className={`h-2 w-2 rounded-full ${issue.registration_status === "connecting" ? "animate-pulse bg-blue-400" : issue.registration_status === "failed" ? "bg-amber-400" : "bg-emerald-400"}`} aria-hidden="true" />
                  <span>{issue.registration_status === "connecting" ? "등록 중" : issue.registration_status === "failed" ? "연결 실패" : "등록 완료"}</span>
                </span>
                <span className="whitespace-nowrap text-xs text-slate-400">{formatCreatedAt(issue.created_at)}</span>
                <div className="flex justify-end gap-2 whitespace-nowrap">
                  <AdminSelect
                    aria-label={`${issue.title} 공개 상태`}
                    className="h-8 w-20 rounded-md border border-slate-700 bg-slate-950/80 px-2 text-xs text-slate-200 outline-none transition focus:border-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={publicationChangingIssueId === issue.id}
                    value={issue.is_published ? "published" : "private"}
                    onChange={event => handlePublicationChange(issue, event.target.value === "published")}
                  >
                    <option value="private">비공개</option>
                    <option value="published">공개</option>
                  </AdminSelect>
                  <button
                    type="button"
                    className="whitespace-nowrap rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-blue-400 hover:text-white"
                    onClick={() => onEditorChange(issue.id)}
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    className="whitespace-nowrap rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-400 hover:border-red-400 hover:text-red-300"
                    onClick={() => handleDelete(issue)}
                  >
                    삭제
                  </button>
                </div>
              </article>
            ))}
            </div>
          </div>
        ) : (
          !error && <p className="text-sm text-slate-500">{isClip && !hasLoaded ? `${label}을 불러오는 중입니다.` : `등록된 ${label} 글이 없습니다.`}</p>
        )}
        {!isClip && issuePageCount > 1 && (
          <nav className="issuePagination issueFocusPagination" aria-label={`관리자 ${issueFocusLabel} 페이지 이동`}>
            <button type="button" aria-label="이전 페이지" disabled={issuesPage === 1} onClick={() => changeIssuesPage(issuesPage - 1)}>
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            {pageNumbers.map(page => (
              <button key={page} type="button" aria-label={`${page}페이지`} aria-current={issuesPage === page ? "page" : undefined} onClick={() => changeIssuesPage(page)}>
                {page}
              </button>
            ))}
            <button type="button" aria-label="다음 페이지" disabled={issuesPage === issuePageCount} onClick={() => changeIssuesPage(issuesPage + 1)}>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </div>}
    </section>
  );
}

function NoticePanel() {
  const { user } = useAuth();
  const [notices, setNotices] = useState<Array<{ id: string; title: string; body: string; created_at: string }>>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<VisibilityFilter>("all");
  const [sortDirection, setSortDirection] = useState<SortDirection>("newest");

  const loadNotices = async () => {
    if (!supabase) return;

    const { data, error: loadError } = await supabase
      .from("notices")
      .select("id,title,body,created_at")
      .order("created_at", { ascending: false });

    if (loadError) {
      console.error("[Notices] Failed to load notices", loadError);
      setError("공지를 불러오지 못했습니다.");
      return;
    }

    setError(null);
    setNotices(data ?? []);
  };

  useEffect(() => {
    loadNotices();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setBody("");
    setIsFormOpen(false);
  };

  const handleCreate = () => {
    resetForm();
    setMessage(null);
    setError(null);
    setIsFormOpen(true);
  };

  const handleEdit = (notice: { id: string; title: string; body: string }) => {
    setEditingId(notice.id);
    setTitle(notice.title);
    setBody(notice.body);
    setMessage(null);
    setError(null);
    setIsFormOpen(true);
  };

  const handleSave = async () => {
    if (!supabase || !user) return;
    if (!title.trim() || !body.trim()) {
      setError("제목과 내용을 입력하세요.");
      setMessage(null);
      return;
    }

    setIsSaving(true);
    setError(null);
    setMessage(null);

    const values = { title: title.trim(), body: body.trim(), is_published: true };
    const { error: saveError } = editingId
      ? await supabase.from("notices").update(values).eq("id", editingId)
      : await supabase.from("notices").insert({ ...values, created_by: user.id });

    setIsSaving(false);

    if (saveError) {
      console.error("[Notices] Failed to save notice", saveError);
      setError("공지를 저장하지 못했습니다.");
      return;
    }

    resetForm();
    setMessage(editingId ? "공지 수정 완료" : "공지 등록 완료");
    await loadNotices();
  };

  const handleDelete = async (notice: { id: string; title: string }) => {
    if (!supabase || !window.confirm(`'${notice.title}' 공지를 삭제할까요?`)) return;

    setError(null);
    setMessage(null);
    const { error: deleteError } = await supabase.from("notices").delete().eq("id", notice.id);

    if (deleteError) {
      console.error("[Notices] Failed to delete notice", deleteError);
      setError("공지를 삭제하지 못했습니다.");
      return;
    }

    if (editingId === notice.id) resetForm();
    setMessage("공지 삭제 완료");
    await loadNotices();
  };

  const formatCreatedAt = (value: string) => {
    try {
      return new Date(value).toLocaleDateString("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      });
    } catch {
      return "-";
    }
  };

  const filteredNotices = useMemo(() => {
    return [...notices]
      // Current notices are all published, but keeping this filter prepares private notices.
      .filter(() => visibility !== "private")
      .sort((left, right) => {
        const difference = new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
        return sortDirection === "newest" ? difference : -difference;
      });
  }, [notices, sortDirection, visibility]);

  return (
    <section className="space-y-6">
      <ManagementToolbar
        title="공지 관리"
        description="등록된 공지를 관리하세요."
        createLabel="새 공지 등록"
        visibility={visibility}
        sortDirection={sortDirection}
        onCreate={handleCreate}
        onVisibilityChange={setVisibility}
        onSortChange={setSortDirection}
        onReset={() => {
          setVisibility("all");
          setSortDirection("newest");
        }}
      />

      {message && <p className="text-sm text-emerald-300">{message}</p>}
      {error && <p className="text-sm text-red-300">{error}</p>}

      {isFormOpen && (
      <div className="space-y-4 rounded-lg border border-slate-800 bg-slate-900/60 p-5">
        <div className="flex items-center justify-between gap-4">
          <h3 className="text-base font-medium text-slate-100">{editingId ? "공지 수정" : "새 공지 등록"}</h3>
          <button
            type="button"
            className="text-xs text-slate-400 hover:text-slate-100"
            onClick={resetForm}
          >
            닫기
          </button>
        </div>
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-300">제목</span>
          <input
            className="w-full rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-400"
            placeholder="공지 제목"
            value={title}
            onChange={event => setTitle(event.target.value)}
          />
        </label>
        <label className="block">
          <span className="mb-2 block text-sm font-medium text-slate-300">내용</span>
          <textarea
            className="min-h-40 w-full resize-y rounded-md border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-blue-400"
            placeholder="공지 내용을 입력"
            value={body}
            onChange={event => setBody(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="primaryButton" onClick={handleSave} disabled={isSaving}>
            {isSaving ? "저장 중" : editingId ? "수정 저장" : "등록"}
            <span>→</span>
          </button>
          {editingId && (
            <button
              type="button"
              className="rounded-md border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:border-slate-500"
              onClick={resetForm}
            >
              취소
            </button>
          )}
        </div>
      </div>
      )}

      {filteredNotices.length > 0 && (
        <div className="overflow-hidden rounded-md border border-slate-800">
            <div className="grid grid-cols-[minmax(0,1fr)_92px_128px] gap-3 border-b border-slate-800 bg-slate-950/70 px-4 py-3 text-xs text-slate-500">
              <span>제목</span>
              <span>생성일</span>
              <span className="text-right">관리</span>
            </div>
            {filteredNotices.map(notice => (
              <article key={notice.id} className="grid grid-cols-[minmax(0,1fr)_92px_128px] items-center gap-3 border-b border-slate-800/80 px-4 py-3 last:border-b-0">
                <p className="truncate text-sm text-slate-100">{notice.title}</p>
                <span className="text-xs text-slate-400">{formatCreatedAt(notice.created_at)}</span>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-200 hover:border-blue-400 hover:text-white"
                    onClick={() => handleEdit(notice)}
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-400 hover:border-red-400 hover:text-red-300"
                    onClick={() => handleDelete(notice)}
                  >
                    삭제
                  </button>
                </div>
              </article>
            ))}
        </div>
      )}
    </section>
  );
}

function UsersPanel({ adminEmail }: { adminEmail: string }) {
  return (
    <section className="rounded-lg border border-blue-500/20 bg-slate-900/60 p-5">
      <h2 className="mb-5 text-xl font-semibold text-white">관리자</h2>
      <div className="overflow-hidden rounded-md border border-slate-800">
        <div className="grid grid-cols-[1fr_120px] bg-slate-950/70 px-4 py-3 text-xs font-semibold uppercase text-slate-500">
          <span>계정</span>
          <span>권한</span>
        </div>
        <div className="grid grid-cols-[1fr_120px] px-4 py-3 text-sm text-slate-200">
          <span>{adminEmail}</span>
          <span className="text-emerald-300">admin</span>
        </div>
      </div>
    </section>
  );
}

function ApiKeysPanel() {
  return (
    <section className="space-y-4 rounded-lg border border-blue-500/20 bg-slate-900/60 p-5">
      <h2 className="text-xl font-semibold text-white">API 키</h2>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex min-h-[280px] flex-col rounded-md border border-slate-800 bg-slate-950/50 p-4">
          <div className="border-b border-slate-800 pb-4">
            <h3 className="text-sm font-semibold text-slate-100">네이버 데이터랩</h3>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              검색 트렌드, 쇼핑 클릭량 등 네이버 데이터랩 API 호출에 사용됩니다.
            </p>
          </div>
          <div className="flex flex-1 flex-col justify-between pt-4">
            <div className="space-y-2 text-xs text-slate-400">
              <div className="flex items-center justify-between rounded-md bg-slate-900/70 px-3 py-2">
                <span>Client ID</span>
                <span className="text-emerald-300">환경변수</span>
              </div>
              <div className="flex items-center justify-between rounded-md bg-slate-900/70 px-3 py-2">
                <span>Client Secret</span>
                <span className="text-emerald-300">환경변수</span>
              </div>
            </div>
            <p className="mt-4 text-[11px] leading-5 text-slate-500">
              현재 배포 환경의 `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET` 값으로 관리됩니다.
            </p>
          </div>
        </div>

        <div className="flex min-h-[280px] flex-col rounded-md border border-slate-800 bg-slate-950/50 p-4">
          <div className="border-b border-slate-800 pb-4">
            <h3 className="text-sm font-semibold text-slate-100">네이버 검색광고</h3>
            <p className="mt-2 text-xs leading-5 text-slate-400">
              월간 검색량, PC/모바일 검색량, 연관 키워드 분석에 사용할 관리자 공용 키입니다.
            </p>
          </div>
          <div className="pt-4">
            <NaverSearchAdKeyPanel isActive />
          </div>
        </div>
        <CoupangPartnersKeyPanel />
      </div>
    </section>
  );
}
