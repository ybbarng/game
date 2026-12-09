// 고급 「봉투 입찰 값 매기기」·「막기」(docs/60-curriculum-galaxy.md 2절 고급 표).
// 퀴즈 정답이 판정 함수(judge)의 답인지, 그 셈이 손으로 센 값과 엔진 규칙(봉투 입찰·사들이기·맡기기를 step으로 실제로 해 본 결과)에
// 맞는지, 셈의 가정(판 전체 평균 칸 밟힘)을 빼고 우주선 자리에서 정확히 세도 정답이 같은지, 개념을 모르면 답이 달라지는지,
// 글 속 숫자가 모두 대상 이름과 묶인 사실이고 다시 세면 같은지 본다.

import { galaxyExpertBot, landingsFrom } from "@game/galaxy-ai";
import {
  type Action,
  assetsOf,
  BOARD_SIZE,
  bidCommitment,
  bidSalt,
  type GalaxyState,
  isComplete,
  NUMBERS,
  rentOf,
  step,
  stepWithDice,
  viewOf,
} from "@game/galaxy-engine";
import { createRng } from "@game/mighty-engine";
import { describe, expect, it } from "vitest";

import { toneProblems } from "@/study/tone";

import BENCH from "./completion-bench.json";
import { GALAXY_LESSONS } from "./tutorial";
import {
  AFTER_TAKE_OPTIONS,
  type Ask,
  AUCTION_EXPLAINS,
  AUCTION_PROBLEMS,
  type AuctionFact,
  type AuctionProblem,
  type AuctionRule,
  auctionFactText,
  auctionTargetName,
  BID_LESSON,
  breakEvenOf,
  buyersAfterPass,
  CONCEPT_VARIANT,
  isAmount,
  judge,
  PASS_OPTIONS,
  SURE_OPTIONS,
  TAKE_OPTIONS,
} from "./tutorial-auction";
import {
  type BoardScene,
  boardStar,
  sceneState,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";
import { outlookOf, STRATEGY_RATE } from "./tutorial-strategy";

/* ───────────── 손으로 세는 규칙(엔진 셈 코드를 쓰지 않는다, docs/48 2-2·2-7·2-8·2-10) ───────────── */

const HAND_LIMIT = 20;
const HAND_OPPONENTS = 3;
const handRemaining = (round: number) => HAND_LIMIT - round + 1;
const handTurns = (round: number) => HAND_OPPONENTS * handRemaining(round);
const HAND_RENT = { single: 0.2, pair: 0.3, complete: 0.4 } as const;
const HAND_RULE: Record<AuctionRule, number> = {
  starAsset: 800,
  single: 200,
  pair: 300,
  completeShare: 400,
  takeover: 1500,
  mortgage: 500,
  unmortgage: 550,
};
/** 10 단위 반올림(5는 올림) */
const roundTen = (x: number) =>
  Math.floor(Math.round(x * 1000) / 10000 + 0.5) * 10;

const starOn = (sq: number) => {
  const s = TUTORIAL_BOARD.squares[sq]?.star;
  if (!s) throw new Error(`별 칸이 아니다: ${sq}`);
  return s;
};
const groupOf = (sq: number) => TUTORIAL_BOARD.groups[starOn(sq).group];
/** 완성 덤(가장 밝은 별의 덤을 뺀 별자리 기본 값) */
const handBonus = (sq: number) => groupOf(sq)?.base ?? 0;

type HandBoard = Map<number, { owner: number; mortgaged: boolean }>;
const handBoard = (scene: BoardScene): HandBoard =>
  new Map(
    (scene.stars ?? []).map((s) => [
      s.square,
      { owner: s.owner, mortgaged: s.mortgaged ?? false },
    ]),
  );

function handRate(board: HandBoard, sq: number): number {
  const s = board.get(sq);
  if (!s) return 0;
  const group = groupOf(sq)?.squares ?? [];
  const owned = group.filter((x) => board.get(x)?.owner === s.owner).length;
  return owned === group.length
    ? HAND_RENT.complete
    : owned === 2
      ? HAND_RENT.pair
      : HAND_RENT.single;
}
const handRent = (board: HandBoard, sq: number) =>
  !board.get(sq) || board.get(sq)?.mortgaged
    ? 0
    : Math.max(10, roundTen(starOn(sq).value * handRate(board, sq)));

/** 자리 `seat`이 별을 얻으면 바뀌는 그 사람 별 이용료 */
function handChanges(scene: BoardScene, seat: number, star: string) {
  const before = handBoard(scene);
  const after: HandBoard = new Map(before);
  after.set(squareOfStar(star), { owner: seat, mortgaged: false });
  const out: { square: number; from: number; to: number }[] = [];
  for (const [sq, s] of after) {
    if (s.owner !== seat) continue;
    const from = before.get(sq)?.owner === seat ? handRent(before, sq) : 0;
    const to = handRent(after, sq);
    if (from !== to) out.push({ square: sq, from, to });
  }
  return { before, after, changes: out.sort((a, b) => a.square - b.square) };
}

/** 손으로 센 「얻으면」 셈: 바뀌는 자산(별 값에 살 때), 받을 이용료 */
function handGain(scene: BoardScene, seat: number, star: string) {
  const sq = squareOfStar(star);
  const value = starOn(sq).value;
  const kept = (value * HAND_RULE.starAsset) / 1000;
  const { after, changes } = handChanges(scene, seat, star);
  const completes = (groupOf(sq)?.squares ?? []).every(
    (x) => after.get(x)?.owner === seat,
  );
  const bonus = completes ? handBonus(sq) : 0;
  const perTurn = changes.reduce(
    (t, c) => t + (c.to - c.from) * (STRATEGY_RATE[c.square] ?? 0),
    0,
  );
  const income = perTurn * handTurns(scene.round ?? 1);
  return { kept, bonus, income, net: kept - value + bonus + income };
}

/** 손으로 센 맡기기 셈: 줄어드는 자산, 받지 못할 이용료 */
function handShield(scene: BoardScene, star: string) {
  const sq = squareOfStar(star);
  const value = starOn(sq).value;
  const kept = (value * HAND_RULE.starAsset) / 1000;
  const cash = (value * HAND_RULE.mortgage) / 1000;
  const left = kept - Math.ceil((value * HAND_RULE.unmortgage) / 1000);
  const rent = handRent(handBoard(scene), sq);
  const lost = rent * (STRATEGY_RATE[sq] ?? 0) * handTurns(scene.round ?? 1);
  return { kept, cash, left, drop: kept - cash - left, rent, lost };
}

/** 손으로 센 값 문제의 값 */
function handAmount(p: AuctionProblem): number {
  const a = p.ask;
  if (a.kind === "breakEven") {
    const g = handGain(p.scene, 0, a.star);
    return g.kept + g.bonus + g.income;
  }
  if (a.kind === "rivalGain") return handGain(p.scene, a.seat, a.star).net;
  if (a.kind === "shieldCost") {
    const h = handShield(p.scene, a.star);
    return h.drop + h.lost;
  }
  throw new Error("값 문제가 아니다");
}

const amounts = AUCTION_PROBLEMS.filter((p) => isAmount(p.ask));
const byId = (id: string) =>
  AUCTION_PROBLEMS.find((p) => p.id === id) as AuctionProblem;
const starOf = (ask: Ask) =>
  "star" in ask ? ask.star : ask.kind === "which" ? ask.stars[0] : "";

/* ───────────── 엔진으로 해 보기 ───────────── */

function must(state: GalaxyState, seat: number, action: Action) {
  const r = step(state, seat, action);
  if (!r.ok) throw new Error(`${action.type}: ${r.error}`);
  return r.state;
}

/** 자리 `seat`이 별 `star`에 멈춰 사기 창을 받은 상태(엔진 시험 도우미와 같은 꼴) */
function standingOn(scene: BoardScene, seat: number, star: string) {
  return standingIn(sceneState(scene), seat, star);
}

function standingIn(base: GalaxyState, seat: number, star: string) {
  const positions = [...base.positions];
  positions[seat] = squareOfStar(star);
  return {
    ...base,
    positions,
    phase: "buy" as const,
    turn: { ...base.turn, seat, next: "end" as const },
  };
}

/** 넘긴 뒤 모두가 값을 적어 공개한 결과 */
function runAuction(state: GalaxyState, passer: number, bids: number[]) {
  let s = must(state, passer, { type: "pass" });
  const index = s.auction?.index ?? 0;
  const saltOf = (seat: number) => bidSalt(s.keys[seat] ?? "", index);
  for (const [seat, v] of bids.entries())
    s = must(s, seat, {
      type: "bid",
      hash: bidCommitment(index, v, saltOf(seat)),
    });
  for (const [seat, v] of bids.entries())
    s = must(s, seat, { type: "bidReveal", value: v, salt: saltOf(seat) });
  return s;
}

/** 자리 `seat`이 세 칸 뒤에서 1·2로 굴려 별에 멈춘 상태 */
function rolledOnto(state: GalaxyState, seat: number, star: string) {
  const sq = squareOfStar(star);
  const positions = [...state.positions];
  positions[seat] = (sq - 3 + BOARD_SIZE) % BOARD_SIZE;
  const r = stepWithDice(
    { ...state, positions, turn: { ...state.turn, seat }, phase: "turn" },
    seat,
    [1, 2],
  );
  if (!r.ok) throw new Error(r.error);
  expect(r.state.positions[seat]).toBe(sq);
  return r.state;
}

/* ───────────── 판정 ───────────── */

describe("판정과 셈", () => {
  it("「봉투 입찰 값 매기기」 일곱, 「막기」 여덟 문제가 그 단원 퀴즈로 들어 있고, 「막기」 끝에 미션이 있다", () => {
    const bid = AUCTION_PROBLEMS.filter((p) => p.lesson === "bid");
    const block = AUCTION_PROBLEMS.filter((p) => p.lesson === "block");
    expect([bid.length, block.length]).toEqual([7, 8]);
    for (const [id, list] of [
      ["bid", bid],
      ["block", block],
    ] as const) {
      const lesson = GALAXY_LESSONS.find((l) => l.id === id);
      expect(lesson?.steps.filter((s) => s.kind === "quiz")).toEqual(
        list.map((p) => p.quiz),
      );
    }
    expect(BID_LESSON.steps.some((s) => s.kind === "mission")).toBe(false);
    const blockLesson = GALAXY_LESSONS.find((l) => l.id === "block");
    expect(blockLesson?.steps.at(-1)?.kind).toBe("mission");
  });

  it.each(AUCTION_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 퀴즈 정답과 보기는 판정 함수(judge)가 낸 것이다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(p.quiz.answer).toBe(answer);
      if (isAmount(p.ask))
        expect(p.quiz.options).toEqual(values.map((v) => `✦${v}`));
      const fixed = {
        tie: ["나", "컴퓨터 1", "컴퓨터 2", "컴퓨터 3"],
        sure: SURE_OPTIONS,
        pass: PASS_OPTIONS,
        take: TAKE_OPTIONS,
        afterTake: AFTER_TAKE_OPTIONS,
      } as Record<string, string[]>;
      if (fixed[p.ask.kind]) expect(p.quiz.options).toEqual(fixed[p.ask.kind]);
      expect(answer).toBeGreaterThanOrEqual(0);
      expect(answer).toBeLessThan(p.quiz.options.length);
    },
  );

  it.each(amounts.map((p) => [p.id, p] as const))(
    "%s: 값이 손으로 센 셈(자산에 잡히는 값·덤·이용료 × 멈추는 평균 × 남은 상대 차례)과 같다",
    (_id, p) => {
      const { answer, values } = judge(p.scene, p.ask);
      expect(values[answer]).toBe(Math.round(handAmount(p)));
    },
  );

  it.each(
    AUCTION_PROBLEMS.filter((p) => p.ask.kind === "breakEven").map(
      (p) => [p.id, p] as const,
    ),
  )(
    "%s: 본전 값은 「무엇을 살까」 셈으로 별 값에 사서 바뀌는 기대 자산 + 별 값이다",
    (_id, p) => {
      const star = starOf(p.ask);
      expect(breakEvenOf(p.scene, star)).toBeCloseTo(
        boardStar(star).value + outlookOf(p.scene, { type: "buy", star }).net,
        9,
      );
    },
  );
});

