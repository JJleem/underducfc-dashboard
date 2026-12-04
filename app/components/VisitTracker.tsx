"use client";
// 방문 기록. 앱을 띄울 때·화면을 옮길 때·백그라운드에서 돌아올 때 한 줄씩 남긴다.
// 화면에는 아무것도 없다 — 운영자가 DB(visit_log)에서 직접 본다.
//
// 사랑방(/lounge…)은 남기지 않는다. 들어간 시각과 글 작성 시각을 맞춰 보면
// 익명 글쓴이가 드러날 수 있다.
//
// sendBeacon 은 페이지를 떠나는 중에도 보내지고 응답을 기다리지 않는다 — 화면 속도에 영향이 없다.

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

type Kind = "open" | "view" | "resume";

/** 백그라운드에 이만큼 있다 와야 "돌아옴"으로 센다. 카톡 한 번 보고 온 건 안 센다. */
const AWAY_MS = 60_000;

function send(kind: Kind, path: string) {
  if (path.startsWith("/lounge")) return;
  try {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true;
    const push = "Notification" in window ? Notification.permission : "unsupported";
    const body = JSON.stringify({ kind, path, standalone, push });
    if (!navigator.sendBeacon?.("/api/visit", new Blob([body], { type: "application/json" }))) {
      void fetch("/api/visit", { method: "POST", body, keepalive: true, headers: { "Content-Type": "application/json" } });
    }
  } catch {
    /* 기록은 버려도 된다 */
  }
}

export default function VisitTracker() {
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  const opened = useRef(false);

  useEffect(() => {
    pathRef.current = pathname;
    send(opened.current ? "view" : "open", pathname);
    opened.current = true;
  }, [pathname]);

  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS) send("resume", pathRef.current);
      hiddenAt = null;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  return null;
}
