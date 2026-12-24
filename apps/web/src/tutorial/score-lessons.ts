/*
 * 마이티 입문 8 「점수 계산」 단원(docs/60-curriculum-mighty.md 입문 8). 판이 끝난 뒤 다섯 사람이 주고받는 돈을 센다.
 * 기본 점수 → 나누는 법(노프렌드까지) → 2배가 되는 판과 아닌 판 → 화면의 돈 → 낼 돈이 모자랄 때 차례다.
 *
 * 정답·보기·풀이 속 수는 모두 `score-quiz.ts`의 셈에서 나오고, 시험이 엔진 `scoreRound`로 다시 센다. 앞에서 배운 것은 물음이
 * 셈을 대신 해 주거나(「기본 점수는 6점이에요」) 규칙을 다시 알려 줘서, 문제마다 새로 배운 개념 하나로 풀린다.
 */
import { copula, obj, ro, subj, topic } from "@/lib/josa";

import { plainGoal } from "./basics";
import { lazyLesson } from "./lazy-lesson";
import type { Lesson, Step } from "./lessons";
import {
  COIN,
  oppositionOf,
  type ScoreAsked,
  type ScoreConcept,
  type ScoreProblem,
  type ScoreScene,
  SEATS,
  START,
  scoreOption,
  scoreOptions,
  scoreValue,
  shortOf,
} from "./score-quiz";
import { asStandard } from "./standard-rules";

/** 식의 빼기와 곱하기는 앞뒤 수와 갈라 줄을 바꾸지 않는다(「(15 / − 13)」). 더하기와 등호 앞뒤에서는 바뀐다 */
export const tie = (text: string) =>
  text.replace(/ ([−×]) /g, "\u00a0$1\u00a0");

const num = (scene: ScoreScene, asked: ScoreAsked) =>
  scoreValue(scene, asked) as number;
const base = (scene: ScoreScene) => num(scene, { kind: "base" });
const each = (scene: ScoreScene) => num(scene, { kind: "each" });
const won = (scene: ScoreScene) =>
  scoreValue(scene, { kind: "winner" }) as boolean;
const name = (seat: number) => SEATS[seat] as string;

/* ---------- 문제 ---------- */

/** 짧게 적는 판: 주공은 서연(2), 프렌드는 지호(3) */
const scene = (
  goal: ScoreScene["goal"],
  points: number,
  more: Partial<ScoreScene> = {},
): ScoreScene => ({ goal, points, declarer: 2, friend: 3, ...more });

/** 설명 쪽 사이에 놓는 묶음 */
export const SCORE_PROBLEMS: Record<
  "base" | "share" | "double" | "coin" | "short" | "uneven",
  readonly ScoreProblem[]
