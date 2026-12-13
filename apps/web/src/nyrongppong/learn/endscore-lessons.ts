/*
 * 나이롱뽕 배우기 「판 끝 점수」 단원(docs/60-curriculum-nyrongppong.md 2절 N5, 4절 ②).
 * 판이 끝난 순간(스톱·박·약·더미 끝)의 손패와 뽕 묶음을 보고 한 자리의 이번 판 점수를 고르는 문제 묶음이다.
 * 그림은 화투패 익히기와 같은 카드 그림(`HwatuPicture`)이고, 자리마다 손패 줄과 뽕 묶음 줄을 둔다.
 * - 정답은 endscore-quiz.ts의 판정(`endAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진으로 판을 끝낸 점수와 같다.
 * - 글 속 숫자는 근거 항목(`EndFact`)이 채운다. 시험(endscore-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import { findYak, YAK_INFO } from "@game/nyrongppong-engine";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj, subj, topic } from "@/lib/josa";

import {
  type EndConcept,
  type EndFact,
  type EndQuiz,
  type EndScene,
  endAnswer,
  endFact,
  engineScores,
  points,
  possessive,
  type SceneSpec,
  SEAT_NAMES,
  sceneOf,
  toldEnd,
} from "./endscore-quiz";

/** 설명·퀴즈만 있는 단원(그림은 카드 그림) */
export interface EndscoreLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: EndFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const END_STEP_FACTS = new Map<Explain | Quiz, EndFact[]>();
/** 퀴즈 단계의 판정 자료(정답을 정한 것과 같은 판정으로 시험한다) */
export const END_STEP_QUIZ = new Map<Quiz, EndQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: EndFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldEnd(fact);
  });
  END_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

const row = (label: string, ids: readonly string[]): PictureRow => ({
  label,
  cards: ids.map((id) => ({ id })),
});

/** 판 끝 그림: 자리마다 손패 줄(있으면), 뽕 묶음 줄(있으면) */
export function endPicture(scene: EndScene): HwatuPicture {
  return {
    rows: SEAT_NAMES.flatMap((name, s) => {
      const hand = scene.hands[s] ?? [];
      const melds = (scene.melds[s] ?? []).flat();
      return [
        ...(hand.length > 0 ? [row(name, hand)] : []),
        ...(melds.length > 0 ? [row(`${name} 뽕`, melds)] : []),
      ];
    }),
  };
}

/* ───────────────────────── 글 조각 ───────────────────────── */

/** 이름 + 주격 조사(「내가」, 「민수가」) */
const who = (s: number) => (s === 0 ? "내가" : subj(SEAT_NAMES[s] as string));

function endingText(scene: EndScene, say: Say): string {
  const e = scene.ending;
  switch (e.kind) {
    case "stop":
      return `${who(e.seat)} 스톱했어요.`;
    case "out":
      return `${who(e.from)} 버린 카드로 ${who(e.seat)} 뽕해 손패를 모두 털어 박했어요.`;
    case "yak":
      return `${who(e.seat)} 약 ${obj(say(endFact.yakName(scene.hands[e.seat] ?? [])))} 냈어요.`;
    case "deckOut":
      return "더미가 다 떨어져 판이 끝났어요.";
  }
}

