/*
 * 민화투 배우기 「약 막기와 죽은 약」 단원(docs/60-curriculum-minhwatu.md 4절 ③, M7)의 설명·퀴즈·문제.
 * 단원 끝 미션 「홍단 막기」는 tutorial.ts가 붙인다.
 * - 퀴즈(약이 살았나)와 문제(어느 카드를 낼까)의 장면은 bench 기록(yak-bench.json)에서 읽는다. 장면 고르기 도구
 *   (yak-select-suite.ts)가 컴퓨터끼리 둔 판에서 골랐다. 퀴즈 답은 엔진 약 판정으로, 문제 정답은 컴퓨터 비교(굴려 보기 평균이
 *   모든 수 가운데 가장 높고 다른 보기보다 기준 넘게 높은 수)로 정했다.
 * - 물음은 「누가 이룰 수 있을까」·「어느 카드를 낼까」만 묻는다. 무엇을 따질지(막기·죽은 약)는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`YakFact`)이 채운다. 시험(yak-lessons.test.ts)이 엔진·카드 자료·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 이 단원 설명 쪽에 둔다.
 */
import {
  type PlayerCount,
  sumPoints,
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
import { TAGS, type Tag } from "@/hwatu/learn/card-quiz";
import { copula, obj, ro, subj, topic, wa } from "@/lib/josa";
import { answerSlots } from "@/tutorial/answer-slots";

import { PLAYERS_LABEL, seatName } from "./turn-quiz";
import BENCH from "./yak-bench.json" with { type: "json" };
import { quizFact, ruleFact, toldYak, type YakFact } from "./yak-facts";
import {
  canMake,
  capturesOf,
  deadYaksIn,
  ME,
  type Move,
  PLAYERS,
  problemKey,
  QUIZ_SLOT_SEED,
  SEAT_NAMES,
  screenOrder,
  statusOf,
  YAKS,
  type YakConcept,
  type YakScene,
  yakHave,
  yaksTouched,
  yakValue,
} from "./yak-quiz";
import type { Comparison } from "./yak-rollout-suite";

/* ───────────────────────── 기록 ───────────────────────── */

/** bench 기록 한 문제(보기 0번이 정답, 1번이 그 개념만 모르는 판정의 수) */
export interface YakProblem {
  game: number;
  turn: number;
  concept: YakConcept;
  scene: YakScene;
  options: Move[];
  /** 정답(0번 보기)을 둘 화면 자리(장면 고르기가 공용 `answerSlotsWhere`로 정했다) */
  at: number;
  comparison: Comparison;
}

/** bench 기록 한 퀴즈: 먹은 패와 묻는 약 */
export interface StatusQuiz {
  game: number;
  turn: number;
  yak: YakId;
  captured: string[][];
}

export interface YakRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  perConcept: Record<YakConcept, number>;
  gamesUsed: number;
  quizGames: number;
  problems: YakProblem[];
  quizzes: StatusQuiz[];
}

export const YAK_RECORD = BENCH as unknown as YakRecord;

/* ───────────────────────── 단계 자료 ───────────────────────── */

