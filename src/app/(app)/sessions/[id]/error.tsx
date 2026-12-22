"use client";

import { useEffect } from "react";
import { WifiOff } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";

export default function SessionError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md items-center px-4 py-12">
      <div className="flex w-full flex-col items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-8 text-center shadow-sm">
        <WifiOff className="h-10 w-10 text-slate-400 dark:text-slate-500" aria-hidden />
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Couldn&apos;t load this session
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Check your connection, then try again.
        </p>
        <Button variant="volt" className="mt-6 h-11" onClick={() => retry()}>
          Try again
        </Button>
      </div>
    </div>
  );
}
