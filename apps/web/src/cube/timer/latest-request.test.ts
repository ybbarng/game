import { describe, expect, it } from "vitest";

import { latestRequest } from "./latest-request";

/**
 * 손으로 끝내는 일과 알림 기록. `ask(인자)`로 요청하고, `started`에 돌린 차례대로 끝내기 손잡이가,
 * `told`에 알린 결과(실패는 「인자 실패」)가 쌓인다
 */
function setup() {
  const started: {
    arg: string;
    resolve: (r: string) => void;
    reject: () => void;
  }[] = [];
  const run = (arg: string) =>
    new Promise<string>((resolve, reject) => {
      started.push({ arg, resolve, reject: () => reject(new Error(arg)) });
    });
  const request = latestRequest(run);
  const told: string[] = [];
  const ask = (arg: string) =>
    request(
      arg,
      (r) => told.push(r),
      () => told.push(`${arg} 실패`),
    );
  const args = () => started.map((s) => s.arg);
  return { ask, started, told, args };
}

/** 끝난 프로미스의 then 처리기까지 돌린다 */
const settle = () => new Promise<void>((r) => setTimeout(r, 0));

describe("latestRequest: 한 번에 하나만, 도는 동안 온 요청은 마지막 것만", () => {
  it("혼자 온 요청은 바로 돌리고 결과를 알린다", async () => {
    const { ask, started, told, args } = setup();
    ask("a");
    expect(args()).toEqual(["a"]);
    started[0]?.resolve("A");
    await settle();
    expect(told).toEqual(["A"]);
  });

  it("도는 동안 두 번 더 요청하면 가운데 것은 돌리지 않고, 마지막 것의 결과만 알린다", async () => {
    const { ask, started, told, args } = setup();
    ask("a");
    ask("b");
    ask("c");
    // 도는 일이 끝나기 전에는 다음 일을 보내지 않는다
    expect(args()).toEqual(["a"]);
    started[0]?.resolve("A");
    await settle();
    expect(args()).toEqual(["a", "c"]);
    expect(told).toEqual([]);
    started[1]?.resolve("C");
    await settle();
    expect(told).toEqual(["C"]);
  });

  it("밀려난 일이 실패해도 알리지 않고 마지막 요청을 돌린다", async () => {
    const { ask, started, told, args } = setup();
    ask("a");
    ask("b");
    started[0]?.reject();
    await settle();
    expect(args()).toEqual(["a", "b"]);
    started[1]?.reject();
    await settle();
    expect(told).toEqual(["b 실패"]);
  });

  it("앞 일이 끝난 뒤의 요청은 기다리지 않고 바로 돌린다", async () => {
    const { ask, started, told, args } = setup();
    ask("a");
    started[0]?.resolve("A");
    await settle();
    ask("b");
    expect(args()).toEqual(["a", "b"]);
    started[1]?.resolve("B");
    await settle();
    expect(told).toEqual(["A", "B"]);
  });
});