export type Say = (fact: YakFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const YAK_STEP_FACTS = new Map<Explain | Quiz, YakFact[]>();

/** 문제 단계: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export interface YakStepProblem {
  index: number;
  problem: YakProblem;
  order: number[];
}
export const YAK_STEP_PROBLEM = new Map<Quiz, YakStepProblem>();

/** 퀴즈 단계: 기록 번호, 보기 차례(화면 k번 = 보기 꼴 `order[k]`), 「○○만」 보기의 자리 */
export interface YakStepStatus {
  index: number;
  quiz: StatusQuiz;
  order: StatusAnswer[];
  named: number;
}
export const YAK_STEP_STATUS = new Map<Quiz, YakStepStatus>();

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

/** 그림 위 꼬리표: 인원과 기본 규칙(「바닥에 둘 때」는 둘이서·넷이서 장면도 쓴다) */
export const captionOf = (players: PlayerCount) =>
  `${PLAYERS_LABEL[players]} · 기본 규칙`;
export const CAPTION = captionOf(3);
/** 자리 이름: 둘이면 나·상대, 셋·넷이면 나·지우·하준·서연(다른 민화투 단원과 같다) */
const owner = (seat: number, players: PlayerCount) =>
  seat === ME ? "내" : seatName(players, seat);
export const pileLabelOf = (seat: number, players: PlayerCount) =>
  `${owner(seat, players)} 먹은 패`;
/** 셋이서 장면의 먹은 패 이름표 */
export const pileLabel = (seat: number) => pileLabelOf(seat, 3);
export const ROW_NAMES = {
  hand: "내 손패",
  floor: "바닥",
} as const;

const pileRows = (captured: readonly (readonly string[])[]): PictureRow[] =>
  captured.map((pile, seat) => ({
    label: pileLabelOf(seat, captured.length as PlayerCount),
    cards: pile.map((id) => ({ id })),
  }));

/** 퀴즈 그림: 자리마다 먹은 패 */
export function statusPicture(
  captured: readonly (readonly string[])[],
): HwatuPicture {
  return { caption: CAPTION, rows: pileRows(captured) };
}

/** 문제 그림: 내 손패(보기 카드에 가·나·다)·바닥·자리마다 먹은 패 */
export function problemPicture(
  scene: YakScene,
  shown: readonly Move[],
): HwatuPicture {
  const tagOf = (id: string): Tag | undefined => {
    const i = shown.findIndex((o) => o.card === id);
    return i < 0 ? undefined : TAGS[i];
  };
  return {
    caption: captionOf(scene.captured.length as PlayerCount),
    rows: [
      {
        label: ROW_NAMES.hand,
        cards: scene.hand.map((id) => {
          const tag = tagOf(id);
          return tag ? { id, tag } : { id };
        }),
      },
      { label: ROW_NAMES.floor, cards: scene.floor.map((id) => ({ id })) },
      ...pileRows(scene.captured),
    ],
  };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

/** 약 이름(굵게)과 그 약 카드: 「**홍단**(1월·2월·3월 띠)」 */
function yakCards(yak: YakId, say: Say): string {
  if (YAK_CARDS[yak].length === 4)
    return `**${YAK_NAMES[yak]}**(${say(ruleFact.yakMonth(yak, 0))} ${say(ruleFact.yakSize(yak))})`;
  const months = YAK_CARDS[yak].map((_, i) => say(ruleFact.yakMonth(yak, i)));
  return `**${YAK_NAMES[yak]}**(${months.join("·")} 띠)`;
}

/* 아래 규칙 글은 기본 전략 「무엇을 먹을까」 단원(strategy-lessons.ts)도 같은 문장으로 쓴다 */
export const PLACES =
  "손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**, 엎어 쌓아 둔 나머지 카드를 **더미**라고 해요.";
export const EAT =
  "내 차례에는 손패에서 카드 하나를 내고, 더미 맨 위 카드 하나를 뒤집어요. 낸 카드와 뒤집은 카드는 바닥에 같은 달 카드가 있으면 짝을 지어 가져오고, 없으면 바닥에 내려놓아요. 가져온 카드를 **먹은 패**라고 해요. 바닥에 내려놓은 카드는 다음 사람이 먹을 수도 있어요.";
export const kindsText = (say: Say) =>
  `카드는 그림에 따라 **광**·**열끗**·**띠**·**피** 네 종류예요. 카드 점수는 광 ${say(ruleFact.kindPoints("gwang"))}, 열끗 ${say(ruleFact.kindPoints("animal"))}, 띠 ${say(ruleFact.kindPoints("ribbon"))}, 피 ${copula(say(ruleFact.kindPoints("pi")))}.`;
export const yaksText = (say: Say) => {
  const four = YAKS.filter(({ id }) => YAK_CARDS[id].length === 4).map(
    (y) => y.id,
  );
  const three = YAKS.filter(({ id }) => YAK_CARDS[id].length === 3).map(
    (y) => y.id,
  );
  return [
    "정해진 카드 묶음을 한 사람이 모두 먹으면 그 사람이 나머지 사람에게서 한 사람마다 점수를 받는데, 이것을 **약**이라고 해요.",
    "민화투 옵션 화면에서 약 규칙을 바꿀 수 있어요. 따로 바꾸지 않은 규칙을 **기본 규칙**이라고 하고, 이 단원은 기본 규칙으로 쳐요.",
    `기본 규칙에서 약은 ${subj(four.map((y) => yakCards(y, say)).join("·"))} 저마다 ${say(ruleFact.yakValue(four[0] as YakId))}, ${subj(three.map((y) => yakCards(y, say)).join("·"))} 저마다 ${copula(say(ruleFact.yakValue(three[0] as YakId)))}.`,
  ];
};
export const DEAD =
  "약 카드 가운데 한 장이라도 누군가 먹으면, 그 카드를 먹은 사람 말고는 아무도 그 약을 이룰 수 없어요. 그래서 약 카드를 한 사람만 먹었으면 그 사람은 아직 그 약을 이룰 수 있고, 두 사람이 나눠 먹었으면 아무도 이룰 수 없어요. 아무도 이룰 수 없게 된 약을 **죽은 약**이라고 해요.";
export const SCORE =
  "판이 끝나면 먹은 패의 카드 점수에 약으로 받은 점수를 더하고, 약으로 내준 점수와 **본**을 빼서 **판 점수**를 내요. 본은 모두에게 같은 몫이라 어느 카드를 낼지와 상관없어요. 판 점수가 높을수록 잘 친 판이에요.";
export const FREE =
  "아직 아무도 먹지 않은 약 카드는 손패든 바닥이든 더미든 나중에 누구나 먹을 수 있어요. 그래서 약 카드를 아무도 먹지 않았으면 누구나 그 약을 이룰 수 있어요.";
export const TABLE =
  "이 단원은 셋이서 쳐요. 나, 지우, 하준 순서로 쳐요. 그림은 사람마다 먹은 패를 한 줄씩 보여 줘요. 카드 왼쪽 위 숫자가 그 카드의 달이에요.";
const BLOCK =
  "**약 막기**: 남이 혼자 모으는 약이 있으면, 남은 약 카드 가운데 하나를 내가 먹어 그 사람이 약을 이루지 못하게 막을 수 있어요. 남이 약을 이루면 나는 그 약 점수를 내야 하니, 막으면 그만큼 덜 내요. 다만 남이 그 약을 꼭 이룬다는 법은 없어요. 그 사람이 약 카드를 많이 모았을수록, 약 점수가 클수록 막는 값이 커요. 그래서 점수가 큰 카드를 놓치면서까지 막을지는 판마다 달라서, 문제마다 컴퓨터로 끝까지 쳐 보고 어느 쪽이 나은지 정했어요.";
const DEAD_USE =
  "**죽은 약은 쫓지도 막지도 않기**: 죽은 약의 카드는 약으로는 쓸모가 없고 카드 점수만큼만 값이 있어요. 죽은 약 카드를 막으려고 먹거나, 내 약을 채우려고 먹지 말고 점수가 큰 카드를 챙겨요.";
export const rolloutText = (say: Say, worlds = YAK_RECORD.worlds) =>
  `문제의 정답은 컴퓨터로 판 끝까지 쳐 보고 정했어요. 내 자리에서 못 본 카드는 지우·하준의 손패와 더미에 고르게 섞여 있다고 보고, 못 본 카드를 여러 가지로 섞어 채운 판을 ${say(ruleFact.worlds(worlds))} 만들어요. 손패에서 낼 수 있는 카드마다 그 카드를 낸 뒤 나와 지우·하준이 모두 이 사이트의 보통 실력 컴퓨터 「중수」처럼 판 끝까지 쳐요. 그 카드를 냈을 때 내 판 점수의 평균이 가장 높은 카드가 정답이에요. 그래서 정답은 다른 사람이 보통 실력으로 친다고 볼 때의 답이에요.`;
export const criterionText = (say: Say) =>
  `쳐 본 평균은 카드를 섞는 방법에 따라 조금씩 들쭉날쭉해요. 다르게 섞어 다시 쳐 보면 두 카드의 평균 차이도 조금 오르내리는데, 그 오르내림의 흔한 크기를 **들쭉날쭉한 폭**이라고 할게요. 정답의 평균이 다른 보기보다 ${say(ruleFact.minGap())} 넘게 높고, 그 차이가 들쭉날쭉한 폭의 ${say(ruleFact.seTimes())} 넘게 큰 장면만 문제로 냈어요.`;

/* ───────────────────────── 퀴즈: 약이 살았나 ───────────────────────── */

/** 퀴즈 보기 꼴: 한 사람만 이룰 수 있다 · 누구나 · 아무도 */
export type StatusAnswer = "only" | "anyone" | "none";
/** 기록 보기 차례(0번 정답, 1번 죽은 약을 모르는 풀이의 답 「누구나」, 나머지) */
export function statusOptions(answer: StatusAnswer): StatusAnswer[] {
  const rest = (["only", "none"] as const).filter((a) => a !== answer);
  return [answer, "anyone", ...rest];
}

/** 퀴즈 판정: 그 앎으로 본 약의 형편(엔진 약 판정 `canMake`). 정답과 시험이 함께 쓴다 */
export function statusAnswerWith(
  quiz: StatusQuiz,
  knowsDead: boolean,
): StatusAnswer {
  return statusOf(quiz.captured, quiz.yak, knowsDead).kind;
}

/** 「○○만」 보기가 부르는 사람: 한 사람만이면 그 사람, 아니면 그 약 카드를 가장 많이 먹은 사람(같으면 앞 자리) */
export function namedSeat(quiz: StatusQuiz): number {
  const s = statusOf(quiz.captured, quiz.yak, true);
  if (s.kind === "only") return s.seat;
  let best = 0;
  quiz.captured.forEach((pile, seat) => {
    if (yakHave(pile, quiz.yak) > yakHave(quiz.captured[best] ?? [], quiz.yak))
      best = seat;
  });
  return best;
}

const statusText = (a: StatusAnswer, named: number) =>
  a === "only"
    ? `${SEAT_NAMES[named]}만 이룰 수 있어요`
    : a === "anyone"
      ? "아직 누구나 이룰 수 있어요"
      : "아무도 이룰 수 없어요";

/** 그 약 카드를 나눠 먹은 사람 이름: 「나와 지우가」·「지우와 하준이」·「나와 지우와 하준이」 */
export function holderNames(
  captured: readonly (readonly string[])[],
  yak: YakId,
): string {
  const names = captured.flatMap((pile, seat) =>
    yakHave(pile, yak) > 0 ? [SEAT_NAMES[seat] as string] : [],
  );
  const last = names.pop() as string;
  return `${names.map((n) => wa(n)).join(" ")} ${subj(last)}`;
}

/** 그 약 카드를 먹은 사람들: 「지우가 1월 띠·2월 띠를, 하준이 3월 띠를」 */
function holdersText(quiz: StatusQuiz, say: Say): string {
  const parts = quiz.captured.flatMap((pile, seat) => {
    const got = YAK_CARDS[quiz.yak].filter((id) => pile.includes(id));
    if (got.length === 0) return [];
    const who = seat === ME ? "내가" : subj(SEAT_NAMES[seat] as string);
    return [`${who} ${got.map((id) => say(quizFact.card(id))).join("·")}`];
  });
  return parts
    .map((p, i) => (i === parts.length - 1 ? obj(p) : `${obj(p)},`))
    .join(" ");
}

function statusExplain(quiz: StatusQuiz, say: Say): string {
  const name = YAK_NAMES[quiz.yak];
  const s = statusOf(quiz.captured, quiz.yak, true);
  const lines = [`${holdersText(quiz, say)} 먹었어요.`];
  if (s.kind === "none")
    lines.push(
      `${name} 카드를 ${holderNames(quiz.captured, quiz.yak)} 나눠 먹어, 누가 남은 카드를 다 먹어도 ${obj(name)} 이룰 수 없어요. ${topic(name)} 죽은 약이에요.`,
    );
  else if (s.kind === "only") {
    const who = s.seat === ME ? "나" : (SEAT_NAMES[s.seat] as string);
    lines.push(
      `${name} 카드는 ${who}만 먹었고, 남은 카드는 아직 아무도 먹지 않았어요. 그래서 ${topic(who)} 아직 ${obj(name)} 이룰 수 있지만, 다른 사람은 ${who === "나" ? "내가" : subj(who)} 먹은 카드를 가질 수 없어 이룰 수 없어요.`,
    );
  }
  return lines.join(" ");
}

/** 약 판정 퀴즈의 화면 차례를 섞는 열쇠(기록의 판·차례·약) */
export const statusKey = (q: StatusQuiz) =>
  `minhwatu-status/${q.game}/${q.turn}/${q.yak}`;

function statusQuiz(index: number, at: number): Quiz {
  const quiz = YAK_RECORD.quizzes[index];
  if (!quiz) throw new Error(`기록에 퀴즈가 없다: ${index}`);
  const answer = statusAnswerWith(quiz, true);
  const options = statusOptions(answer);
  const order = screenOrder(options.length, at, statusKey(quiz)).map(
    (i) => options[i] as StatusAnswer,
  );
  const named = namedSeat(quiz);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: `셋이서 기본 규칙으로 치는 민화투 판 가운데, 지금까지 사람마다 먹은 패예요. ${topic(YAK_NAMES[quiz.yak])} 누가 이룰 수 있을까요?`,
    scene: statusPicture(quiz.captured),
    options: order.map((a) => statusText(a, named)),
    answer: at,
    explain: statusExplain(quiz, say),
    placed: "약 판정 퀴즈",
  }));
  YAK_STEP_STATUS.set(made, { index, quiz, order, named });
  return made;
}

