// 중급 「별빛 얼마나 남길까」(docs/60-curriculum-galaxy.md 2절 중급).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 답이 손으로 센 규칙(docs/48 2-2·2-4·2-6·2-9, 엔진 코드를 쓰지 않음)과 같은지,
// 실제 판(엔진 stepWithDice·step)에서 그 길로 굴리거나 그 공문을 펴면 정답만큼 내는지, 문제마다 가르치는 개념 하나만 모르는
// 풀이로는 답이 달라지는지, 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import { rentAhead } from "@game/galaxy-ai";
import {
  activeCards,
  debtPlan,
  type GalaxyState,
  type GameEvent,
  liquidationOf,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { GALAXY_LESSONS } from "./tutorial";
import {
  afterBuy,
  amountOf,
  CONCEPT_VARIANT,
  COSTLY_CARDS,
  type Concept,
  cardCost,
  engineLiquid,
  judge,
  liquidOf,
  RESERVE_EXPLAINS,
  RESERVE_LESSON,
  RESERVE_PROBLEMS,
  type ReserveFact,
  type ReserveProblem,
  reserveFactText,
  turnWorst,
} from "./tutorial-reserve";
import {
  type BoardScene,
  sceneFacts,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

/* ───────────── 손으로 세는 규칙(docs/48 2-2 이용료, 2-6 공문, 2-9 정리) ───────────── */

const SIZE = 32;
const COMET = 24;
const RATE = {
  single: 0.2,
  pair: 0.3,
  complete: 0.4,
  2: 0.9,
  3: 1.6,
  4: 2.4,
} as const;
const HAND_CARD = {
  inspectLevel: 10,
  inspectGrand: 30,
  dust: 40,
  red: 20,
  support: 100,
};
const HAND_PCT = { sellBack: 500, mortgage: 500, cardRent: 500 };
const RED_K = 4000;

const squareInfo = (sq: number) => TUTORIAL_BOARD.squares[sq];
const value = (sq: number) => squareInfo(sq)?.star?.value ?? 0;
const groupOf = (sq: number) => squareInfo(sq)?.star?.group ?? -1;
const groupSquares = (sq: number) =>
  TUTORIAL_BOARD.squares
    .filter((s) => s.star && s.star.group === groupOf(sq))
    .map((s) => s.index);
const sceneStar = (scene: BoardScene, sq: number) =>
  scene.stars?.find((s) => s.square === sq);
/** 10 단위 반올림(0.5는 올림) */
const round10 = (x: number) => Math.floor(x / 10 + 0.5 + 1e-9) * 10;

/** 손 셈 이용료(컴퓨터 별만, 내 별·주인 없는 별·맡긴 별은 0) */
function handRent(scene: BoardScene, sq: number): number {
  const s = sceneStar(scene, sq);
  if (s?.owner !== 1 || s.mortgaged) return 0;
  const level = s.level ?? 1;
  const group = groupSquares(sq);
  const owned = group.filter((g) => sceneStar(scene, g)?.owner === 1).length;
  const rate =
    level >= 2
      ? RATE[Math.min(level, 4) as 2 | 3 | 4]
      : owned === group.length
        ? RATE.complete
        : owned === 2
          ? RATE.pair
          : RATE.single;
  return Math.max(10, round10(value(sq) * rate));
}

const at = (p: ReserveProblem) => p.scene.positions?.[0] ?? 0;
const range = (lo: number, hi: number) =>
  Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

/** 손 셈: 한 칸에 멈춰 내는 값(혜성 칸이면 한 번 더 굴려 가장 큰 이용료) */
function handLand(scene: BoardScene, sq: number): number {
  if (sq !== COMET) return handRent(scene, sq);
  return Math.max(
    ...range(2, 12).map((t) => handRent(scene, (COMET + t) % SIZE)),
  );
}

function handAmount(p: ReserveProblem): number {
  const scene = p.scene;
  const from = at(p);
  switch (p.ask.kind) {
    case "roll":
      return Math.max(
        ...range(2, 12).map((k) => handRent(scene, (from + k) % SIZE)),
      );
    case "doubleLand":
      // 더블은 같은 눈 둘의 합이라 짝수
      return Math.max(
        ...[2, 4, 6, 8, 10, 12].map((k) => handRent(scene, (from + k) % SIZE)),
      );
    case "comet":
      return Math.max(
        ...range(2, 12).map((k) => handLand(scene, (from + k) % SIZE)),
      );
    case "double":
      // 더블은 짝수 합, 둘째 굴림은 2~12. 첫 더블로 혜성 칸에 멈추면 혜성 굴림으로 간 칸에서 둘째 굴림을 한다(엔진과 같게)
      return Math.max(
        ...[2, 4, 6, 8, 10, 12].map((d) => {
          const a = (from + d) % SIZE;
          const starts =
            a === COMET ? range(2, 12).map((t) => (COMET + t) % SIZE) : [a];
          return Math.max(
            ...starts.map(
              (b) =>
                handRent(scene, b) +
                Math.max(
                  ...range(2, 12).map((s) => handLand(scene, (b + s) % SIZE)),
                ),
            ),
          );
        }),
      );
    case "card":
      return Math.max(...COSTLY_CARDS.map((c) => handCard(scene, from, c)));
    case "pay":
      return handPay(p);
  }
}

/** 손 셈: 공문 한 장으로 내는 값 */
function handCard(scene: BoardScene, from: number, card: number): number {
  const mine = (scene.stars ?? []).filter((s) => s.owner === 0);
  switch (card) {
    case 6:
      return mine
        .filter((s) => !s.mortgaged)
        .reduce(
          (t, s) =>
            t +
            ((s.level ?? 1) >= 4
              ? HAND_CARD.inspectGrand
              : (s.level ?? 1) * HAND_CARD.inspectLevel),
          0,
        );
    case 7:
      return HAND_CARD.dust;
    case 8:
      return (
        mine.filter(
          (s) => (squareInfo(s.square)?.star?.star.k ?? 99999) < RED_K,
        ).length * HAND_CARD.red
      );
    case 9:
      return handAssets(scene, 0) > handAssets(scene, 1)
        ? HAND_CARD.support
        : 0;
    case 14: {
      // 공문 칸 다음 변의 첫 별(변은 8칸, 모퉁이 다음 칸)
      const next = (Math.floor(from / 8) + 1) * 8 + 1;
      const rent = handRent(scene, next % SIZE);
      return rent > 0 ? round10(rent / 2) : 0;
    }
    case 15:
      return handLand(scene, COMET);
    default:
      return 0;
  }
}

/** 손 셈 자산: 별빛 + 별 80% + 올린 단마다 한 단 값의 절반 + 완성 덤 */
function handAssets(scene: BoardScene, seat: number): number {
  const stars = (scene.stars ?? []).filter((s) => s.owner === seat);
  let total = scene.cash?.[seat] ?? 0;
  for (const s of stars) {
    total += Math.floor(value(s.square) * 0.8);
    total += ((s.level ?? 1) - 1) * Math.floor(levelCost(s.square) / 2);
  }
  const groups = new Set(stars.map((s) => groupOf(s.square)));
  for (const g of groups) {
    const sqs = TUTORIAL_BOARD.squares
      .filter((x) => x.star?.group === g)
      .map((x) => x.index);
    if (sqs.every((sq) => sceneStar(scene, sq)?.owner === seat))
      total += TUTORIAL_BOARD.groups[g]?.base ?? 0;
  }
  return total;
}

/** 한 단 값: 별자리 기본 값의 절반 */
const levelCost = (sq: number) =>
  (TUTORIAL_BOARD.groups[groupOf(sq)]?.base ?? 0) / 2;

/** 손 셈 「낼 수 있나」: 0 바로, 1 정리해서, 2 운항 중단 */
function handPay(p: ReserveProblem): number {
  if (p.ask.kind !== "pay") throw new Error("pay 문제가 아니다");
  const buy = p.ask.buy;
  const stars = [...(p.scene.stars ?? [])];
  let cash = p.scene.cash?.[0] ?? 0;
  let from = at(p);
  if (buy) {
    const sq = squareOfStar(buy);
    stars.push({ square: sq, owner: 0 });
    cash -= value(sq);
    from = sq;
  }
  const scene = { ...p.scene, stars };
  const rent = Math.max(
    ...range(2, 12).map((k) => handRent(scene, (from + k) % SIZE)),
  );
  const mine = stars.filter((s) => s.owner === 0);
  const sells = mine.reduce(
    (t, s) => t + ((s.level ?? 1) - 1) * Math.floor(levelCost(s.square) / 2),
    0,
  );
  const mortgages = mine
    .filter((s) => !s.mortgaged)
    .reduce((t, s) => t + Math.floor(value(s.square) / 2), 0);
  return cash >= rent ? 0 : cash + sells + mortgages >= rent ? 1 : 2;
}

const each = (list: readonly ReserveProblem[]) =>
  list.map((p) => [p.id, p] as const);
const rightValue = (p: ReserveProblem) =>
  judge(p.scene, p.ask, p.wrong).values[p.quiz.answer];

/* ───────────── 엔진으로 두어 보기 ───────────── */

/** 내가 낸 이용료·공문 값 */
const paid = (events: readonly GameEvent[]) =>
  events
    .filter(
      (e) =>
        e.type === "pay" &&
        e.from === 0 &&
        (e.reason === "rent" || e.reason === "card"),
    )
    .reduce((t, e) => t + (e.type === "pay" ? e.amount : 0), 0);

/** 합에 맞는 주사위(더블이면 같은 눈, 아니면 다른 눈. 2·12는 늘 더블) */
function diceFor(sum: number, double: boolean): [number, number] {
  if (double || sum === 2 || sum === 12) return [sum / 2, sum / 2];
  const a = Math.max(1, sum - 6);
  return [a, sum - a];
}

/** 굴리고, 사들이기를 묻으면 넘긴다 */
function roll(state: GalaxyState, dice: [number, number]) {
  const r = stepWithDice(state, 0, dice);
  if (!r.ok) throw new Error(r.error);
  let s = r.state;
  const events = [...r.events];
  if (s.phase === "takeover") {
    const d = step(s, 0, { type: "declineTakeover" });
    if (!d.ok) throw new Error(d.error);
    s = d.state;
    events.push(...d.events);
  }
  return { state: s, events };
}

/**
 * 가정(공문 칸에서는 아무 일 없음) 없이 실제 규칙으로 셈한 이번 차례 이용료 합의 가장 큰 값. 엔진 stepWithDice·step으로
 * 갈 수 있는 길을 모두 따라간다: 주사위 (합, 더블) 갈래마다, 공문 칸에 멈추면 공문마다(더미를 그 한 장으로), 혜성 굴림마다.
 * 주인 없는 별은 사고(내 별이 늘어도 컴퓨터 별 이용료는 그대로), 사들이기는 넘긴다. 문제의 범위대로 「굴림」은 `rolls`번까지만
 * 센다(더블 문제는 둘째 굴림까지, 혜성 문제는 첫 굴림만). 이용료는 칸·단계마다 같아 (자리, 다음 할 일, 굴린 수, 한 번 더)로 기억한다
 */
function engineWorst(
  scene: BoardScene,
  rolls: number,
  firstDouble: boolean,
): number {
  const cards = activeCards(TUTORIAL_BOARD);
  const memo = new Map<string, number>();
  const outcomes: [number, number][] = [];
  for (let a = 1; a <= 6; a++)
    for (let b = a; b <= 6; b++)
      if (
        !outcomes.some(([x, y]) => x + y === a + b && (x === y) === (a === b))
      )
        outcomes.push([a, b]);
  const settle = (state: GalaxyState, events: GameEvent[]) => {
    let s = state;
    const all = [...events];
    for (let guard = 0; guard < 4; guard++) {
      const action =
        s.phase === "buy"
          ? ({ type: "buy" } as const)
          : s.phase === "takeover"
            ? ({ type: "declineTakeover" } as const)
            : null;
      if (!action) break;
      const r = step(s, 0, action);
      if (!r.ok) throw new Error(r.error);
      s = r.state;
      all.push(...r.events);
    }
    return {
      s,
      rent: all.reduce(
        (t, e) =>
          t +
          (e.type === "pay" && e.from === 0 && e.reason === "rent"
            ? e.amount
            : 0),
        0,
      ),
    };
  };
  const visit = (s: GalaxyState, done: number): number => {
    if (s.phase !== "turn" || s.turn.seat !== 0 || s.out[0]) return 0;
    const next = s.turn.next;
    if (next === "end" || next === "jailRoll") return 0;
    if (next === "roll" && done >= rolls) return 0;
    const key = `${s.positions[0]}|${next}|${done}|${s.turn.again}|${s.turn.doubles}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    // 혜성 → 공문 「혜성 꼬리」 → 혜성처럼 같은 자리로 돌아오는 길은 이용료를 더 낼 수 없어 0으로 끊는다
    memo.set(key, 0);
    let best = 0;
    for (const dice of outcomes) {
      if (next === "roll" && done === 0 && firstDouble && dice[0] !== dice[1])
        continue;
      const to = ((s.positions[0] ?? 0) + dice[0] + dice[1]) % SIZE;
      const decks =
        TUTORIAL_BOARD.squares[to]?.kind === "notice" ? cards : [null];
      for (const card of decks) {
        const from = card === null ? s : { ...s, deck: [card] };
        const r = stepWithDice(from, 0, dice);
        if (!r.ok) throw new Error(r.error);
        const { s: after, rent } = settle(r.state, r.events);
        best = Math.max(
          best,
          rent + visit(after, done + (next === "roll" ? 1 : 0)),
        );
      }
    }
    memo.set(key, best);
    return best;
  };
  return visit(sceneState(scene), 0);
}

describe("판정과 셈", () => {
  it("열 문제가 「별빛 얼마나 남길까」 퀴즈로, 「언제 올릴까」 바로 뒤 단원이다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("when") + 1]).toBe("reserve");
    expect(RESERVE_PROBLEMS).toHaveLength(10);
    expect(RESERVE_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      RESERVE_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(each(RESERVE_PROBLEMS))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이고, 손으로 센 규칙과 같다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask, p.wrong);
      expect(p.quiz.answer).toBe(answer);
      expect(p.quiz.options).toHaveLength(values.length);
      expect(amountOf(p.scene, p.ask)).toBe(handAmount(p));
      expect(rightValue(p)).toBe(handAmount(p));
    },
  );

  it.each(each(RESERVE_PROBLEMS))(
    "%s: 굴림 한 번의 가장 큰 이용료가 컴퓨터 고수가 남길 별빛을 정할 때 쓰는 rentAhead와 같고, 정리 값이 엔진 liquidationOf와 같다",
    (_id, p) => {
      const facts = sceneFacts(p.scene);
      const from = at(p);
      const r = judge(p.scene, { kind: "roll" }, []);
      expect(r.values[r.answer]).toBe(rentAhead(facts, 0, from));
      expect(liquidOf(facts).total).toBe(liquidationOf(facts, 0));
      expect(engineLiquid(facts)).toBe(liquidationOf(facts, 0));
    },
  );

  const rollProblems = RESERVE_PROBLEMS.filter((p) => p.ask.kind === "roll");
  it.each(each(rollProblems))(
    "%s: 실제 판에서 가장 큰 이용료 칸으로 굴리면 정답만큼 낸다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const target =
        range(2, 12).find(
          (k) => handRent(p.scene, (at(p) + k) % SIZE) === rightValue(p),
        ) ?? 0;
      const { events } = roll(state, diceFor(target, false));
      expect(paid(events)).toBe(rightValue(p));
    },
  );

  const turnProblems = RESERVE_PROBLEMS.filter(
    (p) => p.ask.kind === "double" || p.ask.kind === "comet",
  );
  it.each(each(turnProblems))(
    "%s: 실제 판에서 해설의 길대로 굴리면 이용료를 모두 그만큼 낸다",
    (_id, p) => {
      const facts = sceneFacts(p.scene);
      const worst = turnWorst(facts, at(p), p.ask.kind === "double");
      // 공문 칸은 별빛만 받는 공문(5 보급선) 하나로 둔다
      let state = sceneState(p.scene, { deck: [5] });
      let total = 0;
      for (const leg of worst.legs) {
        const r = roll(state, diceFor(leg.sum, leg.double));
        expect(r.state.positions[0]).toBe(leg.square);
        total += paid(r.events);
        state = r.state;
      }
      expect(total).toBe(rightValue(p));
    },
  );

  it.each(each(turnProblems))(
    "%s: 「공문 칸에서는 아무 일 없음」 가정을 빼고 실제 규칙으로 모든 길(공문마다·혜성 굴림마다)을 따라가도 가장 큰 이용료 합이 정답과 같다",
    (_id, p) => {
      expect(
        engineWorst(
          p.scene,
          p.ask.kind === "double" ? 2 : 1,
          p.ask.kind === "double",
        ),
      ).toBe(rightValue(p));
    },
  );

  it("실제 규칙 셈은 가정과 갈리는 장면을 잡는다(예전 even 장면: 리겔에서 첫 더블로 공문 칸에 멈춰 「혜성 꼬리」를 펴면 ✦250)", () => {
    const old: BoardScene = {
      kind: "board",
      round: 12,
      positions: [squareOfStar("Rigel"), 0],
      cash: [2000, 1000],
      stars: [
        ...["Alshain", "Tarazed", "Altair"].map((id) => ({
          square: squareOfStar(id),
          owner: 1,
          level: 3,
        })),
        ...["Arcturus", "Vega"].map((id) => ({
          square: squareOfStar(id),
          owner: 1,
        })),
      ],
    };
    // 검토가 짚은 길: [1,1]로 공문 칸, 「혜성 꼬리」, 혜성에서 [1,1], 둘째 굴림 [2,3]
    let s = sceneState(old, { deck: [15] });
    let total = 0;
    for (const dice of [
      [1, 1],
      [1, 1],
      [2, 3],
    ] as [number, number][]) {
      const r = roll(s, dice);
      total += paid(r.events);
      s = r.state;
    }
    expect(total).toBe(250);
    expect(amountOf(old, { kind: "double" })).toBe(220);
    expect(engineWorst(old, 2, true)).toBeGreaterThan(220);
  });

  const landProblems = RESERVE_PROBLEMS.filter(
    (p) => p.ask.kind === "doubleLand",
  );
  it.each(each(landProblems))(
    "%s: 실제 판에서 더블로 가장 큰 이용료 칸에 멈추면 정답만큼 내고, 첫 더블로 닿는 칸에 공문·혜성 칸이 없어 가정이 필요 없다",
    (_id, p) => {
      const k =
        [2, 4, 6, 8, 10, 12].find(
          (d) => handRent(p.scene, (at(p) + d) % SIZE) === rightValue(p),
        ) ?? 0;
      const { events } = roll(sceneState(p.scene), diceFor(k, true));
      expect(paid(events)).toBe(rightValue(p));
      for (const d of [2, 4, 6, 8, 10, 12]) {
        const kind = TUTORIAL_BOARD.squares[(at(p) + d) % SIZE]?.kind;
        expect(["notice", "comet"]).not.toContain(kind);
      }
    },
  );

  const cardProblems = RESERVE_PROBLEMS.filter((p) => p.ask.kind === "card");
  it.each(each(cardProblems))(
    "%s: 실제 판에서 공문마다 펴면 낸 값이 셈과 같다",
    (_id, p) => {
      const notice = at(p);
      for (const card of COSTLY_CARDS) {
        const base = sceneState(p.scene, { deck: [card] });
        const positions = [notice - 3, ...base.positions.slice(1)];
        let { state, events } = roll({ ...base, positions }, [1, 2]);
        let total = paid(events);
        const cost = cardCost(sceneFacts(p.scene), notice, card);
        if (state.turn.next === "comet") {
          const r = roll(state, diceFor(cost.x, false));
          state = r.state;
          events = r.events;
          total += paid(events);
        }
        expect(total, `공문 ${card}`).toBe(cost.amount);
        expect(cost.amount).toBe(handCard(p.scene, notice, card));
      }
    },
  );

  const payProblems = RESERVE_PROBLEMS.filter((p) => p.ask.kind === "pay");
  it.each(each(payProblems))(
    "%s: 실제 판에서 가장 큰 이용료 칸에 멈추면 바로 내거나, 정리하거나(빚 단계 뒤 debtPlan으로 갚음), 운항 중단한다",
    (_id, p) => {
      if (p.ask.kind !== "pay") return;
      let scene = p.scene;
      if (p.ask.buy) {
        // 그 별에 굴려 멈춰 사면 별빛이 별 값만큼 준다. 산 뒤 판은 afterBuy와 같다
        const sq = squareOfStar(p.ask.buy);
        const s0 = sceneState(p.scene);
        const { state } = roll(
          { ...s0, positions: [sq - 3, ...s0.positions.slice(1)] },
          [1, 2],
        );
        const bought = step(state, 0, { type: "buy" });
        if (!bought.ok) throw new Error(bought.error);
        const after = afterBuy(sceneFacts(p.scene), p.ask.buy);
        expect(bought.state.cash).toEqual(after.cash);
        expect(bought.state.owners).toEqual(after.owners);
        scene = {
          ...p.scene,
          positions: [sq, 0],
          cash: [...after.cash],
          stars: [...(p.scene.stars ?? []), { square: sq, owner: 0 }],
        };
      }
      const from = scene.positions?.[0] ?? 0;
      const target = range(2, 12).reduce((best, k) =>
        handRent(scene, (from + k) % SIZE) >
        handRent(scene, (from + best) % SIZE)
          ? k
          : best,
      );
      const r = stepWithDice(sceneState(scene), 0, diceFor(target, false));
      if (!r.ok) throw new Error(r.error);
      const outcome = rightValue(p);
      if (outcome === 0) expect(r.state.phase).not.toBe("debt");
      if (outcome === 2) expect(r.state.out[0]).toBe(true);
      if (outcome === 1) {
        expect(r.state.phase).toBe("debt");
        let s = r.state;
        for (const action of debtPlan(s)) {
          const next = step(s, 0, action);
          if (!next.ok) throw new Error(next.error);
          s = next.state;
        }
        expect(s.phase).not.toBe("debt");
        expect(s.out[0]).toBe(false);
      }
    },
  );
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(each(RESERVE_PROBLEMS))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않고, 그 풀이가 고를 보기가 있다",
    (_id, p) => {
      const variant = CONCEPT_VARIANT[p.concept];
      const right = judge(p.scene, p.ask, p.wrong);
      const wrong = amountOf(p.scene, p.ask, variant);
      expect(wrong).not.toBe(right.values[right.answer]);
      expect(right.values).toContain(wrong);
    },
  );

  it("가르치는 개념 열을 모두 문제로 묻는다", () => {
    expect([...new Set(RESERVE_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(CONCEPT_VARIANT) as Concept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(굴림 한 번과 가진 별빛만 보면 모자란다)을 모르는 풀이는 문제의 절반 넘게 틀린다", () => {
    const misses = RESERVE_PROBLEMS.filter(
      (p) => amountOf(p.scene, p.ask, "naive") !== amountOf(p.scene, p.ask),
    ).length;
    expect(misses * 2).toBeGreaterThan(RESERVE_PROBLEMS.length);
  });

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    for (const i of [0, 1, 2]) {
      const c = RESERVE_PROBLEMS.filter((p) => p.quiz.answer === i).length;
      expect(c * 2).toBeLessThanOrEqual(RESERVE_PROBLEMS.length);
    }
  });

  const SHORTCUTS: Record<string, (p: ReserveProblem) => number> = {
    "늘 첫 보기": () => 0,
    "늘 마지막 보기": (p) => p.quiz.options.length - 1,
    "늘 가운데·둘째 보기": () => 1,
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: ReserveProblem) => number;
      const misses = RESERVE_PROBLEMS.filter(
        (p) => pick(p) !== p.quiz.answer,
      ).length;
      expect(misses * 3).toBeGreaterThan(RESERVE_PROBLEMS.length);
    },
  );
});

describe("가름 폭: 견주는 값이 20% 넘게 다르다", () => {
  const apart = (a: number, b: number) =>
    Math.abs(a - b) > 0.2 * Math.max(Math.abs(a), Math.abs(b));

  it.each(each(RESERVE_PROBLEMS.filter((p) => p.ask.kind !== "pay")))(
    "%s: 금액 보기끼리",
    (_id, p) => {
      const { values } = judge(p.scene, p.ask, p.wrong);
      for (let i = 1; i < values.length; i++)
        expect(apart(values[i - 1] ?? 0, values[i] ?? 0), `${values}`).toBe(
          true,
        );
    },
  );

  it.each(each(payProblems()))(
    "%s: 별빛·정리 값(맞는 풀이와 개념을 모르는 풀이)이 이용료와",
    (_id, p) => {
      if (p.ask.kind !== "pay") return;
      const before = sceneFacts(p.scene);
      for (const v of [undefined, CONCEPT_VARIANT[p.concept]]) {
        const facts = p.ask.buy ? afterBuy(before, p.ask.buy, v) : before;
        const from = p.ask.buy ? squareOfStar(p.ask.buy) : at(p);
        const rent = rentAhead(facts, 0, from);
        const l = liquidOf(facts, v);
        expect(apart(l.cash, rent), `${v} 별빛 ${l.cash} · ${rent}`).toBe(true);
        expect(
          apart(l.total, rent) || l.total === l.cash,
          `${v} 정리 ${l.total} · ${rent}`,
        ).toBe(true);
      }
    },
  );
});

function payProblems() {
  return RESERVE_PROBLEMS.filter((p) => p.ask.kind === "pay");
}

/* ───────────── 글 속 숫자 ───────────── */

/** 사실의 값을 손 셈으로 다시 센다 */
function recount(
  facts: readonly ReserveFact[],
  p: ReserveProblem | null,
): number[][] {
  const scene = p?.scene;
  const buySq =
    p?.ask.kind === "pay" && p.ask.buy ? squareOfStar(p.ask.buy) : null;
  const scenePlus: BoardScene | undefined =
    scene && buySq !== null
      ? {
          ...scene,
          stars: [...(scene.stars ?? []), { square: buySq, owner: 0 }],
        }
      : scene;
  const origin = buySq ?? (p ? at(p) : 0);
  let prev = p ? at(p) : 0;
  let pending: number[] = [];
  return facts.map((fact) => {
    const target = fact.target;
    switch (fact.kind) {
      case "range":
        return [2, 12];
      case "ahead": {
        const sq = squareOfStar(target);
        return [
          (sq - origin + SIZE) % SIZE,
          handRent(scenePlus as BoardScene, sq),
        ];
      }
      case "comet":
        return [(COMET - (p ? at(p) : 0) + SIZE) % SIZE];
      case "fromComet": {
        const sq = squareOfStar(target);
        return [(sq - COMET + SIZE) % SIZE, handRent(scene as BoardScene, sq)];
      }
      case "leg": {
        const sq = Number(target);
        const [, , dbl = 0, comet = 0] = fact.values;
        const start = comet === 1 ? COMET : prev;
        prev = sq;
        const rent = handRent(scene as BoardScene, sq);
        if (rent > 0) pending.push(rent);
        return [(sq - start + SIZE) % SIZE, rent, dbl, comet];
      }
      case "total": {
        // 공문 문제의 합은 공문 여섯 가운데 가장 큰 값, 길 문제는 앞 걸음 이용료들의 합
        if (p?.ask.kind === "card") return [handAmount(p)];
        const parts = pending;
        pending = [];
        return [...parts, parts.reduce((t, x) => t + x, 0)];
      }
      case "cash":
        return [
          target === "left" && buySq !== null
            ? (scene?.cash?.[0] ?? 0) - value(buySq)
            : (scene?.cash?.[0] ?? 0),
        ];
      case "price":
        return [value(squareOfStar(target))];
      case "levelCost":
        return [
          (TUTORIAL_BOARD.groups.find((g) => g.id === target)?.base ?? 0) / 2,
        ];
      case "spent":
        return [
          scene?.cash?.[0] ?? 0,
          value(buySq ?? 0),
          (scene?.cash?.[0] ?? 0) - value(buySq ?? 0),
        ];
      case "liquid": {
        const s = scenePlus as BoardScene;
        const mine = (s.stars ?? []).filter((x) => x.owner === 0);
        const cash =
          (scene?.cash?.[0] ?? 0) - (buySq !== null ? value(buySq) : 0);
        const sells = mine.reduce(
          (t, x) =>
            t + ((x.level ?? 1) - 1) * Math.floor(levelCost(x.square) / 2),
          0,
        );
        const morts = mine
          .filter((x) => !x.mortgaged)
          .reduce((t, x) => t + Math.floor(value(x.square) / 2), 0);
        return [cash, sells, morts, cash + sells + morts];
      }
      case "card": {
        const card = Number(target);
        const amount = handCard(scene as BoardScene, p ? at(p) : 0, card);
        // 셈에 든 수(단 수·별 수·칸)는 판정 함수가 낸 그대로 쓰고, 값만 손 셈과 견준다
        return [amount, ...fact.values.slice(1)];
      }
      case "cardRule":
        return [HAND_CARD[target as keyof typeof HAND_CARD]];
      case "kelvin":
        return [RED_K];
      case "pct":
        return [HAND_PCT[target as keyof typeof HAND_PCT]];
      case "assets":
        return [handAssets(scene as BoardScene, Number(target))];
      case "level": {
        const star = (scene?.stars ?? []).find(
          (s) =>
            s.owner === 0 &&
            TUTORIAL_BOARD.groups[groupOf(s.square)]?.id === target,
        );
        return [star?.level ?? 1];
      }
      default:
        return [Number.NaN];
    }
  });
}

function factProblems(facts: readonly ReserveFact[], p: ReserveProblem | null) {
  const again = recount(facts, p);
  const problems: string[] = [];
  facts.forEach((fact, i) => {
    const text = reserveFactText(fact.kind, fact.target, again[i] ?? []);
    if (text !== fact.text)
      problems.push(`${fact.kind}: 「${fact.text}」 ≠ 「${text}」`);
  });
  return problems;
}

/** 사실 조각을 모두 지운 뒤 남은 숫자 */
function strayNumbers(texts: readonly string[], facts: readonly ReserveFact[]) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.match(/\d[\d.,]*/g) ?? [];
  });
}

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(each(RESERVE_PROBLEMS))(
    "%s: 사실마다 값을 손으로 다시 세면 같은 글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(each(RESERVE_PROBLEMS))(
    "%s: 질문·해설에 사실 밖 숫자가 없다(보기는 판정 값)",
    (_id, p) => {
      expect(strayNumbers([p.quiz.question, p.quiz.explain], p.facts)).toEqual(
        [],
      );
    },
  );

  it.each(RESERVE_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = RESERVE_PROBLEMS.find((x) => x.id === "reach") as ReserveProblem;
    const i = p.facts.findIndex((f) => f.kind === "ahead");
    const j = p.facts.findIndex((f, k) => f.kind === "ahead" && k > i);
    const swapped = p.facts.map((f, k) => {
      const other = k === i ? p.facts[j] : k === j ? p.facts[i] : f;
      const values = other?.values ?? f.values;
      return { ...f, values, text: reserveFactText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped, p).length).toBeGreaterThanOrEqual(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = RESERVE_PROBLEMS.find((x) => x.id === "reach") as ReserveProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 다음에는 ✦90을 내요.`], p.facts),
    ).toEqual(["90"]);
  });
});

