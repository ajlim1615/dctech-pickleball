import { Palette, Ticket, CreditCard, PackageCheck, Backpack, Sparkles } from "lucide-react";
import { hasEventDetails, parseSessionMetadata, type SessionEventDetails } from "@/lib/utils";

interface SessionEventDetailsDisplayProps {
  /** Pass either raw session.description or pre-parsed eventDetails. */
  description?: string | null;
  details?: SessionEventDetails | null;
  /**
   * "hero" = dark stadium banner on Home page
   * "surface" = full structured cards/pills on Session Detail page
   * "compact" = concise inline pills for SessionList / Admin rows
   */
  variant?: "hero" | "surface" | "compact";
}

export function SessionEventDetailsDisplay({
  description,
  details,
  variant = "surface",
}: SessionEventDetailsDisplayProps) {
  const resolved = details ?? parseSessionMetadata(description).eventDetails;
  if (!hasEventDetails(resolved)) return null;

  if (variant === "compact") {
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {resolved.theme && (
          <span className="inline-flex items-center gap-1 rounded-full border border-pink-500/30 bg-pink-50/70 dark:bg-pink-950/30 px-2.5 py-0.5 text-[11px] font-medium text-pink-700 dark:text-pink-300">
            <Palette className="h-3 w-3 shrink-0" aria-hidden />
            <span>Theme: {resolved.theme}</span>
          </span>
        )}
        {resolved.fee && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/30 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
            <Ticket className="h-3 w-3 shrink-0" aria-hidden />
            <span>Fee: {resolved.fee}</span>
          </span>
        )}
        {resolved.inclusions && resolved.inclusions.length > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
            title={`Includes: ${resolved.inclusions.join(", ")}`}
          >
            <PackageCheck className="h-3 w-3 shrink-0" aria-hidden />
            <span>
              Includes:{" "}
              {resolved.inclusions.length <= 3
                ? resolved.inclusions.join(" · ")
                : `${resolved.inclusions.slice(0, 2).join(" · ")} +${resolved.inclusions.length - 2}`}
            </span>
          </span>
        )}
        {resolved.sponsor && (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <Sparkles className="h-3 w-3 text-emerald-500 shrink-0" aria-hidden />
            <span>Sponsored by {resolved.sponsor}</span>
          </span>
        )}
      </div>
    );
  }

  if (variant === "hero") {
    return (
      <div className="space-y-2.5 max-w-2xl">
        <div className="flex flex-wrap items-center gap-2">
          {resolved.theme && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-400/30 bg-pink-950/40 px-2.5 py-1 text-[11px] font-medium text-pink-200">
              <Palette className="h-3 w-3 text-pink-300 shrink-0" aria-hidden />
              <span>
                <span className="text-pink-300/80">Theme:</span>{" "}
                <strong className="font-semibold text-white">{resolved.theme}</strong>
              </span>
            </span>
          )}
          {resolved.fee && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-950/40 px-2.5 py-1 text-[11px] font-medium text-amber-200">
              <Ticket className="h-3 w-3 text-amber-300 shrink-0" aria-hidden />
              <span>
                <span className="text-amber-300/80">Fee:</span>{" "}
                <strong className="font-semibold text-white">{resolved.fee}</strong>
              </span>
            </span>
          )}
          {(resolved.paymentInfo || resolved.paymentName) && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <CreditCard className="h-3 w-3 text-emerald-400 shrink-0" aria-hidden />
              <span>
                {[resolved.paymentName, resolved.paymentInfo].filter(Boolean).join(" · ")}
              </span>
            </span>
          )}
          {resolved.whatToBring && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <Backpack className="h-3 w-3 text-sky-300 shrink-0" aria-hidden />
              <span>
                <span className="text-slate-400">Bring:</span> {resolved.whatToBring}
              </span>
            </span>
          )}
          {resolved.sponsor && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-mono text-slate-300">
              <Sparkles className="h-3 w-3 text-[#d4e938] shrink-0" aria-hidden />
              <span>
                Sponsored by <strong className="font-bold text-white">{resolved.sponsor}</strong>
              </span>
            </span>
          )}
        </div>

        {resolved.inclusions && resolved.inclusions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold mr-0.5">
              <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Inclusions:
            </span>
            {resolved.inclusions.map((item) => (
              <span
                key={item}
                className="rounded-md border border-emerald-400/25 bg-emerald-950/40 px-2 py-0.5 text-emerald-100 font-medium"
              >
                {item}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  // variant === "surface" (Session Detail header)
  const hasTopFields = Boolean(
    resolved.theme ||
      resolved.fee ||
      resolved.paymentName ||
      resolved.paymentInfo ||
      resolved.whatToBring
  );

  return (
    <div className="w-full sm:w-fit max-w-2xl rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-4 py-3 sm:px-4 sm:py-3.5 space-y-2.5">
      {hasTopFields && (
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2.5 text-xs">
          {resolved.theme && (
            <div className="flex items-start gap-2">
              <Palette className="h-4 w-4 text-pink-500 dark:text-pink-400 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Theme / Dress code</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{resolved.theme}</p>
              </div>
            </div>
          )}

          {resolved.fee && (
            <div className="flex items-start gap-2">
              <Ticket className="h-4 w-4 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Fee</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{resolved.fee}</p>
              </div>
            </div>
          )}

          {(resolved.paymentName || resolved.paymentInfo) && (
            <div className="flex items-start gap-2">
              <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Payment</p>
                {resolved.paymentName && (
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{resolved.paymentName}</p>
                )}
                {resolved.paymentInfo && (
                  <p className="font-medium text-slate-700 dark:text-slate-300">{resolved.paymentInfo}</p>
                )}
              </div>
            </div>
          )}

          {resolved.whatToBring && (
            <div className="flex items-start gap-2">
              <Backpack className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">What to bring</p>
                <p className="font-medium text-slate-800 dark:text-slate-200">{resolved.whatToBring}</p>
              </div>
            </div>
          )}
        </div>
      )}

      {resolved.inclusions && resolved.inclusions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mr-0.5">
            <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Inclusions:
          </span>
          {resolved.inclusions.map((item) => (
            <span
              key={item}
              className="rounded-full border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-200"
            >
              {item}
            </span>
          ))}
        </div>
      )}

      {resolved.sponsor && (
        <div className="pt-0.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-mono text-slate-600 dark:text-slate-300">
            <Sparkles className="h-3 w-3 text-emerald-500 shrink-0" aria-hidden />
            <span>
              Sponsored by{" "}
              <strong className="font-bold text-slate-900 dark:text-slate-100">{resolved.sponsor}</strong>
            </span>
          </span>
        </div>
      )}
    </div>
  );
}
