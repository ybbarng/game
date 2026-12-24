// 「3×3 십자와 F2L」 다음: 2단계 OLL·PLL(docs/47 16-25·16-41, docs/60 3절 2번). 3×3 큰 길(처음 맞추기 → 십자와 F2L →
// 2단계 OLL·PLL → CFOP)의 셋째 강의다. 아래 두 층은 「3×3 십자와 F2L」 강의대로 흰 십자를 아래에 만들고 F2L 짝 넷으로
// 맞추고, 마지막 층을 초보자의 네 단계 대신 2단계 OLL(노란 십자 → 노란 면)과
// 2단계 PLL(코너 자리 → 엣지 자리)로 끝낸다. 네 걸음마다 강이 하나씩이다(2026-11-29 사용자 「2look oll이면 그거 첫 단계와
// 둘째 단계가 따로 있을 거 아니야」). 강마다 첫머리에 그 걸음의 모든 모양을 평면도와 공식으로 늘어놓고, 모양마다 쥐는 법과
// 공식 짜임(덩어리)을 시연으로 보인 뒤 해 보기로 친다. CFOP는 이 강의의 네 강을 그대로 쓰고 마지막 층을 넓힌다.
// 예전 강 둘(cfop-2look-oll·cfop-2look-pll)의 진도는 progress.ts `LESSON_SPLITS`가 새 강으로 옮긴다.
// 단계 글이 말하는 모양은 flow-advanced.test.ts가 엔진으로 확인한다.
// 걸음 강 첫머리 표는 CFOP 전체 OLL·PLL 강과 같은 열람 표(`ll-2look-*`, two-look-shown.ts)이고, 경우를 누르면 그 경우 연습,
// 강 끝은 그 걸음 연습과 다 익혔는지 확인으로 잇는다(`drillGroup`, docs/47 16-69).
import { TWO_LOOK_OLL, TWO_LOOK_PLL } from "./algs-2look";
import { LL_COMPARE } from "./ll-compare";
import { setupFor } from "./notation";
import type {
  AlgCase,
  AlgChunk,
  Course,
  GoalName,
  Lesson,
  LessonStep,
  MaskName,
} from "./types";

/** 흰 면을 아래로 쥔(z2) 맞춘 큐브에서, 이 풀이로 풀리는 상황 */
export const flip = (solution: string) => ({ alg: setupFor(solution, "z2") });

const algOf = (list: AlgCase[], id: string): string => {
  const a = list.find((c) => c.id === id)?.algs[0];
  if (a === undefined) throw new Error(`공식 없음: ${id}`);
  return a;
};

export const T_PERM = algOf(TWO_LOOK_PLL, "2look-pll-headlights");
export const Y_PERM = algOf(TWO_LOOK_PLL, "2look-pll-diagonal");
/** Z퍼뮤는 코너를 옆 센터에 맞춘 채로 보면 공식 뒤에 U'가 하나 더 붙는다 */
export const Z_PERM_AUF = `${algOf(TWO_LOOK_PLL, "2look-pll-z")} U'`;

/**
 * 첫 강 그림의 마지막 층: 이 풀이(가로줄 → 수네 → T퍼뮤 → Ua퍼뮤)로 풀리는 모양. 아래 두 층은 맞았고
 * 위 층은 방향·자리가 모두 흐트러져 있다(flow-advanced.test.ts가 걸음마다 본다)
 */
export const INTRO_LL = [
  algOf(TWO_LOOK_OLL, "2look-oll-line"),
  algOf(TWO_LOOK_OLL, "2look-oll-27"),
  T_PERM,
  algOf(TWO_LOOK_PLL, "2look-pll-ua"),
];

