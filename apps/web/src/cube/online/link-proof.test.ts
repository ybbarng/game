import { ManualClock } from "@game/fair-play";
import { beforeAll, describe, expect, it } from "vitest";

import { cryptoIdle } from "@/net/crypto-idle-fixture";
import { createHostIdentity, type HostIdentity } from "@/net/identity";
import { MAX_HELD, MAX_HELD_CHARS } from "@/net/same-device";
import { MemoryNetwork, type Transport, testPrint } from "@/net/transport";
import { PROOF_RETRY_MS, PROOF_TRIES } from "./host-proof";
import { type LinkAsk, LinkProofs, linkProof } from "./link-proof";
import {
  gate,
  memoryStore,
  oldGuest,
  openProofRoom,
  printsOf,
  racing,
  solve,
} from "./proof-room-fixture";
import { type CubeRoom, REJOIN_GRACE_MS } from "./room";
import type { SavedSeat } from "./seat";

/** 다시 이어진 참가자 확인(docs/47 9-11). 참가자 `g`가 앞에서 준 토큰으로 답하면 다시 이어진 것으로 본다 */

const TOKEN = "test-token-of-g";

describe("토큰으로 확인하기", () => {
  /** `h`가 다시 이어진 `g`에게 묻는다. `g`의 답은 시험이 직접 보낸다 */
  async function asking({ hasToken = true, dtls = true } = {}) {
    const net = new MemoryNetwork();
    net.dtls = dtls;
    const clock = new ManualClock();
    const events: string[] = [];
    const inner = net.join("h");
    const links = new LinkProofs(
      { ...inner, cut: (peer) => events.push(`닫음 ${peer}`) },
      {
        clock,
        me: () => "h",
        tokenFrom: (peer) => (hasToken && peer === "g" ? TOKEN : undefined),
        tokenFor: (id) => (id === "g" ? "test-token-of-h" : undefined),
        onProved: () => events.push("확인"),
      },
    );
    const { transport } = links;
    transport.onPeerJoin((peer) => events.push(`이어짐 ${peer}`));
    transport.onPeerLeave((peer) => events.push(`끊김 ${peer}`));
    transport.onMessage((m, from) => events.push(`${from}: ${m}`));
    const heard: unknown[] = [];
    const g = net.join("g");
    g.onMessage((m) => heard.push(m));
    await cryptoIdle();
    const asks = () =>
      heard.filter((m) => (m as LinkAsk).type === "cube-link-ask") as LinkAsk[];
    const right = {
      token: TOKEN,
      nonce: asks()[0]?.nonce ?? "",
      asker: "h",
      answerer: "g",
      dtls: dtls ? { asker: testPrint("h"), answerer: testPrint("g") } : null,
    };
    const answer = async (changed: Partial<typeof right> = {}) => {
      const { token: used, ...fields } = { ...right, ...changed };
      const proof = linkProof(used, fields);
      const { nonce, dtls } = fields;
      g.send({ type: "cube-link-proof", nonce, dtls, proof }, "h");
      await cryptoIdle();
    };
    return { net, clock, links, transport, events, heard, asks, g, answer };
  }

  it.each([true, false])(
    "맞는 답을 받은 뒤에 이어졌다고 알리고, 그사이 온 것을 차례대로 전한다(지문이 있는 연결: %s)",
    async (dtls) => {
      const { events, g, answer } = await asking({ dtls });
      g.send("하나");
      g.send("둘");
      await cryptoIdle();
      expect(events).toEqual([]);
      await answer();
      g.send("셋");
      await cryptoIdle();
      expect(events).toEqual(["이어짐 g", "확인", "g: 하나", "g: 둘", "g: 셋"]);
    },
  );

  it.each([
    ["다른 토큰", { token: "test-token-of-n" }],
    ["다른 값", { nonce: "a".repeat(24) }],
    ["다른 기기가 물은 것", { asker: "n" }],
    ["다른 기기가 답한 것", { answerer: "n" }],
    [
      "묻는 기기의 다른 지문",
      { dtls: { asker: testPrint("n"), answerer: testPrint("g") } },
    ],
    [
      "답하는 기기의 다른 지문",
      { dtls: { asker: testPrint("h"), answerer: testPrint("n") } },
    ],
  ])("%s으로 만든 답은 받지 않는다", async (_, changed) => {
    const { events, answer } = await asking();
    await answer(changed);
    expect(events).toEqual([]);
  });

  it("브라우저가 서로 달라도 다시 이어진다", async () => {
    const { events, answer } = await asking();
    await answer({ dtls: null });
    expect(events).toEqual(["이어짐 g", "확인"]);
  });

  it("답이 없으면 같은 값을 세 번까지 묻고, 늦게 온 답도 받는다", async () => {
    const { clock, events, asks, answer } = await asking();
    for (let i = 0; i < PROOF_TRIES + 2; i++) {
      clock.advance(PROOF_RETRY_MS);
      await cryptoIdle();
    }
    expect(asks()).toHaveLength(PROOF_TRIES);
    expect(new Set(asks().map((m) => m.nonce)).size).toBe(1);
    await answer();
    expect(events).toEqual(["이어짐 g", "확인"]);
  });

  it("확인한 뒤에는 다시 묻지 않는다", async () => {
    const { clock, asks, answer } = await asking();
    await answer();
    clock.advance(PROOF_RETRY_MS);
    await cryptoIdle();
    expect(asks()).toHaveLength(1);
  });

  it("처음 온 참가자에게는 묻지 않는다", async () => {
    const { events, heard } = await asking({ hasToken: false });
    expect(events).toEqual(["이어짐 g"]);
    expect(heard).toEqual([]);
  });

  it("확인하는 사이에는 그 연결에 보내지 않고, 보내지 못했다고 알린다", async () => {
    const { net, transport, heard } = await asking();
    const others: unknown[] = [];
    net.join("n").onMessage((m) => others.push(m));
    await cryptoIdle();
    const lost: string[] = [];
    heard.length = 0;
    transport.send("모두에게");
    transport.send("g에게", "g", (peer) => lost.push(peer));
    await cryptoIdle();
    expect(heard).toEqual([]);
    expect(others).toEqual(["모두에게"]);
    expect(lost).toEqual(["g"]);
  });

  it.each(["both", "none"] as const)(
    "연결이 바뀌면 끊긴 것으로 알리고 다시 확인한다(알아챈 쪽: %s)",
    async (noticed) => {
      const { net, events, asks, answer } = await asking();
      await answer();
      events.length = 0;
      net.disconnect("g", noticed);
      net.reconnect("g");
      await cryptoIdle();
      expect(events).toEqual(["끊김 g"]);
      // 앞 연결의 답은 새 연결에 쓸 수 없다
      await answer();
      expect(events).toEqual(["끊김 g"]);
      await answer({ nonce: asks()[1]?.nonce ?? "" });
      expect(events).toEqual(["끊김 g", "이어짐 g", "확인"]);
    },
  );

  it.each(["both", "none"] as const)(
    "확인하는 사이 연결이 바뀌면 앞 연결의 값은 다시 묻지 않고, 그 답도 받지 않는다(알아챈 쪽: %s)",
    async (noticed) => {
      const { net, clock, events, asks, answer } = await asking();
      // 답은 닿았지만 지문을 읽는 사이 연결이 바뀐다
      const answered = answer();
      net.disconnect("g", noticed);
      net.reconnect("g");
      await answered;
      expect(events).toEqual([]);
      clock.advance(PROOF_RETRY_MS);
      await cryptoIdle();
      const [first, ...next] = asks().map((m) => m.nonce);
      expect(next).toHaveLength(2);
      expect(next).not.toContain(first);
    },
  );

  it("맡은 것을 전하는 사이 방을 닫으면 나머지는 전하지 않는다", async () => {
    const { links, transport, events, g, answer } = await asking();
    transport.onMessage(() => links.dispose());
    g.send("하나");
    g.send("둘");
    await cryptoIdle();
    await answer();
    expect(events).toEqual(["이어짐 g", "확인", "g: 하나"]);
  });

  it("같은 답이 거듭 와도 한 번만 이어졌다고 알린다", async () => {
    const { events, answer } = await asking();
    await Promise.all([answer(), answer()]);
    expect(events).toEqual(["이어짐 g", "확인"]);
  });

  it.each([
    ["수", MAX_HELD + 1, 1],
    ["글자", 1, MAX_HELD_CHARS],
  ])(
    "확인하기 전에 맡은 %s가 상한을 넘으면 연결을 닫고, 그 뒤의 답은 받지 않는다",
    async (_, count, length) => {
      const { events, g, answer } = await asking();
      for (let i = 0; i < count; i++) g.send("가".repeat(length));
      await cryptoIdle();
      await answer();
      expect(events).toEqual(["닫음 g"]);
    },
  );

  it("토큰을 받은 참가자가 정해진 꼴로 물은 것에만 답한다", async () => {
    const { heard, g } = await asking({ hasToken: false });
    const nonce = "a".repeat(24);
    g.send({ type: "cube-link-ask", nonce, id: "n" });
    g.send({ type: "cube-link-ask", nonce: "짧은 값", id: "g" });
    await cryptoIdle();
    expect(heard).toEqual([]);
    g.send({ type: "cube-link-ask", nonce, id: "g" });
    await cryptoIdle();
    const dtls = { asker: testPrint("g"), answerer: testPrint("h") };
    const fields = { nonce, asker: "g", answerer: "h", dtls };
    const proof = linkProof("test-token-of-h", fields);
    expect(heard).toEqual([{ type: "cube-link-proof", nonce, dtls, proof }]);
  });
});

