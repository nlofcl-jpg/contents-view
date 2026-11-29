import { useEffect, useRef, useState } from "react";
import { EditorContent, Extension, Node, ReactNodeViewRenderer, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Color, TextStyle, FontSize } from "@tiptap/extension-text-style";
import { TableKit, TableCell, TableHeader } from "@tiptap/extension-table";
import { AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, ImagePlus, Link2, List, ListOrdered, Plus, Redo2, SlidersHorizontal, Undo2 } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ISSUE_DOCUMENT_PREFIX, issueAlignment, issueFontColor, issueFontSize, issueImageWidth, safeIssueUrl } from "@shared/issueDocument";
import { issueEditorDocument } from "@shared/issueBody";
import { uploadIssueImage } from "@/lib/issueImages";
import { isNewsVideoAttachment, uploadIssueBodyVideo } from "@/lib/newsAttachments";
import { IssueEditorImage } from "@/components/IssueEditorImage";
import { newsBodyVideoKeyFromUrl, newsMediaHref } from "@shared/newsMedia";
import { issueLinkCard } from "@shared/issueLinkCard";
import { trpc } from "@/lib/trpc";

const DEFAULT_FONT_SIZE = 15;
const FONT_SIZE_OPTIONS = Array.from({ length: 15 }, (_, index) => 11 + index * 2);

const SafeImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      src: {
        default: null,
        parseHTML: element => safeIssueUrl(element.getAttribute("src")) || null,
        renderHTML: attrs => ({ src: safeIssueUrl(attrs.src) || "" }),
      },
      width: {
        default: null,
        parseHTML: element => issueImageWidth(element.getAttribute("width")) ?? null,
        renderHTML: attrs => ({ width: issueImageWidth(attrs.width) }),
      },
      align: {
        default: null,
        parseHTML: element => issueAlignment(element.dataset.issueImageAlign) ?? null,
        renderHTML: attrs => ({ "data-issue-image-align": issueAlignment(attrs.align) }),
      },
    };
  },
  addNodeView() { return ReactNodeViewRenderer(IssueEditorImage); },
});
const BodyVideo = Node.create({
  name: "video",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      src: { default: null, rendered: false },
    };
  },
  parseHTML() {
    return [{
      tag: "video[src]",
      getAttrs: element => {
        const src = (element as HTMLVideoElement).src;
        return newsBodyVideoKeyFromUrl(src) ? { src } : false;
      },
    }];
  },
  renderHTML({ node }) {
    const key = typeof node.attrs.src === "string" && newsBodyVideoKeyFromUrl(node.attrs.src);
    if (!key) return ["div", { hidden: "" }];
    return ["video", { src: newsMediaHref(key), controls: "", playsinline: "", preload: "metadata", "aria-label": "본문 동영상" }];
  },
});
const BodyLinkCard = Node.create({
  name: "linkCard",
  group: "block",
  atom: true,
  addAttributes() {
    return {
      href: { default: null },
      siteName: { default: null },
      description: { default: null },
      align: { default: "left" },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-issue-link-card]", getAttrs: element => {
      const attrs = (element as HTMLElement).dataset;
      return issueLinkCard({
        href: attrs.href, siteName: attrs.siteName, description: attrs.description, align: attrs.issueLinkAlign,
      }) ?? false;
    } }];
  },
  renderHTML({ node }) {
    const card = issueLinkCard(node.attrs);
    if (!card) return ["div", { hidden: "" }];
    return ["div", {
      class: "issueLinkCard",
      "data-issue-link-card": "",
      "data-issue-link-align": card.align,
      "data-href": card.href,
      "data-site-name": card.siteName,
      "data-description": card.description,
    },
    ["span", { class: "issueLinkCardSite" }, card.siteName],
    ["span", { class: "issueLinkCardDescription", hidden: card.description ? null : "" }, card.description],
    ["span", { class: "issueLinkCardAddress" }, card.href]];
  },
});
const SafeFontSize = FontSize.extend({
  addGlobalAttributes() {
    return [{ types: this.options.types, attributes: { fontSize: {
      default: null,
      parseHTML: element => issueFontSize(element.style.fontSize) || null,
      renderHTML: attributes => issueFontSize(attributes.fontSize) ? { style: `font-size: ${issueFontSize(attributes.fontSize)}` } : {},
    } } }];
  },
});
const SafeColor = Color.extend({
  addGlobalAttributes() {
    return [{ types: this.options.types, attributes: { color: {
      default: null,
      parseHTML: element => issueFontColor(element.style.color) ?? null,
      renderHTML: attributes => {
        const color = issueFontColor(attributes.color);
        return color ? { style: `color: ${color}` } : {};
      },
    } } }];
  },
});
const colorSwatches = [
  { label: "흰색", value: "#f8fafc" },
  { label: "회색", value: "#94a3b8" },
  { label: "빨간색", value: "#f87171" },
  { label: "주황색", value: "#fb923c" },
  { label: "노란색", value: "#facc15" },
  { label: "초록색", value: "#4ade80" },
  { label: "하늘색", value: "#38bdf8" },
  { label: "파란색", value: "#60a5fa" },
  { label: "보라색", value: "#a78bfa" },
  { label: "분홍색", value: "#f472b6" },
] as const;
const defaultFontColor = "#d8e0ec";
const alignmentAttribute = {
  textAlign: {
    default: null,
    parseHTML: (element: HTMLElement) => issueAlignment(element.style.textAlign) ?? null,
    renderHTML: (attrs: Record<string, unknown>) => {
      const align = issueAlignment(attrs.textAlign);
      return align ? { style: `text-align: ${align}` } : {};
    },
  },
};
const BodyAlignment = Extension.create({
  name: "issueBodyAlignment",
  addGlobalAttributes() {
    return [{ types: ["paragraph", "heading"], attributes: alignmentAttribute }];
  },
});
const alignmentOptions = [
  { value: "left", label: "왼쪽 정렬", Icon: AlignLeft },
  { value: "center", label: "가운데 정렬", Icon: AlignCenter },
  { value: "right", label: "오른쪽 정렬", Icon: AlignRight },
] as const;
const extensions = [
  StarterKit.configure({
    heading: { levels: [2, 3] },
    link: { autolink: true, linkOnPaste: true, defaultProtocol: "https", openOnClick: false },
  }), SafeImage, BodyVideo, BodyLinkCard, TextStyle, SafeFontSize, SafeColor, BodyAlignment,
  TableKit.configure({ tableCell: false, tableHeader: false }),
  TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...alignmentAttribute }; } }),
  TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...alignmentAttribute }; } }),
];

