/*
 * 민화투 배우기 고급 판단 「마지막 두 장」 단원(docs/60-curriculum-minhwatu.md 2절 M14).
 * - 문제의 장면은 bench 기록(last-bench.json)에서 읽는다. 장면 고르기 도구(last-select-suite.ts)가 컴퓨터끼리 둔 판에서 골랐고,
 *   정답은 못 본 카드가 놓일 수 있는 모든 경우를 끝까지 둬 정했다(남이 어떻게 고르든 나은 카드만).
 * - 물음은 「어느 카드를 지금 놓을까」만 묻는다. 무엇을 셀지는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`LastFact`)이 채운다. 시험(last-lessons.test.ts)이 엔진·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다(규칙 글은 약 막기 단원과 같은 문장).
 */
import { monthOf } from "@game/hwatu";
import {
  type PlayerCount,
  YAK_CARDS,
  YAK_NAMES,
  type YakId,
} from "@game/minhwatu-engine";

import type { Explain, Quiz } from "@/hwatu/learn/card-lessons";
import { TAGS } from "@/hwatu/learn/card-quiz";
import { about } from "@/hwatu/learn/count-core";
import { copula, obj, ra, ro, subj, topic, wa } from "@/lib/josa";

import BENCH from "./last-bench.json" with { type: "json" };
import { type LastFact, lastFact, toldLast } from "./last-facts";
import {
  againstFloorLesson,
  type HalfSum,
  LAST_LESSON_ID,
  type LastConcept,
  matesOf,
  partYaks,
  returnChance,
  yakMakers,
} from "./last-quiz";
import { strategyFact } from "./strategy-facts";
import { feedTarget } from "./strategy-quiz";
import { PLAYERS_LABEL, seatName } from "./turn-quiz";
import { quizFact, ruleFact } from "./yak-facts";
import {
  EAT,
  kindsText,
  optionName,
  PLACES,
  problemPicture,
  SCORE,
  yaksText,
} from "./yak-lessons";
import {
  ME,
  type Move,
  playersOf,
  problemKey,
  screenOrder,
  type YakScene,
} from "./yak-quiz";

/* ───────────────────────── 기록 ───────────────────────── */

/** bench 기록 한 문제(보기 0번이 정답: 지금 놓을 카드, 1번이 끝까지 쥘 카드) */
export interface LastProblem {
  game: number;
  concept: LastConcept;
  half: HalfSum;
  scene: YakScene;
  options: [Move, Move];
  at: number;
  bounds: { worlds: number; lo: [number, number]; hi: [number, number] };
}

/** 인원마다 규칙이 맞힌 수(last-select-suite.ts `LastTable`에서 글에 쓰는 것) */
export interface LastTableRecord {
  players: 2 | 3;
  clear: number;
  right: { easy: number; value: number; earlier: number; bot: number };
  mates: { all: number; fewer: number };
  bothYak: { all: number; sum: number; worth: number; easy: number };
  theirsOnly: { all: number; easy: number };
  mineOrTheirs: { all: number; mine: number };
}

export const LAST_RECORD = BENCH as unknown as {
  source: string;
  tables: LastTableRecord[];
  candidates: number;
  problems: LastProblem[];
};

const tableOf = (players: 2 | 3): LastTableRecord => {
  const t = LAST_RECORD.tables.find((x) => x.players === players);
  if (!t) throw new Error(`기록에 없는 인원: ${players}`);
  return t;
};

/* ───────────────────────── 단계 자료 ───────────────────────── */

