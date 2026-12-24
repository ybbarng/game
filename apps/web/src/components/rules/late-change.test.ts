// @vitest-environment node
import { ManualClock } from "@game/fair-play/clock";
import { describe, expect, it } from "vitest";

import type { StartFacts } from "@/net/start-facts";
import { openRoom, rules, until } from "@/net/start-room-fixture";

import { LATE_CHANGE_MS, watchLateChange } from "./late-change";

type Terms = Pick<StartFacts, "ruleCode" | "fair">;

const SEEN: Terms = { ruleCode: "standard", fair: { group: "r255" } };
const OTHER_RULES: Terms = { ...SEEN, ruleCode: "custom" };
const RULES = "방장이 시작 직전에 규칙을 바꿨어요.";

/** 암호화방·표준 규칙으로 들어와 1분을 기다린 참가자. 방 대신 소식만 준다 */
function waiting(first: Terms = SEEN) {
  const clock = new ManualClock();
  const lobby: ((terms: Terms) => void)[] = [];
  const seat: (() => void)[] = [];
  const room = {
    startFacts: null as StartFacts | null,
    on(event: "lobby" | "seat", listener: (terms: Terms) => void) {
      if (event === "lobby") lobby.push(listener);
      else seat.push(listener as () => void);
    },
  };
  const late = watchLateChange(room, clock);
  let last = first;
  const hear = (terms: Terms) => {
    last = terms;
    for (const l of lobby) l(terms);
  };
  /** 시작을 들어 값을 남긴다. 같은 게임의 값을 다시 남길 때도 부른다 */
  const start = (gameNo = 1) => {
    room.startFacts = { gameNo, seats: [], commitments: [], ...last };
    for (const l of seat) l();
  };
  /** 시작을 듣고, 섞기를 마친 뒤 첫 화면을 연다 */
  const play = () => {
    start();
    clock.advance(20_000);
    return late();
  };
  hear(first);
  clock.advance(60_000);
  return { clock, hear, start, play, late };
}

describe("방장이 시작 직전에 바꿨는지", () => {
  it.each<[string, Terms, string]>([
    ["규칙", OTHER_RULES, RULES],
    [
      "일반방",
      { ruleCode: "standard" },
      "방장이 시작 직전에 일반방으로 바꿨어요.",
    ],
    [
      "규칙과 방 종류",
      { ruleCode: "custom" },
      "방장이 시작 직전에 규칙을 바꾸고 일반방으로 바꿨어요.",
    ],
  ])("무엇을 바꿨는지 가려 알린다: %s", (_, changed, text) => {
    const room = waiting();
    room.hear(changed);
    expect(room.play()).toBe(text);
  });

  it("일반방에서 암호화방으로 바꾼 것도 알린다", () => {
    const room = waiting({ ruleCode: "standard" });
    room.hear(SEEN);
    expect(room.play()).toBe("방장이 시작 직전에 암호화방으로 바꿨어요.");
  });

  it("받은 지 5초까지 알리고, 넘으면 알리지 않는다", () => {
    const after = (ms: number) => {
      const room = waiting();
      room.hear(OTHER_RULES);
      room.clock.advance(ms);
      return room.play();
    };
    expect([after(LATE_CHANGE_MS), after(LATE_CHANGE_MS + 1)]).toEqual([
      RULES,
      null,
    ]);
  });

  it("바꾼 뒤 온 다른 대기실 소식(누가 들어옴)은 5초를 다시 세지 않는다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    room.clock.advance(LATE_CHANGE_MS);
    room.hear({ ...OTHER_RULES });
    room.clock.advance(1);
    expect(room.play()).toBeNull();
  });

  it("바꿨다가 곧바로 되돌렸으면 알리지 않는다", () => {
    const room = waiting();
    room.hear({ ruleCode: "standard" });
    room.hear(SEEN);
    expect(room.play()).toBeNull();
  });

  it("바뀐 것을 읽을 틈이 있었으면, 시작 직전에 되돌린 것도 알린다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    room.clock.advance(LATE_CHANGE_MS + 1);
    room.hear(SEEN);
    expect(room.play()).toBe(RULES);
  });

  it("같은 게임의 값을 다시 남겨도 처음 시작을 들은 때로 잰다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    room.start();
    room.clock.advance(LATE_CHANGE_MS + 1);
    expect(room.play()).toBe(RULES);
  });

  it("앞 게임에서 바뀐 것은 다음 게임에서 다시 알리지 않는다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    // 다음 게임 시작까지 모두 5초 안이다
    room.start(1);
    const first = room.late();
    room.start(2);
    expect([first, room.late()]).toEqual([RULES, null]);
  });

  it("다음 게임을 시작하기 직전에 바꾼 것은 그 게임에서 알린다", () => {
    const room = waiting();
    room.start(1);
    room.clock.advance(60_000);
    room.hear(OTHER_RULES);
    room.start(2);
    expect(room.late()).toBe(RULES);
  });
});

describe("실제 방에서", () => {
  /** 방장이 규칙을 바꾸고 곧바로 시작한 방. 참가자는 첫 화면까지 받았다 */
  const changedAtStart = async () => {
    const room = await openRoom();
    const late = watchLateChange(room.a, room.clock);
    room.tellAgain();
    room.host.setRules({ ...rules, minGoal: rules.minGoal + 1 });
    await room.start();
    return { room, late };
  };

  it("바꾸고 곧바로 시작하면 첫 화면에서 한 번 알린다", async () => {
    const { late } = await changedAtStart();
    expect([late(), late()]).toEqual([RULES, null]);
  });

  it("게임 중에 새로고침하면 다시 알리지 않는다", async () => {
    const { room } = await changedAtStart();
    const back = room.reload("facts");
    const late = watchLateChange(room.a, room.clock);
    await back;
    expect(room.a.startFacts?.gameNo).toBe(1);
    expect(late()).toBeNull();
  });

  it("「한 판 더」로 이어 한 게임에서는 알리지 않는다", async () => {
    const { room, late } = await changedAtStart();
    late();
    const first = room.a.match;
    await room.end();
    await room.host.rematch();
    await until(() => room.a.match !== null && room.a.match !== first);
    expect(room.a.startFacts?.gameNo).toBe(2);
    expect(late()).toBeNull();
  });
});
