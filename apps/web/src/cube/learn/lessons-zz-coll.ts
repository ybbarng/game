// ZZ(COLL·EPLL) 해법의 「COLL」 단계 강(docs/47 16-60, 고정 규칙 1절 「모든 경우」): 첫 강 「COLL로 넓히기」(COLL이 무엇인지,
// 코너 방향이 다 맞은 둘), 모양 강 일곱(CubeSkills 차례: 수네 → 안티수네 → 나비넥타이 → T → U → 파이 → H), 「COLL 42 한 번에
// 알아보기」. 단계 차례·카드 띠(EO라인 → 블록 → COLL → EPLL)는 그대로다.
//
// 모양 강 하나의 쪽(CFOP 전체 OLL·PLL 강과 같은 짜임, lessons-cfop-pll.ts): 첫머리(그 모양 열람 표 `ll-coll-<모양>`과 문제) →
// 경우마다 시연(알아보는 법·공식 짜임·덩어리)과 해 보기 → 가르기 쪽(같은 모양 여섯을 한 방향에서 가르는 글과 문제) → 묶음 섞기
// 해 보기(`llGroupSetup`). 강 끝은 그 모양 연습과 다 익혔는지 확인으로 잇는다(`drillGroup`).
// 공식·덩어리·알아보는 법은 `coll-picks.ts`의 고른 것을 그대로 쓴다. 덩어리를 부르는 이름은 짓지 않는다(사용자가 정하는 중).
//
// 시험 `zz-coll-lessons.test.ts`가 엔진으로 본다: 시연 상황에서 공식이 코너 블럭을 맞추는지, 알아보는 글이 그 모양에서 맞는지,
// 덩어리 글의 「아래 두 층이 흐트러져요·돌아와요」, 모양 강을 합치면 COLL 42가 한 번씩인지, 가르기 쪽이 정말 갈리는지.

import { copula, obj, ro } from "@/lib/josa";
import {
  COLL_PICKS,
  type CollKey,
  type CollPick,
  collShape,
  collSpotText,
} from "./coll-picks";
import { llGroup, llGroupSetup } from "./ll-groups";
import { invertAlg } from "./notation";
import type { AlgChunk, Lesson, LessonStep, SheetName } from "./types";
import { SIDE_STICKER_WORDS } from "./zz-words";

const MASK = "pll" as const;
const GOAL = "yellow-corners" as const;

export function collCase(id: string): CollPick {
  const c = COLL_PICKS.find((x) => x.id === id);
  if (!c) throw new Error(`COLL 경우 없음: ${id}`);
  return c;
}

/** 시연이 치는 공식: 공식 앞 윗면 돌리기와 고른 공식 */
export const collDemoAlg = (c: CollPick): string => `${c.pre} ${c.alg}`.trim();

/** 열람 표와 같은 모양(흰 면 아래, 모양대로 쥐어 알아보는 모양)을 만드는 공식 */
export const collHeldSetup = (c: CollPick): string =>
  `z2 ${invertAlg(collDemoAlg(c))}`;

/** 시연 덩어리: 공식 앞 윗면 돌리기가 있으면 첫 덩어리로, 그다음 고른 공식의 덩어리마다 글 */
export function collChunks(c: CollPick): AlgChunk[] {
  const moves = [...(c.pre ? [c.pre] : []), ...c.chunks.map((k) => k.moves)];
  if (moves.length !== c.says.length)
    throw new Error(`덩어리 글 수가 다름: ${c.id}`);
  return moves.map((m, i) => ({ moves: m, says: c.says[i] as string }));
}

/** 모양을 쥐는 기준 고리(모양 쥐는 법이 말한 코너 블럭 자리) */
export const SHAPE_FOCUS: Record<CollKey, string[] | undefined> = {
  "coll-o": ["UFL", "UBL"],
  "coll-s": ["UFL"],
  "coll-as": ["UBR"],
  "coll-l": ["UFL", "UBR", "UFR"],
  "coll-t": ["UBR", "UFR"],
  "coll-u": ["UFL", "UFR"],
  "coll-pi": ["UFL", "UBL"],
  "coll-h": undefined,
};

/** 어느 쪽으로 쥐어도 되는 경우(Y퍼뮤) */
export const collAnyGrip = (c: CollPick) => c.id === "coll-o-diag";

/** 해 보기는 알아보는 모양에서 윗면을 U로 한 번 돌려 둔다(모양대로 쥐는 것을 한 번 쓰게). Y퍼뮤는 그대로 */
export const collTrySetup = (c: CollPick): string =>
  collAnyGrip(c) ? collHeldSetup(c) : `${collHeldSetup(c)} U`;

/** 해 보기의 U'와 공식 앞 윗면 돌리기를 합친 것 */
const MERGED: Record<CollPick["pre"], string> = {
  "": "U'",
  U: "",
  "U'": "U2",
  U2: "U",
};

export const collTryAlg = (c: CollPick): string =>
  collAnyGrip(c) ? collDemoAlg(c) : `${MERGED[c.pre]} ${c.alg}`.trim();

function demoBody(c: CollPick): string {
  const shape = collShape(c.lesson);
  const hold =
    c.lesson === "coll-o"
      ? c.id === "coll-o-adj"
        ? "헤드라이트를 왼쪽에 두고 쥐어요."
        : "어느 쪽으로 쥐어도 돼요."
      : shape.hold;
  const turn = c.pre ? ` 공식 앞에 ${ro(c.pre)} 윗면을 돌려요.` : "";
  return `${c.name}: ${hold} ${collSpotText(c)}${turn} ${c.plan}`;
}

