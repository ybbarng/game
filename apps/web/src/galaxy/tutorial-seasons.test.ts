// 고급 「제철·달의 길·유성우」(docs/60-curriculum-galaxy.md 2절 고급).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 답이 손으로 센 계절·달·이용료(docs/48 2-2·2-12·15-5, 엔진 코드를 쓰지 않음)와 같은지,
// 내 차례에 어떤 길(주사위·공문·혜성·더블)로 가도 다음 차례의 계절·달·유성우와 이용료가 정답과 같은지(엔진 stepWithDice·step),
// 실제 판에서 컴퓨터가 그 별에 멈추면 정답만큼 내는지, 문제마다 가르치는 개념 하나만 모르는 풀이로는 답이 달라지는지,
// 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import {
  type Action,
  activeCards,
  type GalaxyState,
  type GameEvent,
  rentOf,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import { GALAXY_LESSONS } from "./tutorial";
import {
  type BoardScene,
  sceneFacts,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";
import {
  CONCEPT_VARIANT,
  type Concept,
  gainOf,
  judge,
  momentFacts,
  nextRoundOf,
  SEASONS_LESSON,
  SKY_EXPLAINS,
  SKY_PROBLEMS,
  type SkyFact,
  type SkyProblem,
  skyFactText,
} from "./tutorial-seasons";

/* ───────────── 손으로 세는 규칙(docs/48 2-2·2-12·15-5, 엔진 코드를 쓰지 않는다) ───────────── */

const HAND = {
  single: 200,
  pair: 300,
  complete: 400,
  level2: 900,
  seasonal: 1500,
  seasonalMin: 10,
  meteor: 2000,
  moon: 500,
  moonStart: 16,
  meteorRounds: 2,
  unit: 10,
};
const TURNS: Record<number, number> = { 2: 36, 4: 20 };
const SIZE = 32;

const players = (scene: BoardScene) => scene.players ?? 2;
const limitOf = (scene: BoardScene) => TURNS[players(scene)] ?? 0;
const value = (sq: number) => TUTORIAL_BOARD.squares[sq]?.star?.value ?? 0;
const groupOf = (sq: number) => TUTORIAL_BOARD.squares[sq]?.star?.group ?? -1;
const homeOf = (g: number) => TUTORIAL_BOARD.groups[g]?.home ?? -1;

/** 10 단위 반올림(0.5는 올림), 천분율을 차례로 곱한 값 */
function r10(x: number, ...pms: number[]): number {
  let num = x;
  let den = 1;
  for (const p of pms) {
    num *= p;
    den *= 1000;
  }
  return Math.floor((num + 5 * den) / (10 * den)) * 10;
}

/** 손 셈 계절: 판 길이를 넷으로 나눈 구간(가을 0 → 여름 3) */
const handSeason = (scene: BoardScene, round: number) =>
  Math.min(3, Math.floor(((round - 1) * 4) / limitOf(scene)));
/** 손 셈 다음 차례의 돌림: 내가 돌림의 마지막 자리면 다음 돌림 */
const handNextRound = (scene: BoardScene) =>
  (scene.round ?? 1) + (scene.last ? 1 : 0);
/** 손 셈 달 자리: 처음 관측지에서 차례를 마칠 때마다 한 칸 */
function handMoon(scene: BoardScene, next: boolean): number {
  const n = players(scene);
  const done =
    ((scene.round ?? 1) - 1) * n + (scene.last ? n - 1 : 0) + (next ? 1 : 0);
  return (HAND.moonStart + done) % SIZE;
}
/** 손 셈 유성우: 켠 판의 마지막 두 차례 */
const handMeteor = (scene: BoardScene, round: number) =>
  scene.meteor === true && round > limitOf(scene) - HAND.meteorRounds;

/** 손 셈 이용료의 셈 단계(0 정거장만, 1 제철·유성우까지, 2 달까지) */
function handRent(
  sq: number,
  level: number,
  owned: number,
  season: number | null,
  meteor: boolean,
  moon: number,
  stage = 2,
): number {
  const rate =
    level >= 2
      ? HAND.level2
      : owned >= 3
        ? HAND.complete
        : owned >= 2
          ? HAND.pair
          : HAND.single;
  const plain = Math.max(10, r10(value(sq), rate));
  if (stage === 0) return plain;
  let v = plain;
  if (meteor) v = r10(plain, HAND.meteor);
  else if (season !== null && homeOf(groupOf(sq)) === season)
    v = Math.max(plain + HAND.seasonalMin, r10(value(sq), rate, HAND.seasonal));
  if (stage === 1) return v;
  return groupOf(moon) === groupOf(sq) ? Math.max(10, r10(v, HAND.moon)) : v;
}

const sceneLevel = (scene: BoardScene, sq: number) =>
  scene.stars?.find((s) => s.square === sq)?.level ?? 1;
const sceneOwned = (scene: BoardScene, sq: number) =>
  (scene.stars ?? []).filter(
    (s) => s.owner === 0 && groupOf(s.square) === groupOf(sq),
  ).length;

/** 손 셈: 다음 차례에 컴퓨터가 그 별에 멈추면 내는 이용료(올린 단 `up`만큼 더해) */
function handNextRent(scene: BoardScene, sq: number, up = 0): number {
  const round = handNextRound(scene);
  return handRent(
    sq,
    sceneLevel(scene, sq) + up,
    sceneOwned(scene, sq),
    handSeason(scene, round),
    handMeteor(scene, round),
    handMoon(scene, true),
  );
}

/** 손 셈 정답 */
function handAnswer(p: SkyProblem): number {
  const ask = p.ask;
  if (ask.kind === "season") return handSeason(p.scene, handNextRound(p.scene));
  if (ask.kind === "rent") return handNextRent(p.scene, squareOfStar(ask.star));
  const [a, b] = ask.stars.map((id) => {
    const sq = squareOfStar(id);
    return handNextRent(p.scene, sq, 1) - handNextRent(p.scene, sq);
  }) as [number, number];
  return a > b ? 0 : b > a ? 1 : 2;
}

const each = (list: readonly SkyProblem[]) =>
  list.map((p) => [p.id, p] as const);
const rentProblems = SKY_PROBLEMS.filter((p) => p.ask.kind === "rent");
const pickProblems = SKY_PROBLEMS.filter((p) => p.ask.kind === "pick");
const targets = (p: SkyProblem): string[] =>
  p.ask.kind === "rent"
    ? [p.ask.star]
    : p.ask.kind === "pick"
      ? [...p.ask.stars]
      : [];

/* ───────────── 엔진으로 두어 보기 ───────────── */

function play(state: GalaxyState, seat: number, action: Action): GalaxyState {
  const r = step(state, seat, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/** 합·더블마다 하나씩(눈이 달라도 합과 더블이 같으면 같은 길) */
const OUTCOMES: [number, number][] = [];
for (let a = 1; a <= 6; a++)
  for (let b = a; b <= 6; b++)
    if (!OUTCOMES.some(([x, y]) => x + y === a + b && (x === y) === (a === b)))
      OUTCOMES.push([a, b]);

/** 멈춘 별은 사고, 사들이기는 넘긴다 */
function settle(state: GalaxyState): GalaxyState {
  let s = state;
  for (let guard = 0; guard < 4; guard++) {
    if (s.phase === "buy") s = play(s, 0, { type: "buy" });
    else if (s.phase === "takeover")
      s = play(s, 0, { type: "declineTakeover" });
    else break;
  }
  return s;
}

/**
 * 내 차례의 모든 길(주사위 합·더블 갈래마다, 공문 칸에서는 이 판의 공문마다, 혜성 굴림·더블 다시 굴림까지)을 엔진으로 따라가
 * 차례를 마친 뒤의 상태를 모은다. 멈춘 별은 사고(내가 완성한 별자리의 이용료는 바뀌지 않는다), 사들이기는 넘긴다.
 * 같은 (자리, 다음 할 일, 더블 수, 한 번 더, 소행성대, 별 주인)인 상태는 한 번만 따라간다. 별빛은 열쇠에 넣지 않는다:
 * 길마다 내 별빛이 가장 비싼 별 값 이상인지 확인해, 별빛 차이가 사기·빚 같은 갈래를 바꾸지 않음을 보인다.
 * 공문은 남은 더미 대신 이 판의 공문을 모두 펴 보아(이미 편 공문을 또 펴는 길까지) 실제 길보다 넓게 덮는다
 */
/** 판에서 가장 비싼 별 값 */
const MAX_PRICE = Math.max(
  ...TUTORIAL_BOARD.squares.map((s) => s.star?.value ?? 0),
);

function turnEnds(start: GalaxyState): GalaxyState[] {
  const cards = activeCards(TUTORIAL_BOARD);
  const seen = new Set<string>();
  const ends: GalaxyState[] = [];
  const visit = (s: GalaxyState) => {
    if (s.phase !== "turn" || s.turn.seat !== 0) throw new Error(s.phase);
    // 별빛이 가장 비싼 별 값보다 늘 많아, 별빛 차이는 갈 수 있는 길(사기·빚)을 바꾸지 않는다. 그래서 열쇠에서 별빛만 빼고,
    // 이 조건은 길마다 확인한다
    if ((s.cash[0] ?? 0) < MAX_PRICE) throw new Error(`별빛 ${s.cash[0]}`);
    const key = `${s.positions[0]}|${s.turn.next}|${s.turn.doubles}|${s.turn.again}|${s.jailed[0]}|${s.owners.join(",")}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (s.turn.next === "end") {
      ends.push(play(s, 0, { type: "end" }));
      return;
    }
    for (const dice of OUTCOMES) {
      const to = ((s.positions[0] ?? 0) + dice[0] + dice[1]) % SIZE;
      // 공문 칸이면 이 판의 공문마다 한 갈래. 남은 더미와 상관없이 모든 공문을 펴 보아 실제 길을 모두 덮는다
      // (이미 편 공문을 또 펴는 길도 들어가 실제보다 넓다)
      const decks =
        TUTORIAL_BOARD.squares[to]?.kind === "notice" ? cards : [null];
      for (const card of decks) {
        const from = card === null ? s : { ...s, deck: [card] };
        const r = stepWithDice(from, 0, dice);
        if (!r.ok) throw new Error(r.error);
        visit(settle(r.state));
      }
    }
  };
  visit(start);
  return ends;
}

/** 내가 공문 칸으로 굴려(공문은 모두 같은 값을 받는 5 보급선) 차례를 마친다 */
function endMyTurn(state: GalaxyState): GalaxyState {
  const at = state.positions[0] ?? 0;
  const notice = [4, 12, 20, 28].find((n) => {
    const k = (n - at + SIZE) % SIZE;
    return k >= 3 && k <= 11;
  });
  const k = ((notice ?? 0) - at + SIZE) % SIZE;
  const a = Math.max(1, k - 6);
  const r = stepWithDice({ ...state, deck: [5] }, 0, [a, k - a]);
  if (!r.ok) throw new Error(r.error);
  return play(settle(r.state), 0, { type: "end" });
}

/** 다음 차례 사람이 그 별 세 칸 뒤에서 1·2로 굴려 멈추면 내는 이용료 */
function landRent(state: GalaxyState, sq: number): number {
  const seat = state.turn.seat;
  const positions = [...state.positions];
  positions[seat] = (sq - 3 + SIZE) % SIZE;
  const r = stepWithDice({ ...state, positions }, seat, [1, 2]);
  if (!r.ok) throw new Error(r.error);
  return r.events
    .filter(
      (e): e is Extract<GameEvent, { type: "pay" }> =>
        e.type === "pay" && e.reason === "rent" && e.from === seat,
    )
    .reduce((t, e) => t + e.amount, 0);
}

describe("판정과 셈", () => {
  it("여섯 문제가 「제철·달의 길·유성우」 퀴즈로, 「별빛 얼마나 남길까」 바로 뒤 단원이다", () => {
    const ids = GALAXY_LESSONS.map((l) => l.id);
    expect(ids[ids.indexOf("reserve") + 1]).toBe("seasons");
    expect(SKY_PROBLEMS).toHaveLength(6);
    expect(SEASONS_LESSON.steps.filter((s) => s.kind === "quiz")).toEqual(
      SKY_PROBLEMS.map((p) => p.quiz),
    );
  });

  it.each(each(SKY_PROBLEMS))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이고, 손으로 센 계절·달·이용료와 같다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(p.quiz.answer).toBe(answer);
      expect(p.quiz.options).toHaveLength(values.length);
      const hand = handAnswer(p);
      if (p.ask.kind === "rent") expect(values[answer]).toBe(hand);
      else expect(answer).toBe(hand);
    },
  );

  it.each(each(SKY_PROBLEMS))(
    "%s: 장면의 달 자리와 다음 차례의 계절·달·유성우가 손 셈과 같다",
    (_id, p) => {
      expect(sceneState(p.scene).moon).toBe(handMoon(p.scene, false));
      const m = momentFacts(p.scene);
      const round = handNextRound(p.scene);
      expect(nextRoundOf(p.scene)).toBe(round);
      expect(m.season).toBe(handSeason(p.scene, round));
      expect(m.meteor).toBe(handMeteor(p.scene, round));
      expect(m.moon).toBe(handMoon(p.scene, true));
    },
  );

  it.each(each(SKY_PROBLEMS))(
    "%s: 내 차례에 어떤 길(주사위·공문·혜성·더블)로 가도, 차례를 마친 뒤 다음 차례의 계절·달·유성우와 그 별 이용료가 판정과 같다",
    (_id, p) => {
      const ends = turnEnds(sceneState(p.scene));
      expect(ends.length).toBeGreaterThan(20);
      const m = momentFacts(p.scene);
      for (const s of ends) {
        expect(s.phase).toBe("turn");
        expect(s.turn.seat).toBe(1);
        expect(s.round).toBe(nextRoundOf(p.scene));
        expect([s.season, s.meteor, s.moon]).toEqual([
          m.season,
          m.meteor,
          m.moon,
        ]);
        for (const id of targets(p)) {
          const sq = squareOfStar(id);
          expect(rentOf(s, sq)).toBe(rentOf(m, sq));
        }
      }
    },
  );

  it.each(each(rentProblems))(
    "%s: 실제 판에서 내 차례를 마친 뒤 컴퓨터가 그 별에 멈추면 정답만큼 낸다",
    (_id, p) => {
      if (p.ask.kind !== "rent") return;
      const s = endMyTurn(sceneState(p.scene));
      const paid = landRent(s, squareOfStar(p.ask.star));
      expect(paid).toBe(judge(p.scene, p.ask).values[p.quiz.answer]);
    },
  );

  it.each(each(pickProblems))(
    "%s: 실제 판에서 이번 차례에 그 별을 2단으로 올리고 차례를 마치면, 컴퓨터가 멈출 때 이용료가 판정만큼 는다",
    (_id, p) => {
      if (p.ask.kind !== "pick") return;
      for (const id of p.ask.stars) {
        const sq = squareOfStar(id);
        const start = sceneState(p.scene);
        const before = landRent(endMyTurn(start), sq);
        const raised = play(start, 0, { type: "build", square: sq });
        const after = landRent(endMyTurn(raised), sq);
        expect(after - before).toBe(gainOf(p.scene, id));
      }
    },
  );

  it("공문 「계절 바꾸기」로 오면 이용료가 반값이라(유성우 문제에서 오답 보기 ✦70과 같다), 질문은 주사위로 굴려 멈출 때로 좁힌다", () => {
    const p = SKY_PROBLEMS.find((x) => x.id === "meteor-last") as SkyProblem;
    const s = endMyTurn(sceneState(p.scene));
    const seat = s.turn.seat;
    const positions = [...s.positions];
    positions[seat] = 1; // 1·2로 굴려 공문 칸(4)에 멈추고, 「계절 바꾸기」가 다음 변 첫 별 베텔게우스로 보낸다
    const r = stepWithDice({ ...s, positions, deck: [14] }, seat, [1, 2]);
    if (!r.ok) throw new Error(r.error);
    expect(r.state.positions[seat]).toBe(squareOfStar("Betelgeuse"));
    const paid = r.events
      .filter(
        (e): e is Extract<GameEvent, { type: "pay" }> =>
          e.type === "pay" && e.reason === "rent" && e.from === seat,
      )
      .reduce((t, e) => t + e.amount, 0);
    expect(paid).toBe(70);
    expect(landRent(s, squareOfStar("Betelgeuse"))).toBe(140);
    for (const q of SKY_PROBLEMS.filter((x) => x.ask.kind !== "season"))
      expect(q.quiz.question).toContain("주사위로 굴려");
  });

  it("「다음 돌림」 문제의 다음 차례는 돌림이 바뀌고, 「이 돌림」 문제는 같은 돌림이다(시험이 돌림 경계를 잡는다)", () => {
    for (const p of SKY_PROBLEMS) {
      const s = endMyTurn(sceneState(p.scene));
      expect(s.round).toBe((p.scene.round ?? 1) + (p.scene.last ? 1 : 0));
    }
    const moon = SKY_PROBLEMS.find((p) => p.id === "moon") as SkyProblem;
    expect(moon.scene.last).toBeUndefined();
  });
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("문제가 가르치는 개념 때문에 풀린다", () => {
  it.each(each(SKY_PROBLEMS))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않고, 그 풀이가 고를 보기가 있다",
    (_id, p) => {
      const right = judge(p.scene, p.ask);
      const wrong = judge(p.scene, p.ask, CONCEPT_VARIANT[p.concept]).answer;
      expect(wrong).not.toBe(right.answer);
      expect(wrong).toBeGreaterThanOrEqual(0);
      expect(wrong).toBeLessThan(right.values.length);
    },
  );

  it("가르치는 개념 여섯을 모두 문제로 묻는다", () => {
    expect([...new Set(SKY_PROBLEMS.map((p) => p.concept))].sort()).toEqual(
      (Object.keys(CONCEPT_VARIANT) as Concept[]).slice().sort(),
    );
  });

  it("단원의 중심 개념(남이 멈출 차례의 계절·달·유성우로 셈한다)을 모르는 풀이는 문제의 절반 넘게 틀린다", () => {
    const misses = SKY_PROBLEMS.filter(
      (p) => judge(p.scene, p.ask, "now").answer !== p.quiz.answer,
    ).length;
    expect(misses * 2).toBeGreaterThan(SKY_PROBLEMS.length);
  });

  it("정답 보기 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)", () => {
    for (const i of [0, 1, 2, 3]) {
      const c = SKY_PROBLEMS.filter((p) => p.quiz.answer === i).length;
      expect(c * 2).toBeLessThanOrEqual(SKY_PROBLEMS.length);
    }
  });

  const SHORTCUTS: Record<string, (p: SkyProblem) => number> = {
    "늘 첫 보기": () => 0,
    "늘 마지막 보기": (p) => p.quiz.options.length - 1,
    "늘 그림의 지금 계절": (p) =>
      p.ask.kind === "season" ? (sceneFacts(p.scene).season ?? 0) : 0,
  };
  it.each(Object.keys(SHORTCUTS))(
    "어림짐작 「%s」은 문제를 3분의 1 넘게 틀린다",
    (name) => {
      const pick = SHORTCUTS[name] as (p: SkyProblem) => number;
      const misses = SKY_PROBLEMS.filter(
        (p) => pick(p) !== p.quiz.answer,
      ).length;
      expect(misses * 3).toBeGreaterThan(SKY_PROBLEMS.length);
    },
  );
});

describe("가름 폭: 견주는 값이 20% 넘게 다르다", () => {
  const apart = (a: number, b: number) =>
    Math.abs(a - b) > 0.2 * Math.max(Math.abs(a), Math.abs(b));

  it.each(each(rentProblems))("%s: 이용료 보기끼리", (_id, p) => {
    const { values } = judge(p.scene, p.ask);
    for (let i = 1; i < values.length; i++)
      expect(apart(values[i - 1] ?? 0, values[i] ?? 0), `${values}`).toBe(true);
  });

  it.each(each(pickProblems))(
    "%s: 두 별의 느는 이용료가 같거나 20% 넘게 다르다(맞는 풀이와 개념을 모르는 풀이 모두)",
    (_id, p) => {
      if (p.ask.kind !== "pick") return;
      for (const v of [undefined, CONCEPT_VARIANT[p.concept]]) {
        const [a, b] = p.ask.stars.map((s) => gainOf(p.scene, s, v)) as [
          number,
          number,
        ];
        expect(a === b || apart(a, b), `${a}, ${b}`).toBe(true);
      }
    },
  );
});

/* ───────────── 글 속 숫자 ───────────── */

/** 사실의 값을 손으로 다시 센다(문제 사실은 그 문제 장면으로) */
function recount(fact: SkyFact, p: SkyProblem | null): number[] {
  const [a = 0, b = 0] = fact.values;
  const t = fact.target;
  const scene = p?.scene;
  switch (fact.kind) {
    case "round":
      if (t === "meteor")
        return [(TURNS[2] ?? Number.NaN) - HAND.meteorRounds + 1];
      if (!scene) return [Number.NaN];
      return [t === "next" ? handNextRound(scene) : (scene.round ?? 1)];
    case "turns":
      return [TURNS[Number(t)] ?? Number.NaN];
    case "period":
      return [(TURNS[Number(t)] ?? 0) / 4];
    case "span": {
      if (!scene) return [Number.NaN];
      const s = handSeason(scene, handNextRound(scene));
      const period = limitOf(scene) / 4;
      return [s, s * period + 1, (s + 1) * period];
    }
    case "pct":
    case "times":
      return [HAND[t as keyof typeof HAND] ?? Number.NaN];
    case "plus":
      return [HAND.seasonalMin];
    case "unit":
      return [HAND.unit];
    case "seat":
      // 내가 돌림의 마지막 자리(0)면 다음 돌림 첫 차례는 내 다음 자리 1이다
      return scene?.last ? [1] : [Number.NaN];
    case "price":
      return [value(squareOfStar(t))];
    case "level": {
      if (t === "first") return [1];
      if (t === "second") return [2];
      const mine = new Set(
        (scene?.stars ?? [])
          .filter((s) => s.owner === 0)
          .map((s) => s.level ?? 1),
      );
      const base = mine.size === 1 ? ([...mine][0] ?? Number.NaN) : Number.NaN;
      return [t === "up" ? base + 1 : base];
    }
    case "rent":
    case "gain": {
      if (!scene) return [Number.NaN];
      const sq = squareOfStar(t);
      // 단은 지금 단이거나 한 단 올린 단이고, 별 수·돌림·달·유성우는 손 셈 그대로다
      const level = fact.values[1] ?? 0;
      const up = level - sceneLevel(scene, sq);
      if (up !== 0 && up !== 1) return [Number.NaN];
      const round = handNextRound(scene);
      const ctx = [
        level,
        sceneOwned(scene, sq),
        round,
        handMoon(scene, true),
        handMeteor(scene, round) ? 1 : 0,
      ];
      if (fact.kind === "gain")
        return [handNextRent(scene, sq, 1) - handNextRent(scene, sq), ...ctx];
      const stage = fact.values[6] ?? 2;
      return [
        handRent(
          sq,
          level,
          sceneOwned(scene, sq),
          handSeason(scene, round),
          handMeteor(scene, round),
          handMoon(scene, true),
          stage,
        ),
        ...ctx,
        stage,
      ];
    }
    default:
      return [a, b];
  }
}

function factProblems(facts: readonly SkyFact[], p: SkyProblem | null) {
  const problems: string[] = [];
  for (const fact of facts) {
    const again = recount(fact, p);
    const text = skyFactText(fact.kind, fact.target, again);
    if (text !== fact.text || again.some((v, i) => v !== fact.values[i]))
      problems.push(`${fact.kind} ${fact.target}: ${fact.values} ≠ ${again}`);
  }
  return problems;
}

function strayNumbers(texts: readonly string[], facts: readonly SkyFact[]) {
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
  it.each(each(SKY_PROBLEMS))(
    "%s: 사실마다 값을 손으로 다시 세면 같은 값·글 조각이 나온다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
    },
  );

  it.each(each(SKY_PROBLEMS))(
    "%s: 질문·해설에 사실 밖 숫자가 없다",
    (_id, p) => {
      expect(strayNumbers([p.quiz.question, p.quiz.explain], p.facts)).toEqual(
        [],
      );
    },
  );

  it.each(SKY_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = SKY_PROBLEMS.find((x) => x.id === "next-season") as SkyProblem;
    const gains = p.facts
      .map((f, i) => [f, i] as const)
      .filter(([f]) => f.kind === "gain");
    const [[g0, i0], [g1, i1]] = gains as [
      readonly [SkyFact, number],
      readonly [SkyFact, number],
    ];
    const swapped = p.facts.map((f, k) => {
      if (k === i0)
        return { ...g0, values: [g1.values[0] ?? 0, ...g0.values.slice(1)] };
      if (k === i1)
        return { ...g1, values: [g0.values[0] ?? 0, ...g1.values.slice(1)] };
      return f;
    });
    expect(factProblems(swapped, p)).toHaveLength(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = SKY_PROBLEMS.find((x) => x.id === "home") as SkyProblem;
    expect(
      strayNumbers([`${p.quiz.explain} 다음 돌림에는 ✦90을 내요.`], p.facts),
    ).toEqual(["90"]);
  });
});

describe("배우는 사람이 글에 보인 값으로 셈해도 같은 답이 나온다", () => {
  it.each(each(pickProblems))(
    "%s: 해설에 보인 1단·2단 이용료의 차이가 늘어난 값이고, 큰 쪽이 정답이다",
    (_id, p) => {
      if (p.ask.kind !== "pick") return;
      const shown = p.ask.stars.map((id) => {
        const rents = p.facts.filter(
          (f) => f.kind === "rent" && f.target === id,
        );
        const gain = p.facts.find((f) => f.kind === "gain" && f.target === id);
        expect(rents).toHaveLength(2);
        const diff = (rents[1]?.values[0] ?? 0) - (rents[0]?.values[0] ?? 0);
        expect(gain?.values[0]).toBe(diff);
        return diff;
      }) as [number, number];
      const [a, b] = shown;
      expect(a > b ? 0 : b > a ? 1 : 2).toBe(p.quiz.answer);
    },
  );

  it.each(each(rentProblems))(
    "%s: 해설의 마지막 이용료가 정답 보기다",
    (_id, p) => {
      const rents = p.facts.filter((f) => f.kind === "rent");
      expect(p.quiz.options[p.quiz.answer]).toBe(rents.at(-1)?.text);
    },
  );
});

/* ───────────── 단원 하나만 보고 풀기, 그림 ───────────── */

const explainText = SKY_EXPLAINS.flatMap((e) => e.step.body).join("\n");

const CONCEPT_RULE: Record<Concept, RegExp> = {
  home: /제철은 별이 놓인 변이 아니라 별자리로 정해서/,
  period: /둘이면 9차례마다, 넷이면 5차례마다 계절이 바뀌어요/,
  moonStep: /달은 누구든 차례를 마칠 때마다 한 칸씩 가요/,
  nextSeason: /남이 멈출 때는 계절이 바뀌어 있을 수 있어요/,
  meteorLastTwo: /마지막 두 차례를 하는 동안/,
  meteorReplaces:
    /제철을 셈하지 않고, 정거장만 본 이용료\([^)]*\)의 2배를 내요/,
};

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  it.each(Object.entries(CONCEPT_RULE))(
    "개념 %s: 그 규칙이 이 단원 설명 글에 있다",
    (_c, rule) => {
      expect(explainText).toMatch(rule);
    },
  );

  it("계절마다 제철인 별자리 둘을 설명에 모두 적는다", () => {
    for (const g of TUTORIAL_BOARD.groups) expect(explainText).toContain(g.ko);
  });

  it.each(each(SKY_PROBLEMS))(
    "%s: 질문이 말한 계절·달 자리·별이 판 그림과 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      expect(p.scene.sky).toBe(true);
      for (const id of targets(p)) {
        const sq = squareOfStar(id);
        expect(state.owners[sq]).toBe(0);
        expect(p.scene.marked).toContain(sq);
      }
      const q = p.quiz.question;
      const names = ["가을", "겨울", "봄", "여름"];
      if (q.includes("지금은 "))
        expect(q).toContain(`지금은 ${names[state.season ?? 0]}`);
      if (q.includes("다음 돌림부터 "))
        expect(q).toContain(
          `다음 돌림부터 ${names[handSeason(p.scene, handNextRound(p.scene))]}`,
        );
      if (q.includes("달은 관측지에")) expect(state.moon).toBe(16);
      if (q.includes("다음 차례에 달은 ")) {
        const sq = handMoon(p.scene, true);
        const name =
          TUTORIAL_BOARD.squares[sq]?.star?.star.ko ??
          (TUTORIAL_BOARD.squares[sq]?.kind === "notice" ? "공문" : "?");
        const said = q.split("다음 차례에 달은 ")[1]?.split("에 있어요")[0];
        expect(said).toContain(name);
      }
      // 질문에 나온 내 별은 모두 별자리 이름과 함께 나온다
      for (const id of targets(p)) {
        const star = TUTORIAL_BOARD.squares[squareOfStar(id)]?.star;
        const group = TUTORIAL_BOARD.groups[star?.group ?? -1]?.ko ?? "";
        expect(q).toContain(`${group}의 ${star?.star.ko}`);
      }
      expect(q).toContain(p.scene.players === 4 ? "넷이서" : "둘이서");
      expect(q.includes("유성우의 밤을 켠")).toBe(p.scene.meteor === true);
    },
  );
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다", () => {
    expect(
      toneProblems([
        ...SKY_EXPLAINS.flatMap((e) => e.step.body),
        ...SKY_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});