export default function IssueBodyEditor({ value, disabled, onChange, onUpload, onBusyChange }: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onUpload: (url: string) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const returnToEditor = useRef(false);
  const [uploading, setUploading] = useState<"image" | "video" | null>(null);
  const [error, setError] = useState("");
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [colorMenuOpen, setColorMenuOpen] = useState(false);
  const [linkMenuOpen, setLinkMenuOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [loadedLinkPreview, setLoadedLinkPreview] = useState<ReturnType<typeof issueLinkCard>>();
  const { mutateAsync: fetchLinkPreview } = trpc.issueLinkPreview.useMutation();
  const editor = useEditor({
    extensions,
    content: issueEditorDocument(value),
    immediatelyRender: false,
    editorProps: { attributes: { id: "issue-body", class: "issueRichContent", "aria-label": "이슈 본문", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor }) => onChange(ISSUE_DOCUMENT_PREFIX + JSON.stringify(editor.getJSON())),
  });
  const state = useEditorState({ editor, selector: ({ editor }) => ({
    size: editor?.getAttributes("textStyle").fontSize || (editor?.isActive("heading", { level: 2 }) ? "24px" : editor?.isActive("heading", { level: 3 }) ? "20px" : `${DEFAULT_FONT_SIZE}px`),
    bold: editor?.isActive("bold"), color: issueFontColor(editor?.getAttributes("textStyle").color),
    link: issueLinkCard(editor?.getAttributes("linkCard"))?.href ?? safeIssueUrl(editor?.getAttributes("link").href),
    linkCard: editor?.isActive("linkCard") ?? false,
    alignment: editor?.isActive("image")
      ? issueAlignment(editor.getAttributes("image").align) ?? "center"
      : issueAlignment(editor?.getAttributes("linkCard").align ?? editor?.getAttributes("heading").textAlign ?? editor?.getAttributes("paragraph").textAlign) ?? "left",
    bullet: editor?.isActive("bulletList"), ordered: editor?.isActive("orderedList"),
    undo: editor?.can().undo(), redo: editor?.can().redo(),
  }) });
  const activeColor = state?.color ?? defaultFontColor;
  const currentFontSize = state?.size ? Number.parseFloat(state.size) : DEFAULT_FONT_SIZE;
  const alignmentIndex = Math.max(0, alignmentOptions.findIndex(option => option.value === state?.alignment));
  const alignment = alignmentOptions[alignmentIndex];
  const nextAlignment = alignmentOptions[(alignmentIndex + 1) % alignmentOptions.length];
  const AlignmentIcon = alignment.Icon;
  useEffect(() => { editor?.setEditable(!disabled && !uploading); }, [editor, disabled, uploading]);
  const linkFallback = issueLinkCard({ href: linkUrl.trim() });
  const previewHref = linkFallback?.href;
  const linkPreview = loadedLinkPreview?.href === previewHref && loadedLinkPreview ? loadedLinkPreview : linkFallback;
  useEffect(() => {
    if (!linkMenuOpen || !previewHref) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const data = await fetchLinkPreview({ href: previewHref });
        if (!cancelled && data) setLoadedLinkPreview(data);
      } catch {
        // Keep the immediate domain and address preview.
      }
    }, 300);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [linkMenuOpen, previewHref, fetchLinkPreview]);
  const applySize = (size: number) => {
    setSizeMenuOpen(false);
    editor?.chain().focus().setFontSize(`${size}px`).run();
  };
  const applyColor = (value: string) => {
    if (!editor || disabled || uploading) return;
    const color = issueFontColor(value);
    if (color) editor.commands.setColor(color);
  };
  const openLinkMenu = (open: boolean) => {
    if (open) {
      returnToEditor.current = false;
      setLinkUrl(state?.link ?? "");
      setLoadedLinkPreview(issueLinkCard(editor?.getAttributes("linkCard")));
      setLinkError(false);
    }
    setLinkMenuOpen(open);
  };
  const applyLink = () => {
    if (!editor?.isEditable) return;
    const input = linkUrl.trim();
    if (!input && state?.linkCard) {
      returnToEditor.current = true;
      editor.chain().focus().deleteSelection().run();
      setLinkMenuOpen(false);
      return;
    }
    if (!input && editor.isActive("link")) {
      returnToEditor.current = true;
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      setLinkMenuOpen(false);
      return;
    }
    if (!linkPreview) {
      setLinkError(true);
      return;
    }
    const chain = editor.chain().focus();
    returnToEditor.current = true;
    if (state?.linkCard) {
      chain.updateAttributes("linkCard", { ...linkPreview, align: state.alignment }).run();
    } else {
      const { $to } = editor.state.selection;
      const pos = $to.depth ? $to.after(1) : $to.pos;
      chain.insertContentAt(pos, { type: "linkCard", attrs: linkPreview }, { updateSelection: false })
        .setNodeSelection(pos).run();
    }
    setLinkMenuOpen(false);
  };
  const applyAlignment = (align: (typeof alignmentOptions)[number]["value"]) => {
    if (!editor) return;
    if (editor.isActive("linkCard")) {
      editor.chain().focus().updateAttributes("linkCard", { align }).run();
      return;
    }
    if (editor.isActive("image")) {
      editor.chain().focus().updateAttributes("image", { align }).run();
      return;
    }
    editor.chain().focus().command(({ tr }) => {
      const { from, to } = tr.selection;
      tr.doc.nodesBetween(from, to, (node, pos) => {
        if (node.type.name !== "paragraph" && node.type.name !== "heading") return;
        if (node.attrs.textAlign !== align) tr.setNodeMarkup(pos, undefined, { ...node.attrs, textAlign: align });
        return false;
      });
      return true;
    }).run();
  };
  const attachMedia = async (file?: File) => {
    if (!file || !editor || disabled || uploading) return;
    const video = isNewsVideoAttachment(file.name);
    setUploading(video ? "video" : "image");
    onBusyChange(true);
    setError("");
    try {
      const { url } = await (video ? uploadIssueBodyVideo(file) : uploadIssueImage(file));
      onUpload(url);
      if (video) editor.chain().focus().insertContent({ type: "video", attrs: { src: url } }).run();
      else editor.chain().focus().setImage({ src: url, alt: file.name }).run();
    } catch (error) {
      setError(error instanceof Error ? error.message : "파일을 첨부하지 못했습니다.");
    } finally {
      setUploading(null);
      onBusyChange(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };
  return <div className="issueEditor">
    <div className="issueBodyToolbar" role="toolbar" aria-label="본문 서식">
      <fieldset disabled={disabled || Boolean(uploading) || !editor} className="issueEditorControls">
        <button type="button" className="issueEditorAttach" title="본문 이미지·동영상 첨부" aria-label="본문 이미지·동영상 첨부"
          onClick={() => inputRef.current?.click()}>
          <ImagePlus size={16} aria-hidden="true" className="issueEditorAttachImage" />
          <Plus size={16} aria-hidden="true" className="issueEditorAttachPlus" />
        </button>
        <div className="issueEditorToolRail">
        <button type="button" title="굵게" aria-label="굵게" aria-pressed={state?.bold || false} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold size={16} /></button>
        <Popover open={sizeMenuOpen && !disabled && !uploading} onOpenChange={setSizeMenuOpen}>
          <PopoverTrigger asChild>
            <button type="button" className="issueFontSizeTrigger" aria-label={`글자 크기: ${currentFontSize}`} title="글자 크기 선택"
              onMouseDown={event => event.preventDefault()}>
              {currentFontSize} <ChevronDown size={13} aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="start" className="issueFontSizeMenu" onCloseAutoFocus={event => event.preventDefault()}>
            <div role="listbox" aria-label="글자 크기 선택">
              {FONT_SIZE_OPTIONS.map(size => (
                <button type="button" role="option" key={size} aria-selected={currentFontSize === size}
                  onMouseDown={event => event.preventDefault()} onClick={() => applySize(size)}>{size}</button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <Popover open={colorMenuOpen && !disabled && !uploading} onOpenChange={setColorMenuOpen}>
          <PopoverTrigger asChild>
            <button type="button" className="issueFontColorTrigger" aria-label="글자 색상" title="글자 색상" onMouseDown={event => event.preventDefault()}>
              <span className="issueFontColorGlyph" aria-hidden="true">A</span>
              <span className="issueFontColorUnderline" style={{ backgroundColor: activeColor }} aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="start" className="issueFontColorMenu" aria-label="글자 색상 팔레트">
            <div className="issueFontColorSwatches" role="group" aria-label="기본 팔레트">
              {colorSwatches.map(({ label, value }) => (
                <button type="button" key={value} aria-label={label} title={label} aria-pressed={state?.color === value}
                  style={{ backgroundColor: value }} onClick={() => applyColor(value)} />
              ))}
            </div>
            <div className="issueFontColorActions">
              <label className="issueFontColorPicker" title="더 많은 색상">
                <SlidersHorizontal size={15} aria-hidden="true" />
                <input type="color" aria-label="더 많은 색상" value={activeColor} onChange={event => applyColor(event.target.value)} />
              </label>
              <output className="issueFontColorCurrent" aria-label="현재 글자 색상">
                <span style={{ backgroundColor: activeColor }} aria-hidden="true" />{activeColor.toUpperCase()}
              </output>
            </div>
          </PopoverContent>
        </Popover>
        <button type="button" title={`정렬: ${alignment.label}`} aria-label={`정렬: ${alignment.label}`}
          aria-pressed={alignment.value !== "left"} onMouseDown={event => event.preventDefault()}
          onClick={() => applyAlignment(nextAlignment.value)}><AlignmentIcon size={16} aria-hidden="true" /></button>
        <Dialog open={linkMenuOpen && !disabled && !uploading} onOpenChange={openLinkMenu}>
          <DialogTrigger asChild>
            <button type="button" title="링크 삽입 및 수정" aria-label="링크 삽입 및 수정" aria-pressed={Boolean(state?.link)}
              onMouseDown={event => event.preventDefault()}><Link2 size={16} aria-hidden="true" /></button>
          </DialogTrigger>
          <DialogContent className="issueLinkDialog" showCloseButton={false} aria-describedby={undefined}
            onCloseAutoFocus={event => {
              if (returnToEditor.current) event.preventDefault();
            }}>
            <DialogTitle className="sr-only">링크 첨부</DialogTitle>
            <form noValidate onSubmit={event => {
              event.preventDefault();
              event.stopPropagation();
              applyLink();
            }}>
              <input type="url" autoComplete="url" aria-label="링크 주소" aria-invalid={linkError}
                placeholder={state?.link ? "비워 두면 링크 해제" : "링크 주소 입력"} value={linkUrl}
                onChange={event => { setLinkUrl(event.target.value); setLinkError(false); }} />
              {linkError && <p role="alert">http 또는 https 주소를 입력해 주세요.</p>}
              {linkPreview && (
                <div className="issueLinkCard" aria-label="링크 미리보기">
                  <span className="issueLinkCardSite">{linkPreview.siteName}</span>
                  {linkPreview.description && <span className="issueLinkCardDescription">{linkPreview.description}</span>}
                  <span className="issueLinkCardAddress">{linkPreview.href}</span>
                </div>
              )}
              <div className="issueLinkDialogActions">
                <DialogClose asChild><button type="button">취소</button></DialogClose>
                <button type="submit">확인</button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
        <button type="button" title="글머리 기호" aria-label="글머리 기호" aria-pressed={state?.bullet || false} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List size={16} /></button>
        <button type="button" title="번호 목록" aria-label="번호 목록" aria-pressed={state?.ordered || false} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered size={16} /></button>
        <div className="issueEditorHistory" role="group" aria-label="편집 기록">
          <button type="button" title="실행 취소" aria-label="실행 취소" disabled={!state?.undo} onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={16} /></button>
          <button type="button" title="다시 실행" aria-label="다시 실행" disabled={!state?.redo} onClick={() => editor?.chain().focus().redo().run()}><Redo2 size={16} /></button>
        </div>
        </div>
      </fieldset>
    </div>
    <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,.mp4,.webm,.mov" hidden onChange={event => void attachMedia(event.target.files?.[0])} />
    <EditorContent editor={editor} />
    {uploading && <p className="issueEditorStatus" role="status">{uploading === "video" ? "동영상 압축 및 첨부 중…" : "이미지 첨부 중…"}</p>}
    {error && <p className="issueEditorError" role="alert">{error}</p>}
  </div>;
}
