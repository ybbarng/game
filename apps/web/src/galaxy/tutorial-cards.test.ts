// 고급 「공문과 관측 의뢰」(docs/60-curriculum-galaxy.md 2절 고급).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 답이 손으로 센 공문 금액·의뢰·자산(docs/48 2-6·2-10·15-5, 엔진 코드를 쓰지 않음)과 같은지,
// 실제 판에서 그 공문을 펴거나 판을 끝내 의뢰를 펼치면(엔진 stepWithDice·step) 같은 값이 나오는지, 문제마다 가르치는 개념 하나만
// 모르는 풀이로는 답이 달라지는지, 그림 속 공문 글에 정답이 보이지 않는지, 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import {
  type Action,
  assetsOf,
  cardById,
  type GalaxyState,
  type GameEvent,
  requestCommitment,
  requestOf,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { squareName } from "./format";
import { GALAXY_LESSONS } from "./tutorial";
import {
  CARD_EXPLAINS,
  CARD_PROBLEMS,
  CARDS_LESSON,
  type CardFact,
  type CardProblem,
  CONCEPT_VARIANT,
  type Concept,
  cardFactText,
  judge,
  REQUEST_OPTIONS,
} from "./tutorial-cards";
import {
  type BoardScene,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

/* ───────────── 손으로 세는 규칙(docs/48 2-6·2-10·15-5, 엔진 코드를 쓰지 않는다) ───────────── */

const HAND_LIMITS = {
  firstMagnitude: 150,
  blue: 10_000,
  red: 4_000,
  far: 500,
  near: 100,
  yellowMin: 4_000,
  yellowMax: 7_500,
};
const HAND_AMOUNTS = {
  firstMagnitude: 30,
  blue: 20,
  far: 40,
  near: 20,
  yellow: 20,
  red: 20,
  lineSurvey: 30,
  lineSurveyComplete: 50,
};
const HAND = { bonus: 150, starAsset: 800, lastRound: 36 };

const starOf = (sq: number) => TUTORIAL_BOARD.squares[sq]?.star;
const value = (sq: number) => starOf(sq)?.value ?? 0;
const groupOf = (sq: number) => starOf(sq)?.group ?? -1;
const groupSquares = (g: number) =>
  TUTORIAL_BOARD.squares.filter((s) => s.star?.group === g).map((s) => s.index);

/** 손 셈 별 사실 */
function handFact(sq: number, fact: string): boolean {
  const s = starOf(sq)?.star;
  if (!s) return false;
  switch (fact) {
    case "firstMagnitude":
      return s.mag * 100 <= HAND_LIMITS.firstMagnitude;
    case "blue":
      return s.k > HAND_LIMITS.blue;
    case "red":
      return s.k < HAND_LIMITS.red;
    case "far":
      return s.ly !== null && s.ly > HAND_LIMITS.far;
    default:
      return false;
  }
}

const owned = (scene: BoardScene, seat: number) =>
  (scene.stars ?? []).filter((s) => s.owner === seat).map((s) => s.square);

/** 손 셈: 이 공문을 내가 펴면 자리마다 받는 별빛 */
function handCard(scene: BoardScene, card: number, seat: number): number {
  const mine = owned(scene, seat);
  switch (card) {
    case 2:
      return seat === 0
        ? HAND_AMOUNTS.firstMagnitude *
            mine.filter((sq) => handFact(sq, "firstMagnitude")).length
        : 0;
    case 3:
      return mine.some((sq) => handFact(sq, "blue")) ? HAND_AMOUNTS.blue : 0;
    case 4:
      return seat === 0
        ? HAND_AMOUNTS.far * mine.filter((sq) => handFact(sq, "far")).length
        : 0;
    case 16: {
      if (seat !== 0) return 0;
      let total = 0;
      for (const g of new Set(mine.map(groupOf))) {
        const n = mine.filter((sq) => groupOf(sq) === g).length;
        if (n >= groupSquares(g).length)
          total += HAND_AMOUNTS.lineSurveyComplete;
        else if (n >= 2) total += HAND_AMOUNTS.lineSurvey;
      }
      return total;
    }
    default:
      return Number.NaN;
  }
}

/** 손 셈: 의뢰를 이루었나(맡긴 별도 센다) */
function handDone(stars: readonly number[], request: number): boolean {
  if (request === 3)
    return stars.filter((sq) => handFact(sq, "red")).length >= 2;
  if (request === 7) {
    // 봄 별자리(사자자리·목동자리) 하나를 완성
    return TUTORIAL_BOARD.groups.some(
      (g, i) =>
        g.season === "spring" &&
        groupSquares(i).every((sq) => stars.includes(sq)),
    );
  }
  if (request === 11) return new Set(stars.map(groupOf)).size >= 5;
  return false;
}

/** 손 셈 자산: 별빛 + 별 값의 80%(맡긴 별 없음) + 완성 덤 */
function handAssets(cash: number, stars: readonly number[]): number {
  let total = cash;
  for (const sq of stars)
    total += Math.floor((value(sq) * HAND.starAsset) / 1000);
  for (const g of new Set(stars.map(groupOf)))
    if (groupSquares(g).every((sq) => stars.includes(sq)))
      total += TUTORIAL_BOARD.groups[g]?.base ?? 0;
  return total;
}

/** 손 셈 정답 값 */
function handAmount(p: CardProblem): number {
  const ask = p.ask;
  const mine = owned(p.scene, 0);
  switch (ask.kind) {
    case "card":
      return handCard(p.scene, ask.card, 0);
    case "gap":
      return handCard(p.scene, ask.card, 0) - handCard(p.scene, ask.card, 1);
    case "request":
      return handDone(mine, ask.request) ? 1 : 0;
    case "buy": {
      const sq = squareOfStar(ask.star);
      const cash = p.scene.cash?.[0] ?? 1000;
      const after = [...mine, sq];
      const end = (c: number, s: number[]) =>
        handAssets(c, s) + (handDone(s, ask.request) ? HAND.bonus : 0);
      return end(cash - value(sq), after) - end(cash, mine);
    }
  }
}

const each = (list: readonly CardProblem[]) =>
  list.map((p) => [p.id, p] as const);
const amountProblems = CARD_PROBLEMS.filter((p) => p.ask.kind !== "request");
const cardProblems = CARD_PROBLEMS.filter(
  (p) => p.ask.kind === "card" || p.ask.kind === "gap",
);
const endProblems = CARD_PROBLEMS.filter(
  (p) => p.ask.kind === "request" || p.ask.kind === "buy",
);

/* ───────────── 엔진으로 두어 보기 ───────────── */

function play(state: GalaxyState, seat: number, action: Action) {
  const r = step(state, seat, action);
  if (!r.ok) throw new Error(r.error);
  return r;
}

/** 그 칸 세 칸 뒤에서 1·2로 굴려 멈춘다(우주국을 지나지 않는 칸만 쓴다) */
function rollOnto(state: GalaxyState, sq: number) {
  const positions = [...state.positions];
  positions[0] = sq - 3;
  const r = stepWithDice({ ...state, positions }, 0, [1, 2]);
  if (!r.ok) throw new Error(r.error);
  return r;
}

/** 그 의뢰가 나오는 비밀(닻 `ANCHOR`로) */
const ANCHOR = "c".repeat(64);
function secretFor(card: number): string {
  for (let i = 0; i < 10_000; i++) {
    const secret = i.toString(16).padStart(64, "0");
    if (requestOf(TUTORIAL_BOARD, secret, ANCHOR) === card) return secret;
  }
  throw new Error(`의뢰 ${card}가 나오는 비밀을 못 찾음`);
}

/** 판 끝까지 둔다: 차례를 마치고, 두 사람이 의뢰를 펼친다. 내 의뢰를 이뤘는지와 끝 상태 */
function finish(state: GalaxyState, request: number) {
  const secrets = [secretFor(request), secretFor(1)];
  const s: GalaxyState = {
    ...state,
    requests: {
      commits: [0, 1].map((seat) =>
        requestCommitment(seat, secrets[seat] ?? ""),
      ),
      anchor: ANCHOR,
      reveals: [null, null],
      ending: null,
    },
  };
  const ended = play(s, 0, { type: "end" }).state;
  expect(ended.phase).toBe("requestReveal");
  const first = play(ended, 0, {
    type: "requestReveal",
    secret: secrets[0] ?? "",
  });
  const last = play(first.state, 1, {
    type: "requestReveal",
    secret: secrets[1] ?? "",
  });
  const events: GameEvent[] = [...first.events, ...last.events];
  const mine = events.find(
    (e): e is Extract<GameEvent, { type: "requestRevealed" }> =>
      e.type === "requestRevealed" && e.seat === 0,
  );
  return { done: mine?.done ?? false, card: mine?.card, state: last.state };
}

describe("판정과 셈", () => {
  it("일곱 문제가 「공문과 관측 의뢰」 퀴즈로, 「제철·달의 길·유성우」 바로 뒤 단원이다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("seasons") + 1]).toBe("cards");
    expect(CARD_PROBLEMS).toHaveLength(7);
    expect(CARDS_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      CARD_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(each(CARD_PROBLEMS))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이고, 손으로 센 값과 같다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(p.quiz.answer).toBe(answer);
      expect(p.quiz.options).toHaveLength(values.length);
      expect(values[answer]).toBe(handAmount(p));
    },
  );

  it.each(each(cardProblems))(
    "%s: 실제 판에서 공문 칸에 멈춰 그 공문을 펴면 나와 컴퓨터가 판정만큼 받는다",
    (_id, p) => {
      if (p.ask.kind !== "card" && p.ask.kind !== "gap") return;
      const card = p.ask.card;
      const before = sceneState(p.scene, { deck: [card] });
      const r = rollOnto(before, p.scene.positions?.[0] ?? 0);
      expect(r.events.some((e) => e.type === "card" && e.card === card)).toBe(
        true,
      );
      const got = [0, 1].map(
        (seat) => (r.state.cash[seat] ?? 0) - (before.cash[seat] ?? 0),
      );
      const right = judge(p.scene, p.ask).values[p.quiz.answer];
      if (p.ask.kind === "card") expect(got[0]).toBe(right);
      else expect((got[0] ?? 0) - (got[1] ?? 0)).toBe(right);
      expect(got[0]).toBe(handCard(p.scene, p.ask.card, 0));
      expect(got[1]).toBe(handCard(p.scene, p.ask.card, 1));
    },
  );

  it.each(each(endProblems))(
    "%s: 실제 판에서 그 칸에 멈추고(사는 문제는 사고) 차례를 마치면 판이 끝나, 의뢰를 펼친 결과·자산이 판정과 같다",
    (_id, p) => {
      const ask = p.ask;
      if (ask.kind !== "request" && ask.kind !== "buy") return;
      const start = sceneState(p.scene);
      const at = p.scene.positions?.[0] ?? 0;
      let s = rollOnto(start, at).state;
      if (ask.kind === "buy") {
        expect(s.phase).toBe("buy");
        s = play(s, 0, { type: "buy" }).state;
      }
      expect(s.phase).toBe("turn");
      expect(s.turn.next).toBe("end");
      const end = finish(s, ask.request);
      expect(end.card).toBe(ask.request);
      expect(end.state.phase).toBe("gameOver");
      const right = judge(p.scene, ask).values[p.quiz.answer];
      if (ask.kind === "request") expect(end.done ? 1 : 0).toBe(right);
      else {
        // 관측지 지원금이 끼지 않는 별 칸이라, 자산 변화는 사기와 의뢰 덤뿐이다
        expect(assetsOf(end.state, 0) - assetsOf(start, 0)).toBe(right);
      }
    },
  );

  it("의뢰 장면은 마지막 차례이고 내가 그 돌림의 마지막 자리다", () => {
    for (const p of endProblems) {
      expect(p.scene.round).toBe(HAND.lastRound);
      expect(p.scene.last).toBe(true);
    }
  });
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(each(CARD_PROBLEMS))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않고, 그 풀이가 고를 보기가 있다",
    (_id, p) => {
      const right = judge(p.scene, p.ask);
      const wrong = judge(p.scene, p.ask, CONCEPT_VARIANT[p.concept]).answer;
      expect(wrong).not.toBe(right.answer);
      expect(wrong).toBeGreaterThanOrEqual(0);
      expect(wrong).toBeLessThan(right.values.length);
    },
  );

  it("가르치는 개념 일곱을 모두 문제로 묻는다", () => {
    expect([...new Set(CARD_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(CONCEPT_VARIANT) as Concept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(별 사실·별자리로 센다)을 모르고 내 별 하나마다로 세는 풀이는 문제의 절반 넘게 틀린다", () => {
    const misses = CARD_PROBLEMS.filter(
      (p) => judge(p.scene, p.ask, "countAll").answer !== p.quiz.answer,
    ).length;
    expect(misses * 2).toBeGreaterThan(CARD_PROBLEMS.length);
  });

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    for (const i of [0, 1, 2]) {
      const c = CARD_PROBLEMS.filter((p) => p.quiz.answer === i).length;
      expect(c * 2).toBeLessThanOrEqual(CARD_PROBLEMS.length);
    }
  });

  const SHORTCUTS: Record<string, (p: CardProblem) => number> = {
    "늘 첫 보기": () => 0,
    "늘 마지막 보기": (p) => p.quiz.options.length - 1,
    "늘 가운데 보기": (p) => Math.floor(p.quiz.options.length / 2),
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: CardProblem) => number;
      const misses = CARD_PROBLEMS.filter(
        (p) => pick(p) !== p.quiz.answer,
      ).length;
      expect(misses * 3).toBeGreaterThan(CARD_PROBLEMS.length);
    },
  );
});

