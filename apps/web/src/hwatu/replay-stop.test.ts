// @vitest-environment node
/**
 * 화투 암호화방의 다시 계산은 다음 판 패를 모를 때만 멈추고, 정직한 방장이라면 남기지 않는 행동이 기록에 있으면 방장을
 * 짚는다
 */
import { checkHwatuReplay, NOT_ROUND_END } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { GOSTOP3_RULES } from "@game/gostop-engine";
import { minhwatuBeginnerBot } from "@game/minhwatu-ai";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { describe, expect, it } from "vitest";

import { gostopFair } from "@/gostop/fair";
import { gostopKit } from "@/gostop/kit";
import { minhwatuFair } from "@/minhwatu/fair";
import { minhwatuKit } from "@/minhwatu/kit";
import { nyrongppongFair } from "@/nyrongppong/fair";
import { nyrongppongKit } from "@/nyrongppong/kit";

import { simulateCardTable } from "./card-table-sim";

const GAMES = [
  {
    name: "고스톱",
    kit: gostopKit,
    spec: gostopFair,
    rules: { ...GOSTOP3_RULES, rounds: 2 },
    bot: gostopBeginnerBot,
  },
  {
    name: "민화투",
    kit: minhwatuKit,
    spec: minhwatuFair,
    rules: { ...MINHWATU_RULES, rounds: 2 },
    bot: minhwatuBeginnerBot,
  },
  {
    name: "나이롱뽕",
    kit: nyrongppongKit,
    spec: nyrongppongFair,
    rules: { ...NYRONGPPONG_RULES, rounds: 2 },
    bot: nyrongppongBeginnerBot,
  },
];

describe.each(GAMES)("$name", ({ kit, spec, rules, bot }) => {
  const seed = 1;
  const played = () => {
    const sim = simulateCardTable({ kit, spec, rules, seed, bot } as never);
    /** 둘째 판을 시작한 행동의 자리 */
    const opening = sim.steps.findIndex(
      (s) => spec.roundOf(s.state as never) === 2,
    );
    const replay = (log: readonly unknown[], rounds: number) =>
      checkHwatuReplay(
        spec as never,
        rules,
        seed,
        log as never,
        new Map([...sim.deals].filter(([round]) => round <= rounds)) as never,
      );
    return { log: sim.log, opening, replay };
  };

  it("둘째 판 패를 모르면 그 판을 시작하는 행동에서 멈춘다", () => {
    const { log, opening, replay } = played();
    expect(opening).toBeGreaterThan(0);
    expect(replay(log, 1)).toMatchObject({ ok: true, upTo: opening });
  });

  it.each([
    ["둘째 판 패를 몰라도", 1],
    ["패를 모두 알아도", 2],
  ])("%s 엔진이 읽지 못하는 행동이 있으면 방장을 짚는다", (_name, rounds) => {
    const { log, opening, replay } = played();
    const broken = log.with(opening, { seat: 1, action: null } as never);
    expect(replay(broken, rounds)).toEqual({
      ok: false,
      index: opening,
      seat: 0,
      reason: "방장 기록에 규칙에 없는 행동이 있어요.",
    });
  });

  it("끝나지 않은 판에 「계속」이 있으면 누른 사람이 아니라 방장을 짚는다", () => {
    const { log, replay } = played();
    const early = log.with(1, {
      seat: 1,
      action: { type: "continue" },
    } as never);
    expect(replay(early, 2)).toEqual({
      ok: false,
      index: 1,
      seat: 0,
      reason: NOT_ROUND_END,
    });
  });
});
