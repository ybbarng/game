import { describe, expect, it } from "vitest";

import {
  ASKED_TOO_EARLY,
  type EndPromise,
  EndRequests,
  isStepPromise,
  KeyReleases,
  PROMISE_CHANGED,
  PROMISE_NOT_MINE,
} from "./key-release";

/** 화면 하나: 판 번호와 다음 걸음에 끝날 수 있는지 */
interface Shown {
  roundNumber: number;
  phase: string;
  near?: boolean;
}
const FAR: Shown = { roundNumber: 1, phase: "play" };
const NEAR: Shown = { roundNumber: 1, phase: "play", near: true };

const STOP: EndPromise = { at: 7, seat: 0, action: { type: "stop" } };
/** 판 하나에서 몇 장만 연 화면을 남기는 수 */
const SOME = 8;
/** 참가자(1번 자리)가 한다는 약속 */
const MY_STOP: EndPromise = { ...STOP, seat: 1 };

/** 1번 자리 참가자의 요청 처리. 일어난 일을 차례대로 적는다 */
function requests(
  options: {
    given?: EndPromise;
    sent?: boolean;
    done?: boolean;
    oldHost?: boolean;
  } = {},
) {
  const did: string[] = [];
  const ends: EndPromise[] = [];
  let stuck = false;
  const ask = new EndRequests<Shown>({
    judge: (view) => {
      if (options.done) return "drop";
      if (options.given) return "again";
      return view.near ? "open" : "wait";
    },
    open: (round, end) => {
      ends.push(end);
      did.push(`${round}판 엶${end ? "(약속)" : ""}`);
    },
    refuse: (reason) => did.push(reason),
    hostPromises: () => !options.oldHost,
    stuckOnOldHost: (now) => {
      if (now !== stuck) did.push(now ? "예전 방장" : "안내 지움");
      stuck = now;
    },
    promised: () => options.given ?? null,
    sentByMe: () => options.sent === true,
    seat: () => 1,
  });
  return { ask, did, ends };
}

describe("판이 끝나는 걸음 전에 열쇠를 모두 달라는 요청", () => {
  it("다음 걸음에 끝날 수 있는 화면이면 바로 따른다", () => {
    const { ask, did } = requests();
    ask.ask(1, STOP, false, NEAR);
    expect(did).toEqual(["1판 엶(약속)"]);
  });

  it("약속에 덧붙인 칸은 남기지 않고 쓰는 세 칸만 넘긴다", () => {
    const { ask, ends } = requests();
    ask.ask(1, { ...STOP, extra: "x".repeat(10_000) }, false, NEAR);
    expect(ends).toEqual([STOP]);
    expect(Object.keys(ends[0] ?? {})).toEqual(["at", "seat", "action"]);
  });

  it("끝날 수 없으면 따르지 않고, 다음 화면에서도 끝날 수 없으면 알린다", () => {
    const { ask, did } = requests();
    ask.ask(1, STOP, false, FAR);
    expect(did).toEqual([]);
    ask.seen(FAR, false);
    expect(did).toEqual([ASKED_TOO_EARLY]);
  });

  it("첫 화면보다 먼저 온 요청은 화면을 기다린다", () => {
    const { ask, did } = requests();
    ask.ask(1, STOP, false, null);
    expect(did).toEqual([]);
    ask.seen(NEAR, false);
    expect(did).toEqual(["1판 엶(약속)"]);
  });

  it("이미 끝났거나 그만둔 판의 요청은 따르지도 알리지도 않는다", () => {
    const { ask, did } = requests({ done: true });
    ask.ask(1, STOP, false, NEAR);
    ask.seen(FAR, false);
    expect(did).toEqual([]);
  });

  it("약속의 모양이 맞지 않으면 알린다", () => {
    const { ask, did } = requests();
    ask.ask(1, { at: 7, seat: 0 }, false, NEAR);
    expect(did).toEqual([ASKED_TOO_EARLY]);
  });
});

