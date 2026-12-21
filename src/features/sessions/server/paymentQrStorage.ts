import { randomUUID } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Payment QR code images live in the public "session-qr" Storage bucket.
 * Server-only: uses the service role key, so callers must verify admin auth first.
 */
const BUCKET = "session-qr";
export const MAX_QR_BYTES = 700 * 1024; // 700 KB binary (~933 KB base64, safely under Next.js 1 MB action limit)

const DATA_URL = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Saves a payment QR code image (data URL from the browser) and returns its public URL. */
export async function savePaymentQr(dataUrl: string): Promise<{ url?: string; error?: string }> {
  const match = DATA_URL.exec(dataUrl);
  if (!match) return { error: "That image couldn't be read. Try a PNG, JPG, or WebP." };

  const mime = match[1];
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.byteLength === 0) return { error: "That image is empty. Try another one." };
  if (bytes.byteLength > MAX_QR_BYTES) return { error: "QR image is too large (1 MB max)." };

  const ext = EXT_BY_MIME[mime] ?? "png";
  const path = `qr-${randomUUID()}.${ext}`;

  const storage = createAdminClient().storage.from(BUCKET);
  const { error } = await storage.upload(path, bytes, {
    contentType: mime,
    upsert: false,
    cacheControl: "31536000",
  });
  if (error) return { error: `The QR code couldn't be uploaded: ${error.message}` };

  const { data } = storage.getPublicUrl(path);
  return { url: data.publicUrl };
}
