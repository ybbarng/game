import { describe, expect, it } from "vitest";

import { EndRequests, KeyReleases } from "./key-release";

/** 화면 하나: 판 번호와 다음 걸음에 끝날 수 있는지 */
interface Shown {
  roundNumber: number;
  phase: string;
  near?: boolean;
}
const FAR: Shown = { roundNumber: 1, phase: "play" };
const NEAR: Shown = { roundNumber: 1, phase: "play", near: true };

/** 일어난 일을 차례대로 적는 요청 처리 */
function requests() {
  const did: string[] = [];
  const ask = new EndRequests<Shown>({
    judge: (view) => (view.near ? "open" : "wait"),
    open: (round, past) =>
      did.push(`${round}판 엶${past ? "(지난 요청)" : ""}`),
    refuse: () => did.push("알림"),
  });
  return { ask, did };
}

describe("판이 끝나는 걸음 전에 열쇠를 모두 달라는 요청", () => {
  it("다음 걸음에 끝날 수 있는 화면이면 바로 따른다", () => {
    const { ask, did } = requests();
    ask.ask(1, false, NEAR);
    expect(did).toEqual(["1판 엶"]);
  });

  it("끝날 수 없으면 따르지 않고, 다음 화면에서도 끝날 수 없으면 알린다", () => {
    const { ask, did } = requests();
    ask.ask(1, false, FAR);
    expect(did).toEqual([]);
    ask.seen(FAR, false);
    expect(did).toEqual(["알림"]);
  });

  it("첫 화면보다 먼저 온 요청은 화면을 기다린다", () => {
    const { ask, did } = requests();
    ask.ask(1, false, null);
    expect(did).toEqual([]);
    ask.seen(NEAR, false);
    expect(did).toEqual(["1판 엶"]);
  });

  it("다시 연결하며 받은 지난 요청은 끝날 수 없어도 알리지 않고, 끝날 수 있을 때 따른다", () => {
    const { ask, did } = requests();
    ask.ask(1, true, FAR);
    ask.seen(FAR, true);
    ask.seen(FAR, false);
    expect(did).toEqual([]);
    ask.seen(NEAR, false);
    expect(did).toEqual(["1판 엶(지난 요청)"]);
  });

  it("요청을 받고 답하기 전에 끊겼으면 다시 연결한 화면에서 알리지 않는다", () => {
    const { ask, did } = requests();
    ask.ask(1, false, FAR);
    ask.seen(FAR, true);
    ask.seen(FAR, false);
    expect(did).toEqual([]);
  });
});

describe("방장 화면을 믿고 낸 열쇠의 기록", () => {
  const saves = () => {
    let count = 0;
    return { save: () => count++, count: () => count };
  };

  it("마지막에 받은 화면을 남기고, 모두 낸 판은 처음 낸 때만 남긴다", () => {
    const s = saves();
    const kept = new KeyReleases(undefined, s.save);
    kept.receive(NEAR);
    kept.add(1, true);
    kept.receive({ roundNumber: 1, phase: "roundEnd" });
    kept.add(1, true);
    expect(kept.items).toEqual([
      { round: 1, view: JSON.stringify(NEAR), all: true },
    ]);
    expect(s.count()).toBe(1);
  });

  it.each([
    ["앞 판", { roundNumber: 2, phase: "play" }, FAR],
    ["끝난 게임", { roundNumber: 1, phase: "gameOver" }, FAR],
  ])("열쇠를 내게 한 화면보다 뒤로 가면 짚는다: %s", (_name, first, back) => {
    const kept = new KeyReleases(undefined, () => {});
    expect(kept.receive(first)).toBeNull();
    kept.add(1, true);
    expect(kept.receive(back)).toBe(
      "방장이 이미 끝났다고 한 판으로 되돌아갔어요.",
    );
  });

  it("새로고침해도 남긴 기록으로 뒤로 간 화면을 짚고, 이미 낸 판을 안다", () => {
    const before = new KeyReleases(undefined, () => {});
    before.receive({ roundNumber: 2, phase: "play" });
    before.add(1, true);
    const after = new KeyReleases(before.items, () => {});
    expect(after.gaveAll(1)).toBe(true);
    expect(after.receive(FAR)).not.toBeNull();
  });

  it("확인을 마친 판의 몇 장짜리 기록은 지우고, 모두 낸 기록은 둔다", () => {
    const kept = new KeyReleases(undefined, () => {});
    kept.receive(FAR);
    kept.add(1, false);
    kept.receive({ roundNumber: 2, phase: "play" });
    kept.add(1, true);
    kept.add(2, false);
    kept.settle(2);
    expect(kept.items.map((r) => [r.round, r.all])).toEqual([
      [1, true],
      [2, false],
    ]);
  });
});