type Say = (fact: LastFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const LAST_STEP_FACTS = new Map<Explain | Quiz, LastFact[]>();
/** 문제 단계의 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export const LAST_STEP_PROBLEM = new Map<
  Quiz,
  { index: number; problem: LastProblem; order: number[] }
>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: LastFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldLast(fact);
  });
  LAST_STEP_FACTS.set(made, facts);
  return made;
}

/** 놓은 카드를 도로 먹을 확률: 「약 **33%**」·「**50%**」 */
const back = (say: Say, players: PlayerCount, mates: number) =>
  `${about(returnChance(players, mates))}${say(lastFact.back(players, mates))}`;

/* ───────────────────────── 설명 쪽 ───────────────────────── */

/** 첫 쪽: 끝까지 쥔 카드가 왜 값진지(규칙보다 까닭을 먼저) */
const whyPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "끝까지 쥔 카드는 내 것",
    body: [
      "판에서 맨 나중에 내는 사람은 끝까지 쥔 카드를 같은 달 카드 한 장과 함께 가져와요. 판이 끝날 때까지 카드가 모두 나오니, 그 한 장은 판 가운데에 이미 놓여 있거나 내가 마지막에 뒤집어요. 내 뒤에는 아무도 내지 않아 남이 가져갈 수도 없어요.",
      `지금 내려놓는 카드는 달라요. 남이 같은 달 카드를 먼저 내거나 뒤집으면 두 장 모두 남이 가져가요. 같은 달 카드가 하나만 남았다면, 내려놓은 카드를 내가 도로 가져올 확률은 둘이 칠 때 ${back(say, 2, 1)}, 셋이 칠 때 ${copula(back(say, 3, 1))}.`,
      "그래서 카드가 두 장 남으면 무엇을 내려놓을지보다 무엇을 끝까지 쥘지를 먼저 정하고, 남은 하나를 지금 내려놓아요.",
      "내 차례에 내 손에 두 장이 있고 다른 사람은 모두 한 장이면, 내가 맨 나중에 내는 사람이에요. 이 단원은 둘이나 셋이 칠 때 그런 자리만 다뤄요. 손에 든 두 장의 달이 다르고, 두 장 모두 지금 가져올 수 있는 같은 달 카드가 없을 때예요.",
    ],
  }));

const pointsPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "먹는 법과 카드 점수",
    body: [
      PLACES,
      EAT,
      kindsText(say),
      "그림은 사람마다 먹은 패를 한 줄씩 보여 줘요. 둘이 치면 나와 상대, 셋이 치면 나, 지우, 하준 순서로 쳐요. 카드 왼쪽 위 숫자가 그 카드의 달이에요.",
    ],
  }));

const yakPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "약과 판 점수",
    body: [...yaksText(say), SCORE],
  }));

/** 고르는 차례의 첫째(판정 last-quiz.ts `putWith`): 못 본 짝 세기 */
const matesPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "첫째, 못 본 짝 세기",
    body: [
      `내 손패·바닥·모두의 먹은 패에 없는 카드 가운데, 내 카드와 달이 같은 카드를 **못 본 짝**이라고 할게요. 한 달은 ${say(lastFact.perMonth())}이고 둘씩 짝지어 먹으니, 이 단원의 자리에서는 누가 이미 두 장을 먹었으면 못 본 짝이 하나, 아니면 셋이에요.`,
      `**못 본 짝이 적은 카드를 쥐어요.** 짝이 셋인 카드는 지금 내려놓아도 내가 도로 먹을 확률이 둘이 칠 때 ${back(say, 2, 3)}, 셋이 칠 때 ${ro(back(say, 3, 3))}, 짝이 하나일 때보다 커요. 그러니 내려놓으면 덜 돌아오는 쪽을 쥐는 거예요.`,
      "약이나 점수보다 짝 수를 먼저 봐요. 보통 실력 컴퓨터끼리 친 판을 모아 보니, 짝 수가 다르고 어느 카드가 나은지 분명한 자리에서는 모두 짝이 적은 카드를 쥐는 쪽이 나았어요.",
    ],
  }));

/** 약을 알아보는 예: 지우가 먹은 카드, 내 카드, 못 본 짝(문제에 나오지 않는 약으로 둔다. 시험이 엔진으로 본다) */
export const YAK_EXAMPLE = {
  yak: "pungyak",
  eaten: ["10a", "10p"],
  card: "10q",
  mate: "10r",
} as const;

