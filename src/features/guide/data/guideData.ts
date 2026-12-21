import { RATING_RULES } from "@/features/rankings/ratingConfig";
import { formatRating } from "@/lib/utils";
import { SELF_BREAKS_ENABLED } from "@/features/queue/utils/queueLimits";

const LAST_NEW_PLAYER_GAMES =
  RATING_RULES.newPlayerSchedule[RATING_RULES.newPlayerSchedule.length - 1].beforeGames;

export const RATING_GUIDE_COPY = {
  change:
    "Your rating changes after every ranked game. Beating a stronger team moves it more; losing to a weaker one costs more. Casual sessions don't count.",
  start: `Everyone starts at ${formatRating(RATING_RULES.start)}. Your first ${LAST_NEW_PLAYER_GAMES} games move your rating faster so you reach your level quickly.`,
  ranked: `You're ranked after ${RATING_RULES.qualifyGames} ranked games. Rankings are ordered by rating; wins and win rate are shown too. Monthly rankings reset each calendar month (PHT) and rank players by wins, win rate, and point differential after ${RATING_RULES.monthlyQualifyGames} ranked games.`,
};

export type GuideTabId = "rules" | "flow" | "matchstyles" | "faq" | "staff" | "admin";

export interface GuideRoleAccess {
  canViewStaff: boolean;
  canViewAdmin: boolean;
}

export interface GuideTabDefinition {
  id: GuideTabId;
  label: string;
  minRole: "player" | "staff" | "admin";
}

export const GUIDE_TABS: GuideTabDefinition[] = [
  { id: "rules", label: "Rules", minRole: "player" },
  { id: "flow", label: "Game day", minRole: "player" },
  { id: "matchstyles", label: "Game modes", minRole: "player" },
  { id: "faq", label: "Questions", minRole: "player" },
  { id: "staff", label: "Umpires", minRole: "staff" },
  { id: "admin", label: "Admin", minRole: "admin" },
];

export function getVisibleGuideTabs(access: GuideRoleAccess): GuideTabDefinition[] {
  return GUIDE_TABS.filter((tab) => {
    if (tab.minRole === "staff") return access.canViewStaff;
    if (tab.minRole === "admin") return access.canViewAdmin;
    return true;
  });
}

export function resolveGuideTab(
  rawTab: string | string[] | undefined,
  access: GuideRoleAccess
): GuideTabId {
  const candidate = Array.isArray(rawTab) ? rawTab[0] : rawTab;
  const visibleIds = new Set(getVisibleGuideTabs(access).map((t) => t.id));
  if (candidate && visibleIds.has(candidate as GuideTabId)) {
    return candidate as GuideTabId;
  }
  return "rules";
}

export interface CoreRuleItem {
  number: string;
  badge: string;
  title: string;
  /** Defaults to a check mark. */
  icon?: "alert" | "trophy";
  bullets: string[];
}

export const CORE_RULES: CoreRuleItem[] = [
  {
    number: "01",
    badge: "SERVICE",
    title: "The underhand serve",
    bullets: [
      "Paddle contact must be below the waist (navel level).",
      "Swing must move in an upward arc; paddle head below wrist.",
      "Feet must stay behind the baseline, between the center line and sideline, until the ball is struck.",
      "Must land diagonally crosscourt past the kitchen line.",
      "Drop Serve is allowed (dropped from natural height, struck off bounce).",
    ],
  },
  {
    number: "02",
    badge: "BOUNCE",
    title: "The two-bounce rule",
    bullets: [
      "Bounce 1: Receiving team must let the serve bounce.",
      "Bounce 2: Serving team must let the return bounce.",
      "After both bounces, both teams may hit volleys out of the air or play off the bounce.",
      "Volleying the serve or the return before it bounces is a fault. From the 3rd shot on, volleys are allowed.",
    ],
  },
  {
    number: "03",
    badge: "KITCHEN",
    title: "The kitchen (non-volley zone)",
    icon: "alert",
    bullets: [
      "The 7-foot zone on each side of the net.",
      "You cannot touch the kitchen or kitchen line while volleying in the air.",
      "Momentum carrying you into the kitchen after a volley is a fault.",
      "You can stand in the kitchen any time. You just can't volley there: step in to play a ball that has bounced.",
    ],
  },
  {
    number: "04",
    badge: "SCORING",
    title: "Side-out scoring",
    bullets: [
      "Only the serving team can score points.",
      "In doubles, Server 1 serves until losing a rally, then Server 2 serves.",
      "When Server 2 loses the rally, a Side-Out occurs and the opponents serve.",
      "At the start of a game, the first serving team gets only one server (the score is called 0-0-2).",
      "Servers switch right/left courts only upon winning a point.",
    ],
  },
  {
    number: "05",
    badge: "WINNING",
    title: "Winning a game (to 11, win by 2)",
    icon: "trophy",
    bullets: [
      "Standard games are played to 11 points.",
      "A team must win by at least 2 points (e.g. 11–9, 12–10, 14–12).",
      "Some sessions play first to 6, or only record who won.",
    ],
  },
  {
    number: "06",
    badge: "LINES",
    title: "Line calls",
    bullets: [
      "Sidelines & Baselines: If the ball touches any part of the line, it is IN.",
      "Kitchen Line on Serve: If a serve hits the kitchen line, it is a FAULT (OUT).",
      "During live play, the kitchen line is part of the kitchen.",
    ],
  },
];

