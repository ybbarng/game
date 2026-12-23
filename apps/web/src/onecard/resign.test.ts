// @vitest-environment jsdom
import {
  createOnecardScenario,
  type OnecardState,
  STANDARD_ONECARD_RULES,
} from "@game/onecard-engine";
import { beforeEach, describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";
import { resultsOf } from "@/stats/outcome";
import { loadStats } from "@/stats/records";

import { onecardBotFor, toKitBot } from "./bots";
import { onecardKit, summarizeOnecard } from "./kit";
import { type OnecardLocalMatch, useOnecard } from "./store";

const RULES = { ...STANDARD_ONECARD_RULES, players: 3 };

describe("원카드 혼자 하기 기권", () => {
  beforeEach(() => {
    localStorage.clear();
    useOnecard.getState().leave();
  });

  /** 셋이 하는 판의 한 장면(0번이 나)에 저장·기록까지 붙은 혼자 하기 */
  function openScene(change: (state: OnecardState) => void) {
    const state = createOnecardScenario({
      hands: [[], ["H9", "H8"], ["S9"]],
      pile: ["H5"],
      turn: 1,
    });
    change(state);
    const local: OnecardLocalMatch = new LocalMatch({
      kit: onecardKit,
      rules: state.rules,
      seed: 7,
      humanSeats: [0, 1, 2],
      bot: toKitBot(onecardBotFor(0)),
      initialState: state,
    });
    useOnecard
      .getState()
      .attachOnline(
        local,
        ["나", "민준", "서연"],
        { game: "onecard", mode: "solo", key: "solo:7" },
        () => true,
      );
    useOnecard.setState({ local });
  }

  it.each([
    [
      "1등으로 다 낸",
      "finished",
      { rank: 1, out: true, bankrupt: false },
      true,
    ],
    ["파산한", "bankrupt", { rank: 3, out: false, bankrupt: true }, false],
  ] as const)(
    "이미 %s 뒤에 기권하면 정해진 순위로 끝나고 그 순위가 내 기록에 남는다",
    (_, how, round, won) => {
      openScene((s) => s[how].push(0));
      useOnecard.getState().resign();

      const view = useOnecard.getState().view;
      expect(view?.phase).toBe("over");
      expect(view?.resigned).toBeUndefined();
      expect(view?.result?.ranks[0]).toBe(round.rank);
      const { rounds, games } = loadStats();
      expect(rounds.map((r) => r.data)).toMatchObject([round]);
      expect(games.map((g) => g.data)).toMatchObject([
        { rank: round.rank, won, retired: false },
      ]);
    },
  );

  it("기권을 받지 않으면 까닭을 알린다", () => {
    openScene((s) => {
      s.fair = true;
    });
    useOnecard.getState().resign();
    expect(useOnecard.getState().view?.phase).not.toBe("over");
    expect(useOnecard.getState().notice).toBe("이 방에서는 기권할 수 없어요.");
  });

  it("장수가 모두 같아도 꼴찌로 끝나고, 내 기록에 진 판으로 남는다", () => {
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
