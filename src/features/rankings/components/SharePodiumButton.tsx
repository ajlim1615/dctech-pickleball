"use client";

import { useState, type RefObject } from "react";
import { Check, Download, Loader2, Share2 } from "lucide-react";

interface SharePodiumButtonProps {
  targetRef: RefObject<HTMLElement | null>;
  filename: string;
  shareTitle: string;
}

/** Captures the Rankings podium section as a high-res PNG and shares or downloads it. */
export function SharePodiumButton({ targetRef, filename, shareTitle }: SharePodiumButtonProps) {
  const [status, setStatus] = useState<"idle" | "busy" | "done">("idle");

  async function handleShare() {
    const node = targetRef.current;
    if (!node || status === "busy") return;

    setStatus("busy");
    try {
      const { toPng } = await import("html-to-image");
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#050912",
        filter: (el) => !(el instanceof HTMLElement && el.dataset.shareIgnore === "true"),
      });

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], filename, { type: "image/png" });

      if (typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ title: shareTitle, files: [file] });
          setStatus("done");
          setTimeout(() => setStatus("idle"), 2000);
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            setStatus("idle");
            return;
          }
          // Fall back to direct download if Web Share fails
        }
      }

      const link = document.createElement("a");
      link.download = filename;
      link.href = dataUrl;
      link.click();
      setStatus("done");
      setTimeout(() => setStatus("idle"), 2000);
    } catch (err) {
      console.error("Failed to export podium image:", err);
      setStatus("idle");
    }
  }

  return (
    <button
      type="button"
      data-share-ignore="true"
      onClick={() => void handleShare()}
      disabled={status === "busy"}
      className="inline-flex h-10 shrink-0 items-center gap-1.5 self-start sm:self-auto rounded-xl border border-white/15 bg-white/10 px-3.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-50 cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#d4e938]"
    >
      {status === "busy" ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          Saving...
        </>
      ) : status === "done" ? (
        <>
          <Check className="h-3.5 w-3.5 text-[#d4e938]" aria-hidden />
          Saved
        </>
      ) : (
        <>
          <Share2 className="h-3.5 w-3.5 sm:hidden" aria-hidden />
          <Download className="h-3.5 w-3.5 hidden sm:inline" aria-hidden />
          Share podium
        </>
      )}
    </button>
  );
}
