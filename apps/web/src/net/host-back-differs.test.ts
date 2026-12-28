// @vitest-environment node
/**
 * 방장이 앞자리로 돌아온 뒤 한 참가자가 전과 다른 화면을 봤으면, 끝 기록이 맞아도 그 참가자의 확인은 실패로 남는다. 다른
 * 참가자는 그대로다
 */
import { expect, it } from "vitest";

import * as hearts from "@/hearts/fair-room-fixture";
import { heartsKit } from "@/hearts/kit";

import type { AuditResult, GuestRoom } from "./guest-room";
import type { HostRoom } from "./host-room";
import { auditsOf } from "./trick-room-fixture";

type State = Parameters<typeof heartsKit.viewOf>[0];
type Move = { seat: number; action: Parameters<typeof heartsKit.step>[2] };

/** 방장과 손님 둘이 하는 일반방. 첫 판을 `moves` 행동까지 뒀다 */
async function played(moves: number) {
  const room = await hearts.setup(2, undefined, undefined, 100);
  const host = room.host as unknown as HostRoom;
  const guests = room.guests as unknown as GuestRoom[];
  host.setFair(null);
  await host.start();
  await hearts.until(() => guests.every((g) => g.match !== null));
  const match = host.match as unknown as {
    rawState(): State;
    actionLog(): Move[];
    onApplied(listener: () => void): void;
  };
  /** 기록 길이마다의 상태 */
  const states = [match.rawState()];
  match.onApplied(() => {
    states[match.actionLog().length] = match.rawState();
  });
  await hearts.playUntil(
    room.host as never,
    room.guests as never,
    () => match.actionLog().length >= moves,
    room.incidents,
  );
  const log = match.actionLog();
  const [liedTo, other] = guests as [GuestRoom, GuestRoom];
  const audits = [auditsOf(liedTo), auditsOf(other)];
  /** 방장이 첫 손님에게만 `state`의 화면을 보낸다 */
  const tell = (state: State, at: number, resync = false) =>
    host.transport.send(
      {
        t: "snapshot",
        view: heartsKit.viewOf(state, 1),
        events: [],
        mine: log.slice(0, at).filter((e) => e.seat === 1).length,
        ...(resync ? { resync } : {}),
      } as never,
      "g0",
    );
  return {
    /** 기록이 `at`개이던 자리로 돌아간다 */
    back: (at: number) => tell(states[at] as State, at, true),
    /** 그 뒤를 기록대로 `to`개까지 다시 보낸다 */
    same: (from: number, to: number) => {
      for (let at = from + 1; at <= to; at++) tell(states[at] as State, at);
    },
    /** 기록 `at`번째 행동을 같은 사람의 다른 행동으로 바꾼 화면을 보낸다 */
    other: (at: number) => tell(changed(states[at] as State, log[at]), at + 1),
    /** 처음으로 돌아가 다르게 나눈 첫 화면을 보낸다 */
    dealAgain: () => {
      const rules = (states[0] as State).rules;
      tell(heartsKit.createMatch(rules, 2).state, 0, true);
    },
    /** `seat`번 자리가 카드를 낸 행동 가운데 다른 카드를 낼 수도 있던 것 */
    choiceOf: (seat: number) =>
      log.findIndex(
        (e, i) => e.seat === seat && others(states[i] as State, e).length > 0,
      ),
    log,
    verdicts: async (): Promise<AuditResult[]> => {
      host.abandon();
      await hearts.until(() => audits.every((a) => a.length > 0));
      return audits.map((a) => a[0] as AuditResult);
    },
  };
}

/** 이 행동 대신 낼 수 있던 다른 카드를 낸 뒤의 상태들 */
function others(state: State, { seat, action }: Move): State[] {
  if (action.type !== "play") return [];
  const { decision } = heartsKit.viewOf(state, seat);
  const cards = decision?.kind === "play" ? decision.cards : [];
  return cards
    .filter((card) => card !== action.card)
    .flatMap((card) => {
      const result = heartsKit.step(state, seat, { type: "play", card });
      return result.ok ? [result.state] : [];
    });
}

function changed(state: State, move: Move | undefined): State {
  const [after] = move ? others(state, move) : [];
  if (!after) throw new Error("바꿀 수 있는 행동이 아니다");
  return after;
}

const DIFFERS = {
  ok: false,
  reason: expect.stringMatching(
    /^게임 중 받은 \d+번째 화면이 기록과 맞지 않아요\.$/,
  ),
};

it("같은 화면만 다시 보냈으면 둘 다 문제가 없다", async () => {
  const room = await played(20);
  room.back(12);
  room.same(12, room.log.length);
  expect(await room.verdicts()).toEqual([{ ok: true }, { ok: true }]);
});

it.each([
  { who: "방장", seat: 0 },
  { who: "다른 손님", seat: 2 },
])("$who 행동을 다르게 들은 참가자만 실패한다", async ({ seat }) => {
  const room = await played(20);
  const at = room.choiceOf(seat);
  room.back(at);
  room.other(at);
  expect(await room.verdicts()).toEqual([DIFFERS, { ok: true }]);
});

type Room = Awaited<ReturnType<typeof played>>;

it.each([
  {
    what: "다른 행동을",
    lie: (room: Room, at: number) => {
      room.back(at);
      room.other(at);
    },
  },
  { what: "다시 나눈 카드를", lie: (room: Room) => room.dealAgain() },
])(
  "$what 본 뒤에는 전과 같은 화면이 거듭 와도 실패로 남는다",
  async ({ lie }) => {
    const room = await played(20);
    const at = room.choiceOf(0);
    lie(room, at);
    for (let i = 0; i < 2; i++) {
      room.back(at);
      room.same(at, room.log.length);
    }
    expect(await room.verdicts()).toEqual([DIFFERS, { ok: true }]);
  },
);