> = {
  base: [
    {
      scene: scene({ kiruda: "H", score: 15 }, 17),
      asked: { kind: "base" },
      concept: "win",
      standard: true,
      tells: [],
      wrongs: ["공약 부분만 센다", "13을 넘긴 장수를 모두 2배로 센다"],
    },
    {
      scene: scene({ kiruda: "C", score: 16 }, 16),
      asked: { kind: "winner" },
      concept: "even",
      tells: [],
      also: "비겨요",
    },
    {
      scene: scene({ kiruda: "H", score: 15 }, 12),
      asked: { kind: "base" },
      concept: "lose",
      tells: [],
      wrongs: ["진 판의 기본 점수를 2배로 센다"],
    },
  ],
  share: [
    {
      scene: scene({ kiruda: "H", score: 15 }, 16),
      asked: { kind: "pay", seat: 2 },
      concept: "declarer",
      tells: ["win"],
      wrongs: ["야당 셋의 몫을 주공이 다 가진다"],
    },
    {
      scene: scene({ kiruda: "S", score: 18 }, 10),
      asked: { kind: "pay", seat: 3 },
      concept: "friend",
      tells: ["lose"],
      wrongs: ["주공과 프렌드가 반씩 나눈다"],
    },
    {
      scene: scene({ kiruda: "D", score: 15 }, 16, { friend: null }),
      asked: { kind: "pay", seat: 2 },
      concept: "alone",
      tells: ["win"],
      wrongs: [
        "노프렌드인데 야당을 셋으로 센다",
        "노프렌드로 이기면 2배를 더 받는다",
      ],
    },
    {
      scene: scene({ kiruda: "C", score: 16 }, 12),
      asked: { kind: "pay", seat: 2 },
      concept: "declarer",
      tells: ["lose"],
      wrongs: ["주공과 프렌드가 반씩 나눈다"],
    },
    {
      scene: scene({ kiruda: "S", score: 17 }, 13, { friend: null }),
      asked: { kind: "pay", seat: 2 },
      concept: "alone",
      tells: ["lose"],
      wrongs: ["노프렌드인데 야당을 셋으로 센다"],
    },
    {
      scene: scene({ kiruda: "D", score: 16 }, 14, { friend: null }),
      asked: { kind: "friend" },
      concept: "firstTrick",
      tells: [],
      also: "첫 턴에서 둘째로 센 카드를 낸 사람이에요",
    },
  ],
  double: [
    {
      scene: scene({ kiruda: "NT", score: 15 }, 17),
      asked: { kind: "each" },
      concept: "noKiruda",
      tells: ["win"],
      wrongs: ["2배 한 판을 한 번 더 2배로 센다"],
    },
    {
      scene: scene({ kiruda: "S", score: 16 }, 3),
      asked: { kind: "each" },
      concept: "reverse",
      standard: true,
      tells: ["lose"],
      wrongs: ["2배 한 판을 한 번 더 2배로 센다"],
    },
    {
      scene: scene({ kiruda: "H", score: 17 }, 20),
      asked: { kind: "each" },
      concept: "run",
      tells: ["win"],
      wrongs: ["공약 부분만 2배로 한다"],
    },
    {
      scene: scene({ kiruda: "NT", score: 19 }, 13),
      asked: { kind: "each" },
      concept: "plainLoss",
      tells: ["lose"],
      wrongs: ["2배 한 판을 한 번 더 2배로 센다"],
    },
    {
      scene: scene({ kiruda: "NT", score: 18 }, 20),
      asked: { kind: "each" },
      concept: "both",
      tells: ["win", "run", "noKiruda"],
      missed: "run",
    },
  ],
  coin: [
    {
      scene: scene({ kiruda: "D", score: 15 }, 18),
      asked: { kind: "coin" },
      concept: "coin",
      tells: ["win"],
      wrongs: ["주공 몫을 야당의 돈으로 센다"],
    },
    {
      scene: scene({ kiruda: "S", score: 16 }, 18, {
        money: [152, 8, 130, 120, 90],
      }),
      asked: { kind: "over" },
      concept: "over",
      tells: ["win", "coin"],
      also: "그 사람만 빼고 이어서 해요",
    },
  ],
  short: [
    {
      scene: scene({ kiruda: "H", score: 15 }, 17, {
        money: [120, 4, 156, 130, 90],
      }),
      asked: { kind: "left", seat: 1 },
      concept: "stop",
      tells: ["win", "coin"],
      wrongs: ["모자라면 내지 않는다"],
    },
    {
      scene: scene({ kiruda: "C", score: 15 }, 16, {
        money: [140, 2, 118, 105, 135],
      }),
      asked: { kind: "gain", seat: 3 },
      concept: "friendKeeps",
      tells: ["win", "friend", "coin", "stop"],
      wrongs: ["못 낸 돈을 묻는 사람이 다 떠안는다"],
    },
    {
      scene: scene({ kiruda: "S", score: 18 }, 10, {
        money: [150, 142, 13, 5, 190],
      }),
      asked: { kind: "gain", seat: 1 },
      concept: "split",
      tells: ["lose", "declarer", "friend", "coin", "stop"],
      wrongs: ["못 낸 돈을 묻는 사람이 다 떠안는다"],
    },
    {
      scene: scene({ kiruda: "D", score: 16 }, 18, {
        money: [135, 4, 121, 140, 100],
      }),
      asked: { kind: "gain", seat: 2 },
      concept: "absorb",
      tells: ["win", "declarer", "coin", "stop"],
      wrongs: ["못 낸 돈을 주공과 프렌드가 반씩 떠안는다"],
    },
    {
      scene: scene({ kiruda: "H", score: 17 }, 12, {
        friend: null,
        money: [150, 142, 8, 90, 110],
      }),
      asked: { kind: "gain", seat: 1 },
      concept: "split",
      tells: ["lose", "alone", "coin", "stop"],
      wrongs: ["못 낸 돈을 야당 셋이 나눈다"],
    },
    {
      scene: scene({ kiruda: "S", score: 20 }, 20, {
        money: [1, 1, 5, 492, 1],
      }),
      asked: { kind: "left", seat: 2 },
      concept: "below",
      tells: ["even", "win", "run", "declarer", "coin", "stop", "absorb"],
      missed: "absorb",
    },
  ],
  uneven: [
    {
      scene: scene({ kiruda: "D", score: 17 }, 11, {
        friend: 4,
        money: [150, 141, 6, 199, 4],
      }),
      asked: { kind: "last" },
      concept: "last",
      tells: [],
      wrongs: ["나머지를 맨 앞 야당이 떠안는다"],
    },
    {
      scene: scene({ kiruda: "H", score: 17 }, 11, {
        money: [160, 145, 6, 4, 185],
      }),
      asked: { kind: "gain", seat: 4 },
      concept: "remainder",
      tells: ["lose", "declarer", "friend", "coin", "stop", "split", "last"],
      missed: "split",
    },
    {
      scene: scene({ kiruda: "S", score: 16 }, 6, {
        friend: null,
        money: [150, 143, 1, 200, 6],
      }),
      asked: { kind: "left", seat: 4 },
      concept: "lastDown",
      tells: ["lose", "alone", "coin", "stop", "split", "remainder", "last"],
      missed: "remainder",
    },
  ],
};

