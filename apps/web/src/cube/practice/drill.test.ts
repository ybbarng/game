import { type CubeMove, parseMoves } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import { goalMet } from "../learn/judge";
import { DrillSession } from "./drill";

const open = (stage: string, pick: string, seed = 7) =>
  DrillSession.open(stage, pick, seed) as DrillSession;

/**
 * 고른 공식(앞 돌리기 포함)을 시각 t0부터 100ms 간격으로, 통과할 때까지 친다(PLL은 끝 윗면 돌리기 전에 통과할 수 있다).
 * 통과한 시각과 그때까지 둔 수(큐브 돌리기 빼고)
 */
function playFollow(d: DrillSession, t0: number) {
  let t = t0;
  let moves = 0;
  for (const tok of [...d.followTokens]) {
    for (const m of parseMoves(d.n, tok) as CubeMove[]) d.input(m, t);
    if (!/^[xyz]/.test(tok)) moves += 1;
    if (d.phase === "passed") return { t, moves };
    t += 100;
  }
  throw new Error("공식대로 쳐도 통과하지 않음");
}

describe("상황 반복 연습 진행기", () => {
  it("모르는 단계·상황이면 열지 않는다", () => {
    expect([
      DrillSession.open("없는-단계", "", 1),
      DrillSession.open("pll", "없는-상황", 1),
    ]).toEqual([null, null]);
  });

  it("고른 공식대로 치면 한 번 통과하고, 첫 수부터의 시간과 수를 낸다. 그 뒤 수는 다시 알리지 않는다", () => {
    const d = open("pll", "pll-t");
    d.takeEvents();
    expect(d.setFollow(0)).toBe(true);
    const done = playFollow(d, 1000);
    expect([d.phase, d.passes, d.result, d.takeEvents()]).toEqual([
      "passed",
      1,
      { ms: done.t - 1000, moves: done.moves },
      ["passed"],
    ]);
    d.input(parseMoves(3, "R")[0] as CubeMove, done.t + 100);
    expect([d.passes, d.takeEvents()]).toEqual([1, []]);
  });

  it("틀린 수도 받고 친 수 표시는 벗어남(빨강)으로, 되돌리면 다시 제 길이다", () => {
    const d = open("pll", "pll-t");
    d.setFollow(0);
    const first = d.followTokens[0] as string;
    for (const m of parseMoves(3, first)) d.input(m, 0);
    d.input(parseMoves(3, first.startsWith("D") ? "B" : "D")[0] as CubeMove, 1);
    expect(d.followProgress()).toEqual({ at: 1, onTrack: false });
    d.undo(2);
    expect(d.followProgress()).toEqual({ at: 1, onTrack: true });
  });

  it("맞추기 키는 통과 모양으로 두지만 통과로 치지 않는다", () => {
    const d = open("f2l", "");
    d.takeEvents();
    expect(d.showSolved()).toBe(true);
    expect([
      d.phase,
      d.passes,
      goalMet(d.n, d.state, d.stage.goal(d.case)),
      d.takeEvents(),
    ]).toEqual(["shown", 0, true, ["repaint"]]);
  });

  it("섞어서는 수를 둔 뒤 다음 상황이 앞 상황과 다르고, 상황 하나는 같은 상황에 고른 공식을 남긴다", () => {
    const mixed = open("oll", "", 3);
    for (let i = 0; i < 20; i++) {
      const prev = mixed.case.id;
      mixed.input(parseMoves(3, "R")[0] as CubeMove, i);
      mixed.next();
      expect(mixed.case.id).not.toBe(prev);
    }
    const one = open("pll", "pll-t", 3);
    one.setFollow(1);
    one.next();
    expect([one.case.id, one.followIndex]).toEqual(["pll-t", 1]);
  });
});
