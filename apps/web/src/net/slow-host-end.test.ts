// @vitest-environment node
/**
 * 암호화방: 느린 휴대폰의 정직한 방장이 카드를 여는 계산을 다 하기 전에 게임을 끝내면, 판 끝 기록이 카드
 * 열쇠보다 먼저 나간다. 방장은 열쇠를 다 보낸 뒤에 방을 닫거나 새 게임을 준비해, 참가자에게 짚이지 않는다
 */
import { describe, expect, it } from "vitest";

import { settleDevices, until } from "./fair-room-fixture";
import { resultOf } from "./fold-start-fixture";
import {
  atLastTurn,
  auditsOf,
  TRICK_TABLES,
  type TrickRoom,
  type TrickTable,
  verdictIn,
} from "./trick-room-fixture";
import { holdsFromHost } from "./unopened-round-fixture";

/** 방장 기기가 계산하느라 바쁘다. 돌려주는 함수를 부르면 계산을 마치고 `then`을 한다 */
function busyHost({ host }: TrickRoom, then: () => void): () => void {
  let finish = () => {};
  const work = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const device = host.fair?.device as unknown as {
    queue(task: () => Promise<void>): void;
  };
  device.queue(() => work.then(then));
  return finish;
}

/** 방장이 판 끝 기록을 보냈나 */
function sentAudit({ host }: TrickRoom): () => boolean {
  const { transport } = host as unknown as {
    transport: { send(message: { t?: unknown }, to?: string): void };
  };
  const send = transport.send.bind(transport);
  let sent = false;
  transport.send = (message, to) => {
    if (message.t === "audit") sent = true;
    send(message, to);
  };
  return () => sent;
}

// 방을 떠나는 길은 게임마다 같은 코드(`HostRoom`)라 마이티 하나로 본다
const table = TRICK_TABLES[0] as TrickTable;

describe("마이티 암호화방: 느린 방장", () => {
  it.each<[string, (room: TrickRoom) => Promise<unknown>]>([
    ["나가면", ({ host }) => host.finish().then(() => host.close())],
    [
      "그만두고 한 판 더 하면",
      ({ host }) => {
        host.abandon();
        return host.rematch();
      },
    ],
  ])("%s 카드를 다 연 뒤에 떠나 통과한다", async (_name, leave) => {
    let sendKeys = () => {};
    const room = await atLastTurn(table, ({ host }) => {
      const isKeys = (m: Record<string, unknown>) =>
        m.k === "keys" && m.reason === "audit";
      sendKeys = holdsFromHost(host as never, isKeys).release;
    });
    const audits = auditsOf(room.first);
    const finish = busyHost(room, sendKeys);
    const sent = sentAudit(room);
    // 새 게임을 준비하는 채로 시험이 끝난다
    void resultOf(leave(room));
    await until(() => {
      if (sent()) return true;
      room.clock.advance(100);
      return false;
    });
    finish();
    await settleDevices(room.host, room.guests);
    expect(await verdictIn(room, audits)).toEqual([{ ok: true }]);
    expect(room.incidents).toEqual([]);
  });
});
