// @vitest-environment node
/** 고스톱 암호화방: 참가자가 총통이 아닌 카드를 보이면 판을 시작하지 않고 그 사람을 짚는다 */
import { NOT_CHONGTONG } from "@game/fair-play";
import { gostopBeginnerBot } from "@game/gostop-ai";
import { type GostopState, MATGO_RULES } from "@game/gostop-engine";
import { isHiddenId } from "@game/hwatu";
import { expect, it } from "vitest";

import { type AnyGuest, setupHwatu, until } from "@/hwatu/fair-room-fixture";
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
  };
}

/** 참가자가 이 자리들의 카드를 열어 보이고, 준비에는 `told`를 싣는 맞고 방 */
async function openRoom(
  pick: (hands: number[][]) => number[],
  told: (shown: number[]) => number[] = (shown) => shown,
) {
  const room = await setupHwatu({
    kit: gostopRoomKit,
    rules: { ...MATGO_RULES, rounds: 1 },
    guests: 1,
    bot: gostopBeginnerBot,
    botLevel: 0,
    HostRoom: HostRoom as never,
    GuestRoom: GuestRoom as never,
  });
  const guest = room.guests[0] as AnyGuest;
  const started = room.host.start();
  await until(() => guest.fair !== null, "참가자 진행");
  const dealtTo = (fair: unknown) =>
    (fair as { coordinator: Dealt }).coordinator;
  const dealt = dealtTo(guest.fair);
  const { onReady } = dealt;
  dealt.onReady = async (deal) => {
    const [host = [], mine = []] = dealt.rounds.get(1)?.layout.hands ?? [];
    const shown = pick([host, mine]);
    dealt.device.reveal(deal, shown, "proof");
    // 제 카드는 방장이 다 연 뒤에 준비를 알린다. 방장의 카드는 참가자가 열 수 없다
    const { device } = dealtTo(room.host.fair);
    await until(
      () => shown.every((s) => !mine.includes(s) || device.open(deal, s)),
      "보인 카드",
    );
    onReady(deal, told(shown));
  };
  return { ...room, started };
}

it.each<[string, (hands: number[][]) => number[]]>([
  ["달이 섞인 넉 장", ([, mine = []]) => mine.slice(0, 4)],
  ["석 장", ([, mine = []]) => mine.slice(0, 3)],
  ["여섯 장", ([, mine = []]) => mine.slice(0, 6)],
  ["남의 손패 넉 장", ([host = []]) => host.slice(0, 4)],
])("%s: 보인 사람을 짚고 판을 시작하지 않는다", async (_name, pick) => {
  const { host, incidents, started } = await openRoom(pick);
  await expect(started).rejects.toThrow("첫 판을 나누다 멈췄어요.");
  expect(incidents[0]).toMatchObject({ seat: 1, reason: NOT_CHONGTONG });
  expect(host.match).toBeNull();
});

it("총통이라고 알리지 않고 카드만 열면 판은 시작하고, 방장 엔진은 그 카드를 모르는 채로 둔다", async () => {
  const { incidents, started } = await openRoom(
    ([, mine = []]) => mine.slice(0, 4),
    () => [],
  );
  const { hands } = (await started).rawState() as GostopState;
  expect(hands[1]).toHaveLength(10);
  expect(hands[1]?.filter((id) => !isHiddenId(id))).toEqual([]);
  expect(incidents).toEqual([]);
});