/* ───────────────────────── 문제: 어느 카드를 낼까 ───────────────────────── */

/** 보기 글자로 그 카드를 부르는 이름(「가 카드」. 「나」가 나를 뜻하는 말과 섞이지 않게) */
export const optionName = (tag: string) => `${tag} 카드`;

export const PROBLEM_QUESTION = (count: number) =>
  `셋이서 기본 규칙으로 치는 민화투에서 내 차례를 시작할 때 내 자리에서 보이는 카드예요. 내 다음은 지우, 그다음은 하준 차례예요. 손패의 ${TAGS.slice(0, count).join("·")} 가운데 어느 카드를 내면 좋을까요?`;

/** 보기 카드를 내면 먹는 카드 */
function moveLine(scene: YakScene, move: Move, tag: string, say: Say): string {
  const got = capturesOf(scene, move).filter((id) => id !== move.card);
  const card = `${optionName(tag)}(${say(quizFact.card(move.card))})`;
  return `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(quizFact.card(id))).join("·"))} 먹어요.`;
}

/** 정답 수가 막는 약과 그 약을 모으는 사람(혼자 모으고 아직 이룰 수 있다) */
export function blockedBy(
  scene: YakScene,
  move: Move,
): { yak: YakId; seat: number } {
  for (const yak of yaksTouched(capturesOf(scene, move)))
    for (let seat = 0; seat < PLAYERS; seat++)
      if (
        seat !== ME &&
        yakHave(scene.captured[seat] ?? [], yak) > 0 &&
        canMake(scene.captured, seat, yak, true)
      )
        return { yak, seat };
  throw new Error("막는 약이 없다");
}

