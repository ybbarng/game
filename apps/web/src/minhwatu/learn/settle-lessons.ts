/*
 * 민화투 배우기 「판 점수」 세 단원(docs/60-curriculum-minhwatu.md 4절 ②, M4): 카드와 본 · 약 주고받기 · 약이 여럿.
 * 판이 끝난 장면(사람마다 먹은 패 그림)을 보고 한 사람의 판 점수를 고르는 문제 묶음이다.
 * - 정답은 settle-quiz.ts의 판정(`settleAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진이 판을 끝내며 매긴 점수와 같다.
 * - 글 속 숫자는 근거 항목(`SettleFact`)이 채운다. 시험(settle-lessons.test.ts)이 엔진과 카드 글자로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 * - 장면은 달마다 넉 장을 누구에게 줄지 적은 글(`sceneOf`)로 만든다. 판이 끝나면 바닥이 비어 48장이 모두 누군가에게 가고,
 *   한 번 먹을 때 같은 달 둘이나 넷을 가져가니 사람마다 한 달에 0·2·4장이다(시험이 본다).
 */
import { cardOf } from "@game/hwatu";
import { type PlayerCount, YAK_CARDS, type YakId } from "@game/minhwatu-engine";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj, ra, ro, subj, topic } from "@/lib/josa";

import {
  engineScores,
  KINDS,
  ME,
  PLAYERS_LABEL,
  quizFact,
  ruleFact,
  type SettleAsk,
  type SettleConcept,
  type SettleFact,
  type SettleQuiz,
  type SettleScene,
  sceneOf,
  seatName,
  seatOwner,
  seatSubj,
  settleAnswer,
  signed,
  toldSettle,
  touchesYak,
} from "./settle-quiz";

/* ───────────────────────── 단원 꼴 ───────────────────────── */

export interface SettleLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: SettleFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const SETTLE_STEP_FACTS = new Map<Explain | Quiz, SettleFact[]>();
/** 퀴즈 단계의 판정 자료(정답을 정한 것과 같은 판정으로 시험한다) */
export const SETTLE_STEP_QUIZ = new Map<Quiz, SettleQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: SettleFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldSettle(fact);
  });
  SETTLE_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

export const BASIC_RULES = "기본 규칙";
const KIND_LABEL = { gwang: "광", animal: "열끗", ribbon: "띠", pi: "피" };

/** 그림 위에 적는 설정: 인원, 약을 이룰 수 있는 카드 묶음이 있으면 「기본 규칙」 */
export function sceneCaption(scene: SettleScene): string {
  return [
    PLAYERS_LABEL[scene.players],
    ...(touchesYak(scene) ? [BASIC_RULES] : []),
  ].join(" · ");
}