/** 풀이 첫머리: 그 문제가 가르치는 개념 */
function hintOf(concept: EndConcept, say: Say): string {
  switch (concept) {
    case "natural":
      return "자연뽕인 달은 손패 합에 세지 않아요.";
    case "natural-three":
      return `${topic(say(endFact.pair()))} 자연뽕이 아니라 그대로 더해요.`;
    case "meld-free":
      return "내려놓은 뽕 카드는 손패 합에 세지 않아요.";
    case "natural-stop":
      return "누가 더 낮은지 볼 때도 자연뽕은 빼고 세요.";
    case "stop-alone":
      return "손패 합이 같은 사람이 있어도 스톱 실패예요.";
    case "stop-zero":
      return `스톱에 성공하면 자기 손패 합을 받지 않아요. ${copula(say(endFact.win("stop")))}.`;
    case "stop-bagaji":
      return `스톱에 실패하면 손패 합에 바가지를 더해요. ${copula(say(endFact.stopBagaji()))}.`;
    case "out-bagaji":
      return `마지막 뽕에 쓰인 카드를 버린 사람은 손패 합에 바가지를 더해요. ${copula(say(endFact.outBagaji()))}.`;
    case "out-who":
      return "박 바가지는 그 카드를 버린 사람만 받아요.";
    case "yak-score":
      return "약을 낸 사람은 손패 합 대신 약 점수를 받아요.";
    case "deck-out":
      return "더미가 떨어져 끝나도 모두 자기 손패 합을 받아요.";
  }
}

/** 풀이: 개념 짚기 → 손패 합 → 끝난 길에 따라 점수 */
function explainOf(q: EndQuiz, say: Say): string {
  const { scene, ask } = q;
  const e = scene.ending;
  const scores = engineScores(scene);
  const lines = [hintOf(q.concept, say)];
  const score = () => `${copula(say(endFact.score(scene, ask)))}.`;
  switch (e.kind) {
    case "stop": {
      lines.push(
        `${copula(SEAT_NAMES.map((_, s) => say(endFact.sum(scene, s))).join(", "))}.`,
      );
      const success = scores[e.seat] === 0;
      lines.push(
        success
          ? `${topic(SEAT_NAMES[e.seat] as string)} 혼자 가장 낮아 스톱 성공이에요.`
          : `${possessive(e.seat)} 손패 합과 같거나 더 낮은 사람이 있어 스톱 실패예요.`,
      );
      if (ask === e.seat && !success)
        lines.push(`${copula(say(endFact.add(scene, ask)))}.`);
      else {
        if (ask !== e.seat)
          lines.push("스톱하지 않은 사람은 손패 합을 받아요.");
        lines.push(score());
      }
      break;
    }
    case "out":
      if (ask === e.seat) lines.push(score());
      else {
        lines.push(`${copula(say(endFact.sum(scene, ask)))}.`);
        lines.push(
          ask === e.from ? `${copula(say(endFact.add(scene, ask)))}.` : score(),
        );
      }
      break;
    case "yak":
      if (ask === e.seat) {
        const hand = scene.hands[ask] ?? [];
        const yak = findYak(hand);
        if (!yak) throw new Error("약이 아닌 여섯 장");
        const told = copula(say(endFact.yak(yak.kind, hand)));
        lines.push(
          yak.kind === "straight"
            ? `줄은 손패 카드의 달 숫자를 모두 더한 값을 빼기 점수로 받아요. ${told}.`
            : `약 점수는 ${told}.`,
        );
        lines.push(score());
      } else {
        lines.push(`${copula(say(endFact.sum(scene, ask)))}.`);
        lines.push(score());
      }
      break;
    case "deckOut":
      lines.push(`${copula(say(endFact.sum(scene, ask)))}.`);
      lines.push(score());
      break;
  }
  return lines.join(" ");
}

function endQuiz(
  concept: EndConcept,
  spec: SceneSpec,
  ask: number,
  options: number[],
): Quiz {
  const scene = sceneOf(spec);
  const q: EndQuiz = { concept, scene, ask, options };
  const answer = endAnswer(q);
  const step = collect<Quiz>((say) => ({
    kind: "quiz",
    question: `${endingText(scene, say)} ${ask === 0 ? "내" : `${SEAT_NAMES[ask]}의`} 이번 판 점수는 몇 점일까요?`,
    scene: endPicture(scene),
    options: options.map(points),
    // 점수 보기는 장면마다 고른 후보라 차례가 없다(「27점」·「0점」·「−27점」·「−100점」처럼 우연히 큰 수부터여도 화면에서 섞는다)
    ordered: false,
    answer,
    explain: explainOf(q, say),
  }));
  END_STEP_QUIZ.set(step, q);
  return step;
}