/** 그 개념만 모르는 수가 먹는 죽은 약 카드의 약(죽은 약을 모르면 살아 있다고 보지만 실제로는 아무도 못 이루는 약) */
export function deadTargetOf(scene: YakScene, move: Move): YakId {
  const yak = deadYaksIn(scene, capturesOf(scene, move))[0];
  if (!yak) throw new Error("그 수가 먹는 죽은 약 카드가 없다");
  return yak;
}

/** 그 약 카드를 누가 몇 장 먹었는지: 「지우가 1장, 하준이 1장」 */
function haveList(scene: YakScene, yak: YakId, say: Say): string {
  return scene.captured
    .flatMap((pile, seat) =>
      yakHave(pile, yak) > 0
        ? [
            `${seat === ME ? "내가" : subj(SEAT_NAMES[seat] as string)} ${say(quizFact.have(scene.captured, seat, yak))}`,
          ]
        : [],
    )
    .join(", ");
}

/** 그 약 카드가 낼 카드 자체인가(아니면 바닥에서 먹는 카드) */
export const yakIsPlayed = (move: Move, yak: YakId) =>
  YAK_CARDS[yak].includes(move.card);

/**
 * 그 수가 약 카드를 가져오는 꼴: 낼 카드 자체가 약 카드면 「가 카드는 홍단 카드라, 내서 짝과 함께 가져와」,
 * 바닥에 있으면 「가 카드를 내면 바닥의 홍단 카드를 가져와」
 */
