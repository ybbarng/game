/*
 * 하트 초급 1 「무엇을 넘길까」를 규칙 배우기의 `pass` 단원 안에 넣는 설명·미션(docs/60-curriculum-hearts.md 2-2절,
 * 2026-12-13 HQ 정함: 새 단원을 만들지 않고 그 개념을 다루는 단원 안에 넣는다).
 *
 * 채점은 정석 술어(pass-book.ts)로 하고, 장면은 고수 컴퓨터가 정석과 같은 3장을 넘긴 것만 bench 기록(pass-bench.json)에서
 * 가져온다. 해설에는 정석이라고 밝히고 고수 컴퓨터가 넘긴 3장을 함께 보인다.
 */
import { type Card, rankPower, suitOf } from "@game/mighty-engine";

import { cardLabel, SUIT_NAME } from "@/game/terms";
import { obj } from "@/lib/josa";

// 화면 시험(Playwright, Node ESM)도 이 파일을 불러 써서 JSON 불러오기 표시를 단다
import RECORD from "./pass-bench.json" with { type: "json" };
import {
  bookPass,
  cellConcept,
  isBookPass,
  isHigh,
  PASS_WRONG,
  type PassCell,
  type PassScene,
} from "./pass-book";
import type { PassPick } from "./pass-select-suite";
import type { HeartsLesson } from "./tutorial";

type Step = HeartsLesson["steps"][number];

export const PASS_PICKS = RECORD.picks as PassPick[];

const DIRECTION_WORD: Record<PassScene["direction"], string> = {
  left: "왼쪽",
  right: "오른쪽",
  across: "맞은편",
};

/** 높은 카드부터 */
const byRank = (cards: readonly Card[]) =>
  [...cards].sort((a, b) => rankPower(b) - rankPower(a));
export const names = (cards: readonly Card[]) =>
  byRank(cards).map(cardLabel).join("·");

export const passScene = (p: PassPick): PassScene => ({
  hand: [...p.hand],
  direction: p.direction,
});

/** 정석 답의 까닭(칸마다): 스페이드 Q 칸은 낮은 스페이드 장수, 무늬가 비는 칸은 그 무늬 */
export function passReason(cell: PassCell, scene: PassScene): string {
  const lowSpades = scene.hand.filter(
    (c) => suitOf(c) === "S" && rankPower(c) < rankPower("SQ"),
  ).length;
  const left = scene.hand.filter((c) => !isHigh(c));
  const emptied = [
    ...new Set(scene.hand.filter(isHigh).map((c) => suitOf(c))),
  ].filter((s) => s !== null && !left.some((c) => suitOf(c) === s));
  const parts = [
    cell === "queen" || cell === "queenVoid"
      ? `스페이드 Q보다 낮은 스페이드가 ${lowSpades}장뿐이라 스페이드 Q를 넘겨요.`
      : "",
    "높은 카드는 넘기고 낮은 카드는 남겨요.",
    ...emptied.map(
      (s) =>
        `${SUIT_NAME[s as keyof typeof SUIT_NAME]}도 다 넘겨 비었으니, 그 무늬가 나오면 점수 카드를 버릴 수 있어요.`,
    ),
  ];
  return parts.filter(Boolean).join(" ");
}

export const PASS_EXPLAIN: Step = {
  kind: "explain",
  title: "넘기기의 정석",
  body: [
    "많이 해 본 사람들이 좋다고 정리한 수를 **정석**이라고 해요. 카드를 넘길 때의 정석은 네 가지예요.",
    "첫째, 스페이드 Q보다 낮은 스페이드가 3장 이하면 스페이드 Q를 넘겨요. 4장 이상이면 쥐고 지킬 수도 있어서, 그때는 넘길지 정석이 정해 주지 않아요.",
    "둘째, 스페이드 Q를 쥐었으면 스페이드 A·K도 넘겨요. 스페이드 Q가 없을 때는 낮은 스페이드가 적으면 넘기라고 하지만, 몇 장부터 적은지는 정해 두지 않았어요.",
    "셋째, 높은 카드, 특히 높은 하트를 넘기고 낮은 카드는 남겨요. 낮은 하트는 나중에 하트 턴을 피할 때 꼭 필요해요.",
    "넷째, 짧은 무늬의 높은 카드를 넘겨 그 무늬를 비우면, 그 무늬가 나올 때 점수 카드를 버릴 수 있어요.",
    "이어지는 미션은 이 사이트 컴퓨터 가운데 가장 센 **고수 컴퓨터**도 정석과 같은 3장을 넘긴 패예요.",
  ],
};

function passMission(p: PassPick, index: number): Step {
  const scene = passScene(p);
  const book = bookPass(scene);
  const wrong =
    Object.values(PASS_WRONG)
      .find((w) => w.concept === cellConcept(p.cell))
      ?.solve(scene) ?? [];
  return {
    kind: "mission",
    title: `정석대로 넘기기 ${index + 1}`,
    objective: `이번 판은 ${DIRECTION_WORD[p.direction]} 사람에게 넘기는 차례예요. **정석대로 3장을 넘기세요.**`,
    hint: "스페이드 Q·A·K가 있는지, 스페이드 Q보다 낮은 스페이드가 몇 장인지, 높은 카드가 무엇인지 차례로 보세요.",
    scenario: {
      phase: "passing",
      direction: p.direction,
      fill: true,
      hands: [[...p.hand], [], [], []],
    },
    check: ({ view }) => {
      if (view.myPass === null) return null;
      return isBookPass(scene, view.myPass) ? "success" : "fail";
    },
    success: `정석대로 ${obj(names(book))} 넘겼어요. ${passReason(p.cell, scene)} 고수 컴퓨터도 같은 ${obj(names(p.passed as Card[]))} 넘겼어요.`,
    fail: "정석과 다른 3장이에요. 스페이드 Q보다 낮은 스페이드를 세고, 높은 카드를 넘기고 낮은 카드는 남겨 보세요.",
    solution: [{ type: "pass", cards: book }],
    mistake: [{ type: "pass", cards: wrong }],
  };
}

export const PASS_MISSIONS: Step[] = PASS_PICKS.map(passMission);
