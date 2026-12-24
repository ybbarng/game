// @vitest-environment node
import { WINDOWS_RULES } from "@game/hearts-engine";
import { type MatchState, presetRules } from "@game/mighty-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { mightyKit } from "@/game/mighty-kit";
import { heartsKit } from "@/hearts/kit";
import { onecardKit } from "@/onecard/kit";

import { BEST_WORDS, bestSaid } from "./commentary";
import { boardExpert, stepSeed } from "./expert-move";
import type { AnyKit } from "./replay-table";

const name = (seat: number) => `P${seat}`;

interface Step {
  index: number;
  state: unknown;
  next: { seat: number; action: unknown };
  after: unknown;
  /** 그 자리 화면의 결정 종류 */
  kind: string | undefined;
}

/** 중수끼리 실제로 두며 걸음마다 다시 보기와 같은 재료(걸음 번호, 둔 수, 둔 뒤 상태)를 모은다 */
function walk(kit: AnyKit, rules: unknown, seed: number, steps: number) {
  const out: Step[] = [];
  let state = kit.createMatch(rules, seed).state;
  for (let index = 0; index < steps; index++) {
    const seat = kit.pendingSeats(state)[0];
    if (seat === undefined) break;
    const view = kit.viewOf(state, seat) as {
      decision?: { kind?: string } | null;
    };
    if (!view.decision) break;
    const bot = kit.botFor?.(1);
    if (!bot) throw new Error("컴퓨터가 없는 게임");
    const next = {
      seat,
      action: bot.decide(view, { seed: seed * 7919 + index }),
    };
    const result = kit.step(state, seat, next.action);
    if (!result.ok) throw new Error(`${index}걸음: ${result.error}`);
    out.push({
      index,
      state,
      next,
      after: result.state,
      kind: view.decision.kind,
    });
    state = result.state;
  }
  return out;
}

/** 다시 보기 화면과 같은 차례: 해설을 내고, 상황판 고수 수를 고른다 */
function review(kit: AnyKit, step: Step) {
  const commentary = kit.review.explain(
    step.state,
    step.next,
    step.after,
    stepSeed(step.index),
    name,
  );
  const board = boardExpert(kit, step.state, step.next, commentary, step.index);
  return { commentary, board };
}

/**
 * 해설 글과 상황판이 같은 수를 말하는지: 해설이 둔 수가 가장 좋다고 하면 상황판도 둔 수,
 * 다른 수가 가장 좋다고 하면 「가장 좋은 수는 」 바로 뒤가 상황판의 수다(글은 해설과 같은 상수 `BEST_WORDS`로 읽는다).
 * 견준 걸음 수도 갈래마다 센다(글을 못 찾아 아무것도 견주지 않고 지나가지 않게)
 */
function compare(kit: AnyKit, steps: readonly Step[]) {
  const problems: string[] = [];
  const compared = { played: 0, other: 0 };
  for (const step of steps) {
    const { commentary, board } = review(kit, step);
    const text = commentary.reasons.join(" ");
    const said = bestSaid(text);
    if (said === null) continue;
    compared[said]++;
    const shown = kit.review.describe(board, step.state);
    const actual = kit.review.describe(step.next.action, step.state);
    if (said === "played" && shown !== actual)
      problems.push(
        `${step.index}걸음: 해설은 둔 수(${actual})가 가장 좋다는데 상황판 ${shown}`,
      );
    // 마이티 해설은 조커로 낼 때 지정 무늬를 이름에 붙이지 않는다(상황판은 「조커 (◆ 지정)」)
    const label = shown.replace(/ \(. 지정\)$/, "");
    if (
      said === "other" &&
      !Object.values(BEST_WORDS.other).some((w) => text.includes(w + label))
    )
      problems.push(`${step.index}걸음: 상황판 ${shown}, 해설: ${text}`);
  }
  return { problems, compared };
}

describe("다시 보기 상황판 「고수라면:」은 해설이 견준 수와 같다", () => {
  it("마이티: 카드 내기 걸음마다 상황판 고수 수가 해설의 가장 좋은 수다", () => {
    const steps = walk(mightyKit as AnyKit, presetRules("standard5"), 3, 40)
      .filter((s) => s.kind === "play")
      .slice(0, 12);
    expect(steps.length).toBe(12);
    const { problems, compared } = compare(mightyKit as AnyKit, steps);
    expect(problems).toEqual([]);
    expect(compared.played).toBeGreaterThan(0);
    expect(compared.other).toBeGreaterThan(0);
  });

  it("하트: 카드 내기 걸음마다 상황판 고수 수가 해설의 가장 좋은 카드다", () => {
    const steps = walk(heartsKit as AnyKit, WINDOWS_RULES, 2, 40)
      .filter((s) => s.kind === "play")
      .slice(0, 16);
    expect(steps.length).toBe(16);
    const { problems, compared } = compare(heartsKit as AnyKit, steps);
    expect(problems).toEqual([]);
    expect(compared.played).toBeGreaterThan(0);
    expect(compared.other).toBeGreaterThan(0);
  });

  it("마이티 공약: 가망 없는 패면 상황판도 해설처럼 포기를 보인다", () => {
    const step = walk(mightyKit as AnyKit, presetRules("standard5"), 3, 10)
      .filter((s) => s.kind === "election")
      .map((s) => ({ s, r: review(mightyKit as AnyKit, s) }))
      .find(({ r }) =>
        r.commentary.reasons.join(" ").includes("출마할 패가 아니에요"),
      );
    if (!step) throw new Error("가망 없는 패가 없다");
    expect(
      mightyKit.review.describe(step.r.board, step.s.state as MatchState),
    ).toBe("포기");
  });

  it("둘이 하는 마이티의 공약은 고수와 견주지 않는다", () => {
    const steps = walk(
      mightyKit as AnyKit,
      presetRules("standard2"),
      3,
      40,
    ).filter((s) => s.kind === "election");
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      const { commentary, board } = review(mightyKit as AnyKit, step);
      expect(commentary).toMatchObject({ verdict: null, reasons: [] });
      expect(commentary.situation).toHaveLength(1);
      expect(board).toBeNull();
    }
  });

  it("원카드: 해설이 수를 말하지 않는 걸음은 같은 걸음 씨앗으로 고수를 돌린다", () => {
    const kit = onecardKit as AnyKit;
    const step = walk(kit, STANDARD_ONECARD_RULES, 1, 3)[2];
    if (!step) throw new Error("걸음이 없다");
    const { commentary, board } = review(kit, step);
    expect(commentary.expert).toBeUndefined();
    const view = kit.viewOf(step.state, step.next.seat);
    expect(board).toEqual(
      kit.botFor?.(2).decide(view, { seed: stepSeed(step.index) }),
    );
  });
});
