/*
 * 은하 한 바퀴 배우기 중급 「별빛 얼마나 남길까」(docs/60-curriculum-galaxy.md 2절 중급, 3절 다음 차례).
 *
 * 정답은 손으로 쓰지 않는다. 굴림 한 번에 낼 수 있는 가장 큰 이용료는 엔진 `rentOf`로 2~12칸 앞 남의 별을 모두 셈해
 * 고르고(컴퓨터 고수가 남길 별빛을 정할 때 쓰는 `@game/galaxy-ai` `rentAhead`와 같은 값, 시험이 본다), 더블·혜성은 엔진
 * 규칙(더블이면 한 번 더, 혜성 칸에서 한 번 더)대로 갈 수 있는 길을 모두 따라가 가장 큰 합을 고른다. 공문은 엔진 공문 처리
 * (`CARD_AMOUNTS`, 별 사실, 「계절 바꾸기」 반값, 「혜성 꼬리」)와 같은 셈으로, 별빛이 모자랄 때는 엔진 `liquidationOf`
 * (정거장을 모두 내리고 별을 모두 맡겨 마련할 수 있는 별빛)로 정리해 낼 수 있는지 가른다.
 * 퀴즈 정답·보기와 시험(`tutorial-reserve.test.ts`)이 같은 판정 함수(`judge`)를 쓰고, 문제마다 가르치는 개념(`concept`)만
 * 모르는 풀이(`CONCEPT_VARIANT`)로 셈하면 답이 달라진다. 글 속 숫자는 모두 사실(`ReserveFact`)이 「대상 이름 + 값」으로 채운다.
 *
 * 장면은 둘이서 하는 배우기 판(나와 컴퓨터)이다. 셈의 가정(공문 칸에서는 공문을 펴지 않은 것으로 봄, 사들이기·지원금은
 * 넣지 않음, 더블 문제는 둘째 굴림까지)은 설명 글과 질문에 밝힌다.
 */
import {
  activeCards,
  BOARD_SIZE,
  CARD_AMOUNTS,
  COMET,
  cardById,
  FACT_LIMITS,
  firstStarOfSide,
  levelCostAt,
  liquidationOf,
  matchesFact,
  mortgageValue,
  NUMBERS,
  rentOf,
  round10,
  type ScenarioStar,
  STAR_SQUARES,
  sellValue,
  sideOf,
  standingsOf,
  starAt,
} from "@game/galaxy-engine";

import { copula, obj, ro, topic } from "@/lib/josa";
import { lazyLesson, once } from "@/tutorial/lazy-lesson";

