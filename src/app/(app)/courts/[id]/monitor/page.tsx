import { redirect } from "next/navigation";
import { getCurrentUser } from "@/features/auth/api/authActions";
import { StaffCourtMonitor } from "@/features/courts/components/StaffCourtMonitor";
import { getCourts } from "@/features/courts/api/courtActions";
import { getAllEmployees } from "@/features/admin/api/adminActions";
import { getSessions } from "@/features/sessions/api/sessionActions";
import { applySessionCourtNames, parseSessionMetadata } from "@/lib/utils";

export default async function CourtMonitorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const authData = await getCurrentUser();

  // Restrict referee / umpire scoring controls to admins / staff
  if (!authData || authData.profile?.role !== "admin") {
    redirect("/");
  }

  const { id } = await params;
  const [arenaCourts, employees, sessions] = await Promise.all([
    getCourts(),
    getAllEmployees(),
    getSessions(),
  ]);

  // Only the live session: an old or future one must never receive games.
  const activeSession = sessions.find((s) => s.status === "active");
  const meta = parseSessionMetadata(activeSession?.description);

  const courts = applySessionCourtNames(arenaCourts, meta.courtNames);
  const court =
    courts.find((c) => c.id === id) ||
    courts.find((c) => c.name.toLowerCase().includes(id.toLowerCase())) ||
    null;

  return (
    <StaffCourtMonitor
      courtId={id}
      courtName={court ? court.name.replace(/\s*\(Rented Court\)/i, "") : `Court ${id}`}
      court={court}
      employees={employees}
      sessionId={activeSession?.id}
      targetPoints={meta.targetPoints}
      winByTwo={meta.winByTwo}
      trackScores={meta.trackScores}
    />
  );
}
