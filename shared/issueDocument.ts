import { newsBodyVideoKeyFromUrl } from "./newsMedia";

export const ISSUE_DOCUMENT_PREFIX = "<!--contents-view-editor:v1-->";
export type IssueNode = {
  type: string;
  text?: string;
  attrs?: Record<string, any>;
  marks?: Array<{ type: string; attrs?: Record<string, any> }>;
  content?: IssueNode[];
};

export function readIssueDocument(value: string): IssueNode | null {
  if (!value.startsWith(ISSUE_DOCUMENT_PREFIX)) return null;
  try {
    const doc = JSON.parse(value.slice(ISSUE_DOCUMENT_PREFIX.length));
    const valid = (node: unknown, depth = 0): node is IssueNode => {
      if (!node || typeof node !== "object" || depth > 100) return false;
      const item = node as IssueNode;
      return typeof item.type === "string" && (item.text === undefined || typeof item.text === "string")
        && (item.content === undefined || (Array.isArray(item.content) && item.content.every(child => valid(child, depth + 1))))
        && (item.marks === undefined || (Array.isArray(item.marks) && item.marks.every(mark => mark && typeof mark.type === "string")));
    };
    return doc?.type === "doc" && Array.isArray(doc.content) && valid(doc) ? doc : null;
  } catch { return null; }
}

export function safeIssueUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch { /* Invalid URLs are never rendered. */ }
}

export function issueFontSize(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\d+(?:\.\d+)?px$/.test(value)) return;
  const size = Number.parseFloat(value);
  return size >= 10 && size <= 72 ? `${size}px` : undefined;
}

export function issueAlignment(value: unknown): "left" | "center" | "right" | undefined {
  return value === "left" || value === "center" || value === "right" ? value : undefined;
}

export function issueImageWidth(value: unknown): number | undefined {
  const width = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  return typeof width === "number" && Number.isInteger(width) && width > 0 && width <= 8192 ? width : undefined;
}

export function issueFontColor(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const color = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(color)) return color;
  if (/^#[0-9a-f]{3}$/.test(color)) return `#${color.slice(1).split("").map(channel => channel.repeat(2)).join("")}`;
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(color);
  if (!rgb) return;
  const channels = rgb.slice(1).map(Number);
  if (channels.every(channel => channel <= 255)) {
    return `#${channels.map(channel => channel.toString(16).padStart(2, "0")).join("")}`;
  }
}

export function issueDocumentText(node: IssueNode): string {
  if (node.type === "text") return node.text || "";
  if (node.type === "linkCard") {
    const href = safeIssueUrl(node.attrs?.href);
    return href ? (typeof node.attrs?.siteName === "string" ? node.attrs.siteName.trim().slice(0, 100) : "") || new URL(href).hostname : "";
  }
  if (node.type === "hardBreak") return " ";
  return (node.content || []).map(issueDocumentText).join(
    ["paragraph", "heading", "text"].includes(node.type) ? "" : " "
  );
}

export function issueBodyMedia(value: string): string[] {
  const urls = new Set<string>();
  const visit = (node: IssueNode) => {
    const src = safeIssueUrl(node.attrs?.src);
    if (src) {
      const isBodyVideo = Boolean(newsBodyVideoKeyFromUrl(src));
      if (isBodyVideo ? node.type === "video" : node.type === "image") urls.add(src);
    }
    node.content?.forEach(visit);
  };
  const doc = readIssueDocument(value);
  if (doc) visit(doc);
  return Array.from(urls);
}

