/*
 * 민화투 배우기 「나누기와 뒤집기의 여러 경우」 단원(docs/60-curriculum-minhwatu.md 4절 ④, M1의 빈 경우):
 * 인원마다 나누는 장수, 다시 섞기, 다음 판 선, 뒤집은 카드가 방금 낸 카드와 같은 달일 때.
 * - 정답은 turn-quiz.ts의 판정(`turnAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진과 같다(시험이 본다).
 * - 글 속 숫자는 근거 항목(`TurnFact`)이 채운다. 시험(turn-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import { cardOf, KIND_NAMES, monthOf } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, hasBatchim, obj, ro, subj, topic, wa } from "@/lib/josa";

import {
  type DealPart,
  type EndScene,
  endSceneOf,
  engineRound,
  engineTurn,
  type FlipAsk,
  type FlipScene,
  ME,
  PLAYERS_LABEL,
  quizFact,
  REDEAL_TEXT,
  ruleFact,
  seatName,
  type TurnConcept,
  type TurnFact,
  type TurnQuiz,
  toldTurn,
  turnAnswer,
} from "./turn-quiz";

/* ───────────────────────── 단원 꼴 ───────────────────────── */

export interface TurnLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: TurnFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const TURN_STEP_FACTS = new Map<Explain | Quiz, TurnFact[]>();
/** 퀴즈 단계의 판정 자료(정답을 정한 것과 같은 판정으로 시험한다) */
export const TURN_STEP_QUIZ = new Map<Quiz, TurnQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: TurnFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldTurn(fact);
  });
  TURN_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

/** 뒤집기 문제 그림: 바닥·낼 카드·뒤집을 카드 줄, 그림 위에 인원 */
export function flipPicture(scene: FlipScene): HwatuPicture {
  const rows: PictureRow[] = [
    { label: "바닥", cards: scene.floor.map((id) => ({ id })) },
    { label: "낼 카드", cards: [{ id: scene.play }] },
    { label: "뒤집을 카드", cards: [{ id: scene.flip }] },
  ];
  return { caption: PLAYERS_LABEL[scene.players], rows };
}

/** 다시 섞기 문제 그림: 처음 깐 바닥 한 줄 */
export const floorPicture = (
  q: Extract<TurnQuiz, { kind: "redeal" }>,
): HwatuPicture => ({
  caption: PLAYERS_LABEL[q.players],
  rows: [{ label: "처음 깐 바닥", cards: q.floor.map((id) => ({ id })) }],
});

/* ───────────────────────── 규칙 글 ───────────────────────── */

const PLACES =
  "손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**, 엎어 쌓아 둔 나머지 카드를 **더미**라고 해요.";

const PART_NAME: Record<DealPart, string> = {
  hand: "한 사람 손패",
  floor: "바닥",
  deck: "더미",
};

/* ───────────────────────── 문제 글 ───────────────────────── */

const FLIP_ASK: Record<FlipAsk, string> = {
  eat: "이 차례에 내가 먹는 카드는 모두 몇 장일까요?",
  floor: "이 차례를 마치면 바닥에 카드가 몇 장 남을까요?",
};

function flipQuestion(scene: FlipScene, asked: FlipAsk): string {
  const lines = [
    `${PLAYERS_LABEL[scene.players]} 하는 민화투에서 내 차례예요. 그림의 낼 카드를 내고, 더미 맨 위의 뒤집을 카드를 뒤집어요.`,
  ];
  for (const id of scene.choose ?? [])
    lines.push(
      `바닥 카드를 골라야 하면 ${obj(KIND_NAMES[cardOf(id).kind])} 골라요.`,
    );
  lines.push(FLIP_ASK[asked]);
  return lines.join(" ");
}

