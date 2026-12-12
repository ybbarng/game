/*
 * 고스톱 배우기 「기본 전략」 세 단원(docs/60-curriculum-gostop.md 4절 ⑥, G7·G8·G9):
 * 무엇을 먹을까 · 바닥에 둘 때 · 박 피하기.
 * - 장면과 정답은 bench 기록(strategy-bench.json)에서 읽는다. 장면 고르기 도구(strategy-select-suite.ts)가 컴퓨터끼리 둔 판에서
 *   골랐고, 정답은 컴퓨터 비교(굴려 보기 평균이 모든 수 가운데 가장 높고 다른 보기보다 기준 넘게 높은 수)다.
 * - 물음은 「어느 카드를 낼까」만 묻는다. 무엇을 따질지(약·막기·박)는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`StrategyFact`)이 채운다. 시험(strategy-lessons.test.ts)이 엔진·카드 자료·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 개념을 모두 그 단원 설명 쪽에 둔다.
 */
import { PIBAK_UNDER } from "@game/gostop-engine";
import { cardOf } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { TAGS, type Tag } from "@/hwatu/learn/card-quiz";
import { copula, obj, ro, subj, topic } from "@/lib/josa";

import type { CountScene } from "./count-quiz";
import BENCH from "./strategy-bench.json";
import {
  quizFact,
  ruleFact,
  type StrategyFact,
  toldStrategy,
} from "./strategy-facts";
import {
  capturesOf,
  GUKJIN,
  gwangOf,
  gwangScoreAt,
  LESSON_CONCEPTS,
  MIN_GAP,
  type Move,
  piForBak,
  piScored,
  problemKey,
  SE_TIMES,
  SET_NAMES,
  SETS,
  type SetName,
  type StrategyConcept,
  screenOrder,
  setHave,
  setOf,
  setPoints,
} from "./strategy-quiz";
import type { Comparison } from "./strategy-rollout-suite";

/* ───────────────────────── 기록 ───────────────────────── */

/** bench 기록 한 문제(보기 0번이 정답, 1번이 그 개념만 모르는 판정의 수) */
export interface StrategyProblem {
  game: number;
  turn: number;
  concept: StrategyConcept;
  scene: CountScene;
  options: Move[];
  /** 정답(0번 보기)을 둘 화면 자리(장면 고르기가 공용 `answerSlotsWhere`로 단원마다 정했다) */
  at: number;
  comparison: Comparison;
}

export interface StrategyRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  perConcept: number;
  problems: StrategyProblem[];
}

export const STRATEGY_RECORD = BENCH as unknown as StrategyRecord;

/* ───────────────────────── 단원 꼴 ───────────────────────── */

export interface StrategyLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: StrategyFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const STRATEGY_STEP_FACTS = new Map<
  StrategyLesson["steps"][number],
  StrategyFact[]
>();

/** 퀴즈 단계의 문제: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export interface StrategyStepQuiz {
  index: number;
  problem: StrategyProblem;
  order: number[];
}
export const STRATEGY_STEP_QUIZ = new Map<Quiz, StrategyStepQuiz>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: StrategyFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldStrategy(fact);
  });
  STRATEGY_STEP_FACTS.set(made, facts);
  return made;
}

/* ───────────────────────── 그림 ───────────────────────── */

export const CAPTION = "맞고";
export const ROW_NAMES = {
  hand: "내 손패",
  floor: "바닥",
  mine: "내 먹은 패",
  theirs: "상대 먹은 패",
} as const;