function tryBody(c: CollPick): string {
  if (collAnyGrip(c)) return `${obj(c.name)} 한 번 쳐 보세요.`;
  if (c.id === "coll-o-adj")
    return "U'로 윗면을 돌려 헤드라이트를 왼쪽에 두고 T퍼뮤를 쳐 보세요.";
  const start = `U'로 윗면을 되돌려 ${c.name}의 표 그림과 같게 놓아 보세요(표 그림에서 윗면만 한 번 돌려 두었어요).`;
  if (!c.pre) return `${start} 그다음 공식을 쳐 보세요.`;
  const merged = MERGED[c.pre];
  const join = merged
    ? `두 돌리기는 합쳐 ${merged} 한 번으로 돌려도 돼요.`
    : "U'와 U는 서로 지워지니 윗면을 돌리지 않고 바로 공식을 시작해도 돼요.";
  return `${start} 그다음 ${ro(c.pre)} 한 번 더 돌리고 공식을 쳐요. ${join}`;
}

/** 경우 하나의 두 쪽: 시연(쥐는 법 → 알아보는 법 → 공식 짜임과 덩어리) → 한 번 돌려 둔 상황 해 보기 */
export function collCaseSteps(id: string): LessonStep[] {
  const c = collCase(id);
  const focus = c.id === "coll-o-diag" ? undefined : SHAPE_FOCUS[c.lesson];
  return [
    {
      kind: "demo",
      body: demoBody(c),
      setup: { alg: collHeldSetup(c) },
      alg: collDemoAlg(c),
      mask: MASK,
      chunks: collChunks(c),
      ...(focus ? { focus } : {}),
    },
    {
      kind: "try",
      body: tryBody(c),
      setup: { alg: collTrySetup(c) },
      alg: collTryAlg(c),
      goal: GOAL,
      mask: MASK,
    },
  ];
}

/** 가르기 쪽: 같은 모양 경우들을 모양대로 쥔 한 방향에서 가르는 글과, 한 경우를 그 방향으로 보인 문제 */
function spotStep(key: CollKey, lead: string, quizId: string): LessonStep {
  const g = llGroup(key);
  if (!g) throw new Error(`묶음 없음: ${key}`);
  const cases = g.caseIds.map(collCase);
  const quiz = collCase(quizId);
  const choices = cases.map((c) => c.name);
  return {
    kind: "quiz",
    body: [
      lead,
      ...cases.map((c) => `${c.name}: ${collSpotText(c)}`),
      "알아본 뒤에는 경우마다 정한 윗면 돌리기를 치고 공식을 쳐요.",
    ].join("\n"),
    setup: { alg: collHeldSetup(quiz) },
    mask: MASK,
    quiz: {
      question: "모양대로 쥐었어요. 어느 것일까요?",
      choices,
      answer: choices.indexOf(quiz.name),
      why: `${collSpotText(quiz)} 그래서 ${copula(quiz.name)}.`,
    },
  };
}

function groupTry(key: CollKey, body: string): LessonStep {
  return {
    kind: "try",
    body,
    cases: llGroupSetup(key),
    goal: GOAL,
    mask: MASK,
  };
}

interface ShapeSpec {
  key: CollKey;
  summary: string;
  first: {
    body: string;
    caseId: string;
    quiz: NonNullable<LessonStep["quiz"]>;
  };
  spot: { lead: string; quizId: string };
  last: string;
}

function shapeLesson(s: ShapeSpec): Lesson {
  const group = llGroup(s.key);
  if (!group) throw new Error(`묶음 없음: ${s.key}`);
  const first = collCase(s.first.caseId);
  return {
    id: `zz-${s.key}`,
    size: 3,
    title: `COLL: ${collShape(s.key).name}`,
    summary: s.summary,
    drill: "coll",
    drillGroup: s.key,
    // 끝 스티커 이름·맞은편 색·COLL은 첫 강이 푼다. 검색으로 바로 온 사람의 강 머리가 첫 강을 가리킨다(docs/47 16-83)
    before: [COLL_INTRO_ID],
    steps: [
      {
        kind: "quiz",
        body: s.first.body,
        setup: { alg: collHeldSetup(first) },
        mask: MASK,
        sheet: `ll-${s.key}` as SheetName,
        quiz: s.first.quiz,
      },
      ...group.caseIds.flatMap(collCaseSteps),
      spotStep(s.key, s.spot.lead, s.spot.quizId),
      groupTry(s.key, s.last),
    ],
  };
}

const ALL_COLL = COLL_PICKS.map((c) => c.id);

export const COLL_INTRO_ID = "zz-coll-intro";