/** 판 끝 그림: 사람마다 먹은 패를 광·열끗·띠·피 네 줄로(없으면 빈 줄 「없음」). 48장이 모두 보인다 */
export function settlePicture(scene: SettleScene): HwatuPicture {
  const rows: PictureRow[] = [];
  for (let seat = 0; seat < scene.players; seat++) {
    const cards = scene.captured[seat] ?? [];
    for (const kind of KINDS)
      rows.push({
        label: `${seatOwner(scene, seat)} ${KIND_LABEL[kind]}`,
        cards: cards
          .filter((id) => cardOf(id).kind === kind)
          .map((id) => ({ id })),
      });
  }
  return { caption: sceneCaption(scene), rows };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

/** 카드 점수와 본(세 단원 모두 첫 쪽에 둔다) */
function cardsAndBase(say: Say, yak: boolean): string[] {
  const zero = say(ruleFact.zero());
  return [
    "판이 끝나면 화투 카드는 모두 누군가가 가져간 카드가 돼요. 가져간 카드를 **먹은 패**라고 해요.",
    `카드는 그림에 따라 **광**·**열끗**·**띠**·**피** 네 종류예요. 카드 점수는 ${say(ruleFact.kind("gwang"))}, ${say(ruleFact.kind("animal"))}, ${say(ruleFact.kind("ribbon"))}, ${copula(say(ruleFact.kind("pi")))}.`,
    `「쌍」 도장이 찍힌 **쌍피**도 피라서 ${copula(say(ruleFact.ssang()))}. 국화 카드 가운데 술잔이 그려진 열끗(**국진**)도 열끗이라 ${copula(say(ruleFact.gukjin()))}.`,
    `화투 ${copula(say(ruleFact.deck()))}. 이것을 사람 수로 똑같이 나눈 몫을 **본**이라고 해요. 본은 ${say(ruleFact.base(2))}, ${say(ruleFact.base(3))}, ${copula(say(ruleFact.base(4)))}.`,
    "정해진 카드 묶음을 한 사람이 모두 먹으면 따로 점수를 주고받는데, 이것을 **약**이라고 해요.",
    yak
      ? `**판 점수**는 카드 점수에 약으로 받은 점수를 더하고, 약으로 내준 점수와 본을 빼서 셈해요. 본을 모두 더하면 카드 점수 합과 같고, 약 점수는 받은 만큼 누군가 내요. 그래서 한 판에서 모두의 판 점수를 더하면 늘 ${copula(zero)}.`
      : `이 단원 문제에는 약을 이룬 사람이 없어요. 이때 **판 점수**는 카드 점수에서 본을 뺀 점수예요. 본을 모두 더하면 카드 점수 합과 같아서, 한 판에서 모두의 판 점수를 더하면 늘 ${copula(zero)}.`,
    "그림은 사람마다 먹은 패를 광·열끗·띠·피 줄로 나눠 보여 줘요. 같은 달 카드라도 종류가 다르면 다른 줄에 있어요. 카드 왼쪽 위 숫자가 그 카드의 달이에요.",
  ];
}

/** 약 주고받기(약 단원 둘째 쪽) */
function yakRules(say: Say): string[] {
  const name = (yak: YakId) => say(ruleFact.yakName(yak));
  return [
    "약을 이루면 나머지 사람 **한 사람마다** 약 점수만큼 받아요. 나머지 사람은 약을 이룬 사람을 뺀 모두라서, 같이 하는 사람이 많을수록 많이 받아요.",
    "그래서 남이 약을 이루면 나는 그 약 점수를 내요. 내가 내는 것은 그 약 점수 하나뿐이고, 나머지 사람도 저마다 같은 만큼 내요.",
    "약을 이룬 카드도 카드 점수는 그대로 세요. 한 사람이 약을 여럿 이루면 모두 받아요.",
    `민화투 옵션 화면에서 약 규칙을 바꿀 수 있어요. 따로 바꾸지 않은 규칙을 ${ra(`**${BASIC_RULES}**`)}고 하고, 이 단원 문제는 모두 기본 규칙으로 세요. 기본 규칙에서 약은 아래 것뿐이에요. 다른 달 카드를 모두 먹어도 약이 아니에요.`,
    `기본 규칙에서 ${name("choyak")}·${name("pungyak")}·${topic(name("biyak"))} ${copula(say(ruleFact.yakValue("choyak", "pungyak", "biyak")))}.`,
    `${name("hongdan")}·${topic(name("cheongdan"))} ${copula(say(ruleFact.yakValue("hongdan", "cheongdan")))}.`,
    `기본 규칙에서 ${topic(name("chodan"))} 약이고 ${copula(say(ruleFact.yakValue("chodan")))}. ${topic(name("saodong"))} 기본 규칙에서 약이 아니에요.`,
  ];
}

/* ───────────────────────── 문제 ───────────────────────── */

const ownerOf = (scene: SettleScene, seat: number) =>
  seat === ME ? "내" : `${seatName(scene, seat)}의`;

/** 물음: 몇 사람이 했나, 규칙, 누구의 판 점수 */
function questionOf(ask: SettleAsk): string {
  const { scene, seat } = ask;
  const lines = [
    `${PLAYERS_LABEL[scene.players]} 하는 민화투 한 판이 끝났어요.`,
  ];
  if (touchesYak(scene)) lines.push(`규칙은 ${copula(BASIC_RULES)}.`);
  lines.push(`${ownerOf(scene, seat)} 판 점수는 몇 점일까요?`);
  return lines.join(" ");
}

/** 풀이 첫머리: 그 문제가 가르치는 개념을 짚는다 */
function hintOf(q: SettleQuiz, say: Say): string[] {
  const { scene } = q.ask;
  switch (q.concept) {
    case "base":
      return ["판 점수는 카드 점수에서 본을 빼서 셈해요."];
    case "base-players":
      return [
        `본은 사람 수에 따라 달라요. ${copula(say(ruleFact.base(scene.players)))}.`,
      ];
    case "gukjin":
      return [`국진도 열끗이라 ${ro(say(ruleFact.gukjin()))} 세요.`];
    case "yak-receive":
      return ["약 점수는 나머지 사람 한 사람마다 받아요."];
    case "yak-players":
      return [
        `${PLAYERS_LABEL[scene.players]} 하면 약을 이룬 사람을 뺀 모두가 나머지 사람이에요. 약 점수는 그 한 사람마다 받아요.`,
      ];
    case "yak-pay":
      return ["남이 약을 이루면 나는 그 약 점수만큼 내요."];
    case "yak-pay-each":
      return [
        "남의 약 하나에 내가 내는 것은 그 약 점수 하나예요. 약을 이룬 사람을 뺀 모두가 저마다 같은 만큼 내요.",
      ];
    case "yak-cards":
      return ["약을 이룬 카드도 카드 점수는 그대로 세요."];
    case "yak-multi":
      return ["약을 여럿 이루면 모두 받아요."];
    case "chodan":
      return [`기본 규칙에서는 ${say(ruleFact.yakName("chodan"))}도 약이에요.`];
    case "saodong": {
      const holder = scene.captured.findIndex((c) =>
        YAK_CARDS.saodong.every((id) => c.includes(id)),
      );
      if (holder < 0)
        throw new Error("사오동 문제에 오동 넉 장을 다 먹은 사람이 없다");
      return [
        `${seatSubj(scene, holder)} 오동 카드를 모두 먹었지만, 기본 규칙에서는 ${subj(say(ruleFact.yakName("saodong")))} 약이 아니에요.`,
      ];
    }
  }
}

/** 셈: 카드 점수, 받은 약, 낸 약, 본, 판 점수 */
function calcOf(ask: SettleAsk, say: Say): string[] {
  const { scene, seat } = ask;
  const scores = engineScores(scene);
  const out = [
    `${ownerOf(scene, seat)} ${copula(say(quizFact.cards(scene, seat)))}.`,
  ];
  for (const y of scores[seat]?.yaks ?? [])
    out.push(`${copula(say(quizFact.get(scene, seat, y.id)))}.`);
  const paid: string[] = [];
  scores.forEach((s, other) => {
    if (other !== seat)
      for (const y of s.yaks)
        paid.push(say(quizFact.pay(scene, seat, other, y.id)));
  });
  if (paid.length > 0) {
    const last = paid.pop() as string;
    const payer = seat === ME ? "나는" : topic(seatName(scene, seat));
    out.push(`${payer} ${[...paid, obj(last)].join(", ")} 내요.`);
  }
  out.push(`${obj(say(quizFact.baseOf(scene)))} 빼요.`);
  out.push(`판 점수는 ${copula(say(quizFact.total(scene, seat)))}.`);
  return out;
}

function settleQuiz(q: SettleQuiz): Quiz {
  const answer = settleAnswer(q);
  const step = collect<Quiz>((say) => ({
    kind: "quiz",
    // 점수 보기는 자료가 일부러 섞어 둔 차례라 화면에서도 섞는다(공용 `tutorial/answer-slots.ts`)
    ordered: false,
    question: questionOf(q.ask),
    scene: settlePicture(q.ask.scene),
    options: q.options.map(signed),
    answer,
    explain: [...hintOf(q, say), ...calcOf(q.ask, say)].join(" "),
  }));
  SETTLE_STEP_QUIZ.set(step, q);
  return step;
}

/**
 * 문제 하나. `months`는 달마다 넉 장(덱 차례)을 가진 자리 번호(0 나, 1 지우·상대, 2 하준, 3 서연)
 */
const quiz = (
  concept: SettleConcept,
  players: PlayerCount,
  months: string,
  seat: number,
  options: number[],
): Quiz =>
  settleQuiz({
    concept,
    ask: { scene: sceneOf(players, months.split(" ")), seat },
    options,
  });

/* ───────────────────────── 카드와 본 ───────────────────────── */

function baseLesson(): SettleLesson {
  return {
    id: "settle-base",
    title: "판 점수: 카드와 본",
    summary: "카드 점수에서 본을 뺀다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "판 점수와 본",
        body: cardsAndBase(say, false),
      })),
      quiz(
        "base",
        3,
        "1221 0022 2121 1111 1212 2112 2222 1010 0220 1122 2002 2112",
        2,
        [20, 100, -60, 40],
      ),
      quiz(
        "gukjin",
        3,
        "1100 2222 2222 1001 1100 2222 2002 1111 1111 0011 0011 1010",
        1,
        [30, 40, 120, -40],
      ),
      quiz(
        "base-players",
        2,
        "1111 0011 0011 0000 0110 1001 1100 1100 0000 1100 1010 0101",
        0,
        [30, -20, -10, 110],
      ),
      quiz(
        "base-players",
        4,
        "3333 1111 3113 3030 3232 0022 0202 0220 1111 0220 2211 2200",
        0,
        [-15, 65, 5, -5],
      ),
      quiz(
        "base",
        3,
        "0000 1111 2002 0110 0022 1100 0202 1212 0110 2200 1122 0011",
        2,
        [50, -30, -10, 30],
      ),
      quiz(
        "gukjin",
        3,
        "0011 0022 0202 1010 2020 2222 2121 2002 0110 1010 1212 2211",
        0,
        [5, 95, -15, 15],
      ),
    ],
  };
}