/* ---------- 물음 ---------- */

/** 물음이 다시 알려 주는 규칙(셈을 대신 해 주는 것은 물음 문장이 말한다) */
const RULE_TEXT: Partial<Record<ScoreConcept, string>> = {
  absorb: "못 낸 돈만큼 주공이 덜 받아요.",
  split: "못 낸 돈은 야당이 나눠 덜 받아요.",
  remainder: `나눌 때 10보다 작은 돈은 버리고, 남은 돈은 마지막 야당인 ${subj(name(4))} 덜 받아요.`,
};

const taken = (s: ScoreScene) =>
  s.points === 20
    ? "여당이 20장을 모두 가져왔어요."
    : `여당이 ${s.points}장을 가져왔어요.`;

/** 물음이 셈을 대신 해 주는 문장: 진 편이 낼 돈과 모자란 돈 */
function shortText(
  s: ScoreScene,
  asked: ScoreAsked & { seat: number },
): string {
  const due = each(s) * COIN;
  if (won(s)) {
    const poor = oppositionOf(s).filter(
      (o) => (s.money?.[o] ?? START) * COIN < due,
    );
    const has = (o: number) => (s.money?.[o] as number) * COIN;
    if (asked.kind === "left" && asked.seat !== s.declarer)
      return `여당이 이겨서 야당은 한 사람마다 돈 ${obj(`${due}`)} 내야 해요. 그런데 야당 ${name(asked.seat)}에게는 ${has(asked.seat)}밖에 없어요.`;
    const who = asked.seat === s.declarer ? "주공은" : "프렌드는";
    const take = num(s, { kind: "pay", seat: asked.seat }) * COIN;
    const start = `여당이 이겨서 ${who} 돈 ${obj(`${take}`)} 받을 차례예요. 그런데`;
    if (poor.length === 3)
      return `${start} 야당 셋이 돈이 모자라서 셋이 합쳐 ${obj(`${shortOf(s) * COIN}`)} 못 냈어요.`;
    return `${start} 야당 ${subj(name(poor[0] as number))} 돈이 모자라서 ${obj(`${shortOf(s) * COIN}`)} 못 냈어요.`;
  }
  const missing = obj(`${shortOf(s) * COIN}`);
  return s.friend === null
    ? `노프렌드로 한 주공이 져서 야당 네 사람은 한 사람마다 돈 ${obj(`${due}`)} 받을 차례예요. 그런데 주공이 돈이 모자라서 ${missing} 못 냈어요.`
    : `여당이 져서 야당 세 사람은 한 사람마다 돈 ${obj(`${due}`)} 받을 차례예요. 그런데 주공과 프렌드가 돈이 모자라서 둘이 합쳐 ${missing} 못 냈어요.`;
}

