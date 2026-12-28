import {
  type Card,
  createScenario,
  type MatchState,
  presetRules,
  step,
  viewOf,
} from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { FRIEND_PLAY_LESSON_ID } from "./friend-play-lessons";
import { LESSONS } from "./lessons";
import RECORD_A from "./reveal-pairs-a.json";
import RECORD_B from "./reveal-pairs-b.json";
import {
  revealPairsSourceCount,
  revealPairsSourceHash,
} from "./reveal-pairs-hash-suite";
import {
  REVEAL_IDS,
  REVEAL_PAIRS,
  type RevealId,
  type RevealPair,
  revealed,
  secondTurn as startOfSecondTurn,
} from "./reveal-pairs-suite";

/**
 * 프렌드(1번)가 첫 턴에 ♥Q로 이겨 점수 카드를 앞에 쌓았고, 둘째 턴의 선이다. 프렌드 카드는 마이티 ♠A이고 아직 손에 있다.
 * 프렌드가 점수를 따면 드러나는 규칙(`onScore`)이면 첫 턴이 끝나며 드러난다
 */
function secondTurn(onScore: boolean): MatchState {
  let state = createScenario({
    rules: { ...presetRules("standard5"), revealFriendOnScore: onScore },
    phase: "play",
    declarer: 0,
    goal: { kiruda: "D", score: 13 },
    friend: { kind: "card", card: "SA" },
    leader: 0,
    trickIndex: 0,
    hands: [
      ["H3", "DA", "DK", "DQ", "DJ", "D10", "S3", "S4", "C2", "C4"],
      ["HQ", "SA", "S5", "S6", "C5", "C6", "C7", "D2", "D3", "H2"],
      ["H4", "HK", "S7", "S8", "S9", "C8", "C9", "D4", "D5", "S2"],
      ["H5", "H6", "SJ", "S10", "SQ", "C10", "CJ", "D6", "D7", "D8"],
      ["H7", "H8", "H9", "HJ", "SK", "CQ", "CK", "CA", "D9", "JK"],
    ],
    discarded: ["H10", "HA", "C3"],
  });
  for (const card of ["H3", "HQ", "H4", "H5", "H7"] as const)
    state = play(state, card);
  return state;
}

function play(state: MatchState, card: Card): MatchState {
  const result = step(state, state.round.turn as number, {
    type: "play",
    card,
  });
  if (!result.ok) throw new Error(`${card}: ${result.error}`);
  return result.state;
}

describe("프렌드의 정체만 알린 상태", () => {
  it("엔진이 점수를 딴 프렌드를 드러낸 상태와 같다(규칙 이름표만 빼고)", () => {
    const hidden = secondTurn(false);
    // 치울 점수 카드가 있는 판이어야 더미까지 견준 것이 된다
    expect(hidden.round.pointPiles[1]).toEqual(["HQ"]);
    const byEngine = secondTurn(true);
    expect(byEngine.round.friendRevealed).toBe(true);
    expect({ ...revealed(hidden), rules: null }).toEqual({
      ...byEngine,
      rules: null,
    });
  });

  it("그 뒤 프렌드 카드를 내면, 알리지 않은 판에서 낸 것과 같은 상태가 된다", () => {
    const hidden = secondTurn(false);
    expect(play(revealed(hidden), "SA")).toEqual(play(hidden, "SA"));
  });

  it("다른 사람들은 프렌드가 누구인지만 더 알고, 원래 상태는 그대로다", () => {
    const hidden = secondTurn(false);
    const before = viewOf(hidden, 2);
    const after = viewOf(revealed(hidden), 2);
    expect({ friend: before.friend, shown: before.friendRevealed }).toEqual({
      friend: null,
      shown: false,
    });
    expect({ friend: after.friend, shown: after.friendRevealed }).toEqual({
      friend: 1,
      shown: true,
    });
    expect(after.hand).toEqual(before.hand);
    expect(hidden.round.friendRevealed).toBe(false);
  });

  it("이미 드러났으면 멈춘다", () => {
    expect(() => revealed(secondTurn(true))).toThrow("숨은 프렌드가 없다");
  });
});

