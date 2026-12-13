/*
 * 고스톱 배우기 「한 차례」 세 단원(docs/60-curriculum-gostop.md 4절 ④, G1·G2·G4의 빈 경우):
 * 짝이 둘·셋일 때 · 피 받기(뻑·쪽·따닥·싹쓸이) · 고·스톱을 묻는 때와 나가리.
 * 내 차례 하나(바닥·낼 카드·뒤집을 카드)를 보고 먹는 카드 수, 받는 피 수, 고르는지, 차례 뒤 어떻게 되는지를 고른다.
 * - 정답은 turn-quiz.ts의 판정(`turnAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진 `step`과 같다.
 * - 글 속 숫자는 근거 항목(`TurnFact`)이 채운다. 시험(turn-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 */
import type { GameEvent, GostopView, Special } from "@game/gostop-engine";
import { cardOf, type Month, monthOf } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, hasBatchim, obj, ro, subj, topic } from "@/lib/josa";
import type { MissionContext, MissionStatus } from "@/tutorial/types";

import type { GostopLesson } from "../tutorial";

import { KIND_NAME } from "./score-quiz";
import {
  AFTER_TEXT,
  type Asked,
  CHOOSE_TEXT,
  engineOutcome,
  engineTurn,
  isLastTurn,
  ME,
  quizFact,
  ruleFact,
  sameValue,
  sceneDeal,
  seatName,
  type TurnConcept,
  type TurnFact,
  type TurnQuiz,
  type TurnScene,
  toldTurn,
  turnAnswer,
} from "./turn-quiz";

/* ───────────────────────── 단원 꼴 ───────────────────────── */

type Mission = Extract<GostopLesson["steps"][number], { kind: "mission" }>;

export interface TurnLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz | Mission)[];
}

