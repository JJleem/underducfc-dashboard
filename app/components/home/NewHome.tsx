// 새 홈 — B안 히어로(상태 기반) + 인스타 피드형 경기 목록.
//
// 실제 홈과 /home-preview 가 이 한 파일을 같이 쓴다. 미리보기는 preview 를 켜서
// 상태·레이아웃 스위치를 더 띄울 뿐, 그리는 내용은 완전히 같다.
// (두 벌로 두면 한쪽만 고쳐지는 순간 "미리보기에선 됐는데" 가 시작된다)
//
// 실제 `/`는 이 화면으로 확정됐다. `/home-preview`는 상태별 확인 용도로만 남긴다.

import Link from "next/link";
import { Suspense } from "react";
import { koreanDate } from "../../lib/format-date";
import { Bell, MapPin } from "lucide-react";
import { auth } from "@/auth";
import { isAdmin } from "../../lib/admin";
import { getLoungeStamp } from "../../lib/lounge";
import { getMatchesRows, getMyLikedMatchIds } from "../../lib/matches-backend";
import {
  getAttendanceVoteRows,
  getFeedbackRows,
  getLineupRows,
  getNoticeRows,
  getRosterRows,
  getStatsRows,
  getMomVoteRows,
  getFeaturedRows,
} from "../../lib/backend";
import { parseSubstitutions } from "../../lib/lineup";
import { isVoteClosed, isMatchDayOver } from "../../lib/vote-deadline";
import { buildMatchStorylines, type Storyline } from "../../lib/storylines";
import { buildPlayerBadges, getTeamTitleData } from "../../lib/titles-cache";
import {
  ALL_SEASONS,
  SEASONS,
  currentSeasonId,
  daysSince,
  latestPublicWrappedSeason,
  seasonAccent,
  resolveSeasonFilter,
  seasonLabel,
  seasonOf,
  seasonLabel as labelOfSeason,
  seasonsWithMatches,
} from "../../lib/seasons";
import SeasonSelector from "../SeasonSelector";
import WrappedAutoOpen from "../wrapped/WrappedAutoOpen";
import HomeCelebrations from "../fx/HomeCelebrations";
import type { EarnedTitle } from "../../lib/titles";
import { isCasualMatch, momNames } from "./match-result";
import type { LineupData, MatchData } from "../../lib/match-types";
import {
  HOME_STATES,
  HOME_STATE_LABEL,
  buildRestPlan,
  isHomeState,
  isRestWeek,
  isUndecided,
  resolveHomeState,
  type HomeState,
} from "../../lib/home-state";
import HomeHero, { type HeroMatch } from "./HomeHero";
import Disclosure from "./Disclosure";
import MatchRow from "./MatchRow";
import { Fragment, type CSSProperties } from "react";
import FeedList from "./FeedList";
import NoticeEditor from "./NoticeEditor";
import { type MomVote as MomVoteData } from "./MomVote";
import { type Feedback } from "./FeedbackThread";
import MatchFeed from "./MatchFeed";
import AppHeader from "./AppHeader";
import LoungeEntry from "./LoungeEntry";
import { serverTimer } from "@/app/lib/server-timing";
import { FeedSkeleton } from "./FeedSkeleton";
import { MatchVideoRail, RivalVideoStrip } from "./MatchVideos";
import { MATCH_VIDEOS, rivalVideoSet, videoCardOf, type MatchVideoSet, type VideoCard } from "../../lib/match-videos";

