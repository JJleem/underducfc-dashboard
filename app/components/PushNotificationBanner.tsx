"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { Bell, X } from "lucide-react";

const STORAGE_KEY = "push_banner_dismissed";
// 이 폰의 구독을 "누구 것"으로 등록했는지. 값 = `${endpoint}|${이름}` — 계정이 바뀌면 다시 보낸다.
const OWNER_KEY = "push_owner_linked";

/**
 * 이미 알림을 허용한 폰이면 구독을 지금 로그인한 사람 것으로 다시 등록한다.
 * 참석자에게만 가는 알림(라인업)은 구독의 주인을 알아야 한다. 예전 구독엔 주인 기록이 없어서,
 * 따로 다시 허용받지 않고 앱을 열 때 조용히 채운다. 폰·계정마다 한 번.
 *
 * 허용은 돼 있는데 구독이 없는 폰(앱을 다시 깔았거나 iOS가 구독을 버린 경우)은 조용히
 * 다시 구독한다. 아이폰은 터치 없이 구독하는 걸 막을 수 있어서, 실패하면 true 를 돌려
 * "다시 켜기" 배너를 띄운다. 이걸 안 하면 권한이 granted 라 배너도 안 떠서 영영 못 받는다.
 */
function useLinkPushOwner(): boolean {
  const name = useSession().data?.user?.name ?? "";
  const [needsResubscribe, setNeedsResubscribe] = React.useState(false);
  React.useEffect(() => {
    if (!name) return;
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    if (Notification.permission !== "granted") return;
    let cancelled = false;
    (async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          try {
            sub = await subscribePush(reg);
          } catch {
            // "나중에"를 누른 세션에는 다시 묻지 않는다(처음 묻는 배너와 같은 규칙).
            if (!cancelled && !sessionStorage.getItem(STORAGE_KEY)) setNeedsResubscribe(true);
            return;
          }
        }
        if (cancelled) return;
        const stamp = `${sub.endpoint}|${name}`;
        if (localStorage.getItem(OWNER_KEY) === stamp) return;
        const res = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub.toJSON()),
        });
        if (res.ok) localStorage.setItem(OWNER_KEY, stamp);
      } catch {
        /* 다음에 앱을 열 때 다시 시도한다. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [name]);
  return needsResubscribe;
}

function subscribePush(reg: ServiceWorkerRegistration): Promise<PushSubscription> {
  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
  });
}

/** 지금 이 브라우저에 알림을 물어봐야 하는가. 브라우저 API만 보는 순수 판정. */
function shouldAsk(): boolean {
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return false;
    if (sessionStorage.getItem(STORAGE_KEY)) return false;   // 이번 세션에 이미 닫음
    return Notification.permission === "default";            // granted·denied 면 물을 게 없다
  } catch {
    return false;
  }
}

export default function PushNotificationBanner() {
  const resubscribe = useLinkPushOwner();
  // effect 안에서 setState 하면 마운트마다 렌더가 한 번 더 돈다. 이건 "지금 브라우저가
  // 어떤 상태인가"를 읽는 일이라 외부 저장소를 읽는 것과 같다 — useUnseen 과 같은 방식.
  // 서버 스냅샷은 false 라 SSR 에서는 배너가 아예 없고, 하이드레이션 후에 판정된다.
  const ask = React.useSyncExternalStore(
    () => () => {},   // 구독할 이벤트가 없다. 마운트 시 한 번 읽으면 된다.
    shouldAsk,
    () => false,
  );
  const [dismissed, setDismissed] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  // 래핑은 전체화면 스토리라 배너가 건너뛰기·닫기 버튼을 덮는다(하단 탭도 거기선 숨긴다).
  const onWrapped = usePathname().startsWith("/wrapped");
  const show = (ask || resubscribe) && !dismissed && !onWrapped;
  const setShow = (v: boolean) => setDismissed(!v);

  const handleAllow = async () => {
    setLoading(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setShow(false);
        return;
      }

      const reg = await navigator.serviceWorker.ready;
      const sub = await subscribePush(reg);

      await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });

      setShow(false);
    } catch (e) {
      console.error("Push 구독 실패", e);
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      /* 사파리 프라이빗 모드 등. 저장이 막혀도 이번 화면에서는 닫힌다. */
    }
    setShow(false);
  };

  if (!show) return null;

  return (
    <div className="fixed top-[calc(1rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-sm z-[60] animate-rise">
      <div className="bg-white dark:bg-[#1c1c1e] border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[var(--ud-primary)]/15 flex items-center justify-center shrink-0 mt-0.5">
          <Bell className="w-5 h-5 text-[var(--ud-primary)]" strokeWidth={2.2} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-black text-gray-900 dark:text-white">
            {resubscribe ? "알림이 꺼져 있어요" : "경기 알림 받기"}
          </p>
          <p className="text-[12px] text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
            {resubscribe
              ? "이 폰의 알림 연결이 끊겼어요. 다시 켜면 투표·라인업 알림을 받아요."
              : "새 경기 일정·결과가 등록되면 알려드릴게요."}
          </p>
          <div className="flex gap-2 mt-3">
            <button
              onClick={handleDismiss}
              className="flex-1 min-h-10 whitespace-nowrap rounded-xl bg-gray-100 dark:bg-white/10 text-[13px] font-black text-gray-500 dark:text-gray-400"
            >
              나중에
            </button>
            <button
              onClick={handleAllow}
              disabled={loading}
              className="flex-1 min-h-10 whitespace-nowrap rounded-xl bg-[var(--ud-primary)] text-[13px] font-black text-white dark:text-black disabled:opacity-50"
            >
              {loading ? "처리 중…" : resubscribe ? "다시 켜기" : "알림 허용"}
            </button>
          </div>
        </div>
        <button
          onClick={handleDismiss}
          aria-label="닫기"
          className="-m-2 flex h-9 w-9 shrink-0 items-center justify-center text-gray-500 dark:text-white/55"
        >
          <X className="w-5 h-5" strokeWidth={2.2} />
        </button>
      </div>
    </div>
  );
}

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const arr = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) arr[i] = rawData.charCodeAt(i);
  return arr.buffer;
}
