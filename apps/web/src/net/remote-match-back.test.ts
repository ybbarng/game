// @vitest-environment node
/**
 * 방장이 이미 본 자리로 돌아와 이어 할 때 참가자 대국. 참가자가 직접 본 것과 글자까지 같은 동안만 전에 보낸 행동을 그대로
 * 다시 보내고, 한 번이라도 다르면 그 뒤로 온 것을 모두 적어 게임 끝에 견준다
 */
import { describe, expect, it } from "vitest";

import { RemoteMatch } from "./guest-room";

interface View {
  at: string;
  decision: "act";
}

const viewOf = (at: string): View => ({ at, decision: "act" });
const seenOf = (...at: string[]) => at.map((a) => JSON.stringify(viewOf(a)));

/** 첫 화면 「가」에서 만든 대국. `mayRepeat`은 방이 다시 보내도 된다고 하는지 */
function open({ mayRepeat = true, reloaded = false } = {}) {
  const sent: { action: string; nth?: number; id: string; again: boolean }[] =
    [];
  const match = new RemoteMatch<View, string, never>(
    1,
    { view: viewOf("가"), events: [] },
    (action, nth, sending) => {
      sent.push({ action, ...(nth === undefined ? {} : { nth }), ...sending });
      return true;
    },
    undefined,
    undefined,
    0,
    undefined,
    undefined,
    () => mayRepeat,
    reloaded,
  );
  const receive = (at: string, mine: number, resync: boolean) =>
    match.receive({ view: viewOf(at), events: [] }, mine, undefined, resync);
  return {
    match,
    sent,
    actions: () => sent.map((s) => s.action),
    /** 다음 화면 */
    next: (at: string, mine: number) => receive(at, mine, false),
    /** 다시 이어진 방장이 보낸 지금 화면 */
    back: (at: string, mine: number) => {
      match.resendLost(mine);
      return receive(at, mine, true);
    },
  };
}

/** 「가」에서 하나, 「나」에서 둘을 보내 「다」까지 본 대국 */
function played(options?: Parameters<typeof open>[0]) {
  const room = open(options);
  room.match.submit("하나");
  room.next("나", 1);
  room.match.submit("둘");
  room.next("다", 2);
  return room;
}

describe("같은 화면이 같은 차례로 다시 온다", () => {
  it("보냈던 행동을 글자와 이름까지 그대로, 그때 화면마다 하나씩 다시 보낸다", () => {
    const { match, sent, back, next } = played();
    const first = sent.map(({ action, nth, id }) => ({ action, nth, id }));
    back("가", 0);
    // 화면에는 사람이 보내는 중인 행동으로 보이지 않는다
    expect([match.awaiting(), match.sending()]).toEqual([true, null]);
    next("나", 1);
    next("다", 2);
    expect(sent.slice(2)).toEqual(first.map((s) => ({ ...s, again: true })));
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });

  it("받은 화면을 다시 적지 않고, 그 뒤의 새 화면부터 이어 적는다", () => {
    const { match, back, next } = played();
    const fresh = [back("나", 1), next("다", 2), next("라", 2)];
    expect(fresh).toEqual([false, false, true]);
    expect(match.seen).toEqual(seenOf("가", "나", "다", "라"));
  });

  it("같은 화면이 거듭 와도 한 행동은 돌아올 때마다 한 번만 보낸다", () => {
    const { actions, back, next, match } = played();
    back("나", 1);
    match.rejected({ at: 1, refuted: false }, 2);
    next("나", 1);
    expect(actions()).toEqual(["하나", "둘", "둘"]);
    back("나", 1);
    expect(actions()).toEqual(["하나", "둘", "둘", "둘"]);
  });

  it("결과를 기다리던 행동은 그 앞 행동부터 차례로 보낸 뒤에 보낸다", () => {
    const { actions, back, next, match } = played();
    match.submit("셋");
    back("나", 1);
    expect(actions()).toEqual(["하나", "둘", "셋", "둘"]);
    next("다", 2);
    expect(actions()).toEqual(["하나", "둘", "셋", "둘", "셋"]);
    next("라", 3);
    expect(match.awaiting()).toBe(false);
  });
});

