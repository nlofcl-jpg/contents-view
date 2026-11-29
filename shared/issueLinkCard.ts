import { issueAlignment, safeIssueUrl } from "./issueDocument";

export function issueLinkCard(attrs: Record<string, unknown> | undefined) {
  const href = typeof attrs?.href === "string" && attrs.href.length <= 2048 ? safeIssueUrl(attrs.href) : undefined;
  if (!href) return undefined;
  const url = new URL(href);
  if (url.username || url.password) return undefined;
  const line = (value: unknown, length: number) =>
    typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, length) : "";

  return {
    href,
    siteName: line(attrs?.siteName, 100) || url.hostname,
    description: line(attrs?.description, 240),
    align: issueAlignment(attrs?.align) ?? "left",
  };
}
