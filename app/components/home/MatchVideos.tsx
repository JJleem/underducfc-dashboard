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
import { MessageCircle, Play, X } from "lucide-react";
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

/* ── 유튜브 플레이어 (IFrame API) ─────────────────────────────
 * 골 장면 표시엔 "지금 몇 초인지"와 "그 초로 건너뛰기"가 필요해서 그냥 iframe 대신 API 로 띄운다.
 * 스크립트는 시트를 처음 열 때 한 번만 받는다. */

interface YTPlayer {
  getCurrentTime(): number;
  seekTo(sec: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: Record<string, unknown>) => YTPlayer;
}

let ytLoading: Promise<YTNamespace> | null = null;
function loadYouTubeApi(): Promise<YTNamespace> {
  const w = window as unknown as { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (ytLoading) return ytLoading;
  ytLoading = new Promise((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(w.YT!);
    };
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    tag.async = true;
    document.head.appendChild(tag);
  });
  return ytLoading;
}

/** 영상 하나. 바뀌면(key) 새로 만든다. start 초부터 재생. */
function YouTubePlayer({
  videoId,
  start,
  onPlayer,
}: {
  videoId: string;
  start: number;
  onPlayer: (p: YTPlayer | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let player: YTPlayer | null = null;
    let cancelled = false;
    loadYouTubeApi().then((YT) => {
      if (cancelled || !ref.current) return;
      player = new YT.Player(ref.current, {
        host: "https://www.youtube-nocookie.com",
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, start: Math.floor(start), autoplay: start > 0 ? 1 : 0 },
        events: { onReady: () => !cancelled && onPlayer(player) },
      });
    });
    return () => {
      cancelled = true;
      onPlayer(null);
      player?.destroy();
    };
    // start 는 처음 만들 때만 쓴다. 이후 이동은 seekTo 로.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);
  return (
    <div className="h-full w-full [&>iframe]:h-full [&>iframe]:w-full">
      <div ref={ref} />
    </div>
  );
}

interface VideoMark {
  id: number;
  video_id: string;
  at_sec: number;
  scorer: string | null;
  mine: boolean;
}

/** 표시 시각보다 이만큼 앞에서 튼다 — 골 직전 장면부터 봐야 골이 보인다. */
const LEAD_SEC = 8;
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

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
  const playerRef = useRef<YTPlayer | null>(null);
  const [marks, setMarks] = useState<VideoMark[]>([]);
  // 다른 쿼터의 골을 누르면 그 쿼터로 바꾸고 이 초부터 튼다.
  const [startAt, setStartAt] = useState(0);
  // "골!" 을 누른 뒤 득점자를 고르는 중인 시각
  const [picking, setPicking] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const matchId = card?.matchId;
  useEffect(() => {
    if (matchId === undefined) return;
    let alive = true;
    fetch(`/api/video-marks?matchId=${matchId}`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list: VideoMark[]) => alive && setMarks(list))
      .catch(() => {});
    return () => {
      alive = false;
      setMarks([]);
      setPicking(null);
      setStartAt(0);
    };
  }, [matchId]);

  if (!card || !video) {
    return <Drawer open={false} onOpenChange={(o) => !o && onClose()} repositionInputs={false}><DrawerContent /></Drawer>;
  }

  const quarterOf = (videoId: string) => card.videos.find((v) => v.id === videoId)?.quarter ?? 0;
  const goals = [...marks].sort((a, b) => quarterOf(a.video_id) - quarterOf(b.video_id) || a.at_sec - b.at_sec);

  const jump = (m: VideoMark) => {
    const at = Math.max(0, m.at_sec - LEAD_SEC);
    if (m.video_id === video.id && playerRef.current) {
      playerRef.current.seekTo(at, true);
      playerRef.current.playVideo();
    } else {
      setStartAt(at);
      onQuarter(quarterOf(m.video_id));
    }
  };

  const markNow = () => {
    const t = playerRef.current?.getCurrentTime();
    if (t === undefined) return;
    setPicking(Math.floor(t));
  };

  const save = async (scorer: string | null) => {
    if (picking === null || saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/video-marks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: card.matchId, videoId: video.id, atSec: picking, scorer }),
      });
      if (res.ok) {
        const mark: VideoMark = await res.json();
        setMarks((list) => [...list.filter((x) => x.id !== mark.id), mark]);
      }
    } finally {
      setSaving(false);
      setPicking(null);
    }
  };

  const remove = async (m: VideoMark) => {
    const res = await fetch(`/api/video-marks?id=${m.id}`, { method: "DELETE" });
    if (res.ok) setMarks((list) => list.filter((x) => x.id !== m.id));
  };

  return (
    <Drawer open onOpenChange={(o) => !o && onClose()} repositionInputs={false}>
      <DrawerContent className="max-h-[88dvh] bg-white dark:bg-[#161618]">
        <DrawerHeader className="pb-0">
          <DrawerTitle className="text-[15px] font-bold text-gray-900 dark:text-white">vs {card.opponent}</DrawerTitle>
          <p className="mt-0.5 truncate text-[11px] font-bold text-gray-400">
            {card.dateLabel} · {card.location} · {card.score} <span className={resultTone(card.result)}>{card.result}</span>
          </p>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
          <div className="aspect-video overflow-hidden rounded-2xl bg-black">
            <YouTubePlayer
              key={video.id}
              videoId={video.id}
              start={startAt}
              onPlayer={(p) => {
                playerRef.current = p;
              }}
            />
          </div>

          {card.videos.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-1.5" role="tablist" aria-label="쿼터">
              {card.videos.map((v) => {
                const on = v.id === video.id;
                const n = marks.filter((m) => m.video_id === v.id).length;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => {
                      setStartAt(0);
                      setPicking(null);
                      onQuarter(v.quarter);
                    }}
                    className={`flex h-11 flex-col items-center justify-center rounded-xl text-[12px] font-black transition-colors ${
                      on
                        ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                        : "bg-gray-100 text-gray-600 dark:bg-white/[0.07] dark:text-white/70"
                    }`}
                  >
                    {v.quarter}Q
                    <span className={`text-[10px] font-bold tabular-nums ${on ? "opacity-70" : "text-gray-400 dark:text-white/40"}`}>
                      {n > 0 ? `⚽ ${n}` : v.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 골 장면 — 누르면 골 직전부터 튼다. 다른 쿼터 골이면 그 쿼터로 넘어간다. */}
          <div className="mt-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-black text-gray-900 dark:text-white">골 장면</p>
              {picking === null && (
                <button
                  type="button"
                  onClick={markNow}
                  className="flex min-h-9 items-center gap-1 rounded-full bg-[var(--ud-primary)] px-3 text-[12px] font-black text-white active:opacity-80"
                >
                  ⚽ 지금 골!
                </button>
              )}
            </div>

            {picking !== null && (
              <div className="mt-2 rounded-2xl bg-gray-50 p-3 dark:bg-white/[0.05]">
                <p className="text-[12px] font-bold text-gray-600 dark:text-white/70">
                  {video.quarter}Q {clock(picking)} — 누가 넣었어요?
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {card.scorers.map((name) => (
                    <button
                      key={name}
                      type="button"
                      disabled={saving}
                      onClick={() => save(name)}
                      className="min-h-9 rounded-full bg-white px-3 text-[12px] font-black text-gray-800 shadow-sm active:opacity-70 dark:bg-white/10 dark:text-white"
                    >
                      {name}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => save(null)}
                    className="min-h-9 rounded-full bg-white px-3 text-[12px] font-bold text-gray-500 shadow-sm active:opacity-70 dark:bg-white/10 dark:text-white/60"
                  >
                    {card.scorers.length ? "잘 모르겠어요" : "표시만 하기"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPicking(null)}
                    className="min-h-9 px-2 text-[12px] font-bold text-gray-400 active:opacity-60"
                  >
                    취소
                  </button>
                </div>
              </div>
            )}

            {goals.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {goals.map((m) => (
                  <span key={m.id} className="flex items-center rounded-full bg-gray-100 dark:bg-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => jump(m)}
                      className="flex min-h-9 items-center gap-1 pl-3 pr-2 text-[12px] font-black text-gray-800 active:opacity-60 dark:text-white/85"
                    >
                      ⚽ <span className="tabular-nums">{quarterOf(m.video_id)}Q {clock(m.at_sec)}</span>
                      {m.scorer && <span className="font-bold text-gray-500 dark:text-white/55">{m.scorer}</span>}
                    </button>
                    {m.mine && (
                      <button
                        type="button"
                        onClick={() => remove(m)}
                        aria-label="내 골 표시 지우기"
                        className="flex h-9 w-7 items-center justify-center text-gray-400 active:opacity-60"
                      >
                        <X width={12} height={12} strokeWidth={2.4} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            ) : (
              picking === null && (
                <p className="mt-1.5 text-[11px] font-bold text-gray-400 dark:text-white/45">
                  보다가 골이 나오면 &ldquo;지금 골!&rdquo;을 눌러 주세요. 다음 사람은 바로 그 장면으로 건너뛸 수 있어요.
                </p>
              )
            )}
          </div>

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
      </DrawerContent>
    </Drawer>
  );
}