type Say = (fact: TurnFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const TURN_STEP_FACTS = new Map<
  TurnLesson["steps"][number],
  TurnFact[]
>();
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

export const PLAYERS_LABEL = { 2: "맞고", 3: "셋이서" } as const;

/** 피를 묻는 문제는 상대마다 먹은 패의 피 줄을 함께 보인다(누가 무엇을 줄 수 있는지) */
export function turnPicture(scene: TurnScene, asked: Asked): HwatuPicture {
  const rows: PictureRow[] = [
    { label: "바닥", cards: scene.floor.map((id) => ({ id })) },
    { label: "낼 카드", cards: [{ id: scene.play }] },
    { label: "뒤집을 카드", cards: [{ id: scene.flip }] },
  ];
  // 먹은 패는 그림에 없는 카드를 채운 판에서 읽는다(`rest`로 나머지 카드를 먹은 자리도 있다)
  const captured = sceneDeal(scene).captured;
  if (asked === "pi")
    for (let seat = 1; seat < scene.players; seat++)
      rows.push({
        label: `${seatName(scene, seat)} 피`,
        cards: (captured[seat] ?? [])
          .filter((id) => cardOf(id).kind === "pi")
          .map((id) => ({ id })),
      });
  return { caption: PLAYERS_LABEL[scene.players], rows };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

const PLACES =
  "손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**, 엎어 쌓아 둔 나머지 카드를 **더미**라고 해요.";
const EAT =
  "내 차례에는 손패에서 카드 하나를 내고, 더미 맨 위 카드 하나를 뒤집어요. 낸 카드와 뒤집은 카드는 저마다 바닥의 같은 달 카드와 짝을 지어 가져와요. 이것을 **먹는다**고 하고, 가져온 카드를 **먹은 패**라고 해요.";
const KINDS_HEAD =
  "카드는 그림에 따라 **광**·**열끗**·**띠**·**피**로 나뉘어요. 광은 몇 장 없는 귀한 카드이고, 피는 가장 흔한 카드예요.";
const VALUE =
  "종류가 다르면 점수를 셀 때 쓰임이 달라, 같은 달이라도 값이 달라요.";
const KINDS = `${KINDS_HEAD} 피 가운데 「쌍」 도장이 찍힌 카드를 **쌍피**라고 하고, 도장이 없는 피를 보통 피라고 불러요. ${VALUE}`;
/**
 * 「쌍피」라는 이름 없이 알리는 꼴. 첫 단원 바로 뒤에 놓이는 단원은 고스톱 배우기 전체 용어 순서(「점수」 단원이 쌍피를 알린다)를
 * 지키려고 이름을 쓰지 않는다
 */
const KINDS_NO_SSANG = `${KINDS_HEAD} 피 가운데 「쌍」 도장이 찍힌 피는 귀하고, 도장이 없는 피를 보통 피라고 불러요. ${VALUE}`;
const MATGO =
  "나와 함께 치는 다른 사람을 **상대**라고 해요. 둘이 하는 고스톱을 **맞고**라고 하고, 셋이 하는 고스톱은 「셋이서」라고 불러요. 셋이서 하면 상대가 둘이에요.";
const PPEOK =
  "**뻑**: 낸 카드로 바닥 카드 하나를 먹으려는데 뒤집은 카드도 같은 달이라, 낸 카드·바닥 카드·뒤집은 카드가 모두 바닥에 남은 것이에요. 뻑을 만드는 것을 「뻑을 싼다」고 해요.";
const LAST_TURN =
  "모든 사람이 손패를 다 써 판이 끝나는 차례를 「판의 마지막 차례」라고 해요.";

/* ───────────────────────── 문제 글 ───────────────────────── */

/** 바닥의 같은 달 석 장마다 누가 쌌는지 */
function stackLines(scene: TurnScene, say: Say): string[] {
  const counts = new Map<Month, string[]>();
  for (const id of scene.floor)
    counts.set(monthOf(id), [...(counts.get(monthOf(id)) ?? []), id]);
  const out: string[] = [];
  for (const [month, ids] of counts) {
    if (ids.length !== 3) continue;
    const owner = scene.owners?.[month];
    const head = `바닥의 ${say(quizFact.month(ids[0] as string))} ${say(ruleFact.stackSize())}`;
    out.push(
      owner === undefined
        ? `${topic(head)} 처음 깔 때부터 바닥에 있던 카드예요.`
        : owner === ME
          ? `${topic(head)} 내가 싼 뻑이에요.`
          : `${topic(head)} ${subj(seatName(scene, owner))} 싼 뻑이에요.`,
    );
  }
  return out;
}

const ASK_TEXT: Record<Asked, (scene: TurnScene) => string> = {
  eat: () => "이 차례에 내가 먹는 카드는 모두 몇 장일까요?",
  pi: (scene) =>
    scene.players === 2
      ? "이 차례에 상대에게서 받는 피는 몇 장일까요?"
      : "이 차례에 두 상대에게서 받는 피는 모두 몇 장일까요?",
  choose: () => "이 차례에 바닥 카드를 골라야 할까요?",
  after: () => "이 차례를 마치면 어떻게 될까요?",
};

function questionOf(q: TurnQuiz, say: Say): string {
  const { scene } = q;
  const lines: string[] = [
    `${scene.players === 2 ? "맞고" : "셋이서 하는 고스톱"}에서 내 차례예요. 그림의 낼 카드를 내고, 더미 맨 위의 뒤집을 카드를 뒤집어요.`,
    ...stackLines(scene, say),
  ];
  for (const id of scene.choose ?? [])
    lines.push(
      `바닥 카드를 골라야 하면 ${obj(KIND_NAME[cardOf(id).kind])} 골라요.`,
    );
  if (isLastTurn(scene))
    lines.push(
      "판의 마지막 차례예요. 낼 카드가 내 마지막 손패이고, 다른 사람 손패는 다 썼어요.",
    );
  if (scene.myGo) {
    const at = say(quizFact.goScore(scene));
    lines.push(
      `나는 앞에서 고를 불렀고, 그때 점수는 ${at}${hasBatchim(at) ? "이었어요" : "였어요"}.`,
    );
  }
  if (q.asked === "after")
    lines.push(`이 차례 뒤 내 점수는 ${copula(say(quizFact.score(scene)))}.`);
  lines.push(ASK_TEXT[q.asked](scene));
  return lines.join(" ");
}

/* ───────────────────────── 풀이 ───────────────────────── */

const STEAL_NAME = {
  jjok: "쪽",
  ttadak: "따닥",
  sweep: "싹쓸이",
} as const;

/** 같은 달 석 장을 넷째로 먹을 때: 누가 쌌는지에 따라 받는 피 */
function stackText(scene: TurnScene, month: Month, say: Say): string {
  const owner = scene.owners?.[month];
  const eat = `같은 달 셋과 함께 ${obj(say(ruleFact.eatAll()))} 다 먹어요.`;
  if (owner === undefined)
    return `${eat} 처음 깔 때부터 있던 카드라 싼 사람이 없어 피는 받지 않아요.`;
  if (owner === ME)
    return `${eat} 내가 싼 뻑을 내가 먹었으니 자뻑이라 상대마다 피를 ${say(ruleFact.steal("selfStack"))}씩 받아요.`;
  return `${eat} 상대가 싼 뻑이라 상대마다 피를 ${say(ruleFact.steal("stack"))} 받아요.`;
}

/** 이 차례에 일어난 일을 엔진 사건 차례대로 풀어 쓴다 */
function narrate(scene: TurnScene, say: Say): string[] {
  const out: string[] = [];
  const m = monthOf(scene.play);
  const fm = monthOf(scene.flip);
  const onFloor = scene.floor.filter((id) => monthOf(id) === m);
  const { events, state } = engineTurn(scene);
  const specials = events.flatMap((e) =>
    e.type === "special" && e.seat === ME ? [e.kind] : [],
  );
  const chose = events.flatMap((e) =>
    e.type === "chose" && e.seat === ME ? [e.card] : [],
  );
  // 낸 카드
  if (onFloor.length === 0)
    out.push("낸 카드는 바닥에 같은 달이 없어 바닥에 놓여요.");
  else if (onFloor.length === 1)
    out.push(
      specials.includes("ppeok")
        ? "낸 카드는 바닥의 같은 달 하나와 짝이 맞아요."
        : "낸 카드는 바닥의 같은 달 하나와 함께 먹어요.",
    );
  else if (onFloor.length === 2) {
    const [a, b] = onFloor as [string, string];
    const same = sameValue(a, b);
    // 따닥이면 낸 카드가 바닥 둘과 짝이 맞은 뒤 뒤집은 넷째까지 다 먹는다(먹는 일은 뒤집은 뒤에 말한다)
    const ttadak = specials.includes("ttadak");
    out.push(
      ttadak
        ? "낸 카드는 바닥의 같은 달 둘과 짝이 맞아요."
        : same
          ? "바닥의 같은 달 둘이 모두 보통 피라 값이 같아, 낸 카드는 고르지 않고 하나와 함께 먹어요."
          : scene.choose?.length
            ? `바닥의 같은 달 둘 가운데 ${obj(KIND_NAME[cardOf(chose[0] as string).kind])} 골라 낸 카드와 함께 먹어요.`
            : "바닥의 같은 달 둘은 값이 달라, 둘 가운데 하나를 골라 낸 카드와 함께 먹어요.",
    );
  } else out.push(`낸 카드는 바닥의 ${stackText(scene, m, say)}`);
  // 뒤집은 카드
  if (specials.includes("jjok"))
    out.push(
      `뒤집은 카드가 바닥에 놓인 낸 카드와 같은 달이라 바로 먹어요. 쪽이라 상대마다 피를 ${say(ruleFact.steal("jjok"))} 받아요.`,
    );
  else if (specials.includes("ppeok"))
    out.push(
      "뒤집은 카드도 같은 달이라 뻑이에요. 낸 카드·바닥 카드·뒤집은 카드가 모두 바닥에 남아 그 달 카드는 하나도 못 먹어요.",
    );
  else if (specials.includes("ttadak"))
    out.push(
      `뒤집은 카드가 그 달 넷째 카드라 따닥이에요. 낸 카드·바닥의 둘·뒤집은 카드, 그 달 ${obj(say(ruleFact.eatAll()))} 다 먹고, 상대마다 피를 ${say(ruleFact.steal("ttadak"))} 받아요.`,
    );
  else {
    const fl = scene.floor.filter((id) => monthOf(id) === fm);
    if (fl.length === 0)
      out.push("뒤집은 카드는 바닥에 같은 달이 없어 바닥에 놓여요.");
    else if (fl.length === 1)
      out.push("뒤집은 카드는 바닥의 같은 달 하나와 함께 먹어요.");
    else if (fl.length === 2) {
      const [a, b] = fl as [string, string];
      const same = sameValue(a, b);
      out.push(
        same
          ? "뒤집은 카드와 같은 달이 바닥에 둘인데 모두 보통 피라 값이 같아, 고르지 않고 하나와 함께 먹어요."
          : `뒤집은 카드와 같은 달 둘 가운데 ${obj(KIND_NAME[cardOf(chose.at(-1) as string).kind])} 골라 함께 먹어요.`,
      );
    } else out.push(`뒤집은 카드는 바닥의 ${stackText(scene, fm, say)}`);
  }
  // 싹쓸이
  if (specials.includes("sweep"))
    out.push(
      `차례를 마칠 때 바닥이 비어 싹쓸이예요. 상대마다 피를 ${say(ruleFact.steal("sweep"))} 받아요.`,
    );
  else if (state.floor.length === 0 && isLastTurn(scene))
    out.push("바닥이 비었지만 판의 마지막 차례라 싹쓸이 피는 받지 않아요.");
  const stealing = specials.filter(
    (s) =>
      s === "jjok" ||
      s === "ttadak" ||
      s === "sweep" ||
      s === "stack" ||
      s === "selfStack",
  );
  if (stealing.length >= 2)
    out.push(
      `${subj(stealing.map((s) => (s === "stack" || s === "selfStack" ? "뻑 먹기" : STEAL_NAME[s])).join("·"))} 겹쳐 받는 피를 모두 더해요.`,
    );
  return out;
}

/** 상대마다 피를 줄 수 있는지 */
function giveLines(scene: TurnScene): string[] {
  const out: string[] = [];
  const { events } = engineTurn(scene);
  const stealing = events.some(
    (e) =>
      e.type === "special" &&
      e.seat === ME &&
      ["jjok", "ttadak", "sweep", "stack", "selfStack"].includes(e.kind),
  );
  if (!stealing) return out;
  const captured = sceneDeal(scene).captured;
  for (let seat = 1; seat < scene.players; seat++) {
    const pis = (captured[seat] ?? []).filter((id) => cardOf(id).kind === "pi");
    const name = seatName(scene, seat);
    if (pis.length === 0)
      out.push(`${topic(name)} 피가 하나도 없어 주지 않아요.`);
    else if (pis.every((id) => cardOf(id).piValue === 2))
      out.push(
        `${topic(name)} 보통 피가 없어 쌍피를 줘요. 쌍피도 카드 하나라 받는 피는 하나로 세요.`,
      );
  }
  if (scene.players === 3) out.push("두 상대에게서 따로 받아요.");
  return out;
}

/** 차례 뒤: 고·스톱을 묻는지, 마지막 차례면 어떻게 끝나는지 */
function afterLines(scene: TurnScene, say: Say): string[] {
  const o = engineOutcome(scene);
  const where = scene.players === 2 ? "맞고는" : "셋이서는";
  const out = [
    `이 차례 뒤 내 점수는 ${copula(say(quizFact.score(scene)))}. ${where} ${say(ruleFact.threshold(scene.players))}부터 고·스톱을 물어요.`,
  ];
  if (scene.myGo)
    out.push(
      `나는 ${say(quizFact.goScore(scene))}에서 고를 불렀으니 점수가 그보다 올라야 다시 물어요.`,
    );
  switch (o.after) {
    case "goStop":
      out.push("그래서 고·스톱을 물어요.");
      break;
    case "stop":
      out.push(
        "점수가 났지만 판의 마지막 차례라 이어 갈 차례가 없어요. 그래서 묻지 않고 스톱해 이겨요.",
      );
      break;
    case "next":
      out.push("그래서 묻지 않고 다음 사람 차례예요.");
      break;
    case "nagari":
      out.push(
        "판의 마지막 차례까지 아무도 스톱하지 못해 나가리로 끝나요. 점수가 높은 사람이 있어도 이기지 않아요.",
      );
      break;
    case "higher":
      throw new Error("엔진은 「점수가 높은 사람이 이긴다」로 끝내지 않는다");
  }
  return out;
}

function explainOf(q: TurnQuiz, say: Say): string {
  const { scene } = q;
  switch (q.asked) {
    case "eat":
      return [
        ...narrate(scene, say),
        `그래서 이 차례에 먹는 카드는 ${copula(say(quizFact.eat(scene)))}.`,
      ].join(" ");
    case "pi":
      return [
        ...narrate(scene, say),
        ...giveLines(scene),
        `그래서 받는 피는 ${copula(say(quizFact.pi(scene)))}.`,
      ].join(" ");
    case "choose":
      return [
        ...narrate(scene, say),
        engineOutcome(scene).choose
          ? "그래서 이 차례에는 바닥 카드를 골라요."
          : "그래서 이 차례에는 바닥 카드를 고르지 않아요.",
      ].join(" ");
    case "after":
      return afterLines(scene, say).join(" ");
  }
}

function turnQuiz(q: TurnQuiz): Quiz {
  const answer = turnAnswer(q);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    // 장수 보기는 자료가 일부러 섞어 둔 차례라 화면에서도 섞는다(공용 `tutorial/answer-slots.ts`)
    ordered: false,
    question: questionOf(q, say),
    scene: turnPicture(q.scene, q.asked),
    options: [...q.options],
    answer,
    explain: explainOf(q, say),
  }));
  TURN_STEP_QUIZ.set(made, q);
  return made;
}