const intro: Lesson = {
  id: "333-2look-intro",
  size: 3,
  title: "처음 맞추기 해법에서 무엇이 바뀌나",
  summary:
    "아래 두 층은 아래 십자와 짝 넷으로, 마지막 층은 모양을 보고 공식으로 끝내요. 모양 16가지를 한눈에 보고, 처음 맞추기 해법과 견줘요.",
  steps: [
    {
      kind: "quiz",
      body: "3×3 처음 맞추기 해법에서 층별로 큐브를 끝까지 맞춰 봤어요. 그 해법의 마지막 층은 노란 십자 → 옆면 맞추기 → 코너 자리 → 코너 방향의 네 단계였고, 코너 방향에서는 코너 돌리기 공식을 코너 블럭마다 되풀이했어요. 이 해법은 아래 두 층을 F2L(First Two Layers, 아래 두 층)로 맞춰요. 흰 십자를 처음부터 아래에 만들고, 첫 층 코너 블럭과 둘째 층 엣지 블럭을 짝으로 묶어 네 자리에 넣어요. 마지막 층은 위 층의 모양을 보고 그 모양에 정해 둔 공식을 쳐서, 네 번에 나눠 끝내요. 아래 두 층을 맞추고 흰 면을 아래로 둔 큐브로 볼게요. 위 층은 아직 흐트러져 있어요.",
      setup: flip(INTRO_LL.join(" ")),
      mask: "pll",
      quiz: {
        question: "이 해법에서 아래 두 층은 어떻게 맞출까요?",
        choices: [
          "흰 십자를 아래에 만들고 짝 넷을 넣어요",
          "처음 맞추기 해법처럼 층마다 맞춰요",
        ],
        answer: 0,
        why: "아래 두 층은 흰 십자와 F2L 짝 넷으로 맞추고, 마지막 층은 공식으로 끝내요. 십자와 F2L은 3×3 십자와 F2L 강의에 있어요.",
      },
    },
    {
      kind: "quiz",
      body: "마지막 층은 두 가지를 맞춰야 끝나요. 위 층 조각의 방향(노란 스티커가 모두 위를 보게)과 위 층 조각의 자리(블럭마다 제자리에)예요. 대회 선수들은 이 두 단계를 영어 이름의 첫 글자로 불러요. OLL(Orientation of the Last Layer)은 마지막 층 조각의 방향을 맞춰 노란 스티커가 모두 위를 보게 하는 단계, PLL(Permutation of the Last Layer)은 마지막 층 조각의 자리를 맞추는 단계예요. OLL을 공식 한 번으로 끝내려면 공식 57개를 외워야 해서, 처음에는 두 번에 나눠요. 위 층 엣지의 방향을 먼저(노란 십자), 다음 위 층 코너의 방향(노란 면)이에요. PLL도 두 번에 나눠 위 층 코너의 자리를 먼저, 다음 위 층 엣지의 자리를 맞춰요. 이렇게 나눈 것을 **2단계 OLL**(공식 10개)·**2단계 PLL**(공식 6개)이라고 불러요. 이름의 「2단계」는 두 번에 나눈다는 뜻이에요. 나눈 넷은 「걸음」이라고 부르고, 다음 강부터 걸음마다 한 강씩 배워요.",
      setup: flip(INTRO_LL.join(" ")),
      mask: "pll",
      quiz: {
        question: "노란 스티커가 모두 위를 보게 하는 단계는?",
        choices: ["OLL", "PLL"],
        answer: 0,
        why: "OLL은 방향(Orientation), PLL은 자리(Permutation)를 맞춰요. 처음 맞추기 해법과 달리 방향을 먼저 다 맞추고 자리는 나중에 맞춰요.",
      },
    },
    {
      kind: "quiz",
      body: "2단계 OLL·PLL은 네 걸음이에요. 노란 십자 → 노란 면 → 코너 자리 → 엣지 자리. 네 걸음에서 만날 수 있는 모양을 모두 늘어놓으면 아래 그림처럼 16가지예요. 그림은 위에서 본 윗면과 그 둘레 옆면의 윗줄이에요. 첫 걸음 그림에는 위 층 엣지 블럭의 노란 스티커만, 둘째 걸음 그림에는 노란 스티커만 색을 넣었어요. 걸음마다 보는 곳이 정해져 있어서, 그 걸음의 모양 가운데 어느 것인지만 알아보면 칠 공식 하나가 정해져요. 모양마다의 이름과 공식은 걸음마다의 강에서 하나씩 배워요.",
      setup: flip(INTRO_LL.join(" ")),
      mask: "pll",
      sheet: "2look-cases",
      quiz: {
        question: "첫 걸음(노란 십자)에서 보고 고르는 것은?",
        choices: [
          "위를 보는 노란 엣지 블럭이 만드는 모양",
          "옆면 윗줄 양 끝 코너 스티커의 색",
        ],
        answer: 0,
        why: "노란 십자 걸음은 위를 보는 노란 엣지 블럭의 모양을 봐요. 가로줄(처음 맞추기 해법의 일자) 모양, ㄱ자 모양, 점 모양 셋이에요. 옆면 윗줄 양 끝의 색은 셋째 걸음(코너 자리)에서 봐요.",
      },
    },
    {
      kind: "quiz",
      body: `처음 맞추기 해법의 마지막 층과 나란히 놓아 볼게요. 표는 두 방법의 걸음을 차례대로 늘어놓은 것이에요. 첫 줄 노란 십자만 같은 일이고, 나머지 줄은 이름이 같아도 하는 일이 달라요. 아래 표의 숫자는 아래 두 층이 맞은 같은 큐브 ${LL_COMPARE.seeds}개를 두 방법으로 맞춰 센 평균이에요. 돌린 수는 ${LL_COMPARE.beginnerTurns}수에서 ${LL_COMPARE.twoLookTurns}수로 줄어요. 공식을 친 횟수는 ${LL_COMPARE.beginnerFormulas}번에서 ${LL_COMPARE.twoLookFormulas}번으로 줄어요(초보자 코너 돌리기 공식처럼 되풀이한 것도 한 번씩 셌어요). 2단계가 나은 점은 넷이에요. 첫째, 걸음마다 모양에 맞는 공식을 한 번 쳐요(점 모양만 공식 둘을 이어 쳐요). 처음 맞추기 해법의 코너 방향처럼 코너 블럭마다 같은 공식을 되풀이하지 않아요. 둘째, 공식 하나가 끝날 때마다 아래 두 층이 맞아 있어요. 처음 맞추기 해법의 코너 방향은 코너 돌리기 공식 사이사이에 아래 두 층이 흐트러져서, 끝내기 전에는 멈출 수 없었어요. 셋째, 노란 면 걸음의 공식 7개와 2단계 PLL 공식 6개는 나중에 배울 전체 OLL·PLL에 그대로 들어 있어요. 외운 것을 버리지 않고 이어서 써요. 넷째, 노란 면 걸음의 공식 7개 가운데 4개는 R과 U만 써서 손가락으로 빨리 치기 좋아요. 대신 공식 16개를 외워야 하고, 걸음마다 지금 모양이 16가지 가운데 무엇인지 알아봐야 해요.`,
      setup: flip(INTRO_LL.join(" ")),
      mask: "pll",
      sheet: "ll-compare",
      quiz: {
        question: "2단계 OLL·PLL에서 공식 하나를 친 뒤 아래 두 층은 어떤가요?",
        choices: ["늘 맞아 있어요", "흐트러졌다가 다음 공식에서 돌아와요"],
        answer: 0,
        why: "2단계 공식은 모두 아래 두 층을 그대로 두고 위 층만 바꿔요. 그래서 걸음 사이에 멈춰 다음 모양을 천천히 봐도 돼요.",
      },
    },
  ],
};

const caseOf = (list: AlgCase[], id: string): AlgCase => {
  const c = list.find((x) => x.id === id);
  if (!c) throw new Error(`상황 없음: ${id}`);
  return c;
};

/**
 * 모양 하나를 가르치는 두 쪽: 쥐는 법과 공식 짜임을 덩어리로 보이는 시연 → 같은 상황 해 보기.
 * 시연·해 보기의 상황은 그 공식으로 풀리는 모양(흰 면 아래)이고, 덩어리를 이으면 공식이다(flow-advanced.test.ts).
 * 덩어리 글의 「아래 두 층이 흐트러져요·돌아와요」는 엔진으로 잰 그대로다(같은 시험)
 */
export interface CaseLesson {
  /** 공식 모음(algs-2look.ts)의 상황 id */
  id: string;
  /** 시연 글: 쥐는 법과 공식 짜임 */
  demo: string;
  chunks: AlgChunk[];
  /** 해 보기 글 */
  try: string;
  /** 공식(없으면 공식 모음의 첫 공식) */
  alg?: string;
}

function caseSteps(
  list: AlgCase[],
  c: CaseLesson,
  goal: GoalName,
  mask: MaskName,
): LessonStep[] {
  const alg = c.alg ?? algOf(list, c.id);
  caseOf(list, c.id);
  return [
    {
      kind: "demo",
      body: c.demo,
      setup: flip(alg),
      alg,
      mask,
      chunks: c.chunks,
    },
    { kind: "try", body: c.try, setup: flip(alg), alg, goal, mask },
  ];
}

// ── OLL 첫 걸음: 노란 십자 ──