/** 이 차례에 일어난 일을 엔진 사건 차례대로 풀어 쓴다 */
function narrate(scene: FlipScene, say: Say): string[] {
  const { events } = engineTurn(scene);
  const out: string[] = [];
  const m = monthOf(scene.play);
  const played = events.find((e) => e.type === "played" && e.seat === ME);
  const took = played?.type === "played" ? played.took : [];
  const month = () => say(quizFact.month(scene.play));
  if (took.length === 0)
    out.push(`낸 ${month()} 카드는 바닥에 같은 달이 없어 바닥에 놓여요.`);
  else if (took.length === 2) {
    const same = scene.floor.filter((id) => monthOf(id) === m);
    out.push(
      same.length === 1
        ? `낸 ${month()} 카드는 바닥의 같은 달 하나와 함께 먹어요. 이제 바닥에 ${month()} 카드가 없어요.`
        : `낸 ${month()} 카드는 바닥의 같은 달 둘 가운데 ${obj(KIND_NAMES[cardOf(took[1] as string).kind])} 골라 함께 먹어요. 바닥에는 ${month()} 카드가 하나 남아요.`,
    );
  }
  const flipped = events.filter(
    (e) => (e.type === "flipped" || e.type === "picked") && e.seat === ME,
  );
  const flipTook = flipped.flatMap((e) =>
    e.type === "flipped" || e.type === "picked" ? e.took : [],
  );
  if (flipTook.length === 0)
    out.push(
      "뒤집은 카드는 같은 달이지만, 뒤집을 때 바닥에 그 달 카드가 없어 바닥에 놓여요.",
    );
  else if (took.length === 0)
    out.push(
      "뒤집은 카드가 바닥에 놓인 낸 카드와 같은 달이라 그 카드를 먹어요.",
    );
  else out.push("뒤집은 카드가 바닥에 남은 그 달 카드를 먹어요.");
  return out;
}

function flipExplain(scene: FlipScene, asked: FlipAsk, say: Say): string {
  const lines = narrate(scene, say);
  if (asked === "eat")
    lines.push(
      `그래서 이 차례에 먹는 카드는 ${copula(say(quizFact.eat(scene)))}.`,
    );
  else
    lines.push(
      `그래서 차례를 마치면 바닥에 ${say(quizFact.floorAfter(scene))} 남아요.`,
    );
  return lines.join(" ");
}

function dealQuestion(q: Extract<TurnQuiz, { kind: "deal" }>): string {
  return `${PLAYERS_LABEL[q.players]} 하는 민화투에서 처음 카드를 나누면 ${topic(PART_NAME[q.part])} 몇 장일까요?`;
}

function dealExplain(q: Extract<TurnQuiz, { kind: "deal" }>, say: Say): string {
  const p = q.players;
  const head = `${PLAYERS_LABEL[p]} 하면 손패 ${say(ruleFact.deal(p, "hand"))}씩, 바닥 ${say(ruleFact.deal(p, "floor"))}, 더미 ${ro(say(ruleFact.deal(p, "deck")))} 시작해요.`;
  return `${head} 셋이서 할 때 장수와 달라요.`;
}

/** 「하준이었어요」·「지우였어요」 */
const pastCopula = (word: string) =>
  `${word}${hasBatchim(word) ? "이었어요" : "였어요"}`;

function dealerQuestion(
  q: Extract<TurnQuiz, { kind: "dealer" }>,
  say: Say,
): string {
  const { scene, dealer } = q;
  const n = scene.players;
  const scores = Array.from(
    { length: n },
    (_, seat) =>
      `${seatName(n, seat)} ${say(quizFact.score(scene, dealer, seat))}`,
  ).join(", ");
  return `${PLAYERS_LABEL[n]} 하는 민화투에서 첫 판이 끝났어요. 첫 판의 ${topic("선")} ${pastCopula(seatName(n, dealer))}. 판 점수는 ${copula(scores)}. 둘째 판에서 가장 먼저 카드를 내는 사람은 누구일까요?`;
}