/** 첫 강: COLL이 무엇인지, 옆면 윗줄 양 끝 스티커로 가르는 법, 코너 방향이 다 맞은 둘 */
export const COLL_INTRO: Lesson = {
  id: COLL_INTRO_ID,
  size: 3,
  title: "COLL로 넓히기",
  summary:
    "엣지 방향이 맞은 큐브에서 코너 블럭 넷의 방향과 자리를 공식 하나로 맞추고, 엣지 블럭 자리만 남겨요.",
  drill: "coll",
  drillGroup: "coll-o",
  steps: [
    {
      kind: "look",
      body: "아래 두 층을 다 채웠어요. ZZ에서는 처음에 엣지 방향을 다 맞춰 두었으니 위 층은 노란 십자가 늘 있어요. 「마지막 층」 강에서는 여기서 노란 면 → 코너 자리 → 엣지 자리 차례로 공식을 세 번 쳤어요. COLL은 앞 둘을 합쳐, 코너 블럭 넷의 방향과 자리를 공식 하나로 한 번에 맞춰요(이름은 영어로 마지막 층 코너 블럭의 방향과 자리라는 뜻이에요). COLL 공식을 치면 코너 블럭 넷이 제자리에 와요. 여기서 제자리는 윗면만 돌리면 코너 블럭이 다 맞는 상태예요. 그러면 엣지 블럭 자리만 남고, 「마지막 층」 강의 엣지 자리 공식 넷(Ua퍼뮤·Ub퍼뮤·H퍼뮤·Z퍼뮤)으로 끝나요. 엣지 블럭 자리만 맞추는 이 마지막 걸음을 EPLL이라고 불러요. COLL 공식은 엣지 블럭의 방향을 흐트러뜨리지 않아서, 엣지 방향을 먼저 맞추는 ZZ에서 써요.",
      setup: { alg: collHeldSetup(collCase("coll-s1")) },
      mask: MASK,
    },
    {
      kind: "quiz",
      body: "코너 블럭이 어떻게 위를 보는지는 「마지막 층」 강에서 본 노란 면 일곱 모양(수네 모양·안티수네 모양·나비넥타이 모양·T 모양·U 모양·파이 모양·H 모양)이거나, 이미 윗면이 다 노란 것 하나예요. 모양 이름과 모양대로 쥐는 법은 그 강과 같아요. 다른 것은 같은 모양이어도 코너 블럭 넷이 서로 자리를 바꿔 놓인 방식이 여러 가지라 공식이 달라진다는 점이에요. 모양 일곱 가운데 여섯은 그 방식이 여섯 가지, H 모양은 반 바퀴 돌리면 같은 모양이 되어 넷, 윗면이 다 노란 것은 둘이라 6×6 + 4 + 2 = 42가지예요. 표는 모양마다 그 경우들을 모은 것이에요. 그림을 누르면 그 경우를 연습해요.",
      setup: { alg: collHeldSetup(collCase("coll-s1")) },
      mask: MASK,
      sheet: "ll-coll-all",
      quiz: {
        question: "H 모양은 경우가 몇 가지인가요?",
        choices: ["둘", "넷", "여섯"],
        answer: 1,
        why: "H 모양은 반 바퀴 돌려도 같은 모양이라 넷이에요. 다른 모양 여섯은 여섯 가지씩이에요.",
      },
    },
    {
      kind: "quiz",
      body: `같은 모양 안의 경우는 옆면 윗줄 양 끝 스티커로 가려요. 이 스티커들은 위 층 코너 블럭에서 옆면을 보는 스티커예요. 여덟을 이렇게 불러요: 앞면 왼쪽 끝·앞면 오른쪽 끝, 오른쪽 면 앞쪽 끝·오른쪽 면 뒤쪽 끝, 왼쪽 면 앞쪽 끝·왼쪽 면 뒤쪽 끝, 뒷면 왼쪽 끝·뒷면 오른쪽 끝. 뒷면은 앞에서 볼 때의 왼쪽·오른쪽이라, 뒷면 왼쪽 끝은 왼쪽 면에 붙은 끝이에요. 손에 든 큐브에서는 쥔 방향을 바꾸지 말고 큐브를 살짝 기울여 뒷면·옆면 윗줄을 봐요. 볼 것은 두 가지예요. 두 스티커가 같은 색인지, 맞은편 색인지예요. 맞은편 색은 맞춘 큐브에서 서로 맞은편 면의 색이에요. 빨강과 주황, 초록과 파랑이 맞은편 색이에요. 같은 옆면의 양 끝이 같은 색이면 「마지막 층」 강에서 본 헤드라이트예요. 알아본 뒤 공식 앞에 윗면을 한 번 더 돌리는 경우가 있어요. 공식이 맞추는 방향이 알아보기 좋은 방향과 달라서예요. 그 돌리기는 공식의 첫 덩어리로 함께 적어 둬요.`,
      setup: { alg: collHeldSetup(collCase("coll-u1")) },
      mask: MASK,
      quiz: {
        question: "헤드라이트가 있는 옆면은 어디인가요?",
        choices: ["앞면", "오른쪽 면", "뒷면", "왼쪽 면"],
        answer: 0,
        why: "앞면 왼쪽 끝과 앞면 오른쪽 끝이 같은 색이에요.",
      },
    },
    {
      kind: "quiz",
      body: "윗면이 이미 다 노란 경우부터 볼게요. 코너 블럭 방향은 다 맞았으니 코너 블럭 자리만 맞추면 돼요. 「마지막 층」 강의 코너 자리 걸음 그대로예요. 헤드라이트가 한 면이면 T퍼뮤, 없으면 Y퍼뮤예요. 네 면 모두 헤드라이트면 코너 블럭이 이미 제자리라 COLL을 건너뛰고 EPLL로 가요. 두 공식은 엣지 블럭 자리도 바꾸지만 엣지 블럭 방향은 그대로라, 그다음 EPLL로 끝나요.",
      setup: { alg: collHeldSetup(collCase("coll-o-diag")) },
      mask: MASK,
      sheet: "ll-coll-o",
      quiz: {
        question: "헤드라이트가 없어요. 어느 공식을 칠까요?",
        choices: ["T퍼뮤", "Y퍼뮤"],
        answer: 1,
        why: "어느 옆면에도 헤드라이트가 없으면 대각선으로 놓인 코너 블럭 둘을 바꾸는 Y퍼뮤예요.",
      },
    },
    ...collCaseSteps("coll-o-adj"),
    ...collCaseSteps("coll-o-diag"),
    groupTry(
      "coll-o",
      "윗면이 다 노란 둘 가운데 하나가 나와요. 헤드라이트가 한 면이면 왼쪽에 두고 T퍼뮤, 없으면 Y퍼뮤를 쳐요. 「다른 상황」으로 둘을 모두 만나 보세요.",
    ),
  ],
};

