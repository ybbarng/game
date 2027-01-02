// @vitest-environment node
import { ManualClock } from "@game/fair-play";
import { describe, expect, it } from "vitest";

import {
  type Arrival,
  ArrivalBook,
  arrivalsByState,
  type Moment,
  spentOf,
  TURN_SLACK_MS,
  WINDOW_SLACK_MS,
  type WitnessInput,
  witnessTimes,
} from "./time-witness";

const at = (ms: number, segment = 0, hidden = false, since = ms): Arrival => ({
  at: ms,
  segment,
  hidden,
  since,
});

/**
 * 두 사람이 번갈아 두는 판: 수마다 [자리, 방장이 적은 쓴 시간, 내 기기에 다음 화면이 닿은 때].
 * 상태 0의 화면은 0에 닿았다
 */
function alternating(
  moves: [seat: number, spent: number, arrived: number][],
): WitnessInput {
  const turns: WitnessInput["turns"][number][] = [];
  const arrivalOf = new Map<number, Arrival>([[0, at(0)]]);
  for (const [i, [seat, , arrived]] of moves.entries()) {
    turns.push({ seat, left: 180_000 });
    arrivalOf.set(i + 1, at(arrived));
  }
  turns.push(null);
  return {
    turns,
    windows: [],
    entries: moves.map(([seat, spent]) => ({
      seat,
      spent,
      keeps: false,
      window: null,
    })),
    arrivalOf,
    botSeats: new Set(),
  };
}

/** 씨앗을 정한 난수(mulberry32, 0 이상 1 미만) */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * 휴대폰 손님과 둔 판: 0번이 방장, 1번이 손님, 번갈아 `moves`수. 화면마다 내려받기 지연이 0.05~0.8초에서 따로 흔들리고
 * 3%는 2초 더 늦는다(가장 나쁘게: 앞뒤 화면의 지연이 서로 상관없다). 수마다 실제로 1~10초를 쓴다.
 * `steal`이면 방장이 수마다 그만큼 가져간다: 자기 수는 줄여 적고 손님 수는 부풀려 적는다(`side`로 한쪽만).
 * `stalls`의 상태 화면은 끊김 없이 10초 더 늦게 닿는다(지하철·엘리베이터)
 */
function phoneGame(
  seed: number,
  moves: number,
  steal = 0,
  side: "both" | "guest" | "host" = "both",
  stalls: readonly number[] = [],
): WitnessInput {
  const r = seeded(seed);
  const delay = () => (r() < 0.03 ? 2_000 : 0) + 50 + r() * 750;
  const arrivalOf = new Map<number, Arrival>([[0, at(delay())]]);
  const turns: WitnessInput["turns"][number][] = [];
  const entries: WitnessInput["entries"][number][] = [];
  let t = 0;
  for (let i = 0; i < moves; i++) {
    const seat = i % 2;
    const spent = 1_000 + r() * 9_000;
    t += spent;
    arrivalOf.set(
      i + 1,
      at(t + delay() + (stalls.includes(i + 1) ? 10_000 : 0)),
    );
    turns.push({ seat, left: 600_000 });
    const cheat =
      seat === 1
        ? side === "host"
          ? 0
          : steal
        : side === "guest"
          ? 0
          : -steal;
    entries.push({
      seat,
      spent: Math.round(spent + cheat),
      keeps: false,
      window: null,
    });
  }
  turns.push(null);
  return { turns, windows: [], entries, arrivalOf, botSeats: new Set() };
}

