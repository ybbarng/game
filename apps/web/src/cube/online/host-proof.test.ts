import { ManualClock } from "@game/fair-play";
import { beforeAll, describe, expect, it } from "vitest";

import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { createHostIdentity, type HostIdentity } from "@/net/identity";
import { MAX_HELD, MAX_HELD_CHARS } from "@/net/same-device";
import {
  type ConnectionFingerprints,
  MemoryNetwork,
  type Transport,
  testPrint,
  UNREADABLE,
} from "@/net/transport";
import {
  HostProofs,
  hostProofStatement,
  PROOF_RETRY_MS,
  PROOF_SLOW_MS,
  PROOF_TRIES,
} from "./host-proof";
import {
  gate,
  memoryStore,
  oldGuest,
  openProofRoom,
  printsOf,
  racing,
  SETTINGS,
  solve,
} from "./proof-room-fixture";
import {
  type CubeRoom,
  DEFAULT_SETTINGS,
  HOST_PROOF_WAIT_MS,
  HOST_REJOIN_GRACE_MS,
  REJOIN_GRACE_MS,
  type RoomState,
} from "./room";
import type { SeatStore } from "./seat";

/**
 * 연결마다 방장 확인(docs/47 9-11). 손님은 방장 증명을 확인한 연결만 방장으로 대한다. 정직한 방이 이 확인 때문에 멈추지
 * 않는지 본다. 새로고침은 「방을 버리고 연결이 끊긴 뒤, 같은 탭 저장소로 새 연결의 방을 만든다」로 흉내 낸다.
 */

let key: HostIdentity;
beforeAll(async () => {
  key = await createHostIdentity();
});
const openRoom = (options?: { dtls?: boolean }) => openProofRoom(key, options);

