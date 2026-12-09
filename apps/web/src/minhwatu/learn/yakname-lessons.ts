/*
 * 민화투 배우기 「약 알아보기」 단원(docs/60-curriculum-minhwatu.md 4절 ④, M3 약 퀴즈):
 * 판이 끝났을 때 내 먹은 패를 보고 이룬 약을 고르고, 약을 이루면 받는 점수를 센다.
 * - 정답은 yakname-quiz.ts의 판정(`yakNameAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진과 같다(시험이 본다).
 * - 글 속 숫자는 근거 항목(`YakNameFact`)이 채운다. 시험(yakname-lessons.test.ts)이 엔진·카드 자료로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import { cardOf, KIND_NAMES, type Kind } from "@game/hwatu";
import { YAK_CARDS, YAK_NAMES, type YakId } from "@game/minhwatu-engine";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj } from "@/lib/josa";

import { endSceneOf, PLAYERS_LABEL } from "./turn-quiz";
import {
  deckOrder,
  FULL,
  type NameQuiz,
  type ReceiveQuiz,
  toldYakName,
  type YakNameConcept,
  type YakNameFact,
  type YakNameQuiz,
  yakFact,
  yakNameAnswer,
  yaksWith,
} from "./yakname-quiz";

export interface YakNameLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: YakNameFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const YAKNAME_STEP_FACTS = new Map<Explain | Quiz, YakNameFact[]>();
/** 퀴즈 단계의 판정 자료 */
export const YAKNAME_STEP_QUIZ = new Map<Quiz, YakNameQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: YakNameFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldYakName(fact);
  });
  YAKNAME_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

export const BASIC_RULES = "기본 규칙";
const KINDS: readonly Kind[] = ["gwang", "animal", "ribbon", "pi"];

/** 내 먹은 패를 종류마다 한 줄씩(빈 종류는 뺀다), 그림 위에 인원과 「기본 규칙」 */
export function pilePicture(q: NameQuiz): HwatuPicture {
  const rows: PictureRow[] = KINDS.flatMap((kind) => {
    const ids = deckOrder(q.pile.filter((id) => cardOf(id).kind === kind));
    return ids.length === 0
      ? []
      : [{ label: KIND_NAMES[kind], cards: ids.map((id) => ({ id })) }];
  });
  return { caption: `${PLAYERS_LABEL[q.players]} · ${BASIC_RULES}`, rows };
}

/* ───────────────────────── 문제 글 ───────────────────────── */

const yakName = (id: YakId) => YAK_NAMES[id];

function nameExplain(q: NameQuiz, say: Say): string {
  const found = yaksWith(q.pile, q.players, FULL);
  const lines: string[] = [];
  for (const id of found) {
    lines.push(
      `${say(yakFact.months(id))} ${cardOf(YAK_CARDS[id][0] as string).kind === "ribbon" ? "띠" : "카드"} ${obj(say(yakFact.count(id)))} 모두 먹어 ${copula(yakName(id))}.`,
    );
    if (id === "chodan") lines.push("초단은 기본 규칙에서 약이에요.");
  }
  if (q.concept === "saodong")
    lines.push(
      `${say(yakFact.months("saodong"))} 카드 ${obj(say(yakFact.count("saodong")))} 모두 먹었지만, 사오동은 옵션에서 켜야 약이에요. 기본 규칙에서는 약이 아니에요.`,
    );
  if (found.length === 0) lines.push("그래서 이룬 약이 없어요.");
  return lines.join(" ");
}

function nameQuiz(
  concept: YakNameConcept,
  pile: string[],
  options: string[],
): Quiz {
  const q: NameQuiz = { kind: "name", concept, players: 3, pile, options };
  const answer = yakNameAnswer(q);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question:
      "셋이서 하는 민화투에서 판이 끝났을 때 내 먹은 패예요. 기본 규칙에서 이 먹은 패로 이룬 약은 무엇일까요?",
    scene: pilePicture(q),
    options: [...options],
    answer,
    explain: nameExplain(q, say),
  }));
  YAKNAME_STEP_QUIZ.set(made, q);
  return made;
}

