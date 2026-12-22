/*
 * 고스톱 배우기 고급 판단 두 단원(docs/60-curriculum-gostop.md 4절 ⑦): G12 「흔들기·폭탄 할까」, G13 「고 할까 스톱할까」.
 * - 「흔들기·폭탄 할까」의 흔들기·폭탄을 할지는 설명만 둔다. 컴퓨터로 쳐 본 장면에서 흔들지 않거나 폭탄을 하지 않는 쪽이
 *   뚜렷하게 나은 곳이 없어(조사 기록 go-bench.json `shake`), 문제를 내면 정답이 늘 「한다」라 지름길로 풀린다. 더미만 뒤집는
 *   차례를 언제 쓸지는 조사 숫자로 설명하고(`flip`), 「폭탄 뒤 더미만 뒤집을까」 문제를 둔다. 장면과 정답은 bench 기록
 *   (flip-bench.json)에서 읽는다(장면 고르기 flip-select-suite.ts, 장면 꼴과 판정 flip-quiz.ts).
 * - 「고 할까 스톱할까」 문제의 장면과 정답은 bench 기록(go-bench.json `go`)에서 읽는다. 장면 고르기 도구(go-select-suite.ts)가
 *   컴퓨터끼리 둔 판에서 골랐고, 정답은 컴퓨터 비교(스톱 정산과 고를 부른 뒤 판 끝까지 쳐 본 평균)다.
 * - 물음은 「고를 부를까요, 스톱할까요?」만 묻는다. 무엇을 따질지(남은 차례·상대 점수·박)는 설명 쪽과 풀이에서만 말한다.
 * - 글 속 숫자는 근거 항목(`GoFact`)이 채운다. 시험(go-lessons.test.ts)이 엔진·장면·기록으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 */
import { type Bak, GUKJIN } from "@game/gostop-engine";
import { cardOf } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { copula, obj, ro, subj, topic } from "@/lib/josa";

import FLIP_BENCH from "./flip-bench.json" with { type: "json" };
import {
  ME as FLIP_ME,
  OPP as FLIP_OPP,
  type FlipConcept,
  type FlipMove,
  type FlipScene,
  floorMatches,
  isFlip,
  moveLabel,
  tagOf,
} from "./flip-quiz";
import BENCH from "./go-bench.json" with { type: "json" };
import {
  flipQuizFact,
  type GoFact,
  type GoTally,
  goQuizFact,
  goRuleFact,
  type RecordedGo,
  type SurveyCount,
  type SurveyParams,
  type Tally,
  toldGo,
} from "./go-facts";
import {
  GO_LABEL,
  GO_MOVES,
  GO_OPTIONS,
  type GoConcept,
  type GoMove,
  type GoScene,
  ME,
  OPP,
  stopBaks,
} from "./go-quiz";
import {
  EAT,
  FLOW_WORDS,
  kindsTextOf,
  PLACES,
  PPEOK_WORD,
  scoreTextOf,
} from "./rule-texts";
import { MIN_GAP, problemKey, SE_TIMES, screenOrder } from "./strategy-quiz";

/* ───────────────────────── 기록 ───────────────────────── */

/** bench 기록 한 문제 */
export interface GoProblem extends RecordedGo {
  game: number;
  concept: GoConcept;
  scene: GoScene;
  comparison: {
    worlds: number;
    seed: number;
    stats: {
      move: GoMove;
      mean: number;
      se: number;
      win: number;
      bak: number;
    }[];
    best: number;
    gaps: { diff: number; se: number }[];
  };
}

export interface GoRecord {
  source: string;
  go: {
    games: number;
    seedStart: number;
    worlds: number;
    perConcept: Record<GoConcept, number>;
    gamesUsed: number;
    scenes: number;
    problems: GoProblem[];
  };
  /** 판정 규칙과 굴려 보기가 맞은 수(go-select-suite.ts `goAgreement`) */
  agreement: {
    byRule: Record<"noHand" | "near" | "bak" | "go", GoTally>;
    byOpp: Record<string, GoTally>;
    byHand: Record<"1" | "2" | "3+", GoTally>;
  };
  shake: SurveyParams & { shake: Tally; bomb: Tally };
  /** 같은 흔들기·폭탄 조사를 상대가 드러난 달을 노리는 고수로 두고 다시 잰 것(`surveyShake(…, true)`) */
  shakeAware: { shake: Tally; bomb: Tally };
  flip: SurveyParams & { canTake: Tally; noTake: Tally };
}

export const GO_RECORD = BENCH as unknown as GoRecord;