/* ───────────── 엔진으로 실제로 해 본다 ───────────── */

describe("엔진 규칙으로 실제로 해 보면 판정과 같다", () => {
  it.each(
    AUCTION_PROBLEMS.filter((p) => p.ask.kind === "breakEven").map(
      (p) => [p.id, p] as const,
    ),
  )(
    "%s: 넘겨 연 입찰에서 본전 값 아래 10 단위 값으로 사면 자산이 「자산에 잡히는 값 + 덤 − 낸 값」만큼 바뀐다",
    (_id, p) => {
      const star = starOf(p.ask);
      const g = handGain(p.scene, 0, star);
      const bid = Math.floor(breakEvenOf(p.scene, star) / 10) * 10;
      const state = standingOn(p.scene, 0, star);
      const before = assetsOf(state, 0);
      const after = runAuction(state, 0, [bid, 0, 0, 0]);
      expect(after.owners[squareOfStar(star)]).toBe(0);
      expect(assetsOf(after, 0) - before).toBe(g.kept + g.bonus - bid);
    },
  );

  it("rival: 컴퓨터 1이 레굴루스에 멈춰 사면 완성하고, 그 사람 자산이 셈만큼 바뀐다", () => {
    const p = byId("rival");
    const state = standingOn(p.scene, 1, "Regulus");
    const before = assetsOf(state, 1);
    const after = must(state, 1, { type: "buy" });
    expect(isComplete(after, 1, boardStar("Regulus").group)).toBe(true);
    const g = handGain(p.scene, 1, "Regulus");
    expect(assetsOf(after, 1) - before).toBe(
      g.kept - boardStar("Regulus").value + g.bonus,
    );
  });

  it("shield-cost: 굴리기 전에 리겔을 맡기면 자산이 셈만큼 줄고 리겔 이용료가 0이 된다", () => {
    const p = byId("shield-cost");
    const state = sceneState(p.scene);
    const sq = squareOfStar("Rigel");
    const after = must(state, 0, { type: "mortgage", square: sq });
    const h = handShield(p.scene, "Rigel");
    expect(assetsOf(state, 0) - assetsOf(after, 0)).toBe(h.drop);
    expect([rentOf(state, sq), rentOf(after, sq)]).toEqual([h.rent, 0]);
  });

  it.each(
    AUCTION_PROBLEMS.filter((p) => p.ask.kind === "tie").map(
      (p) => [p.id, p] as const,
    ),
  )("%s: 엔진 입찰 판정으로 사는 사람이 정답이다", (_id, p) => {
    if (p.ask.kind !== "tie") throw new Error();
    const state = standingOn(p.scene, p.ask.passer, p.ask.star);
    const after = runAuction(state, p.ask.passer, p.ask.bids);
    expect(after.owners[squareOfStar(p.ask.star)]).toBe(p.quiz.answer);
  });

  it("cap: 남이 가진 별빛 안에서 어떤 10 단위 값을 적어도 내가 사고, 별빛보다 많이 적으면 내지 않은 것이 된다", () => {
    const p = byId("cap");
    if (p.ask.kind !== "sure") throw new Error();
    const { star, passer, bid } = p.ask;
    const state = standingOn(p.scene, passer, star);
    for (let seat = 1; seat < 4; seat++) {
      const cash = state.cash[seat] ?? 0;
      for (let v = 0; v <= cash + 30; v += 10) {
        const bids = [bid, 0, 0, 0];
        bids[seat] = v;
        const after = runAuction(state, passer, bids);
        expect(after.owners[squareOfStar(star)], `${seat} ${v}`).toBe(0);
      }
    }
    expect(p.quiz.answer).toBe(0);
  });

  it("which: 레굴루스는 컴퓨터 1이 사면 완성하고, 베가는 누가 사도 완성하지 못한다", () => {
    const p = byId("which");
    const completes = (star: string) =>
      [1, 2, 3].filter((seat) => {
        const after = must(standingOn(p.scene, seat, star), seat, {
          type: "buy",
        });
        return isComplete(after, seat, boardStar(star).group);
      });
    expect([completes("Regulus"), completes("Vega")]).toEqual([[1], []]);
    expect(p.quiz.options[p.quiz.answer]).toBe(boardStar("Regulus").star.ko);
  });

  it("pass: 내가 넘기면 입찰이 열리고, 컴퓨터 1이 가장 높게 적으면 사서 완성한다", () => {
    const p = byId("pass");
    const state = standingOn(p.scene, 0, "Regulus");
    const after = runAuction(state, 0, [0, 120, 0, 0]);
    expect(after.owners[squareOfStar("Regulus")]).toBe(1);
    expect(isComplete(after, 1, boardStar("Regulus").group)).toBe(true);
    expect(p.quiz.answer).toBe(0);
  });

  it("pass: 넘기면 별이 주인 없이 남는다고 보는 풀이는 넘긴 뒤 살 사람이 없다고 셈해 둘째 보기를 고르고, 엔진에서 그렇게 되는 것은 아무도 적어 내지 않을 때뿐이다", () => {
    const p = byId("pass");
    const cash = sceneState(p.scene).cash;
    // 셈이 갈린다: 바른 풀이는 별빛이 있는 컴퓨터 셋이 모두 살 수 있고, 그 풀이는 아무도 없다
    expect(buyersAfterPass(cash)).toEqual([1, 2, 3]);
    expect(buyersAfterPass(cash, "passKeeps")).toEqual([]);
    const wrong = judge(p.scene, p.ask, "passKeeps").answer;
    expect(p.quiz.options[wrong]).toBe("다음에 그 별에 멈춰야 살 수 있어요");
    // 그 풀이가 그리는 판(별이 주인 없이 남음)은 입찰에서 모두 0을 적은 경우다
    const empty = runAuction(
      standingOn(p.scene, 0, "Regulus"),
      0,
      [0, 0, 0, 0],
    );
    expect(empty.owners[squareOfStar("Regulus")]).toBe(-1);
    // 별빛이 10보다 적어 봉투를 낼 수 없는 컴퓨터 1이면 바른 풀이도 둘째 보기다(셈이 별빛을 본다)
    const broke = { ...p.scene, cash: [800, 0, 800, 800] };
    expect(judge(broke, p.ask).answer).toBe(1);
  });

  it("본전 값 문제에 본전 셈에 없는 갈래를 넣으면 오류다(모르는 갈래로 조용히 셈하지 않는다)", () => {
    expect(() =>
      judge(byId("early").scene, byId("early").ask, "seatOrder"),
    ).toThrow("본전 값에 없는 셈 갈래");
  });

  it.each(
    AUCTION_PROBLEMS.filter((p) => p.ask.kind === "take").map(
      (p) => [p.id, p] as const,
    ),
  )(
    "%s: 그 사람이 굴려 내 별에 멈추면 엔진이 사들이기를 주는지, 사들이면 완성하는지가 정답과 같다",
    (_id, p) => {
      if (p.ask.kind !== "take") throw new Error();
      const { by, star } = p.ask;
      const landed = rolledOnto(sceneState(p.scene), by, star);
      if (landed.phase !== "takeover") {
        expect(p.quiz.answer).toBe(2);
        return;
      }
      const after = must(landed, by, { type: "takeover" });
      expect(after.owners[squareOfStar(star)]).toBe(by);
      const done = isComplete(after, by, boardStar(star).group);
      expect(p.quiz.answer).toBe(done ? 0 : 1);
    },
  );

  it("take-block: 내가 데네볼라를 사들인 뒤 컴퓨터 1이 레굴루스를 사도 완성하지 못한다", () => {
    const p = byId("take-block");
    const landed = rolledOnto(sceneState(p.scene), 0, "Denebola");
    expect(landed.phase).toBe("takeover");
    const taken = must(landed, 0, { type: "takeover" });
    expect(taken.owners[squareOfStar("Denebola")]).toBe(0);
    const bought = must(standingIn(taken, 1, "Regulus"), 1, { type: "buy" });
    expect(bought.owners[squareOfStar("Regulus")]).toBe(1);
    expect(isComplete(bought, 1, boardStar("Regulus").group)).toBe(false);
    expect(p.quiz.options[p.quiz.answer]).toBe("완성하지 못해요");
  });
});

