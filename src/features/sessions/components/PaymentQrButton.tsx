"use client";

import { useState } from "react";
import { QrCode, Download, X, ExternalLink } from "@/components/ui/icons";
import { Modal } from "@/components/ui/modal";

interface PaymentQrButtonProps {
  qrUrl: string;
  fee?: string;
  paymentName?: string;
  paymentInfo?: string;
  variant?: "hero" | "surface" | "compact";
}

export function PaymentQrButton({
  qrUrl,
  fee,
  paymentName,
  paymentInfo,
  variant = "surface",
}: PaymentQrButtonProps) {
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  async function handleDownload() {
    if (downloading) return;
    setDownloading(true);
    try {
      const res = await fetch(qrUrl);
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = "payment-qr.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    } catch {
      window.open(qrUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <>
      {variant === "hero" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-950/60 hover:bg-emerald-900/70 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 transition-colors cursor-pointer"
        >
          <QrCode className="h-3.5 w-3.5 text-emerald-300 shrink-0" aria-hidden />
          <span>Scan QR to pay</span>
        </button>
      ) : variant === "compact" ? (
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setOpen(true);
          }}
          className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 transition-colors cursor-pointer"
        >
          <QrCode className="h-3 w-3 shrink-0" aria-hidden />
          <span>QR Code</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-1.5 inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-white dark:bg-slate-900 hover:border-emerald-500/60 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 transition-all cursor-pointer shadow-2xs"
        >
          <span className="h-7 w-7 rounded-md bg-white p-0.5 border border-slate-200 flex items-center justify-center shrink-0 overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qrUrl} alt="Payment QR" className="h-full w-full object-contain" />
          </span>
          <span className="inline-flex items-center gap-1">
            <QrCode className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>Scan QR to pay</span>
          </span>
        </button>
      )}

      <Modal isOpen={open} onClose={() => setOpen(false)}>
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4 cursor-default">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-emerald-500 shrink-0" aria-hidden />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Scan QR to pay
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close QR modal"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Pure white frame ensures GCash / Maya / QRPh cameras scan reliably even in dark mode */}
          <div className="flex items-center justify-center rounded-2xl bg-white p-4 border border-slate-200 shadow-inner">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              alt="Payment QR code"
              className="max-h-72 w-auto object-contain rounded-lg"
            />
          </div>

          {(fee || paymentName || paymentInfo) && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3 space-y-1 text-xs">
              {fee && (
                <p className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Fee</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100">{fee}</span>
                </p>
              )}
              {paymentName && (
                <p className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Account name</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{paymentName}</span>
                </p>
              )}
              {paymentInfo && (
                <p className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Account number</span>
                  <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{paymentInfo}</span>
                </p>
              )}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-volt hover:bg-volt-hover text-slate-950 font-bold text-xs py-2.5 px-3 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              <span>{downloading ? "Saving…" : "Save QR image"}</span>
            </button>
            <a
              href={qrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs py-2.5 px-3 transition-colors"
              title="Open full-size image in new tab"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              <span>Open</span>
            </a>
          </div>
          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            On your phone? Tap <strong>Save QR image</strong>, then upload it in GCash / Maya.
          </p>
        </div>
      </Modal>
    </>
  );
}
