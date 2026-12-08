"use client";
// 헤더의 🔔 "소식" — 공지와 사랑방을 한곳에.
//
// 둘 다 "새 게 있을 때만 중요한" 것이라 홈 본문에 상주할 이유가 없다. 헤더 아이콘 하나에 모으고
// 새 게 있으면 점을 찍는다. 아이콘을 둘로 나누면 운영진 헤더(경기 등록까지)가 320px 에서 넘친다.
//
// 다만 공지는 놓치면 안 되는 거라 아이콘 점만으론 부족하다 — 읽기 전까지는 홈에 한 줄(NoticeNudge)
// 을 띄우고, 누르면 이 시트가 열린다. 시트를 열면 공지를 읽은 것으로 친다.
//
// 읽음 기록은 예전 홈 공지 줄·사랑방 줄과 같은 키("notice", "lounge")를 쓴다 — 이미 본 사람에게
// 배포하자마자 점이 다시 켜지지 않게.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell, ChevronRight, MapPin, MessageSquareHeart, Pencil, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../ui/drawer";
import { koreanDate } from "../../lib/format-date";
import { useUnseen } from "./useUnseen";

export interface HomeNotice {
  date: string;
  title: string;
  content: string;
  important: boolean;
  location: string;
}

const OPEN_EVENT = "ud:open-news";
export const noticeStamp = (n: HomeNotice) => `${n.date}|${n.title}|${n.content}`;

