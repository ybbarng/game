// 하트 초급 1 「무엇을 넘길까」(docs/60-curriculum-hearts.md 초급 1).
// 장면은 bench(pass-select.strength.ts)가 고수 컴퓨터로 조사한 기록(pass-bench.json)에서 온다. 이 시험은 기록이 지금 소스에
// 맞는지, 고수의 다수 의견이 정석과 같은 칸만 미션으로 내는지, 기록의 장면이 정석으로 닫히고 「가장 높은 3장」과 갈리는지,
// 이름 붙은 틀린 생각이 자기 칸만 틀리는지, 미션 지름길이 묶음의 3분의 2를 넘지 않는지 본다.
import type { Card } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import RECORD from "./pass-bench.json";
import {
  BOOK,
  bookPass,
  fill,
  isBookPass,
  PASS_WRONG,
  passCell,
  passClosed,
  passShortcutHits,
} from "./pass-book";
import { passSourceCount, passSourceHash } from "./pass-hash-suite";
import {
  BOT_RUNS,
  names,
  PASS_EXPLAIN,
  PASS_MISSIONS,
  PASS_PICKS,
  PASS_SURVEY,
  passReason,
  passScene,
} from "./pass-lessons";
import { GRADED_CELLS } from "./pass-select-suite";
import { HEARTS_LESSONS } from "./tutorial";

/** 낮은 카드(♣·◆·♥ 2~5, ♥는 2·3뿐)로 13장을 채운 장면 */
const LOW: Card[] = [
  "C2",
  "C3",
  "C4",
  "C5",
  "D2",
  "D3",
  "D4",
  "D5",
  "H2",
  "H3",
];
const handScene = (cards: Card[]) => ({
  hand: [...LOW.slice(0, 13 - cards.length), ...cards],
  direction: "left" as const,
});

describe("bench 기록", () => {
  it("기록은 지금 소스 지문으로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(passSourceCount()).toBe(20);
    expect(RECORD.source).toBe(passSourceHash());
  });

  it("칸마다 장면을 조사하고 한 장면에 21번씩 고수에게 넘기게 했다", () => {
    for (const [cell, s] of Object.entries(PASS_SURVEY))
      expect([cell, s.runs]).toEqual([cell, s.scenes * BOT_RUNS]);
  });
});

describe("고수의 다수 의견이 정석과 같은 칸만 미션으로 낸다", () => {
  it("♠Q·A·K 칸과 하트 칸은 고수가 절반 넘게 정석과 같고, ♠Q만 칸은 절반이 안 되어 미션으로 내지 않는다", () => {
    const share = (cell: string) => {
      const s = PASS_SURVEY[cell];
      return s ? s.agree / s.runs : 0;
    };
    expect(GRADED_CELLS).toEqual(["spadeAK", "hearts"]);
    for (const cell of GRADED_CELLS)
      expect([cell, share(cell) > 0.5]).toEqual([cell, true]);
    expect(share("queen")).toBeLessThan(0.5);
    expect(PASS_PICKS.every((p) => GRADED_CELLS.includes(p.cell))).toBe(true);
  });

  it("설명에 칸마다 고수가 정석과 같았던 횟수를 적는다", () => {
    const text =
      PASS_EXPLAIN.kind === "explain" ? PASS_EXPLAIN.body.join(" ") : "";
    for (const cell of ["spadeAK", "hearts", "queen"]) {
      const s = PASS_SURVEY[cell];
      expect(text).toContain(`${s?.runs}번 가운데 ${s?.agree}번`);
    }
  });
});

describe("정석 술어", () => {
  it.each(PASS_PICKS.map((p) => [p.cell, p.seed, p] as const))(
    "%s(씨앗 %i): 정석으로 닫히는 패이고 칸이 맞고, 「가장 높은 3장」과 답이 갈린다",
    (cell, _seed, p) => {
      const scene = passScene(p);
      expect(passClosed(scene)).toBe(true);
      expect(passCell(scene)).toBe(cell);
      const top = PASS_WRONG["가장 높은 3장"]?.solve(scene) ?? [];
      expect(isBookPass(scene, top)).toBe(false);
    },
  );

  it("손으로 만든 패: ♠Q·♥A·♥K·♣A면 정석은 ♠Q·♥A·♥K, 가장 높은 3장은 ♥A·♣A·♥K", () => {
    const scene = handScene(["S2", "SQ", "HA", "HK", "CA"]);
    expect(scene.hand).toHaveLength(13);
    expect(passClosed(scene)).toBe(true);
    expect(bookPass(scene).sort()).toEqual(["HA", "HK", "SQ"]);
    expect(PASS_WRONG["가장 높은 3장"]?.solve(scene).sort()).toEqual([
      "CA",
      "HA",
      "HK",
    ]);
  });

  it("닫히지 않는 패: 차례 한 무리에서 몇 장만 골라야 하거나, ♠Q 뒤 낮은 ♠가 넷이거나, 10·J가 있다", () => {
    const at = handScene;
    // 높은 하트 셋인데 ♠Q가 앞에서 한 자리를 차지해 하트 셋 가운데 둘만 골라야 한다
    expect(passClosed(at(["SQ", "HA", "HK", "HQ"]))).toBe(false);
    expect(passClosed(at(["SQ", "S2", "S3", "S4", "S5", "HA", "HK"]))).toBe(
      false,
    );
    expect(passClosed(at(["HA", "HK", "HJ"]))).toBe(false);
    expect(passClosed(at(["SA", "HA", "HK"]))).toBe(false);
    expect(fill(at(["SQ", "HA", "HK", "CA"]).hand, BOOK).sort()).toEqual([
      "HA",
      "HK",
      "SQ",
    ]);
  });
});

