import { z } from "zod";
import { RATING_RULES } from "@/features/rankings/ratingConfig";

/**
 * XSS & SQLi String Sanitizer
 * Strips dangerous HTML tags, javascript pseudo-protocols, and null bytes.
 */
export function sanitizeString(input: unknown): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/\0/g, "") // Remove null bytes
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "") // Strip script tags
    .replace(/<[^>]+>/g, "") // Strip HTML tags
    .replace(/javascript:/gi, "") // Strip javascript pseudo-protocol
    .trim();
}

// Allowed matching styles
export const MatchingStyleEnum = z.enum([
  "balanced",
  "social_mixer",
  "skill_separated",
  "winners_losers",
  "skill_courts",
  "mixed_doubles",
  "king_queen",
  "club_wars",
  "fifo",
]);

const LOGIN_ALIASES: Record<string, string> = {
  ajlim: "ajlim@dctechmicro.com",
  admin: "admin@dctechmicro.com",
};

export function resolveLoginIdentifier(raw: string): string {
  const normalized = raw.toLowerCase().trim();
  return LOGIN_ALIASES[normalized] ?? normalized;
}

// Auth schemas
export const SignInSchema = z.object({
  email: z
    .string()
    .transform((val) => resolveLoginIdentifier(val))
    .pipe(z.string().email("Invalid email address format.")),
  password: z.string().min(1, "Password is required.").max(128, "Password too long."),
});

export const MagicLinkSchema = z.object({
  email: z
    .string()
    .email("Invalid email address format.")
    .transform((val) => val.toLowerCase().trim()),
});

// Match scoring validation
export const FinalizeMatchSchema = z.object({
  matchId: z.string().min(1, "Invalid match ID."),
  teamAScore: z
    .number()
    .int("Score must be an integer.")
    .min(0, "Score cannot be negative.")
    .max(99, "Score exceeds maximum allowed value."),
  teamBScore: z
    .number()
    .int("Score must be an integer.")
    .min(0, "Score cannot be negative.")
    .max(99, "Score exceeds maximum allowed value."),
  // Admin early finish: the server decides the winner from the scores (or, for win/loss
  // sessions only, from `winner`). Normal finishes leave both unset.
  finishEarly: z.boolean().optional(),
  winner: z.enum(["A", "B"]).nullable().optional(),
});

// Session creation validation
export const CreateSessionSchema = z.object({
  title: z
    .string()
    .min(1, "Session title is required.")
    .max(100, "Session title cannot exceed 100 characters.")
    .transform(sanitizeString),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD format."),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid start time format."),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Invalid end time format."),
  maxCapacity: z.number().int().min(2).max(200).default(32),
  matchingStyle: MatchingStyleEnum.default("balanced"),
  description: z.string().max(500).optional().transform(sanitizeString),
});

// Player rating validation
export const AdjustRatingSchema = z.object({
  userId: z.string().uuid("Invalid user UUID."),
  newRating: z
    .number()
    .min(RATING_RULES.min, `Rating cannot be lower than ${RATING_RULES.min.toFixed(2)}`)
    .max(RATING_RULES.max, `Rating cannot exceed ${RATING_RULES.max.toFixed(2)}`),
});

// Walk-in / Guest player validation
export const WalkInPlayerSchema = z.object({
  name: z
    .string()
    .min(2, "Name must be at least 2 characters.")
    .max(50, "Name cannot exceed 50 characters.")
    .transform(sanitizeString),
  email: z
    .string()
    .email("Invalid email format.")
    .optional()
    .or(z.literal(""))
    .transform((val) => (val ? val.toLowerCase().trim() : undefined)),
  type: z.enum(["guest", "employee"]).default("guest"),
  skillRating: z.number().min(RATING_RULES.min).max(RATING_RULES.max).default(RATING_RULES.start),
  role: z.enum(["player", "admin"]).default("player"),
});

// Queue join validation
export const JoinQueueSchema = z.object({
  sessionId: z.string().uuid("Invalid session UUID."),
  partnerId: z.string().uuid("Invalid partner UUID.").optional(),
  guestName: z.string().max(50).optional().transform(sanitizeString),
  preferredCourtId: z.string().uuid("Invalid court UUID.").optional(),
});

// Admin player update validation
export const UpdatePlayerDetailsSchema = z.object({
  userId: z.string().uuid("Invalid player ID."),
  fullName: z
    .string()
    .min(2, "Name must be at least 2 characters.")
    .max(70, "Name cannot exceed 70 characters.")
    .transform(sanitizeString),
  email: z
    .string()
    .email("Invalid email address format.")
    .transform((val) => val.toLowerCase().trim()),
});