describe("배우는 사람이 글에 보인 값으로 셈해도 같은 답이 나온다", () => {
  /** 질문의 「칸 앞·이용료」만으로 손 셈한 값 */
  function fromShown(p: ReserveProblem): number {
    const shown = p.facts.filter((f) => f.kind === "ahead");
    // 질문에 처음 보인 별 목록(해설의 같은 사실은 뺀다)
    const qs = shown.filter((f) => p.quiz.question.includes(f.text));
    const rentAt = (k: number) =>
      qs.find((f) => f.values[0] === k)?.values[1] ?? 0;
    const cometAt = p.facts.find((f) => f.kind === "comet")?.values[0];
    const land = (k: number) =>
      k === cometAt
        ? Math.max(0, ...range(2, 12).map((t) => rentAt(k + t)))
        : rentAt(k);
    switch (p.ask.kind) {
      case "roll":
        return Math.max(0, ...range(2, 12).map(rentAt));
      case "doubleLand":
        return Math.max(0, ...[2, 4, 6, 8, 10, 12].map(rentAt));
      case "comet":
        return Math.max(0, ...range(2, 12).map(land));
      case "double":
        return Math.max(
          ...[2, 4, 6, 8, 10, 12].map((d) =>
            d === cometAt
              ? Math.max(
                  ...range(2, 12).map(
                    (t) =>
                      rentAt(d + t) +
                      Math.max(0, ...range(2, 12).map((s) => land(d + t + s))),
                  ),
                )
              : land(d) + Math.max(0, ...range(2, 12).map((s) => land(d + s))),
          ),
        );
      default:
        return rightValue(p) ?? 0;
    }
  }

  it.each(
    each(
      RESERVE_PROBLEMS.filter(
        (p) => p.ask.kind !== "card" && p.ask.kind !== "pay",
      ),
    ),
  )("%s", (_id, p) => {
    expect(fromShown(p)).toBe(rightValue(p));
  });

  it.each(each(payProblems()))(
    "%s: 해설의 정리 값은 보인 별빛·내려 받는 값·맡겨 받는 값의 합이다",
    (_id, p) => {
      for (const f of p.facts.filter((x) => x.kind === "liquid")) {
        const [c = 0, s = 0, m = 0, t = 0] = f.values;
        expect(c + s + m).toBe(t);
      }
    },
  );
});

