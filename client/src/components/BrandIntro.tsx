import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export function shouldShowBrandIntro() {
  return typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function BrandIntro({ onComplete }: { onComplete: () => void }) {
  const [imageReady, setImageReady] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(onComplete, imageReady ? 1500 : 1800);
    return () => window.clearTimeout(timeout);
  }, [imageReady, onComplete]);

  return createPortal(
    <div className="brandIntro" aria-hidden="true">
      <img
        className={imageReady ? "brandIntroLogo is-ready" : "brandIntroLogo"}
        src="/trendia-mark.png"
        alt=""
        width={84}
        height={84}
        onLoad={() => setImageReady(true)}
        onError={onComplete}
        onAnimationEnd={onComplete}
      />
    </div>,
    document.body,
  );
}
