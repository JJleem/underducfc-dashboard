import webpush from "web-push";
import { getAllPushSubscriptions } from "./sheets-write";

export interface PushTarget {
  endpoint: string;
  p256dh: string | null;
  auth: string | null;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
}

/** 정해진 구독들에게만 보낸다. 실패한 구독은 로그만 남긴다. */
export async function sendPushTo(subs: PushTarget[], payload: PushPayload): Promise<void> {
  if (subs.length === 0) return;
  webpush.setVapidDetails(
    `mailto:${process.env.VAPID_EMAIL}`,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  const results = await Promise.allSettled(
    subs.map((sub) =>
      webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh || "", auth: sub.auth || "" } },
        JSON.stringify(payload)
      )
    )
  );
  results.forEach((r, i) => {
    if (r.status === "rejected") console.error(`[push] sub[${i}] 실패:`, r.reason);
  });
}

export async function sendPushToAll(payload: PushPayload): Promise<void> {
  const subs = await getAllPushSubscriptions();
  console.log(`[push] 구독자 수: ${subs.length}`);
  await sendPushTo(subs, payload);
}
