// @vitest-environment node
import { ManualClock } from "@game/fair-play/clock";
import {
  decodeRuleString,
  encodeRuleString,
  presetRules,
  type RuleSet,
} from "@game/mighty-engine";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { LobbyState } from "@/net/protocol";
import type { StartFacts } from "@/net/start-facts";
import { openRoom, rules, until } from "@/net/start-room-fixture";

import { LATE_CHANGE_MS, watchLateChange } from "./late-change";
import { MIGHTY_RULE_TEXTS } from "./mighty-rule-diffs";
import { ruleListOf } from "./rule-list";

type Terms = Pick<LobbyState, "ruleCode" | "ruleName" | "fair">;

const STANDARD = presetRules("standard5");
const FAIR: Pick<Terms, "fair"> = { fair: { group: "r255" } };
/** 이 규칙을 쓰는 암호화방 */
const fairRoom = (change: Partial<RuleSet> = {}): Terms => ({
  ruleCode: encodeRuleString({ ...STANDARD, minGoal: 14, ...change }),
  ...FAIR,
});
const plain = ({ fair: _, ...terms }: Terms): Terms => terms;
const SEEN = fairRoom();
const OTHER_RULES = fairRoom({ minGoal: 15 });
const RULES = "방장이 시작 직전에 규칙을 바꿨어요. 최소 공약: 15.";
const PLAIN =
  "방장이 시작 직전에 일반방으로 바꿨어요. 방장 기기에 모든 패가 있어요.";

/** 대기실이 보이는 규칙 목록 */
const listOf = (terms: Terms) => {
  const decoded = decodeRuleString(terms.ruleCode);
  if (!decoded.ok) throw new Error(decoded.reason);
  return ruleListOf(MIGHTY_RULE_TEXTS, decoded.rules, terms.ruleName);
};

/** 참가자 탭. 보이는지만 바꾼다 */
class Tab extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";
  turn(state: DocumentVisibilityState) {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}
let tab: Tab;
// 되돌리지 않는다: 시험이 끝난 뒤 닫히는 방(`closeWhenDone`)도 이 탭에서 듣던 것을 그만 듣는다
beforeEach(() => {
  tab = new Tab();
  vi.stubGlobal("document", tab);
});

