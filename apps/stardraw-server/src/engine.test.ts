import {
  checkGate,
  concat,
  decodeReceipt,
  decodeTicket,
  drandRoundForClose,
  encodeReceipt,
  encodeRegistration,
  encodeTicket,
  generateSigner,
  genesisHash,
  type KeyRegistration,
  OBSERVE_SECONDS,
  powTargetForTries,
  type RoundRecord,
  receiptInTime,
  roundTimes,
  softPasskeySigner,
  solveGate,
  type Ticket,
  ticketBody,
  ticketId,
  toHex,
  utf8,
  verifyLedger,
  verifyReceipt,
} from "@game/stardraw-core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EntryError, type EntryInput, GATE_MISSING_MESSAGE } from "./engine";
import { LocalRootLog } from "./outside";
import {
  drawOf,
  drawTimeOf,
  EPOCH,
  enter,
  entryFor,
  gateFor,
  makeRig,
  type Player,
  player,
  type Rig,
  readLedger,
  registerOnly,
  SCHEDULE,
  TEST_GATE,
  TEST_POW,
} from "./testing";

let rig: Rig;
afterEach(() => rig?.close());

const check = (
  l: ReturnType<typeof readLedger>,
  records = l.records,
  tickets = l.tickets,
) =>
  verifyLedger(l.genesis, records, tickets, l.registrations, {
    beaconVerifier: () => true,
    powParams: TEST_POW,
    powSample: Infinity,
  });

const messages = (report: Awaited<ReturnType<typeof check>>) =>
  report.problems.map((p) => p.message);

/**
 * 시간 상한은 멈춘 시험을 잡는 안전장치일 뿐이다. 응모 하나에 서명·해시 같은 비동기 계산이 끼어 있어,
 * 「setImmediate n번이면 끝나 있겠지」로 기다리면 부하 아래(CI·전체 시험 동시) 깨진다(2026-11-04 CI)
 */
const WAIT_LIMIT = { timeout: 10_000, interval: 2 };

/** 조건이 맞을 때까지 기다린다 */
async function until(ok: () => boolean): Promise<void> {
  await vi.waitFor(() => {
    if (!ok()) throw new Error("조건이 아직 맞지 않다");
  }, WAIT_LIMIT);
}

/** 붙잡은 확인을 모두 푼다. 늦게 들어오는 확인까지 풀며, 모든 응모가 끝날 때까지 기다린다 */
async function releaseAll(
  held: ((ok: boolean) => void)[],
  all: Promise<unknown>,
): Promise<void> {
  let settled = false;
  void all.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );
  await vi.waitFor(() => {
    while (held.length > 0) held.shift()?.(true);
    if (!settled) throw new Error("아직 끝나지 않은 응모가 있다");
  }, WAIT_LIMIT);
  await all;
}