/** 고르는 차례의 둘째: 짝 수가 같으면 약 */
const yakTiePage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "둘째, 약 보기",
    body: [
      "**짝 수가 같으면, 짝과 함께 누군가의 약이 되는 카드를 쥐어요.** 못 본 짝이 하나면 쥔 카드와 그 짝을 모두 내가 먹어요. 그래서 내 약이면 내가 이루고, 남의 약이면 그 사람이 이루지 못해요.",
      `내 카드와 못 본 짝을 한 사람의 먹은 패에 더했을 때 약이 다 모이면, 그 사람의 약이 되는 카드예요. 예를 들어 지우가 ${obj(cardsText(YAK_EXAMPLE.eaten, say))} 먹었고, 내 카드가 ${say(quizFact.card(YAK_EXAMPLE.card))}, 못 본 짝이 ${ra(say(quizFact.card(YAK_EXAMPLE.mate)))}면 지우의 ${subj(YAK_NAMES[YAK_EXAMPLE.yak])} 돼요.`,
    ],
  }));

/** 두 카드가 모두 약인 예: 모은 판(씨앗 5,002,491)의 자리 그대로다. 문제로는 내지 않는다(시험이 정답을 엔진으로 본다) */
export const BOTH_EXAMPLE: YakScene = {
  hand: ["05r", "12r"],
  floor: ["04p", "08p"],
  captured: [
    "05a 05q 06a 06q 11g 11d 02a 02p 07r 07p 06r 06p 11p 11q".split(" "),
    "08a 08g 10a 10q 03r 03g 04a 04q 01r 01p 09a 09p".split(" "),
    "12g 12d 07a 07q 01q 01g 09r 09q 10r 10p 03p 03q".split(" "),
  ],
};

/** 고르는 차례의 셋째: 약으로 가릴 수 없으면 점수, 「바닥에 둘 때」와 갈리는 까닭 */
const pointsTiePage = () =>
  collect<Explain>((say) => {
    const [mine, his] = BOTH_EXAMPLE.hand as [string, string];
    const pair = (card: string) =>
      [card, ...matesOf(BOTH_EXAMPLE, card)].map((id) =>
        say(quizFact.card(id)),
      ) as [string, string];
    const worth = (card: string) => say(lastFact.worth(BOTH_EXAMPLE, card));
    return {
      kind: "explain",
      title: "셋째, 점수 보기",
      body: [
        "**두 카드 모두 약이 되지 않으면, 카드와 못 본 짝의 점수를 더해 큰 쪽을 쥐어요.** 「바닥에 둘 때」 단원에서는 내 카드 점수만 봤지만, 끝까지 쥔 카드는 짝도 함께 오니 합쳐서 봐요. 남이 모으는 약의 카드라도 짝까지 더해 약이 다 모이지 않으면 이렇게 점수로 견줘요.",
        "두 카드가 모두 누군가의 약이 되면, 약으로 받을 점수나 내지 않을 점수까지 더해 큰 쪽을 쥐어요.",
        `예를 들어 셋이 칠 때 ${wa(pair(mine)[0])} ${ro(pair(mine)[1])} 내가 초약을 이루면, 카드 점수 ${sumOf(BOTH_EXAMPLE, mine, say)}에 두 사람에게서 ${say(ruleFact.yakValue("choyak"))}씩 받아 ${copula(worth(mine))}. ${wa(pair(his)[0])} ${obj(pair(his)[1])} 먹어 하준의 비약을 막으면, 카드 점수 ${sumOf(BOTH_EXAMPLE, his, say)}에 내지 않을 ${obj(say(ruleFact.yakValue("biyak")))} 더해 ${copula(worth(his))}. 그래서 ${obj(pair(mine)[0])} 쥐어요.`,
        "다만 셋이 칠 때 한쪽만 내 약이면, 점수를 더해 볼 것 없이 내 약 쪽을 쥐어요. 내 약은 두 사람에게서 점수를 받고, 남의 약에는 내가 한 번만 내요.",
      ],
    };
  });