export const CROSS_CASES: CaseLesson[] = [
  {
    id: "2look-oll-line",
    demo: "가로줄은 줄이 왼쪽에서 오른쪽으로 가로놓이게 쥐어요. 앞에서 봐서 세로로 놓여 있으면 U를 한 번 쳐요. 공식 F R U R' U' F'는 처음 맞추기 해법의 노란 십자 공식 그대로이고 세 덩어리예요. F로 흐트러뜨리고, R U R' U'로 위 층 엣지 블럭을 바꾸고, F'로 되돌려 맞춰요.",
    chunks: [
      {
        moves: "F",
        says: "앞면을 돌려 흐트러뜨려요. 가운데 층 엣지 블럭 하나가 위 층으로 올라와요.",
      },
      {
        moves: "R U R' U'",
        says: "오른쪽 층과 윗면을 번갈아 돌려요. 위 층 엣지 블럭의 자리와 방향이 바뀌어요.",
      },
      {
        moves: "F'",
        says: "앞면을 되돌려요. 아래 두 층이 돌아오고, 앞과 뒤에서 옆을 보던 노란 스티커가 위로 올라와요.",
      },
    ],
    try: "가로줄이에요. 줄이 가로로 놓였는지 보고 F R U R' U' F'를 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-l",
    demo: "ㄱ자는 노란 엣지 블럭 둘이 뒤와 왼쪽에 오게 쥐어요. 왼쪽과 앞이면 U, 앞과 오른쪽이면 U2, 오른쪽과 뒤면 U'를 먼저 쳐요. 공식 F U R U' R' F'는 가로줄 공식의 가운데 덩어리만 거꾸로 친 것이에요. 앞뒤의 F와 F'는 그대로예요.",
    chunks: [
      { moves: "F", says: "앞면을 돌려 흐트러뜨려요." },
      {
        moves: "U R U' R'",
        says: "가로줄 공식의 가운데 덩어리 R U R' U'를 거꾸로 쳐요.",
      },
      {
        moves: "F'",
        says: "앞면을 되돌려요. 아래 두 층이 돌아오고 노란 십자가 돼요.",
      },
    ],
    try: "ㄱ자예요. 노란 엣지 블럭 둘이 뒤와 왼쪽에 있어요. F U R U' R' F'를 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-dot",
    demo: "점은 어느 쪽으로 쥐어도 돼요. 공식 둘을 이어 쳐요. 먼저 가로줄 공식 F R U R' U' F'를 치면 노란 엣지 블럭 둘이 앞과 오른쪽에 있는 ㄱ자가 생겨요. 그 ㄱ자를 그대로 쥔 채, 가로줄 공식의 F와 F'를 두 층 f와 f'로 바꾼 f R U R' U' f'를 쳐요.",
    chunks: [
      {
        moves: "F R U R' U' F'",
        says: "가로줄 공식이에요. 아래 두 층은 그대로이고, 점이 앞과 오른쪽의 ㄱ자가 돼요.",
      },
      {
        moves: "f",
        says: "앞면과 그 뒤 가운데 층을 함께 돌려 흐트러뜨려요.",
      },
      {
        moves: "R U R' U'",
        says: "가로줄 공식과 같은 가운데 덩어리예요.",
      },
      {
        moves: "f'",
        says: "두 층을 되돌려요. 아래 두 층이 돌아오고 노란 십자가 돼요.",
      },
    ],
    try: "점이에요. 가로줄 공식 F R U R' U' F'를 치고, 생긴 ㄱ자를 그대로 쥔 채 f R U R' U' f'를 쳐 보세요.",
  },
];

const twoLookCross: Lesson = {
  id: "333-2look-cross",
  size: 3,
  // 제목에 「2단계」를 쓰지 않는다: 띠 「3단계 중 2단계」와 겹친다(독자 검토). 칸 이름은 해법 카드 띠와 같다
  title: "노란 십자(OLL 첫 걸음)",
  summary:
    "위 층 엣지의 노랑을 위로 올려 노란 십자를 만들어요. 가로줄·ㄱ자·점 세 모양마다 공식이 정해져 있어요.",
  drill: "2look-oll",
  drillGroup: "2look-oll-edges",
  steps: [
    // 첫 쪽은 맥락과 모든 모양 표만, 자세한 설명은 다음 쪽(2026-11-29 HQ, standing-rules 1절 첫머리)
    {
      kind: "quiz",
      body: "아래 두 층을 맞췄어요. 이제 OLL(Orientation of the Last Layer, 윗면을 노랗게 맞추는 단계)의 첫 걸음으로 위 층 엣지의 노랑을 위로 올려 노란 십자를 만들어요. 위를 보는 노란 엣지 블럭이 만드는 모양은 표의 넷 가운데 하나이고, 모양마다 쥐는 법과 공식이 정해져 있어요. 공식의 소문자(f·r·l·u·d·b)는 그 면과 붙은 가운데 층까지 두 층을 함께 돌려요.",
      setup: flip(algOf(TWO_LOOK_OLL, "2look-oll-dot")),
      mask: "ll-cross",
      sheet: "ll-2look-oll-edges",
      quiz: {
        question: "이 큐브의 윗면은 넷 가운데 어느 모양일까요?",
        choices: ["가로줄", "ㄱ자", "점", "십자"],
        answer: 2,
        why: "위를 보는 노란 엣지 블럭이 하나도 없고 노란 센터 블럭만 위를 봐요. 점이에요.",
      },
    },
    {
      kind: "quiz",
      body: "2단계 OLL(위 층 조각의 방향을 두 번에 나눠 맞추기)의 첫 걸음이라 위 층 엣지의 노랑만 위로 올려요. 위 층 코너 블럭은 다음 강에서 보니 지금은 회색으로 가려 두었어요. 노란 엣지 블럭 둘이 노란 센터 블럭을 사이에 두고 한 줄이면 「가로줄」(처음 맞추기 해법의 일자), 꺾여 이어지면 「ㄱ자」, 노란 센터 블럭만 위를 보면 「점」이에요. 넷 다 위를 보면 이미 노란 십자라 이 걸음을 건너뛰어요. 처음 맞추기 해법의 노란 십자와 같은 일이고, 가로줄·ㄱ자 공식도 그 강에서 쓴 것과 같아요. 점 모양만 새 공식이에요. f는 F 두 층, r은 R 두 층이에요(r은 Rw라고도 적어요). 가로줄부터 하나씩 해 봐요.",
      setup: flip(algOf(TWO_LOOK_OLL, "2look-oll-line")),
      mask: "ll-cross",
      quiz: {
        question: "노란 십자를 만들 때 보는 것은?",
        choices: [
          "위 층 엣지 블럭의 노란 스티커",
          "위 층 코너 블럭의 노란 스티커",
        ],
        answer: 0,
        why: "코너 블럭은 다음 걸음에서 맞춰요. 지금은 엣지 블럭의 노란 스티커만 봐요.",
      },
    },
    ...CROSS_CASES.flatMap((c) =>
      caseSteps(TWO_LOOK_OLL, c, "yellow-cross", "ll-cross"),
    ),
    {
      kind: "try",
      body: "아래 두 층이 맞은 큐브에서 혼자 노란 십자를 만들어 봐요. 가로줄은 가로로 쥐고 F R U R' U' F', ㄱ자는 뒤와 왼쪽에 두고 F U R U' R' F', 점은 가로줄 공식 뒤 f R U R' U' f'를 쳐요.",
      setup: { rule: "second-layer-solved" },
      goal: "yellow-cross",
      mask: "ll-cross",
    },
  ],
};

