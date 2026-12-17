"use client";

import { useState } from "react";
import { Check, Palette, Ticket, PackageCheck, Sparkles, Backpack, Users, CreditCard, User } from "lucide-react";
import { parseInclusionsInput, type SessionEventDetails } from "@/lib/utils";
import { INCLUSION_PRESETS } from "../utils/eventDetails";

interface SessionEventDetailsFieldsProps {
  defaultValues?: SessionEventDetails;
  defaultMaxPlayers?: number | null;
  /** Surface input bg class override (e.g. dark:bg-slate-950 inside modals). */
  inputSurfaceClass?: string;
}

const PRESET_LOWER_MAP = new Map<string, string>(
  INCLUSION_PRESETS.map((preset) => [preset.toLowerCase(), preset])
);

function splitInitialInclusions(inclusions?: string[]) {
  const presets: string[] = [];
  const custom: string[] = [];
  for (const item of inclusions ?? []) {
    const matched = PRESET_LOWER_MAP.get(item.trim().toLowerCase());
    if (matched) {
      if (!presets.includes(matched)) presets.push(matched);
    } else if (item.trim()) {
      custom.push(item.trim());
    }
  }
  return { presets, customText: custom.join(", ") };
}

/**
 * Optional event logistics fields for Create & Edit Session forms:
 * Theme, Fee, Payment info, Player cap, Inclusions (quick chips + custom), What to bring, and Sponsor.
 */
export function SessionEventDetailsFields({
  defaultValues,
  defaultMaxPlayers,
  inputSurfaceClass = "bg-slate-50 dark:bg-slate-900",
}: SessionEventDetailsFieldsProps) {
  const initial = splitInitialInclusions(defaultValues?.inclusions);
  const [selectedPresets, setSelectedPresets] = useState<string[]>(initial.presets);
  const [customInclusions, setCustomInclusions] = useState<string>(initial.customText);

  function togglePreset(preset: string) {
    setSelectedPresets((prev) =>
      prev.includes(preset) ? prev.filter((item) => item !== preset) : [...prev, preset]
    );
  }

  const combinedInclusions = parseInclusionsInput([
    ...selectedPresets,
    ...parseInclusionsInput(customInclusions),
  ]).join(", ");

  const inputClass = `w-full rounded-lg border border-slate-200 dark:border-slate-800 ${inputSurfaceClass} px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none`;

  return (
    <div className="space-y-3.5 pt-2 border-t border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Event details
          </span>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
            Optional
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:inline">
          Shown to players on the schedule &amp; session page
        </span>
      </div>

      {/* Row 1: Theme & Player cap */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Theme / Dress code
          </label>
          <input
            type="text"
            name="theme"
            maxLength={120}
            defaultValue={defaultValues?.theme ?? ""}
            placeholder="e.g. Gray or Pink, All White, Sports attire"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Player cap
          </label>
          <input
            type="number"
            name="maxPlayers"
            min={2}
            max={200}
            defaultValue={defaultMaxPlayers ?? ""}
            placeholder="No limit (e.g. 32)"
            className={inputClass}
          />
        </div>
      </div>

      {/* Row 2: Fee, Account Name, Account # / Payment Info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Ticket className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Fee
          </label>
          <input
            type="text"
            name="fee"
            maxLength={120}
            defaultValue={defaultValues?.fee ?? ""}
            placeholder="e.g. Free, ₱150 / head"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <User className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Account Name
          </label>
          <input
            type="text"
            name="paymentName"
            maxLength={120}
            defaultValue={defaultValues?.paymentName ?? ""}
            placeholder="e.g. Juan Dela Cruz"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <CreditCard className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Account # / Payment Info
          </label>
          <input
            type="text"
            name="paymentInfo"
            maxLength={200}
            defaultValue={defaultValues?.paymentInfo ?? ""}
            placeholder="e.g. GCash 0917-xxx-xxxx"
            className={inputClass}
          />
        </div>
      </div>

      {/* Row 3: Inclusions (quick-select chips + custom input) */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <PackageCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
          Inclusions
        </label>
        <input type="hidden" name="inclusions" value={combinedInclusions} />
        <div className="flex flex-wrap gap-1.5">
          {INCLUSION_PRESETS.map((preset) => {
            const active = selectedPresets.includes(preset);
            return (
              <button
                key={preset}
                type="button"
                onClick={() => togglePreset(preset)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active
                    ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700"
                }`}
              >
                {active && <Check className="h-3 w-3 shrink-0" aria-hidden />}
                <span>{preset}</span>
              </button>
            );
          })}
        </div>
        <input
          type="text"
          value={customInclusions}
          onChange={(e) => setCustomInclusions(e.target.value)}
          maxLength={250}
          placeholder="Other inclusions (comma-separated, e.g. Gatorade, Prizes)"
          className={inputClass}
        />
      </div>

      {/* Row 4: What to bring & Sponsor */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Backpack className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            What to bring
          </label>
          <input
            type="text"
            name="whatToBring"
            maxLength={200}
            defaultValue={defaultValues?.whatToBring ?? ""}
            placeholder="e.g. Own paddle, non-marking shoes, towel"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Sponsor
          </label>
          <input
            type="text"
            name="sponsor"
            maxLength={120}
            defaultValue={defaultValues?.sponsor ?? ""}
            placeholder="e.g. DC TECH MICRO SERVICES, INC."
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
}