describe("큐브 대결 방: 다시 이어진 참가자", () => {
  let key: HostIdentity;
  beforeAll(async () => {
    key = await createHostIdentity();
  });

  const finish = async (
    rooms: CubeRoom[],
    until: (done: () => boolean) => Promise<void>,
  ) => {
    for (const r of rooms) solve(r);
    await until(() => rooms.every((r) => r.rounds.length === 1));
    for (const r of rooms)
      expect(r.rounds[0]?.result).toEqual(rooms[0]?.rounds[0]?.result);
    expect(rooms[0]?.rounds[0]?.result.ranking).toHaveLength(rooms.length);
  };

  /** 이 연결에 토큰으로 답하라고 물은 상대를 적는다 */
  function asksOf(transport: Transport) {
    const asked: string[] = [];
    transport.onMessage((m, from) => {
      if ((m as LinkAsk).type === "cube-link-ask") asked.push(from);
    });
    return { transport, asked };
  }
  const saved = (seat: ReturnType<typeof memoryStore>) =>
    JSON.parse(seat.data.get("seat") ?? "{}") as Partial<SavedSeat>;

  it.each([
    ["both", 0],
    ["none", 0],
    ["both", 1],
    ["none", 1],
  ] as const)(
    "판 도중 새 인증서로 다시 이어진 손님도 확인을 거쳐 같은 판을 마친다(알아챈 쪽: %s, 다른 손님 %i명)",
    async (noticed, others) => {
      const { net, host, guest, until } = openProofRoom(key);
      net.manyCertificates.add("h").add("g");
      const toHost = asksOf(net.join("h"));
      const h = host("h", toHost.transport);
      const { transport, asked } = asksOf(net.join("g"));
      const g = guest("g", { transport });
      const rooms = [h, g, ...(others ? [guest("n")] : [])];
      await until(() =>
        rooms.every((r) => r.state?.players.length === rooms.length),
      );
      await cryptoIdle();
      h.startRound();
      await until(() => rooms.every(racing));
      net.disconnect("g", noticed);
      net.certificates.set("g", "g-next");
      net.reconnect("g");
      await until(() => rooms.every((r) => r.isConnected("g")));
      expect(asked.toSorted()).toEqual(others ? ["h", "n"] : ["h"]);
      await finish(rooms, until);
    },
  );

  it("손님은 다시 이어진 방장에게 묻지 않는다(방장은 연결마다 따로 증명한다)", async () => {
    const { net, host, guest, until } = openProofRoom(key);
    net.manyCertificates.add("h");
    const { transport, asked } = asksOf(net.join("h"));
    host("h", transport);
    const seat = memoryStore();
    const g = guest("g", { seat });
    await until(() => saved(seat).got?.h !== undefined);
    net.disconnect("h");
    await until(() => g.hostAway);
    net.reconnect("h");
    await until(() => !g.hostAway);
    expect(asked).toEqual([]);
  });

  it.each(["방장", "손님"])(
    "토큰으로 확인하는 참가자의 지문은 확인한 뒤에 확정한다(확인하는 쪽: %s)",
    async (who) => {
      const { net, host, hostStore, guest, until } = openProofRoom(key);
      let quiet = true;
      // 인증서를 하나만 쓴다는 말에는 `type`이 없다
      const line = gate(net.join(who === "방장" ? "h" : "n"), (type) =>
        quiet ? type !== undefined : type !== "cube-link-proof",
      );
      const guestStore = memoryStore();
      if (who === "방장") host("h", line.transport);
      else {
        // 방장은 지문을 확정하지 못해 알리지 않는다
        host("h", gate(net.join("h"), (type) => type !== undefined).transport);
        guest("n", { seat: guestStore, transport: line.transport });
      }
      const mine = who === "방장" ? hostStore : guestStore;
      guest("g");
      await until(
        () => saved(mine).got?.g !== undefined && line.held.length > 0,
      );
      await cryptoIdle();
      line.held.length = 0;
      quiet = false;
      net.disconnect("g");
      net.reconnect("g");
      await until(() => line.held.length > 0);
      await cryptoIdle();
      expect(saved(mine).prints?.g).toBeUndefined();
      line.release();
      await cryptoIdle();
      expect(saved(mine).prints?.g).toBe(testPrint("g"));
    },
  );

  it("방을 닫으면 다시 묻지 않는다", async () => {
    const { clock, net, host, guest, until } = openProofRoom(key);
    net.manyCertificates.add("g");
    const { transport, asked } = asksOf(net.join("g"));
    const h = host("h");
    const seat = memoryStore();
    guest("g", {
      seat,
      transport: gate(transport, (type) => type !== "cube-link-ask").transport,
    });
    await until(() => saved(seat).got?.h !== undefined);
    await cryptoIdle();
    net.disconnect("g");
    net.reconnect("g");
    await until(() => asked.length > 0);
    h.dispose();
    clock.advance(PROOF_RETRY_MS * PROOF_TRIES);
    await cryptoIdle();
    expect(asked).toEqual(["h"]);
  });

  it("방장이 없는 사이 자리를 되찾은 손님이 다시 이어져도 확인한다", async () => {
    const { net, host, guest, until, leave } = openProofRoom(key);
    net.manyCertificates.add("g2");
    host("h");
    const seat = memoryStore();
    const g = guest("g", { seat });
    const n = guest("n");
    await until(() => saved(seat).got?.n !== undefined && n.isConnected("g"));
    net.disconnect("h");
    leave(g);
    const { transport, asked } = asksOf(net.join("g2"));
    guest("g2", { seat, transport });
    await until(() => n.isConnected("g2"));
    net.disconnect("g2");
    net.reconnect("g2");
    await until(() => asked.length > 0);
    expect(asked).toEqual(["n"]);
    await until(() => n.isConnected("g2"));
  });

  it("오래 끊겨 자리가 빠진 손님도 돌아오면 확인하고 다시 앉힌다", async () => {
    const { clock, net, host, guest, until } = openProofRoom(key);
    net.manyCertificates.add("g");
    const h = host("h");
    const { transport, asked } = asksOf(net.join("g"));
    const seat = memoryStore();
    guest("g", { seat, transport });
    await until(() => saved(seat).got?.h !== undefined);
    await cryptoIdle();
    net.disconnect("g");
    await cryptoIdle();
    clock.advance(REJOIN_GRACE_MS);
    expect(h.state?.players.map((p) => p.id)).toEqual(["h"]);
    net.reconnect("g");
    await until(() => h.state?.players.length === 2);
    expect(asked).toEqual(["h"]);
  });

  it("예전 화면이던 손님이 새 화면으로 돌아오면 그때부터 확인한다", async () => {
    const { net, host, guest, until, leave } = openProofRoom(key);
    net.manyCertificates.add("g2");
    const h = host("h");
    const seat = memoryStore();
    const g = guest("g", { seat, transport: oldGuest(net.join("g")) });
    await until(() => saved(seat).got?.h !== undefined);
    await cryptoIdle();
    leave(g);
    const { transport, asked } = asksOf(net.join("g2"));
    const back = guest("g2", { seat, transport });
    await until(() => back.state?.players.length === 2 && h.isConnected("g2"));
    await cryptoIdle();
    net.disconnect("g2");
    net.reconnect("g2");
    await until(() => asked.length > 0);
    expect(asked).toEqual(["h"]);
    await until(() => h.isConnected("g2"));
  });

  it("처음 받은 토큰을 그 참가자의 것으로 계속 쓴다", async () => {
    const { net, host, hostStore, guest, until } = openProofRoom(key);
    host("h");
    const line = net.join("g");
    guest("g", { transport: line });
    await until(() => saved(hostStore).got?.g !== undefined);
    const first = saved(hostStore).got?.g;
    line.send({ type: "cube-seat", token: "test-next", proves: true }, "h");
    await cryptoIdle();
    expect(saved(hostStore).got?.g).toBe(first);
  });

  it("새로 고친 손님도 남긴 토큰으로 다른 손님을 확인한다", async () => {
    const { net, host, guest, until, leave } = openProofRoom(key);
    net.manyCertificates.add("g");
    const h = host("h");
    const { transport, asked } = asksOf(net.join("g"));
    const g = guest("g", { transport });
    const seat = memoryStore();
    const n = guest("n", { seat });
    const got = () => saved(seat).got ?? {};
    await until(() => got().g !== undefined && got().h !== undefined);
    leave(n);
    const back = guest("n2", { seat });
    await until(() => h.state?.players.some((p) => p.device === "n2") === true);
    await until(() => back.isConnected("g"));
    expect(asked).toEqual(["n2"]);
    h.startRound();
    await until(() => [h, g, back].every(racing));
    await finish([h, g, back], until);
  });

  it("지문을 확정한 손님에게는 묻지 않는다", async () => {
    const { net, host, guest, until } = openProofRoom(key);
    const { transport, asked } = asksOf(net.join("g"));
    const h = host("h");
    guest("g", { transport });
    await until(() => printsOf(h).g !== undefined);
    net.disconnect("g");
    await until(() => !h.isConnected("g"));
    net.reconnect("g");
    await until(() => h.isConnected("g"));
    expect(asked).toEqual([]);
  });
});