/* ───────────────────────── 단원 ───────────────────────── */

const STOP_ME = { kind: "stop", seat: 0 } as const;
const OUT = (seat: number, from: number) =>
  ({ kind: "out", seat, from }) as const;
const YAK = (seat: number) => ({ kind: "yak", seat }) as const;
const DECK_OUT = { kind: "deckOut" } as const;

/** 설명 그림: 자연뽕이 든 내 손패(뽕 안 함, 다섯 장)와 뽕을 한 번 해 두 장 남은 민수 */
const SUM_PICTURE = sceneOf({
  hands: [[4, 4, 4, 2, 9], [3, 5], [], []],
  melds: [[], [[6, 6, 6]]],
  ending: DECK_OUT,
});
/** 설명 쪽 그림의 장면(시험이 판에서 나올 수 있는 꼴인지 본다) */
export const EXPLAIN_SCENES = new Map<Explain, EndScene>();

/** 판 끝 장면 그림을 단 설명 쪽: 그림은 그 장면으로 그리고, 장면을 시험이 보게 남긴다 */
function explainWith(
  scene: EndScene,
  make: (say: Say) => Omit<Explain, "scene">,
): Explain {
  const step = collect<Explain>((say) => ({
    ...make(say),
    scene: endPicture(scene),
  }));
  EXPLAIN_SCENES.set(step, scene);
  return step;
}

