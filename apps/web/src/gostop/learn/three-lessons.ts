/*
 * 고스톱 배우기 고급 판단 「셋이 하는 고스톱」(docs/60-curriculum-gostop.md 4절 ⑦, G14).
 * - 설명 쪽 → 컴퓨터와 실전(셋이서 한 판) 미션. 커리큘럼 정의대로 규칙 부분은 엔진 계산, 판단은 설명으로 둔다(정답을 정하는
 *   문제는 두지 않는다. 3인 판단은 컴퓨터도 더 다듬을 여지가 있다, docs/28 3절).
 * - 글 속 숫자는 근거 항목(`ThreeFact`)이 채우고, 시험(three-lessons.test.ts)이 엔진으로 다시 센다.
 * - 미션 장면은 고정 씨앗으로 셋이서 처음 나눈 판이다(`threeDeal`). 배우기 판 규칙의 인원은 장면의 손패 수로 정한다.
 */
import {
  createGostopScenario,
  createMatch,
  dealSizes,
  GOSTOP3_RULES,
  goThreshold,
  MATGO_RULES,
  settlementFor,
} from "@game/gostop-engine";
import { HWATU_DECK } from "@game/hwatu";

import type { Explain } from "@/hwatu/learn/card-lessons";
import { copula, obj, ro } from "@/lib/josa";

import { DEFAULT_GUKJIN } from "../settings";
import type { GostopLesson } from "../tutorial";
import { EAT, PLACES } from "./rule-texts";

/* ───────────────────────── 엔진으로 세는 값 ───────────────────────── */

const RULES3 = { ...GOSTOP3_RULES, gukjin: DEFAULT_GUKJIN };
const RULES2 = { ...MATGO_RULES, gukjin: DEFAULT_GUKJIN };

/** 셋이서 처음 나눌 때 더미 장수 */
export const deckAt3 = () => {
  const { hand, floor } = dealSizes(RULES3);
  return HWATU_DECK.length - hand * RULES3.players - floor;
};

/**
 * 독박 예시: 0번 자리가 광 셋(3점, 비광 없이)으로 이기고, 진 1번이 고를 한 번 불렀으며 2번은 부르지 않았다.
 * 고를 부른 1번은 그때 기준 점수에 닿아 있었으니 홍단(3점)을 먹었다. 박은 고박 하나뿐이게 두 사람 모두 광을 하나씩
 * 먹었고(광박 없음), 이긴 사람은 피 점수가 없다(피박 없음)
 */
export const DOKBAK_CAPTURED = [
  ["01g", "03g", "08g"],
  ["11g", "01r", "02r", "03r", "04p", "04q", "05p"],
  ["12g", "06p", "06q", "07p", "07q", "09p"],
];
export function dokbakExample() {
  const s = createGostopScenario({
    rules: RULES3,
    hands: [[], [], []],
    floor: [],
    deck: [],
    captured: DOKBAK_CAPTURED,
    goCount: [0, 1, 0],
  });
  const r = settlementFor({ ...s, lastGoSeat: 1, goOrder: [0, 1, 0] }, 0);
  return {
    points: r.points,
    payer: r.payer,
    paid: -(r.deltas[1] ?? 0),
    other: 0 - (r.deltas[2] ?? 0),
    baks: r.baks,
  };
}

/** 독박 예시에서 고를 부르지 않은 사람의 몫: 아무도 고를 부르지 않은 같은 판의 셋이서 정산으로 그 사람이 낼 점수 */
export function dokbakOther() {
  const s = createGostopScenario({
    rules: RULES3,
    hands: [[], [], []],
    floor: [],
    deck: [],
    captured: DOKBAK_CAPTURED,
  });
  return 0 - (settlementFor(s, 0).deltas[2] ?? 0);
}

/** 독박이 없었다면 진 두 사람이 냈을 점수: 고를 부른 사람은 고박으로 곱절, 다른 사람은 이긴 사람 점수 그대로 */
export function dokbakSplit() {
  const s = createGostopScenario({
    rules: RULES2,
    hands: [[], []],
    floor: [],
    deck: [],
    captured: [DOKBAK_CAPTURED[0] ?? [], DOKBAK_CAPTURED[1] ?? []],
    goCount: [0, 1],
  });
  return -(settlementFor(s, 0).deltas[1] ?? 0);
}