/** 오늘(한국 날짜) 이후 첫 토요일 + offset 일. 휴식 미리보기에만 쓴다. */
function upcomingSaturday(offset: number): string {
  const today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul" }));
  today.setDate(today.getDate() + ((6 - today.getDay() + 7) % 7) + offset);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

/** 백엔드가 "08:00:00" 으로 주는 경우가 있어 홈과 같은 규칙으로 정규화한다. */
function normalizeTime(raw: string): string {
  if (!raw) return "미정";
  const m = raw.match(/(\d{1,2}):(\d{2})/);
  if (!m) return "미정";
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

/** 히어로는 몰라도 되지만 경기 목록·다음 경기 판정에 필요한 필드.
    (컴포넌트 MatchRow 와 헷갈리지 않게 이름을 나눈다) */
interface MatchRecord extends HeroMatch {
  type: string;
  attendanceStatus: "진행중" | "마감";
  goals: string;
  assists: string;
}

function toMatch(row: string[], id: number): MatchRecord {
  return {
    id,
    date: row[0] || "",
    time: normalizeTime(row[1]),
    location: row[2] || "미정",
    opponent: row[3] || "미정",
    ourScore: row[4] || "-",
    theirScore: row[5] || "-",
    result: row[6] || "예정",
    type: row[7] || "일반 매칭",
    goals: row[8] || "",
    assists: row[9] || "",
    mom: row[10] || "",
    attendees: row[11] || "",
    photos: row[12] || "",
    weather: row[13] || "",
    attendanceStatus: isVoteClosed(row[0] || "", row[14]) ? "마감" : "진행중",
  };
}

/**
 * 자식을 한 박자(매크로태스크) 늦게 내놓는다. 그 사이 서버는 위쪽을 먼저 흘려보내고,
 * 자식(클라이언트 컴포넌트 props 직렬화 포함)은 그다음에 그린다.
 * 서버 컴포넌트의 children 은 반환될 때 비로소 그려지므로 JSX 를 미리 만들어 넘겨도 된다.
 */
async function AfterShell({ children }: { children: React.ReactNode }) {
  await new Promise((resolve) => setTimeout(resolve, 0));
  return <>{children}</>;
}

async function HomeLoungeEntry({
  stamp,
  withTopBorder,
}: {
  stamp: ReturnType<typeof getLoungeStamp>;
  withTopBorder: boolean;
}) {
  const { latestId, count } = await stamp;
  return <LoungeEntry withTopBorder={withTopBorder} stamp={count ? `${latestId}:${count}` : ""} />;
}

export default async function NewHome({
  forcedState,
  list,
  preview = false,
  previewVote,
  season,
}: {
  /** 미리보기에서 상태를 강제로 그려볼 때만 쓴다. */
  forcedState?: string;
  /** "feed"(기본) | "list". 미리보기 비교용으로 남겨둔 스위치. */
  list?: string;
  preview?: boolean;
  /** 미리보기에서 출석 투표 뒤 평시 상태를 재현할 때만 쓴다. */
  previewVote?: string;
  /**
   * 피드를 한 시즌으로 좁힌다. 생략·"all" 이면 전체(기본).
   *
   * ⚠️ 기본이 전체인 이유: 기본을 현재 시즌으로 두면 개막일 아침에 홈이 통째로 빈다.
   *    홈은 팀이 매일 들어오는 곳이다. 좁혀 보는 건 선택이어야 한다.
   */
  season?: string;
}) {
  const forced = forcedState;
  // 경기 목록을 두 방향으로 만들어 두고 여기서 고른다.
  //   list  — 커뮤니티 목록. 한 줄에 다 담고 눌러서 편다. 한 화면에 6~8경기.
  //   feed  — 인스타 피드. 경기 하나가 게시물 하나. 사진이 먼저, 접지 않는다.
  // 둘은 전제가 반대라 섞으면 어느 쪽도 아니게 된다. 그래서 통째로 갈아 끼운다.
  // 인스타 피드로 확정. list 는 미리보기에서 예전 안과 비교할 때만 쓴다.
  const layout: "list" | "feed" = list === "list" ? "list" : "feed";
  const timer = serverTimer("home");
  const session = await auth();
  timer.mark("auth");
  const kakaoId = (session?.user as { kakaoId?: string } | undefined)?.kakaoId ?? "";
  const userName = session?.user?.name?.trim() || undefined;
  const admin = isAdmin(session?.user);
  const wrappedSeasonToOpen = latestPublicWrappedSeason();
  const failedSections: string[] = [];
  const optionalRows = async (label: string, read: Promise<string[][]>) => {
    try {
      return await read;
    } catch {
      failedSections.push(label);
      return [] as string[][];
    }
  };

  // 홈의 "이번 시즌" = 오늘이 속한 시즌.
  const homeSeason = currentSeasonId();
  const loungeStamp = getLoungeStamp().catch(() => ({ latestId: 0, count: 0 }));
  const [rawMatches, rawVotes, rawNotices, rawLineups, rawRoster, rawFeedback, rawStats, rawMomVotes, rawFeatured, myLikedMatchIds, teamTitleData] =
    await Promise.all([
      timer.track("matches", getMatchesRows()),
      optionalRows("출석", timer.track("attendance", getAttendanceVoteRows())),
      optionalRows("공지", timer.track("notice", getNoticeRows())),
      optionalRows("라인업", timer.track("lineup", getLineupRows())),
      optionalRows("선수 명단", timer.track("roster", getRosterRows())),
      optionalRows("피드백", timer.track("feedback", getFeedbackRows())),
      // 홈이 말하는 "시즌"은 진행 중인 시즌이다. 스토리라인의 득점왕·도움왕도
      // /stats 순위(기본값 = 현재 시즌)와 같은 모집단이어야 어긋나지 않는다.
      optionalRows("스탯", timer.track("stats", getStatsRows(homeSeason))),
      optionalRows("MOM 투표", timer.track("mom", getMomVoteRows())),
      optionalRows("칭호", timer.track("featured", getFeaturedRows())),
      // 로그인했으면 내가 누른 좋아요를 같이 받아 온다. 실패해도 피드는 그대로 뜬다.
      kakaoId
        ? timer.track("likes", getMyLikedMatchIds(kakaoId)).catch(() => {
            failedSections.push("좋아요");
            return new Set<number>();
          })
        : Promise.resolve(new Set<number>()),
      // 전체 칭호 계산도 나머지 읽기와 동시에 시작해 홈의 두 번째 데이터 폭포를 없앤다.
      timer.track("titles", getTeamTitleData(homeSeason)).catch(() => {
        failedSections.push("칭호 계산");
        return { allTitles: {}, posLineupCounts: {} };
      }),
    ]);
  timer.mark("data");

  const matches = rawMatches.slice(1).map(toMatch);

  // 좋아요 수는 경기 행의 P열로 함께 실려 온다(경기당 추가 왕복 없음).
  const likeCountByMatch: Record<number, number> = {};
  rawMatches.slice(1).forEach((row, id) => {
    const count = Number(row[15]);
    if (count > 0) likeCountByMatch[id] = count;
  });

  // 홈과 같은 기준: 예정 + 야유회 아님 + 경기 날짜가 안 지남, 그중 가장 이른 경기.
  // 투표가 마감돼도 경기 당일까지는 "다음 경기"로 둔다 — 그날 아침에 홈에서
  // 시간·장소를 확인한다.
  // (야유회는 결과가 안 채워져 result 가 비는데, 그걸 빼지 않으면 지난 야유회가
  //  영원히 "다음 경기"로 잡힌다.)
  // 휴식 주는 경기가 아니라서 "다음 경기"에서 빼고, 대신 restPlan 으로 따로 그린다.
  const upcomingSchedule = [...matches]
    .filter((m) => m.result === "예정" && m.type !== "야유회" && !isMatchDayOver(m.date))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const nextMatch = upcomingSchedule.find((m) => !isRestWeek(m.type)) ?? null;
  const detectedRest = buildRestPlan(upcomingSchedule);

  const played = matches.filter((m) => m.result !== "예정" && m.type !== "야유회");

  // 래핑 자동 열기는 그 시즌에 한 경기라도 뛴 사람만. 새로 온 회원을 지난 시즌 필름으로
  // 끌고 가면 "기록이 아직 없어요" 만 보고 나온다. (버튼으로 들어가는 길은 그대로 둔다.)
  const wrappedAutoSeason =
    wrappedSeasonToOpen &&
    userName &&
    played.some(
      (m) =>
        seasonOf(m.date) === wrappedSeasonToOpen &&
        m.attendees.split(",").map((x) => x.trim()).includes(userName),
    )
      ? wrappedSeasonToOpen
      : null;
  const lastMatch =
    [...played].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0] ?? null;

  const nextVotes = nextMatch
    ? rawVotes.slice(1).filter((r) => Number(r[0]) === nextMatch.id)
    : [];
  const count = (response: string) => nextVotes.filter((r) => (r[3] || "").trim() === response).length;
  const votes = {
    attending: count("참석"),
    maybe: count("미정"),
    absent: count("불참"),
    total: 0,
  };
  votes.total = votes.attending + votes.maybe + votes.absent;

  const myVote = kakaoId
    ? nextVotes.find((r) => (r[1] || "").trim() === kakaoId)?.[3]?.trim()
    : undefined;
  const simulatedVote =
    preview && ["참석", "미정", "불참"].includes(previewVote || "") ? previewVote : undefined;
  const heroMyVote = simulatedVote || myVote;
  const heroVotes = { ...votes };
  if (simulatedVote && simulatedVote !== myVote) {
    if (myVote === "참석") heroVotes.attending = Math.max(0, heroVotes.attending - 1);
    else if (myVote === "미정") heroVotes.maybe = Math.max(0, heroVotes.maybe - 1);
    else if (myVote === "불참") heroVotes.absent = Math.max(0, heroVotes.absent - 1);
    else heroVotes.total += 1;

    if (simulatedVote === "참석") heroVotes.attending += 1;
    else if (simulatedVote === "미정") heroVotes.maybe += 1;
    else if (simulatedVote === "불참") heroVotes.absent += 1;
  }

  const detected = resolveHomeState({
    nextMatch: nextMatch
      ? {
          date: nextMatch.date,
          opponent: nextMatch.opponent,
          type: nextMatch.type,
          result: nextMatch.result,
        }
      : null,
    lastMatch: lastMatch
      ? { date: lastMatch.date, mom: lastMatch.mom, photos: lastMatch.photos }
      : null,
    hasMyVote: !!myVote,
    loggedIn: !!kakaoId,
    resting: !!detectedRest,
  });
  const state: HomeState = isHomeState(forced) ? forced : detected;

  // ── 미리보기 전용 각색 ────────────────────────────────────
  // 상태를 강제로 그려볼 때, 지금 데이터가 그 상태를 대표하지 못하는 경우가 있다.
  //   · D-DAY  → 다음 경기는 시간·장소가 미정이라 "킥오프 08:00"이 안 나온다
  //   · 경기 직후 → 지난 경기는 MOM 이 이미 채워져 MOM 투표 블록이 숨는다
  // 둘 다 제품 동작으로는 맞다. 다만 그러면 레이아웃을 볼 수가 없어서, 강제 전환일
  // 때만 실제 경기 데이터를 빌려와 그 칸을 채운다. 자동 판정일 땐 손대지 않는다.
  const isForced = isHomeState(forced);
  const today = new Date().toISOString().slice(0, 10);
  // id 는 그대로 둔다 — 바꾸면 그 경기에 딸린 라인업·참석자를 못 찾는다.
  const heroNext =
    isForced && state === "dday" && lastMatch
      ? { ...lastMatch, date: today, result: "예정" }
      : nextMatch;
  const heroLast =
    isForced && state === "afterMatch" && lastMatch ? { ...lastMatch, mom: "" } : lastMatch;
  // 휴식 미리보기 — 실제 휴식 행이 없으면 이번 주·다음 주 토요일을 쉬는 걸로 그려 본다.
  const restPlan =
    detectedRest ??
    (isForced && state === "rest"
      ? buildRestPlan([
          { id: -1, date: upcomingSaturday(0), type: "휴식" },
          { id: -2, date: upcomingSaturday(7), type: "휴식" },
        ])
      : null);
  const heroShown = state === "afterMatch" ? heroLast : state === "rest" ? null : heroNext;
  const heroAccent = seasonAccent((heroShown && seasonOf(heroShown.date)) || homeSeason);
  const staged =
    isForced &&
    ((state === "dday" && lastMatch) ||
      (state === "afterMatch" && lastMatch) ||
      (state === "rest" && !detectedRest));


  const notice = rawNotices[1];
  // 예정 경기도 목록에 넣는다. 원래 홈은 경기가 잡히는 순간 카드가 생겨서 경기 전에
  // 거기 댓글이 달렸다(8/8 경기에도 이미 한 개 달려 있다). 끝난 경기만 보여주면
  // 그 대화 자리가 통째로 사라진다. 히어로는 "지금 할 일", 이 줄은 "얘기하는 자리"다.
  const upcoming = [...matches]
    .filter((m) => m.result === "예정" && m.type !== "야유회" && !isRestWeek(m.type))
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  // 피드는 전체를 다 흘린다. 화면에 붙이는 건 FeedList 가 스크롤에 맞춰 나눠서 한다.
  const allRecent = [
    ...upcoming,
    ...[...played].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
  ];
  // 피드만 좁힌다. 히어로(다음 경기·지난 경기)는 항상 전체 기준이다 —
  // 지난 시즌을 보고 있다고 "다음 경기"가 사라지면 안 된다.
  const feedSeason = resolveSeasonFilter(season);
  const recent = feedSeason ? allRecent.filter((m) => seasonOf(m.date) === feedSeason) : allRecent;
  const feedSeasons = [...seasonsWithMatches(rawMatches)];

  // 히어로 꼬리표: 다가오는(또는 직전) 경기가 그 시즌 몇 번째인가.
  // 야유회는 경기가 아니라 행사라 세지 않는다(백엔드 stats 와 같은 기준).
  const ordinalTarget = nextMatch ?? lastMatch;
  const seasonOrdinal = (() => {
    if (!ordinalTarget) return null;
    const sid = seasonOf(ordinalTarget.date);
    if (!sid) return null;
    const sameSeason = matches
      .filter((m) => m.type !== "야유회" && !isRestWeek(m.type) && seasonOf(m.date) === sid)
      .sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
    const n = sameSeason.findIndex((m) => m.id === ordinalTarget.id) + 1;
    return n > 0 ? { label: labelOfSeason(sid), n } : null;
  })();
  // ── 경기 카드용 파생 데이터 (실제 홈과 같은 가공) ──────────
  const rosterMap: Record<string, string> = {};
  const captainRoles: Record<string, string> = {};
  rawRoster.slice(1).forEach((r) => {
    const name = (r[1] || "").trim();
    if (!name) return;
    rosterMap[name] = (r[0] || "").trim() || "?";
    const role = (r[5] || "").trim().toUpperCase();
    if (role === "C" || role === "VC") captainRoles[name] = role;
  });

  // 쿼터 라벨("1Q–4Q")과 뷰어 첫 탭이 어긋나지 않게 순서를 맞춰 둔다.
  const QUARTER_ORDER = ["예상", "1Q", "2Q", "3Q", "4Q", "5Q", "6Q"];
  const lineupsByMatch: Record<number, LineupData[]> = {};
  rawLineups.slice(1).forEach((r) => {
    const id = Number(r[0]);
    if (Number.isNaN(id)) return;
    (lineupsByMatch[id] ||= []).push({
      matchId: id,
      quarter: r[1] || "",
      formation: r[2] || "",
      players: Array.from({ length: 11 }, (_, i) => r[3 + i] || ""),
      subs: Array.from({ length: 9 }, (_, i) => r[14 + i] || "").filter(Boolean),
      substitutions: parseSubstitutions(r[23]),
      positions: r[24] || "",
      tactic: r[25] || "",
      instructions: r[26] || "",
    });
  });
  Object.values(lineupsByMatch).forEach((list) =>
    list.sort((a, b) => QUARTER_ORDER.indexOf(a.quarter) - QUARTER_ORDER.indexOf(b.quarter))
  );

  // 경기별 출석 투표 집계. 예정 경기 줄에 "참석 6"을 띄우려면 다음 경기 것만으론 부족하다.
  const votesByMatch: Record<number, { attending: number; maybe: number; absent: number }> = {};
  rawVotes.slice(1).forEach((r) => {
    const id = Number(r[0]);
    if (Number.isNaN(id)) return;
    const bucket = (votesByMatch[id] ||= { attending: 0, maybe: 0, absent: 0 });
    const response = (r[3] || "").trim();
    if (response === "참석") bucket.attending += 1;
    else if (response === "미정") bucket.maybe += 1;
    else if (response === "불참") bucket.absent += 1;
  });

  // 주목 포인트 — 홈과 같은 함수(lib/storylines)를 쓴다. 화면마다 다른 말을 하면 안 된다.
  const playerStats: Record<
    string,
    { apps: number; goals: number; assists: number; mom: number; pos?: string }
  > = {};
  rawStats.slice(1).forEach((r) => {
    const name = (r[1] || "").trim();
    if (!name) return;
    playerStats[name] = {
      pos: r[2],
      apps: Number(r[3]) || 0,
      goals: Number(r[4]) || 0,
      assists: Number(r[5]) || 0,
      mom: Number(r[6]) || 0,
    };
  });
  // 라인업 뷰어에 들어갈 칭호. 기존 홈과 같은 기준(대표 칭호 우선, 없으면 자동 상위 3).
  // 안 넘기면 LineupViewer 가 조용히 빈 값으로 그려서 칭호가 통째로 사라진다.
  const { allTitles } = teamTitleData;
  const featuredMap: Record<string, string[]> = {};
  rawFeatured.forEach((r) => {
    const name = (r[0] || "").trim();
    if (!name) return;
    const ids = [r[1], r[2], r[3]].map((x) => (x || "").trim()).filter(Boolean);
    if (ids.length) featuredMap[name] = ids;
  });
  const playerTitles = await buildPlayerBadges(allTitles, featuredMap);
  timer.mark("badges");

  // ── 축하 화면 재료(HomeCelebrations). 띄울지 최종 판단(이 기기에서 봤나)은 클라이언트가 한다.
  // MOM 발표는 정식 경기 + MOM 확정 + 경기 후 7일 이내만. 자체전류는 MOM 투표 자체가 없다.
  const momAge = lastMatch ? daysSince(lastMatch.date) : null;
  const momReveal =
    lastMatch &&
    lastMatch.mom.trim() &&
    !isCasualMatch(lastMatch.result, lastMatch.type, lastMatch.opponent) &&
    momAge !== null &&
    momAge >= 0 &&
    momAge <= 7
      ? { matchId: lastMatch.id, names: momNames(lastMatch.mom), opponent: lastMatch.opponent, date: lastMatch.date }
      : null;
  // 칭호 계산이 실패하면 allTitles 가 {} 로 온다(위 catch) — 그래서 타입이 좁혀지지 않는다.
  const myTitles = userName ? (allTitles as Record<string, EarnedTitle[] | undefined>)[userName] ?? [] : [];

  const storylinesByMatch: Record<number, Storyline[]> = {};
  matches.forEach((m) => {
    const att = (m.attendees || "").split(",").map((x) => x.trim()).filter(Boolean);
    storylinesByMatch[m.id] = buildMatchStorylines(m, matches, att, playerStats);
  });

  // MOM 투표 — 시트: A=matchId B=voterName C=votedFor D=voteType
  const momVotesByMatch: Record<number, MomVoteData[]> = {};
  rawMomVotes.slice(1).forEach((r) => {
    const id = Number(r[0]);
    if (Number.isNaN(id)) return;
    (momVotesByMatch[id] ||= []).push({
      matchId: id,
      voterName: (r[1] || "").trim(),
      votedFor: (r[2] || "").trim(),
      voteType: (r[3] || "").trim(),
    });
  });

  // 이름 → 포지션. MOM 투표에서 공격·수비 후보를 나누는 데 쓴다(기존 홈과 같은 기준).
  const positions: Record<string, string> = {};
  rawStats.slice(1).forEach((r) => {
    const name = (r[1] || "").trim();
    if (name) positions[name] = (r[2] || "").trim().toUpperCase();
  });

  // 관리자 폼(참석자·득점자 고르기)에서 쓸 전체 선수 이름
  const rosterNames = rawRoster.slice(1).map((r) => (r[1] || "").trim()).filter(Boolean);

  const feedbackByMatch: Record<number, Feedback[]> = {};
  rawFeedback.slice(1).forEach((r) => {
    const id = Number(r[0]);
    if (Number.isNaN(id)) return;
    (feedbackByMatch[id] ||= []).push({
      timestamp: r[1] || "",
      name: (r[2] || "").trim() || "익명",
      message: r[3] || "",
      emoticon: r[4] || null,
    });
  });

  // ── 경기 영상. 목록(match-videos.ts)에 있어도 경기 행이 없으면 건너뛴다.
  const matchById = new Map(matches.map((m) => [m.id, m]));
  const toVideoCard = (set: MatchVideoSet): VideoCard | null => {
    const m = matchById.get(set.matchId);
    return m ? videoCardOf(set, m, (feedbackByMatch[m.id] || []).length) : null;
  };
  const videoCards = MATCH_VIDEOS.map(toVideoCard)
    .filter((c): c is VideoCard => !!c)
    .sort((a, b) => (matchById.get(b.matchId)?.date ?? "").localeCompare(matchById.get(a.matchId)?.date ?? ""));
  const rivalSet = heroNext ? rivalVideoSet(heroNext, matches) : null;
  const rivalCard = rivalSet ? toVideoCard(rivalSet) : null;

  timer.done();
  return (
    <main className="relative mx-auto min-h-dvh max-w-md bg-gray-50 text-gray-900 dark:bg-background dark:text-zinc-100">
      {/* 래핑이 막 공개됐으면 첫 진입 한 번만 데려간다 */}
      {!preview && wrappedAutoSeason && <WrappedAutoOpen seasonId={wrappedAutoSeason} />}
      {!preview && userName && (
        <HomeCelebrations
          mom={momReveal}
          myTitles={myTitles}
          me={userName}
          accent={seasonAccent(homeSeason).light}
        />
      )}
      {/* 미리보기 전용 스위치 — 실제 홈에는 없다 */}
      {preview && (
      <div className="sticky top-0 z-30 border-b border-gray-200/70 bg-white px-3 safe-header-py-3 dark:border-white/[0.06] dark:bg-background">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span className="shrink-0 pr-1 text-[11px] font-black  text-gray-400">
            PREVIEW
          </span>
          {HOME_STATES.map((s) => {
            const on = s === state;
            return (
              <Link
                key={s}
                href={`/home-preview?state=${s}&list=${layout}`}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black transition-colors ${
                  on
                    ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                    : "border border-gray-200 text-gray-400 dark:border-white/10 dark:text-gray-500"
                }`}
              >
                {HOME_STATE_LABEL[s]}
                {s === detected && <span className="ml-1 opacity-60">•</span>}
              </Link>
            );
          })}
        </div>
        {/* 경기 목록 레이아웃 — 두 방향을 나란히 비교하기 위한 스위치 */}
        <div className="mt-1.5 flex items-center gap-1.5">
          <span className="shrink-0 pr-1 text-[11px] font-black  text-gray-400">
            LIST
          </span>
          {(["list", "feed"] as const).map((l) => (
            <Link
              key={l}
              href={`/home-preview?state=${state}&list=${l}`}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-black transition-colors ${
                layout === l
                  ? "bg-[var(--ud-primary)] text-white"
                  : "border border-gray-200 text-gray-400 dark:border-white/10 dark:text-gray-500"
              }`}
            >
              {l === "list" ? "커뮤니티 목록" : "인스타 피드"}
            </Link>
          ))}
        </div>
      </div>
      )}

      <AppHeader seasonId={homeSeason} newMatchRoster={admin ? rosterNames : undefined} />

      {failedSections.length > 0 && (
        <div role="status" className="mx-4 mt-3 flex items-center gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-3 py-2.5 text-amber-800 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
          <p className="min-w-0 flex-1 text-[11px] font-bold leading-relaxed">
            {failedSections.join(" · ")} 정보를 잠시 불러오지 못했어요.
          </p>
          <Link href="/" replace className="shrink-0 whitespace-nowrap rounded-lg bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-black">
            다시 시도
          </Link>
        </div>
      )}

      {staged && (
        <p className="px-5 pt-2 text-[11px] font-bold text-gray-400 dark:text-white/50">
          {state === "rest"
            ? "이 상태는 레이아웃 확인용으로 이번 주·다음 주를 휴식으로 그렸어요."
            : "이 상태는 레이아웃 확인용으로 지난 경기 데이터를 빌려 왔어요."}
        </p>
      )}

      {/* 히어로도 보여 주는 경기의 시즌색. 휴식 주엔 경기가 없어 기본 시즌 색이다. */}
      <div
        className="season-scope"
        style={{ "--season-light": heroAccent.light, "--season-dark": heroAccent.dark } as CSSProperties}
      >
      <HomeHero
        seasonOrdinal={seasonOrdinal}
        state={state}
        restPlan={restPlan}
        nextMatch={heroNext}
        lastMatch={heroLast}
        votes={heroVotes}
        myVote={heroMyVote}
        userName={userName}
        lineups={heroNext ? lineupsByMatch[heroNext.id] || [] : []}
        storylines={heroNext ? storylinesByMatch[heroNext.id] || [] : []}
        rosterMap={rosterMap}
        captainRoles={captainRoles}
        momVotes={heroLast ? momVotesByMatch[heroLast.id] || [] : []}
        positions={positions}
        playerStats={playerStats}
        playerTitles={playerTitles}
        isAdmin={admin}
        momCountdownPreview={preview && state === "afterMatch"}
        attendancePreview={preview}
        attendancePreviewNextHref={`/home-preview?state=${
          state === "dday"
            ? "dday"
            : heroNext && isUndecided(heroNext.opponent)
              ? "matching"
              : "idle"
        }&list=${layout}`}
      />
      </div>

      {/* 이번 주 상대와 예전에 붙은 경기 영상 — 투표 바로 아래. 처음 만나는 상대면 없다. */}
      {rivalCard && <RivalVideoStrip card={rivalCard} />}

      {/* 공지 — 카드가 아니라 한 줄(규칙 03). 다만 이탈하지 않고 그 자리에서 펼친다.
          제목만 보고 페이지를 옮겨야 내용을 읽을 수 있으면 한 뎁스가 그냥 늘어난다. */}
      {notice && (
        <div className="mx-4 mt-3 flex items-start gap-1 border-y border-gray-200 py-3 dark:border-white/[0.08]">
          <div className="min-w-0 flex-1">
          <Disclosure
            className="text-left"
            seenKey="notice"
            /* 날짜·제목만 넣으면 본문만 고쳤을 때 표시가 안 뜬다 — 알림은 나가는데
               화면은 조용한 상태가 된다. 내용까지 넣어 무엇이 바뀌든 잡히게 한다. */
            seenStamp={`${notice[0] || ""}|${notice[1] || ""}|${notice[2] || ""}`}
            summary={
              <span className="flex min-w-0 flex-1 items-center gap-2">
                <Bell width={16} height={16} strokeWidth={2} className="shrink-0 text-gray-400" />
                <span className="min-w-0 truncate text-[12px] font-black">{notice[1] || "공지"}</span>
                <span className="shrink-0 whitespace-nowrap text-[11px] font-bold text-gray-400">{koreanDate(notice[0] || "")}</span>
              </span>
            }
          >
            <p className="whitespace-pre-line text-[11px] font-semibold leading-[1.7] text-gray-600 dark:text-white/60">
              {notice[2] || ""}
            </p>

            {/* 장소가 적힌 공지엔 지도가 따라온다(실제 홈과 같은 임베드).
                펼친 자리에 같이 나오므로 뎁스는 늘지 않는다. */}
            {notice[4] && (
              <div className="mt-3 overflow-hidden rounded-2xl border border-gray-200 dark:border-white/10">
                <iframe
                  src={`https://maps.google.com/maps?q=${encodeURIComponent(notice[4])}&output=embed&hl=ko&z=15`}
                  title={`${notice[4]} 지도`}
                  className="h-40 w-full border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
                <div className="flex items-center gap-2 bg-white px-3 py-2.5 dark:bg-[#141416]">
                  <MapPin width={16} height={16} strokeWidth={2} className="shrink-0 text-[var(--ud-primary)]" />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-gray-700 dark:text-gray-300">
                    {notice[4]}
                  </span>
                  <a
                    href={`https://map.kakao.com/link/search/${encodeURIComponent(notice[4])}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 whitespace-nowrap rounded-lg bg-gray-100 px-2.5 py-1 text-[11px] font-black text-gray-500 dark:bg-white/10 dark:text-gray-400"
                  >
                    길찾기
                  </a>
                </div>
              </div>
            )}
          </Disclosure>
          </div>
          {admin && (
            <NoticeEditor
              initial={{
                date: notice[0] || "",
                title: notice[1] || "",
                content: notice[2] || "",
                important: notice[3] === "Y",
                location: notice[4] || "",
              }}
            />
          )}
        </div>
      )}

      {/* 사랑방 — 공지와 같은 결의 한 줄. 공지가 없어도 항상 보인다. */}
      <Suspense fallback={<LoungeEntry withTopBorder={!notice} stamp="" />}>
        <HomeLoungeEntry withTopBorder={!notice} stamp={loungeStamp} />
      </Suspense>

      <MatchVideoRail cards={videoCards} />

      {/* 피드는 히어로(투표·다음 경기)보다 한 박자 늦게 그린다. 경기 수십 개를 담느라
          서버 렌더의 대부분(측정상 ~0.5초)이 여기서 나가는데, 같이 그리면 첫 화면도 그만큼 기다린다. */}
      <Suspense
        fallback={
          <section className="pb-6 pt-2">
            <FeedSkeleton goals />
            <FeedSkeleton />
          </section>
        }
      >
      <AfterShell>
      <section className={layout === "feed" ? "pb-6 pt-2" : "px-4 pb-6 pt-4"}>
        {/* 시즌이 둘 이상 정의돼 있으면 항상 낸다.
            "경기가 쌓인 시즌이 2개 이상일 때만" 으로 뒀더니, 개막 전에는 셀렉터가
            아예 안 보여서 UI 로 필터를 켤 방법이 없었다(URL 로만 가능). /stats 는
            늘 드롭다운이 있는데 홈만 없는 것도 앞뒤가 안 맞는다. */}
        {SEASONS.length > 1 && (
          <div className="mb-1 flex items-center justify-between px-4 pb-1">
            <p className="app-section-label text-[11px]">
              경기
            </p>
            <SeasonSelector current={feedSeason ?? ALL_SEASONS} withMatches={feedSeasons} allowAll />
          </div>
        )}
        {recent.length === 0 && (
          <p className="px-4 py-10 text-center text-[12px] font-bold text-gray-400 dark:text-gray-600">
            {feedSeason ? `${seasonLabel(feedSeason)} 시즌에 치른 경기가 없어요.` : "아직 치른 경기가 없어요."}
          </p>
        )}
        {/* 경기 목록 — 두 방향 중 하나를 통째로 갈아 끼운다 */}
        <div className="season-pending-dim divide-y divide-gray-100 dark:divide-white/[0.06]">
          <FeedList>
          {recent.map((m, idx) => {
            const match: MatchData = { ...m };
            const common = {
              match,
              lineups: lineupsByMatch[m.id] || [],
              rosterMap,
              captainRoles,
              feedbacks: feedbackByMatch[m.id] || [],
              votes: votesByMatch[m.id],
              storylines: storylinesByMatch[m.id] || [],
              userName,
              isAdmin: admin,
              momVotes: momVotesByMatch[m.id] || [],
              roster: rosterNames,
              positions,
              momCountdownPreview: preview && m.id === lastMatch?.id,
              playerStats,
              playerTitles,
            };
            // 카드마다 그 경기가 치러진 시즌의 색을 깐다. 앱 기본색은 기본 시즌 색이라,
            // 새 시즌 경기가 생기면 그 카드만 새 시즌색으로 보인다.
            const cardAccent = seasonAccent(seasonOf(m.date) ?? homeSeason);
            const card = (
              <div
                key={m.id}
                className="season-scope"
                style={{ "--season-light": cardAccent.light, "--season-dark": cardAccent.dark } as CSSProperties}
              >
              {layout === "feed" ? (
                <MatchFeed
                  key={m.id}
                  {...common}
                  firstInFeed={idx === 0}
                  likeCount={likeCountByMatch[m.id] || 0}
                  likedByMe={myLikedMatchIds.has(m.id)}
                />
              ) : (
                <MatchRow key={m.id} {...common} />
              )}
              </div>
            );

            // 전체를 보고 있을 때만 시즌이 갈리는 자리에 이정표를 세운다.
            // 한 시즌으로 좁혔으면 경계가 없으니 필요 없다.
            // (구분선은 카드와 한 묶음으로 낸다 — FeedList 가 children 개수로 쪽을
            //  나누므로 따로 끼우면 구분선이 한 칸을 잡아먹는다)
            const prev = recent[idx - 1];
            const showDivider =
              !feedSeason && seasonOf(m.date) && (!prev || seasonOf(prev.date) !== seasonOf(m.date));
            if (!showDivider) return card;
            return (
              <Fragment key={m.id}>
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
                  <span className="shrink-0 whitespace-nowrap text-[11px] font-black text-gray-400 dark:text-white/50">
                    {seasonLabel(seasonOf(m.date)!)} 시즌
                  </span>
                  <span className="h-px flex-1 bg-gray-200 dark:bg-white/10" />
                </div>
                {card}
              </Fragment>
            );
          })}
          </FeedList>
        </div>

      </section>
      </AfterShell>
      </Suspense>
    </main>
  );
}
