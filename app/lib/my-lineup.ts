// app/lib/my-lineup.ts
//
// "이번 주 내 자리" — 라인업 쿼터마다 내가 어디 서는지 한 줄로.
// 홈 히어로가 라인업 위에 붙인다. 포메이션 4장을 하나씩 넘기며 내 이름을 찾지 않아도 되게.
//
// ⚠️ 의존성 없는 순수 모듈 — tests/*.test.mjs 가 바로 import 한다. 포지션 라벨은 인자로 받는다.

export interface MyQuarter {
  quarter: string;
  /** 선발 = 포지션, 교체 투입 = 들어간 자리, 대기, 휴식(명단에 없음) */
  kind: "start" | "in" | "bench" | "rest";
  /** 선발·교체 투입일 때 포지션 라벨("LW") */
  role?: string;
  /** 선발인데 도중에 교체돼 나감 */
  subbedOut?: boolean;
}

interface LineupLike {
  quarter: string;
  formation: string;
  players: string[];
  subs: string[];
  substitutions: { out: string; in: string }[];
  positions?: string;
}

const clean = (s: string) => (s || "").trim();

/**
 * 쿼터별 내 자리. 실제 쿼터(1Q~)가 있으면 그것만, "예상"만 있으면 예상을 쓴다.
 * 어느 쿼터에도 이름이 없으면(불참) 빈 배열 — 그땐 아무것도 그리지 않는다.
 */
export function myQuarters(
  lineups: LineupLike[],
  name: string,
  rolesFor: (formation: string, positions?: string) => string[],
): MyQuarter[] {
  const me = clean(name);
  if (!me) return [];
  const real = lineups.filter((l) => /^\dQ$/.test(l.quarter));
  const use = real.length ? real : lineups.filter((l) => l.quarter === "예상");

  const out = use.map((l): MyQuarter => {
    const roles = rolesFor(l.formation, l.positions);
    const slot = l.players.findIndex((p) => clean(p) === me);
    if (slot >= 0) {
      return {
        quarter: l.quarter,
        kind: "start",
        role: roles[slot],
        subbedOut: l.substitutions.some((s) => clean(s.out) === me),
      };
    }
    const cameIn = l.substitutions.find((s) => clean(s.in) === me);
    if (cameIn) {
      const outSlot = l.players.findIndex((p) => clean(p) === clean(cameIn.out));
      return { quarter: l.quarter, kind: "in", role: outSlot >= 0 ? roles[outSlot] : undefined };
    }
    if (l.subs.some((p) => clean(p) === me)) return { quarter: l.quarter, kind: "bench" };
    return { quarter: l.quarter, kind: "rest" };
  });
  return out.some((q) => q.kind !== "rest") ? out : [];
}