const quiz = (
  concept: TurnConcept,
  asked: Asked,
  scene: TurnScene,
  options: string[],
): Quiz => turnQuiz({ concept, asked, scene, options });

/* ───────────────────────── 미션 ───────────────────────── */

type Context = MissionContext<GostopView, GameEvent>;

/**
 * 내 첫 차례의 사건들(내가 낸 뒤 다른 사람이 내기 전까지). 아직 안 냈으면 null.
 * 고르기가 남았으면 `done`이 false다(tutorial.ts의 같은 판정과 같다)
 */
function myTurn({
  view,
  events,
}: Context): { events: GameEvent[]; done: boolean } | null {
  const me = view.mySeat;
  const start = events.findIndex((e) => e.type === "played" && e.seat === me);
  if (start < 0) return null;
  const out: GameEvent[] = [];
  for (const e of events.slice(start)) {
    if (e.type === "played" && e.seat !== me)
      return { events: out, done: true };
    out.push(e);
  }
  const done =
    view.phase !== "play" || view.turn !== me || view.decision?.kind === "play";
  return { events: out, done };
}

/** 내 첫 차례에 `kind`(쪽·따닥 등)가 나면 성공, 나지 않고 차례가 끝나면 실패 */
const madeSpecial =
  (kind: Special) =>
  (ctx: Context): MissionStatus => {
    const turn = myTurn(ctx);
    if (!turn) return null;
    const me = ctx.view.mySeat;
    if (
      turn.events.some(
        (e) => e.type === "special" && e.seat === me && e.kind === kind,
      )
    )
      return "success";
    return turn.done ? "fail" : null;
  };

