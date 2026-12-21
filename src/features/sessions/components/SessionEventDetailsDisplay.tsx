import { Palette, Ticket, CreditCard, PackageCheck, Backpack, Sparkles } from "lucide-react";
import { hasEventDetails, parseSessionMetadata, type SessionEventDetails } from "@/lib/utils";
import { detectThemeSwatches } from "../utils/eventDetails";
import { PaymentQrButton } from "./PaymentQrButton";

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

function SwatchDots({ text, onDark = false }: { text?: string; onDark?: boolean }) {
  const swatches = detectThemeSwatches(text);
  if (swatches.length === 0) return null;
  return (
    <span className="inline-flex items-center -space-x-1 shrink-0" aria-hidden>
      {swatches.map((hex) => (
        <span
          key={hex}
          className={`h-2.5 w-2.5 rounded-full ring-1 ${
            onDark ? "ring-white/40" : "ring-slate-300 dark:ring-slate-600"
          }`}
          style={{ backgroundColor: hex }}
        />
      ))}
    </span>
  );
}

export function SessionEventDetailsDisplay({
  description,
  details,
  variant = "surface",
}: SessionEventDetailsDisplayProps) {
  const resolved = details ?? parseSessionMetadata(description).eventDetails;
  if (!hasEventDetails(resolved)) return null;

  const hasSplitTheme = Boolean(resolved.themeMen || resolved.themeWomen);

  if (variant === "compact") {
    return (
      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
        {hasSplitTheme ? (
          <span className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
            <Palette className="h-3 w-3 text-slate-400 dark:text-slate-500 shrink-0" aria-hidden />
            {resolved.themeMen && (
              <span className="inline-flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Men:</span>
                <SwatchDots text={resolved.themeMen} />
                <span>{resolved.themeMen}</span>
              </span>
            )}
            {resolved.themeMen && resolved.themeWomen && (
              <span className="text-slate-400" aria-hidden>·</span>
            )}
            {resolved.themeWomen && (
              <span className="inline-flex items-center gap-1">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Women:</span>
                <SwatchDots text={resolved.themeWomen} />
                <span>{resolved.themeWomen}</span>
              </span>
            )}
          </span>
        ) : resolved.theme ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <Palette className="h-3 w-3 shrink-0" aria-hidden />
            <SwatchDots text={resolved.theme} />
            <span>Theme: {resolved.theme}</span>
          </span>
        ) : null}

        {resolved.fee && (
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <Ticket className="h-3 w-3 shrink-0" aria-hidden />
            <span>Fee: {resolved.fee}</span>
          </span>
        )}
        {resolved.paymentQrUrl && (
          <PaymentQrButton
            qrUrl={resolved.paymentQrUrl}
            fee={resolved.fee}
            paymentName={resolved.paymentName}
            paymentInfo={resolved.paymentInfo}
            variant="compact"
          />
        )}
        {resolved.inclusions && resolved.inclusions.length > 0 && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300"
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
            <Sparkles className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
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
          {hasSplitTheme ? (
            <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-[11px] font-medium text-slate-200">
              <Palette className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
              {resolved.themeMen && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400 font-semibold">Men:</span>
                  <SwatchDots text={resolved.themeMen} onDark />
                  <strong className="font-semibold text-white">{resolved.themeMen}</strong>
                </span>
              )}
              {resolved.themeMen && resolved.themeWomen && (
                <span className="text-white/30" aria-hidden>·</span>
              )}
              {resolved.themeWomen && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-slate-400 font-semibold">Women:</span>
                  <SwatchDots text={resolved.themeWomen} onDark />
                  <strong className="font-semibold text-white">{resolved.themeWomen}</strong>
                </span>
              )}
            </span>
          ) : resolved.theme ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <Palette className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
              <SwatchDots text={resolved.theme} onDark />
              <span>
                <span className="text-slate-400">Theme:</span>{" "}
                <strong className="font-semibold text-white">{resolved.theme}</strong>
              </span>
            </span>
          ) : null}

          {resolved.fee && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <Ticket className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
              <span>
                <span className="text-slate-400">Fee:</span>{" "}
                <strong className="font-semibold text-white">{resolved.fee}</strong>
              </span>
            </span>
          )}
          {(resolved.paymentInfo || resolved.paymentName) && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <CreditCard className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
              <span>
                {[resolved.paymentName, resolved.paymentInfo].filter(Boolean).join(" · ")}
              </span>
            </span>
          )}
          {resolved.paymentQrUrl && (
            <PaymentQrButton
              qrUrl={resolved.paymentQrUrl}
              fee={resolved.fee}
              paymentName={resolved.paymentName}
              paymentInfo={resolved.paymentInfo}
              variant="hero"
            />
          )}
          {resolved.whatToBring && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-slate-200">
              <Backpack className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
              <span>
                <span className="text-slate-400">Bring:</span> {resolved.whatToBring}
              </span>
            </span>
          )}
          {resolved.sponsor && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-1 text-[11px] font-mono text-slate-300">
              <Sparkles className="h-3 w-3 text-slate-400 shrink-0" aria-hidden />
              <span>
                Sponsored by <strong className="font-bold text-white">{resolved.sponsor}</strong>
              </span>
            </span>
          )}
        </div>

        {resolved.inclusions && resolved.inclusions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-400 font-semibold mr-0.5">
              <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
              Includes:
            </span>
            {resolved.inclusions.map((item) => (
              <span
                key={item}
                className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 text-slate-200 font-medium"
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

  return (
    <div className="w-full rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-4 py-3.5 sm:px-5 sm:py-4">
        {/* Fields share the full width in even columns, wrapping to fewer on small screens */}
        <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(12rem,1fr))] items-start gap-x-8 gap-y-4 text-sm">
          {hasSplitTheme ? (
            <div className="col-span-2 flex items-start gap-2 sm:col-span-1">
              <Palette className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Dress code</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {resolved.themeMen && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/80 px-2.5 py-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <span className="text-slate-500 dark:text-slate-400">Men</span>
                      <span className="text-slate-400" aria-hidden>·</span>
                      <SwatchDots text={resolved.themeMen} />
                      <span>{resolved.themeMen}</span>
                    </span>
                  )}
                  {resolved.themeWomen && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/80 px-2.5 py-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                      <span className="text-slate-500 dark:text-slate-400">Women</span>
                      <span className="text-slate-400" aria-hidden>·</span>
                      <SwatchDots text={resolved.themeWomen} />
                      <span>{resolved.themeWomen}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>
          ) : resolved.theme ? (
            <div className="flex items-start gap-2">
              <Palette className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Dress code</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <SwatchDots text={resolved.theme} />
                  <span>{resolved.theme}</span>
                </p>
              </div>
            </div>
          ) : null}

          {resolved.fee && (
            <div className="flex items-start gap-2">
              <Ticket className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Fee</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{resolved.fee}</p>
              </div>
            </div>
          )}

          {(resolved.paymentName || resolved.paymentInfo || resolved.paymentQrUrl) && (
            <div className="flex items-start gap-2">
              <CreditCard className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Payment</p>
                {resolved.paymentName && (
                  <p className="font-semibold text-slate-900 dark:text-slate-100">{resolved.paymentName}</p>
                )}
                {resolved.paymentInfo && (
                  <p className="font-medium text-slate-700 dark:text-slate-300">{resolved.paymentInfo}</p>
                )}
                {resolved.paymentQrUrl && (
                  <PaymentQrButton
                    qrUrl={resolved.paymentQrUrl}
                    fee={resolved.fee}
                    paymentName={resolved.paymentName}
                    paymentInfo={resolved.paymentInfo}
                    variant="surface"
                  />
                )}
              </div>
            </div>
          )}

          {resolved.whatToBring && (
            <div className="flex items-start gap-2">
              <Backpack className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">What to bring</p>
                <p className="font-medium text-slate-800 dark:text-slate-200">{resolved.whatToBring}</p>
              </div>
            </div>
          )}

          {resolved.inclusions && resolved.inclusions.length > 0 && (
            <div className="flex items-start gap-2">
              <PackageCheck className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">What&apos;s included</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {resolved.inclusions.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/80 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {resolved.sponsor && (
            <div className="flex items-start gap-2">
              <Sparkles className="h-4 w-4 text-slate-400 dark:text-slate-500 shrink-0 mt-0.5" aria-hidden />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Sponsored by</p>
                <p className="font-semibold text-slate-900 dark:text-slate-100">{resolved.sponsor}</p>
              </div>
            </div>
          )}
        </div>
    </div>
  );
}
