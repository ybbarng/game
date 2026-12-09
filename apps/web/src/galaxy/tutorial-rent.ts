/*
 * 은하 한 바퀴 배우기의 이용료·자산 퀴즈(docs/60-curriculum-galaxy.md 초급 「이용료 셈 모두」·「자산 셈」, 3절 차례 1).
 * 새 단원을 만들지 않고 그 셈을 처음 가르치는 단원(목표·별 사기·별자리 잇기·봉투 입찰·실전) 안에 넣는다.
 * 정답은 손으로 쓰지 않고 장면을 엔진 `rentOf`·`assetsOf`·`standingsOf`에 넣어 정한다.
 * 해설의 셈 식은 같은 규칙 표(NUMBERS)로 한 걸음씩 펼친 것이고, 엔진 값과 같은지는 시험(`tutorial-rent.test.ts`)이 본다.
 * 장면은 배우기 장면(`BoardScene`)을 그대로 쓰고, 공문 퀴즈는 굴림 눈 고정(`practice.ts`)과 같은 길로 시험이 실제로 굴려 본다.
 * 셈에는 가벼운 판 사실(`sceneFacts`)을 써서 은하 화면을 열 때 늦어지지 않게 한다.
 */
import {
  assetsOf,
  completeBonusOf,
  isComplete,
  levelCostAt,
  mortgagedAssetOf,
  NUMBERS,
  ownedInGroup,
  rentOf,
  round10,
  seasonFor,
  sellValue,
  standingsOf,
  starAssetOf,
  starAt,
  unmortgageCost,
} from "@game/galaxy-engine";

import { copula, obj, subj, topic, wa } from "@/lib/josa";
import { type RankedQuiz, rankShortcutHits } from "@/tutorial/option-shortcuts";