import { money } from "./format";
import type { GalaxyLesson } from "./tutorial";
import {
  type BoardScene,
  boardStar,
  type SceneFacts,
  sceneFacts,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

/** 주사위 두 개의 합(가장 작은·큰) */
export const ROLL_MIN = 2;
export const ROLL_MAX = 12;
/** 「계절 바꾸기」로 간 별의 이용료 몫(엔진 공문 14 처리와 같은 천분율) */
export const CARD_RENT_SHARE = 500;

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type ReserveFactKind =
  /** 굴림 한 번으로 멈출 수 있는 칸(values: 가장 작은 합, 가장 큰 합) */
  | "range"
  /** 내 우주선에서 별까지 칸 수와 이용료(target 별 id, values: 칸 수, 이용료) */
  | "ahead"
  /** 내 우주선에서 혜성 칸까지(values: 칸 수) */
  | "comet"
  /** 혜성 칸에서 별까지 칸 수와 이용료(target 별 id, values: 칸 수, 이용료) */
  | "fromComet"
  /** 한 차례 길의 한 걸음(target 칸 번호, values: 칸 수, 이용료, 더블로 한 번 더 1·0, 혜성 굴림 1·0) */
  | "leg"
  /** 이용료 합(values: 더한 이용료들…, 합) */
  | "total"
  /** 가진 별빛(values: 별빛) */
  | "cash"
  /** 별 값(target 별 id, values: 값) */
  | "price"
  /** 정거장 한 단 값(target 별자리 id, values: 값) */
  | "levelCost"
  /** 별을 산 뒤 별빛(values: 별빛, 별 값, 남는 별빛) */
  | "spent"
  /** 정리해 마련할 수 있는 별빛(values: 별빛, 내려 받는 값, 맡겨 받는 값, 합) */
  | "liquid"
  /** 공문 한 장이 이번에 내게 하는 값(target 공문 번호, values: 값, 셈에 든 수 둘) */
  | "card"
  /** 공문 규칙의 금액(target `CARD_AMOUNTS` 이름, values: 금액) */
  | "cardRule"
  /** 붉은 별의 표면 온도 기준(values: K) */
  | "kelvin"
  /** 정리 규칙의 천분율(target 규칙 이름 `sellBack`·`mortgage`·`cardRent`, values: 천분율) */
  | "pct"
  /** 자산(target 자리 "0"·"1", values: 자산) */
  | "assets"
  /** 정거장 단(target 별자리 id, values: 단) */
  | "level";

export interface ReserveFact {
  kind: ReserveFactKind;
  /** 별 id, 별자리 id, 칸 번호, 공문 번호, 규칙 이름, 자리, 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

/** 공문 제목 */
const cardTitle = (id: number) => `「${cardById(id).title}」`;

/** 칸 이름(별이면 별 이름) */
export function placeName(square: number): string {
  const sq = TUTORIAL_BOARD.squares[square];
  if (sq?.star) return sq.star.star.ko;
  switch (sq?.kind) {
    case "base":
      return "우주국";
    case "asteroid":
      return "소행성대";
    case "observatory":
      return "관측지";
    case "comet":
      return "혜성 칸";
    default:
      return "공문 칸";
  }
}

const pct = (permille: number) => `${permille / 10}%`;
const starKo = (id: string) => boardStar(id).star.ko;
const groupKo = (id: string) =>
  TUTORIAL_BOARD.groups.find((g) => g.id === id)?.ko ?? id;

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function reserveFactText(
  kind: ReserveFactKind,
  target: string,
  values: readonly number[],
): string {
  const [a = 0, b = 0, c = 0, d = 0] = values;
  switch (kind) {
    case "range":
      return `${a}~${b}칸 앞`;
    case "ahead":
      return `${starKo(target)}(${a}칸 앞, 이용료 ${money(b)})`;
    case "comet":
      return `${a}칸 앞`;
    case "fromComet":
      return `${starKo(target)}(혜성 칸에서 ${a}칸 앞, 이용료 ${money(b)})`;
    case "leg": {
      const place = placeName(Number(target));
      const go =
        d === 1
          ? `혜성 칸에서 한 번 더 굴려 ${a}칸 가`
          : `${c === 1 ? "더블로 " : ""}${a}칸 가`;
      return b > 0
        ? `${go} ${place}에 멈춰 이용료 ${money(b)}`
        : `${go} ${place}에 멈춰`;
    }
    case "total": {
      const parts = values.slice(0, -1).map(money);
      const total = money(values.at(-1) ?? 0);
      return parts.length > 1 ? `${parts.join(" + ")} = ${total}` : total;
    }
    case "cash":
      return `별빛 ${money(a)}`;
    case "price":
      return `${starKo(target)}(별 값 ${money(a)})`;
    case "levelCost":
      return `${groupKo(target)} 정거장 한 단 값 ${money(a)}`;
    case "spent":
      return `${money(a)} − ${money(b)} = ${money(c)}`;
    case "liquid":
      return `${money(a)} + 정거장을 내려 받는 ${money(b)} + 별을 맡겨 받는 ${money(c)} = ${money(d)}`;
    case "card":
      return cardText(Number(target), values);
    case "cardRule":
      return money(a);
    case "kelvin":
      return `${a.toLocaleString("ko-KR")} K`;
    case "pct":
      return pct(a);
    case "assets":
      return `${target === "0" ? "나" : "컴퓨터"} ${money(a)}`;
    case "level":
      return a >= 4 ? "큰 정거장" : `정거장 ${a}단`;
  }
}

/** 공문 한 장의 값 글(values: 값, 셈에 든 수 둘) */
function cardText(id: number, values: readonly number[]): string {
  const [amount = 0, x = 0, y = 0] = values;
  const title = topic(cardTitle(id));
  switch (id) {
    case 6:
      if (x === 0 && y === 0) return `${title} 내 정거장이 없어 ${money(0)}`;
      if (x === 0)
        return `${title} 큰 정거장 ${y}개 × ${money(CARD_AMOUNTS.inspectGrand)} = ${money(amount)}`;
      return y > 0
        ? `${title} 정거장 ${x}단 × ${money(CARD_AMOUNTS.inspectLevel)} + 큰 정거장 ${y}개 × ${money(CARD_AMOUNTS.inspectGrand)} = ${money(amount)}`
        : `${title} 정거장 ${x}단 × ${money(CARD_AMOUNTS.inspectLevel)} = ${money(amount)}`;
    case 8:
      return x === 0
        ? `${title} 내 붉은 별이 없어 ${money(0)}`
        : `${title} 붉은 별 ${x}개 × ${money(CARD_AMOUNTS.red)} = ${money(amount)}`;
    case 9:
      return amount > 0
        ? `${title} 내 자산이 가장 많아 ${money(amount)}`
        : `${title} 내 자산이 가장 많지 않아 ${money(0)}`;
    case 14:
      return amount > 0
        ? `${title} ${placeName(x)}에 가서 이용료 ${money(y)}의 절반 ${money(amount)}`
        : `${title} ${placeName(x)}에 가서 낼 이용료가 없어 ${money(0)}`;
    case 15:
      return amount > 0
        ? `${title} 혜성 칸에서 한 번 더 굴려 ${x}칸 가 ${placeName((COMET + x) % BOARD_SIZE)}에 멈추면 이용료 ${money(amount)}`
        : `${title} 혜성 칸에서 닿는 컴퓨터 별이 없어 ${money(0)}`;
    default:
      return `${title} ${money(amount)}`;
  }
}

class Facts {
  readonly list: ReserveFact[] = [];
  add(kind: ReserveFactKind, target: string, ...values: number[]): string {
    const text = reserveFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 셈 ───────────── */

/** 개념 하나만 모르는 풀이. 틀린 보기도 이 풀이로 낸다 */
export type Variant =
  /** 닿지 않는 별까지, 판 위 남의 별 이용료 가운데 가장 큰 값을 본다 */
  | "allBoard"
  /** 바로 앞 칸(1칸 앞)에도 멈출 수 있다고 본다 */
  | "fromOne"
  /** 주사위 하나처럼 1~6칸 앞만 본다 */
  | "oneDie"
  /** 더블이어도 한 번 더 굴리지 않는다고 본다 */
  | "noAgain"
  /** 홀수 합도 더블일 수 있다고 본다(더블은 짝수 합이라는 것을 모름) */
  | "anyAgain"
  /** 혜성 칸에서 한 번 더 굴리는 것을 모른다 */
  | "noComet"
  /** 별빛을 내는 공문만 보고, 우주선을 옮기는 공문으로 내는 이용료를 모른다 */
  | "payOnly"
  /** 「정거장 안전 점검」에서 큰 정거장도 단마다(넷째 단까지 ✦10씩) 낸다고 본다(큰 정거장 값을 모름) */
  | "grandAsLevels"
  /** 별을 산 값을 빼지 않은 별빛으로 견준다 */
  | "beforeBuy"
  /** 별빛이 모자라면 정리할 길 없이 바로 운항 중단이라고 본다 */
  | "cashOnly"
  /** 정거장을 내리면 한 단 값을, 별을 맡기면 별 값을 다 받는다고 본다 */
  | "fullLiquidation"
  /** 단원 중심 개념을 모르는 풀이: 굴림 한 번과 지금 가진 별빛만 본다(더블·혜성·이동 공문·산 값·정리를 모름) */
  | "naive";

/** 중심 개념을 모르는 풀이(naive)가 함께 모르는 것 */
const NAIVE: readonly Variant[] = [
  "noAgain",
  "anyAgain",
  "noComet",
  "payOnly",
  "beforeBuy",
  "cashOnly",
];
/** 이 풀이가 그 규칙을 모르나 */
const on = (variant: Variant | undefined, rule: Variant) =>
  variant === rule || (variant === "naive" && NAIVE.includes(rule));

/** 남의 별 이용료(나는 0번 자리) */
function othersRent(facts: SceneFacts, square: number): number {
  const owner = facts.owners[square] ?? -1;
  return owner >= 0 && owner !== 0 ? rentOf(facts, square) : 0;
}

/** 굴림 한 번으로 멈출 수 있는 칸 수(풀이에 따라) */
function reach(variant?: Variant): number[] {
  const [lo, hi] =
    variant === "fromOne"
      ? [1, ROLL_MAX]
      : variant === "oneDie"
        ? [1, 6]
        : [ROLL_MIN, ROLL_MAX];
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/** 굴림 한 번으로 멈춘 칸에서 낼 수 있는 가장 큰 이용료와 그 칸 */
export function rollWorst(
  facts: SceneFacts,
  from: number,
  variant?: Variant,
): { rent: number; square: number | null } {
  const squares =
    variant === "allBoard"
      ? [...STAR_SQUARES]
      : reach(variant).map((k) => (from + k) % BOARD_SIZE);
  let best = { rent: 0, square: null as number | null };
  for (const sq of squares) {
    const rent = othersRent(facts, sq);
    if (rent > best.rent) best = { rent, square: sq };
  }
  return best;
}

/**
 * 첫 굴림이 더블일 때 그 굴림으로 멈춘 칸에서 낼 수 있는 가장 큰 이용료와 그 칸. 더블은 같은 눈 둘의 합이라 짝수 칸 앞에만
 * 멈춘다(풀이 anyAgain은 홀수 칸 앞에도 멈춘다고 본다)
 */
export function doubleLandWorst(
  facts: SceneFacts,
  from: number,
  variant?: Variant,
): { rent: number; square: number | null } {
  let best = { rent: 0, square: null as number | null };
  for (let k = ROLL_MIN; k <= ROLL_MAX; k++) {
    if (k % 2 !== 0 && !on(variant, "anyAgain")) continue;
    const sq = (from + k) % BOARD_SIZE;
    const rent = othersRent(facts, sq);
    if (rent > best.rent) best = { rent, square: sq };
  }
  return best;
}

/** 한 차례 길의 한 걸음 */
export interface Leg {
  /** 움직인 칸 수(굴린 눈의 합) */
  sum: number;
  /** 더블이라 한 번 더 굴렸다 */
  double: boolean;
  /** 혜성 칸에서 한 번 더 굴린 걸음 */
  comet: boolean;
  square: number;
  rent: number;
}

export interface TurnWorst {
  total: number;
  legs: Leg[];
}

const NO_WAY: TurnWorst = { total: 0, legs: [] };
/** 합이 크면 그쪽, 같으면 걸음이 적은 쪽 */
const better = (a: TurnWorst, b: TurnWorst) =>
  b.total > a.total || (b.total === a.total && b.legs.length < a.legs.length)
    ? b
    : a;

/** 한 번 굴려 나올 수 있는 (합, 더블). 풀이 anyAgain은 홀수 합도 더블일 수 있다고 본다 */
function outcomes(variant?: Variant): { sum: number; double: boolean }[] {
  const list: { sum: number; double: boolean }[] = [];
  for (let s = ROLL_MIN; s <= ROLL_MAX; s++) {
    if (s % 2 === 0 || on(variant, "anyAgain"))
      list.push({ sum: s, double: true });
    if (s > ROLL_MIN && s < ROLL_MAX) list.push({ sum: s, double: false });
  }
  return list;
}

/**
 * 이번 차례에 별에 멈춰 낼 수 있는 이용료 합이 가장 큰 길(엔진 규칙대로: 더블이면 한 번 더 굴리고, 혜성 칸에 멈추면
 * 한 번 더 굴린다. 혜성 굴림은 더블이어도 또 굴리지 않고, 앞서 나온 더블의 한 번 더는 그대로 남는다).
 * 공문 칸은 공문을 펴도 아무 일이 없다고 본다(공문은 따로 셈한다).
 * - `double`: 첫 굴림이 더블인 경우만 보고, 더블로 한 번 더 굴린 둘째 굴림까지 센다(둘째도 더블이면 셋째 굴림이 있지만 세지 않는다)
 * - 아니면 굴림 한 번(더블로 한 번 더 굴리는 것은 세지 않는다)과 혜성 칸에서 한 번 더 굴리는 것
 */
export function turnWorst(
  facts: SceneFacts,
  from: number,
  double: boolean,
  variant?: Variant,
): TurnWorst {
  const rolls = double ? 2 : 1;
  const land = (
    square: number,
    leg: Omit<Leg, "square" | "rent">,
    again: boolean,
    done: number,
  ): TurnWorst => {
    const rent = othersRent(facts, square);
    let next = NO_WAY;
    if (square === COMET && !on(variant, "noComet")) {
      for (let s = ROLL_MIN; s <= ROLL_MAX; s++)
        next = better(
          next,
          land(
            (COMET + s) % BOARD_SIZE,
            { sum: s, double: false, comet: true },
            again,
            done,
          ),
        );
    } else if (again) next = roll(square, done);
    return {
      total: rent + next.total,
      legs: [{ ...leg, square, rent }, ...next.legs],
    };
  };
  const roll = (position: number, done: number): TurnWorst => {
    let best = NO_WAY;
    for (const o of outcomes(done === 0 ? variant : undefined)) {
      if (done === 0 && double && !o.double) continue;
      const again = o.double && !on(variant, "noAgain") && done + 1 < rolls;
      best = better(
        best,
        land(
          (position + o.sum) % BOARD_SIZE,
          { sum: o.sum, double: again, comet: false },
          again,
          done + 1,
        ),
      );
    }
    return best;
  };
  return roll(from, 0);
}

/** 공문 한 장이 이번에 내게 하는 값과 셈에 든 수 */
export function cardCost(
  facts: SceneFacts,
  at: number,
  card: number,
  variant?: Variant,
): { amount: number; x: number; y: number } {
  const mine = STAR_SQUARES.filter((sq) => facts.owners[sq] === 0);
  const zero = { amount: 0, x: 0, y: 0 };
  switch (card) {
    case 6: {
      const open = mine.filter((sq) => !facts.mortgaged[sq]);
      if (variant === "grandAsLevels") {
        const all = open.reduce((t, sq) => t + (facts.levels[sq] ?? 0), 0);
        return { amount: all * CARD_AMOUNTS.inspectLevel, x: all, y: 0 };
      }
      const grands = open.filter((sq) => (facts.levels[sq] ?? 0) >= 4).length;
      const levels = open
        .filter((sq) => (facts.levels[sq] ?? 0) < 4)
        .reduce((t, sq) => t + (facts.levels[sq] ?? 0), 0);
      return {
        amount:
          levels * CARD_AMOUNTS.inspectLevel +
          grands * CARD_AMOUNTS.inspectGrand,
        x: levels,
        y: grands,
      };
    }
    case 7:
      return { amount: CARD_AMOUNTS.dust, x: 0, y: 0 };
    case 8: {
      const red = mine.filter((sq) => {
        const star = starAt(facts.board, sq);
        return star !== null && matchesFact(star.star, "red");
      }).length;
      return { amount: red * CARD_AMOUNTS.red, x: red, y: 0 };
    }
    case 9: {
      const ranking = standingsOf(facts).filter((r) => !r.out);
      const richest = ranking[0];
      const poorest = ranking.at(-1);
      const pays =
        !!richest &&
        !!poorest &&
        richest.rank !== poorest.rank &&
        richest.seat === 0;
      return { amount: pays ? CARD_AMOUNTS.support : 0, x: 0, y: 0 };
    }
    case 14: {
      if (on(variant, "payOnly")) return zero;
      const to = firstStarOfSide((sideOf(at) ?? 0) + 1);
      const rent = othersRent(facts, to);
      if (rent <= 0) return { amount: 0, x: to, y: 0 };
      return {
        amount: Math.max(10, round10(rent, CARD_RENT_SHARE)),
        x: to,
        y: rent,
      };
    }
    case 15: {
      if (on(variant, "payOnly") || on(variant, "noComet")) return zero;
      let best = { amount: 0, x: ROLL_MIN, y: 0 };
      for (let s = ROLL_MIN; s <= ROLL_MAX; s++) {
        const rent = othersRent(facts, (COMET + s) % BOARD_SIZE);
        if (rent > best.amount) best = { amount: rent, x: s, y: 0 };
      }
      return best;
    }
    default:
      return zero;
  }
}

/** 별빛을 내게 할 수 있는 공문(별빛을 내는 공문 넷과 이용료를 내게 하는 이동 공문 둘) */
export const COSTLY_CARDS = [6, 7, 8, 9, 14, 15] as const;

/** 이 공문 칸에서 펴는 공문 한 장으로 이번에 낼 수 있는 가장 큰 값 */
export function cardWorst(
  facts: SceneFacts,
  at: number,
  variant?: Variant,
): { card: number; amount: number } {
  const active = activeCards(facts.board);
  let best = { card: 0, amount: 0 };
  for (const card of COSTLY_CARDS) {
    if (!active.includes(card)) continue;
    const { amount } = cardCost(facts, at, card, variant);
    if (amount > best.amount) best = { card, amount };
  }
  return best;
}

/** 정리해 마련할 수 있는 별빛(풀이에 따라). 맞는 값은 엔진 `liquidationOf`와 같다(시험이 본다) */
export function liquidOf(facts: SceneFacts, variant?: Variant) {
  const cash = facts.cash[0] ?? 0;
  const mine = STAR_SQUARES.filter((sq) => facts.owners[sq] === 0);
  const full = variant === "fullLiquidation";
  const sells = mine.reduce(
    (t, sq) =>
      t +
      Math.max(0, (facts.levels[sq] ?? 1) - 1) *
        (full ? levelCostAt(facts.board, sq) : sellValue(facts.board, sq)),
    0,
  );
  const mortgages = mine
    .filter((sq) => !facts.mortgaged[sq])
    .reduce(
      (t, sq) =>
        t +
        (full
          ? (starAt(facts.board, sq)?.value ?? 0)
          : mortgageValue(facts.board, sq)),
      0,
    );
  const total = on(variant, "cashOnly") ? cash : cash + sells + mortgages;
  return { cash, sells, mortgages, total };
}

/** 엔진이 센 정리 값(시험이 `liquidOf`와 견준다) */
export const engineLiquid = (facts: SceneFacts) => liquidationOf(facts, 0);

/* ───────────── 문제 ───────────── */

export type Concept =
  /** 다음 굴림으로는 2~12칸 앞에만 멈춘다(닿지 않는 별은 이번에 걱정하지 않는다) */
  | "reach"
  /** 주사위 두 개의 합은 2부터라 바로 앞 칸에는 멈추지 않는다 */
  | "twoMin"
  /** 더블이면 한 번 더 굴려 한 차례에 두 번 낸다 */
  | "again"
  /** 더블은 짝수 합이라 한 번 더 굴리는 길은 짝수 칸 앞에서 시작한다 */
  | "evenDouble"
  /** 혜성 칸에서 한 번 더 굴린다 */
  | "comet"
  /** 우주선을 옮기는 공문도 이용료를 내게 한다 */
  | "cardMove"
  /** 「정거장 안전 점검」은 정거장 단마다 낸다 */
  | "cardLevels"
  /** 별을 사면 남는 별빛으로 다음 굴림을 견딘다 */
  | "spend"
  /** 별빛이 모자라도 정거장을 내리고 별을 맡겨 마련하면 낸다 */
  | "raise"
  /** 내리면 한 단 값의 절반, 맡기면 별 값의 절반만 마련된다 */
  | "liquidation";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  reach: "allBoard",
  twoMin: "fromOne",
  again: "noAgain",
  evenDouble: "anyAgain",
  comet: "noComet",
  cardMove: "payOnly",
  cardLevels: "grandAsLevels",
  spend: "beforeBuy",
  raise: "cashOnly",
  liquidation: "fullLiquidation",
};

export type Ask =
  /** 굴림 한 번으로 멈춘 칸에서 낼 수 있는 가장 큰 이용료 */
  | { kind: "roll" }
  /** 첫 굴림이 더블이면 둘째 굴림까지 별에 멈춰 낼 수 있는 이용료 합의 가장 큰 값 */
  | { kind: "double" }
  /** 첫 굴림이 더블일 때 그 굴림으로 멈춘 칸에서 낼 수 있는 가장 큰 이용료 */
  | { kind: "doubleLand" }
  /** 굴림 한 번과 혜성 칸에서 한 번 더 굴려 별에 멈춰 낼 수 있는 이용료 합의 가장 큰 값 */
  | { kind: "comet" }
  /** 이 공문 칸에서 펴는 공문 한 장으로 이번에 낼 수 있는 가장 큰 값 */
  | { kind: "card" }
  /** 굴림 한 번의 가장 큰 이용료를 낼 수 있나(별을 사면 산 별에서 굴리는 다음 차례를 산 뒤 별빛으로) */
  | { kind: "pay"; buy?: string };

/** 「낼 수 있나」 보기(판정 값 0·1·2) */
export const PAY_OPTIONS = [
  "별빛으로 바로 내요",
  "정거장을 내리거나 별을 맡겨 내요",
  "운항 중단될 수 있어요",
];

export interface ReserveProblem {
  id: string;
  concept: Concept;
  ask: Ask;
  wrong: Variant[];
  scene: BoardScene;
  quiz: Quiz;
  facts: ReserveFact[];
}

/** 별을 사면 바뀌는 판 사실(내 별이 되고 별빛이 준다. 풀이 beforeBuy는 별빛을 그대로 둔다) */
export function afterBuy(
  facts: SceneFacts,
  star: string,
  variant?: Variant,
): SceneFacts {
  const square = squareOfStar(star);
  const owners = [...facts.owners];
  const levels = [...facts.levels];
  const cash = [...facts.cash];
  owners[square] = 0;
  levels[square] = 1;
  if (!on(variant, "beforeBuy"))
    cash[0] = (cash[0] ?? 0) - boardStar(star).value;
  return { ...facts, owners, levels, cash };
}

/** 굴리는 자리(별을 사면 산 별) */
const rollFrom = (scene: BoardScene, ask: Ask) =>
  ask.kind === "pay" && ask.buy
    ? squareOfStar(ask.buy)
    : (scene.positions?.[0] ?? 0);

/** 「낼 수 있나」 판정: 0 바로 냄, 1 정리해 냄, 2 운항 중단될 수 있음 */
export function payOutcome(
  scene: BoardScene,
  buy: string | undefined,
  variant?: Variant,
): {
  outcome: number;
  rent: number;
  square: number | null;
  cash: number;
  liquid: number;
} {
  const before = sceneFacts(scene);
  const facts = buy ? afterBuy(before, buy, variant) : before;
  const { rent, square } = rollWorst(
    facts,
    rollFrom(scene, { kind: "pay", ...(buy ? { buy } : {}) }),
  );
  const liquid = liquidOf(facts, variant);
  const outcome = liquid.cash >= rent ? 0 : liquid.total >= rent ? 1 : 2;
  return { outcome, rent, square, cash: liquid.cash, liquid: liquid.total };
}

/** 판정 값(풀이를 주면 그 풀이로 셈한 값). 「낼 수 있나」는 보기 번호 */
export function amountOf(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): number {
  const facts = sceneFacts(scene);
  const from = scene.positions?.[0] ?? 0;
  switch (ask.kind) {
    case "roll":
      return rollWorst(facts, from, variant).rent;
    case "doubleLand":
      return doubleLandWorst(facts, from, variant).rent;
    case "double":
    case "comet":
      return turnWorst(facts, from, ask.kind === "double", variant).total;
    case "card":
      return cardWorst(facts, from, variant).amount;
    case "pay":
      return payOutcome(scene, ask.buy, variant).outcome;
  }
}

/** 보기 값(금액 문제는 작은 것부터)과 정답 차례. 퀴즈와 시험이 같이 쓴다 */
export function judge(
  scene: BoardScene,
  ask: Ask,
  wrong: readonly Variant[],
  variant?: Variant,
): { answer: number; values: number[] } {
  if (ask.kind === "pay")
    return {
      answer: amountOf(scene, ask, variant),
      values: PAY_OPTIONS.map((_, i) => i),
    };
  const values = [
    ...new Set([
      amountOf(scene, ask),
      ...wrong.map((w) => amountOf(scene, ask, w)),
    ]),
  ].sort((a, b) => a - b);
  return { answer: values.indexOf(amountOf(scene, ask, variant)), values };
}

/* ───────────── 질문·해설 글 ───────────── */

/** 칸 수(앞으로) */
export const aheadOf = (from: number, to: number) =>
  (to - from + BOARD_SIZE) % BOARD_SIZE;

const idOf = (square: number) =>
  TUTORIAL_BOARD.squares[square]?.star?.star.id ?? "";

/** 컴퓨터 별(가까운 것부터) */
function botStars(facts: SceneFacts, from: number): number[] {
  return STAR_SQUARES.filter((sq) => othersRent(facts, sq) > 0).sort(
    (a, b) => aheadOf(from, a) - aheadOf(from, b),
  );
}

/** 「컴퓨터 별은 …예요.」 내 우주선에서 칸 수와 이용료 */
function botLine(f: Facts, facts: SceneFacts, from: number): string {
  const list = botStars(facts, from).map((sq) =>
    f.add("ahead", idOf(sq), aheadOf(from, sq), othersRent(facts, sq)),
  );
  return `컴퓨터 별은 ${copula(list.join(", "))}.`;
}

/** 「혜성 칸에서 닿는 컴퓨터 별은 …예요.」 */
function cometBots(f: Facts, facts: SceneFacts): string {
  const list = reach()
    .map((k) => (COMET + k) % BOARD_SIZE)
    .filter((sq) => othersRent(facts, sq) > 0)
    .map((sq) =>
      f.add("fromComet", idOf(sq), aheadOf(COMET, sq), othersRent(facts, sq)),
    );
  return list.length === 0
    ? "혜성 칸에서 닿는 컴퓨터 별은 없어요."
    : `혜성 칸에서 닿는 컴퓨터 별은 ${copula(list.join(", "))}.`;
}

/** 굴림 한 번 해설: 닿는 컴퓨터 별을 모두 보이고 가장 큰 것을 고른다 */
function rollExplain(f: Facts, scene: BoardScene): string {
  const facts = sceneFacts(scene);
  const from = scene.positions?.[0] ?? 0;
  const inReach = reach()
    .map((k) => (from + k) % BOARD_SIZE)
    .filter((sq) => othersRent(facts, sq) > 0);
  const best = rollWorst(facts, from);
  const lines = [
    `굴림 한 번으로 멈출 수 있는 칸은 ${copula(f.add("range", "", ROLL_MIN, ROLL_MAX))}.`,
    `그 안의 컴퓨터 별은 ${inReach.map((sq) => placeName(sq)).join("·")}이고, 이용료가 가장 큰 별은 ${copula(f.add("ahead", idOf(best.square ?? 0), aheadOf(from, best.square ?? 0), best.rent))}.`,
  ];
  const outside = botStars(facts, from).filter(
    (sq) => othersRent(facts, sq) > best.rent && !inReach.includes(sq),
  );
  const next = outside.filter((sq) => aheadOf(from, sq) < ROLL_MIN);
  const far = outside.filter((sq) => aheadOf(from, sq) >= ROLL_MIN);
  if (next.length > 0)
    lines.push(
      `${topic(next.map(placeName).join("·"))} 이용료가 더 크지만 바로 앞 칸이라 주사위 두 개로는 멈추지 못해요.`,
    );
  if (far.length > 0)
    lines.push(
      `${topic(far.map(placeName).join("·"))} 이용료가 더 크지만 너무 멀어 이번 굴림으로는 멈추지 못해요.`,
    );
  return lines.join(" ");
}

/** 첫 더블 해설: 짝수 칸 앞의 컴퓨터 별만 닿는다 */
function doubleLandExplain(f: Facts, scene: BoardScene): string {
  const facts = sceneFacts(scene);
  const from = scene.positions?.[0] ?? 0;
  const best = doubleLandWorst(facts, from);
  const odd = reach()
    .filter((k) => k % 2 !== 0)
    .map((k) => (from + k) % BOARD_SIZE)
    .filter((sq) => othersRent(facts, sq) > best.rent);
  const lines = [
    "더블은 같은 눈 둘의 합이라 늘 짝수예요. 그래서 첫 굴림이 더블이면 짝수 칸 앞에만 멈춰요.",
    `짝수 칸 앞의 컴퓨터 별 가운데 이용료가 가장 큰 별은 ${copula(f.add("ahead", idOf(best.square ?? 0), aheadOf(from, best.square ?? 0), best.rent))}.`,
  ];
  if (odd.length > 0)
    lines.push(
      `${topic(odd.map(placeName).join("·"))} 이용료가 더 크지만 홀수 칸 앞이라 더블로는 멈추지 못해요.`,
    );
  return lines.join(" ");
}

/** 더블·혜성 해설: 가장 많이 내는 길의 걸음과 합 */
function turnExplain(f: Facts, scene: BoardScene, double: boolean): string {
  const facts = sceneFacts(scene);
  const from = scene.positions?.[0] ?? 0;
  const worst = turnWorst(facts, from, double);
  const legs = worst.legs.map((leg, i) => {
    const text = f.add(
      "leg",
      String(leg.square),
      leg.sum,
      leg.rent,
      leg.double ? 1 : 0,
      leg.comet ? 1 : 0,
    );
    const lead = i > 0 && !leg.comet ? "다시 " : "";
    return leg.rent > 0 ? `${lead}${obj(text)} 내요.` : `${lead}${text}요.`;
  });
  const paid = worst.legs.filter((l) => l.rent > 0).map((l) => l.rent);
  const total = f.add("total", "", ...paid, worst.total);
  return [
    ...(double
      ? [
          "더블은 같은 눈 둘의 합이라, 첫 굴림이 더블이면 짝수 칸 앞에만 멈춰요.",
        ]
      : []),
    `가장 많이 내는 경우를 따라가 봐요. ${legs.join(" ")}`,
    paid.length > 1
      ? `모두 더하면 ${copula(total)}.`
      : `이 차례에 내는 이용료는 ${copula(total)}.`,
  ].join(" ");
}

/** 공문 해설: 별빛을 내게 하는 공문마다 값, 가장 큰 것 */
function cardExplain(f: Facts, scene: BoardScene): string {
  const facts = sceneFacts(scene);
  const at = scene.positions?.[0] ?? 0;
  const active = activeCards(facts.board);
  const parts = COSTLY_CARDS.filter((c) => active.includes(c)).map((card) => {
    const { amount, x, y } = cardCost(facts, at, card);
    return f.add("card", String(card), amount, x, y);
  });
  const best = cardWorst(facts, at);
  return [
    `별빛을 내게 하는 공문 여섯을 셈하면 ${copula(parts.join(", "))}.`,
    `${cardTitle(11)}·${topic(cardTitle(13))} 이번에 별빛을 내지 않고, 나머지 공문은 별빛을 받는 공문이에요.`,
    `그래서 가장 큰 값은 ${cardTitle(best.card)}의 ${copula(f.add("total", "", best.amount))}.`,
  ].join(" ");
}

/** 「낼 수 있나」 해설 */
function payExplain(
  f: Facts,
  scene: BoardScene,
  ask: Extract<Ask, { kind: "pay" }>,
): string {
  const before = sceneFacts(scene);
  const facts = ask.buy ? afterBuy(before, ask.buy) : before;
  const from = rollFrom(scene, ask);
  const r = payOutcome(scene, ask.buy);
  const lines: string[] = [];
  if (ask.buy)
    lines.push(
      `사면 남는 별빛은 ${copula(f.add("spent", "", before.cash[0] ?? 0, boardStar(ask.buy).value, r.cash))}.`,
    );
  lines.push(
    `${ask.buy ? `다음 차례에 ${placeName(from)}에서` : "이번에"} 굴림 한 번으로 멈춘 칸의 이용료 가운데 가장 큰 것은 ${copula(f.add("ahead", idOf(r.square ?? 0), aheadOf(from, r.square ?? 0), r.rent))}.`,
  );
  const cash = ask.buy ? "left" : "";
  if (r.outcome === 0) {
    lines.push(
      `${topic(f.add("cash", cash, r.cash))} 이보다 적지 않아 별빛으로 바로 내요.`,
    );
    return lines.join(" ");
  }
  const liquid = liquidOf(facts);
  lines.push(
    `${topic(ro(f.add("cash", cash, r.cash)))} 모자라요. 정거장을 모두 내리고 별을 모두 맡기면 ${copula(f.add("liquid", "", liquid.cash, liquid.sells, liquid.mortgages, liquid.total))}.`,
  );
  lines.push(
    r.outcome === 1
      ? "이용료보다 적지 않아 정거장을 내리고 별을 맡겨 낼 수 있어요."
      : "그래도 이용료보다 적어 운항 중단될 수 있어요.",
  );
  return lines.join(" ");
}

/* ───────────── 문제 목록 ───────────── */

interface Spec {
  id: string;
  concept: Concept;
  ask: Ask;
  wrong: Variant[];
  /** 내 우주선 자리 */
  at: number;
  /** 내 별빛(적지 않으면 넉넉히) */
  cash?: number;
  stars: ScenarioStar[];
  /** 질문 글(사실을 받아 숫자를 쓴다) */
  question: (f: Facts, facts: SceneFacts) => string;
}

const bot = (level: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 1, level }));
const mine = (level: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner: 0, level }));

