import { Layers } from "@/components/ui/icons";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  GUIDE_MATCHING_STYLES,
  type MatchingStyleMeta,
} from "@/features/queue/constants/matchingStyles";
import { PARTNER_LOCK_FEATURE } from "@/features/guide/data/guideData";

function StyleBadge({ style }: { style: MatchingStyleMeta }) {
  if (!style.badge) return null;
  return (
    <Badge variant="secondary" className="text-[11px] font-mono font-bold">
      {style.badge}
    </Badge>
  );
}

export function MatchStylesSection({ query = "" }: { query?: string }) {
  const q = query.trim().toLowerCase();
  const styles = q
    ? GUIDE_MATCHING_STYLES.filter(
        (s) =>
          s.label.toLowerCase().includes(q) ||
          s.guideDescription.toLowerCase().includes(q) ||
          s.strategy.toLowerCase().includes(q) ||
          s.bestFor.toLowerCase().includes(q)
      )
    : GUIDE_MATCHING_STYLES;

  const showPartnerLock =
    !q ||
    PARTNER_LOCK_FEATURE.title.toLowerCase().includes(q) ||
    PARTNER_LOCK_FEATURE.description.toLowerCase().includes(q);

  return (
    <div className="space-y-6">
      <Card className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-6 space-y-5 shadow-sm">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="h-5 w-5 text-emerald-500" />
            Game modes
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-mono pt-1">
            The game mode decides who plays who. An admin picks one for each session.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {styles.map((style, idx) => {
            return (
              <div
                key={style.id}
                id={style.id}
                className={`rounded-2xl border p-5 space-y-3 flex flex-col justify-between shadow-2xs border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <StyleBadge style={style} />
                    <span className={`text-xs font-mono font-bold text-slate-500 dark:text-slate-400`}>{style.tag}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {idx + 1}. {style.label}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {style.guideDescription}
                  </p>
                </div>
                <div
                  className={`rounded-xl bg-white/80 dark:bg-slate-900/80 p-3 border text-[11px] font-mono text-slate-600 dark:text-slate-400 space-y-1 border-slate-200 dark:border-slate-800`}
                >
                  <div>
                    <strong>In short:</strong> {style.strategy}
                  </div>
                  <div>
                    <strong>Best for:</strong> {style.bestFor}
                  </div>
                </div>
              </div>
            );
          })}

          {showPartnerLock && (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10 p-5 space-y-3 flex flex-col justify-between shadow-2xs">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="default" className="text-[11px] font-mono font-bold">
                    {PARTNER_LOCK_FEATURE.badge}
                  </Badge>
                  <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400 font-bold">
                    {PARTNER_LOCK_FEATURE.tag}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {PARTNER_LOCK_FEATURE.title}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {PARTNER_LOCK_FEATURE.description}
                </p>
              </div>
              <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 p-3 border border-emerald-500/20 text-[11px] font-mono text-slate-600 dark:text-slate-400 space-y-1">
                <div>
                  <strong>In short:</strong> {PARTNER_LOCK_FEATURE.strategy}
                </div>
                <div>
                  <strong>Best for:</strong> {PARTNER_LOCK_FEATURE.bestFor}
                </div>
              </div>
            </div>
          )}
        </div>

        {styles.length === 0 && !showPartnerLock && (
          <p className="text-xs font-mono text-slate-500 dark:text-slate-400 text-center py-6">
            No game modes match &quot;{query}&quot;.
          </p>
        )}
      </Card>
    </div>
  );
}
