// 「3×3 십자와 F2L」 강의의 F2L 갈래 강 넷(docs/47 16-87, docs/60 4절). 「F2L 짝」 강(lessons-cfop.ts `f2lPair`)이 기본 넣기
// 넷과 41가지의 다섯 갈래를 보인 뒤, 남은 37가지를 갈래마다 한 강씩 가르친다: 흰색이 옆인 코너 블럭 → 자리에 박힌 블럭 하나 →
// 흰색이 위인 코너 블럭 → 자리에 박힌 두 블럭. 앞 강의 모양을 뒤 강이 이어 쓰는 차례다(흰색이 위인 코너 블럭 옆에 붙은 엣지
// 블럭 넷 가운데 옆면에서 맞닿은 스티커 색이 같은 둘은 코너 블럭을 자리에 넣어 「자리에 박힌 블럭 하나」 모양으로, 둘 다 박힌
// 다섯은 함께 꺼내 앞 갈래 모양으로).
//
// 강 하나의 쪽: 첫머리(그 갈래 경우 표와 짝 모양 문제) → 시연 경우마다 시연(덩어리)과, 좌우를 뒤바꾼 짝이 있으면 그 해 보기 →
// 갈래 섞기 해 보기. 강 끝은 그 갈래 연습과 다 익혔는지 확인(`drillGroup`). 자료·풀이는 f2l-teach.ts, 시험은 f2l-teach.test.ts.
import {
  captionOfCase,
  demoOrder,
  F2L_TEACH_GROUPS,
  type F2lGroupKey,
  f2lCaption,
  f2lGroupOf,
  f2lShape,
  f2lSolution,
  f2lStart,
  f2lTeach,
  GREEN,
  mirrorAlg,
  mirrorNeighbor,
  mirrorPartner,
  SELF_MIRRORED,
  sideStickersMatch,
} from "./f2l-teach";
import type { Lesson, LessonStep, QuizSpec, SheetName } from "./types";

const MASK = "f2l" as const;
const GOAL = "f2l-pair:FR" as const;

export const PAIR_CHOICES = [
  "붙었어요(진짜 짝)",
  "나란하지만 자리에 들어갈 모양이 아니에요(가짜 짝)",
  "떨어져 있어요",
];

const KIND_ANSWER = { pair: 0, fake: 1, apart: 2 } as const;

/** 짝 모양 문제: 답은 엔진이 센 짝 모양(f2lShape) */
function pairQuiz(id: string, why: string): QuizSpec {
  return {
    question: "코너 블럭과 엣지 블럭은 짝으로 붙었나요?",
    choices: PAIR_CHOICES,
    answer: KIND_ANSWER[f2lShape(f2lStart(f2lTeach(id))).kind],
    why,
  };
}

/** 두 블럭이 다 위 층이면 짝 모양 한 문장(엔진이 센 것) */
const KIND_WORDS = {
  pair: "코너 블럭과 엣지 블럭이 붙은 짝이에요.",
  fake: "코너 블럭과 엣지 블럭이 가짜 짝으로 붙어 있어요.",
  apart: "코너 블럭과 엣지 블럭이 떨어져 있어요.",
} as const;

/**
 * 흰색이 위인 코너 블럭 옆에 붙은 엣지 블럭: 「가짜 짝」 하나로 부르지 않고, 풀이를 가르는 옆면 스티커로 말한다
 * (`sideStickersMatch`, 다르면 엣지 블럭을 숨기고 같으면 코너 블럭을 먼저 자리에)
 */
const WHITE_UP_SIDE = {
  same: "엣지 블럭이 코너 블럭 옆에 나란히 있고, 옆면에서 맞닿은 두 스티커 색이 같아요. 흰색이 위라 붙은 짝은 아니에요.",
  differ:
    "엣지 블럭이 코너 블럭 옆에 나란히 있지만, 옆면에서 맞닿은 두 스티커 색이 달라요.",
} as const;

