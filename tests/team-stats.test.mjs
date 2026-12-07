import { test } from "node:test";
import assert from "node:assert/strict";
import { bestDuos } from "../app/lib/team-stats.ts";

const m = (goals, assists) => ({ result: "승", goals, assists });

test("bestDuos: 게스트·자책골·OG 는 듀오에서 뺀다", () => {
  const matches = [
    m("게스트,김준수,OG", "소윤섭,소윤섭,이건주"),
    m("게스트,김준수,자책골", "소윤섭,소윤섭,이건주"),
  ];
  assert.deepEqual(bestDuos(matches), [{ a: "김준수", b: "소윤섭", count: 2 }]);
});