// ── OLL 둘째 걸음: 노란 면 ──

export const FACE_CASES: CaseLesson[] = [
  {
    id: "2look-oll-27",
    demo: "수네 모양은 위를 보는 노란 코너 블럭을 U로 앞-왼쪽에 두고 쥐어요. 그때 앞-오른쪽 코너 블럭의 노랑이 앞을 봐요. 수네 R U R' U R U2 R'은 아래 두 층의 앞-오른쪽 짝(코너 블럭과 엣지 블럭)을 위 층으로 꺼냈다가 다시 넣는 꼴이에요. 꺼내고 넣는 사이에 위 층 코너 블럭 셋의 방향이 바뀌어요.",
    chunks: [
      {
        moves: "R U R'",
        says: "오른쪽 층을 올려 앞-오른쪽 짝을 위 층으로 꺼내고, 윗면을 돌려 비킨 뒤 오른쪽 층을 내려요. 아래 두 층이 흐트러져요.",
      },
      { moves: "U", says: "윗면을 돌려 꺼낸 짝을 옮겨요." },
      {
        moves: "R U2 R'",
        says: "오른쪽 층을 올리고, 윗면을 반 바퀴 돌려 짝을 오른쪽 위로 데려와, 오른쪽 층을 내려 짝을 제자리에 넣어요. 아래 두 층이 돌아와요.",
      },
    ],
    try: "수네 모양이에요. 위를 보는 노란 코너 블럭이 앞-왼쪽에 있어요. 수네를 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-26",
    demo: "안티수네 모양은 위를 보는 노란 코너 블럭을 뒤-오른쪽에 두고 쥐어요. 그때 앞-왼쪽 코너 블럭의 노랑이 앞을 봐요. 안티수네 R U2 R' U' R U' R'은 수네를 거꾸로 친 것이에요. 수네의 수를 뒤에서부터 하나씩 반대로 돌려요. 앞-오른쪽 짝을 꺼냈다가 넣는 꼴도 같아요.",
    chunks: [
      {
        moves: "R U2 R'",
        says: "오른쪽 층을 올려 앞-오른쪽 짝을 꺼내고, 윗면 반 바퀴로 옮긴 뒤 오른쪽 층을 내려요. 아래 두 층이 흐트러져요.",
      },
      { moves: "U'", says: "윗면을 반대로 돌려 꺼낸 짝을 옮겨요." },
      {
        moves: "R U' R'",
        says: "오른쪽 층을 올리고, 윗면을 반대로 돌려 짝을 오른쪽 위로 데려와, 오른쪽 층을 내려 넣어요. 아래 두 층이 돌아와요.",
      },
    ],
    try: "안티수네 모양이에요. 위를 보는 노란 코너 블럭이 뒤-오른쪽에 있어요. 안티수네를 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-21",
    demo: "H 모양은 노란 스티커가 둘씩 마주 보는 옆면이 앞과 뒤에 오게 쥐어요. 왼쪽과 오른쪽이면 U를 한 번 쳐요. 공식 R U2 R' U' R U R' U' R U' R'은 안티수네 R U2 R' U' R U' R'의 가운데에 R U R' U'를 끼운 꼴이에요. R U R' U'는 노란 십자 공식의 가운데 덩어리와 같아요.",
    chunks: [
      {
        moves: "R U2 R' U'",
        says: "안티수네의 앞 절반이에요. 앞-오른쪽 짝을 꺼내 앞-왼쪽 위에 옮겨 둬요. 아래 두 층이 흐트러져요.",
      },
      {
        moves: "R U R' U'",
        says: "끼운 덩어리예요. 꺼낸 짝은 앞-왼쪽 위에 그대로 남고, 위 층 코너 블럭이 한 번 더 돌아요.",
      },
      {
        moves: "R U' R'",
        says: "안티수네의 끝 절반이에요. 짝을 오른쪽 위로 데려와 제자리에 넣어요. 아래 두 층이 돌아와요.",
      },
    ],
    try: "H 모양이에요. 노란 스티커가 둘씩 마주 보는 옆면이 앞과 뒤에 있어요. 공식을 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-22",
    demo: "파이 모양은 노란 스티커 둘이 나란히 선 옆면을 왼쪽에 두고 쥐어요. 그러면 오른쪽 두 코너 블럭의 노랑은 앞과 뒤를 봐요. 공식 R U2 R2 U' R2 U' R2 U2 R은 앞뒤가 짝을 이뤄요. R U2로 열고 U2 R로 닫고, 가운데는 R2와 U'를 번갈아 쳐요. R과 U만 써요.",
    chunks: [
      {
        moves: "R U2",
        says: "오른쪽 층을 올려 앞-오른쪽 짝을 꺼내고 윗면 반 바퀴로 옮겨요. 아래 두 층이 흐트러져요.",
      },
      {
        moves: "R2 U' R2 U' R2",
        says: "오른쪽 층 반 바퀴와 U'를 번갈아 쳐요. 꺼낸 짝은 윗면을 따라 돌다가 마지막 R2에 오른쪽 아래로 내려가요.",
      },
      {
        moves: "U2 R",
        says: "윗면을 반 바퀴 돌리고 오른쪽 층을 올리면 짝이 제자리로 돌아와요. 아래 두 층이 돌아와요.",
      },
    ],
    try: "파이 모양이에요. 노란 스티커 둘이 왼쪽 옆면에 나란히 있어요. 공식을 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-23",
    demo: "U 모양은 위를 보는 노란 코너 블럭 둘이 앞쪽에 오고, 노란 스티커 둘이 뒤 옆면에 나란히 서게 쥐어요. 공식 R2 D' R U2 R' D R U2 R은 아랫면을 비키는 D'와 되돌리는 D 사이에 R U2 R'를 넣은 꼴이에요. 아랫면도 돌리지만 마지막에는 아래 두 층이 모두 돌아와요.",
    chunks: [
      {
        moves: "R2 D'",
        says: "오른쪽 층을 반 바퀴 돌려 위 층 오른쪽 코너 블럭 둘을 아래로 내리고, 아랫면을 돌려 비켜요. 아래 두 층이 흐트러져요.",
      },
      {
        moves: "R U2 R'",
        says: "오른쪽 층을 올리고 윗면 반 바퀴 뒤 다시 내려 위 층 코너 블럭을 바꿔 넣어요.",
      },
      { moves: "D", says: "아랫면을 되돌려요." },
      {
        moves: "R U2 R",
        says: "오른쪽 층을 올리고 윗면 반 바퀴 뒤 오른쪽 층을 한 번 더 올려요. 처음 R2로 내린 것까지 모두 돌아와요.",
      },
    ],
    try: "U 모양이에요. 위를 보는 노란 코너 블럭 둘이 앞쪽에 있어요. 공식을 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-24",
    demo: "T 모양은 위를 보는 노란 코너 블럭 둘이 오른쪽에 오게 쥐어요. 그러면 왼쪽 두 코너 블럭의 노랑은 앞과 뒤를 봐요. 공식 r U R' U' r' F R F'는 두 덩어리예요. 앞 덩어리 r U R' U' r'은 노란 십자 공식의 가운데 덩어리 R U R' U'에서 첫 R을 두 층 r로 바꾸고 끝에 r'를 붙인 것이에요. 뒤 덩어리 F R F'는 앞면으로 흐트러뜨리고 R 한 수 뒤 F'로 되돌려요.",
    chunks: [
      {
        moves: "r U R' U' r'",
        says: "두 층 r로 시작하는 R U R' U'와 r'예요. 아래 두 층이 흐트러져요.",
      },
      {
        moves: "F R F'",
        says: "앞면을 돌리고, 오른쪽 층을 한 번 돌리고, 앞면을 되돌려요. 아래 두 층이 돌아오고 윗면이 노랗게 돼요.",
      },
    ],
    try: "T 모양이에요. 위를 보는 노란 코너 블럭 둘이 오른쪽에 있어요. 공식을 한 번 쳐 보세요.",
  },
  {
    id: "2look-oll-25",
    demo: "나비넥타이 모양은 위를 보는 노란 코너 블럭 둘이 앞-왼쪽과 뒤-오른쪽에 오고, 앞-오른쪽 코너 블럭의 노랑이 앞을 보게 쥐어요. 공식 F' r U R' U' r' F R는 바로 앞에서 배운 T 모양 공식 r U R' U' r' F R F'의 맨 끝 F'를 맨 앞으로 옮긴 것이에요.",
    chunks: [
      {
        moves: "F'",
        says: "앞면을 반대로 돌려 흐트러뜨려요. T 모양 공식의 끝에 있던 수예요.",
      },
      {
        moves: "r U R' U' r'",
        says: "T 모양 공식의 앞 덩어리 그대로예요.",
      },
      {
        moves: "F R",
        says: "T 모양 공식의 뒤 덩어리에서 F'를 뺀 것이에요. 아래 두 층이 돌아와요.",
      },
    ],
    try: "나비넥타이 모양이에요. 위를 보는 노란 코너 블럭 둘이 앞-왼쪽과 뒤-오른쪽에 있어요. 공식을 한 번 쳐 보세요.",
  },
];

