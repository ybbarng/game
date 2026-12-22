// 이용료·자산 퀴즈(docs/60-curriculum-galaxy.md 초급 「이용료 셈 모두」·「자산 셈」).
// 정답을 실제 게임이 쓰는 길(장면 → 굴림 눈 고정 → 엔진 step)로 다시 내고, 해설의 셈 식을 엔진과 따로
// 손으로 다시 세며, 퀴즈를 모으면 이용료·자산이 달라지는 경우를 빠짐없이 덮는지, 장면이 실제 판에서 나올 수 있는지 본다.
import {
  assetsOf,
  BOARD_SIZE,
  type GalaxyState,
  type GameEvent,
  rentOf,
  round10,
  type ScenarioStar,
  step,
  stepWithDice,
} from "@game/galaxy-engine";
import { describe, expect, it } from "vitest";

import { money } from "./format";
import { AMOUNT_NAMES, GALAXY_LESSONS } from "./tutorial";
import {
  type AssetProblem,
  afterAction,
  assetParts,
  assetProblems,
  assetTieProblem,
  moneyNamesOf,
  moneyOptions,
  type RentProblem,
  rentProblems,
  rentWork,
} from "./tutorial-rent";
import {
  type BoardScene,
  sceneFacts,
  sceneState,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

const ASSET_PROBLEMS = assetProblems();
const ASSET_TIE_PROBLEM = assetTieProblem();
const RENT_PROBLEMS = rentProblems();

/* ───────────── 손으로 세는 규칙(엔진 코드를 쓰지 않는다, docs/48 2-2·2-10) ───────────── */

/** 정거장 배수: 1단은 가진 별 수로, 그 위는 단으로 */
const HAND_RATE = {
  single: 0.2,
  pair: 0.3,
  complete: 0.4,
  level2: 0.9,
  level3: 1.6,
  grand: 2.4,
} as const;
type HandRate = keyof typeof HAND_RATE;

/** 10 단위 반올림(5는 올림). 소수 오차를 피하려고 10배 정수로 셈한다 */
const roundTen = (x: number) =>
  Math.floor(Math.round(x * 1000) / 10000 + 0.5) * 10;

/** 둘이서 36차례 기본 판: 9차례마다 가을 → 겨울 → 봄 → 여름 */
const handSeason = (round: number) => Math.floor(((round - 1) * 4) / 36);
/** 달은 관측지(16)에서 시작해 차례마다 한 칸, 내 차례에는 2 × (차례 − 1)칸 간 자리 */
const handMoon = (round: number) => (16 + 2 * (round - 1)) % 32;
/** 별자리의 제 변: 별 셋 가운데 둘 이상이 선 변(칸 1~7 가을, 9~15 겨울, 17~23 봄, 25~31 여름) */
const sideOfSquare = (sq: number) => Math.floor(sq / 8);
function homeOf(squares: readonly number[]): number {
  const count = [0, 0, 0, 0];
  for (const sq of squares)
    count[sideOfSquare(sq)] = (count[sideOfSquare(sq)] ?? 0) + 1;
  return count.indexOf(Math.max(...count));
}

const starOn = (sq: number) => {
  const s = TUTORIAL_BOARD.squares[sq]?.star;
  if (!s) throw new Error(`별 칸이 아니다: ${sq}`);
  return s;
};
const groupSquares = (sq: number) =>
  TUTORIAL_BOARD.groups[starOn(sq).group]?.squares ?? [];
const sceneStar = (scene: BoardScene, sq: number): ScenarioStar | undefined =>
  scene.stars?.find((s) => s.square === sq);

interface HandRent {
  rate: HandRate;
  /** 해설에 나와야 하는 셈 걸음(반올림 전 값은 숫자, 반올림한 값은 금액) */
  exact: number[];
  amounts: number[];
  total: number;
  cases: Set<string>;
}

function handRent(p: RentProblem): HandRent {
  const { scene, square } = p;
  const mineStar = sceneStar(scene, square);
  if (!mineStar) throw new Error("주인 없는 별");
  const owner = mineStar.owner;
  const group = groupSquares(square);
  const owned = group.filter((sq) => sceneStar(scene, sq)?.owner === owner);
  const level = mineStar.level ?? 1;
  const rate: HandRate =
    level >= 4
      ? "grand"
      : level === 3
        ? "level3"
        : level === 2
          ? "level2"
          : owned.length === group.length
            ? "complete"
            : owned.length === 2
              ? "pair"
              : "single";
  const cases = new Set<string>([rate]);
  if (mineStar.mortgaged) {
    cases.add("mortgaged");
    return { rate, exact: [], amounts: [0], total: 0, cases };
  }
  if (owned.some((sq) => sceneStar(scene, sq)?.mortgaged))
    cases.add("mortgagedCounts");
  const value = starOn(square).value;
  const exact = [value * HAND_RATE[rate]];
  let rent = Math.max(10, roundTen(value * HAND_RATE[rate]));
  const amounts = [rent];
  const plainExact = value * HAND_RATE[rate];
  if (plainExact % 10 >= 5) cases.add("roundUp");
  else if (plainExact % 10 > 0) cases.add("roundDown");
  // 제철 판 장면만 계절·달·유성우가 있다
  const round = scene.sky ? (scene.round ?? 1) : undefined;
  const inSeason = round !== undefined && homeOf(group) === handSeason(round);
  const meteor = round !== undefined && scene.meteor === true && round > 34;
  if (meteor) {
    rent *= 2;
    amounts.push(rent);
    cases.add(inSeason ? "meteorOverSeason" : "meteor");
  } else if (inSeason) {
    const seasonal = value * HAND_RATE[rate] * 1.5;
    exact.push(seasonal);
    const rounded = roundTen(seasonal);
    amounts.push(rounded);
    if (rent + 10 > rounded) {
      cases.add("seasonMin");
      rent += 10;
    } else {
      cases.add("season");
      rent = rounded;
    }
    amounts.push(rent);
  }
  if (round !== undefined && group.includes(handMoon(round))) {
    exact.push(rent / 2);
    rent = Math.max(10, roundTen(rent / 2));
    amounts.push(rent);
    // 절반이 10 단위가 아니면 반올림한다(✦10의 절반 ✦5 → ✦10, ✦110의 절반 ✦55 → ✦60)
    cases.add((exact.at(-1) ?? 0) % 10 === 0 ? "moon" : "moonRounds");
    if (inSeason) cases.add("seasonThenMoon");
  }
  if (p.card) {
    exact.push(rent / 2);
    rent = Math.max(10, roundTen(rent / 2));
    amounts.push(rent);
    cases.add("card");
  }
  return { rate, exact, amounts, total: rent, cases };
}

/** 손으로 센 자산: 별빛 + 별 값의 80%(맡긴 별은 80% − 되찾을 값 55% 올림) + 올린 단마다 한 단 값의 절반 + 완성 별자리의 기본 값 */
function handAssets(
  scene: BoardScene,
  seat: number,
): { total: number; parts: number[]; cases: Set<string> } {
  const cash = scene.cash?.[seat] ?? 1000;
  const parts = [cash];
  const cases = new Set<string>(["cash"]);
  const stars = (scene.stars ?? []).filter((s) => s.owner === seat);
  for (const s of stars) {
    const v = starOn(s.square).value;
    if (s.mortgaged) {
      parts.push((v * 80) / 100 - Math.ceil((v * 55) / 100));
      cases.add("mortgaged");
    } else {
      parts.push(v * 0.8);
      cases.add("star");
    }
  }
  for (const g of TUTORIAL_BOARD.groups) {
    const values = g.squares.map((sq) => starOn(sq).value);
    const base = Math.min(...values);
    const levelCost = roundTen(base / 2);
    const mineIn = stars.filter((s) => g.squares.includes(s.square));
    const raised = mineIn.reduce((t, s) => t + (s.level ?? 1) - 1, 0);
    if (raised > 0) {
      parts.push(raised * (levelCost / 2));
      cases.add("station");
    }
    if (mineIn.length === g.squares.length) {
      parts.push(base);
      cases.add(Math.max(...values) > base ? "completeBrightest" : "complete");
    }
  }
  return { total: parts.reduce((a, b) => a + b, 0), parts, cases };
}

/* ───────────── 실제 게임 길로 정답 내기 ───────────── */

/** 내가(0번) 굴림 눈 1·3으로 그 별에 멈춰(공문 문제는 공문 칸 4에서 「계절 바꾸기」를 펴서) 실제로 낸 이용료 */
function paidRent(p: RentProblem): number {
  const start = p.card ? 0 : (p.square - 4 + BOARD_SIZE) % BOARD_SIZE;
  const positions = [start, ...(p.scene.positions ?? [0, 0]).slice(1)];
  const state = sceneState(
    { ...p.scene, positions },
    p.card ? { deck: [14] } : {},
  );
  const result = stepWithDice(state, 0, [1, 3]);
  if (!result.ok) throw new Error(result.error);
  const landed = result.events.filter(
    (e): e is Extract<GameEvent, { type: "landed" }> => e.type === "landed",
  );
  expect(landed.at(-1)?.square).toBe(p.square);
  return result.events
    .filter((e) => e.type === "pay" && e.reason === "rent" && e.from === 0)
    .reduce((t, e) => t + (e.type === "pay" ? e.amount : 0), 0);
}

/** 내 차례에 행동 하나를 엔진으로 해 본 뒤 상태(별 사기는 그 별에 굴려 멈춘 뒤) */
function actOut(p: AssetProblem): GalaxyState {
  const action = p.action;
  if (!action) throw new Error("행동이 없는 문제");
  if (action.type === "buy") {
    const start = (action.square - 4 + BOARD_SIZE) % BOARD_SIZE;
    const rolled = stepWithDice(
      sceneState({ ...p.scene, positions: [start, 0] }),
      0,
      [1, 3],
    );
    if (!rolled.ok) throw new Error(rolled.error);
    const bought = step(rolled.state, 0, { type: "buy" });
    if (!bought.ok) throw new Error(bought.error);
    return bought.state;
  }
  const built = step(sceneState(p.scene), 0, {
    type: "build",
    square: action.square,
  });
  if (!built.ok) throw new Error(built.error);
  return built.state;
}

const correct = (p: { quiz: { options: string[]; answer: number } }) =>
  p.quiz.options[p.quiz.answer];
const lessonOf = (id: string) => GALAXY_LESSONS.find((l) => l.id === id);
const rentCases = (p: RentProblem) => [...handRent(p).cases];

/* ───────────── 시험 ───────────── */

describe("이용료 퀴즈", () => {
  it("열네 문제가 그 셈을 처음 가르치는 단원(별 사기·잇기·입찰·실전) 안에 있다", () => {
    expect(RENT_PROBLEMS).toHaveLength(14);
    const byLesson = RENT_PROBLEMS.map((p) => p.lesson);
    expect(byLesson.filter((l) => l === "buy")).toHaveLength(1);
    expect(byLesson.filter((l) => l === "link")).toHaveLength(4);
    expect(byLesson.filter((l) => l === "auction")).toHaveLength(2);
    expect(byLesson.filter((l) => l === "real")).toHaveLength(7);
    for (const p of RENT_PROBLEMS)
      expect(lessonOf(p.lesson)?.steps).toContain(p.quiz);
  });

  it.each(RENT_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 그 별에 실제로 멈춰 낸 이용료가 정답이다",
    (_id, p) => {
      expect(money(paidRent(p))).toBe(correct(p));
    },
  );

  it.each(RENT_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 손으로 다시 센 셈 걸음이 정답과 같고 해설에 모두 나온다",
    (_id, p) => {
      const hand = handRent(p);
      expect(money(hand.total)).toBe(correct(p));
      for (const x of hand.exact)
        expect(p.quiz.explain).toContain(x.toLocaleString("ko-KR"));
      for (const x of hand.amounts) expect(p.quiz.explain).toContain(money(x));
      expect(p.quiz.explain).toContain(`**${money(hand.total)}**`);
    },
  );

  it("문제를 모으면 이용료가 달라지는 모든 경우를 덮는다", () => {
    const covered = new Set(RENT_PROBLEMS.flatMap(rentCases));
    expect([...covered].sort()).toEqual(
      [
        // 정거장 배수 여섯
        "single",
        "pair",
        "complete",
        "level2",
        "level3",
        "grand",
        // 10 단위 반올림(올림·내림)
        "roundUp",
        "roundDown",
        // 제철 1.5배, 그래도 적어도 10 더
        "season",
        "seasonMin",
        // 유성우의 밤 2배(제철인 별자리도 제철 대신)
        "meteorOverSeason",
        // 달 아래 절반(10 단위 그대로, 반올림해 올라감 ✦5 → ✦10)
        "moon",
        "moonRounds",
        // 제철로 올린 값을 달이 다시 절반
        "seasonThenMoon",
        // 공문 「계절 바꾸기」 반값
        "card",
        // 맡긴 별 0, 맡긴 별도 별자리 별 수에 든다
        "mortgaged",
        "mortgagedCounts",
      ].sort(),
    );
  });

  it("경우마다 문제 하나가 그 경우만 새로 가르친다(같은 경우만 되풀이하는 문제가 없다)", () => {
    const seen = new Set<string>();
    const repeats = RENT_PROBLEMS.filter((p) => {
      const fresh = rentCases(p).filter((c) => !seen.has(c));
      for (const c of rentCases(p)) seen.add(c);
      return fresh.length === 0;
    }).map((p) => p.id);
    expect(repeats).toEqual([]);
  });

  it("제철 판 문제는 질문에 계절을 적고, 그 계절이 장면의 계절이다", () => {
    const names = ["가을", "겨울", "봄", "여름"];
    for (const p of RENT_PROBLEMS) {
      if (!p.scene.sky) continue;
      const m = /지금은 (가을|겨울|봄|여름)/.exec(p.quiz.question);
      expect([p.id, m?.[1]]).toEqual([
        p.id,
        names[handSeason(p.scene.round ?? 1)],
      ]);
    }
  });

  it("「계절 바꾸기」 문제는 지금 계절의 다음 계절이 가는 별 변의 계절이고, 질문도 그 계절로 부른다", () => {
    // 공문 글은 「다음 계절의 첫 별」이고 엔진은 판에서 다음 변의 첫 별로 보낸다. 둘이 같은 장면만 쓴다
    const names = ["가을", "겨울", "봄", "여름"];
    const cards = RENT_PROBLEMS.filter((p) => p.card);
    expect(cards.length).toBeGreaterThan(0);
    for (const p of cards) {
      const side = sideOfSquare(p.square);
      const next = (handSeason(p.scene.round ?? 1) + 1) % 4;
      expect([p.id, next]).toEqual([p.id, side]);
      expect(p.quiz.question).toContain(`${names[side]}의 첫 별`);
    }
  });

  it("달이 있다고 적은 문제는 장면의 달이 그 별자리에 있다", () => {
    for (const p of RENT_PROBLEMS) {
      const said = /달이 (\S+자리) 별 위에/.exec(p.quiz.question)?.[1];
      if (!said) continue;
      expect(p.scene.sky).toBe(true);
      const moonStar =
        TUTORIAL_BOARD.squares[handMoon(p.scene.round ?? 1)]?.star;
      expect(TUTORIAL_BOARD.groups[moonStar?.group ?? -1]?.ko).toBe(said);
    }
  });

  it.each(RENT_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 해설 셈 걸음(rentWork)의 낼 값이 엔진 rentOf와 같다",
    (_id, p) => {
      const state = sceneState(p.scene);
      const engine = rentOf(state, p.square);
      const expected = p.card ? Math.max(10, round10(engine, 500)) : engine;
      expect(rentWork(state, p.square, p.card).total).toBe(expected);
    },
  );
});

describe("자산 퀴즈", () => {
  it("여섯 문제가 목표·별 사기·잇기·입찰 단원 안에 있다", () => {
    expect(ASSET_PROBLEMS).toHaveLength(6);
    for (const p of ASSET_PROBLEMS)
      expect(lessonOf(p.lesson)?.steps).toContain(p.quiz);
  });

  it.each(ASSET_PROBLEMS.map((p) => [p.id, p] as const))(
    "%s: 해설 자산 몫(assetParts)의 합이 엔진 assetsOf와 같다",
    (_id, p) => {
      for (const scene of p.action
        ? [p.scene, afterAction(p.scene, p.action)]
        : [p.scene]) {
        const state = sceneState(scene);
        for (const seat of [0, 1]) {
          const sum = assetParts(state, seat).reduce((t, x) => t + x.amount, 0);
          expect(sum).toBe(assetsOf(state, seat));
        }
      }
    },
  );

  it("행동 없는 문제: 손으로 센 자산이 정답이고 몫마다 해설에 나온다", () => {
    for (const p of ASSET_PROBLEMS) {
      if (p.action || p.id === "tie") continue;
      const hand = handAssets(p.scene, 0);
      expect(correct(p)).toBe(money(hand.total));
      for (const x of hand.parts) expect(p.quiz.explain).toContain(money(x));
    }
  });

  it("별을 사면: 실제로 그 별에 멈춰 산 뒤의 자산이 정답이다", () => {
    const p = ASSET_PROBLEMS.find((q) => q.action?.type === "buy");
    if (!p?.action) throw new Error("사기 문제가 없다");
    const after = actOut(p);
    expect(correct(p)).toBe(money(assetsOf(after, 0)));
    const hand = handAssets(afterAction(p.scene, p.action), 0);
    expect(hand.total).toBe(assetsOf(after, 0));
    // 사는 순간 별 값의 20%만큼 준다
    const value = starOn(p.action.square).value;
    expect(p.quiz.explain).toContain(money(value * 0.2));
  });

  it("정거장을 올리면: 실제로 올린 뒤 줄어든 자산이 정답이다", () => {
    const p = ASSET_PROBLEMS.find((q) => q.action?.type === "build");
    if (!p?.action) throw new Error("올리기 문제가 없다");
    const drop = assetsOf(sceneState(p.scene), 0) - assetsOf(actOut(p), 0);
    expect(correct(p)).toBe(money(drop));
    const hand =
      handAssets(p.scene, 0).total -
      handAssets(afterAction(p.scene, p.action), 0).total;
    expect(hand).toBe(drop);
  });

  it("자산이 같으면 별빛이 많은 쪽이 1등이다(손으로 센 자산과 별빛으로)", () => {
    const p = ASSET_PROBLEMS.find((q) => q.id === "tie");
    if (!p) throw new Error("같은 자산 문제가 없다");
    const me = handAssets(p.scene, 0);
    const bot = handAssets(p.scene, 1);
    expect(me.total).toBe(bot.total);
    const cash = p.scene.cash ?? [];
    const winner = (cash[0] ?? 0) > (cash[1] ?? 0) ? "나" : "컴퓨터";
    expect(correct(p)).toBe(winner);
    expect(p.quiz.explain).toContain(money(me.total));
  });

  it("문제를 모으면 자산의 모든 몫과 순위 규칙을 덮는다", () => {
    const covered = new Set<string>();
    for (const p of ASSET_PROBLEMS) {
      const scene = p.action ? afterAction(p.scene, p.action) : p.scene;
      for (const c of handAssets(scene, 0).cases) covered.add(c);
      if (p.action) covered.add(p.action.type);
      if (p.id === "tie") covered.add("tie");
    }
    expect([...covered].sort()).toEqual(
      [
        "cash",
        "star",
        "mortgaged",
        "station",
        "completeBrightest",
        "buy",
        "build",
        "tie",
      ].sort(),
    );
  });
});

describe("퀴즈 장면이 실제 판에서 나올 수 있다", () => {
  const scenes: [string, BoardScene][] = [
    ...RENT_PROBLEMS.map(
      (p) => [`이용료 ${p.id}`, p.scene] as [string, BoardScene],
    ),
    ...ASSET_PROBLEMS.map(
      (p) => [`자산 ${p.id}`, p.scene] as [string, BoardScene],
    ),
  ];
  /** 이 퀴즈들 밖의 단원 판 장면(설명·퀴즈 그림, 미션 시작). 같은 판별을 받는다 */
  const lessonScenes: [string, BoardScene][] = GALAXY_LESSONS.flatMap((l) =>
    l.steps.flatMap((s, i): [string, BoardScene][] => {
      const scene =
        s.kind === "mission" ? s.scenario : "scene" in s ? s.scene : undefined;
      if (scene?.kind !== "board") return [];
      if (scenes.some(([, x]) => x === scene)) return [];
      return [[`${l.id} ${i + 1}번`, scene]];
    }),
  );

  /** 장면이 규칙으로 만들 수 없는 꼴이면 그 까닭 */
  function sceneProblems(scene: BoardScene): string[] {
    const problems: string[] = [];
    const stars = scene.stars ?? [];
    const squares = stars.map((s) => s.square);
    if (new Set(squares).size !== squares.length) problems.push("같은 별이 둘");
    for (const s of stars) {
      const group = groupSquares(s.square);
      const owners = group.map((sq) => sceneStar(scene, sq));
      const level = s.level ?? 1;
      if (level > 1) {
        if (!owners.every((o) => o?.owner === s.owner))
          problems.push(`${s.square}: 완성하지 않은 별자리에 ${level}단`);
        if (owners.some((o) => o?.mortgaged))
          problems.push(`${s.square}: 맡긴 별이 있는 별자리에 ${level}단`);
      }
      const levels = owners.map((o) => o?.level ?? 1);
      if (Math.max(...levels) - Math.min(...levels) > 1)
        problems.push(`${s.square}: 한 별자리 안 단 차이가 1보다 크다`);
      if (s.mortgaged && level !== 1)
        problems.push(`${s.square}: 맡긴 별에 정거장`);
    }
    for (const c of scene.cash ?? [])
      if (c < 0) problems.push("별빛이 0보다 적다");
    // 내가 먼저 하는 판의 내 차례라 나와 컴퓨터 모두 (차례 − 1)번 차례를 마쳤다. 기본 판은 처음에 별을 나눠 주지 않으니
    // 별은 누군가 차례를 마친 뒤에만 주인이 있고(사기·입찰·사들이기 모두 멈춘 차례에), 정거장은 주인이 제 차례에만 올린다
    // (엔진은 한 차례에 여러 단을 올릴 수 있어 단 수만큼 차례를 요구하지는 않는다)
    const turnsDone = (scene.round ?? 1) - 1;
    if (turnsDone < 1 && stars.length > 0)
      problems.push("아무도 차례를 마치지 않았는데 주인 있는 별");
    if (turnsDone < 1 && stars.some((s) => (s.level ?? 1) > 1))
      problems.push("주인이 차례를 갖기 전에 올린 정거장");
    const round = scene.round ?? 1;
    // 한 사람의 차례 수는 사람 수마다 다르다(둘이서 36, 넷이서 20)
    const limit = scene.players === 4 ? 20 : 36;
    if (round < 1 || round > limit) problems.push("기본 판 차례 밖");
    // 유성우의 밤은 제철 판을 만들 때 켜는 규칙이다. 켠 판의 어느 차례든 나올 수 있고, 이용료 2배는 엔진 meteorFor가
    // 마지막 두 차례에만 셈한다(「제철·달의 길·유성우」는 34차례째에 다음 돌림의 유성우를 묻는다)
    if (scene.meteor && !scene.sky)
      problems.push("유성우의 밤은 제철 판에서만 켠다");
    return problems;
  }

  it.each(scenes)("%s", (_name, scene) => {
    expect(sceneProblems(scene)).toEqual([]);
    const state = sceneState(scene);
    if (scene.sky) {
      expect(state.season).toBe(handSeason(scene.round ?? 1));
      expect(state.moon).toBe(handMoon(scene.round ?? 1));
    }
  });

  it.each(lessonScenes)("단원 장면 %s", (_name, scene) => {
    expect(sceneProblems(scene)).toEqual([]);
  });

  it.each([...scenes, ...lessonScenes])(
    "%s: 가벼운 판 사실(sceneFacts)이 엔진 장면 상태와 같다",
    (_name, scene) => {
      const state = sceneState(scene);
      const facts = sceneFacts(scene);
      expect(facts).toEqual({
        board: state.board,
        owners: state.owners,
        levels: state.levels,
        mortgaged: state.mortgaged,
        cash: state.cash,
        out: state.out,
        season: state.season,
        meteor: state.meteor,
        moon: state.moon,
      });
    },
  );

  it("판별이 잘못된 장면을 잡는다(첫 차례의 주인 있는 별·올린 정거장)", () => {
    const first: BoardScene = {
      kind: "board",
      stars: [
        { square: 9, owner: 1, level: 2 },
        { square: 10, owner: 1, level: 2 },
        { square: 27, owner: 1, level: 2 },
      ],
    };
    expect(sceneProblems(first)).toEqual([
      "아무도 차례를 마치지 않았는데 주인 있는 별",
      "주인이 차례를 갖기 전에 올린 정거장",
    ]);
    expect(sceneProblems({ ...first, round: 2 })).toEqual([]);
  });

  it("판별이 잘못된 장면을 잡는다(완성 안 한 별자리의 2단, 단 차이 2, 제철 판이 아닌 유성우, 넷이서 하는 판의 21차례째)", () => {
    const bad: BoardScene = {
      kind: "board",
      round: 30,
      meteor: true,
      stars: [
        { square: 1, owner: 1, level: 2 },
        { square: 9, owner: 1, level: 3 },
        { square: 10, owner: 1 },
        { square: 27, owner: 1 },
      ],
    };
    expect(sceneProblems(bad)).toEqual([
      "1: 완성하지 않은 별자리에 2단",
      "9: 한 별자리 안 단 차이가 1보다 크다",
      "10: 한 별자리 안 단 차이가 1보다 크다",
      "27: 한 별자리 안 단 차이가 1보다 크다",
      "유성우의 밤은 제철 판에서만 켠다",
    ]);
    expect(
      sceneProblems({ kind: "board", players: 4, round: 21, sky: true }),
    ).toEqual(["기본 판 차례 밖"]);
    expect(
      sceneProblems({ kind: "board", players: 4, round: 20, sky: true }),
    ).toEqual([]);
  });
});

describe("금액 보기의 오답은 이름 붙은 틀린 셈에서만 나온다", () => {
  it("보기는 정답과 이름 붙은 틀린 셈 값을 작은 차례로 두고, 0 밑·정답과 같은 값·겹친 값은 뺀다(채우는 값 없음)", () => {
    const made = moneyOptions(50, [
      ["반올림 안 함", 48],
      ["둘 가진 비율", 60],
      ["정답과 같음", 50],
      ["겹침", 60],
      ["0 밑", -10],
    ]);
    expect(made.options).toEqual([money(48), money(50), money(60)]);
    expect(made.answer).toBe(1);
    expect(made.names).toEqual(["반올림 안 함", null, "둘 가진 비율"]);
    expect(made.ordered).toBe(true);
  });

  it("정답과 다른 틀린 셈이 없으면 보기를 만들지 않는다", () => {
    expect(() => moneyOptions(50, [["정답과 같음", 50]])).toThrow();
  });

  const quizzes = [
    ...RENT_PROBLEMS.map((p) => ({ id: `이용료 ${p.id}`, quiz: p.quiz })),
    ...ASSET_PROBLEMS.filter((p) => p !== ASSET_TIE_PROBLEM).map((p) => ({
      id: `자산 ${p.id}`,
      quiz: p.quiz,
    })),
  ];
  it.each(quizzes.map((q) => [q.id, q] as const))(
    "%s: 정답 말고 모든 보기에 틀린 셈 이름이 붙어 있다",
    (_id, { quiz }) => {
      const names = moneyNamesOf(quiz);
      expect(names?.length).toBe(quiz.options.length);
      for (const [i, name] of (names ?? []).entries())
        expect(name === null, quiz.options[i]).toBe(i === quiz.answer);
    },
  );

  it("직접 쓴 금액 퀴즈(시리우스·리겔 이용료, 먼 별·1등성 공문)도 모든 오답에 틀린 셈 이름이 붙어 있다", () => {
    // 이름은 단원의 쪽을 만들 때 채워진다
    for (const l of GALAXY_LESSONS) expect(l.steps).not.toHaveLength(0);
    expect(AMOUNT_NAMES).toHaveLength(4);
    for (const { options, names } of AMOUNT_NAMES) {
      expect(names).toHaveLength(options.length);
      expect(names.filter((n) => n === null)).toHaveLength(1);
    }
  });
});