/** 컴퓨터 별빛(판 처음 별빛) */
const BOT_CASH = NUMBERS.startFunds.standard;
/** 이용료만 묻는 문제의 내 별빛(넉넉히) */
const PLENTY = 2000;
/** 문제 장면의 차례(별에 주인이 있고 정거장을 올릴 만큼 지난 판 가운데) */
const ROUND = 12;

/** 「내 우주선이 ○○에 있어요.」 */
const shipAt = (at: number) => `내 우주선이 ${placeName(at)}에 있어요.`;

/** 내 별과 정거장(정리 문제): 별 값과 정거장 단 */
function myLine(f: Facts, facts: SceneFacts): string {
  const stars = STAR_SQUARES.filter((sq) => facts.owners[sq] === 0);
  const groups = [
    ...new Set(stars.map((sq) => starAt(facts.board, sq)?.group ?? -1)),
  ];
  const lines = groups.map((g) => {
    const squares = stars.filter((sq) => starAt(facts.board, sq)?.group === g);
    const level = facts.levels[squares[0] ?? 0] ?? 1;
    const group = TUTORIAL_BOARD.groups[g]?.id ?? "";
    const names = squares
      .map((sq) =>
        f.add("price", idOf(sq), starAt(facts.board, sq)?.value ?? 0),
      )
      .join("·");
    const all = squares.length > 1 ? "모두 " : "";
    const head = `내 ${groupKo(group)} 별 ${topic(names)} ${all}${f.add("level", group, level)}`;
    return level <= 1
      ? `${copula(head)}.`
      : `${head}이고, ${copula(f.add("levelCost", group, levelCostAt(facts.board, squares[0] ?? 0)))}.`;
  });
  return lines.join(" ");
}

