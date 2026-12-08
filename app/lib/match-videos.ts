// app/lib/match-videos.ts
//
// 유튜브에 올라온 언더덕 경기 영상 목록. 대부분 상대팀 채널이 쿼터별로 올린 풀영상이다.
// 영상이 늘면 여기에 한 줄 추가한다(matchId = 경기 번호, rawMatches 의 index).
//
// ⚠️ 의존성 없는 순수 모듈로 둔다 — tests/*.test.mjs 가 바로 import 한다.

export interface MatchVideo {
  quarter: number;
  /** 유튜브 11자리 videoId */
  id: string;
  /** "26:05" — 화면 표시용 */
  length: string;
}

export interface MatchVideoSet {
  matchId: number;
  /** 영상을 올린 채널 이름. 남의 채널 영상이라 출처를 밝힌다. */
  channel: string;
  videos: MatchVideo[];
  /**
   * 카드 미리보기로 쓸 8초 장면. 적은 뒤 `npm run gen:video-previews` 를 돌려야 파일이 생긴다
   * (public/videos/previews/<matchId>.mp4·jpg). 없으면 유튜브 썸네일만 보인다.
   */
  preview?: {
    quarter: number;
    at: string;
    /** 1보다 작으면 어둡게. 흐린 날 하늘·잔디가 하얗게 떠서 다른 카드보다 튈 때 쓴다. */
    gamma?: number;
  };
}

/** 미리보기 파일 경로. preview 가 없으면 null. */
export function previewFiles(set: MatchVideoSet): { clip: string; poster: string } | null {
  if (!set.preview) return null;
  return {
    clip: `/videos/previews/${set.matchId}.mp4`,
    poster: `/videos/previews/${set.matchId}.jpg`,
  };
}

export const MATCH_VIDEOS: MatchVideoSet[] = [
  {
    matchId: 41, // 2026-12-05 FC891 3:7 (고척돔)
    channel: "FC 891",
    preview: { quarter: 1, at: "11:40", gamma: 0.65 }, // 카메라 앞 몸싸움 — 골 시각 미확인. 흐린 날이라 어둡게
    videos: [
      { quarter: 1, id: "-b2HqpkEYZ0", length: "24:20" },
      { quarter: 2, id: "DNbQPcWtV6E", length: "21:00" },
      { quarter: 3, id: "fOH2eobKyRs", length: "21:50" },
      { quarter: 4, id: "MTugeOSKyrw", length: "21:32" },
    ],
  },
  {
    matchId: 38, // 2026-11-14 화랑fc 3:2
    channel: "FC화랑",
    preview: { quarter: 2, at: "16:00" }, // 골 시각 미확인 — 공격 장면
    videos: [
      { quarter: 1, id: "sekKfKuoDU8", length: "26:05" },
      { quarter: 2, id: "9kIf48lWFvY", length: "25:22" },
      { quarter: 3, id: "s_KcMeJsRbQ", length: "24:47" },
      { quarter: 4, id: "-e5lDoSyH8E", length: "25:34" },
    ],
  },
  {
    matchId: 30, // 2026-09-19 FC891 5:5
    channel: "FC 891",
    preview: { quarter: 2, at: "17:52" }, // 좋은 장면으로 골라 둔 2Q 17:54 (7:26 이건주 골은 너무 멀리 찍혔다)
    videos: [
      { quarter: 1, id: "MbbwFLSjkA4", length: "19:01" },
      { quarter: 2, id: "k4H0YdWrMhU", length: "27:52" },
      { quarter: 3, id: "90D_8tS5uRc", length: "25:25" },
      { quarter: 4, id: "kob3LYst2SI", length: "30:06" },
    ],
  },
  {
    matchId: 22, // 2026-07-25 NSW fc 1:7
    channel: "NSW",
    preview: { quarter: 4, at: "22:40" }, // 4Q 22:43 신태민 골
    videos: [
      { quarter: 1, id: "nn-UWe0ibVM", length: "26:48" },
      { quarter: 2, id: "BnntJ4l3oT0", length: "23:29" },
      { quarter: 3, id: "ruHFJ3XUpwY", length: "26:49" },
      { quarter: 4, id: "UskP4SbOALo", length: "24:41" },
    ],
  },
  {
    matchId: 5, // 2026-03-28 어미새fc 2:10
    channel: "어미새FC",
    preview: { quarter: 3, at: "9:17" }, // 3Q 9:20 골
    videos: [
      { quarter: 1, id: "TV4xV8t3QGU", length: "22:10" },
      { quarter: 2, id: "k0TsHIjjllY", length: "22:02" },
      { quarter: 3, id: "MDUm-bn6Qbg", length: "26:20" },
      { quarter: 4, id: "sPh7bnHUz5s", length: "25:08" },
    ],
  },
  {
    matchId: 2, // 2026-03-07 조마조마fc 6:7 — 상대 채널에 1쿼터만 올라와 있다
    channel: "FCJM",
    preview: { quarter: 1, at: "6:32" }, // 좋은 장면으로 골라 둔 드리블 돌진
    videos: [{ quarter: 1, id: "FUO101Sf3ak", length: "23:20" }],
  },
];