const all = (t: Tally) => t.first + t.second + t.unclear;

/** 조사 기록에서 센 수 */
export function surveyCount(what: SurveyCount): number {
  const { shake, bomb } = GO_RECORD.shake;
  const { canTake, noTake } = GO_RECORD.flip;
  switch (what) {
    case "shakeAll":
      return all(shake);
    case "shakeYes":
      return shake.first;
    case "shakeNo":
      return shake.second;
    case "awareYes":
      return GO_RECORD.shakeAware.shake.first;
    case "awareNo":
      return GO_RECORD.shakeAware.shake.second;
    case "bombAll":
      return all(bomb);
    case "bombYes":
      return bomb.first;
    case "bombNo":
      return bomb.second;
    case "canTakeAll":
      return all(canTake);
    case "canTakeFlip":
      return canTake.first;
    case "canTakeCard":
      return canTake.second;
    case "noTakeAll":
      return all(noTake);
    case "noTakeFlip":
      return noTake.first;
    case "noTakeCard":
      return noTake.second;
  }
}

/* ───────────────────────── 단원 꼴 ───────────────────────── */

export interface GoLesson {
  id: string;
  title: string;
  summary: string;
  steps: (Explain | Quiz)[];
}

type Say = (fact: GoFact) => string;

/** 단계마다 그 글에 넣은 근거 항목(시험이 다시 센다) */
export const GO_STEP_FACTS = new Map<Explain | Quiz, GoFact[]>();

/** 퀴즈 단계의 문제(기록 번호) */
export const GO_STEP_QUIZ = new Map<
  Quiz,
  { index: number; problem: GoProblem }
>();

function collect<T extends Explain | Quiz>(make: (say: Say) => T): T {
  const facts: GoFact[] = [];
  const made = make((fact) => {
    facts.push(fact);
    return toldGo(fact);
  });
  GO_STEP_FACTS.set(made, facts);
  return made;
}

const survey = (say: Say, what: SurveyCount) =>
  say(goRuleFact.survey(what, surveyCount(what)));

/* ───────────────────────── 규칙 글 ───────────────────────── */

const kindsText = (say: Say) =>
  kindsTextOf(
    say(goRuleFact.month(cardOf(GUKJIN).month)),
    say(goRuleFact.ssangpi()),
  );
const scoreText = (say: Say) => scoreTextOf(say(goRuleFact.threshold()));
const MONTHS_TEXT =
  "화투 카드는 열두 달로 나뉘고, 달마다 그림이 같은 카드가 넉 장씩 있어요. 같은 달 카드끼리 짝이 맞아요.";
const COMPUTERS =
  "이 사이트 컴퓨터는 실력에 따라 「입문」·「중수」·「고수」 세 단계예요. 「중수」는 보통 실력, 「고수」는 가장 센 단계예요.";
const bakText = (say: Say) =>
  `**박**은 진 사람이 낼 점수가 두 배가 되는 경우예요. 박을 당하는 것을 박을 쓴다고 해요. 이긴 사람이 피 점수(피 ${say(goRuleFact.piScoreAt())}부터)를 냈는데 진 사람 피가 ${say(goRuleFact.pibakUnder())}보다 적으면 **피박**, 이긴 사람이 광 점수(광 ${say(goRuleFact.gwangScoreAt())}부터)를 냈는데 진 사람 광이 없으면 **광박**, 이긴 사람 열끗이 ${say(goRuleFact.meongbak())} 이상이면 **멍박**이에요. 박 하나마다 낼 점수가 ${subj(say(goRuleFact.bakDouble()))} 돼요.`;
const goText = (say: Say) =>
  `고를 부르면 고 한 번마다 점수에 ${subj(say(goRuleFact.goBonus()))} 더해져요. 고를 ${say(goRuleFact.goDoubleAt())} 부르면 점수가 ${subj(say(goRuleFact.goDoubleTimes()))} 되고, 그 뒤로는 고를 부를 때마다 다시 ${subj(say(goRuleFact.goDoubleTimes()))} 돼요. 고를 부른 뒤에는 점수가 그때보다 올라야 다시 고·스톱을 골라요. 모두의 손패가 다 떨어질 때까지 아무도 스톱하지 못하면 그 판은 **나가리**라 아무도 이기지 않아요. 고를 부른 뒤 점수를 더 내지 못한 채 손패가 떨어져도 나가리예요. 고를 부르고 상대가 먼저 점수를 내 이기면 나는 **고박**을 써서 낼 점수가 ${copula(say(goRuleFact.bakDouble()))}.`;