describe("맡긴 별을 세는 공문과 빼는 공문(설명 글이 엔진과 같다)", () => {
  // 공문마다 그 공문이 세는 내 별(별 사실에 맞는 별, 별자리 공문은 같은 별자리 둘, 정거장 안전 점검은 1단 별)
  const CASES: [number, string, string[]][] = [
    [2, "별빛 측정 수당(1등성)", ["Sirius"]],
    [3, "푸른 별 관측 주간", ["Rigel"]],
    [4, "먼 별 탐사 지원", ["Wezen"]],
    [8, "붉은 별 장비 교체", ["Betelgeuse"]],
    [10, "이웃 별 조사", ["Vega"]],
    [12, "별 색 조사", ["Alshain"]],
    [16, "별자리 선 측량", ["Algieba", "Denebola"]],
    [6, "정거장 안전 점검", ["Algieba"]],
  ];
  /** 내 별을 모두 맡겼는지에 따라 그 공문을 펴서 내 별빛이 바뀌는 값 */
  function drawn(card: number, ids: string[], mortgaged: boolean): number {
    const scene: BoardScene = {
      kind: "board",
      round: 12,
      positions: [4, 24],
      cash: [1000, 1000],
      stars: ids.map((id) => ({
        square: squareOfStar(id),
        owner: 0,
        mortgaged,
      })),
    };
    const before = sceneState(scene, { deck: [card] });
    const r = rollOnto(before, 4);
    expect(r.events.some((e) => e.type === "card" && e.card === card)).toBe(
      true,
    );
    return (r.state.cash[0] ?? 0) - (before.cash[0] ?? 0);
  }

  it.each(CASES.filter(([c]) => c !== 6))(
    "공문 %i(%s): 맡긴 별도 세어, 맡겨도 받거나 내는 값이 같고 0이 아니다",
    (card, _name, ids) => {
      const kept = drawn(card, ids, false);
      expect(kept).not.toBe(0);
      expect(drawn(card, ids, true)).toBe(kept);
    },
  );

  it("공문 6(정거장 안전 점검): 맡긴 별은 빼고 세어, 맡기면 내는 값이 없다", () => {
    expect(drawn(6, ["Algieba"], false)).toBe(-10);
    expect(drawn(6, ["Algieba"], true)).toBe(0);
  });

  it("설명 글은 별 사실·별자리 공문은 맡긴 별도 세고, 정거장 안전 점검은 뺀다고 쓴다", () => {
    expect(explainText).toMatch(
      /별 사실로 셈하는 공문과 별자리 공문에서는 \*\*맡긴 별\*\*도 내 별로 함께 세요/,
    );
    expect(explainText).toMatch(/「정거장 안전 점검」은 맡긴 별을 빼고 세요/);
    expect(explainText).not.toMatch(/맡긴 별도 내 별이라 공문에서 함께/);
  });
});

