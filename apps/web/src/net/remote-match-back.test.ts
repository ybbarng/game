// @vitest-environment node
/**
 * 방장이 이미 본 자리로 돌아와 이어 할 때 참가자 대국. 참가자가 직접 본 것과 글자까지 같은 동안만 전에 보낸 행동을 그대로
 * 다시 보내고, 한 번이라도 다르면 그 뒤로 온 것을 모두 적어 게임 끝에 견준다
 */
import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import { RemoteMatch } from "./guest-room";

interface View {
  at: string;
  decision: "act";
}

const viewOf = (at: string): View => ({ at, decision: "act" });
const seenOf = (...at: string[]) => at.map((a) => JSON.stringify(viewOf(a)));

type Match = RemoteMatch<View, string, never>;

/** 첫 화면 「가」에서 만든 대국. `mayRepeat`은 방이 다시 보내도 된다고 하는지 */
function open({
  mayRepeat = true,
  deal = (): number => 1,
  ...first
}: {
  mayRepeat?: boolean;
  deal?: () => number;
  /** 첫 화면과 함께 온 기록 속 내 행동 수 */
  mine?: number | undefined;
  /** 첫 화면의 걸음 */
  step?: number;
} = {}) {
  const sent: { action: string; nth?: number; id: string; again: boolean }[] =
    [];
  const clock = new ManualClock();
  const match = new RemoteMatch<View, string, never>(
    1,
    { view: viewOf("가"), events: [] },
    (action, nth, sending) => {
      sent.push({ action, ...(nth === undefined ? {} : { nth }), ...sending });
      return true;
    },
    undefined,
    undefined,
    "mine" in first ? first.mine : 0,
    undefined,
    () => ({ deal: deal(), sentAt: clock.now() }),
    {
      mayRepeat: () => mayRepeat,
      later: (run) => clock.after(1_000, run),
      quit: (view) => view.at === "그만둠",
    },
    first.step ?? 0,
  );
  const receive = (at: string, mine: number, resync: boolean, step?: number) =>
    match.receive(
      { view: viewOf(at), events: [] },
      mine,
      undefined,
      resync,
      step,
    );
  return {
    match,
    sent,
    clock,
    receive,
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

describe("returnTo: 돌아온 방장의 화면을 앞서 본 화면에서 찾는다", () => {
  const found = (match: Match, at: string) => {
    const back = match.returnTo(viewOf(at));
    return (
      back && { ...back, lost: [...back.lost].map(({ action }) => action) }
    );
  };

  it("그 화면까지의 수와, 그 뒤에 보낸 행동을 돌려준다", () => {
    const { match } = played();
    expect(found(match, "나")).toEqual({ kept: 2, seen: 3, lost: ['"둘"'] });
  });

  it("같은 화면을 여러 번 봤으면 가장 뒤의 것으로 본다", () => {
    const { match, next } = played();
    next("나", 2);
    match.submit("셋");
    next("라", 3);
    expect(found(match, "나")).toEqual({ kept: 4, seen: 5, lost: ['"셋"'] });
  });

  it("결과를 받지 못한 채 그 화면을 본 행동은 그 뒤에 보낸 것으로 친다", () => {
    const { match, next } = open();
    match.submit("하나");
    next("나", 0);
    next("다", 1);
    expect(found(match, "나")?.lost).toEqual(['"하나"']);
  });

  it.each([
    ["마지막 화면", "다"],
    ["본 적 없는 화면", "라"],
  ])("%s이면 null이다", (_what, at) => {
    expect(found(played().match, at)).toBeNull();
  });
});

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

  it.each([
    { at: "나", mine: 1, name: "앞 화면이면 받은 차례대로 적는다", kept: true },
    { at: "다", mine: 2, name: "지금 화면이면 다시 적지 않는다", kept: false },
  ])("한 연결에서만 받다가 온 것이 $name", ({ at, mine, kept }) => {
    const { match } = played();
    const snapshot = { view: viewOf(at), events: [] as never[] };
    const fresh = match.receive(
      snapshot,
      mine,
      undefined,
      true,
      undefined,
      false,
      true,
    );
    expect([fresh, match.strayed]).toEqual([kept, kept]);
    expect(match.seen).toEqual(seenOf("가", "나", "다", ...(kept ? [at] : [])));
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

  it("다시 보낸 뒤에 또 돌아와 본 적 없는 화면을 보내면 더 보내지 않는다", () => {
    const { actions, back } = played();
    back("나", 1);
    back("다른 나", 1);
    expect(actions()).toEqual(["하나", "둘", "둘"]);
  });

  it("못 연 카드를 뺀 화면이 오면 그 뒤로 온 화면은 모두 적는다", () => {
    const { match, back, next } = played();
    back("가", 0);
    match.receive({ view: viewOf("덜 연 나"), events: [] }, 1, {} as never);
    next("나", 1);
    expect(match.seen).toEqual(seenOf("가", "나", "다", "덜 연 나", "나"));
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

describe("맡아 둔 행동은 갇히지 않는다", () => {
  it("이어서 두 번 돌아와 다른 화면이 왔으면 누른 행동을 바로 보낸다", () => {
    const { match, sent, back } = played();
    back("다", 2);
    back("다른 나", 1);
    match.submit("둘");
    expect(sent).toHaveLength(3);
  });

  /** 「가」에서 보낸 행동이 「가2」 뒤에 기록에 들었고, 돌아온 「가」에서 다시 눌러 맡아 뒀다 */
  function held() {
    const room = open({ mayRepeat: false });
    room.match.submit("하나");
    room.next("가2", 0);
    room.next("나", 1);
    room.next("다", 1);
    room.back("가", 0);
    room.match.submit("하나");
    return room;
  }

  it("그사이 기록에 들었으면 기다림을 푼다", () => {
    const { match, sent, back } = held();
    back("나", 1);
    expect(match.awaiting()).toBe(false);
    expect(sent).toHaveLength(1);
  });

  it("보낼 화면을 지나쳐 이어졌으면 바로 보낸다", () => {
    const { sent, back } = held();
    back("다", 0);
    expect(sent).toHaveLength(2);
  });

  it("그때 화면이 끝내 오지 않으면 정한 시간 뒤에 보낸다", () => {
    const { sent, clock } = held();
    clock.advance(999);
    expect(sent).toHaveLength(1);
    clock.advance(1);
    expect(sent).toHaveLength(2);
  });

  it("기다리는 사이 도중에 끝난 게임이면 보내지 않는다", () => {
    const { match, sent, clock } = held();
    match.stop(viewOf("끝"));
    clock.advance(1_000);
    expect(sent).toHaveLength(1);
  });
});

describe("카드 자리가 붙는 행동을 다시 누른다", () => {
  /** 자리가 붙은 행동 하나를 보냈고, 돌아온 방장의 같은 화면에서 `picked`가 나가게 다시 누른다 */
  function pressAgain(sent: object, picked: object) {
    const room = open({ mayRepeat: false });
    room.match.submit(sent as never);
    room.next("나", 1);
    room.back("가", 0);
    room.match.submit(picked as never);
    return room;
  }
  const card = { type: "play", card: "H2" };

  it.each([
    ["fairSlots", { fairSlots: [10] }],
    ["deckSlot", { deckSlot: 10 }],
  ])(
    "이미 열린 카드라 자리(%s)가 붙지 않아도 전에 보낸 그대로 보낸다",
    (_, slot) => {
      const { match, actions } = pressAgain({ ...card, ...slot }, card);
      expect(actions().at(-1)).toEqual({ ...card, ...slot });
      expect(match.sent).toHaveLength(1);
    },
  );

  it("다음 판으로 넘어간 뒤에 다시 눌러도 처음 보낸 판의 행동으로 남는다", () => {
    let deal = 1;
    const { match, next, back } = open({ mayRepeat: false, deal: () => deal });
    match.submit({ ...card, deckSlot: 10 } as never);
    next("나", 1);
    deal = 2;
    back("가", 0);
    match.submit(card as never);
    expect(match.sent).toHaveLength(1);
    expect(match.latest?.context?.deal).toBe(1);
  });

  it("자리가 다르면 다른 행동으로 적는다", () => {
    const { match } = pressAgain(
      { ...card, fairSlots: [10] },
      { ...card, fairSlots: [11] },
    );
    expect(match.sent).toHaveLength(2);
  });
});

describe("다시 누른 행동", () => {
  it("화면에는 사람이 보내는 중인 행동으로 보인다", () => {
    const { match, back } = played({ mayRepeat: false });
    back("나", 1);
    match.submit("둘");
    expect(match.sending()).toBe("둘");
  });

  it("보낸 때를 다시 적는다. 기기가 스스로 다시 보내도 같다", () => {
    const { match, clock, back, next } = played();
    clock.advance(5_000);
    back("가", 0);
    expect(match.latest?.context?.sentAt).toBe(5_000);
    match.rejected({ at: 0, refuted: false }, 1);
    clock.advance(5_000);
    match.submit("하나");
    expect(match.latest?.context?.sentAt).toBe(10_000);
    next("나", 1);
    expect(match.latest?.action).toBe('"둘"');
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

  it("방장의 걸음이 줄지 않았으면 돌아가지 않았다", () => {
    expect(played().match.keptUpTo(null)).toBeNull();
  });

  describe("걸음은 그대로인데 지금 화면이 앞에서 본 것이다", () => {
    /** 방장과 다시 이어진 뒤 처음 받은 지금 화면 */
    const returned = (match: Match, at: string, mine: number, step?: number) =>
      match.receive(
        { view: viewOf(at), events: [] },
        mine,
        undefined,
        true,
        step,
        true,
      );

    it("다시 이어진 뒤 처음 받은 것이면 그 화면까지만 센다", () => {
      const { match } = played();
      returned(match, "나", 1);
      expect(match.keptUpTo(null)).toEqual({ screens: 2, moves: 1 });
    });

    it("같은 화면을 여러 번 봤으면 마지막에 본 것까지 센다", () => {
      const { match, next } = played();
      next("나", 2);
      next("라", 2);
      returned(match, "나", 2);
      expect(match.keptUpTo(null)).toEqual({ screens: 4, moves: 2 });
    });

    it("더 앞으로 돌아간 걸음이 있으면 그쪽을 따른다", () => {
      const { match, receive } = open();
      receive("나", 1, false, 1);
      receive("다", 2, false, 2);
      returned(match, "나", 1, 2);
      expect(match.keptUpTo(1)).toEqual({ screens: 1, moves: 0 });
    });

    it("이어진 채로 받은 것이면 돌아간 것으로 보지 않는다", () => {
      const { match, back } = played();
      back("나", 1);
      expect(match.keptUpTo(null)).toBeNull();
    });

    it("마지막에 본 화면이면 돌아가지 않았다", () => {
      const { match } = played();
      returned(match, "다", 2);
      expect(match.keptUpTo(null)).toBeNull();
    });

    it("본 적 없는 화면이면 놓친 것일 수 있어 돌아간 것으로 보지 않는다", () => {
      const { match, receive } = open();
      receive("나", 1, false, 1);
      returned(match, "라", 1, 1);
      expect(match.keptUpTo(null)).toBeNull();
    });
  });

  describe("여럿이 함께 고르는 때를 본 뒤 다시 이어져, 본 적 없는 화면을 받았다", () => {
    const passing = (chosen: boolean[], score = 0, roundNumber = 1) => ({
      phase: "passing",
      roundNumber,
      passReady: chosen,
      score,
    });
    const NOBODY = passing([false, false, false]);
    const PLAY = { phase: "play", roundNumber: 1, score: 0 };
    const OTHER_PLAY = { ...PLAY, score: 1 };
    const SEEN = [NOBODY, passing([false, false, true])];
    /** `seen`을 차례로 보고, 다시 이어진 뒤 `view`를 받았다 */
    function backTo(view: object, seen: object[] = SEEN) {
      const { match } = open();
      const receive = (screen: object, linked: boolean) =>
        match.receive(
          { view: screen as never, events: [] },
          0,
          undefined,
          linked,
          undefined,
          linked,
        );
      for (const screen of seen) receive(screen, false);
      receive(view, true);
      return match.keptUpTo(null);
    }
    // 첫 화면 「가」와 아무도 고르지 않은 화면
    const BEFORE_CHOOSING = { screens: 2, moves: 0 };

    it.each([
      { name: "고른 사람이 다르면", view: passing([true, false, false]) },
      {
        name: "전에 고른 사람이 모두 들어 있어도",
        view: passing([true, false, true]),
      },
      { name: "모두 골라 다음으로 넘어갔어도", view: PLAY },
    ])("$name, 누가 고르기 전까지만 센다", ({ view }) => {
      expect(backTo(view)).toEqual(BEFORE_CHOOSING);
    });

    it("고르는 때를 지났다가 그때로 돌아왔으면 누가 고르기 전까지만 센다", () => {
      expect(backTo(passing([true, false, false]), [...SEEN, PLAY])).toEqual(
        BEFORE_CHOOSING,
      );
    });

    it("다음 판에서도 고른 자리가 보이는 게임이면, 다음 판까지 봤어도 그 판에서 누가 고르기 전까지만 센다", () => {
      const continued = (roundNumber: number, pressed: boolean[]) => ({
        phase: "play",
        roundNumber,
        continued: pressed,
      });
      const seen = [
        continued(1, [false, false]),
        continued(1, [false, true]),
        continued(2, [false, false]),
      ];
      expect(backTo(continued(1, [true, false]), seen)).toEqual(
        BEFORE_CHOOSING,
      );
    });

    it.each([
      {
        name: "고른 사람이 같고 다른 칸이 다르면",
        view: passing([false, false, true], 26),
        seen: SEEN,
      },
      {
        name: "두 화면 모두 고르는 때가 지난 것이면",
        view: OTHER_PLAY,
        seen: [...SEEN, PLAY],
      },
      {
        name: "다음 판의 고르는 때면",
        view: passing([true, false, false], 26, 2),
        seen: [...SEEN, PLAY],
      },
      {
        name: "아직 아무도 고르지 않았으면",
        view: passing([true, false, false]),
        seen: [NOBODY],
      },
    ])("$name, 돌아간 것으로 보지 않는다", ({ view, seen }) => {
      expect(backTo(view, seen)).toBeNull();
    });
  });

  it("다시 이어질 때마다 그 전에 받은 화면 수를 적는다", () => {
    const { match, back } = played();
    const linked = (at: string) =>
      match.receive(
        { view: viewOf(at), events: [] },
        2,
        undefined,
        true,
        undefined,
        true,
      );
    back("다", 2);
    expect(match.links).toEqual([]);
    linked("라");
    linked("마");
    expect(match.links).toEqual([3, 4]);
  });

  describe("새로고침한 기기가 받은, 방장이 돌아온 자리의 화면", () => {
    /** 새로고침한 뒤 걸음 3과 4의 화면을 받았고, 내 행동 둘이 기록에 있다. 이어서 `step`의 화면이 온다 */
    const next = ({
      resumed = true,
      resync = true,
      relinked = true,
      step = 3,
    } = {}) => {
      const { match, receive } = open({ mine: 2, step: 3 });
      match.restore([], undefined, { lost: 2, resumed });
      receive("나", 2, false, 4);
      match.receive(
        { view: viewOf("앞 화면"), events: [] },
        1,
        undefined,
        resync,
        step,
        relinked,
      );
      return match;
    };

    it("다시 이어진 뒤 처음 왔고 걸음이 앞에 받은 화면보다 앞이면 그 자리를 적는다", () => {
      const match = next();
      expect([match.rewinds, match.strayed]).toEqual([[2], false]);
      expect(match.seen).toEqual(seenOf("가", "나", "앞 화면"));
    });

    it.each([
      { name: "새로고침한 적이 없으면", resumed: false },
      { name: "다시 이어진 뒤 처음 온 것이 아니면", relinked: false },
      { name: "지금 화면으로 온 것이 아니면", resync: false },
      { name: "걸음이 그대로면", step: 4 },
    ])("$name 적지 않는다", ({ name: _, ...how }) => {
      expect(next(how).rewinds).toEqual([]);
    });

    it("이미 적은 화면이 다시 온 것이면 적지 않는다", () => {
      const match = next();
      match.receive(
        { view: viewOf("가"), events: [] },
        1,
        undefined,
        true,
        2,
        true,
      );
      expect([match.rewinds, match.seen.length]).toEqual([[2], 3]);
    });

    it("또 새로고침하면 받은 화면과 함께 처음부터 다시 적는다", () => {
      expect(next().rewinds).toEqual([2]);
      const { match, receive } = open({ mine: 1, step: 3 });
      match.restore([], undefined, { lost: 1, resumed: true });
      receive("나", 1, false, 4);
      expect([match.rewinds, match.seen.length]).toEqual([[], 2]);
    });
  });

  /** 걸음 0·1·3의 화면을 받고 2의 화면은 놓쳤다. 걸음 1에서 내 첫 행동이 기록에 들었다 */
  function missedOne() {
    const { match, receive } = open();
    receive("나", 1, false, 1);
    receive("라", 2, true, 3);
    return match;
  }

  it.each([
    { steps: 1, kept: { screens: 1, moves: 0 } },
    { steps: 2, kept: { screens: 2, moves: 1 } },
    { steps: 3, kept: { screens: 2, moves: 1 } },
    { steps: 4, kept: { screens: 3, moves: 2 } },
  ])(
    "걸음 $steps개가 그대로면 그 안에서 받은 화면과 내 행동만 센다",
    ({ steps, kept }) => {
      expect(missedOne().keptUpTo(steps)).toEqual(kept);
    },
  );

  it("새로고침한 기기는 남겨 둔 행동이 기록보다 둘 이상 많으면 돌아갔다고 보고, 행동을 보내지 않는다", () => {
    const { match, actions } = open();
    match.restore([kept('"하나"'), kept('"둘"')]);
    expect(match.keptUpTo(null)).toEqual({ screens: 0, moves: 0 });
    expect(actions()).toEqual([]);
  });

  it("새로고침하기 전에 돌아간 자리도 남는다", () => {
    const { match, receive } = open();
    match.restore([], undefined, { keptMoves: 0 });
    receive("나", 1, false, 1);
    expect(match.keptUpTo(null)).toEqual({ screens: 0, moves: 0 });
    expect(match.keptUpTo(2)).toEqual({ screens: 0, moves: 0 });
  });
});

describe("결과를 기다리던 행동을 고른 화면의 걸음", () => {
  /** 첫 걸음 뒤의 화면 「나」에서 「하나」를 보내고, 전에 들은 걸음 `standing`개를 가진 방장이 돌아왔다 */
  const returned = (standing: number) => {
    const room = open();
    room.receive("나", 0, false, 1);
    room.match.submit("하나");
    room.match.resendLost(0, standing);
    return room;
  };

  it("방장에게 남아 있으면 그대로 다시 보낸다", () => {
    const { actions, match } = returned(2);
    expect(actions()).toEqual(["하나", "하나"]);
    expect(match.awaiting()).toBe(true);
  });

  it("방장에게 없으면 보내지 않고, 새 화면에서 다시 고른다", () => {
    const { actions, match, receive } = returned(1);
    receive("다른 나", 0, true, 0);
    expect([match.awaiting(), match.sending()]).toEqual([false, null]);
    expect(match.submit("둘").ok).toBe(true);
    expect(actions()).toEqual(["하나", "둘"]);
  });
});

/** 「나」에서 「하나」를 보내고 결과를 기다리는데, 전에 들은 걸음이 하나만 남은 방장이 돌아와 다른 화면을 보냈다 */
function returnedEarlier() {
  const room = open();
  room.receive("나", 0, false, 1);
  room.match.submit("하나");
  room.match.resendLost(0, 1);
  room.receive("다른 나", 0, true, 0);
  return room;
}

describe("돌아온 방장의 새 화면에서 다시 고른다", () => {
  it("전과 같은 행동이면 보낸 목록에 하나로 둔다", () => {
    const { match, actions } = returnedEarlier();
    match.submit("하나");
    expect(actions()).toEqual(["하나", "하나"]);
    expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
  });

  it("다른 행동이면 앞의 것을 목록에서 빼고, 다르게 골랐다는 표시를 남긴다", () => {
    const { match } = returnedEarlier();
    match.submit("둘");
    expect([match.sent, match.withdrew]).toEqual([['"둘"'], true]);
  });

  it("표시는 새로 고른 것이 받아들여지고 방장이 또 돌아와도 풀리지 않는다", () => {
    const { match, receive } = returnedEarlier();
    match.submit("둘");
    receive("다", 1, false, 1);
    match.resendLost(0, 1);
    receive("다른 나", 0, true, 0);
    match.submit("둘");
    receive("다", 1, false, 1);
    expect([match.sent, match.withdrew]).toEqual([['"둘"'], true]);
  });

  it("거절되면 새 화면에서 보낸 것으로 적고, 기록에 든 적이 없으니 목록에서 뺀다", () => {
    const { match } = returnedEarlier();
    match.submit("하나");
    match.rejected({ at: 0, refuted: false }, 1);
    expect(match.sent).toEqual([]);
    expect(match.rejections).toMatchObject([
      { action: '"하나"', saw: 3, screen: seenOf("다른 나")[0] },
    ]);
  });
});

describe("돌아온 방장이 마지막 행동을 고른 차례를 다시 보여 줬는데 고르지 않았나", () => {
  it("그 차례가 다시 왔고 아무것도 보내지 않았으면 그렇다", () => {
    expect(returnedEarlier().match.lastSkipped).toBe(true);
  });

  it("새로고침한 참가자도 같다", () => {
    const before = open();
    before.match.submit("하나");
    const { match } = open();
    match.restore(before.match.outbox, undefined, {
      heard: { standing: 0, lost: true, fromOneLink: false },
    });
    expect(match.lastSkipped).toBe(true);
  });

  it("그 차례를 아직 다시 보지 못했으면 아니다", () => {
    const { match } = returnedEarlier();
    match.resendLost(0, 0);
    match.receive(
      { view: { at: "남의 차례", decision: null } as never, events: [] },
      0,
      undefined,
      true,
      0,
    );
    expect(match.lastSkipped).toBe(false);
  });

  it("그보다 앞 차례만 다시 왔으면 아니다", () => {
    const { match, receive } = open();
    match.submit("하나");
    receive("나", 1, false, 1);
    match.submit("둘");
    match.resendLost(0, 0);
    receive("다른 가", 0, true, 0);
    expect(match.lastSkipped).toBe(false);
  });

  it("다시 골라 결과를 기다리는 중이면 아니다", () => {
    const { match } = returnedEarlier();
    match.submit("하나");
    expect(match.lastSkipped).toBe(false);
  });

  it("다시 고른 것이 받아들여졌으면 아니다", () => {
    const { match, receive } = returnedEarlier();
    match.submit("하나");
    receive("다", 1, false, 1);
    expect(match.lastSkipped).toBe(false);
  });

  it("남아 있는 걸음에서 이미 기록에 든 것을 본 행동이면 아니다", () => {
    const { match, receive } = open();
    match.submit("하나");
    receive("나", 1, false, 1);
    match.resendLost(0, 2);
    receive("다른 나", 0, true, 1);
    expect(match.lastSkipped).toBe(false);
  });
});

describe("다시 온 차례를 고르지 않고 지나갔다", () => {
  const passed = {
    view: { at: "지나감", decision: null } as never,
    events: [],
  };

  it("그 행동을 목록에서 빼고, 다르게 골랐다는 표시를 남긴다", () => {
    const { match } = returnedEarlier();
    match.receive(passed, 0, undefined, false, 1);
    expect([match.sent, match.withdrew]).toEqual([[], true]);
  });

  it("누가 그만둬 끝났으면 그대로 둔다", () => {
    const { match } = returnedEarlier();
    match.receive(
      { view: { at: "그만둠", decision: null } as never, events: [] },
      0,
      undefined,
      false,
      1,
    );
    expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
  });

  it("다시 고른 것의 결과를 기다리는 동안은 그대로 둔다", () => {
    const { match } = returnedEarlier();
    match.submit("하나");
    match.receive(passed, 0, undefined, false, 1);
    expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
  });

  it("그 차례가 다시 온 적이 없으면 그대로 둔다", () => {
    const { match } = returnedEarlier();
    match.resendLost(0, 0);
    match.receive(passed, 0, undefined, true, 0);
    expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
  });
});

describe("지금 이어진 방장에게 보낸 행동은 목록에서 빼지 않는다", () => {
  /** 기록 속 내 행동 수가 없는 화면 */
  const unnumbered = (match: Match, at: string) =>
    match.receive({ view: viewOf(at), events: [] });

  it("기기가 다시 보낸 행동", () => {
    const { match, receive } = open();
    receive("나", 0, false, 1);
    match.submit("하나");
    match.resendLost(0, 2);
    unnumbered(match, "나");
    unnumbered(match, "다");
    expect(match.lastSkipped).toBe(false);
    match.submit("둘");
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });

  it("사람이 다시 고른 행동", () => {
    const { match } = returnedEarlier();
    match.submit("하나");
    unnumbered(match, "다");
    expect(match.lastSkipped).toBe(false);
    match.submit("둘");
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });

  describe("걸음을 잃지 않은 방장과 한 번 더 이어졌다", () => {
    /** 다시 보낸 「하나」의 기다림이 풀린 뒤, 지난 걸음이 그대로인 방장과 또 이어졌다 */
    const relinked = () => {
      const { match, receive } = open();
      receive("나", 0, false, 1);
      match.submit("하나");
      match.resendLost(0, 2);
      unnumbered(match, "나");
      unnumbered(match, "다");
      expect(match.awaiting()).toBe(false);
      match.resendLost(0, 2);
      receive("다른 나", 0, true, 1);
      return match;
    };

    it("다시 고르면 따로 적는다", () => {
      const match = relinked();
      expect(match.submit("하나")).toEqual({ ok: true });
      expect(match.sent).toEqual(['"하나"', '"하나"']);
    });

    it("차례가 지나가도 그대로 둔다", () => {
      const match = relinked();
      match.receive(
        { view: { at: "지나감", decision: null } as never, events: [] },
        0,
        undefined,
        false,
        2,
      );
      expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
    });
  });

  it("끊긴 적 없는 방에서 같은 행동을 또 고르면 따로 적는다", () => {
    const { match } = open();
    match.submit("하나");
    unnumbered(match, "나");
    match.submit("하나");
    expect(match.sent).toEqual(['"하나"', '"하나"']);
  });
});

describe("여럿이 함께 고르는 행동을 다시 고른다", () => {
  const kinds = [
    {
      name: "하트에서 넘길 카드",
      action: { type: "pass", cards: ["H2", "H3", "H4"] },
    },
    { name: "「다음 판」", action: { type: "continue" } },
  ];
  /** 돌아온 방장에게 다른 사람이 고른 걸음이 같은 자리에 남아 있다 */
  const chosenAgain = (action: unknown, dealNow: number) => {
    let deal = 1;
    const { match, receive } = open({ deal: () => deal });
    match.submit(action as never);
    receive("나", 1, false, 1);
    match.resendLost(0, 2);
    receive("다른 가", 0, true, 1);
    deal = dealNow;
    match.submit(action as never);
    return match.sent;
  };

  it.each(kinds)("같은 판이면 목록에 하나로 둔다: $name", ({ action }) => {
    expect(chosenAgain(action, 1)).toEqual([JSON.stringify(action)]);
  });

  it.each(kinds)("다른 판이면 따로 적는다: $name", ({ action }) => {
    expect(chosenAgain(action, 2)).toHaveLength(2);
  });

  it("차례에 따라 고르는 행동은 같은 판이어도 따로 적는다", () => {
    expect(chosenAgain({ type: "call" }, 1)).toHaveLength(2);
  });
});

describe("전에 기록에 들었던 행동을 다시 골랐다가 거절됐다", () => {
  const refused = () => {
    const { match, receive } = open();
    match.submit("하나");
    receive("나", 1, false, 1);
    match.resendLost(0, 1);
    receive("다른 가", 0, true, 0);
    match.submit("하나");
    match.rejected({ at: 0, refuted: false }, 1);
    return { match, receive };
  };

  it("다른 행동을 고르면 앞의 것을 빼고 표시를 남긴다", () => {
    const { match } = refused();
    match.submit("둘");
    expect([match.sent, match.withdrew]).toEqual([['"둘"'], true]);
  });

  it("같은 행동을 또 고르면 목록에 하나로 둔다", () => {
    const { match } = refused();
    match.submit("하나");
    expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
  });

  it("한 번 더 보낸 뒤에 또 고르면 따로 적는다", () => {
    const { match } = refused();
    match.submit("하나");
    match.receive({ view: viewOf("다"), events: [] });
    match.submit("하나");
    expect(match.sent).toEqual(['"하나"', '"하나"']);
  });

  it("걸음을 세지 않는 방에서도, 같은 행동을 또 고르면 목록에 하나로 둔다", () => {
    const { match, back, next } = played();
    back("가", 0);
    match.rejected({ at: 0, refuted: false }, 1);
    next("다른 가", 0);
    match.submit("하나");
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });

  it("그 뒤에 차례가 지나가도 같다", () => {
    const { match, receive } = refused();
    receive("또 다른 가", 0, false, 1);
    match.receive(
      { view: { at: "지나감", decision: null } as never, events: [] },
      0,
      undefined,
      false,
      2,
    );
    expect([match.sent, match.withdrew]).toEqual([[], true]);
  });
});

describe("같은 차례에 다르게 골라도 앞의 것을 빼지 않고 표시만 남긴다", () => {
  it("다시 보내, 남아 있는 걸음에서 기록에 든 것을 본 행동", () => {
    const { match, receive } = open();
    receive("나", 0, false, 1);
    match.submit("하나");
    receive("다", 1, false, 2);
    match.resendLost(0, 1);
    receive("다른 나", 0, true, 0);
    match.submit("하나");
    receive("다른 다", 1, false, 1);
    match.resendLost(0, 2);
    receive("다른 라", 0, true, 1);
    match.submit("둘");
    expect([match.sent, match.withdrew]).toEqual([['"하나"', '"둘"'], true]);
  });

  it("남아 있는 걸음에서 이미 기록에 든 것을 본 행동", () => {
    const { match, receive } = open();
    match.submit("하나");
    receive("나", 1, false, 1);
    match.resendLost(0, 2);
    receive("다른 나", 0, true, 1);
    match.submit("둘");
    expect([match.sent, match.withdrew]).toEqual([['"하나"', '"둘"'], true]);
  });

  it("새로고침하기 전에, 남아 있는 걸음에서 기록에 든 것을 본 행동", () => {
    const before = open();
    before.match.submit("하나");
    before.receive("나", 1, false, 1);
    before.match.submit("둘");
    const { match } = open();
    match.restore(before.match.outbox, undefined, {
      heard: { standing: 2, lost: true, fromOneLink: false },
    });
    match.submit("셋");
    expect([match.sent, match.withdrew]).toEqual([
      ['"하나"', '"둘"', '"셋"'],
      true,
    ]);
  });

  it("다시 이어진 뒤에 보낸 행동", () => {
    const { match, receive } = returnedEarlier();
    match.submit("하나");
    receive("다", 1, false, 1);
    match.submit("둘");
    receive("라", 2, false, 2);
    receive("마", 1, false, 3);
    match.submit("셋");
    expect([match.sent, match.withdrew]).toEqual([
      ['"하나"', '"둘"', '"셋"'],
      true,
    ]);
  });
});

describe("새로고침한 참가자가 결과를 기다리던 행동을 되살린다", () => {
  const pending = (step?: number) => ({
    action: '"하나"',
    id: "test-하나",
    screen: null,
    saw: null,
    ...(step === undefined ? {} : { step }),
  });

  it.each([
    {
      name: "고른 화면이 방장에게 남아 있으면 다시 보낸다",
      step: 1,
      again: true,
    },
    {
      name: "고른 화면이 방장에게 없으면 보내지 않는다",
      step: 2,
      again: false,
    },
    {
      name: "걸음을 적지 않은 것은 전에 들은 걸음이 모두 남아 있으면 다시 보낸다",
      lost: false,
      again: true,
    },
    {
      name: "걸음을 적지 않은 것은 전에 들은 걸음이 하나라도 없으면 보내지 않는다",
      lost: true,
      again: false,
    },
  ])("$name", ({ step, lost = true, again }) => {
    const { match, actions } = open();
    match.restore([pending(step)], undefined, {
      heard: { standing: 2, lost, fromOneLink: false },
    });
    expect([actions(), match.awaiting()]).toEqual([
      again ? ["하나"] : [],
      again,
    ]);
  });

  it("다른 행동을 고르면 앞의 것을 빼고, 다시 새로고침해도 표시가 남는다", () => {
    const heard = { standing: 1, lost: true, fromOneLink: false };
    const { match } = open();
    match.restore([pending(1)], undefined, { heard });
    match.submit("둘");
    expect([match.sent, match.withdrew]).toEqual([['"둘"'], true]);
    const again = open().match;
    again.restore(match.outbox, undefined, {
      heard,
      withdrew: match.withdrew,
    });
    expect(again.withdrew).toBe(true);
  });

  describe("고른 화면이 방장에게 남아 있으면, 다르게 골라도 목록에서 빼지 않는다", () => {
    const heard = { standing: 2, lost: true, fromOneLink: false };

    it.each([
      { name: "결과를 받지 못한 행동", entry: pending(1) },
      { name: "전에 기록에 들었던 행동", entry: { ...pending(1), done: 2 } },
    ])("기기가 다시 보낸 뒤: $name", ({ entry }) => {
      const { match } = open();
      match.restore([entry], undefined, { heard });
      match.receive({ view: viewOf("나"), events: [] });
      match.submit("둘");
      expect(match.sent).toEqual(['"하나"', '"둘"']);
    });

    it.each([
      { name: "걸음을 적은 것", entry: pending(1), lost: true },
      { name: "걸음을 적지 않은 것", entry: pending(), lost: false },
    ])(
      "내 행동 수를 듣지 못해 다시 보내지 않은 뒤: $name",
      ({ entry, lost }) => {
        const { match, receive } = open({ mine: undefined });
        match.restore([entry], undefined, { heard: { ...heard, lost } });
        receive("나", 0, false, 2);
        expect(match.submit("둘")).toEqual({ ok: true });
        expect(match.sent).toEqual(['"하나"', '"둘"']);
      },
    );
  });

  it("걸음을 적지 않은 것도, 전에 들은 걸음이 방장에게 없으면 다른 행동을 고를 때 뺀다", () => {
    const { match } = open();
    match.restore([pending()], undefined, {
      heard: { standing: 1, lost: true, fromOneLink: false },
    });
    match.submit("둘");
    expect([match.sent, match.withdrew]).toEqual([['"둘"'], true]);
  });

  it("다 남기지 못해 몇 번째 행동인지 모르면 빼지 않는다", () => {
    const { match } = open();
    match.restore([pending(1)], undefined, {
      uncounted: true,
      heard: { standing: 1, lost: true, fromOneLink: false },
    });
    match.submit("둘");
    expect(match.sent).toEqual(['"하나"', '"둘"']);
  });

  describe("다시 보낸 뒤 방장이 또 돌아온다", () => {
    const resent = () => {
      const opened = open({ step: 2 });
      opened.match.restore([pending(1)], undefined, {
        heard: { standing: 3, lost: false, fromOneLink: false },
      });
      expect(opened.actions()).toEqual(["하나"]);
      return opened;
    };

    it("고른 화면이 방장에게 없으면 다시 보내지 않고 기다림을 푼다", () => {
      const { match, actions } = resent();
      match.resendLost(0, 1);
      expect([actions(), match.awaiting()]).toEqual([["하나"], false]);
    });

    it("고른 화면이 방장에게 남아 있으면 다시 보낸다", () => {
      const { match, actions } = resent();
      match.resendLost(0, 2);
      expect([actions(), match.awaiting()]).toEqual([["하나", "하나"], true]);
    });
  });

  describe("첫 화면의 기록에 이미 든 행동 뒤에 방장이 돌아온다", () => {
    const recorded = (standing: number) => {
      const { match, receive } = open({ mine: 1, step: 1 });
      match.restore([pending(0)], undefined, {
        heard: { standing: 2, lost: false, fromOneLink: false },
      });
      match.resendLost(0, standing);
      receive("나", 0, true, 0);
      return match;
    };

    it("방장이 그 걸음을 잃었으면, 같은 행동을 다시 골라도 목록에 하나다", () => {
      const match = recorded(1);
      expect(match.submit("하나")).toEqual({ ok: true });
      expect([match.sent, match.withdrew]).toEqual([['"하나"'], false]);
    });

    it("그 걸음이 방장에게 남아 있으면, 다르게 골라도 목록에서 빼지 않는다", () => {
      const match = recorded(2);
      expect(match.submit("둘")).toEqual({ ok: true });
      expect(match.sent).toEqual(['"하나"', '"둘"']);
    });
  });
});
