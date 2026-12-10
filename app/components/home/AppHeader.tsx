"use client";
// 새 홈의 상단 바.
//
// 기존 홈의 헤더는 DashboardClient(3,400줄) 안에 그 컴포넌트의 상태와 엉켜 있다.
// 되돌릴 수 있어야 하는 게 이번 작업의 조건이라 그쪽은 건드리지 않고 같은 모양을
// 여기 따로 세웠다. 두 홈 중 하나가 정리되면 한쪽을 지우면 된다.

import Link from "next/link";
import type { CSSProperties } from "react";
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { signIn, signOut, useSession } from "next-auth/react";
import { CalendarPlus, ChevronDown, Images, LogIn, LogOut, Moon, Pencil, Sun, User } from "lucide-react";
import dynamic from "next/dynamic";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import NoticeEditor, { type NoticeMatch } from "./NoticeEditor";
import { HeaderNews, type HomeNotice } from "./HeaderNews";
import { MATCHDAY_GALLERY_SEEN_KEY } from "../../lib/matchday-gallery";
import { openingCountdown, seasonAccent, seasonLabel } from "../../lib/seasons";

// 경기 편집기는 운영진이 눌렀을 때만 필요하다(달력 포함).
const MatchEditor = dynamic(() => import("./MatchEditor"), { ssr: false });

/**
 * 로고 옆 시즌 표기. "25-26" 에서 **뒷자리만** 그 시즌 대표색으로 칠한다
 * (26-27 이면 27 이 로즈). 시즌이 바뀐 걸 색으로 먼저 알아챈다.
 *
 * 테마별 색은 CSS 변수로 넘긴다 — useTheme 로 고르면 서버 렌더에서 값이 없어
 * 하이드레이션이 어긋난다. [[globals.css]] 의 .season-scope 참고.
 */
function SeasonMark({ id }: { id: string }) {
  const accent = seasonAccent(id);
  // "25-26" → 앞 "25", 뒤 "26". 형식이 달라지면 통째로 한 색으로 칠한다.
  const [head, tail] = seasonLabel(id).split("-");
  return (
    <span
      className="season-scope ml-0.5 text-[11px] font-black tabular-nums tracking-tight text-gray-400 dark:text-white/50"
      style={{ "--season-light": accent.light, "--season-dark": accent.dark } as CSSProperties}
    >
      {tail ? (
        <>
          {head}-<span className="season-accent">{tail}</span>
        </>
      ) : (
        <span className="season-accent">{head}</span>
      )}
    </span>
  );
}

/**
 * 다음 시즌 개막 카운트다운. 개막 한 달 전부터 전날까지만 뜬다(openingCountdown).
 * 색은 **다음 시즌** 대표색 — 곧 바뀔 색을 미리 보여 준다. 헤더 폭 때문에 글자는 "D-9" 뿐이고 시즌 표기 위에 뜬다.
 */
function OpeningCountdown() {
  const next = openingCountdown();
  if (!next) return null;
  const accent = seasonAccent(next.seasonId);
  return (
    <span
      className="season-scope absolute -right-1 -top-3 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-black normal-case leading-none tabular-nums text-white shadow-sm"
      style={
        {
          "--season-light": accent.light,
          "--season-dark": accent.dark,
          background: "var(--season)",
        } as CSSProperties
      }
      aria-label={`${next.label} 시즌 개막까지 ${next.days}일`}
      title={`${next.label} 시즌 개막까지 ${next.days}일`}
      // 자정 전후로 서버·브라우저 날짜가 하루 어긋날 수 있다. 한 글자 차이라 경고만 끈다.
      suppressHydrationWarning
    >
      {/* 360px 폰에서 헤더에 남는 폭이 0 이라, 갤러리 NEW 뱃지처럼 시즌 표기 위에 띄운다
          (레이아웃 폭을 안 먹는다). 어느 시즌 개막인지는 뱃지 색과 aria-label 이 말한다. */}
      D-{next.days}
    </span>
  );
}