/** 내 첫 차례에 바닥 카드 `card`를 골라 먹으면 성공, 다른 카드를 고르거나 고르지 않고 차례가 끝나면 실패 */
const chose =
  (card: string) =>
  (ctx: Context): MissionStatus => {
    const turn = myTurn(ctx);
    if (!turn) return null;
    const me = ctx.view.mySeat;
    const pick = turn.events.find((e) => e.type === "chose" && e.seat === me);
    if (pick?.type === "chose") return pick.card === card ? "success" : "fail";
    return turn.done ? "fail" : null;
  };

const YES = CHOOSE_TEXT.yes;
const NO = CHOOSE_TEXT.no;
const A = AFTER_TEXT;

/* ───────────────────────── 짝이 둘·셋일 때(G1) ───────────────────────── */

function casesLesson(): TurnLesson {
  return {
    id: "turn-cases",
    title: "한 차례: 짝이 둘·셋일 때",
    summary: "바닥에 같은 달이 둘·셋일 때 먹는 법과 판 나누기",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "판 나누기와 선",
        body: [
          `화투 카드는 그림마다 달이 정해져 있고, 한 달에 ${say(ruleFact.perMonth())}씩이에요.`,
          PLACES,
          `${MATGO} 맞고는 손패 ${say(ruleFact.deal(2, "hand"))}씩, 바닥 ${say(ruleFact.deal(2, "floor"))}, 더미 ${ro(say(ruleFact.deal(2, "deck")))} 시작해요.`,
          `셋이 하면 손패 ${say(ruleFact.deal(3, "hand"))}씩, 바닥 ${say(ruleFact.deal(3, "floor"))}, 더미 ${copula(say(ruleFact.deal(3, "deck")))}.`,
          `처음 깐 바닥에 같은 달 카드 ${subj(say(ruleFact.perMonth()))} 다 깔리면 다시 섞어 나눠요.`,
          "가장 먼저 카드를 내는 사람을 **선**이라고 해요. 첫 판의 선은 무작위로 정하고, 다음 판은 앞 판에서 이긴 사람이 선이에요. 앞 판에서 아무도 이기지 못했으면 선이 그대로예요.",
        ],
      })),
      collect<Explain>(() => ({
        kind: "explain",
        title: "한 차례에 하는 일",
        body: [
          EAT,
          "바닥에 같은 달이 없으면 그 카드는 바닥에 놓여요. 바닥에 같은 달이 하나면 그 카드와 함께 먹어요.",
          KINDS_NO_SSANG,
          "바닥에 같은 달이 둘이면 둘 가운데 하나를 골라 먹어요. 값이 다르면 광처럼 귀한 카드를 고르는 게 좋아요.",
          "다만 둘이 모두 보통 피라 값이 같으면 무엇을 먹어도 같아, 고르지 않고 먹어요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "바닥에 같은 달이 셋",
        body: [
          PPEOK,
          `바닥에 같은 달이 셋이면 넷째 카드로 ${obj(say(ruleFact.eatAll()))} 다 먹어요. 넷째 카드가 낸 카드여도, 뒤집은 카드여도 그래요.`,
          "상대의 먹은 패에서 피를 가져오는 것을 「피를 받는다」고 해요. 상대가 싼 뻑을 먹으면 상대에게서 피를 받아요.",
          "처음 깐 바닥에 같은 달이 셋 깔린 것은 뻑처럼 바닥에 셋이 모였지만 싼 사람이 없어요. 이것을 넷째 카드로 다 먹어도 피는 받지 않아요.",
        ],
      })),
      // 처음 깐 바닥(내 첫 차례): 5월 셋이 깔려 있다
      quiz(
        "match-three",
        "eat",
        {
          players: 2,
          left: 10,
          floor: ["05p", "05q", "05r", "01p", "02q", "07a", "09q", "11p"],
          play: "05a",
          flip: "03r",
          captured: [[], []],
        },
        ["2장", "4장", "3장", "5장"],
      ),
      quiz(
        "unowned-stack",
        "pi",
        {
          players: 2,
          left: 9,
          floor: ["06p", "06q", "06r", "02p", "03q", "10a", "12r", "01p"],
          play: "06a",
          flip: "09p",
          captured: [
            ["04a", "04p"],
            ["07p", "07r"],
          ],
        },
        ["1장", "2장", "0장", "3장"],
      ),
      quiz(
        "same-value",
        "choose",
        {
          players: 2,
          left: 10,
          floor: ["08p", "08q", "01g", "03r", "05a", "06p", "10q", "12r"],
          play: "08g",
          flip: "02p",
          captured: [[], []],
        },
        [YES, NO],
      ),
      // 값이 다른 둘(4월 열끗과 4월 피): 골라야 한다
      quiz(
        "choose-two",
        "choose",
        {
          players: 2,
          left: 10,
          floor: ["04a", "04p", "01p", "02q", "07r", "09q", "11p", "12a"],
          play: "04r",
          flip: "06p",
          captured: [[], []],
        },
        [NO, YES],
      ),
      quiz(
        "match-three",
        "eat",
        {
          players: 2,
          left: 9,
          floor: ["10a", "10p", "10q", "02r", "05q", "08p", "11q", "12a"],
          play: "02a",
          flip: "10r",
          captured: [
            ["03g", "03p"],
            ["07q", "07a"],
          ],
        },
        ["6장", "4장", "2장", "5장"],
      ),
      quiz(
        "unowned-stack",
        "pi",
        {
          players: 2,
          left: 9,
          floor: ["11p", "11q", "11d", "01r", "05a", "06p", "08a", "09r"],
          play: "04r",
          flip: "11g",
          captured: [
            ["02a", "02q"],
            ["03p", "03r"],
          ],
        },
        ["0장", "1장", "2장", "4장"],
      ),
      quiz(
        "same-value",
        "choose",
        {
          players: 2,
          left: 9,
          floor: ["09p", "09q", "04r", "06a", "07q", "10p", "12g", "01p"],
          play: "04a",
          flip: "09a",
          captured: [
            ["02p", "02q"],
            ["05a", "05q"],
          ],
        },
        [NO, YES],
      ),
      {
        kind: "mission",
        title: "골라 먹기",
        objective:
          "바닥에 같은 달 카드가 둘 있어요. 짝이 맞는 카드를 내고, 둘 가운데 **광**을 골라 먹으세요.",
        hint: "손의 8월 피를 내면 바닥의 8월 광과 8월 피 가운데 하나를 골라요.",
        scenario: {
          hands: [
            ["08q", "04p", "06q"],
            ["10q", "11q", "12d"],
          ],
          floor: ["08g", "08p", "03p", "05q"],
          deck: ["09p", "02p", "02q", "07p", "07q", "01p"],
        },
        check: chose("08g"),
        success: "광을 골라 먹었어요! 값이 다른 둘이면 더 귀한 카드를 골라요.",
        fail: "피를 골랐어요. 같은 달 둘이 값이 다르면 광처럼 귀한 카드를 골라 보세요.",
        solution: [
          { type: "play", card: "08q" },
          { type: "choose", card: "08g" },
        ],
        mistake: [
          { type: "play", card: "08q" },
          { type: "choose", card: "08p" },
        ],
      },
    ],
  };
}