describe("알린 판과 숨긴 판의 비교를 말하는 쪽", () => {
  type Record = {
    source: string;
    rounds: number;
    pairs: { [id in RevealId]: RevealPair[] };
  };
  const A = RECORD_A as unknown as Record;
  const B = RECORD_B as unknown as Record;
  /** 알린 판과 숨긴 판의 평균, 그 차와 표준 오차 */
  const statsOf = (pairs: readonly RevealPair[]) => {
    const mean = (of: (p: RevealPair) => number) =>
      pairs.reduce((sum, p) => sum + of(p), 0) / pairs.length;
    const diff = mean(([, shown, hidden]) => shown - hidden);
    const variance = mean(([, s, h]) => (s - h - diff) ** 2);
    return {
      shown: mean((p) => p[1]),
      hidden: mean((p) => p[2]),
      diff,
      se: Math.sqrt(variance / (pairs.length - 1)),
    };
  };
  const steps = LESSONS.find((l) => l.id === FRIEND_PLAY_LESSON_ID)?.steps;
  const [page] = (steps ?? []).flatMap((s) =>
    s.kind === "explain" && s.title === "프렌드가 누구인지 알린 판과 숨긴 판"
      ? [s]
      : [],
  );
  if (!page) throw new Error("비교하는 쪽이 없다");
  const text = page.body.join(" ");

  it("기록은 지금 소스 지문으로 만든 것이다(다르면 reveal-pairs.strength.ts를 GROUP=a·b와 UPDATE=1로 다시 돌린다. 수가 그대로면 restamp.strength.ts)", () => {
    expect(revealPairsSourceCount()).toBeGreaterThan(30);
    for (const record of [A, B]) {
      expect(record.source).toBe(revealPairsSourceHash());
      expect(record.rounds).toBe(REVEAL_PAIRS.rounds);
      expect(Object.keys(record.pairs)).toEqual(REVEAL_IDS);
      for (const pairs of Object.values(record.pairs))
        expect(pairs).toHaveLength(REVEAL_PAIRS.rounds);
    }
  });

  it("표의 평균은 두 묶음을 합친 기록과 같고, 판 수와 조건도 재는 법과 같다", () => {
    const row = (name: string, id: RevealId) => {
      const { shown, hidden } = statsOf([...A.pairs[id], ...B.pairs[id]]);
      return [name, `${shown.toFixed(1)}장`, `${hidden.toFixed(1)}장`];
    };
    expect(page.table?.rows).toEqual([
      row("마이티", "mighty"),
      row("조커", "joker"),
    ]);
    expect(page.table?.columns).toEqual(["프렌드 카드", "알린 판", "숨긴 판"]);
    expect(page.table?.caption).toContain(
      `공약 13으로 ${2 * REVEAL_PAIRS.rounds}판씩`,
    );
  });

  it("알린 때와 뺀 판을 재는 법대로 말한다", () => {
    const [seed] = A.pairs.mighty[0] as RevealPair;
    const { round } = startOfSecondTurn("mighty", seed) as MatchState;
    expect(round.trickIndex).toBe(1);
    expect(round.hands[round.friend as number]).toContain("SA");
    expect(text).toContain("둘째 턴을 시작할 때 프렌드가 누구인지 모두에게");
    expect(text).toContain(
      "알릴 때 프렌드 카드는 아직 프렌드의 손에 있었고, 그 뒤에는 두 번 모두 컴퓨터가 고른 대로 냈어요.",
    );
    expect(page.table?.caption).toContain("여당이 한 판에 얻은");
    expect(page.table?.caption).toContain(
      "첫 턴에 나온 판은 이미 프렌드가 드러나서 뺐어요",
    );
  });

  it("뚜렷한 차이가 없다는 말은, 어느 카드도 두 묶음이 함께 표준 오차의 세 배를 넘지 않아 할 수 있다", () => {
    expect(text).toContain("뚜렷한 차이가 없었어요");
    for (const id of REVEAL_IDS) {
      const [a, b] = [statsOf(A.pairs[id]), statsOf(B.pairs[id])];
      const clear =
        [a, b].every((s) => Math.abs(s.diff) > 3 * s.se) &&
        Math.sign(a.diff) === Math.sign(b.diff);
      expect(clear, id).toBe(false);
    }
  });

  it("숨기지 말라거나 숨겨도 소용없다고 하지 않고, 컴퓨터의 한계와 사람끼리는 다를 수 있음을 함께 말한다", () => {
    expect(page.body[0]).toContain(
      "**정체를 숨기는 것이 이로운지는 뚜렷하지 않아요.**",
    );
    const last = steps?.at(-1);
    expect(last?.kind === "explain" && last.body.join(" ")).toContain(
      "정체를 숨기는 것이 이로운지는 뚜렷하지 않으니",
    );
    expect(text).not.toContain("아끼지는 않아요");
    expect(text).toContain("서툴렀을 수도 있어서");
    expect(text).toContain(
      "사람끼리 둘 때 숨기는 것이 이로운지는 알 수 없어요",
    );
    expect(text).not.toMatch(/소용없|괜찮|상관없/);
  });
});
