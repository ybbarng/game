/*
 * 하트 배우기 「옵션 규칙」 단원(docs/60-curriculum-hearts.md 입문 5): 옵션 화면에서 고를 수 있는 규칙마다 기본 규칙과 무엇이
 * 달라지는지. 문제의 손패·턴·점수는 그 옵션을 켠 게임을 엔진으로 두어 골랐다(`option-lessons.test.ts` `ORIGINS`).
 */
import { copula, ro, subj } from "@/lib/josa";

import {
  type OptionConcept,
  type OptionProblem,
  optionChoices,
} from "./option-quiz";
import {
  boardFrom,
  type FourSeats,
  type ScoreBoard,
  signedPoints,
  type Taken,
} from "./score-quiz";
import type { HeartsLesson } from "./tutorial";
import { SEAT_NAMES, toScenario } from "./tutorial-tricks";

type Step = HeartsLesson["steps"][number];

/* ---------- 문제 ---------- */

const NONE: Taken = { hearts: 0, queen: false };
const ALL: Taken = { hearts: 13, queen: true };
const eaten = (...seats: FourSeats<Taken>) =>
  boardFrom(seats, (taken) => ({ taken }));
const withBefore = (board: ScoreBoard, before: FourSeats<number>) =>
  boardFrom(board, (row, seat) => ({ ...row, before: before[seat] as number }));
const totals = (seats: FourSeats<number>) =>
  boardFrom(seats, (after) => ({ after }));

export type OptionGroup =
  | "pass"
  | "break"
  | "queen"
  | "first"
  | "moonSelf"
  | "moonOff"
  | "jack"
  | "jackMoon"
  | "end";

