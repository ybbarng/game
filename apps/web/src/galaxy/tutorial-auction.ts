/*
 * 은하 한 바퀴 배우기 고급 「봉투 입찰 값 매기기」·「막기」(docs/60-curriculum-galaxy.md 2절 고급 표, 3절 차례 7).
 *
 * 정답은 손으로 쓰지 않는다. 값을 묻는 문제는 컴퓨터 고수와 같은 기대 자산 셈(`@game/galaxy-ai` `bidBreakEven`·`buyOutlook`·
 * `mortgageOutlook`)으로, 규칙을 묻는 문제는 엔진 규칙(봉투 입찰 판정 차례, 적을 수 있는 값, `canTakeOver`, `isComplete`)과
 * 같은 셈으로 정한다. 퀴즈 정답·보기와 시험(`tutorial-auction.test.ts`)이 같은 판정 함수(`judge`)를 쓴다.
 * 글 속 숫자는 모두 사실(`AuctionFact`)이 「대상 이름 + 값」으로 채운다. 시험이 사실마다 값을 따로 다시 센다.
 *
 * 장면은 「무엇을 살까」와 같은 넷이서 하는 기본 판(한 사람이 20차례)이고, 제철 하늘·달은 끈다. 셈의 가정(우주선 자리를 보지 않는
 * 판 전체 평균, 앞으로 바뀔 별·정거장은 넣지 않음)은 설명 글에 밝히고, 시험이 우주선 자리에서 정확히 센 값으로도 정답이 같은지 본다.
 */
import {
  bidBreakEven,
  buyOutlook,
  mortgageOutlook,
  type Outlook,
} from "@game/galaxy-ai";
import {
  canTakeOver,
  isComplete,
  mortgagedAssetOf,
  mortgageValue,
  NUMBERS,
  rentOf,
  type ScenarioStar,
  starAssetOf,
  turnLimitOf,
} from "@game/galaxy-engine";

import { copula, obj, ro, subj, topic, wa } from "@/lib/josa";

import BENCH from "./completion-bench.json";
import { money, seatLabel } from "./format";
import type { GalaxyLesson } from "./tutorial";
import { benchPercents } from "./tutorial-complete";
import {
  type BoardScene,
  boardGroup,
  boardStar,
  type SceneFacts,
  sceneFacts,
  sceneRules,
  squareOfStar,
  TUTORIAL_BOARD,
} from "./tutorial-scene";
import {
  outlookOf as buyOutlookOf,
  rentPermille,
  STRATEGY_PLAYERS,
  STRATEGY_RATE,
  type Variant as StrategyVariant,
  turnsOf,
} from "./tutorial-strategy";

type Step = GalaxyLesson["steps"][number];
type Quiz = Extract<Step, { kind: "quiz" }>;
type Explain = Extract<Step, { kind: "explain" }>;

export type AuctionLessonId = "bid" | "block";

/** 문제 장면의 별빛(모두 같게, 셈에 들지 않는다. 별빛을 묻는 문제만 따로 적는다) */
const SCENE_CASH = 800;
const RATE_DIGITS = 3;
/** 봉투에 적는 값의 단위(엔진 입찰 공개: 0이거나 10 이상 10 단위) */
export const BID_UNIT = 10;
/** 이용료 반올림 단위(엔진 `round10`) */
const ROUND_UNIT = 10;

/* ───────────── 사실: 글 속 숫자 ───────────── */

export type AuctionFactKind =
  /** 몇째 차례(values: 차례) */
  | "round"
  /** 남은 상대 차례(values: 상대 수, 남은 차례, 남은 상대 차례) */
  | "turns"
  /** 별 값(values: 값) */
  | "price"
  /** 별이 자산에 잡히는 값(values: 값) */
  | "kept"
  /** 사는 순간 줄어드는 자산(values: 별 값 − 자산에 잡히는 값) */
  | "drop"
  /** 완성 덤(target 별자리, values: 덤) */
  | "bonus"
  /** 새로 얻은 별의 이용료(values: 이용료, 별 값, 천분율) */
  | "rent"
  /** 바뀌는 이용료(values: 전, 별 값, 전 천분율, 뒤, 뒤 천분율) */
  | "rentChange"
  /** 맡긴 별의 이용료(values: 지금 이용료) */
  | "rentLost"
  /** 상대 한 사람이 한 차례에 그 별에 멈추는 평균(values: 평균) */
  | "rate"
  /** 그 별을 얻어 남은 판에 더 받을 이용료(values: 기댓값) */
  | "income"
  /** 본전 값(values: 값) */
  | "breakEven"
  /** 남이 사면 바뀌는 그 사람의 기대 자산(values: 변화, 자리) */
  | "rivalNet"
  /** 맡기면 받는 별빛과 자산에 잡히는 값(values: 받는 별빛, 전 자산 몫, 뒤 자산 몫, 줄어드는 자산) */
  | "mortgage"
  /** 맡겨서 받지 못하는 이용료(values: 기댓값) */
  | "lostIncome"
  /** 맡기면 바뀌는 기대 자산(values: 줄어드는 값) */
  | "shieldNet"
  /** 자리의 별빛(values: 자리, 별빛) */
  | "cash"
  /** 봉투에 적은 값(values: 값) */
  | "bid"
  /** 판 그림의 자리 이름(values: 자리 번호, 나는 0) */
  | "seat"
  /** 규칙 표의 천분율(target은 규칙 이름, values: 천분율) */
  | "rule"
  /** 판 전체 별 칸 밟힘의 가장 작은·큰 값과 몇 차례에 한 번(values: 최소, 최대, 차례) */
  | "rateRange"
  /** 판 길이(values: 한 사람의 차례 수) */
  | "length"
  /** 단위(values: 단위). target "rent"는 이용료 반올림, "bid"는 봉투 값 */
  | "unit"
  /** bench 판 수(values: 판) */
  | "games"
  /** bench: 완성한 사람이 1등한 몫(values: 퍼센트) */
  | "benchDone"
  /** bench: 완성하지 못한 사람이 1등한 몫(values: 퍼센트) */
  | "benchNone";

/** 규칙 표 이름(사실의 target). 모두 별 값의 몇 %라 글에서는 「별 값의」로 부른다 */
export const AUCTION_RULES = [
  "starAsset",
  "single",
  "pair",
  "completeShare",
  "takeover",
  "mortgage",
  "unmortgage",
] as const;
export type AuctionRule = (typeof AUCTION_RULES)[number];
const RULE_NAME = "별 값의";

export interface AuctionFact {
  kind: AuctionFactKind;
  /** 별 id, 별자리 약어, 규칙 이름, 단위 이름, 또는 판 전체("") */
  target: string;
  values: number[];
  text: string;
}

const COUNT_WORD: Readonly<Record<number, string>> = {
  1: "하나",
  2: "둘",
  3: "셋",
};
const about = (x: number) =>
  Number.isInteger(x) ? money(x) : `약 ${money(Math.round(x))}`;
const rateText = (x: number) => x.toFixed(RATE_DIGITS);
const pct = (permille: number) => `${permille / 10}%`;
const seatName = (seat: number) => seatLabel(seat, 0, null, STRATEGY_PLAYERS);

/** 대상 이름 */
export function auctionTargetName(target: string): string {
  if (target === "" || target === "rent" || target === "bid") return "";
  if ((AUCTION_RULES as readonly string[]).includes(target)) return RULE_NAME;
  if (TUTORIAL_BOARD.groups.some((g) => g.id === target))
    return boardGroup(target).ko;
  return boardStar(target).star.ko;
}