describe("이름 붙은 틀린 생각과 지름길", () => {
  it.each(
    PASS_PICKS.flatMap((p) =>
      Object.keys(PASS_WRONG).map((name) => [p.cell, p.seed, name, p] as const),
    ),
  )("%s(씨앗 %i): 「%s」", (cell, _seed, name, p) => {
    const scene = passScene(p);
    const w = PASS_WRONG[name];
    if (!w) throw new Error(name);
    const right = isBookPass(scene, w.solve(scene));
    // 그 칸의 줄을 모르는 생각과 줄 여럿을 모르는 생각은 틀리고, 다른 칸의 줄만 모르는 생각은 맞힌다
    expect(right).toBe(w.concept !== null && w.concept !== cell);
  });

  it("미션 지름길(가장 높은 3장·하트부터·♠부터 등)은 어느 것도 묶음의 3분의 2 넘게 맞히지 못한다", () => {
    const scenes = PASS_PICKS.map(passScene);
    const hits = passShortcutHits(scenes);
    expect(
      [...hits].filter(([, h]) => scenes.length - h <= scenes.length / 3),
    ).toEqual([]);
    expect(Object.fromEntries(hits)).toEqual(RECORD.shortcuts);
  });
});

describe("단원 글", () => {
  it("넘기기 단원 끝에 설명과 미션이 있다", () => {
    const steps = HEARTS_LESSONS.find((l) => l.id === "pass")?.steps ?? [];
    expect(steps.slice(-1 - PASS_MISSIONS.length)).toEqual([
      PASS_EXPLAIN,
      ...PASS_MISSIONS,
    ]);
  });

  it("미션 정답은 정석 답, 실수는 그 칸의 줄을 모르는 생각, 성공 글은 정석 차례와 고수 21번을 말한다", () => {
    PASS_MISSIONS.forEach((m, i) => {
      const p = PASS_PICKS[i];
      if (m.kind !== "mission" || !p) throw new Error("미션이 아니다");
      const scene = passScene(p);
      expect(m.solution).toEqual([{ type: "pass", cards: bookPass(scene) }]);
      const wrong = m.mistake?.[0];
      expect(wrong?.type === "pass" && wrong.cards).toEqual(
        Object.values(PASS_WRONG)
          .find((w) => w.concept === p.cell)
          ?.solve(scene),
      );
      expect(m.success).toContain(`정석대로 ${names(bookPass(scene))}`);
      expect(m.success).toContain(passReason(scene));
      expect(m.success).toContain("21번 모두 같은 3장");
    });
  });

  it("까닭 글: ♠Q·♠A·K·하트·다른 높은 카드 차례와 숫자만 본 3장을 말한다", () => {
    const scene = handScene(["S2", "SQ", "HA", "HK", "CA"]);
    expect(passReason(scene)).toBe(
      "스페이드 Q보다 낮은 스페이드가 1장뿐이라 스페이드 Q를 넘겨요. 남은 자리는 높은 하트 ♥A·♥K를 넘겨요. 숫자만 보면 ♥A·♣A·♥K를 넘기게 돼요.",
    );
    const ak = handScene(["S2", "SQ", "SK", "HA", "CA"]);
    expect(passReason(ak)).toBe(
      "스페이드 Q보다 낮은 스페이드가 1장뿐이라 스페이드 Q를 넘겨요. 스페이드 Q를 쥐었으니 ♠K를 함께 넘겨요. 남은 자리는 높은 하트 ♥A를 넘겨요. 숫자만 보면 ♥A·♣A·♠K를 넘기게 돼요.",
    );
  });
});
