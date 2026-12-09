// @vitest-environment node
// 윷 배우기 「잡힐 자리 피하기」 퀴즈(tutorial-risk.ts)의 숫자와 정답을 실제 차례 규칙으로 센 확률(@game/yut-ai land.ts)로
// 다시 확인하고, 이 개념 없이 쉽게 떠올릴 풀이로는 정답이 나오지 않는지 본다.
import {
  captureRisk,
  landChance,
  pieceDistance,
  type TurnBag,
  turnBags,
} from "@game/yut-ai";
import {
  createYutScenario,
  DONE,
  HOME,
  nextPoint,
  type Piece,
  type Position,
  START,
  step,
  type ThrowValue,
  type Travel,
  throwOdds,
  travel,
} from "@game/yut-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { YUT_LESSONS, YUT_TUTORIAL_RULES } from "./tutorial";
import { DISTANCE_QUIZZES } from "./tutorial-odds";
import { arrive } from "./tutorial-paths";
import {
  type Attacker,
  attackerName,
  LABELS,
  RISK_EXPLAIN,
  RISK_QUIZZES,
  type RiskConcept,
  type RiskFact,
  type RiskQuiz,
  type RiskScene,
  riskYutScene,
  toldRisk,
} from "./tutorial-risk";

const RULES = YUT_TUTORIAL_RULES;
const ME = 0;
const THEM = 1;