const rulesPage = (
  title: string,
  kinds: boolean,
  extra: (say: Say) => string[],
) =>
  collect<Explain>((say) => ({
    kind: "explain",
    title,
    body: [
      PLACES,
      MONTHS_TEXT,
      EAT,
      ...(kinds ? [kindsText(say)] : []),
      scoreText(say),
      ...extra(say),
      COMPUTERS,
    ],
  }));

/* ───────────────────────── 흔들기·폭탄 할까 ───────────────────────── */

const shakeRuleText = (say: Say) =>
  `**흔들기**: 같은 달 카드 ${obj(say(goRuleFact.shakeNeed()))} 손패에 들고 바닥에 그 달 카드가 없을 때, 그 달 카드를 내면서 흔들지 고를 수 있어요. 낸 카드는 바닥에 놓이고, 손에 남은 그 달 카드 ${subj(say(goRuleFact.shakeShown()))} 상대에게 보여요. 흔든 뒤 내가 이기면 받을 점수가 ${copula(say(goRuleFact.shakeTimes()))}. 상대가 흔들고 이기면 내가 낼 점수가 그만큼 커져요.`;
const bombRuleText = (say: Say) =>
  `**폭탄**: 같은 달 카드 ${obj(say(goRuleFact.shakeNeed()))} 손패에 들고 바닥에 그 달 카드가 하나 있을 때, 손패의 그 달 카드를 한꺼번에 내서 그 달 ${obj(say(goRuleFact.bombTake()))} 모두 먹을 수 있어요. 상대에게서 피 ${obj(say(goRuleFact.bombSteal()))} 받고, 흔들기처럼 내가 이기면 받을 점수가 ${copula(say(goRuleFact.shakeTimes()))}. 손패를 한꺼번에 여러 장 써서 남은 차례가 손패보다 많아지므로, 카드를 내지 않고 더미만 뒤집는 차례가 ${say(goRuleFact.bombFlips())} 생겨요. 그 차례를 언제 쓸지는 내가 골라요.`;
const shakeCostText =
  "흔들기·폭탄으로 커지는 점수는 이긴 사람 점수에만 붙어요. 흔들거나 폭탄을 하고 져도 내가 더 내는 점수는 없어요. 손해라면 흔들 때 남은 카드가 보여 상대가 그 달을 알게 되는 것뿐이에요.";
const shakeSurveyText = (say: Say) =>
  `컴퓨터로 정말 그런지 쳐 봤어요. 컴퓨터 「중수」 둘이 둔 맞고에서 내 차례에 흔들 수 있던 때를 모으니 ${copula(survey(say, "shakeAll"))}. 한 차례에 흔들 수 있는 달이 둘이면 두 번으로 셌어요. 그때마다 그 달 카드 하나를 흔들고 낼 때와 흔들지 않고 낼 때, 판이 끝났을 때 내 점수(받은 점수는 더하고 낸 점수는 뺌)의 평균을 견줬어요. 흔드는 쪽이 뚜렷하게 나은 때는 ${survey(say, "shakeYes")}, 흔들지 않는 쪽이 뚜렷하게 나은 때는 ${copula(survey(say, "shakeNo"))}. 나머지는 차이가 크지 않았어요. 폭탄을 할 수 있던 때 ${survey(say, "bombAll")}에서도(같은 셈으로 달마다 셌어요) 폭탄이 뚜렷하게 나은 때가 ${survey(say, "bombYes")}, 폭탄 대신 그 달 카드를 한 장만 내는 쪽이 나은 때가 ${copula(survey(say, "bombNo"))}. 다만 「중수」는 내가 흔들어 보인 카드를 따로 쓰지 않아요. 같은 때들을, 상대만 내가 보인 달을 노리는 컴퓨터로 바꿔 다시 쳐 봤더니, 흔들지 않는 쪽이 뚜렷하게 나은 때는 ${survey(say, "awareNo")} 그대로였고 흔드는 쪽이 뚜렷하게 나은 때는 ${copula(survey(say, "awareYes"))}. 그래서 상대가 이 정도로 칠 때는 흔들기·폭탄을 할 수 있으면 하는 편이 나아요. 보인 카드를 더 잘 쓰는 사람과 칠 때는 손해가 더 클 수 있어요.`;
