import { inboxRoute } from "@/lib/app-routes";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ after: (fn: () => unknown) => fn() }));

const sendNotification = vi.fn();
vi.mock("web-push", () => ({ default: { sendNotification: (...a: unknown[]) => sendNotification(...a) } }));

const rpc = vi.fn();
/** The recipients' profiles (language choice); none = not chosen (default language). */
let profiles: { user_id: string; locale: string | null; address_as: string | null }[] = [];
const from = () => ({ select: () => ({ in: async () => ({ data: profiles, error: null }) }) });
vi.mock("@/server/admin/supabase-admin", () => ({ createAdminClient: () => ({ rpc, from }) }));

const { sendWaitingPush } = await import("./push-send");

const device = (n: number) => ({ endpoint: `https://push.example/${n}`, p256dh: "k", auth: "a" });
const row = (id: number, devices: ReturnType<typeof device>[], extra: object = {}) => ({
  queue_id: id,
  user_id: "u1",
  kind: "booking_request",
  skip: false,
  starts_at: "2026-12-17T08:00:00Z",
  notice_kind: null,
  actor_name: null,
  opened: null,
  removed: null,
  badge: 2,
  devices,
  ...extra,
});

function queue(rows: object[]) {
  rpc.mockImplementation(async (fn: string) => {
    if (fn === "push_take") {
      const out = rows.splice(0);
      return { data: out, error: null };
    }
    return { data: null, error: null };
  });
}
const doneCall = () => rpc.mock.calls.find((c) => c[0] === "push_done")?.[1];

describe("sendWaitingPush", () => {
  beforeEach(() => {
    rpc.mockReset();
    sendNotification.mockReset();
    profiles = [];
    process.env.VAPID_PUBLIC_KEY = "pub";
    process.env.VAPID_PRIVATE_KEY = "priv";
  });

  it("sends one notification per device with the payload, and reports it sent", async () => {
    queue([row(1, [device(1), device(2)])]);
    sendNotification.mockResolvedValue({});
    await sendWaitingPush();
    expect(sendNotification).toHaveBeenCalledTimes(2);
    const payload = JSON.parse(sendNotification.mock.calls[0][1]);
    expect(payload).toMatchObject({ title: "New booking request", badge: 2, url: inboxRoute("bookings") });
    expect(doneCall()).toEqual({ p_sent: [1], p_failed: [], p_dead_endpoints: [] });
  });

  it("a gone device is removed; with every device gone the row is done", async () => {
    queue([row(2, [device(3)])]);
    sendNotification.mockRejectedValue({ statusCode: 410 });
    await sendWaitingPush();
    expect(doneCall()).toEqual({ p_sent: [2], p_failed: [], p_dead_endpoints: ["https://push.example/3"] });
  });

  it("a temporary failure waits for the next try", async () => {
    queue([row(3, [device(4)])]);
    sendNotification.mockRejectedValue({ statusCode: 500 });
    await sendWaitingPush();
    expect(doneCall()).toEqual({ p_sent: [], p_failed: [3], p_dead_endpoints: [] });
  });

  it("skipped rows are done without sending", async () => {
    queue([row(4, [device(5)], { skip: true })]);
    await sendWaitingPush();
    expect(sendNotification).not.toHaveBeenCalled();
    expect(doneCall()).toEqual({ p_sent: [4], p_failed: [], p_dead_endpoints: [] });
  });

  it("does nothing without the push keys", async () => {
    delete process.env.VAPID_PRIVATE_KEY;
    queue([row(5, [device(6)])]);
    await sendWaitingPush();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("writes the notification in the recipient's language (profiles.locale)", async () => {
    profiles = [{ user_id: "u1", locale: "he", address_as: null }];
    queue([row(5, [device(1)])]);
    sendNotification.mockResolvedValue({});
    await sendWaitingPush();
    const { he } = await import("@/lib/i18n/messages/notices");
    expect(JSON.parse(sendNotification.mock.calls[0][1]).title).toBe(he.lineBookingRequest);
  });
});