function receiveQuiz(q: ReceiveQuiz): Quiz {
  const answer = yakNameAnswer(q);
  const n = q.scene.players;
  const made = collect<Quiz>((say) => {
    const value = () => say(yakFact.value(q.yak));
    return {
      kind: "quiz",
      question: `${PLAYERS_LABEL[n]} 하는 민화투에서 판이 끝났어요. 나는 ${obj(`${yakName(q.yak)}(${value()})`)} 이뤘고, 다른 사람은 약을 이루지 못했어요. 내가 약으로 받는 점수는 모두 몇 점일까요?`,
      options: [...q.options],
      answer,
      explain: `약을 이루면 나를 뺀 나머지 사람 한 사람마다 약 점수를 받아요. ${PLAYERS_LABEL[n]} 하면 나를 뺀 사람마다 ${value()}씩 받아서, 모두 ${copula(say(yakFact.receive(q)))}.`,
    };
  });
  YAKNAME_STEP_QUIZ.set(made, q);
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

/** 셋이서 판 끝: 내가 비약을 이뤘고 다른 사람은 약이 없다(시험이 엔진으로 센다) */
const END_BIYAK = endSceneOf(3, [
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
  "1122",
  "0000",
]);
/** 넷이서 판 끝: 내가 홍단을 이뤘고 다른 사람은 약이 없다 */
const END_HONGDAN = endSceneOf(4, [
  "0011",
  "2002",
  "3003",
  "1122",
  "1133",
  "2233",
  "2211",
  "3311",
  "0022",
  "1100",
  "3322",
  "1122",
]);

export const YAKNAME_LESSON_ID = "yak-names";

function yakNameLesson(): YakNameLesson {
  return {
    id: YAKNAME_LESSON_ID,
    title: "약 알아보기",
    summary: "먹은 패에서 약을 찾고, 약으로 받는 점수를 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "약 알아보기",
        body: [
          "화투 카드는 그림에 따라 **광**·**열끗**·**띠**·**피** 네 종류로 나뉘어요. 카드 왼쪽 위 숫자가 달이에요.",
          "판에서 가져온 카드를 **먹은 패**라고 해요. 정해진 카드 묶음을 먹은 패에 다 모으는 것을 **약**이라고 해요.",
          "옵션 화면에서 아무것도 바꾸지 않은 처음 규칙을 **기본 규칙**이라고 해요. 이 단원은 기본 규칙으로 약을 세요.",
          `같은 달 약은 그 달 ${obj(say(yakFact.count("choyak")))} 다 모으는 약이에요. **초약**(${say(yakFact.months("choyak"))} 난초), **풍약**(${say(yakFact.months("pungyak"))} 단풍), **비약**(${say(yakFact.months("biyak"))} 비) 셋뿐이고, 약 점수는 ${copula(say(yakFact.value("choyak")))}. 다른 달은 그 달 카드를 다 모아도 기본 규칙에서는 약이 아니에요.`,
          `띠 약은 정해진 띠 ${obj(say(yakFact.count("hongdan")))} 다 모으는 약이에요. **홍단**(${say(yakFact.months("hongdan"))}, 「홍단」 글씨가 쓰인 붉은 띠), **청단**(${say(yakFact.months("cheongdan"))}, 「청단」 글씨가 쓰인 파란 띠), **초단**(${say(yakFact.months("chodan"))}, 글씨 없는 붉은 띠)이 있고, 약 점수는 ${copula(say(yakFact.value("hongdan")))}.`,
          "초단은 동네에 따라 안 치기도 해서 옵션에서 끌 수 있지만, 기본 규칙에서는 약이에요.",
          `**사오동**(${say(yakFact.months("saodong"))} 오동 ${say(yakFact.count("saodong"))})은 옵션에서 켜야 ${say(yakFact.value("saodong"))} 약이 돼요. 기본 규칙에서는 약이 아니에요.`,
          "약을 이루면 나를 뺀 나머지 사람 한 사람마다 약 점수를 받아요. 셋이서 하면 두 사람에게서, 넷이서 하면 세 사람에게서 받아요.",
        ],
      })),
      nameQuiz(
        "month-four",
        ["10a", "10r", "10p", "10q", "01g", "01p", "08a", "08q", "03r", "03p"],
        ["청단", "초약", "약 없음", "풍약"],
      ),
      nameQuiz(
        "ribbon-three",
        ["01r", "01q", "02r", "02p", "03r", "03q", "08g", "08p", "11g", "11d"],
        ["초단", "홍단", "청단", "약 없음"],
      ),
      receiveQuiz({
        kind: "receive",
        concept: "from-each",
        scene: END_BIYAK,
        yak: "biyak",
        options: ["60점", "20점", "80점", "40점"],
      }),
      nameQuiz(
        "chodan",
        ["04r", "04q", "05r", "05q", "07r", "07p", "03g", "03p", "08a", "08q"],
        ["초약", "약 없음", "초단", "홍단"],
      ),
      nameQuiz(
        "saodong",
        ["11g", "11d", "11p", "11q", "02a", "02q", "06a", "06q", "09a", "09p"],
        ["약 없음", "풍약", "사오동", "비약"],
      ),
      nameQuiz(
        "month-four",
        ["12g", "12a", "12r", "12d", "05a", "05p", "09r", "09q", "04r", "04p"],
        ["비약", "약 없음", "사오동", "홍단"],
      ),
      receiveQuiz({
        kind: "receive",
        concept: "from-each",
        scene: END_HONGDAN,
        yak: "hongdan",
        options: ["120점", "30점", "60점", "90점"],
      }),
      nameQuiz(
        "ribbon-three",
        ["06r", "06p", "09r", "09p", "10r", "10q", "12g", "12a"],
        ["비약", "풍약", "청단", "약 없음"],
      ),
    ],
  };
}

let made: YakNameLesson | null = null;
export function yakNameLessonOnce(): YakNameLesson {
  made ??= yakNameLesson();
  return made;
}
