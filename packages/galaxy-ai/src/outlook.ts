import { assetsOf, mortgageValue, starAt } from "@game/galaxy-engine";

import { type Board, expectedIncome, seasonless, withOwner } from "./evaluate";

/**
 * 별 하나를 사거나 정거장 한 단을 올리면 남은 판에서 내 기대 자산이 얼마나 바뀌나.
 *
 * 기대 자산 = 자산(엔진 `assetsOf`) + 남은 판에 받을 이용료 기댓값(`expectedIncome`, 고수가 정거장을 올릴 때 쓰는 셈과 같은
 * `incomeOn`). 셈의 가정: 제철·달·유성우는 뺀다(판 내내 돌아 모든 별에 온다, `seasonless`). 칸 밟힘은 판 전체 평균이고
 * 지금 우주선 자리는 보지 않는다. 남은 판에 별·정거장이 더 바뀌지 않고, 상대는 이용료를 다 낸다고 본다.
 */
export interface Outlook {
  /** 사거나 올리는 순간 바뀌는 자산 */
  assets: number;
  /** 남은 판에 더 받을 이용료 기댓값 */
  income: number;
  /** 둘의 합: 남은 판에서 기대 자산이 바뀌는 값 */
  net: number;
  /** 남은 상대 차례 한 번에 더 받을 이용료 기댓값(`income` ÷ 남은 상대 차례) */
  perTurn: number;
}

function outlookOf(
  before: Board,
  after: Board,
  seat: number,
  rate: readonly number[],
  turns: number,
): Outlook {
  const assets = assetsOf(after, seat) - assetsOf(before, seat);
  const income =
    expectedIncome(after, seat, rate, turns) -
    expectedIncome(before, seat, rate, turns);
  return {
    assets,
    income,
    net: assets + income,
    perTurn: turns > 0 ? income / turns : 0,
  };
}

/** 이 사람이 주인 없는 별 `square`를 별 값에 사면 */
export function buyOutlook(
  b: Board,
  seat: number,
  square: number,
  rate: readonly number[],
  turns: number,
): Outlook {
  const star = starAt(b.board, square);
  if (!star || (b.owners[square] ?? -1) >= 0)
    throw new Error(`주인 없는 별이 아니다: ${square}`);
  const before = seasonless(b);
  const owned = withOwner(before, square, seat);
  const cash = [...before.cash];
  cash[seat] = (cash[seat] ?? 0) - star.value;
  return outlookOf(before, { ...owned, cash }, seat, rate, turns);
}

/** 이 사람이 내 별 `square`의 정거장을 `cost`를 내고 한 단 올리면(내 별에 다시 멈춘 차례면 반값을 넘긴다) */
export function raiseOutlook(
  b: Board,
  seat: number,
  square: number,
  cost: number,
  rate: readonly number[],
  turns: number,
): Outlook {
  if (b.owners[square] !== seat) throw new Error(`내 별이 아니다: ${square}`);
  const before = seasonless(b);
  const levels = [...before.levels];
  levels[square] = (levels[square] ?? 1) + 1;
  const cash = [...before.cash];
  cash[seat] = (cash[seat] ?? 0) - cost;
  return outlookOf(before, { ...before, levels, cash }, seat, rate, turns);
}

/**
 * 봉투 입찰의 본전 값: 이 값을 내고 별 `square`를 얻으면 남은 판에서 기대 자산이 그대로다.
 * 별 값에 사면 기대 자산이 `buyOutlook().net`만큼 바뀌므로, 본전 값 = 별 값 + 그 변화(별 자산 몫 + 완성 덤 + 받을 이용료)
 */
export function bidBreakEven(
  b: Board,
  seat: number,
  square: number,
  rate: readonly number[],
  turns: number,
): number {
  const star = starAt(b.board, square);
  if (!star) throw new Error(`별 칸이 아니다: ${square}`);
  return star.value + buyOutlook(b, seat, square, rate, turns).net;
}

/** 이 사람이 내 별 `square`를 우주국에 맡기면(맡긴 값을 받고, 그 별 이용료는 받지 못한다) */
export function mortgageOutlook(
  b: Board,
  seat: number,
  square: number,
  rate: readonly number[],
  turns: number,
): Outlook {
  if (b.owners[square] !== seat || b.mortgaged[square])
    throw new Error(`맡길 수 있는 내 별이 아니다: ${square}`);
  const before = seasonless(b);
  const mortgaged = [...before.mortgaged];
  mortgaged[square] = true;
  const cash = [...before.cash];
  cash[seat] = (cash[seat] ?? 0) + mortgageValue(b.board, square);
  return outlookOf(before, { ...before, mortgaged, cash }, seat, rate, turns);
}

/** 줄어든 자산을 늘어난 이용료로 되찾는 데 드는 상대 차례 수(줄어든 자산이 없으면 0, 늘어난 이용료가 없으면 무한) */
export function breakEvenTurns(outlook: Outlook): number {
  if (outlook.assets >= 0) return 0;
  return outlook.perTurn > 0 ? -outlook.assets / outlook.perTurn : Infinity;
}
