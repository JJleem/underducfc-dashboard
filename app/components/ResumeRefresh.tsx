"use client";
// 앱을 백그라운드에 뒀다가 다시 띄우면 최신 데이터로 바꾼다.
//
// iOS 는 떠날 때 화면을 그대로 되살린다. 이게 없으면 몇 시간 전 투표 현황이
// 당겨서 새로고침할 때까지 남아 있다. router.refresh() 는 화면(스크롤·입력 중인 글)을
// 그대로 둔 채 서버 데이터만 다시 받아 바꾼다 — 로딩 화면이 뜨지 않는다.
//
// 잠깐 다른 앱을 보고 온 정도(1분 미만)는 건드리지 않는다. 매번 새로 받으면
// 카톡 한 번 보고 올 때마다 서버를 부른다.

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const AWAY_MS = 60_000;

export default function ResumeRefresh() {
  const router = useRouter();

  useEffect(() => {
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt !== null && Date.now() - hiddenAt >= AWAY_MS) router.refresh();
      hiddenAt = null;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);

  return null;
}