const twoLookFace: Lesson = {
  id: "333-2look-face",
  size: 3,
  title: "노란 면(OLL 둘째 걸음)",
  summary:
    "노란 십자에서 위 층 코너 블럭을 돌려 윗면을 노랗게 채워요. 일곱 모양마다 공식 하나예요.",
  drill: "2look-oll",
  drillGroup: "2look-oll-corners",
  steps: [
    {
      kind: "quiz",
      // 첫 쪽은 맥락과 모든 모양 표만, 모양 이름 풀이는 다음 쪽(2026-11-29 HQ, standing-rules 1절 첫머리)
      body: "노란 십자를 만들었어요. 이제 위 층 코너 블럭을 돌려 윗면을 모두 노랗게 채워요. 윗면은 표의 일곱 모양 가운데 하나이고(이미 노랗면 건너뛰어요), 위를 보는 노란 코너 블럭 수(0·1·2개)와 옆면의 노란 스티커 자리로 알아보는데, 모양 이름은 다음 쪽에서 풀어요. 「수네」(Sune)는 공식 R U R' U R U2 R'의 외국 이름이고, 공식의 소문자(f·r·l·u·d·b)는 그 면과 붙은 가운데 층까지 두 층을 함께 돌려요.",
      setup: flip(algOf(TWO_LOOK_OLL, "2look-oll-27")),
      mask: "f2l-oll",
      sheet: "ll-2look-oll-corners",
      quiz: {
        question: "이 큐브에서 위를 보는 노란 코너 블럭은 몇 개일까요?",
        choices: ["0개", "1개", "2개"],
        answer: 1,
        why: "앞-왼쪽 코너 블럭 하나만 노랑이 위를 봐요. 하나인 모양은 수네 모양과 안티수네 모양 둘이에요.",
      },
    },
    {
      kind: "quiz",
      body: "OLL은 윗면을 노랗게 맞추는 단계를 부르는 영어 줄임말이에요. 2단계 OLL(위 층 조각의 방향을 두 번에 나눠 맞추기)의 둘째 걸음은 처음 맞추기 해법의 코너 방향과 같은 일인데, 코너 블럭을 하나씩 돌리지 않고 모양마다 공식 한 번으로 끝내요. 위를 보는 노란 코너 블럭이 하나인 모양은 둘이고, 수네의 거꾸로를 「안티수네」라고 불러요. 수네로 푸는 모양은 「수네 모양」, 안티수네로 푸는 모양은 「안티수네 모양」이에요. 나머지 다섯도 생김새를 딴 이름에 「모양」을 붙여 「H 모양」·「파이 모양」·「U 모양」·「T 모양」·「나비넥타이 모양」이라고 불러요. 파이는 그리스 글자 π예요. U 모양은 노란 스티커 둘이 한 옆면에 나란히 서 U자처럼 보여요. 다음 강에도 같은 글자가 들어간 이름이 나오는데, 그건 조각의 자리를 바꾸는 공식 이름이라 그때 따로 알려 줄게요. 위를 보는 노란 코너 블럭이 하나인 두 모양은 이렇게 갈라요. 위를 보는 노란 코너 블럭 하나를 U로 앞-왼쪽에 두었을 때, 앞-오른쪽 코너 블럭의 노랑이 앞을 보면 수네 모양이라 그대로 수네를 쳐요. 오른쪽을 보면 안티수네 모양이라 U2로 돌려 위를 보는 그 코너 블럭을 뒤-오른쪽에 두고 안티수네를 쳐요.",
      setup: flip(algOf(TWO_LOOK_OLL, "2look-oll-27")),
      mask: "f2l-oll",
      quiz: {
        question:
          "노란 코너 블럭 하나가 앞-왼쪽에서 위를 보고, 앞-오른쪽 코너 블럭의 노랑이 앞을 봐요. 무슨 모양일까요?",
        choices: ["수네 모양", "안티수네 모양", "H 모양", "파이 모양"],
        answer: 0,
        why: "앞-오른쪽 노랑이 앞을 보면 수네 모양이라 수네 공식을 해요. 뒤-오른쪽에 위를 보는 노란 코너 블럭이 있고 앞-왼쪽 노랑이 앞을 보면 안티수네 모양이에요.",
      },
    },
    ...FACE_CASES.flatMap((c) => caseSteps(TWO_LOOK_OLL, c, "oll", "f2l-oll")),
    {
      kind: "try",
      body: "노란 십자가 맞은 큐브에서 윗면을 노랗게 만들어요. 위를 보는 노란 코너 블럭 수와 옆면의 노란 스티커 자리로 일곱 모양 가운데 하나를 고르고, 그 모양의 쥐는 법대로 U로 돌려 쥔 뒤 공식을 쳐요.",
      setup: { rule: "yellow-cross-solved" },
      goal: "oll",
      mask: "f2l-oll",
    },
  ],
};

