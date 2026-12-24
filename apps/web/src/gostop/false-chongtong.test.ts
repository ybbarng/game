// @vitest-environment node
/** 고스톱 암호화방: 참가자가 총통이 아닌 카드를 보이면 판을 시작하지 않고 그 사람을 짚는다 */
import { NOT_CHONGTONG } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { type GostopState, MATGO_RULES } from "@game/gostop-engine";
import { expect, it } from "vitest";

import {
  type AnyGuest,
  expectHidden,
  setupHwatu,
  until,
} from "@/hwatu/fair-room-fixture";
import { GuestRoom } from "@/net/guest-room";
import { HostRoom } from "@/net/host-room";

import { gostopRoomKit } from "./fair-table";

/** 참가자 기기에서 준비를 알리는 부분 */
interface Dealt {
  onReady: (deal: number, shown: number[]) => void;
  rounds: ReadonlyMap<number, { layout: { hands: number[][] } }>;
  device: {
    reveal(deal: number, slots: number[], reason: "proof"): void;
    open(deal: number, slot: number): string | null;
    myCards(deal: number): ReadonlyMap<number, string>;
  };
}

/** 참가자가 받은 패: 손패 자리들과 그 가운데 같은 달 넉 장(총통)의 자리들 */
interface Hand {
  mine: number[];
  host: number[];
  chongtong: number[];
}

/** 참가자가 총통을 받는 씨앗(`shown-four.test.ts`와 같다) */
const CHONGTONG_SEED = "shown-four-72";

/** 참가자가 이 자리들의 카드를 열어 보이고, 준비에는 `told`를 싣는 맞고 방 */
async function openRoom(
  pick: (hand: Hand) => number[],
  {
    told = (shown) => shown,
    seed,
  }: { told?: (shown: number[]) => number[]; seed?: string } = {},
) {
  const room = await setupHwatu({
    kit: gostopRoomKit,
    rules: { ...MATGO_RULES, rounds: 1 },
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
    ...(seed === undefined ? {} : { seed }),
  });
  const guest = room.guests[0] as AnyGuest;
  const started = room.host.start();
  await until(() => guest.fair !== null, "참가자 진행");
  const dealtTo = (fair: unknown) =>
    (fair as { coordinator: Dealt }).coordinator;
  const dealt = dealtTo(guest.fair);
  const { onReady } = dealt;
  /** 참가자가 연 자리마다 방장 기기가 아는 카드 */
  let hostSees: () => (string | null)[] = () => [];
  dealt.onReady = async (deal) => {
    const [host = [], mine = []] = dealt.rounds.get(1)?.layout.hands ?? [];
    const cards = dealt.device.myCards(deal);
    const month = (slot: number) => cards.get(slot)?.slice(0, 2);
    const chongtong = mine.filter(
      (slot) => mine.filter((s) => month(s) === month(slot)).length === 4,
    );
    const shown = pick({ mine, host, chongtong });
    dealt.device.reveal(deal, shown, "proof");
    // 제 카드는 방장이 다 연 뒤에 준비를 알린다. 방장의 카드는 참가자가 열 수 없다
    const { device } = dealtTo(room.host.fair);
    hostSees = () => shown.map((s) => device.open(deal, s));
    await until(
      () => shown.every((s) => !mine.includes(s) || device.open(deal, s)),
      "보인 카드",
    );
    onReady(deal, told(shown));
  };
  return { ...room, started, hostSees: () => hostSees() };
}

it.each<[string, (hand: Hand) => number[], number]>([
  [
    "달이 섞인 넉 장",
    ({ mine, chongtong }) =>
      mine.filter((s) => !chongtong.includes(s)).slice(0, 4),
    4,
  ],
  [
    "진짜 총통 넉 장에 다른 카드를 더한 다섯 장",
    ({ mine, chongtong }) => [
      ...chongtong,
      mine.find((s) => !chongtong.includes(s)) as number,
    ],
    5,
  ],
  ["남의 손패 넉 장", ({ host }) => host.slice(0, 4), 4],
])("%s: 보인 사람을 짚고 판을 시작하지 않는다", async (_name, pick, count) => {
  const { host, incidents, started, hostSees } = await openRoom(pick, {
    seed: CHONGTONG_SEED,
  });
  await expect(started).rejects.toThrow("첫 판을 나누다 멈췄어요.");
  expect(incidents[0]).toMatchObject({ seat: 1, reason: NOT_CHONGTONG });
  expect(host.match).toBeNull();
  expect(hostSees()).toHaveLength(count);
});

it("총통이라고 알리지 않고 연 카드는 판을 시작할 때 자리 표로 둔다", async () => {
  const { incidents, started, hostSees } = await openRoom(
    ({ mine }) => mine.slice(0, 4),
    { told: () => [] },
  );
  const { hands } = (await started).rawState() as GostopState;
  // 방장 기기는 넉 장을 이미 안다
  expect(hostSees()).toEqual(Array(4).fill(expect.stringMatching(/^\d\d/)));
  expect(hands[1]).toHaveLength(10);
  expectHidden(hands[1] ?? []);
  expect(incidents).toEqual([]);
});