describe("다시 보내지 않는 때", () => {
  it("화면이 하나라도 다르면 보내지 않고, 다른 화면을 적어 둔다", () => {
    const { match, actions, back, next } = played();
    back("가", 1);
    next("다른 나", 1);
    next("나", 1);
    expect(actions()).toEqual(["하나", "둘"]);
    expect(match.seen).toEqual(seenOf("가", "나", "다", "다른 나", "나"));
  });

  it("한 번 다르게 온 뒤에는 다시 돌아와 같은 화면을 보내도 모두 적는다", () => {
    const { match, actions, back, next } = played();
    back("가", 1);
    next("다른 나", 1);
    back("가", 0);
    next("나", 1);
    expect(actions()).toEqual(["하나", "둘"]);
    expect(match.seen).toEqual(seenOf("가", "나", "다", "다른 나", "가", "나"));
  });

  it("본 적 없는 화면으로 돌아가면 보내지 않고, 다시 돌아와 같은 화면을 보내도 모두 적는다", () => {
    const { match, actions, back, next } = played();
    back("다른 가", 0);
    back("가", 0);
    next("나", 1);
    expect(actions()).toEqual(["하나", "둘"]);
    expect(match.seen).toEqual(seenOf("가", "나", "다", "다른 가", "가", "나"));
  });

  it("화면은 같아도 몇 번째 행동인지가 다르면 보내지 않는다", () => {
    const { actions, back } = played();
    back("나", 0);
    expect(actions()).toEqual(["하나", "둘"]);
  });

  it("방이 막은 행동은 사람이 다시 누를 때까지 기다린다. 같은 행동이면 보낸 목록에 하나로 남는다", () => {
    const { match, sent, back } = played({ mayRepeat: false });
    back("나", 1);
    expect(sent).toHaveLength(2);
    match.submit("둘");
    expect(sent.at(-1)).toMatchObject({ action: "둘", nth: 2, again: false });
    expect(sent.at(-1)?.id).not.toBe(sent[1]?.id);
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });

  it("다른 행동을 누르면 앞의 것과 함께 남고, 거절되면 지금 화면에서 보낸 것으로 적는다", () => {
    const { match, back } = played({ mayRepeat: false });
    back("나", 1);
    match.submit("다른 둘");
    expect(match.sent).toEqual(['"하나"', '"둘"', '"다른 둘"']);
    match.rejected({ at: 1, refuted: false }, 2);
    expect(match.rejections).toMatchObject([
      { saw: 2, screen: seenOf("나")[0] },
    ]);
  });

  it("도중에 끝난 게임이면 보내지 않는다", () => {
    const { match, actions, back } = played();
    match.stop(viewOf("끝"));
    back("가", 0);
    expect(actions()).toEqual(["하나", "둘"]);
  });
});

describe("다른 사람의 행동 뒤에 기록에 든 행동", () => {
  /** 「가」에서 보냈지만, 다른 사람의 행동으로 「가2」를 본 뒤에 기록에 들었다 */
  function together() {
    const room = open({ mayRepeat: false });
    room.match.submit("하나");
    room.next("가2", 0);
    room.next("나", 1);
    room.back("가", 0);
    room.match.submit("하나");
    return room;
  }

  it("먼저 눌러도 그때 화면이 다시 온 뒤에 보낸다", () => {
    const { actions, back, next } = together();
    back("가", 0);
    expect(actions()).toEqual(["하나"]);
    next("가2", 0);
    expect(actions()).toEqual(["하나", "하나"]);
  });

  it("그때와 다른 화면이 오면 보내지 않고, 다시 고를 수 있다", () => {
    const { match, actions, next } = together();
    expect(match.awaiting()).toBe(true);
    next("다른 가2", 0);
    expect(actions()).toEqual(["하나"]);
    expect(match.awaiting()).toBe(false);
  });
});

describe("다시 보낸 행동이 거절된다", () => {
  it("전에 받아들인 행동은 보낸 목록에 남고, 거절도 그 자리의 것으로 남는다", () => {
    const { match, back } = played();
    back("가", 0);
    expect(match.rejected({ at: 0, refuted: false }, 1)).toBe(true);
    expect(match.awaiting()).toBe(false);
    expect(match.sent).toEqual(['"하나"', '"둘"']);
    expect(match.rejections).toMatchObject([
      { action: '"하나"', before: 0, saw: 1 },
    ]);
  });

  it("사람이 다시 누르면 새 이름으로 보낸다", () => {
    const { match, sent, back } = played();
    back("가", 0);
    match.rejected({ at: 0, refuted: false }, 1);
    match.submit("하나");
    expect(sent.at(-1)).toMatchObject({ action: "하나", nth: 1, again: false });
    expect(sent.at(-1)?.id).not.toBe(sent[0]?.id);
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });
});

describe("방장이 이 기기가 아는 데보다 앞으로 돌아갔나", () => {
  const kept = (action: string) => ({
    action,
    id: `test-${action}`,
    screen: null,
    saw: null,
  });

  it("마지막 화면을 다시 보낸 것은 돌아간 것이 아니다", () => {
    const { match, back } = played();
    back("다", 2);
    expect(match.rewound).toBe(false);
  });

  it("끊긴 사이 놓친 화면으로 이어진 것은 돌아간 것이 아니다", () => {
    const { match, back } = played();
    back("마", 2);
    expect(match.rewound).toBe(false);
  });

  it("앞서 본 화면이나, 내 행동이 줄어든 모르는 화면이면 돌아갔다", () => {
    const seen = played();
    seen.back("나", 1);
    const missed = played();
    missed.back("모르는 화면", 1);
    expect([seen.match.rewound, missed.match.rewound]).toEqual([true, true]);
  });

  it("새로고침한 기기는 남겨 둔 행동이 기록보다 둘 이상 많으면 돌아갔다고 보고, 행동을 보내지 않는다", () => {
    const { match, actions } = open({ reloaded: true });
    match.restore([kept('"하나"'), kept('"둘"')]);
    expect(match.rewound).toBe(true);
    expect(actions()).toEqual([]);
  });

  it("새로고침한 기기가 모르는 화면으로 이어지면 앞으로 돌아갔을 수 있다", () => {
    const { match, back } = open({ reloaded: true });
    back("모르는 화면", 0);
    expect(match.rewound).toBe(true);
  });
});