/** 한계 쪽: 얼마나, 어디서 틀리는지. 문제 바로 앞이라 무엇을 누르는지로 맺는다(설명은 쥘 카드, 물음은 내려놓을 카드다) */
const limitPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "대개 맞지만 늘 맞지는 않아요",
    body: [
      `이 차례는 외우기 쉽게 줄인 것이라 틀릴 때도 있어요. 둘이나 셋이 칠 때 내가 맨 나중에 내고 손패가 두 장 남은 자리를 보통 실력 컴퓨터끼리 친 판에서 모았어요. 어느 카드가 나은지 분명한 자리에서 이 차례로 골라 보니, 둘이 칠 때 약 ${say(lastFact.missRate(2, tableOf(2)))}, 셋이 칠 때 약 ${topic(say(lastFact.missRate(3, tableOf(3))))} 맞히지 못했어요.`,
      "셋이 칠 때 맞히지 못한 자리의 절반 넘게는, 한 카드만 약이 되는데 그 약이 남의 약인 자리였어요. 내려놓은 카드가 그 약을 모으는 바로 그 사람에게 갈 확률은 셋에 하나뿐이라, 점수가 큰 카드를 쥐는 쪽이 나을 때가 있어요. 그래도 그런 자리 열에 아홉은 이 차례가 맞으니, 그대로 따르면 돼요.",
      "차례는 셋이에요. 짝이 적은 쪽, 약이 되는 쪽, 점수가 큰 쪽이에요. 앞에서 갈리면 뒤는 보지 않아요.",
      "문제에서는 지금 내려놓을 카드를 골라요. 쥘 카드를 정했으면 남은 카드를 누르세요.",
    ],
  }));

/* ───────────────────────── 문제 ───────────────────────── */

export const lastQuestion = (players: PlayerCount) =>
  `${PLAYERS_LABEL[players]} 기본 규칙으로 치는 민화투예요. 내가 맨 나중에 내는 사람이고, ${players === 2 ? "상대는 손패가" : "지우와 하준은 손패가 저마다"} 한 장 남았어요. 손패의 가·나 가운데 어느 카드를 지금 내려놓으면 좋을까요?`;

const cardsText = (ids: readonly string[], say: Say) =>
  ids.map((id) => say(quizFact.card(id))).join("·");

/** 보기 카드의 못 본 짝 */
const mateLine = (scene: YakScene, card: string, tag: string, say: Say) =>
  `${optionName(tag)}(${say(quizFact.card(card))})의 못 본 짝은 ${cardsText(matesOf(scene, card), say)}, ${copula(say(lastFact.mates(scene, card)))}.`;

const sumOf = (scene: YakScene, card: string, say: Say) =>
  say(strategyFact.points([card, ...matesOf(scene, card)]));

/** 「내가 풍약을 이뤄요」·「상대가 초단을 이룰 수 있어요」를 만들 사람과 약(내 약이 있으면 내 약부터) */
const makerOf = (scene: YakScene, card: string) => {
  const m = yakMakers(scene, card)[0];
  if (!m) throw new Error("짝과 함께 약이 되지 않는 카드");
  return m;
};

/** 개념을 짚는 문장: 쥘 카드(b)를 쥐는 까닭과, 내려놓을 카드(a)가 커 보이는 까닭 */
function reasonLine(p: LastProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const n = playersOf(scene);
  const [put, keep] = p.options.map((o) => o.card) as [string, string];
  const a = optionName(tags[0] as string);
  const b = optionName(tags[1] as string);
  switch (p.concept) {
    case "mates": {
      const putYak = yakMakers(scene, put).length > 0;
      const keepYak = yakMakers(scene, keep).length > 0;
      const tempt =
        putYak && !keepYak
          ? `${topic(a)} 못 본 짝까지 모두 먹으면 ${YAK_NAMES[makerOf(scene, put).yak]}이지만`
          : `카드와 못 본 짝의 점수를 더하면 ${a} 쪽이 ${sumOf(scene, put, say)}, ${b} 쪽이 ${ro(sumOf(scene, keep, say))} ${a} 쪽이 크지만`;
      return `${tempt}, 못 본 짝 수를 먼저 봐요. 짝이 적은 ${obj(b)} 쥐면 짝까지 내가 먹어요. ${topic(a)} 지금 내려놓아도 ${back(say, n, matesOf(scene, put).length)}의 확률로 도로 먹어요.`;
    }
    case "yak": {
      const { seat, yak } = makerOf(scene, keep);
      const name = YAK_NAMES[yak];
      const who = seat === ME ? "내가" : subj(seatName(n, seat));
      const pay = say(ruleFact.yakValue(yak));
      const result =
        seat === ME
          ? `${obj(b)} 쥐면 내가 ${obj(name)} 이뤄 ${n === 2 ? "상대에게서" : "지우와 하준에게서"} ${pay}${n === 2 ? "을" : "씩"} 받아요.`
          : `${obj(b)} 쥐면 ${subj(seatName(n, seat))} ${obj(name)} 이루지 못해, 나는 ${obj(pay)} 내지 않아요.`;
      return `못 본 짝 수는 같으니 약을 봐요. ${wa(b)} 그 짝을 ${who} 먹으면 ${copula(name)}. ${result} 점수를 더하면 ${a} 쪽이 ${sumOf(scene, put, say)}, ${b} 쪽이 ${ro(sumOf(scene, keep, say))} ${a} 쪽이 크지만, 약을 먼저 봐요.`;
    }
    case "both": {
      const same =
        "못 본 짝 수가 같고, 어느 쪽도 짝만 더해서는 약이 되지 않아요.";
      const half =
        p.half === "own"
          ? `내 카드만 보면 ${a} 쪽이 크지만`
          : `못 본 짝만 보면 ${a} 쪽이 크지만`;
      return `${same} 그러면 카드와 짝의 점수를 더해요. ${topic(a)} ${sumOf(scene, put, say)}, ${topic(b)} ${copula(sumOf(scene, keep, say))}. ${half}, 더한 점수가 큰 ${obj(b)} 쥐어요.`;
    }
  }
}

