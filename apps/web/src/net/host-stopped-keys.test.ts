// @vitest-environment node
/** 마이티 암호화방: 새로고침하고 돌아온 방장이 제 열쇠를 내지 않은 판의 게임 끝 결과 */
import { HOST_CHANGED_STEPS, UNDONE_DIFFERS } from "@game/fair-play";
import { expect, it } from "vitest";

import { playUntil, settleDevices, until } from "./fair-room-fixture";
import { openMighty } from "./host-reload-fixture";
import type { FairItem, HostStore } from "./host-store";
import { auditsOf, type TrickRoom, verdictIn } from "./trick-room-fixture";
import {
  countsOpenedKeys,
  hidesHostKeys,
  saysStopped,
} from "./unopened-round-fixture";

type Kept = ReturnType<HostStore["load"]>;

/** 방장이 판을 다 열려고 낸 제 열쇠인가 */
const opensHostKeys = ({ from, message }: FairItem) =>
  from === 0 && message.k === "keys" && message.reason === "audit";

/**
 * 참가자가 마지막 턴의 열쇠를 모두 낸 뒤 방장이 새로고침해 돌아온다. 방장은 제 열쇠를 내기 바로 앞까지만 탭에 남겼고, 그
 * 열쇠는 참가자에게 닿지 않았다
 */
async function reloadedAtLastTurn(keep = (saved: Kept) => saved) {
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
  /** 방장이 알린 까닭 */
  const heard: string[] = [];
  guest.on("incident", ({ reporter, reason }) => {
    if (reporter === 0) heard.push(reason);
  });
  const host = await room.reloadHost();
  return {
    host,
    guest,
    heard,
    /** 방장이 그만둔 게임의 검증 결과 */
    quit: () => {
      const audits = auditsOf(guest);
      host.abandon();
      const now = { ...room, guests: [guest], host };
      return verdictIn(now as unknown as TrickRoom, audits);
    },
  };
}

/** 섞기 증명의 약속을 적지 않던 화면이 남긴 저장본 */
const withoutPledges = (saved: Kept): Kept =>
  JSON.parse(
    JSON.stringify(saved, (key, value) =>
      key === "pledged" ? undefined : value,
    ),
  );

it("새로고침한 뒤 이어 갈 수 없어 멈춘 방장의 판은 확인하지 못함이다", async () => {
  const room = await reloadedAtLastTurn(withoutPledges);
  await until(() => room.heard.length > 0);
  expect(room.heard).toEqual([UNDONE_DIFFERS]);
  expect(await room.quit()).toEqual([
    {
      ok: true,
      unchecked: "방장 기기가 판을 멈춰 1판을 확인하지 못했어요.",
    },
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