/** 시연 쪽 모양 문장(두 블럭이 다 위 층일 때만) */
export function demoShapeWords(id: string): string {
  const s = f2lStart(f2lTeach(id));
  const sh = f2lShape(s);
  if (!sh.corner.startsWith("U") || !sh.edge.startsWith("U")) return "";
  if (sh.white === "U" && sh.kind !== "apart")
    return WHITE_UP_SIDE[sideStickersMatch(s) ? "same" : "differ"];
  return KIND_WORDS[sh.kind];
}

/** 시연 쪽: 모양 한 줄 + 덩어리 */
function demoStep(id: string): LessonStep {
  const c = f2lTeach(id);
  const words = demoShapeWords(id);
  return {
    kind: "demo",
    body: `「${f2lCaption(f2lStart(c))}」 모양이에요.${words ? ` ${words}` : ""}`,
    setup: { alg: c.setup },
    alg: f2lSolution(c),
    chunks: c.chunks.map(({ moves, says }) => ({ moves, says })),
    mask: MASK,
  };
}

/** 거울에 비춘 수 바꾸기(전부): R ↔ F', R' ↔ F, U ↔ U', U2는 그대로. 강마다 첫 해 보기에만 다 적는다 */
const MIRROR_WORDS =
  "수는 R과 F', R'와 F, U와 U'를 서로 맞바꾸고 U2는 그대로 쳐요. 넣을 자리는 그대로 앞-오른쪽이에요.";

/** 앞과 오른쪽을 맞바꾼 짝 해 보기 */
function mirrorTry(id: string, first: boolean): LessonStep {
  const c = f2lTeach(id);
  return {
    kind: "try",
    body: first
      ? `「${f2lCaption(f2lStart(c))}」 모양이에요. 앞 시연의 앞과 오른쪽을 맞바꾼 모양이라 수도 맞바꿔요. ${MIRROR_WORDS}`
      : `「${f2lCaption(f2lStart(c))}」 모양이에요. 앞 시연의 앞과 오른쪽을 맞바꾼 모양이에요. 맞바꾼 수로 풀어 보세요.`,
    setup: { alg: c.setup },
    alg: f2lSolution(c),
    goal: GOAL,
    mask: MASK,
  };
}

/** 같은 모양을 뒤바꾼 손놀림으로(뒤바꾼 모양이 자기 자신인 경우) */
function selfMirrorTry(id: string): LessonStep {
  const c = f2lTeach(id);
  return {
    kind: "try",
    body: `같은 모양이에요. 이 모양은 앞과 오른쪽을 맞바꿔도 같은 모양이라, 시연의 수를 맞바꾼 수로도 풀려요. ${MIRROR_WORDS}`,
    setup: { alg: c.setup },
    alg: mirrorAlg(f2lSolution(c)),
    goal: GOAL,
    mask: MASK,
  };
}

/**
 * 짝이 없는 시연 뒤 같은 경우 해 보기. 맞바꾼 수가 이웃 시연 경우를 윗면을 먼저 돌려야 푸는 것(자리에 박힌 코너 블럭
 * 흰색 앞·오른쪽 둘, `mirrorNeighbor`, f2l-teach.test.ts가 본다)
 */
function sameTry(id: string): LessonStep {
  const c = f2lTeach(id);
  const n = mirrorNeighbor(id);
  if (!n) throw new Error(`맞바꾼 이웃 시연이 없다: ${id}`);
  const order = demoOrder(f2lGroupOf(id).key);
  const where =
    order.indexOf(n.id) > order.indexOf(id) ? "다음 시연에서" : "앞 시연에서";
  const turn = n.auf === "U2" ? "반 바퀴" : "한 번";
  return {
    kind: "try",
    body: `같은 모양을 직접 풀어 봐요. 이 모양의 앞과 오른쪽을 맞바꾸면 「${captionOfCase(n.id)}」 모양에서 위 층만 ${turn} 돌아간 모양이 돼요. 그래서 그 모양은 맞바꾼 수 대신, 윗면을 먼저 돌리지 않고 바로 치는 수로 ${where} 따로 배워요. 시연처럼 모양을 만든 뒤 넣어 보세요.`,
    setup: { alg: c.setup },
    alg: f2lSolution(c),
    goal: GOAL,
    mask: MASK,
  };
}