export function questionOf(p: ScoreProblem): string {
  const { scene: s, asked, tells } = p;
  const rules = tells.flatMap((t) => RULE_TEXT[t] ?? []);
  const goal = `${plainGoal(s.goal)} 공약에`;
  switch (asked.kind) {
    case "winner":
      return `${goal} ${taken(s)} **누가 이겼을까요?**`;
    case "base":
      return `${goal} ${taken(s)} **기본 점수**는 몇 점일까요?`;
    case "pay": {
      const who = asked.seat === s.declarer ? "주공" : "프렌드";
      const how = `${s.friend === null ? "노프렌드로 한 주공이" : "여당이"} ${won(s) ? "이겨서" : "져서"} 야당은 한 사람마다 ${each(s)}점을 ${won(s) ? "내요" : "받아요"}.`;
      return `${how} **${subj(who)} ${won(s) ? "받는" : "내는"} 점수**는 몇 점일까요?`;
    }
    case "friend":
      return "주공이 초구 프렌드를 골랐는데, 첫 턴을 주공이 이겼어요. **프렌드는 누구일까요?**";
    case "last":
      return `주공은 ${name(s.declarer)}, 프렌드는 ${copula(name(s.friend as number))}. 여당이 졌는데 못 낸 돈이 셋으로 똑같이 나뉘지 않아요. **남은 돈을 덜 받는 사람**은 누구일까요?`;
    case "each":
      return [
        `${goal} ${taken(s)} 기본 점수는 ${base(s)}점이에요.`,
        tells.includes("run") ? "런이라서 2배, 노기루다로 이겨서 2배예요." : "",
        `**야당 한 사람이 ${won(s) ? "내는" : "받는"} 점수**는 몇 점일까요?`,
      ]
        .filter(Boolean)
        .join(" ");
    case "coin":
      return `여당이 이겨서 야당은 한 사람마다 ${each(s)}점을 내요. 화면에서 **야당 한 사람의 돈**은 얼마나 줄까요?`;
    case "over": {
      const poor = SEATS.findIndex(
        (_, i) => num(s, { kind: "left", seat: i }) <= 0,
      );
      return `판이 끝나고 ${name(poor)}의 돈이 0이 됐어요. **게임은 어떻게 될까요?**`;
    }
    case "left":
      return [
        shortText(s, asked),
        ...(p.concept === "lastDown" ? [RULE_TEXT.remainder] : rules),
        ...(p.concept === "stop"
          ? []
          : [
              `${topic(asked.seat === s.declarer ? "주공" : name(asked.seat))} 돈 ${obj(`${(s.money?.[asked.seat] as number) * COIN}`)} 가지고 이 판을 시작했어요.`,
            ]),
        `판이 끝나면 **${asked.seat === s.declarer ? "주공" : name(asked.seat)}의 돈**은 얼마일까요?`,
      ].join(" ");
    case "gain": {
      const who =
        asked.seat === s.declarer
          ? "주공이"
          : asked.seat === s.friend
            ? "프렌드가"
            : p.concept === "remainder"
              ? `마지막 야당인 ${subj(name(asked.seat))}`
              : `야당 ${subj(name(asked.seat))}`;
      return [
        shortText(s, asked),
        ...rules,
        `**${who} 받는 돈**은 얼마일까요?`,
      ].join(" ");
    }
  }
}

/* ---------- 풀이 ---------- */

const winFormula = ({ goal, points }: ScoreScene) =>
  `(${goal.score} − 13) × 2 + (${points} − ${goal.score}) = ${(goal.score - 13) * 2} + ${points - goal.score}`;