/* ───────────────────────── 피 받기(G2) ───────────────────────── */

/** 두 번째 바퀴(손패 아홉 장)의 맞고 장면 재료: 나와 상대가 한 번씩 먹었다 */
const FLOOR_B = ["01p", "05q", "07a", "09r", "11q", "12a", "04p", "08q"];

/*
 * 판의 마지막 차례 장면(맞고, 내가 마지막에 낸다)의 내 먹은 패. 그림에 없는 나머지 카드는 모두 상대가 먹었다(`rest`).
 * 둘 다 점수가 나지 않은 채(맞고 기준 아래) 마지막 차례에 온 판이다. 약은 한 장씩 빠지게 나눴다(시험이 점수를 센다)
 */
/** 광 둘·열끗 넷·띠 다섯·보통 피 열하나 */
const END_ME_SWEEP = [
  "03g",
  "08g",
  "02a",
  "04a",
  "05a",
  "06a",
  "01r",
  "02r",
  "04r",
  "06r",
  "09r",
  "02p",
  "02q",
  "03p",
  "03q",
  "04p",
  "04q",
  "05p",
  "05q",
  "07p",
  "07q",
  "08p",
];
/*
 * 아래 내 먹은 패는 달마다 짝(둘)이나 넷으로 먹은 것이다(줄마다 한 달). 상대가 먹은 나머지도 같다(시험이 공용 판정으로 본다).
 * 점수는 주석에 적지 않는다. 차례 앞 점수가 두 사람 모두 기준 아래인지, 차례 뒤 점수는 얼마인지 시험이 엔진으로 센다
 */
