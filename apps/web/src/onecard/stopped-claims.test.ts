// @vitest-environment node
// 부정이 드러나 판이 멈춘 뒤에도 발표한 청구는 게임 기록에 한 번씩, 발표한 차례로 남는다
import { ManualClock, Party } from "@game/fair-play";
import {
  type Action,
  createOnecardScenario,
  type OnecardState,
} from "@game/onecard-engine";
import { describe, expect, it } from "vitest";

import { LocalMatch } from "@/game/local-match";
import { until } from "@/hwatu/fair-room-fixture";

import {
  gathered,
  reloadHost,
  startOnecard,
  stateOf,
  toNextBoard,
  viewOf,
} from "./brink-fixture";
import { onecardKit } from "./kit";

const shout = (batch: number): Action => ({
  type: "claims",
  batch,
  shouts: [{ seat: 1, seen: 0, id: `shout-${batch}` }],
});
const FIRST = shout(0);
const SECOND = shout(1);
const PLAY: Action = { type: "play", card: "S3" };

/** 내 차례인 두 사람 판. `hand`가 한 장이면 그 카드를 내고 게임이 끝난다. `holds` 행동의 준비는 `release`까지 끝나지 않는다 */
function table(holds: Action["type"] | null, hand = ["S3", "D9"]) {
  const initialState = createOnecardScenario({
    hands: [hand, ["C8", "C9", "C10", "CJ"]] as never,
    pile: ["S5"],
  });
  let holding = false;
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const match = new LocalMatch({
    kit: onecardKit,
    rules: initialState.rules,
    seed: 1,
    humanSeat: 0,
    humanSeats: [0, 1],
    initialState,
    clock: new ManualClock(),
    prepare: async (_state, _seat, action) => {
      if (action.type === holds) {
        holding = true;
        await gate;
      }
      return { ok: true, action };
    },
  });
  return {
    match,
    held: () => until(() => holding, "준비 시작"),
    release: () => release(),
    log: () => match.actionLog().map((e) => e.action),
    version: () => (match.rawState() as OnecardState).version,
  };
}

describe("판이 멈춘 뒤의 청구 발표", () => {
  it("판은 그대로 두었다가 게임을 끝낼 때 기록에 넣는다", () => {
    const { match, log, version } = table(null);
    const before = version();
    match.halt("멈춤");
    match.submitHost(0, FIRST);
    match.submitHost(0, SECOND);
    expect([log(), version()]).toEqual([[], before]);
    // 방장은 이 알림을 듣고 판 끝 기록을 공개한다
    const told: Action[][] = [];
    match.onApplied(() => told.push(log()));
    match.end();
    expect(told).toEqual([[onecardKit.retireAction, FIRST, SECOND]]);
  });

  it.each<[string, Action[]]>([
    ["앞 행동을 기다리던", [PLAY]],
    ["준비하던", []],
  ])("멈출 때 %s 청구도 게임을 끝낼 때 한 번 넣는다", async (_, before) => {
    const { match, log, held, release } = table(before[0]?.type ?? "claims");
    for (const action of before) match.submit(action);
    const landed = match.submitHost(0, FIRST);
    await held();
    match.halt("멈춤");
    release();
    await landed;
    expect(log()).toEqual(before);
    expect(match.resumeState().waiting).toEqual([FIRST]);
    match.end();
    expect(log()).toEqual([...before, onecardKit.retireAction, FIRST]);
    expect(match.resumeState().waiting).toBeUndefined();
  });

  it("멈추기 전에 끝난 게임이면 바로 기록에 넣는다", async () => {
    const { match, log, held, release } = table("claims", ["S3"]);
    match.submit(PLAY);
    const landed = match.submitHost(0, FIRST);
    await held();
    match.halt("멈춤");
    expect(log()).toEqual([PLAY, FIRST]);
    match.submitHost(0, SECOND);
    release();
    await landed;
    expect(log()).toEqual([PLAY, FIRST, SECOND]);
  });

  it("멈추기 전에 준비하던 수가 게임을 끝내면 기다리던 청구를 한 번씩 이어 넣고 알린다", async () => {
    const { match, log, held, release } = table("play", ["S3"]);
    const told: Action[][] = [];
    match.onApplied(() => told.push(log()));
    match.submit(PLAY);
    const landed = match.submitHost(0, FIRST);
    await held();
    match.halt("멈춤");
    match.submitHost(0, SECOND);
    release();
    await landed;
    expect(log()).toEqual([PLAY, FIRST, SECOND]);
    expect(told[0]).toEqual([PLAY, FIRST, SECOND]);
  });

  it("다른 참가자의 틀린 카드 값으로 멈춘 방: 방장이 새로고침한 뒤 끝내도 발표한 외침이 기록에 있다", async () => {
    const room = await startOnecard({ players: 3, bankrupt: true });
    const { guest } = room;
    while (stateOf(room.host).turn !== 0) await toNextBoard(room);
    const real = Party.prototype.revealKey;
    Party.prototype.revealKey = function (this: Party, slot, why) {
      const key = real.call(this, slot, why);
      return this.id === 2 && why !== "audit" ? key + 1n : key;
    };
    try {
      room.host.match?.submit({ type: "draw" });
      await until(() => !!room.host.match?.halted, "멈춤");
    } finally {
      Party.prototype.revealKey = real;
    }
    const claim = guest.claims?.claim({}, { seen: viewOf(guest).turnNo });
    await gathered(room);
    await reloadHost(room);
    room.host.abandon();
    await until(() => room.audits.length === 2, "끝 결과");
    const ids = (
      room.host.match?.actionLog() as { action: Action }[] | undefined
    )?.flatMap(({ action }) =>
      action.type === "claims" ? action.shouts.map((s) => s.id) : [],
    );
    expect(ids).toEqual([claim?.claimId]);
    expect(room.audits).toEqual([{ ok: true }, { ok: true }]);
  });
});
