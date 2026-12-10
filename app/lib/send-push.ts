import webpush from "web-push";
import { getAllPushSubscriptions, removePushSubscription } from "./sheets-write";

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

/**
 * 정해진 구독들에게만 보낸다. 실패한 구독은 로그를 남기고,
 * 푸시 서버가 "없는 구독"(404·410)이라고 답한 것은 지운다 — 앱을 다시 깔거나 권한을
 * 다시 켜면 주소가 바뀌고 옛 주소만 남는데, 안 지우면 매번 발송 대상에 끼어 있다.
 */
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
  const gone: string[] = [];
  results.forEach((r, i) => {
    if (r.status !== "rejected") return;
    console.error(`[push] sub[${i}] 실패:`, r.reason);
    const code = (r.reason as { statusCode?: number } | null)?.statusCode;
    if (code === 404 || code === 410) gone.push(subs[i].endpoint);
  });
  if (gone.length > 0) {
    const removed = await Promise.allSettled(gone.map((endpoint) => removePushSubscription(endpoint)));
    console.log(`[push] 없는 구독 ${removed.filter((r) => r.status === "fulfilled").length}/${gone.length}개 정리`);
  }
}

export async function sendPushToAll(payload: PushPayload): Promise<void> {
  const subs = await getAllPushSubscriptions();
  console.log(`[push] 구독자 수: ${subs.length}`);
  await sendPushTo(subs, payload);
}