export function explainScore({
  scene: s,
  asked,
  concept,
}: ScoreProblem): string {
  const right = scoreOption(asked, scoreValue(s, asked));
  const due = each(s) * COIN;
  const short = shortOf(s) * COIN;
  switch (concept) {
    case "win":
      return `공약을 지켰으니 여당이 이겼어요. ${winFormula(s)} = ${copula(right)}.`;
    case "even":
      return `득점이 공약과 같으면 공약을 지킨 거예요. 그래서 ${subj(right)} 이겨요. 비기는 판은 없어요.`;
    case "lose":
      return `공약을 못 지켰으니 여당이 졌어요. 공약 − 득점 = ${s.goal.score} − ${s.points} = ${copula(right)}. 이긴 판의 식처럼 2를 곱하지 않아요.`;
    case "declarer":
      return won(s)
        ? `야당 셋이 ${each(s)}점씩 모두 ${each(s) * 3}점을 내요. 그 가운데 주공이 2배인 ${obj(right)} 받고, 프렌드가 ${each(s)}점을 받아요.`
        : `야당 셋이 ${each(s)}점씩 모두 ${each(s) * 3}점을 받아야 해요. 이 점수를 주공과 프렌드가 나눠 내는데, 주공이 2배인 ${obj(right)} 내고 프렌드가 ${each(s)}점을 내요. 둘이 반씩 내지 않아요.`;
    case "friend":
      return `야당 셋이 ${each(s)}점씩 모두 ${each(s) * 3}점을 받아야 해요. 이 점수를 주공과 프렌드가 나눠 내는데, 프렌드가 ${obj(right)} 내고 주공이 2배인 ${each(s) * 2}점을 내요.`;
    case "alone":
      return won(s)
        ? `프렌드가 없으니 야당은 네 사람이에요. 네 사람이 ${each(s)}점씩 낸 ${obj(right)} 주공 혼자 받아요. 표준 규칙에서는 노프렌드로 이겼다고 이 점수를 다시 2배로 하지 않아요.`
        : `프렌드가 없으니 야당은 네 사람이에요. 네 사람이 받을 ${each(s)}점씩, 모두 ${obj(right)} 주공 혼자 내요.`;
    case "noKiruda":
      return `노기루다로 이기면 2배예요. ${base(s)} × 2 = ${copula(right)}. 주공은 여기서 다시 2배인 ${each(s) * 2}점을 받지만, 야당 한 사람이 내는 것은 ${right}뿐이에요.`;
    case "run":
      return `20장을 모두 가져왔으니 런이에요. 공약이 20이 아니어도 런으로 이기면 2배예요. 기본 점수 전체를 2배로 해서 ${base(s)} × 2 = ${copula(right)}.`;
    case "both":
      return `런이라서 ${base(s)}점의 2배인 ${base(s) * 2}점이 되고, 노기루다로 이겨서 그 ${base(s) * 2}점이 다시 2배가 돼요. ${base(s)} × 2 × 2 = ${copula(right)}. 2배마다 ${base(s)}점씩만 더하면 ${base(s) * 3}점으로 잘못 세요.`;
    case "firstTrick":
      return "초구 프렌드는 첫 턴을 이긴 사람인데, 그 사람이 주공이라 프렌드가 없어요. 그래서 노프렌드처럼 나머지 네 사람이 모두 야당이에요.";
    case "last":
      return `${topic(name(s.friend as number))} 맨 뒤에 있지만 프렌드라서 야당이 아니에요. 야당은 ${oppositionOf(s).map(name).join(", ")}이고, 그 가운데 맨 뒤는 ${copula(right)}.`;
    case "lastDown": {
      const share = Math.trunc(short / COIN / 4) * COIN;
      const start = (s.money?.[4] as number) * COIN;
      return `${obj(`${short}`)} 넷으로 나누면 ${subj(`${Math.trunc(short / 4)}`)} 조금 넘어요. 10보다 작은 돈은 버려서 앞의 세 야당은 ${share}씩 덜 받고, ${topic(name(4))} 남은 ${obj(`${short - share * 3}`)} 덜 받아요. ${start} + ${due} − ${short - share * 3} = ${copula(right)}. 받을 돈보다 덜 받는 돈이 많아서 이기고도 돈이 줄었어요.`;
    }
    case "plainLoss":
      return `노기루다가 2배인 것은 여당이 이겼을 때뿐이에요. 졌으니 기본 점수 그대로 ${copula(right)}.`;
    case "reverse":
      return `야당이 ${20 - s.points}장을 가져가 공약 ${s.goal.score}장을 채웠으니 백런이에요. 표준 규칙에서는 백런이라고 2배로 하지 않아서, 기본 점수 그대로 ${copula(right)}.`;
    case "coin":
      return `화면의 돈은 점수의 10배예요. ${each(s)} × 10 = ${copula(right)}.`;
    case "over":
      return "돈이 0이거나 그보다 적은 사람이 한 명이라도 생기면, 그 판으로 게임이 끝나요.";
    case "stop":
      return `가진 돈까지만 내요. ${obj(`${(s.money?.[1] as number) * COIN}`)} 내고 돈은 ${subj(right)} 돼요. 빚으로 남지 않아요.`;
    case "absorb":
      return `못 낸 ${short}만큼 주공 혼자 덜 받아요. 프렌드와 나누지 않아요. 그래서 ${due * 2} − ${short} = ${copula(right)}.`;
    case "friendKeeps":
      return `못 낸 ${short}만큼 덜 받는 사람은 주공뿐이에요. 프렌드는 받을 차례인 ${obj(right)} 그대로 받아요.`;
    case "below": {
      const start = (s.money?.[s.declarer] as number) * COIN;
      return `처음 돈에 받을 돈을 더하고 못 낸 돈을 빼요. ${start} + ${due * 2} − ${short} = ${copula(right)}. 이긴 주공의 돈은 0에서 멈추지 않아요.`;
    }
    case "split": {
      const many = oppositionOf(s).length;
      return `못 낸 ${obj(`${short}`)} 야당 ${many === 4 ? "네" : "세"} 사람이 ${short / many}씩 나눠 덜 받아요. ${due} − ${short / many} = ${copula(right)}.`;
    }
    case "remainder": {
      const share = Math.trunc(short / COIN / 3) * COIN;
      const last = short - share * 2;
      return `${obj(`${short}`)} 셋으로 나누면 ${subj(`${Math.trunc(short / 3)}`)} 조금 넘어요. 10보다 작은 돈은 버려서 앞의 두 야당은 ${share}씩 덜 받고, 마지막 야당인 ${subj(name(4))} 남은 ${obj(`${last}`)} 덜 받아요. ${due} − ${last} = ${copula(right)}.`;
    }
  }
}

