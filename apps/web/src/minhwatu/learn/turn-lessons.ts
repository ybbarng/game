/*
 * 민화투 배우기 「나누기와 뒤집기의 여러 경우」 단원(docs/60-curriculum-minhwatu.md 4절 ④, M1의 빈 경우):
 * 인원마다 나누는 장수, 다시 섞기, 다음 판 선, 뒤집은 카드가 방금 낸 카드와 같은 달일 때.
 * - 문제는 문제 고르기(edge-select-suite.ts)가 고른 기록(edge-problems.json)에서 읽는다. 개념마다 넷(선은 1등 하나 넷·동점 넷).
 * - 정답은 turn-quiz.ts의 판정(`turnAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진과 같다(시험이 본다).
 * - 글 속 숫자는 근거 항목(`TurnFact`)이 채운다. 시험(turn-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import { monthOf } from "@game/hwatu";
import { floorHasFour } from "@game/minhwatu-engine";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, hasBatchim, obj, ro, subj, topic, wa } from "@/lib/josa";

import RECORD from "./edge-problems.json" with { type: "json" };
import {
  type DealPart,
  engineTurn,
  FLOOR_TAGS,
  type FlipAsk,
  type FlipScene,
  ME,
  PLAYERS_LABEL,
  quizFact,
  ruleFact,
  seatName,
  type TurnFact,
  type TurnQuiz,
  type TurnRecord,
  toldTurn,
  topSeats,
  turnAnswer,
  turnQuizOf,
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

/** 다시 섞기 문제 그림: 처음 깐 바닥 후보마다 한 줄(가·나·다) */
export const floorsPicture = (
  q: Extract<TurnQuiz, { kind: "redeal" }>,
): HwatuPicture => ({
  caption: PLAYERS_LABEL[q.players],
  rows: q.floors.map((floor, i) => ({
    label: FLOOR_TAGS[i] as string,
    cards: floor.map((id) => ({ id })),
  })),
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
  // 고를 카드(`choose`)는 묻는 값(먹는 장수·바닥 장수)을 바꾸지 않아 물음에 적지 않는다(시험이 본다)
  return `${PLAYERS_LABEL[scene.players]} 하는 민화투에서 내 차례예요. 그림의 낼 카드를 내고, 더미 맨 위의 뒤집을 카드를 뒤집어요. ${FLIP_ASK[asked]}`;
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
  else {
    const same = scene.floor.filter((id) => monthOf(id) === m);
    out.push(
      same.length === 1
        ? `낸 ${month()} 카드는 바닥의 같은 달 하나와 함께 먹어요. 이제 바닥에 ${month()} 카드가 없어요.`
        : `낸 ${month()} 카드는 바닥의 같은 달 둘 가운데 하나를 골라 함께 먹어요. 바닥에는 ${month()} 카드가 하나 남아요.`,
    );
  }
  const flipTook = events.flatMap((e) =>
    (e.type === "flipped" || e.type === "picked") && e.seat === ME
      ? e.took
      : [],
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
  lines.push(
    asked === "eat"
      ? `그래서 이 차례에 먹는 카드는 ${copula(say(quizFact.eat(scene)))}.`
      : `그래서 차례를 마치면 바닥에 ${say(quizFact.floorAfter(scene))} 남아요.`,
  );
  return lines.join(" ");
}

function dealQuestion(q: Extract<TurnQuiz, { kind: "deal" }>): string {
  return `${PLAYERS_LABEL[q.players]} 하는 민화투에서 처음 카드를 나누면 ${topic(PART_NAME[q.part])} 몇 장일까요?`;
}

function dealExplain(q: Extract<TurnQuiz, { kind: "deal" }>, say: Say): string {
  const p = q.players;
  return `${PLAYERS_LABEL[p]} 하면 손패 ${say(ruleFact.deal(p, "hand"))}씩, 바닥 ${say(ruleFact.deal(p, "floor"))}, 더미 ${ro(say(ruleFact.deal(p, "deck")))} 시작해요. 셋이서 할 때 장수와 달라요.`;
}

function redealQuestion(q: Extract<TurnQuiz, { kind: "redeal" }>): string {
  const tags = FLOOR_TAGS.slice(0, q.floors.length).join("·");
  return `${PLAYERS_LABEL[q.players]} 하는 민화투에서 처음 카드를 나눴을 때 바닥이 그림의 ${tags} 가운데 하나처럼 깔렸다고 해 봐요. 다시 섞어 나눠야 하는 바닥은 어느 것일까요?`;
}

function redealExplain(
  q: Extract<TurnQuiz, { kind: "redeal" }>,
  say: Say,
): string {
  const at = q.floors.findIndex((f) => floorHasFour(f));
  const floor = q.floors[at] as string[];
  const four = floor.find(
    (id) => floor.filter((x) => monthOf(x) === monthOf(id)).length === 4,
  ) as string;
  return `${FLOOR_TAGS[at]} 바닥에 ${say(quizFact.month(four))} 카드 ${subj(say(ruleFact.perMonth()))} 다 깔렸어요. 그 달은 아무도 먹을 수 없어 다시 섞어 나눠요. 다른 바닥은 같은 달이 많아야 셋이라 그대로 시작해요.`;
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
  const top = topSeats(scene, q.dealer).map((s) => seatName(n, s));
  const head =
    "다음 판 선은 앞 판 선이 아니라, 앞 판에서 판 점수가 가장 높은 사람이에요.";
  if (top.length === 1)
    return `${head} 판 점수가 가장 높은 사람은 ${copula(top[0] as string)}. 그래서 둘째 판 ${topic("선")} ${copula(answer)}.`;
  const order = Array.from({ length: n }, (_, k) =>
    seatName(n, (q.dealer + k) % n),
  ).join(" → ");
  return `${head} 그런 사람이 ${wa(top[0] as string)} ${top[1]} 둘이에요. 이럴 때는 앞 판 선부터 자리 차례(${order})로 보아 먼저 오는 사람이 선이에요. 그래서 둘째 판 ${topic("선")} ${copula(answer)}.`;
}

function turnQuiz(q: TurnQuiz): Quiz {
  const answer = turnAnswer(q);
  const made = collect<Quiz>((say) => {
    // 보기 차례는 문제 고르기(edge-select-suite)가 공용 정답 자리 셈으로 정했다. 화면은 그대로 보인다
    const base = {
      kind: "quiz" as const,
      options: [...q.options],
      answer,
      ordered: false,
      placed: "문제",
    };
    switch (q.kind) {
      case "flip":
        return {
          ...base,
          question: flipQuestion(q.scene, q.asked),
          scene: flipPicture(q.scene),
          explain: flipExplain(q.scene, q.asked, say),
        };
      case "deal":
        return {
          ...base,
          question: dealQuestion(q),
          explain: dealExplain(q, say),
        };
      case "redeal":
        return {
          ...base,
          question: redealQuestion(q),
          scene: floorsPicture(q),
          explain: redealExplain(q, say),
        };
      case "dealer":
        return {
          ...base,
          question: dealerQuestion(q, say),
          explain: dealerExplain(q, q.options[answer] as string),
        };
    }
  });
  TURN_STEP_QUIZ.set(made, q);
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

export const TURN_LESSON_ID = "turn-cases";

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
          `화투는 열두 달이 ${say(ruleFact.perMonth())}씩, 모두 ${copula(say(ruleFact.total()))}. 카드 왼쪽 위 숫자가 달이에요.`,
          PLACES,
          `셋이서 하면 손패 ${say(ruleFact.deal(3, "hand"))}씩, 바닥 ${say(ruleFact.deal(3, "floor"))}, 더미 ${ro(say(ruleFact.deal(3, "deck")))} 시작해요.`,
          `둘이서 하면 손패 ${say(ruleFact.deal(2, "hand"))}씩, 바닥 ${say(ruleFact.deal(2, "floor"))}, 더미 ${copula(say(ruleFact.deal(2, "deck")))}.`,
          `넷이서 하면 손패 ${say(ruleFact.deal(4, "hand"))}씩, 바닥 ${say(ruleFact.deal(4, "floor"))}, 더미 ${copula(say(ruleFact.deal(4, "deck")))}.`,
          `처음 깐 바닥에 같은 달 카드 ${subj(say(ruleFact.perMonth()))} 다 깔리면 아무도 그 달 카드를 가져갈 수 없어, 카드를 다시 섞어 나눠요.`,
          "나와 함께 치는 사람을 지우·하준·서연이라고 부를게요. 앉은 자리 차례는 셋이서면 나 → 지우 → 하준 → 나, 넷이서면 나 → 지우 → 하준 → 서연 → 나예요.",
          "가장 먼저 카드를 내는 사람을 **선**이라고 해요. 차례는 선부터 자리 차례로 돌아요.",
          "모두 손패를 다 내면 판이 끝나요. 그때 저마다 가져온 카드로 점수를 매기는데, 이것을 **판 점수**라고 해요. 모두가 똑같이 나눠 가졌을 때의 몫(**본**)보다 적게 가져온 사람은 판 점수가 빼기(−)가 돼요.",
          "첫 판의 선은 무작위로 정하고, 다음 판의 선은 앞 판에서 판 점수가 가장 높은 사람이에요.",
          "판 점수가 가장 높은 사람이 여럿이면, 앞 판 선부터 자리 차례로 보아 그 가운데 먼저 오는 사람이 선이에요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "뒤집은 카드가 같은 달일 때",
        body: [
          "내 차례에는 손패에서 카드 하나를 내고, 바닥의 같은 달 카드와 함께 가져와요. 이것을 **먹는다**고 해요.",
          `바닥에 같은 달 카드가 없으면 낸 카드는 바닥에 놓이고, 하나면 그 카드와 함께, 둘이면 하나를 골라, 셋이면 그 달 ${obj(say(ruleFact.perMonth()))} 다 먹어요.`,
          "카드를 낸 다음에는 더미 맨 위 카드를 뒤집어요. 뒤집은 카드도 **뒤집을 때의 바닥**에 같은 달이 있으면 같은 방법으로 먹고, 뒤집은 카드로 먹은 카드도 내 것이에요.",
          "뒤집은 카드가 방금 낸 카드와 같은 달이면, 낸 카드가 바닥에 무엇을 남겼는지에 따라 이렇게 돼요.",
          "낸 카드가 짝이 없어 바닥에 놓였으면, 뒤집은 카드가 그 낸 카드를 먹어요.",
          "낸 카드가 바닥의 같은 달 하나를 먹었으면 그 달이 바닥에 없어, 뒤집은 카드는 바닥에 놓여요.",
          "낸 카드가 바닥의 같은 달 둘 가운데 하나를 골라 먹었으면, 뒤집은 카드가 바닥에 남은 그 달 카드를 먹어요.",
        ],
      })),
      ...(RECORD.turn as TurnRecord[]).map((r) => turnQuiz(turnQuizOf(r))),
    ],
  };
}

/** 단원(처음 쓸 때 한 번 만든다) */
let made: TurnLesson | null = null;
export function turnCasesLessonOnce(): TurnLesson {
  made ??= turnCasesLesson();
  return made;
}