/* ───────────────────────── 약 주고받기 ───────────────────────── */

function yakFirstPage(): Explain {
  return collect<Explain>((say) => ({
    kind: "explain",
    title: "판 점수와 본",
    body: cardsAndBase(say, true),
  }));
}
function yakRulesPage(title: string): Explain {
  return collect<Explain>((say) => ({
    kind: "explain",
    title,
    body: yakRules(say),
  }));
}

function yakLesson(): SettleLesson {
  return {
    id: "settle-yak",
    title: "판 점수: 약 주고받기",
    summary: "한 사람이 약을 이룬 판",
    steps: [
      yakFirstPage(),
      yakRulesPage("약 주고받기"),
      // 하준 비약
      quiz(
        "yak-receive",
        3,
        "1010 0000 2200 0101 0011 0000 1001 1212 2002 0110 0202 2222",
        2,
        [20, 40, 120, 5],
      ),
      // 하준 초약, 나는 낸다
      quiz(
        "yak-pay",
        3,
        "1122 0022 0110 2222 2222 0011 0000 2200 2211 2121 2121 1122",
        0,
        [-15, -35, -55, 45],
      ),
      // 내 초단
      quiz(
        "chodan",
        3,
        "0000 0110 0220 2020 1001 2020 0022 2121 0220 2002 0101 1100",
        0,
        [45, 75, 105, 185],
      ),
      // 내 초약, 지우는 낸다
      quiz(
        "yak-pay",
        3,
        "1221 0101 2112 0220 0000 1212 1001 0101 0220 1122 1221 0022",
        1,
        [15, -25, 75, -5],
      ),
      // 내 비약
      quiz(
        "yak-cards",
        3,
        "0101 2200 1122 0022 1100 1111 0022 1111 1111 2200 2200 0000",
        0,
        [10, 25, 125, 45],
      ),
      // 하준 홍단
      quiz(
        "yak-receive",
        3,
        "0202 2211 2200 0000 0110 2222 2200 1111 0011 2002 1001 0110",
        2,
        [65, 35, 50, 145],
      ),
      // 넷이서 서연 홍단(30점 약이라 본을 셋이서로 센 셈과 값이 갈린다)
      quiz(
        "yak-players",
        4,
        "3333 0303 2323 2200 1133 1100 3223 0220 0000 0202 2211 0330",
        3,
        [60, 90, 70, 30],
      ),
      // 넷이서 하준 초약, 나는 낸다
      quiz(
        "yak-pay-each",
        4,
        "0101 2020 2112 0011 2222 1122 1111 2222 2222 3113 1001 1133",
        0,
        [-80, -20, -60, -40],
      ),
      // 둘이서 상대 풍약
      quiz(
        "yak-players",
        2,
        "0110 1100 1001 1100 0011 0011 1111 1111 0000 1111 1100 1001",
        1,
        [75, 55, 40, 95],
      ),
    ],
  };
}