const devices = (room: CubeRoom) =>
  room.state?.players.map((p) => [p.id, p.device]);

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
    const { clock, net, host, guest, until, leave } = openRoom();
    // 손님이 준 토큰이 방장에게 닿기 전에 새로 고쳤다
    host("h", gate(net.join("h"), (type) => type !== "cube-seat").transport);
    const seat = memoryStore();
    const g = guest("g", { seat });
    await until(() => g.state?.players.length === 2);
    leave(g);
    const line = gate(net.join("g2"), (type) => type !== "cube-host-proof");
    const back = guest("g2", { seat, transport: line.transport });
    await until(() => line.held.length > 0);
    await until(() => clock.now() >= 1_000);
    expect(back.me).toBe("g");
    line.release();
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

  it("네 번째 물음에야 답을 받은 손님도 저절로 들어온다", async () => {
    const { net, host, guest, until } = openRoom();
    host("h");
    let proofs = 0;
    const line = gate(net.join("g"), (type) => {
      if (type === "cube-host-proof") proofs += 1;
      return type !== "cube-host-proof" || proofs > PROOF_TRIES;
    });
    const g = guest("g", { transport: line.transport });
    await until(() => line.held.length === PROOF_TRIES, PROOF_RETRY_MS * 3);
    expect(g.state).toBeNull();
    await until(() => g.state?.players.length === 2, PROOF_SLOW_MS + 1_000);
    expect(line.held).toHaveLength(PROOF_TRIES);
  });

  it("증명하지 않는 연결에는 새 값을 세 번 보낸 뒤 천천히 계속 보낸다", async () => {
    const { clock, net, guest } = openRoom();
    const quiet = net.join("h");
    const nonces: unknown[] = [];
    quiet.onMessage((m) => {
      const { nonce } = m as { nonce?: unknown };
      if (nonce !== undefined) nonces.push(nonce);
    });
    guest("g");
    await cryptoIdle();
    const after = async (ms: number) => {
      clock.advance(ms);
      await cryptoIdle();
      return nonces.length;
    };
    expect(await after(PROOF_RETRY_MS * 2)).toBe(PROOF_TRIES);
    expect(await after(PROOF_SLOW_MS - 1)).toBe(PROOF_TRIES);
    expect(await after(1)).toBe(PROOF_TRIES + 1);
    expect(await after(PROOF_SLOW_MS)).toBe(PROOF_TRIES + 2);
    expect(new Set(nonces).size).toBe(PROOF_TRIES + 2);
  });

  it("확인한 방장이 있는 동안에는 다른 연결에 세 번까지만 묻고, 방장과 끊기면 다시 묻는다", async () => {
    const { clock, net, host, guest, until, leave } = openRoom();
    const h = host("h");
    let asks = 0;
    net.join("n").onMessage((m) => {
      const { type, nonce } = m as { type: string; nonce?: unknown };
      if (type === "cube-host-ask" || nonce !== undefined) asks += 1;
    });
    const g = guest("g");
    await until(() => g.state?.players.length === 2);
    const after = async (ms: number) => {
      clock.advance(ms);
      await cryptoIdle();
      return asks;
    };
    expect(await after(PROOF_RETRY_MS * 2)).toBe(PROOF_TRIES);
    expect(await after(PROOF_SLOW_MS * 2)).toBe(PROOF_TRIES);
    leave(h);
    await until(() => !g.isConnected("h"));
    expect(await after(PROOF_SLOW_MS)).toBe(PROOF_TRIES + 1);
  });

  it("앞 방장과 끊긴 것을 아직 모르는 손님도 새로 고친 방장에게 계속 물어 저절로 이어진다", async () => {
    const { net, host, guest, until } = openRoom();
    const h = host("h");
    let lost = 0;
    let hold = false;
    const line = gate(net.join("g"), (type) => {
      if (!hold || type !== "cube-host-proof") return true;
      lost += 1;
      return lost > PROOF_TRIES;
    });
    const g = guest("g", { transport: line.transport });
    await until(() => g.state?.players.length === 2);
    hold = true;
    h.dispose();
    net.disconnect("h", "none");
    host("h2");
    await until(() => lost === PROOF_TRIES, PROOF_RETRY_MS * 3);
    expect(g.isConnected("h")).toBe(true);
    expect(g.state?.host).toBe("h");
    await until(() => g.state?.host === "h2", PROOF_SLOW_MS + 1_000);
  });

  it("방장은 한 연결에 10초마다 세 번까지만 답하고, 다시 이어지면 새로 센다", async () => {
    const { clock, net, host } = openRoom();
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
    clock.advance(PROOF_SLOW_MS - 1);
    await ask();
    expect(proofs).toBe(PROOF_TRIES * 2);
    clock.advance(1);
    await ask();
    expect(proofs).toBe(PROOF_TRIES * 3);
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

/** 탭에 남긴 자리에서, 방장이 이 손님에게 준 토큰이 있나 */
const hasHostToken = (seat: SeatStore) =>
  JSON.parse(seat.get("seat") ?? "{}").got?.h !== undefined;
const isProof = (type: string) => type === "cube-host-proof";

/** 상대가 받은 메시지의 종류를 적는다 */
function listen(inner: Transport) {
  const heard: string[] = [];
  inner.onMessage((m) => heard.push((m as { type: string }).type));
  return { transport: inner, heard };
}

describe("방장 증명", () => {
  /** 링크의 방장 연결로 이어져, 증명을 직접 만들어 보낸다 */
  async function prover() {
    const room = openRoom();
    const line = room.net.join("h");
    let nonce = "";
    line.onMessage((m) => {
      nonce ||= (m as { nonce?: string }).nonce ?? "";
    });
    const g = room.guest("g");
    await room.until(() => nonce !== "");
    const prints = (await line.fingerprints?.("g")) as ConnectionFingerprints;
    const signed = {
      host: "h",
      guest: "g",
      nonce,
      dtls: { host: prints.local, guest: prints.remote },
    };
    const state: RoomState = {
      v: 1,
      host: "h",
      settings: { ...DEFAULT_SETTINGS, ...SETTINGS },
      players: [{ id: "h", name: "방장", device: "h" }],
      round: 0,
      status: "lobby",
    };
    line.send({ type: "cube-room", state }, "g");
    const prove = async (fields: object, sent = nonce) => {
      const sig = await key.sign(hostProofStatement({ ...signed, ...fields }));
      line.send(
        { type: "cube-host-proof", nonce: sent, key: key.publicKey, sig },
        "g",
      );
      await cryptoIdle();
    };
    const say = (next: object) =>
      line.send({ type: "cube-room", state: { ...state, ...next } }, "g");
    return { g, prove, say };
  }

  it("이 연결과 값에 서명한 증명이면 방 상태를 받는다", async () => {
    const { g, prove } = await prover();
    await prove({});
    expect(g.state?.host).toBe("h");
  });

  it("지문의 꼴이 맞지 않는 방 상태는 받지 않는다", async () => {
    const { g, prove, say } = await prover();
    await prove({});
    const player = { id: "n", name: "손님 n", device: "n" };
    const h = g.state?.players[0];
    say({
      v: 2,
      players: [h, { ...player, cert: { device: "n", print: "sha-256 AB" } }],
    });
    await cryptoIdle();
    expect(g.state?.v).toBe(1);
    const cert = { device: "n", print: testPrint("n") };
    say({ v: 3, players: [h, { ...player, cert }] });
    await cryptoIdle();
    expect(g.state?.v).toBe(3);
  });

  const other = "b".repeat(24);
  const print = testPrint("other");
  it.each([
    ["손님이 보낸 값이 아니면", { nonce: other }, undefined],
    ["손님이 보내지 않은 값이면", { nonce: other }, other],
    ["방장 연결이 다르면", { host: "h2" }, undefined],
    ["손님 연결이 다르면", { guest: "g2" }, undefined],
    ["지문이 없으면", { dtls: null }, undefined],
    [
      "방장 지문이 다르면",
      { dtls: { host: print, guest: testPrint("g") } },
      undefined,
    ],
    [
      "손님 지문이 다르면",
      { dtls: { host: testPrint("h"), guest: print } },
      undefined,
    ],
  ])("%s 받지 않는다", async (_, fields, sent) => {
    const { g, prove } = await prover();
    await prove(fields, sent);
    expect(g.state).toBeNull();
  });

  it.each(["방장", "손님"])(
    "%s 쪽에서 인증서 지문을 읽지 못하면 방에 들어오지 못한다",
    async (who) => {
      const { net, host, guest } = openRoom();
      const line = (id: string, blind: boolean): Transport => ({
        ...net.join(id),
        ...(blind ? { fingerprints: async () => UNREADABLE } : {}),
      });
      host("h", line("h", who === "방장"));
      const g = listen(line("g", who === "손님"));
      const room = guest("g", { transport: g.transport });
      await cryptoIdle();
      expect(room.state).toBeNull();
      expect(g.heard.includes("cube-host-proof")).toBe(who === "손님");
    },
  );

  it("방장은 정해진 꼴의 값에만 답한다", async () => {
    const { net, host } = openRoom();
    host("h");
    const { transport, heard } = listen(net.join("m"));
    await cryptoIdle();
    const letters = "a".repeat(22);
    for (const nonce of ["", `${letters}a`, `${letters}aaa`, `${letters}|x`, 7])
      transport.send({ type: "cube-host-ask", nonce }, "h");
    await cryptoIdle();
    expect(heard.filter(isProof)).toHaveLength(0);
    transport.send({ type: "cube-host-ask", nonce: `${letters}aa` }, "h");
    await cryptoIdle();
    expect(heard.filter(isProof)).toHaveLength(1);
  });

  it("새로 고친 방장도 이 연결의 증명으로만 처음 들어온 손님을 받는다", async () => {
    const { net, host, guest, until, leave } = openRoom();
    leave(host("h"));
    host("h2");
    const { transport, heard } = listen(net.join("g"));
    const line = gate(transport, (type) => !isProof(type));
    const g = guest("g", { transport: line.transport });
    await until(() => line.held.length > 0 && heard.includes("cube-host-key"));
    await cryptoIdle();
    expect(g.state).toBeNull();
    line.release();
    await until(() => g.state?.host === "h2");
  });

  it("확인하는 사이 연결이 바뀌면 처음부터 다시 확인한다", async () => {
    const { net, host, guest, until } = openRoom();
    host("h");
    let hold = false;
    const line = gate(net.join("g"), (type) => !hold || !isProof(type));
    const g = guest("g", { transport: line.transport });
    await until(() => g.state?.players.length === 2);
    hold = true;
    net.disconnect("h");
    await until(() => g.hostAway);
    net.reconnect("h");
    await until(() => line.held.length > 0);
    line.held.shift()?.();
    net.disconnect("h", "none");
    net.reconnect("h");
    await until(() => line.held.length > 0);
    expect(g.hostAway).toBe(true);
    line.release();
    await until(() => !g.hostAway);
  });
});

describe("방장을 확인하기 전에 오가는 것", () => {
  it("방장에게 주는 토큰은 확인한 뒤에 보낸다", async () => {
    const { net, host, guest, until } = openRoom();
    const { transport, heard } = listen(net.join("h"));
    host("h", transport);
    let hold = false;
    const line = gate(net.join("g"), (type) => !hold || !isProof(type));
    const g = guest("g", { transport: line.transport });
    await until(() => g.state?.players.length === 2);
    await until(() => heard.includes("cube-seat"));
    hold = true;
    net.disconnect("h", "none");
    heard.length = 0;
    net.reconnect("h");
    await until(() => line.held.length > 0);
    expect(heard).toContain("cube-hello");
    expect(heard).not.toContain("cube-seat");
    line.release();
    await until(() => heard.includes("cube-seat"));
  });

  it("확인 전 방장이 준 토큰은 확인한 뒤에만 자기 것이 된다", async () => {
    const { net, host, guest, until } = openRoom();
    host("h");
    let again = false;
    const line = gate(net.join("g"), (type) =>
      again ? !isProof(type) : type !== "cube-seat",
    );
    const seat = memoryStore();
    const g = guest("g", { seat, transport: line.transport });
    await until(() => g.state?.players.length === 2);
    await until(() => line.held.length > 0);
    // 앞 연결의 토큰은 닿지 않았다
    line.held.length = 0;
    again = true;
    net.disconnect("h", "none");
    net.reconnect("h");
    await until(() => line.held.length > 0);
    expect(hasHostToken(seat)).toBe(false);
    line.release();
    await until(() => hasHostToken(seat));
  });

  it("앞 연결이 준 토큰은 다시 이어진 방장 것이 아니다", async () => {
    const { net, host, guest, until } = openRoom();
    const before = net.join("h");
    let quiet = false;
    const seat = memoryStore();
    const line = gate(net.join("g"), (type) => !quiet || type !== "cube-seat");
    const g = guest("g", { seat, transport: line.transport });
    await cryptoIdle();
    before.send({ type: "cube-seat", token: "test-token" }, "g");
    await cryptoIdle();
    net.disconnect("h", "none");
    net.reconnect("h");
    quiet = true;
    host("h");
    await until(() => g.state?.players.length === 2);
    expect(hasHostToken(seat)).toBe(false);
  });

  /** 판 도중 방장이 새로 고쳤고, 그 증명이 아직 손님에게 닿지 않았다 */
  async function hostBackUnproved(solved = false) {
    const { net, host, guest, until, leave } = openRoom();
    const h = host("h");
    h.setSettings({ format: "firstTo" });
    let hold = false;
    const line = gate(net.join("g"), (type) => !hold || !isProof(type));
    const cut: string[] = [];
    const said: string[] = [];
    const g = guest("g", {
      transport: { ...line.transport, cut: (peer) => cut.push(peer) },
      onChat: ({ text }) => said.push(text),
    });
    await until(() => g.state?.players.length === 2);
    h.startRound();
    await until(() => racing(h) && racing(g));
    const hostStatus = () =>
      g
        .session()
        ?.snapshot()
        .peers.find((p) => p.id === "h")?.status;
    if (solved) {
      solve(h);
      await until(() => hostStatus() === "done");
    }
    hold = true;
    leave(h);
    const back = host("h2");
    await until(() => line.held.length > 0 && back.isConnected("g"));
    await until(() => solved || racing(back));
    return { back, g, line, cut, said, until, hostStatus };
  }

  it("새로 고친 방장이 둔 수와 채팅은 그 연결을 확인한 뒤에 온 차례대로 보인다", async () => {
    const { back, line, said, until, hostStatus } = await hostBackUnproved();
    solve(back);
    back.chat("다 맞췄어요");
    back.chat("한 판 더 해요");
    await cryptoIdle();
    expect(hostStatus()).toBe("playing");
    expect(said).toEqual([]);
    line.release();
    await until(() => hostStatus() === "done");
    expect(said).toEqual(["다 맞췄어요", "한 판 더 해요"]);
  });

  it("맡은 것을 전하는 사이 방을 닫으면 나머지는 받지 않는다", async () => {
    const { net, host, guest, until } = openRoom();
    const h = host("h");
    let hold = false;
    const line = gate(net.join("g"), (type) => !hold || !isProof(type));
    const said: string[] = [];
    const g = guest("g", {
      transport: line.transport,
      onChat: ({ text }) => {
        said.push(text);
        g.dispose();
      },
    });
    await until(() => g.state?.players.length === 2);
    hold = true;
    net.disconnect("h");
    await until(() => g.hostAway);
    net.reconnect("h");
    await until(() => line.held.length > 0);
    h.chat("잠깐만요");
    h.setSettings({ timeLimitSec: 90 });
    await cryptoIdle();
    line.release();
    await cryptoIdle();
    expect(said).toEqual(["잠깐만요"]);
    expect(g.state?.settings.timeLimitSec).toBe(SETTINGS.timeLimitSec);
  });

  it("확인하는 사이 다음 판이 시작해도 앞 판의 결과를 남기고 다음 판에 든다", async () => {
    const { back, g, line, until } = await hostBackUnproved(true);
    solve(g);
    await until(() => back.rounds.length === 1);
    expect(back.startRound()).toBe(true);
    await cryptoIdle();
    expect(g.rounds).toEqual([]);
    line.release();
    await until(() => g.state?.round === 2 && racing(g) && racing(back));
    expect(g.rounds.map((r) => r.result)).toEqual(
      back.rounds.map((r) => r.result),
    );
  });

  it("확인하기 전에 너무 많이 보내면 그 연결을 닫는다", async () => {
    const { back, cut, said } = await hostBackUnproved();
    for (let i = 0; i <= MAX_HELD; i++) back.chat("안녕하세요");
    await cryptoIdle();
    expect(cut).toEqual(["h2"]);
    expect(said).toEqual([]);
  });

  it("확인하기 전에 맡은 글자가 상한을 넘으면 그 연결을 닫는다", () => {
    const cut: string[] = [];
    const proofs = new HostProofs({
      transport: {
        ...new MemoryNetwork().join("g"),
        cut: (peer) => cut.push(peer),
      },
      clock: new ManualClock(),
      fingerprint: key.fingerprint,
      host: () => "h",
      ask: () => {},
      onProved: () => {},
    });
    proofs.open("h");
    proofs.hold("h", MAX_HELD_CHARS, () => {});
    expect(cut).toEqual([]);
    proofs.hold("h", 1, () => {});
    expect(cut).toEqual(["h"]);
    expect(proofs.take("h")).toEqual([]);
  });
});

describe("참가자 기기의 지문", () => {
  const prints = printsOf;

  it("방장이 확정한 지문을 모두에게 알리고, 손님이 새로 고치면 새 기기의 지문으로 바꾼다", async () => {
    const { host, guest, until, leave } = openRoom();
    const h = host("h");
    const seat = memoryStore();
    const g = guest("g", { seat });
    const n = guest("n");
    const known = { h: undefined, g: testPrint("g"), n: testPrint("n") };
    await until(() => prints(n).g !== undefined && prints(n).n !== undefined);
    expect(prints(n)).toEqual(known);
    await until(() => hasHostToken(seat));
    leave(g);
    guest("g2", { seat });
    await until(() => prints(n).g2 !== undefined);
    expect(prints(n)).toEqual({
      h: undefined,
      g2: testPrint("g2"),
      n: testPrint("n"),
    });
    expect(prints(h)).toEqual(prints(n));
  });

  it("손님이 들어온 뒤에 확정한 지문도 바로 알린다", async () => {
    const { net, host, guest, until } = openRoom();
    // 인증서를 하나만 쓴다는 말에는 `type`이 없다
    const line = gate(net.join("h"), (type) => type !== undefined);
    host("h", line.transport);
    const g = guest("g");
    await until(() => g.state?.players.length === 2);
    await until(() => line.held.length > 0);
    expect(prints(g).g).toBeUndefined();
    line.release();
    await cryptoIdle();
    expect(prints(g).g).toBe(testPrint("g"));
  });

  it("다른 연결의 지문이 적힌 참가자도 지금 연결로 함께 판을 둔다", async () => {
    const { net, host, guest, until, leave } = openRoom();
    const inner = net.join("h");
    // 참가자가 새 연결로 바뀐 뒤에도 앞 연결의 지문을 그대로 싣는 방장
    const cert = { device: "g", print: testPrint("g") };
    const h = host("h", {
      ...inner,
      send: (message, to, onLost) => {
        const sent = structuredClone(message) as { state?: RoomState };
        for (const p of sent.state?.players ?? []) {
          if (p.id === "g") p.cert = cert;
        }
        inner.send(sent, to, onLost);
      },
    });
    const seat = memoryStore();
    const g = guest("g", { seat });
    const n = guest("n");
    await until(() => n.state?.players.length === 3 && hasHostToken(seat));
    leave(g);
    const back = guest("g2", { seat });
    await until(() => prints(n).h === undefined && "g2" in prints(n));
    expect(n.state?.players.find((p) => p.id === "g")?.cert).toEqual(cert);
    await cryptoIdle();
    expect(n.isConnected("g2")).toBe(true);
    h.startRound();
    await until(() => [h, back, n].every(racing));
  });

  it("새로 고친 방장은 앞에서 확정한 지문만 이어서 알린다", async () => {
    const { host, hostStore, guest, until, leave } = openRoom();
    const h = host("h");
    guest("g");
    guest("n");
    await until(() => prints(h).g !== undefined && prints(h).n !== undefined);
    leave(h);
    const match = JSON.parse(hostStore.get("match") ?? "") as {
      state: RoomState;
    };
    for (const p of match.state.players)
      if (p.id === "n") p.cert = { device: "n", print: testPrint("other") };
    match.state.players.push({
      id: "k",
      name: "손님 k",
      device: "k",
      cert: { device: "k", print: testPrint("k") },
    });
    hostStore.set("match", JSON.stringify(match));
    expect(prints(host("h2"))).toEqual({
      h2: undefined,
      g: testPrint("g"),
      n: testPrint("n"),
      k: undefined,
    });
  });

  it("예전 화면의 손님도 끊겼다 돌아와 판을 끝까지 한다", async () => {
    const { net, host, guest, until } = openRoom();
    net.manyCertificates.add("g");
    const h = host("h");
    const g = guest("g", { transport: oldGuest(net.join("g")) });
    const n = guest("n");
    const all = [h, g, n];
    await until(() => all.every((r) => r.state?.players.length === 3));
    net.disconnect("g");
    net.certificates.set("g", "g-next");
    net.reconnect("g");
    await until(() => h.isConnected("g") && n.isConnected("g"));
    h.startRound();
    await until(() => all.every(racing));
    expect(prints(n).g).toBeUndefined();
    for (const r of all) solve(r);
    await until(() => all.every((r) => r.rounds.length === 1));
    expect(n.rounds[0]?.result.ranking.toSorted()).toEqual(["g", "h", "n"]);
  });
});