/* ───────────── 단원 하나만 보고 풀기 ───────────── */

const explainText = RESERVE_EXPLAINS.flatMap((e) => e.step.body).join("\n");

const CONCEPT_RULE: Record<Concept, RegExp> = {
  reach: /굴림 한 번으로 멈출 수 있는 칸은 2~12칸 앞이에요/,
  twoMin: /바로 앞 칸에는 멈추지 못하고/,
  again: /더블\*\*\(주사위 두 개가 같은 눈\)이 나오면 한 번 더 굴려요/,
  evenDouble: /더블은 늘 짝수예요/,
  comet: /혜성\*\* 칸에 멈추면 주사위를 한 번 더 굴려 그만큼 더 가요/,
  cardMove: /나머지 둘은 우주선을 옮겨 이용료를 내게 해요/,
  cardLevels:
    /「정거장 안전 점검」은 맡기지 않은 내 별의 정거장 한 단마다 ✦10, 큰 정거장은 단마다 셈하지 않고 하나에 ✦30을 내요/,
  spend:
    /별빛 \+ 정거장을 모두 내려 받는 값 \+ 별을 모두 맡겨 받는 값으로 셈해요/,
  raise: /먼저 정거장을 내려요.*\n.*우주국에 맡기고/,
  liquidation: /\*\*한 단 값\*\*의 50%를 돌려받아요.*\n.*별 값의 50%를 받아요/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(CONCEPT_RULE))(
    "개념 %s: 그 규칙이 이 단원 설명 글에 있다",
    (_concept, rule) => {
      expect(explainText).toMatch(rule);
    },
  );

  it.each(each(RESERVE_PROBLEMS))(
    "%s: 질문이 말한 자리와 별이 판 그림과 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const here = state.positions[0] ?? -1;
      if (p.quiz.question.startsWith("공문 칸에 멈췄어요"))
        expect(TUTORIAL_BOARD.squares[here]?.kind).toBe("notice");
      if (p.ask.kind === "pay" && p.ask.buy) {
        expect(here).toBe(squareOfStar(p.ask.buy));
        expect(state.owners[here]).toBe(-1);
      }
      // 질문에 보인 컴퓨터 별은 판에서도 컴퓨터 별이고, 「컴퓨터 별은」 목록은 판의 컴퓨터 별을 모두 보인다
      const named = p.facts.filter(
        (f) =>
          (f.kind === "ahead" || f.kind === "fromComet") &&
          p.quiz.question.includes(f.text),
      );
      for (const f of named)
        expect(state.owners[squareOfStar(f.target)]).toBe(1);
      if (
        p.quiz.question.includes("컴퓨터 별은 ") &&
        !p.quiz.question.includes("혜성 칸에서 닿는")
      )
        expect(new Set(named.map((f) => squareOfStar(f.target)))).toEqual(
          new Set(state.owners.flatMap((o, sq) => (o === 1 ? [sq] : []))),
        );
      if (p.quiz.question.includes("컴퓨터는 별이 없어요"))
        expect(state.owners.filter((o) => o === 1)).toEqual([]);
      expect(p.scene.card).toBeUndefined();
    },
  );
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...RESERVE_EXPLAINS.flatMap((e) => e.step.body),
        ...RESERVE_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});