const flipSurveyText = (say: Say) =>
  `폭탄을 한 뒤 더미만 뒤집는 차례가 남은 내 차례도 같은 방법으로 쳐 봤어요. 이 조사는 흔들기·폭탄 조사보다 더 많은 판을 쳐서 셌고, 폭탄을 하고 나면 그런 내 차례가 여러 번 올 수 있어 폭탄 조사보다 수가 많아요. 여기서는 내 차례를 하나씩 셌어요. 손패에 바닥 카드와 짝이 맞는 카드가 있던 차례 ${survey(say, "canTakeAll")}에서는 더미만 뒤집는 쪽이 뚜렷하게 나은 차례가 ${survey(say, "canTakeFlip")}, 카드를 내는 쪽이 나은 차례가 ${copula(survey(say, "canTakeCard"))}. 짝이 맞는 카드가 없던 차례 ${survey(say, "noTakeAll")}에서는 더미만 뒤집는 쪽이 나은 차례가 ${survey(say, "noTakeFlip")}, 카드를 내는 쪽이 나은 차례가 ${copula(survey(say, "noTakeCard"))}. 나머지는 차이가 크지 않았어요. 차이가 뚜렷한 차례만 보면, 짝이 맞는 카드가 있으면 카드를 내는 쪽이, 없으면 더미만 뒤집는 쪽이 나은 때가 많았어요. 짝이 없는 카드를 내면 바닥에 놓여 상대가 먹어 갈 수 있어서일 수 있어요.`;
const surveyHowText = (say: Say) =>
  `쳐 본 방법: 내 자리에서 못 본 카드를 상대 손패와 더미에 고르게 섞어 채운 판을 ${say(goRuleFact.worlds(GO_RECORD.shake.worlds))} 만들고, 견줄 두 가지(흔들기와 안 흔들기처럼)를 저마다 해 본 뒤 나와 상대가 모두 「중수」처럼 판 끝까지 쳐요. 섞는 방법을 바꿔 다시 쳐 보면 두 평균의 차이도 조금 오르내리는데, 그 오르내림의 흔한 크기를 **들쭉날쭉한 폭**이라고 할게요. 평균 차이가 ${say(goRuleFact.minGap(MIN_GAP))} 넘고 들쭉날쭉한 폭의 ${say(goRuleFact.seTimes(SE_TIMES))} 넘을 때만 뚜렷하게 낫다고 봤어요. 한 장만 내기·카드 내기처럼 고를 카드가 여럿이면, 섞어 채운 판의 절반으로 가장 나은 카드를 고르고 나머지 절반으로 견줬어요. 같은 판들로 고르고 견주면 우연히 잘 나온 카드가 뽑혀 그 쪽이 실제보다 좋아 보이기 때문이에요.`;

/* ───────────────────────── 폭탄 뒤 더미만 뒤집을까 ───────────────────────── */

/** bench 기록 한 문제(보기 0번이 정답, 1번이 개념을 모르는 판정의 수, 2번은 남은 수) */
export interface FlipProblem {
  game: number;
  turn: number;
  concept: FlipConcept;
  scene: FlipScene;
  options: FlipMove[];
  /** 정답(0번 보기)을 둘 화면 자리(장면 고르기가 공용 셈으로 정했다) */
  at: number;
  comparison: {
    worlds: number;
    seed: number;
    stats: {
      move: FlipMove;
      mean: number;
      se: number;
      win: number;
      bak: number;
    }[];
    best: number;
    gaps: { diff: number; se: number }[];
  };
}

export interface FlipRecord {
  source: string;
  games: number;
  seedStart: number;
  worlds: number;
  /** 고르려던 문제 수 */
  target: number;
  problems: FlipProblem[];
}

export const FLIP_RECORD = FLIP_BENCH as unknown as FlipRecord;

/** 퀴즈 단계의 문제: 기록 번호와 보기 차례(화면 보기 k번 = 기록 보기 `order[k]`) */
export const FLIP_STEP_QUIZ = new Map<
  Quiz,
  { index: number; problem: FlipProblem; order: number[] }
>();

/** 손패 카드에 가·나를 단 그림(내 손패, 바닥, 두 사람 먹은 패) */
export function flipPicture(scene: FlipScene): HwatuPicture {
  const rows: PictureRow[] = [
    {
      label: ROW_NAMES.hand,
      cards: scene.hand.map((id) => ({
        id,
        tag: tagOf(scene, id),
      })),
    },
    { label: ROW_NAMES.floor, cards: scene.floor.map((id) => ({ id })) },
    {
      label: ROW_NAMES.mine,
      cards: scene.captured[FLIP_ME].map((id) => ({ id })),
    },
    {
      label: ROW_NAMES.theirs,
      cards: scene.captured[FLIP_OPP].map((id) => ({ id })),
    },
  ];
  return { caption: CAPTION, rows };
}

