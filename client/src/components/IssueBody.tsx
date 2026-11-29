import React from "react";
import { find } from "linkifyjs";
import { readIssueDocument, safeIssueUrl, issueAlignment, issueFontColor, issueFontSize, issueImageWidth, type IssueNode } from "@shared/issueDocument";
import { parseIssueBodyBlocks, parseIssueBodyLine } from "@shared/issueBody";
import { newsBodyVideoKeyFromUrl, newsMediaHref } from "@shared/newsMedia";
import { issueLinkCard } from "@shared/issueLinkCard";

function renderInlineText(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{renderLinkedText(part.slice(2, -2))}</strong>
      : <React.Fragment key={index}>{renderLinkedText(part)}</React.Fragment>,
  );
}

function renderLinkedText(text: string) {
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of find(text, "url", { defaultProtocol: "https" })) {
    const href = safeIssueUrl(match.href);
    if (!href) continue;
    parts.push(text.slice(cursor, match.start));
    parts.push(<a key={match.start} href={href} target="_blank" rel="noopener noreferrer">{match.value}</a>);
    cursor = match.end;
  }
  parts.push(text.slice(cursor));
  return parts;
}

export default function IssueBody({ value }: { value: string }) {
  const doc = readIssueDocument(value);
  if (doc) return <div className="issueDetailSummary issueRichContent">{doc.content?.map((node, index) => <RichNode key={index} node={node} />)}</div>;
  return (
    <div className="issueDetailSummary">
      {parseIssueBodyBlocks(value).map((block, blockIndex) => {
        if (block.type === "table") {
          return (
            <div key={blockIndex} className="issueBodyTableScroll" role="region" aria-label="이슈 본문 표" tabIndex={0}>
              <table className="issueBodyTable">
                <thead>
                  <tr>{block.headers.map((cell, index) => (
                    <th key={index} scope="col" style={{ textAlign: block.align[index] || "left" }}>{renderInlineText(cell)}</th>
                  ))}</tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex}>{row.map((cell, index) => (
                      <td key={index} style={{ textAlign: block.align[index] || "left" }}>{renderInlineText(cell)}</td>
                    ))}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <React.Fragment key={blockIndex}>{block.value.split("\n").map((line, index) => {
          const { size, text } = parseIssueBodyLine(line);
          if (size === "large") return <h2 key={index} className="issueBodyLarge">{renderInlineText(text)}</h2>;
          if (size === "subtitle") return <h3 key={index} className="issueBodySubtitle">{renderInlineText(text)}</h3>;
          return <div key={index} className="issueBodyLine">{text ? renderInlineText(text) : "\u00a0"}</div>;
        })}</React.Fragment>;
      })}
    </div>
  );
}

function RichNode({ node }: { node: IssueNode }) {
  const children = node.content?.map((child, index) => <RichNode key={index} node={child} />);
  const textAlign = issueAlignment(node.attrs?.textAlign);
  if (node.type === "text") {
    const hasLinkOrCode = node.marks?.some(mark => mark.type === "link" || mark.type === "code");
    let text: React.ReactNode = hasLinkOrCode ? node.text || "" : renderLinkedText(node.text || "");
    const textStyle = node.marks?.find(mark => mark.type === "textStyle")?.attrs;
    const fontSize = issueFontSize(textStyle?.fontSize);
    const color = issueFontColor(textStyle?.color);
    if (fontSize || color) text = <span style={{ fontSize, color }}>{text}</span>;
    for (const mark of node.marks || []) {
      if (mark.type === "bold") text = <strong>{text}</strong>;
      if (mark.type === "italic") text = <em>{text}</em>;
      if (mark.type === "strike") text = <s>{text}</s>;
      if (mark.type === "underline") text = <u>{text}</u>;
      if (mark.type === "code") text = <code>{text}</code>;
      if (mark.type === "link" && safeIssueUrl(mark.attrs?.href)) text = <a href={safeIssueUrl(mark.attrs?.href)} target="_blank" rel="noopener noreferrer">{text}</a>;
    }
    return <>{text}</>;
  }
  switch (node.type) {
    case "paragraph": return <p style={textAlign ? { textAlign } : undefined}>{children || <br />}</p>;
    case "heading": {
      const Tag = `h${[2, 3].includes(node.attrs?.level) ? node.attrs?.level : 3}` as "h2" | "h3";
      return <Tag style={textAlign ? { textAlign } : undefined}>{children}</Tag>;
    }
    case "image": {
      const src = safeIssueUrl(node.attrs?.src);
      return src ? <img src={src} alt={typeof node.attrs?.alt === "string" ? node.attrs.alt : "본문 이미지"}
        width={issueImageWidth(node.attrs?.width)} data-issue-image-align={issueAlignment(node.attrs?.align)} loading="lazy" /> : null;
    }
    case "video": {
      const src = safeIssueUrl(node.attrs?.src);
      const key = src && newsBodyVideoKeyFromUrl(src);
      return key ? <video src={newsMediaHref(key)} controls playsInline preload="none" aria-label="본문 동영상" /> : null;
    }
    case "linkCard": {
      const card = issueLinkCard(node.attrs);
      return card ? (
        <a className="issueLinkCard" data-issue-link-align={card.align} href={card.href} target="_blank" rel="noopener noreferrer">
          <span className="issueLinkCardSite">{card.siteName}</span>
          {card.description && <span className="issueLinkCardDescription">{card.description}</span>}
          <span className="issueLinkCardAddress">{card.href}</span>
        </a>
      ) : null;
    }
    case "bulletList": return <ul>{children}</ul>;
    case "orderedList": return <ol start={Number.isInteger(node.attrs?.start) ? node.attrs?.start : 1}>{children}</ol>;
    case "listItem": return <li>{children}</li>;
    case "blockquote": return <blockquote>{children}</blockquote>;
    case "codeBlock": return <pre><code>{children}</code></pre>;
    case "hardBreak": return <br />;
    case "horizontalRule": return <hr />;
    case "table": return <div className="issueBodyTableScroll" role="region" aria-label="이슈 본문 표" tabIndex={0}><table><tbody>{children}</tbody></table></div>;
    case "tableRow": return <tr>{children}</tr>;
    case "tableCell":
    case "tableHeader": {
      const Tag = node.type === "tableHeader" ? "th" : "td";
      const span = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 100 ? value : undefined;
      return <Tag colSpan={span(node.attrs?.colspan)} rowSpan={span(node.attrs?.rowspan)} style={textAlign ? { textAlign } : undefined}>{children}</Tag>;
    }
    default: return <>{children}</>;
  }
}