/** 광 둘(3월 광을 먹으면 3광)·열끗 넷·띠 여섯·보통 피 열 */
const END_ME_GWANG = [
  ...["01g", "01r", "01p", "01q"],
  ...["02a", "02p"],
  ...["03r", "03q"],
  ...["04r", "04p"],
  ...["06a", "06p"],
  ...["07r", "07p"],
  ...["08g", "08p"],
  ...["09r", "09q"],
  ...["10a", "10q"],
  ...["12a", "12r"],
];
/** 고도리 새 둘(8월 열끗을 먹으면 고도리)·광 셋·열끗 넷·띠 다섯 */
const END_ME_GODORI = [
  ...["02a", "02r", "02p", "02q"],
  ...["03g", "03r", "03p", "03q"],
  ...["04a", "04r"],
  ...["06a", "06r"],
  ...["08g", "08q"],
  ...["10a", "10r", "10p", "10q"],
  ...["11g", "11d"],
];
/** 나가리 장면: 비광이 섞인 광 둘·열끗 여섯·띠 넷 */
const END_ME_NAGARI = [
  ...["02a", "02r", "02p", "02q"],
  ...["03g", "03q"],
  ...["05a", "05p"],
  ...["06a", "06q"],
  ...["07a", "07r"],
  ...["09a", "09r"],
  ...["12g", "12a", "12r", "12d"],
];
/** 나가리 장면: 광 둘·열끗 넷·띠 넷 */
const END_ME_NAGARI2 = [
  ...["02a", "02r", "02p", "02q"],
  ...["03g", "03r"],
  ...["05p", "05q"],
  ...["07a", "07r"],
  ...["08a", "08g", "08p", "08q"],
  ...["09a", "09r"],
];

