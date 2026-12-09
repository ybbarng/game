import { ASTEROID, BOARD_SIZE, boardOfSky } from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { hitChance, landingOdds, landingRate } from "./odds";

describe("칸 밟힘 확률", () => {
  const board = boardOfSky("seasons");
  const odds = landingOdds(board);

  it("칸 32개이고 합이 1이다", () => {
    expect(odds).toHaveLength(BOARD_SIZE);
    expect(odds.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
    for (const p of odds) expect(p).toBeGreaterThan(0);
  });

  it("소행성대는 평균보다 많이 밟힌다(공문 11·세 번째 같은 눈으로 오는 길이 더 있다)", () => {
    expect(odds[ASTEROID]).toBeGreaterThan(1 / BOARD_SIZE);
  });

  it("한 차례에 멈추는 칸은 하나보다 많다(같은 눈·혜성·공문 이동)", () => {
    const total = landingRate(board).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThan(1);
    expect(total).toBeLessThan(2);
  });

  it("같은 판이면 같은 표를 한 번만 계산한다", () => {
    expect(landingRate(board)).toBe(landingRate(board));
  });
});

describe("규칙을 뺀 셈(배우기의 「그 규칙만 모르는 풀이」)", () => {
  const board = boardOfSky("seasons");
  const base = landingRate(board);

  it("선택을 비워 두면 엔진 규칙 그대로의 표와 같다", () => {
    expect(landingRate(board, {})).toEqual(base);
  });

  it("우주선을 옮기는 공문 넷과 세 번째 더블을 모두 빼면 모든 칸이 똑같이 밟힌다", () => {
    const flat = landingRate(board, {
      ignoreCards: [11, 13, 14, 15],
      tripleJail: false,
    });
    const first = flat[0] as number;
    for (const r of flat) expect(r).toBeCloseTo(first, 12);
    // 혜성 굴림이 있어 한 차례에 멈추는 칸은 여전히 하나보다 많다
    expect(first * BOARD_SIZE).toBeGreaterThan(1);
  });

  it("「궤도 이탈」과 세 번째 더블을 빼면 소행성대가 더 밟히지 않는다", () => {
    const without = landingRate(board, {
      ignoreCards: [11],
      tripleJail: false,
    });
    expect(base[ASTEROID]).toBeGreaterThan(0.05);
    expect(without[ASTEROID]).toBeLessThan(0.04);
  });
});

describe("이번 차례에 한 칸에 한 번이라도 멈출 확률", () => {
  const board = boardOfSky("seasons");

  it("2칸 앞은 첫 굴림 1과 1, 그리고 더블·혜성으로 판을 한 바퀴 돌아 다시 닿는 드문 길뿐이다", () => {
    const chance = hitChance(board, 9, 11);
    expect(chance).toBeGreaterThan(1 / 36);
    expect(chance - 1 / 36).toBeLessThan(1e-4);
  });

  it("12칸 앞(9 → 21)은 6과 6, 또는 더블 뒤 한 번 더 굴려 닿는 길을 모두 더한다", () => {
    // 길에 공문 칸·혜성이 닿지 않는 자리: 첫 굴림 더블(1~5)로 11·13·15·17·19에 서고, 거기서 남은 칸을 굴린다
    const ways = (sum: number) => 6 - Math.abs(sum - 7);
    let hand = 1 / 36;
    for (let d = 1; d <= 5; d++) {
      const rest = 12 - 2 * d;
      hand += (1 / 36) * (ways(rest) / 36);
      // 둘째 굴림도 더블이면 셋째 굴림까지(셋째 더블은 소행성대라 닿지 못한다)
      for (let e = 1; 2 * e < rest; e++) {
        const last = rest - 2 * e;
        if (last < 2) continue;
        const notDouble = ways(last) - (last % 2 === 0 ? 1 : 0);
        hand += (1 / 36) * (1 / 36) * (notDouble / 36);
      }
    }
    expect(hitChance(board, 9, 21)).toBeCloseTo(hand, 12);
    expect(hitChance(board, 9, 21, { allowAgain: false })).toBeCloseTo(
      1 / 36,
      12,
    );
  });
});
