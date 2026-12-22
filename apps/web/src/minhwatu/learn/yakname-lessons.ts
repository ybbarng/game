/*
 * 민화투 배우기 「약 알아보기」 단원(docs/60-curriculum-minhwatu.md 4절 ④, M3 약 퀴즈):
 * 판이 끝났을 때 내 먹은 패를 보고 이룬 약·약 점수를 고르고, 여러 먹은 패 가운데 약을 이룬 것을 찾고, 약을 이루면 받는 점수를 센다.
 * - 문제는 문제 고르기(edge-select-suite.ts)가 고른 기록(edge-problems.json)에서 읽는다. 개념마다 넷(기본 규칙은 초단 넷·사오동 넷).
 * - 정답은 yakname-quiz.ts의 판정(`yakNameAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진과 같다(시험이 본다).
 * - 글 속 숫자는 근거 항목(`YakNameFact`)이 채운다. 시험(yakname-lessons.test.ts)이 엔진·카드 자료로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import { cardOf, KIND_NAMES, type Kind } from "@game/hwatu";
import {
  type PlayerCount,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
} from "@game/minhwatu-engine";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj, topic } from "@/lib/josa";

import RECORD from "./edge-problems.json" with { type: "json" };
import { PLAYERS_LABEL } from "./turn-quiz";
import {
  deckOrder,
  FULL,
  type NameQuiz,
  PILE_TAGS,
  type PickQuiz,
  type PointsQuiz,
  type ReceiveQuiz,
  toldYakName,
  type YakNameFact,
  type YakNameQuiz,
  type YakRecord,
  yakFact,
  yakNameAnswer,
  yakQuizOf,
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
const caption = (q: { players: keyof typeof PLAYERS_LABEL }) =>
  `${PLAYERS_LABEL[q.players]} · ${BASIC_RULES}`;

/** 내 먹은 패를 종류마다 한 줄씩(빈 종류는 뺀다), 그림 위에 인원과 「기본 규칙」 */
export function pilePicture(q: NameQuiz | PointsQuiz): HwatuPicture {
  const rows: PictureRow[] = KINDS.flatMap((kind) => {
    const ids = deckOrder(q.pile.filter((id) => cardOf(id).kind === kind));
    return ids.length === 0
      ? []
      : [{ label: KIND_NAMES[kind], cards: ids.map((id) => ({ id })) }];
  });
  return { caption: caption(q), rows };
}

/** 먹은 패 여럿: 가·나·다마다 한 줄 */
export const pilesPicture = (q: PickQuiz): HwatuPicture => ({
  caption: caption(q),
  rows: q.piles.map((pile, i) => ({
    label: PILE_TAGS[i] as string,
    cards: deckOrder(pile).map((id) => ({ id })),
  })),
});

/* ───────────────────────── 문제 글 ───────────────────────── */

const yakName = (id: YakId) => YAK_NAMES[id];
const hasSaodongCards = (pile: readonly string[]) =>
  YAK_CARDS.saodong.every((id) => pile.includes(id));

/** 그 먹은 패에서 이룬 약(과 이루지 못한 사오동)을 풀어 쓴다. `who`가 있으면 「가는」처럼 앞에 붙인다 */
function pileLines(
  pile: readonly string[],
  players: PlayerCount,
  say: Say,
  withValue: boolean,
  who = "",
): string[] {
  const found = yaksWith(pile, players, FULL);
  const lines: string[] = [];
  for (const id of found) {
    const what =
      cardOf(YAK_CARDS[id][0] as string).kind === "ribbon" ? "띠" : "카드";
    lines.push(
      `${who}${say(yakFact.months(id))} ${what} ${obj(say(yakFact.count(id)))} 모두 먹어 ${copula(yakName(id))}.`,
    );
    if (id === "chodan") lines.push("초단은 기본 규칙에서 약이에요.");
    if (withValue)
      lines.push(
        `${topic(yakName(id))} 약 점수가 ${copula(say(yakFact.value(id)))}.`,
      );
  }
  if (hasSaodongCards(pile))
    lines.push(
      `${who}${say(yakFact.months("saodong"))} 카드 ${obj(say(yakFact.count("saodong")))} 모두 먹었지만, 사오동은 옵션에서 켜야 약이에요. 기본 규칙에서는 약이 아니에요.`,
    );
  if (found.length === 0 && !hasSaodongCards(pile))
    lines.push(`${who}이룬 약이 없어요.`);
  return lines;
}