/**
 * 약이 점수 차이를 더 벌리는 문제에서만: 점수 차이가 카드 점수보다 큰 까닭 한 문장. 약 문제는 풀이가 이미 약을 말한다.
 * - 쥔 카드로 내가 이룰 수도 있는 약, 남이 이루지 못하게 막는 약
 * - 짝이 셋인 카드를 내려놓아 도로 먹으면 내가 이루는 약, 남이 이루는 일이 줄어드는 띠 약(한 달 네 장이 다 있어야 하는 약은
 *   내가 그 달을 한 장이라도 먹어 남이 이루지 못한다)
 * 이 꼴로 다 말하지 못하면 멈춘다
 */
function yakGapLine(p: LastProblem, tags: string[], say: Say): string {
  if (p.concept === "yak") return "";
  const { scene } = p;
  const [put, keep] = p.options.map((o) => o.card) as [string, string];
  const [a, b] = tags.map(optionName) as [string, string];
  const name = (seat: number) => subj(seatName(playersOf(scene), seat));
  const held = [
    ...yakMakers(scene, keep).map((m) => ({ ...m, now: true })),
    ...partYaks(scene, keep).map((m) => ({ ...m, now: false })),
  ];
  const back =
    matesOf(scene, put).length > 1
      ? yakMakers(scene, put).filter(
          (m) =>
            m.seat === ME ||
            YAK_CARDS[m.yak].some((c) => monthOf(c) !== monthOf(put)),
        )
      : [];
  const end = "점수 차이가 더 커져요.";
  const [h, ...more] = held;
  if (h && more.length === 0 && back.length === 0) {
    if (h.seat !== ME)
      return `${obj(b)} 쥐면 ${name(h.seat)} ${h.now ? "그 짝과 함께" : "남은 다른 카드까지"} 먹어 ${obj(YAK_NAMES[h.yak])} 이루는 것도 막아서, ${end}`;
    const have = [...(scene.captured[ME] ?? []), keep, ...matesOf(scene, keep)];
    const rest = YAK_CARDS[h.yak].filter((c) => !have.includes(c));
    if (rest.length > 0)
      return `${obj(b)} 쥐면 내가 남은 ${cardsText(rest, say)}까지 먹어 ${obj(YAK_NAMES[h.yak])} 이룰 수도 있어서, ${end}`;
  }
  const mine = back.filter((m) => m.seat === ME);
  const theirs = back.filter((m) => m.seat !== ME);
  if (held.length + back.length === 0) return "";
  if (held.length > 0 || mine.length !== 1 || theirs.length > 1)
    throw new Error("까닭을 적지 않은 갈래: 두 카드에 걸린 약");
  const four = `${obj(a)} 지금 내려놓으면 내가 네 장을 모두 먹어 ${obj(YAK_NAMES[(mine[0] as { yak: YakId }).yak])} 이룰 때도`;
  const [t] = theirs;
  return t
    ? `${four} 있고, ${name(t.seat)} ${obj(YAK_NAMES[t.yak])} 이루는 일도 줄어서, ${end}`
    : `${four} 있어서, ${end}`;
}

