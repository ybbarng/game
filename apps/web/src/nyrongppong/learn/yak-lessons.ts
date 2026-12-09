/*
 * 나이롱뽕 배우기 「약일까?」 단원(docs/60-curriculum-nyrongppong.md 2절 N3, 4절 ③).
 * 내 손패를 보고 지금 낼 수 있는 약과 점수를 고르는 문제 묶음이다. 약이 아니거나 낼 수 없는 때도 섞는다.
 * 그림은 화투패 익히기와 같은 카드 그림(`HwatuPicture`)이고, 내 손패 줄(뽕한 뒤라면 내 뽕 묶음 줄)을 둔다.
 * - 정답은 yak-quiz.ts의 판정(`yakAnswer`)이 정한다. 모든 개념을 아는 판정은 엔진으로 약 내기를 해 본 결과와 같다.
 * - 글 속 숫자는 근거 항목(`YakFact`)이 채운다. 시험(yak-lessons.test.ts)이 따로 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import { handSum } from "@game/nyrongppong-engine";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj, subj, topic, wa } from "@/lib/josa";

import {
  LINE_CONCEPTS,
  NO_YAK,
  sceneOf,
  toldYak,
  type Verdict,
  verdictText,
  YAK_LINES,
  type YakConcept,
  type YakFact,
  type YakQuiz,
  type YakScene,
  type YakSpec,
  yakAnswer,
  yakFact,
} from "./yak-quiz";

/** 설명·퀴즈만 있는 단원(그림은 카드 그림) */
export interface YakLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: YakFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const YAK_STEP_FACTS = new Map<Explain | Quiz, YakFact[]>();
/** 퀴즈 단계의 판정 자료(정답을 정한 것과 같은 판정으로 시험한다) */
export const YAK_STEP_QUIZ = new Map<Quiz, YakQuiz>();
/** 설명 쪽 그림의 장면(시험이 판에서 나올 수 있는 꼴인지 본다) */
export const YAK_EXPLAIN_SCENES = new Map<Explain, YakScene>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: YakFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldYak(fact);
  });
  YAK_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

const row = (label: string, ids: readonly string[]): PictureRow => ({
  label,
  cards: ids.map((id) => ({ id })),
});

/** 손패 그림: 내 손패 줄, 뽕한 뒤라면 내 뽕 묶음 줄 */
export function yakPicture(scene: YakScene): HwatuPicture {
  return {
    rows: [
      row("내 손패", scene.hand),
      ...(scene.meld ? [row("내 뽕", scene.meld)] : []),
    ],
  };
}

/* ───────────────────────── 글 조각 ───────────────────────── */

/** 물음: 손패가 된 때를 밝히고 지금 낼 수 있는 약을 묻는다 */
function questionOf(scene: YakScene, say: Say): string {
  const size = say(yakFact.size());
  const ask = "지금 약을 내면 어떤 약으로 몇 점을 받을까요?";
  switch (scene.timing) {
    case "drawn":
      return `더미에서 카드를 가져와 내 손패가 ${subj(size)} 됐어요. ${ask}`;
    case "dealer":
      return `내가 **선**이라 처음부터 손패 ${obj(size)} 받았어요. 아직 아무도 카드를 버리지 않았어요. ${ask}`;
    case "afterPpong":
      return `남이 버린 카드로 **뽕**을 불러 내 짝과 함께 내려놓았어요. 이제 손패에서 카드를 버릴 차례예요. ${ask}`;
  }
}