/** 내 자리에서 보이는 카드. 보기 카드에 가·나·다를 단다 */
export function strategyPicture(
  scene: CountScene,
  shown: readonly Move[],
): HwatuPicture {
  const tagOf = (id: string): Tag | undefined => {
    const i = shown.findIndex((o) => o.card === id);
    return i < 0 ? undefined : TAGS[i];
  };
  const rows: PictureRow[] = [
    {
      label: ROW_NAMES.hand,
      cards: scene.hand.map((id) => {
        const tag = tagOf(id);
        return tag ? { id, tag } : { id };
      }),
    },
    { label: ROW_NAMES.floor, cards: scene.floor.map((id) => ({ id })) },
    { label: ROW_NAMES.mine, cards: scene.captured[0].map((id) => ({ id })) },
    {
      label: ROW_NAMES.theirs,
      cards: scene.captured[1].map((id) => ({ id })),
    },
  ];
  return { caption: CAPTION, rows };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

export const SET_LABEL: Record<SetName, string> = {
  godori: "고도리",
  hongdan: "홍단",
  cheongdan: "청단",
  chodan: "초단",
};

/* 규칙 글은 복기 단원(review-lessons.ts)도 같은 문장으로 쓴다 */
export const PLACES =
  "손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**, 엎어 쌓아 둔 나머지 카드를 **더미**라고 해요. 나와 함께 치는 다른 사람을 **상대**라고 하고, 둘이 하는 고스톱을 **맞고**라고 해요.";
export const EAT =
  "내 차례에는 손패에서 카드 하나를 내고, 더미 맨 위 카드 하나를 뒤집어요. 낸 카드와 뒤집은 카드는 바닥에 같은 달 카드가 있으면 짝을 지어 가져오고, 없으면 바닥에 내려놓아요. 가져온 카드를 **먹은 패**라고 해요.";
export const FLOOR_RISK =
  "바닥에 내려놓은 카드는 다음에 같은 달 카드를 내거나 뒤집는 사람이 먹어요. 상대가 먹을 수도 있어요.";
export const kindsText = (say: Say) =>
  `카드는 그림에 따라 종류가 나뉘어요. 「光」 표시가 있는 **광**, 동물이나 물건이 그려진 **열끗**, 띠가 그려진 **띠**, 나머지 **피**예요. 「쌍」 도장이 찍힌 피는 **쌍피**라고 해요. 술잔이 그려진 ${say(quizFact.month(cardOf(GUKJIN).month))} 열끗은 **국진**이라고 불러요. 이 사이트 기본 설정 「국진은 유리하게」에서는 국진을 피로도 세요.`;
export const FLOW =
  "점수가 기준에 닿은 사람은 더 칠지 멈출지 골라요. 더 치는 것을 **고**라고 불러요. **흔들기**·**폭탄**은 같은 달 카드를 여럿 들고 내가 이기면 점수를 두 배로 키우는 일이고, **뻑**은 바닥에 같은 달 카드가 쌓이는 일이에요. 이 단원 문제는 모두 이런 일이 아직 없었던 판이에요.";

/** 「**홍단**은 **1월**·**2월**·**3월** 띠를」: 약 이름과 그 약을 이루는 카드(달 숫자는 근거 항목) */
function setCards(set: SetName, say: Say): string {
  const months = SETS[set].map((id) => say(quizFact.month(cardOf(id).month)));
  const kind = set === "godori" ? "열끗" : "띠";
  return `${topic(`**${SET_LABEL[set]}**`)} ${obj(`${months.join("·")} ${kind}`)}`;
}
export const setsText = (say: Say) =>
  `**약**은 정해진 카드 묶음을 모두 먹으면 생기는 점수예요. 약마다 카드는 ${copula(say(ruleFact.setSize("godori")))}. ${setCards("godori", say)} 모은 약으로 ${copula(say(ruleFact.setPoints("godori")))}. ${setCards("hongdan", say)}, ${setCards("cheongdan", say)}, ${setCards("chodan", say)} 모은 약으로 저마다 ${copula(say(ruleFact.setPoints("hongdan")))}.`;
export const SET_DEAD =
  "약 카드 가운데 하나라도 다른 사람이 먹으면 그 약은 아무도 이룰 수 없어요.";
const FINISH =
  "**내 약 끝내기**: 내가 어느 약 카드를 하나만 빼고 다 먹었으면, 남은 그 카드를 먹는 순간 약 점수가 생겨요. 남은 카드는 바닥에 있을 수도, 내 손패에 있을 수도 있어요. 그래서 그 카드는 약과 상관없는 열끗이나 띠보다 훨씬 귀해요.";
const BLOCK =
  "**상대 약 막기**: 상대가 어느 약 카드를 하나만 빼고 다 먹었으면, 남은 그 카드를 내가 먹어 상대가 그 약을 못 이루게 막을 수 있어요.";
export const feedText = (say: Say) =>
  `**내주지 않기**: 먹을 카드가 없어 바닥에 둘 카드를 고를 때는, 상대가 모으는 약에 드는 카드를 두지 않아요. 상대가 약 카드를 하나만 빼고 다 모았으면 남은 그 카드를 바닥에 두는 순간 상대가 약을 이룰 수 있어 가장 위험해요. 광은 ${say(ruleFact.gwangScoreAt())}부터 점수가 생기니 상대가 광을 모으고 있으면 광도 아끼지만, 약 카드를 내주는 것보다는 광을 바닥에 두는 편이 덜 위험해요. 내주면 안 될 카드를 빼고 나면 덜 귀한 카드부터 둬요.`;
const bakText = (say: Say) =>
  `피는 ${say(ruleFact.piScoreAt())}부터, 광은 ${say(ruleFact.gwangScoreAt())}부터 점수가 생겨요. 쌍피는 피 ${ro(say(ruleFact.ssangpi()))} 세요. 판이 끝나면 이긴 사람의 점수만큼 진 사람이 내요. **박**은 진 사람이 그 점수를 곱절로 내는 경우예요. 이긴 사람이 피 점수를 냈는데 진 사람 피가 ${say(ruleFact.pibakUnder())}보다 적으면 **피박**, 이긴 사람이 광 점수를 냈는데 진 사람 광이 없으면 **광박**이에요. 박 하나마다 낼 점수가 ${subj(say(ruleFact.bakDouble(2)))} 돼요. 피박을 가르는 이 장수를 **피박 문턱**이라고 해요. 박을 당하는 것을 흔히 박을 쓴다고 말해요. 국진은 기본 설정 「국진은 유리하게」에서, 피 점수를 셀 때는 열끗과 피 가운데 점수가 더 나는 쪽으로 세고, 피박을 가를 때는 늘 피 ${ro(say(ruleFact.gukjinPi()))} 세요.`;
const pibakText = (say: Say) =>
  `**피박 피하기**: 상대가 피 점수를 내기까지 ${say(ruleFact.piNear())} 이하만 남았거나 이미 피 점수를 냈는데 내 피가 피박 문턱보다 적으면, 상대가 이길 때 나는 피박을 쓸 수 있어요. 그럴 때는 피를 먼저 먹어 피박 문턱에 다가가요.`;
const gwangbakText = (say: Say) =>
  `**광박 피하기**: 상대가 광 점수를 내기까지 ${say(ruleFact.gwangNear())} 이하만 남았거나 이미 광 점수를 냈는데 내 광이 없으면, 상대가 이길 때 나는 광박을 쓸 수 있어요. 그럴 때는 광을 먼저 먹어요.`;
const rolloutText = (say: Say) =>
  `이 단원 문제의 정답은 컴퓨터로 판 끝까지 쳐 보고 정했어요. 내 자리에서 못 본 카드는 상대 손패와 더미에 고르게 섞여 있다고 보고, 못 본 카드를 여러 가지로 섞어 채운 판을 ${say(ruleFact.worlds(STRATEGY_RECORD.worlds))} 만들어요. 손패에서 낼 수 있는 카드마다 그 카드를 낸 뒤 나와 상대가 모두 이 사이트 컴퓨터 「중수」처럼 판 끝까지 쳐요. 판 끝에 내가 받은 점수는 더하고 낸 점수는 빼서 평균을 내고, 그 평균이 가장 높은 카드가 정답이에요. 그래서 정답은 상대가 보통 실력으로 둔다고 볼 때의 답이에요.`;
const criterionText = (say: Say) =>
  `쳐 본 평균은 카드를 섞는 방법에 따라 조금씩 들쭉날쭉해요. 정답의 평균이 다른 보기보다 ${say(ruleFact.minGap(MIN_GAP))} 넘게 높고, 그 차이가 들쭉날쭉한 폭의 ${say(ruleFact.seTimes(SE_TIMES))} 넘게 큰 장면만 문제로 냈어요.`;

/* ───────────────────────── 문제 글 ───────────────────────── */

/** 먹은 패에 국진이 있는 장면(설정에 따라 피 장수가 달라진다) */
export const hasGukjin = (scene: CountScene) =>
  scene.captured.some((c) => c.includes(GUKJIN));

/**
 * 물음: 판 흐름을 밝히고 어느 카드를 낼지만 묻는다(무엇을 따질지는 말하지 않는다).
 * 먹은 패에 국진이 있으면 설정을 밝힌다
 */
export const questionOf = (scene: CountScene, count: number) =>
  [
    "맞고에서 내 차례를 시작할 때 내 자리에서 보이는 카드예요. 아직 아무도 고를 부르지 않았고, 흔들기·폭탄·뻑도 없었어요.",
    ...(hasGukjin(scene)
      ? ["먹은 패의 국진은 기본 설정 「국진은 유리하게」로 세요."]
      : []),
    `손패의 ${TAGS.slice(0, count).join("·")} 가운데 어느 카드를 내면 좋을까요?`,
  ].join(" ");

/** 보기 글자로 그 카드를 부르는 이름(「가 카드」. 「나」가 나를 뜻하는 말과 섞이지 않게) */
export const optionName = (tag: string) => `${tag} 카드`;

/** 보기 카드를 내면 생기는 일 */
function moveLine(
  scene: CountScene,
  move: Move,
  tag: string,
  say: Say,
): string {
  const got = capturesOf(scene, move).filter((id) => id !== move.card);
  const card = `${optionName(tag)}(${say(quizFact.card(move.card))})`;
  if (got.length === 0)
    return `${topic(card)} 바닥에 같은 달 카드가 없어 바닥에 놓여요.`;
  return `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(quizFact.card(id))).join("·"))} 먹어요.`;
}

/** 그 수로 끝내는 내 약 */
export function finishedSet(scene: CountScene, move: Move): SetName {
  const got = capturesOf(scene, move);
  const set = SET_NAMES.find(
    (s) =>
      got.some((id) => SETS[s].includes(id)) &&
      setHave([...scene.captured[0], ...got], s) === SETS[s].length,
  );
  if (!set) throw new Error("끝내는 약이 없다");
  return set;
}

/** 그 수로 막는 상대 약 */
export function blockedSet(scene: CountScene, move: Move): SetName {
  const got = capturesOf(scene, move);
  const set = SET_NAMES.find(
    (s) =>
      got.some((id) => SETS[s].includes(id)) &&
      setHave(scene.captured[1], s) === SETS[s].length - 1,
  );
  if (!set) throw new Error("막는 약이 없다");
  return set;
}

/** 상대가 모으는 약(상대가 하나라도 먹었고 나는 하나도 없다)에 드는 카드면 그 약 */
export function fedSet(scene: CountScene, id: string): SetName | undefined {
  const set = setOf(id);
  return set &&
    setHave(scene.captured[1], set) > 0 &&
    setHave(scene.captured[0], set) === 0
    ? set
    : undefined;
}

/**
 * 두 보기가 모두 상대가 모으는 약 카드일 때 정답 쪽이 덜 위험한 까닭: 약 점수가 작거나(「홍단 점수는 3점, 고도리
 * 점수는 5점이라」), 점수가 같으면 상대가 덜 모았다. 둘 다 아니면 이 문장을 쓸 수 없다(시험이 본다)
 */
export function lessRiskyBy(
  scene: CountScene,
  mine: SetName,
  theirs: SetName,
): "points" | "have" | null {
  if (setPoints(mine) < setPoints(theirs)) return "points";
  if (
    setPoints(mine) === setPoints(theirs) &&
    setHave(scene.captured[1], mine) < setHave(scene.captured[1], theirs)
  )
    return "have";
  return null;
}
function bothFed(
  scene: CountScene,
  answerSet: SetName,
  fed: SetName,
  a: string,
  say: Say,
): string {
  const head = `${a}도 상대가 모으는 ${SET_LABEL[answerSet]} 카드예요.`;
  switch (lessRiskyBy(scene, answerSet, fed)) {
    case "points":
      return `${head} 하지만 ${SET_LABEL[answerSet]} 점수는 ${say(ruleFact.setPoints(answerSet))}, ${SET_LABEL[fed]} 점수는 ${say(ruleFact.setPoints(fed))}이라 ${obj(a)} 내주는 편이 덜 위험해요.`;
    case "have":
      return `${head} 하지만 상대는 ${SET_LABEL[answerSet]} 카드를 ${say(quizFact.have(scene, 1, answerSet))}만 먹어, ${obj(a)} 내주는 편이 덜 위험해요.`;
    case null:
      throw new Error("정답 쪽 약이 덜 위험한 까닭이 없다");
  }
}

/** 피박 문제: 정답 수로 먹고 나면 내 피(엔진 피박 셈)가 문턱에 닿는가 */
export const reachesPibak = (scene: CountScene, move: Move) =>
  piForBak([...scene.captured[0], ...capturesOf(scene, move)]) >= PIBAK_UNDER;

/** 개념을 짚는 문장(판정이 그 수를 고른 까닭) */
function reasonLine(p: StrategyProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const naive = p.options[1] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  switch (p.concept) {
    case "finish": {
      const set = finishedSet(scene, answer);
      return `내 먹은 패에는 ${SET_LABEL[set]} 카드가 ${say(quizFact.have(scene, 0, set))} 있어요. ${whereLeft(set, answer, a)} ${obj(SET_LABEL[set])} 이루고, ${subj(say(ruleFact.setPoints(set)))} 생겨요.`;
    }
    case "block": {
      const set = blockedSet(scene, answer);
      return `상대 먹은 패에는 ${SET_LABEL[set]} 카드가 ${say(quizFact.have(scene, 1, set))} 있고 내 먹은 패에는 없어요. ${whereLeft(set, answer, a)} 상대가 ${obj(SET_LABEL[set])} 이루지 못하게 막아요. 상대가 이루면 ${subj(say(ruleFact.setPoints(set)))} 생겨요.`;
    }
    case "feed": {
      const fed = setOf(naive.card);
      const answerSet = fedSet(scene, answer.card);
      const gwang =
        cardOf(answer.card).kind === "gwang"
          ? ` ${topic(a)} 광이라 상대가 먹으면 광이 늘지만, 약 카드를 내주는 것보다는 덜 위험해요.`
          : answerSet && fed
            ? ` ${bothFed(scene, answerSet, fed, a, say)}`
            : ` ${topic(a)} 상대가 모으는 약에 들지 않아요.`;
      if (fed) {
        const have = say(quizFact.have(scene, 1, fed));
        const risk =
          setHave(scene.captured[1], fed) === SETS[fed].length - 1
            ? `상대가 그 카드를 먹어 바로 ${obj(SET_LABEL[fed])} 이룰 수 있어요`
            : `상대가 그 카드를 먹어 ${SET_LABEL[fed]}에 다가갈 수 있어요`;
        return `상대 먹은 패에는 ${SET_LABEL[fed]} 카드가 ${have} 있고 내 먹은 패에는 없어요. ${obj(n)} 바닥에 두면 ${risk}.${gwang}`;
      }
      return `상대 먹은 패에는 광이 ${say(quizFact.gwang(scene, 1))} 있어요. ${obj(n)} 바닥에 두면 상대가 그 광을 먹을 수 있어요.`;
    }
    case "pibak": {
      const opp = say(quizFact.piScore(scene, 1));
      const where = piScored(scene.captured[1])
        ? `상대 피는 ${ro(opp)} 이미 피 점수가 났어요.`
        : `상대 피는 ${scene.captured[1].includes(GUKJIN) ? "국진을 피로 세면 " : ""}${ro(opp)} 피 점수까지 ${say(quizFact.piLeft(scene))} 남았어요.`;
      const end = reachesPibak(scene, answer)
        ? "피박 문턱에 닿아 피박을 면해요"
        : "피박 문턱에 다가가요";
      return `${where} 내 피는 ${ro(say(quizFact.piBak(scene, 0)))} 피박 문턱보다 적어요. 그래서 ${obj(a)} 내서 피를 먹으면 ${end}.`;
    }
    case "gwangbak": {
      const opp = say(quizFact.gwang(scene, 1));
      const where = gwangScored(scene)
        ? `상대 먹은 패에는 광이 ${opp} 있어 이미 광 점수가 났고`
        : `상대 먹은 패에는 광이 ${opp} 있어 광 점수까지 ${say(quizFact.gwangLeft(scene))} 남았고`;
      // 가져오는 광을 밝힌다(낸 카드가 광이면 그 광, 아니면 바닥에서 가져오는 광)
      const taken = capturesOf(scene, answer).find(
        (id) => cardOf(id).kind === "gwang",
      );
      const how =
        taken === undefined
          ? `${obj(a)} 내서 광을 먹으면`
          : taken === answer.card
            ? `${topic(a)} ${say(quizFact.month(cardOf(taken).month))} 광이라, 내서 가져오면`
            : `${obj(a)} 내면 바닥의 ${say(quizFact.month(cardOf(taken).month))} 광을 가져와`;
      return `${where}, 내 먹은 패에는 광이 없어요. 그래서 ${how} 광박을 피해요.`;
    }
  }
}

/**
 * 약의 남은 카드가 어디 있는지: 내가 낼 카드 자체면 「가 카드가 남은 고도리 카드라, 내서 가져오면」,
 * 바닥에 있으면 「가 카드를 내면 바닥의 남은 고도리 카드를 가져와」
 */
export function leftIsPlayed(set: SetName, move: Move): boolean {
  return SETS[set].includes(move.card);
}
function whereLeft(set: SetName, move: Move, a: string): string {
  return leftIsPlayed(set, move)
    ? `${topic(a)} 남은 ${SET_LABEL[set]} 카드라, 내서 짝과 함께 가져오면`
    : `${obj(a)} 내면 바닥의 남은 ${SET_LABEL[set]} 카드를 가져와`;
}

/** 상대가 이미 광 점수를 냈는가(그 점수까지 남은 장수를 말하지 않는다) */
export const gwangScored = (scene: CountScene) =>
  gwangOf(scene.captured[1]) >= gwangScoreAt();

/** 굴려 본 결과 문장 */
function rolloutLine(
  p: StrategyProblem,
  index: number,
  tags: string[],
  say: Say,
): string {
  const name = (i: number) => optionName(tags[i] as string);
  const others = p.options
    .slice(1)
    .map((_, i) => `${name(i + 1)}보다 ${say(quizFact.gap(p, index, i + 1))}`)
    .join(", ");
  const lines = [
    `나도 다음 차례부터는 상대와 같은 보통 실력으로 친다고 보고 판 끝까지 쳐 보면, ${obj(name(0))} 낼 때 내 평균 점수가 ${others} 높아요.`,
  ];
  if (p.concept === "pibak" || p.concept === "gwangbak") {
    const shares = p.options.map(
      (_, i) => `${obj(name(i))} 내면 ${say(quizFact.bak(p, index, i))}`,
    );
    lines.push(
      `쳐 본 판 가운데 내가 피박이나 광박을 쓴 판은 ${shares.join(", ")}였어요.`,
    );
  }
  return lines.join(" ");
}

/** 문제 하나. `at`: 정답을 둘 화면 보기 자리 */
function strategyQuiz(index: number, at: number): Quiz {
  const p = STRATEGY_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  // 화면 보기 차례: 정답을 `at` 자리에, 나머지는 기록 차례대로(장면 고르기의 지름길 셈과 같은 함수)
  const order = screenOrder(p.options.length, at, problemKey(p));
  const shown = order.map((i) => p.options[i] as Move);
  // 기록 보기 i번의 화면 글자
  const tags = p.options.map((_, i) => TAGS[order.indexOf(i)] as string);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: questionOf(p.scene, shown.length),
    scene: strategyPicture(p.scene, shown),
    options: shown.map((_, k) => TAGS[k] as string),
    answer: at,
    explain: [
      ...order.map((i) =>
        moveLine(p.scene, p.options[i] as Move, tags[i] as string, say),
      ),
      reasonLine(p, tags, say),
      rolloutLine(p, index, tags, say),
    ].join(" "),
    placed: "문제",
  }));
  STRATEGY_STEP_QUIZ.set(made, { index, problem: p, order });
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

