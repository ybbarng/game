// @vitest-environment node
import {
  evaluateHeartsPlays,
  heartsNormalBot,
  moonHopeful,
} from "@game/hearts-ai";
import {
  createMatch,
  type MatchState,
  type PlayerView,
  step,
  viewOf,
  WINDOWS_RULES,
} from "@game/hearts-engine";
import { describe, expect, it } from "vitest";

import { signed } from "@/review/commentary";
import { commentaryLines, commentaryProblems } from "@/review/tone";

import { explainHearts } from "./commentary";

const name = (seat: number) => `P${seat}`;

/** 실제 판을 중수 봇으로 두어 조건이 맞을 때까지 간다 */
function playUntil(done: (state: MatchState) => boolean): MatchState {
  let state = createMatch({ rules: WINDOWS_RULES, seed: 3 }).state;
  for (let guard = 0; guard < 400 && !done(state); guard++) {
    const seat = [0, 1, 2, 3].find((s) => viewOf(state, s).decision) ?? 0;
    const result = step(
      state,
      seat,
      heartsNormalBot.decide(viewOf(state, seat), { seed: guard }),
    );
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  }
  return state;
}

/** 중수 넷이 `seed` 판을 `steps`걸음 둔 자리에서, 그 차례인 사람이 `card`를 냈을 때의 해설 */
function explainAt(
  { seed, steps }: { seed: number; steps: number },
  card: string,
  rules = WINDOWS_RULES,
) {
  let state = createMatch({ rules, seed }).state;
  const turn = () =>
    [0, 1, 2, 3].find((s) => viewOf(state, s).decision) as number;
  for (let i = 0; i < steps; i++) {
    const seat = turn();
    const action = heartsNormalBot.decide(viewOf(state, seat), { seed: i });
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(result.error);
    state = result.state;
  }
  const view = viewOf(state, turn());
  const next = { seat: view.seat, action: { type: "play", card } };
  const commentary = explainHearts(state, next, null, 1, name);
  return { view, commentary, text: commentary.reasons.join(" ") };
}

/** 문 슛을 빼고 셈했을 때 가장 좋은 카드보다 얼마나 손해인가 */
function plainLoss(view: PlayerView, card: string): number {
  const values = evaluateHeartsPlays(view, { seed: 1 }, 30) ?? [];
  const mine = values.find((v) => v.card === card)?.mean ?? Number.NaN;
  return Math.max(...values.map((v) => v.mean)) - mine;
}

/** 2턴, 문 슛을 노려 볼 만한 사람이 선이다. ♠2로 시작해 문 슛을 노리는 것이 가장 좋다 */
const AIM = { seed: 175, steps: 8 };
/** 5턴, P1이 나온 점수를 모두 먹었다. P0이 ♠A로 이 턴의 하트 두 장을 먹으면 P1의 문 슛이 막힌다 */
const STOP = { seed: 735, steps: 23 };
/** 4턴, 문 슛을 노려 볼 만한 패지만 평소처럼 ♠Q를 버리는 것이 가장 좋다. ♠7만은 문 슛을 노릴 때의 평균이 더 높다 */
const CALM = { seed: 784, steps: 19 };