/* ───────────── 셈의 가정을 빼도 같다 ───────────── */

/** 우주선 자리에서 남은 차례만큼 정확히 센 받을 이용료(판 전체 평균 대신) */
function exactIncome(
  scene: BoardScene,
  seat: number,
  changes: { square: number; from: number; to: number }[],
) {
  const state = sceneState(scene);
  const remaining = handRemaining(scene.round ?? 1);
  let total = 0;
  for (let other = 0; other < 4; other++) {
    if (other === seat) continue;
    // 나(0번)는 맨 먼저 하는 자리라, 컴퓨터가 사는 경우 나는 이번 돌림을 이미 했다
    const turns = seat !== 0 && other === 0 ? remaining - 1 : remaining;
    const visits = landingsFrom(
      TUTORIAL_BOARD,
      state.positions[other] ?? 0,
      turns,
    );
    for (const c of changes) total += (c.to - c.from) * (visits[c.square] ?? 0);
  }
  return total;
}

function exactAmount(p: AuctionProblem): number {
  const a = p.ask;
  if (a.kind === "breakEven") {
    const g = handGain(p.scene, 0, a.star);
    return (
      g.kept +
      g.bonus +
      exactIncome(p.scene, 0, handChanges(p.scene, 0, a.star).changes)
    );
  }
  if (a.kind === "rivalGain") {
    const g = handGain(p.scene, a.seat, a.star);
    return (
      g.net -
      g.income +
      exactIncome(p.scene, a.seat, handChanges(p.scene, a.seat, a.star).changes)
    );
  }
  if (a.kind === "shieldCost") {
    const h = handShield(p.scene, a.star);
    const sq = squareOfStar(a.star);
    return (
      h.drop + exactIncome(p.scene, 0, [{ square: sq, from: 0, to: h.rent }])
    );
  }
  throw new Error("값 문제가 아니다");
}