/** 내 별 가운데 붉은 별(공문 「붉은 별 장비 교체」) */
function redLine(facts: SceneFacts): string {
  const red = STAR_SQUARES.filter((sq) => {
    const star = starAt(facts.board, sq);
    return (
      facts.owners[sq] === 0 && star !== null && matchesFact(star.star, "red")
    );
  });
  return red.length === 0
    ? "내 별 가운데 붉은 별은 없어요."
    : `내 별 가운데 붉은 별은 ${copula(red.map(placeName).join("·"))}.`;
}

/** 「혜성 칸은 n칸 앞에 있어요.」 */
const cometLine = (f: Facts, from: number) =>
  `${topic("혜성 칸")} ${f.add("comet", "", aheadOf(from, COMET))}에 있어요.`;

/** 「계절 바꾸기」로 가는 별과 그 주인 */
function seasonLine(facts: SceneFacts, at: number): string {
  const to = firstStarOfSide((sideOf(at) ?? 0) + 1);
  const owner = facts.owners[to] ?? -1;
  const whose =
    owner < 0 ? "주인 없는 별" : owner === 0 ? "내 별" : "컴퓨터 별";
  return `「계절 바꾸기」로 가는 다음 계절 변의 첫 별은 ${placeName(to)}이고, ${copula(whose)}.`;
}