export { LESSON_CONCEPTS };

/** 단원의 문제: 기록 차례대로, 정답은 장면 고르기가 공용 셈으로 정해 기록에 남긴 화면 자리에 */
function quizzesOf(id: string): Quiz[] {
  const concepts = LESSON_CONCEPTS[id] ?? [];
  return STRATEGY_RECORD.problems
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => concepts.includes(p.concept))
    .map(({ p, i }) => strategyQuiz(i, p.at));
}

const basicsPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "판을 보는 법",
    body: [
      PLACES,
      EAT,
      FLOOR_RISK,
      kindsText(say),
      setsText(say),
      SET_DEAD,
      FLOW,
    ],
  }));

const rolloutPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "정답을 정한 방법",
    body: [rolloutText(say), criterionText(say)],
  }));

function eatLesson(): StrategyLesson {
  return {
    id: "strategy-eat",
    title: "무엇을 먹을까",
    summary: "낼 카드를 고를 때 약을 끝내거나 막는 카드를 챙긴다",
    steps: [
      basicsPage(),
      collect<Explain>(() => ({
        kind: "explain",
        title: "약을 끝내고 막기",
        body: [FINISH, BLOCK],
      })),
      rolloutPage(),
      ...quizzesOf("strategy-eat"),
    ],
  };
}

function floorLesson(): StrategyLesson {
  return {
    id: "strategy-floor",
    title: "바닥에 둘 때",
    summary: "먹을 카드가 없을 때 상대에게 덜 내줄 카드를 바닥에 둔다",
    steps: [
      basicsPage(),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "내주지 않을 카드",
        body: [feedText(say)],
      })),
      rolloutPage(),
      ...quizzesOf("strategy-floor"),
    ],
  };
}

function bakLesson(): StrategyLesson {
  return {
    id: "strategy-bak",
    title: "박 피하기",
    summary: "박을 쓸 형편이면 피와 광을 먼저 챙긴다",
    steps: [
      basicsPage(),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "피박과 광박",
        body: [bakText(say), pibakText(say), gwangbakText(say)],
      })),
      rolloutPage(),
      ...quizzesOf("strategy-bak"),
    ],
  };
}

/** 세 단원(처음 쓸 때 한 번 만든다) */
let made: StrategyLesson[] | null = null;
export function strategyLessons(): readonly StrategyLesson[] {
  made ??= [eatLesson(), floorLesson(), bakLesson()];
  return made;
}