/** 약 문제에서만: 약 점수보다 점수 차이가 작은 까닭 한 문장 */
function smallerLine(p: LastProblem, tags: string[], say: Say): string {
  if (p.concept !== "yak") return "";
  const { scene } = p;
  const { seat, yak } = makerOf(scene, p.options[1].card);
  const n = playersOf(scene);
  const [a, b] = tags.map(optionName) as [string, string];
  const maybe =
    seat === ME
      ? `${obj(b)} 내려놓아도 내가 도로 먹을 때가 있고`
      : `${obj(b)} 내려놓아도 ${subj(seatName(n, seat))} 꼭 그 짝과 함께 먹는 것은 아니고`;
  return `${maybe}, ${obj(b)} 쥐면 점수가 큰 ${a} 쪽을 놓치기 쉬워서, 점수 차이는 약 점수 ${say(ruleFact.yakValue(yak))}보다 작아요.`;
}

/** 「바닥에 둘 때」와 반대로 내려놓는 문제에서만: 남이 모으는 약의 카드인데도 내려놓는 까닭 한 문장 */
function againstLine(p: LastProblem, tags: string[]): string {
  const { scene } = p;
  const put = p.options[0].card;
  if (!againstFloorLesson(scene, scene.hand[0] === put ? 0 : 1)) return "";
  const fed = feedTarget(scene, put, true);
  if (p.concept !== "both" || !fed)
    throw new Error("까닭을 적지 않은 갈래: 앞 단원과 반대로 내려놓는 문제");
  const a = optionName(tags[0] as string);
  return `${topic(a)} ${subj(seatName(playersOf(scene), fed.seat))} 모으는 ${YAK_NAMES[fed.yak]} 카드지만, 짝까지 더해도 약이 다 모이지 않으니 점수로 견줘요.`;
}

function problemQuiz(index: number): Quiz {
  const p = LAST_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  const players = playersOf(p.scene);
  const order = screenOrder(2, p.at, problemKey({ ...p, turn: 0 }));
  const shown = order.map((i) => p.options[i] as Move);
  const tags = p.options.map((_, i) => TAGS[order.indexOf(i)] as string);
  // 손패가 두 장뿐이라 그림의 손패도 가·나 차례로 놓는다
  const scene = { ...p.scene, hand: shown.map((m) => m.card) };
  const put = p.scene.hand[0] === p.options[0].card ? 0 : 1;
  const gap = p.bounds.lo[put] - (p.bounds.hi[1 - put] as number);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: lastQuestion(players),
    scene: problemPicture(scene, shown),
    options: shown.map((_, k) => TAGS[k] as string),
    answer: p.at,
    explain: [
      ...shown.map((m, k) => mateLine(p.scene, m.card, TAGS[k] as string, say)),
      reasonLine(p, tags, say),
      againstLine(p, tags),
      yakGapLine(p, tags, say),
      `못 본 카드가 놓일 수 있는 ${obj(say(lastFact.cases(index, p.bounds.worlds)))} 모두 쳐 보면, 남이 어떻게 고르든 ${obj(optionName(tags[0] as string))} 먼저 내려놓는 쪽이 내 평균 점수가 적어도 ${say(lastFact.sureGap(index, gap))} 높아요.`,
      smallerLine(p, tags, say),
    ]
      .filter((x) => x !== "")
      .join(" "),
    placed: "문제",
  }));
  LAST_STEP_PROBLEM.set(made, { index, problem: p, order });
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

export interface LastLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

/** 「마지막 두 장」 단원(설명 일곱 뒤에 문제, 처음 쓸 때 한 번 만든다) */
let made: LastLesson | null = null;
export function lastLessonOnce(): LastLesson {
  made ??= {
    id: LAST_LESSON_ID,
    title: "마지막 두 장",
    summary: "맨 나중에 낼 때 끝까지 쥘 카드를 고른다",
    steps: [
      whyPage(),
      pointsPage(),
      yakPage(),
      matesPage(),
      yakTiePage(),
      pointsTiePage(),
      limitPage(),
      ...LAST_RECORD.problems.map((_, i) => problemQuiz(i)),
    ],
  };
  return made;
}
