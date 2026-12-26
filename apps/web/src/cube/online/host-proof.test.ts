import { type CubeMove, invertMoves, parseMoves } from "@game/cube-engine";
import { ManualClock } from "@game/fair-play";
import { beforeAll, describe, expect, it } from "vitest";

import { cryptoIdle, untilWithCrypto } from "@/net/crypto-idle-fixture";
import { createHostIdentity, type HostIdentity } from "@/net/identity";
import { MemoryNetwork, type Transport } from "@/net/transport";
import { PROOF_RETRY_MS, PROOF_TRIES } from "./host-proof";
import type { Scrambler } from "./race-game";
import {
  CubeRoom,
  HOST_PROOF_WAIT_MS,
  HOST_REJOIN_GRACE_MS,
  REJOIN_GRACE_MS,
} from "./room";
import type { SeatStore } from "./seat";

/**
 * 연결마다 방장 확인(docs/47 9-11). 손님은 방장 증명을 확인한 연결만 방장으로 대한다. 정직한 방이 이 확인 때문에 멈추지
 * 않는지 본다. 새로고침은 「방을 버리고 연결이 끊긴 뒤, 같은 탭 저장소로 새 연결의 방을 만든다」로 흉내 낸다.
 */

const SCRAMBLE = "R U F";
const fake: Scrambler = (event) => ({ event, text: SCRAMBLE, official: false });
const SETTINGS = { n: 2, inspection: false, timeLimitSec: 60 };

let key: HostIdentity;
beforeAll(async () => {
  key = await createHostIdentity();
});

function memoryStore(): SeatStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get: (k) => data.get(k) ?? null,
    set: (k, v) => {
      data.set(k, v);
    },
    remove: (k) => {
      data.delete(k);
    },
  };
}

/** 받은 메시지 가운데 `pass`가 고른 것만 방에 전한다. 막은 것은 `release`로 나중에 전한다 */
function gate(inner: Transport, pass: (type: string) => boolean) {
  const held: (() => void)[] = [];
  let open = false;
  const transport: Transport = {
    ...inner,
    onMessage: (h) =>
      inner.onMessage((m, from) => {
        if (open || pass((m as { type: string }).type)) h(m, from);
        else held.push(() => h(m, from));
      }),
  };
  const release = () => {
    open = true;
    for (const give of held.splice(0)) give();
  };
  return { transport, held, release };
}

function openRoom({ dtls = true } = {}) {
  const clock = new ManualClock();
  const net = new MemoryNetwork();
  net.dtls = dtls;
  const wall = () => clock.now() + 1_700_000_000_000;
  const hostStore = memoryStore();
  const host = (id: string, transport = net.join(id)) =>
    new CubeRoom({
      transport,
      clock,
      wall,
      isHost: true,
      hostKey: key,
      name: "방장",
      scrambler: fake,
      settings: SETTINGS,
      seat: hostStore,
    });
  /** `proves`가 거짓이면 연결마다 확인하지 않는 손님(예전 화면이나 예전 링크) */
  const guest = (
    id: string,
    { seat = memoryStore(), transport = net.join(id), proves = true } = {},
  ) =>
    new CubeRoom({
      transport,
      clock,
      wall,
      isHost: false,
      hostId: "h",
      hostFingerprint: key.fingerprint,
      ...(proves ? { hostProves: true } : {}),
      name: `손님 ${id}`,
      scrambler: fake,
      seat,
    });
  const until = (done: () => boolean, ms = 3_000) =>
    untilWithCrypto(clock, done, ms);
  const leave = (room: CubeRoom) => {
    room.dispose();
    net.disconnect(room.device);
  };
  return { clock, net, host, guest, until, leave };
}

const devices = (room: CubeRoom) =>
  room.state?.players.map((p) => [p.id, p.device]);
const racing = (room: CubeRoom) => room.session()?.snapshot().phase === "race";
const solve = (room: CubeRoom) => {
  for (const m of invertMoves(parseMoves(2, SCRAMBLE)) as CubeMove[])
    expect(room.play(m).ok).toBe(true);
};