/** 들어와 1분을 기다린 참가자. 방 대신 소식만 준다 */
function waiting(first: Terms = SEEN) {
  const clock = new ManualClock();
  const lobby: ((terms: Terms) => void)[] = [];
  const seat: (() => void)[] = [];
  const room = {
    startFacts: null as Pick<StartFacts, "gameNo"> | null,
    on(event: "lobby" | "seat", listener: (terms: Terms) => void) {
      if (event === "lobby") lobby.push(listener);
      else seat.push(listener as () => void);
    },
  };
  const late = watchLateChange(room, listOf, clock);
  const hear = (terms: Terms) => {
    for (const l of lobby) l(terms);
  };
  /** 시작을 들어 값을 남긴다. 같은 게임의 값을 다시 남길 때도 부른다 */
  const start = (gameNo = 1) => {
    room.startFacts = { gameNo };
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

/** `first`를 읽은 참가자가 `changed`로 곧바로 시작한 게임에서 보는 글 */
const toldAfter = (first: Terms, changed: Terms) => {
  const room = waiting(first);
  room.hear(changed);
  return room.play();
};

describe("무엇이 바뀌었는지 말한다", () => {
  it("규칙 하나", () => {
    expect(toldAfter(SEEN, OTHER_RULES)).toBe(RULES);
  });

  it("규칙 셋부터는 개수와 다시 볼 자리", () => {
    expect(
      toldAfter(
        SEEN,
        fairRoom({ minGoal: 15, highGoal: true, passAgain: true }),
      ),
    ).toBe(
      "방장이 시작 직전에 규칙을 바꿨어요. 달라진 규칙은 3개예요. 지금 규칙은 「설정」에서 볼 수 있어요.",
    );
  });

  it("목록에서 빠지기만 한 규칙은 이름만 말하면 뜻을 알 수 없어 개수로", () => {
    expect(
      toldAfter(fairRoom({ highGoal: true }), fairRoom({ highGoal: false })),
    ).toBe(
      "방장이 시작 직전에 규칙을 바꿨어요. 달라진 규칙은 1개예요. 지금 규칙은 「설정」에서 볼 수 있어요.",
    );
  });

  it("규칙 이름이 바뀌면 새 이름도", () => {
    expect(
      toldAfter(
        { ruleCode: encodeRuleString(STANDARD), ...FAIR },
        { ruleCode: encodeRuleString(presetRules("standard2")), ...FAIR },
      ),
    ).toMatch(/^방장이 시작 직전에 규칙을 표준 2마로 바꿨어요\. /);
  });

  it("일반방은 뜻까지", () => {
    expect(toldAfter(SEEN, plain(SEEN))).toBe(PLAIN);
  });

  it("암호화방", () => {
    expect(toldAfter(plain(SEEN), SEEN)).toBe(
      "방장이 시작 직전에 암호화방으로 바꿨어요.",
    );
  });

  it("규칙과 방 종류를 함께", () => {
    expect(toldAfter(SEEN, plain(OTHER_RULES))).toBe(
      `${RULES} 방 종류도 일반방으로 바꿨어요. 방장 기기에 모든 패가 있어요.`,
    );
  });

  it("효과 없는 옵션만 바뀌면 대기실 목록이 그대로라 알리지 않는다", () => {
    const noFriend = { friend: false };
    expect(
      toldAfter(
        fairRoom(noFriend),
        fairRoom({
          ...noFriend,
          jokerFriend: !STANDARD.jokerFriend,
        }),
      ),
    ).toBeNull();
  });
});

describe("읽을 틈이 있었는지", () => {
  it("바뀐 뒤 대기실이 5초 보였으면 알리지 않는다", () => {
    const after = (ms: number) => {
      const room = waiting();
      room.hear(OTHER_RULES);
      room.clock.advance(ms);
      return room.play();
    };
    expect([after(LATE_CHANGE_MS - 1), after(LATE_CHANGE_MS)]).toEqual([
      RULES,
      null,
    ]);
  });

  it("다른 탭을 보는 동안은 세지 않고, 돌아와 5초를 봤으면 알리지 않는다", () => {
    const hidden = () => {
      const room = waiting();
      tab.turn("hidden");
      room.hear(OTHER_RULES);
      room.clock.advance(LATE_CHANGE_MS * 10);
      return room;
    };
    const never = hidden().play();
    const back = hidden();
    tab.turn("visible");
    back.clock.advance(LATE_CHANGE_MS);
    expect([never, back.play()]).toEqual([RULES, null]);
  });

  it("바꾼 뒤 온 다른 대기실 소식(누가 들어옴)은 5초를 다시 세지 않는다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    room.clock.advance(LATE_CHANGE_MS - 1);
    room.hear({ ...OTHER_RULES });
    room.clock.advance(1);
    expect(room.play()).toBeNull();
  });

  it("잇따라 바꾸면 마지막에 바꾼 때부터 세고, 처음 읽은 값과 견준다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    room.clock.advance(LATE_CHANGE_MS - 1);
    room.hear(fairRoom({ minGoal: 16 }));
    room.clock.advance(LATE_CHANGE_MS - 1);
    expect(room.play()).toBe(
      "방장이 시작 직전에 규칙을 바꿨어요. 최소 공약: 16.",
    );
  });

  it("바꿨다가 곧바로 되돌렸으면 알리지 않는다", () => {
    const room = waiting();
    room.hear(plain(SEEN));
    room.hear(SEEN);
    expect(room.play()).toBeNull();
  });

  it("바뀐 것을 읽을 틈이 있었으면, 시작 직전에 되돌린 것도 알린다", () => {
    const room = waiting();
    room.hear(plain(SEEN));
    room.clock.advance(LATE_CHANGE_MS);
    room.hear(SEEN);
    expect(room.play()).toBe("방장이 시작 직전에 암호화방으로 바꿨어요.");
  });

  it("같은 게임의 값을 다시 남겨도 처음 시작을 들은 때로 잰다", () => {
    const room = waiting();
    room.hear(OTHER_RULES);
    room.start();
    room.clock.advance(LATE_CHANGE_MS);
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
  const TOLD = `방장이 시작 직전에 규칙을 직접 정한 5마로 바꿨어요. 최소 공약: ${rules.minGoal + 1}.`;

  /** 방장이 규칙을 바꾸고 곧바로 시작한 방. 참가자는 첫 화면까지 받았다 */
  const changedAtStart = async () => {
    const room = await openRoom();
    const late = watchLateChange(room.a, listOf, room.clock);
    room.tellAgain();
    room.host.setRules({ ...rules, minGoal: rules.minGoal + 1 });
    await room.start();
    return { room, late };
  };

  it("바꾸고 곧바로 시작하면 첫 화면에서 한 번 알린다", async () => {
    const { late } = await changedAtStart();
    expect([late(), late()]).toEqual([TOLD, null]);
  });

  it("게임 중에 새로고침하면 다시 알리지 않는다", async () => {
    const { room } = await changedAtStart();
    const back = room.reload("facts");
    const late = watchLateChange(room.a, listOf, room.clock);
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