/** 「자산은 나 …, 컴퓨터 …예요.」 */
function assetsLine(f: Facts, facts: SceneFacts): string {
  const of = (seat: number) =>
    standingsOf(facts).find((r) => r.seat === seat)?.assets ?? 0;
  return `자산은 ${f.add("assets", "0", of(0))}, ${copula(f.add("assets", "1", of(1)))}.`;
}

const SPECS: Spec[] = [
  {
    id: "reach",
    concept: "reach",
    ask: { kind: "roll" },
    wrong: ["allBoard", "oneDie"],
    at: 1,
    stars: [
      ...bot(1, "Izar", "Betelgeuse", "Rigel"),
      ...bot(2, "Adhara", "Sirius", "Wezen"),
    ],
    question: (f, facts) =>
      `${shipAt(1)} ${botLine(f, facts, 1)} 이번 굴림 한 번으로 멈춘 칸에서 낼 수 있는 이용료 가운데 가장 큰 값은 얼마일까요?`,
  },
  {
    id: "two-min",
    concept: "twoMin",
    ask: { kind: "roll" },
    wrong: ["fromOne"],
    at: 2,
    stars: [
      ...bot(1, "Izar", "Betelgeuse", "Rigel"),
      ...bot(3, "Algieba", "Denebola", "Regulus"),
    ],
    question: (f, facts) =>
      `${shipAt(2)} ${botLine(f, facts, 2)} 이번 굴림 한 번으로 멈춘 칸에서 낼 수 있는 이용료 가운데 가장 큰 값은 얼마일까요?`,
  },
  {
    id: "again",
    concept: "again",
    ask: { kind: "double" },
    wrong: ["noAgain"],
    at: 1,
    stars: [
      ...bot(2, "Adhara", "Sirius", "Wezen"),
      ...bot(1, "Alshain", "Altair"),
    ],
    question: (f, facts) =>
      `${shipAt(1)} ${cometLine(f, 1)} ${botLine(f, facts, 1)} 첫 굴림이 더블이면, 둘째 굴림까지 별에 멈춰 내는 이용료를 모두 더해 가장 많이 얼마까지 낼 수 있을까요? 공문 칸에서는 아무 일이 없다고 봐요.`,
  },
  {
    id: "even",
    concept: "evenDouble",
    ask: { kind: "doubleLand" },
    wrong: ["anyAgain"],
    at: 1,
    stars: [...bot(1, "Izar", "Rigel", "Bellatrix"), ...mine(1, "Betelgeuse")],
    question: (f, facts) =>
      `${shipAt(1)} ${botLine(f, facts, 1)} 첫 굴림이 더블이면, 그 굴림으로 멈춘 칸에서 낼 수 있는 이용료 가운데 가장 큰 값은 얼마일까요?`,
  },
  {
    id: "comet",
    concept: "comet",
    ask: { kind: "comet" },
    wrong: ["noComet"],
    at: 17,
    stars: [
      ...bot(3, "Alshain", "Tarazed", "Altair"),
      ...bot(1, "Arcturus", "Vega"),
    ],
    question: (f, facts) =>
      `${shipAt(17)} ${cometLine(f, 17)} ${botLine(f, facts, 17)} 더블로 한 번 더 굴리는 것은 빼고, 이번 차례에 별에 멈춰 낼 수 있는 이용료 가운데 가장 큰 값은 얼마일까요?`,
  },
  {
    id: "card-move",
    concept: "cardMove",
    ask: { kind: "card" },
    wrong: ["payOnly"],
    at: 12,
    stars: [
      ...bot(3, "Alshain", "Tarazed", "Altair"),
      ...mine(1, "Markab", "Scheat"),
    ],
    question: (f, facts) =>
      `공문 칸에 멈췄어요. ${cometBots(f, facts)} ${seasonLine(facts, 12)} ${myLine(f, facts)} ${redLine(facts)} ${assetsLine(f, facts)} 펴는 공문 한 장 때문에 이번에 낼 수 있는 가장 큰 값은 얼마일까요?`,
  },
  {
    id: "card-levels",
    concept: "cardLevels",
    ask: { kind: "card" },
    wrong: ["grandAsLevels"],
    at: 4,
    stars: [
      ...mine(4, "Betelgeuse", "Rigel", "Bellatrix"),
      ...mine(4, "Adhara", "Sirius", "Wezen"),
    ],
    question: (f, facts) =>
      `공문 칸에 멈췄어요. 컴퓨터는 별이 없어요. ${seasonLine(facts, 4)} ${myLine(f, facts)} ${redLine(facts)} ${assetsLine(f, facts)} 펴는 공문 한 장 때문에 이번에 낼 수 있는 가장 큰 값은 얼마일까요?`,
  },
  {
    id: "spend",
    concept: "spend",
    ask: { kind: "pay", buy: "Sirius" },
    wrong: ["beforeBuy"],
    at: squareOfStar("Sirius"),
    cash: 230,
    stars: bot(2, "Izar", "Muphrid", "Arcturus"),
    question: (f, facts) =>
      `주인 없는 ${f.add("price", "Sirius", boardStar("Sirius").value)}에 멈췄어요. 가진 ${copula(f.add("cash", "", facts.cash[0] ?? 0))}. 다른 내 별은 없어요. ${botLine(f, facts, squareOfStar("Sirius"))} 사고 나서 다음 차례에 굴림 한 번으로 멈춘 칸의 가장 큰 이용료를 내야 한다면 어떻게 될까요? 그사이 판은 그대로라고 봐요.`,
  },
  {
    id: "raise",
    concept: "raise",
    ask: { kind: "pay" },
    wrong: ["cashOnly"],
    at: squareOfStar("Regulus"),
    cash: 60,
    stars: [
      ...mine(2, "Algieba", "Denebola", "Regulus"),
      ...bot(3, "Alshain", "Tarazed", "Altair"),
    ],
    question: (f, facts) =>
      `가진 ${copula(f.add("cash", "", facts.cash[0] ?? 0))}. ${myLine(f, facts)} 내 우주선은 ${starKo("Regulus")}에 있고, ${botLine(f, facts, squareOfStar("Regulus"))} 이번 굴림 한 번으로 멈춘 칸의 가장 큰 이용료를 내야 한다면 어떻게 될까요?`,
  },
  {
    id: "liquidation",
    concept: "liquidation",
    ask: { kind: "pay" },
    wrong: ["fullLiquidation"],
    at: squareOfStar("Muphrid"),
    cash: 30,
    stars: [
      ...mine(2, "Algieba", "Denebola", "Regulus"),
      ...bot(4, "Alshain", "Tarazed", "Altair"),
    ],
    question: (f, facts) =>
      `가진 ${copula(f.add("cash", "", facts.cash[0] ?? 0))}. ${myLine(f, facts)} 내 우주선은 ${starKo("Muphrid")}에 있고, ${botLine(f, facts, squareOfStar("Muphrid"))} 이번 굴림 한 번으로 멈춘 칸의 가장 큰 이용료를 내야 한다면 어떻게 될까요?`,
  },
];