function specialLesson(): TurnLesson {
  return {
    id: "turn-special",
    title: "피 받기: 뻑·쪽·따닥·싹쓸이",
    summary: "상대에게서 피를 몇 장 받는지 센다",
    steps: [
      collect<Explain>(() => ({
        kind: "explain",
        title: "피 받기",
        body: [
          PLACES,
          EAT,
          KINDS,
          MATGO,
          "상대의 먹은 패에서 피를 가져오는 것을 「피를 받는다」고 해요. 다음 두 쪽에서 배우는 경우가 생기면 피를 받고, 셋이서 하면 두 상대에게서 따로 받아요. 그림에는 셋이서 하는 두 상대를 지우·하준으로 적어요.",
          "상대는 보통 피를 먼저 주고, 보통 피가 없으면 쌍피를 줘요. 쌍피도 카드 하나라 받는 피는 하나로 세요. 피가 하나도 없으면 주지 않아요.",
          "한 차례에 여러 경우가 겹치면 받는 피를 모두 더해요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "뻑과 뻑 먹기",
        body: [
          PPEOK,
          "뻑을 싸면 이 차례에 그 달 카드는 하나도 못 먹어요.",
          `바닥에 같은 달이 셋이면 넷째 카드로 ${obj(say(ruleFact.eatAll()))} 다 먹어요. 상대가 싼 뻑을 이렇게 먹으면 상대마다 피를 ${say(ruleFact.steal("stack"))} 받아요.`,
          `**자뻑**: 내가 싼 뻑을 내가 먹는 것이에요. 상대마다 피를 ${say(ruleFact.steal("selfStack"))}씩 받아요.`,
          "처음 깐 바닥에 같은 달이 셋 깔린 것은 싼 사람이 없어, 다 먹어도 피를 받지 않아요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "쪽·따닥·싹쓸이",
        body: [
          `**쪽**: 짝이 없어 바닥에 놓은 낸 카드를, 같은 달인 뒤집은 카드가 바로 먹는 것이에요. 상대마다 피를 ${say(ruleFact.steal("jjok"))} 받아요.`,
          `**따닥**: 바닥에 같은 달이 둘일 때 그 달 셋째 카드를 냈는데, 뒤집은 카드가 그 달 넷째라 바닥의 둘까지 그 달 ${obj(say(ruleFact.eatAll()))} 다 먹는 것이에요. 상대마다 피를 ${say(ruleFact.steal("ttadak"))} 받아요.`,
          `**싹쓸이**: 차례를 마칠 때 바닥에 카드가 하나도 남지 않은 것이에요. 상대마다 피를 ${say(ruleFact.steal("sweep"))} 받아요.`,
          `${LAST_TURN} 판의 마지막 차례에 바닥을 쓸면 싹쓸이 피는 받지 않아요.`,
        ],
      })),
      quiz(
        "ppeok",
        "eat",
        {
          players: 2,
          left: 9,
          floor: ["03p", "01p", "05q", "07a", "09r", "11q", "12a", "04p"],
          play: "03g",
          flip: "03q",
          captured: [
            ["06p", "06q"],
            ["10p", "10a"],
          ],
        },
        ["0장", "2장", "3장", "4장"],
      ),
      quiz(
        "jjok",
        "pi",
        {
          players: 2,
          left: 9,
          floor: FLOOR_B,
          play: "02a",
          flip: "02p",
          captured: [
            ["06p", "06q"],
            ["10p", "10a"],
          ],
        },
        ["0장", "1장", "2장", "3장"],
      ),
      quiz(
        "ttadak",
        "pi",
        {
          players: 2,
          left: 9,
          floor: ["10p", "10q", "01r", "05q", "07a", "12a", "04p", "08q"],
          play: "10a",
          flip: "10r",
          captured: [
            ["06p", "06q"],
            ["09p", "09r"],
          ],
        },
        ["1장", "0장", "2장", "4장"],
      ),
      // 상대가 첫 차례에 5월 뻑을 쌌다(그 차례엔 아무것도 못 먹었고, 다음 차례에 8월 둘을 먹었다)
      quiz(
        "stack",
        "pi",
        {
          players: 2,
          left: 8,
          floor: [
            "05p",
            "05q",
            "05r",
            "01p",
            "03q",
            "07a",
            "10p",
            "12r",
            "04r",
            "11q",
          ],
          play: "05a",
          flip: "09q",
          captured: [
            ["06p", "06q", "02a", "02p"],
            ["08p", "08a"],
          ],
          owners: { 5: 1 },
        },
        ["2장", "0장", "1장", "3장"],
      ),
      // 내가 첫 차례에 7월 뻑을 쌌다
      quiz(
        "self-stack",
        "pi",
        {
          players: 2,
          left: 8,
          floor: [
            "07p",
            "07q",
            "07r",
            "01p",
            "03q",
            "10p",
            "12r",
            "04r",
            "11q",
            "06a",
          ],
          play: "07a",
          flip: "12a",
          captured: [
            ["02a", "02p"],
            ["08p", "08a", "09p", "09r"],
          ],
          owners: { 7: ME },
        },
        ["1장", "4장", "0장", "2장"],
      ),
      quiz(
        "sweep",
        "pi",
        {
          players: 2,
          left: 6,
          floor: ["01p", "06q"],
          play: "01g",
          flip: "06p",
          captured: [
            [
              "02a",
              "02p",
              "03p",
              "03q",
              "04r",
              "04p",
              "05r",
              "05p",
              "07p",
              "07q",
            ],
            [
              "08p",
              "08q",
              "09p",
              "09q",
              "10a",
              "10q",
              "11p",
              "11q",
              "12r",
              "12a",
              "04a",
              "04q",
            ],
          ],
        },
        ["0장", "2장", "1장", "3장"],
      ),
      quiz(
        "sweep-last",
        "pi",
        {
          players: 2,
          left: 1,
          before: 1,
          floor: ["01p", "06q"],
          play: "01g",
          flip: "06p",
          // 나머지 카드는 상대가 먹었다. 둘 다 점수가 나지 않은 채 마지막 차례에 왔다
          captured: [[...END_ME_SWEEP], []],
          rest: 1,
        },
        ["1장", "2장", "3장", "0장"],
      ),
      quiz(
        "steal-sum",
        "pi",
        {
          players: 2,
          left: 6,
          floor: [],
          play: "02a",
          flip: "02p",
          captured: [
            [
              "01g",
              "01p",
              "03p",
              "03q",
              "04r",
              "04p",
              "05r",
              "05p",
              "07p",
              "07q",
              "06r",
              "06p",
            ],
            [
              "08p",
              "08q",
              "09p",
              "09q",
              "10a",
              "10q",
              "11p",
              "11q",
              "12r",
              "12a",
              "04a",
              "04q",
            ],
          ],
        },
        ["1장", "3장", "2장", "0장"],
      ),
      quiz(
        "ssang-give",
        "pi",
        {
          players: 2,
          left: 9,
          floor: ["01p", "05q", "07a", "09r", "12a", "04p", "08q", "10r"],
          play: "03g",
          flip: "03p",
          captured: [
            ["06p", "06q"],
            ["11g", "11d"],
          ],
        },
        ["1장", "0장", "2장", "3장"],
      ),
      quiz(
        "no-pi",
        "pi",
        {
          players: 2,
          left: 9,
          floor: ["01p", "05q", "07a", "09r", "12a", "04p", "11q", "10r"],
          play: "03g",
          flip: "03r",
          captured: [
            ["06p", "06q"],
            ["08g", "08a"],
          ],
        },
        ["1장", "0장", "2장", "3장"],
      ),
      quiz(
        "each-opponent",
        "pi",
        {
          players: 3,
          left: 6,
          floor: ["01p", "05q", "09r", "11q", "12a", "04p"],
          play: "02a",
          flip: "02p",
          captured: [
            ["06p", "06q"],
            ["07p", "07r"],
            ["10p", "10a"],
          ],
        },
        ["1장", "4장", "0장", "2장"],
      ),
      {
        kind: "mission",
        title: "쪽 하기",
        objective:
          "바닥에 짝이 없는 카드를 내서, 뒤집은 카드로 바로 먹는 **쪽**을 해 보세요.",
        hint: "더미 맨 위는 3월 카드예요. 바닥에는 3월이 없어요.",
        scenario: {
          hands: [
            ["03g", "05p", "06q"],
            ["10q", "11q", "12d"],
          ],
          floor: ["05q", "07p", "09q", "04p"],
          deck: ["03p", "02p", "02q", "01p", "01q", "11p"],
          captured: [[], ["10p", "12a"]],
        },
        check: madeSpecial("jjok"),
        success: "쪽! 상대에게서 피를 받았어요.",
        fail: "짝이 맞는 카드를 내면 쪽이 되지 않아요. 바닥에 짝이 없는 3월 카드를 내 보세요.",
        solution: [{ type: "play", card: "03g" }],
        mistake: [{ type: "play", card: "05p" }],
      },
      {
        kind: "mission",
        title: "따닥 하기",
        objective:
          "바닥에 같은 달 카드가 둘 있어요. 그 달 셋째 카드를 내서 **따닥**을 해 보세요.",
        hint: "더미 맨 위는 9월 카드예요. 바닥에는 9월 피가 둘 있어요.",
        scenario: {
          hands: [
            ["09r", "05p", "06q"],
            ["10q", "11q", "12d"],
          ],
          floor: ["09p", "09q", "07p", "04p"],
          deck: ["09a", "02p", "02q", "01p", "01q", "11p"],
          captured: [[], ["10p", "12a"]],
        },
        check: madeSpecial("ttadak"),
        success: "따닥! 넷을 다 먹고 상대에게서 피를 받았어요.",
        fail: "바닥의 9월 피 둘과 같은 달인 손의 9월 띠를 내야, 뒤집힌 9월 넷째 카드까지 다 먹는 따닥이 돼요.",
        solution: [{ type: "play", card: "09r" }],
        mistake: [{ type: "play", card: "05p" }],
      },
    ],
  };
}

/* ───────────────────────── 고·스톱을 묻는 때와 나가리(G4) ───────────────────────── */

function gostopLesson(): TurnLesson {
  return {
    id: "turn-gostop",
    title: "고·스톱을 묻는 때와 나가리",
    summary: "점수가 나면 언제 묻는지, 아무도 스톱하지 못하면 어떻게 되는지",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "고·스톱을 묻는 때",
        body: [
          PLACES,
          "내 차례에는 손패에서 카드 하나를 내고, 더미 맨 위 카드 하나를 뒤집어요. 바닥의 같은 달 카드와 짝을 지어 가져온 카드를 **먹은 패**라고 해요.",
          MATGO,
          "먹은 패는 종류와 장수에 따라 점수를 세요. 문제는 차례 뒤 내 점수를 알려 줘요.",
          `먹은 패 점수가 맞고는 ${say(ruleFact.threshold(2))}, 셋이서는 ${say(ruleFact.threshold(3))} 이상이 되면 판을 이어 갈지 끝낼지 물어요. 점수가 이렇게 기준 이상이 되는 것을 「점수가 난다」고 해요.`,
          "**고**: 판을 이어 가요. **스톱**: 지금 점수로 이겨요. 이 둘 가운데 하나를 고르라고 묻는 것을 「고·스톱을 묻는다」고 하고, 고를 고르는 것을 「고를 부른다」고 해요.",
          "고를 부른 뒤에는 점수가 그때보다 올라야 다시 물어요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "마지막 차례와 나가리",
        body: [
          `${LAST_TURN} 마지막 차례에 점수가 나면 이어 갈 차례가 없어, 묻지 않고 바로 스톱해 이겨요.`,
          "**나가리**: 판의 마지막 차례까지 아무도 스톱하지 못해 이긴 사람 없이 끝나는 판이에요. 점수가 높은 사람이 있어도 이기지 않아요.",
          "그래서 판의 마지막 차례에도 내 점수가 나지 않으면 나가리로 끝나요.",
          `나가리가 난 다음 판은 진 사람이 낼 점수에 ${obj(say(ruleFact.nagari(1)))} 곱하고, 나가리가 두 판 잇달아 났으면 ${obj(say(ruleFact.nagari(2)))} 곱해요.`,
        ],
      })),
      quiz(
        "last-turn-stop",
        "after",
        {
          players: 2,
          left: 1,
          before: 1,
          floor: ["03p", "05q", "10r", "10p"],
          play: "03g",
          flip: "05p",
          captured: [[...END_ME_GWANG], []],
          rest: 1,
        },
        [A.goStop, A.stop, A.next, A.nagari],
      ),
      quiz(
        "go-higher",
        "after",
        {
          players: 2,
          left: 5,
          floor: ["07q", "02p", "04q", "06r", "09r", "10q"],
          play: "07p",
          flip: "11p",
          // 나는 3광·홍단·초단·띠 여섯 장(달마다 짝이나 넷으로 먹었다), 상대는 두 달만 먹었다.
          // 지금 내 점수가 고를 부른 점수(아래 myGo, 문제 글에 보인다) 이하인지는 시험(실제 판에서 나올 수 있는 장면)이 엔진으로 센다
          captured: [
            [
              ...["01g", "01r", "01p", "01q"],
              ...["03g", "03r", "03p", "03q"],
              ...["02a", "02r"],
              ...["04a", "04r"],
              ...["05r", "05p"],
              ...["07a", "07r"],
              ...["08g", "08p"],
            ],
            [...["05a", "05q"], ...["08a", "08q"]],
          ],
          myGo: { count: 1, score: 11 },
        },
        [A.next, A.goStop, A.stop, A.nagari],
      ),
      quiz(
        "threshold-three",
        "after",
        {
          players: 3,
          left: 6,
          floor: ["08g", "10r", "11g", "12a", "04p", "06q"],
          play: "08p",
          flip: "11p",
          captured: [["01g", "01p", "03g", "03p"], ["05p", "05q"], []],
        },
        [A.next, A.stop, A.goStop, A.nagari],
      ),
      quiz(
        "nagari-end",
        "after",
        {
          players: 2,
          left: 1,
          before: 1,
          floor: ["03p", "05q", "10r", "10p", "09q", "09p", "07q", "07p"],
          play: "03r",
          flip: "05r",
          captured: [[...END_ME_NAGARI], []],
          rest: 1,
        },
        [A.higher, A.nagari, A.stop, A.goStop],
      ),
      quiz(
        "threshold-matgo",
        "after",
        {
          players: 2,
          left: 7,
          floor: ["08g", "10r", "11g", "12a", "04p", "06q", "09p", "02r"],
          play: "08p",
          flip: "11p",
          captured: [
            ["01g", "01p", "03g", "03q", "05p", "05q"],
            ["06p", "06r", "09q", "09r", "10p", "10q"],
          ],
        },
        [A.goStop, A.stop, A.nagari, A.next],
      ),
      quiz(
        "last-turn-stop",
        "after",
        {
          players: 2,
          left: 1,
          before: 1,
          floor: ["08a", "06p", "11q", "11p"],
          play: "08p",
          flip: "06q",
          captured: [[...END_ME_GODORI], []],
          rest: 1,
        },
        [A.nagari, A.goStop, A.next, A.stop],
      ),
      quiz(
        "nagari-end",
        "after",
        {
          players: 2,
          left: 1,
          before: 1,
          floor: ["07p", "09q", "09p", "12r", "11q", "11p", "05a", "05r"],
          play: "07q",
          flip: "12d",
          captured: [[...END_ME_NAGARI2], []],
          rest: 1,
        },
        [A.stop, A.goStop, A.nagari, A.higher],
      ),
    ],
  };
}

/** 한 차례 세 단원(처음 쓸 때 한 번 만든다) */
let made: Record<"cases" | "special" | "gostop", TurnLesson> | null = null;
function turnLessons() {
  made ??= {
    cases: casesLesson(),
    special: specialLesson(),
    gostop: gostopLesson(),
  };
  return made;
}
export const turnCasesLesson = () => turnLessons().cases;
export const turnSpecialLesson = () => turnLessons().special;
export const turnGostopLesson = () => turnLessons().gostop;
export const allTurnLessons = (): readonly TurnLesson[] => [
  turnCasesLesson(),
  turnSpecialLesson(),
  turnGostopLesson(),
];