/** 시연 경우마다 시연 + 해 보기 */
function caseSteps(group: F2lGroupKey): LessonStep[] {
  let first = true;
  return demoOrder(group).flatMap((id) => {
    const partner = mirrorPartner(id);
    const self = (SELF_MIRRORED as readonly string[]).includes(id);
    const tryStep = partner
      ? mirrorTry(partner, first)
      : self
        ? selfMirrorTry(id)
        : sameTry(id);
    if (partner) first = false;
    return [demoStep(id), tryStep];
  });
}

const groupOf = (key: F2lGroupKey) =>
  F2L_TEACH_GROUPS.find(
    (g) => g.key === key,
  ) as (typeof F2L_TEACH_GROUPS)[number];

/** 갈래 섞기 해 보기 */
function groupTry(key: F2lGroupKey, body: string): LessonStep {
  return {
    kind: "try",
    body,
    cases: { set: "f2l", ids: groupOf(key).ids },
    goal: GOAL,
    mask: MASK,
  };
}

const sheetOf = (key: F2lGroupKey) => `beginner-${key}` as SheetName;

// ── 흰색이 옆인 코너 블럭(12) ──────────────────────────────

const side: Lesson = {
  id: "333-f2l-side",
  size: 3,
  title: "흰색이 옆인 코너 블럭",
  summary:
    "코너 블럭이 넣을 자리 위에서 흰색이 옆을 보는 열두 모양이에요. 숨기기로 짝을 만들어 넣어요.",
  before: ["cfop-f2l-pair"],
  drill: "f2l",
  drillGroup: "f2l-side",
  steps: [
    {
      kind: "quiz",
      body: "기본 넣기 넷을 익혔어요. 이제 코너 블럭이 넣을 자리 바로 위(앞-오른쪽 위)에서 흰색이 앞이나 오른쪽을 보는데, 엣지 블럭이 위 층 엉뚱한 곳에 있는 열두 모양을 풀어요. 표가 열둘을 모두 보여요. 모두 두 걸음이에요. 먼저 윗면 돌리기와 자리 올렸다 내리기 한 번으로 붙은 짝이나 붙이며 넣기 모양을 만들고, 그다음 기본 넣기로 넣어요. 모양을 만들 때는 한 블럭을 옆 자리(뒤-오른쪽이나 앞-왼쪽)에 잠깐 내려 두고, 그사이 윗면을 돌려 다른 블럭만 옮겨요. 이렇게 잠깐 내려 두는 것을 「숨기기」라고 불러요. 숨긴 블럭은 돌린 면(R이나 F')을 되돌리면 위 층으로 돌아와요. 표의 넣는 수에 U2가 보이면, 짝을 옮기는 U와 넣기의 첫 U를 합쳐 적은 거예요.",
      setup: { alg: f2lTeach("f2l-5").setup },
      mask: MASK,
      sheet: sheetOf("f2l-side"),
      quiz: pairQuiz(
        "f2l-5",
        "엣지 블럭이 위-뒤에 있어 코너 블럭과 떨어져 있어요. 다음 시연에서 숨기기로 붙여요.",
      ),
    },
    ...caseSteps("f2l-side"),
    groupTry(
      "f2l-side",
      "열두 모양 가운데 하나가 나와요. 코너 블럭을 넣을 자리 위로 옮겨 흰색이 어디를 보는지, 엣지 블럭이 어디에 있는지 보고 표의 모양을 찾아 풀어 보세요.",
    ),
  ],
};

// ── 자리에 박힌 블럭 하나(12) ──────────────────────────────