/** 사실의 글 조각(대상 이름 + 값). 시험도 이 함수로 다시 만든 조각과 견준다 */
export function auctionFactText(
  kind: AuctionFactKind,
  target: string,
  values: readonly number[],
): string {
  const name = auctionTargetName(target);
  const [a = 0, b = 0, c = 0, d = 0, e = 0] = values;
  /** 별 값 × 천분율이 반올림 단위로 떨어지지 않으면 반올림했다고 밝힌다 */
  const rounded = (...permilles: number[]) =>
    permilles.some((p) => (b * p) % (ROUND_UNIT * 1000) !== 0)
      ? `, ${ROUND_UNIT} 단위로 반올림`
      : "";
  switch (kind) {
    case "round":
      return `${a}차례째`;
    case "turns":
      return `남은 상대 차례는 상대 ${COUNT_WORD[a] ?? a} × 남은 차례 ${b}번 = ${c}번`;
    case "price":
      return `${name}(${money(a)})`;
    case "kept":
      return `${topic(name)} 자산에 ${ro(money(a))} 잡혀요`;
    case "drop":
      return `${topic(name)} 별 값에 사면 자산이 ${money(a)} 줄어요`;
    case "bonus":
      return `${name} 완성 덤 ${money(a)}`;
    case "rent":
      return `${name} 이용료 ${money(a)}(${money(b)}의 ${pct(c)}${rounded(c)})`;
    case "rentChange":
      return `${name} 이용료 ${money(a)} → ${money(d)}(${money(b)}의 ${pct(c)} → ${pct(e)}${rounded(c, e)})`;
    case "rentLost":
      return `${name} 이용료는 ${money(a)}`;
    case "rate":
      return `${name}에 멈추는 평균은 ${rateText(a)}번`;
    case "income":
      return `${obj(name)} 얻어 남은 판에 더 받을 이용료는 ${about(a)}`;
    case "breakEven":
      return `${name} 본전 값은 ${about(a)}`;
    case "rivalNet":
      return `${subj(seatName(b))} ${obj(name)} 사면 그 사람의 기대 자산이 ${about(a)} 늘어요`;
    case "mortgage":
      return `${obj(name)} 맡기면 별빛 ${obj(money(a))} 받고, ${name} 자산 몫은 ${money(b)}에서 ${ro(money(c))} 줄어 자산이 ${money(d)} 줄어요`;
    case "lostIncome":
      return `${obj(name)} 맡겨 남은 판에 받지 못할 이용료는 ${about(a)}`;
    case "shieldNet":
      return `${obj(name)} 맡기면 기대 자산이 ${about(a)} 줄어요`;
    case "cash":
      return `${a === 0 ? "내" : seatName(a)} 별빛 ${money(b)}`;
    case "bid":
      return `봉투에 ${obj(money(a))}`;
    case "seat":
      return seatName(a);
    case "rule":
      return `${name} ${pct(a)}`;
    case "rateRange":
      return `한 차례에 ${rateText(a)}~${rateText(b)}번, 대략 ${c}차례에 한 번`;
    case "length":
      return `한 사람이 ${a}차례`;
    case "unit":
      return `${a} 단위`;
    case "games":
      return `${a.toLocaleString("ko-KR")}판`;
    case "benchDone":
      return `별자리를 하나라도 완성한 사람은 ${a}%가 1등`;
    case "benchNone":
      return `하나도 완성하지 못한 사람은 ${a}%만 1등`;
  }
}

class Facts {
  readonly list: AuctionFact[] = [];
  add(kind: AuctionFactKind, target: string, ...values: number[]): string {
    const text = auctionFactText(kind, target, values);
    this.list.push({ kind, target, values, text });
    return text;
  }
}

/* ───────────── 셈 ───────────── */

/**
 * 셈이나 규칙을 일부러 틀리게 하는 갈래(그 개념만 모르면 어떻게 틀리나). 시험이 문제마다 개념의 갈래로 셈하면 답이 달라지는지 보고,
 * 값을 묻는 문제의 틀린 보기도 이 갈래로 낸다
 */
export type Variant =
  /** 받을 이용료를 셈하지 않는다 */
  | "noIncome"
  /** 남은 판이 아니라 판 전체 차례로 셈한다 */
  | "fullGame"
  /** 상대 한 사람의 차례로만 셈한다 */
  | "oneOpponent"
  /** 이용료 대신 별 값을 곱한다 */
  | "valueAsRent"
  /** 같은 별자리의 내 별을 없는 것으로 본다(잇기를 모른다) */
  | "noLink"
  /** 같은 별자리의 남의 별을 내 별처럼 본다 */
  | "oppAsMine"
  /** 완성 덤을 셈하지 않는다 */
  | "noBonus"
  /** 맡기면 받지 못한 절반을 잃는다고 본다 */
  | "halfLost"
  /** 같은 값이면 자리 차례(나부터)로 앞선다고 본다 */
  | "seatOrder"
  /** 같은 값이면 넘긴 사람이 앞선다고 본다 */
  | "passerFirst"
  /** 남도 가진 별빛보다 많이(별 값까지) 적을 수 있다고 본다 */
  | "noCap"
  /** 별자리의 남의 별을 주인과 상관없이 한 사람 것처럼 본다 */
  | "ownerBlind"
  /** 넘기면 별이 주인 없이 남는다고 본다 */
  | "passKeeps"
  /** 맡긴 별도 사들일 수 있다고 본다 */
  | "mortgageBlind"
  /** 사들여도 그 별자리 별 수는 주인에게 그대로라고 본다 */
  | "takeKeeps";

const groupOfStar = (id: string) => boardStar(id).group;
const groupIdOf = (id: string) =>
  TUTORIAL_BOARD.groups[groupOfStar(id)]?.id ?? "";
const groupSquares = (id: string) =>
  TUTORIAL_BOARD.groups[groupOfStar(id)]?.squares ?? [];

/** 본전 값을 틀리게 셈하는 갈래: 이 단원과 「무엇을 살까」 셈(`tutorial-strategy.ts`)에 모두 있는 갈래만 */
export type BidVariant = Extract<Variant, StrategyVariant>;
const BID_VARIANTS: Readonly<Record<BidVariant, true>> = {
  noIncome: true,
  fullGame: true,
  oneOpponent: true,
  valueAsRent: true,
  noLink: true,
  oppAsMine: true,
  noBonus: true,
};
const isBidVariant = (v: Variant): v is BidVariant => v in BID_VARIANTS;

/** 내가 별 `star`를 얻는 본전 값(갈래가 있으면 그 갈래로 틀리게) */
export function breakEvenOf(
  scene: BoardScene,
  star: string,
  variant?: BidVariant,
  rate: readonly number[] = STRATEGY_RATE,
): number {
  const value = boardStar(star).value;
  if (!variant)
    return bidBreakEven(
      sceneFacts(scene),
      0,
      squareOfStar(star),
      rate,
      turnsOf(scene),
    );
  return value + buyOutlookOf(scene, { type: "buy", star }, variant, rate).net;
}

/** 자리 `seat`이 주인 없는 별 `star`를 별 값에 사면 그 사람의 기대 자산 셈 */
export function rivalOutlook(
  scene: BoardScene,
  seat: number,
  star: string,
  rate: readonly number[] = STRATEGY_RATE,
): Outlook {
  return buyOutlook(
    sceneFacts(scene),
    seat,
    squareOfStar(star),
    rate,
    turnsOf(scene),
  );
}

function rivalGain(
  scene: BoardScene,
  seat: number,
  star: string,
  variant?: Variant,
): number {
  const o = rivalOutlook(scene, seat, star);
  const sq = squareOfStar(star);
  if (variant === "noBonus")
    return starAssetOf(TUTORIAL_BOARD, sq) - boardStar(star).value + o.income;
  if (variant === "oneOpponent")
    return o.assets + o.income / (STRATEGY_PLAYERS - 1);
  return o.net;
}

/** 내 별 `star`를 맡기면 그 셈 */
export function shieldOutlook(
  scene: BoardScene,
  star: string,
  rate: readonly number[] = STRATEGY_RATE,
): Outlook {
  return mortgageOutlook(
    sceneFacts(scene),
    0,
    squareOfStar(star),
    rate,
    turnsOf(scene),
  );
}

/** 맡겨서 줄어드는 기대 자산(양수) */
function shieldCost(
  scene: BoardScene,
  star: string,
  variant?: Variant,
): number {
  const o = shieldOutlook(scene, star);
  if (variant === "noIncome") return -o.assets;
  if (variant === "halfLost") {
    const sq = squareOfStar(star);
    return boardStar(star).value - mortgageValue(TUTORIAL_BOARD, sq) - o.income;
  }
  return -o.net;
}

/** 봉투 값이 엔진이 받는 값인가(0, 또는 10 이상 10 단위로 가진 별빛 이하) */
export function validBid(value: number, cash: number): boolean {
  return (
    value === 0 ||
    (value >= BID_UNIT && value % BID_UNIT === 0 && value <= cash)
  );
}