/** 풀이 첫머리: 그 문제가 가르치는 개념 */
function hintOf(concept: YakConcept, say: Say): string {
  switch (concept) {
    case "ttoi-pairs":
    case "ttoi-triples":
      return `${copula(say(yakFact.rule("ttoi")))}.`;
    case "four-pair":
      return `${copula(say(yakFact.rule("fourPair")))}. 같은 달 ${obj(say(yakFact.count("four")))} 짝으로 나눠 또이또이로 세지 않아요.`;
    case "four-needs-four":
      return `네 장 또이는 같은 달 ${wa(say(yakFact.count("four")))} 다른 달 짝이어야 해요. 같은 달 ${wa(say(yakFact.count("triple")))} 짝으로는 네 장 또이가 아니에요.`;
    case "four-needs-pair":
      return `네 장 또이는 나머지 ${say(yakFact.count("pair"))}도 같은 달이어야 해요.`;
    case "straight":
      return `${copula(say(yakFact.rule("straight")))}.`;
    case "straight-score":
      return `줄은 ${say(yakFact.size())} 합만큼 빼는 점수예요. 합이 클수록 점수가 낮아져 좋아요.`;
    case "straight-no-wrap":
      return `${topic(say(yakFact.wrap()))} 이어지지 않아요. 그 사이가 끊긴 손패는 줄이 아니에요.`;
    case "straight-run":
      return "줄은 달이 하나도 건너뛰지 않고 이어져야 해요. 달이 모두 다르기만 해서는 줄이 아니에요.";
    case "under10":
      return `${copula(say(yakFact.rule("under10")))}.`;
    case "under10-line":
      return `10 부족은 합이 ${say(yakFact.line("under"))} 이하일 때라서, 합이 꼭 ${say(yakFact.line("under"))}인 손패도 10 부족이에요.`;
    case "over60":
      return `${copula(say(yakFact.rule("over60")))}.`;
    case "over60-line":
      return `60 이상은 합이 ${say(yakFact.line("over"))} 이상일 때라서, 합이 꼭 ${say(yakFact.line("over"))}인 손패도 60 이상이에요.`;
    case "sum-all":
      return `약을 볼 때 ${say(yakFact.size())} 합은 자연뽕인 달까지 모두 더해요.`;
    case "best-of":
      return "여러 약에 맞으면 그 가운데 점수가 가장 낮은 약 하나를 받아요.";
    case "dealer-first":
      return "선은 처음 받은 손패로도 약을 낼 수 있어요.";
    case "no-yak-after-ppong":
      return `뽕을 하면 손패가 줄어 다시 ${subj(say(yakFact.size()))} 될 수 없어요. 내려놓은 뽕 카드는 손패가 아니어서 약에 넣지 않아요.`;
  }
}

/** 풀이: 개념 짚기 → 손패 모양(달마다 장수, 또는 모두 다른 달) → 합(필요할 때) → 낼 수 있는 약 */
function explainOf(q: YakQuiz, answer: Verdict, say: Say): string {
  const { scene, concept } = q;
  const lines = [hintOf(concept, say)];
  const hand = scene.hand;
  if (scene.timing === "afterPpong") {
    lines.push(`내 손패는 ${copula(say(yakFact.groups(hand)))}.`);
  } else {
    const distinct = new Set(hand.map((id) => id.slice(0, 2))).size;
    lines.push(
      distinct === hand.length
        ? `손패는 ${copula(say(yakFact.months(hand)))}.`
        : `손패는 ${copula(say(yakFact.groups(hand)))}.`,
    );
    if (LINE_CONCEPTS.has(concept) || answer?.kind === "straight")
      lines.push(
        `${say(yakFact.size())} 합은 ${copula(say(yakFact.sum(hand)))}.`,
      );
    // 합을 보인 문제에서 약이 아닌 손패의 합이 10 부족 기준 바로 위일 때만 왜 10 부족이 아닌지
    if (
      LINE_CONCEPTS.has(concept) &&
      !answer &&
      handSum(hand) === YAK_LINES().under + 1
    )
      lines.push(
        `합이 ${say(yakFact.line("under"))}보다 커서 10 부족이 아니에요.`,
      );
    if (concept === "best-of")
      lines.push(`이 손패는 ${say(yakFact.matches(hand))}에 모두 맞아요.`);
  }
  const verdict = say(yakFact.verdict(scene));
  lines.push(answer ? `그래서 ${copula(verdict)}.` : `그래서 ${verdict}.`);
  return lines.join(" ");
}

/** 보기 꼴 */
const V = {
  none: null,
  ttoi: { kind: "ttoi", value: 0 },
  four: { kind: "fourPair", value: -50 },
  under: { kind: "under10", value: -100 },
  over: { kind: "over60", value: -100 },
  straight: (value: number) => ({ kind: "straight", value }),
} as const satisfies Record<string, Verdict | ((n: number) => Verdict)>;