describe("회차 진행: 응모 → 마감·봉인 → drand 추첨 → 공개 장부", () => {
  it("두 회차를 돌린 뒤 장부 파일만으로 처음부터 검사하면 문제가 없다", async () => {
    rig = await makeRig();
    const [a, b, c] = await Promise.all([player(), player(), player()]);
    await rig.at(EPOCH + 10);
    expect(rig.engine.state()).toMatchObject({
      round: 1,
      records: 0,
      entries: 0,
      behind: 0,
    });
    // 1회차: c는 당첨 번호 그대로(1등)
    await enter(rig, a, [1, 2, 3, 4, 5, 6]);
    await enter(rig, b, [7, 8, 9, 10, 11, 12]);
    await enter(rig, c, drawOf(1).numbers);
    expect(rig.engine.state().entries).toBe(3);

    // 마감하면 봉인하고, drand 시각 전에는 기록을 닫지 않는다
    const close1 = roundTimes(SCHEDULE, 1).closesAt;
    await rig.at(close1);
    // 마감부터 추첨까지는 1회 밀린 것이 정상이다(서버 감시는 2부터 알린다)
    expect(rig.engine.state()).toMatchObject({
      sealed: 1,
      records: 0,
      behind: 1,
    });
    await rig.at(drawTimeOf(1));
    expect(rig.engine.state()).toMatchObject({
      records: 1,
      round: 2,
      behind: 0,
    });
    const record1 = rig.store.record(1) as RoundRecord;
    expect(record1.numbers).toEqual(drawOf(1).numbers);
    expect(record1.winners[1]).toHaveLength(1);

    await rig.at(drawTimeOf(1) + OBSERVE_SECONDS);
    // 2회차: 등록된 열쇠는 등록 없이 낸다
    await enter(rig, a, [11, 12, 13, 14, 15, 16]);
    await rig.finish(2);
    expect(rig.engine.state()).toMatchObject({ records: 2, sealed: 2 });

    const ledger = readLedger(rig.dir);
    expect(ledger.records.map((r) => r.void)).toEqual([false, false]);
    expect(ledger.seals).toBe(2);
    expect(ledger.records.map((r) => r.count)).toEqual([3, 1]);
    expect(ledger.registrations.map((r) => r.length)).toEqual([3, 0]);
    const report = await check(ledger);
    expect(messages(report)).toEqual([]);
    expect(toHex(report.head)).toBe(ledger.head.head);
  });

  it("아무도 응모하지 않아도 회차가 스스로 닫히고 이어지며, 그 뒤 응모도 받는다", async () => {
    rig = await makeRig();
    // 응모 없이 세 회차를 그냥 보낸다(실제 서버처럼 회차마다 차례로 시각을 지난다.
    // 한 번에 건너뛰면 지난 회차는 봉인 기한을 놓쳐 무효가 된다 — 서버가 꺼져 있던 때와 같다)
    for (const round of [1, 2, 3]) await rig.finish(round);
    expect(rig.engine.state()).toMatchObject({
      round: 4,
      records: 3,
      sealed: 3,
    });
    const empty = readLedger(rig.dir);
    expect(empty.records.map((r) => [r.count, r.void])).toEqual([
      [0, false],
      [0, false],
      [0, false],
    ]);
    expect(messages(await check(empty))).toEqual([]);

    // 빈 회차 뒤에도 응모·추첨이 그대로 된다
    const a = await player();
    await enter(rig, a, drawOf(4).numbers);
    await rig.finish(4);
    const ledger = readLedger(rig.dir);
    expect(ledger.records.map((r) => r.count)).toEqual([0, 0, 0, 1]);
    expect(rig.store.record(4)?.winners[1]).toHaveLength(1);
    expect(messages(await check(ledger))).toEqual([]);
  });

  it("재배포로 서버가 마감 직후나 추첨 전에 다시 떠도, 밀린 봉인·추첨을 이어서 해 회차가 무효가 되지 않는다", async () => {
    const first = await makeRig();
    const dir = first.dir;
    const [a, b] = await Promise.all([player(), player()]);
    await first.at(EPOCH + 10);
    await enter(first, a, [1, 2, 3, 4, 5, 6]);
    await enter(first, b, drawOf(1).numbers);
    const { closesAt } = roundTimes(SCHEDULE, 1);
    // 마감 1초 전에 내려간다(데이터 폴더는 그대로)
    await first.at(closesAt - 1);
    first.store.close();

    // ① 마감 60초 뒤 다시 뜬다: 봉인 기한(180초) 안이라 봉인한다
    const second = await makeRig({ dir, at: closesAt + 60 });
    await second.at(closesAt + 60);
    expect(second.engine.state()).toMatchObject({ sealed: 1, records: 0 });
    second.store.close();

    // ② 봉인 뒤, drand 시각 전에 또 내려갔다가 drand 시각 뒤에 다시 뜬다: 이어서 추첨한다
    const drawAt = drawTimeOf(1);
    rig = await makeRig({ dir, at: drawAt + 30 });
    await rig.at(drawAt + 30);
    expect(rig.engine.state()).toMatchObject({ sealed: 1, records: 1 });
    const record1 = rig.store.record(1) as RoundRecord;
    expect(record1.void).toBe(false);
    expect(record1.count).toBe(2);
    expect(record1.winners[1]).toHaveLength(1);
    expect(messages(await check(readLedger(dir)))).toEqual([]);
  });

  it("장부를 고치면 검사에서 드러난다(응모권 끼워 넣기·빼기, 번호 바꾸기)", async () => {
    rig = await makeRig();
    const [a, b] = await Promise.all([player(), player()]);
    await rig.at(EPOCH + 10);
    await enter(rig, a, [1, 2, 3, 4, 5, 6]);
    await enter(rig, b, drawOf(1).numbers);
    await rig.finish(1);
    const ledger = readLedger(rig.dir);
    expect(ledger.records[0]?.void).toBe(false);
    expect(messages(await check(ledger))).toEqual([]);

    const round1 = ledger.tickets[0] as Ticket[];

    // 결과를 본 뒤 당첨 번호 응모권을 끼워 넣기(1회차 문제 값은 처음 일정표 해시)
    const { ticket: forged } = await entryFor(
      { ...(await player()), registered: true },
      1,
      drawOf(1).numbers,
      genesisHash(SCHEDULE),
    );
    expect(
      (await check(ledger, ledger.records, [[...round1, forged]])).problems
        .length,
    ).toBeGreaterThan(0);

    // 응모권 하나 빼기
    expect(
      (await check(ledger, ledger.records, [round1.slice(1)])).problems.length,
    ).toBeGreaterThan(0);

    // 당첨 번호 바꾸기
    const changed = [
      { ...(ledger.records[0] as RoundRecord), numbers: [1, 2, 3, 4, 5, 6] },
    ];
    expect((await check(ledger, changed)).problems.length).toBeGreaterThan(0);
  });

  it("봉인 값을 기한 안에 로그에 못 올리면 그 회차는 당첨 없이 무효로 닫히고, 장부 검사는 통과한다", async () => {
    rig = await makeRig();
    const a = await player();
    await rig.at(EPOCH + 10);
    await enter(rig, a, drawOf(1).numbers);
    rig.log.failing = true;
    const close1 = roundTimes(SCHEDULE, 1).closesAt;
    await rig.at(close1 + 60);
    expect(rig.engine.state().sealed).toBe(0); // 기한 안이면 다시 시도한다
    await rig.at(close1 + 180);
    expect(rig.engine.state().sealed).toBe(1);
    await rig.at(close1 + 181);
    const record = rig.store.record(1) as RoundRecord;
    expect(record.void).toBe(true);
    expect(record.winners[1]).toEqual([]);
    expect(messages(await check(readLedger(rig.dir)))).toEqual([]);
  });

  it("drand 값이 늦으면 다른 난수를 쓰지 않고 기다렸다가 닫는다", async () => {
    rig = await makeRig();
    await rig.at(EPOCH + 10);
    rig.drand.missing.add(drandRoundForClose(roundTimes(SCHEDULE, 1).closesAt));
    await rig.finish(1);
    await rig.at(drawTimeOf(1) + 60);
    expect(rig.engine.state()).toMatchObject({ sealed: 1, records: 0 });
    rig.drand.missing.clear();
    await rig.at(drawTimeOf(1) + 120);
    expect(rig.engine.state().records).toBe(1);
    expect(rig.store.record(1)?.void).toBe(false);
  });
});