describe("가름 폭과 그림", () => {
  const apart = (a: number, b: number) =>
    Math.abs(a - b) > 0.2 * Math.max(Math.abs(a), Math.abs(b));

  it.each(each(amountProblems))(
    "%s: 금액 보기끼리 20% 넘게 다르다",
    (_id, p) => {
      const { values } = judge(p.scene, p.ask);
      for (let i = 1; i < values.length; i++)
        expect(apart(values[i - 1] ?? 0, values[i] ?? 0), `${values}`).toBe(
          true,
        );
    },
  );

  it.each(each(cardProblems))(
    "%s: 그림 아래 공문 글에 정답 보기가 그대로 보이지 않는다",
    (_id, p) => {
      if (p.ask.kind !== "card" && p.ask.kind !== "gap") return;
      expect(p.scene.card).toBe(p.ask.card);
      const card = cardById(p.ask.card);
      const shown = `${card.title} ${card.text}`;
      const answer = p.quiz.options[p.quiz.answer] ?? "";
      expect(shown).not.toContain(answer);
      expect(shown).not.toContain(answer.replace("✦", ""));
    },
  );

  it.each(each(CARD_PROBLEMS))(
    "%s: 질문이 말한 별·맡김·자리가 판 그림과 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const q = p.quiz.question;
      for (const s of p.scene.stars ?? []) {
        const name = starOf(s.square)?.star.ko ?? "";
        expect(q).toContain(name);
        expect(state.owners[s.square]).toBe(s.owner);
      }
      const lent = (p.scene.stars ?? []).filter((s) => s.mortgaged);
      expect(q.includes("우주국에 맡겼어요")).toBe(lent.length > 0);
      const at = state.positions[0] ?? 0;
      if (q.includes("공문 칸에 멈춰"))
        expect(TUTORIAL_BOARD.squares[at]?.kind).toBe("notice");
      if (p.ask.kind === "buy") {
        expect(at).toBe(squareOfStar(p.ask.star));
        expect(state.owners[at]).toBe(-1);
      }
      if (p.ask.kind === "request" || p.ask.kind === "buy")
        expect(q).toContain(`${squareName(TUTORIAL_BOARD, at)}에 멈췄고`);
    },
  );
});