// ── PLL 첫 걸음: 코너 자리 ──

export const CORNER_CASES: CaseLesson[] = [
  {
    id: "2look-pll-headlights",
    demo: "헤드라이트를 U로 왼쪽에 두고 쥐어요. T퍼뮤 R U R' U' R' F R2 U' R' U' R U R' F'는 R U R' U'로 시작해요. 노란 십자 공식의 가운데 덩어리와 같아요. 이어 R' F로 흐트러뜨리고, 오른쪽 층과 윗면을 번갈아 친 뒤 F'로 되돌려요. 아래 두 층은 마지막 F'에서 돌아와요.",
    chunks: [
      {
        moves: "R U R' U'",
        says: "노란 십자 공식의 가운데 덩어리예요. 아래 두 층이 흐트러져요.",
      },
      {
        moves: "R' F",
        says: "오른쪽 층을 내리고 앞면을 돌려 더 흐트러뜨려요.",
      },
      {
        moves: "R2 U' R' U' R U R'",
        says: "오른쪽 층과 윗면을 번갈아 돌려 위 층 블럭을 옮겨요.",
      },
      {
        moves: "F'",
        says: "앞면을 되돌려요. 아래 두 층이 돌아오고, 위 층 오른쪽 코너 블럭 둘이 맞바뀌어 있어요.",
      },
    ],
    try: "헤드라이트가 왼쪽에 있어요. T퍼뮤를 한 번 쳐 보세요.",
  },
  {
    id: "2look-pll-diagonal",
    demo: "헤드라이트가 없으면 어느 쪽으로 쥐어도 돼요. Y퍼뮤 F R U' R' U' R U R' F' R U R' U' R' F R F'는 두 덩어리로 나뉘어요. 앞 덩어리 F R U' R' U' R U R' F'는 F로 흐트러뜨리고 F'로 되돌리는 꼴이에요. 뒤 덩어리 R U R' U' R' F R F'는 T퍼뮤처럼 R U R' U'로 시작하고 R' F R F'로 맞춰요.",
    chunks: [
      { moves: "F", says: "앞면을 돌려 흐트러뜨려요." },
      {
        moves: "R U' R' U' R U R'",
        says: "오른쪽 층과 윗면을 번갈아 돌려요.",
      },
      {
        moves: "F'",
        says: "앞면을 되돌려요. 아래 두 층은 돌아오지만 노란 십자가 잠깐 흐트러져 있어요.",
      },
      {
        moves: "R U R' U'",
        says: "노란 십자 공식의 가운데 덩어리로 다시 흐트러뜨려요.",
      },
      {
        moves: "R' F R F'",
        says: "오른쪽 층과 앞면을 번갈아 돌려 되돌려요. 윗면이 다시 노랗고, 대각선으로 놓인 위 층 코너 블럭 둘이 바뀌어 있어요.",
      },
    ],
    try: "헤드라이트가 없어요. Y퍼뮤를 한 번 쳐 보세요.",
  },
];