import { money, SEASON_NAMES } from "./format";
import type { GalaxyLesson } from "./tutorial";
import {
  type BoardScene,
  boardGroup,
  boardStar,
  mine,
  type SceneFacts,
  sceneFacts,
  sceneRules,
  squareOfStar,
  starsOf,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;

/** 컴퓨터 자리(배우기 판은 나와 컴퓨터 둘) */
const BOT = 1;

const ko = (id: string) => boardStar(id).star.ko;
const groupKo = (id: string) => boardGroup(id).ko;
/** 차례 수를 글로(「두 차례」) */
const COUNT_WORD: Readonly<Record<number, string>> = {
  1: "한",
  2: "두",
  3: "세",
  4: "네",
};
/** 천분율 → 「20%」 */
const pct = (permille: number) => `${permille / 10}%`;
/** 셈 중간 값(소수점 아래가 있으면 그대로) */
const num = (x: number) =>
  (Math.round(x * 1000) / 1000).toLocaleString("ko-KR");
/** 별 값에 천분율들을 곱한 값(반올림 전) */
const times = (value: number, ...permilles: number[]) =>
  permilles.reduce((x, p) => (x * p) / 1000, value);

/* ───────────── 이용료 ───────────── */

/** 정거장으로 정한 배수의 갈래(2-2) */
export type RentRate =
  | "single"
  | "pair"
  | "complete"
  | "level2"
  | "level3"
  | "grand";

const RATE_WHY: Record<RentRate, string> = {
  single: "주인이 그 별자리 별을 하나만 가진 1단",
  pair: "주인이 같은 별자리 별을 둘 가진 1단",
  complete: "주인이 별자리를 완성한 1단",
  level2: "2단",
  level3: "3단",
  grand: "큰 정거장",
};

/** 이용료 셈을 한 걸음씩 펼친 것(해설 글과 시험이 쓴다) */
export interface RentWork {
  value: number;
  /** 맡긴 별이면 0으로 끝 */
  mortgaged: boolean;
  rate: RentRate;
  permille: number;
  /** 별 값 × 배수(반올림 전)와 반올림한 값 */
  plainExact: number;
  plain: number;
  /** 제철: 별 값 × 배수 × 1.5(반올림 전), 반올림한 값, 「적어도 10 더」로 올라갔나 */
  season: { exact: number; rounded: number; raised: boolean } | null;
  /** 유성우의 밤: 제철 대신 반올림한 값의 2배 */
  meteor: boolean;
  /** 달 아래 별자리: 절반(반올림 전) */
  moonHalf: number | null;
  /** 공문 「계절 바꾸기」로 간 칸: 절반(반올림 전) */
  cardHalf: number | null;
  /** 걸음마다 쌓인 값 */
  afterSeason: number;
  afterMoon: number;
  total: number;
}

function rateOf(
  state: SceneFacts,
  square: number,
): { rate: RentRate; permille: number } {
  const star = starAt(state.board, square);
  const owner = state.owners[square] ?? -1;
  if (!star || owner < 0) throw new Error(`주인 있는 별이 아니다: ${square}`);
  const level = state.levels[square] ?? 1;
  const r = NUMBERS.rent;
  if (level >= 4) return { rate: "grand", permille: r.grand };
  if (level === 3) return { rate: "level3", permille: r.level3 };
  if (level === 2) return { rate: "level2", permille: r.level2 };
  const owned = ownedInGroup(state, owner, star.group);
  const size = state.board.groups[star.group]?.squares.length ?? 0;
  if (owned >= size) return { rate: "complete", permille: r.complete };
  if (owned >= 2) return { rate: "pair", permille: r.pair };
  return { rate: "single", permille: r.single };
}

/** 이 칸에 멈추면 내는 이용료를 규칙 표대로 한 걸음씩. `card`면 공문 「계절 바꾸기」로 간 칸 */
export function rentWork(
  state: SceneFacts,
  square: number,
  card = false,
): RentWork {
  const star = starAt(state.board, square);
  if (!star) throw new Error(`별 칸이 아니다: ${square}`);
  const value = star.value;
  const { rate, permille } = rateOf(state, square);
  const mortgaged = state.mortgaged[square] === true;
  const plainExact = times(value, permille);
  const plain = Math.max(10, round10(value, permille));
  const group = state.board.groups[star.group];
  const inSeason =
    !state.meteor && state.season !== null && group?.home === state.season;
  let season: RentWork["season"] = null;
  let afterSeason = plain;
  if (state.meteor) afterSeason = round10(plain, NUMBERS.meteor);
  else if (inSeason) {
    const rounded = round10(value, permille, NUMBERS.seasonal);
    afterSeason = Math.max(plain + NUMBERS.seasonalMin, rounded);
    season = {
      exact: times(value, permille, NUMBERS.seasonal),
      rounded,
      raised: plain + NUMBERS.seasonalMin > rounded,
    };
  }
  const moonSquare = state.moon ?? null;
  const moonlit =
    moonSquare !== null &&
    starAt(state.board, moonSquare)?.group === star.group;
  const moonHalf = moonlit ? times(afterSeason, NUMBERS.moonRent) : null;
  const afterMoon = moonlit
    ? Math.max(10, round10(afterSeason, NUMBERS.moonRent))
    : afterSeason;
  const cardHalf = card ? times(afterMoon, 500) : null;
  const total = mortgaged
    ? 0
    : card
      ? Math.max(10, round10(afterMoon, 500))
      : afterMoon;
  return {
    value,
    mortgaged,
    rate,
    permille,
    plainExact,
    plain,
    season,
    meteor: state.meteor === true,
    moonHalf,
    cardHalf,
    afterSeason,
    afterMoon,
    total,
  };
}

/** 해설: 배수 → 반올림 → 제철·유성우 → 달 → 공문 → 낼 값 */
export function rentExplain(
  state: SceneFacts,
  square: number,
  card = false,
  /** 둘·완성 비율을 배우기 전(3단원)이면 1단을 그냥 「1단」으로 */
  plainSingle = false,
) {
  const w = rentWork(state, square, card);
  const star = starAt(state.board, square);
  const name = star?.star.ko ?? "";
  const group = star ? state.board.groups[star.group] : undefined;
  if (w.mortgaged)
    return `${topic(name)} 우주국에 맡긴 별이라 이용료를 받지 못해요. 내는 이용료는 ${copula("**✦0**")}.`;
  const why = plainSingle && w.rate === "single" ? "1단" : RATE_WHY[w.rate];
  const lines = [
    `${topic(name)} ${why}이라 별 값의 ${copula(pct(w.permille))}.`,
  ];
  const seasonName =
    state.season === null ? undefined : SEASON_NAMES[state.season];
  const inSeason =
    seasonName !== undefined &&
    group !== undefined &&
    group.home === state.season;
  if (inSeason)
    lines.push(
      `지금은 ${seasonName}이라 ${seasonName} 별자리인 ${topic(group.ko)} 제철${w.meteor ? "이지만" : "이에요."}`,
    );
  const plainText =
    w.plainExact === w.plain
      ? `${money(w.value)}의 ${topic(pct(w.permille))} ${money(w.plain)}`
      : `${money(w.value)}의 ${topic(pct(w.permille))} ${num(w.plainExact)}, 10 단위로 반올림해 ${money(w.plain)}`;
  /** 절반: 10 단위면 그대로, 아니면 반올림 */
  const halfText = (half: number, after: number) =>
    half === after
      ? `절반인 ${money(after)}`
      : `절반인 ${obj(num(half))} 10 단위로 반올림해 ${money(after)}`;
  if (w.meteor) {
    // 제철 문장이 「…제철이지만」으로 끝났으면 이 문장이 이어 받는다
    if (inSeason) lines.push("유성우의 밤이라 제철을 셈하지 않아요.");
    lines.push(
      `${copula(plainText)}. 유성우의 밤에는 이 값의 ${NUMBERS.meteor / 1000}배인 ${copula(money(w.afterSeason))}.`,
    );
  } else if (w.season) {
    lines.push(`제철이 아니면 ${copula(plainText)}.`);
    const seasonText = `제철에는 별 값에 ${wa(pct(w.permille))} ${NUMBERS.seasonal / 1000}배를 함께 곱해 ${num(w.season.exact)}, 반올림해 ${money(w.season.rounded)}`;
    lines.push(
      w.season.raised
        ? `${copula(seasonText)}. 제철이 아닐 때보다 적어도 ${money(NUMBERS.seasonalMin)} 더 내야 해서 ${copula(money(w.afterSeason))}.`
        : `${copula(seasonText)}.`,
    );
  } else lines.push(`${copula(plainText)}.`);
  if (w.moonHalf !== null)
    lines.push(
      `달이 ${group?.ko ?? ""} 별 위에 있어서 ${copula(halfText(w.moonHalf, w.afterMoon))}.`,
    );
  if (w.cardHalf !== null)
    lines.push(
      `「계절 바꾸기」 공문으로 왔으니 그 ${copula(halfText(w.cardHalf, w.total))}.`,
    );
  // 마지막에 나온 낼 값을 굵게(「내는 이용료는 …」을 되풀이하지 않는다)
  const text = lines.join(" ");
  const last = text.lastIndexOf(money(w.total));
  if (last < 0) return text; // 시험이 굵은 낼 값이 있는지 본다
  const end = last + money(w.total).length;
  return `${text.slice(0, last)}**${money(w.total)}**${text.slice(end)}`;
}

/**
 * 흔히 틀리는 셈 하나: 그 셈의 이름과 값. 보기의 오답은 이 틀린 셈에서만 나온다(정답 자리나 순위를 맞추려고 값을 지어내지
 * 않는다, 고정 규칙 1절)
 */
export type MoneyWrong = readonly [name: string, value: number];

/**
 * 금액 보기: 정답과 이름 붙은 틀린 셈 값(0 이상, 정답·다른 오답과 다른 것)을 작은 차례로 놓는다(차례 있는 보기). 보기 수는
 * 틀린 셈 수를 따른다(둘에서 넷). `names`는 보기마다 그 틀린 셈 이름(정답은 null)
 */
export function moneyOptions(
  answer: number,
  wrongs: readonly MoneyWrong[],
): {
  options: string[];
  answer: number;
  ordered: boolean;
  names: (string | null)[];
} {
  const picked: MoneyWrong[] = [];
  for (const w of wrongs)
    if (w[1] >= 0 && w[1] !== answer && !picked.some((p) => p[1] === w[1]))
      picked.push(w);
  if (picked.length === 0)
    throw new Error(`${money(answer)}: 정답과 다른 틀린 셈 값이 없다`);
  const values: [number, string | null][] = [
    [answer, null],
    ...picked.map(([name, v]): [number, string | null] => [v, name]),
  ];
  values.sort((a, b) => a[0] - b[0]);
  return {
    options: values.map(([v]) => money(v)),
    answer: values.findIndex(([, name]) => name === null),
    ordered: true,
    names: values.map(([, name]) => name),
  };
}

/** 금액 보기마다 그 보기가 나온 틀린 셈 이름(정답은 null, 시험이 본다) */
const MONEY_NAMES = new WeakMap<Quiz, (string | null)[]>();

/** 금액 보기 퀴즈의 보기마다 틀린 셈 이름(금액 보기 퀴즈가 아니면 null) */
export const moneyNamesOf = (quiz: Quiz): (string | null)[] | null =>
  MONEY_NAMES.get(quiz) ?? null;

/** 금액 보기 퀴즈를 만든 값(단원마다 둘 틀린 셈을 고를 때 쓴다) */
const MONEY_INPUT = new WeakMap<
  Quiz,
  { answer: number; wrongs: readonly MoneyWrong[] }
>();

/** 금액 보기 퀴즈 하나(보기마다 틀린 셈 이름을 적어 둔다) */
function moneyQuiz(
  quiz: Omit<Quiz, "options" | "answer" | "ordered">,
  answer: number,
  wrongs: readonly MoneyWrong[],
): Quiz {
  const { names, ...choice } = moneyOptions(answer, wrongs);
  const made: Quiz = { ...quiz, ...choice };
  MONEY_NAMES.set(made, names);
  MONEY_INPUT.set(made, { answer, wrongs });
  return made;
}

/** 틀린 셈 목록의 부분 목록(하나 이상, 많은 것부터) */
function wrongSubsets(wrongs: readonly MoneyWrong[]): MoneyWrong[][] {
  const out: MoneyWrong[][] = [];
  for (let mask = 1; mask < 1 << wrongs.length; mask++)
    out.push(wrongs.filter((_, i) => mask & (1 << i)));
  return out.sort((a, b) => b.length - a.length);
}

/**
 * 단원마다 금액 보기에 둘 틀린 셈을 고른다. 금액 보기는 작은 차례라(차례 있는 보기) 정답 순위가 한쪽으로 몰리면 「셋째로
 * 작은 값」 같은 순위 지름길로 풀린다. 값을 지어 채우지 않고 이름 붙은 틀린 셈 가운데 어느 것을 둘지만 골라, 문제 차례대로
 * 그 단원의 가장 센 순위 지름길(공용 `RANK_SHORTCUTS`)이 가장 적게 맞히는 쪽을 쓴다(같으면 틀린 셈을 많이 둔 쪽)
 */
function spreadMoneyRanks<P extends { lesson: string; quiz: Quiz }>(
  problems: readonly P[],
): P[] {
  const done = new Map<string, RankedQuiz[]>();
  return problems.map((p) => {
    const input = MONEY_INPUT.get(p.quiz);
    if (!input) return p;
    const so = done.get(p.lesson) ?? [];
    done.set(p.lesson, so);
    let best: { score: number; wrongs: MoneyWrong[] } | null = null;
    for (const ws of wrongSubsets(input.wrongs)) {
      let made: ReturnType<typeof moneyOptions>;
      try {
        made = moneyOptions(input.answer, ws);
      } catch {
        continue;
      }
      const hits = rankShortcutHits([
        ...so,
        { rank: made.answer, count: made.options.length },
      ]);
      const score = Math.max(...hits.map((h) => h.hits));
      if (!best || score < best.score - 1e-9) best = { score, wrongs: ws };
    }
    if (!best) return p;
    const { names, ...choice } = moneyOptions(input.answer, best.wrongs);
    so.push({ rank: choice.answer, count: choice.options.length });
    const quiz: Quiz = { ...p.quiz, ...choice };
    MONEY_NAMES.set(quiz, names);
    return { ...p, quiz };
  });
}

/** 이용료 문제: 내가(0번) 컴퓨터의 별 `square`에 멈춘다 */
export interface RentProblem {
  id: string;
  /** 넣은 단원 */
  lesson: string;
  scene: BoardScene;
  square: number;
  /** 공문 「계절 바꾸기」(14번)를 펴서 간 칸인가 */
  card: boolean;
  quiz: Quiz;
}

interface RentSpec {
  id: string;
  lesson: string;
  scene: Omit<BoardScene, "kind">;
  star: string;
  card?: boolean;
  /** 둘·완성 비율을 배우기 전이라 1단을 그냥 「1단」으로 쓴다 */
  plainSingle?: boolean;
  question: string;
  /** 흔히 틀리는 셈(장면의 셈 걸음에서, 이름과 값) */
  wrong: (w: RentWork) => MoneyWrong[];
}

function rentProblem(spec: RentSpec): RentProblem {
  const square = squareOfStar(spec.star);
  const scene: BoardScene = {
    kind: "board",
    ...spec.scene,
    marked: [square],
    ...(spec.card ? { card: 14 } : {}),
  };
  const state = sceneFacts(scene);
  const work = rentWork(state, square, spec.card ?? false);
  // 정답은 엔진 값. 해설 셈 걸음(work)이 같은지는 시험이 본다
  const engine = spec.card
    ? Math.max(10, round10(rentOf(state, square), 500))
    : rentOf(state, square);
  return {
    id: spec.id,
    lesson: spec.lesson,
    scene,
    square,
    card: spec.card ?? false,
    quiz: moneyQuiz(
      {
        kind: "quiz",
        question: spec.question,
        scene,
        explain: rentExplain(
          state,
          square,
          spec.card ?? false,
          spec.plainSingle ?? false,
        ),
      },
      engine,
      spec.wrong(work),
    ),
  };
}

/** 이 별 값에 다른 배수를 곱해 반올림한 값(보기용) */
const at = (w: RentWork, permille: number) =>
  Math.max(10, round10(w.value, permille));
const unrounded = (w: RentWork) => Math.round(w.plainExact);
const bot = (...ids: string[]) => starsOf(BOT, ...ids);
const level = (id: string, n: number) => ({
  square: squareOfStar(id),
  owner: BOT,
  level: n,
});
const label = (id: string) => `${ko(id)}(${money(boardStar(id).value)})`;
/** 제철 판 장면 그 차례의 계절 이름(시험이 질문과 장면의 계절이 같은지 본다) */
const seasonWord = (round: number): string => {
  const s = seasonFor(sceneRules({ kind: "board", sky: true }), round);
  return (s === null ? undefined : SEASON_NAMES[s]) ?? "";
};

/** 봉투 입찰 단원 두 문제가 함께 쓰는 장면(컴퓨터가 사자자리 별 둘, 하나는 맡김) */
const MORTGAGED_SCENE: RentSpec["scene"] = {
  round: 10,
  stars: [{ ...level("Algieba", 1), mortgaged: true }, ...bot("Denebola")],
};

const RENT_SPECS: RentSpec[] = [
  {
    id: "round-up",
    lesson: "buy",
    scene: { round: 4, stars: bot("Sheliak") },
    star: "Sheliak",
    plainSingle: true,
    question: `컴퓨터의 ${label("Sheliak")} 1단 정거장에 멈췄어요. 내는 이용료는?`,
    wrong: (w) => [
      ["10 단위로 반올림하지 않음", unrounded(w)],
      ["둘 가진 비율로 셈", at(w, NUMBERS.rent.pair)],
    ],
  },
  {
    id: "pair",
    lesson: "link",
    scene: { round: 6, stars: bot("Izar", "Muphrid") },
    star: "Muphrid",
    question: `컴퓨터가 ${groupKo("Boo")} 별 ${ko("Izar")}·${obj(ko("Muphrid"))} 가졌어요. ${label("Muphrid")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["하나 가진 비율로 셈", at(w, NUMBERS.rent.single)],
      ["완성 비율로 셈", at(w, NUMBERS.rent.complete)],
      ["10 단위로 반올림하지 않음", unrounded(w)],
    ],
  },
  {
    id: "complete",
    lesson: "link",
    scene: { round: 8, stars: bot("Alshain", "Tarazed", "Altair") },
    star: "Altair",
    question: `컴퓨터가 ${obj(groupKo("Aql"))} 완성했어요. 1단인 ${label("Altair")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["하나 가진 비율로 셈", at(w, NUMBERS.rent.single)],
      ["둘 가진 비율로 셈", at(w, NUMBERS.rent.pair)],
      ["10 단위로 반올림하지 않음", unrounded(w)],
    ],
  },
  {
    id: "level3",
    lesson: "link",
    scene: {
      round: 14,
      stars: [level("Betelgeuse", 3), level("Rigel", 3), level("Bellatrix", 2)],
    },
    star: "Betelgeuse",
    question: `컴퓨터가 ${obj(groupKo("Ori"))} 완성하고 정거장을 올렸어요. **3단**인 ${label("Betelgeuse")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["한 단 아래(2단) 비율로 셈", at(w, NUMBERS.rent.level2)],
      ["한 단 위(4단) 비율로 셈", at(w, NUMBERS.rent.grand)],
      ["10 단위로 반올림하지 않음", unrounded(w)],
    ],
  },
  {
    id: "grand",
    lesson: "link",
    scene: {
      round: 16,
      stars: [level("Sirius", 4), level("Adhara", 4), level("Wezen", 3)],
    },
    star: "Sirius",
    question: `컴퓨터가 ${groupKo("CMa")} 정거장을 올렸어요. **큰 정거장**인 ${label("Sirius")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["한 단 아래(3단) 비율로 셈", at(w, NUMBERS.rent.level3)],
      [
        "가장 밝은 별 덤을 빼고 셈",
        round10(w.value - NUMBERS.brightestBonus, w.permille),
      ],
      ["10 단위로 반올림하지 않음", unrounded(w)],
    ],
  },
  {
    id: "mortgaged",
    lesson: "auction",
    scene: MORTGAGED_SCENE,
    star: "Algieba",
    question: `컴퓨터가 ${groupKo("Leo")} 별 ${ko("Algieba")}·${obj(ko("Denebola"))} 가졌고, ${obj(ko("Algieba"))} 우주국에 맡겼어요. ${label("Algieba")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["맡긴 별도 받는다고 셈(하나 가진 비율)", at(w, NUMBERS.rent.single)],
      ["맡긴 별도 받는다고 셈(둘 가진 비율)", at(w, NUMBERS.rent.pair)],
      ["맡기면 별 값의 절반을 낸다고 셈", w.value / 2],
    ],
  },
  {
    id: "mortgaged-pair",
    lesson: "auction",
    scene: MORTGAGED_SCENE,
    star: "Denebola",
    question: `같은 장면에서 맡기지 않은 ${label("Denebola")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["맡긴 별 때문에 이용료 0으로 셈", 0],
      ["맡긴 별을 빼고 하나 가진 비율로 셈", at(w, NUMBERS.rent.single)],
      ["맡긴 별까지 세어 완성 비율로 셈", at(w, NUMBERS.rent.complete)],
    ],
  },
  {
    id: "season",
    lesson: "real",
    scene: { sky: true, round: 10, stars: bot("Betelgeuse") },
    star: "Betelgeuse",
    question: `지금은 ${copula(seasonWord(10))}. 컴퓨터의 ${label("Betelgeuse")} 1단 정거장에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["제철을 빼먹음", w.plain],
      ["반올림한 값에 제철을 곱함", round10(w.plain, NUMBERS.seasonal)],
      ["제철 값을 10 단위로 반올림하지 않음", Math.round(w.season?.exact ?? 0)],
    ],
  },
  {
    id: "season-min",
    lesson: "real",
    scene: { sky: true, round: 3, stars: bot("Alpheratz") },
    star: "Alpheratz",
    question: `지금은 ${copula(seasonWord(3))}. 컴퓨터의 ${label("Alpheratz")} 1단 정거장에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["제철을 빼먹음", w.plain],
      ["제철 값을 10 단위로 반올림하지 않음", Math.round(w.season?.exact ?? 0)],
    ],
  },
  {
    id: "moon",
    lesson: "real",
    scene: {
      sky: true,
      round: 6,
      stars: [level("Sheliak", 1), level("Sulafat", 1), level("Vega", 2)],
    },
    star: "Vega",
    question: `지금은 ${seasonWord(6)}이고, 달이 ${groupKo("Lyr")} 별 위에 있어요. 컴퓨터가 ${obj(groupKo("Lyr"))} 완성하고 ${obj(ko("Vega"))} 2단으로 올렸어요. ${label("Vega")}에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["달을 빼먹음", w.afterSeason],
      ["제철을 빼먹고 달만 셈", Math.round(w.plainExact / 2)],
      ["달 절반을 두 번 셈", Math.round(w.afterSeason / 4)],
    ],
  },
  {
    id: "moon-low",
    lesson: "real",
    scene: { sky: true, round: 10, stars: bot("Markab") },
    star: "Markab",
    question: `지금은 ${seasonWord(10)}이고, 달이 ${groupKo("Peg")} 별 위에 있어요. 컴퓨터의 ${label("Markab")} 1단 정거장에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["달 아래면 이용료가 없다고 셈", 0],
      ["절반을 10 단위로 올리지 않음", w.afterSeason / 2],
      ["달을 빼먹음", w.afterSeason],
    ],
  },
  {
    id: "season-moon",
    lesson: "real",
    scene: {
      sky: true,
      round: 14,
      stars: bot("Betelgeuse", "Rigel", "Bellatrix"),
    },
    star: "Bellatrix",
    question: `지금은 ${seasonWord(14)}이고, 달이 ${groupKo("Ori")} 별 위에 있어요. 컴퓨터가 ${obj(groupKo("Ori"))} 완성했어요. 1단인 ${label("Bellatrix")}에 멈추면 내는 이용료는?`,
    // 제철을 빼먹음, 달을 빼먹음, 절반을 내려 버림
    wrong: (w) => [
      ["제철을 빼먹음", Math.max(10, round10(w.plain, NUMBERS.moonRent))],
      ["달을 빼먹음", w.afterSeason],
      ["절반을 10 단위로 내림", Math.floor(w.afterSeason / 20) * 10],
    ],
  },
  {
    id: "meteor",
    lesson: "real",
    scene: { sky: true, round: 35, meteor: true, stars: bot("Altair") },
    star: "Altair",
    question: `유성우의 밤을 켠 판의 마지막 두 차례 가운데 하나예요. 지금은 ${copula(seasonWord(35))}. 컴퓨터의 ${label("Altair")} 1단 정거장에 멈추면 내는 이용료는?`,
    wrong: (w) => [
      ["제철·유성우를 빼먹음", w.plain],
      [
        "유성우의 밤에도 제철로 셈",
        round10(w.value, w.permille, NUMBERS.seasonal),
      ],
      [
        "제철과 유성우를 함께 곱함",
        round10(w.value, w.permille, NUMBERS.seasonal, NUMBERS.meteor),
      ],
    ],
  },
  {
    id: "card",
    lesson: "real",
    scene: {
      sky: true,
      // 가을: 공문의 「다음 계절」(겨울)과 판의 다음 변 첫 별(베텔게우스)이 같다. 달은 칸 24 혜성
      round: 5,
      positions: [4, 0],
      stars: [level("Betelgeuse", 3), level("Rigel", 3), level("Bellatrix", 2)],
    },
    star: "Betelgeuse",
    card: true,
    question: `지금은 ${copula(seasonWord(5))}. 공문 칸에 멈춰 「계절 바꾸기」 공문을 폈어요. 공문대로 겨울의 첫 별 ${label("Betelgeuse")}에 가요. 컴퓨터는 ${obj(groupKo("Ori"))} 완성해 ${obj(ko("Betelgeuse"))} 3단으로 올렸어요. 내는 이용료는?`,
    wrong: (w) => [
      ["공문 절반을 빼먹음", w.afterMoon],
      ["절반을 10 단위로 내림", Math.floor(w.afterMoon / 20) * 10],
      ["절반을 10 단위로 올리지 않음", w.afterMoon / 2],
    ],
  },
];