describe("손님 시계 확인(witnessTimes)", () => {
  describe("흔들리는 휴대폰 망에서 긴 판(200수)", () => {
    const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1);

    it("정직한 방장은 씨앗 50개 모두 통과한다(어긋남은 부호 있는 채로 더해 서로 상쇄된다)", () => {
      for (const seed of SEEDS)
        expect(witnessTimes(phoneGame(seed, 200)), `씨앗 ${seed}`).toBeNull();
    });

    it("방장이 수마다 0.5초씩 가져가면(자기 수 줄이기·손님 수 부풀리기) 씨앗 50개 모두 잡힌다", () => {
      for (const seed of SEEDS)
        expect(witnessTimes(phoneGame(seed, 200, 500)), `씨앗 ${seed}`).toMatch(
          /번 자리 시간을 내 기기에서 잰 것보다/,
        );
    });

    it("한쪽만 가져가도 잡힌다(손님 수만 부풀리기, 자기 수만 줄이기)", () => {
      for (const seed of SEEDS) {
        expect(witnessTimes(phoneGame(seed, 200, 500, "guest"))).toMatch(
          /1번 자리 시간을 .*많이 적었어요/,
        );
        expect(witnessTimes(phoneGame(seed, 200, 500, "host"))).toMatch(
          /0번 자리 시간을 .*적게 적었어요/,
        );
      }
    });

    /** 끊김 없이 10초 멈춘 화면(그 상태 번호): 판 맨 앞, 이어진 두 화면, 판 가운데 두 번 */
    const STALLS: readonly number[][] = [[1], [1, 2], [3, 120], [50, 51]];

    it("끊김 없는 10초 멈춤이 한두 번 끼어도 정직한 방장은 통과한다(차례 하나 기준도, √ 합 기준도)", () => {
      for (const stalls of STALLS)
        for (const seed of SEEDS)
          expect(
            witnessTimes(phoneGame(seed, 200, 0, "both", stalls)),
            `씨앗 ${seed}, 멈춤 ${stalls}`,
          ).toBeNull();
    });

    it("멈춤이 끼어도 수마다 0.5초씩 가져가면 잡힌다", () => {
      for (const stalls of STALLS)
        for (const seed of SEEDS)
          expect(
            witnessTimes(phoneGame(seed, 200, 500, "guest", stalls)),
            `씨앗 ${seed}, 멈춤 ${stalls}`,
          ).toMatch(/1번 자리 시간을 .*많이 적었어요/);
    });
  });

  it("방장이 적은 시간이 닿은 사이와 같으면 통과한다", () => {
    expect(
      witnessTimes(
        alternating([
          [0, 5_000, 5_000],
          [1, 7_000, 12_000],
          [0, 1_000, 13_000],
        ]),
      ),
    ).toBeNull();
  });

  it("내려받기 지연이 흔들리는 만큼은 허용한다", () => {
    // 두 번째 화면이 1초 늦게 닿았다: 앞 차례는 길게, 뒤 차례는 짧게 잰다.
    expect(
      witnessTimes(
        alternating([
          [0, 5_000, 6_000],
          [1, 7_000, 12_000],
        ]),
      ),
    ).toBeNull();
  });

  it("방장이 손님 시간을 부풀려 적으면(일찍 낸 시간패) 실패한다", () => {
    const problem = witnessTimes(
      alternating([
        [0, 5_000, 5_000],
        // 손님은 10초를 썼는데 방장이 남은 시간 전부(시간패)를 적었다
        [1, 180_001, 15_000],
      ]),
    );
    expect(problem).toMatch(/기록 2번째: 1번 자리 시간을.*많이 적었어요/);
  });

  it("방장이 자기 시간을 적게 적으면 실패한다", () => {
    const problem = witnessTimes(
      alternating([
        [0, 1_000, 60_000],
        [1, 5_000, 65_000],
      ]),
    );
    expect(problem).toMatch(/기록 1번째: 0번 자리 시간을.*적게 적었어요/);
  });

  it("차례마다 조금씩 훔쳐도 쌓여서 허용 폭을 넘으면 실패한다", () => {
    const moves: [number, number, number][] = [];
    let t = 0;
    for (let i = 0; i < 40; i++) {
      const seat = i % 2;
      t += 10_000;
      // 방장(0번)은 수마다 1초씩 적게 적는다
      moves.push([seat, seat === 0 ? 9_000 : 10_000, t]);
    }
    expect(witnessTimes(alternating(moves))).toMatch(/0번 자리.*적게 적었어요/);
  });

  it("끊기거나 가려진 사이에 걸친 차례는 재지 않는다", () => {
    const input = alternating([
      [0, 5_000, 5_000],
      [1, 180_001, 15_000],
    ]);
    const broken = new Map(input.arrivalOf);
    broken.set(2, at(15_000, 1));
    expect(witnessTimes({ ...input, arrivalOf: broken })).toBeNull();
    const hidden = new Map(input.arrivalOf);
    hidden.set(1, at(5_000, 0, true));
    expect(witnessTimes({ ...input, arrivalOf: hidden })).toBeNull();
  });

  describe("차례를 시작한 화면이 늦게 닿았으면 시작했을 수 있는 때 안에서 견준다", () => {
    // 1번 차례는 5초와 25초 사이에 시작했고, 30초에 뒀다.
    const late = (spent: number) =>
      witnessTimes({
        ...alternating([
          [0, 5_000, 5_000],
          [1, spent, 30_000],
        ]),
        arrivalOf: new Map([
          [0, at(0)],
          [1, at(25_000, 1, false, 5_000)],
          [2, at(30_000, 1)],
        ]),
      });

    it("그 사이에 시작한 시간이면 통과한다", () => {
      expect(late(5_000)).toBeNull();
      expect(late(25_000)).toBeNull();
    });

    it("그보다 허용 폭 넘게 길면 실패한다", () => {
      expect(late(25_000 + TURN_SLACK_MS)).toBeNull();
      expect(late(25_001 + TURN_SLACK_MS)).toMatch(
        /기록 2번째: 1번 자리 시간을 .*15.0초 많이 적었어요/,
      );
    });

    it.each([
      [0, null],
      [3_000, expect.stringMatching(/1번 자리 시간을 .*많이 적었어요/)],
    ])(
      "차례마다 %ims씩 더 적은 것이 쌓이면 허용 폭과 견준다",
      (more, problem) => {
        // 1번 차례는 모두 화면이 닿기 1초 전에 시작했다.
        const input = alternating(
          Array.from({ length: 40 }, (_, i) => [
            i % 2,
            i % 2 ? 11_000 + more : 9_000,
            (i + 1) * 10_000,
          ]),
        );
        const arrivalOf = new Map(
          [...input.arrivalOf].map(([i, a]) => [
            i,
            at(a.at, Math.ceil(i / 2), false, i % 2 ? a.at - 1_000 : a.at),
          ]),
        );
        expect(witnessTimes({ ...input, arrivalOf })).toEqual(problem);
      },
    );
  });

  it("컴퓨터 자리는 적게 적은 것을 보지 않는다(생각이 길어도 지지 않게 줄여 적는다)", () => {
    const input = alternating([
      [0, 5_000, 5_000],
      [1, 1_000, 60_000],
    ]);
    expect(witnessTimes({ ...input, botSeats: new Set([1]) })).toBeNull();
    expect(witnessTimes(input)).not.toBeNull();
  });

  it("차례를 끝내지 않는 행동 뒤에는 차례 처음부터 잰다", () => {
    // 0번이 무승부 제안(쓴 시간 없음, 이어 잼) 뒤 수를 둔다: 쓴 시간은 차례 처음부터다.
    const input: WitnessInput = {
      turns: [
        { seat: 0, left: 1 },
        { seat: 0, left: 1 },
        { seat: 1, left: 1 },
      ],
      windows: [],
      entries: [
        { seat: 0, spent: null, keeps: true, window: null },
        { seat: 0, spent: 20_000, keeps: false, window: null },
      ],
      arrivalOf: new Map([
        [0, at(0)],
        [1, at(16_000)],
        [2, at(20_000)],
      ]),
      botSeats: new Set(),
    };
    expect(witnessTimes(input)).toBeNull();
    expect(
      witnessTimes({
        ...input,
        entries: input.entries.map((e) => ({ ...e, keeps: false })),
      }),
    ).not.toBeNull();
  });

  describe("시간 창(시간 상한)", () => {
    const cap = 18 * 60_000;
    const window = (closedAt: number, openedHidden = false): WitnessInput => ({
      turns: [],
      windows: [
        new Map([["timeUp", cap]]),
        new Map([["timeUp", cap]]),
        new Map(),
      ],
      entries: [
        { seat: 1, spent: null, keeps: false, window: null },
        { seat: 0, spent: null, keeps: false, window: "timeUp" },
      ],
      arrivalOf: new Map([
        [0, at(0, 0, openedHidden)],
        [1, at(1_000)],
        [2, at(closedAt, 7)],
      ]),
      botSeats: new Set(),
    });

    it("창 길이만큼 지난 뒤에 닫혔으면 통과한다(끊김은 상관없다)", () => {
      expect(witnessTimes(window(cap))).toBeNull();
      expect(witnessTimes(window(cap - WINDOW_SLACK_MS + 1))).toBeNull();
    });

    it("일찍 닫혔으면 실패한다", () => {
      expect(witnessTimes(window(cap - 60_000))).toMatch(
        /기록 2번째: 시간 창이 내 기기에서 60.0초 일찍 닫혔어요/,
      );
    });

    it("창이 열린 화면을 가려진 채 받았으면 재지 않는다", () => {
      expect(witnessTimes(window(60_000, true))).toBeNull();
    });

    it("창이 열린 화면이 늦게 닿았으면 열렸을 수 있는 가장 이른 때부터 잰다", () => {
      const input = window(cap);
      const opened = (since: number) =>
        witnessTimes({
          ...input,
          arrivalOf: new Map([
            [0, at(40_000, 0, false, since)],
            [2, at(cap, 7)],
          ]),
        });
      expect(opened(0)).toBeNull();
      expect(opened(30_000)).toMatch(/30.0초 일찍 닫혔어요/);
    });

    it("열리지 않은 창으로 넣었으면 실패한다", () => {
      const input = window(cap);
      expect(
        witnessTimes({ ...input, windows: [new Map(), new Map(), new Map()] }),
      ).toMatch(/열리지 않은 시간 창/);
    });
  });
});

