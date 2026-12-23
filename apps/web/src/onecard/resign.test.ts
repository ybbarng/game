// @vitest-environment jsdom
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { beforeEach, describe, expect, it } from "vitest";

import { resultsOf } from "@/stats/outcome";
import { loadStats } from "@/stats/records";

import { onecardKit, summarizeOnecard } from "./kit";
import { useOnecard } from "./store";

const RULES = { ...STANDARD_ONECARD_RULES, players: 3 };

describe("원카드 혼자 하기 기권", () => {
  beforeEach(() => {
    localStorage.clear();
    useOnecard.getState().leave();
  });

  it("장수가 같거나 적어도 꼴찌로 끝나고, 내 기록에 진 판으로 남는다", () => {
    useOnecard.getState().newGame({ rules: RULES, level: 0, seed: 7 });
    useOnecard.getState().resign();

    const view = useOnecard.getState().view;
    expect(view?.phase).toBe("over");
    expect(view?.resigned).toBe(0);
    expect(view?.result?.ranks[0]).toBe(3);
    expect(view?.result?.order.at(-1)).toBe(0);

    const { rounds, games } = loadStats();
    expect(rounds.map((r) => r.data)).toMatchObject([{ rank: 3, out: false }]);
    expect(games.map((g) => g.data)).toMatchObject([
      { rank: 3, won: false, retired: false },
    ]);
    expect(summarizeOnecard(rounds, games)).toMatchObject({
      games: 1,
      wins: 0,
      recent: [-1],
    });
    expect(
      resultsOf(onecardKit.stats.result, { rounds, games }).map(
        (r) => r.outcome,
      ),
    ).toEqual(["loss"]);
  });

  it("기록을 처음부터 다시 돌려도 같은 결과가 나온다", () => {
    useOnecard.getState().newGame({ rules: RULES, level: 0, seed: 7 });
    useOnecard.getState().resign();
    const local = useOnecard.getState().local;
    if (!local) throw new Error("대국이 없다");
    const saved = local.save();
    expect(saved.log.at(-1)).toEqual({ seat: 0, action: { type: "resign" } });
    const again = onecardKit.replay(
      saved.rules,
      saved.seed,
      saved.log,
      undefined,
    );
    if (!again.ok) throw new Error(again.error);
    expect(onecardKit.viewOf(again.state, 0).result).toEqual(
      useOnecard.getState().view?.result,
    );
  });

  it("예전에 기권해 `retire`로 끝난 기록은 순위가 그대로다", () => {
    const { state } = onecardKit.createMatch(RULES, 7, undefined);
    const again = onecardKit.replay(
      RULES,
      7,
      [{ seat: 0, action: { type: "retire" } }],
      undefined,
    );
    if (!again.ok) throw new Error(again.error);
    const result = onecardKit.viewOf(again.state, 0).result;
    // 나눠 받은 장수가 모두 같아 모두 1등이다
    expect(new Set(state.hands.map((h) => h.length)).size).toBe(1);
    expect(result?.ranks).toEqual([1, 1, 1]);
  });
});
