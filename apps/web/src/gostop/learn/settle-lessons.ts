/*
 * 고스톱 배우기 「정산」 세 단원(docs/60-curriculum-gostop.md 4절 ③, G5): 고·흔들기·나가리 · 박 · 셋이서.
 * 판 끝 장면(사람마다 먹은 패 그림과 고·흔들기·나가리 글)을 보고 진 사람이 낼 점수를 고르는 문제 묶음이다.
 * - 정답은 settle-quiz.ts의 판정(`settleAnswer`)이 정한다. 모든 개념을 아는 셈은 엔진 정산과 같다.
 * - 이긴 사람의 먹은 패 점수는 점수 세기 단원의 일이라 물음에 알려 준다(근거 항목이 엔진으로 채운다).
 * - 글 속 숫자는 근거 항목(`SettleFact`)이 채운다. 시험(settle-lessons.test.ts)이 엔진으로 다시 센다.
 * - 단원은 아무 차례로 시작할 수 있게, 문제가 기대는 규칙을 모두 그 단원 설명 쪽에 둔다.
 */
import { cardOf } from "@game/hwatu";

import type {
  Explain,
  HwatuPicture,
  PictureRow,
  Quiz,
} from "@/hwatu/learn/card-lessons";
import { pairGostopPlainPi } from "@/hwatu/learn/realism";
import { copula, obj, ro, subj, topic } from "@/lib/josa";

