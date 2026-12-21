import type { MatchingStyle } from "@/features/queue/matchmaking";

export interface MatchingStyleMeta {
  id: MatchingStyle;
  label: string;
  badge?: string;
  tag: string;
  /** Concise description used in Admin session creation/editing pickers. */
  adminSummary: string;
  /** Detailed explanation shown in /guide. */
  guideDescription: string;
  strategy: string;
  bestFor: string;
  /** Where this style appears in the Admin session creation modal. */
  adminTier: "primary" | "more" | "engine_only";
}

/**
 * Single source of truth for all MatchingStyle metadata across
 * matchingEngine validation, Admin session pickers, and /guide.
 *
 * Adding a new value to `MatchingStyle` requires adding an entry here.
 */
export const MATCHING_STYLE_REGISTRY: Record<MatchingStyle, MatchingStyleMeta> = {
  balanced: {
    id: "balanced",
    label: "Balanced",
    badge: "RECOMMENDED",
    tag: "Even teams",
    adminSummary: "Balances teams by rating. Avoids repeat partners and opponents when possible.",
    guideDescription:
      "Picks four from the first eight in line (#1 is always included) and splits them into the most even teams by rating, preferring fresh partners/opponents and gently evening out games played since arrival.",
    strategy: "Evens out team ratings and avoids repeats.",
    bestFor: "Competitive matches without blowouts.",
    adminTier: "primary",
  },
  social_mixer: {
    id: "social_mixer",
    label: "Social Mix",
    badge: "SOCIAL",
    tag: "New partners",
    adminSummary: "Avoids repeat partners and opponents. Doesn't use ratings.",
    guideDescription:
      "Picks four from the first eight in line (#1 is always included) and avoids repeat partners and opponents. Ratings are ignored, and games played since arrival are gently evened out.",
    strategy: "Maximizes player mingling and new interactions.",
    bestFor: "Team building and welcome sessions.",
    adminTier: "primary",
  },
  skill_separated: {
    id: "skill_separated",
    label: "Skill Separated",
    badge: "BY RATING",
    tag: "Similar skill",
    adminSummary: "Keeps similar skill levels together. May leave a court waiting.",
    guideDescription:
      "Pairs the first person in line with the next closest-rated players from the first eight waiting, so everyone on court is within the session's rating gap while keeping game pace fair since arrival.",
    strategy: "High vs High and Beginner vs Beginner.",
    bestFor: "High-paced competitive sessions.",
    adminTier: "primary",
  },
  winners_losers: {
    id: "winners_losers",
    label: "Winners / Losers",
    badge: "CHALLENGE",
    tag: "By last result",
    adminSummary: "Winners play winners. Losers play losers.",
    guideDescription:
      "Groups people by their last result: winners with winners and losers with losers. Newcomers fit either, and the app looks a little further down the line to fill a group.",
    strategy: "Winners play winners, losers play losers.",
    bestFor: "Keeping games close in level after a few rounds.",
    adminTier: "primary",
  },
  skill_courts: {
    id: "skill_courts",
    label: "Skill Courts",
    badge: "BY COURT",
    tag: "Courts by level",
    adminSummary: "Works like Skill Separated for now. Courts by skill level coming soon.",
    guideDescription:
      "Gives each skill level its own courts.",
    strategy: "Separates court pools by rating tier.",
    bestFor: "Multi-court nights with wide skill ranges.",
    adminTier: "more",
  },
  mixed_doubles: {
    id: "mixed_doubles",
    label: "Mixed Doubles",
    badge: "MIXED",
    tag: "One man, one woman",
    adminSummary: "Shuffled teams for now. One man and one woman per team coming soon.",
    guideDescription:
      "Makes mixed doubles teams and shuffles who plays who.",
    strategy: "Balances mixed doubles pairings across courts.",
    bestFor: "Mixed doubles socials and themed events.",
    adminTier: "more",
  },
  king_queen: {
    id: "king_queen",
    label: "King/Queen of the Court",
    badge: "KING OF COURT",
    tag: "Court ladder",
    adminSummary: "Winners move up a court. Losers rejoin the line.",
    guideDescription:
      "Winners stay or move up a court. New players come in and partners are split up.",
    strategy: "Winners advance and split against incoming challengers.",
    bestFor: "High-energy ladder nights and court streaks.",
    adminTier: "more",
  },
  club_wars: {
    id: "club_wars",
    label: "Club Wars",
    badge: "BETA",
    tag: "Group vs group",
    adminSummary: "Shuffled teams for now. Group vs group coming soon.",
    guideDescription:
      "Two groups or departments play each other, and every game counts for the group.",
    strategy: "Shuffles matchups between opposing groups.",
    bestFor: "Department rivalries and company tournaments.",
    adminTier: "more",
  },
  fifo: {
    id: "fifo",
    label: "First Come, First Served",
    badge: "CLASSIC",
    tag: "4-On / 4-Off",
    adminSummary: "Plays in the order people joined.",
    guideDescription:
      "Plays strictly in order. The first 2 in line play the next 2.",
    strategy: "Pure first-in, first-out rotation.",
    bestFor: "Big turnouts and quick turnover.",
    adminTier: "engine_only",
  },
  winners_stay: {
    id: "winners_stay",
    label: "Winners Stay",
    badge: "STREAK",
    tag: "Winners hold court",
    adminSummary: "Winning players remain on court against the next challengers.",
    guideDescription:
      "Winners stay on court, split up, and play the next 2 in line.",
    strategy: "Winners remain on court; challengers rotate in.",
    bestFor: "Keeping a challenge on every court.",
    adminTier: "engine_only",
  },
};

export const ALL_MATCHING_STYLES = Object.keys(MATCHING_STYLE_REGISTRY) as MatchingStyle[];

export const ADMIN_PRIMARY_MATCHING_STYLES = Object.values(MATCHING_STYLE_REGISTRY).filter(
  (m) => m.adminTier === "primary"
);

export const ADMIN_MORE_MATCHING_STYLES = Object.values(MATCHING_STYLE_REGISTRY).filter(
  (m) => m.adminTier === "more"
);

export const ADMIN_SELECT_MATCHING_STYLES = [
  ...ADMIN_PRIMARY_MATCHING_STYLES,
  ...ADMIN_MORE_MATCHING_STYLES,
];

export const GUIDE_MATCHING_STYLES = Object.values(MATCHING_STYLE_REGISTRY);