const RAW_RENT_PROBLEMS: readonly RentProblem[] = RENT_SPECS.map(rentProblem);

/* ───────────── 자산 ───────────── */

/** 자산을 이룬 몫 하나 */
export interface AssetPart {
  kind: "cash" | "star" | "mortgaged" | "station" | "complete";
  text: string;
  amount: number;
}

/** 자산(2-10)을 몫마다 펼친 것. 합은 엔진 `assetsOf`와 같아야 한다 */
export function assetParts(state: SceneFacts, seat: number): AssetPart[] {
  const parts: AssetPart[] = [
    {
      kind: "cash",
      text: `별빛 ${money(state.cash[seat] ?? 0)}`,
      amount: state.cash[seat] ?? 0,
    },
  ];
  for (const sq of TUTORIAL_BOARD.squares) {
    const star = sq.star;
    if (!star || state.owners[sq.index] !== seat) continue;
    if (state.mortgaged[sq.index]) {
      const amount = mortgagedAssetOf(state.board, sq.index);
      parts.push({
        kind: "mortgaged",
        text: `맡긴 ${star.star.ko} ${money(amount)}`,
        amount,
      });
    } else
      parts.push({
        kind: "star",
        text: `${star.star.ko} ${money(star.value)}의 ${pct(NUMBERS.starAsset)} ${money(starAssetOf(state.board, sq.index))}`,
        amount: starAssetOf(state.board, sq.index),
      });
  }
  // 올린 단은 별자리마다(한 별자리 안의 한 단 값은 같다)
  state.board.groups.forEach((group) => {
    const raised = group.squares.reduce(
      (t, sq) =>
        state.owners[sq] === seat
          ? t + Math.max(0, (state.levels[sq] ?? 1) - 1)
          : t,
      0,
    );
    const first = group.squares[0];
    if (raised === 0 || first === undefined) return;
    const each = sellValue(state.board, first);
    parts.push({
      kind: "station",
      text: `${group.ko} 정거장을 ${raised}번 올린 몫 ${money(raised * each)}`,
      amount: raised * each,
    });
  });
  state.board.groups.forEach((group, g) => {
    if (!isComplete(state, seat, g)) return;
    parts.push({
      kind: "complete",
      text: `${group.ko} 완성 ${money(completeBonusOf(state.board, g))}`,
      amount: completeBonusOf(state.board, g),
    });
  });
  // 몫의 합이 엔진 assetsOf와 같은지는 시험이 본다
  return parts;
}

