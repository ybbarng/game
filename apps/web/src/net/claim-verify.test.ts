// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { KitClaims, VerifyContext } from "@/game/kit";

import type { ClaimsResolved } from "./claim";
import { claimsVerifier } from "./claim-verify";

/**
 * 판 끝 다시 계산의 청구 묶음 맞춰 보기(`claimsVerifier`). 끊긴 구간(`VerifyContext.gaps`) 안에서만
 * 받지 못한 발표의 묶음을 넘기고, 그 밖에서 기대와 다르면 짚는다
 */
type A = { type: "claims"; batch: number } | { type: "move" };

const spec: KitClaims<unknown, A> = {
  stimulusOf: () => 0,
  board: () => 0,
  isBody: (b): b is unknown => true,
  judge: () => "ok",
  // 판정된 청구가 없으면 엔진에 넣을 것이 없다
  action: (r) =>
    r.entries.length > 0 ? { type: "claims", batch: r.batch } : null,
  recorded: (a) => a.type === "claims",
};

const resolved = (batch: number, empty = false): ClaimsResolved =>
  ({
    v: 1,
    kind: "claims-resolved",
    game: "x",
    batch,
    at: 0,
    entries: empty ? [] : [{}],
  }) as unknown as ClaimsResolved;

/** 기록을 차례로 맞춰 보고 처음 나온 문제(없으면 끝 확인 결과) */
function run(
  log: number[],
  context: VerifyContext,
  lastBoard = 0,
): string | null {
  const v = claimsVerifier<A>(spec);
  for (const [index, batch] of log.entries()) {
    const problem = v.verifyUnsigned({
      seat: 0,
      action: { type: "claims", batch },
      index,
      context,
    });
    if (problem) return problem;
  }
  return v.verifyUnsignedDone(context, lastBoard);
}

describe("claimsVerifier: 발표의 판 번호와 게임의 마지막 판", () => {
  const told = (at: number) => ({
    claimsResolved: [{ ...resolved(0, true), at }],
    partial: true,
    gaps: [0, 1],
    complete: true,
  });

  it("마지막 판의 발표까지는 통과한다", () => {
    expect(run([], told(12), 12)).toBeNull();
  });

  it("마지막 판보다 큰 번호로 발표했으면 끊긴 적이 있어도 짚는다", () => {
    expect(run([], told(13), 12)).toBe(
      "방장 발표의 판 번호(13)가 게임의 마지막 판(12)보다 커요(없는 판을 댔어요).",
    );
  });
});

describe("claimsVerifier: 끊긴 구간", () => {
  const got = [resolved(0), resolved(3)];

  it("끊긴 구간 안(받은 0번과 다시 받은 3번 사이)의 받지 못한 묶음은 넘긴다", () => {
    const context = {
      claimsResolved: got,
      partial: true,
      gaps: [1],
      complete: true,
    };
    expect(run([0, 1, 2, 3], context)).toBeNull();
  });

  it("끊긴 구간 밖(끊기기 전, 다시 받은 뒤)의 기대와 다른 묶음은 짚는다", () => {
    const base = { claimsResolved: got, partial: true, complete: true };
    expect(run([7, 0, 3], { ...base, gaps: [1] })).toContain("끊긴 구간 밖");
    expect(run([0, 3, 9], { ...base, gaps: [1] })).toContain(
      "받은 발표보다 많아요",
    );
  });

  it("새로고침(구간 0)은 처음 받은 발표 앞까지만 넘긴다", () => {
    const base = { claimsResolved: got, partial: true, complete: true };
    expect(run([5, 6, 0, 3], { ...base, gaps: [0] })).toBeNull();
    expect(run([0, 5, 3], { ...base, gaps: [0] })).toContain("끊긴 구간 밖");
  });

  it("엔진에 넣을 것이 없는 발표는 자리 셈에서 뺀다", () => {
    // 받은 발표: 0번(넣을 것 없음), 끊김, 다시 받은 3번
    const context = {
      claimsResolved: [resolved(0, true), resolved(3)],
      partial: true,
      gaps: [1],
      complete: true,
    };
    expect(run([1, 2, 3], context)).toBeNull();
  });

  it("받은 발표가 기록에서 빠지면 끊긴 적이 있어도 짚는다", () => {
    const context = {
      claimsResolved: got,
      partial: true,
      gaps: [1],
      complete: true,
    };
    expect(run([0, 1], context)).toContain("빠졌어요");
  });

  it("구간을 모르면(예전 호출) 받은 것이 차례대로 있는지만 본다", () => {
    const context = { claimsResolved: got, partial: true, complete: true };
    expect(run([7, 0, 8, 3, 9], context)).toBeNull();
  });
});

