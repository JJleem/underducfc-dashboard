import { getLineupRows, getRosterRows, getStatsRows, getFeaturedRows, getFeedbackRows } from "../../lib/backend";
import { MATCH_VIDEOS, videoCardOf } from "../../lib/match-videos";
import type { Feedback } from "../../components/home/FeedbackThread";
import { getMatchesRows } from "../../lib/matches-backend";
import { LineupData, MatchData } from "../../lib/match-types";
import MatchDetailClient from "./MatchDetailClient";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { parseSubstitutions } from "../../lib/lineup";
import { buildPlayerBadges, getTeamTitleData } from "../../lib/titles-cache";
import { currentSeasonId, daysSince, seasonAccent, seasonOf } from "../../lib/seasons";
import { getOpponentLogo } from "../../lib/opponent-logos";
import { isCasualMatch } from "../../components/home/match-result";
import ResultReveal from "../../components/fx/ResultReveal";

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const matchId = Number(id);

  // 경기를 먼저 받아 이 경기가 **어느 시즌 것인지** 정한다. 선수 탭에 뜨는 "시즌 기록"은
  // 지금 진행 중인 시즌이 아니라 그 경기가 치러진 시즌이어야 한다 — 지난 시즌 경기를
  // 열었는데 새 시즌 0골이 뜨면 그 경기의 맥락이 사라진다.
  // (getMatchesRows 는 45초 캐시라 이 한 단계가 대개 왕복을 더 만들지 않는다)
  const rawMatchesResult = await Promise.allSettled([getMatchesRows()]).then((r) => r[0]);
  const rawMatches = rawMatchesResult.status === "fulfilled" ? rawMatchesResult.value : [];
  // 배열 index = matchId, 0번째는 헤더
  const season = seasonOf(rawMatches[matchId + 1]?.[0]) ?? currentSeasonId();

  const [rawLineupsResult, rawRosterResult, rawStatsResult, rawFeaturedResult, rawFeedbackResult] = await Promise.allSettled([
    getLineupRows(),
    getRosterRows(),
    getStatsRows(season),
    getFeaturedRows(),
    getFeedbackRows(),
  ]);

  const rawLineups = rawLineupsResult.status === "fulfilled" ? rawLineupsResult.value : [];
  const rawRoster = rawRosterResult.status === "fulfilled" ? rawRosterResult.value : [];
  const rawStats = rawStatsResult.status === "fulfilled" ? rawStatsResult.value : [];
  const rawFeatured = rawFeaturedResult.status === "fulfilled" ? rawFeaturedResult.value : [];
  // 댓글 — 홈 피드 카드의 댓글과 같은 것(feedback: A=matchId B=시각 C=이름 D=내용 E=이모티콘).
  const feedbacks: Feedback[] = (rawFeedbackResult.status === "fulfilled" ? rawFeedbackResult.value : [])
    .slice(1)
    .filter((r) => Number(r[0]) === matchId)
    .map((r) => ({
      timestamp: r[1] || "",
      name: (r[2] || "").trim() || "익명",
      message: r[3] || "",
      emoticon: r[4] || null,
    }));

  // 이름 → 등번호 맵 (A=등번호, B=이름)
  const rosterMap: Record<string, string> = {};
  rawRoster.slice(1).forEach((row: string[]) => {
    const no = row[0]?.trim();
    const name = row[1]?.trim();
    if (name && no) rosterMap[name] = no;
  });

  // 이름 → 주장 역할 맵 (F=비고: C / VC)
  const captainRoles: Record<string, string> = {};
  rawRoster.slice(1).forEach((row: string[]) => {
    const name = row[1]?.trim();
    const role = row[5]?.trim().toUpperCase();
    if (name && (role === "C" || role === "VC")) captainRoles[name] = role;
  });

  // 이름 → 시즌 스탯 맵 (필드 선수 탭 시 표시)
  const playerStats: Record<string, { apps: number; goals: number; assists: number; mom: number; pos?: string }> = {};
  rawStats.slice(1).forEach((row: string[]) => {
    const name = row[1]?.trim();
    if (!name) return;
    playerStats[name] = {
      apps: Number(row[3]) || 0,
      goals: Number(row[4]) || 0,
      assists: Number(row[5]) || 0,
      mom: Number(row[6]) || 0,
      pos: row[2] || "-",
    };
  });

  const matches: MatchData[] = rawMatches.slice(1).map((row: string[], index: number) => ({
    id: index,
    date: row[0] || "",
    time: row[1] || "미정",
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
  }));

  const match = matches.find((m) => m.id === matchId);
  if (!match) notFound();

  const lineups: LineupData[] = rawLineups.slice(1)
    .map((row: string[]) => ({
      matchId: Number(row[0]) || 0,
      quarter: row[1] || "",
      formation: row[2] || "",
      players: [
        row[3] || "", row[4] || "", row[5] || "", row[6] || "",
        row[7] || "", row[8] || "", row[9] || "", row[10] || "",
        row[11] || "", row[12] || "", row[13] || "",
      ],
      subs: [
        row[14] || "", row[15] || "", row[16] || "", row[17] || "", row[18] || "",
        row[19] || "", row[20] || "", row[21] || "", row[22] || "",
      ].filter(Boolean),
      substitutions: parseSubstitutions(row[23]),
      positions: row[24] || "",
      tactic: row[25] || "",
      instructions: row[26] || "",
    }))
    .filter((l: LineupData) => l.matchId === matchId);

  // 칭호 산출은 45초 캐시된 팀 전체 결과를 재사용한다(요청마다 다시 계산하지 않는다).
  const { allTitles } = await getTeamTitleData(season);
  const featuredMap: Record<string, string[]> = {};
  rawFeatured.forEach((row) => {
    const name = (row[0] || "").trim();
    if (!name) return;
    const ids = [row[1], row[2], row[3]].map((value) => (value || "").trim()).filter(Boolean);
    if (ids.length) featuredMap[name] = ids;
  });
  const playerTitles = await buildPlayerBadges(allTitles, featuredMap);

  // 결과 공개 축하 화면 재료 — 정식 경기 + 스코어가 있는 승·무·패.
  // 자동으로 띄우는 건 경기 후 3일 이내만(지난 경기를 처음 구경하러 들어갔는데 축포가 터지면 어색하다).
  // 다시 보기(스코어 누르기)는 날짜와 상관없이 된다.
  const our = Number(match.ourScore);
  const their = Number(match.theirScore);
  const age = daysSince(match.date);
  const reveal =
    ["승", "무", "패"].includes(match.result) &&
    !isCasualMatch(match.result, match.type, match.opponent) &&
    Number.isFinite(our) &&
    Number.isFinite(their)
      ? {
          matchId,
          our,
          their,
          result: match.result,
          opponent: match.opponent,
          logo: getOpponentLogo(match.opponent),
          goals: match.goals ?? "",
          mom: match.mom ?? "",
        }
      : null;
  const autoReveal = reveal && age !== null && age >= 0 && age <= 3;

  const videoSet = MATCH_VIDEOS.find((s) => s.matchId === match.id);
  const accent = seasonAccent(season);
  return (
    // 경기 화면은 그 경기가 치러진 시즌의 색이다(앱 기본색은 기본 시즌 색).
    <div
      className="season-scope"
      style={{ "--season-light": accent.light, "--season-dark": accent.dark } as CSSProperties}
    >
      <MatchDetailClient
        match={match}
        lineups={lineups}
        rosterMap={rosterMap}
        captainRoles={captainRoles}
        playerStats={playerStats}
        playerTitles={playerTitles}
        reveal={reveal}
        feedbacks={feedbacks}
        videoCard={videoSet ? videoCardOf(videoSet, match, feedbacks.length) : null}
      />
      {autoReveal && <ResultReveal data={reveal} accent={accent.light} />}
    </div>
  );
}
