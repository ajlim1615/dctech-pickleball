import { describe, expect, it } from "vitest";
import { callupNotificationOptions } from "@/features/queue/components/QueueCallupAlert";

describe("callupNotificationOptions", () => {
  it("re-alerts even when an earlier call-up notification is still in the tray", () => {
    expect(callupNotificationOptions("Court 2")).toEqual({
      body: "Head to Court 2 now.",
      tag: "pickleball-callup",
      renotify: true,
    });
  });
});