export const OPTION_PROBLEMS: Record<OptionGroup, readonly OptionProblem[]> = {
  pass: [
    {
      rules: { passing: "left" },
      asked: { kind: "pass", rounds: [3, 4] },
      concept: "passLeft",
      wrongs: ["네 번째 판에 쉬는 것은 그대로다"],
    },
    {
      rules: { passing: "none" },
      asked: { kind: "pass", rounds: [1, 2] },
      concept: "passNone",
      wrongs: ["첫 판만 넘기지 않는다"],
    },
  ],
  break: [
    {
      rules: { heartsBreak: false },
      asked: {
        kind: "play",
        scene: { leader: 0, plays: [], hand: ["C4", "C6", "C7", "H4", "H5"] },
      },
      concept: "breakOff",
      wrongs: ["하트부터 내야 한다"],
    },
    {
      rules: { heartsBreak: false },
      asked: {
        kind: "play",
        scene: {
          leader: 3,
          plays: ["C9"],
          hand: ["C4", "CA", "H3", "H5", "H8", "H10"],
        },
      },
      concept: "breakFollow",
      wrongs: ["하트부터 내야 한다"],
    },
  ],
  queen: [
    {
      rules: { queenBreaksHearts: true },
      asked: {
        kind: "play",
        scene: { leader: 0, plays: [], hand: ["S4", "SQ", "C8", "HJ", "HK"] },
      },
      concept: "queenWait",
      wrongs: ["하트를 깨려면 ♠Q부터 내야 한다"],
    },
    {
      rules: { queenBreaksHearts: true },
      asked: {
        kind: "play",
        scene: {
          leader: 0,
          plays: [],
          hand: ["D6", "DQ", "CQ", "HQ", "HK"],
          queenOut: true,
        },
      },
      concept: "queenOut",
      wrongs: ["하트부터 내야 한다"],
    },
  ],
  first: [
    {
      rules: { firstTrickPoints: true },
      asked: {
        kind: "play",
        scene: {
          leader: 1,
          plays: ["C2", "C9", "C5"],
          first: true,
          hand: [
            "C3",
            "CJ",
            "D5",
            "DJ",
            "DK",
            "S7",
            "S8",
            "SJ",
            "SQ",
            "SA",
            "H10",
            "HQ",
            "HK",
          ],
        },
      },
      concept: "firstFollow",
      wrongs: ["아무 카드나 낼 수 있다"],
    },
    {
      rules: { firstTrickPoints: true },
      asked: {
        kind: "play",
        scene: {
          leader: 1,
          plays: ["C2", "C7", "CJ"],
          first: true,
          hand: [
            "D3",
            "D4",
            "D5",
            "DJ",
            "S7",
            "S8",
            "S9",
            "SJ",
            "SQ",
            "H4",
            "H7",
            "HJ",
            "HK",
          ],
        },
      },
      concept: "firstAny",
      wrongs: ["첫 턴에 하트만 풀린다"],
    },
  ],
  moonSelf: [
    {
      rules: { moon: "self" },
      asked: {
        kind: "sum",
        board: withBefore(eaten(ALL, NONE, NONE, NONE), [57, 9, 4, 8]),
      },
      concept: "moonSelf",
      wrongs: ["문 슛을 하면 26점을 받는다"],
    },
    {
      rules: { moon: "self" },
      asked: {
        kind: "sum",
        board: withBefore(eaten(NONE, ALL, NONE, NONE), [28, 21, 8, 21]),
      },
      concept: "moonSelfOther",
      wrongs: ["남이 문 슛을 해도 26점을 뺀다"],
    },
    {
      rules: { moon: "self" },
      asked: {
        kind: "sum",
        board: withBefore(
          boardFrom([-26, 0, 0, 0], (points) => ({ points })),
          [14, 22, 15, 27],
        ),
      },
      concept: "belowZero",
      wrongs: ["빼야 할 점수를 더한다"],
    },
  ],
  moonOff: [
    {
      rules: { moon: "off" },
      asked: { kind: "points", board: eaten(NONE, ALL, NONE, NONE) },
      concept: "moonOff",
      wrongs: ["문 슛이 없으면 모두 먹은 사람이 26점을 뺀다"],
    },
  ],
  jack: [
    {
      rules: { jackOfDiamonds: true },
      asked: {
        kind: "taker",
        scene: { leader: 2, plays: ["D10", "DA", "DQ", "DJ"] },
      },
      concept: "jackTaker",
    },
    {
      rules: { jackOfDiamonds: true },
      asked: {
        kind: "round",
        board: eaten(
          { hearts: 8, queen: false, jack: true },
          { hearts: 4, queen: false, jack: false },
          { hearts: 0, queen: true, jack: false },
          { hearts: 1, queen: false, jack: false },
        ),
      },
      concept: "jack",
      wrongs: ["◆J를 먹으면 먹은 하트를 세지 않는다"],
    },
  ],
  jackMoon: [
    {
      rules: { jackOfDiamonds: true },
      asked: {
        kind: "round",
        board: eaten(
          { ...NONE, jack: true },
          { ...ALL, jack: false },
          { ...NONE, jack: false },
          { ...NONE, jack: false },
        ),
      },
      concept: "jackMoonOther",
      tells: ["jack"],
      wrongs: ["◆J를 놓치면 문 슛이 아니다"],
    },
    {
      rules: { jackOfDiamonds: true },
      asked: {
        kind: "round",
        board: eaten(
          { ...ALL, jack: true },
          { ...NONE, jack: false },
          { ...NONE, jack: false },
          { ...NONE, jack: false },
        ),
      },
      concept: "jackMoonMine",
      tells: ["jack"],
      wrongs: ["◆J를 먹은 사람은 26점에서 10점을 뺀다"],
    },
  ],
  end: [
    {
      rules: { endScore: 50 },
      asked: { kind: "end", board: totals([60, 26, 32, 38]) },
      concept: "endShort",
      also: "나만 빠지고 이어서 해요",
    },
    {
      rules: { endScore: 150 },
      asked: { kind: "end", board: totals([24, 70, 110, 30]) },
      concept: "endLong",
      also: "서연만 빠지고 이어서 해요",
    },
  ],
};

/* ---------- 물음 ---------- */

/** 바꾼 옵션을 알리는 첫 문장(문제의 조건이다) */
export function settingText({ rules }: OptionProblem): string {
  if (rules.passing === "left")
    return "카드 넘기기를 「늘 왼쪽」으로 정한 게임이에요.";
  if (rules.passing) return "카드 넘기기를 「안 넘김」으로 정한 게임이에요.";
  if (rules.heartsBreak === false) return "하트 깨기를 끈 게임이에요.";
  if (rules.queenBreaksHearts)
    return "스페이드 Q가 나와도 하트가 깨지게 정한 게임이에요.";
  if (rules.firstTrickPoints)
    return "첫 턴에 하트와 스페이드 Q를 낼 수 있게 정한 게임이에요.";
  if (rules.moon === "self")
    return "문 슛을 「내 점수 −26」으로 정한 게임이에요.";
  if (rules.moon) return "문 슛을 「없음」으로 정한 게임이에요.";
  if (rules.jackOfDiamonds) return "다이아몬드 J 옵션을 켠 게임이에요.";
  return `${rules.endScore}점에 끝나게 정한 게임이에요.`;
}

const RULE_TEXT: Partial<Record<OptionConcept, string>> = {
  jack: "다이아몬드 J를 먹은 사람은 10점을 빼요.",
};