/** 같은 값일 때 앞서는 차례(엔진 입찰 판정: 넘긴 사람 다음부터, 넘긴 사람은 맨 뒤) */
export function tieOrder(passer: number, variant?: Variant): number[] {
  const n = STRATEGY_PLAYERS;
  if (variant === "seatOrder") return Array.from({ length: n }, (_, k) => k);
  if (variant === "passerFirst")
    return Array.from({ length: n }, (_, k) => (passer + k) % n);
  return Array.from({ length: n }, (_, k) => (passer + 1 + k) % n);
}

/** 봉투 입찰에서 사는 사람(아무도 내지 않으면 null) */
export function auctionWinner(
  bids: readonly number[],
  cash: readonly number[],
  passer: number,
  variant?: Variant,
): number | null {
  let winner: number | null = null;
  let price = 0;
  for (const seat of tieOrder(passer, variant)) {
    const raw = bids[seat] ?? 0;
    // 별빛 상한을 모르는 풀이는 가진 별빛보다 많이 적은 값도 받는다고 본다
    const limit = variant === "noCap" ? Infinity : (cash[seat] ?? 0);
    const bid = validBid(raw, limit) ? raw : 0;
    if (bid > price) {
      price = bid;
      winner = seat;
    }
  }
  return winner;
}

/** 남이 적을 수 있는 가장 큰 값(가진 별빛 안의 10 단위, 별빛 상한을 모르면 별 값까지) */
function topBid(cash: number, star: string, variant?: Variant): number {
  const cap = variant === "noCap" ? boardStar(star).value : cash;
  return Math.floor(cap / BID_UNIT) * BID_UNIT;
}

/** 내가 `bid`를 적으면 남이 어떤 값을 적어도 내가 사나 */
export function surelyWins(
  scene: BoardScene,
  star: string,
  passer: number,
  bid: number,
  variant?: Variant,
): boolean {
  const cash = sceneFacts(scene).cash;
  // 남마다 가장 큰 값을 적은 경우가 가장 나쁘다(값이 클수록 이기기 쉽다)
  for (let s = 1; s < STRATEGY_PLAYERS; s++) {
    const bids = cash.map((_, k) =>
      k === 0 ? bid : k === s ? topBid(cash[k] ?? 0, star, variant) : 0,
    );
    const top = topBid(cash[s] ?? 0, star, variant);
    if (top === 0) continue;
    if (auctionWinner(bids, cash, passer, variant) !== 0) return false;
  }
  return true;
}

/**
 * 내가 주인 없는 별을 넘긴 바로 뒤에 그 별을 살 수 있는 남. 엔진은 넘기면 봉투 입찰을 열어 모두가 적어 내므로
 * 봉투에 적을 수 있는 별빛(10 이상)이 있는 남 모두다. 넘기면 별이 주인 없이 남는다고 보는 풀이(`passKeeps`)는
 * 입찰이 열리지 않으니 아무도 없다(다음에 그 별에 멈춰야 산다)
 */
export function buyersAfterPass(
  cash: readonly number[],
  variant?: Variant,
): number[] {
  const auctionOpens = variant !== "passKeeps";
  return cash.flatMap((c, seat) =>
    seat !== 0 && auctionOpens && c >= BID_UNIT ? [seat] : [],
  );
}

/** 별 `star`를 얻으면 별자리를 완성하는 남(없으면 빈 목록) */
export function completersOf(
  facts: Pick<SceneFacts, "owners">,
  star: string,
  variant?: Variant,
): number[] {
  const sq = squareOfStar(star);
  const rest = groupSquares(star).filter((s) => s !== sq);
  const out: number[] = [];
  for (let seat = 1; seat < STRATEGY_PLAYERS; seat++) {
    const ok =
      variant === "ownerBlind"
        ? rest.every((s) => (facts.owners[s] ?? -1) > 0)
        : rest.every((s) => facts.owners[s] === seat);
    if (ok && (facts.owners[sq] ?? -1) < 0) out.push(seat);
  }
  return variant === "ownerBlind" ? out.slice(0, 1) : out;
}

export const TAKE_OPTIONS = [
  "사들여 완성해요",
  "사들여도 완성하지 못해요",
  "사들이지 못해요",
];

/** 자리 `by`가 별 `star`를 사들이면 어떻게 되나(TAKE_OPTIONS 차례) */
export function takeOutcome(
  scene: BoardScene,
  by: number,
  star: string,
  variant?: Variant,
): number {
  const facts = sceneFacts(scene);
  const sq = squareOfStar(star);
  const state = {
    rules: sceneRules(scene),
    board: facts.board,
    owners: facts.owners,
    levels: facts.levels,
    mortgaged:
      variant === "mortgageBlind"
        ? facts.mortgaged.map(() => false)
        : facts.mortgaged,
  };
  if (!canTakeOver(state, by, sq)) return 2;
  const owners = [...facts.owners];
  if (variant === "ownerBlind")
    for (const s of groupSquares(star))
      if ((owners[s] ?? -1) >= 0 && owners[s] !== 0) owners[s] = by;
  owners[sq] = by;
  return isComplete({ board: facts.board, owners }, by, groupOfStar(star))
    ? 0
    : 1;
}

export const AFTER_TAKE_OPTIONS = ["완성하지 못해요", "완성해요"];

/** 내가 남의 별 `take`를 사들인 뒤 그 주인이 주인 없는 별 `star`를 사면 완성하나(AFTER_TAKE_OPTIONS 차례) */
export function afterTakeOutcome(
  scene: BoardScene,
  take: string,
  star: string,
  variant?: Variant,
): number {
  const facts = sceneFacts(scene);
  const takeSq = squareOfStar(take);
  const rival = facts.owners[takeSq] ?? -1;
  const owners = [...facts.owners];
  if (variant !== "takeKeeps") owners[takeSq] = 0;
  owners[squareOfStar(star)] = rival;
  return isComplete({ board: facts.board, owners }, rival, groupOfStar(star))
    ? 1
    : 0;
}

export const SURE_OPTIONS = ["반드시 사요", "질 수 있어요"];
export const PASS_OPTIONS = [
  "입찰로 사서 완성할 수 있어요",
  "다음에 그 별에 멈춰야 살 수 있어요",
];

/* ───────────── 문제 ───────────── */

/** 이름 붙인 개념(문제가 가르치는 것). 시험은 개념마다 정한 갈래(`CONCEPT_VARIANT`)로 셈하면 답이 달라지는지 본다 */
export type Concept =
  /** 본전 값에는 남은 판에 받을 이용료가 든다 */
  | "income"
  /** 남은 차례가 적으면 본전 값이 준다 */
  | "remaining"
  /** 잇는 별은 가진 별의 이용료도 올린다 */
  | "link"
  /** 완성하는 별은 완성 덤이 든다 */
  | "bonus"
  /** 같은 값이면 넘긴 사람 다음 자리부터 앞선다 */
  | "tieOrder"
  /** 같은 값이면 넘긴 사람은 맨 뒤다 */
  | "passerLast"
  /** 남은 가진 별빛보다 많이 적을 수 없다 */
  | "cap"
  /** 막는 별은 남 한 사람이 나머지를 모두 가진 별자리의 별이다 */
  | "oneOwner"
  /** 넘기면 입찰이 열려 남이 살 수 있다 */
  | "passOpens"
  /** 막는 별도 내 본전 값은 남의 별과 이어지지 않는다 */
  | "notLinked"
  /** 남이 완성하면 완성 덤까지 얻는다 */
  | "rivalBonus"
  /** 맡긴 별은 사들일 수 없다 */
  | "shield"
  /** 맡긴 별은 이용료를 받지 못한다 */
  | "lostRent"
  /** 사들이면 그 별이 내 것이 되어 남의 완성을 막는다 */
  | "takeBlock";

export const CONCEPT_VARIANT: Readonly<Record<Concept, Variant>> = {
  income: "noIncome",
  remaining: "fullGame",
  link: "noLink",
  bonus: "noBonus",
  tieOrder: "seatOrder",
  passerLast: "passerFirst",
  cap: "noCap",
  oneOwner: "ownerBlind",
  passOpens: "passKeeps",
  notLinked: "oppAsMine",
  rivalBonus: "noBonus",
  shield: "mortgageBlind",
  lostRent: "noIncome",
  takeBlock: "takeKeeps",
};

