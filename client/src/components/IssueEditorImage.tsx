import { useRef, useState, type PointerEvent } from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { issueAlignment, issueImageWidth, safeIssueUrl } from "@shared/issueDocument";

const corners = [
  { id: "top-left", name: "왼쪽 위", x: -1, y: -1 },
  { id: "top-right", name: "오른쪽 위", x: 1, y: -1 },
  { id: "bottom-left", name: "왼쪽 아래", x: -1, y: 1 },
  { id: "bottom-right", name: "오른쪽 아래", x: 1, y: 1 },
] as const;
type Corner = (typeof corners)[number];

export function IssueEditorImage({ node, editor, selected, getPos, updateAttributes }: NodeViewProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: number; width: number; ratio: number } | null>(null);
  const [liveWidth, setLiveWidth] = useState<number>();
  const width = liveWidth ?? issueImageWidth(node.attrs.width);
  const src = safeIssueUrl(node.attrs.src);
  const align = issueAlignment(node.attrs.align) ?? "center";

  const constrain = (value: number) => {
    const max = Math.floor(Math.min(frameRef.current?.parentElement?.clientWidth || 8192, 8192));
    return Math.min(max, Math.max(48, Math.round(value)));
  };

  function startResize(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !editor.isEditable || drag.current) return;
    const rect = imageRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect.height) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      start: rect.width,
      width: Math.round(rect.width),
      ratio: rect.width / rect.height,
    };
  }

  function moveResize(event: PointerEvent<HTMLButtonElement>, corner: Corner) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    const horizontal = (event.clientX - current.x) * corner.x;
    const vertical = (event.clientY - current.y) * corner.y * current.ratio;
    const delta = Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical;
    current.width = constrain(current.start + delta);
    setLiveWidth(current.width);
  }

  function finishResize(event: PointerEvent<HTMLButtonElement>, save: boolean) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    if (save && editor.isEditable && current.width !== Math.round(current.start)) {
      updateAttributes({ width: current.width });
    }
    setLiveWidth(undefined);
  }

  return (
    <NodeViewWrapper className="issueResizableImage" contentEditable={false}>
      {src && (
        <div ref={frameRef} className="issueResizableImageFrame" data-issue-image-align={align} data-selected={selected}>
          <img ref={imageRef} src={src} alt={typeof node.attrs.alt === "string" ? node.attrs.alt : "본문 이미지"}
            width={width} draggable={false} onClick={() => {
              const pos = getPos();
              if (editor.isEditable && typeof pos === "number") editor.chain().focus().setNodeSelection(pos).run();
            }} />
          {selected && editor.isEditable && corners.map(corner => (
            <button type="button" key={corner.id} className="issueImageResizeHandle" data-corner={corner.id}
              aria-label={`이미지 크기 조절: ${corner.name}`}
              onPointerDown={startResize}
              onPointerMove={event => moveResize(event, corner)}
              onPointerUp={event => finishResize(event, true)}
              onPointerCancel={event => finishResize(event, false)}
              onLostPointerCapture={event => finishResize(event, false)}
              onKeyDown={event => {
                const direction = event.key === "ArrowLeft" || event.key === "ArrowDown" ? -1
                  : event.key === "ArrowRight" || event.key === "ArrowUp" ? 1 : 0;
                if (!direction || !imageRef.current) return;
                event.preventDefault();
                event.stopPropagation();
                updateAttributes({ width: constrain(imageRef.current.clientWidth + direction * (event.shiftKey ? 24 : 8)) });
              }} />
          ))}
        </div>
      )}
    </NodeViewWrapper>
  );
}
