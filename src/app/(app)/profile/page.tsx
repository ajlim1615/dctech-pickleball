import { redirect } from "next/navigation";
import { getCurrentUser } from "@/features/auth/api/authActions";
import { getPlayerMatchHistory, getPlayerRatingHistory } from "@/features/players/api/playerActions";
import { ProfileView } from "@/features/players/components/ProfileView";
import {
  getLeaderboard,
  getMonthlyChampions,
  getMonthlyLeaderboard,
} from "@/features/rankings/api/rankingActions";
import { currentPhtMonthKey, formatMonthLabel } from "@/features/rankings/utils/months";
import type { Profile } from "@/types";

export default async function ProfilePage() {
  const authData = await getCurrentUser();

  if (!authData?.user) {
    redirect("/login");
  }

  const profile: Profile = authData.profile || {
    id: authData.user.id,
    email: authData.user.email || "player@dctech.com",
    full_name: authData.user.user_metadata?.full_name || "New Player",
    display_name: authData.user.user_metadata?.display_name || "Player",
    avatar_url: null,
    role: "player",
    skill_rating: 2.0,
    games_played: 0,
    games_won: 0,
    is_active: true,
    employee_no: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const currentMonth = currentPhtMonthKey();
  const [matches, ratingHistory, allTimeBoard, monthlyRes, champions] = await Promise.all([
    getPlayerMatchHistory(authData.user.id, { limit: 100, includePlacements: true }),
    getPlayerRatingHistory(authData.user.id),
    getLeaderboard(),
    getMonthlyLeaderboard(currentMonth),
    getMonthlyChampions(),
  ]);

  const allTimeStanding = allTimeBoard.find((p) => p.id === authData.user.id) ?? null;
  const monthlyStanding = monthlyRes.rankings.find((p) => p.id === authData.user.id) ?? null;
  const championMonths = champions
    .filter((entry) => entry.winners.some((w) => w.id === authData.user.id))
    .map((entry) => ({ month: entry.month, label: formatMonthLabel(entry.month) }));

  return (
    <ProfileView
      profile={profile}
      matches={matches}
      ratingHistory={ratingHistory}
      rankingSnapshot={{
        monthKey: currentMonth,
        monthLabel: formatMonthLabel(currentMonth),
        allTimeStanding,
        monthlyStanding,
        championMonths,
      }}
    />
  );
}