const twoLookCorners: Lesson = {
  id: "333-2look-corners",
  size: 3,
  title: "코너 자리(PLL 첫 걸음)",
  summary:
    "윗면이 노란 큐브에서 위 층 코너 블럭을 제자리에 넣어요. 헤드라이트 한 면은 T퍼뮤, 없으면 Y퍼뮤예요.",
  drill: "2look-pll",
  drillGroup: "2look-pll-corners",
  steps: [
    // 첫 쪽은 맥락과 모든 모양 표만, 자세한 설명은 다음 쪽(2026-11-29 HQ, standing-rules 1절 첫머리)
    {
      kind: "quiz",
      body: "윗면을 노랗게 만들었어요. 이제 PLL(Permutation of the Last Layer, 마지막 층 조각의 자리 맞추기)의 첫 걸음으로 위 층 코너 블럭을 제자리로 옮겨요. 옆면 윗줄 양 끝의 두 코너 스티커가 같은 색인 옆면을 「헤드라이트」라고 하고, 헤드라이트가 몇 면인지로 표의 셋 가운데 하나를 골라요. 「퍼뮤」는 조각의 자리를 바꾸는 공식을 부르는 말이에요(영어 permutation).",
      setup: flip(T_PERM),
      mask: "pll",
      sheet: "ll-2look-pll-corners",
      quiz: {
        question: "이 큐브에는 헤드라이트가 몇 면 있나요?",
        choices: ["네 면", "한 면", "하나도 없음"],
        answer: 1,
        why: "왼쪽 옆면 윗줄 양 끝 두 코너 스티커만 같은 색이에요. 한 면이라 T퍼뮤를 써요.",
      },
    },
    {
      kind: "quiz",
      body: "2단계 PLL은 두 걸음으로 나눠, 먼저 위 층 코너, 다음 위 층 엣지를 맞춰요. 초보자 코너 자리와 달리 코너 블럭끼리의 차례를 먼저 맞추고, 끝에 U로 돌려 제자리에 넣어요. 헤드라이트는 옆면 윗줄 양 끝의 코너 블럭 둘이 서로 바르게 이웃했다(맞춘 큐브에서 이웃한 차례 그대로)는 표시예요(자동차 앞 등 둘처럼 보여서 붙은 이름). 헤드라이트는 네 면, 한 면, 하나도 없음 셋 가운데 하나로만 생겨요. 네 면이면 이 걸음은 건너뛰고, 한 면에만 있으면 T퍼뮤, 하나도 없으면 Y퍼뮤를 써요. 공식마다 앞에 글자를 붙여 「T퍼뮤」처럼 불러요. 윗면을 노랗게 맞출 때 쓰는 모양 이름 「T 모양」·「H 모양」·「U 모양」은 이 공식들과 다른 것이에요.",
      setup: flip(T_PERM),
      mask: "pll",
      quiz: {
        question:
          "헤드라이트가 하나 있어요. T퍼뮤 한 번으로 위 층 코너를 맞추려면 헤드라이트를 어디에 둘까요?",
        choices: ["왼쪽", "오른쪽", "앞"],
        answer: 0,
        why: "T퍼뮤는 코너 블럭 가운데 오른쪽 둘을 맞바꿔요. 이미 서로 맞은 헤드라이트는 U로 돌려 건드리지 않는 왼쪽에 둬요(U는 코너 블럭끼리의 이웃 관계를 바꾸지 않아요).",
      },
    },
    {
      kind: "find",
      body: "T퍼뮤는 위 층 코너 가운데 앞-오른쪽과 뒤-오른쪽 둘만 맞바꿔요. 위 층 엣지 블럭은 위-왼쪽과 위-오른쪽 둘을 맞바꾸는데, 엣지 자리는 다음 강에서 맞추니 지금은 코너 자리만 봐요. 공식마다 바꾸는 자리가 달라 헤드라이트를 두는 곳도 달라요. T퍼뮤가 맞바꿀 코너 블럭 둘(노랑-주황이 붙은 것)을 눌러 보세요.",
      setup: flip(T_PERM),
      mask: "pll",
      find: { piece: "corner", has: ["D", "L"] },
      count: 2,
    },
    ...caseSteps(
      TWO_LOOK_PLL,
      CORNER_CASES[0] as CaseLesson,
      "yellow-corners",
      "pll",
    ),
    {
      kind: "quiz",
      body: "어느 옆면에도 헤드라이트가 없으면 대각선으로 놓인 코너 블럭 둘을 바꿔요.",
      setup: flip(Y_PERM),
      mask: "pll",
      quiz: {
        question: "헤드라이트가 하나도 없어요. 무엇을 할까요?",
        choices: ["Y퍼뮤 한 번", "T퍼뮤 한 번", "이 걸음을 건너뛰어요"],
        answer: 0,
        why: "헤드라이트가 없으면 대각선으로 놓인 코너 블럭 둘이 바뀐 거예요. Y퍼뮤가 대각선 둘을 바꿔요.",
      },
    },
    ...caseSteps(
      TWO_LOOK_PLL,
      CORNER_CASES[1] as CaseLesson,
      "yellow-corners",
      "pll",
    ),
    {
      kind: "quiz",
      body: "네 옆면 모두 헤드라이트면 위 층 코너는 이미 서로 맞아요. 이 걸음은 건너뛰고 다음 강의 엣지 걸음으로 가요. T퍼뮤나 Y퍼뮤를 친 뒤에도 네 면 모두 헤드라이트가 돼요. 그때 위 층 코너 블럭이 제자리가 아닌 곳에 와 있으면 U를 한 번씩 쳐서 위 층 코너 블럭이 모두 제자리에 드는 곳에서 멈춘 뒤 엣지 걸음으로 가요(많아야 세 번).",
      setup: flip(algOf(TWO_LOOK_PLL, "2look-pll-ua")),
      mask: "pll",
      quiz: {
        question: "네 면 모두 헤드라이트예요. 다음은?",
        choices: ["T퍼뮤", "이 걸음은 건너뛰고 엣지 공식"],
        answer: 1,
        why: "위 층 코너 넷이 서로 맞았으니 위 층 엣지만 남았어요.",
      },
    },
    {
      kind: "try",
      body: "윗면이 노란 큐브에서 위 층 코너 블럭을 제자리에 넣어요. 헤드라이트가 한 면이면 U로 왼쪽에 두고 T퍼뮤, 없으면 Y퍼뮤, 네 면이면 공식 없이, 끝에 U로 코너 블럭을 제자리에 맞춰요.",
      setup: { rule: "yellow-face-solved" },
      goal: "yellow-corners",
      mask: "pll",
    },
  ],
};

// ── PLL 둘째 걸음: 엣지 자리 ──

const U_GRIP =
  "위 층 엣지 블럭까지 모두 제자리인 옆면을 뒤에 둬요(그 옆면이 오른쪽이면 y', 왼쪽이면 y, 앞이면 y2로 쥐어요).";

