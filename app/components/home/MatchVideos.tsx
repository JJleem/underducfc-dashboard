"use client";
// 홈의 경기 영상 두 칸 + 재생 시트.
//
//   RivalVideoStrip — 이번 주 상대와 예전에 붙은 경기 영상(쿼터별 작은 썸네일). 해당될 때만.
//   MatchVideoRail  — 영상이 있는 경기 전부(경기당 큰 카드 하나). 옆으로 넘긴다.
//
// 재생은 앱 밖(유튜브 앱)으로 내보내지 않고 시트 안의 플레이어로 한다.
// 플레이어(iframe)는 시트를 열 때만 만든다 — 홈에 미리 띄우면 그만큼 홈이 무거워진다.
// 목록에는 썸네일 이미지만 둔다.
//
// 가로 스크롤: 스냅 + overscroll-x-contain(옆으로 끝까지 밀어도 페이지가 끌려가지 않게).
// 세로 당겨서 새로고침(PullToRefresh)은 가로 움직임이 크면 손을 떼므로 부딪치지 않는다.

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Play } from "lucide-react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "../ui/drawer";
import { youtubeThumbUrl, type VideoCard } from "../../lib/match-videos";

export type { VideoCard };


const RAIL =
  "flex snap-x snap-mandatory scroll-px-4 gap-2.5 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function resultTone(result: string) {
  if (result === "승") return "text-[var(--ud-primary-strong)] dark:text-[var(--ud-primary)]";
  return "text-gray-400 dark:text-white/50";
}

/** 시트를 한 곳에서 관리한다 — 어느 칸에서 눌렀든 같은 플레이어가 열린다. */
function useVideoSheet() {
  const [state, setState] = useState<{ card: VideoCard; quarter: number } | null>(null);
  const sheet = (
    <VideoSheet
      card={state?.card ?? null}
      quarter={state?.quarter ?? 1}
      onQuarter={(quarter) => setState((s) => (s ? { ...s, quarter } : s))}
      onClose={() => setState(null)}
    />
  );
  return { open: (card: VideoCard, quarter: number) => setState({ card, quarter }), sheet };
}

/** 홈: 이번 주 상대와의 지난 경기 영상. */
export function RivalVideoStrip({ card }: { card: VideoCard }) {
  return (
    <QuarterVideoStrip
      card={card}
      className="mt-4"
      title={
        <p className="min-w-0 truncate text-[12px] font-black text-gray-900 dark:text-white">
          지난 {card.opponent}전 영상
        </p>
      }
      meta={
        <>
          {card.dateLabel} · {card.score} <span className={resultTone(card.result)}>{card.result}</span>
        </>
      }
    />
  );
}

/** 쿼터별 작은 썸네일 줄. 홈(지난 상대 경기)과 경기 상세가 같이 쓴다. */
export function QuarterVideoStrip({
  card,
  title,
  meta,
  className = "",
}: {
  card: VideoCard;
  title: React.ReactNode;
  meta?: React.ReactNode;
  className?: string;
}) {
  const { open, sheet } = useVideoSheet();
  return (
    <section className={className} aria-label={`vs ${card.opponent} 경기 영상`}>
      <div className="mb-2 flex items-baseline justify-between gap-2 px-4">
        {title}
        {meta && <p className="shrink-0 text-[11px] font-bold text-gray-400 dark:text-white/50">{meta}</p>}
      </div>
      <div className={RAIL}>
        {card.videos.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => open(card, v.quarter)}
            className="w-[38%] min-w-[132px] max-w-[168px] shrink-0 snap-start text-left active:opacity-70"
          >
            <span className="relative block aspect-video overflow-hidden rounded-xl bg-gray-200 dark:bg-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={youtubeThumbUrl(v.id, "mq")}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
              <span className="absolute inset-0 flex items-center justify-center bg-black/15">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/55 text-white">
                  <Play width={13} height={13} strokeWidth={2.5} className="translate-x-px fill-current" />
                </span>
              </span>
              <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-px text-[10px] font-bold tabular-nums text-white">
                {v.length}
              </span>
            </span>
            <span className="mt-1 block text-[11px] font-black text-gray-700 dark:text-white/80">
              {v.quarter}쿼터
            </span>
          </button>
        ))}
      </div>
      {sheet}
    </section>
  );
}

/**
 * 카드 미리보기. 레일 안에서 화면에 걸친 카드는 전부(첫째·둘째) 무음으로 재생한다.
 *
 * 회색 화면 없이 바로 움직이게 두 가지를 한다.
 *   - 포스터를 <img> 로 깔아 둔다(클립의 첫 프레임). 영상이 아직 안 왔어도 그림은 있다.
 *   - 레일 옆으로 반 화면 앞서 있는 카드는 미리 받아 둔다(preload). 밀어서 들어올 땐 이미 준비돼 있다.
 * 벗어나면 멈추기만 한다 — 처음으로 돌리지 않는다(돌아오면 이어서 재생).
 * 움직임 줄이기·데이터 절약이면 재생하지 않는다(포스터만).
 */
function PreviewClip({ clip, poster, root }: { clip: string; poster: string; root: HTMLElement | null }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || !root) return;
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // 미리 받기: 레일 기준 좌우로 반 화면 바깥까지.
    const warm = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && video.preload !== "auto") {
          video.preload = "auto";
          video.load();
        }
      },
      { root, rootMargin: "0px 60%" },
    );
    // 재생: 조금이라도(카드의 15%) 보이면.
    const play = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && document.visibilityState === "visible") video.play().catch(() => {});
        else video.pause();
      },
      { root, threshold: 0.15 },
    );
    warm.observe(video);
    play.observe(video);
    return () => {
      warm.disconnect();
      play.disconnect();
    };
  }, [root]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={poster} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
      <video
        ref={ref}
        src={clip}
        muted
        playsInline
        loop
        preload="none"
        disablePictureInPicture
        aria-hidden
        className="absolute inset-0 h-full w-full object-cover"
      />
    </>
  );
}