/** 먹은 패에 국진이 있는 장면 */
const flipHasGukjin = (scene: FlipScene) =>
  scene.captured.some((c) => c.includes(GUKJIN));

/** 물음: 판 흐름(폭탄을 한 달, 남은 뒤집기 차례, 상대 손패)을 밝히고 무엇을 할지만 묻는다(짝을 볼지는 말하지 않는다) */
export const flipQuestion = (scene: FlipScene, say: Say) =>
  [
    `맞고에서 나는 앞서 ${say(goRuleFact.month(scene.bombMonth))} 카드로 폭탄을 했고, 더미만 뒤집는 차례가 ${say(flipQuizFact.flipsLeft(scene))} 남았어요.`,
    `내 차례를 시작할 때 내 자리에서 보이는 카드예요. 상대 손패는 ${copula(say(flipQuizFact.oppHand(scene)))}.`,
    "아직 아무도 고를 부르지 않았고, 이 폭탄 말고 흔들기·폭탄·뻑은 없었어요.",
    ...(flipHasGukjin(scene)
      ? ["먹은 패의 국진은 기본 설정 「국진은 유리하게」로 세요."]
      : []),
    "더미만 뒤집을까요, 손패의 가·나 카드 가운데 하나를 낼까요?",
  ].join(" ");

/** 보기 이름(「가 카드」, 「더미만 뒤집기」) */
const flipName = (scene: FlipScene, m: FlipMove) =>
  isFlip(m) ? "더미만 뒤집기" : `${tagOf(scene, m.card)} 카드`;
/** 「더미만 뒤집을 때」, 「가 카드를 낼 때」 */
const flipWhen = (scene: FlipScene, m: FlipMove) =>
  isFlip(m) ? "더미만 뒤집을 때" : `${obj(flipName(scene, m))} 낼 때`;

/** 보기마다 생기는 일 */
function flipMoveLine(scene: FlipScene, m: FlipMove, say: Say): string {
  if (isFlip(m))
    return "더미만 뒤집으면 손패를 내지 않고 더미 맨 위 카드만 뒤집어요.";
  const card = `${flipName(scene, m)}(${say(flipQuizFact.card(m.card))})`;
  const got = floorMatches(scene, m.card);
  if (got.length === 0)
    return `${topic(card)} 바닥에 같은 달 카드가 없어 내면 바닥에 놓여요.`;
  return `${obj(card)} 내면 바닥의 ${obj(got.map((id) => say(flipQuizFact.card(id))).join("·"))} 먹어요.`;
}

/** 개념을 짚는 문장(짝이 맞는 카드가 있는지와, 틀린 생각 둘이 놓치는 것) */
function flipReason(p: FlipProblem): string {
  const { scene } = p;
  const answer = p.options[0] as FlipMove;
  if (isFlip(answer))
    return "손패의 가·나 카드 모두 바닥에 짝이 없어, 지금 어느 카드를 내도 바닥에 놓여 상대가 먹어 갈 수 있어요. 손패는 언젠가 모두 내야 하지만, 더미만 뒤집어 내는 때를 미루면 그사이 뒤집은 카드나 상대가 내려놓은 카드로 바닥에 같은 달 카드가 생겨 짝을 맞춰 낼 수도 있어요. 조사에서도 차이가 뚜렷한 차례만 보면 이럴 때는 더미만 뒤집는 쪽이 나은 때가 많았어요. 뒤집기 차례를 아껴 두고 짝 없는 카드부터 내면 이 기회를 놓쳐요.";
  const junk = p.options.find((m) => !isFlip(m) && m !== answer) as FlipMove;
  const a = flipName(scene, answer);
  const j = flipName(scene, junk);
  return `${topic(a)} 바닥과 짝이 맞아 이번 차례에 먹을 수 있어요. 조사에서도 차이가 뚜렷한 차례만 보면 짝이 맞는 카드가 있을 때는 그 카드로 먹는 쪽이 나은 때가 많았어요. 더미만 뒤집으면 ${ro(a)} 먹지 않고 넘어가, 그사이 상대가 그 바닥 카드를 먼저 먹어 갈 수 있어요. 짝 없는 ${obj(j)} 먼저 내면 그 카드가 바닥에 놓여 상대가 먹어 갈 수 있어요.`;
}