export const SCORE_STEP_DATA = new Map<Step, ScoreProblem>();

function quizStep(problem: ScoreProblem): Step {
  const step: Step = {
    kind: "quiz",
    question: asStandard(problem, questionOf(problem)),
    ...scoreOptions(problem),
    explain: tie(explainScore(problem)),
  };
  SCORE_STEP_DATA.set(step, problem);
  return step;
}

/* ---------- 설명 ---------- */

/** 설명에 쓰는 판 */
export const SCORE_EXAMPLES = {
  low: scene({ kiruda: "H", score: 15 }, 18),
  high: scene({ kiruda: "H", score: 18 }, 18),
  lost: scene({ kiruda: "H", score: 17 }, 15),
  /** 야당 한 사람이 못 낸 40 */
  poor: scene({ kiruda: "H", score: 15 }, 18, {
    money: [130, 3, 127, 120, 120],
  }),
  /** 주공과 프렌드가 못 낸 120 */
  poorRuling: scene({ kiruda: "H", score: 17 }, 10, {
    money: [180, 140, 5, 4, 171],
  }),
  /**
   * 주공과 프렌드가 못 낸 110: 셋으로 똑같이 나뉘지 않는다. 한 사람 몫 36은 버리면 30, 가까운 10으로 맞추면 40이라
   * 어느 쪽으로 읽어야 하는지 예가 보인다
   */
  uneven: scene({ kiruda: "H", score: 17 }, 10, {
    money: [180, 140, 6, 4, 170],
  }),
  /** 백런: 공약 14에 야당이 15장 */
  reverse: scene({ kiruda: "H", score: 14 }, 5),
} as const;

const EX = SCORE_EXAMPLES;
const exEach = each(EX.low);