function dealerExplain(
  q: Extract<TurnQuiz, { kind: "dealer" }>,
  answer: string,
): string {
  const { scene } = q;
  const n = scene.players;
  const tie = q.concept === "dealer-tie";
  const order = Array.from({ length: n }, (_, k) =>
    seatName(n, (q.dealer + k) % n),
  ).join(" → ");
  const { totals } = engineRound(scene, q.dealer);
  const best = Math.max(...totals);
  const top = totals.flatMap((t, seat) =>
    t === best ? [seatName(n, seat)] : [],
  );
  return tie
    ? `판 점수가 가장 높은 사람이 ${wa(top[0] as string)} ${top[1]} 둘이에요. 이럴 때는 앞 판 선부터 자리 차례(${order})로 보아 먼저 오는 사람이 선이에요. 그래서 둘째 판 ${topic("선")} ${copula(answer)}.`
    : `다음 판 선은 앞 판 선이 아니라, 앞 판에서 판 점수가 가장 높은 사람이에요. 판 점수가 가장 높은 사람은 ${copula(top[0] as string)}. 그래서 둘째 판 ${topic("선")} ${copula(answer)}.`;
}

function turnQuiz(q: TurnQuiz): Quiz {
  const answer = turnAnswer(q);
  const made = collect<Quiz>((say) => {
    switch (q.kind) {
      case "flip":
        return {
          kind: "quiz",
          question: flipQuestion(q.scene, q.asked),
          scene: flipPicture(q.scene),
          options: [...q.options],
          answer,
          explain: flipExplain(q.scene, q.asked, say),
        };
      case "deal":
        return {
          kind: "quiz",
          question: dealQuestion(q),
          options: [...q.options],
          answer,
          explain: dealExplain(q, say),
        };
      case "redeal":
        return {
          kind: "quiz",
          question: `${PLAYERS_LABEL[q.players]} 하는 민화투에서 처음 카드를 나눴더니 바닥이 그림과 같아요. 어떻게 될까요?`,
          scene: floorPicture(q),
          options: [...q.options],
          answer,
          explain: `바닥에 ${say(quizFact.month(q.floor.find((id) => q.floor.filter((x) => monthOf(x) === monthOf(id)).length === 4) as string))} 카드 ${subj(say(ruleFact.perMonth()))} 다 깔렸어요. 그 달은 아무도 먹을 수 없어, 카드를 다시 섞어 나눠요.`,
        };
      case "dealer":
        return {
          kind: "quiz",
          question: dealerQuestion(q, say),
          options: [...q.options],
          answer,
          explain: dealerExplain(q, q.options[answer] as string),
        };
    }
  });
  TURN_STEP_QUIZ.set(made, q);
  return made;
}

/* ───────────────────────── 문제 ───────────────────────── */

const flip = (
  concept: TurnConcept,
  asked: FlipAsk,
  scene: FlipScene,
  options: string[],
): Quiz => turnQuiz({ kind: "flip", concept, asked, scene, options });

const R = REDEAL_TEXT;

/** 판 끝 장면(셋이서): 나 · 지우 · 하준. 약은 아무도 없다(시험이 엔진으로 센다) */
const END_WINNER: EndScene = endSceneOf(3, [
  "1100",
  "0022",
  "2200",
  "1100",
  "2200",
  "2211",
  "0022",
  "1122",
  "1100",
  "0101",
  "0011",
  "2211",
]);
/** 지우와 하준의 판 점수가 같은 판 끝 장면 */
const END_TIE: EndScene = endSceneOf(3, [
  "1100",
  "0022",
  "2200",
  "1100",
  "2200",
  "2211",
  "0022",
  "1122",
  "1100",
  "0202",
  "0011",
  "2211",
]);

export const TURN_LESSON_ID = "turn-cases";

/** 내 판 점수가 가장 높은 판 끝 장면 */
const END_ME: EndScene = endSceneOf(3, [
  "1100",
  "0022",
  "2200",
  "1100",
  "2200",
  "2211",
  "0022",
  "1122",
  "1100",
  "0202",
  "0011",
  "0022",
]);

