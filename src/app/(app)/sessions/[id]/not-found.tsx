import Link from "next/link";
import { CalendarX2 } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";

export default function SessionNotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md items-center px-4 py-12">
      <div className="flex w-full flex-col items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-8 text-center shadow-sm">
        <CalendarX2 className="h-10 w-10 text-slate-400 dark:text-slate-500" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Session not found
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          The link may be wrong, or the session was deleted.
        </p>
        <Button asChild variant="volt" className="mt-6 h-11">
          <Link href="/sessions">See all sessions</Link>
        </Button>
      </div>
    </div>
  );
}