export type Ask =
  /** 내 본전 값(틀린 보기는 갈래로) */
  | {
      kind: "breakEven";
      star: string;
      wrong: BidVariant[];
      /**
       * 개념 짝이 아닌 덧붙일 보기 값. 같은 단원의 차례 있는 보기들이 모두 가운데 순위라 정답 자리를 고르게 나눌 수 없을 때
       * 보기를 하나 더한다(공용 `tutorial/answer-slots.ts`)
       */
      more?: number[];
    }
  /** 남이 사면 그 사람의 기대 자산이 느는 값(틀린 보기는 갈래로) */
  | { kind: "rivalGain"; star: string; seat: number; wrong: Variant[] }
  /** 내 별을 맡기면 줄어드는 기대 자산(틀린 보기는 갈래로) */
  | { kind: "shieldCost"; star: string; wrong: Variant[] }
  /** 같은 값을 적었을 때 사는 사람(보기는 네 자리) */
  | { kind: "tie"; star: string; passer: number; bids: number[] }
  /** 내가 이 값을 적으면 반드시 사나 */
  | { kind: "sure"; star: string; passer: number; bid: number }
  /** 두 별 가운데 남 한 사람이 사면 완성하는 별(보기: 앞 별, 뒤 별, 둘 다) */
  | { kind: "which"; stars: [string, string] }
  /** 내가 넘기면 */
  | { kind: "pass"; star: string }
  /** 자리 `by`가 `star`를 사들이면 */
  | { kind: "take"; star: string; by: number }
  /** 내가 `take`를 사들인 뒤 그 주인이 `star`를 사면 */
  | { kind: "afterTake"; take: string; star: string };

export interface AuctionProblem {
  id: string;
  lesson: AuctionLessonId;
  concept: Concept;
  scene: BoardScene;
  ask: Ask;
  quiz: Quiz;
  facts: AuctionFact[];
}

/** 값 묻는 문제의 값(갈래가 있으면 그 갈래로) */
function amountOf(scene: BoardScene, ask: Ask, variant?: Variant): number {
  switch (ask.kind) {
    case "breakEven":
      if (variant && !isBidVariant(variant))
        throw new Error(`본전 값에 없는 셈 갈래: ${variant}`);
      return breakEvenOf(scene, ask.star, variant);
    case "rivalGain":
      return rivalGain(scene, ask.seat, ask.star, variant);
    case "shieldCost":
      return shieldCost(scene, ask.star, variant);
    default:
      throw new Error(`값을 묻는 문제가 아니다: ${ask.kind}`);
  }
}

export const isAmount = (ask: Ask) =>
  ask.kind === "breakEven" ||
  ask.kind === "rivalGain" ||
  ask.kind === "shieldCost";

/** 보기 값과 정답 차례. 퀴즈 정답과 시험이 같이 쓴다(갈래를 주면 그 갈래로 틀리게 셈하거나 판정한 답) */
export function judge(
  scene: BoardScene,
  ask: Ask,
  variant?: Variant,
): { answer: number; values: number[] } {
  switch (ask.kind) {
    case "breakEven":
    case "rivalGain":
    case "shieldCost": {
      const right = Math.round(amountOf(scene, ask, variant));
      const values = [
        right,
        ...ask.wrong.map((w) => Math.round(amountOf(scene, ask, w))),
        ...("more" in ask ? (ask.more ?? []) : []),
      ].sort((a, b) => a - b);
      return { answer: values.indexOf(right), values };
    }
    case "tie": {
      const winner = auctionWinner(
        ask.bids,
        sceneFacts(scene).cash,
        ask.passer,
        variant,
      );
      return { answer: winner ?? -1, values: [] };
    }
    case "sure":
      return {
        answer: surelyWins(scene, ask.star, ask.passer, ask.bid, variant)
          ? 0
          : 1,
        values: [],
      };
    case "which": {
      const facts = sceneFacts(scene);
      const [a, b] = ask.stars.map(
        (s) => completersOf(facts, s, variant).length > 0,
      );
      return { answer: a && b ? 2 : a ? 0 : 1, values: [] };
    }
    case "pass": {
      // 넘긴 뒤 바로 그 별을 살 수 있는 남 가운데 그 별로 완성하는 사람이 있으면 첫 보기
      const facts = sceneFacts(scene);
      const buyers = buyersAfterPass(facts.cash, variant);
      const can = completersOf(facts, ask.star).some((s) => buyers.includes(s));
      return { answer: can ? 0 : 1, values: [] };
    }
    case "take":
      return {
        answer: takeOutcome(scene, ask.by, ask.star, variant),
        values: [],
      };
    case "afterTake":
      return {
        answer: afterTakeOutcome(scene, ask.take, ask.star, variant),
        values: [],
      };
  }
}

/* ───────────── 해설 글 ───────────── */

const ko = (id: string) => boardStar(id).star.ko;
const groupKo = (id: string) => boardGroup(id).ko;

interface Change {
  id: string;
  square: number;
  from: number;
  to: number;
}

/** 자리 `seat`이 별 `star`를 얻으면 달라지는 그 사람 별 이용료 */
function changesOf(scene: BoardScene, seat: number, star: string): Change[] {
  const before = {
    ...sceneFacts(scene),
    season: null,
    meteor: false,
    moon: null,
  };
  const owners = [...before.owners];
  const levels = [...before.levels];
  const sq = squareOfStar(star);
  owners[sq] = seat;
  levels[sq] = 1;
  const after = { ...before, owners, levels };
  const out: Change[] = [];
  for (const s of TUTORIAL_BOARD.squares) {
    if (!s.star || after.owners[s.index] !== seat || after.mortgaged[s.index])
      continue;
    const from = before.owners[s.index] === seat ? rentOf(before, s.index) : 0;
    const to = rentOf(after, s.index);
    if (from !== to)
      out.push({ id: s.star.star.id, square: s.index, from, to });
  }
  return out;
}

/** 이용료와 멈추는 평균 두 문장 */
function rentLines(
  f: Facts,
  scene: BoardScene,
  seat: number,
  star: string,
): string[] {
  const facts = sceneFacts(scene);
  const owners = [...facts.owners];
  owners[squareOfStar(star)] = seat;
  const after = { ...facts, owners };
  const changed = changesOf(scene, seat, star);
  const texts = changed.map((c) => {
    const value = boardStar(c.id).value;
    const to = rentPermille(after, c.square);
    return c.from === 0
      ? f.add("rent", c.id, c.to, value, to)
      : f.add(
          "rentChange",
          c.id,
          c.from,
          value,
          rentPermille(facts, c.square),
          c.to,
          to,
        );
  });
  return [
    `얻으면 달라지는 이용료는 ${copula(texts.join(", "))}.`,
    `상대 한 사람이 한 차례에 ${copula(changed.map((c) => f.add("rate", c.id, STRATEGY_RATE[c.square] ?? 0)).join(", "))}.`,
  ];
}

const turnsText = (f: Facts, scene: BoardScene) => {
  const all = turnsOf(scene);
  const opp = STRATEGY_PLAYERS - 1;
  return f.add("turns", "", opp, all / opp, all);
};

/** 받을 이용료를 셈하는 말(바뀌는 별이 하나면 더할 것이 없다) */
function multiplyText(scene: BoardScene, seat: number, star: string): string {
  return changesOf(scene, seat, star).length > 1
    ? "별마다 늘어난 이용료에 멈추는 평균을 곱해 더하고 남은 상대 차례를 곱하면,"
    : "늘어난 이용료에 멈추는 평균과 남은 상대 차례를 곱하면";
}