export default function AppHeader({
  seasonId,
  newMatchRoster,
  noticeMatch,
  notice,
  loungeStamp,
}: {
  /** 로고 옆에 찍을 시즌. 오늘이 속한 시즌. */
  seasonId: string;
  /** 운영진이면 경기 등록용 선수 명단. 있으면 계정 메뉴에 "운영진" 묶음이 생긴다. */
  newMatchRoster?: string[];
  /** 운영진이면 공지에서 같이 고칠 다음 경기. */
  noticeMatch: NoticeMatch | null;
  notice: HomeNotice | null;
  loungeStamp: string;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [newMatchOpen, setNewMatchOpen] = useState(false);
  const [noticeEditOpen, setNoticeEditOpen] = useState(false);
  const isAdmin = !!newMatchRoster;
  const [showGalleryNew, setShowGalleryNew] = useState(false);
  const user = session?.user;
  const name = user?.name?.trim() || "";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setShowGalleryNew(localStorage.getItem(MATCHDAY_GALLERY_SEEN_KEY) !== "1");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <header className="sticky top-0 z-50 flex items-center justify-between gap-1 border-b border-gray-200/70 bg-white px-4 safe-header-py-35 dark:border-white/[0.06] dark:bg-background">
      <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[15px] min-[360px]:gap-1.5 font-extrabold uppercase tracking-tight text-gray-900 dark:text-white">
        <span className="h-1.5 w-1.5 rounded-full bg-[var(--ud-primary)]" />
        UNDERDUCK
        <span className="relative">
          <SeasonMark id={seasonId} />
          <OpeningCountdown />
        </span>
      </span>

      {/* 320px 에서도 소식·갤러리·계정 셋이 다 들어가야 한다. 좁으면 이름·화살표부터 접는다.
          이름은 420 부터 낸다(메뉴 안에도 있다). 운영진의 경기 등록은 계정 메뉴로 옮겨 헤더 폭을 안 먹는다. */}
      <div className="flex shrink-0 items-center gap-1 min-[360px]:gap-1.5">
        <HeaderNews
          notice={notice}
          loungeStamp={loungeStamp}
          isAdmin={isAdmin}
          onEditNotice={() => setNoticeEditOpen(true)}
        />

        <Link
          href="/matchday-gallery"
          prefetch={false}
          aria-label="매치데이 아카이브"
          onClick={() => {
            localStorage.setItem(MATCHDAY_GALLERY_SEEN_KEY, "1");
            setShowGalleryNew(false);
          }}
          className="press-icon touch-target relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--ud-primary)]/10 text-[var(--ud-primary)] dark:bg-[var(--ud-primary)]/10 dark:text-[var(--ud-primary)]"
        >
          <Images width={16} height={16} strokeWidth={2} />
          {showGalleryNew && (
            <span className="absolute -right-2 -top-2 whitespace-nowrap rounded-full bg-[#FF5F7E] px-1.5 py-0.5 text-[11px] font-black leading-none text-white shadow-sm">
              NEW
            </span>
          )}
        </Link>

        {user ? (
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={`${name || "회원"} 계정 메뉴`}
                className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full pl-1 pr-1 outline-none transition min-[360px]:pr-2 ${
                  menuOpen
                    ? "bg-gray-200 ring-2 ring-[var(--ud-primary)]/20 dark:bg-white/15"
                    : "bg-gray-100 dark:bg-white/10"
                }`}
              >
                {user.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.image} alt="" decoding="async" className="h-6 w-6 shrink-0 rounded-full object-cover" />
                ) : (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--ud-primary)] text-[11px] font-bold text-white">
                    {name.slice(0, 1) || "U"}
                  </span>
                )}
                <span className="hidden max-w-16 truncate text-xs font-semibold text-gray-700 min-[420px]:inline dark:text-gray-200">
                  {name || "회원"}
                </span>
                <ChevronDown
                  width={12}
                  height={12}
                  strokeWidth={2}
                  className={`hidden shrink-0 text-gray-400 transition-transform duration-200 ease-out min-[360px]:block ${menuOpen ? "rotate-180" : ""}`}
                />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              className="w-44 rounded-2xl border-gray-200/80 bg-white/95 p-1.5 backdrop-blur-xl dark:border-white/10 dark:bg-[#17171a]/95"
            >
              <DropdownMenuLabel className="px-2.5 py-2 font-normal">
                <p className="text-[11px] font-bold text-gray-400">로그인 계정</p>
                <p className="mt-0.5 truncate text-xs font-extrabold text-gray-800 dark:text-gray-100">
                  {name || "회원"}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="bg-gray-100 dark:bg-white/[0.07]" />
              <DropdownMenuItem
                asChild
                className="rounded-xl px-2.5 py-2 text-xs font-bold text-gray-700 dark:text-gray-200"
              >
                <Link href={`/players/${encodeURIComponent(name)}`}>
                  <User width={16} height={16} strokeWidth={2} className="!text-[var(--ud-primary)]" />
                  마이페이지
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                className="rounded-xl px-2.5 py-2 text-xs font-bold text-gray-700 dark:text-gray-200"
              >
                <Moon width={16} height={16} strokeWidth={2} className="!text-[var(--ud-primary)] dark:hidden" />
                <Sun width={16} height={16} strokeWidth={2} className="hidden !text-[var(--ud-primary)] dark:block" />
                <span className="dark:hidden">다크 모드</span>
                <span className="hidden dark:inline">라이트 모드</span>
              </DropdownMenuItem>
              {isAdmin && (
                <>
                  <DropdownMenuSeparator className="bg-gray-100 dark:bg-white/[0.07]" />
                  <DropdownMenuLabel className="px-2.5 pb-1 pt-1.5 text-[11px] font-bold text-gray-400">
                    운영진
                  </DropdownMenuLabel>
                  {/* 메뉴가 닫히는 것과 시트가 열리는 게 겹치면 시트가 바로 닫힌다 — 한 박자 뒤에 연다. */}
                  <DropdownMenuItem
                    onSelect={() => setTimeout(() => setNewMatchOpen(true), 0)}
                    className="rounded-xl px-2.5 py-2 text-xs font-bold text-gray-700 dark:text-gray-200"
                  >
                    <CalendarPlus width={16} height={16} strokeWidth={2} className="!text-[var(--ud-primary)]" />
                    경기 추가
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => setTimeout(() => setNoticeEditOpen(true), 0)}
                    className="rounded-xl px-2.5 py-2 text-xs font-bold text-gray-700 dark:text-gray-200"
                  >
                    <Pencil width={16} height={16} strokeWidth={2} className="!text-[var(--ud-primary)]" />
                    {notice ? "공지 수정" : "공지 쓰기"}
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem
                variant="destructive"
                onSelect={async () => {
                  // 서비스워커가 저장해 둔 홈 화면(팀 데이터)을 로그아웃한 기기에 남기지 않는다.
                  await globalThis.caches?.delete("udk-home-v1").catch(() => {});
                  signOut();
                }}
                className="rounded-xl px-2.5 py-2 text-xs font-bold"
              >
                <LogOut width={16} height={16} strokeWidth={2} />
                로그아웃
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <button
            type="button"
            onClick={() => signIn("kakao")}
            aria-label="카카오 로그인"
            className="flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#FEE500] px-3 text-xs font-bold text-black"
          >
            <LogIn width={16} height={16} strokeWidth={2} className="hidden shrink-0 min-[360px]:block" />
            <span className="hidden min-[390px]:inline">카카오 </span>로그인
          </button>
        )}

      </div>

      {isAdmin && newMatchOpen && (
        <MatchEditor mode="create" roster={newMatchRoster} onClose={() => setNewMatchOpen(false)} />
      )}
      {isAdmin && (
        <NoticeEditor
          // 경기를 다른 데서 고치면 새로 만든다 — 옛 값을 들고 있다가 공지 저장 때 되돌려 놓지 않게.
          key={`${notice ? `${notice.date}|${notice.title}` : "new"}|${JSON.stringify(noticeMatch)}`}
          initial={
            notice ?? {
              title: "",
              content: "",
              important: false,
              location: "",
            }
          }
          match={noticeMatch}
          open={noticeEditOpen}
          onOpenChange={setNoticeEditOpen}
        />
      )}
    </header>
  );
}