describe("응모 받기: 싼 확인부터, 규칙에 어긋나면 거절", () => {
  const rejects = async (p: Promise<unknown>, text: string) => {
    const err = await p.then(
      () => null,
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(EntryError);
    expect((err as Error).message).toContain(text);
  };

  it("영수증은 서버 열쇠로 서명되고 받은 시각이 회차 안이다", async () => {
    rig = await makeRig();
    await rig.at(EPOCH + 10);
    const { ticket, receipt } = await enter(
      rig,
      await player(),
      [1, 2, 3, 4, 5, 6],
    );
    const decoded = decodeReceipt(encodeReceipt(receipt));
    expect(toHex(decoded.ticketId)).toBe(toHex(ticketId(ticket)));
    expect(await verifyReceipt(rig.serverKey.publicKey, decoded)).toBe(true);
    expect(receiptInTime(SCHEDULE, decoded)).toBe(true);
  });

  it("앞 회차 관측 1분(모두의 의무 시간) 동안은 예측·등록을 받지 않고, 끝나면 받는다", async () => {
    rig = await makeRig();
    const a = await player();
    await enter(rig, a, [1, 2, 3, 4, 5, 6]);
    const { closesAt } = roundTimes(SCHEDULE, 1);
    await rig.at(closesAt);
    await rig.at(drawTimeOf(1));
    expect(rig.engine.state()).toMatchObject({ records: 1, round: 2 });
    // 앞 회차 기록은 있지만 관측 중이다
    await rig.at(drawTimeOf(1) + OBSERVE_SECONDS - 1);
    await rejects(
      enter(rig, a, [7, 8, 9, 10, 11, 12]),
      "앞 회차 관측이 끝난 뒤에 예측할 수 있습니다",
    );
    await rejects(
      registerOnly(rig, await player()),
      "다음 회차가 열리면 등록됩니다",
    );
    await rig.at(drawTimeOf(1) + OBSERVE_SECONDS);
    await enter(rig, a, [7, 8, 9, 10, 11, 12]);
    expect(await registerOnly(rig, await player())).toEqual({ round: 2 });
  });

  it("등록 없는 새 열쇠, 같은 회차 두 번, 다른 회차 응모권, 마감 뒤를 거절한다", async () => {
    rig = await makeRig();
    await rig.at(EPOCH + 10);
    const a = await player();
    const { ticket } = await entryFor(
      a,
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    await rejects(
      rig.engine.submit({ ticket: encodeTicket(ticket), ip: "1.2.3.4" }),
      "등록되지 않은",
    );

    await enter(rig, a, [1, 2, 3, 4, 5, 6]);
    await rejects(enter(rig, a, [2, 3, 4, 5, 6, 7]), "이미 예측");

    const b = await player();
    const wrong = await entryFor(b, 2, [1, 2, 3, 4, 5, 6], rig.engine.head());
    await rejects(
      rig.engine.submit({ ticket: encodeTicket(wrong.ticket), ip: "1.2.3.4" }),
      "이번 회차 예측서가 아닙니다",
    );

    // 마감 시각에 막 닿은 1회차 응모권(서버가 받은 시각으로 정한다)
    const late = await entryFor(b, 1, [1, 2, 3, 4, 5, 6], rig.engine.head());
    await rig.at(roundTimes(SCHEDULE, 1).closesAt);
    await rejects(
      rig.engine.submit({ ticket: encodeTicket(late.ticket), ip: "1.2.3.4" }),
      "마감됐어요(서버 시각 15:55:00)",
    );
  });

  it("원시 열쇠(직접 만든 열쇠 쌍)의 등록·서명은 쉬운 말로 거절한다(docs/36 11-11)", async () => {
    rig = await makeRig();
    await rig.at(EPOCH + 10);
    const key = await generateSigner();
    const p = { signer: softPasskeySigner(key), registered: false };
    const { ticket, registration } = await entryFor(
      p,
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const body = ticketBody(ticket);
    // 예전 원시 서명: 서명 종류 01 ‖ 같은 열쇠의 r‖s 64바이트
    const rawSig = await key.sign(
      concat(utf8("stardraw/ticket-sig/v1"), new Uint8Array([0]), body),
    );
    const rawTicket = concat(body, new Uint8Array([1]), rawSig);
    // 예전 원시 열쇠 등록: 종류 01 ‖ 패스키 번호 없음(0000)
    const rawRegistration = concat(
      new Uint8Array([1, 1, 0, 0]),
      ticket.pub,
      new Uint8Array(4),
    );
    const message = "패스키로만 예측할 수 있습니다";
    await rejects(
      rig.engine.submit({
        ticket: rawTicket,
        registration: encodeRegistration(registration as KeyRegistration),
        ip: "1.2.3.4",
      }),
      message,
    );
    await rejects(
      rig.engine.submit({
        ticket: encodeTicket(ticket),
        registration: rawRegistration,
        ip: "1.2.3.4",
      }),
      message,
    );
    // 같은 열쇠라도 패스키 모양이면 받는다
    await enter(rig, p, [1, 2, 3, 4, 5, 6]);
    expect(rig.engine.state().entries).toBe(1);
  });

  it("서명한 뒤 번호를 바꾼 응모권은 서명이 맞지 않는다", async () => {
    rig = await makeRig();
    await rig.at(EPOCH + 10);
    const a = await player();
    await enter(rig, a, [1, 2, 3, 4, 5, 6]);
    const b = await player();
    await enter(rig, b, [7, 8, 9, 10, 11, 12]);
    // b는 등록된 열쇠다. 새 회차로 넘긴 뒤 번호를 바꾼 응모권을 낸다
    await rig.finish(1);
    const { ticket } = await entryFor(
      b,
      2,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const forged: Ticket = { ...ticket, numbers: [1, 2, 3, 4, 5, 7] };
    await rejects(
      rig.engine.submit({ ticket: encodeTicket(forged), ip: "1.2.3.4" }),
      "서명",
    );
  });

  it("같은 곳(IP 앞부분)에서 회차 상한을 넘으면 거절한다", async () => {
    rig = await makeRig({ entriesPerPrefixPerRound: 2 });
    await rig.at(EPOCH + 10);
    await enter(rig, await player(), [1, 2, 3, 4, 5, 6], "198.51.100.1");
    await enter(rig, await player(), [1, 2, 3, 4, 5, 6], "198.51.100.2");
    await rejects(
      enter(rig, await player(), [1, 2, 3, 4, 5, 6], "198.51.100.3"),
      "너무 많습니다",
    );
    // 다른 곳은 받는다
    await enter(rig, await player(), [1, 2, 3, 4, 5, 6], "192.0.2.1");
  });

  it("앞 회차 추첨이 끝나기 전에는 다음 회차 응모를 받지 않는다", async () => {
    rig = await makeRig();
    const close1 = roundTimes(SCHEDULE, 1).closesAt;
    await rig.at(close1 + 1);
    expect(rig.engine.state()).toMatchObject({ round: 2, records: 0 });
    const a = await player();
    await rejects(enter(rig, a, [1, 2, 3, 4, 5, 6]), "앞 회차 관측");
  });
});

describe("마감 직전 응모와 봉인", () => {
  it("봉인 값을 계산하는 동안 끝난 응모는 받지 않아 봉인 값과 기록이 어긋나지 않는다", async () => {
    // 봉인 값을 바깥 로그에 올리는 동안(시각 인증 기관 응답 대기)을 붙잡아 둔다
    let release = () => {};
    const held = new Promise<void>((r) => {
      release = r;
    });
    rig = await makeRig({
      rootLog: (_key, clock) => {
        const inner = new LocalRootLog(() => Math.floor(clock.now() / 1000));
        return {
          async log(digest) {
            await held;
            return inner.log(digest);
          },
          held: () => null,
          verify: (digest, result) => inner.verify(digest, result),
        };
      },
    });
    const { closesAt } = roundTimes(SCHEDULE, 1);
    await rig.at(closesAt - 1);
    const p = await player();
    const { ticket, registration } = await entryFor(
      p,
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    // 받은 시각은 마감 1초 전. 작업 증명을 확인하는 사이 마감이 되어 봉인이 시작된다
    const submitted = rig.engine
      .submit({
        ticket: encodeTicket(ticket),
        ...(registration
          ? { registration: encodeRegistration(registration) }
          : {}),
        ip: "203.0.113.7",
      })
      .then(
        () => null,
        (err: unknown) => err,
      );
    rig.clock.advance(1000);
    const sealing = rig.engine.tick();
    const err = await submitted;
    release();
    await sealing;
    expect(err).toBeInstanceOf(EntryError);
    expect((err as EntryError).status).toBe(409);
    // 마감 전에 받았지만 기다리는 사이 봉인이 시작된 것도 늦은 도착으로 센다(docs/36 11-43)
    expect(rig.engine.state().pressure.previous).toMatchObject({
      round: 1,
      late: 1,
    });

    await rig.at(drawTimeOf(1));
    expect(rig.engine.state()).toMatchObject({
      sealed: 1,
      records: 1,
      behind: 0,
    });
    expect(messages(await check(readLedger(rig.dir)))).toEqual([]);
  });
});

describe("작업 증명 홍수 막기(D2)", () => {
  it("계산이 떨어진 응모는 같은 본문이면 다시 계산하지 않고, 같은 열쇠는 3번 떨어지면 그 회차 동안 계산하지 않는다", async () => {
    let calls = 0;
    rig = await makeRig({
      powChecker: {
        check: async () => {
          calls++;
          return false;
        },
      },
    });
    await rig.at(EPOCH + 10);
    const p = await player();
    const bodyOf = async (numbers: number[]) => {
      const { ticket, registration } = await entryFor(
        p,
        1,
        numbers,
        rig.engine.head(),
      );
      return {
        ticket: encodeTicket(ticket),
        ...(registration
          ? { registration: encodeRegistration(registration) }
          : {}),
        ip: "203.0.113.7",
      };
    };
    const first = await bodyOf([1, 2, 3, 4, 5, 6]);
    await expect(rig.engine.submit(first)).rejects.toThrow(
      "계산이 맞지 않습니다",
    );
    expect(calls).toBe(1);
    // 같은 본문을 되풀이해도 계산하지 않는다
    for (let i = 0; i < 5; i++)
      await expect(rig.engine.submit(first)).rejects.toMatchObject({
        status: 429,
      });
    expect(calls).toBe(1);
    // 같은 열쇠의 다른 본문은 세 번째까지 계산하고, 그 뒤로는 계산하지 않는다
    await expect(
      rig.engine.submit(await bodyOf([7, 8, 9, 10, 11, 12])),
    ).rejects.toThrow("계산이 맞지 않습니다");
    await expect(
      rig.engine.submit(await bodyOf([13, 14, 15, 16, 17, 18])),
    ).rejects.toThrow("계산이 맞지 않습니다");
    expect(calls).toBe(3);
    await expect(
      rig.engine.submit(await bodyOf([19, 20, 21, 22, 23, 24])),
    ).rejects.toThrow("여러 번 맞지 않아");
    expect(calls).toBe(3);
  });
});

describe("응모 앞단 작업 증명(docs/36 11-31)", () => {
  /** Argon2를 센다(엉터리 응모는 늘 떨어진다) */
  const counting = () => {
    const c = {
      calls: 0,
      check: async () => {
        c.calls++;
        return false;
      },
    };
    return c;
  };
  /** 정해진 공개 열쇠(서명은 맞지 않지만 앞단이 먼저라 서명까지 가지 않는다). 결정적으로 보려고 쓴다 */
  const fixedPub = (i: number, like: Uint8Array) => {
    const pub = new Uint8Array(like);
    new DataView(pub.buffer).setUint32(pub.length - 4, i);
    return pub;
  };
  /** 진짜 응모권 하나를 만들어 공개 열쇠만 바꾼 본문(열쇠를 공짜로 새로 만드는 홍수 흉내) */
  const floodBodies = async (
    count: number,
    gate?: (i: number) => unknown,
  ): Promise<EntryInput[]> => {
    const p = await player();
    const { ticket, registration } = await entryFor(
      p,
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    return Array.from({ length: count }, (_, i) => {
      const pub = fixedPub(i, ticket.pub);
      return {
        ticket: encodeTicket({ ...ticket, pub }),
        ...(registration
          ? { registration: encodeRegistration({ ...registration, pub }) }
          : {}),
        ...(gate ? { gate: gate(i) } : {}),
        ip: `198.51.${i >> 8}.${i & 255}`,
      };
    });
  };
  /**
   * 어떤 답도 맞지 않는 목표값(값 < 0인 해시는 없다). 풀지 않는 시험에만 쓴다.
   * 예전에는 평균 2^20번짜리라 엉터리 답 1,000개 중 하나가 맞을 확률이 0.1%쯤 있었다
   */
  const STRICT = { target: 0, params: TEST_GATE.params };

  it("앞단 답이 없는 응모 100건과 틀린 답 100건(열쇠마다 새로)은 Argon2를 한 번도 돌리지 않고 400으로 버린다", async () => {
    const argon = counting();
    rig = await makeRig({ powChecker: argon, frontGate: STRICT });
    await rig.at(EPOCH + 10);
    for (const body of await floodBodies(100))
      await expect(rig.engine.submit(body)).rejects.toMatchObject({
        status: 400,
        message: GATE_MISSING_MESSAGE,
      });
    for (const body of await floodBodies(100, (i) => i))
      await expect(rig.engine.submit(body)).rejects.toMatchObject({
        status: 400,
        message: "예측 확인 계산이 맞지 않습니다",
      });
    // u32가 아닌 칸도 계산 없이 버린다
    for (const bad of [-1, 1.5, "0", 2 ** 32])
      for (const body of await floodBodies(1, () => bad))
        await expect(rig.engine.submit(body)).rejects.toMatchObject({
          status: 400,
        });
    expect(argon.calls).toBe(0);
    expect(rig.engine.state().entries).toBe(0);
  });

  it("다른 열쇠나 지난 문제 값으로 푼 답은 받지 않는다", async () => {
    const argon = counting();
    const gate = { target: powTargetForTries(64), params: TEST_GATE.params };
    rig = await makeRig({ powChecker: argon, frontGate: gate });
    await rig.at(EPOCH + 10);
    const [a, b] = await floodBodies(2);
    if (!a || !b) throw new Error("본문이 없다");
    const pubA = decodeTicket(a.ticket).pub;
    const pubB = decodeTicket(b.ticket).pub;
    const head = rig.engine.head();
    const oldHead = new Uint8Array(32).fill(9);
    // 목표값이 1/64라 한쪽의 답이 우연히 다른 쪽에도 맞을 수 있다. 그런 n은 건너뛰어
    // "한쪽에는 맞고 다른 쪽에는 틀린 답"을 고른다(운에 따라 결과가 달라지지 않게)
    const answerOnly = async (
      solve: [Uint8Array, Uint8Array],
      not: [Uint8Array, Uint8Array],
    ): Promise<number> => {
      for (let start = 0; ; ) {
        const n = await solveGate(solve[0], solve[1], gate.target, {
          ...gate,
          start,
        });
        if (n === null) throw new Error("앞단을 풀지 못했다");
        if (!(await checkGate(not[0], not[1], n, gate.target, gate.params)))
          return n;
        start = n + 1;
      }
    };
    const forA = await answerOnly([head, pubA], [head, pubB]);
    const forBOld = await answerOnly([oldHead, pubB], [head, pubB]);
    // 열쇠 A의 답을 열쇠 B 응모에, 지난 문제 값의 답을 지금 응모에
    for (const n of [forA, forBOld])
      await expect(rig.engine.submit({ ...b, gate: n })).rejects.toThrow(
        "예측 확인 계산이 맞지 않습니다",
      );
    expect(argon.calls).toBe(0);
    // 제 열쇠·지금 문제 값의 답이면 앞단을 지나 다음 확인(서명, 열쇠를 바꿔 끼워 맞지 않는다)까지 간다
    await expect(rig.engine.submit({ ...a, gate: forA })).rejects.toThrow(
      "예측서 서명이 맞지 않습니다",
    );
    expect(argon.calls).toBe(0);
  });

  it("맞힌 답 하나로는 Argon2를 한 번만 시킨다: 같은 열쇠는 한 번 떨어지면 등록·응모 모두 그 회차 동안 계산하지 않는다", async () => {
    const argon = counting();
    rig = await makeRig({ powChecker: argon, frontGate: TEST_GATE });
    await rig.at(EPOCH + 10);
    const p = await player();
    const bodyOf = async (numbers: number[]): Promise<EntryInput> => {
      const { ticket, registration } = await entryFor(
        p,
        1,
        numbers,
        rig.engine.head(),
      );
      return {
        ticket: encodeTicket(ticket),
        ...(registration
          ? { registration: encodeRegistration(registration) }
          : {}),
        ...(await gateFor(rig, ticket.pub)),
        ip: "203.0.113.7",
      };
    };
    await expect(
      rig.engine.submit(await bodyOf([1, 2, 3, 4, 5, 6])),
    ).rejects.toThrow("계산이 맞지 않습니다");
    expect(argon.calls).toBe(1);
    await expect(
      rig.engine.submit(await bodyOf([7, 8, 9, 10, 11, 12])),
    ).rejects.toMatchObject({ status: 429 });
    await expect(registerOnly(rig, p)).rejects.toMatchObject({ status: 429 });
    expect(argon.calls).toBe(1);
  });

  it("정상 사용자: 상태가 목표값을 알리고, 같은 답으로 등록한 뒤 응모한다", async () => {
    rig = await makeRig({ frontGate: TEST_GATE });
    await rig.at(EPOCH + 10);
    expect(rig.engine.state().gateTarget).toBe(TEST_GATE.target);
    const p = await player();
    const head = rig.engine.head();
    const { gate } = await gateFor(rig, p.signer.publicKey, head);
    await registerOnly(rig, p);
    const { ticket } = await entryFor(p, 1, [1, 2, 3, 4, 5, 6], head);
    await rig.engine.submit({
      ticket: encodeTicket(ticket),
      gate,
      ip: "203.0.113.7",
    });
    expect(rig.engine.state().entries).toBe(1);
  });

  it("유예 시각 전에는 답 없는 옛 화면 요청도 받고, 지나면 새로 고치라고 알린다", async () => {
    rig = await makeRig({
      frontGate: { ...TEST_GATE, optionalUntil: EPOCH + 100 },
    });
    await rig.at(EPOCH + 10);
    const oldScreen = async (p: Player) => {
      const { ticket, registration } = await entryFor(
        p,
        1,
        [1, 2, 3, 4, 5, 6],
        rig.engine.head(),
      );
      return rig.engine.submit({
        ticket: encodeTicket(ticket),
        ...(registration
          ? { registration: encodeRegistration(registration) }
          : {}),
        ip: "203.0.113.7",
      });
    };
    await oldScreen(await player());
    await rig.at(EPOCH + 100);
    await expect(oldScreen(await player())).rejects.toMatchObject({
      status: 400,
      message: GATE_MISSING_MESSAGE,
    });
    expect(rig.engine.state().entries).toBe(1);
  });
});

describe("Argon2 줄이 가득할 때(docs/36 11-30)", () => {
  it("앞단은 먼저 보고, 줄이 가득하면 서명 확인 전에 바로 503을 돌려준다", async () => {
    // Argon2 확인을 붙잡아 실행 칸 2개와 줄 1칸을 채운다
    const held: ((ok: boolean) => void)[] = [];
    rig = await makeRig({
      frontGate: TEST_GATE,
      argonQueue: 1,
      powChecker: {
        check: () => new Promise<boolean>((resolve) => held.push(resolve)),
      },
    });
    await rig.at(EPOCH + 10);
    const full = () =>
      (rig.engine as unknown as { gate: { full(): boolean } }).gate.full();
    const pending = [];
    for (let i = 0; i < 3; i++) {
      const p = await player();
      pending.push(
        enter(rig, p, [1, 2, 3, 4, 5, 6]).then(
          () => null,
          (err: unknown) => err,
        ),
      );
    }
    await until(full);

    // 서명이 맞지 않는 응모(열쇠를 바꿔 끼움)도 서명까지 가지 않고 503
    const p = await player();
    const { ticket, registration } = await entryFor(
      p,
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const other = await player();
    const swapped = { ...ticket, pub: other.signer.publicKey };
    const body = {
      ticket: encodeTicket(swapped),
      ...(registration
        ? {
            registration: encodeRegistration({
              ...registration,
              pub: other.signer.publicKey,
            }),
          }
        : {}),
      ip: "203.0.113.7",
    };
    await expect(
      rig.engine.submit({
        ...body,
        ...(await gateFor(rig, other.signer.publicKey)),
      }),
    ).rejects.toMatchObject({ status: 503 });
    // 앞단 답이 없으면 줄을 보기 전에 앞단에서 떨어진다
    await expect(rig.engine.submit(body)).rejects.toMatchObject({
      status: 400,
      message: GATE_MISSING_MESSAGE,
    });

    // 붙잡은 확인을 풀어 정리한다(앞의 둘이 끝나면 줄의 하나도 확인에 들어간다)
    await releaseAll(held, Promise.all(pending));
    const results = await Promise.all(pending);
    expect(results).toEqual([null, null, null]);
  });
});

describe("예측 몰림 숫자(docs/36 11-43)", () => {
  const rejected = (p: Promise<unknown>) =>
    p.then(
      () => null,
      (e: unknown) => e as EntryError,
    );

  it("IP 앞부분 429(예측·등록 따로)와 마감 뒤 60초 안 늦은 도착을 그 회차에 세고, 닫힐 때 로그 한 줄, 한 시간 뒤 감시 숫자는 0", async () => {
    rig = await makeRig({
      entriesPerPrefixPerRound: 1,
      registrationsPerPrefixPerDay: 1,
    });
    await rig.at(EPOCH + 10);
    await enter(rig, await player(), [1, 2, 3, 4, 5, 6]);
    // 같은 곳에서 두 번째 예측(회차 상한)과 두 번째 등록(하루 상한)
    expect(
      (await rejected(enter(rig, await player(), [1, 2, 3, 4, 5, 6])))?.status,
    ).toBe(429);
    expect((await rejected(registerOnly(rig, await player())))?.status).toBe(
      429,
    );
    // 다른 곳에서 낸 예측은 세지 않는다(정상 접수)
    await enter(rig, await player(), [1, 2, 3, 4, 5, 6], "198.51.100.9");
    expect(rig.engine.state()).toMatchObject({
      round: 1,
      pressure: {
        current: { round: 1, prefixEntry: 1, prefixRegister: 1, busy: 0 },
        previous: { round: 0, prefixEntry: 0 },
      },
      entryPrefixRecent: 2,
      entryBusyRecent: 0,
    });

    // 마감 뒤 늦게 온 1회차 예측서: 10초 뒤는 세고, 60초 뒤는 세지 않는다
    const lateA = await entryFor(
      await player(),
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const lateB = await entryFor(
      await player(),
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const { closesAt } = roundTimes(SCHEDULE, 1);
    await rig.at(closesAt + 10);
    const send = (t: Ticket) =>
      rejected(rig.engine.submit({ ticket: encodeTicket(t), ip: "192.0.2.1" }));
    expect((await send(lateA.ticket))?.status).toBe(409);
    await rig.at(closesAt + 60);
    expect((await send(lateB.ticket))?.status).toBe(409);
    expect(rig.engine.state()).toMatchObject({
      round: 2,
      pressure: {
        current: { round: 2, late: 0, prefixEntry: 0 },
        previous: { round: 1, late: 1, prefixEntry: 1, prefixRegister: 1 },
      },
      entryPrefixRecent: 2,
      entryLateRecent: 1,
    });

    // 회차가 닫힐 때 숫자만 담은 JSON 한 줄
    await rig.at(drawTimeOf(1));
    const line = rig.logs.find((m) => m.startsWith("예측 몰림 "));
    expect(JSON.parse(line?.slice("예측 몰림 ".length) ?? "null")).toEqual({
      round: 1,
      busy: 0,
      queueTimeout: 0,
      maxQueue: 0,
      maxWaitMs: 0,
      prefixEntry: 1,
      prefixRegister: 1,
      late: 1,
      entries: 2,
      void: false,
    });

    // 마감 한 시간 뒤까지는 남고(1분 감시가 놓치지 않게), 그 뒤 저절로 0(알림 풀림)
    await rig.at(closesAt + 3599);
    expect(rig.engine.state().entryPrefixRecent).toBe(2);
    await rig.at(closesAt + 3600);
    expect(rig.engine.state()).toMatchObject({
      entryPrefixRecent: 0,
      entryLateRecent: 0,
      // 바로 앞 회차는 2회차가 되어 1회차 숫자는 상태에서 빠진다
      pressure: { previous: { round: 2 } },
    });
  });

  it("예측서 거절 까닭을 회차별로 세어 닫힐 때 한 줄(몰림 숫자가 세는 거절은 빼고, 마감 뒤 1분이 지난 것만 stale)", async () => {
    rig = await makeRig({ entriesPerPrefixPerRound: 2 });
    await rig.at(EPOCH + 10);
    const alice = await player();
    await enter(rig, alice, [1, 2, 3, 4, 5, 6]);
    // 같은 열쇠로 한 장 더(중복), 형식이 깨진 본문, 등록 없는 새 열쇠
    const again = await rejected(enter(rig, alice, [7, 8, 9, 10, 11, 12]));
    expect(again?.status).toBe(409);
    const broken = await rejected(
      rig.engine.submit({
        ticket: new Uint8Array([1, 2, 3]),
        ip: "198.51.100.1",
      }),
    );
    expect(broken?.status).toBe(400);
    const bob = await player();
    const { ticket } = await entryFor(
      bob,
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const unregistered = await rejected(
      rig.engine.submit({
        ticket: encodeTicket(ticket),
        ip: "198.51.100.2",
      }),
    );
    expect(unregistered?.message).toBe("등록되지 않은 열쇠입니다");
    // IP 앞부분 상한(몰림의 prefixEntry가 센다)은 여기서 세지 않는다
    await enter(rig, await player(), [1, 2, 3, 4, 5, 6]);
    const capped = await rejected(
      enter(rig, await player(), [1, 2, 3, 4, 5, 6]),
    );
    expect(capped?.status).toBe(429);

    // 마감 10초 뒤는 몰림의 late, 70초 뒤(옛 탭)는 stale
    const lateA = await entryFor(
      await player(),
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const lateB = await entryFor(
      await player(),
      1,
      [1, 2, 3, 4, 5, 6],
      rig.engine.head(),
    );
    const send = (t: Ticket, r?: KeyRegistration) =>
      rejected(
        rig.engine.submit({
          ticket: encodeTicket(t),
          ...(r ? { registration: encodeRegistration(r) } : {}),
          ip: "192.0.2.1",
        }),
      );
    const { closesAt } = roundTimes(SCHEDULE, 1);
    await rig.at(closesAt + 10);
    expect((await send(lateA.ticket, lateA.registration))?.status).toBe(409);
    await rig.at(closesAt + 70);
    expect((await send(lateB.ticket, lateB.registration))?.status).toBe(409);

    await rig.at(drawTimeOf(1));
    const line = rig.logs.find((m) => m.startsWith("예측 거절 "));
    // 늦은 둘은 받은 때의 회차(2회차)에 센다. 1회차 줄에는 1회차 동안의 거절만
    expect(JSON.parse(line?.slice("예측 거절 ".length) ?? "null")).toEqual({
      round: 1,
      duplicate: 1,
      format: 1,
      unregistered: 1,
    });
    // 소속 기간이 없으면 발급 줄은 남기지 않는다
    expect(rig.logs.some((m) => m.startsWith("소속 발급 "))).toBe(false);
    await rig.at(drawTimeOf(2));
    const line2 = rig.logs.find((m) => m.startsWith('예측 거절 {"round":2'));
    expect(JSON.parse(line2?.slice("예측 거절 ".length) ?? "null")).toEqual({
      round: 2,
      stale: 1,
    });
  });

  it("Argon2 줄: 가득해 돌려보낸 수, 기다림 상한으로 떨어진 수, 가장 긴 줄, 가장 오래 기다린 시간을 주입한 시계로 잰다", async () => {
    const held: ((ok: boolean) => void)[] = [];
    rig = await makeRig({
      argonQueue: 1,
      powChecker: {
        check: () => new Promise<boolean>((resolve) => held.push(resolve)),
      },
    });
    await rig.at(EPOCH + 10);
    const gate = (rig.engine as unknown as { gate: { queued: number } }).gate;
    const go = async () =>
      rejected(enter(rig, await player(), [1, 2, 3, 4, 5, 6]));
    // 실행 칸 2개(등록 계산에서 붙잡힘)와 줄 1칸을 채운다
    const running = [go(), go(), go()];
    await until(() => held.length === 2 && gate.queued === 1);
    // 줄이 가득할 때 온 예측은 서명 확인 전에 503
    expect((await go())?.status).toBe(503);

    // 1.5초 뒤 실행 칸이 하나 비어 줄의 하나가 들어간다
    rig.clock.advance(1500);
    held.shift()?.(true); // 등록 계산
    await until(() => held.length === 2);
    held.pop()?.(true); // 방금 들어온 그 예측의 계산 → 끝
    await until(() => held.length === 2 && gate.queued === 0);

    // 다시 줄에 하나 세우고 5초를 넘기면 기다림 상한으로 떨어진다
    const timedOut = go();
    await until(() => gate.queued === 1);
    rig.clock.advance(5000);
    expect((await timedOut)?.status).toBe(503);

    expect(rig.engine.state()).toMatchObject({
      pressure: {
        current: {
          round: 1,
          busy: 1,
          queueTimeout: 1,
          maxQueue: 1,
          maxWaitMs: 5000,
        },
      },
      entryBusyRecent: 2,
      entryMaxWaitMsRecent: 5000,
      entryMaxQueueRecent: 1,
    });

    // 붙잡은 확인을 풀어 정리한다
    await releaseAll(held, Promise.all(running));
  });
});