/** 값 문제의 질문에 보이는 셈에 드는 값(이용료와 별 값, 멈추는 평균, 완성 덤) */
function givenText(f: Facts, scene: BoardScene, ask: Ask): string {
  if (ask.kind === "shieldCost") {
    const sq = squareOfStar(ask.star);
    const facts = {
      ...sceneFacts(scene),
      season: null,
      meteor: false,
      moon: null,
    };
    return [
      `${copula(f.add("rentLost", ask.star, rentOf(facts, sq)))}.`,
      `상대 한 사람이 한 차례에 ${copula(f.add("rate", ask.star, STRATEGY_RATE[sq] ?? 0))}.`,
    ].join(" ");
  }
  if (ask.kind !== "breakEven" && ask.kind !== "rivalGain") return "";
  const seat = ask.kind === "rivalGain" ? ask.seat : 0;
  const o = buyOutlook(
    sceneFacts(scene),
    seat,
    squareOfStar(ask.star),
    STRATEGY_RATE,
    turnsOf(scene),
  );
  const sq = squareOfStar(ask.star);
  const bonus =
    o.assets + boardStar(ask.star).value - starAssetOf(TUTORIAL_BOARD, sq);
  return [
    ...rentLines(f, scene, seat, ask.star),
    ...(bonus > 0
      ? [
          `얻으면 별자리를 완성해 ${subj(f.add("bonus", groupIdOf(ask.star), bonus))} 자산에 더해져요.`,
        ]
      : []),
  ].join(" ");
}

/** 본전 값 해설: 자산에 잡히는 값 → (완성 덤) → 이용료 → 멈추는 평균 → 남은 상대 차례 → 받을 이용료 → 본전 값 */
function breakEvenExplain(f: Facts, scene: BoardScene, star: string): string {
  const sq = squareOfStar(star);
  const o = buyOutlook(sceneFacts(scene), 0, sq, STRATEGY_RATE, turnsOf(scene));
  const kept = starAssetOf(TUTORIAL_BOARD, sq);
  const bonus = o.assets + boardStar(star).value - kept;
  const lines = [`${f.add("kept", star, kept)}.`];
  if (bonus > 0)
    lines.push(
      `별자리를 완성해 ${subj(f.add("bonus", groupIdOf(star), bonus))} 자산에 더해져요.`,
    );
  lines.push(
    ...rentLines(f, scene, 0, star),
    `${copula(turnsText(f, scene))}.`,
    `${multiplyText(scene, 0, star)} ${copula(f.add("income", star, o.income))}.`,
    `${bonus > 0 ? "자산에 잡히는 값, 완성 덤, 받을 이용료를" : "자산에 잡히는 값과 받을 이용료를"} 더하면 ${copula(f.add("breakEven", star, breakEvenOf(scene, star)))}.`,
  );
  return lines.join(" ");
}

function rivalExplain(
  f: Facts,
  scene: BoardScene,
  seat: number,
  star: string,
): string {
  const sq = squareOfStar(star);
  const o = rivalOutlook(scene, seat, star);
  const drop = boardStar(star).value - starAssetOf(TUTORIAL_BOARD, sq);
  const bonus = o.assets + drop;
  return [
    `${f.add("drop", star, drop)}.`,
    `그 대신 별자리를 완성해 ${subj(f.add("bonus", groupIdOf(star), bonus))} 자산에 더해져요.`,
    ...rentLines(f, scene, seat, star),
    `${copula(turnsText(f, scene))}.`,
    `${multiplyText(scene, seat, star)} ${copula(f.add("income", star, o.income))}.`,
    `그래서 ${f.add("rivalNet", star, o.net, seat)}.`,
  ].join(" ");
}

function shieldExplain(f: Facts, scene: BoardScene, star: string): string {
  const sq = squareOfStar(star);
  const o = shieldOutlook(scene, star);
  const facts = sceneFacts(scene);
  const before = starAssetOf(TUTORIAL_BOARD, sq);
  const after = mortgagedAssetOf(TUTORIAL_BOARD, sq);
  const cash = mortgageValue(TUTORIAL_BOARD, sq);
  return [
    `${f.add("mortgage", star, cash, before, after, before - cash - after)}.`,
    `맡긴 별은 이용료를 받지 못해요. 맡기기 전 ${copula(f.add("rentLost", star, rentOf({ ...facts, season: null, meteor: false, moon: null }, sq)))}.`,
    `상대 한 사람이 한 차례에 ${copula(f.add("rate", star, STRATEGY_RATE[sq] ?? 0))}.`,
    `${copula(turnsText(f, scene))}.`,
    `이 이용료에 ${ko(star)}에 멈추는 평균과 남은 상대 차례를 곱하면 ${copula(f.add("lostIncome", star, -o.income))}.`,
    `그래서 ${f.add("shieldNet", star, -o.net)}.`,
  ].join(" ");
}

/* ───────────── 문제 목록 ───────────── */

interface Spec {
  id: string;
  lesson: AuctionLessonId;
  concept: Concept;
  round: number;
  stars?: ScenarioStar[];
  cash?: number[];
  /** 우주선 자리(자리, 별). 질문이 「멈췄어요」라고 한 별 */
  at?: [number, string];
  ask: Ask;
  /** 보기(값 문제는 값에서 만든다) */
  options?: string[];
  question: (f: Facts, scene: BoardScene) => string;
  /** 해설(값 문제는 셈을 펼친 해설을 쓴다) */
  explain?: (f: Facts, scene: BoardScene) => string;
}

const SEAT_OPTIONS = [0, 1, 2, 3].map(seatName);

function problem(spec: Spec): AuctionProblem {
  const positions = [0, 0, 0, 0];
  if (spec.at) positions[spec.at[0]] = squareOfStar(spec.at[1]);
  const marked =
    "star" in spec.ask
      ? [squareOfStar(spec.ask.star)]
      : spec.ask.kind === "which"
        ? spec.ask.stars.map(squareOfStar)
        : [];
  const scene: BoardScene = {
    kind: "board",
    players: STRATEGY_PLAYERS,
    round: spec.round,
    cash: spec.cash ?? [SCENE_CASH, SCENE_CASH, SCENE_CASH, SCENE_CASH],
    ...(spec.at ? { positions } : {}),
    stars: spec.stars ?? [],
    marked,
  };
  const f = new Facts();
  // 값 문제는 셈에 드는 값(이용료와 별 값, 멈추는 평균, 완성 덤)을 묻는 문장 바로 앞에 보인다
  const asked = spec.question(f, scene);
  const given = givenText(f, scene, spec.ask);
  const end = asked.lastIndexOf(". ");
  if (given && end < 0)
    throw new Error(`${spec.id}: 묻는 문장 앞에 셈 값을 끼울 「. 」이 없다`);
  const question = given
    ? `${asked.slice(0, end + 2)}${given} ${asked.slice(end + 2)}`
    : asked;
  const { answer, values } = judge(scene, spec.ask);
  let options: string[];
  let explain: string;
  switch (spec.ask.kind) {
    case "breakEven":
      options = values.map(money);
      explain = breakEvenExplain(f, scene, spec.ask.star);
      break;
    case "rivalGain":
      options = values.map(money);
      explain = rivalExplain(f, scene, spec.ask.seat, spec.ask.star);
      break;
    case "shieldCost":
      options = values.map(money);
      explain = shieldExplain(f, scene, spec.ask.star);
      break;
    default:
      options = spec.options ?? [];
      explain = spec.explain?.(f, scene) ?? "";
  }
  return {
    id: spec.id,
    lesson: spec.lesson,
    concept: spec.concept,
    scene,
    ask: spec.ask,
    facts: f.list,
    quiz: {
      kind: "quiz",
      question,
      scene,
      options,
      answer,
      // 금액 보기는 판정 값을 작은 것부터 둔 것이라 화면에서 차례를 깨지 않는다
      ordered: ["breakEven", "rivalGain", "shieldCost"].includes(spec.ask.kind),
      explain,
    },
  };
}

const own = (owner: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner }));
const mortgagedOf = (owner: number, id: string): ScenarioStar => ({
  square: squareOfStar(id),
  owner,
  mortgaged: true,
});
const price = (f: Facts, id: string) => f.add("price", id, boardStar(id).value);
const roundLead = (f: Facts, round: number) =>
  `넷이서 하는 기본 판의 ${copula(f.add("round", "", round))}.`;
const bot = (f: Facts, seat: number) => f.add("seat", "", seat);
/** 내가 멈춰 본전 값을 묻는 질문 꼬리 */
const askBreakEven = (star: string) => `${ko(star)}의 본전 값은 약 얼마일까요?`;

