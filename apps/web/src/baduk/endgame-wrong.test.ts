// 끝내기 문제에서 표시된 곳 밖에 두었을 때의 안내. 표시된 곳 밖의 수는 정답과 점수가 같은 것도 있어
// (선수 끝내기 2번 F2, 6번 D2), 점수나 선수·후수를 말하면 거짓이 될 수 있다
import { describe, expect, it } from "vitest";

import { endgameWrong } from "./endgame-wrong";
import { BADUK_PUZZLE_SETS } from "./puzzles";
import { puzzleState, solutionOf, spotsOf } from "./study";

const ENDGAMES = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
  p.kind === "endgame" ? [p] : [],
);

/** 물음이 곳을 부르는 글: 「끝내기가 두 곳(A·B) 남았어요」 */
const NAMES: Record<number, string> = { 2: "A·B", 3: "A·B·C", 4: "A·B·C·D" };

describe("표시된 곳 밖에 둔 끝내기의 안내", () => {
  it("모든 끝내기 묶음에서 밖에 두었다고만 말하고 표시된 곳 가운데서 고르라고 한다", () => {
    const modes = new Set<string>();
    for (const p of ENDGAMES) {
      const spots = spotsOf(p);
      const names = NAMES[spots.length] as string;
      const outside = puzzleState(p).board.flatMap((c, at) =>
        c === 0 && !spots.flat().includes(at) ? [at] : [],
      );
      expect(outside.length, p.id).toBeGreaterThan(0);
      for (const at of outside)
        expect(endgameWrong(p, at), `${p.id} ${at}`).toEqual({
          text: `${names} 밖에 뒀어요.`,
          hint: `${names} 가운데 한 곳에 둬요.`,
        });
      modes.add(p.mode);
    }
    expect([...modes].sort()).toEqual([
      "bigger",
      "compare",
      "double",
      "four",
      "four-reverse",
      "reverse",
      "sente",
    ]);
  });

  it("표시된 곳 안의 수에는 밖에 두었다고 하지 않는다", () => {
    for (const p of ENDGAMES)
      for (const at of spotsOf(p).flat())
        if (at !== solutionOf(p))
          expect(endgameWrong(p, at)?.text ?? "", `${p.id} ${at}`).not.toMatch(
            /밖/,
          );
  });
});