function problem(spec: Spec): ReserveProblem {
  const scene: BoardScene = {
    kind: "board",
    round: ROUND,
    positions: [spec.at, 0],
    cash: [spec.cash ?? PLENTY, BOT_CASH],
    stars: spec.stars,
    marked: [spec.at],
  };
  const f = new Facts();
  const question = spec.question(f, sceneFacts(scene));
  const { answer, values } = judge(scene, spec.ask, spec.wrong);
  let explain: string;
  switch (spec.ask.kind) {
    case "roll":
      explain = rollExplain(f, scene);
      break;
    case "doubleLand":
      explain = doubleLandExplain(f, scene);
      break;
    case "double":
    case "comet":
      explain = turnExplain(f, scene, spec.ask.kind === "double");
      break;
    case "card":
      explain = cardExplain(f, scene);
      break;
    case "pay":
      explain = payExplain(f, scene, spec.ask);
      break;
  }
  return {
    id: spec.id,
    concept: spec.concept,
    ask: spec.ask,
    wrong: spec.wrong,
    scene,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options:
        spec.ask.kind === "pay"
          ? [...PAY_OPTIONS]
          : values.map((v) => money(v)),
      // 금액 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: spec.ask.kind !== "pay",
      answer,
      explain,
    },
  };
}

export const reserveProblems = once((): readonly ReserveProblem[] =>
  SPECS.map(problem),
);