function yakQuiz(
  concept: YakConcept,
  spec: YakSpec,
  options: readonly Verdict[],
): Quiz {
  const scene = sceneOf(spec);
  const q: YakQuiz = { concept, scene, options };
  const answer = yakAnswer(q);
  const step = collect<Quiz>((say) => ({
    kind: "quiz",
    question: questionOf(scene, say),
    scene: yakPicture(scene),
    options: options.map(verdictText),
    answer,
    explain: explainOf(q, options[answer] ?? null, say),
  }));
  YAK_STEP_QUIZ.set(step, q);
  return step;
}

/** 판 장면 그림을 단 설명 쪽: 그림은 그 장면으로 그리고, 장면을 시험이 보게 남긴다 */
function explainWith(
  scene: YakScene,
  make: (say: Say) => Omit<Explain, "scene">,
): Explain {
  const step = collect<Explain>((say) => ({
    ...make(say),
    scene: yakPicture(scene),
  }));
  YAK_EXPLAIN_SCENES.set(step, scene);
  return step;
}

/* ───────────────────────── 단원 ───────────────────────── */

const DRAWN = "drawn" as const;
const DEALER = "dealer" as const;
const AFTER = "afterPpong" as const;

/** 설명 그림: 더미에서 가져와 줄이 된 손패 */
const STRAIGHT_PICTURE = sceneOf({
  hand: [5, 6, 7, 8, 9, 10],
  timing: DRAWN,
});
/** 설명 그림: 뽕한 뒤(손패와 내 뽕 묶음) */
const PPONG_PICTURE = sceneOf({ hand: [4, 4, 11], meld: 7, timing: AFTER });

/**
 * 문제: [가르치는 개념, 장면, 보기]. 주제(모양 → 줄 → 합 → 겹침 → 때) 차례는 두고,
 * 같은 정답이 잇따르지 않게 한 주제 안에서 개념을 번갈아 둔다
 */