describe("판을 끝낸다는 약속", () => {
  it("내가 하지 않은 행동을 내 것이라고 하면 따르지 않고 알린다", () => {
    const { ask, did } = requests({ sent: false });
    ask.ask(1, MY_STOP, false, NEAR);
    expect(did).toEqual([PROMISE_NOT_MINE]);
  });

  it("내가 보낸 행동이면 따른다", () => {
    const { ask, did } = requests({ sent: true });
    ask.ask(1, MY_STOP, false, NEAR);
    expect(did).toEqual(["1판 엶(약속)"]);
  });

  it.each([
    ["다른 자리", { ...STOP, seat: 2 }],
    ["다른 기록 번호", { ...STOP, at: 9 }],
    ["다른 행동", { ...STOP, action: { type: "draw" } }],
  ])("열쇠를 낸 뒤 약속을 바꾸면 알린다: %s", (_name, changed) => {
    const { ask, did } = requests({ given: STOP });
    ask.ask(1, changed, false, NEAR);
    expect(did).toEqual([PROMISE_CHANGED]);
  });

  it("같은 약속을 다시 보내면 열쇠를 다시 낸다", () => {
    const { ask, did } = requests({ given: STOP });
    ask.ask(1, { ...STOP, action: { type: "stop" } }, false, NEAR);
    expect(did).toEqual(["1판 엶(약속)"]);
  });
});

describe("다시 연결하며 받은 요청", () => {
  it("약속이 있으면 다시 연결한 화면을 보고 따른다", () => {
    const { ask, did } = requests();
    ask.ask(1, STOP, true, FAR);
    expect(did).toEqual([]);
    ask.seen(NEAR, true);
    expect(did).toEqual(["1판 엶(약속)"]);
  });

  it("방장이 새로고침하기 전에 약속 없이 달라고 한 것은 따르지도 알리지도 않는다", () => {
    const { ask, did } = requests();
    ask.ask(1, undefined, true, FAR);
    ask.seen(NEAR, true);
    ask.seen(FAR, false);
    expect(did).toEqual([]);
  });
});

describe("약속 없는 요청", () => {
  it("약속을 싣는다던 방장이면 내지 않고 알린다", () => {
    const { ask, did } = requests();
    ask.ask(1, undefined, false, NEAR);
    expect(did).toEqual([ASKED_TOO_EARLY]);
  });

  it("예전 화면의 방장이면 내지도 알리지도 않고, 다음 화면이 올 때까지 새로고침해야 한다고 보인다", () => {
    const { ask, did } = requests({ oldHost: true });
    ask.ask(1, undefined, false, NEAR);
    expect(did).toEqual(["예전 방장"]);
    // 예전 화면의 방장은 열쇠가 늦으면 그 걸음을 물리고 이어 간다
    ask.seen(NEAR, false);
    expect(did).toEqual(["예전 방장", "안내 지움"]);
  });

  it("그사이 참가자가 끊겼다 돌아와도 보이고, 방장이 새로고침해 약속을 실어 달라고 하면 지우고 따른다", () => {
    const host = { oldHost: true };
    const { ask, did } = requests(host);
    ask.ask(1, undefined, true, null);
    ask.seen(NEAR, true);
    expect(did).toEqual(["예전 방장"]);
    host.oldHost = false;
    ask.ask(1, STOP, false, NEAR);
    expect(did).toEqual(["예전 방장", "안내 지움", "1판 엶(약속)"]);
  });
});