const SPECS: Spec[] = [
  /* 봉투 입찰 값 매기기 */
  {
    id: "early",
    lesson: "bid",
    concept: "income",
    round: 4,
    at: [0, "Sirius"],
    ask: {
      kind: "breakEven",
      star: "Sirius",
      wrong: ["noIncome", "valueAsRent"],
    },
    question: (f) =>
      `${roundLead(f, 4)} 아무도 별을 갖지 않은 ${groupKo("CMa")}의 ${price(f, "Sirius")}에 멈췄어요. ${askBreakEven("Sirius")}`,
  },
  {
    id: "late",
    lesson: "bid",
    concept: "remaining",
    round: 13,
    at: [0, "Betelgeuse"],
    ask: {
      kind: "breakEven",
      star: "Betelgeuse",
      wrong: ["fullGame", "valueAsRent"],
    },
    question: (f) =>
      `${roundLead(f, 13)} 아무도 별을 갖지 않은 ${groupKo("Ori")}의 ${price(f, "Betelgeuse")}에 멈췄어요. ${askBreakEven("Betelgeuse")}`,
  },
  {
    id: "link",
    lesson: "bid",
    concept: "link",
    round: 10,
    at: [0, "Regulus"],
    stars: own(0, "Algieba"),
    // 보기 ✦300을 더해 넷으로(이 단원 셋짜리 금액 보기가 모두 가운데 순위라 정답 자리를 고르게 나누려고)
    ask: {
      kind: "breakEven",
      star: "Regulus",
      wrong: ["noLink", "fullGame"],
      more: [300],
    },
    question: (f) =>
      `${roundLead(f, 10)} 내가 ${groupKo("Leo")}의 ${obj(ko("Algieba"))} 가졌고, 같은 별자리의 ${price(f, "Regulus")}에 멈췄어요. ${askBreakEven("Regulus")}`,
  },
  {
    id: "complete",
    lesson: "bid",
    concept: "bonus",
    round: 18,
    at: [0, "Regulus"],
    stars: own(0, "Algieba", "Denebola"),
    // 보기 ✦450을 더해 넷으로(위와 같은 까닭)
    ask: {
      kind: "breakEven",
      star: "Regulus",
      wrong: ["noBonus", "fullGame"],
      more: [450],
    },
    question: (f) =>
      `${roundLead(f, 18)} 내가 ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌고, 셋째 별 ${price(f, "Regulus")}에 멈췄어요. ${askBreakEven("Regulus")}`,
  },
  {
    id: "tie-next",
    lesson: "bid",
    concept: "tieOrder",
    round: 8,
    at: [2, "Regulus"],
    ask: { kind: "tie", star: "Regulus", passer: 2, bids: [100, 60, 0, 100] },
    options: SEAT_OPTIONS,
    question: (f) =>
      `${roundLead(f, 8)} ${subj(bot(f, 2))} 아무도 갖지 않은 ${price(f, "Regulus")}에 멈춰 사지 않고 넘겼어요. 나와 ${subj(bot(f, 3))} 똑같이 ${f.add("bid", "", 100)} 적었고, ${topic(bot(f, 1))} ${f.add("bid", "", 60)} 적었어요. 넘긴 ${topic(bot(f, 2))} 내지 않았어요. 누가 살까요?`,
    explain: (f) =>
      `같은 값이면 별을 넘긴 사람 바로 다음 차례 사람부터 앞서요. ${bot(f, 2)} 다음 차례는 ${bot(f, 3)}, 나, ${bot(f, 1)} 차례이고 넘긴 ${topic(bot(f, 2))} 맨 뒤예요. 그래서 ${subj(bot(f, 3))} 사요.`,
  },
  {
    id: "tie-passer",
    lesson: "bid",
    concept: "passerLast",
    round: 8,
    at: [0, "Regulus"],
    ask: { kind: "tie", star: "Regulus", passer: 0, bids: [100, 60, 100, 0] },
    options: SEAT_OPTIONS,
    question: (f) =>
      `${roundLead(f, 8)} 내가 아무도 갖지 않은 ${price(f, "Regulus")}에 멈춰 사지 않고 넘겼어요. 나와 ${subj(bot(f, 2))} 똑같이 ${f.add("bid", "", 100)} 적었고, ${topic(bot(f, 1))} ${f.add("bid", "", 60)} 적었어요. ${topic(bot(f, 3))} 내지 않았어요. 누가 살까요?`,
    explain: (f) =>
      `같은 값이면 별을 넘긴 사람 바로 다음 차례 사람부터 앞서고, 넘긴 사람은 맨 뒤예요. 넘긴 사람이 나라서 ${bot(f, 2)}보다 뒤예요. 그래서 ${subj(bot(f, 2))} 사요.`,
  },
  {
    id: "cap",
    lesson: "bid",
    concept: "cap",
    round: 12,
    at: [0, "Regulus"],
    cash: [SCENE_CASH, 90, 60, 40],
    ask: { kind: "sure", star: "Regulus", passer: 0, bid: 100 },
    options: SURE_OPTIONS,
    question: (f) =>
      `${roundLead(f, 12)} 내가 아무도 갖지 않은 ${price(f, "Regulus")}에 멈춰 사지 않고 넘겼어요. ${f.add("cash", "", 0, SCENE_CASH)}, ${f.add("cash", "", 1, 90)}, ${f.add("cash", "", 2, 60)}, ${copula(f.add("cash", "", 3, 40))}. 내가 ${f.add("bid", "", 100)} 적으면?`,
    explain: (f) =>
      `봉투에는 가진 별빛보다 많이 적을 수 없어요. 별빛이 가장 많은 사람도 ${copula(f.add("cash", "", 1, 90))}. 그래서 다른 사람은 아무도 ${f.add("bid", "", 100)} 적을 수 없고 같은 값도 나오지 않아, 내가 반드시 사요.`,
  },
  /* 막기 */
  {
    id: "which",
    lesson: "block",
    concept: "oneOwner",
    round: 8,
    stars: [...own(1, "Algieba", "Denebola", "Sheliak"), ...own(2, "Sulafat")],
    ask: { kind: "which", stars: ["Regulus", "Vega"] },
    options: [ko("Regulus"), ko("Vega"), "둘 다"],
    question: (f) =>
      `${roundLead(f, 8)} ${subj(bot(f, 1))} ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌어요. ${groupKo("Lyr")}에서는 ${subj(bot(f, 1))} ${obj(ko("Sheliak"))}, ${subj(bot(f, 2))} ${obj(ko("Sulafat"))} 가졌어요. 주인 없는 ${wa(ko("Regulus"))} ${ko("Vega")} 가운데, 남이 사기만 하면 별자리를 완성하는 별은?`,
    explain: (f) =>
      `${topic(groupKo("Leo"))} 나머지 둘을 모두 ${subj(bot(f, 1))} 가져서, ${subj(bot(f, 1))} ${obj(ko("Regulus"))} 사면 완성해요. ${topic(groupKo("Lyr"))} 나머지 둘의 주인이 달라 ${obj(ko("Vega"))} 누가 사도 완성하지 못해요. 그래서 막는 별은 ${copula(ko("Regulus"))}.`,
  },
  {
    id: "pass",
    lesson: "block",
    concept: "passOpens",
    round: 8,
    at: [0, "Regulus"],
    stars: own(1, "Algieba", "Denebola"),
    ask: { kind: "pass", star: "Regulus" },
    options: PASS_OPTIONS,
    question: (f) =>
      `${roundLead(f, 8)} ${subj(bot(f, 1))} ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌고, 나는 주인 없는 ${price(f, "Regulus")}에 멈췄어요. 사지 않고 넘기면 ${topic(bot(f, 1))}?`,
    explain: (f) =>
      `멈춘 사람이 넘기면 봉투 입찰이 열려 모두가 값을 적어 내요. ${subj(bot(f, 1))} 가장 높게 적으면 ${obj(ko("Regulus"))} 사서 ${obj(groupKo("Leo"))} 완성해요. 막으려면 사거나, 입찰에서 ${bot(f, 1)}보다 높게 적어야 해요.`,
  },
  {
    id: "block-bid",
    lesson: "block",
    concept: "notLinked",
    round: 6,
    at: [0, "Regulus"],
    stars: own(1, "Algieba", "Denebola"),
    ask: {
      kind: "breakEven",
      star: "Regulus",
      wrong: ["oppAsMine", "noIncome"],
    },
    question: (f) =>
      `${roundLead(f, 6)} ${subj(bot(f, 1))} ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌고, 나는 막는 별 ${price(f, "Regulus")}에 멈췄어요. ${askBreakEven("Regulus")}`,
  },
  {
    id: "rival",
    lesson: "block",
    concept: "rivalBonus",
    round: 10,
    stars: own(1, "Algieba", "Denebola"),
    ask: {
      kind: "rivalGain",
      star: "Regulus",
      seat: 1,
      wrong: ["noBonus", "oneOpponent"],
    },
    question: (f) =>
      `${roundLead(f, 10)} ${subj(bot(f, 1))} ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌어요. 막지 않아 ${subj(bot(f, 1))} 셋째 별 ${obj(price(f, "Regulus"))} 사면 ${bot(f, 1)}의 기대 자산은 약 얼마나 늘까요?`,
  },
  {
    id: "shield",
    lesson: "block",
    concept: "shield",
    round: 8,
    stars: [mortgagedOf(0, "Rigel"), ...own(1, "Betelgeuse", "Bellatrix")],
    ask: { kind: "take", star: "Rigel", by: 1 },
    options: TAKE_OPTIONS,
    question: (f) =>
      `${roundLead(f, 8)} ${subj(bot(f, 1))} ${groupKo("Ori")}의 ${wa(ko("Betelgeuse"))} ${obj(ko("Bellatrix"))} 가졌고, 나는 셋째 별 ${obj(ko("Rigel"))} 가졌는데 우주국에 맡겨 두었어요. ${subj(bot(f, 1))} ${ko("Rigel")}에 멈추면?`,
    explain: (f) =>
      `맡긴 별은 사들일 수 없어요. 그래서 ${topic(bot(f, 1))} ${obj(ko("Rigel"))} 사들이지 못하고 ${obj(groupKo("Ori"))} 완성하지 못해요. 맡긴 별은 이용료도 받지 못해 ${topic(bot(f, 1))} 이용료도 내지 않아요.`,
  },
  {
    id: "split",
    lesson: "block",
    concept: "oneOwner",
    round: 8,
    stars: [
      ...own(0, "Rigel"),
      ...own(1, "Betelgeuse"),
      ...own(2, "Bellatrix"),
    ],
    ask: { kind: "take", star: "Rigel", by: 1 },
    options: TAKE_OPTIONS,
    question: (f) =>
      `${roundLead(f, 8)} ${groupKo("Ori")}의 ${topic(ko("Betelgeuse"))} ${bot(f, 1)}, ${topic(ko("Bellatrix"))} ${bot(f, 2)}, ${topic(ko("Rigel"))} 내 별이에요. 맡기지 않은 내 ${ko("Rigel")}에 ${subj(bot(f, 1))} 멈추면?`,
    explain: (f) =>
      `${topic(bot(f, 1))} 이용료를 낸 뒤 ${obj(ko("Rigel"))} 사들일 수 있어요. 그래도 ${topic(ko("Bellatrix"))} ${bot(f, 2)}의 별이라 ${bot(f, 1)}의 ${groupKo("Ori")} 별은 둘뿐이에요. 그래서 사들여도 완성하지 못해, 이 별은 맡겨 막을 까닭이 없어요.`,
  },
  {
    id: "shield-cost",
    lesson: "block",
    concept: "lostRent",
    round: 14,
    stars: [...own(0, "Rigel"), ...own(1, "Betelgeuse", "Bellatrix")],
    ask: { kind: "shieldCost", star: "Rigel", wrong: ["noIncome", "halfLost"] },
    question: (f) =>
      `${roundLead(f, 14)} ${subj(bot(f, 1))} ${groupKo("Ori")}의 ${wa(ko("Betelgeuse"))} ${obj(ko("Bellatrix"))} 가졌고, 나는 셋째 별 ${obj(price(f, "Rigel"))} 가졌어요. 막으려고 ${obj(ko("Rigel"))} 맡기면 남은 판에 내 기대 자산은 약 얼마나 줄까요?`,
  },
  {
    id: "take-block",
    lesson: "block",
    concept: "takeBlock",
    round: 8,
    at: [0, "Denebola"],
    stars: own(1, "Algieba", "Denebola"),
    ask: { kind: "afterTake", take: "Denebola", star: "Regulus" },
    options: AFTER_TAKE_OPTIONS,
    question: (f) =>
      `${roundLead(f, 8)} ${subj(bot(f, 1))} ${groupKo("Leo")}의 ${wa(ko("Algieba"))} ${obj(ko("Denebola"))} 가졌고, ${topic(ko("Regulus"))} 주인이 없어요. 내가 ${bot(f, 1)}의 ${ko("Denebola")}에 멈춰 이용료를 내고 사들였어요. 그 뒤 ${subj(bot(f, 1))} ${obj(ko("Regulus"))} 사면 ${obj(groupKo("Leo"))} 완성할까요?`,
    explain: (f) =>
      `사들인 ${topic(ko("Denebola"))} 내 별이 돼요. ${bot(f, 1)}의 ${groupKo("Leo")} 별은 ${ko("Algieba")} 하나뿐이라 ${obj(ko("Regulus"))} 사도 완성하지 못해요. 사들이기로도 남의 완성을 막을 수 있어요.`,
  },
];