function whereYak(scene: YakScene, move: Move, yak: YakId, name: string) {
  const label = YAK_NAMES[yak];
  if (yakIsPlayed(move, yak))
    return `${topic(name)} ${label} 카드라, 내서 짝과 함께 가져와`;
  if (!capturesOf(scene, move).some((id) => YAK_CARDS[yak].includes(id)))
    throw new Error("그 수가 약 카드를 가져오지 않는다");
  return `${obj(name)} 내면 바닥의 ${label} 카드를 가져와`;
}

/** 그 수로 먹을 바닥 카드 이름(「**3월 광**」) */
const takenText = (scene: YakScene, move: Move, say: Say) =>
  capturesOf(scene, move)
    .filter((id) => id !== move.card)
    .map((id) => say(quizFact.card(id)))
    .join("·");

/** 개념을 짚는 문장(판정이 그 수를 고른 까닭) */
function reasonLine(p: YakProblem, tags: string[], say: Say): string {
  const { scene } = p;
  const answer = p.options[0] as Move;
  const naive = p.options[1] as Move;
  const a = optionName(tags[0] as string);
  const n = optionName(tags[1] as string);
  switch (p.concept) {
    case "block": {
      const { yak, seat } = blockedBy(scene, answer);
      const name = YAK_NAMES[yak];
      const who = SEAT_NAMES[seat] as string;
      return `${who} 먹은 패에는 ${name} 카드가 ${say(quizFact.have(scene.captured, seat, yak))} 있고, 다른 사람은 ${name} 카드를 먹지 않았어요. ${whereYak(scene, answer, yak, a)} ${subj(who)} ${obj(name)} 이루지 못하게 막아요. ${subj(who)} ${obj(name)} 이루면 나는 ${obj(say(ruleFact.yakValue(yak)))} 내요. ${ro(n)} 먹을 수 있는${obj(takenText(scene, naive, say))} 지금 먹지 않으면 남이 먼저 가져갈 수도 있지만, 막는 쪽이 나아요.`;
    }
    case "dead": {
      const yak = deadTargetOf(scene, naive);
      const name = YAK_NAMES[yak];
      const bigger =
        sumPoints(capturesOf(scene, answer)) >
        sumPoints(capturesOf(scene, naive));
      return `${whereYak(scene, naive, yak, n)} 먹은 패에 넣어요. 하지만 ${name} 카드는 ${haveList(scene, yak, say)} 나눠 먹어 ${topic(name)} 이미 죽은 약이에요. 그래서 그 카드는 약으로는 쓸모가 없고, ${bigger ? `점수가 더 큰 카드를 먹는 ${a}` : a} 쪽이 나아요.`;
    }
  }
}