/* ───────────────────────── 근거 항목 ───────────────────────── */

/**
 * - hand·floor·deck: 셋이서 처음 나누는 장수(엔진 `dealSizes`) · matgoHand·matgoFloor: 맞고
 * - threshold·matgoThreshold: 고·스톱을 묻는 점수 · points: 독박 예시의 이긴 사람 점수
 * - paid: 독박 예시에서 혼자 내는 점수 · goLoser: 고박으로 곱절 낸 몫 · other: 고를 부르지 않은 사람 몫
 * - midOpp: 컴퓨터 중수가 셋이서 고를 부르는 상대 점수 상한
 */
export type ThreeFact = {
  kind:
    | "hand"
    | "floor"
    | "deck"
    | "matgoHand"
    | "matgoFloor"
    | "threshold"
    | "matgoThreshold"
    | "points"
    | "paid"
    | "goLoser"
    | "other"
    | "midOpp";
  shown: string;
};

export const toldThree = (f: ThreeFact) => `**${f.shown}**`;

/** 컴퓨터 중수(`sensibleGo`)가 셋이서 고를 부르는 가장 높은 상대 점수 */
export const MID_OPP_LIMIT = 1;

export function threeFact(kind: ThreeFact["kind"]): ThreeFact {
  const ex = dokbakExample();
  const at = (n: number, unit: string) => ({ kind, shown: `${n}${unit}` });
  switch (kind) {
    case "hand":
      return at(dealSizes(RULES3).hand, "장");
    case "floor":
      return at(dealSizes(RULES3).floor, "장");
    case "deck":
      return at(deckAt3(), "장");
    case "matgoHand":
      return at(dealSizes(MATGO_RULES).hand, "장");
    case "matgoFloor":
      return at(dealSizes(MATGO_RULES).floor, "장");
    case "threshold":
      return at(goThreshold(RULES3), "점");
    case "matgoThreshold":
      return at(goThreshold(MATGO_RULES), "점");
    case "points":
      return at(ex.points, "점");
    case "paid":
      return at(ex.paid, "점");
    case "goLoser":
      return at(dokbakSplit(), "점");
    case "other":
      return at(dokbakOther(), "점");
    case "midOpp":
      return at(MID_OPP_LIMIT, "점");
  }
}

/* ───────────────────────── 단원 ───────────────────────── */

type Say = (f: ThreeFact) => string;

/** 단계마다 그 글에 넣은 근거 항목 */
export const THREE_STEP_FACTS = new Map<object, ThreeFact[]>();

function collect(make: (say: Say) => Explain): Explain {
  const facts: ThreeFact[] = [];
  const made = make((f) => {
    facts.push(f);
    return toldThree(f);
  });
  THREE_STEP_FACTS.set(made, facts);
  return made;
}

const f = (say: Say, kind: ThreeFact["kind"]) => say(threeFact(kind));

const dealPage = () =>
  collect((say) => ({
    kind: "explain",
    title: "셋이서 달라지는 것",
    body: [
      "셋이 하는 고스톱은 둘이 할 때와 몇 가지가 달라요. 먼저 판에서 쓰는 말이에요.",
      PLACES,
      EAT,
      `셋이 하면 손패를 ${f(say, "hand")}씩 받고 바닥에 ${obj(f(say, "floor"))} 깔아요. 더미는 ${copula(f(say, "deck"))}. 맞고는 손패 ${f(say, "matgoHand")}·바닥 ${copula(f(say, "matgoFloor"))}. 차례는 셋이 돌아가며 이어져요.`,
      `손패가 적어 판이 짧으니 먹은 패로 센 점수가 ${f(say, "threshold")}만 되면 더 칠지 멈출지 골라요. 이 점수를 **기준 점수**라고 해요. 맞고는 ${copula(f(say, "matgoThreshold"))}. 더 치는 것을 **고**, 멈추고 이기는 것을 **스톱**이라고 해요. 고를 부르면 점수가 더 붙는 셈은 맞고와 같아요. 스톱하면 진 두 사람이 저마다 이긴 사람의 점수만큼 이긴 사람에게 내요. 모두의 손패가 다 떨어질 때까지 아무도 스톱하지 못하면 그 판은 **나가리**라 아무도 이기지 않아요. 고를 부른 뒤 점수를 더 내지 못한 채 손패가 떨어져도 나가리예요.`,
    ],
  }));