/* ───────────── 글 속 숫자 ───────────── */

function recount(
  facts: readonly CardFact[],
  p: CardProblem | null,
): number[][] {
  let results = 0;
  let changes = 0;
  return facts.map((fact) => {
    const t = fact.target;
    const star = () => starOf(squareOfStar(t))?.star;
    switch (fact.kind) {
      case "price":
        return [value(squareOfStar(t))];
      case "mag":
        return [Math.round((star()?.mag ?? Number.NaN) * 100)];
      case "ly":
        return [star()?.ly ?? Number.NaN];
      case "k":
        return [star()?.k ?? Number.NaN];
      case "limit":
        return [HAND_LIMITS[t as keyof typeof HAND_LIMITS] ?? Number.NaN];
      case "amount":
        return [HAND_AMOUNTS[t as keyof typeof HAND_AMOUNTS] ?? Number.NaN];
      case "bonus":
        return [HAND.bonus];
      case "pct":
        return [HAND.starAsset];
      case "share": {
        const v = fact.values[0] ?? 0;
        // 사는 별의 값이어야 한다
        const ok =
          p?.ask.kind === "buy" && value(squareOfStar(p.ask.star)) === v;
        return ok
          ? [v, HAND.starAsset, Math.floor((v * HAND.starAsset) / 1000)]
          : [Number.NaN];
      }
      case "result": {
        // 해설 차례: 나, 컴퓨터(「푸른 별 관측 주간」만 둘)
        const seat = results++;
        if (!p || (p.ask.kind !== "card" && p.ask.kind !== "gap"))
          return [Number.NaN];
        return [handCard(p.scene, p.ask.card, seat)];
      }
      case "gap":
        return p ? [handAmount(p)] : [Number.NaN];
      case "change": {
        if (p?.ask.kind !== "buy") return [Number.NaN];
        // 해설 차례: 사는 순간 자산 변화, 판이 끝날 때 자산 변화
        const sq = squareOfStar(p.ask.star);
        const mine = owned(p.scene, 0);
        const cash = p.scene.cash?.[0] ?? 1000;
        return changes++ === 0
          ? [
              handAssets(cash - value(sq), [...mine, sq]) -
                handAssets(cash, mine),
            ]
          : [handAmount(p)];
      }
      default:
        return [Number.NaN];
    }
  });
}