describe("셈의 가정(판 전체 평균 칸 밟힘)을 빼고 우주선 자리에서 정확히 세도 정답이 같다", () => {
  it.each(amounts.map((p) => [p.id, p] as const))(
    "%s: 정확히 센 값에 가장 가까운 보기가 정답이다",
    (_id, p) => {
      const exact = exactAmount(p);
      const { values, answer } = judge(p.scene, p.ask);
      const nearest = values
        .map((v, i) => [Math.abs(v - exact), i] as const)
        .sort((x, y) => x[0] - y[0])[0]?.[1];
      expect(nearest, `정확히 센 값 ${exact.toFixed(1)}`).toBe(answer);
    },
  );
});

/* ───────────── 하나로 갈리나 ───────────── */

describe("값 보기는 서로 20% 넘게 다르다", () => {
  it.each(amounts.map((p) => [p.id, p] as const))("%s", (_id, p) => {
    const { values } = judge(p.scene, p.ask);
    for (let i = 1; i < values.length; i++) {
      const a = values[i - 1] ?? 0;
      const b = values[i] ?? 0;
      expect(b - a, `${a}·${b}`).toBeGreaterThan(0.2 * b);
    }
  });
});

/* ───────────── 개념이 있어야 풀린다 ───────────── */

describe("이름 붙인 개념을 알아야 풀린다", () => {
  it.each(AUCTION_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 그 개념만 모르는 풀이로는 정답이 나오지 않는다",
    (_id, p) => {
      const right = judge(p.scene, p.ask);
      const wrong = judge(p.scene, p.ask, CONCEPT_VARIANT[p.concept]);
      if (isAmount(p.ask)) {
        const value = wrong.values[wrong.answer];
        expect(value).not.toBe(right.values[right.answer]);
        // 그 풀이가 낸 값이 틀린 보기로 있다
        expect(right.values).toContain(value);
      } else expect(wrong.answer).not.toBe(right.answer);
    },
  );

  it("단원마다 가르치는 개념을 모두 문제로 묻는다", () => {
    const concepts = (lesson: "bid" | "block") =>
      [
        ...new Set(
          AUCTION_PROBLEMS.filter((p) => p.lesson === lesson).map(
            (p) => p.concept,
          ),
        ),
      ].sort();
    expect(concepts("bid")).toEqual(
      [
        "bonus",
        "cap",
        "income",
        "link",
        "passerLast",
        "remaining",
        "tieOrder",
      ].sort(),
    );
    expect(concepts("block")).toEqual(
      [
        "lostRent",
        "notLinked",
        "oneOwner",
        "passOpens",
        "rivalBonus",
        "shield",
        "takeBlock",
      ].sort(),
    );
  });

  const SHORTCUTS: Record<string, (p: AuctionProblem) => number> = {
    "늘 첫 보기": () => 0,
    "늘 둘째 보기": () => 1,
    "늘 마지막 보기": (p) => p.quiz.options.length - 1,
    "값 문제는 별 값에 가장 가까운 보기": (p) => {
      const { values } = judge(p.scene, p.ask);
      const price = boardStar(starOf(p.ask)).value;
      if (!isAmount(p.ask)) return 0;
      return values
        .map((v, i) => [Math.abs(v - price), i] as const)
        .sort((x, y) => x[0] - y[0])[0]?.[1] as number;
    },
  };

  it.each(["bid", "block"] as const)(
    "%s: 어림짐작마다 문제를 3분의 1 넘게 틀린다",
    (lesson) => {
      const problems = AUCTION_PROBLEMS.filter((p) => p.lesson === lesson);
      for (const [name, pick] of Object.entries(SHORTCUTS)) {
        const misses = problems.filter((p) => pick(p) !== p.quiz.answer).length;
        expect(misses * 3, name).toBeGreaterThan(problems.length);
      }
    },
  );

  it.each(["bid", "block"] as const)(
    "%s: 정답 자리가 한쪽으로 쏠리지 않는다(어느 자리도 절반을 넘지 않는다)",
    (lesson) => {
      const problems = AUCTION_PROBLEMS.filter((p) => p.lesson === lesson);
      const counts = new Map<number, number>();
      for (const p of problems)
        counts.set(p.quiz.answer, (counts.get(p.quiz.answer) ?? 0) + 1);
      for (const [at, n] of counts)
        expect(n * 2, `${at}번 보기`).toBeLessThanOrEqual(problems.length);
    },
  );

  it("단원 중심 개념(본전 값은 별 값이 아니라 자산 몫과 받을 이용료로 정해진다)을 모르고 별 값을 본전으로 보면 본전 문제를 모두 틀린다", () => {
    const problems = AUCTION_PROBLEMS.filter((p) => p.ask.kind === "breakEven");
    for (const p of problems) {
      const { values, answer } = judge(p.scene, p.ask);
      expect(values[answer]).not.toBe(boardStar(starOf(p.ask)).value);
    }
  });
});