export interface FaultItem {
  title: string;
  description: string;
}

export const OFFICIAL_FAULTS: FaultItem[] = [
  {
    title: "Out or into the net",
    description: "The ball lands out or doesn't clear the net.",
  },
  {
    title: "Volley in the kitchen",
    description: "Volleying while touching the kitchen, or momentum carrying you in after you hit.",
  },
  {
    title: "Volley too early",
    description: "Volleying before the ball has bounced once on each side of the court.",
  },
  {
    title: "Double bounce",
    description: "Ball bouncing twice on the same side before being hit.",
  },
  {
    title: "Ball hits a player",
    description: "Ball touching any player, clothing, or accessory before bouncing.",
  },
  {
    title: "Touching the net",
    description: "Touching the net, net posts, or opponent's court while the ball is in play.",
  },
];

export interface FlowStep {
  step: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
}

export const PLAYER_FLOW_STEPS: FlowStep[] = [
  {
    step: "01",
    title: "Say you're going",
    description:
      'Tap I\'m going on an upcoming session. When it starts, everyone who has arrived is shuffled into the line.',
    href: "/sessions",
    ctaLabel: "See sessions",
  },
  {
    step: "02",
    title: "Join the queue",
    description:
      "Came later? Tap Join queue on the session page. If the session allows partners, you can join with an employee or guest.",
    href: "/sessions",
    ctaLabel: "See sessions",
  },
  {
    step: "03",
    title: "Wait for your game",
    description:
      "The session page shows your place in line, a wait timer and your game count. When your game starts, you'll get an alert with your court.",
    href: "/sessions",
    ctaLabel: "See sessions",
  },
];

export interface AppFeatureCard {
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  iconName: "activity" | "calendar" | "trophy" | "history" | "user";
}

export const PLAYER_APP_FEATURES: AppFeatureCard[] = [
  {
    title: "Live scores",
    description:
      "Home shows every court's score, players and timer as they change.",
    href: "/",
    ctaLabel: "Go to Home",
    iconName: "activity",
  },
  {
    title: "Sessions and standings",
    description:
      "Say you're going, follow a live session, and share the final standings as an image.",
    href: "/sessions",
    ctaLabel: "See sessions",
    iconName: "calendar",
  },
  {
    title: "Rankings and ratings",
    description:
      `${RATING_GUIDE_COPY.start} ${RATING_GUIDE_COPY.ranked} Tap a player's photo to see it full size.`,
    href: "/rankings",
    ctaLabel: "See rankings",
    iconName: "trophy",
  },
  {
    title: "Results",
    description:
      "Every finished game, with the score, teams and court.",
    href: "/matches",
    ctaLabel: "See results",
    iconName: "history",
  },
  {
    title: "Your profile",
    description:
      "Change your photo and password, and see your games and how your rating has moved.",
    href: "/profile",
    ctaLabel: "Go to profile",
    iconName: "user",
  },
];

export const PARTNER_LOCK_FEATURE = {
  badge: "OPTIONAL",
  tag: "Same team",
  title: "Playing with a partner",
  description:
    'Only when the session allows partners. Join with an employee or guest and you\'ll always be on the same team.',
  strategy: "Keeps pairs together.",
  bestFor: "Pairs practising for a tournament.",
};

export interface FaqItem {
  question: string;
  answer: string;
}

