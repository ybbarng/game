import { describe, expect, it } from "vitest";

import { FairDevice, type FairWire } from "./device";
import {
  TEST_DECK as DECK,
  network,
  TEST_OWNERS as OWNERS,
} from "./device-fixture";
import type { KeyProof } from "./proof";
import type { Party, RevealReason } from "./protocol";

describe("메시지로 하는 멘탈 포커", () => {
  it("셋이 섞고 나누면 각자 자기 자리만 열고, 공개한 자리는 모두가 연다", async () => {
    const { devices, settle } = network([0, 1, 2]);
    // 연결 진단: 판 시작과 무거운 계산마다 걸린 시간을 알린다.
    const timings: string[] = [];
    devices[1]?.on("timing", (deal, what, ms, stage) => {
      if (deal === 1 && ms >= 0)
        timings.push(stage ? `${what}:${stage}` : what);
    });
    for (const d of devices) {
      d.start(1, [0, 1, 2], DECK);
      d.assign(1, OWNERS);
    }
    await settle();
    expect(devices[0]?.myCards(1).size).toBe(4);
    expect(devices[1]?.myCards(1).size).toBe(2);
    expect(devices[2]?.myCards(1).size).toBe(2);
    const all = devices.flatMap((d) => [...d.myCards(1).values()]);
    expect(new Set(all).size).toBe(8);
    expect(devices[2]?.open(1, 4)).toBeNull();

    devices[1]?.reveal(1, [4, 5], "dealMiss");
    await settle();
    expect(devices[0]?.open(1, 4)).toBe(devices[1]?.myCards(1).get(4));
    expect(devices[2]?.open(1, 5)).toBe(devices[1]?.myCards(1).get(5));
    devices[0]?.reveal(1, [0], "dealMiss");
    await settle();
    expect(devices[0]?.open(1, 0)).toBe(devices[0]?.myCards(1).get(0));

    for (const d of devices) d.revealAll(1);
    await settle();
    const cards = devices[2]?.openAll(1);
    expect(cards?.size).toBe(8);
    // 섞기 증명은 카드를 연 뒤 따로 이어서 계산한다.
    await settle();
    expect(timings).toEqual(
      expect.arrayContaining(["begin", "compute:shuffle", "proof:shuffle"]),
    );
  });

  it("섞기가 멈췄으면 그때 섞을 차례인 기기만 기다린다", async () => {
    const { devices, settle } = network([0, 1, 2]);
    const [host, stopped] = devices as [FairDevice, FairDevice, FairDevice];
    const wire = stopped as unknown as { send(m: FairWire): void };
    const send = wire.send.bind(stopped);
    let away = true;
    const held: FairWire[] = [];
    wire.send = (m) => (away ? void held.push(m) : send(m));
    for (const d of devices) d.start(1, [0, 1, 2], DECK);
    await settle();
    expect(host.shufflingAt(1)).toBe(1);
    expect(host.missingFrom(1)).toEqual([1]);
    away = false;
    for (const m of held) send(m);
    await settle();
    expect(host.shufflingAt(1)).toBeNull();
    expect(host.missingFrom(1)).toEqual([0, 1, 2]);
  });

  it("카드를 공개하는 기기에서 그 카드가 열렸으면 열쇠는 이미 보낸 뒤다", async () => {
    const { devices, settle } = network([0, 1, 2]);
    for (const d of devices) {
      d.start(1, [0, 1, 2], DECK);
      d.assign(1, OWNERS);
    }
    await settle();
    const host = devices[0];
    if (!host) throw new Error("기기가 없다");
    const wire = host as unknown as {
      send(message: { k: string; keys?: [number, string][] }): void;
      deals: Map<
        number,
        { ledger: { publish(slot: number, by: number, key: bigint): void } }
      >;
    };
    const send = wire.send.bind(host);
    const sent: number[] = [];
    wire.send = (message) => {
      if (message.k === "keys")
        sent.push(...(message.keys ?? []).map(([slot]) => slot));
      send(message);
    };
    // 방장은 카드가 열린 것을 보고 바로 더미를 열라고 한다. 그때 열쇠가 아직 가지 않았으면 남들은 미리 보기로 안다
    const ledger = wire.deals.get(1)?.ledger;
    if (!ledger) throw new Error("장부가 없다");
    const publish = ledger.publish.bind(ledger);
    const whenOpened: { opened: boolean; sent: number[] }[] = [];
    ledger.publish = (slot, by, key) => {
      publish(slot, by, key);
      void Promise.resolve().then(() =>
        whenOpened.push({ opened: host.open(1, 0) !== null, sent: [...sent] }),
      );
    };
    host.reveal(1, [0], "play");
    await settle();
    expect(whenOpened).toEqual([{ opened: true, sent: [0] }]);
  });

  it("넘겨받은 열쇠를 남긴 순간 새로고침해도, 그 카드를 다시 연다", async () => {
    const said: [FairWire, number][] = [];
    const passedTo = () => ({ from: 1, to: 2 });
    const { devices, clock, settle } = network([0, 1, 2], {
      rewrite: (message, from) => {
        said.push([message, from]);
        return message;
      },
      passedTo,
    });
    for (const d of devices) {
      d.start(1, [0, 1, 2], DECK);
      d.assign(1, OWNERS);
    }
    await settle();
    const [, giver, taker] = devices as [FairDevice, FairDevice, FairDevice];
    // 넘겨주는 열쇠는 받는 기기에만 간다
    (giver as unknown as { sendTo: (m: FairWire) => void }).sendTo = (m) =>
      taker.receive(m, 1);
    let saved: ReturnType<FairDevice["snapshotAll"]> | undefined;
    taker.on("persist", () => {
      saved ??= taker.snapshotAll();
    });
    giver.handover(1, [4], 2);
    await settle();
    if (!saved) throw new Error("남긴 것이 없다");

    const fresh = new FairDevice({
      id: 2,
      group: "r255",
      clock,
      send: () => {},
      restore: saved,
      passedTo,
    });
    fresh.start(1, [0, 1, 2], DECK);
    fresh.assign(1, OWNERS);
    for (const [message, from] of said) fresh.receive(message, from, true);
    await fresh.idle();
    expect(fresh.myCards(1).get(4)).toBe(giver.myCards(1).get(4));
  });

  type Handover = Extract<FairWire, { k: "handover" }>;
  it.each([
    [
      "증명에 덧붙인 칸이 있으면 쓰는 세 칸만 남긴다",
      (m: Handover): Handover => ({
        ...m,
        proofs: (m.proofs ?? []).map(([slot, p]) => [
          slot,
          { ...p, extra: "x".repeat(10_000) },
        ]),
      }),
      1,
    ],
    [
      "여는 값이 군보다 길면 남기지 않는다",
      (m: Handover): Handover => ({
        ...m,
        keys: m.keys.map(([slot, hex]) => [slot, hex.padStart(10_000, "0")]),
      }),
      0,
    ],
  ])("넘겨받은 값과 증명은 %s", async (_, spoil, count) => {
    const passedTo = () => ({ from: 1, to: 2 });
    const { devices, settle } = network([0, 1, 2], { passedTo });
    for (const d of devices) {
      d.start(1, [0, 1, 2], DECK);
      d.assign(1, OWNERS);
    }
    await settle();
    const [, giver, taker] = devices as [FairDevice, FairDevice, FairDevice];
    (giver as unknown as { sendTo: (m: FairWire) => void }).sendTo = (m) =>
      taker.receive(m.k === "handover" ? spoil(m) : m, 1);
    giver.handover(1, [4], 2);
    await settle();
    const handed = taker.snapshotAll()[1]?.handed ?? [];
    expect(
      handed.map(([slot, , , proof]) => [slot, Object.keys(proof ?? {})]),
    ).toEqual(count ? [[4, ["a", "b", "z"]]] : []);
    expect(JSON.stringify(handed).length).toBeLessThan(1_000);
  });

  /** 1번이 2번에게 자리 4를 넘기며 보낸 것을 `spoil`로 바꿔 2번이 받는다. 2번이 알린 것을 돌려준다 */
  async function handedOver(spoil: (m: Handover) => Handover) {
    const passedTo = () => ({ from: 1, to: 2 });
    const { devices, settle } = network([0, 1, 2], { passedTo });
    for (const d of devices) {
      d.start(1, [0, 1, 2], DECK);
      d.assign(1, OWNERS);
    }
    await settle();
    const [, giver, taker] = devices as [FairDevice, FairDevice, FairDevice];
    const problems: (number | null)[] = [];
    taker.on("problem", (_deal, _reason, device) => problems.push(device));
    (giver as unknown as { sendTo: (m: FairWire) => void }).sendTo = (m) =>
      taker.receive(m.k === "handover" ? spoil(m) : m, 1);
    giver.handover(1, [4], 2);
    await settle();
    return { taker, problems };
  }
  const plusOne = (m: Handover): Handover => ({
    ...m,
    keys: m.keys.map(([slot, hex]) => [
      slot,
      (BigInt(`0x${hex}`) + 1n).toString(16),
    ]),
  });

  it.each([
    ["배열", [4]],
    ["글자", "4"],
  ])("넘겨받은 값의 자리가 %s이면 남기지 않는다", async (_, wrong) => {
    // 고친 프로그램은 자리 칸에 아무 값이나 실을 수 있다
    const slot = wrong as unknown as number;
    const { taker } = await handedOver((m) => ({
      ...m,
      keys: m.keys.map(([, hex]) => [slot, hex]),
      ...(m.proofs ? { proofs: m.proofs.map(([, p]) => [slot, p]) } : {}),
    }));
    expect(taker.snapshotAll()[1]?.handed ?? []).toEqual([]);
  });

  it("읽지 못한 증명과 함께 넘겨받은 값으로 카드가 열리지 않으면, 틀린 증명을 받은 것처럼 넘겨준 1번을 짚는다", async () => {
    const { problems } = await handedOver((m) => ({
      ...plusOne(m),
      ...(m.proofs
        ? {
            proofs: m.proofs.map(([slot]): [number, KeyProof] => [
              slot,
              { a: 1 } as never,
            ]),
          }
        : {}),
    }));
    expect(problems).toEqual([1]);
  });

  it("맞다고 본 증명이 있으면 뒤에 온 읽지 못한 증명으로 덮지 않는다", async () => {
    let proven: Handover | null = null;
    const { taker } = await handedOver((m) => {
      if (m.proofs) proven = m;
      return m;
    });
    if (!proven) throw new Error("증명이 오지 않았다");
    const sent: Handover = proven;
    taker.receive(
      {
        ...sent,
        proofs: (sent.proofs ?? []).map(([slot]): [number, KeyProof] => [
          slot,
          { a: 1 } as never,
        ]),
      },
      1,
    );
    await taker.idle();
    const handed = taker.snapshotAll()[1]?.handed ?? [];
    expect(handed.map(([slot, , , proof]) => [slot, proof])).toEqual(
      (sent.proofs ?? []).map(([slot, proof]) => [slot, proof]),
    );
  });

  describe("열쇠 증명: 카드가 열리지 않으면 누가 틀린 열쇠를 냈는지 짚는다", () => {
    async function dealt(cheater: number, reason: RevealReason) {
      const { devices, settle } = network([0, 1, 2]);
      const problems: { by: number; device: number | null; reason: string }[] =
        [];
      for (const d of devices)
        d.on("problem", (_deal, reason, device) =>
          problems.push({ by: d.id, device, reason }),
        );
      // 속이는 기기: 그 까닭으로 공개하는 열쇠를 다른 값으로 바꾼다(잠글 때는 진짜 열쇠를 썼다).
      const party = (
        devices[cheater] as unknown as {
          deals: Map<number, { party: Party }>;
        }
      ).deals;
      for (const d of devices) d.start(1, [0, 1, 2], DECK);
      const p = party.get(1)?.party as Party;
      const real = p.revealKey.bind(p);
      p.revealKey = (slot, why) =>
        why === reason ? real(slot, why) + 1n : real(slot, why);
      for (const d of devices) d.assign(1, OWNERS);
      await settle();
      return { devices, problems, settle };
    }

    it("나눠 줄 때 남의 자리에 틀린 열쇠를 내면 받은 기기가 그 기기를 짚는다", async () => {
      const { problems } = await dealt(2, "deal");
      expect(problems.length).toBeGreaterThan(0);
      expect(problems.every((p) => p.device === 2 && p.by !== 2)).toBe(true);
      expect(problems[0]?.reason).toMatch(/잠글 때 쓴 값과 달라요/);
    });

    it("카드를 낼 때 틀린 열쇠를 내면 모두가 그 기기를 짚는다", async () => {
      const { devices, problems, settle } = await dealt(1, "play");
      expect(problems).toEqual([]);
      const slot = [...(devices[1]?.myCards(1).keys() ?? [])][0] as number;
      devices[1]?.reveal(1, [slot], "play");
      await settle();
      // 속인 기기 자신의 알림은 보지 않는다(실제로 속이는 프로그램은 알리지 않는다).
      expect(
        problems.filter((p) => p.by !== 1).map((p) => [p.by, p.device]),
      ).toEqual([
        [0, 1],
        [2, 1],
      ]);
    });

    /** 1번 기기가 낸 카드의 열쇠를 붙잡아 둔다. 2번 기기에는 시험이 고른 것만 닿는다 */
    async function heldPlay() {
      const { devices, problems, settle } = await dealt(1, "proof");
      const [, player, me] = devices as [FairDevice, FairDevice, FairDevice];
      const held: Extract<FairWire, { k: "keys" }>[] = [];
      (player as unknown as { send(m: FairWire): void }).send = (m) => {
        if (m.k === "keys") held.push(m);
      };
      const slot = [...player.myCards(1).keys()][0] as number;
      player.reveal(1, [slot], "play");
      await settle();
      const direct = held[0] as (typeof held)[number];
      const wrong = {
        ...direct,
        keys: direct.keys.map(([s, hex]): [number, string] => [
          s,
          (BigInt(`0x${hex}`) + 1n).toString(16),
        ]),
      };
      return { player, me, slot, direct, wrong, problems, settle };
    }

    it("방장이 전해 준 열쇠가 틀리면 적힌 사람을 짚지 않고, 본인이 직접 낸 열쇠로 바꾼다", async () => {
      const { player, me, slot, direct, wrong, problems, settle } =
        await heldPlay();
      me.receive(wrong, 1, true);
      await settle();
      // 「확인하는 중」과 확정 알림
      const told = [
        [2, null],
        [2, null],
      ];
      expect(problems.map((p) => [p.by, p.device])).toEqual(told);
      me.receive(direct, 1);
      await settle();
      expect(me.open(1, slot)).toBe(player.myCards(1).get(slot));
      expect(problems).toHaveLength(told.length);
    });

    it("본인에게 받은 열쇠가 있으면 방장이 전해 준 다른 열쇠는 쓰지 않는다", async () => {
      const { player, me, slot, direct, wrong, problems, settle } =
        await heldPlay();
      me.receive(direct, 1);
      me.receive(wrong, 1, true);
      await settle();
      expect(me.open(1, slot)).toBe(player.myCards(1).get(slot));
      expect(problems).toEqual([]);
    });

    it("판의 열쇠를 다른 사람이 모두 냈는지는 본인에게 직접 받은 것으로만 안다", async () => {
      const { devices, settle } = await dealt(1, "proof");
      const [host, player, me] = devices as [
        FairDevice,
        FairDevice,
        FairDevice,
      ];
      const held: FairWire[] = [];
      (player as unknown as { send(m: FairWire): void }).send = (m) =>
        held.push(m);
      host.revealAll(1);
      player.revealAll(1);
      await settle();
      expect(me.missingFrom(1)).toEqual([1, 2]);
      for (const m of held) me.receive(m, 1, true);
      await settle();
      expect(me.missingFrom(1)).toEqual([2]);
      expect(me.othersOpened(1)).toBe(false);
      for (const m of held) me.receive(m, 1);
      await settle();
      expect(me.othersOpened(1)).toBe(true);
    });

    it("정직하게 두면 아무도 짚지 않고 판 끝에 모든 자리가 열린다", async () => {
      const { devices, problems, settle } = await dealt(1, "proof");
      for (const d of devices) d.revealAll(1);
      await settle();
      expect(problems).toEqual([]);
      expect(devices[0]?.openAll(1)?.size).toBe(8);
    });
  });
});