const sune = shapeLesson({
  key: "coll-s",
  summary:
    "위를 보는 코너 블럭이 하나이고, 그 코너 블럭을 앞-왼쪽에 두면 앞-오른쪽 코너 블럭의 노랑이 앞을 보는 여섯이에요. 여섯 가운데 둘은 이미 아는 공식(수네 공식, 3×3 처음 맞추기 「코너 자리」 공식)이에요.",
  first: {
    // 앞 강을 마쳤다고 하지 않는다(강은 아무 데서나 시작하고 검색으로 바로 오기도 한다, docs/47 16-82)
    body: `수네 모양 여섯을 익혀요. 어느 경우든 위를 보는 노란 코너 블럭을 앞-왼쪽에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). ${SIDE_STICKER_WORDS} 이렇게 쥐면 앞면 왼쪽 끝은 위를 보는 코너 블럭의 옆 스티커예요. 여섯은 이 스티커와 같은 색인 스티커, 맞은편 색인 스티커가 어디 있는지로 갈려요.\n수네 모양 1은 그 강의에서 배운 수네 공식 그대로이고, 수네 모양 2는 3×3 처음 맞추기의 「코너 자리」 공식에서 앞 U만 뺀 것이에요. 공식 짜임 글의 「○○로 열고 △△로 닫아요」는 ○○로 흐트러뜨리고 △△로 되돌린다는 뜻이에요.`,
    caseId: "coll-s1",
    quiz: {
      question: "앞면 왼쪽 끝과 같은 색인 스티커는 어디인가요?",
      choices: ["오른쪽 면 앞쪽 끝", "뒷면 오른쪽 끝", "왼쪽 면 뒤쪽 끝"],
      answer: 0,
      why: "오른쪽 면 앞쪽 끝이 같은 색이에요. 왼쪽 면 뒤쪽 끝은 맞은편 색이라 수네 모양 1이에요.",
    },
  },
  spot: {
    lead: "여섯을 익혔어요. 위를 보는 노란 코너 블럭을 앞-왼쪽에 두고, 앞면 왼쪽 끝과 같은 색인 스티커와 맞은편 색인 스티커를 찾아요. 둘 다 오른쪽 면 앞쪽 끝·뒷면 오른쪽 끝·왼쪽 면 뒤쪽 끝 가운데 있어요.",
    quizId: "coll-s4",
  },
  last: "수네 모양 여섯 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const antisune = shapeLesson({
  key: "coll-as",
  summary:
    "위를 보는 코너 블럭이 하나이고, 그 코너 블럭을 앞-왼쪽에 두면 앞-오른쪽 코너 블럭의 노랑이 오른쪽을 보는 여섯이에요. 넷은 수네 모양 공식을 바꿔 만든 공식이에요.",
  first: {
    body: `안티수네 모양 여섯을 익혀요. 어느 경우든 위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). ${SIDE_STICKER_WORDS} 이렇게 쥐면 오른쪽 면 뒤쪽 끝이 위를 보는 코너 블럭의 옆 스티커예요. 수네 모양처럼 이 스티커와 같은 색인 스티커, 맞은편 색인 스티커가 어디 있는지로 갈려요.\n이 강의 공식 넷은 수네 모양 공식을 바꿔 만든 것이라, 바꾸는 법 세 가지를 먼저 알아 둬요. 「거꾸로」는 공식을 끝 수부터 거슬러 올라가며 수마다 도는 방향을 반대로 친 것이에요(R U R'의 거꾸로는 R U' R'). 「수마다 도는 방향을 반대로」는 차례는 그대로 두고 수마다 '만 붙이고 떼는 것이에요(R U R' → R' U' R, R2·U2는 그대로). 「거울에 비춘」 것은 왼쪽과 오른쪽을 맞바꾼 것이에요. R은 L', R'는 L, L은 R', L'는 R, U는 U', U'는 U로 바뀌어요(U2는 그대로).\n안티수네 모양 1은 그 강의의 안티수네 공식 그대로이고, 안티수네 모양 2는 「코너 자리」 공식의 거꾸로 L' U R U' L U R' U'에서 끝 U'만 뺀 것이에요. 안티수네 모양 3·4는 수네 모양 3·5를 거울에 비춘 것, 안티수네 모양 6은 수네 모양 6을 수마다 반대로 돌린 것이라 함께 외워요.`,
    caseId: "coll-a1",
    quiz: {
      question: "오른쪽 면 뒤쪽 끝과 같은 색인 스티커는 어디인가요?",
      choices: ["앞면 오른쪽 끝", "뒷면 왼쪽 끝", "왼쪽 면 앞쪽 끝"],
      answer: 0,
      why: "앞면 오른쪽 끝이 같은 색이에요. 뒷면 왼쪽 끝은 맞은편 색이라 안티수네 모양 1이에요.",
    },
  },
  spot: {
    lead: "여섯을 익혔어요. 위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고, 오른쪽 면 뒤쪽 끝과 같은 색인 스티커와 맞은편 색인 스티커를 찾아요. 둘 다 앞면 오른쪽 끝·뒷면 왼쪽 끝·왼쪽 면 앞쪽 끝 가운데 있어요.",
    quizId: "coll-a3",
  },
  last: "안티수네 모양 여섯 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const bowtie = shapeLesson({
  key: "coll-l",
  summary:
    "위를 보는 코너 블럭 둘이 대각선에 있는 여섯이에요. 나비넥타이 모양 3과 4는 수마다 도는 방향만 반대인 공식이에요.",
  first: {
    body: "위를 보는 코너 블럭 둘이 대각선에 있는 나비넥타이 모양 여섯을 익혀요. 어느 경우든 위를 보는 노란 코너 블럭을 앞-왼쪽과 뒤-오른쪽에, 노랑이 앞을 보는 코너 블럭을 앞-오른쪽에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). 그러면 노랗지 않은 끝은 앞면 왼쪽 끝·오른쪽 면 앞쪽 끝·오른쪽 면 뒤쪽 끝·뒷면 오른쪽 끝·뒷면 왼쪽 끝·왼쪽 면 앞쪽 끝 여섯이에요.\n먼저 오른쪽 면 앞쪽 끝과 같은 색인 스티커를 찾아요. 앞면 왼쪽 끝·뒷면 오른쪽 끝·뒷면 왼쪽 끝 가운데 하나라 여섯이 둘씩 나뉘고, 나머지 끝 가운데 같은 색인 다른 한 쌍으로 갈려요. 나비넥타이 모양 1은 그 강의의 나비넥타이 공식 그대로예요.",
    caseId: "coll-l6",
    quiz: {
      question: "오른쪽 면 앞쪽 끝과 같은 색인 스티커는 어디인가요?",
      choices: ["앞면 왼쪽 끝", "뒷면 오른쪽 끝", "뒷면 왼쪽 끝"],
      answer: 2,
      why: "뒷면 왼쪽 끝이 같은 색이에요. 뒷면 오른쪽 끝과 왼쪽 면 앞쪽 끝도 같은 색이라 나비넥타이 모양 1이에요.",
    },
  },
  spot: {
    lead: "여섯을 익혔어요. 모양대로 쥐고 먼저 오른쪽 면 앞쪽 끝과 같은 색인 스티커를 찾고, 같은 색인 다른 한 쌍을 봐요.",
    quizId: "coll-l3",
  },
  last: "나비넥타이 모양 여섯 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const tShape = shapeLesson({
  key: "coll-t",
  summary:
    "위를 보는 코너 블럭 둘이 이웃하고, 나머지 둘의 노랑이 서로 맞은편 옆면을 보는 여섯이에요. 헤드라이트로 먼저 나눠요.",
  first: {
    body: "T 모양 여섯을 익혀요. 어느 경우든 위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). 그러면 노랑이 옆을 보는 코너 블럭 둘이 왼쪽에 있어 왼쪽 면과 오른쪽 면 양 끝이 노랗지 않아요.\n가르는 차례는 이래요. ① 왼쪽 면·오른쪽 면이 모두 헤드라이트면 T 모양 3, 오른쪽 면만이면 2, 왼쪽 면만이면 4예요. ② 둘 다 아니면 앞면 오른쪽 끝을 봐요. 뒷면 오른쪽 끝과 같은 색이면 5, 왼쪽 면 앞쪽 끝과 같은 색이면 6, 아니면 1이에요. T 모양 1은 그 강의의 T 모양 공식 그대로이고, T 모양 2는 안티수네 공식을 두 번 이어 친 것이에요. 뒤의 것은 수마다 도는 방향을 반대로 쳐요(차례는 그대로 두고 수마다 '만 붙이고 떼요).",
    caseId: "coll-t6",
    quiz: {
      question: "헤드라이트가 있는 옆면은 몇 개인가요?",
      choices: ["없음", "하나", "둘"],
      answer: 0,
      why: "왼쪽 면도 오른쪽 면도 양 끝이 같은 색이 아니에요. 뒷면 오른쪽 끝과 왼쪽 면 뒤쪽 끝이 같은 색이라 T 모양 1이에요.",
    },
  },
  spot: {
    lead: "여섯을 익혔어요. 위를 보는 노란 코너 블럭 둘을 오른쪽에 두고, ① 왼쪽 면·오른쪽 면의 헤드라이트(둘 다 3, 오른쪽만 2, 왼쪽만 4) → ② 없으면 앞면 오른쪽 끝과 같은 색인 스티커(뒷면 오른쪽 끝 5, 왼쪽 면 앞쪽 끝 6, 아니면 1) 차례로 봐요.",
    quizId: "coll-t2",
  },
  last: "T 모양 여섯 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const uShape = shapeLesson({
  key: "coll-u",
  summary:
    "위를 보는 코너 블럭 둘이 이웃하고, 나머지 둘의 노랑이 같은 옆면을 보는 여섯이에요. 앞면 헤드라이트로 먼저 나눠요.",
  first: {
    body: "U 모양 여섯을 익혀요. 어느 경우든 위를 보는 노란 코너 블럭 둘을 앞에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). 그러면 뒷면 양 끝이 노랗고, 앞면 양 끝과 왼쪽 면·오른쪽 면 양 끝이 남아요.\n가르는 차례는 이래요. ① 앞면이 헤드라이트면 U 모양 4나 5예요. 오른쪽 면 뒤쪽 끝과 왼쪽 면 뒤쪽 끝이 같은 색이면 4, 아니면 5예요(5는 두 옆면 모두 양 끝이 맞은편 색이에요). ② 앞면이 헤드라이트가 아니면 앞면 양 끝을 같은 쪽 옆면의 뒤쪽 끝과 견줘요(앞면 왼쪽 끝은 왼쪽 면 뒤쪽 끝과, 앞면 오른쪽 끝은 오른쪽 면 뒤쪽 끝과). 둘 다 같은 색이면 3, 왼쪽만이면 1, 오른쪽만이면 2, 둘 다 아니면 6이에요. U 모양 1은 그 강의의 U 모양 공식 그대로이고, U 모양 2는 그 공식의 수마다 도는 방향을 반대로 바꾼 것(차례는 그대로 두고 수마다 '만 붙이고 뗌), U 모양 4는 수네 공식을 두 번(뒤는 반대로) 이어 친 것이에요.",
    caseId: "coll-u4",
    quiz: {
      question: "앞면 왼쪽 끝과 같은 색인 스티커는 어디인가요?",
      choices: ["앞면 오른쪽 끝", "왼쪽 면 뒤쪽 끝", "오른쪽 면 뒤쪽 끝"],
      answer: 1,
      why: "왼쪽 면 뒤쪽 끝이 같은 색이에요. 앞면 오른쪽 끝과 오른쪽 면 뒤쪽 끝은 색이 달라 U 모양 1이에요.",
    },
  },
  spot: {
    lead: "여섯을 익혔어요. 위를 보는 노란 코너 블럭 둘을 앞에 두고, ① 앞면이 헤드라이트인지 봐요(맞으면 4·5). ② 아니면 앞면 양 끝을 같은 쪽 옆면의 뒤쪽 끝과 견줘요(둘 다 3, 왼쪽만 1, 오른쪽만 2, 둘 다 아님 6).",
    quizId: "coll-u6",
  },
  last: "U 모양 여섯 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const pi = shapeLesson({
  key: "coll-pi",
  summary:
    "위를 보는 코너 블럭이 없고 왼쪽 옆면 양 끝이 노란 여섯이에요. 오른쪽 면 헤드라이트부터 차례로 나눠요.",
  first: {
    body: "위를 보는 코너 블럭이 없는 파이 모양 여섯을 익혀요. 어느 경우든 윗줄 양 끝이 노란 옆면을 왼쪽에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). 그러면 노랗지 않은 끝은 앞면 왼쪽 끝·오른쪽 면 앞쪽 끝·오른쪽 면 뒤쪽 끝·뒷면 왼쪽 끝 넷뿐이에요.\n가르는 차례는 이래요. ① 오른쪽 면이 헤드라이트면 파이 모양 2나 3이에요. 앞면 왼쪽 끝과 뒷면 왼쪽 끝도 같은 색이면 2, 아니면 3이에요. ② 오른쪽 면이 헤드라이트가 아니고 앞면 왼쪽 끝과 뒷면 왼쪽 끝이 같은 색이면 파이 모양 1이에요. ③ 그것도 아니면 대각선으로 마주 보는 두 쌍(앞면 왼쪽 끝과 오른쪽 면 뒤쪽 끝, 오른쪽 면 앞쪽 끝과 뒷면 왼쪽 끝)을 봐요. 둘 다 같은 색이면 4예요. 아니면 앞면 왼쪽 끝과 오른쪽 면 뒤쪽 끝이 같은 색일 때 5, 아니면 6이에요(6은 오른쪽 면 앞쪽 끝과 뒷면 왼쪽 끝만 같은 색이에요). 파이 모양 1은 그 강의의 파이 모양 공식 그대로예요.",
    caseId: "coll-p1",
    quiz: {
      question: "오른쪽 면이 헤드라이트인가요?",
      choices: ["네", "아니요"],
      answer: 1,
      why: "오른쪽 면 양 끝은 색이 달라요. 앞면 왼쪽 끝과 뒷면 왼쪽 끝이 같은 색이라 파이 모양 1이에요.",
    },
  },
  spot: {
    lead: "여섯을 익혔어요. 윗줄 양 끝이 노란 옆면을 왼쪽에 두고, ① 오른쪽 면 헤드라이트(맞으면 2·3) → ② 앞면 왼쪽 끝과 뒷면 왼쪽 끝(같으면 1) → ③ 대각선 두 쌍(4·5·6) 차례로 봐요.",
    quizId: "coll-p5",
  },
  last: "파이 모양 여섯 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여섯을 모두 만나 보세요.",
});