describe("방장 화면을 믿고 낸 열쇠의 기록", () => {
  const saves = () => {
    let count = 0;
    return { save: () => count++, count: () => count };
  };

  it("마지막에 받은 화면과 약속을 남기고, 모두 낸 판은 처음 낸 때만 남긴다", () => {
    const s = saves();
    const kept = new KeyReleases(undefined, s.save, SOME);
    kept.receive(NEAR);
    kept.add(1, true, STOP);
    kept.receive({ roundNumber: 1, phase: "roundEnd" });
    kept.add(1, true);
    expect(kept.items).toEqual([
      { round: 1, view: JSON.stringify(NEAR), all: true, end: STOP },
    ]);
    expect(kept.promised(1)).toEqual(STOP);
    expect(s.count()).toBe(1);
  });

  it("약속한 행동은 정해 둔 크기까지만 약속으로 읽는다", () => {
    const promise = (chars: number) =>
      isStepPromise({ ...STOP, action: { type: "x".repeat(chars) } });
    expect([promise(3_000), promise(15_000)]).toEqual([true, false]);
  });

  it("믿을 화면이 아직 없으면 열쇠를 내지 않는다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    expect(kept.add(1, true, STOP)).toBe(false);
    expect(kept.items).toEqual([]);
  });

  it("기다렸다 몇 장을 내면, 그사이 받은 화면이 아니라 믿은 화면을 적는다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    kept.receive(NEAR);
    kept.receive(FAR);
    kept.addSome(1, NEAR);
    kept.addSome(1, NEAR);
    expect(kept.items).toEqual([
      { round: 1, view: JSON.stringify(NEAR), all: false },
    ]);
  });

  it("몇 장을 내며 믿은 화면은 쉰 개까지만 남기고, 넘으면 열쇠를 내지 않는다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    const given = Array.from({ length: 51 }, (_, turn) =>
      kept.addSome(1, { ...NEAR, turn }),
    );
    expect(given.indexOf(false)).toBe(50);
    expect(kept.items).toHaveLength(50);
    // 이미 남긴 화면이면 상한에 닿아도 낸다
    expect(kept.addSome(1, { ...NEAR, turn: 0 })).toBe(true);
  });

  it("화면을 믿고 몇 장을 내는 것은 판마다 정한 수까지만 남기고, 같은 화면이나 다른 판은 낸다", () => {
    const kept = new KeyReleases(undefined, () => {}, 2);
    const at = (turn: number, round = 1) => {
      kept.receive({ ...NEAR, roundNumber: round, turn });
      return kept.add(round, false);
    };
    expect([at(0), at(1), at(2)]).toEqual([true, true, false]);
    expect(at(1)).toBe(true);
    expect(at(3, 2)).toBe(true);
    expect(kept.items).toHaveLength(3);
  });

  it("모두 낼 때 받은 약속은 그 뒤에 몇 장을 더 내도 남는다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    expect(kept.lastPromise).toBeNull();
    kept.receive(NEAR);
    kept.add(1, true, STOP);
    kept.addSome(2, NEAR);
    expect(kept.lastPromise).toEqual(STOP);
  });

  it.each([
    ["앞 판", { roundNumber: 2, phase: "play" }, FAR],
    ["끝난 게임", { roundNumber: 1, phase: "gameOver" }, FAR],
  ])("열쇠를 내게 한 화면보다 뒤로 가면 짚는다: %s", (_name, first, back) => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    expect(kept.receive(first)).toBeNull();
    kept.add(1, true);
    expect(kept.receive(back)).toBe("방장이 끝났다고 했던 판을 다시 보냈어요.");
  });

  it("새로고침해도 남긴 기록으로 뒤로 간 화면을 짚고, 이미 낸 판을 안다", () => {
    const before = new KeyReleases(undefined, () => {}, SOME);
    before.receive({ roundNumber: 2, phase: "play" });
    before.add(1, true);
    const after = new KeyReleases(before.items, () => {}, SOME);
    expect(after.gaveAll(1)).toBe(true);
    expect(after.receive(FAR)).not.toBeNull();
  });

  it("끝까지 다시 계산한 판에서 몇 장만 낸 기록은 지우고, 모두 낸 기록은 남긴다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    kept.receive(FAR);
    kept.add(1, false);
    kept.receive({ roundNumber: 2, phase: "play" });
    kept.add(1, true);
    kept.add(2, false);
    kept.settle(1);
    expect(kept.items.map((r) => [r.round, r.all])).toEqual([
      [1, true],
      [2, false],
    ]);
  });
});

describe("방장이 더미를 열라고 한 때의 기록", () => {
  it("그때 마지막으로 받은 화면을 적고, 받은 화면이 없으면 적지 않는다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    kept.deckAsked(1, 0);
    expect(kept.deckOpenings).toEqual([]);
    kept.receive(FAR);
    kept.receive(NEAR);
    kept.deckAsked(1, 3);
    expect(kept.deckOpenings).toEqual([
      { round: 1, at: 3, view: JSON.stringify(NEAR) },
    ]);
  });

  it("다시 이어지며 또 들은 말, 화면을 놓쳤을 때 들은 말, 어떤 걸음에 쓰는지 없는 말은 때를 적지 않는다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    kept.receive(FAR);
    const asked = (at: number) => ({
      deal: 1,
      slot: at,
      to: -1,
      by: { at, seat: 0, action: { type: "draw" } },
    });
    const noted = () => kept.deckOpenings.map(({ at }) => at);
    kept.deckHeard(1, asked(3), false, false);
    kept.deckHeard(1, asked(3), true, false);
    expect(noted()).toEqual([3]);
    kept.deckHeard(1, asked(4), false, true);
    kept.deckHeard(1, { deal: 1, slot: 5, to: -1 }, false, false);
    expect(noted()).toEqual([3]);
    kept.deckHeard(1, asked(6), true, false);
    expect(noted()).toEqual([3, 6]);
  });

  it("끝까지 다시 계산한 판의 것은 지우고, 그 뒤 판의 것은 남긴다", () => {
    const kept = new KeyReleases(undefined, () => {}, SOME);
    kept.receive(FAR);
    kept.deckAsked(1, 3);
    kept.deckAsked(2, 8);
    kept.settle(1);
    expect(kept.deckOpenings.map(({ round, at }) => [round, at])).toEqual([
      [2, 8],
    ]);
  });
});