import { KIND_NAME, KINDS } from "./score-quiz";
import {
  BAK_NAME,
  bombsOf,
  chongtongDeal,
  DEFAULT_GUKJIN_LABEL,
  engineSettlement,
  goCountOf,
  hasGukjin,
  losersOf,
  quizFact,
  ruleFact,
  type SettleAsk,
  type SettleConcept,
  type SettleFact,
  type SettleQuiz,
  type SettleScene,
  seatName,
  seatOwner,
  settleAnswer,
  shakesOf,
  toldSettle,
  WINNER,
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

/** 그림 위에 적는 설정: 인원, 국진이 있으면 국진 설정 */
export const PLAYERS_LABEL = { 2: "맞고", 3: "셋이서" } as const;
export function sceneCaption(scene: SettleScene): string {
  return [
    PLAYERS_LABEL[scene.players],
    ...(hasGukjin(scene) ? [DEFAULT_GUKJIN_LABEL] : []),
  ].join(" · ");
}

/**
 * 판 끝 그림: 이긴 나는 먹은 패가 있는 종류만, 진 사람은 네 종류 모두(없으면 빈 줄 「없음」) 줄로 나눈다.
 * 총통은 처음 받은 내 손패를 보인다
 */
export function settlePicture(scene: SettleScene): HwatuPicture {
  const caption = sceneCaption(scene);
  if (scene.chongtong !== undefined) {
    const hand = chongtongDeal(scene).hands[WINNER] ?? [];
    return {
      caption,
      rows: [{ label: "내 손패", cards: hand.map((id) => ({ id })) }],
    };
  }
  const rows: PictureRow[] = [];
  for (let seat = 0; seat < scene.players; seat++) {
    const cards = scene.captured[seat] ?? [];
    for (const kind of KINDS) {
      const ids = cards.filter((id) => cardOf(id).kind === kind);
      if (seat === WINNER && ids.length === 0) continue;
      rows.push({
        label: `${seatOwner(scene, seat)} ${KIND_NAME[kind]}`,
        cards: ids.map((id) => ({ id })),
      });
    }
  }
  return { caption, rows };
}

/* ───────────────────────── 규칙 글 ───────────────────────── */

const SETTLE_NAME =
  "판이 끝나면 진 사람이 이긴 사람에게 점수를 치러요. 이것을 「점수를 낸다」고 하고, 낼 점수를 셈하는 것을 **정산**이라고 해요.";
const GO_STOP_NAME =
  "점수가 정해진 만큼 모이면 판을 이어 가는 **고**와 지금 점수로 끝내고 이기는 **스톱** 가운데 하나를 골라요. 고를 고르는 것을 「고를 부른다」고 하고, 부른 횟수를 붙여 「몇 고」라고 불러요. 고를 부른 뒤 다른 사람이 먼저 스톱하면 고를 부른 사람은 져요.";
const EATEN_NAME =
  "게임에서 가져온 카드를 **먹은 패**라고 해요. 먹은 패는 **광**·**열끗**·**띠**·**피**로 나뉘어요. 고도리·홍단·청단·초단처럼 정해진 카드 묶음을 다 모으면 따로 받는 점수도 있어요. 문제는 이긴 사람의 먹은 패 점수를 종류와 묶음마다 알려 주고, 그림은 사람마다 먹은 패를 종류별 줄로 보여 줘요.";
const MATGO_NAME = "둘이 하는 고스톱을 **맞고**라고 해요.";
const FORMULA =
  "진 사람이 낼 점수는 이긴 사람의 먹은 패 점수에 고 덤을 더하고, 붙는 배수를 모두 곱해 셈해요.";

/* ───────────────────────── 문제 ───────────────────────── */

/** 물음 첫머리: 누가 어떻게 이겼나, 내 먹은 패 점수, 고·흔들기·나가리 */
function questionOf(ask: SettleAsk, say: Say): string {
  const { scene } = ask;
  const where = scene.players === 2 ? "맞고" : "셋이서 하는 고스톱";
  const lines: string[] = [];
  if (scene.chongtong !== undefined) {
    lines.push(
      `${where}에서 처음 받은 내 손패에 같은 달 카드가 넷이라 내가 총통으로 이겼어요.`,
    );
  } else {
    lines.push(`${where}에서 내가 스톱해 이겼어요.`);
    lines.push(`내 먹은 패 점수는 ${copula(say(quizFact.base(scene)))}.`);
  }
  // 사람마다 한 일을 한 문장으로: 「나는 **2고**까지 부르고 흔들기를 **1번** 했어요.」
  for (let seat = 0; seat < scene.players; seat++) {
    const acts: { stem: string; past: string }[] = [];
    if (seat === WINNER && goCountOf(scene, WINNER) > 0) {
      const go = say(quizFact.goCount(scene));
      acts.push({ stem: `${go}까지 부르`, past: `${go}까지 불렀어요` });
    }
    for (const what of ["shake", "bomb"] as const) {
      const n = what === "shake" ? shakesOf(scene, seat) : bombsOf(scene, seat);
      if (n > 0) {
        const did = say(quizFact.did(scene, seat, what));
        acts.push({ stem: `${did} 하`, past: `${did} 했어요` });
      }
    }
    if (acts.length === 0) continue;
    const head = acts.slice(0, -1).map((a) => `${a.stem}고 `);
    lines.push(
      `${topic(seatName(scene, seat))} ${head.join("")}${acts.at(-1)?.past}.`,
    );
  }
  const goLosers = (scene.goSeq ?? []).filter((s) => s !== WINNER);
  if (goLosers.length === 1)
    lines.push(
      `${topic(seatName(scene, goLosers[0] as number))} 고를 불렀다가 졌어요.`,
    );
  if (goLosers.length >= 2) {
    const [first, last] = [goLosers[0] as number, goLosers.at(-1) as number];
    lines.push(
      `${subj(seatName(scene, first))} 먼저 고를 불렀고, 그 뒤에 ${subj(seatName(scene, last))} 고를 불렀어요. 둘 다 졌어요.`,
    );
  }
  if ((scene.nagari ?? 0) > 0)
    lines.push(
      `이 판 바로 앞에서 ${say(quizFact.nagariRun(scene))} ${(scene.nagari ?? 0) > 1 ? "잇달아 " : ""}났어요.`,
    );
  if (hasGukjin(scene))
    lines.push(`국진은 기본 설정 「${DEFAULT_GUKJIN_LABEL}」에 따라 세요.`);
  lines.push(`${subj(seatName(scene, ask.seat))} 낼 점수는 몇 점일까요?`);
  return lines.join(" ");
}

/** 풀이 첫머리: 그 문제가 가르치는 개념을 짚는다 */
function hintOf(q: SettleQuiz, say: Say): string[] {
  const { scene, seat } = q.ask;
  const loser = losersOf(scene)[0] as number;
  const s = engineSettlement(scene);
  switch (q.concept) {
    case "go-bonus":
      return [
        `고 덤은 고를 부른 횟수만큼 더해요. ${obj(say(ruleFact.goBonus(goCountOf(scene, WINNER))))} 더해요.`,
      ];
    case "go-double":
      return [
        `고를 부른 횟수만큼 덤을 더하고, ${ro(say(ruleFact.goDouble(goCountOf(scene, WINNER))))} 곱해요.`,
      ];
    case "shake":
      return [`내가 흔들었어요. ${copula(say(ruleFact.shake()))}.`];
    case "bomb":
      return [`폭탄도 흔들기와 같이 세요. ${copula(say(ruleFact.bomb()))}.`];
    case "shake-winner":
      return [
        "흔들기·폭탄 배수는 이긴 사람이 한 것만 세요. 진 사람이 흔든 것은 곱하지 않아요.",
      ];
    case "nagari":
      return [`${copula(say(ruleFact.nagari(1)))}.`];
    case "nagari-chain":
      return [
        `나가리가 잇달아 날 때마다 또 두 배예요. ${copula(say(ruleFact.nagari(scene.nagari ?? 0)))}.`,
      ];
    case "chongtong-nagari":
      return [
        `${copula(say(ruleFact.chongtong()))}. 총통으로 이겨도 나가리 배수는 붙어요.`,
      ];
    case "pibak":
      return [
        `이긴 내게 피 점수가 있어요. ${copula(say(quizFact.count(scene, loser, "pi")))}.`,
        `${subj(say(ruleFact.pibakUnder()))} 안 되면 피박이에요.`,
      ];
    case "pibak-score":
      return [
        `${copula(say(quizFact.count(scene, WINNER, "pi")))}. ${say(ruleFact.piStart())}.`,
        "이긴 내게 피 점수가 없으니 상대 피가 적어도 피박이 아니에요.",
      ];
    case "ssang-loser":
      return [
        `진 사람 피를 셀 때도 ${ro(say(ruleFact.ssang()))} 세요.`,
        `그래서 ${copula(say(quizFact.count(scene, loser, "pi")))}.`,
        `${say(ruleFact.pibakUnder())}보다 적지 않아 피박이 아니에요.`,
      ];
    case "gukjin-loser":
      return [
        `기본 설정 「${DEFAULT_GUKJIN_LABEL}」에서는 진 사람의 국진을 피박을 피하는 쪽으로 세요. ${ro(say(ruleFact.gukjinPi()))} 세어 피에 더해요.`,
        `그래서 ${copula(say(quizFact.count(scene, loser, "pi")))}.`,
        `${say(ruleFact.pibakUnder())}보다 적지 않아 피박이 아니에요.`,
      ];
    case "gwangbak":
      return ["이긴 내게 광 점수가 있고 상대는 광이 하나도 없어 광박이에요."];
    case "gwangbak-score":
      return [
        `${copula(say(quizFact.count(scene, WINNER, "gwang")))}. ${say(ruleFact.gwangStart())}.`,
        "이긴 내게 광 점수가 없으니 상대가 광이 없어도 광박이 아니에요.",
      ];
    case "meongbak":
      return [
        `${copula(say(quizFact.count(scene, WINNER, "animal")))}. ${say(ruleFact.meong())} 이상이면 멍박이에요.`,
      ];
    case "gobak":
      return [`${topic(seatName(scene, loser))} 고를 부르고 져서 고박이에요.`];
    case "bak-stack": {
      const baks = (s.baks[seat] ?? []).map((b) => BAK_NAME[b]);
      if (baks.length !== 2)
        throw new Error(`박 겹침 문제는 박이 둘이어야 한다: ${baks}`);
      return [
        `${subj(baks.join("·"))} 겹쳤어요. ${copula(say(ruleFact.bak(2)))}.`,
      ];
    }
    case "dokbak": {
      const payer = s.payer as number;
      return [
        `${topic(seatName(scene, payer))} 고를 부르고 져서 독박을 써요. 다른 진 사람 몫까지 혼자 내요.`,
      ];
    }
    case "dokbak-last": {
      const payer = s.payer as number;
      return [
        `진 두 사람이 모두 고를 불렀어요. 나중에 부른 ${subj(seatName(scene, payer))} 독박을 써요.`,
      ];
    }
  }
}

/** 셈: 독박이면 몫마다 셈한 뒤 합, 아니면 그 사람 몫 */
function calcOf(ask: SettleAsk, say: Say): string[] {
  const { scene, seat } = ask;
  const s = engineSettlement(scene);
  const out: string[] = [];
  if (s.payer !== null && s.payer !== undefined) {
    for (const loser of losersOf(scene))
      out.push(`${copula(say(quizFact.share(scene, loser, true)))}.`);
    out.push(
      `${subj(seatName(scene, s.payer))} 모두 내서 ${copula(say(quizFact.sum(scene)))}.`,
    );
    if (seat !== s.payer)
      out.push(`그래서 ${copula(say(quizFact.none(scene, seat)))}.`);
  } else {
    out.push(`${copula(say(quizFact.share(scene, seat)))}.`);
  }
  return out;
}

function settleQuiz(q: SettleQuiz): Quiz {
  const answer = settleAnswer(q);
  const step = collect<Quiz>((say) => ({
    kind: "quiz",
    // 점수 보기는 자료가 일부러 섞어 둔 차례라 화면에서도 섞는다(공용 `tutorial/answer-slots.ts`)
    ordered: false,
    question: questionOf(q.ask, say),
    scene: settlePicture(q.ask.scene),
    options: q.options.map((n) => `${n}점`),
    answer,
    explain: [...hintOf(q, say), ...calcOf(q.ask, say)].join(" "),
  }));
  SETTLE_STEP_QUIZ.set(step, q);
  return step;
}

/**
 * 문제 하나. 아래 장면 재료는 사람마다 종류별 장수로 짠 것이라, 보통 피가 어느 달인지는 판의 흐름과 어긋날 수 있다.
 * 그래서 문제를 만들 때 보통 피를 달마다 짝이 맞게 다시 나눈다(화투 공용 `pairGostopPlainPi`).
 * 자리마다 보통 피 장수와 피가 아닌 카드·쌍피는 그대로라 점수·박·정답은 바뀌지 않는다(시험이 본다)
 */
const quiz = (
  concept: SettleConcept,
  scene: SettleScene,
  options: number[],
  ask: Partial<Omit<SettleAsk, "scene">> = {},
): Quiz =>
  settleQuiz({
    concept,
    ask: {
      scene: { ...scene, captured: pairGostopPlainPi(scene.captured) },
      seat: ask.seat ?? 1,
    },
    options,
  });

/**
 * 진 사람 먹은 패에 카드를 더해 달마다 먹은 패가 짝이 맞게 한 장면(화투 공용 판정).
 * 더하는 카드는 광·국진이 아닌 열끗·띠·피(보통 피·쌍피)다. 진 사람의 광은 광박에, 피(국진 포함)는 피박에 쓰인다.
 * 그래서 광은 더하지 않고, 피를 더한 장면은 모두 이긴 사람에게 피 점수가 없어 피박이 붙지 않는다.
 * 정답·모르는 셈이 그대로인지, 진 사람 피가 4·5장(피박 문턱 근처)이 아닌지, 고를 부르지 않은 진 사람이 기준 아래인지는 시험이 본다
 */
const plus = (
  scene: SettleScene,
  adds: Partial<Record<number, string[]>>,
): SettleScene => ({
  ...scene,
  captured: scene.captured.map((pile, seat) => [
    ...pile,
    ...(adds[seat] ?? []),
  ]),
});

/* ───────────────────────── 장면 재료 ───────────────────────── */

/** 비광 없는 광 넉 장(4점) + 홍단(3점): 먹은 패 7점 */
const W7 = ["01g", "03g", "08g", "11g", "01r", "02r", "03r"];
/** 띠 다섯 장(1점)을 더해 8점 */
const W8 = [...W7, "09r", "10r"];
/** 띠 여섯 장(2점)으로 9점 */
const W9 = [...W7, "04r", "05r", "09r"];
/** 띠 일곱 장(3점)으로 10점 */
const W10 = [...W7, "04r", "05r", "06r", "09r"];
/** 띠 여덟 장(4점)으로 11점 */
const W11 = [...W10, "12r"];
/** 진 사람: 광이 있고 피 일곱 장(박이 없다) */
const L_SAFE = ["12g", "04p", "04q", "05p", "05q", "06p", "06q", "07p", "05a"];

const matgo = (
  winner: string[],
  loser: string[],
  more: Omit<SettleScene, "players" | "captured"> = {},
): SettleScene => ({ players: 2, captured: [winner, loser], ...more });

/* ───────────────────────── 고·흔들기·나가리 ───────────────────────── */

function doubleLesson(): SettleLesson {
  return {
    id: "settle-double",
    title: "정산: 고·흔들기·나가리",
    summary: "점수에 붙는 덤과 배수를 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "정산과 고 덤",
        body: [
          SETTLE_NAME,
          `${GO_STOP_NAME} ${EATEN_NAME}`,
          MATGO_NAME,
          `**고 덤**: 이긴 사람이 고를 부른 횟수만큼 점수를 더해요. ${say(ruleFact.goBonus(1))}, ${obj(say(ruleFact.goBonus(2)))} 더해요.`,
          `고를 많이 부르면 고 덤을 더한 뒤 배수도 곱해요. ${say(ruleFact.goDouble(3))}, ${ro(say(ruleFact.goDouble(4)))} 곱해요.`,
          // 정산 셈 차례는 고 덤의 뜻을 알린 뒤에 둔다(용어 순서)
          FORMULA,
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "흔들기·폭탄",
        body: [
          "화투 카드는 그림마다 달이 정해져 있어요. 손에 든 카드를 **손패**, 판 가운데 펼쳐 둔 카드를 **바닥**이라고 해요.",
          `**흔들기**: 손패에 같은 달 카드를 셋 들고 바닥에 그 달이 없을 때, 보여 주고 내는 것이에요. ${copula(say(ruleFact.shake()))}.`,
          `**폭탄**: 같은 달 카드를 셋 들고 바닥에 그 달이 하나 있을 때, 셋을 한꺼번에 내는 것이에요. 흔들기와 같이 세서 ${copula(say(ruleFact.bomb()))}.`,
          "흔들기·폭탄 배수는 **이긴 사람이 한 것만** 세요. 진 사람이 흔들었어도 배수는 붙지 않아요.",
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "나가리·총통",
        body: [
          `**나가리**: 손패와 뒤집을 카드를 다 쓰도록 아무도 스톱하지 못해 점수 없이 끝나는 판이에요. 그다음 판 정산에 배수가 붙어요. ${say(ruleFact.nagari(1))}, ${copula(say(ruleFact.nagari(2)))}.`,
          `**총통**: 처음 받은 손패에 같은 달 카드가 넷이면 바로 이겨요. 총통 문제 그림은 처음 받은 내 손패를 보여 줘요. ${copula(say(ruleFact.chongtong()))}. 총통으로 이겨도 나가리 배수는 붙어요.`,
        ],
      })),
      quiz(
        "go-bonus",
        plus(matgo(W8, L_SAFE, { goSeq: [0] }), { 1: ["07r", "12d"] }),
        [16, 8, 9, 10],
      ),
      // 흔든 달(1월) 석 장, 폭탄 친 달 넉 장은 그 사람이 먹었다(장면 기록과 먹은 패가 어긋나지 않게)
      quiz(
        "shake",
        plus(matgo([...W7, "01p", "01q"], L_SAFE, { shakes: [1, 0] }), {
          1: ["12r", "07a"],
        }),
        [7, 14, 21, 28],
      ),
      quiz(
        "go-double",
        plus(matgo(W11, L_SAFE, { goSeq: [0, 0, 0] }), {
          1: ["12a", "12d", "02p"],
        }),
        [14, 22, 28, 56],
      ),
      quiz(
        "shake-winner",
        plus(matgo(W9, L_SAFE, { shakes: [0, 1] }), { 1: ["12r"] }),
        [18, 9, 36, 10],
      ),
      quiz(
        "nagari",
        plus(matgo(W7, L_SAFE, { nagari: 1 }), { 1: ["07a", "12d"] }),
        [7, 8, 21, 14],
      ),
      quiz(
        "bomb",
        plus(matgo([...W8, "01p", "01q"], L_SAFE, { bombs: [1, 0] }), {
          1: ["07r", "12d"],
        }),
        [8, 16, 9, 32],
      ),
      quiz(
        "go-bonus",
        plus(matgo(W10, L_SAFE, { goSeq: [0, 0] }), { 1: ["11q", "12a"] }),
        [10, 11, 12, 24],
      ),
      quiz(
        "nagari-chain",
        plus(matgo(W9, L_SAFE, { nagari: 2 }), { 1: ["12r"] }),
        [36, 18, 27, 9],
      ),
      quiz(
        "chongtong-nagari",
        { players: 2, captured: [[], []], chongtong: 5, nagari: 1 },
        [10, 20, 40, 15],
      ),
      quiz(
        "go-double",
        plus(matgo(W11, L_SAFE, { goSeq: [0, 0, 0, 0] }), {
          1: ["12a", "12d", "02p"],
        }),
        [15, 30, 44, 60],
      ),
      quiz(
        "shake",
        plus(
          matgo([...W9, "01p", "01q"], L_SAFE, {
            goSeq: [0, 0],
            shakes: [1, 0],
          }),
          { 1: ["12r"] },
        ),
        [22, 11, 18, 44],
      ),
      quiz(
        "bomb",
        // 폭탄은 1월 넉 장, 흔들기는 3월(넉 장 모두 먹었다)
        plus(
          matgo([...W7, "01p", "01q", "03p", "03q"], L_SAFE, {
            shakes: [1, 0],
            bombs: [1, 0],
          }),
          { 1: ["12r", "07a"] },
        ),
        [14, 21, 28, 56],
      ),
      quiz(
        "nagari",
        plus(matgo(W8, L_SAFE, { goSeq: [0], nagari: 1 }), {
          1: ["07r", "12d"],
        }),
        [9, 16, 18, 36],
      ),
    ],
  };
}

