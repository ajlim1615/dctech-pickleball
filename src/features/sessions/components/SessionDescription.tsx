import { Sparkles } from "lucide-react";
import { parseSessionDescription } from "../utils/sessionDescription";

interface SessionDescriptionProps {
  text?: string | null;
  /** "hero" = dark stadium banner on Home; "surface" = light/dark card on Session Detail. */
  variant?: "hero" | "surface";
  fallback?: string;
}

export function SessionDescription({
  text,
  variant = "surface",
  fallback,
}: SessionDescriptionProps) {
  const { blocks, sponsor } = parseSessionDescription(text);
  const isHero = variant === "hero";

  if (blocks.length === 0 && !sponsor) {
    if (!fallback) return null;
    return (
      <p
        className={
          isHero
            ? "text-xs sm:text-sm text-slate-300 font-normal leading-relaxed"
            : "text-xs text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed"
        }
      >
        {fallback}
      </p>
    );
  }

  return (
    <div
      className={
        isHero
          ? "space-y-2.5 max-w-2xl border-l-2 border-[#d4e938]/60 pl-3.5 py-0.5"
          : "space-y-2 max-w-2xl border-l-2 border-emerald-500/40 pl-3 py-0.5"
      }
    >
      {blocks.length > 0 && (
        <div
          className={
            isHero
              ? "space-y-1.5 text-xs sm:text-[13.5px] text-slate-200/95 leading-relaxed"
              : "space-y-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed"
          }
        >
          {blocks.map((block, idx) =>
            block.type === "list" ? (
              <ul key={idx} className="space-y-1 pl-4 list-disc marker:text-[#d4e938]">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{item}</li>
                ))}
              </ul>
            ) : (
              <p key={idx} className="whitespace-pre-line">
                {block.text}
              </p>
            ),
          )}
        </div>
      )}

      {sponsor && (
        <div className="pt-0.5">
          <span
            className={
              isHero
                ? "inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-mono text-slate-300"
                : "inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300"
            }
          >
            <Sparkles
              className={isHero ? "h-3 w-3 text-[#d4e938] shrink-0" : "h-3 w-3 text-emerald-500 shrink-0"}
              aria-hidden
            />
            <span>
              Sponsored by{" "}
              <strong className={isHero ? "font-bold text-white" : "font-bold text-slate-900 dark:text-slate-100"}>
                {sponsor}
              </strong>
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