function questionOf(problem: OptionProblem): string {
  const { asked, tells = [] } = problem;
  const parts = [
    settingText(problem),
    ...tells.flatMap((t) => RULE_TEXT[t] ?? []),
  ];
  switch (asked.kind) {
    case "pass":
      parts.push(
        asked.rounds[0] === 1
          ? "첫 판과 두 번째 판에는 카드를 어느 쪽으로 넘길까요?"
          : "세 번째 판과 네 번째 판에는 카드를 어느 쪽으로 넘길까요?",
      );
      break;
    case "play": {
      const { scene } = asked;
      if (scene.first) parts.push("첫 턴이고 내 차례예요.");
      else {
        parts.push(
          scene.plays.length === 0
            ? "내가 선이에요."
            : `${subj(SEAT_NAMES[scene.leader] as string)} 선인 턴이고 내 차례예요.`,
          scene.queenOut
            ? "앞 턴까지 점수 카드는 스페이드 Q만 나왔어요."
            : "앞 턴까지 점수 카드는 한 장도 나오지 않았어요.",
        );
      }
      parts.push("낼 수 있는 카드는?");
      break;
    }
    case "taker":
      parts.push("이 턴에 나온 다이아몬드 J의 −10점은 누가 받을까요?");
      break;
    case "points":
      parts.push("판이 끝났어요. 네 사람은 이 판에서 몇 점씩 받을까요?");
      break;
    case "round":
      parts.push("판이 끝났어요. 내가 이 판에서 받는 점수는 몇 점일까요?");
      break;
    case "sum":
      parts.push("판이 끝났어요. 내 점수는 이제 몇 점일까요?");
      break;
    case "end":
      parts.push("판이 끝나고 점수를 더했어요. 게임은 어떻게 될까요?");
  }
  return parts.join(" ");
}

/* ---------- 풀이 ---------- */

function explainOption({ asked, concept }: OptionProblem, right: string) {
  const board = "board" in asked ? asked.board : undefined;
  const before = (board?.[0].before ?? 0) as number;
  switch (concept) {
    case "passLeft":
      return "「늘 왼쪽」이면 어느 판이든 왼쪽 사람에게 3장을 넘겨요. 맞은편으로 넘기는 판도, 넘기지 않고 쉬는 판도 없어요.";
    case "passNone":
      return "「안 넘김」이면 첫 판부터 끝까지 한 번도 넘기지 않아요. 판마다 받은 13장으로 바로 시작해요.";
    case "breakOff":
      return `하트 깨기를 끄면 하트가 한 장도 나오지 않았어도 하트로 턴을 시작할 수 있어요. 그래서 ${right} 낼 수 있어요.`;
    case "breakFollow":
      return `하트 깨기를 꺼도 따라 내기는 그대로예요. 손에 클로버가 있으니 ${right}만 낼 수 있어요.`;
    case "queenWait":
      return `스페이드 Q가 아직 내 손에 있고 하트도 나오지 않았으니 하트는 깨지지 않았어요. 하트로 턴을 시작할 수 없어서 ${right}만 낼 수 있어요.`;
    case "queenOut":
      return `앞에서 스페이드 Q가 나왔으니 하트가 깨졌어요. 하트로도 턴을 시작할 수 있어서 ${right} 낼 수 있어요.`;
    case "firstFollow":
      return `이 옵션을 켜도 따라 내기는 그대로예요. 손에 클로버가 있으니 ${right}만 낼 수 있어요.`;
    case "firstAny":
      return `손에 클로버가 없으니 아무 카드나 버릴 수 있어요. 기본 규칙과 달리 첫 턴에도 하트와 스페이드 Q를 버릴 수 있어서 ${right} 낼 수 있어요.`;
    case "moonSelf":
      return `내가 하트 13장과 스페이드 Q를 모두 먹었으니 문 슛이에요. 내 점수에서 26점을 빼서 ${before} − 26 = ${copula(right)}.`;
    case "moonSelfOther":
      return `민준이 문 슛을 했으니 민준의 점수에서 26점을 빼요. 기본 규칙과 달리 다른 세 사람은 26점을 받지 않아요. 그래서 내 점수는 ${right} 그대로예요.`;
    case "belowZero":
      return `이 판에서 26점을 빼요. ${before} − 26 = ${copula(right)}. 점수는 0점에서 멈추지 않고 그 아래로도 내려가요.`;
    case "moonOff":
      return "문 슛이 없는 게임이라 먹은 만큼 받아요. 하트 13장과 스페이드 Q를 모두 먹은 민준이 13 + 13 = 26점을 받고, 다른 세 사람은 0점이에요.";
    case "jackTaker":
      return `다이아몬드 턴에서 가장 높은 다이아몬드 A를 낸 ${subj(right)} 이 턴을 먹어요. 다이아몬드 J도 함께 먹으니 −10점은 ${right}의 것이에요. 다이아몬드 J를 낸 민준은 받지 않아요.`;
    case "jack": {
      const hearts = board?.[0].taken?.hearts ?? 0;
      return `하트 ${hearts}장을 먹어 ${hearts}점이고, 다이아몬드 J를 먹었으니 거기서 10점을 빼요. ${hearts} − 10 = ${copula(right)}.`;
    }
    case "jackMoonOther":
      return `민준이 하트 13장과 스페이드 Q를 모두 먹었으니 다이아몬드 J가 없어도 문 슛이에요. 나는 26점을 받고, 다이아몬드 J를 먹었으니 10점을 빼요. 26 − 10 = ${copula(right)}.`;
    case "jackMoonMine":
      return `내가 문 슛을 했으니 하트와 스페이드 Q로 받는 점수는 0점이에요. 다이아몬드 J도 먹었으니 거기서 10점을 빼요. 0 − 10 = ${copula(right)}.`;
    case "endShort": {
      const top = Math.max(...(board ?? []).map((row) => row.after ?? 0));
      return `내 점수가 ${ro(signedPoints(top))} 50점을 넘었어요. 100점에 못 미쳐도 이 게임은 여기서 끝나요. 점수가 가장 낮은 민준이 이겨요.`;
    }
    case "endLong": {
      return `점수가 가장 높은 서연의 점수도 150점에 못 미쳐요. 100점을 넘었어도 이 게임은 끝나지 않아요.`;
    }
  }
}