function buildLesson(): EndscoreLesson {
  return {
    id: "endscore",
    title: "판 끝 점수",
    summary: "스톱·박·약·더미로 판이 끝날 때 사람마다 받는 점수를 센다",
    steps: [
      explainWith(SUM_PICTURE, (say) => ({
        kind: "explain",
        title: "손패 합",
        body: [
          "판이 끝나면 사람마다 **이번 판 점수**를 받아요. 점수는 낮을수록 좋아요.",
          "손에 든 카드를 **손패**라고 해요. 카드 왼쪽 위 붉은 숫자가 그 카드의 달이에요. 카드에 그려진 다른 글자나 무늬는 점수와 상관없어요.",
          `손패 카드의 달 숫자를 더한 값이 **손패 합**이에요. 다만 손패에 ${say(endFact.bundle())} 모인 달은 **자연뽕**이라고 하고, 자연뽕인 달 카드는 손패 합에 세지 않아요. ${topic(say(endFact.pair()))} 자연뽕이 아니라 그대로 더해요.`,
          "남이 버린 카드와 같은 달 짝을 들고 있으면 **뽕**을 불러 그 카드와 짝을 함께 내려놓아요. 내려놓은 뽕 카드는 손패가 아니라서 손패 합에 세지 않아요.",
          `그림에서 ${say(endFact.sum(SUM_PICTURE, 0))}, ${copula(say(endFact.sum(SUM_PICTURE, 1)))}. 민수가 내려놓은 뽕 카드는 세지 않았어요.`,
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "스톱으로 끝날 때",
        body: [
          "가운데 엎어 쌓아 둔 카드 묶음을 **더미**라고 해요. 차례가 오면 더미에서 카드를 가져오고 손패에서 카드를 버려요.",
          `뽕을 한 번 이상 했고 손패 합이 스톱 한도 이하면, 내 차례에 더미에서 카드를 가져오는 대신 **스톱**을 부를 수 있어요. ${copula(say(endFact.stopLimit()))}. 자연뽕은 뽕을 한 것으로 치지 않아요. 스톱하면 판이 끝나요.`,
          `스톱한 사람의 손패 합이 혼자 가장 낮으면 스톱 성공이에요. ${copula(say(endFact.win("stop")))}.`,
          "스톱한 사람보다 손패 합이 낮거나 같은 사람이 한 명이라도 있으면 스톱 실패예요. 누가 더 낮은지 볼 때도 자연뽕을 뺀 손패 합으로 봐요.",
          `실패하면 손패 합에 **바가지**라는 벌점을 더 받아요. ${copula(say(endFact.stopBagaji()))}.`,
          "스톱하지 않은 사람은 자기 손패 합을 받아요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "박·약·더미로 끝날 때",
        body: [
          `뽕으로 손패를 모두 내려놓아 털면 **박**이에요. ${copula(say(endFact.win("out")))}. 마지막 뽕에 쓰인 카드를 버린 사람은 손패 합에 바가지를 더 받아요. ${copula(say(endFact.outBagaji()))}. 나머지 사람은 손패 합만 받아요.`,
          "더미에서 카드를 가져와 손패가 아래처럼 정해진 모양을 이루면 **약**을 내고 판을 끝낼 수 있어요. 그래서 약을 낸 사람만 손패가 다른 사람보다 많아요. 약을 낸 사람은 손패 합 대신 약 점수를 받고, 나머지 사람은 손패 합을 받아요.",
          ...YAK_INFO.map((y) => `${copula(say(endFact.yakRule(y.kind)))}.`),
          "차례가 왔는데 더미가 다 떨어졌으면 판이 끝나요. 이때는 모두 자기 손패 합을 받아요.",
        ],
      })),
      // 스톱
      endQuiz(
        "stop-zero",
        {
          hands: [
            [1, 2],
            [8, 9, 10, 11, 12],
            [3, 4, 5, 6, 8],
            [9, 10, 11, 12, 3],
          ],
          melds: [[[7, 7, 7]]],
          ending: STOP_ME,
        },
        0,
        [3, 0, 33, 23],
      ),
      endQuiz(
        "natural",
        {
          hands: [
            [1, 2],
            [4, 4, 4, 9, 12],
            [3, 5, 6, 8, 10],
            [3, 5, 6, 9, 11],
          ],
          melds: [[[7, 7, 7]]],
          ending: STOP_ME,
        },
        1,
        [21, 33, 51, 0],
      ),
      endQuiz(
        "stop-alone",
        {
          hands: [
            [2, 2],
            [1, 3],
            [4, 5, 6, 8, 10],
            [5, 6, 8, 11, 12],
          ],
          melds: [[[7, 7, 7]], [[9, 9, 9]]],
          ending: STOP_ME,
        },
        0,
        [0, 24, 34, 4],
      ),
      endQuiz(
        "stop-bagaji",
        {
          hands: [
            [3, 5],
            [4, 7, 9, 11, 12],
            [1, 2],
            [4, 7, 8, 9, 11],
          ],
          melds: [[[10, 10, 10]], [], [[6, 6, 6]]],
          ending: STOP_ME,
        },
        0,
        [28, 0, 8, 38],
      ),
      endQuiz(
        "natural-stop",
        {
          hands: [
            [1, 2],
            [11, 11, 11, 1, 1],
            [3, 4, 5, 6, 9],
            [5, 6, 7, 10, 12],
          ],
          melds: [[[8, 8, 8]]],
          ending: STOP_ME,
        },
        0,
        [33, 0, 3, 23],
      ),
      endQuiz(
        "natural-three",
        {
          hands: [
            [1, 2],
            [4, 5, 7, 9, 11],
            [6, 6, 10, 10, 3],
            [3, 4, 5, 7, 12],
          ],
          melds: [[[8, 8, 8]]],
          ending: STOP_ME,
        },
        2,
        [3, 35, 65, 0],
      ),
      // 박
      endQuiz(
        "out-bagaji",
        {
          hands: [[1, 3, 5, 7, 9], [], [1, 3, 5, 7, 9], [2, 5, 8, 9, 12]],
          melds: [
            [],
            [
              [12, 12, 12],
              [6, 6, 6],
            ],
          ],
          ending: OUT(1, 3),
        },
        3,
        [36, 66, 0, 56],
      ),
      endQuiz(
        "out-who",
        {
          hands: [[1, 3, 6, 7, 9], [], [1, 3, 6, 7, 11], [2, 4, 8, 9, 10]],
          melds: [
            [],
            [
              [12, 12, 12],
              [5, 5, 5],
            ],
          ],
          ending: OUT(1, 3),
        },
        2,
        [48, 28, 0, 58],
      ),
      endQuiz(
        "natural",
        {
          hands: [[1, 3, 5, 7, 9], [1, 3, 5, 7, 11], [], [10, 10, 10, 4, 6]],
          melds: [
            [],
            [],
            [
              [2, 2, 2],
              [8, 8, 8],
            ],
          ],
          ending: OUT(2, 3),
        },
        3,
        [60, 40, 10, 30],
      ),
      endQuiz(
        "meld-free",
        {
          hands: [[2, 5, 6, 8, 10], [2, 5, 6, 7, 11], [3, 4], []],
          melds: [
            [],
            [],
            [[12, 12, 12]],
            [
              [1, 1, 1],
              [9, 9, 9],
            ],
          ],
          ending: OUT(3, 0),
        },
        2,
        [43, 7, 27, 0],
      ),
      // 약
      endQuiz(
        "yak-score",
        {
          hands: [
            [4, 4, 4, 4, 6, 6],
            [1, 3, 5, 7, 9],
            [2, 3, 5, 8, 10],
            [1, 2, 7, 11, 12],
          ],
          ending: YAK(0),
        },
        0,
        [12, 28, -100, -50],
      ),
      endQuiz(
        "yak-score",
        {
          hands: [
            [1, 8, 9, 10, 11],
            [1, 8, 9, 12, 12],
            [2, 3, 4, 5, 6, 7],
            [3, 10, 11, 12, 1],
          ],
          ending: YAK(2),
        },
        2,
        [27, 0, -27, -100],
      ),
      endQuiz(
        "natural",
        {
          hands: [
            [1, 1, 5, 5, 9, 9],
            [7, 7, 7, 7, 2],
            [3, 4, 6, 8, 10],
            [3, 4, 6, 8, 11],
          ],
          ending: YAK(0),
        },
        1,
        [0, 30, 2, 9],
      ),
      endQuiz(
        "yak-score",
        {
          hands: [
            [1, 2, 3, 4, 5],
            [1, 2, 3, 6, 7],
            [4, 5, 6, 7, 8],
            [12, 12, 11, 11, 10, 9],
          ],
          ending: YAK(3),
        },
        3,
        [-100, 65, 0, -65],
      ),
      // 더미 끝
      endQuiz(
        "deck-out",
        {
          hands: [
            [2, 4, 6, 8, 10],
            [1, 3, 5, 7, 9],
            [11, 12, 1, 3, 5],
            [6, 7, 8, 9, 10],
          ],
          ending: DECK_OUT,
        },
        0,
        [30, 0, 60, 10],
      ),
      endQuiz(
        "deck-out",
        {
          hands: [
            [1, 2, 4, 6, 8],
            [3, 3, 3, 5, 7],
            [9, 10, 11, 12, 1],
            [2, 4, 6, 9, 10],
          ],
          ending: DECK_OUT,
        },
        1,
        [21, 0, 42, 12],
      ),
      endQuiz(
        "meld-free",
        {
          hands: [
            [2, 3, 4, 5, 8],
            [2, 3, 4, 5, 9],
            [1, 6],
            [7, 8, 9, 10, 12],
          ],
          melds: [[], [], [[11, 11, 11]]],
          ending: DECK_OUT,
        },
        2,
        [40, 7, 0, 37],
      ),
      endQuiz(
        "natural-three",
        {
          hands: [
            [1, 3, 6, 7, 8],
            [1, 3, 6, 7, 10],
            [11, 12, 2, 4, 10],
            [9, 9, 2, 4, 5],
          ],
          ending: DECK_OUT,
        },
        3,
        [11, 0, 29, 20],
      ),
    ],
  };
}

/** 판 끝 점수 단원(처음 쓸 때 한 번 만든다) */
let made: EndscoreLesson | null = null;
export function endscoreLesson(): EndscoreLesson {
  made ??= buildLesson();
  return made;
}