/** 굴려 본 결과 문장(정답과 다른 두 보기의 평균 차이) */
function flipRollout(p: FlipProblem, index: number, say: Say): string {
  const { scene } = p;
  const others = p.options
    .slice(1)
    .map(
      (m, i) =>
        `${flipWhen(scene, m)}보다 ${say(flipQuizFact.gap(p, index, i + 1))}`,
    )
    .join(", ");
  return `나와 상대가 모두 보통 실력으로 판 끝까지 친다고 보고 쳐 보면, ${flipWhen(scene, p.options[0] as FlipMove)} 내 평균 점수가 ${others} 높아요.`;
}

function flipQuiz(index: number): Quiz {
  const p = FLIP_RECORD.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  // 화면 보기 차례: 정답을 `at` 자리에, 나머지는 문제 열쇠로 섞는다(기본 전략 문제와 같은 셈)
  const order = screenOrder(p.options.length, p.at, problemKey(p));
  const shown = order.map((i) => p.options[i] as FlipMove);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: flipQuestion(p.scene, say),
    scene: flipPicture(p.scene),
    options: shown.map((m) => moveLabel(p.scene, m)),
    answer: p.at,
    explain: [
      ...shown.map((m) => flipMoveLine(p.scene, m, say)),
      flipReason(p),
      flipRollout(p, index, say),
    ].join(" "),
    placed: "문제",
  }));
  FLIP_STEP_QUIZ.set(made, { index, problem: p, order });
  return made;
}

const flipCriterionText = (say: Say) =>
  `이 단원 문제는 폭탄을 한 뒤 더미만 뒤집는 차례가 남고 손패가 ${say(flipQuizFact.hand())} 남았을 때, 더미만 뒤집을지 손패 카드를 낼지 물어요. 그림에서 손패 카드에는 왼쪽부터 「가」·「나」를 달아 「가 카드 내기」처럼 부르고, 판 흐름(폭탄을 한 달, 남은 뒤집기 차례, 상대 손패 장수)은 물음에 적어요. 정답은 내 자리에서 못 본 카드를 상대 손패와 더미에 고르게 섞어 채운 판을 ${say(goRuleFact.worlds(FLIP_RECORD.worlds))} 만들고(위 조사의 ${say(goRuleFact.worlds(GO_RECORD.flip.worlds))}보다 많아요), 세 가지를 저마다 해 본 뒤 나와 상대가 모두 「중수」처럼 판 끝까지 쳐서 정했어요. 정답의 평균이 다른 두 가지보다 ${say(goRuleFact.minGap(MIN_GAP))} 넘게 높고 그 차이가 들쭉날쭉한 폭의 ${say(goRuleFact.seTimes(SE_TIMES))} 넘게 큰 장면, 컴퓨터 「고수」도 같은 것을 고르는 장면만 골랐어요. 그래서 정답은 상대가 보통 실력으로 칠 때의 답이에요. 상대가 더 잘 치면 답이 달라질 수 있어요.`;

function shakeLesson(): GoLesson {
  return {
    id: "judge-shake",
    title: "흔들기·폭탄 할까",
    summary: "흔들기·폭탄의 득실과 더미만 뒤집는 차례를 쓸 때를 안다",
    steps: [
      rulesPage("판을 보는 법", true, () => [PPEOK_WORD]),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "흔들기와 폭탄",
        body: [shakeRuleText(say), bombRuleText(say), shakeCostText],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "할까 말까",
        body: [shakeSurveyText(say), surveyHowText(say)],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "더미만 뒤집는 차례",
        body: [flipSurveyText(say), flipCriterionText(say)],
      })),
      ...FLIP_RECORD.problems.map((_, i) => flipQuiz(i)),
    ],
  };
}

/* ───────────────────────── 고 할까 스톱할까 ───────────────────────── */

const turnsText = (say: Say) =>
  `**남은 차례**: 고를 부르면 점수를 더 내야 다시 스톱할 수 있어요. 내 손패가 한 장도 없으면 나는 더 낼 기회가 없고, 상대만 남은 손패로 계속 쳐요. 그러면 상대가 점수를 내면 나는 고박을 쓰고, 아무도 못 내면 나가리라 고는 손해만 남겨요. 손패가 한 장이라도 남았으면 손패 장수만큼 더 낼 기회가 있어요. 컴퓨터 「중수」처럼 손패가 ${say(goRuleFact.cautiousHand())}보다 적다고 늘 스톱하면, 상대 점수가 기준 점수에서 멀어 고가 더 나은 판을 놓칠 수 있어요.`;