/** 굴려 본 결과 문장 */
function rolloutLine(
  p: YakProblem,
  index: number,
  tags: string[],
  say: Say,
): string {
  const name = (i: number) => optionName(tags[i] as string);
  const others = p.options
    .slice(1)
    .map((_, i) => `${name(i + 1)}보다 ${say(quizFact.gap(p, index, i + 1))}`)
    .join(", ");
  return `다음 차례부터 나와 지우·하준 모두 보통 실력으로 친다고 보고 판 끝까지 쳐 보면, ${obj(name(0))} 낼 때 내 평균 판 점수가 ${others} 높아요.`;
}

function problemQuiz(index: number, at: number): Quiz {
  const p = YAK_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  const order = screenOrder(p.options.length, at, problemKey(p));
  const shown = order.map((i) => p.options[i] as Move);
  const tags = p.options.map((_, i) => TAGS[order.indexOf(i)] as string);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: PROBLEM_QUESTION(shown.length),
    scene: problemPicture(p.scene, shown),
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
  YAK_STEP_PROBLEM.set(made, { index, problem: p, order });
  return made;
}

/* ───────────────────────── 단원 ───────────────────────── */

const deadPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "살아 있는 약, 죽은 약",
    body: [
      PLACES,
      EAT,
      kindsText(say),
      ...yaksText(say),
      SCORE,
      DEAD,
      FREE,
      TABLE,
    ],
  }));

const blockPage = () =>
  collect<Explain>((say) => ({
    kind: "explain",
    title: "막을까, 점수를 챙길까",
    body: [BLOCK, DEAD_USE, rolloutText(say), criterionText(say)],
  }));

/** 약 판정 퀴즈의 정답 화면 자리(공용 `answerSlots`, 씨앗 `QUIZ_SLOT_SEED`) */
export function statusSlots(): number[] {
  return answerSlots(
    QUIZ_SLOT_SEED,
    YAK_RECORD.quizzes.map(
      (q) => statusOptions(statusAnswerWith(q, true)).length,
    ),
  );
}

/**
 * 단원 설명·퀴즈·문제(처음 쓸 때 한 번 만든다). 정답 화면 자리는 공용 셈(`tutorial/answer-slots.ts`)으로 정한다:
 * 퀴즈는 여기서 `answerSlots`로, 문제는 장면 고르기가 `answerSlotsWhere`로 정해 기록에 남긴 자리로
 */
let made: (Explain | Quiz)[] | null = null;
export function yakBlockSteps(): readonly (Explain | Quiz)[] {
  const slots = statusSlots();
  made ??= [
    deadPage(),
    ...YAK_RECORD.quizzes.map((_, i) => statusQuiz(i, slots[i] as number)),
    blockPage(),
    ...YAK_RECORD.problems.map((p, i) => problemQuiz(i, p.at)),
  ];
  return made;
}

export { yakValue };
