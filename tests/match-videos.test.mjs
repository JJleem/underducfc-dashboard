import { test } from "node:test";
import assert from "node:assert/strict";
import { rivalVideoSet, sameOpponent } from "../app/lib/match-videos.ts";

const SETS = [
  { matchId: 30, channel: "FC 891", videos: [{ quarter: 1, id: "a", length: "1:00" }] },
  { matchId: 12, channel: "FC 891", videos: [{ quarter: 1, id: "b", length: "1:00" }] },
  { matchId: 22, channel: "NSW", videos: [{ quarter: 1, id: "c", length: "1:00" }] },
  { matchId: 40, channel: "빈 목록", videos: [] },
];
const MATCHES = [
  { id: 12, opponent: "fc891", date: "2026-05-01" },
  { id: 22, opponent: "NSW fc", date: "2026-07-25" },
  { id: 30, opponent: "FC 891", date: "2026-09-19" },
  { id: 40, opponent: "FC891", date: "2026-10-01" },
  { id: 41, opponent: "FC891", date: "2026-12-05" },
];

test("상대 이름은 대소문자·공백을 무시하고 비교한다", () => {
  assert.equal(sameOpponent("FC 891", "fc891"), true);
  assert.equal(sameOpponent("NSW fc", "NSW"), false);
  assert.equal(sameOpponent("", ""), false);
});

test("다음 경기 상대와의 영상 중 가장 최근 경기를 고른다", () => {
  assert.equal(rivalVideoSet({ id: 41, opponent: "FC891" }, MATCHES, SETS)?.matchId, 30);
});

test("영상이 없는 경기와 다음 경기 자신은 고르지 않는다", () => {
  assert.equal(rivalVideoSet({ id: 30, opponent: "FC 891" }, MATCHES, SETS)?.matchId, 12);
});

test("처음 만나는 상대·미정이면 null", () => {
  assert.equal(rivalVideoSet({ id: 41, opponent: "새로운팀" }, MATCHES, SETS), null);
  assert.equal(rivalVideoSet({ id: 41, opponent: "" }, MATCHES, SETS), null);
});
