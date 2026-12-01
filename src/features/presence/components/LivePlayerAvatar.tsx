"use client";

import { PlayerAvatar } from "@/components/ui/PlayerAvatar";
import { useUserPresenceStatus } from "@/features/presence/hooks/useOnlinePresence";

/**
 * Leaf wrapper around PlayerAvatar that subscribes only to a single player's
 * presence status primitive, avoiding parent re-renders in large session views.
 */
export function LivePlayerAvatar({
  playerId,
  name,
  avatarUrl,
  size = "sm",
  className = "",
}: {
  playerId?: string | null;
  name: string;
  avatarUrl?: string | null;
  size?: "xs" | "sm" | "md";
  className?: string;
}) {
  const presenceStatus = useUserPresenceStatus(playerId);

  return (
    <PlayerAvatar
      name={name}
      avatarUrl={avatarUrl}
      size={size}
      className={className}
      presenceStatus={presenceStatus}
    />
  );
}