const h = shapeLesson({
  key: "coll-h",
  summary:
    "위를 보는 코너 블럭이 없고 앞과 뒤에 노란 스티커가 둘씩인 넷이에요. 왼쪽 면·오른쪽 면 헤드라이트로 나눠요.",
  first: {
    body: "H 모양 넷을 익혀요. 어느 경우든 노란 스티커가 둘씩 있는 옆면을 앞과 뒤에 두고 쥐어요(2단계 OLL·PLL 강의의 노란 면 걸음과 같아요). 그러면 노랗지 않은 끝은 왼쪽 면·오른쪽 면 양 끝 넷이에요. H 모양은 반 바퀴 돌려도 같은 모양이라 그렇게 쥐는 방향이 둘이고, 그래서 경우가 넷뿐이에요.\n가르는 차례는 이래요. ① 왼쪽 면·오른쪽 면이 모두 헤드라이트면 H 모양 2예요. ② 한 면만 헤드라이트면 H 모양 3이고, 그 면을 오른쪽에 두고 쥐어요. ③ 둘 다 아니면 두 옆면의 앞쪽 끝끼리, 뒤쪽 끝끼리 견줘요. 두 쌍 모두 같은 색이면 H 모양 1, 아니면 H 모양 4예요(4는 한 쌍만 같은 색이고 다른 쌍은 맞은편 색이에요). H 모양 4는 같은 색인 쌍이 뒤쪽에 오게 쥐어요. H 모양 1은 그 강의의 H 모양 공식 그대로이고, H 모양 2는 그 강의의 노란 십자 가로줄 공식 F R U R' U' F'의 가운데 덩어리를 세 번 친 것이에요.",
    caseId: "coll-h2",
    quiz: {
      question: "헤드라이트가 있는 옆면은 몇 개인가요?",
      choices: ["없음", "하나", "둘"],
      answer: 2,
      why: "왼쪽 면과 오른쪽 면 모두 헤드라이트예요. 그래서 H 모양 2예요.",
    },
  },
  spot: {
    lead: "넷을 익혔어요. 노란 스티커가 둘씩 있는 옆면을 앞과 뒤에 두고, ① 헤드라이트가 둘이면 2 ② 하나면 3(그 면을 오른쪽에) ③ 없으면 두 옆면의 끝끼리 견줘 두 쌍 모두 같은 색이면 1, 아니면 4(같은 색인 쌍을 뒤쪽에)예요.",
    quizId: "coll-h4",
  },
  last: "H 모양 넷 가운데 하나가 나와요. 모양대로 쥐고 어느 것인지 가린 뒤, 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 넷을 모두 만나 보세요.",
});

