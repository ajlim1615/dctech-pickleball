import {
  getAvailableRankingMonths,
  getLeaderboard,
  getMonthlyChampions,
  getMonthlyLeaderboard,
  type LeaderboardMode,
} from "@/features/rankings/api/rankingActions";
import { currentPhtMonthKey, resolveMonthKey } from "@/features/rankings/utils/months";
import { getCurrentUser } from "@/features/auth/api/authActions";
import { LeaderboardTable } from "@/features/rankings/components/LeaderboardTable";
import { isRootSystemAdmin } from "@/lib/security/authGuard";

interface RankingsPageProps {
  searchParams: Promise<{ view?: string; month?: string }>;
}

export default async function RankingsPage({ searchParams }: RankingsPageProps) {
  const params = await searchParams;
  const initialView: LeaderboardMode = params.view === "all_time" ? "all_time" : "monthly";
  const initialMonth = resolveMonthKey(params.month, currentPhtMonthKey());

  const [availableMonths, initialRankings, champions, authData] = await Promise.all([
    getAvailableRankingMonths(),
    initialView === "monthly"
      ? getMonthlyLeaderboard(initialMonth).then((r) => r.rankings)
      : getLeaderboard(),
    getMonthlyChampions(),
    getCurrentUser(),
  ]);

  // Only the System Admin can remove a player's photo.
  const canRemovePhotos = isRootSystemAdmin(authData?.user?.email);

  return (
    <LeaderboardTable
      initialRankings={initialRankings}
      initialView={initialView}
      initialMonth={initialMonth}
      availableMonths={availableMonths}
      champions={champions}
      currentUserId={authData?.user?.id ?? null}
      canRemovePhotos={canRemovePhotos}
    />
  );
}