/** 퀴즈 쪽 → 문제(시험이 쓴다) */
export const OPTION_STEP_DATA = new Map<Step, OptionProblem>();

function quizStep(problem: OptionProblem): Step {
  const { asked } = problem;
  const choices = optionChoices(problem);
  const step: Step = {
    kind: "quiz",
    question: questionOf(problem),
    ...("scene" in asked ? { scene: toScenario(asked.scene) } : {}),
    ...("board" in asked
      ? { scene: { phase: "play" as const, hands: [], board: asked.board } }
      : {}),
    ...choices,
    // 식은 앞뒤 수와 갈라 줄을 바꾸지 않는다
    explain: explainOption(
      problem,
      choices.options[choices.answer] as string,
    ).replace(/ ([−+=]) /g, "\u00a0$1\u00a0"),
  };
  OPTION_STEP_DATA.set(step, problem);
  return step;
}

const quizzes = (group: OptionGroup) => OPTION_PROBLEMS[group].map(quizStep);

/* ---------- 단원 ---------- */

export const optionLesson = (): HeartsLesson => ({
  id: "options",
  title: "옵션 규칙",
  summary: "하트 첫 화면에서 바꿀 수 있는 규칙과, 바꾸면 달라지는 점",
  steps: [
    {
      kind: "explain",
      title: "규칙을 바꿔서 하기",
      body: [
        "하트는 모이는 사람들마다 규칙이 조금씩 달라요. 이 사이트에서는 하트 첫 화면의 **옵션**에서 규칙을 바꿀 수 있어요.",
        "지금까지 배운 규칙은 윈도우에 들어 있던 하트의 규칙이에요. 이것을 **기본 규칙**이라고 할게요.",
        "바꿀 수 있는 것은 카드 넘기기, 하트 깨기, 스페이드 Q가 나와도 하트가 깨지는지, 첫 턴에 낼 수 있는 카드, 문 슛, 다이아몬드 J, 게임이 끝나는 점수예요.",
        "하나를 바꿔도 나머지는 기본 규칙 그대로예요. 하나씩 볼게요.",
      ],
    },
    {
      kind: "explain",
      title: "카드 넘기기",
      body: [
        "기본 규칙은 왼쪽 → 오른쪽 → 맞은편 → 안 넘김을 네 판마다 되풀이해요.",
        "**「늘 왼쪽」**으로 바꾸면 모든 판에서 왼쪽 사람에게 3장을 넘겨요.",
        "**「안 넘김」**으로 바꾸면 어느 판에도 넘기지 않아요. 나쁜 카드를 받아도 그대로 들고 시작해요.",
      ],
    },
    ...quizzes("pass"),
    {
      kind: "explain",
      title: "하트 깨기 끄기",
      body: [
        "기본 규칙에서는 하트가 깨지기 전에 하트로 턴을 시작할 수 없어요.",
        "하트 깨기를 끄면 하트가 한 장도 나오지 않았어도 **선이 하트를 낼 수 있어요**.",
        "달라지는 것은 선일 때뿐이에요. 선이 낸 무늬를 따라 내는 규칙은 그대로예요. 첫 턴을 클로버 2로 시작하는 것도 그대로예요.",
      ],
    },
    ...quizzes("break"),
    {
      kind: "explain",
      title: "스페이드 Q로 하트 깨기",
      body: [
        "기본 규칙에서는 스페이드 Q가 나와도 하트가 깨지지 않아요. 하트가 나와야 깨져요.",
        "이 옵션을 켜면 하트와 스페이드 Q 가운데 **하나만 나와도** 하트가 깨져요. 다음 턴부터는 하트로 시작할 수 있어요.",
        "누군가 스페이드 Q를 손에 쥐고 있는 것만으로는 깨지지 않아요. 그 카드를 내야 깨져요.",
        "하트 깨기를 끈 게임에서는 처음부터 하트로 시작할 수 있으니, 이 옵션을 켜도 달라지는 것이 없어요.",
      ],
    },
    ...quizzes("queen"),
    {
      kind: "explain",
      title: "첫 턴에 하트와 스페이드 Q",
      body: [
        "기본 규칙에서는 첫 턴에 클로버가 없어도 하트와 스페이드 Q를 버릴 수 없어요.",
        "이 옵션을 켜면 클로버가 없는 사람은 **첫 턴부터** 하트와 스페이드 Q를 버릴 수 있어요.",
        "클로버가 있는 사람은 그대로 클로버를 내야 해요.",
      ],
    },
    ...quizzes("first"),
    {
      kind: "explain",
      title: "문 슛: 내 점수 −26",
      body: [
        "기본 규칙에서는 문 슛을 한 사람이 0점을 받고, 다른 세 사람이 26점씩 받아요.",
        "**「내 점수 −26」**으로 바꾸면 문 슛을 한 사람의 점수에서 26점을 빼요. 다른 세 사람은 이 판에서 0점을 받아요.",
        "지난 판까지의 점수가 26점보다 낮았다면 0점 아래로 내려가요. 하트는 점수가 낮을수록 좋으니 0점보다 더 좋은 점수예요.",
      ],
    },
    ...quizzes("moonSelf"),
    {
      kind: "explain",
      title: "문 슛: 없음",
      body: [
        "**「없음」**으로 바꾸면 하트 13장과 스페이드 Q를 모두 먹어도 문 슛으로 치지 않아요. 여느 판처럼 저마다 먹은 만큼 점수를 받아요.",
      ],
    },
    ...quizzes("moonOff"),
    {
      kind: "explain",
      title: "다이아몬드 J",
      body: [
        "기본 규칙에서 다이아몬드 J는 점수가 없는 카드예요.",
        "이 옵션을 켜면 다이아몬드 J를 **먹은 사람**은 그 판의 점수에서 **10점을 빼요**. 점수를 깎아 주니 피하지 않고 먹고 싶은 카드가 돼요.",
        "먹은 하트와 스페이드 Q의 점수는 그대로 세고, 거기서 10점을 빼요. 그래서 한 판의 점수가 0점보다 낮을 수도 있어요.",
      ],
    },
    ...quizzes("jack"),
    {
      kind: "explain",
      title: "다이아몬드 J와 문 슛",
      body: [
        "문 슛에는 다이아몬드 J가 필요 없어요. 하트 13장과 스페이드 Q만 모두 먹으면 문 슛이에요.",
        "문 슛이 나온 판에도 다이아몬드 J를 먹은 사람은 10점을 빼요. 문 슛을 한 사람이 먹었어도, 다른 사람이 먹었어도 같아요.",
      ],
    },
    ...quizzes("jackMoon"),
    {
      kind: "explain",
      title: "게임이 끝나는 점수",
      body: [
        "기본 규칙에서는 판이 끝났을 때 누군가 100점 이상이면 게임이 끝나요.",
        "이 점수를 **50점**이나 **150점**으로 바꿀 수 있어요. 50점이면 게임이 짧아지고, 150점이면 길어져요.",
        "점수가 가장 낮은 사람이 이기는 것은 그대로예요.",
        "바꿀 수 있는 규칙은 여기까지예요. 다음 단원부터는 다시 기본 규칙으로 배워요.",
      ],
    },
    ...quizzes("end"),
  ],
});