/** "FC 891" · "fc891" · "FC891" 을 같은 팀으로 본다. */
export function sameOpponent(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/\s+/g, "");
  return !!norm(a) && norm(a) === norm(b);
}

/**
 * 다음 경기 상대와 예전에 붙은 경기 중 영상이 있는 가장 최근 경기.
 * 상대가 미정이거나 영상이 없으면 null — 그 주엔 칸 자체를 안 그린다.
 */
export function rivalVideoSet(
  next: { id: number; opponent: string },
  matches: { id: number; opponent: string; date: string }[],
  sets: MatchVideoSet[] = MATCH_VIDEOS,
): MatchVideoSet | null {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const hits = sets
    .filter((s) => s.matchId !== next.id && s.videos.length > 0)
    .map((s) => ({ set: s, match: byId.get(s.matchId) }))
    .filter((x) => x.match && sameOpponent(x.match.opponent, next.opponent))
    .sort((a, b) => b.match!.date.localeCompare(a.match!.date));
  return hits[0]?.set ?? null;
}

/** 화면에 그릴 영상 카드 하나(경기 정보 + 영상). 홈과 경기 상세가 같이 쓴다. */
export interface VideoCard {
  matchId: number;
  /** "11/14" */
  dateLabel: string;
  opponent: string;
  location: string;
  /** "3:2" */
  score: string;
  /** 승 · 무 · 패 */
  result: string;
  channel: string;
  videos: MatchVideo[];
  /** 그 경기 댓글 수 — 영상 댓글을 따로 두지 않고 경기 댓글로 보낸다. */
  comments: number;
  /** 8초 미리보기 클립과 그 첫 프레임(포스터). 없으면 유튜브 썸네일. */
  preview: { clip: string; poster: string } | null;
  /** 그 경기 득점자(중복 없이, 골 순서). 골 장면 표시 때 고르는 후보. */
  scorers: string[];
}

export function videoCardOf(
  set: MatchVideoSet,
  match: {
    id: number;
    date: string;
    opponent: string;
    location: string;
    ourScore: string | number;
    theirScore: string | number;
    result: string;
    goals?: string;
  },
  comments: number,
): VideoCard {
  const [, mm, dd] = match.date.split("-");
  return {
    matchId: match.id,
    dateLabel: `${Number(mm)}/${Number(dd)}`,
    opponent: match.opponent,
    location: match.location,
    score: `${match.ourScore}:${match.theirScore}`,
    result: match.result,
    channel: set.channel,
    videos: set.videos,
    comments,
    preview: previewFiles(set),
    scorers: Array.from(
      new Set((match.goals || "").split(",").map((g) => g.trim()).filter((g) => g && !/^(OG|자책골)$/i.test(g))),
    ),
  };
}

export const youtubeThumbUrl = (id: string, size: "mq" | "hq" = "hq") =>
  `https://i.ytimg.com/vi/${id}/${size}default.jpg`;