/** 「별빛 ✦700 + 리겔 ✦200의 80% ✦160 = ✦860」. 별빛뿐이면 「별빛만 ✦1,000」 */
function assetSum(state: SceneFacts, seat: number, bold = true): string {
  const parts = assetParts(state, seat);
  const total = assetsOf(state, seat);
  const sum = bold ? `**${money(total)}**` : money(total);
  if (parts.length === 1) return `별빛만 ${sum}`;
  return `${parts.map((p) => p.text).join(" + ")} = ${sum}`;
}

/** 자산 문제 */
export interface AssetProblem {
  id: string;
  lesson: string;
  /** 문제 장면(내 자리 0) */
  scene: BoardScene;
  /** 산 뒤·올린 뒤를 묻는 문제면 그 행동 */
  action?: { type: "buy" | "build"; square: number };
  quiz: Quiz;
}

const scene = (s: Omit<BoardScene, "kind">): BoardScene => ({
  kind: "board",
  ...s,
});

/** 1단원: 자산이 같으면 별빛이 많은 쪽이 1등 */
const TIE_SCENE = scene({
  // 둘이서 기본 판의 마지막 차례
  round: 36,
  cash: [840, 1000],
  stars: mine("Rigel"),
});
const TIE_OPTIONS = ["나", "컴퓨터", "둘 다 1등"];
function tieQuiz(): AssetProblem {
  const state = sceneFacts(TIE_SCENE);
  const first = standingsOf(state).filter((r) => r.rank === 1);
  const answer = first.length > 1 ? 2 : first[0]?.seat === 0 ? 0 : 1;
  const winner = answer === 0 ? "나" : "컴퓨터";
  return {
    id: "tie",
    lesson: "goal",
    scene: TIE_SCENE,
    quiz: {
      kind: "quiz",
      question: `판이 끝났어요. 나는 별빛 ${wa(money(state.cash[0] ?? 0))} ${label("Rigel")}, 컴퓨터는 별빛 ${money(state.cash[1] ?? 0)}만 가졌어요. 1등은?`,
      scene: { ...TIE_SCENE, marked: [squareOfStar("Rigel")] },
      options: TIE_OPTIONS,
      answer,
      explain: `내 자산은 ${assetSum(state, 0, false)}, 컴퓨터는 ${copula(assetSum(state, 1, false))}. 자산이 같으면 별빛이 많은 ${subj(winner)} 1등이에요.`,
    },
  };
}