/* ───────────── 컴퓨터 고수도 같은 판단을 한다 ───────────── */

describe("컴퓨터 고수의 판단과 견준다", () => {
  it("shield-cost 장면에서 고수는 굴리기 전에 리겔을 맡기고, split 장면에서는 맡기지 않는다", () => {
    const shield = sceneState(byId("shield-cost").scene);
    expect(galaxyExpertBot.decide(viewOf(shield, 0), createRng(1))).toEqual({
      type: "mortgage",
      square: squareOfStar("Rigel"),
    });
    const split = sceneState(byId("split").scene);
    expect(
      galaxyExpertBot.decide(viewOf(split, 0), createRng(1)).type,
    ).not.toBe("mortgage");
  });

  it("shield 장면의 고수 컴퓨터 1은 맡긴 리겔에 멈춰도 사들이기 단계가 오지 않고, 맡기지 않은 장면에서는 사들인다", () => {
    const p = byId("shield");
    const shielded = rolledOnto(sceneState(p.scene), 1, "Rigel");
    expect(shielded.phase).not.toBe("takeover");
    const open = {
      ...p.scene,
      stars: (p.scene.stars ?? []).map((s) => ({ ...s, mortgaged: false })),
    };
    const landed = rolledOnto(sceneState(open), 1, "Rigel");
    expect(landed.phase).toBe("takeover");
    expect(galaxyExpertBot.decide(viewOf(landed, 1), createRng(1))).toEqual({
      type: "takeover",
    });
  });
});