describe("닿은 시각 적기", () => {
  it("끊김·가려짐마다 구간을 나누고, 같은 화면이 이어지면 처음 닿은 때를 쓴다", () => {
    const clock = new ManualClock();
    const book = new ArrivalBook(clock);
    book.record(0);
    clock.advance(1_000);
    book.record(1);
    book.breakSegment();
    clock.advance(1_000);
    book.record(2);
    book.setHidden(true);
    book.record(3);
    expect(book.arrivals).toEqual([
      at(0, 0),
      at(1_000, 0),
      at(2_000, 1),
      at(2_000, 2, true),
    ]);
    const map = arrivalsByState(["a", "b", "b", "c"], book.arrivals, [
      "a",
      "x",
      "b",
      "c",
    ]);
    expect([...map]).toEqual([
      [0, at(0, 0)],
      [2, at(1_000, 0)],
      [3, at(2_000, 2, true)],
    ]);
  });

  it("다시 이어진 뒤 처음 받은 화면은 앞 화면이 닿은 때부터의 상태로 적는다", () => {
    const clock = new ManualClock();
    const book = new ArrivalBook(clock);
    clock.advance(1_000);
    book.record(0);
    book.breakSegment();
    clock.advance(20_000);
    book.record(1, true);
    expect(book.arrivals).toEqual([at(1_000, 0), at(21_000, 1, false, 1_000)]);
  });

  it("모아 두었다가 나중에 처리하는 화면도 닿은 때 바로 적은 것과 같다", () => {
    const clock = new ManualClock();
    const atOnce = new ArrivalBook(clock);
    const later = new ArrivalBook(clock);
    const moments: Moment[] = [];
    // 화면이 닿을 때마다 가려져 있었나
    for (const hidden of [false, true, false, false]) {
      clock.advance(1_000);
      for (const book of [atOnce, later]) book.setHidden(hidden);
      atOnce.record(moments.length);
      moments.push(later.moment());
    }
    for (const [i, moment] of moments.entries()) later.record(i, false, moment);
    expect(later.arrivals).toEqual([
      at(1_000, 0),
      at(2_000, 1, true),
      at(3_000, 2),
      at(4_000, 2),
    ]);
    expect(later.arrivals).toEqual(atOnce.arrivals);
  });

  it("모아 둔 화면 뒤에 잠깐이라도 가려졌으면 다음 화면부터 구간을 나눈다", () => {
    const book = new ArrivalBook(new ManualClock());
    const first = book.moment();
    book.setHidden(true);
    book.setHidden(false);
    book.record(0, false, first);
    book.record(1);
    expect(book.arrivals).toEqual([at(0, 0), at(0, 1)]);
  });

  it("앞 화면이 없거나 가려진 채 닿았으면 언제부터의 상태인지 모른다고 적는다", () => {
    const clock = new ManualClock();
    const book = new ArrivalBook(clock);
    book.record(0, true);
    book.setHidden(true);
    book.record(1);
    book.setHidden(false);
    book.record(2, true);
    expect(book.arrivals.map((a) => a?.since)).toEqual([
      Number.NEGATIVE_INFINITY,
      0,
      Number.NEGATIVE_INFINITY,
    ]);
  });

  it("새로고침한 기기는 같은 화면을 다시 받아도 처음 닿은 때부터의 상태로 잇는다", () => {
    const clock = new ManualClock();
    let book = new ArrivalBook(clock);
    clock.advance(1_000);
    book.record(0);
    // 끊겼다 이어져 같은 화면을 또 받고, 두 번 새로고침한다
    clock.advance(1_000);
    book.record(0, true);
    for (let i = 0; i < 2; i++) {
      const since = book.lastSince as number;
      book = new ArrivalBook(clock);
      book.resume(since);
      clock.advance(1_000);
      book.record(0, true);
    }
    expect(book.arrivals).toEqual([at(4_000, 0, false, 1_000)]);
  });

  it("끊긴 사이 기기 시계를 1분 뒤로 맞췄으면 다시 받은 때부터의 상태로 적는다", () => {
    const clock = new ManualClock();
    const book = new ArrivalBook(clock);
    clock.advance(100_000);
    book.record(0);
    clock.advance(-55_000);
    book.record(1, true);
    expect(book.arrivals[1]).toEqual(at(45_000));
  });

  it("새로고침하는 사이 기기 시계를 1분 뒤로 맞춰도 다시 받은 때부터의 상태로 적는다", () => {
    const clock = new ManualClock();
    const book = new ArrivalBook(clock);
    book.resume(100_000);
    clock.advance(45_000);
    book.record(0, true);
    expect(book.arrivals[0]).toEqual(at(45_000));
  });

  it("가려진 채 받은 화면은 언제부터의 상태인지 남기지 않는다", () => {
    const book = new ArrivalBook(new ManualClock());
    expect(book.lastSince).toBeNull();
    book.record(0, true);
    expect(book.lastSince).toBeNull();
    book.record(1);
    expect(book.lastSince).toBe(0);
    book.setHidden(true);
    book.record(2);
    expect(book.lastSince).toBeNull();
  });

  it("돌아온 방장이 다시 보낸 화면은 다시 닿은 때를 적고, 그때 또 오면 그대로 둔다", () => {
    const clock = new ManualClock();
    const book = new ArrivalBook(clock);
    for (const i of [0, 1, 2]) {
      book.record(i);
      clock.advance(1_000);
    }
    book.forget(1);
    book.record(0);
    clock.advance(5_000);
    book.record(1);
    clock.advance(5_000);
    book.record(1);
    expect(book.arrivals).toEqual([at(0), at(8_000), null]);
  });

  it("돌아온 방장이 다시 보내지 않은 화면은 건너뛰고 맞춘다", () => {
    const map = arrivalsByState(
      ["a", "b", "c", "d"],
      [at(0), null, null, at(9_000)],
      ["a", "x", "d"],
    );
    expect([...map]).toEqual([
      [0, at(0)],
      [2, at(9_000)],
    ]);
  });

  it("쓴 시간은 행동의 `spent`에서 읽는다", () => {
    expect(spentOf({ type: "place", spent: 1_200 })).toBe(1_200);
    expect(spentOf({ type: "resign" })).toBeNull();
    expect(spentOf({ type: "place", spent: "1" })).toBeNull();
    expect(TURN_SLACK_MS).toBeGreaterThan(0);
  });
});
