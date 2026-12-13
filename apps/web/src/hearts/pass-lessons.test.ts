// 하트 초급 1 「무엇을 넘길까」(docs/60-curriculum-hearts.md 2-2절, 정석 채점 2026-12-13 HQ 정함).
// 장면은 bench(pass-select.strength.ts)가 고수 컴퓨터로 고른 기록(pass-bench.json)에서 온다. 이 시험은 기록이 지금 소스에
// 맞는지, 기록의 장면이 정석으로 닫히고 고수가 넘긴 3장이 정석 술어를 지나는지, 이름 붙은 틀린 생각이 걸리는지 본다.
// 미션은 보기가 없어 보기 겉모습 지름길은 해당하지 않는다.
import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import RECORD from "./pass-bench.json";
import {
  bookPass,
  cellConcept,
  isBookPass,
  PASS_WRONG,
  passCell,
  passClosed,
} from "./pass-book";
import { passSourceCount, passSourceHash } from "./pass-hash-suite";
import {
  names,
  PASS_EXPLAIN,
  PASS_MISSIONS,
  PASS_PICKS,
  passReason,
  passScene,
} from "./pass-lessons";
import { separates } from "./pass-select-suite";
import { HEARTS_LESSONS } from "./tutorial";

describe("bench 기록", () => {
  it("기록은 지금 소스 지문으로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(passSourceCount()).toBe(20);
    expect(RECORD.source).toBe(passSourceHash());
  });

  it("정석이 닫는 네 칸을 하나씩 골랐다", () => {
    expect(PASS_PICKS.map((p) => p.cell)).toEqual([
      "queenVoid",
      "queen",
      "void",
      "plain",
    ]);
  });
});

describe("정석 술어", () => {
  it.each(PASS_PICKS.map((p) => [p.cell, p] as const))(
    "%s: 정석으로 닫히는 패이고, 칸이 맞고, 고수가 넘긴 3장이 정석 답이다",
    (cell, p) => {
      const scene = passScene(p);
      expect(passClosed(scene)).toBe(true);
      expect(passCell(scene)).toBe(cell);
      expect(isBookPass(scene, p.passed as Card[])).toBe(true);
    },
  );

  const base: Card[] = ["C2", "C3", "C4", "D2", "D3", "D4", "H2", "H3"];

  it("손으로 만든 패: 스페이드 Q보다 낮은 스페이드가 3장이면 닫히고 4장이면 닫히지 않는다", () => {
    const three = [...base, "S2", "S3", "S4", "SQ", "SK"] as Card[];
    expect(passClosed({ hand: three, direction: "left" })).toBe(false); // 높은 카드가 둘
    const closed = [
      ...base.slice(1),
      "S2",
      "S3",
      "S4",
      "SQ",
      "SK",
      "DA",
    ] as Card[];
    expect(passClosed({ hand: closed, direction: "left" })).toBe(true);
    expect(bookPass({ hand: closed, direction: "left" }).sort()).toEqual([
      "DA",
      "SK",
      "SQ",
    ]);
    const four = [
      ...base.slice(2),
      "S2",
      "S3",
      "S4",
      "S5",
      "SQ",
      "SK",
      "DA",
    ] as Card[];
    expect(passClosed({ hand: four, direction: "left" })).toBe(false);
    // 스페이드 Q 없이 A만 있으면 「낮은 스페이드가 적으면」이 열려 있어 닫히지 않는다
    const aceOnly = [
      ...base.slice(1),
      "S2",
      "S3",
      "S4",
      "SA",
      "DK",
      "DQ",
    ] as Card[];
    expect(passClosed({ hand: aceOnly, direction: "left" })).toBe(false);
    // 10·J가 있으면 「높은 카드」에 드는지 정석이 정하지 않아 닫히지 않는다
    const jack = [
      ...base.slice(1),
      "S2",
      "S3",
      "SJ",
      "HA",
      "DK",
      "DQ",
    ] as Card[];
    expect(passClosed({ hand: jack, direction: "left" })).toBe(false);
  });
});

describe("이름 붙은 틀린 생각", () => {
  it.each(
    PASS_PICKS.flatMap((p) =>
      Object.keys(PASS_WRONG).map((name) => [p.cell, name, p] as const),
    ),
  )("%s: 「%s」", (cell, name, p) => {
    const scene = passScene(p);
    const w = PASS_WRONG[name];
    if (!w) throw new Error(name);
    const right = isBookPass(scene, w.solve(scene));
    // 그 칸이 쓰는 정석 줄을 모르는 생각과 초보 실수는 틀리고, 다른 줄을 모르는 생각은 맞힌다
    expect(right).toBe(w.concept !== null && w.concept !== cellConcept(cell));
  });

  it("고르기 도구의 판정과 같다", () => {
    for (const p of PASS_PICKS)
      expect(separates(passScene(p), p.cell)).toBe(true);
  });
});

describe("단원 글", () => {
  it("넘기기 단원 끝에 설명과 미션 넷이 있다", () => {
    const steps = HEARTS_LESSONS.find((l) => l.id === "pass")?.steps ?? [];
    expect(steps.slice(-5)).toEqual([PASS_EXPLAIN, ...PASS_MISSIONS]);
  });

  it("미션 정답은 정석 답, 실수는 그 칸의 정석 줄을 모르는 생각, 성공 글은 정석과 고수가 넘긴 카드를 말한다", () => {
    PASS_MISSIONS.forEach((m, i) => {
      const p = PASS_PICKS[i];
      if (m.kind !== "mission" || !p) throw new Error("미션이 아니다");
      const scene = passScene(p);
      expect(m.solution).toEqual([{ type: "pass", cards: bookPass(scene) }]);
      expect(m.success).toContain("정석대로");
      expect(m.success).toContain(
        `고수 컴퓨터도 같은 ${names(p.passed as Card[])}`,
      );
      expect(m.success).toContain(passReason(p.cell, scene));
    });
  });

  it("까닭 글: 스페이드 Q 칸은 낮은 스페이드 장수, 무늬가 비는 칸은 그 무늬를 말한다", () => {
    const [queenVoid, queen, voided, plain] = PASS_PICKS.map((p) =>
      passReason(p.cell, passScene(p)),
    );
    expect(queenVoid).toBe(
      "스페이드 Q보다 낮은 스페이드가 3장뿐이라 스페이드 Q를 넘겨요. 높은 카드는 넘기고 낮은 카드는 남겨요. 하트도 다 넘겨 비었으니, 그 무늬가 나오면 점수 카드를 버릴 수 있어요.",
    );
    expect(queen).toBe(
      "스페이드 Q보다 낮은 스페이드가 2장뿐이라 스페이드 Q를 넘겨요. 높은 카드는 넘기고 낮은 카드는 남겨요.",
    );
    expect(voided).toBe(
      "높은 카드는 넘기고 낮은 카드는 남겨요. 클로버도 다 넘겨 비었으니, 그 무늬가 나오면 점수 카드를 버릴 수 있어요.",
    );
    expect(plain).toBe("높은 카드는 넘기고 낮은 카드는 남겨요.");
  });
});