const threatText = (say: Say) =>
  `**상대 점수**: 상대 점수가 기준 점수까지 ${say(goRuleFact.near())} 이하만 남았으면, 고를 부른 뒤 상대가 먼저 점수를 내기 쉬워요. 그러면 나는 이기지 못할 뿐 아니라 고박까지 써요. 이럴 때는 스톱이 나은 때가 많아요. 상대 점수를 보지 않고 고를 부르면 이런 판에서 크게 잃을 수 있어요.`;
const RULE_LIMIT =
  "두 가지는 늘 맞는 규칙이 아니라 어림이에요. 컴퓨터로 쳐 본 많은 장면에서 손패가 없을 때는 늘 스톱이 나았어요. 손패가 남고 상대가 멀 때는 고가 나은 장면이 많았지만, 손패가 하나만 남았을 때는 고와 스톱이 거의 반반이었어요. 상대가 가까울 때는 스톱이 나은 장면이 고가 나은 장면보다 훨씬 많았지만, 고가 나은 장면도 있었어요. 지금 스톱하면 상대가 박을 쓰는 판도 받을 점수가 이미 두 배라 스톱하고 싶어지지만, 쳐 보면 고가 나은 장면이 더 많았어요. 손패가 남아 더 먹을 기회가 크기 때문이에요.";
const rolloutText = (say: Say) =>
  `이 단원 문제의 정답은 컴퓨터로 판 끝까지 쳐 보고 정했어요. 스톱하면 정산이 바로 정해져요. 고는 내 자리에서 못 본 카드를 상대 손패와 더미에 고르게 섞어 채운 판을 ${say(goRuleFact.worlds(GO_RECORD.go.worlds))} 만들고, 고를 부른 뒤 나와 상대가 모두 컴퓨터 「중수」처럼 판 끝까지 쳐서 내 점수의 평균을 내요. 받은 점수는 더하고 낸 점수는 빼서, 평균 앞에 「-」가 붙으면 낸 점수가 더 많다는 뜻이에요. 둘 가운데 더 높은 쪽이 정답이에요. 그래서 정답은 상대가 보통 실력으로 친다고 볼 때의 답이에요.`;
const criterionText = (say: Say) =>
  `섞는 방법을 바꿔 다시 쳐 보면 평균도 조금 오르내리는데, 그 오르내림의 흔한 크기를 **들쭉날쭉한 폭**이라고 할게요. 두 쪽의 평균 차이가 ${say(goRuleFact.minGap(MIN_GAP))} 넘고, 그 차이가 들쭉날쭉한 폭의 ${say(goRuleFact.seTimes(SE_TIMES))} 넘게 큰 장면만 문제로 냈어요. 컴퓨터 「고수」도 같은 답을 고르는 장면만 골랐어요.`;

/** 먹은 패에 국진이 있는 장면 */
const hasGukjin = (scene: GoScene) =>
  scene.captured.some((c) => c.includes(GUKJIN));

export const CAPTION = "맞고";
export const ROW_NAMES = {
  hand: "내 손패",
  floor: "바닥",
  mine: "내 먹은 패",
  theirs: "상대 먹은 패",
} as const;

/** 내 자리에서 보이는 카드(손패가 없으면 그 줄은 빈 줄로 둔다) */
export function goPicture(scene: GoScene): HwatuPicture {
  const rows: PictureRow[] = [
    { label: ROW_NAMES.hand, cards: scene.hand.map((id) => ({ id })) },
    { label: ROW_NAMES.floor, cards: scene.floor.map((id) => ({ id })) },
    { label: ROW_NAMES.mine, cards: scene.captured[ME].map((id) => ({ id })) },
    {
      label: ROW_NAMES.theirs,
      cards: scene.captured[OPP].map((id) => ({ id })),
    },
  ];
  return { caption: CAPTION, rows };
}

/** 물음: 판 흐름과 보이는 장수를 밝히고 고·스톱만 묻는다(무엇을 따질지는 말하지 않는다) */
export const goQuestion = (scene: GoScene, say: Say) =>
  [
    `맞고에서 방금 낸 카드로 내 점수가 기준에 닿아 고·스톱을 골라야 해요. 내 자리에서 보이는 카드예요. 상대 손패는 ${copula(say(goQuizFact.oppHand(scene)))}.`,
    scene.goCount > 0
      ? `나는 이 판에서 고를 ${say(goQuizFact.goCount(scene))} 불렀고, 상대는 고를 부르지 않았어요.`
      : "아직 아무도 고를 부르지 않았어요.",
    "흔들기·폭탄·뻑은 없었어요.",
    ...(hasGukjin(scene)
      ? ["먹은 패의 국진은 기본 설정 「국진은 유리하게」로 세요."]
      : []),
    "고를 부를까요, 스톱할까요?",
  ].join(" ");