export const EDGE_CASES: CaseLesson[] = [
  {
    id: "2look-pll-ua",
    demo: `${U_GRIP} 그러면 앞 엣지 블럭의 제자리가 오른쪽이에요. Ua퍼뮤 M2 U M U2 M' U M2는 M2로 열고 M2로 닫아요. 가운데 U M U2 M' U도 U로 시작해 U로 끝나고, M과 M'가 U2를 감싸요.`,
    chunks: [
      {
        moves: "M2",
        says: "가운데 층을 반 바퀴 돌려요. 위 층 앞·뒤 엣지 블럭이 아래로 내려가고 아래 층 엣지 블럭 둘이 올라와요.",
      },
      {
        moves: "U M U2 M' U",
        says: "윗면과 가운데 층을 번갈아 돌려 엣지 블럭을 옮겨요.",
      },
      {
        moves: "M2",
        says: "가운데 층을 반 바퀴 되돌려요. 아래 두 층이 돌아오고, 위 층 엣지 블럭 셋이 돌아가 제자리에 들어요.",
      },
    ],
    try: "다 맞은 옆면이 뒤에 있고, 앞 엣지 블럭의 제자리가 오른쪽이에요. Ua퍼뮤를 한 번 쳐 보세요.",
  },
  {
    id: "2look-pll-ub",
    demo: `${U_GRIP} 그러면 앞 엣지 블럭의 제자리가 왼쪽이에요. Ub퍼뮤 M2 U' M U2 M' U' M2는 Ua퍼뮤의 U를 모두 U'로 바꾼 것이에요(U2는 그대로). 엣지 블럭 셋이 반대쪽으로 돌아가요.`,
    chunks: [
      { moves: "M2", says: "가운데 층을 반 바퀴 돌려 흐트러뜨려요." },
      {
        moves: "U' M U2 M' U'",
        says: "Ua퍼뮤의 가운데 덩어리에서 U를 U'로 바꾼 것이에요.",
      },
      {
        moves: "M2",
        says: "가운데 층을 반 바퀴 되돌려요. 아래 두 층이 돌아와요.",
      },
    ],
    try: "다 맞은 옆면이 뒤에 있고, 앞 엣지 블럭의 제자리가 왼쪽이에요. Ub퍼뮤를 한 번 쳐 보세요.",
  },
  {
    id: "2look-pll-h",
    demo: "맞은편 엣지 블럭끼리 바뀐 모양은 어느 쪽에서 봐도 같아서 쥐는 그대로 쳐요. H퍼뮤 M2 U M2 U2 M2 U M2는 M2 U M2를 두 번 치고 그 사이에 U2를 넣은 꼴이에요.",
    chunks: [
      {
        moves: "M2 U M2",
        says: "가운데 층 반 바퀴, 윗면, 가운데 층 반 바퀴예요. 아래 두 층은 흐트러진 채 남아요.",
      },
      { moves: "U2", says: "윗면을 반 바퀴 돌려요." },
      {
        moves: "M2 U M2",
        says: "같은 덩어리를 한 번 더 쳐요. 아래 두 층이 돌아오고, 맞은편 엣지 블럭끼리 자리가 바뀌어 있어요.",
      },
    ],
    try: "앞·뒤 엣지 블럭끼리, 왼쪽·오른쪽 엣지 블럭끼리 바뀌었어요. H퍼뮤를 한 번 쳐 보세요.",
  },
  {
    id: "2look-pll-z",
    alg: Z_PERM_AUF,
    demo: "이웃한 엣지 블럭끼리 두 쌍이 바뀐 모양은 바뀐 두 쌍이 앞·왼쪽 엣지 블럭끼리와 오른쪽·뒤 엣지 블럭끼리가 되게 쥐어요(앞·오른쪽끼리 바뀌었으면 y 한 번). Z퍼뮤 M' U M2 U M2 U M' U2 M2는 M'로 열고, M2와 U를 번갈아 친 뒤, 다시 M'와 M2로 닫아요. 그렇게 쥐면 공식 뒤에 U' 하나가 더 필요해요.",
    chunks: [
      {
        moves: "M' U",
        says: "가운데 층을 반대로 돌리고 윗면을 돌려 흐트러뜨려요.",
      },
      {
        moves: "M2 U M2 U",
        says: "가운데 층 반 바퀴와 윗면을 번갈아 두 번 쳐요.",
      },
      {
        moves: "M' U2 M2",
        says: "처음처럼 M'로 돌리고, 윗면 반 바퀴 뒤 M2로 가운데 층을 마저 돌려요. 아래 두 층이 돌아와요.",
      },
      {
        moves: "U'",
        says: "윗면을 돌려 위 층 블럭을 옆 센터 블럭에 맞춰요.",
      },
    ],
    try: "바뀐 두 쌍이 앞·왼쪽과 오른쪽·뒤에 있어요. Z퍼뮤와 U'를 쳐 보세요.",
  },
];

const twoLookEdges: Lesson = {
  id: "333-2look-edges",
  size: 3,
  title: "엣지 자리(PLL 둘째 걸음)",
  summary:
    "위 층 코너 블럭이 맞은 큐브에서 엣지 블럭을 제자리에 넣어 끝내요. 네 모양마다 퍼뮤 하나예요.",
  drill: "2look-pll",
  drillGroup: "2look-pll-edges",
  steps: [
    {
      kind: "quiz",
      body: "위 층 코너 블럭을 제자리에 넣었어요. 이제 마지막 걸음, 위 층 엣지 블럭을 제자리로 옮겨요. 「퍼뮤」는 조각의 자리를 바꾸는 공식을 부르는 말이에요(영어 permutation). 엣지 블럭이 어떻게 자리를 바꿨는지(셋이 돌았나, 맞은편끼리인가, 이웃끼리 두 쌍인가)로 표의 네 모양 가운데 하나를 고르고, 다 맞았으면 끝이에요. 공식에 나오는 M은 L과 R 사이 가운데 층을 L과 같은 쪽으로 돌려요(M'는 거꾸로, M2는 반 바퀴).",
      setup: flip(algOf(TWO_LOOK_PLL, "2look-pll-h")),
      mask: "pll",
      sheet: "ll-2look-pll-edges",
      quiz: {
        question:
          "앞·뒤 엣지 블럭끼리, 왼쪽·오른쪽 엣지 블럭끼리 바뀌었어요. 한 번 쳐서 다 맞추려면 어느 공식을 쓸까요?",
        choices: [
          "Ua퍼뮤·Ub퍼뮤(셋 돌리기)",
          "H퍼뮤(맞은편끼리)",
          "Z퍼뮤(이웃끼리)",
        ],
        answer: 1,
        why: "맞은편끼리 두 쌍이 바뀌면 H퍼뮤예요.",
      },
    },
    ...EDGE_CASES.flatMap((c) => caseSteps(TWO_LOOK_PLL, c, "ll", "pll")),
    {
      kind: "try",
      body: "위 층 코너 블럭이 맞은 큐브에서 엣지 블럭을 제자리에 넣어 끝내요. 셋이 돌았으면 다 맞은 옆면을 뒤에 두고 앞 엣지 블럭의 제자리가 오른쪽이면 Ua퍼뮤, 왼쪽이면 Ub퍼뮤, 맞은편끼리면 H퍼뮤, 이웃끼리 두 쌍이면 Z퍼뮤를 쳐요.",
      setup: { rule: "corners-placed" },
      goal: "ll",
      mask: "pll",
    },
  ],
};

/** 걸음마다의 강(해법 카드 띠 칸과 1:1, solve-map.ts) */
export const TWO_LOOK_STEP_LESSONS = {
  cross: twoLookCross.id,
  face: twoLookFace.id,
  corners: twoLookCorners.id,
  edges: twoLookEdges.id,
} as const;

export const TWO_LOOK_LL: Course = {
  id: "333-2look",
  size: 3,
  // 해법 카드 이름과 같다(2026-11-29 사용자가 「마지막 층을 공식으로」를 되돌림, docs/47 16-39)
  title: "2단계 OLL·PLL",
  summary:
    "흰 십자와 F2L로 아래 두 층을 맞춘 뒤, 마지막 층을 2단계 OLL·PLL 공식 16개로 네 걸음에 끝내요. CFOP로 가는 다리예요.",
  lessons: [intro, twoLookCross, twoLookFace, twoLookCorners, twoLookEdges],
};
