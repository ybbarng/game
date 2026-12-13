// 바둑 문제 묶음의 소개 글과 해설이 용어의 뜻을 먼저 알리고 쓰는지 본다(study-set-terms-suite.ts).
// 해설을 만드는 데 오래 걸리는 「역끝내기냐 큰 후수냐」는 study-set-terms-endgame.test.ts가 따로 본다
import { describe, expect, it } from "vitest";
import {
  earlyUses,
  splitSentences,
  type TextPlace,
} from "@/tutorial/term-order";

import { BADUK_PUZZLE_SETS } from "./puzzles";
import { setTermsSuite } from "./study-set-terms-suite";
import { BADUK_SET_TERMS } from "./study-terms";

setTermsSuite(
  BADUK_PUZZLE_SETS.map((s) => s.id).filter((id) => id !== "endgame-compare"),
);

describe("바둑 문제 묶음 용어 차례 판정", () => {
  it("수상전 응용 소개 글이 「약한 돌」을 풀기 전에 쓰면 걸린다(검토에서 짚은 옛 글)", () => {
    const old: TextPlace[] = splitSentences(
      "흑 무리를 약한 흑 돌과 이어 흑 공배를 늘려요. 상대 돌에 둘러싸여 혼자서는 살 수 없는 돌을 약한 돌이라고 해요.",
    ).map((text, i) => ({ where: `옛 글 ${i + 1}`, group: 0, text }));
    const weak = BADUK_SET_TERMS.filter((t) => t.term === "약한 돌");
    expect(earlyUses(old, weak)).toEqual([
      "약한 돌: 옛 글 1에서 먼저 씀(뜻은 옛 글 2)",
    ]);
  });
});
