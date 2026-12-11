import type { Verdict } from "@/game/kit";

export const VERDICT_LABEL: Record<Verdict, string> = {
  good: "좋은 수",
  fine: "괜찮은 수",
  slip: "아쉬운 수",
  bad: "나쁜 수",
};

/**
 * 가장 좋은 수보다 얼마나 손해인지(`loss`)로 평가한다. `steps`는 좋은·괜찮은·아쉬운 수의 위 경계.
 * 추측한 판의 평균이라 오차가 있어 작은 차이는 좋은 수로 본다
 */
export function verdictOf(
  loss: number,
  steps: readonly [number, number, number],
): Verdict {
  if (loss < steps[0]) return "good";
  if (loss < steps[1]) return "fine";
  if (loss < steps[2]) return "slip";
  return "bad";
}

export function mean(values: readonly number[]): number {
  return values.length === 0
    ? 0
    : values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * 해설이 가장 좋은 수를 말하는 글. 해설(마이티는 「수」, 하트는 「카드」)과 상황판을 견주는 시험이 함께 쓴다
 * (글을 바꾸면 시험이 그 글을 못 찾아 아무것도 견주지 않고 지나가지 않게, docs/standing-rules.md 4절)
 */
export const BEST_WORDS = {
  /** 둔 수가 가장 좋다 */
  played: {
    move: "계산상 가장 좋은 수예요.",
    card: "계산상 가장 좋은 카드예요.",
  },
  /** 다른 수가 가장 좋다. 뒤에 그 수가 온다(「가장 좋은 수는 ♥5예요」) */
  other: { move: "가장 좋은 수는 ", card: "가장 좋은 카드는 " },
} as const;

/** 해설 글이 둔 수가 가장 좋다고 하는지(played), 다른 수가 가장 좋다고 하는지(other), 말하지 않는지(null) */
export function bestSaid(text: string): "played" | "other" | null {
  if (Object.values(BEST_WORDS.played).some((w) => text.includes(w)))
    return "played";
  if (Object.values(BEST_WORDS.other).some((w) => text.includes(w)))
    return "other";
  return null;
}

/** 부호를 붙인 수: +1.2, −0.4 */
export function signed(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  return value > 0 ? `+${text}` : value < 0 ? `−${text}` : text;
}
