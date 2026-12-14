// 끝내기 「남은 기물로 외통할 수 있나」 연습 확인(endgame-practice-suite.ts): 차와 졸, 마와 졸
import { type JanggiState, step } from "@game/janggi-engine";
import { describe, expect, it } from "vitest";

import { ENDGAME_PRACTICES, practiceTests } from "./endgame-practice-suite";
import {
  endgameDefense,
  endgameVerdict,
  judgeMove,
  parseMove,
  puzzleState,
} from "./study";

practiceTests(["R+P/0 score", "N+P/0 score"]);

describe("끝내기 연습: 한의 받기로 판이 점수로 끝나는 수", () => {
  // 마와 졸, 한 궁 26(endgame-13). 졸을 54↔53으로 오가면 외통하는 길은 지키지만 같은 판이 되풀이된다
  const p = ENDGAME_PRACTICES.find((x) => x.id === "endgame-13");
  if (!p) throw new Error("endgame-13이 없다");

  it("졸을 앞뒤로 오가면, 한의 받기로 같은 판이 세 번 되기 직전의 내 수를 틀린 수로 판정해 판이 이어지는 동안 멈춘다", () => {
    let state: JanggiState = puzzleState(p);
    const verdicts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const move = parseMove(i % 2 === 0 ? "54-53" : "53-54");
      const verdict = endgameVerdict(state, move, p.rule);
      verdicts.push(verdict);
      if (verdict !== "next") break;
      expect(judgeMove(p, state, move, i)).toBe("next");
      const mine = step(state, 0, { type: "move", ...move });
      if (!mine.ok) throw new Error(mine.error);
      const reply = step(mine.state, 1, endgameDefense(mine.state, p.rule));
      if (!reply.ok) throw new Error(reply.error);
      state = reply.state;
      expect(state.phase).toBe("play");
    }
    // 다섯 번은 판이 이어지고, 여섯째 수는 한이 받으면 같은 판이 세 번째가 된다
    expect(verdicts).toEqual(["next", "next", "next", "next", "next", "ended"]);
    expect(judgeMove(p, state, parseMove("53-54"), 5)).toBe("wrong");
  });

  it("한의 받기가 두 편 합쳐 200수째면 그 앞 내 수를 틀린 수로 판정한다", () => {
    const start = puzzleState(p);
    // 두 편이 198수를 둔 것으로 둔다(차례는 그대로 초). 내 수가 199수째, 한의 받기가 200수째다
    const late: JanggiState = {
      ...start,
      played: Array.from({ length: 198 }, (_, i) => ({
        side: i % 2 === 0 ? ("c" as const) : ("h" as const),
        pass: true as const,
      })),
    };
    const move = parseMove(p.solution);
    expect(endgameVerdict(start, move, p.rule)).toBe("next");
    expect(endgameVerdict(late, move, p.rule)).toBe("ended");
    expect(judgeMove(p, late, move, 0)).toBe("wrong");
  });
});
