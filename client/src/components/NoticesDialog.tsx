import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/lib/supabase";

type NoticeItem = { id: string; title: string; body: string; created_at: string };

export default function NoticesDialog({ open, onOpenChange }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [notices, setNotices] = useState<NoticeItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const client = supabase;
    if (!client) {
      setFailed(true);
      return;
    }

    let cancelled = false;
    setFailed(false);
    setNotices(null);

    async function loadNotices() {
      if (!client) return;
      const { data, error } = await client
        .from("notices")
        .select("id,title,body,created_at")
        .eq("is_published", true)
        .order("created_at", { ascending: false })
        .limit(10);
      if (!cancelled) {
        setFailed(Boolean(error));
        setNotices(data ?? []);
      }
    }

    void loadNotices();
    return () => { cancelled = true; };
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        overlayClassName="z-[10031]"
        className="z-[10032] w-[calc(100%_-_2rem)] max-w-md gap-2 border-white/10 bg-slate-900/95 p-4 text-slate-100 backdrop-blur-xl"
      >
        <DialogTitle className="noticeDialogHeader">공지 사항</DialogTitle>
        {failed || !notices?.length ? (
          <p className="noticeEmpty" role="status">
            {failed ? "공지를 불러오지 못했습니다." : notices ? "등록된 공지가 없습니다." : "공지를 불러오는 중입니다."}
          </p>
        ) : (
          <div className="noticeList">
            {notices.map(notice => (
              <article key={notice.id} className="noticeItem">
                <h3 className="noticeItemTitle">{notice.title}</h3>
                <div className="noticeItemBody">{notice.body}</div>
                <time className="noticeItemDate" dateTime={notice.created_at}>
                  {new Date(notice.created_at).toLocaleDateString("ko-KR")}
                </time>
              </article>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