/* ───────────── 글 속 숫자 ───────────── */

function recount(fact: AuctionFact, p: AuctionProblem | null): number[] {
  const round = p?.scene.round ?? 1;
  const sq = () => squareOfStar(fact.target);
  const star = p ? starOf(p.ask) : "";
  const seat = p?.ask.kind === "rivalGain" ? p.ask.seat : 0;
  switch (fact.kind) {
    case "round":
      return [round];
    case "turns":
      return [HAND_OPPONENTS, handRemaining(round), handTurns(round)];
    case "price":
      return [starOn(sq()).value];
    case "kept":
      return [(starOn(sq()).value * HAND_RULE.starAsset) / 1000];
    case "drop":
      return [(starOn(sq()).value * (1000 - HAND_RULE.starAsset)) / 1000];
    case "bonus":
      return [
        TUTORIAL_BOARD.groups.find((g) => g.id === fact.target)?.base ?? 0,
      ];
    case "rent":
    case "rentChange": {
      if (!p) return [];
      const { before, after, changes } = handChanges(p.scene, seat, star);
      const c = changes.find((x) => x.square === sq());
      if (!c) return [];
      const value = starOn(sq()).value;
      const pm = (b: HandBoard) => Math.round(handRate(b, sq()) * 1000);
      return fact.kind === "rent"
        ? [c.to, value, pm(after)]
        : [c.from, value, pm(before), c.to, pm(after)];
    }
    case "rentLost":
      return p ? [handShield(p.scene, fact.target).rent] : [];
    case "rate":
      return [STRATEGY_RATE[sq()] ?? 0];
    case "income":
      return p ? [handGain(p.scene, seat, fact.target).income] : [];
    case "breakEven": {
      if (!p) return [];
      const g = handGain(p.scene, 0, fact.target);
      return [g.kept + g.bonus + g.income];
    }
    case "rivalNet":
      return p ? [handGain(p.scene, seat, fact.target).net, seat] : [];
    case "mortgage": {
      if (!p) return [];
      const h = handShield(p.scene, fact.target);
      return [h.cash, h.kept, h.left, h.drop];
    }
    case "lostIncome":
      return p ? [handShield(p.scene, fact.target).lost] : [];
    case "shieldNet": {
      if (!p) return [];
      const h = handShield(p.scene, fact.target);
      return [h.drop + h.lost];
    }
    case "cash": {
      const s = fact.values[0] ?? -1;
      return [s, p?.scene.cash?.[s] ?? -1];
    }
    case "bid": {
      // 질문에 적은 봉투 값(입찰 문제의 값)
      const a = p?.ask;
      const shown =
        a?.kind === "tie"
          ? a.bids.filter((v) => v > 0)
          : a?.kind === "sure"
            ? [a.bid]
            : [];
      const v = fact.values[0] ?? -1;
      return shown.includes(v) ? [v] : [];
    }
    case "seat": {
      const s = fact.values[0] ?? -1;
      return s >= 1 && s <= 3 ? [s] : [];
    }
    case "rule":
      return [HAND_RULE[fact.target as AuctionRule]];
    case "rateRange": {
      const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
        s.star ? [STRATEGY_RATE[s.index] ?? 0] : [],
      );
      const mean = stars.reduce((x, y) => x + y, 0) / stars.length;
      return [Math.min(...stars), Math.max(...stars), Math.round(1 / mean)];
    }
    case "length":
      return [HAND_LIMIT];
    case "unit":
      return [10];
    case "games":
    case "benchDone":
    case "benchNone":
      // bench 숫자는 「별자리 완성이 승부」 시험이 기록과 지문을 본다. 여기서는 기록에서 다시 셈한다
      return [benchValue(fact.kind)];
  }
}

function benchValue(kind: "games" | "benchDone" | "benchNone"): number {
  if (kind === "games") return BENCH.games;
  if (kind === "benchDone")
    return Math.round((100 * BENCH.completedWins) / BENCH.completedSeats);
  return Math.round((100 * BENCH.otherWins) / BENCH.otherSeats);
}

function factProblems(facts: readonly AuctionFact[], p: AuctionProblem | null) {
  const problems: string[] = [];
  for (const fact of facts) {
    const text = auctionFactText(fact.kind, fact.target, recount(fact, p));
    if (text !== fact.text)
      problems.push(
        `${fact.kind} ${fact.target}: 「${fact.text}」 ≠ 「${text}」`,
      );
    if (!fact.text.includes(auctionTargetName(fact.target)))
      problems.push(`${fact.kind} ${fact.target}: 글 조각에 대상 이름이 없다`);
  }
  return problems;
}