/** 장면에서 결과를 `use`(0 가, 1 나)에 쓴 뒤의 판. 엔진 step으로 둔다(쓰지 않으면 장면 그대로) */
function board(scene: RiskScene, use?: 0 | 1): Piece[] {
  const state = createYutScenario({
    rules: RULES,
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

const risk = (pieces: readonly Piece[]) =>
  captureRisk({ pieces, rules: RULES }, ME);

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

/* ---------- 개념마다 「그 개념만 모르는 풀이」 ---------- */

/** 말 하나가 결과 하나를 써서 가는 길(엔진 travel과 같은 꼴) */
type Walk = (from: Position, steps: ThrowValue) => Travel | null;
const realWalk: Walk = (from, steps) => travel(from, steps, RULES.landOnHome);

/** 지름길을 모르는 길: 모서리·방에 멈춰 있어도 꺾지 않고 가던 길로 간다(빽도는 그대로) */
const noTurnWalk: Walk = (from, steps) => {
  if (steps < 0 || from.point === HOME || from.point === START)
    return realWalk(from, steps);
  const trail = [...from.trail];
  const path: number[] = [];
  let point = from.point;
  let prev = trail.at(-1);
  for (let i = 0; i < steps; i++) {
    const next = nextPoint(point, prev, false);
    trail.push(point);
    prev = point;
    point = next;
    path.push(point);
    if (point === START && i < steps - 1)
      return { to: { point: DONE, trail: [] }, path, finished: true };
  }
  return { to: { point, trail }, path, finished: false };
};

const mineOn = (pieces: readonly Piece[]) =>
  new Set(
    pieces.filter((p) => p.side === ME && p.point >= 0).map((p) => p.point),
  );

/**
 * 상대가 다음 차례에 내 말을 하나라도 잡을 확률을 말 묶음마다 따로 본다(yut-ai landChanceByGroups와 같은 셈).
 * 길(`walk`), 한 차례에 모이는 결과(`bags`), 셈에 넣을 상대 말(`attackers`)을 바꿔 「개념 하나만 모르는 풀이」를 만든다.
 * 셋 다 그대로면 captureRisk와 같다(아래 시험)
 */
function groupRisk(
  pieces: readonly Piece[],
  way: {
    walk?: Walk;
    bags?: readonly TurnBag[];
    attackers?: (p: Piece) => boolean;
  } = {},
): number {
  const walk = way.walk ?? realWalk;
  const bags = way.bags ?? turnBags(RULES);
  const aims = mineOn(pieces);
  const groups = new Map<string, Position>();
  for (const p of pieces) {
    if (p.side !== THEM || p.point === DONE) continue;
    if (way.attackers && !way.attackers(p)) continue;
    const k = p.point === HOME ? "home" : `${p.point}|${p.trail.join(",")}`;
    if (!groups.has(k)) groups.set(k, { point: p.point, trail: p.trail });
  }
  const lands = (at: Position, left: readonly ThrowValue[]): boolean =>
    left.some((v, i) => {
      const moved = walk(at, v);
      if (!moved || moved.finished) return false;
      if (aims.has(moved.to.point)) return true;
      return lands(moved.to, [...left.slice(0, i), ...left.slice(i + 1)]);
    });
  let chance = 0;
  for (const bag of bags)
    if ([...groups.values()].some((at) => lands(at, bag.values)))
      chance += bag.chance;
  return chance;
}

/** 한 번 던진 결과만 있는 묶음(윷·모로 더 던지는 것을 모름) */
const ONCE: TurnBag[] = throwOdds(RULES).map(({ value, p }) => ({
  chance: p,
  values: [value],
}));
/** 빽도를 쓰지 못한다고 본 묶음 */
const NO_BACK: TurnBag[] = turnBags(RULES).map((b) => ({
  chance: b.chance,
  values: b.values.filter((v) => v !== -1),
}));

/** 내 말마다 상대 말(판에 없는 말 포함)에게서 가장 가까운 앞 거리. 작은 것부터 */
function nearest(pieces: readonly Piece[]): number[] {
  const attackers = pieces.filter((p) => p.side === THEM && p.point !== DONE);
  return [...mineOn(pieces)]
    .map((target) => {
      let best = Number.POSITIVE_INFINITY;
      for (const a of attackers)
        for (let k = 1; k <= 12; k++) {
          const moved = realWalk(a, k as ThrowValue);
          if (moved && !moved.finished && moved.to.point === target) {
            best = Math.min(best, k);
            break;
          }
        }
      return best;
    })
    .sort((a, b) => a - b);
}

/** 가장 가까운 거리부터 견줘 더 멀리 떨어진 쪽의 번호(0 가, 1 나). 모두 같으면 -1 */
function farther(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? Number.POSITIVE_INFINITY;
    const y = b[i] ?? Number.POSITIVE_INFINITY;
    if (x !== y) return x > y ? 0 : 1;
  }
  return -1;
}

/** 개념마다 그 개념만 모르는 풀이가 고르는 보기(0 가, 1 나, -1 정하지 못함) */
const WITHOUT: Record<RiskConcept, (scene: RiskScene) => number> = {
  // 잡힐 확률을 보지 않고 더 나아가는 쪽(내 말들의 남은 평균 던지기 합이 적은 쪽)
  progress: (scene) => {
    const total = (use: 0 | 1) =>
      board(scene, use)
        .filter((p) => p.side === ME)
        .reduce((s, p) => s + pieceDistance(p, RULES), 0);
    return lower(total(0), total(1));
  },
  // 가까울수록 위험하다고 보고, 가장 가까운 거리가 더 먼 쪽
  distance: (scene) =>
    farther(nearest(board(scene, 0)), nearest(board(scene, 1))),
  bonus: (scene) =>
    lower(
      groupRisk(board(scene, 0), { bags: ONCE }),
      groupRisk(board(scene, 1), { bags: ONCE }),
    ),
  back: (scene) =>
    lower(
      groupRisk(board(scene, 0), { bags: NO_BACK }),
      groupRisk(board(scene, 1), { bags: NO_BACK }),
    ),
  home: (scene) => {
    const onBoard = (p: Piece) => p.point !== HOME;
    return lower(
      groupRisk(board(scene, 0), { attackers: onBoard }),
      groupRisk(board(scene, 1), { attackers: onBoard }),
    );
  },
  shortcut: (scene) =>
    lower(
      groupRisk(board(scene, 0), { walk: noTurnWalk }),
      groupRisk(board(scene, 1), { walk: noTurnWalk }),
    ),
  // 상대 말(판에 없는 말은 한 묶음)마다 따로 센 확률을 더한다
  share: (scene) => {
    const summed = (pieces: Piece[]) => {
      const keys = new Set(
        pieces
          .filter((p) => p.side === THEM && p.point !== DONE)
          .map((p) => `${p.point}|${p.trail.join(",")}`),
      );
      let sum = 0;
      for (const k of keys)
        sum += groupRisk(pieces, {
          attackers: (p) => `${p.point}|${p.trail.join(",")}` === k,
        });
      return sum;
    };
    return lower(summed(board(scene, 0)), summed(board(scene, 1)));
  },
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

  it("상대 말 하나만 따진 확률은 어느 말에게 잡힐 확률인지 그 말 이름을 바로 앞에 붙여 적는다", () => {
    const alone = RISK_QUIZZES.flatMap((q) =>
      q.facts.flatMap((f) => (f.kind === "alone" ? [[q, f] as const] : [])),
    );
    expect(alone.length).toBeGreaterThan(0);
    for (const [q, f] of alone)
      expect(q.quiz.explain).toContain(
        `${attackerName(f.scene, f.from)}에게 잡힐 확률은 ${f.shown}`,
      );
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
          rules: RULES,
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

describe("문제는 가르치는 개념 때문에 풀린다", () => {
  it("말 묶음마다 따로 보는 셈은 길·결과·상대 말을 그대로 두면 captureRisk와 같다", () => {
    for (const { scene } of RISK_QUIZZES)
      for (const use of [0, 1] as const)
        expect(groupRisk(board(scene, use))).toBeCloseTo(
          risk(board(scene, use)),
          12,
        );
  });

  it.each(RISK_QUIZZES.map((q, i) => [i + 1, q.concept, q] as const))(
    "%i번 문제(%s): 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_i, concept, { quiz, scene }) => {
      expect(WITHOUT[concept](scene)).not.toBe(quiz.answer);
    },
  );

  it("개념 일곱을 모두 가르친다", () => {
    expect(new Set(RISK_QUIZZES.map((q) => q.concept))).toEqual(
      new Set(Object.keys(WITHOUT)),
    );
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
