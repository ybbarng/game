/*
 * 하트 초급 1 「무엇을 넘길까」를 규칙 배우기의 `pass` 단원 안에 넣는 설명·미션. 새 단원을 만들지 않고 그 개념을 다루는 단원 안에
 * 넣는다(docs/60-curriculum-hearts.md 초급 1).
 *
 * 채점은 정석 술어(pass-book.ts)로 한다. 장면은 bench 기록(pass-bench.json)에서 가져오고, 고수 컴퓨터가 씨앗 21개로 21번 모두
 * 정석과 같은 3장을 넘긴 장면만 쓴다. 고수의 다수 의견이 정석과 다른 칸(♠Q만)은 문제로 내지 않고 설명에 그 비율을 적는다.
 */
import type { Card } from "@game/mighty-engine";

import { cardLabel } from "@/game/terms";
import { obj } from "@/lib/josa";

// 화면 시험(Playwright, Node ESM)도 이 파일을 불러 써서 JSON 불러오기 표시를 단다
import RECORD from "./pass-bench.json" with { type: "json" };
import {
  BOOK,
  bookPass,
  highFirst,
  isBookPass,
  PASS_WRONG,
  type PassScene,
  spadesBelowQueen,
  tiers,
} from "./pass-book";
import type { PassPick, PassSurvey } from "./pass-select-suite";
import type { HeartsLesson } from "./tutorial";

type Step = HeartsLesson["steps"][number];

export const PASS_PICKS = RECORD.picks as PassPick[];
export const PASS_SURVEY = RECORD.survey as Record<string, PassSurvey>;
/** 장면마다 고수에게 넘기게 한 횟수 */
export const BOT_RUNS = 21;

const DIRECTION_WORD: Record<PassScene["direction"], string> = {
  left: "왼쪽",
  right: "오른쪽",
  across: "맞은편",
};

export const names = (cards: readonly Card[]) =>
  [...cards].sort(highFirst).map(cardLabel).join("·");

export const passScene = (p: PassPick): PassScene => ({
  hand: [...p.hand],
  direction: p.direction,
});

/** 정석 답이 어떻게 채워졌는지(정석 줄 차례), 그리고 숫자만 보았을 때의 3장 */
export function passReason(scene: PassScene): string {
  const [first = [], hearts = [], others = []] = tiers(scene.hand, BOOK);
  const book = bookPass(scene);
  const ak = first.filter((c) => c !== "SQ");
  const usedHearts = hearts.filter((c) => book.includes(c));
  const usedOthers = others.filter((c) => book.includes(c));
  const top = [...scene.hand].sort(highFirst).slice(0, 3);
  return [
    first.includes("SQ")
      ? `스페이드 Q보다 낮은 스페이드가 ${spadesBelowQueen(scene.hand).length}장뿐이라 스페이드 Q를 넘겨요.`
      : "",
    ak.length > 0
      ? `스페이드 Q를 가지고 있으니 ${obj(names(ak))} 함께 넘겨요.`
      : "",
    usedHearts.length > 0
      ? `${first.length > 0 ? "남은 자리는 " : ""}높은 하트 ${obj(names(usedHearts))} 넘겨요.`
      : "",
    usedOthers.length > 0
      ? `그다음 높은 카드 ${obj(names(usedOthers))} 넘겨요.`
      : "",
    `숫자만 보면 ${obj(names(top))} 넘기게 돼요.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** 칸에서 고수가 정석과 같은 3장을 넘긴 횟수와 모두 넘긴 횟수 */
const surveyOf = (cell: string) => {
  const s = PASS_SURVEY[cell];
  return { agree: s?.agree ?? 0, runs: s?.runs ?? 0 };
};
export const SURVEY_SPADE_AK = surveyOf("spadeAK");
export const SURVEY_HEARTS = surveyOf("hearts");
export const SURVEY_QUEEN = surveyOf("queen");

export const PASS_EXPLAIN: Step = {
  kind: "explain",
  title: "넘길 3장을 고르는 순서",
  body: [
    "넘길 만한 카드가 3장보다 많으면 이 순서로 채워요. 첫째는 스페이드 Q(그보다 낮은 스페이드가 3장 이하일 때)와, 스페이드 Q를 가지고 있을 때의 스페이드 K·A예요. 둘째는 높은 하트, 셋째는 다른 무늬의 높은 카드예요. 숫자만 보고 가장 높은 3장을 넘기면 이 순서와 달라질 수 있어요.",
    "10·J처럼 높은 카드인지 정해지지 않은 카드가 섞이거나, 한 단계의 카드가 남은 자리보다 많으면 정석만으로 3장이 하나로 정해지지 않아요. 그때는 그 단계에서 더 높은 카드인지, 그 카드를 넘기면 장수가 3장 이하인 무늬를 비울 수 있는지를 보고 골라요.",
    `이 사이트 컴퓨터 가운데 가장 센 **고수 컴퓨터**는 남의 패를 매번 조금씩 다르게 짐작해, 같은 패에서도 다르게 넘길 때가 많아요. 정석이 3장을 하나로 정하는 패를 종류마다 ${SURVEY_SPADE_AK.runs / BOT_RUNS}개씩, 한 패에 ${BOT_RUNS}번씩 넘기게 해 봤어요. 스페이드 Q와 K·A가 답을 가르는 패에서는 ${SURVEY_SPADE_AK.runs}번 가운데 ${SURVEY_SPADE_AK.agree}번, 높은 하트가 답을 가르는 패에서는 ${SURVEY_HEARTS.runs}번 가운데 ${SURVEY_HEARTS.agree}번 정석과 같았고, 나머지는 여러 가지 다른 3장으로 갈렸어요. 스페이드 Q만 답을 가르는 패에서는 ${SURVEY_QUEEN.runs}번 가운데 ${SURVEY_QUEEN.agree}번만 정석과 같아, 그런 패는 문제로 내지 않아요.`,
    `이어지는 미션은 고수 컴퓨터에게 ${BOT_RUNS}번 넘기게 해서 ${BOT_RUNS}번 모두 정석과 같은 3장을 넘긴 패예요.`,
  ],
};

function passMission(p: PassPick, index: number): Step {
  const scene = passScene(p);
  const book = bookPass(scene);
  const wrong =
    Object.values(PASS_WRONG)
      .find((w) => w.concept === p.cell)
      ?.solve(scene) ?? [];
  return {
    kind: "mission",
    title: `정석대로 넘기기 ${index + 1}`,
    objective: `이번 판은 ${DIRECTION_WORD[p.direction]} 사람에게 넘기는 차례예요. **정석대로 3장을 넘기세요.**`,
    hint: "스페이드 Q가 있으면 그보다 낮은 스페이드가 몇 장인지 세고, 그다음 스페이드 K·A, 높은 하트, 다른 높은 카드 순서로 보세요.",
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
    success: `정석대로 ${obj(names(book))} 넘겼어요. ${passReason(scene)} 고수 컴퓨터도 이 패를 ${BOT_RUNS}번 넘겨 ${BOT_RUNS}번 모두 같은 3장을 넘겼어요. 정석은 요령이라 늘 가장 좋다는 증명은 아니에요.`,
    fail: "정석과 다른 3장이에요. 스페이드 Q, 스페이드 Q를 가지고 있을 때의 스페이드 K·A, 높은 하트, 다른 높은 카드 순서로 채워 보세요.",
    solution: [{ type: "pass", cards: book }],
    mistake: [{ type: "pass", cards: wrong }],
  };
}

export const PASS_MISSIONS: Step[] = PASS_PICKS.map(passMission);