/** 사실 조각을 모두 지운 뒤 남은 숫자(정거장 「1단」은 낱말이라 뺀다) */
function strayNumbers(texts: readonly string[], facts: readonly AuctionFact[]) {
  const pieces = [...new Set(facts.map((f) => f.text))].sort(
    (a, b) => b.length - a.length,
  );
  return texts.flatMap((t) => {
    let rest = t;
    for (const piece of pieces) rest = rest.split(piece).join("");
    return rest.replace(/1단/g, "").match(/\d[\d.,]*/g) ?? [];
  });
}

const problemTexts = (p: AuctionProblem) => [
  p.quiz.question,
  p.quiz.explain,
  // 값 보기는 판정이 낸 값이고(위 시험), 사는 사람 보기는 자리 이름(「컴퓨터 3」)이라 뺀다
  ...(isAmount(p.ask) || p.ask.kind === "tie" ? [] : p.quiz.options),
];

describe("글 속 숫자는 대상 이름과 묶인 사실이다", () => {
  it.each(AUCTION_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 사실마다 값을 따로 다시 세면 같은 글 조각이 나오고, 사실 밖 숫자가 없다",
    (_id, p) => {
      expect(factProblems(p.facts, p)).toEqual([]);
      // 「컴퓨터 1」처럼 자리 이름의 숫자도 사실(seat)이다
      expect(strayNumbers(problemTexts(p), p.facts)).toEqual([]);
    },
  );

  it.each(AUCTION_EXPLAINS.map((e) => [e.step.title, e] as const))(
    "설명 「%s」: 숫자는 모두 사실이고 다시 세면 같다",
    (_title, e) => {
      expect(factProblems(e.facts, null)).toEqual([]);
      expect(strayNumbers(e.step.body, e.facts)).toEqual([]);
    },
  );

  it("두 사실의 값을 맞바꾸면 다시 센 값과 달라 잡힌다", () => {
    const p = byId("link");
    const kept = p.facts.findIndex((f) => f.kind === "kept");
    const income = p.facts.findIndex((f) => f.kind === "income");
    const swapped = p.facts.map((f, i) => {
      const other =
        i === kept ? p.facts[income] : i === income ? p.facts[kept] : f;
      const values = other?.values ?? f.values;
      return { ...f, values, text: auctionFactText(f.kind, f.target, values) };
    });
    expect(factProblems(swapped, p)).toHaveLength(2);
  });

  it("글에 손으로 적은 숫자를 잡는다", () => {
    const p = byId("link");
    expect(
      strayNumbers([`${p.quiz.explain} 대략 ✦150이면 돼요.`], p.facts),
    ).toEqual(["150"]);
  });
});

/* ───────────── 배우는 사람이 보인 값으로 다시 셈한다 ───────────── */

/** 해설에 보인 사실 값만으로 받을 이용료·본전 값·기대 자산을 다시 셈해, 글과 다르면 그 까닭 */
function displayedMismatches(p: AuctionProblem): string[] {
  const out: string[] = [];
  const v = (kind: string, target?: string) =>
    p.facts.find((f) => f.kind === kind && (!target || f.target === target))
      ?.values ?? [];
  const turns = v("turns")[2] ?? 0;
  const rate = (target: string) => v("rate", target)[0] ?? 0;
  // 질문에 보인 이용료를 해설에서 되풀이하면 한 번만 센다
  const once = p.facts.filter(
    (f, i) =>
      p.facts.findIndex((g) => g.kind === f.kind && g.target === f.target) ===
      i,
  );
  const perTurn = once.reduce((t, f) => {
    if (f.kind === "rent") return t + (f.values[0] ?? 0) * rate(f.target);
    if (f.kind === "rentChange")
      return t + ((f.values[3] ?? 0) - (f.values[0] ?? 0)) * rate(f.target);
    if (f.kind === "rentLost") return t + (f.values[0] ?? 0) * rate(f.target);
    return t;
  }, 0);
  const shownIncome = Math.round(
    (v("income")[0] ?? v("lostIncome")[0] ?? 0) as number,
  );
  if (Math.round(perTurn * turns) !== shownIncome)
    out.push(
      `이용료: 보인 값으로 ${Math.round(perTurn * turns)}, 글은 ${shownIncome}`,
    );
  const bonus = v("bonus")[0] ?? 0;
  if (p.ask.kind === "breakEven") {
    const again = (v("kept")[0] ?? 0) + bonus + shownIncome;
    if (again !== Math.round(v("breakEven")[0] ?? 0))
      out.push(`본전 값: 보인 값으로 ${again}`);
  }
  if (p.ask.kind === "rivalGain") {
    const again = -(v("drop")[0] ?? 0) + bonus + shownIncome;
    if (again !== Math.round(v("rivalNet")[0] ?? 0))
      out.push(`기대 자산: 보인 값으로 ${again}`);
  }
  if (p.ask.kind === "shieldCost") {
    const again = (v("mortgage")[3] ?? 0) + shownIncome;
    if (again !== Math.round(v("shieldNet")[0] ?? 0))
      out.push(`기대 자산: 보인 값으로 ${again}`);
  }
  return out;
}