function turnCasesLesson(): TurnLesson {
  return {
    id: TURN_LESSON_ID,
    title: "나누기와 뒤집기의 여러 경우",
    summary: "인원마다 나누는 장수, 다시 섞기, 선, 뒤집은 카드가 같은 달일 때",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "나누기와 선",
        body: [
          `화투는 열두 달이 ${say(ruleFact.perMonth())}씩, 모두 ${copula(say(ruleFact.total()))}.`,
          PLACES,
          `셋이서 하면 손패 ${say(ruleFact.deal(3, "hand"))}씩, 바닥 ${say(ruleFact.deal(3, "floor"))}, 더미 ${ro(say(ruleFact.deal(3, "deck")))} 시작해요.`,
          `둘이서 하면 손패 ${say(ruleFact.deal(2, "hand"))}씩, 바닥 ${say(ruleFact.deal(2, "floor"))}, 더미 ${copula(say(ruleFact.deal(2, "deck")))}.`,
          `넷이서 하면 손패 ${say(ruleFact.deal(4, "hand"))}씩, 바닥 ${say(ruleFact.deal(4, "floor"))}, 더미 ${copula(say(ruleFact.deal(4, "deck")))}.`,
          `처음 깐 바닥에 같은 달 카드 ${subj(say(ruleFact.perMonth()))} 다 깔리면 아무도 그 달 카드를 가져갈 수 없어, 카드를 다시 섞어 나눠요.`,
          "셋이서 할 때 나와 함께 치는 두 사람을 지우·하준이라고 부를게요. 앉은 자리 차례는 나 → 지우 → 하준 → 나예요.",
          "가장 먼저 카드를 내는 사람을 **선**이라고 해요. 차례는 선부터 자리 차례로 돌아요.",
          "판이 끝나면 저마다 가져온 카드로 점수를 매기는데, 이것을 **판 점수**라고 해요. 첫 판의 선은 무작위로 정하고, 다음 판의 선은 앞 판에서 판 점수가 가장 높은 사람이에요.",
          "판 점수가 가장 높은 사람이 여럿이면, 앞 판 선부터 자리 차례로 보아 그 가운데 먼저 오는 사람이 선이에요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "뒤집은 카드가 같은 달일 때",
        body: [
          PLACES,
          "내 차례에는 손패에서 카드 하나를 내요. 바닥에 같은 달 카드가 있으면 둘을 함께 가져오는데, 이것을 **먹는다**고 해요.",
          `바닥에 같은 달이 없으면 낸 카드는 바닥에 놓여요. 하나면 그 카드와 함께 먹고, 둘이면 하나를 골라 먹고, 셋이면 그 달 ${obj(say(ruleFact.perMonth()))} 다 먹어요.`,
          "카드를 낸 다음에는 더미 맨 위 카드를 뒤집어요. 뒤집은 카드도 **뒤집을 때의 바닥**에 같은 달이 있으면 같은 방법으로 먹어요.",
          "그래서 뒤집은 카드가 방금 낸 카드와 같은 달이면, 낸 카드가 바닥에 무엇을 남겼는지에 따라 갈려요.",
          "낸 카드가 짝이 없어 바닥에 놓였으면, 뒤집은 카드가 그 낸 카드를 먹어요.",
          "낸 카드가 바닥의 같은 달 하나를 먹었으면 그 달이 바닥에 없어, 뒤집은 카드는 바닥에 놓여요.",
          "낸 카드가 바닥의 같은 달 둘 가운데 하나를 골라 먹었으면, 뒤집은 카드가 바닥에 남은 그 달 카드를 먹어요.",
        ],
      })),
      flip(
        "flip-pair",
        "eat",
        {
          players: 3,
          left: 5,
          floor: ["03r", "01q", "06p", "08q", "11p", "12d"],
          play: "03g",
          flip: "03p",
          captured: [
            ["04a", "04p", "07r", "07q"],
            ["09r", "09q", "10a", "10p"],
            ["02r", "02p", "05a", "05q"],
          ],
        },
        ["2장", "0장", "3장", "4장"],
      ),
      turnQuiz({
        kind: "deal",
        concept: "deal-four",
        players: 4,
        part: "deck",
        options: ["20장", "14장", "21장", "16장"],
      }),
      flip(
        "flip-choose",
        "eat",
        {
          players: 3,
          left: 5,
          before: 2,
          floor: ["08a", "08q", "02p", "05p", "11d", "12a"],
          play: "08g",
          flip: "08p",
          captured: [
            ["01g", "01p", "04r", "04q"],
            ["03g", "03r", "06a", "06r", "10a", "10q"],
            ["07a", "07r", "09a", "09r", "12g", "12r"],
          ],
          choose: ["08a"],
        },
        ["3장", "6장", "4장", "2장"],
      ),
      turnQuiz({
        kind: "dealer",
        concept: "dealer-winner",
        scene: END_WINNER,
        dealer: 0,
        options: ["하준", "지우", "나"],
      }),
      flip(
        "flip-onto",
        "eat",
        {
          players: 3,
          left: 6,
          floor: ["02r", "04p", "06q", "08a", "09p", "12r"],
          play: "10a",
          flip: "10q",
          captured: [
            ["05a", "05r"],
            ["07p", "07q"],
            ["11g", "11p"],
          ],
        },
        ["2장", "3장", "0장", "4장"],
      ),
      turnQuiz({
        kind: "redeal",
        concept: "redeal",
        players: 3,
        floor: ["02q", "07a", "07r", "11d", "07p", "07q"],
        options: [R.start, R.take, R.redeal],
      }),
      flip(
        "flip-pair",
        "floor",
        {
          players: 4,
          left: 4,
          floor: ["09q", "01p", "02q", "04q", "06q", "08p", "11q", "12r"],
          play: "09a",
          flip: "09p",
          captured: [
            ["05r", "05p"],
            ["07a", "07p"],
            ["10r", "10q"],
            ["03r", "03q"],
          ],
        },
        ["9장", "6장", "7장", "8장"],
      ),
      turnQuiz({
        kind: "deal",
        concept: "deal-two",
        players: 2,
        part: "hand",
        options: ["10장", "8장", "7장", "5장"],
      }),
      flip(
        "flip-choose",
        "floor",
        {
          players: 2,
          left: 8,
          floor: ["01r", "01p", "03q", "05q", "07p", "09q", "10p", "12d"],
          play: "01g",
          flip: "01q",
          captured: [
            ["02a", "02q", "04a", "04p"],
            ["06p", "06q", "11p", "11q"],
          ],
          choose: ["01r"],
        },
        ["8장", "7장", "5장", "6장"],
      ),
      turnQuiz({
        kind: "dealer",
        concept: "dealer-tie",
        scene: END_TIE,
        dealer: 2,
        options: ["하준", "나", "지우"],
      }),
      turnQuiz({
        kind: "deal",
        concept: "deal-four",
        players: 4,
        part: "hand",
        options: ["7장", "4장", "6장", "5장"],
      }),
      turnQuiz({
        kind: "redeal",
        concept: "redeal",
        players: 2,
        floor: ["01p", "04a", "04r", "09q", "04p", "12d", "04q", "06r"],
        options: [R.start, R.take, R.redeal],
      }),
      turnQuiz({
        kind: "dealer",
        concept: "dealer-winner",
        scene: END_ME,
        dealer: 1,
        options: ["지우", "하준", "나"],
      }),
      turnQuiz({
        kind: "deal",
        concept: "deal-two",
        players: 2,
        part: "floor",
        options: ["6장", "8장", "10장", "7장"],
      }),
    ],
  };
}

/** 단원(처음 쓸 때 한 번 만든다) */
let made: TurnLesson | null = null;
export function turnCasesLessonOnce(): TurnLesson {
  made ??= turnCasesLesson();
  return made;
}