function plainAssetQuiz(
  id: string,
  lesson: string,
  s: BoardScene,
  question: string,
  wrong: (state: SceneFacts) => MoneyWrong[],
  tail = "",
): AssetProblem {
  const state = sceneFacts(s);
  return {
    id,
    lesson,
    scene: s,
    quiz: moneyQuiz(
      {
        kind: "quiz",
        question,
        scene: s,
        explain: `${assetSum(state, 0)}.${tail ? ` ${tail}` : ""}`,
      },
      assetsOf(state, 0),
      wrong(state),
    ),
  };
}

/** 장면에서 내가 행동 하나를 한 뒤의 상태(별 사기는 별빛을 내고 1단, 올리기는 한 단 값을 내고 한 단) */
export function afterAction(
  s: BoardScene,
  action: { type: "buy" | "build"; square: number },
): BoardScene {
  const star = starAt(TUTORIAL_BOARD, action.square);
  if (!star) throw new Error("별 칸이 아니다");
  const cash = [
    ...(s.cash ?? [NUMBERS.startFunds.standard, NUMBERS.startFunds.standard]),
  ];
  const stars = [...(s.stars ?? [])];
  if (action.type === "buy") {
    cash[0] = (cash[0] ?? 0) - star.value;
    stars.push({ square: action.square, owner: 0 });
  } else {
    cash[0] = (cash[0] ?? 0) - levelCostAt(TUTORIAL_BOARD, action.square);
    const i = stars.findIndex((x) => x.square === action.square);
    const old = stars[i];
    if (!old) throw new Error("가진 별이 아니다");
    stars[i] = { ...old, level: (old.level ?? 1) + 1 };
  }
  return { ...s, cash, stars };
}