/** 모양 강(권하는 차례) */
export const COLL_SHAPE_LESSONS: Lesson[] = [
  sune,
  antisune,
  bowtie,
  tShape,
  uShape,
  pi,
  h,
];

const shapeQuiz = (
  id: string,
  body: string,
  choices: string[],
  why: string,
): LessonStep => {
  const c = collCase(id);
  return {
    kind: "quiz",
    body,
    setup: { alg: collHeldSetup(c) },
    mask: MASK,
    quiz: {
      question: "이 큐브는 어느 모양일까요?",
      choices,
      answer: choices.indexOf(collShape(c.lesson).name),
      why,
    },
  };
};

/** 「COLL 42 한 번에 알아보기」: 위를 보는 코너 블럭 수로 모양 → 모양대로 쥐고 가르기 → 42 가운데 무작위 해 보기 */
export const COLL_RECOGNIZE: Lesson = {
  id: "zz-coll-recognize",
  size: 3,
  title: "COLL 42 한 번에 알아보기",
  summary:
    "위를 보는 코너 블럭 수로 모양을 정하고, 모양대로 쥐어 42가지 가운데 무엇인지 알아본 뒤 바로 공식을 쳐요.",
  drill: "coll",
  drillGroup: "all",
  before: [COLL_INTRO_ID],
  steps: [
    {
      kind: "quiz",
      body: "섞인 마지막 층이 COLL 42가지 가운데 무엇인지 바로 알아보는 법을 익혀요. 먼저 노란색이 위를 보는 코너 블럭을 세요. 넷이면 윗면이 다 노란 둘(T퍼뮤·Y퍼뮤, 네 면 모두 헤드라이트면 COLL 없이 EPLL로), 하나면 수네 모양이나 안티수네 모양, 둘이면 나비넥타이 모양·T 모양·U 모양, 없으면 파이 모양이나 H 모양이에요. 다음 쪽부터 그 가운데 어느 모양인지 가려요.",
      setup: { alg: collHeldSetup(collCase("coll-t3")) },
      mask: MASK,
      sheet: "ll-coll-all",
      quiz: {
        question: "노란색이 위를 보는 코너 블럭은 몇 개인가요?",
        choices: ["없음", "하나", "둘", "넷"],
        answer: 2,
        why: "오른쪽 두 코너 블럭의 노랑이 위를 봐요. 나머지 둘의 노랑은 앞과 뒤, 서로 맞은편 옆면을 보니 T 모양이에요.",
      },
    },
    shapeQuiz(
      "coll-a5",
      "위를 보는 코너 블럭이 하나면, 그 코너 블럭을 앞-왼쪽에 두었을 때 앞-오른쪽 코너 블럭의 노랑이 앞을 보면 수네 모양, 오른쪽을 보면 안티수네 모양이에요. 안티수네 모양은 위를 보는 코너 블럭을 뒤-오른쪽에 두고 쥐어요.",
      ["수네 모양", "안티수네 모양"],
      "위를 보는 코너 블럭을 U2로 앞-왼쪽에 옮겨 보면 앞-오른쪽 코너 블럭의 노랑이 오른쪽을 봐요. 그래서 안티수네 모양이고, 지금 쥔 그대로(위를 보는 코너 블럭이 뒤-오른쪽) 알아봐요.",
    ),
    shapeQuiz(
      "coll-u3",
      "위를 보는 코너 블럭이 둘이면, 둘이 대각선에 있으면 나비넥타이 모양이에요. 둘이 이웃해 있으면 나머지 두 코너 블럭의 노랑을 봐요. 서로 맞은편 옆면을 보면 T 모양, 같은 옆면을 보면 U 모양이에요.",
      ["나비넥타이 모양", "T 모양", "U 모양"],
      "위를 보는 코너 블럭 둘이 앞에 이웃해 있고, 뒤 두 코너 블럭의 노랑이 둘 다 뒷면을 봐요. 같은 옆면이라 U 모양이에요.",
    ),
    shapeQuiz(
      "coll-p3",
      "위를 보는 코너 블럭이 없으면, 노란 스티커가 둘씩 있는 옆면이 앞과 뒤에 마주 보게 쥘 수 있으면 H 모양, 아니면 윗줄 양 끝이 노란 옆면을 왼쪽에 두는 파이 모양이에요.",
      ["파이 모양", "H 모양"],
      "왼쪽 옆면의 윗줄 양 끝이 노랗고, 앞면과 뒷면에는 노란 스티커가 하나씩이에요. 파이 모양을 쥐는 방향 그대로예요.",
    ),
    {
      kind: "quiz",
      body: [
        `모양대로 쥐었으면 옆면 윗줄 양 끝 스티커로 경우를 가려요. 모양마다 차례는 그 강과 같아요. ${SIDE_STICKER_WORDS}`,
        "수네 모양·안티수네 모양: 위를 보는 코너 블럭의 옆 스티커와 같은 색인 스티커, 맞은편 색인 스티커가 어디 있는지 봐요.",
        "나비넥타이 모양: 오른쪽 면 앞쪽 끝과 같은 색인 스티커를 찾고, 같은 색인 다른 한 쌍을 봐요.",
        "T 모양: 왼쪽 면·오른쪽 면 헤드라이트를 보고, 둘 다 없으면 앞면 오른쪽 끝과 같은 색인 스티커를 봐요.",
        "U 모양: 앞면 헤드라이트를 보고, 아니면 앞면 양 끝을 같은 쪽 옆면의 뒤쪽 끝과 견줘요.",
        "파이 모양: 오른쪽 면 헤드라이트 → 앞면 왼쪽 끝과 뒷면 왼쪽 끝 → 대각선 두 쌍 차례로 봐요.",
        "H 모양: 왼쪽 면·오른쪽 면 헤드라이트 수를 보고, 없으면 두 옆면의 끝끼리 견줘요.",
        "경우마다 볼 곳은 표에 있어요.",
      ].join("\n"),
      setup: { alg: collHeldSetup(collCase("coll-h3")) },
      mask: MASK,
      sheet: "ll-coll-all",
      quiz: {
        question:
          "H 모양이에요. 헤드라이트가 오른쪽 면 하나뿐이에요. 어느 것일까요?",
        choices: ["H 모양 1", "H 모양 2", "H 모양 3", "H 모양 4"],
        answer: 2,
        why: "헤드라이트가 한 옆면뿐이면 H 모양 3이에요. 둘이면 H 모양 2, 없으면 H 모양 1이나 H 모양 4예요.",
      },
    },
    {
      kind: "try",
      body: "노란 십자가 있는 큐브에서 COLL 42가지 가운데 하나가 나와요. 위를 보는 코너 블럭 수로 모양을 정하고, 모양대로 쥐어 어느 것인지 알아본 뒤 정한 윗면 돌리기와 공식을 쳐요. 「다른 상황」으로 여러 번 해 보세요.",
      cases: { set: "coll", ids: ALL_COLL },
      goal: GOAL,
      mask: MASK,
    },
    {
      kind: "try",
      body: "COLL 다음 EPLL까지 쳐서 마지막 층을 끝까지 맞춰 봐요. 「마지막 층」 강의 엣지 자리 걸음 그대로예요. COLL을 친 뒤 먼저 윗면을 돌려 위 층 코너 블럭을 모두 제자리(그 아래 옆 센터 블럭이 알려 주는 자리)에 놓아요. 위 층 코너 블럭과 엣지 블럭이 모두 제자리인 옆면이 있으면 그 면을 뒤로 쥐어요. 앞에 있는 엣지 블럭의 제자리가 오른쪽이면 Ua퍼뮤, 왼쪽이면 Ub퍼뮤예요. 그런 옆면이 없으면, 앞에 있는 엣지 블럭의 제자리가 뒤면 H퍼뮤, 옆이면 Z퍼뮤예요(Z퍼뮤는 「마지막 층」 강처럼 쥐고 공식 뒤 U'). 위 층 블럭이 모두 제자리에 오면 끝이에요.",
      cases: { set: "coll", ids: ALL_COLL },
      goal: "ll",
      mask: MASK,
    },
  ],
};

/** ZZ 강의에 COLL 강을 놓는 차례(「마지막 층」 바로 뒤) */
export const ZZ_COLL_LESSONS: Lesson[] = [
  COLL_INTRO,
  ...COLL_SHAPE_LESSONS,
  COLL_RECOGNIZE,
];