const PROBLEMS: [YakConcept, YakSpec, Verdict[]][] = [
  // 또이또이·네 장 또이
  [
    "ttoi-pairs",
    { hand: [2, 2, 6, 6, 9, 9], timing: DRAWN },
    [V.ttoi, V.none, V.four, V.under],
  ],
  [
    "four-pair",
    { hand: [5, 5, 5, 5, 10, 10], timing: DRAWN },
    [V.ttoi, V.four, V.none, V.under],
  ],
  [
    "ttoi-triples",
    { hand: [4, 4, 4, 7, 7, 7], timing: DRAWN },
    [V.none, V.under, V.ttoi, V.four],
  ],
  [
    "four-needs-four",
    { hand: [3, 3, 3, 7, 7, 11], timing: DRAWN },
    [V.four, V.ttoi, V.none, V.under],
  ],
  [
    "ttoi-pairs",
    { hand: [3, 3, 8, 8, 11, 11], timing: DRAWN },
    [V.four, V.none, V.over, V.ttoi],
  ],
  [
    "four-needs-pair",
    { hand: [2, 9, 9, 9, 9, 5], timing: DRAWN },
    [V.none, V.four, V.ttoi, V.over],
  ],
  [
    "four-pair",
    { hand: [3, 3, 8, 8, 8, 8], timing: DRAWN },
    [V.none, V.ttoi, V.over, V.four],
  ],
  [
    "ttoi-triples",
    { hand: [5, 5, 5, 12, 12, 12], timing: DRAWN },
    [V.four, V.ttoi, V.none, V.over],
  ],
  // 줄
  [
    "straight",
    { hand: [4, 5, 6, 7, 8, 9], timing: DRAWN },
    [V.straight(-39), V.none, V.straight(39), V.ttoi],
  ],
  [
    "straight-no-wrap",
    { hand: [10, 11, 12, 1, 2, 3], timing: DRAWN },
    [V.straight(-39), V.none, V.ttoi, V.straight(39)],
  ],
  [
    "straight-score",
    { hand: [3, 4, 5, 6, 7, 8], timing: DRAWN },
    [V.straight(33), V.straight(-33), V.none, V.ttoi],
  ],
  [
    "straight-run",
    { hand: [2, 3, 4, 5, 6, 8], timing: DRAWN },
    [V.straight(-28), V.ttoi, V.none, V.under],
  ],
  [
    "straight",
    { hand: [1, 2, 3, 4, 5, 6], timing: DRAWN },
    [V.under, V.none, V.straight(-21), V.ttoi],
  ],
  [
    "straight-no-wrap",
    { hand: [9, 10, 11, 12, 1, 2], timing: DRAWN },
    [V.none, V.straight(-45), V.four, V.straight(45)],
  ],
  [
    "straight-score",
    { hand: [6, 7, 8, 9, 10, 11], timing: DRAWN },
    [V.straight(-51), V.over, V.straight(51), V.none],
  ],
  [
    "straight-run",
    { hand: [1, 3, 5, 7, 9, 11], timing: DRAWN },
    [V.none, V.straight(-36), V.ttoi, V.four],
  ],
  // 합
  [
    "under10",
    { hand: [1, 1, 1, 1, 2, 3], timing: DRAWN },
    [V.four, V.none, V.under, V.ttoi],
  ],
  [
    "over60",
    { hand: [9, 10, 11, 11, 12, 12], timing: DRAWN },
    [V.over, V.none, V.ttoi, V.four],
  ],
  [
    "sum-all",
    { hand: [1, 1, 1, 2, 3, 3], timing: DRAWN },
    [V.under, V.none, V.four, V.ttoi],
  ],
  [
    "under10-line",
    { hand: [1, 1, 1, 2, 2, 3], timing: DRAWN },
    [V.none, V.under, V.four, V.ttoi],
  ],
  [
    "over60-line",
    { hand: [6, 9, 10, 11, 12, 12], timing: DRAWN },
    [V.none, V.ttoi, V.over, V.four],
  ],
  [
    "sum-all",
    { hand: [5, 10, 11, 12, 12, 12], timing: DRAWN },
    [V.none, V.over, V.four, V.ttoi],
  ],
  // 겹침
  [
    "best-of",
    { hand: [1, 1, 1, 1, 2, 2], timing: DRAWN },
    [V.four, V.under, V.ttoi, V.none],
  ],
  [
    "best-of",
    { hand: [10, 10, 11, 11, 12, 12], timing: DRAWN },
    [V.ttoi, V.none, V.four, V.over],
  ],
  [
    "best-of",
    { hand: [1, 1, 1, 2, 2, 2], timing: DRAWN },
    [V.under, V.ttoi, V.none, V.four],
  ],
  // 낼 수 있는 때
  [
    "dealer-first",
    { hand: [2, 2, 2, 9, 9, 9], timing: DEALER },
    [V.none, V.ttoi, V.under, V.four],
  ],
  [
    "no-yak-after-ppong",
    { hand: [2, 2, 3], meld: 1, timing: AFTER },
    [V.under, V.none, V.four, V.ttoi],
  ],
  [
    "dealer-first",
    { hand: [1, 1, 6, 6, 6, 6], timing: DEALER },
    [V.four, V.ttoi, V.none, V.under],
  ],
  [
    "no-yak-after-ppong",
    { hand: [9, 9, 9], meld: 6, timing: AFTER },
    [V.ttoi, V.four, V.none, V.over],
  ],
];

