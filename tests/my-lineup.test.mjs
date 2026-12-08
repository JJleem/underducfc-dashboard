import { test } from "node:test";
import assert from "node:assert/strict";
import { myQuarters } from "../app/lib/my-lineup.ts";

const roles = () => ["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"];
const q = (quarter, players, subs = [], substitutions = []) =>
  ({ quarter, formation: "4-3-3", players, subs, substitutions });
const eleven = (name, slot) => Array.from({ length: 11 }, (_, i) => (i === slot ? name : `p${i}`));

test("myQuarters: 선발·교체 투입·대기·휴식", () => {
  const got = myQuarters(
    [
      q("1Q", eleven("나", 8)),
      q("2Q", eleven("x", 0), ["나"]),
      q("3Q", eleven("x", 0), ["나"], [{ out: "p9", in: "나" }]),
      q("4Q", eleven("x", 0)),
    ],
    "나",
    roles,
  );
  assert.deepEqual(got, [
    { quarter: "1Q", kind: "start", role: "LW", subbedOut: false },
    { quarter: "2Q", kind: "bench" },
    { quarter: "3Q", kind: "in", role: "ST" },
    { quarter: "4Q", kind: "rest" },
  ]);
});

test("myQuarters: 실제 쿼터가 있으면 예상은 뺀다 · 명단에 없으면 빈 배열", () => {
  const lineups = [q("예상", eleven("나", 1)), q("1Q", eleven("나", 9), [], [{ out: "나", in: "p0" }])];
  assert.deepEqual(myQuarters(lineups, "나", roles), [
    { quarter: "1Q", kind: "start", role: "ST", subbedOut: true },
  ]);
  assert.deepEqual(myQuarters([q("예상", eleven("나", 1))], "나", roles)[0].role, "LB");
  assert.deepEqual(myQuarters(lineups, "남", roles), []);
});