const EXPLAIN: Record<string, Step> = {
  win: {
    kind: "explain",
    title: "이긴 판의 기본 점수",
    body: [
      "여당이 실제로 가져온 점수 카드 장수를 **득점**이라고 해요. 득점이 공약과 같거나 더 많으면 여당이 이겨요.",
      "판이 끝나면 진 편이 이긴 편에게 점수를 줘요. 그 크기를 정하는 것이 **기본 점수**예요.",
      "여당이 이기면 기본 점수는 **(공약 − 13) × 2 + (득점 − 공약)**이에요. 13은 표준 규칙(옵션의 표준 5마)에서 가장 낮은 공약이에요.",
      `똑같이 18장을 가져와도 공약이 15면 ${winFormula(EX.low)} = ${base(EX.low)}점, 공약이 18이면 ${winFormula(EX.high)} = ${base(EX.high)}점이에요. 높게 걸수록 많이 벌어요.`,
      "기본 점수를 구하는 식은 방마다 다를 수 있어요. 식이 같고 가장 낮은 공약만 다른 방에서는 13 대신 그 숫자를 빼요.",
    ],
  },
  lose: {
    kind: "explain",
    title: "진 판의 기본 점수",
    body: [
      "여당이 지면 기본 점수는 **공약 − 득점**이에요. 약속한 장수에서 모자란 만큼이에요.",
      `공약이 17인데 15장을 가져왔으면 17 − 15 = ${base(EX.lost)}점이에요.`,
    ],
  },
  share: {
    kind: "explain",
    title: "누가 얼마씩 주고받나",
    body: [
      "야당은 한 사람마다 **기본 점수**만큼 내거나 받아요. 이 점수가 2배가 되는 판도 있는데, 그런 판은 뒤에서 배워요.",
      "여당은 야당 셋의 몫을 둘이 나눠요. **주공은 야당 한 사람의 2배, 프렌드는 야당 한 사람과 같은 만큼**이에요.",
      `기본 점수 ${exEach}점으로 여당이 이기면 야당 셋이 ${exEach}점씩 내고, 주공이 ${exEach * 2}점, 프렌드가 ${exEach}점을 받아요.`,
      `여당이 지면 거꾸로예요. 주공이 ${exEach * 2}점, 프렌드가 ${exEach}점을 내고 야당 셋이 ${exEach}점씩 받아요.`,
    ],
  },
  alone: {
    kind: "explain",
    title: "노프렌드로 한 판",
    body: [
      "주공이 혼자 하는 노프렌드에서는 나머지 네 사람이 모두 야당이에요. 네 사람 몫을 주공 혼자 받거나 내요.",
      `야당이 한 사람마다 ${exEach}점을 내면 주공이 ${exEach * 4}점을 받고, 한 사람마다 ${exEach}점을 받으면 주공이 ${exEach * 4}점을 내요.`,
      "초구 프렌드를 골랐는데 주공이 첫 턴을 이기면 프렌드가 없어요. 이 판도 노프렌드처럼 네 사람이 모두 야당이에요.",
      "처음부터 노프렌드로 정하고 이겼을 때 이 점수를 다시 2배로 하는 규칙도 있어요. 표준 규칙에서는 그대로 받아요.",
    ],
  },
  double: {
    kind: "explain",
    title: "이기면 2배인 판",
    body: [
      "여당이 점수 카드를 모두 가져오는 것을 **런**(20장 다 가져오기)이라고 해요. 런으로 이기면 야당 한 사람이 내는 점수가 기본 점수의 2배예요. 공약이 20이 아니어도 돼요.",
      "기루다 없이 하는 **노기루다**로 이겨도 2배예요.",
      "노기루다로 런까지 하면 2배에 다시 2배를 해서 4배예요.",
      "야당이 내는 점수가 커지는 만큼 주공과 프렌드가 받는 점수도 커져요.",
    ],
    terms: ["run"],
  },
  plain: {
    kind: "explain",
    title: "여당이 진 판과 2배",
    body: [
      "표준 규칙에서 2배는 여당이 이겼을 때만 붙어요. 노기루다로 지면 기본 점수 그대로예요.",
      "야당이 점수 카드를 공약 장수만큼 또는 그보다 많이 가져가면 **백런**이라고 해요. 공약이 14인데 여당이 5장만 가져왔다면, 야당이 15장을 가져갔으니 백런이에요.",
      "표준 규칙에서는 백런도 2배로 하지 않아요. 기본 점수 그대로예요.",
      "백런도 2배로 하거나, 공약을 20으로 걸고 런을 했을 때만 2배로 하는 규칙도 있어요. 야당이 몇 장부터 가져가야 백런인지도 규칙마다 달라요. 모두 옵션에서 고를 수 있어요.",
    ],
  },
  coin: {
    kind: "explain",
    title: "점수와 화면의 돈",
    body: [
      `주고받은 점수는 돈으로 보여요. 화면의 돈은 점수의 **10배**예요. 4점을 내면 돈이 40 줄어요.`,
      `게임은 한 사람마다 돈 ${ro(`${START * COIN}`)} 시작해요. 판이 끝나면 결과 화면에서 기본 점수와 한 사람당 점수, 바뀐 돈을 볼 수 있어요.`,
      "돈이 0이거나 그보다 적은 사람이 생기면 그 판으로 게임이 끝나요. 등수는 남은 돈으로 정해요.",
    ],
  },
  short: {
    kind: "explain",
    title: "야당의 돈이 모자라면",
    body: [
      "진 사람은 가진 돈까지만 내요. 그래서 진 사람의 돈은 0 밑으로 내려가지 않아요.",
      "여당이 이겼는데 야당이 다 내지 못하면, 못 낸 만큼 **주공 혼자** 덜 받아요. 프렌드는 다 받아요.",
      `야당이 ${each(EX.poor) * COIN}씩 내야 하는데 한 사람이 ${obj(`${shortOf(EX.poor) * COIN}`)} 못 냈다면, 주공은 ${subj(`${each(EX.poor) * 2 * COIN}`)} 아니라 ${obj(`${num(EX.poor, { kind: "gain", seat: 2 })}`)} 받고 프렌드는 ${obj(`${num(EX.poor, { kind: "gain", seat: 3 })}`)} 받아요.`,
      "못 낸 돈이 주공이 받을 돈보다 크면 주공은 이기고도 돈이 줄어요. 이긴 주공의 돈은 0에서 멈추지 않고 그 밑으로도 내려가요.",
    ],
  },
  shortRuling: {
    kind: "explain",
    title: "여당의 돈이 모자라면",
    body: [
      "여당이 졌는데 주공과 프렌드가 다 내지 못하면, 못 낸 돈을 **야당이 똑같이 나눠** 덜 받아요.",
      `야당이 ${each(EX.poorRuling) * COIN}씩 받을 차례인데 못 낸 돈이 모두 ${shortOf(EX.poorRuling) * COIN}이면, 한 사람마다 ${(shortOf(EX.poorRuling) * COIN) / 3}씩 덜 받아서 ${obj(`${num(EX.poorRuling, { kind: "gain", seat: 0 })}`)} 받아요.`,
      "노프렌드로 진 주공이 다 내지 못할 때도 같아요. 이때는 야당이 넷이라 넷이 나눠 덜 받아요.",
    ],
  },
  uneven: {
    kind: "explain",
    title: "똑같이 나뉘지 않으면",
    body: [
      "못 낸 돈을 야당 수로 나눈 몫에서 **10보다 작은 돈은 버려요**. 그렇게 나누고 남은 돈은 **마지막 야당**이 덜 받아요.",
      `못 낸 돈이 ${shortOf(EX.uneven) * COIN}이면 셋으로 나눈 몫은 36이 조금 넘어요. 10보다 작은 돈을 버려서 두 사람은 30씩 덜 받고, 마지막 야당은 남은 50을 덜 받아요.`,
      "마지막 야당은 나, 민준, 서연, 지호, 하린 차례로 셌을 때 맨 뒤에 있는 야당이에요. 주공과 프렌드는 빼고 세요.",
      "노프렌드 판에서는 마지막 야당이 덜 받는 돈이 받을 돈보다 많을 때도 있어요. 그러면 이기고도 돈이 줄어요.",
    ],
  },
};

const page = (id: keyof typeof EXPLAIN): Step => {
  const step = EXPLAIN[id] as Extract<Step, { kind: "explain" }>;
  return { ...step, body: step.body.map(tie) };
};
const quizzes = (group: keyof typeof SCORE_PROBLEMS) =>
  SCORE_PROBLEMS[group].map(quizStep);

export const scoreLesson = (): Lesson =>
  lazyLesson<Lesson>(
    { id: "score", title: "점수 계산", summary: "공약이 높을수록 많이 번다" },
    () => [
      page("win"),
      page("lose"),
      ...quizzes("base"),
      page("share"),
      page("alone"),
      ...quizzes("share"),
      page("double"),
      page("plain"),
      ...quizzes("double"),
      page("coin"),
      ...quizzes("coin"),
      page("short"),
      page("shortRuling"),
      ...quizzes("short"),
      page("uneven"),
      ...quizzes("uneven"),
    ],
  );