describe("큐브 대결 방: 연결마다 방장 확인", () => {
  it.each([
    ["인증서 지문이 있는 연결", true],
    ["지문이 없는 연결", false],
  ])("%s로 처음 들어온 손님이 방장과 한 판을 둔다", async (_, dtls) => {
    const { host, guest, until } = openRoom({ dtls });
    const h = host("h");
    const g = guest("g");
    await until(() => g.state?.players.length === 2);
    expect(h.startRound()).toBe(true);
    await until(() => racing(h) && racing(g));
    solve(h);
    solve(g);
    await until(() => h.rounds.length === 1 && g.rounds.length === 1);
    expect(g.rounds[0]?.result).toEqual(h.rounds[0]?.result);
  });

  it("방장이 새로 고치면 있던 손님도, 앞 링크로 처음 온 손님도 새 연결을 방장으로 받는다", async () => {
    const { host, guest, until, leave } = openRoom();
    const h = host("h");
    const g = guest("g");
    await until(() => g.state?.players.length === 2);
    leave(h);
    const back = host("h2");
    await until(() => g.state?.host === "h2");
    expect(g.hostAway).toBe(false);
    const n = guest("n");
    await until(() => n.state?.players.length === 3);
    await until(() => g.state?.players.length === 3);
    expect(devices(n)).toEqual(devices(back));
    expect(devices(g)).toEqual(devices(back));
  });

  it("손님이 새로 고치면 제 자리로 돌아온다", async () => {
    const { host, guest, until, leave } = openRoom();
    const h = host("h");
    const seat = memoryStore();
    const g = guest("g", { seat });
    await until(() => g.state?.players.length === 2);
    // 방장의 토큰까지 받은 뒤
    await until(() => JSON.parse(seat.data.get("seat") ?? "{}").got?.h);
    leave(g);
    const back = guest("g2", { seat });
    await until(
      () => back.state?.players.some((p) => p.device === "g2") === true,
    );
    expect(back.me).toBe("g");
    expect(devices(back)).toEqual(devices(h));
  });

  it.each(["both", "none"] as const)(
    "방장과 끊겼다 같은 아이디로 다시 이어지면(알아챈 쪽: %s) 그사이 바뀐 방 상태를 받는다",
    async (noticed) => {
      const { net, host, guest, until } = openRoom();
      const h = host("h");
      const g = guest("g");
      await until(() => g.state?.players.length === 2);
      net.disconnect("h", noticed);
      h.setSettings({ timeLimitSec: 90 });
      net.reconnect("h");
      await until(() => g.state?.settings.timeLimitSec === 90);
      expect(g.hostAway).toBe(false);
    },
  );

  it("판 도중 방장과 다시 이어져 확인하는 사이에도 큐브를 돌리고, 결과가 방장과 같다", async () => {
    const { net, host, guest, until } = openRoom();
    const h = host("h");
    let hold = false;
    const line = gate(
      net.join("g"),
      (type) => !hold || type !== "cube-host-proof",
    );
    const g = guest("g", { transport: line.transport });
    await until(() => g.state?.players.length === 2);
    h.startRound();
    await until(() => racing(h) && racing(g));
    hold = true;
    net.disconnect("h");
    net.reconnect("h");
    await until(() => line.held.length > 0);
    solve(g);
    solve(h);
    await until(() => g.rounds.length === 1 && h.rounds.length === 1);
    expect(g.rounds[0]?.result).toEqual(h.rounds[0]?.result);
    expect(g.state?.status).toBe("racing");
    line.release();
    await until(() => g.state?.status === h.state?.status);
    expect(g.state?.status).not.toBe("racing");
  });

  it("방장이 자리를 모르면 증명을 확인한 뒤 새 손님으로 들어간다", async () => {
    const { net, host, guest, until, leave } = openRoom();
    // 손님이 준 토큰이 방장에게 닿기 전에 새로 고쳤다
    host("h", gate(net.join("h"), (type) => type !== "cube-seat").transport);
    const seat = memoryStore();
    const g = guest("g", { seat });
    await until(() => g.state?.players.length === 2);
    leave(g);
    const back = guest("g2", { seat });
    await until(() => back.state?.players.some((p) => p.id === "g2") === true);
    expect(back.me).toBe("g2");
  });

  it("판 도중 방장이 새로 고쳐도 손님은 같은 큐브를 이어 맞추고 결과가 같다", async () => {
    const { host, guest, until, leave } = openRoom();
    const h = host("h");
    const g = guest("g");
    await until(() => g.state?.players.length === 2);
    h.startRound();
    await until(() => racing(h) && racing(g));
    leave(h);
    const back = host("h2");
    solve(g);
    await until(() => g.state?.host === "h2" && racing(back));
    solve(back);
    await until(() => g.rounds.length === 1 && back.rounds.length === 1);
    expect(g.rounds[0]?.result).toEqual(back.rounds[0]?.result);
  });

  it("손님끼리만 끊겼다 다시 이어져도 방장을 기다리지 않고 셋이 한 판을 둔다", async () => {
    const { clock, net, host, guest, until } = openRoom();
    const h = host("h");
    const g = guest("g");
    const n = guest("n");
    const all = [h, g, n];
    await until(() => all.every((r) => r.state?.players.length === 3));
    net.keepUnlinked("g", "n");
    net.noticeUnlinked("g", "n");
    await until(() => !g.isConnected("n") && !n.isConnected("g"));
    net.link("g", "n");
    await until(() => g.isConnected("n") && n.isConnected("g"));
    clock.advance(HOST_PROOF_WAIT_MS);
    expect([g.hostAway, n.hostAway]).toEqual([false, false]);
    h.startRound();
    await until(() => all.every(racing));
    expect([g.hostAway, n.hostAway]).toEqual([false, false]);
    for (const r of all) solve(r);
    await until(() => all.every((r) => r.rounds.length === 1));
    expect(g.rounds[0]?.result).toEqual(n.rounds[0]?.result);
  });

  it("새로 이어진 방장의 증명이 오지 않으면 방장을 기다리는 중이라고 알리고, 끝내 오지 않으면 방이 끝난다", async () => {
    const { clock, net, host, guest, until } = openRoom();
    const h = host("h");
    let hold = false;
    const line = gate(
      net.join("g"),
      (type) => !hold || type !== "cube-host-proof",
    );
    const g = guest("g", { transport: line.transport });
    await until(() => g.state?.players.length === 2);
    hold = true;
    net.disconnect("h", "none");
    h.setSettings({ timeLimitSec: 90 });
    net.reconnect("h");
    await until(() => line.held.length > 0);
    expect(g.hostAway).toBe(false);
    clock.advance(HOST_PROOF_WAIT_MS);
    expect(g.hostAway).toBe(true);
    clock.advance(HOST_REJOIN_GRACE_MS);
    expect(g.hostLeft).toBe(true);
    // 늦게라도 확인하면 방으로 돌아온다
    line.release();
    await until(() => g.state?.settings.timeLimitSec === 90);
    expect(g.hostLeft).toBe(false);
  });

  it("첫 증명이 오지 않아도 새 값으로 다시 확인해, 그사이 시작한 판에 든다", async () => {
    const { net, host, guest, until } = openRoom();
    const h = host("h");
    let hold = true;
    const line = gate(
      net.join("g"),
      (type) => !hold || type !== "cube-host-proof",
    );
    const g = guest("g", { transport: line.transport });
    await until(() => line.held.length > 0);
    hold = false;
    h.startRound();
    await until(() => racing(h) && racing(g), PROOF_RETRY_MS + 1_000);
    solve(h);
    solve(g);
    await until(() => h.rounds.length === 1 && g.rounds.length === 1);
    expect(h.rounds[0]?.result.ranking.toSorted()).toEqual(["g", "h"]);
    expect(g.rounds[0]?.result).toEqual(h.rounds[0]?.result);
  });

  it("새 값을 보낸 뒤에 늦게 온 앞 값의 증명도 받는다", async () => {
    const { net, host, guest, until } = openRoom();
    host("h");
    const line = gate(net.join("g"), (type) => type !== "cube-host-proof");
    const g = guest("g", { transport: line.transport });
    await until(() => line.held.length > 0);
    const first = line.held.splice(0);
    await until(() => line.held.length > 0);
    expect(g.state).toBeNull();
    for (const give of first) give();
    await until(() => g.state?.players.length === 2, 100);
  });

  it("증명하지 않는 연결에는 값을 세 번까지만 보내고, 방장도 한 연결에 세 번까지만 답한다", async () => {
    const { clock, net, host, guest } = openRoom();
    const quiet = net.join("h");
    const nonces: unknown[] = [];
    quiet.onMessage((m) => {
      const { nonce } = m as { nonce?: unknown };
      if (nonce !== undefined) nonces.push(nonce);
    });
    guest("g");
    await cryptoIdle();
    clock.advance(PROOF_RETRY_MS * 10);
    await cryptoIdle();
    expect(new Set(nonces).size).toBe(PROOF_TRIES);
    expect(nonces.length).toBe(PROOF_TRIES);

    host("h2");
    const asker = net.join("m");
    let proofs = 0;
    asker.onMessage((m) => {
      if ((m as { type: string }).type === "cube-host-proof") proofs += 1;
    });
    const ask = async () => {
      for (const letter of "abcde")
        asker.send({ type: "cube-host-ask", nonce: letter.repeat(24) }, "h2");
      await cryptoIdle();
    };
    await ask();
    expect(proofs).toBe(PROOF_TRIES);
    net.disconnect("m");
    net.reconnect("m");
    await ask();
    expect(proofs).toBe(PROOF_TRIES * 2);
  });

  it("확인하기 전에 방장과 다시 이어져도 방장이 새로 고치면 그 자리를 확인한다", async () => {
    const { net, host, guest, until, leave } = openRoom();
    const h = host("h");
    let hold = true;
    const line = gate(
      net.join("g"),
      (type) => !hold || type !== "cube-host-proof",
    );
    const g = guest("g", { transport: line.transport });
    await until(() => line.held.length > 0);
    hold = false;
    net.disconnect("h", "none");
    net.reconnect("h");
    await until(() => g.state?.players.length === 2);
    leave(h);
    host("h2");
    await until(() => g.state?.host === "h2");
  });

  it("새로 고친 방장의 자리 확인이 증명보다 늦게 닿아도 방장으로 받는다", async () => {
    const { clock, net, host, guest, until, leave } = openRoom();
    const h = host("h");
    const line = gate(net.join("g"), (type) => type !== "cube-hello");
    const g = guest("g", { transport: line.transport });
    await until(() => g.state?.players.length === 2);
    leave(h);
    const back = host("h2");
    await until(() => line.held.length > 0);
    // 증명은 이미 갔고 자리 확인만 늦는다
    await until(() => clock.now() >= 1_000);
    line.release();
    await until(() => g.state?.host === back.device);
    expect(g.hostAway).toBe(false);
  });

  it.each([
    ["방장 증명이 없으면", "cube-host-proof"],
    ["방장 자리를 확인할 토큰이 없으면", "cube-seat"],
  ])(
    "방장이 새로 고쳤는데 %s 손님은 기다리다 방이 끝난다",
    async (_, missing) => {
      const { net, host, guest, until, leave } = openRoom();
      const h = host("h");
      let hold = missing === "cube-seat";
      const line = gate(net.join("g"), (type) => !hold || type !== missing);
      const g = guest("g", { transport: line.transport });
      await until(() => g.state?.players.length === 2);
      hold = true;
      leave(h);
      await until(() => g.hostAway);
      host("h2");
      await until(() => g.hostLeft, HOST_REJOIN_GRACE_MS + 100);
      expect(g.state?.host).toBe("h");
    },
  );

  it("연결마다 확인하지 않는 예전 손님도 처음 들어오고, 방장이 새로 고친 뒤에도 남는다", async () => {
    const { clock, host, guest, until, leave } = openRoom();
    const h = host("h");
    const g = guest("g", { proves: false });
    await until(() => g.state?.players.length === 2);
    leave(h);
    const back = host("h2");
    await until(() => g.state?.host === "h2");
    const n = guest("n", { proves: false });
    await until(() => n.state?.players.length === 3);
    clock.advance(REJOIN_GRACE_MS);
    expect(back.state?.players.length).toBe(3);
  });
});