function factProblems(facts: readonly CardFact[], p: CardProblem | null) {
  const again = recount(facts, p);
  const problems: string[] = [];
  facts.forEach((fact, i) => {
    const values = again[i] ?? [];
    const text = cardFactText(fact.kind, fact.target, values);
    if (text !== fact.text || values.some((v, k) => v !== fact.values[k]))
      problems.push(`${fact.kind} ${fact.target}: ${fact.values} ≠ ${values}`);
  });
  return problems;
}

function strayNumbers(texts: readonly string[], facts: readonly CardFact[]) {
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
  it.each(each(CARD_PROBLEMS))(
    "%s: 사실마다 값을 손으로 다시 세면 같은 값·글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(each(CARD_PROBLEMS))(
    "%s: 질문·해설에 사실 밖 숫자가 없다",
    (_id, p) => {
      expect(strayNumbers([p.quiz.question, p.quiz.explain], p.facts)).toEqual(
        [],
      );
    },
  );

  it.each(CARD_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = CARD_PROBLEMS.find((x) => x.id === "mortgaged") as CardProblem;
    const i = p.facts.findIndex((f) => f.kind === "ly" && f.target === "Rigel");
    const j = p.facts.findIndex((f) => f.kind === "ly" && f.target === "Wezen");
    const swapped = p.facts.map((f, k) => {
      if (k !== i && k !== j) return f;
      const other = p.facts[k === i ? j : i] as CardFact;
      return {
        ...f,
        values: other.values,
        text: cardFactText(f.kind, f.target, other.values),
      };
    });
    expect(factProblems(swapped, p)).toHaveLength(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = CARD_PROBLEMS.find((x) => x.id === "line") as CardProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 완성하면 ✦50을 더 받아요.`], p.facts),
    ).toEqual([]);
    expect(
      strayNumbers([`${p.quiz.explain} 다음에는 ✦70을 받아요.`], p.facts),
    ).toEqual(["70"]);
  });
});

describe("배우는 사람이 글에 보인 값으로 셈해도 같은 답이 나온다", () => {
  it.each(each(cardProblems))(
    "%s: 해설에 보인 금액과 맞는 별 수(질문의 별 사실로 고름)를 곱하면 정답이다",
    (_id, p) => {
      if (p.ask.kind !== "card" && p.ask.kind !== "gap") return;
      const result = p.facts.filter((f) => f.kind === "result");
      const right = judge(p.scene, p.ask).values[p.quiz.answer];
      if (p.ask.kind === "gap")
        expect((result[0]?.values[0] ?? 0) - (result[1]?.values[0] ?? 0)).toBe(
          right,
        );
      else expect(result.at(-1)?.values[0]).toBe(right);
    },
  );

  it("사는 문제: 해설의 사는 순간 변화와 의뢰 덤을 더하면 판 끝 변화다", () => {
    const p = CARD_PROBLEMS.find((x) => x.ask.kind === "buy") as CardProblem;
    const [now, end] = p.facts.filter((f) => f.kind === "change");
    const bonus = p.facts.filter((f) => f.kind === "bonus").at(-1);
    expect((now?.values[0] ?? 0) + (bonus?.values[0] ?? 0)).toBe(
      end?.values[0],
    );
  });
});

/* ───────────── 단원 하나만 보고 풀기 ───────────── */

const explainText = CARD_EXPLAINS.flatMap((e) => e.step.body).join("\n");

const CONCEPT_RULE: Record<Concept, RegExp> = {
  magnitude: /\*\*등급\*\*\(숫자가 작을수록 밝고/,
  perSeat: /푸른 별을 하나라도 가진 사람은 공문을 편 사람이 아니어도 누구나/,
  mortgaged:
    /별 사실로 셈하는 공문과 별자리 공문에서는 \*\*맡긴 별\*\*도 내 별로 함께 세요/,
  lineComplete: /완성한 별자리에는 그 대신 ✦50을 줘요/,
  seasonComplete: /계절이 이름인 의뢰서는 그 계절 별자리 하나를 완성해야 해요/,
  distinctGroups: /한 별자리에 별을 여럿 가져도 하나로 세요/,
  requestBonus: /이루었으면 우주국이 ✦150을 줘요/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(CONCEPT_RULE))(
    "개념 %s: 그 규칙이 이 단원 설명 글에 있다",
    (_c, rule) => {
      expect(explainText).toMatch(rule);
    },
  );

  it("의뢰 보기 「받아요」의 덤이 설명의 덤과 같다", () => {
    expect(REQUEST_OPTIONS[1]).toContain(`✦${HAND.bonus}`);
  });
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...CARD_EXPLAINS.flatMap((e) => e.step.body),
        ...CARD_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});