export function HeaderNews({
  notice,
  loungeStamp,
  isAdmin,
  onEditNotice,
}: {
  notice: HomeNotice | null;
  /** 사랑방 새 글 표시의 근거. 빈 문자열이면 점을 찍지 않는다. */
  loungeStamp: string;
  isAdmin: boolean;
  onEditNotice: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [noticeUnseen, markNoticeSeen] = useUnseen("notice", notice ? noticeStamp(notice) : "");
  const [loungeUnseen, markLoungeSeen] = useUnseen("lounge", loungeStamp);

  // 공지 알림을 누르고 들어오면(/?news=1) 바로 연다. 주소에서는 지워 둔다 — 새로고침·뒤로가기에 또 열리지 않게.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("news") !== "1") return;
    url.searchParams.delete("news");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    // 첫 화면이 그려진 뒤에 연다 — 시트가 아래에서 올라오는 게 보여야 "공지 보러 왔다"가 자연스럽다.
    const t = setTimeout(() => setOpen(true), 0);
    return () => clearTimeout(t);
  }, []);

  // 홈의 "새 공지" 한 줄이 이 시트를 연다.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // 시트를 열면 공지를 읽은 것으로 친다(펼쳐 둔 채로 보여 준다).
  useEffect(() => {
    if (open && noticeUnseen) markNoticeSeen();
  }, [open, noticeUnseen, markNoticeSeen]);

  const dot = noticeUnseen || loungeUnseen;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={dot ? "소식 — 새 소식 있음" : "소식"}
        className="press-icon touch-target relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-white/80"
      >
        <Bell width={16} height={16} strokeWidth={2} />
        {dot && (
          <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-[#FF5F7E] ring-2 ring-white dark:ring-background" />
        )}
      </button>

      <Drawer open={open} onOpenChange={setOpen} repositionInputs={false}>
        <DrawerContent className="max-h-[88dvh] bg-white dark:bg-[#161618]">
          <DrawerHeader className="pb-0">
            <DrawerTitle className="text-[15px] font-bold text-gray-900 dark:text-white">소식</DrawerTitle>
          </DrawerHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">
            {/* 공지 */}
            <section aria-label="공지" className="border-b border-gray-100 pb-4 dark:border-white/[0.06]">
              <div className="flex items-center gap-2">
                <span className="app-section-label text-[11px]">공지</span>
                {notice && (
                  <span className="text-[11px] font-bold text-gray-400 dark:text-white/50">
                    {koreanDate(notice.date)}
                  </span>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onEditNotice();
                    }}
                    className="ml-auto flex min-h-9 items-center gap-1 rounded-lg px-2 text-[12px] font-black text-[var(--ud-primary)] active:bg-[var(--ud-primary)]/10"
                  >
                    <Pencil width={14} height={14} strokeWidth={2.2} />
                    {notice ? "편집" : "공지 쓰기"}
                  </button>
                )}
              </div>
              {notice ? (
                <>
                  <p className="mt-2 text-[15px] font-black leading-snug text-gray-900 dark:text-white">
                    {notice.title || "공지"}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-[12px] font-semibold leading-[1.7] text-gray-600 dark:text-white/65">
                    {notice.content}
                  </p>
                  {/* 장소가 적힌 공지엔 지도가 따라온다(예전 홈 공지와 같은 임베드). */}
                  {notice.location && (
                    <div className="mt-3 overflow-hidden rounded-2xl border border-gray-200 dark:border-white/10">
                      <iframe
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(notice.location)}&output=embed&hl=ko&z=15`}
                        title={`${notice.location} 지도`}
                        className="h-40 w-full border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                      <div className="flex items-center gap-2 bg-white px-3 py-2.5 dark:bg-[#141416]">
                        <MapPin width={16} height={16} strokeWidth={2} className="shrink-0 text-[var(--ud-primary)]" />
                        <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-gray-700 dark:text-gray-300">
                          {notice.location}
                        </span>
                        <a
                          href={`https://map.kakao.com/link/search/${encodeURIComponent(notice.location)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 whitespace-nowrap rounded-lg bg-gray-100 px-2.5 py-1 text-[11px] font-black text-gray-500 dark:bg-white/10 dark:text-gray-400"
                        >
                          길찾기
                        </a>
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <p className="mt-2 text-[12px] font-bold text-gray-400 dark:text-white/50">지금 걸린 공지가 없어요.</p>
              )}
            </section>

            {/* 사랑방 */}
            <Link
              href="/lounge"
              onClick={() => {
                markLoungeSeen();
                setOpen(false);
              }}
              className="flex items-center gap-2 py-4 active:opacity-70"
            >
              <MessageSquareHeart width={18} height={18} strokeWidth={2} className="shrink-0 text-[var(--ud-primary)]" />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="whitespace-nowrap text-[13px] font-black text-gray-900 dark:text-white">언더덕 사랑방</span>
                  {loungeUnseen && (
                    <span className="rounded-full bg-[#FF5F7E] px-1.5 py-0.5 text-[10px] font-black leading-none text-white">
                      새 글
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block truncate text-[11px] font-bold text-gray-400 dark:text-white/50">
                  하고 싶은 말 남기기 · 이름은 공개되지 않아요
                </span>
              </span>
              <ChevronRight width={16} height={16} strokeWidth={2} className="shrink-0 text-gray-400 dark:text-white/40" />
            </Link>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

/**
 * 읽지 않은 공지가 있을 때만 홈 맨 위에 뜨는 한 줄. 누르면 헤더의 소식 시트가 열린다.
 * 읽으면(시트를 열면) 사라지고 헤더 아이콘으로만 남는다. ✕ 는 안 읽고 숨기기.
 */
export function NoticeNudge({ notice }: { notice: HomeNotice | null }) {
  const [unseen, markSeen] = useUnseen("notice", notice ? noticeStamp(notice) : "");
  if (!notice || !unseen) return null;
  return (
    <div className="mx-4 mt-3 flex items-center gap-1 rounded-2xl bg-[var(--ud-primary)]/10 pl-3 pr-1 dark:bg-[var(--ud-primary)]/12">
      <button
        type="button"
        onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left active:opacity-70"
      >
        <Bell width={15} height={15} strokeWidth={2.2} className="shrink-0 text-[var(--ud-primary-strong)] dark:text-[var(--ud-primary)]" />
        <span className="shrink-0 text-[12px] font-black text-[var(--ud-primary-strong)] dark:text-[var(--ud-primary)]">새 공지</span>
        <span className="min-w-0 truncate text-[12px] font-bold text-gray-700 dark:text-white/80">{notice.title}</span>
        <ChevronRight width={15} height={15} strokeWidth={2} className="ml-auto shrink-0 text-gray-400 dark:text-white/40" />
      </button>
      <button
        type="button"
        onClick={markSeen}
        aria-label="새 공지 알림 닫기"
        className="flex h-11 w-9 shrink-0 items-center justify-center text-gray-400 active:opacity-60 dark:text-white/40"
      >
        <X width={14} height={14} strokeWidth={2.2} />
      </button>
    </div>
  );
}