const slotOne: Lesson = {
  id: "333-f2l-slot-one",
  size: 3,
  title: "자리에 박힌 블럭 하나",
  summary:
    "코너 블럭이나 엣지 블럭 하나가 넣을 자리에 들어가 있는 열두 모양이에요. 꺼내면서 짝을 만들어 넣어요.",
  before: ["333-f2l-side"],
  drill: "f2l",
  drillGroup: "f2l-slot-one",
  steps: [
    {
      kind: "quiz",
      body: "흰색이 옆을 보는 코너 블럭은 엣지 블럭이 위 층 어디에 있든 풀 수 있게 됐어요. 이번에는 코너 블럭이나 엣지 블럭 하나가 넣을 자리에 이미 들어가 있는(박힌) 열두 모양이에요. 코너 블럭이 흰색을 아래로 하고 제대로 들어가 있어도, 짝인 엣지 블럭이 자리에 없으면 코너 블럭을 꺼내 짝을 지어 다시 넣어요. 박힌 블럭은 자리 올렸다 내리기로 꺼내요. 꺼내는 동안 윗면을 돌려 두 블럭이 붙은 짝이나 붙이며 넣기 모양이 되게 하면, 그다음은 기본 넣기예요. 엣지 블럭이 박힌 모양에는 흰색이 위인 코너 블럭도 둘 있어요. 흰색이 위인 코너 블럭은 다음 강에서 자세히 보고, 여기서는 엣지 블럭을 꺼내며 함께 풀어요.",
      setup: { alg: f2lTeach("f2l-25").setup },
      mask: MASK,
      sheet: sheetOf("f2l-slot-one"),
      quiz: {
        question: "넣을 자리에 들어가 있는 블럭은 무엇일까요?",
        choices: ["코너 블럭", "엣지 블럭"],
        answer: f2lShape(f2lStart(f2lTeach("f2l-25"))).corner === "DFR" ? 0 : 1,
        why: "흰 코너 블럭이 흰색을 아래로 하고 넣을 자리에 들어가 있어요. 엣지 블럭은 위 층에 있어요.",
      },
    },
    ...caseSteps("f2l-slot-one"),
    groupTry(
      "f2l-slot-one",
      "열두 모양 가운데 하나가 나와요. 넣을 자리에 박힌 블럭이 무엇인지 보고, 위 층 블럭은 U로 표의 자리에 맞춘 뒤 꺼내며 짝을 만들어 보세요.",
    ),
  ],
};

// ── 흰색이 위인 코너 블럭(8) ──────────────────────────────

const up: Lesson = {
  id: "333-f2l-up",
  size: 3,
  title: "흰색이 위인 코너 블럭",
  summary:
    "코너 블럭이 넣을 자리 위에서 흰색이 위를 보는 여덟 모양이에요. 흰색을 옆으로 돌리며 짝을 만들어요.",
  before: ["333-f2l-slot-one"],
  drill: "f2l",
  drillGroup: "f2l-up",
  steps: [
    {
      kind: "quiz",
      body: `코너 블럭의 흰색이 옆을 보는 모양과 자리에 박힌 모양을 모두 풀었어요. 남은 위 층 모양은 코너 블럭이 넣을 자리 바로 위에서 흰색이 위를 보는 여덟이에요. 흰색이 위면 엣지 블럭과 바로 짝을 지을 수 없어요. 자리 올렸다 내리기로 엣지 블럭을 숨긴 사이 윗면을 돌려 코너 블럭을 옮겨요. 코너 블럭은 R이나 R'(앞과 오른쪽을 맞바꾼 모양은 F'나 F)에 실려 위 층 다른 구석으로 갈 때 방향이 돌아 흰색이 옆을 봐요. 그렇게 붙은 짝이나 붙이며 넣기 모양을 만들어요. 엣지 블럭이 코너 블럭 옆에 나란히 있으면, 엣지 블럭이 위-오른쪽이면 오른쪽 면, 위-앞이면 앞면에서 맞닿은 두 스티커를 봐요. 흰색이 위라 색이 같아도 붙은 짝은 아니에요. 색이 다르면 다른 모양처럼 엣지 블럭을 숨겨 풀어요. 색이 같으면(표의 마지막 두 모양) 코너 블럭을 먼저 자리에 넣어요. 그러면 「자리에 박힌 블럭 하나」 강에서 배운 모양이 되어 그 풀이로 바로 이어져요.`,
      setup: { alg: f2lTeach("f2l-17").setup },
      mask: MASK,
      sheet: sheetOf("f2l-up"),
      quiz: {
        question: "코너 블럭의 흰색은 어디를 볼까요?",
        choices: ["위", "앞", "오른쪽"],
        answer: ["U", "F", "R"].indexOf(
          f2lShape(f2lStart(f2lTeach("f2l-17"))).white,
        ),
        why: "흰 스티커가 위를 봐요. 이대로는 엣지 블럭과 짝을 지을 수 없어요.",
      },
    },
    ...caseSteps("f2l-up"),
    groupTry(
      "f2l-up",
      "여덟 모양 가운데 하나가 나와요. U로 코너 블럭을 넣을 자리 바로 위로 옮긴 뒤, 엣지 블럭이 어디에 있는지 보고 표의 모양을 찾아 풀어 보세요.",
    ),
  ],
};