const BAK_NAMES: Record<Exclude<Bak, "go">, string> = {
  pi: "피박",
  gwang: "광박",
  meong: "멍박",
};

/** 지금 스톱하면 생기는 일 */
function stopLine(scene: GoScene, say: Say): string {
  const baks = stopBaks(scene).filter(
    (b): b is Exclude<Bak, "go"> => b !== "go",
  );
  const head = `내 점수는 ${copula(say(goQuizFact.score(scene, ME)))}.`;
  const pay =
    baks.length > 0
      ? `지금 스톱하면 상대가 ${obj(baks.map((b) => BAK_NAMES[b]).join("·"))} 써서, 고 덤·박을 모두 센 정산으로 나는 ${obj(say(goQuizFact.stop(scene)))} 받아요.`
      : `지금 스톱하면 고 덤까지 센 정산으로 나는 ${obj(say(goQuizFact.stop(scene)))} 받아요.`;
  return `${head} ${pay}`;
}

/** 개념을 짚는 문장(판정이 그 답을 고른 까닭과, 그 개념을 모르면 고르게 되는 쪽) */
function reasonLine(p: GoProblem, say: Say): string {
  const { scene } = p;
  switch (p.concept) {
    case "turns":
      return `내 손패가 ${say(goQuizFact.hand(scene))} 남아 고를 부른 뒤에도 그 장수만큼 더 낼 수 있어요. 상대는 ${ro(say(goQuizFact.score(scene, OPP)))} 기준 점수까지 ${say(goQuizFact.left(scene))} 남아 아직 멀어요. 손패가 ${say(goRuleFact.cautiousHand())}보다 적다고 스톱하면 이 판을 더 키울 기회를 놓쳐요.`;
    case "threat":
      return `상대는 ${ro(say(goQuizFact.score(scene, OPP)))} 기준 점수까지 ${say(goQuizFact.left(scene))}만 남았어요. 고를 부른 뒤 상대가 먼저 점수를 내면 나는 고박을 써요. 상대 점수를 보지 않고 고를 부르면 이 위험을 놓쳐요.`;
  }
}

/** 굴려 본 결과 문장 */
function rolloutLine(p: GoProblem, index: number, say: Say): string {
  const other: GoMove = p.answer === "go" ? "stop" : "go";
  return `나와 상대가 모두 보통 실력으로 판 끝까지 친다고 보고 쳐 보면, 고를 부를 때 내 평균 점수는 ${say(goQuizFact.mean(p, index, "go"))}, 스톱하면 ${copula(say(goQuizFact.mean(p, index, "stop")))}. ${topic(GO_LABEL[p.answer])} ${GO_LABEL[other]}보다 ${say(goQuizFact.gap(p, index))} 높아요.`;
}

function goQuiz(index: number): Quiz {
  const p = GO_RECORD.go.problems[index];
  if (!p) throw new Error(`기록에 문제가 없다: ${index}`);
  const made = collect<Quiz>((say) => ({
    kind: "quiz",
    question: goQuestion(p.scene, say),
    scene: goPicture(p.scene),
    options: [...GO_OPTIONS],
    answer: GO_MOVES.indexOf(p.answer),
    explain: [
      stopLine(p.scene, say),
      reasonLine(p, say),
      rolloutLine(p, index, say),
    ].join(" "),
  }));
  GO_STEP_QUIZ.set(made, { index, problem: p });
  return made;
}

function goLesson(): GoLesson {
  return {
    id: "judge-go",
    title: "고 할까 스톱할까",
    summary: "남은 차례와 상대 점수를 따져 고와 스톱을 고른다",
    steps: [
      rulesPage("판을 보는 법", true, (say) => [
        bakText(say),
        goText(say),
        FLOW_WORDS,
      ]),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "따질 것 둘",
        body: [turnsText(say), threatText(say), RULE_LIMIT],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "정답을 정한 방법",
        body: [rolloutText(say), criterionText(say)],
      })),
      ...GO_RECORD.go.problems.map((_, i) => goQuiz(i)),
    ],
  };
}

/** 두 단원(처음 쓸 때 한 번 만든다) */
let made: GoLesson[] | null = null;
export function goLessons(): readonly GoLesson[] {
  made ??= [shakeLesson(), goLesson()];
  return made;
}