function buildLesson(): YakLesson {
  return {
    id: "yakcheck",
    title: "약일까?",
    summary: "손패를 보고 지금 낼 수 있는 약과 점수를 고른다",
    steps: [
      explainWith(STRAIGHT_PICTURE, (say) => ({
        kind: "explain",
        title: "약이 되는 손패",
        body: [
          "손에 든 카드를 **손패**라고 해요. 카드 왼쪽 위 붉은 숫자가 그 카드의 달이에요.",
          `손패가 ${say(yakFact.size())}일 때 아래처럼 정해진 모양이면 **약**이에요. 카드에 그려진 다른 글자나 무늬는 약과 상관없어요. 약을 내면 판이 끝나고 약 점수를 받아요. 점수는 낮을수록 좋아요.`,
          `아래 「${say(yakFact.size())} 합」은 손패 카드의 달 숫자를 모두 더한 값이에요.`,
          ...[
            "ttoi" as const,
            "fourPair" as const,
            "straight" as const,
            "under10" as const,
            "over60" as const,
          ].map((y) => `${copula(say(yakFact.rule(y)))}.`),
          `줄이 되는 달과 점수는 ${copula(say(yakFact.runs()))}. ${topic(say(yakFact.wrap()))} 이어지지 않아요.`,
          `그림의 손패는 달이 하나도 건너뛰지 않고 이어져 줄이에요. ${copula(say(yakFact.verdict(STRAIGHT_PICTURE)))}.`,
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "모양과 합을 꼼꼼히",
        body: [
          `같은 달 카드 ${obj(say(yakFact.count("pair")))} **짝**이라고 해요.`,
          `네 장 또이는 같은 달 ${wa(say(yakFact.count("four")))} 다른 달 짝이어야 해요. 나머지 ${say(yakFact.count("pair"))}도 같은 달이어야 한다는 뜻이에요. 같은 달 ${obj(say(yakFact.count("four")))} 짝으로 나눠 또이또이로 세지 않아요. 같은 달 ${wa(say(yakFact.count("triple")))} 짝으로는 네 장 또이가 아니에요.`,
          `줄은 달이 하나도 건너뛰지 않고 이어져야 해요. 달이 모두 다르기만 해서는 줄이 아니에요. 줄은 ${say(yakFact.size())} 합만큼 빼는 점수예요.`,
          `10 부족은 합이 ${say(yakFact.line("under"))} 이하일 때라서, 합이 꼭 ${say(yakFact.line("under"))}인 손패도 10 부족이에요. 60 이상은 합이 ${say(yakFact.line("over"))} 이상일 때라서, 합이 꼭 ${say(yakFact.line("over"))}인 손패도 60 이상이에요.`,
          `손에 같은 달 카드가 ${say(yakFact.count("triple"))} 이상 모이면 **자연뽕**이라고 해요. 판이 끝나 점수를 셀 때는 자연뽕인 달을 빼지만, 약을 볼 때 ${say(yakFact.size())} 합은 자연뽕인 달까지 모두 더해요.`,
          "여러 약에 맞으면 그 가운데 점수가 가장 낮은 약 하나를 받아요.",
        ],
      })),
      explainWith(PPONG_PICTURE, (say) => ({
        kind: "explain",
        title: "약을 낼 수 있는 때",
        body: [
          `가운데 엎어 쌓아 둔 카드 묶음을 **더미**라고 해요. 처음에는 손패 ${obj(say(yakFact.start()))} 받고, 내 차례가 오면 더미에서 카드를 가져온 뒤 손패에서 카드를 버려요.`,
          `더미에서 가져와 손패가 ${subj(say(yakFact.size()))} 됐을 때 약이면, 버리는 대신 약을 낼 수 있어요.`,
          `그 판을 먼저 시작하는 사람을 **선**이라고 해요. 선은 처음부터 손패 ${obj(say(yakFact.size()))} 받아 더미에서 가져오지 않고 먼저 버려요. 그래서 선은 처음 받은 손패로도 약을 낼 수 있어요.`,
          `남이 버린 카드와 같은 달 짝을 들고 있으면 **뽕**을 불러 그 카드와 짝을 함께 내려놓고, 손패에서 카드를 더 버려요. 내려놓은 뽕 카드는 손패가 아니에요. 뽕을 하면 손패가 줄어 다시 ${subj(say(yakFact.size()))} 될 수 없어요. 그래서 뽕한 뒤에는 약을 낼 수 없어요.`,
          `약은 꼭 내지 않아도 돼요. 내지 않고 카드를 버려 판을 이어 가도 돼요. 문제에서 낼 수 있는 약이 없으면 ${obj(`「${NO_YAK}」`)} 골라요.`,
          `그림은 뽕을 부른 뒤예요. 내 손패는 ${copula(say(yakFact.groups(PPONG_PICTURE.hand)))}. 뽕한 뒤라 약을 낼 수 없어요.`,
        ],
      })),
      ...PROBLEMS.map(([concept, spec, options]) =>
        yakQuiz(concept, spec, options),
      ),
    ],
  };
}

/** 약일까? 단원(처음 쓸 때 한 번 만든다) */
let made: YakLesson | null = null;
export function yakLesson(): YakLesson {
  made ??= buildLesson();
  return made;
}