// ── 자리에 박힌 두 블럭(5) ──────────────────────────────

const slotBoth: Lesson = {
  id: "333-f2l-slot-both",
  size: 3,
  title: "자리에 박힌 두 블럭",
  summary:
    "코너 블럭과 엣지 블럭이 둘 다 넣을 자리에 틀리게 들어간 다섯 모양이에요. 함께 꺼내면 앞에서 본 모양이 돼요.",
  before: ["333-f2l-up"],
  drill: "f2l",
  drillGroup: "f2l-slot-both",
  steps: [
    {
      kind: "quiz",
      body: "위 층 모양은 모두 풀 수 있게 됐어요. 마지막은 코너 블럭과 엣지 블럭이 둘 다 넣을 자리에 있는데 틀리게 들어간 다섯 모양이에요. 자리 올렸다 내리기로 둘을 함께 꺼내면 「흰색이 옆인 코너 블럭」이나 「흰색이 위인 코너 블럭」 강에서 본 모양 하나가 돼요. 그다음은 그 모양의 풀이 그대로예요. 새로 외울 것 없이 「꺼내기 + 아는 풀이」로 다섯 모두 풀려요.",
      setup: { alg: f2lTeach("f2l-37").setup },
      mask: MASK,
      sheet: sheetOf("f2l-slot-both"),
      quiz: {
        question: "두 블럭 가운데 틀린 것은 무엇일까요?",
        choices: [
          "코너 블럭만 돌아갔어요",
          "엣지 블럭만 뒤집혔어요",
          "둘 다 틀렸어요",
        ],
        answer: answerOfBoth("f2l-37"),
        why: "코너 블럭은 흰색이 아래를 보며 제대로 들어가 있고, 엣지 블럭만 뒤집혀 있어요.",
      },
    },
    ...caseSteps("f2l-slot-both"),
    groupTry(
      "f2l-slot-both",
      "다섯 모양 가운데 하나가 나와요. 둘을 함께 꺼내 어떤 모양이 되는지 보고 그 풀이대로 풀어 보세요.",
    ),
    {
      kind: "try",
      body: "십자와 자리 셋이 맞은 큐브에서 마지막 짝을 넣어요. 41가지 가운데 어느 모양이든 나올 수 있어요. 코너 블럭과 엣지 블럭이 어디에 있는지 보고 갈래를 찾은 뒤, 기본 모양을 만들어 넣어 보세요.",
      setup: { rule: "f2l-one-slot" },
      goal: "f2l",
      mask: MASK,
    },
  ],
};

/** 둘 다 박힌 모양에서 틀린 것: 코너 블럭만(0), 엣지 블럭만(1), 둘 다(2) */
function answerOfBoth(id: string): number {
  const sh = f2lShape(f2lStart(f2lTeach(id)));
  const cornerOk = sh.corner === "DFR" && sh.white === "D";
  const edgeOk = sh.edge === "FR" && sh.edgeShown === GREEN;
  if (!cornerOk && edgeOk) return 0;
  if (cornerOk && !edgeOk) return 1;
  return 2;
}

/** 「F2L 짝」 강 뒤에 잇는 갈래 강 넷(강 차례) */
export const F2L_GROUP_LESSONS: Lesson[] = [side, slotOne, up, slotBoth];

/** 갈래 강마다 첫머리 표 이름(시험) */
export const F2L_GROUP_SHEETS: Record<string, SheetName> = Object.fromEntries(
  F2L_GROUP_LESSONS.map((l) => [l.id, sheetOf(l.drillGroup as F2lGroupKey)]),
);