const NAME_ASK =
  "판이 끝났을 때 내 먹은 패예요. 기본 규칙에서 이 먹은 패로 이룬 약은 무엇일까요?";
const POINTS_ASK =
  "판이 끝났을 때 내 먹은 패예요. 기본 규칙에서 이 먹은 패로 이룬 약의 약 점수는 모두 몇 점일까요? 받는 사람 수는 곱하지 않고 약 점수만 더해요.";

function yakQuiz(q: YakNameQuiz): Quiz {
  const answer = yakNameAnswer(q);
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
      case "name": {
        const lines = pileLines(q.pile, q.players, say, false);
        if (yaksWith(q.pile, q.players, FULL).length === 0)
          lines.push("그래서 이룬 약이 없어요.");
        return {
          ...base,
          question: `${PLAYERS_LABEL[q.players]} 하는 민화투에서 ${NAME_ASK}`,
          scene: pilePicture(q),
          explain: lines.join(" "),
        };
      }
      case "points": {
        const lines = pileLines(q.pile, q.players, say, true);
        lines.push(`그래서 약 점수는 모두 ${copula(say(yakFact.points(q)))}.`);
        return {
          ...base,
          question: `${PLAYERS_LABEL[q.players]} 하는 민화투에서 ${POINTS_ASK}`,
          scene: pilePicture(q),
          explain: lines.join(" "),
        };
      }
      case "pick": {
        const tags = PILE_TAGS.slice(0, q.piles.length);
        const lines = q.piles.flatMap((pile, i) =>
          pileLines(
            pile,
            q.players,
            say,
            false,
            `${topic(tags[i] as string)} `,
          ),
        );
        const hit = q.piles.findIndex(
          (p) => yaksWith(p, q.players, FULL).length > 0,
        );
        lines.push(
          hit < 0
            ? "그래서 약을 이룬 먹은 패가 없어요."
            : `그래서 약을 이룬 먹은 패는 ${copula(tags[hit] as string)}.`,
        );
        return {
          ...base,
          question: `${PLAYERS_LABEL[q.players]} 하는 민화투에서 판이 끝났을 때 내 먹은 패가 그림의 ${tags.join("·")} 가운데 하나라고 해 봐요. 기본 규칙에서 약을 이룬 먹은 패는 어느 것일까요?`,
          scene: pilesPicture(q),
          explain: lines.join(" "),
        };
      }
      case "receive":
        return receiveStep(q, base, say);
    }
  });
  YAKNAME_STEP_QUIZ.set(made, q);
  return made;
}

function receiveStep(
  q: ReceiveQuiz,
  base: {
    kind: "quiz";
    options: string[];
    answer: number;
    ordered: boolean;
    placed: string;
  },
  say: Say,
): Quiz {
  const n = q.scene.players;
  const value = () => say(yakFact.value(q.yak));
  return {
    ...base,
    question: `${PLAYERS_LABEL[n]} 하는 민화투에서 판이 끝났어요. 나는 ${obj(`${yakName(q.yak)}(${value()})`)} 이뤘고, 다른 사람은 약을 이루지 못했어요. 내가 약으로 받는 점수는 모두 몇 점일까요?`,
    explain: `약을 이루면 나를 뺀 나머지 사람 한 사람마다 약 점수를 받아요. ${PLAYERS_LABEL[n]} 하면 나를 뺀 사람마다 ${value()}씩 받아서, 모두 ${copula(say(yakFact.receive(q)))}.`,
  };
}

/* ───────────────────────── 단원 ───────────────────────── */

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
      ...(RECORD.yak as YakRecord[]).map((r) => yakQuiz(yakQuizOf(r))),
    ],
  };
}

let made: YakNameLesson | null = null;
export function yakNameLessonOnce(): YakNameLesson {
  made ??= yakNameLesson();
  return made;
}
