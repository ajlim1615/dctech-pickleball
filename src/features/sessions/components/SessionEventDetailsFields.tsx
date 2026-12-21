"use client";

import { useRef, useState } from "react";
import { Check, Palette, Ticket, PackageCheck, Sparkles, Backpack, Users, CreditCard, User, QrCode, Upload, Trash2, Loader2 } from "lucide-react";
import { parseInclusionsInput, type SessionEventDetails } from "@/lib/utils";
import { detectThemeSwatches, INCLUSION_PRESETS } from "../utils/eventDetails";
import { uploadSessionPaymentQr } from "../api/sessionActions";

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

function ColorSwatchDots({ text }: { text: string }) {
  const swatches = detectThemeSwatches(text);
  if (swatches.length === 0) return null;
  return (
    <span className="inline-flex items-center -space-x-1 shrink-0" aria-hidden>
      {swatches.map((hex) => (
        <span
          key={hex}
          className="h-3 w-3 rounded-full ring-1 ring-slate-300 dark:ring-slate-600"
          style={{ backgroundColor: hex }}
        />
      ))}
    </span>
  );
}

/** Resizes a selected QR image client-side so it stays sharp and safely under Next.js's 1 MB Server Action limit. */
async function prepareQrDataUrl(file: File): Promise<string> {
  const MAX_DATA_URL_CHARS = 850 * 1024; // ~637 KB binary
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read that image."));
    reader.readAsDataURL(file);
  });

  // Small PNG/JPEG/WebP files can upload as-is to keep pixel-perfect QR edges.
  if (
    file.size <= 350 * 1024 &&
    rawDataUrl.length <= MAX_DATA_URL_CHARS &&
    /^image\/(png|jpeg|webp)$/.test(file.type)
  ) {
    return rawDataUrl;
  }

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const attempts: Array<{ maxDim: number; quality: number }> = [
        { maxDim: 1000, quality: 0.85 },
        { maxDim: 800, quality: 0.72 },
        { maxDim: 640, quality: 0.6 },
      ];
      for (const { maxDim, quality } of attempts) {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Browser canvas is unavailable."));
          return;
        }
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const jpeg = canvas.toDataURL("image/jpeg", quality);
        if (jpeg.length <= MAX_DATA_URL_CHARS) {
          resolve(jpeg);
          return;
        }
      }
      reject(new Error("Image is still too large after compression. Try cropping just the QR code."));
    };
    img.onerror = () => reject(new Error("That file is not a valid image."));
    img.src = rawDataUrl;
  });
}

/**
 * Optional event logistics fields for Create & Edit Session forms:
 * Theme (Everyone or Men / Women), Fee, Account Name, Account # / Payment Info,
 * Player cap, Inclusions (quick chips + custom), What to bring, and Sponsor.
 */