/* ───────────────────────── 박 ───────────────────────── */

/** 보통 피 열한 장(피 2점) */
const PI11 = [
  "01p",
  "01q",
  "02p",
  "02q",
  "03p",
  "03q",
  "07q",
  "08p",
  "08q",
  "09p",
  "09q",
];
/** 피 11장(2점) + 홍단(3점) + 고도리(5점): 먹은 패 10점 */
const W_PI = [...PI11, "01r", "02r", "03r", "02a", "04a", "08a"];
/** 열끗 여덟 장(4점) + 고도리(5점): 먹은 패 9점 */
const W_MEONG = ["02a", "04a", "05a", "06a", "07a", "08a", "10a", "12a"];
/** 피 여섯 장 */
const PI6 = ["04p", "04q", "05p", "05q", "06p", "06q"];

function bakLesson(): SettleLesson {
  return {
    id: "settle-bak",
    title: "정산: 박",
    summary: "진 사람마다 박을 보고 센다",
    steps: [
      collect<Explain>((say) => ({
        kind: "explain",
        title: "정산과 박",
        body: [
          SETTLE_NAME,
          `${GO_STOP_NAME} ${EATEN_NAME}`,
          `${MATGO_NAME} 이 단원 문제는 모두 맞고예요.`,
          "진 사람이 내는 점수가 두 배가 되는 경우를 **박**이라고 해요.",
          `박이 겹치면 박마다 두 배를 곱해요. ${say(ruleFact.bak(1))}, ${copula(say(ruleFact.bak(2)))}.`,
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "피박",
        body: [
          `**피박**: 이긴 사람에게 피 점수가 있는데 ${subj(say(ruleFact.pibakUnder()))} 안 되면 두 배예요.`,
          `${say(ruleFact.piStart())}. 이긴 사람에게 피 점수가 없으면 진 사람 피가 적어도 피박이 아니에요.`,
          `피 가운데 「쌍」 도장이 찍힌 카드를 **쌍피**라고 해요. ${ro(say(ruleFact.ssang()))} 세요. 진 사람 피를 셀 때도 같아요.`,
          `술잔이 그려진 열끗을 **국진**이라고 해요. 기본 설정 「${DEFAULT_GUKJIN_LABEL}」에서 「유리하게」는 국진을 가진 사람에게 유리한 쪽으로 센다는 뜻이에요. 그래서 이 설정에서는 진 사람의 국진을 피박을 피하는 쪽으로 세요. ${ro(say(ruleFact.gukjinPi()))} 세어 피에 더해요.`,
        ],
      })),
      collect<Explain>((say) => ({
        kind: "explain",
        title: "광박·멍박·고박",
        body: [
          `**광박**: 이긴 사람에게 광 점수가 있는데 진 사람이 광이 하나도 없으면 두 배예요. ${say(ruleFact.gwangStart())}. 이긴 사람에게 광 점수가 없으면 광박이 아니에요.`,
          `**멍박**: ${say(ruleFact.meong())} 이상이면 두 배예요.`,
          "**고박**: 고를 부르고 진 사람은 두 배예요.",
        ],
      })),
      quiz(
        "pibak",
        plus(matgo(W_PI, ["12g", "04p", "04q", "05a", "06a", "05r"]), {
          1: ["12r"],
        }),
        [10, 20, 40, 12],
      ),
      quiz(
        "ssang-loser",
        plus(matgo(W_PI, ["12g", "11d", "12d", "04p", "04q", "05a"]), {
          1: ["07r"],
        }),
        [20, 10, 40, 30],
      ),
      quiz(
        "gwangbak",
        plus(
          matgo(W7, ["04p", "04q", "05p", "05q", "06p", "06q", "07p", "05a"]),
          { 1: ["07r"] },
        ),
        [14, 7, 28, 21],
      ),
      quiz(
        "pibak-score",
        plus(
          matgo(
            [...W7, "01p", "01q", "02p", "02q", "03p", "03q"],
            ["12g", "04p", "04q", "05a"],
          ),
          { 1: ["12a"] },
        ),
        [14, 28, 7, 8],
      ),
      quiz(
        "meongbak",
        plus(matgo(W_MEONG, ["12g", ...PI6, "07p"]), { 1: ["12d", "12r"] }),
        [13, 9, 36, 18],
      ),
      quiz(
        "gukjin-loser",
        plus(matgo(W_PI, ["12g", "04p", "04q", "05p", "05q", "09a"]), {
          1: ["12a"],
        }),
        [20, 40, 10, 11],
      ),
      quiz(
        "gobak",
        plus(
          matgo(
            ["02a", "04a", "08a", "06r", "09r", "10r"],
            ["01g", "03g", "08g", "01r", "02r", "03r", "04r", "05r", ...PI6],
            { goSeq: [1] },
          ),
          { 1: ["10p", "05a", "08q", "10q"] },
        ),
        [8, 24, 16, 32],
      ),
      quiz(
        "gwangbak-score",
        plus(
          matgo(
            ["01g", "02a", "04a", "08a", "01r", "02r", "03r"],
            ["04p", "04q", "05p", "05q", "06p", "06q", "07p", "05a"],
          ),
          { 1: ["05r"] },
        ),
        [16, 8, 32, 9],
      ),
      quiz(
        "bak-stack",
        matgo(
          ["01g", "03g", "08g", "11g", ...PI11, "01r", "02r", "03r"],
          ["05p", "05q", "06a", "07a"],
        ),
        [18, 9, 36, 27],
      ),
      quiz(
        "bak-stack",
        plus(
          matgo(
            W_MEONG,
            [
              "12g",
              "01r",
              "02r",
              "03r",
              "06r",
              "09r",
              "10r",
              "05r",
              "01p",
              "01q",
              "02p",
              "02q",
              "03p",
              "03q",
            ],
            { goSeq: [1] },
          ),
          {
            1: [
              ...["05p", "06p", "07p", "07q"],
              ...["08p", "08q", "09p", "09q", "12r", "12d"],
            ],
          },
        ),
        [36, 27, 18, 72],
      ),
    ],
  };
}

/* ───────────────────────── 셋이서 ───────────────────────── */

/** 셋이서: 나는 고도리(5점) + 청단(3점)으로 8점, 지우는 홍단(3점)·광 하나·피 여섯 장, 하준은 광 석 장(3점)·피 여섯 장 */
const T_ME = ["02a", "04a", "08a", "06r", "09r", "10r"];
const T_JIWOO = [
  "12g",
  "01r",
  "02r",
  "03r",
  "01p",
  "01q",
  "02p",
  "02q",
  "03p",
  "03q",
];
const T_HAJUN = ["03g", "08g", "11g", ...PI6, "05a"];
/**
 * 고를 부르지 않은 하준: 광 둘(점수 없음). 셋이서는 3점부터 고·스톱을 물어, 3광(3점)을 가진 채 고를 부르지 않았을 수는 없다.
 * 이긴 나에게 광 점수가 없어 하준의 광은 정산에 쓰이지 않는다
 */
const T_HAJUN_QUIET = ["03g", "08g", ...PI6, "05a"];
const three = (captured: string[][], goSeq: number[]): SettleScene => ({
  players: 3,
  captured,
  goSeq,
});

/** 지우만 고를 부르고 진 판(진 두 사람 먹은 패에 짝 맞춤 카드를 더했다) */
const QUIET_SCENE = plus(three([T_ME, T_JIWOO, T_HAJUN_QUIET], [1]), {
  1: ["04r", "12d"],
  2: ["05r", "06a", "08p", "08q", "09p"],
});

function threeLesson(): SettleLesson {
  return {
    id: "settle-three",
    title: "정산: 셋이서",
    summary: "독박이면 누가 얼마를 내는지 센다",
    steps: [
      collect<Explain>(() => ({
        kind: "explain",
        title: "셋이서 하면",
        body: [
          SETTLE_NAME,
          `${GO_STOP_NAME} ${EATEN_NAME}`,
          "이 단원 문제는 모두 셋이서 해요. 이긴 나는 고를 부르지 않았어요.",
          "진 사람이 내는 점수가 두 배가 되는 경우를 **박**이라고 해요. 이 단원 문제에는 아래 박만 나와요.",
          "**고박**: 고를 부르고 진 사람은 제 몫이 두 배가 돼요.",
          "셋이 하면 진 두 사람이 저마다 제 몫을 내요. 제 몫은 이긴 사람의 먹은 패 점수에 그 사람의 박 배수를 곱한 점수예요.",
          "**독박**: 셋이 할 때 고를 부르고 진 사람은 다른 진 사람 몫까지 혼자 내요. 두 사람 몫을 더해 내고, 다른 진 사람은 내지 않아요. 독박은 점수를 곱하는 박이 아니라 누가 낼지를 정하는 규칙이에요.",
          "진 두 사람이 모두 고를 불렀으면 나중에 부른 사람이 독박을 써요.",
        ],
      })),
      quiz("dokbak", QUIET_SCENE, [16, 24, 8, 32]),
      quiz("dokbak", QUIET_SCENE, [0, 8, 16, 24], { seat: 2 }),
      quiz(
        "dokbak-last",
        plus(three([T_ME, T_JIWOO, T_HAJUN], [1, 2]), { 2: ["08q", "12d"] }),
        [16, 0, 32, 24],
        { seat: 2 },
      ),
      quiz(
        "dokbak",
        plus(
          three(
            [
              ["06r", "09r", "10r", "04r", "05r"],
              ["01g", "01p", "01q", "02p", "02q", "03p", "03q"],
              ["03g", "08g", "11g", ...PI6],
            ],
            [2],
          ),
          { 2: ["08p"] },
        ),
        [8, 4, 12, 16],
        { seat: 2 },
      ),
      quiz(
        "dokbak-last",
        plus(three([T_ME, T_JIWOO, T_HAJUN], [2, 1]), { 2: ["08q", "12d"] }),
        [32, 16, 48, 0],
        { seat: 2 },
      ),
    ],
  };
}

/** 정산 세 단원(처음 쓸 때 한 번 만든다) */
let made: readonly SettleLesson[] | null = null;
export function settleLessons(): readonly SettleLesson[] {
  made ??= [doubleLesson(), bakLesson(), threeLesson()];
  return made;
}