const dokbakPage = () =>
  collect((say) => {
    const ex = dokbakExample();
    if (ex.payer !== 1)
      throw new Error("독박 예시의 낸 사람이 고를 부른 사람이 아니다");
    return {
      kind: "explain",
      title: "독박",
      body: [
        "**박**은 진 사람이 낼 점수가 두 배가 되는 경우예요. 박을 당하는 것을 박을 쓴다고 해요. 고를 부르고 진 사람은 **고박**을 써서 두 배로 내요.",
        "셋이 하면 고박이 더 무거워요. 진 사람이 둘인데, 고를 부른 사람이 지면 다른 진 사람 몫까지 혼자 내요. 이것을 **독박**이라고 해요. 진 두 사람이 모두 고를 불렀으면 둘 가운데 나중에 고를 부른 사람이 혼자 내요. 다른 진 사람에게 박이 걸려 그 몫이 커져도, 그 커진 몫까지 독박을 쓴 사람이 내요.",
        `예를 들어 내가 ${ro(f(say, "points"))} 스톱해 이겼고, 진 두 사람 가운데 한 사람만 고를 불렀다고 해요. 고를 부른 사람이 낼 점수는 고박이라 ${f(say, "goLoser")}, 다른 사람이 낼 점수는 ${copula(f(say, "other"))}. 독박이라 고를 부른 사람이 둘을 더한 ${obj(f(say, "paid"))} 혼자 내고, 다른 사람은 내지 않아요.`,
      ],
    };
  });

const judgePage = () =>
  collect((say) => ({
    kind: "explain",
    title: "두 상대를 함께 보기",
    body: [
      "셋이 하면 상대가 둘이에요. 내가 고를 부른 뒤 두 사람 가운데 누구라도 점수를 내 스톱하면 나는 독박을 써요. 그래서 고를 부를지 정할 때는 두 상대의 점수를 모두 봐야 해요.",
      `이 사이트 컴퓨터는 실력에 따라 「입문」·「중수」·「고수」 세 단계예요. 보통 실력인 「중수」는 셋이 할 때 두 상대 가운데 높은 점수가 ${f(say, "midOpp")} 이하일 때만 고를 불러요. 컴퓨터가 그렇게 둔다는 것이고, 꼭 따라야 하는 기준은 아니에요.`,
    ],
  }));

/** 미션 장면을 만드는 씨앗(셋이서 처음 나눈 판, 시험이 총통이 없는지 본다) */
export const THREE_SEED = 7;

/** 미션 장면: 고정 씨앗으로 셋이서 처음 나눈 손패·바닥·더미 */
export function threeDeal() {
  const s = createMatch({ ...RULES3, rounds: 1 }, THREE_SEED).state;
  return {
    hands: s.hands.map((h) => [...h]),
    floor: [...s.floor],
    deck: [...s.deck],
  };
}

/** 「셋이 하는 고스톱」 단원(처음 쓸 때 한 번 만든다) */
let made: GostopLesson | null = null;
export function threeLesson(): GostopLesson {
  made ??= {
    id: "judge-three",
    title: "셋이 하는 고스톱",
    summary: "셋이서 달라지는 규칙과 독박을 알고 두 상대를 함께 본다",
    steps: [
      dealPage(),
      dokbakPage(),
      judgePage(),
      {
        kind: "mission",
        title: "셋이서 한 판",
        objective: "입문 컴퓨터 둘과 셋이서 **한 판을 끝까지** 해 보세요.",
        hint: "두 상대의 점수를 함께 보며 고·스톱을 골라 보세요.",
        scenario: threeDeal(),
        check: ({ events }) =>
          events.some((e) => e.type === "roundEnded") ? "success" : null,
        success:
          "셋이서 한 판을 끝냈어요! 독박을 조심하며 나홀로 고스톱에서 셋이서 쳐 보세요.",
        fail: "",
      },
    ],
  };
  return made;
}