const BUY_SCENE = scene({
  cash: [1000, 1000],
  marked: [squareOfStar("Regulus")],
});
function buyAssetQuiz(): AssetProblem {
  const action = { type: "buy" as const, square: squareOfStar("Regulus") };
  const before = sceneFacts(BUY_SCENE);
  const after = sceneFacts(afterAction(BUY_SCENE, action));
  const total = assetsOf(after, 0);
  const drop = assetsOf(before, 0) - total;
  const value = boardStar("Regulus").value;
  return {
    id: "buy",
    lesson: "buy",
    scene: BUY_SCENE,
    action,
    quiz: moneyQuiz(
      {
        kind: "quiz",
        question: `별빛 ${money(before.cash[0] ?? 0)}만 가졌어요. ${obj(label("Regulus"))} 사면 자산은?`,
        scene: BUY_SCENE,
        explain: `별빛은 ${obj(money(value))} 내 ${money(after.cash[0] ?? 0)}만 남고, ${topic(ko("Regulus"))} 자산에 값의 ${pct(NUMBERS.starAsset)}만 잡혀요. ${assetSum(after, 0)}. 사는 순간 자산이 ${money(drop)} 줄어요.`,
      },
      total,
      [
        ["사도 자산이 그대로라고 셈", assetsOf(before, 0)],
        ["산 별을 자산에 넣지 않음", after.cash[0] ?? 0],
        [
          "낸 별빛 대신 별 자산만큼만 줄어든다고 셈",
          (before.cash[0] ?? 0) - starAssetOf(after.board, action.square),
        ],
      ],
    ),
  };
}

