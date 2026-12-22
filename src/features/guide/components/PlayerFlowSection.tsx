import Link from "next/link";
import { Activity, ArrowRight, Calendar, History, Trophy, User } from "@/components/ui/icons";
import { Card } from "@/components/ui/card";
import {
  PLAYER_APP_FEATURES,
  PLAYER_FLOW_STEPS,
  type AppFeatureCard,
} from "@/features/guide/data/guideData";

function FeatureIcon({ name }: { name: AppFeatureCard["iconName"] }) {
  switch (name) {
    case "activity":
      return <Activity className="h-5 w-5 text-emerald-500" />;
    case "calendar":
      return <Calendar className="h-5 w-5 text-emerald-500" />;
    case "trophy":
      return <Trophy className="h-5 w-5 text-emerald-500" />;
    case "history":
      return <History className="h-5 w-5 text-emerald-500" />;
    case "user":
      return <User className="h-5 w-5 text-emerald-500" />;
  }
}

export function PlayerFlowSection({ query = "" }: { query?: string }) {
  const q = query.trim().toLowerCase();
  const steps = q
    ? PLAYER_FLOW_STEPS.filter(
        (s) => s.title.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)
      )
    : PLAYER_FLOW_STEPS;

  const features = q
    ? PLAYER_APP_FEATURES.filter(
        (f) => f.title.toLowerCase().includes(q) || f.description.toLowerCase().includes(q)
      )
    : PLAYER_APP_FEATURES;

  return (
    <div className="space-y-6">
      {steps.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {steps.map((step) => (
            <Card
              key={step.step}
              className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 flex flex-col justify-between gap-4 shadow-sm"
            >
              <div className="space-y-3">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-lg font-mono font-bold text-sm bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400`}
                >
                  {step.step}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {step.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {step.description}
                </p>
              </div>
              <Link
                href={step.href}
                className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                {step.ctaLabel}
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Card>
          ))}
        </div>
      )}

      {features.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            What&apos;s in the app
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {features.map((feature) => (
              <Card
                key={feature.title}
                className="border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <FeatureIcon name={feature.iconName} />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {feature.title}
                    </h4>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed font-mono">
                    {feature.description}
                  </p>
                </div>
                <Link
                  href={feature.href}
                  className="inline-flex items-center gap-1 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  {feature.ctaLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Card>
            ))}
          </div>
        </div>
      )}

      {q && steps.length === 0 && features.length === 0 && (
        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 text-center py-8">
          Nothing here matches &quot;{query}&quot;.
        </p>
      )}
    </div>
  );
}