describe("하트 다시 보기 해설: 문 슛", () => {
  it("문 슛을 노린 수를 고수처럼 셈한다", () => {
    const { view, commentary, text } = explainAt(AIM, "S2");
    // 문 슛을 빼고 셈하면 나쁜 수(4점 넘게 손해)가 되는 자리다
    expect(plainLoss(view, "S2")).toBeGreaterThan(4);
    expect(commentary.verdict).toBe("good");
    expect(text).toContain("문 슛을 노려 볼 만한 패예요.");
    expect(text).toContain("120가지로 추측해");
    expect(text).toContain("♠2는 문 슛을 노리면 평균 ");
  });

  it("남의 문 슛을 막으려고 점수를 먹은 수를 고수처럼 셈한다", () => {
    const { view, commentary, text } = explainAt(STOP, "SA");
    // 문 슛을 빼고 셈하면 아쉬운 수(1.5점 넘게 손해)가 되는 자리다
    expect(plainLoss(view, "SA")).toBeGreaterThan(1.5);
    expect(commentary.verdict).toBe("good");
    expect(text).toContain(
      "지금까지 하트나 ♠Q를 먹은 사람은 P1뿐이에요. 그래서 P1이 문 슛을 노린다고 보고 셈했어요.",
    );
    expect(text).toContain("30가지로 추측해");
  });

  it("막을 수 있는데 막지 않은 수는 아쉬운 수나 나쁜 수다", () => {
    const { commentary, text } = explainAt(STOP, "S4");
    // 추측 1,000가지로 본 손해가 3.3점이라 둘의 경계(4점)에 가깝다
    expect(["slip", "bad"]).toContain(commentary.verdict);
    expect(text).toContain("가장 좋은 카드는 ♠A예요");
  });

  it("노려 볼 만한 패여도 평소처럼 두는 것이 나으면 고수처럼 문 슛을 셈에 넣지 않는다", () => {
    const { view, text } = explainAt(CALM, "S7");
    expect(moonHopeful(view)).toBe(true);
    const plain = evaluateHeartsPlays(view, { seed: 1 }, 120);
    const mean = plain?.find((v) => v.card === "S7")?.mean as number;
    expect(text).toContain(`♠7은 평균 ${signed(mean)}점이에요`);
    expect(text).toContain("가장 좋은 카드는 ♠Q예요");
    expect(text).not.toContain("문 슛");
  });

  it("다른 후보 가운데 문 슛을 노릴 때의 평균인 카드를 밝힌다", () => {
    const { text } = explainAt(AIM, "S7");
    expect(text).toMatch(/다른 후보: ♠2 \+\d+\.\d\(문 슛을 노릴 때\), ◆A −\d/);
  });

  it("문 슛 해설도 해요체 문장이나 꼬리표다", () => {
    const lines = [
      explainAt(AIM, "S2"),
      explainAt(STOP, "SA"),
      explainAt(STOP, "S4"),
      explainAt(CALM, "S7"),
    ].flatMap(({ commentary }) => commentaryLines(commentary));
    expect(commentaryProblems(lines)).toEqual([]);
  });

  it("문 슛이 없는 규칙에서는 문 슛을 말하지도 셈하지도 않는다", () => {
    const off = { ...WINDOWS_RULES, moon: "off" as const };
    for (const [at, card] of [
      [AIM, "S2"],
      [STOP, "SA"],
    ] as const) {
      const { view, text } = explainAt(at, card, off);
      const plain = evaluateHeartsPlays(view, { seed: 1 }, 30);
      const mean = plain?.find((v) => v.card === card)?.mean as number;
      expect(text).not.toContain("문 슛");
      expect(text).toContain(`평균 ${signed(mean)}점이에요`);
    }
  });
});

describe("하트 다시 보기 해설", () => {
  it("넘기기 단계는 방향과 넘길 카드 요령을 말한다", () => {
    const state = playUntil(() => true);
    const action = heartsNormalBot.decide(viewOf(state, 0), { seed: 1 });
    const c = explainHearts(state, { seat: 0, action }, null, 1, name);
    expect(c.situation[0]).toContain("넘기기 단계");
    expect(c.verdict).toBeNull();
  });

  it("낼 카드가 하나뿐이면 셈하지 않고 그렇게만 말한다", () => {
    const state = playUntil((s) => s.round.phase === "play");
    const seat = [0, 1, 2, 3].find((s) => viewOf(state, s).decision) as number;
    const action = { type: "play", card: "C2" };
    const c = explainHearts(state, { seat, action }, null, 1, name);
    expect(c.reasons).toEqual(["낼 수 있는 카드가 하나뿐이에요."]);
    expect(c.verdict).toBeNull();
    expect(c.expert).toEqual(action);
  });

  it("카드 내기: 카드마다 평균 점수를 견주고, 턴이 끝나면 누가 먹었는지 말한다", () => {
    const state = playUntil(
      (s) =>
        s.round.phase === "play" &&
        s.round.trickIndex === 3 &&
        (s.round.trick?.plays.length ?? 0) === 3,
    );
    const seat = state.round.turn as number;
    const action = heartsNormalBot.decide(viewOf(state, seat), { seed: 1 });
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(result.error);
    const c = explainHearts(state, { seat, action }, result.state, 1, name);
    expect(c.situation[0]).toContain("4/13턴");
    expect(c.reasons.join(" ")).toContain("이 턴은");
  });
});