const BUILD_SCENE = scene({
  round: 10,
  cash: [600, 1000],
  stars: mine("Betelgeuse", "Rigel", "Bellatrix"),
  marked: [squareOfStar("Rigel")],
});
function buildAssetQuiz(): AssetProblem {
  const action = { type: "build" as const, square: squareOfStar("Rigel") };
  const before = sceneFacts(BUILD_SCENE);
  const after = sceneFacts(afterAction(BUILD_SCENE, action));
  const drop = assetsOf(before, 0) - assetsOf(after, 0);
  const cost = levelCostAt(TUTORIAL_BOARD, action.square);
  const kept = sellValue(TUTORIAL_BOARD, action.square);
  return {
    id: "build",
    lesson: "link",
    scene: BUILD_SCENE,
    action,
    quiz: moneyQuiz(
      {
        kind: "quiz",
        question: `${obj(groupKo("Ori"))} 완성했어요. 한 단 값 ${obj(money(cost))} 내고 ${obj(ko("Rigel"))} 2단으로 올리면 자산은 얼마나 줄까요?`,
        scene: BUILD_SCENE,
        explain: `별빛이 ${money(cost)} 줄고, 올린 한 단은 자산에 한 단 값의 절반인 ${money(kept)}만 잡혀요. ${money(cost)} − ${money(kept)} = **${money(drop)}**만큼 자산이 줄어요.`,
      },
      drop,
      [
        ["올려도 자산이 그대로라고 셈", 0],
        ["올린 한 단을 자산에 넣지 않음", cost],
        ["올린 한 단 몫을 더해야 할 것을 뺌", cost + kept],
      ],
    ),
  };
}

export const ASSET_TIE_PROBLEM = tieQuiz();

const RAW_ASSET_PROBLEMS: readonly AssetProblem[] = [
  ASSET_TIE_PROBLEM,
  plainAssetQuiz(
    "stars",
    "buy",
    scene({
      round: 6,
      cash: [700, 1000],
      stars: mine("Rigel", "Sirius"),
      marked: [squareOfStar("Rigel"), squareOfStar("Sirius")],
    }),
    `별빛 ${wa(money(700))} ${label("Rigel")}·${obj(label("Sirius"))} 가졌어요. 지금 판이 끝나면 내 자산은?`,
    (st) => [
      [
        "별을 별 값 그대로 셈",
        (st.cash[0] ?? 0) +
          boardStar("Rigel").value +
          boardStar("Sirius").value,
      ],
      ["별빛만 셈", st.cash[0] ?? 0],
      ["별만 셈", assetsOf(st, 0) - (st.cash[0] ?? 0)],
    ],
  ),
  buyAssetQuiz(),
  plainAssetQuiz(
    "complete",
    "link",
    scene({
      round: 12,
      cash: [500, 1000],
      stars: [
        { square: squareOfStar("Algieba"), owner: 0, level: 2 },
        { square: squareOfStar("Denebola"), owner: 0, level: 2 },
        { square: squareOfStar("Regulus"), owner: 0, level: 2 },
      ],
    }),
    `별빛 ${subj(money(500))} 있고, ${obj(groupKo("Leo"))} 완성해 별 셋 모두 2단으로 올렸어요. 지금 판이 끝나면 내 자산은?`,
    (st) => {
      const total = assetsOf(st, 0);
      const bonus = completeBonusOf(st.board, boardStar("Regulus").group);
      const levelCost = boardGroup("Leo").levelCost;
      return [
        ["완성 몫을 빼먹음", total - bonus],
        [
          "완성 몫 대신 가장 밝은 별 값을 더함",
          total - bonus + boardStar("Regulus").value,
        ],
        [
          "올린 단을 한 단 값 그대로 셈",
          total +
            3 * (levelCost - sellValue(st.board, squareOfStar("Regulus"))),
        ],
      ];
    },
    `정거장은 한 번 올릴 때마다 한 단 값 ${money(boardGroup("Leo").levelCost)}의 절반인 ${money(sellValue(TUTORIAL_BOARD, squareOfStar("Regulus")))}씩 잡혀요. ${groupKo("Leo")} 완성 몫은 가장 밝은 ${ko("Regulus")}의 덤을 뺀 보통 별 값 ${copula(money(boardGroup("Leo").base))}.`,
  ),
  buildAssetQuiz(),
  plainAssetQuiz(
    "mortgaged",
    "auction",
    scene({
      round: 10,
      cash: [600, 1000],
      stars: [
        { square: squareOfStar("Adhara"), owner: 0 },
        { square: squareOfStar("Wezen"), owner: 0, mortgaged: true },
      ],
      marked: [squareOfStar("Wezen")],
    }),
    `별빛 ${wa(money(600))} ${label("Adhara")}·${obj(label("Wezen"))} 가졌고, ${obj(ko("Wezen"))} 우주국에 맡겼어요. 지금 판이 끝나면 내 자산은?`,
    (st) => {
      const sq = squareOfStar("Wezen");
      const total = assetsOf(st, 0);
      const counted = mortgagedAssetOf(st.board, sq);
      return [
        ["맡긴 별을 자산에서 뺌", total - counted],
        [
          "맡긴 별을 별 값의 절반으로 셈",
          total - counted + boardStar("Wezen").value / 2,
        ],
        [
          "맡긴 별도 맡기지 않은 별처럼 셈",
          total - counted + starAssetOf(st.board, sq),
        ],
      ];
    },
    `맡긴 ${topic(ko("Wezen"))} ${money(boardStar("Wezen").value)}의 ${pct(NUMBERS.starAsset)}인 ${money(starAssetOf(TUTORIAL_BOARD, squareOfStar("Wezen")))}에서 되찾을 때 낼 값, 곧 별 값의 ${pct(NUMBERS.unmortgage)}인 ${obj(money(unmortgageCost(TUTORIAL_BOARD, squareOfStar("Wezen"))))} 뺀 ${money(mortgagedAssetOf(TUTORIAL_BOARD, squareOfStar("Wezen")))}만 잡혀요.`,
  ),
];