export const AUCTION_PROBLEMS: readonly AuctionProblem[] = SPECS.map(problem);

/* ───────────── 설명 ───────────── */

export interface AuctionExplain {
  lesson: AuctionLessonId;
  step: Explain;
  facts: AuctionFact[];
}

const rule = (f: Facts, name: AuctionRule, permille: number) =>
  f.add("rule", name, permille);

function rateRange(f: Facts): string {
  const stars = TUTORIAL_BOARD.squares.flatMap((s) =>
    s.star ? [STRATEGY_RATE[s.index] ?? 0] : [],
  );
  const mean = stars.reduce((a, b) => a + b, 0) / stars.length;
  return f.add(
    "rateRange",
    "",
    Math.min(...stars),
    Math.max(...stars),
    Math.round(1 / mean),
  );
}

const LIMIT =
  turnLimitOf(sceneRules({ kind: "board", players: STRATEGY_PLAYERS })) ?? 0;

/** 별빛·정거장·이용료·자산(두 단원이 같은 글을 쓴다: 단원은 아무 차례로 시작할 수 있다) */
const basics = (f: Facts) => [
  `**별빛**(✦)은 이 게임의 돈이에요. 별을 사면 그 별에 **정거장** 1단이 서고, 남이 그 별에 멈추면 정거장 **이용료**를 받아요. 1단 이용료는 ${rule(f, "single", NUMBERS.rent.single)}, 같은 별자리 별을 둘 가진 주인의 별은 ${copula(rule(f, "pair", NUMBERS.rent.pair))}. 같은 별자리 별 셋을 모두 가지면 **별자리 완성**이고, 1단 이용료가 ${ro(rule(f, "completeShare", NUMBERS.rent.complete))} 올라요. 이용료는 ${ro(f.add("unit", "rent", ROUND_UNIT))} 반올림해요.`,
  `순위는 **자산**으로 정해요. 자산은 별빛에 가진 별을 더한 값이고, 별 하나는 자산에 ${ro(rule(f, "starAsset", NUMBERS.starAsset))} 잡혀요. 별자리를 완성하는 순간 **완성 덤**(그 별자리에서 가장 비싼 별을 뺀 보통 별 하나의 값)도 자산에 더해져요.`,
];

/** 기대 자산과 셈의 가정 */
const outlookLines = (f: Facts) => [
  "**기대 자산**은 지금 자산에 남은 판에 받을 이용료의 평균을 더한 값이에요.",
  `**멈추는 평균**은 상대 한 사람이 한 차례에 그 별에 멈추는 평균 횟수예요. 별 칸마다 조금씩 달라 ${copula(rateRange(f))}. 셈에는 소수 셋째 자리까지 반올림한 값을 써요.`,
  `**남은 상대 차례**는 상대 수 × 남은 차례(이번 차례 포함)예요. 이 단원의 판은 넷이서 하는 기본 판(${f.add("length", "", LIMIT)})이고 문제마다 내가 맨 먼저 하는 자리예요. 받을 이용료의 평균은 이용료 × 멈추는 평균 × 남은 상대 차례예요.`,
  "이 셈은 판 전체의 평균이라 지금 누가 판 어디에 있는지는 보지 않아요. 계절이나 달에 따라 그때그때 오르내리는 이용료와, 앞으로 별을 더 사는 것도 넣지 않아요.",
];