describe("claimsVerifier: 앞 판으로 돌아온 방장", () => {
  /** 0~4번을 듣고, 그 가운데 1·2번은 돌아온 방장에게 없을 수 있다 */
  function back(
    log: number[],
    { forgotten = [{ from: 1, to: 3 }], gaps = [3], reached = true } = {},
  ) {
    let lost = false;
    const problem = run(log, {
      claimsResolved: [0, 1, 2, 3, 4].map((batch) => resolved(batch)),
      partial: true,
      gaps,
      complete: true,
      forgotten: forgotten.map((f) => ({ ...f, reached: () => reached })),
      onForgotten: () => {
        lost = true;
      },
    });
    return { problem, lost };
  }

  it.each([
    ["둘 다 없다", [0, 3, 4], true],
    ["뒤의 것만 없다", [0, 1, 3, 4], true],
    ["없고, 끊긴 사이 듣지 못한 묶음이 있다", [0, 9, 3, 4], true],
    ["모두 있다", [0, 1, 2, 3, 4], false],
  ])("돌아간 뒤의 발표가 %s: 통과하고, 없으면 알린다", (_name, log, lost) => {
    expect(back(log)).toEqual({ problem: null, lost });
  });

  it.each([
    ["그 앞의 발표", [3, 4], "방장 발표와 달라요"],
    ["그 뒤의 발표", [0, 4], "기록에서 빠졌어요"],
  ])("%s가 기록에 없으면 짚는다", (_name, log, reason) => {
    expect(back(log).problem).toContain(reason);
  });

  it("돌아간 화면까지 아직 다시 계산하지 않았으면 짚는다", () => {
    expect(back([0, 3, 4], { reached: false }).problem).toContain(
      "방장 발표와 달라요",
    );
  });

  it("거듭 돌아와 이어진 발표가 끝까지 없어도 통과한다", () => {
    const forgotten = [
      { from: 1, to: 3 },
      { from: 3, to: 5 },
    ];
    expect(back([0], { forgotten, gaps: [3, 5] })).toEqual({
      problem: null,
      lost: true,
    });
  });

  /** 발표 셋 가운데 1번만 돌아온 방장에게 없을 수 있다. `ahead`번의 판 번호가 마지막 판보다 크다 */
  function endsEarly(ahead: number, reached = true) {
    let lost = false;
    const problem = run(
      [],
      {
        claimsResolved: [0, 1, 2].map((batch) => ({
          ...resolved(batch, true),
          at: batch === ahead ? 9 : 5,
        })),
        complete: true,
        forgotten: [{ from: 1, to: 2, reached: () => reached }],
        onForgotten: () => {
          lost = true;
        },
      },
      5,
    );
    return { problem, lost };
  }

  it("돌아간 뒤의 발표는 게임이 그 판에 닿기 전에 끝나도 통과하고 알린다", () => {
    expect(endsEarly(1)).toEqual({ problem: null, lost: true });
  });

  it.each([
    ["그 앞의 발표", 0, true],
    ["그 뒤의 발표", 2, true],
    ["돌아간 화면이 기록에 없을 때의 발표", 1, false],
  ])("%s가 마지막 판보다 뒤라고 하면 짚는다", (_name, ahead, reached) => {
    expect(endsEarly(ahead, reached).problem).toContain("없는 판을 댔어요");
  });
});