/** 이용료·자산 금액 보기에 둘 틀린 셈을 단원마다 함께 고른다(`spreadMoneyRanks`, 같은 꼴 문제인 동점 퀴즈는 그대로) */
const SPREAD = spreadMoneyRanks<RentProblem | AssetProblem>([
  ...RAW_RENT_PROBLEMS,
  ...RAW_ASSET_PROBLEMS.filter((p) => p !== ASSET_TIE_PROBLEM),
]);
export const RENT_PROBLEMS: readonly RentProblem[] = SPREAD.slice(
  0,
  RAW_RENT_PROBLEMS.length,
) as RentProblem[];
export const ASSET_PROBLEMS: readonly AssetProblem[] = [
  ASSET_TIE_PROBLEM,
  ...(SPREAD.slice(RAW_RENT_PROBLEMS.length) as AssetProblem[]),
];

/* ───────────── 단원에 넣을 단계 ───────────── */

const quizzesOf = (lesson: string): Quiz[] => [
  ...RENT_PROBLEMS.filter((p) => p.lesson === lesson).map((p) => p.quiz),
  ...ASSET_PROBLEMS.filter(
    (p) => p.lesson === lesson && p !== ASSET_TIE_PROBLEM,
  ).map((p) => p.quiz),
];

/** 1단원 「은하 한 바퀴는 어떤 게임?」 */
export const ASSET_TIE_QUIZ: Quiz = ASSET_TIE_PROBLEM.quiz;
/** 3단원 「별 사기와 이용료」 */
export const BUY_RENT_QUIZZES = quizzesOf("buy");
/** 4단원 「별자리 잇기와 정거장」 */
export const LINK_RENT_QUIZZES = quizzesOf("link");
/** 6단원 「봉투 입찰과 사들이기」 */
export const AUCTION_RENT_QUIZZES = quizzesOf("auction");
/** 9단원 「실전」 */
export const REAL_RENT_QUIZZES = quizzesOf("real");

/** 9단원: 이용료가 달라지는 모든 경우를 셈하는 차례대로 */
export const REAL_RENT_EXPLAIN: Extract<Step, { kind: "explain" }> = {
  kind: "explain",
  title: "이용료 셈 모두",
  body: [
    `이용료는 이 순서로 셈해요. 먼저 정거장으로 별 값의 몇 %를 낼지 정해요. 1단은 주인이 그 별자리 별을 하나 가지면 ${pct(NUMBERS.rent.single)}, 둘이면 ${pct(NUMBERS.rent.pair)}, 완성하면 ${copula(pct(NUMBERS.rent.complete))}. 2단은 ${pct(NUMBERS.rent.level2)}, 3단은 ${pct(NUMBERS.rent.level3)}, 큰 정거장은 ${copula(pct(NUMBERS.rent.grand))}. 별 값에 곱해 10 단위로 반올림해요.`,
    `제철인 별자리면 별 값에 그 %와 ${NUMBERS.seasonal / 1000}배를 함께 곱해 한 번만 반올림해요. 이렇게 셈한 값이 제철이 아닐 때 값보다 ${money(NUMBERS.seasonalMin)} 넘게 많지 않으면, 제철이 아닐 때 값에 ${obj(money(NUMBERS.seasonalMin))} 더해 내요.`,
    `**유성우의 밤**은 판을 만들 때 켤 수 있는 규칙이에요. 켜면 모두가 마지막 ${COUNT_WORD[NUMBERS.meteorRounds]} 차례를 하는 동안 제철을 셈하지 않고, 제철이 아닐 때 값의 ${NUMBERS.meteor / 1000}배를 내요.`,
    "달이 있는 별의 별자리면 여기까지 셈한 값의 절반을 10 단위로 반올림해요.",
    "공문 「계절 바꾸기」는 다음 계절 변의 첫 별로 보내요. 그렇게 간 별에 주인이 있으면 여기까지 셈한 값의 절반을 10 단위로 반올림해 내요.",
    "우주국에 맡긴 별은 이용료를 받지 못해요.",
    `아래 문제는 제철 하늘과 달의 길을 켠 **기본 판**이에요. 둘이면 한 사람이 ${NUMBERS.turns.standard[2]}차례씩 하고, ${NUMBERS.turns.standard[2] / 4}차례마다 가을 → 겨울 → 봄 → 여름으로 계절이 바뀌어요.`,
  ],
};