/** 끊김 없는 필름 띠 — 카드 사이 간격·둥근 모서리 없이 화면 끝에서 끝까지 잇는다. */
const FILM =
  "flex overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

export function MatchVideoRail({ cards }: { cards: VideoCard[] }) {
  const { open, sheet } = useVideoSheet();
  // 미리보기들이 이 레일을 기준으로 "보이는지"를 잰다(화면 기준이면 옆으로 미리 받기가 안 된다).
  const [rail, setRail] = useState<HTMLDivElement | null>(null);
  if (cards.length === 0) return null;
  return (
    <section className="mt-5" aria-label="경기 영상">
      <div className="mb-2 flex items-center justify-between px-4">
        <p className="app-section-label text-[11px]">경기 영상</p>
        <p className="text-[11px] font-bold text-gray-400 dark:text-white/50">{cards.length}경기</p>
      </div>
      <div ref={setRail} className={FILM}>
        {cards.map((card) => (
          <button
            key={card.matchId}
            type="button"
            onClick={() => open(card, card.videos[0].quarter)}
            className="w-[78%] max-w-[320px] shrink-0 text-left active:opacity-80"
          >
            <span className="relative block aspect-video overflow-hidden bg-gray-900">
              {card.preview ? (
                <PreviewClip clip={card.preview.clip} poster={card.preview.poster} root={rail} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={youtubeThumbUrl(card.videos[0].id, "hq")}
                  alt=""
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-t from-black/45 via-transparent to-transparent">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 text-white">
                  <Play width={18} height={18} strokeWidth={2.5} className="translate-x-px fill-current" />
                </span>
              </span>
              <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-black text-white">
                {card.videos.length === 1 ? "1쿼터" : `${card.videos.length}쿼터`}
              </span>
            </span>
            <span className="mt-2 flex min-w-0 items-baseline gap-1.5 px-3">
              <span className="min-w-0 truncate text-[12px] font-black text-gray-900 dark:text-white">
                vs {card.opponent}
              </span>
              <span className="shrink-0 text-[11px] font-bold tabular-nums text-gray-400 dark:text-white/50">
                · {card.dateLabel} · {card.score} <span className={resultTone(card.result)}>{card.result}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
      {sheet}
    </section>
  );
}

function VideoSheet({
  card,
  quarter,
  onQuarter,
  onClose,
}: {
  card: VideoCard | null;
  quarter: number;
  onQuarter: (q: number) => void;
  onClose: () => void;
}) {
  const video = card?.videos.find((v) => v.quarter === quarter) ?? card?.videos[0];
  return (
    <Drawer open={!!card} onOpenChange={(o) => !o && onClose()} repositionInputs={false}>
      <DrawerContent className="max-h-[88dvh] bg-white dark:bg-[#161618]">
        {card && video && (
          <>
            <DrawerHeader className="pb-0">
              <DrawerTitle className="text-[15px] font-bold text-gray-900 dark:text-white">
                vs {card.opponent}
              </DrawerTitle>
              <p className="mt-0.5 truncate text-[11px] font-bold text-gray-400">
                {card.dateLabel} · {card.location} · {card.score}{" "}
                <span className={resultTone(card.result)}>{card.result}</span>
              </p>
            </DrawerHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
              <div className="aspect-video overflow-hidden rounded-2xl bg-black">
                {/* 쿼터를 바꾸면 key 가 바뀌어 플레이어를 새로 만든다. */}
                <iframe
                  key={video.id}
                  src={`https://www.youtube-nocookie.com/embed/${video.id}?playsinline=1&rel=0&modestbranding=1`}
                  title={`vs ${card.opponent} ${video.quarter}쿼터`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              </div>

              {card.videos.length > 1 && (
                <div className="mt-3 grid grid-cols-4 gap-1.5" role="tablist" aria-label="쿼터">
                  {card.videos.map((v) => {
                    const on = v.id === video.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        role="tab"
                        aria-selected={on}
                        onClick={() => onQuarter(v.quarter)}
                        className={`flex h-11 flex-col items-center justify-center rounded-xl text-[12px] font-black transition-colors ${
                          on
                            ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                            : "bg-gray-100 text-gray-600 dark:bg-white/[0.07] dark:text-white/70"
                        }`}
                      >
                        {v.quarter}Q
                        <span className={`text-[10px] font-bold tabular-nums ${on ? "opacity-70" : "text-gray-400 dark:text-white/40"}`}>
                          {v.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-white/[0.06]">
                <p className="min-w-0 truncate text-[11px] font-bold text-gray-400 dark:text-white/50">
                  영상 출처 · {card.channel} 유튜브 채널
                </p>
                <Link
                  href={`/matches/${card.matchId}#comments`}
                  onClick={onClose}
                  className="flex shrink-0 items-center gap-1 text-[12px] font-black text-gray-700 active:opacity-60 dark:text-white/80"
                >
                  <MessageCircle width={14} height={14} strokeWidth={2} />
                  {card.comments > 0 ? `이 경기 댓글 ${card.comments}` : "이 경기 댓글"} ›
                </Link>
              </div>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