/* ───────────── 설명 ───────────── */

export interface ReserveExplain {
  step: Explain;
  facts: ReserveFact[];
}

function explains(): ReserveExplain[] {
  const a = new Facts();
  const roll = {
    kind: "explain" as const,
    title: "다음 굴림에 낼 수 있는 이용료",
    body: [
      "**별빛**(✦)은 이 게임의 돈이에요. 별을 산 사람은 그 별에 **정거장** 첫 단을 세우고, 남의 별에 멈춘 사람은 별 주인에게 정거장 **이용료**를 별빛으로 내요. 같은 별자리 별을 모두 가지면 정거장을 한 단씩 올려 넷째 단인 **큰 정거장**까지 올릴 수 있어요. 별 주인이 같은 별자리 별을 많이 가질수록, 정거장을 높이 올릴수록 이용료가 커요.",
      `주사위 두 개를 굴려 나온 눈의 합만큼 앞으로 가요. 그래서 굴림 한 번으로 멈출 수 있는 칸은 ${copula(a.add("range", "", ROLL_MIN, ROLL_MAX))}. 바로 앞 칸에는 멈추지 못하고, 이 범위보다 먼 칸에도 이번 굴림으로는 닿지 않아요.`,
      "이 칸들에 있는 남의 별 이용료 가운데 가장 큰 값만큼 별빛을 남겨 두면, 굴림 한 번으로 멈춘 칸이 어디든 그 칸의 이용료는 별빛으로 바로 낼 수 있어요. 한 차례에 여러 번 굴리면 더 낼 수도 있는데, 그 경우는 아래에서 셈해요.",
      "**더블**(주사위 두 개가 같은 눈)이 나오면 한 번 더 굴려요. 그래서 한 차례에 이용료를 두 번 낼 수도 있어요. 같은 눈 둘의 합이라 더블은 늘 짝수예요. 둘째 굴림도 더블이면 셋째 굴림까지 하고, 셋째 굴림이 더블이면 그 칸에 가지 않고 판 모퉁이의 **소행성대**로 가서 걸려요.",
      "판 네 모퉁이 가운데 **혜성** 칸에 멈추면 주사위를 한 번 더 굴려 그만큼 더 가요. 혜성 칸 너머의 별에도 이번 차례에 멈출 수 있어요. 혜성 칸에서 굴린 더블로는 또 굴리지 않아요.",
      "판의 출발 칸은 **우주국**(게임 속 관리 기관)이에요. **공문** 칸에 멈추면 우주국 공문 한 장을 펴서 따라요. 공문으로 내는 별빛은 셋째 설명에서 따로 셈하고, 더블과 혜성을 셈할 때는 공문 칸에 멈춰도 아무 일이 없다고 봐요. 이용료를 낸 뒤 그 별을 주인에게서 사 올 수도 있지만 이 셈에는 넣지 않고, 우주국을 지나며 받는 지원금도 넣지 않아요.",
    ],
    scene: { kind: "board" as const, marked: [COMET] },
  };
  const b = new Facts();
  const short = {
    kind: "explain" as const,
    title: "별빛이 모자라면",
    body: [
      `이용료를 낼 별빛이 모자라면 먼저 정거장을 내려요. 첫 단은 별과 함께 있어 내리지 못하고, 올린 단만 하나씩 내려요. 한 단 내릴 때마다 그 단을 올릴 때 낸 **한 단 값**의 ${obj(b.add("pct", "sellBack", NUMBERS.sellBack))} 돌려받아요.`,
      `그래도 모자라면 별을 **우주국에 맡기고** 별 값의 ${obj(b.add("pct", "mortgage", NUMBERS.mortgage))} 받아요. 맡긴 별은 이용료를 받지 못해요.`,
      "정거장을 모두 내리고 별을 모두 맡겨도 모자라면 **운항 중단**이에요. 판에서 빠지고 순위는 맨 뒤예요.",
      "그래서 낼 수 있는지는 별빛 + 정거장을 모두 내려 받는 값 + 별을 모두 맡겨 받는 값으로 셈해요. 별빛을 넉넉히 남겨 두면 정거장을 내리거나 별을 맡기지 않고 이용료를 바로 내요.",
    ],
  };
  const c = new Facts();
  const cards = {
    kind: "explain" as const,
    title: "공문으로 내는 별빛",
    body: [
      "공문은 어느 것이 나올지 몰라요. 별빛을 내게 하는 공문은 여섯이고, 공문 칸에 멈출 수 있으면 그 여섯 가운데 가장 큰 값도 남겨 둘 별빛에 넣어 셈해요.",
      `여섯 가운데 넷은 별빛을 바로 내게 해요. ${topic(cardTitle(6))} 맡기지 않은 내 별의 정거장 한 단마다 ${c.add("cardRule", "inspectLevel", CARD_AMOUNTS.inspectLevel)}, 큰 정거장은 단마다 셈하지 않고 하나에 ${obj(c.add("cardRule", "inspectGrand", CARD_AMOUNTS.inspectGrand))} 내요. ${topic(cardTitle(7))} ${obj(c.add("cardRule", "dust", CARD_AMOUNTS.dust))} 내요. ${topic(cardTitle(8))} 표면 온도가 ${c.add("kelvin", "", FACT_LIMITS.red)}보다 낮은 붉은 별을 가진 만큼 별마다 ${obj(c.add("cardRule", "red", CARD_AMOUNTS.red))} 내요. ${topic(cardTitle(9))} **자산**(판 끝 순위를 정하는 값으로, 별빛에 가진 별과 정거장의 몫을 더한 값)이 가장 많은 사람이 가장 적은 사람에게 ${obj(c.add("cardRule", "support", CARD_AMOUNTS.support))} 보내요.`,
      `나머지 둘은 우주선을 옮겨 이용료를 내게 해요. 판의 네 변은 네 계절인데, ${topic(cardTitle(14))} 다음 계절 변의 첫 별로 가서 그 별이 남의 별이면 이용료의 ${obj(c.add("pct", "cardRent", CARD_RENT_SHARE))} 내요. ${topic(cardTitle(15))} 혜성 칸으로 가서 한 번 더 굴려, 멈춘 별의 이용료를 내요.`,
      `${topic(cardTitle(11))} 소행성대로, ${topic(cardTitle(13))} 판 모퉁이의 관측지로 곧장 가서 이번에는 별빛을 내지 않아요. 나머지 공문은 별빛을 받는 공문이에요.`,
    ],
    scene: { kind: "board" as const, marked: [4, 12, 20, 28] },
  };
  return [
    { step: roll, facts: a.list },
    { step: short, facts: b.list },
    { step: cards, facts: c.list },
  ];
}

export const reserveExplains = once((): readonly ReserveExplain[] =>
  explains(),
);

/** 중급 「별빛 얼마나 남길까」 */
export const RESERVE_LESSON = lazyLesson<GalaxyLesson>(
  {
    id: "reserve",
    title: "별빛 얼마나 남길까",
    summary: "다음 굴림에 낼 수 있는 가장 큰 이용료를 셈해 별빛을 남긴다",
  },
  () => [
    ...reserveExplains().map((e) => e.step),
    ...reserveProblems().map((p) => p.quiz),
  ],
);
