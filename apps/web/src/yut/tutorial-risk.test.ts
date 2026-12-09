// @vitest-environment node
// 윷 배우기 「잡힐 자리 피하기」 퀴즈(tutorial-risk.ts)의 숫자와 정답을 실제 차례 규칙으로 센 확률(@game/yut-ai land.ts)로
// 다시 확인하고, 이 개념 없이 쉽게 떠올릴 풀이로는 정답이 나오지 않는지 본다.
import {
  captureRisk,
  hitChance,
  landChance,
  pieceDistance,
} from "@game/yut-ai";
import {
  createYutScenario,
  DONE,
  HOME,
  type Piece,
  type Position,
  STANDARD_RULES,
  step,
  travel,
  type YutRules,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { YUT_LESSONS } from "./tutorial";
import { DISTANCE_QUIZZES } from "./tutorial-odds";
import { arrive } from "./tutorial-paths";
import {
  type Attacker,
  LABELS,
  RISK_EXPLAIN,
  RISK_QUIZZES,
  type RiskFact,
  type RiskQuiz,
  type RiskScene,
  riskYutScene,
  toldRisk,
} from "./tutorial-risk";

const RULES = STANDARD_RULES;
const ME = 0;
const THEM = 1;

/** 장면에서 결과를 `use`(0 가, 1 나)에 쓴 뒤의 판. 엔진 step으로 둔다(쓰지 않으면 장면 그대로) */
function board(scene: RiskScene, use?: 0 | 1): Piece[] {
  const state = createYutScenario({
    pieces: riskYutScene(scene).pieces,
    pending: [scene.value],
  });
  if (use === undefined) return state.pieces;
  const from = arrive(scene.mine[use]).point;
  const result = step(state, ME, { type: "move", value: scene.value, from });
  if (!result.ok) throw new Error(result.error);
  return result.state.pieces;
}

/** 그 판에서 내 말 `piece`의 자리 */
function spotOf(scene: RiskScene, piece: 0 | 1, use?: 0 | 1): Position {
  const at = arrive(scene.mine[piece]);
  if (use !== piece) return at;
  const moved = travel(at, scene.value, RULES.landOnHome);
  if (!moved || moved.finished) throw new Error("서지 못하는 수");
  return moved.to;
}

function attackerSpot(scene: RiskScene, from: Attacker): Position {
  if (from === "home") return { point: HOME, trail: [] };
  return arrive(scene.opp[from] ?? []);
}

/** 상대 말이 몇 칸 가서(-1은 빽도) 그 점에 서나. 가장 가까운 것 */
function gapBetween(from: Position, to: number): number | null {
  for (const steps of [-1, ...Array.from({ length: 12 }, (_, i) => i + 1)]) {
    const moved = travel(from, steps, RULES.landOnHome);
    if (moved && !moved.finished && moved.to.point === to) return steps;
  }
  return null;
}

const risk = (pieces: readonly Piece[], rules: YutRules = RULES) =>
  captureRisk({ pieces, rules }, ME);

/** 바깥 길 n번 칸으로 가는 길 */
const outer = (n: number) => {
  const via: (1 | 2 | 3 | 4)[] = [];
  let point = 0;
  while (n - point > 4) {
    via.push(4);
    point += 4;
  }
  via.push((n - point) as 1 | 2 | 3 | 4);
  return via;
};

/** 근거 항목의 대상을 셈해, 보일 값과 같은 자릿수로 적는다 */
function computed(fact: RiskFact): string {
  const percent = (p: number) => `${(p * 100).toFixed(1)}%`;
  switch (fact.kind) {
    case "line": {
      // 12번 칸 상대 말 하나와 내 말 하나만 판에 있다(다른 말은 모두 났다)
      const pieces: Piece[] = [
        { side: THEM, ...arrive(outer(12)) },
        { side: ME, ...arrive(outer(12 + fact.gap)) },
      ];
      return percent(risk(pieces));
    }
    case "risk":
      return percent(risk(board(fact.scene, fact.use)));
    case "gap": {
      const gap = gapBetween(
        attackerSpot(fact.scene, fact.from),
        spotOf(fact.scene, fact.piece, fact.use).point,
      );
      if (gap === null) return "닿지 않음";
      return gap < 0 ? `${-gap}칸 뒤` : `${gap}칸 앞`;
    }
    case "alone": {
      const target = spotOf(fact.scene, fact.piece, fact.use);
      const pieces: Piece[] = [
        { side: THEM, ...attackerSpot(fact.scene, fact.from) },
        { side: ME, ...target },
      ];
      return percent(
        landChance({ pieces, rules: RULES }, THEM, [target.point]),
      );
    }
  }
}

/** 글에서 근거 항목이 채운 자리를 하나씩 지운 나머지. 판의 칸 이름 「n번 칸」만 뺀다 */
function leftover(texts: readonly string[], facts: readonly RiskFact[]) {
  let rest = texts.join("\n");
  for (const fact of facts) {
    const at = rest.indexOf(toldRisk(fact));
    if (at < 0) return null;
    rest = rest.slice(0, at) + rest.slice(at + toldRisk(fact).length);
  }
  return rest.replace(/\d+번 칸/g, "");
}

/** 두 값 가운데 작은 쪽의 번호. 같으면 -1(정하지 못함) */
const lower = (a: number, b: number) => (a < b ? 0 : b < a ? 1 : -1);

/* ---------- 이 개념 없이 떠올릴 만한 풀이 ---------- */

const homeless = (pieces: Piece[]) =>
  pieces.map((p) =>
    p.side === THEM && p.point === HOME ? { ...p, point: DONE } : p,
  );
const mineOn = (pieces: Piece[]) => [
  ...new Set(
    pieces.filter((p) => p.side === ME && p.point >= 0).map((p) => p.point),
  ),
];

/** 풀이마다 고르는 보기(0 가, 1 나, -1 정하지 못함) */
const NAIVE: Record<string, (scene: RiskScene) => number> = {
  // 더 나아가는 쪽: 내 말들의 남은 평균 던지기 합이 적은 쪽
  "더 나아가는 쪽": (scene) => {
    const total = (use: 0 | 1) =>
      board(scene, use)
        .filter((p) => p.side === ME)
        .reduce((s, p) => s + pieceDistance(p, RULES), 0);
    return lower(total(0), total(1));
  },
  // 지금 더 위험한 말을 옮긴다(그 말만 판에 있다고 본 잡힐 확률로)
  "위험한 말을 옮김": (scene) => {
    const start = board(scene);
    const own = (piece: 0 | 1) => {
      const point = arrive(scene.mine[piece]).point;
      return risk(
        start.map((p) =>
          p.side === ME && p.point !== point ? { ...p, point: DONE } : p,
        ),
      );
    };
    const pick = lower(own(1), own(0));
    return pick;
  },
  // 한 번 던져 닿는 결과만 본다(윷·모로 더 던지는 것을 모름)
  "한 번 던지기만": (scene) => {
    const once = (use: 0 | 1) => {
      const pieces = board(scene, use);
      return mineOn(pieces).reduce(
        (s, t) => s + hitChance(pieces, THEM, t, RULES),
        0,
      );
    };
    return lower(once(0), once(1));
  },
  // 빽도를 모른다
  "빽도 없이": (scene) =>
    lower(
      risk(board(scene, 0), { ...RULES, backDo: false }),
      risk(board(scene, 1), { ...RULES, backDo: false }),
    ),
  // 판에 없는 상대 말은 잡지 못한다고 본다
  "판에 없는 말 빼고": (scene) =>
    lower(risk(homeless(board(scene, 0))), risk(homeless(board(scene, 1)))),
};

const textsOf = (q: RiskQuiz) => [q.quiz.question, q.quiz.explain];

/* ---------- 시험 ---------- */

describe("글 속 숫자는 모두 근거 항목이 채우고, 그 값을 다시 센다", () => {
  const numbered = [RISK_EXPLAIN, ...RISK_QUIZZES].flatMap((x) =>
    x.facts.map((f) => [toldRisk(f), f] as const),
  );
  it.each(numbered)("%s", (_told, fact) => {
    expect(computed(fact)).toBe(fact.shown);
  });

  it("설명과 해설에서 근거 항목이 채운 자리를 지우면 숫자가 남지 않는다", () => {
    expect(leftover(RISK_EXPLAIN.step.body, RISK_EXPLAIN.facts)).not.toMatch(
      /\d/,
    );
    for (const q of RISK_QUIZZES)
      expect(leftover(textsOf(q), q.facts), q.quiz.explain).not.toMatch(/\d/);
  });

  it("문제마다 두 보기의 잡힐 확률을 해설에 적는다", () => {
    for (const q of RISK_QUIZZES)
      expect(
        q.facts.filter((f) => f.kind === "risk").map((f) => f.use),
        q.quiz.explain,
      ).toEqual([0, 1]);
  });
});

describe("정답은 실제 차례 규칙으로 센 잡힐 확률로 하나로 정해진다", () => {
  it.each(RISK_QUIZZES.map((q, i) => [i + 1, q] as const))(
    "%i번 문제",
    (_i, { quiz, scene }) => {
      const a = risk(board(scene, 0));
      const b = risk(board(scene, 1));
      expect(quiz.answer).toBe(lower(a, b));
      // 두 보기가 1%p 넘게 갈려야 정답이 하나로 정해진다
      expect(Math.abs(a - b)).toBeGreaterThan(0.01);
    },
  );

  it("어느 보기를 골라도 말을 잡거나 업거나 내지 않고, 차례가 상대에게 넘어간다", () => {
    for (const { scene, quiz } of RISK_QUIZZES)
      for (const use of [0, 1] as const) {
        const state = createYutScenario({
          pieces: riskYutScene(scene).pieces,
          pending: [scene.value],
        });
        const from = arrive(scene.mine[use]).point;
        const result = step(state, ME, {
          type: "move",
          value: scene.value,
          from,
        });
        if (!result.ok) throw new Error(`${quiz.explain}: ${result.error}`);
        const moved = result.events.find((e) => e.type === "moved");
        expect(moved, quiz.explain).toMatchObject({
          captured: 0,
          stacked: 0,
          finished: false,
        });
        expect(result.state.turn).toBe(THEM);
      }
  });

  it("장면의 가·나 표시는 그 길로 닿은 내 말을 가리키고, 보기 글자와 같다", () => {
    for (const { scene, quiz } of RISK_QUIZZES) {
      expect(quiz.options).toEqual([...LABELS]);
      scene.mine.forEach((via, i) => {
        const at = arrive(via);
        expect(quiz.scene?.marks?.[i]).toEqual({
          point: at.point,
          label: LABELS[i],
        });
        expect(quiz.scene?.pieces[i]).toEqual({
          side: ME,
          point: at.point,
          trail: at.trail,
        });
      });
    }
  });
});

describe("이 개념 없이는 정답이 나오지 않는다", () => {
  const picks = Object.fromEntries(
    Object.entries(NAIVE).map(([name, rule]) => [
      name,
      RISK_QUIZZES.map((q) => rule(q.scene)),
    ]),
  );

  it("문제마다 쉽게 떠올릴 풀이 가운데 적어도 하나는 틀린다", () => {
    RISK_QUIZZES.forEach((q, i) => {
      const wrong = Object.keys(NAIVE).filter(
        (name) => picks[name]?.[i] !== q.quiz.answer,
      );
      expect(wrong.length, `${i + 1}번 문제`).toBeGreaterThan(0);
    });
  });

  it("풀이마다 적어도 한 문제는 틀리고, 「더 나아가는 쪽」은 넷 넘게 틀린다", () => {
    const misses = Object.fromEntries(
      Object.entries(picks).map(([name, p]) => [
        name,
        p.filter((pick, i) => pick !== RISK_QUIZZES[i]?.quiz.answer).length,
      ]),
    );
    for (const [name, n] of Object.entries(misses))
      expect(n, name).toBeGreaterThan(0);
    expect(misses["더 나아가는 쪽"]).toBeGreaterThan(4);
  });

  it("정답은 가와 나가 다섯씩이다(늘 한쪽을 골라서는 맞히지 못한다)", () => {
    const counts = [0, 1].map(
      (n) => RISK_QUIZZES.filter((q) => q.quiz.answer === n).length,
    );
    expect(counts).toEqual([5, 5]);
  });
});

describe("글", () => {
  it("설명과 해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...RISK_EXPLAIN.step.body,
        ...RISK_QUIZZES.flatMap(textsOf),
      ]),
    ).toEqual([]);
  });

  it("퀴즈는 실전 단원에서 말 재기 퀴즈 바로 뒤에 있다", () => {
    const steps = YUT_LESSONS.find((l) => l.id === "real")?.steps ?? [];
    const start = DISTANCE_QUIZZES.length + 1;
    expect(steps.slice(start, start + RISK_QUIZZES.length + 1)).toEqual([
      RISK_EXPLAIN.step,
      ...RISK_QUIZZES.map((q) => q.quiz),
    ]);
  });
});