export const PLAYER_FAQS: FaqItem[] = [
  {
    question: "Why do some players have slightly more games than others, and how does fair matching work?",
    answer:
      "In most game modes, #1 in line always plays next, so waiting longest guarantees your spot. Among the first eight waiting, players with fewer games since they arrived are more likely to be picked. Late arrivals don't jump ahead of anyone. Totals can still differ a little because of arrival times, breaks and how long games take.",
  },
  {
    question: "What if I'm called to a court but need a minute?",
    answer:
      "Tell an admin right away. Before the first point is played, they can swap the next person in line in for you, so the court doesn't wait. You go back into the line and play in a later game.",
  },
  {
    question: "How do I leave the session or step away?",
    answer: SELF_BREAKS_ENABLED
      ? "Tap Take a break to skip games without losing your place (one break per session), then I'm back when you return. To go home, tap Check out: it takes you out of the line. You can check back in once, at the back of the line. You can't check out in the middle of a game."
      : "To go home, tap Check out: it takes you out of the line. You can check back in once, at the back of the line; after that, ask an admin. You can't check out in the middle of a game. Need a short break instead? Ask an admin to put you on one so you keep your place.",
  },
  {
    question: "Can I play with a specific partner?",
    answer:
      'Yes, if the session allows partners. On the session page, use the button next to Join queue, choose Employee or Guest, and add their name. You\'ll be on the same team. Otherwise everyone joins solo and the game mode makes the teams.',
  },
  {
    question: "Who records the score, and how does my rating change?",
    answer:
      `${RATING_GUIDE_COPY.change} ${RATING_GUIDE_COPY.start} ${RATING_GUIDE_COPY.ranked} Admins save the results, and can fix one if it's wrong.`,
  },
  {
    question: "When can I join the queue for a session?",
    answer:
      'When an admin starts the session. Before that, tap I\'m going so they know to expect you.',
  },
  {
    question: "Why do some sessions play to 11, some to 6, and some without scores?",
    answer:
      "An admin picks this for each session: to 11 (win by 2), first to 6 for quicker games, or just recording who won.",
  },
  {
    question: "Can I use this on my phone or tablet?",
    answer:
      'Yes. Open it in Safari or Chrome, then choose Add to Home Screen to keep it like any other app.',
  },
];

export interface RoleGuideSection {
  title: string;
  badge: string;
  description: string;
  items: { label: string; detail: string }[];
  href?: string;
  ctaLabel?: string;
}

export const STAFF_GUIDE_SECTIONS: RoleGuideSection[] = [
  {
    title: "Umpiring a court",
    badge: "UMPIRE",
    description:
      "Keep score for a court from its umpire view.",
    href: "/",
    ctaLabel: "See sessions",
    items: [
      {
        label: "Open the umpire view",
        detail: "Tap Umpire on your court's card on the session page to open it full screen.",
      },
      {
        label: "Keep score",
        detail:
          "Add points for Team 1 or Team 2. Everyone sees the score change right away.",
      },
      {
        label: "What only admins can do",
        detail:
          "Saving the final result, fixing a saved result, and starting the next game.",
      },
    ],
  },
];

export const ADMIN_GUIDE_SECTIONS: RoleGuideSection[] = [
  {
    title: "Setting up sessions",
    badge: "SESSIONS",
    description:
      "Schedule, edit, start, end or cancel sessions. Each one has its own rules.",
    href: "/admin",
    ctaLabel: "Go to Admin",
    items: [
      {
        label: "Game mode",
        detail:
          "Choose how players are matched (Balanced, Social Mix, Skill Separated, Winners/Losers, Skill Courts, Mixed Doubles, King/Queen, Club Wars).",
      },
      {
        label: "Ranked and scoring",
        detail:
          "Choose ranked or casual, play to 11 (win by 2) or 6, and record scores or just who won.",
      },
      {
        label: "Courts, partners and rating gap",
        detail:
          "Set how many courts, whether partners can join together, and the biggest rating gap for Skill Separated.",
      },
    ],
  },
  {
    title: "Running courts and the queue",
    badge: "COURTS",
    description:
      "What you can change while a session is on.",
    href: "/admin",
    ctaLabel: "Go to Admin",
    items: [
      {
        label: "Courts",
        detail:
          "Add a court (you'll name it) or remove an empty one with its ×. Set a free court to Open, Maintenance or Reserved; a court shows In play by itself while a game is on it.",
      },
      {
        label: "Umpires",
        detail: "Assign an umpire to a court, or take them off it.",
      },
      {
        label: "Queue changes and no-shows",
        detail:
          "Add players to the line, tap a name in the line to remove or check them out, and tap a player on a live court to replace them, switch teams or mark a no-show (with Undo). Tap a name on an Up Next game to swap that player, then start it on an open court. Saving a result never starts the next game by itself.",
      },
      {
        label: "Fixing results and checking activity",
        detail:
          "Fix a saved result from the session's Games tab; ratings are recalculated. The Activity tab in Admin shows who did what, and when.",
      },
    ],
  },
  {
    title: "Players and walk-ins",
    badge: "PLAYERS",
    description:
      "Manage accounts and ratings, and add people who turn up on the day.",
    href: "/admin",
    ctaLabel: "Go to Admin",
    items: [
      {
        label: "Walk-ins",
        detail: "Add someone from the session page and they can go straight into the queue.",
      },
      {
        label: "Turning accounts on or off",
        detail: "Any admin can turn a player's account on or off from the Players tab. It can be switched back at any time.",
      },
      {
        label: "System Admin only",
        detail:
          "Only the System Admin account (admin@dctechmicro.com) can change a player's rating, name or email, remove a profile photo, make someone an admin or a player, and reset a password. A new or changed email must be a @dctechmicro.com address, and becomes what the player signs in with. A reset puts the password back to the starting one; the player sets a new password the next time they sign in.",
      },
    ],
  },
];
