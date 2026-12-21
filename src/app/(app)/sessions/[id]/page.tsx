import { notFound } from "next/navigation";
import {
  getSessionById,
  getSessionMatches,
} from "@/features/sessions/api/sessionActions";
import { computeSessionLeaderboard } from "@/features/sessions/utils/sessionLeaderboard";
import { getCurrentUser } from "@/features/auth/api/authActions";
import { getCourts } from "@/features/courts/api/courtActions";
import { getMyQueueLimits, getQueueForSession } from "@/features/queue/api/queueActions";
import { getAllEmployees } from "@/features/admin/api/adminActions";
import { pastGamesFromMatches, type MatchRowForHistory } from "@/features/queue/api/matchmakingData";
import { SessionDetailView } from "@/features/sessions/components/SessionDetailView";
import { getSessionRsvps } from "@/features/sessions/api/rsvpActions";
import { getSessionPaidPlayerIds } from "@/features/sessions/api/paymentActions";
import { getAverageGameMinutes, getSessionFeed } from "@/features/activity/api/activityActions";
import { getVenues } from "@/features/venues/api/venueActions";

export default async function SessionDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ start?: string | string[] }>;
}) {
  const { id } = await params;
  // The admin dashboard's Start sends ?start=1 to open "Who's here?" right away.
  const openStart = (await searchParams).start === "1";
  const [sessionData, authData, courts, matches, queue, employees, rsvps, initialEvents, avgGameMinutes, queueLimits, venues, initialPaidPlayerIds] = await Promise.all([
    getSessionById(id),
    getCurrentUser(),
    getCourts(),
    getSessionMatches(id),
    getQueueForSession(id),
    getAllEmployees(),
    getSessionRsvps(id),
    getSessionFeed(id, 500),
    getAverageGameMinutes(id),
    getMyQueueLimits(id),
    getVenues(),
    getSessionPaidPlayerIds(id),
  ]);

  if (!sessionData) notFound();

  const leaderboard = computeSessionLeaderboard(
    matches,
    (sessionData.checkins || []) as any
  );

  return (
    <SessionDetailView
      session={sessionData}
      userRole={authData?.profile?.role || "player"}
      userEmail={authData?.user?.email || authData?.profile?.email || ""}
      currentUserId={authData?.user?.id}
      courts={courts}
      initialLeaderboard={leaderboard}
      initialMatches={matches}
      initialQueue={queue}
      history={pastGamesFromMatches(matches as unknown as MatchRowForHistory[])}
      employees={employees}
      rsvps={rsvps}
      initialEvents={initialEvents}
      avgGameMinutes={avgGameMinutes}
      queueLimits={queueLimits}
      venues={venues}
      initialPaidPlayerIds={initialPaidPlayerIds}
      openStart={openStart}
    />
  );
}