export function SessionEventDetailsFields({
  defaultValues,
  defaultMaxPlayers,
  inputSurfaceClass = "bg-slate-50 dark:bg-slate-900",
}: SessionEventDetailsFieldsProps) {
  const hasSplitTheme = Boolean(defaultValues?.themeMen || defaultValues?.themeWomen);
  const [themeMode, setThemeMode] = useState<"everyone" | "split">(
    hasSplitTheme ? "split" : "everyone"
  );
  const [themeEveryone, setThemeEveryone] = useState(defaultValues?.theme ?? "");
  const [themeMen, setThemeMen] = useState(defaultValues?.themeMen ?? "");
  const [themeWomen, setThemeWomen] = useState(defaultValues?.themeWomen ?? "");

  const initial = splitInitialInclusions(defaultValues?.inclusions);
  const [selectedPresets, setSelectedPresets] = useState<string[]>(initial.presets);
  const [customInclusions, setCustomInclusions] = useState<string>(initial.customText);

  const [paymentQrUrl, setPaymentQrUrl] = useState<string>(defaultValues?.paymentQrUrl ?? "");
  const [isUploadingQr, setIsUploadingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const qrInputRef = useRef<HTMLInputElement | null>(null);

  async function handleQrFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setQrError("Please choose a PNG, JPG, or WebP image.");
      return;
    }
    setQrError(null);
    setIsUploadingQr(true);
    try {
      const dataUrl = await prepareQrDataUrl(file);
      const res = await uploadSessionPaymentQr(dataUrl);
      if (res?.error || !res?.url) {
        setQrError(res?.error || "Could not upload QR code.");
      } else {
        setPaymentQrUrl(res.url);
      }
    } catch (err) {
      setQrError(err instanceof Error ? err.message : "Could not read that image.");
    } finally {
      setIsUploadingQr(false);
    }
  }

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

      {/* Row 1: Theme / Dress code (Everyone vs Men / Women) */}
      <div className="space-y-2 rounded-xl border border-slate-200/80 dark:border-slate-800/90 bg-slate-50/50 dark:bg-slate-900/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Palette className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
            Theme / Dress code
          </label>
          <input type="hidden" name="themeMode" value={themeMode} />
          <div
            role="group"
            aria-label="Theme dress code mode"
            className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-0.5 text-[11px]"
          >
            <button
              type="button"
              onClick={() => setThemeMode("everyone")}
              aria-pressed={themeMode === "everyone"}
              className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                themeMode === "everyone"
                  ? "bg-emerald-500 text-slate-950 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Everyone
            </button>
            <button
              type="button"
              onClick={() => setThemeMode("split")}
              aria-pressed={themeMode === "split"}
              className={`rounded-md px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                themeMode === "split"
                  ? "bg-emerald-500 text-slate-950 shadow-2xs"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
              }`}
            >
              Men / Women
            </button>
          </div>
        </div>

        {themeMode === "everyone" ? (
          <div className="relative flex items-center">
            <input
              type="text"
              name="theme"
              maxLength={120}
              value={themeEveryone}
              onChange={(e) => setThemeEveryone(e.target.value)}
              placeholder="e.g. All White, Gray or Pink, Sports attire"
              className={`${inputClass} pr-10`}
            />
            <div className="pointer-events-none absolute right-2.5 flex items-center">
              <ColorSwatchDots text={themeEveryone} />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-500" aria-hidden />
                Men
              </span>
              <div className="relative flex items-center">
                <input
                  type="text"
                  name="themeMen"
                  maxLength={80}
                  value={themeMen}
                  onChange={(e) => setThemeMen(e.target.value)}
                  placeholder="e.g. Blue, Navy, Black"
                  className={`${inputClass} pr-10`}
                />
                <div className="pointer-events-none absolute right-2.5 flex items-center">
                  <ColorSwatchDots text={themeMen} />
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-pink-700 dark:text-pink-300 flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-pink-500" aria-hidden />
                Women
              </span>
              <div className="relative flex items-center">
                <input
                  type="text"
                  name="themeWomen"
                  maxLength={80}
                  value={themeWomen}
                  onChange={(e) => setThemeWomen(e.target.value)}
                  placeholder="e.g. Pink, White, Pastel"
                  className={`${inputClass} pr-10`}
                />
                <div className="pointer-events-none absolute right-2.5 flex items-center">
                  <ColorSwatchDots text={themeWomen} />
                </div>
              </div>
            </div>
          </div>
        )}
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

      {/* Row 2b: Payment QR code upload */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <QrCode className="h-3.5 w-3.5 text-emerald-500 shrink-0" aria-hidden />
          Payment QR code
        </label>
        <input type="hidden" name="paymentQrUrl" value={paymentQrUrl} />
        <input
          ref={qrInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleQrFileChange}
          className="hidden"
        />

        {paymentQrUrl ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/20 p-2.5">
            <div className="h-14 w-14 rounded-lg bg-white p-1 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={paymentQrUrl} alt="Uploaded payment QR" className="h-full w-full object-contain" />
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                QR code uploaded
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Players can tap to scan or save the QR image to pay.
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isUploadingQr}
                onClick={() => qrInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
              >
                {isUploadingQr ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />}
                <span>Replace</span>
              </button>
              <button
                type="button"
                disabled={isUploadingQr}
                onClick={() => {
                  setPaymentQrUrl("");
                  setQrError(null);
                }}
                aria-label="Remove payment QR code"
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-2 py-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 px-3 py-2.5">
            <button
              type="button"
              disabled={isUploadingQr}
              onClick={() => qrInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isUploadingQr ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" aria-hidden />
                  <span>Uploading QR…</span>
                </>
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5 text-emerald-500" aria-hidden />
                  <span>Upload QR image</span>
                </>
              )}
            </button>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              GCash, Maya, or QRPh screenshot (PNG/JPG/WebP)
            </span>
          </div>
        )}
        {qrError && (
          <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
            {qrError}
          </p>
        )}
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

      {/* Row 4: What to bring, Player cap, Sponsor */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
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
            placeholder="e.g. Own paddle, shoes, towel"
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
            placeholder="e.g. DC TECH MICRO SERVICES"
            className={inputClass}
          />
        </div>
      </div>
    </div>
  );
}
