// @vitest-environment node
/** 마이티 암호화방: 새로고침하고 돌아온 방장이 제 열쇠를 내지 않은 판의 게임 끝 결과 */
import { HOST_CHANGED_STEPS, UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { playUntil, settleDevices, until } from "./fair-room-fixture";
import { type GuestRoom, START_UNHEARD } from "./guest-room";
import { openMighty } from "./host-reload-fixture";
import type { FairItem, HostStore } from "./host-store";
import {
  auditsOf,
  reloadTrickGuest,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import {
  countsOpenedKeys,
  hidesHostKeys,
  saysStopped,
} from "./unopened-round-fixture";

type Kept = ReturnType<HostStore["load"]>;

/** 방장이 판을 다 열려고 낸 제 열쇠인가 */
const opensHostKeys = ({ from, message }: FairItem) =>
  from === 0 && message.k === "keys" && message.reason === "audit";

/** 방장이 다른 까닭으로 판을 멈춘 알림 */
const SPLIT = "섞은 덱이 사람마다 달라요.";

/** 이 참가자가 들은, 방장이 판을 멈춘 까닭 */
function hostStops(guest: GuestRoom): string[] {
  const heard: string[] = [];
  guest.on("incident", ({ reporter, reason }) => {
    if (reporter === 0) heard.push(reason);
  });
  return heard;
}

/**
 * 참가자가 마지막 턴의 열쇠를 모두 낸 뒤 방장이 새로고침해 돌아온다. 방장은 제 열쇠를 내기 바로 앞까지만 탭에 남겼고, 그
 * 열쇠는 참가자에게 닿지 않았다. `stopped`가 있으면 방장은 새로고침하기 전에 그 까닭으로 판을 멈췄고, 참가자는 돌아온
 * 방장이 다시 멈춘 뒤에 이어진다
 */
async function reloadedAtLastTurn(
  keep = (saved: Kept) => saved,
  stopped?: string,
) {
  const room = await openMighty();
  const { guest, store } = room;
  const opened = countsOpenedKeys(guest as never);
  hidesHostKeys(room.host as never);
  let kept: Kept = null;
  const save = store.save.bind(store);
  store.save = (saved) => {
    save(saved);
    const now = store.load();
    if (!now?.fair.some(opensHostKeys)) kept = now;
  };
  await room.host.start();
  await until(() => guest.match !== null);
  await playUntil(room.host, [guest], () => opened() > 0);
  await settleDevices(room.host, [guest]);
  store.load = () => keep(kept);
  const heard = hostStops(guest);
  if (stopped) {
    saysStopped(room.host as never, stopped);
    await until(() => heard.length > 0);
    room.net.keepUnlinked("host-2", "g0");
  }
  const host = await room.reloadHost();
  if (stopped) {
    let again = false;
    host.onIncident(() => {
      again = true;
    });
    await until(() => again);
    room.net.link("host-2", "g0");
  }
  const now = { ...room, guests: [guest], host } as unknown as TrickRoom;
  return {
    host,
    guest,
    heard,
    /** 참가자가 시작할 때 들은 것을 잃고 새로고침한다. 그 뒤 방장이 알린 까닭을 돌려준다 */
    reloadGuest: async () => {
      (guest as { startFacts?: unknown }).startFacts = undefined;
      return hostStops(reloadTrickGuest(TRICK_TABLES[0] as TrickTable, now));
    },
    /** 방장이 그만둔 게임의 검증 결과 */
    quit: () => {
      const audits = auditsOf(now.guests[0] as GuestRoom);
      host.abandon();
      return verdictIn(now, audits);
    },
  };
}

const UNCHECKED = {
  ok: true,
  unchecked: "방장 기기가 판을 멈춰 1판을 확인하지 못했어요.",
};

/** 제 차례의 덱과 섞기 증명의 약속을 적지 않던 화면이 남긴 저장본 */
const withoutPrints = (saved: Kept): Kept =>
  JSON.parse(
    JSON.stringify(saved, (key, value) =>
      key === "pledged" || key === "steps" ? undefined : value,
    ),
  );

it("새로고침한 뒤 이어 갈 수 없어 멈춘 방장의 판은 확인하지 못함이다", async () => {
  const room = await reloadedAtLastTurn(withoutPrints);
  await until(() => room.heard.length > 0);
  expect(room.heard).toEqual([UNDONE_DIFFERS]);
  expect(await room.quit()).toEqual([UNCHECKED]);
});

it("새로고침하기 전에 다른 까닭으로 멈췄던 방장이 이어 갈 수 없어 멈춰도 확인하지 못함이다", async () => {
  const room = await reloadedAtLastTurn(withoutPrints, SPLIT);
  await until(() => room.host.lobby().seats[1]?.connected === true);
  expect(await room.quit()).toEqual([UNCHECKED]);
  // 이미 멈춘 판이라 알림은 한 번뿐이다
  expect(room.heard).toEqual([SPLIT]);
});

it("시작할 때 들은 것을 잃고 새로고침한 참가자에게도 이어 갈 수 없어 멈춘 방장의 판은 확인하지 못함이다", async () => {
  const room = await reloadedAtLastTurn(withoutPrints);
  await until(() => room.heard.length > 0);
  const heard = await room.reloadGuest();
  await until(() => heard.length > 0);
  expect(await room.quit()).toEqual([
    { ok: true, unchecked: `${START_UNHEARD} ${UNCHECKED.unchecked}` },
  ]);
});

it("참가자만 찾을 수 있는 까닭을 알린 방장이 열쇠를 내지 않으면 짚는다", async () => {
  const { host, guest, quit } = await reloadedAtLastTurn();
  hidesHostKeys(host as never);
  await until(() => host.lobby().seats[1]?.connected === true);
  await settleDevices(host, [guest]);
  saysStopped(host as never, HOST_CHANGED_STEPS);
  expect(await quit()).toEqual([
    { ok: false, reason: "방장 기기가 카드를 열어 주지 않았어요." },
  ]);
});