/* ───────────────────────── 약이 여럿 ───────────────────────── */

function yaksLesson(): SettleLesson {
  return {
    id: "settle-yaks",
    title: "판 점수: 약이 여럿",
    summary: "여러 약을 함께 센다",
    steps: [
      yakFirstPage(),
      yakRulesPage("약이 여럿이면"),
      // 하준 풍약·청단(점수가 다른 약 둘이라 「큰 약 하나만」과 「한 번만 받음」이 갈린다)
      quiz(
        "yak-multi",
        3,
        "0101 2112 1221 1100 0110 2200 1212 1111 0220 2222 2002 2211",
        2,
        [85, 125, 75, 100],
      ),
      // 지우 초약·초단
      quiz(
        "yak-multi",
        3,
        "0101 0011 1111 1100 1111 2121 1111 1010 1122 1010 2211 2211",
        1,
        [110, 100, 90, 150],
      ),
      // 내 풍약, 하준은 오동 넉 장을 먹었다
      quiz(
        "saodong",
        3,
        "1100 1010 1212 1111 2020 2200 0011 2020 1111 0000 2222 0220",
        0,
        [-10, 30, 10, 15],
      ),
      // 하준 청단, 나는 오동 넉 장을 먹었다
      quiz(
        "saodong",
        3,
        "2020 1212 0101 2020 2121 2222 0101 1001 1212 0220 0000 2200",
        1,
        [-25, -95, -85, -55],
      ),
      // 내 홍단, 지우 초약, 하준은 낸다
      quiz(
        "yak-pay",
        3,
        "1010 0000 0000 0101 1111 1122 0022 0000 0000 1010 0110 1221",
        2,
        [-65, -165, -115, -35],
      ),
      // 내 홍단, 하준 풍약
      quiz(
        "yak-pay",
        3,
        "0000 0022 0011 2200 2200 1122 0000 1100 0011 2222 1010 2020",
        0,
        [35, 85, 65, 45],
      ),
    ],
  };
}

/** 세 단원의 id(단원 글을 만들지 않고 단원 수를 셀 때). 시험이 만든 단원과 같은지 본다 */
export const SETTLE_LESSON_IDS = [
  "settle-base",
  "settle-yak",
  "settle-yaks",
] as const;

/** 판 점수 세 단원(처음 쓸 때 한 번 만든다) */
let made: readonly SettleLesson[] | null = null;
export function settleLessons(): readonly SettleLesson[] {
  made ??= [baseLesson(), yakLesson(), yaksLesson()];
  return made;
}
