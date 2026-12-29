// @vitest-environment node
/** 새로고침한 방장은 남긴 카드 열쇠를 모두 되살린 뒤에 참가자의 행동에 답한다 */
import { type FairDevice, hwatuDealId, onecardDealId } from "@game/fair-play";
import { nyrongppongBeginnerBot } from "@game/nyrongppong-ai";
import { expect, it } from "vitest";

import { type AnyHost, until } from "@/hwatu/fair-room-fixture";
import {
  openNyrongppong,
  reloadHost as reloadNyrongppongHost,
  shown,
} from "@/hwatu/nyrongppong-reload-guest-fixture";
import {
  type OnecardRoom,
  reloadHost,
  startOnecard,
  stateOf,
  toBrink,
  turnShown,
  viewOf,
} from "@/onecard/brink-fixture";

import { losesUntilBack } from "./unopened-round-fixture";

interface HostTable {
  device: FairDevice;
  prepare(state: unknown, seat: number, action: object): Promise<unknown>;
}

interface Played {
  type: string;
  fairSlots?: number[];
}

/** 참가자가 낸 카드의 자리 */
const playedIn = (host: AnyHost) =>
  (host.match?.actionLog() ?? [])
    .filter((e) => e.seat === 1)
    .flatMap((e) => (e.action as Played).fairSlots ?? []);

/** 방장이 새로고침해 돌아온 바로 그때의 방장과, 참가자가 다시 이어지기를 기다리는 일 */
const reloadOnecard = (room: OnecardRoom) => {
  const linked = reloadHost(room);
  return { host: room.host, linked };
};
const reloadNyrongppong = (
  room: Awaited<ReturnType<typeof openNyrongppong>>,
) => {
  const linked = reloadNyrongppongHost(room);
  return { host: room.now.host, linked };
};

const DEALS = { 원카드: onecardDealId(1, 0), 나이롱뽕: hwatuDealId(1, 0) };

async function startNyrongppong() {
  const room = await openNyrongppong("낸 카드");
  await room.now.host.start();
  await until(() => room.guest.match !== null, "첫 화면");
  return room;
}

/** 참가자가 카드를 낸 방 */
const PLAYED = {
  원카드: async () => {
    const room = await startOnecard({ bankrupt: true });
    await toBrink(room);
    const played = playedIn(room.host);
    return { played, reload: () => reloadOnecard(room) };
  },
  나이롱뽕: async () => {
    const room = await startNyrongppong();
    await room.play(() => playedIn(room.now.host).length === 2);
    const played = playedIn(room.now.host);
    return { played, reload: () => reloadNyrongppong(room) };
  },
};

it.each(["원카드", "나이롱뽕"] as const)(
  "%s: 참가자가 낸 카드를 모두 다시 연 뒤에 답한다",
  async (game) => {
    const { played, reload } = await PLAYED[game]();
    expect(played).not.toEqual([]);

    const { host, linked } = reload();
    const fair = host.fair as unknown as HostTable;
    await fair.prepare(host.match?.rawState(), 1, { type: "없음" });
    expect(
      played.filter((s) => fair.device.open(DEALS[game], s) === null),
    ).toEqual([]);
    await linked;
  },
);

/** 참가자가 카드를 낼 차례인 방과, 그때 낼 카드 */
const TO_PLAY = {
  원카드: async () => {
    const room = await startOnecard();
    const { host, guest, incidents } = room;
    const card = () => viewOf(guest).moves.find((m) => m.type === "play");
    await turnShown(host, [guest]);
    while (stateOf(host).turn !== 1 || !card()) {
      const { turn } = stateOf(host);
      (turn === 1 ? guest : host).match?.submit({ type: "draw" });
      await until(() => stateOf(host).turn !== turn, "다음 차례");
      await turnShown(host, [guest]);
    }
    const reload = () => reloadOnecard(room);
    return { host, guest, incidents, card: card(), reload };
  },
  나이롱뽕: async () => {
    const room = await startNyrongppong();
    const { guest, incidents } = room;
    const decision = () =>
      shown(guest)?.decision as { kind: string } | null | undefined;
    await room.play(() => decision()?.kind === "discard");
    const card = nyrongppongBeginnerBot.decide(
      shown(guest) as never,
      { seed: 1 } as never,
    );
    const reload = () => reloadNyrongppong(room);
    return { host: room.now.host, guest, incidents, card, reload };
  },
};

it.each(["원카드", "나이롱뽕"] as const)(
  "%s: 새로고침하기 전에 열어 준 카드를 다시 내면 받아들인다",
  async (game) => {
    const { host, guest, incidents, card, reload } = await TO_PLAY[game]();
    const line = losesUntilBack(guest, (m) => m.t === "action");
    expect(guest.match?.submit(card as never)).toEqual({ ok: true });
    const action = JSON.parse(guest.match?.sent.at(-1) ?? "{}") as Played;
    const [slot] = action.fairSlots as [number];
    const { device } = host.fair as unknown as HostTable;
    await until(() => device.open(DEALS[game], slot) !== null, "카드 열림");
    // 진행은 한 차례 뒤에 남는다
    await new Promise((resolve) => setTimeout(resolve, 0));
    line.back();

    const back = reload();
    const fair = back.host.fair as unknown as HostTable;
    const state = back.host.match?.rawState();
    expect(await fair.prepare(state, 1, action)).toMatchObject({ ok: true });
    await back.linked;
    // 참가자가 스스로 다시 보낸 카드도 기록에 든다
    await until(() => playedIn(back.host).includes(slot), "다시 낸 카드");
    expect(incidents).toEqual([]);
  },
);