function bidExplains(): AuctionExplain[] {
  const a = new Facts();
  const value = {
    kind: "explain" as const,
    title: "본전 값",
    body: [
      ...basics(a),
      "멈춘 사람이 주인 없는 별을 사지 않고 넘기면 **봉투 입찰**이 열려요. 넘긴 사람까지 모두가 값을 몰래 한 번 적어 내고, 가장 높은 값을 적은 사람이 그 값에 사요. 별 값보다 싸게 살 수도, 비싸게 살 수도 있어요.",
      ...outlookLines(a),
      "**본전 값**은 그 값을 내고 별을 얻으면 기대 자산이 그대로인 값이에요. 별이 자산에 잡히는 값에 완성 덤(완성하는 별일 때)과 남은 판에 받을 이용료의 평균을 더해요. 본전 값보다 싸게 얻으면 이득, 비싸게 얻으면 손해예요.",
      "남은 차례가 많을수록, 내 별자리를 잇거나 완성하는 별일수록 본전 값이 커요. 같은 별자리에 내가 별을 가졌으면 새 별과 가진 별의 이용료가 함께 올라요.",
    ],
  };
  const b = new Facts();
  const rules = {
    kind: "explain" as const,
    title: "적을 수 있는 값과 같은 값",
    body: [
      `봉투에는 ${ro(f2(b))}, 가진 별빛보다 많지 않게 적어요. ${subj(f2(b))} 아니거나 가진 별빛보다 많은 값은 내지 않은 것으로 쳐요. 그래서 남이 적을 수 있는 가장 큰 값은 그 사람이 가진 별빛이에요.`,
      `차례는 나, ${b.add("seat", "", 1)}, ${b.add("seat", "", 2)}, ${b.add("seat", "", 3)} 차례로 돌아요.`,
      "같은 값이면 별을 넘긴 사람 바로 다음 차례 사람부터 앞서고, 넘긴 사람은 맨 뒤예요.",
      "남이 실제로 얼마를 적을지는 정답이 없어요. 내 본전 값을 넘지 않는 안에서, 남이 가진 별빛과 그 별을 얻으면 남의 기대 자산이 얼마나 느는지를 보고 정해요.",
    ],
  };
  return [
    { lesson: "bid", step: value, facts: a.list },
    { lesson: "bid", step: rules, facts: b.list },
  ];
}

/** 봉투 값 단위 조각 */
const f2 = (f: Facts) => f.add("unit", "bid", BID_UNIT);

function blockExplains(): AuctionExplain[] {
  const a = new Facts();
  const bench = benchPercents(BENCH);
  const why = {
    kind: "explain" as const,
    title: "막는 별",
    body: [
      ...basics(a),
      `컴퓨터끼리 둔 기본 판 ${a.add("games", "", BENCH.games)}에서 ${a.add("benchDone", "", bench.done)}이었고, ${a.add("benchNone", "", bench.none)}이었어요. 남이 별자리를 완성하면 그만큼 이기기에 가까워지니, 남의 완성을 막는 것도 중요해요.`,
      "**막는 별**은 남 한 사람이 같은 별자리의 나머지 별을 모두 가졌을 때 남은 별이에요. 그 사람이 이 별을 얻으면 완성해요. 나머지 별의 주인이 둘로 나뉘었으면 누가 얻어도 완성하지 못해 막는 별이 아니에요.",
      "막는 별에 멈춰 사지 않고 넘기면 봉투 입찰(모두가 값을 몰래 한 번 적어 내고 가장 높은 값을 적은 사람이 사는 것)이 열려, 그 사람이 사 갈 수 있어요. 막으려면 사거나 입찰에서 그 사람보다 높게 적어야 해요.",
      ...outlookLines(a),
      "본전 값(그 값을 내고 별을 얻어도 기대 자산이 그대로인 값)은 별이 자산에 잡히는 값에 남은 판에 받을 이용료의 평균을 더한 값이에요. 막는 별의 본전 값은 내 별자리와 이어지지 않으니 아무도 갖지 않은 별자리의 별과 같아요. 대신 막지 않으면 그 사람이 완성 덤과 별 셋의 오른 이용료를 얻어요. 이 셈에서 막는 별이 남에게 주는 몫은 내 본전 값에 들지 않아요. 그 사람이 그 별로 얻는 기대 자산이 클수록, 내 본전 값보다 조금 비싸게 사서라도 막을 까닭이 커요.",
    ],
  };
  const b = new Facts();
  const shield = {
    kind: "explain" as const,
    title: "사들이기와 맡겨 막기",
    body: [
      `남의 별에 멈춰 이용료를 낸 뒤 그 별을 ${rule(b, "takeover", NUMBERS.takeover)}에 주인에게서 사 올 수 있어요. 이것을 **사들이기**라고 해요. 주인은 거절할 수 없지만, 주인이 완성한 별자리의 별은 사들일 수 없어요.`,
      "남 한 사람이 같은 별자리 별 둘을 가졌고 셋째 별의 주인이 없을 때, 그 사람의 두 별 가운데 하나를 사들여도 막아요. 사들인 별은 내 별이 되어 그 사람의 별자리 별이 하나 줄어요. 다만 그 사람이 나중에 그 별에 멈추면 다시 사들일 수 있어요.",
      `별빛이 모자랄 때 내 별을 **우주국에 맡기고** ${obj(rule(b, "mortgage", NUMBERS.mortgage))} 받을 수 있어요. 우주국은 이 게임의 관리 기관이에요. 맡긴 별은 이용료를 받지 못하고, 되찾을 때 ${obj(rule(b, "unmortgage", NUMBERS.unmortgage))} 내요. 그래서 맡긴 별은 자산에 별이 잡히던 ${rule(b, "starAsset", NUMBERS.starAsset)}에서 되찾을 값 ${obj(rule(b, "unmortgage", NUMBERS.unmortgage))} 뺀 만큼만 잡혀요. 받은 별빛과 남은 별 몫을 더해도 맡기기 전보다 조금 적어, 맡기면 자산이 조금 줄어요.`,
      "맡긴 별은 사들일 수 없어요. 남 한 사람이 나머지 별을 모두 가진 별자리의 내 별은 그 사람이 사들여 완성할 수 있으니, 맡겨 두면 막아요. 맡기는 동안 그 별 이용료를 받지 못하는 것이 막는 값이에요.",
      "이 게임에서 가장 어려운 컴퓨터(고수)도 남이 사들여 완성할 내 별은 맡겨 두고 되찾지 않아요. 사들일 수 있는 별은 몇 번이든 사들일 수 있지만, 맡긴 별은 맡겨 둔 동안 사들일 수 없어요.",
    ],
  };
  return [
    { lesson: "block", step: why, facts: a.list },
    { lesson: "block", step: shield, facts: b.list },
  ];
}

export const AUCTION_EXPLAINS: readonly AuctionExplain[] = [
  ...bidExplains(),
  ...blockExplains(),
];

const stepsOf = (lesson: AuctionLessonId): Step[] => [
  ...AUCTION_EXPLAINS.filter((e) => e.lesson === lesson).map((e) => e.step),
  ...AUCTION_PROBLEMS.filter((p) => p.lesson === lesson).map((p) => p.quiz),
];

/** 고급 「봉투 입찰 값 매기기」 */
export const BID_LESSON: GalaxyLesson = {
  id: "bid",
  title: "봉투 입찰 값 매기기",
  summary: "본전 값과 남이 적을 수 있는 값으로 봉투에 적을 값을 정한다",
  steps: stepsOf("bid"),
};

/** 고급 「막기」(미션은 `tutorial.ts`가 단원 끝에 붙인다) */
export const BLOCK_STEPS: readonly Step[] = stepsOf("block");
