import { describe, expect, it } from "vitest";

import {
  CHECK_KEY,
  CheckRun,
  checkDeck,
  checkLimitMs,
  judgeCheck,
  loadCheck,
  mastered,
  passedIds,
  recordCheck,
} from "./alg-check";

/** localStorage 흉내(이 모듈이 쓰는 두 메서드만) */
function memoryStorage(init: Record<string, string> = {}) {
  const data = new Map(Object.entries(init));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    raw: (k: string) => data.get(k),
  };
}

const ADJ = ["pll-t", "pll-jb", "pll-f", "pll-ja", "pll-ra", "pll-rb"];

describe("다 익혔는지 확인: 판정", () => {
  it("기준 시간은 내 공식 익숙함 기준과 같다(PLL 6초, OLL 5초)", () => {
    expect(checkLimitMs("pll")).toBe(6000);
    expect(checkLimitMs("oll")).toBe(5000);
  });

  it("기준 시간 안이면 통과, 넘기면 느림, 공식을 펼쳤으면 시간과 상관없이 실패", () => {
    expect(judgeCheck("pll", { ms: 6000, peeked: false })).toBe("pass");
    expect(judgeCheck("pll", { ms: 6001, peeked: false })).toBe("slow");
    expect(judgeCheck("oll", { ms: 5001, peeked: false })).toBe("slow");
    expect(judgeCheck("pll", { ms: 1200, peeked: true })).toBe("peeked");
  });
});

describe("다 익혔는지 확인: 섞는 차례", () => {
  it("범위의 경우가 한 번씩 모두 나온다", () => {
    for (let seed = 1; seed <= 50; seed++) {
      const deck = checkDeck(ADJ, seed);
      expect([...deck].sort()).toEqual([...ADJ].sort());
    }
  });

  it("같은 씨앗이면 같은 차례, 씨앗이 다르면 차례가 달라진다", () => {
    expect(checkDeck(ADJ, 7)).toEqual(checkDeck(ADJ, 7));
    const orders = new Set(
      Array.from({ length: 20 }, (_, i) => checkDeck(ADJ, i + 1).join()),
    );
    expect(orders.size).toBeGreaterThan(10);
  });

  it("다시 하기 판의 첫 경우는 앞 판의 마지막 경우와 다르다(고를 것이 둘 이상이면)", () => {
    for (let seed = 1; seed <= 200; seed++)
      expect(checkDeck(["pll-t", "pll-jb"], seed, "pll-t")[0]).toBe("pll-jb");
    expect(checkDeck(["pll-t"], 3, "pll-t")).toEqual(["pll-t"]);
  });
});

describe("다 익혔는지 확인: 한 판", () => {
  it("틀린 경우만 다시 하는 판을 주고, 다 통과하면 다시 할 것이 없다", () => {
    const run = new CheckRun("pll", ["pll-t", "pll-jb", "pll-f"]);
    expect(run.solved(3200, false)?.outcome).toBe("pass");
    expect(run.next()).toBe(true);
    expect(run.solved(9100, false)?.outcome).toBe("slow");
    expect(run.next()).toBe(true);
    expect(run.gaveUp()?.outcome).toBe("peeked");
    expect(run.next()).toBe(false);
    expect(run.over).toBe(true);
    expect(run.failed).toEqual(["pll-jb", "pll-f"]);
    const again = run.retry(5) as CheckRun;
    expect([...again.deck].sort()).toEqual(["pll-f", "pll-jb"]);
    // 앞 판 마지막(pll-f)이 다시 하기 첫 경우로 이어 나오지 않는다
    expect(again.deck[0]).toBe("pll-jb");
    again.solved(2000, false);
    again.next();
    again.solved(2500, false);
    again.next();
    expect(again.retry(6)).toBeNull();
  });

  it("결과를 내기 전에는 다음 경우로 넘어가지 않는다", () => {
    const run = new CheckRun("oll", ["oll-21", "oll-22"]);
    expect(run.next()).toBe(false);
    expect(run.current).toBe("oll-21");
  });
});

describe("다 익혔는지 확인: 기록(cube.algcheck.v1)", () => {
  it("경우마다 마지막 결과를 남기고, 모든 경우가 통과면 다 익힘", () => {
    const st = memoryStorage();
    for (const id of ADJ)
      recordCheck({ caseId: id, outcome: "pass", ms: 3000 }, 100, st);
    expect(mastered(loadCheck(st), ADJ)).toBe(true);
    // 다음 확인에서 하나가 느리면 다 익힘이 풀린다
    recordCheck({ caseId: "pll-f", outcome: "slow", ms: 8000 }, 200, st);
    const book = loadCheck(st);
    expect(mastered(book, ADJ)).toBe(false);
    expect(passedIds(book, ADJ)).toHaveLength(5);
    expect(book["pll-f"]).toEqual({ ok: false, at: 200 });
    expect(book["pll-t"]).toEqual({ ok: true, at: 100, ms: 3000 });
  });

  it("빈 범위는 다 익힘이 아니다", () => {
    expect(mastered({}, [])).toBe(false);
  });

  it("깨진 값·모양이 틀린 칸은 버리고 읽는다", () => {
    expect(loadCheck(memoryStorage({ [CHECK_KEY]: "{" }))).toEqual({});
    const st = memoryStorage({
      [CHECK_KEY]: JSON.stringify({
        "pll-t": { ok: true, at: 5, ms: 2100.4 },
        "pll-jb": { ok: "yes", at: 5 },
        "pll-f": { ok: false, at: -1 },
        "pll-ja": [1, 2],
        "pll-ra": { ok: false, at: 9, ms: "fast" },
      }),
    });
    expect(loadCheck(st)).toEqual({
      "pll-t": { ok: true, at: 5, ms: 2100 },
      "pll-ra": { ok: false, at: 9 },
    });
  });

  it("다른 경우의 기록은 그대로 두고 그 경우만 바꾼다", () => {
    const st = memoryStorage({
      [CHECK_KEY]: JSON.stringify({ "oll-21": { ok: true, at: 1, ms: 900 } }),
    });
    recordCheck({ caseId: "pll-t", outcome: "peeked", ms: null }, 2, st);
    expect(JSON.parse(st.raw(CHECK_KEY) as string)).toEqual({
      "oll-21": { ok: true, at: 1, ms: 900 },
      "pll-t": { ok: false, at: 2 },
    });
  });

  it("저장소가 없거나 막혀도 멈추지 않는다", () => {
    expect(loadCheck(null)).toEqual({});
    const blocked = {
      getItem: () => {
        throw new Error("막힘");
      },
      setItem: () => {
        throw new Error("막힘");
      },
    };
    expect(loadCheck(blocked)).toEqual({});
    expect(() =>
      recordCheck({ caseId: "pll-t", outcome: "pass", ms: 1 }, 1, blocked),
    ).not.toThrow();
  });
});
