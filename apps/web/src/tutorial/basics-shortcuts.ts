/*
 * 마이티 프렌드 퀴즈(basics.ts)의 보기 겉모습 지름길(고정 규칙 1절 「문제는 그 문제가 가르치는 개념 하나 때문에」).
 *
 * 공용 글 보기 표(`optionShortcutHits`: 모든 보기 글·글자 수·자리로 두 번까지 빼고 고르기, 수백 가지)를 보기 셋짜리 여섯 문제에
 * 대면, 「♥A 빼기 → 노프렌드 빼기 → 마지막 보기」처럼 사람이 쓰지 않을 조합이 우연히 넷을 맞힌다. 그래서 화투 「같은 달」
 * 선례(고정 규칙 1절: 사람이 쓸 만한 단서로 짜고 조합으로 부풀리지 않는다)처럼, 이 퀴즈를 보고 사람이 실제로 쓸 만한 단서만
 * 둔다. 까닭과 경위는 docs/60-curriculum-mighty.md 초급 3.
 * - 고르기: 화면 첫·가운데·마지막 보기, 「조커」, 「노프렌드」, A 카드(카드 보기 가운데 A), 기루다 무늬 카드, ♠ 카드(♠A가
 *   마이티라는 버릇), 내 손에 없는 무늬의 카드, 카드 세기 순위(가장 센·둘째로 센·가장 약한 보기, 마이티 > 조커 > 기루다 >
 *   다른 무늬 > 노프렌드, 같은 갈래는 숫자 차례), 아무거나
 * - 한 번 빼고 고르기: 「노프렌드」 빼기(혼자 하는 것은 늘 틀릴 것 같다), 「조커」 빼기(조커는 초구·막구에 못 낸다), 기루다 무늬
 *   카드 빼기, ♠ 카드 빼기, 가장 센 보기 빼기. 뺀 뒤 위 고르기
 * 고를 것이 여럿이면 그 가운데 아무거나 고르니 맞힐 확률은 1 ÷ 고를 수다(공용 `hitChance`).
 */
import {
  type Card,
  isJoker,
  mightyOf,
  presetRules,
  rankPower,
  type Suit,
  suitOf,
} from "@game/mighty-engine";

import { type FriendAnswer, NO_FRIEND } from "./basics-book";
import { type Chooser, dropOf, hitChance } from "./option-shortcuts";

/** 문제 하나: 화면 차례의 보기, 정답 화면 자리, 기루다, 내 손 */
export interface FriendShortcutProblem {
  choices: readonly FriendAnswer[];
  answer: number;
  kiruda: Suit;
  hand: readonly Card[];
}

type Facts = { a: FriendAnswer; kiruda: Suit; hand: readonly Card[] };

const where =
  (test: (f: Facts) => boolean): Chooser<Facts> =>
  (left, facts) => {
    const hit = left.filter((i) => test(facts[i] as Facts));
    return hit.length > 0 ? hit : [...left];
  };

const isCard = (a: FriendAnswer): a is Card => a !== NO_FRIEND;
const suitIs = (f: Facts, s: Suit) =>
  isCard(f.a) && !isJoker(f.a) && suitOf(f.a) === s;

const RULES = presetRules("standard5");

/** 카드 세기 순위 값(클수록 세다): 마이티 > 조커 > 기루다 > 다른 무늬 > 노프렌드, 같은 갈래는 숫자 차례 */
function strength(f: Facts): number {
  const a = f.a;
  if (a === NO_FRIEND) return -1;
  if (a === mightyOf(RULES, f.kiruda)) return 100;
  if (isJoker(a)) return 90;
  return (suitOf(a) === f.kiruda ? 50 : 20) + rankPower(a);
}

/** 남은 보기를 세기 순위로 놓았을 때 k번째로 센(want=large) 또는 가장 약한 보기 */
const byStrength =
  (k: number, want: "large" | "small"): Chooser<Facts> =>
  (left, facts) => {
    if (left.length < k) return [...left];
    const sorted = [...left].sort(
      (x, y) =>
        (strength(facts[y] as Facts) - strength(facts[x] as Facts)) *
        (want === "large" ? 1 : -1),
    );
    return [sorted[k - 1] as number];
  };

const PICKS: readonly { name: string; pick: Chooser<Facts> }[] = [
  { name: "가장 센 보기", pick: byStrength(1, "large") },
  { name: "둘째로 센 보기", pick: byStrength(2, "large") },
  { name: "가장 약한 보기", pick: byStrength(1, "small") },
  { name: "아무거나", pick: (left) => [...left] },
  { name: "화면 첫 보기", pick: (left) => [left[0] as number] },
  {
    name: "화면 가운데 보기",
    pick: (left) =>
      left.length % 2 === 1
        ? [left[(left.length - 1) / 2] as number]
        : [...left],
  },
  { name: "화면 마지막 보기", pick: (left) => [left.at(-1) as number] },
  { name: "「조커」", pick: where((f) => f.a === "JK") },
  { name: "「노프렌드」", pick: where((f) => f.a === NO_FRIEND) },
  {
    name: "A 카드",
    pick: where((f) => isCard(f.a) && !isJoker(f.a) && f.a.endsWith("A")),
  },
  { name: "기루다 무늬 카드", pick: where((f) => suitIs(f, f.kiruda)) },
  { name: "♠ 카드", pick: where((f) => suitIs(f, "S")) },
  {
    name: "내 손에 없는 무늬의 카드",
    pick: where((f) => {
      const a = f.a;
      if (!isCard(a) || isJoker(a)) return false;
      return !f.hand.some((c) => !isJoker(c) && suitOf(c) === suitOf(a));
    }),
  },
];

const DROPS = [
  dropOf<Facts>(
    "「노프렌드」 빼기",
    where((f) => f.a === NO_FRIEND),
  ),
  dropOf<Facts>(
    "「조커」 빼기",
    where((f) => f.a === "JK"),
  ),
  dropOf<Facts>(
    "기루다 무늬 카드 빼기",
    where((f) => suitIs(f, f.kiruda)),
  ),
  dropOf<Facts>(
    "♠ 카드 빼기",
    where((f) => suitIs(f, "S")),
  ),
  dropOf<Facts>("가장 센 보기 빼기", byStrength(1, "large")),
];

/**
 * 묶음 문제에서 지름길마다 맞힌 수의 기대값. 빼기는 고를 것이 없거나 다 빠지면 빼지 않는다(`where`가 고를 것이 없으면 모두를
 * 고르고, 공용 `dropOf`는 다 빠지면 빼지 않는다)
 */
export function friendShortcutHits(
  problems: readonly FriendShortcutProblem[],
): Map<string, number> {
  const out = new Map<string, number>();
  const chains: {
    name: string;
    apply: (l: number[], f: Facts[]) => number[];
  }[] = [
    { name: "", apply: (l) => l },
    ...DROPS.map((d) => ({
      name: `${d.name} → `,
      apply: (l: number[], f: Facts[]) => d.apply(l, f),
    })),
  ];
  for (const chain of chains)
    for (const p of PICKS) {
      let sum = 0;
      for (const prob of problems) {
        const facts = prob.choices.map((a) => ({
          a,
          kiruda: prob.kiruda,
          hand: prob.hand,
        }));
        const left = chain.apply(
          facts.map((_, i) => i),
          facts,
        );
        sum += hitChance(p.pick(left, facts), prob.answer);
      }
      out.set(`${chain.name}${p.name}`, sum);
    }
  return out;
}