describe("배우는 사람이 보인 값으로 셈해도 같은 답이 나온다", () => {
  it.each(amounts.map((p) => [p.id, p] as const))(
    "%s: 해설에 보인 숫자로 다시 셈하면 받을 이용료와 답이 글과 같다",
    (_id, p) => {
      expect(displayedMismatches(p)).toEqual([]);
    },
  );

  it.each(amounts.map((p) => [p.id, p] as const))(
    "%s: 셈에 드는 이용료·별 값·멈추는 평균·완성 덤은 해설을 보기 전에 질문에 있다",
    (_id, p) => {
      const needed = p.facts.filter((f) =>
        ["rent", "rentChange", "rentLost", "rate", "bonus"].includes(f.kind),
      );
      expect(needed.length).toBeGreaterThan(0);
      expect(
        needed
          .filter((f) => !p.quiz.question.includes(f.text))
          .map((f) => f.text),
      ).toEqual([]);
    },
  );

  it("보인 값으로 셈한 결과가 글과 다르면 잡는다(멈추는 평균을 반올림 전 값으로 셈한 경우)", () => {
    const p = byId("early");
    const facts = p.facts.map((f) =>
      f.kind === "income" ? { ...f, values: [(f.values[0] ?? 0) + 3] } : f,
    );
    expect(displayedMismatches({ ...p, facts }).length).toBeGreaterThan(0);
  });
});

/* ───────────── 단원 하나만 보고도 풀 수 있다 ───────────── */

describe("단원 하나만 보고도 풀 수 있다(단원은 아무 차례로 시작한다)", () => {
  /** 개념마다 그 규칙을 말하는 설명 글 조각 */
  const RULE_TEXT: Record<string, RegExp> = {
    income: /남은 판에 받을 이용료의 평균을 더해요/,
    remaining: /남은 차례가 많을수록/,
    link: /새 별과 가진 별의 이용료가 함께 올라요/,
    bonus: /완성 덤\(완성하는 별일 때\)/,
    tieOrder: /넘긴 사람 바로 다음 차례 사람부터 앞서고/,
    passerLast: /넘긴 사람은 맨 뒤예요/,
    cap: /가진 별빛보다 많지 않게/,
    oneOwner: /남 한 사람이 같은 별자리의 나머지 별을 모두/,
    passOpens: /넘기면 봉투 입찰.*그 사람이 사 갈 수 있어요/,
    notLinked: /막는 별의 본전 값은 내 별자리와 이어지지 않으니/,
    rivalBonus: /그 사람이 완성 덤과 별 셋의 오른 이용료를 얻어요/,
    shield: /맡긴 별은 사들일 수 없어요/,
    lostRent: /맡긴 별은 이용료를 받지 못하고/,
    takeBlock: /두 별 가운데 하나를 사들여도 막아요/,
  };

  it.each(AUCTION_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 그 문제의 개념 규칙이 그 단원 설명 글에 있다",
    (_id, p) => {
      const body = AUCTION_EXPLAINS.filter((e) => e.lesson === p.lesson)
        .flatMap((e) => e.step.body)
        .join(" ");
      expect(body).toMatch(RULE_TEXT[p.concept] as RegExp);
    },
  );

  it.each(["bid", "block"] as const)(
    "%s: 설명 글에 판 길이·멈추는 평균 범위·셈에 드는 규칙 표 값이 있다",
    (lesson) => {
      const facts = AUCTION_EXPLAINS.filter((e) => e.lesson === lesson).flatMap(
        (e) => e.facts,
      );
      const kinds = new Set(facts.map((f) => f.kind));
      expect([kinds.has("length"), kinds.has("rateRange")]).toEqual([
        true,
        true,
      ]);
      const rules = new Set(
        facts.filter((f) => f.kind === "rule").map((f) => f.target),
      );
      for (const r of ["starAsset", "single", "pair", "completeShare"])
        expect(rules.has(r), r).toBe(true);
      if (lesson === "block")
        for (const r of ["takeover", "mortgage", "unmortgage"])
          expect(rules.has(r), r).toBe(true);
    },
  );

  it.each(
    AUCTION_PROBLEMS.filter((p) => /멈췄|멈춰/.test(p.quiz.question)).map(
      (p) => [p.id, p] as const,
    ),
  )("%s: 질문이 멈췄다고 한 자리의 우주선이 그 별에 있다", (_id, p) => {
    const state = sceneState(p.scene);
    const star = p.ask.kind === "afterTake" ? p.ask.take : starOf(p.ask);
    const seat =
      p.ask.kind === "tie" ? p.ask.passer : p.ask.kind === "take" ? -1 : 0;
    if (seat < 0) return; // 「멈추면」은 앞으로의 일이다
    expect(state.positions[seat]).toBe(squareOfStar(star));
  });

  it.each(AUCTION_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 질문이 말한 주인·맡김이 판 그림과 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      for (const s of p.scene.stars ?? []) {
        expect(state.owners[s.square]).toBe(s.owner);
        expect(state.mortgaged[s.square]).toBe(s.mortgaged ?? false);
        const name = boardStar(starOn(s.square).star.id).star.ko;
        expect(p.quiz.question, name).toContain(name);
      }
      expect(p.quiz.question.includes("맡겨 두었어요")).toBe(
        (p.scene.stars ?? []).some((s) => s.mortgaged),
      );
    },
  );
});

describe("글 말투", () => {
  it("설명·질문·해설은 해요체 마침표 문장이다(보기는 단추 글이라 뺀다)", () => {
    expect(
      toneProblems([
        ...AUCTION_EXPLAINS.flatMap((e) => e.step.body),
        ...AUCTION_PROBLEMS.flatMap((p) => [p.quiz.question, p.quiz.explain]),
      ]),
    ).toEqual([]);
  });
});

describe("장면", () => {
  it("넷이서 하는 기본 판이고 제철 하늘·달을 끈다(셈과 같게)", () => {
    for (const p of AUCTION_PROBLEMS) {
      const state = sceneState(p.scene);
      expect(state.rules.players).toBe(4);
      expect([state.rules.seasonal, state.rules.moon]).toEqual([false, false]);
      expect(state.turn.seat).toBe(0);
    }
    expect(NUMBERS.turns.standard[4]).toBe(HAND_LIMIT);
  });
});
