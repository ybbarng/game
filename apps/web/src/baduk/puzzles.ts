/*
 * 바둑 첫 수 배우기 문제(docs/23, docs/25). 9줄 판의 작은 장면이고, 늘 흑(나)이 둔다. 자리는 "D4"처럼 쓴다.
 * 장면은 엔진으로 무작위 판을 만들어 "정답이 하나뿐인 판"을 찾아 골랐고, study.test.ts(잡기)와 life.test.ts(사활)가 모든 문제를 다시 확인한다.
 * - 잡기(단수·축·장문·환격·패): `captureMoves`로 `within`수 안에 노리는 돌을 따내는 첫 수가 정답 하나뿐이고, 더 빨리는 못 따낸다.
 *   환격은 첫 수가 한 점을 내주는 수(`snapbackGain`), 패는 첫 수가 패를 따내는 수(`koRecapturePoint`)다
 * - 사활(두 눈 만들기·눈 빼앗기): `lifeKeyMoves`로 정한 빈 자리 안의 첫 수 가운데 정답이 하나뿐이고,
 *   다른 수는 반대 결과(사는 문제면 잡히고, 잡는 문제면 산다)가 된다(`lifeWrongMovesFail`)
 * - 이름 있는 모양(직삼·곡삼·T자 네 집·오궁도화·뭉친 다섯 집·매화육궁): 무작위가 아니라 모양을 손으로 놓은 사활 문제다.
 *   바깥을 둘러싼 돌은 귀에 한 집씩 두 눈을 가져 벤슨 방법으로 산 돌이다(안쪽 싸움만 남는다)
 * - 긴 축·축머리: 판 끝까지 가는 축이라 `captureMoves`로는 너무 오래 걸린다. 공격을 단수로만 좁힌 축 읽기(`ladderMoves`)로
 *   두 단수 가운데 정답만 축이 되고, 축머리 문제는 축머리 돌을 치우면 다른 쪽 단수도 축이 되는지 본다(ladder.test.ts)
 * - 패로 버티기(팻감 쓰기·팻감 받기): 손으로 놓은 패 모양과 팻감 모양을 판 대칭으로 돌려 놓았다.
 *   `setup`의 수를 먼저 두고 시작해, 같은 판 모양 금지가 실제 판 기록으로 걸린다(ko-fight.test.ts)
 * - 패 잇기: 팻감이 노리는 돌이 패를 지면 잃는 돌보다 적은 판. 손으로 놓은 모양을 판 대칭으로 돌려 놓았다(ko-fight.test.ts)
 * - 축이 막히면 장문: 두 단수 모두 축머리에 막히고 장문 하나로만 잡히는 판. 엔진으로 찾았다(net-blocked.test.ts)
 * - 끝내기(큰 곳부터·선수부터): 다 막힌 판에 끝내기 두 곳만 남긴 판. 엔진으로 찾았고, 두 곳 안에서만 끝까지 읽는
 *   `solveEndgame`으로 정답이 하나뿐인지, 끝내기 크기(`endgameSize`)와 선수인지 본다(endgame.test.ts)
 * - 넓혀서 살기·먹여치기·수상전·네 곳 끝내기(2026-12-08 단원 나누기), 수상전 응용(2026-12-09): 자료와 고른 조건은 puzzles-more.ts
 * 해설은 장면에서 엔진으로 만든다(study-explain.ts). 묶음 첫 문제는 개념을, 뒤 문제는 그 판의 사실을 짚는다.
 */

import { ENDGAME_COMPARE } from "./puzzles-endgame-compare";
import { RACE_EYE_WALLS, RACE_EYES } from "./puzzles-eyes";
import { ENDGAME_FOUR } from "./puzzles-four";
import { ENDGAME_FOUR_REVERSE } from "./puzzles-four-reverse";
import {
  CONNECT_DIES,
  DOUBLE_ATARIS,
  FALSE_EYES,
  NARROWS,
  RACE_APPLIES,
  RACES,
  type Renumbered,
  THROW_INS,
  WIDEN,
} from "./puzzles-more";

/** 잡기 문제의 모양: 단수 방향, 축, 장문, 환격, 패, 긴 축, 축머리, 먹여치기, 양단수, 촉촉수 */
export type CaptureTheme =
  | "atari"
  | "ladder"
  | "net"
  | "snapback"
  | "ko"
  | "long-ladder"
  | "breaker"
  | "blocked-net"
  | "throw-in"
  | "double-atari"
  | "connect-die";

/**
 * 첫 수를 축 읽기(`ladderMoves`)로 확인하는 모양. 나머지는 `captureMoves`로 읽는다.
 * 짧은 축(「축」)은 첫 수를 둘 다로 확인하고, 둘째 수부터는 함께 축 읽기로 판정한다(`isLadder`)
 */
export const LADDER_THEMES: readonly CaptureTheme[] = [
  "long-ladder",
  "breaker",
];

/** 축으로 잡으라고 묻는 문제인가 */
export const isLadder = (puzzle: { readonly theme: CaptureTheme }) =>
  puzzle.theme === "ladder" || LADDER_THEMES.includes(puzzle.theme);

/** 패로 버티기: 팻감 쓰기(패를 따인 쪽), 팻감 받기·패 잇기(패를 따낸 쪽) */
export type KoFightMode = "threat" | "answer" | "connect";

/**
 * 끝내기: 큰 곳부터(후수 둘), 선수부터(선수 하나와 후수 하나),
 * 역끝내기(백의 선수 자리 하나와 후수 둘, 백의 선수를 흑이 먼저 막는다), 양선수(누가 두어도 선수인 자리 하나와 후수 둘),
 * 역끝내기냐 큰 후수냐(백의 선수 자리 하나와 크기가 다른 후수 둘, 역끝내기는 큰 후수보다 작다),
 * 네 곳 끝내기(곳이 넷, 양선수 → 흑의 선수 → 큰 후수 차례와 엔진 정답이 같은 판),
 * 네 곳의 역끝내기(백의 선수 자리 하나와 후수 셋, 역끝내기 + 둘째 후수와 가장 큰 후수 + 셋째 후수를 견준다)
 */
export type EndgameMode =
  | "bigger"
  | "sente"
  | "reverse"
  | "double"
  | "compare"
  | "four"
  | "four-reverse";

/**
 * 수상전 응용(끝까지 두어 따내기)의 첫 수 갈래.
 * block: 백 무리가 넓은 곳으로 나갈 길목(백의 바깥 공배)을 먼저 막는다.
 * cut: 백 무리가 약한 백 돌과 이어 공배를 늘릴 곳(백의 바깥 공배)을 먼저 끊는다.
 * extend: 흑 무리를 약한 흑 돌과 이어 흑 공배를 늘린다(수 늘리기)
 */
export type RaceLead = "block" | "cut" | "extend";

/** 수상전 「유가무가·큰 눈」 문제가 가르치는 개념: 유가무가(눈 있는 쪽만 공동 공배를 제 수로 센다), 큰 눈(네모 네 칸 눈은 5수) */
export type RaceEyeConcept = "yugamuga" | "bigEye";

/** 이름 있는 눈 모양: 직삼, 곡삼, T자 네 집, 오궁도화, 뭉친 다섯 집, 매화육궁 */
export type LifeShape =
  | "straight-three"
  | "bent-three"
  | "pyramid-four"
  | "flower-five"
  | "bulky-five"
  | "rabbity-six";

/** 눈 모양의 이름 */
export const LIFE_SHAPE_NAMES: Record<LifeShape, string> = {
  "straight-three": "직삼",
  "bent-three": "곡삼",
  "pyramid-four": "T자 네 집",
  "flower-five": "오궁도화",
  "bulky-five": "뭉친 다섯 집",
  "rabbity-six": "매화육궁",
};

/**
 * 문제 하나. 늘 흑이 둔다.
 * - capture: 노리는 백 돌(`target`)을 `within`수 안에 따낸다. 첫 수는 정답 하나, 그다음은 남은 수 안에 따내는 수면 맞다
 * - life: 사활. `goal`이 live면 흑 무리(`target`)를 살리고, kill이면 백 무리(`target`)를 잡는다. 첫 수 하나로 푼다
 */
export type BadukPuzzle = {
  id: string;
  black: readonly string[];
  white: readonly string[];
  /** 노리는(또는 살릴) 무리의 돌 하나 */
  target: string;
  /** 첫 정답 자리 */
  solution: string;
} & (
  | {
      kind: "capture";
      theme: CaptureTheme;
      within: number;
      /** 축머리 문제: 축을 깨는 백 돌 자리 */
      breaker?: string;
      /** 축이 막히면 장문: 두 쪽 축을 하나씩 깨는 백 돌 자리 */
      breakers?: readonly string[];
      /** 양단수: 함께 노리는 둘째 백 무리의 돌 하나. 두 무리 가운데 하나를 따내면 푼 것이다 */
      also?: string;
    }
  | {
      /**
       * 패로 버티기. `black`·`white`는 `setup`을 두기 전의 판이고, `setup`을 번갈아 둔 뒤 흑 차례로 시작한다
       * (`setup`의 마지막 수는 늘 백이라, 수가 홀수 개면 백부터 둔다).
       * - threat(팻감 쓰기): 백이 방금 패를 따냈다. 흑은 `solution`(팻감)을 두고, 백이 `reply`로 받으면 `ko`에 되따낸다.
       *   `target`은 팻감이 노리는 백 무리
       * - answer(팻감 받기): 흑이 패를 따냈고, 백이 팻감을 썼다. 흑은 `solution`으로 받는다.
       *   `target`은 백 팻감이 노리는 흑 무리, `ko`는 백이 받은 뒤 되따낼 자리
       * - connect(패 잇기): answer와 같은 판인데 패를 지면 잃는 돌이 더 많다. 흑은 `solution`(= `ko`)에 이어 패를 끝낸다
       */
      kind: "kofight";
      mode: KoFightMode;
      setup: readonly string[];
      ko: string;
      reply?: string;
    }
  | {
      /**
       * 끝내기. 판은 다 막혔고 끝내기 두세 곳(`spots`, 누구 것도 아닌 빈 자리)만 남았다. 그 곳들 안에서만 둔다.
       * - bigger: 둘 다 후수. 큰 곳의 `solution`에 두면 푼 것이다
       * - sente: `solution`은 백을 단수로 만드는 선수. 백이 받으면 남은 곳에 두어 푼다
       * - reverse: `solution`은 백이 두면 흑이 받아야 하는 곳(백의 선수)을 흑이 먼저 막는 후수. 백이 남은 곳에 두면 흑도 남은 곳에 두어 푼다
       * - double: `solution`은 흑이 두어도 백이 두어도 상대가 받아야 하는 곳(양선수). 백이 받으면 남은 곳에 두어 푼다
       * - compare: `solution`은 역끝내기(백의 선수 자리를 막는 곳)나 큰 후수. 역끝내기 + 작은 후수가 큰 후수보다 크면 역끝내기다.
       *   첫 수로 푼다. `line`은 정답부터 두 편이 끝까지 가장 좋게 둔 수순이다(끝까지 읽은 기록 endgame-checked.json과 같다)
       */
      kind: "endgame";
      mode: EndgameMode;
      spots: readonly (readonly string[])[];
      line?: readonly string[];
      /** 네 곳 끝내기: 곳마다, 거기부터 두면 정답보다 몇 점 손해인지(정답인 곳은 0). 읽은 기록 endgame-checked.json과 같다 */
      losses?: readonly number[];
    }
  | {
      kind: "life";
      goal: "live" | "kill";
      /** 사활을 읽는 빈 자리(둘러싸인 안쪽) */
      area: readonly string[];
      /** 이름 있는 눈 모양 문제면 그 모양 */
      shape?: LifeShape;
      /** 넓혀서 살기: 정답이 지금 흑이 둘러싼 눈 자리 밖(1선)이라 눈 자리를 넓힌다 */
      widen?: boolean;
      /** 좁혀서 잡기: 정답이 백이 둘러싼 눈 자리 밖(1선)이라, 백이 넓힐 길목을 먼저 막아 눈 자리를 좁힌다 */
      narrow?: boolean;
      /** 옥집: 정답을 두면 백의 눈 모양 빈 자리 하나가 둘레 백 돌이 끊긴 옥집이 된다 */
      falseEye?: boolean;
    }
  | {
      /**
       * 수상전: 흑 무리(`mine`)와 백 무리(`target`)가 맞붙어 서로 활로를 메운다. 둘 다 눈이 둘이 아니고,
       * 둘레 돌은 `area` 밖에 활로가 있어 잡히지 않는다. 흑이 먼저 두어 백을 따내는 첫 수(`solution`)가 하나뿐이고,
       * 다른 수(쉬기 포함)를 두면 백이 먼저 흑 무리를 따낸다. 첫 수 하나로 푼다
       */
      kind: "race";
      area: readonly string[];
      mine: string;
      /**
       * 끝까지 두어 따내기(수상전 응용): 첫 수 뒤에도 백이 가장 오래 버티게 받고, 흑이 백 무리를 따낼 때까지 둔다.
       * 값은 첫 수의 갈래다(`RaceLead`)
       */
      playOut?: RaceLead;
      /**
       * 유가무가·큰 눈: 먼저 흑 수·백 수·누가 따내나를 고르는 판단 문제이고, 흑이 따내는 판이면 이어서 끝까지 두어 따낸다.
       * `concept`는 그 문제가 가르치는 개념이다
       */
      eyes?: { concept: RaceEyeConcept };
    }
);

export interface BadukPuzzleSet {
  id: string;
  title: string;
  summary: string;
  puzzles: readonly BadukPuzzle[];
}

type RawCapture = Renumbered & {
  black: string[];
  white: string[];
  target: string;
  solution: string;
  within: number;
  breaker?: string;
  breakers?: string[];
  also?: string;
};
type RawEndgame = {
  /** 판을 바꾼 문제의 새 번호. 없으면 묶음에서의 차례로 정한다 */
  id?: string;
  black: string[];
  white: string[];
  spots: string[][];
  solution: string;
  /** 끝까지 가장 좋게 둔 수순(「역끝내기냐 큰 후수냐」만) */
  line?: string[];
  /** 곳마다 거기부터 둘 때의 손해(「네 곳 끝내기」만) */
  losses?: number[];
};
type RawKoFight = {
  black: string[];
  white: string[];
  setup: string[];
  ko: string;
  target: string;
  solution: string;
  reply?: string;
};
type RawLife = {
  black: string[];
  white: string[];
  target: string;
  area: string[];
  solution: string;
};
type RawRace = RawLife & { mine: string };

const ATARI: readonly RawCapture[] = [
  {
    black: ["G3", "H2", "F1", "H1"],
    white: ["G2"],
    target: "G2",
    solution: "F2",
    within: 2,
  },
  {
    black: ["E9", "G9", "G8", "F7"],
    white: ["F8"],
    target: "F8",
    solution: "E8",
    within: 2,
  },
  {
    black: ["C8", "D7", "B6", "D6"],
    white: ["C7"],
    target: "C7",
    solution: "B7",
    within: 2,
  },
  {
    black: ["B6", "A5", "A4", "C4"],
    white: ["B5"],
    target: "B5",
    solution: "C5",
    within: 2,
  },
  {
    black: ["G6", "H6", "J6", "H4"],
    white: ["H5"],
    target: "H5",
    solution: "G5",
    within: 2,
  },
  {
    black: ["F5", "G5", "E4", "G3"],
    white: ["F4", "F2"],
    target: "F4",
    solution: "F3",
    within: 2,
  },
  {
    black: ["H3", "J3", "G2"],
    white: ["H2", "J2"],
    target: "H2",
    solution: "H1",
    within: 2,
  },
  {
    black: ["E2", "G2", "E1"],
    white: ["G3", "F2"],
    target: "F2",
    solution: "F3",
    within: 2,
  },
];

const NETS: readonly RawCapture[] = [
  {
    black: ["B9", "C9", "A8", "A7"],
    white: ["B8"],
    target: "B8",
    solution: "C7",
    within: 3,
  },
  {
    black: ["E9", "F9", "D8", "D7"],
    white: ["E8"],
    target: "E8",
    solution: "F7",
    within: 3,
  },
  // 수가 적은 문제부터. 앞 문제와 △ 돌에서 본 정답 방향이 같은 곳이 늘지 않게 놓고, 모양이 다른 9번을 끝에 둔다
  {
    no: 4,
    black: ["A4", "A3", "B2", "C2"],
    white: ["B3"],
    target: "B3",
    solution: "C4",
    within: 3,
  },
  {
    no: 3,
    black: ["J4", "J3", "G2", "H2"],
    white: ["H3", "E1"],
    target: "H3",
    solution: "G4",
    within: 3,
  },
  {
    no: 6,
    black: ["C3", "C2", "C1", "D1"],
    white: ["D2"],
    target: "D2",
    solution: "E3",
    within: 4,
  },
  {
    no: 5,
    black: ["D9", "E9", "E8", "E7"],
    white: ["D8", "E5"],
    target: "D8",
    solution: "C7",
    within: 4,
  },
  {
    no: 8,
    black: ["D3", "D2", "D1", "E1"],
    white: ["A6", "E2"],
    target: "E2",
    solution: "F3",
    within: 4,
  },
  {
    // 2027-01-02 바꿈: 예전 판은 정답 뒤에 백이 떨어진 두 돌을 이으면 잡는 길을 찾지 못했다
    no: 9,
    black: ["G8", "H8", "F7", "J7", "J5"],
    white: ["G7", "H7", "H5"],
    target: "G7",
    solution: "G5",
    within: 4,
  },
];

const LADDERS: readonly RawCapture[] = [
  {
    black: ["D5", "B4", "D4"],
    white: ["C4"],
    target: "C4",
    solution: "C3",
    within: 5,
  },
  {
    black: ["F8", "F6", "G6"],
    white: ["F7"],
    target: "F7",
    solution: "E7",
    within: 5,
  },
  {
    black: ["E5", "F4", "F3"],
    white: ["G7", "F5", "E4"],
    target: "E4",
    solution: "D4",
    within: 6,
  },
  {
    black: ["F6", "G6", "E5"],
    white: ["B6", "J6", "F5"],
    target: "F5",
    solution: "F4",
    within: 6,
  },
  {
    // 2027-01-02 바꿈: C6이 비어 있으면 F3으로 몰아도 아홉 수짜리 축이 되어 답이 둘이었다
    no: 6,
    black: ["F4", "D3", "E2"],
    white: ["C6", "E3", "J2"],
    target: "E3",
    solution: "E4",
    within: 5,
  },
];

/** 환격: 첫 수로 한 점을 내주고, 백이 따내면 같은 자리에 다시 두어 더 많이 되따낸다 */
const SNAPBACKS: readonly RawCapture[] = [
  {
    black: ["A7", "B7", "C8"],
    white: ["A8", "A9", "C9", "D9"],
    target: "A8",
    solution: "B9",
    within: 2,
  },
  {
    black: ["B3", "C2", "D1"],
    white: ["A3", "B2", "B1", "C1"],
    target: "B1",
    solution: "A2",
    within: 2,
  },
  {
    black: ["G2", "H3", "J4"],
    white: ["F1", "G1", "J1", "J2", "J3"],
    target: "J1",
    solution: "H1",
    within: 2,
  },
  {
    black: ["F3", "G2", "D1", "G1"],
    white: ["E3", "D2", "F2", "F1"],
    target: "F2",
    solution: "E2",
    within: 2,
  },
  {
    black: ["E9", "G7", "H9", "H8"],
    white: ["E8", "F7", "G9", "G8"],
    target: "G9",
    solution: "F8",
    within: 2,
  },
  {
    black: ["D4", "C3", "C5", "B3", "B6", "A3"],
    white: ["C4", "B4", "B5", "A6", "A7"],
    target: "C4",
    solution: "A5",
    within: 2,
  },
  {
    black: ["J7", "H7", "G7", "F8"],
    white: ["J8", "H8", "J9", "H9", "F9", "E9"],
    target: "J8",
    solution: "G9",
    within: 2,
  },
  {
    black: ["E4", "F5", "G2", "G5", "H3", "H4"],
    white: ["E3", "F2", "G3", "G4"],
    target: "G3",
    solution: "F3",
    within: 2,
  },
];

/** 패: 첫 수로 패를 따내며 단수. 백은 같은 판 모양 금지로 바로 되따낼 수 없다 */
const KOS: readonly RawCapture[] = [
  {
    black: ["A5", "B6", "B8"],
    white: ["A6", "B7", "A8"],
    target: "A8",
    solution: "A7",
    within: 2,
  },
  {
    black: ["D8", "C7", "B8"],
    white: ["D9", "C8", "B9"],
    target: "B9",
    solution: "C9",
    within: 2,
  },
  {
    black: ["F9", "G8", "H7"],
    white: ["G9", "H8", "J9"],
    target: "H8",
    solution: "H9",
    within: 2,
  },
  {
    black: ["E5", "F6", "G5", "G3", "H5", "H3"],
    white: ["E4", "F5", "F3", "G4"],
    target: "G4",
    solution: "F4",
    within: 2,
  },
  {
    black: ["E6", "E4", "D6", "D4", "C3", "B4"],
    white: ["D5", "C6", "C4", "B5"],
    target: "D5",
    solution: "C5",
    within: 2,
  },
  {
    black: ["F1", "H2", "H4", "J5"],
    white: ["G1", "H3", "J1", "J2", "J4"],
    target: "J1",
    solution: "J3",
    within: 2,
  },
  {
    black: ["A6", "B6", "C6", "B7", "D7", "D8", "C9"],
    white: ["A7", "C7", "B8", "C8", "A9"],
    target: "C7",
    solution: "A8",
    within: 2,
  },
  {
    black: ["D7", "C9", "C8", "C6", "B8", "B5"],
    white: ["C7", "B9", "B7", "B6", "A8", "A7"],
    target: "C7",
    solution: "A9",
    within: 2,
  },
];

/**
 * 긴 축: 판 끝까지 몰아 잡는다. 두 활로 가운데 한쪽 단수만 축이 된다(다른 쪽은 백이 넓은 쪽으로 뻗어 활로가 셋).
 * `within`은 백이 가장 오래 버틸 때 흑이 둘 수다
 */
const LONG_LADDERS: readonly RawCapture[] = [
  {
    black: ["B6", "B7", "D7"],
    white: ["C7"],
    target: "C7",
    solution: "C8",
    within: 12,
  },
  {
    black: ["G3", "G1", "F1"],
    white: ["G2"],
    target: "G2",
    solution: "H2",
    within: 12,
  },
  {
    black: ["D3", "C3", "C5"],
    white: ["C4"],
    target: "C4",
    solution: "B4",
    within: 11,
  },
  {
    black: ["F8", "G7", "G6"],
    white: ["F7"],
    target: "F7",
    solution: "E7",
    within: 11,
  },
  {
    black: ["F5", "F7", "E7"],
    white: ["F6"],
    target: "F6",
    solution: "G6",
    within: 10,
  },
];

/**
 * 축머리: 두 활로 어느 쪽 단수도 축이 되는 모양인데, 한쪽 길 끝에 백 돌(축머리)이 있다.
 * 그쪽으로 몰면 백이 축머리와 이어져 빠져나가니, 축머리를 피하는 쪽에서 몬다
 */
const BREAKERS: readonly RawCapture[] = [
  {
    black: ["C5", "D7", "E6"],
    white: ["D6", "G3"],
    target: "D6",
    breaker: "G3",
    solution: "D5",
    within: 6,
  },
  {
    black: ["C4", "D5", "E3"],
    white: ["D4", "C1"],
    target: "D4",
    breaker: "C1",
    solution: "D3",
    within: 10,
  },
  {
    black: ["D3", "C4", "E5"],
    white: ["D4", "G3"],
    target: "D4",
    breaker: "G3",
    solution: "E4",
    within: 7,
  },
  {
    black: ["C7", "E6", "D5"],
    white: ["D6", "A5"],
    target: "D6",
    breaker: "A5",
    solution: "C6",
    within: 6,
  },
  {
    black: ["E3", "G4", "F5"],
    white: ["F4", "G1"],
    target: "F4",
    breaker: "G1",
    solution: "F3",
    within: 10,
  },
];

/**
 * 축이 막히면 장문: 백 돌의 두 활로 어느 쪽에서 단수를 쳐도 길에 백 돌(축머리)이 있어 축이 깨진다(축머리를 하나씩 치우면 그쪽 축이 된다).
 * 바로 단수 치지 않고 한 칸 떨어져 막는 장문 하나로만 잡힌다. 엔진으로 찾은 서로 다른 모양 넷(변 가까이 흑 다섯 점, 가운데 흑 여섯 점,
 * 귀의 흑 여섯 점, 가운데 흑 다섯 점)을 판 대칭으로 둘씩 돌려 놓았다(net-blocked.test.ts가 모양 수를 센다)
 */
const BLOCKED_NETS: readonly RawCapture[] = [
  {
    black: ["E8", "F8", "G8", "H7", "H6"],
    white: ["G7", "B5", "H5"],
    target: "G7",
    breakers: ["B5", "H5"],
    solution: "F6",
    within: 3,
  },
  {
    black: ["D6", "E6", "F6", "G6", "G5", "F3"],
    white: ["F5", "D4", "F2"],
    target: "F5",
    breakers: ["D4", "F2"],
    solution: "E4",
    within: 3,
  },
  {
    black: ["J3", "J2", "F1", "G1", "H1", "J1"],
    white: ["H2", "D3", "D9"],
    target: "H2",
    breakers: ["D3", "D9"],
    solution: "G3",
    within: 3,
  },
  {
    black: ["F5", "C4", "F4", "E3", "E2"],
    white: ["E4", "C3", "B5"],
    target: "E4",
    breakers: ["C3", "B5"],
    solution: "D5",
    within: 3,
  },
  {
    black: ["E2", "D2", "C2", "B3", "B4"],
    white: ["C3", "H5", "B5"],
    target: "C3",
    breakers: ["H5", "B5"],
    solution: "D4",
    within: 3,
  },
  {
    black: ["D4", "D5", "D6", "D7", "E7", "G6"],
    white: ["E6", "F4", "H6"],
    target: "E6",
    breakers: ["F4", "H6"],
    solution: "F5",
    within: 3,
  },
  {
    black: ["C9", "B9", "A6", "A7", "A8", "A9"],
    white: ["B8", "C4", "J4"],
    target: "B8",
    breakers: ["C4", "J4"],
    solution: "C7",
    within: 3,
  },
  {
    black: ["E6", "D3", "D6", "C5", "B5"],
    white: ["D5", "C3", "E2"],
    target: "D5",
    breakers: ["C3", "E2"],
    solution: "E4",
    within: 3,
  },
];

/**
 * 팻감 쓰기: 백이 방금 `setup`으로 패를 따냈다. 흑이 `ko`에 바로 되따내면 같은 판 모양이 되어 둘 수 없다.
 * 흑은 다른 곳에서 백 두 점을 단수로 만드는 팻감을 쓰고(판에 단수가 되는 수는 이것 하나), 백이 이어 받으면 되따낸다
 */
const KO_THREATS: readonly RawKoFight[] = [
  {
    black: ["D7", "C6", "D5", "E6", "H3", "H4"],
    white: ["E7", "F6", "E5", "J3", "J4", "H5", "J6"],
    setup: ["D6"],
    ko: "E6",
    target: "J3",
    solution: "J2",
    reply: "J5",
  },
  {
    black: ["G9", "F8", "E9", "B3", "B4"],
    white: ["D9", "E8", "A3", "A4", "B5", "A6"],
    setup: ["F9"],
    ko: "E9",
    target: "A3",
    solution: "A2",
    reply: "A5",
  },
  {
    black: ["D3", "C4", "D5", "E4", "H6", "H5"],
    white: ["E3", "F4", "E5", "J6", "J5", "H4", "J3"],
    setup: ["D4"],
    ko: "E4",
    target: "J6",
    solution: "J7",
    reply: "J4",
  },
  {
    black: ["J3", "H4", "J5", "E8", "F8"],
    white: ["J6", "H5", "E9", "F9", "G8", "H9"],
    setup: ["J4"],
    ko: "J5",
    target: "E9",
    solution: "D9",
    reply: "G9",
  },
  {
    black: ["G6", "F7", "E6", "F5", "D2", "E2"],
    white: ["G5", "F4", "E5", "D1", "E1", "F2", "G1"],
    setup: ["F6"],
    ko: "F5",
    target: "D1",
    solution: "C1",
    reply: "F1",
  },
  {
    black: ["A3", "B4", "A5", "F8", "E8"],
    white: ["A6", "B5", "F9", "E9", "D8", "C9"],
    setup: ["A4"],
    ko: "A5",
    target: "F9",
    solution: "G9",
    reply: "D9",
  },
];

/**
 * 팻감 받기: 흑이 `setup` 첫 수로 패를 따냈고, 백이 둘째 수로 흑 두 점을 단수로 만드는 팻감을 썼다.
 * 노림받은 돌(두 점)이 패(한 점)보다 많으니 받는다. 살리는 수는 하나뿐이다
 */
const KO_ANSWERS: readonly RawKoFight[] = [
  {
    black: ["F7", "G6", "F5", "A4", "A5", "B6", "A7"],
    white: ["E7", "D6", "E5", "F6", "B4", "B5"],
    setup: ["E6", "A3"],
    ko: "F6",
    target: "A4",
    solution: "A6",
  },
  {
    black: ["C1", "D2", "J7", "J6", "H5", "J4"],
    white: ["F1", "E2", "D1", "H7", "H6"],
    setup: ["E1", "J8"],
    ko: "D1",
    target: "J7",
    solution: "J5",
  },
  {
    black: ["C4", "D3", "E4", "E9", "D9", "C8", "B9"],
    white: ["C5", "D6", "E5", "D4", "E8", "D8"],
    setup: ["D5", "F9"],
    ko: "D4",
    target: "E9",
    solution: "C9",
  },
  {
    black: ["J7", "H6", "D1", "E1", "F2", "G1"],
    white: ["J4", "H5", "J6", "D2", "E2"],
    setup: ["J5", "C1"],
    ko: "J6",
    target: "D1",
    solution: "F1",
  },
  {
    black: ["C6", "D7", "E6", "G1", "F1", "E2", "D1"],
    white: ["C5", "D4", "E5", "D6", "G2", "F2"],
    setup: ["D5", "H1"],
    ko: "D6",
    target: "G1",
    solution: "E1",
  },
  {
    black: ["G1", "F2", "A5", "A4", "B3", "A2"],
    white: ["D1", "E2", "F1", "B5", "B4"],
    setup: ["E1", "A6"],
    ko: "F1",
    target: "A5",
    solution: "A3",
  },
];

/**
 * 패 잇기: 팻감 받기와 같은 흐름(흑이 패를 따냈고, 백이 팻감을 썼다)인데, 패를 지면 잃는 돌이 팻감이 노리는 돌보다 많다.
 * 패에 걸린 흑 한 점 옆의 흑 돌(한두 점)은 백이 되따내면 함께 단수가 되고 달아날 길이 없다. 흑은 패를 이어 끝낸다
 */
const KO_CONNECTS: readonly RawKoFight[] = [
  {
    black: ["B1", "C2", "C3", "D3", "J6", "H7", "J8"],
    white: ["C1", "A2", "B2", "B3", "D2", "E1", "E2", "H6", "H5"],
    setup: ["D1", "J5"],
    ko: "C1",
    target: "J6",
    solution: "C1",
  },
  {
    black: ["J2", "H3", "G3", "G4", "D9", "C8", "B9"],
    white: ["J3", "H1", "H2", "G2", "H4", "J5", "H5", "D8", "E8"],
    setup: ["J4", "E9"],
    ko: "J3",
    target: "D9",
    solution: "J3",
  },
  {
    black: ["H9", "G8", "G7", "F7", "A4", "B3", "A2"],
    white: ["G9", "J8", "H8", "H7", "F8", "E9", "E8", "B4", "B5"],
    setup: ["F9", "A5"],
    ko: "G9",
    target: "A4",
    solution: "G9",
  },
  {
    black: ["J1", "H1", "G2", "G3", "F3", "A6", "A7", "B8"],
    white: ["G1", "J3", "H2", "H3", "F2", "E1", "E2", "B6", "B7"],
    setup: ["F1", "A5"],
    ko: "G1",
    target: "A6",
    solution: "G1",
  },
  {
    black: ["A9", "B9", "C8", "C7", "D7", "J4", "J3", "H2"],
    white: ["C9", "A7", "B8", "B7", "D8", "E9", "E8", "H4", "H3"],
    setup: ["D9", "J5"],
    ko: "C9",
    target: "J4",
    solution: "C9",
  },
  {
    black: ["J9", "J8", "H7", "G7", "G6", "D1", "C1", "B2"],
    white: ["J7", "G9", "H8", "G8", "H6", "J5", "H5", "D2", "C2"],
    setup: ["J6", "E1"],
    ko: "J7",
    target: "D1",
    solution: "J7",
  },
];

/**
 * 끝내기 큰 곳부터: 흑 땅과 백 땅 사이가 다 막혔고, 끝내기 두 곳(`spots`)만 남았다. 둘 다 후수다(endgame.test.ts).
 * 1번은 엔진으로 찾은 판이다. 옛 2·4·5번은 숨은 선수나 처음부터 잡히는 돌이 있던 판이라, 끊기는 자리를 돌로 이은 새 판으로
 * 바꾸고 번호를 새로 붙였다(endgame-cut.test.ts, docs/25). 옛 3번도 같은 까닭으로 9번이 되었다.
 * 9·12~14번은 표시된 곳의 돌 말고는 모두 산 돌이라 판 전체를 끝까지 읽었다(endgame-whole-suite.ts). 9번은 따내는 곳이 작은 쪽이다.
 * 14번(옛 8번 자리)은 두 곳에 걸린 돌이 한 점씩이라, 빈 점까지 세어야 어느 쪽이 큰지 안다.
 * 12·13번은 큰 곳이 작은 곳보다 안쪽이고, 둔 수로 바로 따내지 않는다(12번은 내 두 점을 살리고 13번은 백 두 점을 잡는다). 옛 6·7번
 * 자리이며, 크기를 세지 않고 가장자리나 따내는 곳만 보고 고르는 것을 막으려고 바꿨다(endgame.test.ts의 요령 시험)
 */
const ENDGAME_BIGGER: readonly RawEndgame[] = [
  {
    black: [
      "C9",
      "C8",
      "D8",
      "E8",
      "C7",
      "D7",
      "D6",
      "D5",
      "D4",
      "C3",
      "D3",
      "C2",
      "D2",
      "D1",
      "E1",
    ],
    white: [
      "D9",
      "F9",
      "F8",
      "E7",
      "G7",
      "E6",
      "E5",
      "E4",
      "E3",
      "F2",
      "G2",
      "F1",
    ],
    spots: [["E9"], ["E2"]],
    solution: "E9",
  },
  {
    id: "endgame-bigger-14",
    black: [
      "D9",
      "E9",
      "A8",
      "B8",
      "C8",
      "D8",
      "C7",
      "D7",
      "F7",
      "D6",
      "E6",
      "A5",
      "B5",
      "C5",
      "D5",
      "E5",
      "D4",
      "A3",
      "B3",
      "C3",
      "F3",
      "G3",
      "A2",
      "B2",
      "C2",
      "D2",
      "E2",
      "G2",
      "J2",
      "A1",
      "B1",
      "D1",
      "E1",
      "H1",
    ],
    white: [
      "F9",
      "E8",
      "F8",
      "G8",
      "H8",
      "J8",
      "G7",
      "J7",
      "F6",
      "H6",
      "F5",
      "G5",
      "J5",
      "E4",
      "F4",
      "G4",
      "H4",
      "J4",
      "D3",
      "E3",
      "H3",
      "J3",
    ],
    spots: [["E7"], ["H2"]],
    solution: "H2",
  },
  {
    id: "endgame-bigger-12",
    black: [
      "H9",
      "G9",
      "F9",
      "D9",
      "C9",
      "J8",
      "H8",
      "E8",
      "D8",
      "C8",
      "A8",
      "J7",
      "H7",
      "G7",
      "F7",
      "E7",
      "D7",
      "C7",
      "B7",
      "A7",
      "G6",
      "F6",
      "E6",
      "D6",
      "C6",
      "B6",
      "A6",
      "H5",
      "G5",
      "A5",
      "F3",
      "F2",
    ],
    white: [
      "H6",
      "J5",
      "F5",
      "E5",
      "D5",
      "C5",
      "B5",
      "J4",
      "H4",
      "E4",
      "D4",
      "C4",
      "B4",
      "A4",
      "H3",
      "E3",
      "B3",
      "A3",
      "J2",
      "H2",
      "G2",
      "E2",
      "D2",
      "C2",
      "B2",
      "H1",
      "F1",
      "D1",
      "B1",
    ],
    spots: [["J6"], ["G4", "F4", "G3"]],
    solution: "G4",
  },
  {
    id: "endgame-bigger-13",
    black: [
      "A9",
      "A7",
      "A4",
      "A3",
      "A2",
      "A1",
      "B9",
      "B8",
      "B7",
      "B6",
      "B5",
      "B4",
      "B3",
      "C8",
      "C7",
      "C3",
      "C2",
      "D7",
      "D4",
      "D3",
      "E8",
      "E7",
      "E5",
      "E4",
      "E3",
    ],
    white: [
      "B2",
      "B1",
      "C5",
      "C4",
      "C1",
      "D2",
      "D1",
      "E9",
      "E6",
      "E2",
      "F9",
      "F8",
      "F7",
      "F6",
      "F5",
      "F4",
      "F3",
      "F1",
      "G8",
      "G6",
      "G5",
      "G3",
      "G2",
      "H8",
      "H7",
      "H6",
      "H5",
      "H3",
      "H1",
      "J8",
      "J6",
      "J5",
      "J3",
      "J2",
    ],
    spots: [
      ["C9", "D9", "D8"],
      ["C6", "D6", "D5"],
    ],
    solution: "D6",
  },
  {
    id: "endgame-bigger-9",
    black: [
      "D9",
      "E9",
      "G9",
      "G8",
      "F7",
      "G7",
      "E6",
      "F6",
      "G6",
      "H6",
      "J6",
      "E5",
      "F5",
      "F4",
      "G4",
      "G3",
      "H3",
      "J3",
      "E2",
      "F2",
      "G2",
      "F1",
      "G1",
      "H1",
      "J1",
    ],
    white: [
      "C9",
      "C8",
      "D8",
      "E8",
      "F8",
      "C7",
      "D7",
      "E7",
      "A6",
      "B6",
      "C6",
      "D6",
      "D5",
      "D4",
      "E4",
      "A3",
      "B3",
      "C3",
      "D3",
      "F3",
      "C2",
      "D2",
      "A1",
      "B1",
      "C1",
      "D1",
      "E1",
    ],
    spots: [["F9"], ["E3"]],
    solution: "F9",
  },
];

/**
 * 끝내기 선수부터: 한 곳은 백 돌을 단수로 만드는 선수(크기는 다른 곳보다 작거나 같다), 다른 곳은 후수다. 처음 판에는 단수인 돌이 없다.
 * 흑 벽에 붙은 백 돌(한 점에서 세 점)의 활로 둘 가운데 하나가 누구 것도 아닌 빈 점이고, 다른 하나는 백 집이다.
 * 흑이 빈 점에 두면 단수, 백은 자기 집 쪽에 이어 받는다. 후수 곳은 빈 점 하나(2점). 9~15번은 판 전체를 끝까지 읽은 판이다
 * (endgame-whole-suite.ts).
 * 옛 4·8번은 후수라던 곳에 흑이 두어도 백 한 점이 끊기는 선수라 정답이 둘이었고, 옛 2·6번은 표시되지 않은 자리에 흑 한 점을 먼저 버리고
 * 정답을 두어도 점수가 같았다. 옛 3·5·7번은 틀린 판이 아니지만 선수 곳이 늘 판 안쪽이라, 맨 끝 줄만 피해도 맞혔다. 13~15번은 선수
 * 곳이 맨 끝 줄이다
 */
const ENDGAME_SENTE: readonly RawEndgame[] = [
  {
    black: [
      "D9",
      "E9",
      "D8",
      "D7",
      "D6",
      "D5",
      "D4",
      "D3",
      "E3",
      "D2",
      "E2",
      "D1",
      "E1",
    ],
    white: ["F9", "F8", "E7", "F7", "E6", "F6", "F5", "E4", "F3", "F2", "F1"],
    spots: [["E8"], ["E5"]],
    solution: "E5",
  },
  {
    id: "endgame-sente-12",
    black: [
      "A9",
      "D9",
      "E9",
      "G9",
      "A8",
      "D8",
      "E8",
      "G8",
      "A7",
      "D7",
      "E7",
      "G7",
      "A6",
      "B6",
      "C6",
      "D6",
      "E6",
      "F6",
      "G6",
      "H6",
      "J6",
      "B5",
      "D5",
      "E5",
      "G5",
      "H5",
      "J5",
    ],
    white: [
      "C5",
      "F5",
      "A4",
      "B4",
      "C4",
      "D4",
      "E4",
      "F4",
      "G4",
      "J4",
      "B3",
      "D3",
      "E3",
      "G3",
      "H3",
      "B2",
      "C2",
      "D2",
      "E2",
      "G2",
      "J2",
      "B1",
      "D1",
      "E1",
      "G1",
      "H1",
    ],
    spots: [["A5"], ["H4"]],
    solution: "H4",
  },
  {
    id: "endgame-sente-13",
    black: [
      "E9",
      "B8",
      "C8",
      "D8",
      "E8",
      "A7",
      "B7",
      "E7",
      "F7",
      "B6",
      "E6",
      "F6",
      "B5",
      "E5",
      "F5",
      "C4",
      "D4",
      "E4",
      "C3",
      "D3",
      "A2",
      "B2",
      "C2",
      "D2",
      "E2",
      "E1",
    ],
    white: [
      "G9",
      "F8",
      "H8",
      "J8",
      "G7",
      "H7",
      "G6",
      "G5",
      "F4",
      "G4",
      "H4",
      "J4",
      "F3",
      "G3",
      "F2",
      "G2",
      "H2",
      "J2",
      "F1",
    ],
    spots: [["F9"], ["E3"]],
    solution: "F9",
  },
  {
    id: "endgame-sente-9",
    black: [
      "F9",
      "F8",
      "F7",
      "G7",
      "H7",
      "J7",
      "F6",
      "F5",
      "F4",
      "G4",
      "H4",
      "J4",
      "F3",
      "F2",
      "F1",
      "G1",
      "H1",
      "J1",
    ],
    white: [
      "D9",
      "D8",
      "E8",
      "A7",
      "B7",
      "C7",
      "D7",
      "E7",
      "D6",
      "E6",
      "D5",
      "E5",
      "A4",
      "B4",
      "C4",
      "D4",
      "E4",
      "D3",
      "E3",
      "A2",
      "B2",
      "C2",
      "D2",
      "E1",
    ],
    spots: [["E2"], ["E9"]],
    solution: "E2",
  },
  {
    id: "endgame-sente-15",
    black: [
      "C9",
      "D9",
      "E9",
      "C8",
      "D8",
      "B7",
      "C7",
      "D7",
      "B6",
      "D6",
      "A5",
      "B5",
      "C5",
      "B4",
      "C4",
      "B3",
      "C3",
      "B2",
      "B1",
    ],
    white: [
      "F9",
      "F8",
      "G8",
      "H8",
      "E7",
      "H7",
      "E6",
      "H6",
      "J6",
      "D5",
      "G5",
      "H5",
      "D4",
      "F4",
      "G4",
      "D3",
      "E3",
      "F3",
      "H3",
      "C2",
      "E2",
      "F2",
      "G2",
      "J2",
      "D1",
      "G1",
      "H1",
    ],
    spots: [["E8"], ["C1"]],
    solution: "C1",
  },
  {
    id: "endgame-sente-11",
    black: [
      "A9",
      "B9",
      "C9",
      "D9",
      "D8",
      "A7",
      "B7",
      "C7",
      "A6",
      "B6",
      "C6",
      "D6",
      "D5",
      "D4",
      "A3",
      "B3",
      "C3",
      "D3",
      "E3",
      "F3",
      "A2",
      "B2",
      "C2",
      "D2",
      "E2",
      "F2",
      "B1",
      "C1",
      "D1",
    ],
    white: [
      "F9",
      "E8",
      "F8",
      "G8",
      "H8",
      "J8",
      "D7",
      "E7",
      "F7",
      "E6",
      "F6",
      "E5",
      "F5",
      "G5",
      "H5",
      "J5",
      "E4",
      "F4",
      "G4",
      "H4",
      "J4",
      "G3",
      "H3",
      "J3",
      "H2",
      "J2",
      "E1",
      "F1",
      "G1",
    ],
    spots: [["E9"], ["G2"]],
    solution: "G2",
  },
  {
    id: "endgame-sente-14",
    black: [
      "C9",
      "C8",
      "C7",
      "D7",
      "A6",
      "B6",
      "C6",
      "D6",
      "C5",
      "D5",
      "B4",
      "C4",
      "D4",
      "E4",
      "B3",
      "E3",
      "B2",
      "E2",
      "B1",
      "E1",
      "F1",
    ],
    white: [
      "E9",
      "H9",
      "D8",
      "F8",
      "G8",
      "H8",
      "E7",
      "H7",
      "J7",
      "E6",
      "F6",
      "G6",
      "E5",
      "H5",
      "J5",
      "F4",
      "G4",
      "H4",
      "G3",
      "H3",
      "F2",
      "G2",
      "G1",
    ],
    spots: [["D9"], ["F3"]],
    solution: "D9",
  },
  {
    id: "endgame-sente-10",
    black: [
      "D9",
      "D8",
      "A7",
      "B7",
      "C7",
      "D7",
      "D6",
      "D5",
      "A4",
      "B4",
      "C4",
      "D4",
      "D3",
      "D2",
      "A1",
      "B1",
      "C1",
      "D1",
    ],
    white: [
      "E9",
      "F8",
      "G8",
      "H8",
      "J8",
      "E7",
      "F7",
      "E6",
      "F6",
      "E5",
      "F5",
      "G5",
      "H5",
      "J5",
      "E4",
      "F4",
      "E3",
      "F3",
      "E2",
      "F2",
      "G2",
      "H2",
      "J2",
      "F1",
    ],
    spots: [["E8"], ["E1"]],
    solution: "E8",
  },
];

/**
 * 역끝내기: 끝내기 세 곳이 모두 2점짜리 후수인데, 그 가운데 한 곳은 백이 두면 흑 한 점이 단수가 되어 흑이 받아야 하는 곳(백의 선수)이다.
 * 흑이 그곳을 먼저 막으면(후수) 백이 한 곳, 흑이 남은 곳을 둬 흑이 두 곳을 가진다. 다른 곳부터 두면 백이 그곳에 선수로 두고 남은 곳까지 가져간다.
 * 흑 벽·경계 줄·백 벽의 9줄 판에 조각(빈 점 하나인 후수, 흑 벽 구멍 옆의 약한 흑 한 점)을 쌓아 무작위로 만든 판에서 엔진으로 찾았다.
 * 처음 판에 단수인 돌은 없다. 판 대칭으로 돌려 놓았다(endgame.test.ts가 정답 하나뿐·모양 수를 본다)
 */
const ENDGAME_REVERSE: readonly RawEndgame[] = [
  {
    black: ["C9", "C8", "D8", "C7", "C6", "D5", "C4", "C3", "C2", "C1"],
    white: [
      "E9",
      "E8",
      "D7",
      "E7",
      "E6",
      "E5",
      "D4",
      "E4",
      "E3",
      "D2",
      "E2",
      "D1",
      "E1",
    ],
    spots: [["D9"], ["D6"], ["D3"]],
    solution: "D6",
  },
  {
    black: ["F9", "F8", "E7", "F6", "F5", "F4", "F3", "F2", "F1"],
    white: [
      "D9",
      "E9",
      "D8",
      "E8",
      "D7",
      "D6",
      "D5",
      "E5",
      "D4",
      "E4",
      "D3",
      "D2",
      "E2",
      "D1",
    ],
    spots: [["E6"], ["E3"], ["E1"]],
    solution: "E6",
  },
  {
    black: ["A6", "B6", "C6", "D6", "E6", "F6", "H6", "J6", "E5", "G5"],
    white: [
      "A5",
      "C5",
      "H5",
      "J5",
      "A4",
      "B4",
      "C4",
      "D4",
      "E4",
      "F4",
      "G4",
      "H4",
      "J4",
    ],
    spots: [["B5"], ["D5"], ["F5"]],
    solution: "F5",
  },
  {
    black: ["D9", "E9", "E8", "D7", "E7", "E6", "E5", "E4", "E3", "D2", "E1"],
    white: ["C9", "C8", "C7", "C6", "C5", "D5", "D4", "C3", "C2", "C1", "D1"],
    spots: [["D8"], ["D6"], ["D3"]],
    solution: "D3",
  },
  {
    black: ["A5", "C5", "G5", "A4", "B4", "D4", "E4", "F4", "G4", "H4", "J4"],
    white: ["A6", "B6", "C6", "D6", "F6", "G6", "H6", "J6", "B5", "E5", "J5"],
    spots: [["D5"], ["F5"], ["H5"]],
    solution: "D5",
  },
  {
    black: ["E9", "F9", "E8", "E7", "E6", "E5", "E4", "F3", "E2", "E1"],
    white: [
      "G9",
      "G8",
      "F7",
      "G6",
      "F5",
      "G5",
      "G4",
      "G3",
      "F2",
      "G2",
      "F1",
      "G1",
    ],
    spots: [["F8"], ["F6"], ["F4"]],
    solution: "F4",
  },
];

/**
 * 양선수: 끝내기 세 곳이 모두 2점짜리인데, 한 곳은 흑이 두면 백 한 점이, 백이 두면 흑 한 점이 단수가 되는 곳(양선수)이다.
 * 흑이 먼저 두면 백이 받은 사이 흑이 한 곳을 더 둔다. 다른 곳부터 두면 백이 양선수 자리에 선수로 두고 남은 곳까지 가져간다.
 * 역끝내기와 같은 방법으로 엔진으로 찾았다(약한 흑 한 점과 약한 백 한 점이 빈 점 하나를 사이에 둔 조각)
 */
const ENDGAME_DOUBLE: readonly RawEndgame[] = [
  {
    black: ["F9", "F8", "F7", "E6", "F5", "F4", "E3", "F3", "E2", "F2", "F1"],
    white: ["D9", "D8", "E8", "D7", "E7", "D6", "D5", "E4", "D3", "D2", "D1"],
    spots: [["E9"], ["E5"], ["E1"]],
    solution: "E5",
  },
  {
    black: ["E9", "E8", "F7", "E6", "E5", "E4", "E3", "E2", "E1", "F1"],
    white: [
      "F9",
      "G8",
      "G7",
      "F6",
      "G6",
      "G5",
      "F4",
      "G4",
      "G3",
      "F2",
      "G2",
      "G1",
    ],
    spots: [["F8"], ["F5"], ["F3"]],
    solution: "F8",
  },
  {
    black: ["A5", "B5", "D5", "E5", "G5", "H5", "J5", "C4", "F4", "G4"],
    white: ["B4", "E4", "J4", "A3", "B3", "C3", "D3", "F3", "G3", "H3", "J3"],
    spots: [["A4"], ["D4"], ["H4"]],
    solution: "D4",
  },
  {
    black: [
      "D9",
      "D8",
      "D7",
      "E6",
      "D5",
      "D4",
      "D3",
      "E3",
      "C2",
      "D2",
      "E2",
      "D1",
    ],
    white: [
      "F9",
      "G9",
      "E8",
      "F8",
      "E7",
      "F7",
      "F6",
      "F5",
      "E4",
      "F3",
      "G3",
      "F2",
      "F1",
      "G1",
    ],
    spots: [["E9"], ["E5"], ["E1"]],
    solution: "E5",
  },
  {
    black: [
      "B4",
      "G4",
      "A3",
      "B3",
      "C3",
      "D3",
      "E3",
      "F3",
      "H3",
      "J3",
      "A2",
      "D2",
      "G2",
    ],
    white: [
      "B6",
      "A5",
      "B5",
      "C5",
      "D5",
      "E5",
      "F5",
      "G5",
      "H5",
      "A4",
      "D4",
      "F4",
      "J4",
    ],
    spots: [["C4"], ["E4"], ["H4"]],
    solution: "H4",
  },
  {
    black: ["F9", "F8", "F7", "G7", "F6", "F5", "E4", "F3", "F2", "E1", "F1"],
    white: [
      "D9",
      "D8",
      "E8",
      "D7",
      "D6",
      "E6",
      "D5",
      "E5",
      "D4",
      "C3",
      "D3",
      "C2",
      "E2",
      "D1",
    ],
    spots: [["E9"], ["E7"], ["E3"]],
    solution: "E3",
  },
];

const LIVE: readonly (RawLife & Renumbered)[] = [
  {
    no: 9,
    black: ["C9", "D9", "G9", "C8", "F8", "G8", "C7", "D7", "E7", "F7"],
    white: [
      ...["B9", "E9", "H9", "B8", "H8", "B7", "G7", "H7"],
      ...["B6", "C6", "D6", "E6", "F6", "G6"],
    ],
    target: "D9",
    area: ["E9", "E8", "F9", "D8"],
    solution: "E8",
  },
  {
    no: 10,
    black: ["A9", "D9", "A8", "C8", "D8", "A7", "B7", "C7"],
    white: ["E9", "E8", "D7", "E7", "A6", "B6", "C6", "D6"],
    target: "C8",
    area: ["C9", "B9", "B8"],
    solution: "B9",
  },
  {
    no: 11,
    black: ["C9", "D9", "A8", "D8", "A7", "B7", "C7", "D7"],
    white: ["E9", "B8", "E8", "E7", "A6", "B6", "C6", "D6", "E6"],
    target: "C9",
    area: ["A9", "B9", "B8", "A8", "C8"],
    solution: "B9",
  },
  {
    black: ["C9", "C8", "A7", "C7", "A6", "B6", "C6"],
    white: ["B9", "D9", "D8", "B7", "D7", "D6", "A5", "B5", "C5"],
    target: "C9",
    area: ["A9", "B9", "B8", "B7", "A8"],
    solution: "B8",
  },
  {
    black: ["B9", "B8", "B7", "A6", "B6"],
    white: ["C9", "C8", "A7", "C7", "C6", "A5", "B5"],
    target: "B9",
    area: ["A9", "A8", "A7"],
    solution: "A8",
  },
  {
    no: 12,
    black: ["D9", "G9", "D8", "F8", "G8", "D7", "E7", "F7"],
    white: [
      ...["C9", "F9", "H9", "C8", "H8", "C7", "G7", "H7"],
      ...["C6", "D6", "E6", "F6", "G6"],
    ],
    target: "D9",
    area: ["E9", "F9", "E8"],
    solution: "E9",
  },
  {
    // 2026-12-08 바꿈: 예전 판은 오답 B8이 패로 끝나 「다른 수는 잡힌다」가 패를 흑이 이기면 맞지 않았다(docs/25 7절 「패가 끼는 사활 문제」)
    no: 13,
    black: ["B9", "C9", "C8", "D8", "B7", "C7"],
    white: ["D9", "E9", "E8", "A7", "D7", "E7", "A6", "B6", "C6", "D6"],
    target: "B9",
    area: ["A9", "A8", "B8"],
    solution: "A8",
  },
  {
    no: 14,
    black: ["A9", "B9", "D9", "E9", "A8", "E8", "A7", "B7", "C7", "D7", "E7"],
    white: ["F9", "B8", "F8", "F7", "A6", "B6", "C6", "D6", "E6", "F6"],
    target: "B9",
    area: ["C9", "D9", "C8", "D8", "B8"],
    solution: "C8",
  },
];

const KILL: readonly (RawLife & Renumbered)[] = [
  {
    black: ["C9", "C8", "C7", "C6", "A5", "B5"],
    white: ["B9", "B8", "B7", "A6", "B6"],
    target: "B9",
    area: ["A9", "A8", "A7"],
    solution: "A8",
  },
  {
    no: 9,
    black: [
      ...["B9", "F9", "J9", "B8", "J8", "B7", "C7", "G7", "H7", "J7"],
      ...["C6", "D6", "E6", "F6", "G6"],
    ],
    white: ["C9", "H9", "C8", "D8", "E8", "F8", "G8", "H8", "D7", "E7", "F7"],
    target: "C9",
    area: ["D9", "E9", "F9", "E8", "G9"],
    solution: "E9",
  },
  {
    // 2027-01-02 바꿈: 예전 판은 백 무리가 처음부터 단수라, 눈을 빼앗지 않아도 B8 한 수에 따였다.
    // 단수인 내 돌을 이어 푸는 문제(이것과 7·8번)가 잇달아 나오지 않게 여기 둔다
    no: 12,
    black: [
      ...["C9", "E9", "E8", "D7", "E7"],
      ...["C6", "D6", "A5", "B5", "C5"],
    ],
    white: ["D9", "C8", "D8", "A7", "B7", "C7", "A6", "B6"],
    target: "B7",
    area: ["A9", "A8", "B8", "B9", "C9"],
    solution: "B9",
  },
  {
    no: 10,
    black: [
      ...["B9", "G9", "B8", "G8", "B7", "C7", "G7"],
      ...["C6", "D6", "E6", "F6", "G6"],
    ],
    white: ["C9", "F9", "C8", "D8", "F8", "D7", "E7", "F7"],
    target: "C9",
    area: ["D9", "E9", "E8"],
    solution: "E9",
  },
  {
    no: 11,
    black: ["D9", "D8", "C7", "D7", "A6", "B6", "C6"],
    white: ["C9", "B8", "C8", "A7", "B7"],
    target: "B8",
    area: ["A9", "A8", "B9"],
    solution: "A9",
  },
  {
    // 2026-12-08 바꿈: 예전 판은 정답 C9 뒤 읽기에 패가 끼어, 패를 백이 이기면 잡히지 않았다(docs/25 7절 「패가 끼는 사활 문제」)
    no: 5,
    black: ["D9", "E9", "E8", "A7", "D7", "A6", "B6", "C6", "D6"],
    white: ["B9", "C9", "C8", "D8", "B7", "C7"],
    target: "B9",
    area: ["A9", "A8", "B8"],
    solution: "A8",
  },
  {
    black: [
      "B9",
      "G9",
      "B8",
      "E8",
      "G8",
      "B7",
      "D7",
      "G7",
      "B6",
      "F6",
      "C5",
      "D5",
      "E5",
    ],
    white: ["C9", "D9", "F9", "C8", "F8", "C7", "E7", "F7", "C6", "D6", "E6"],
    target: "D9",
    area: ["E9", "E8", "D8", "D7"],
    solution: "D8",
  },
  {
    black: ["D9", "D8", "A7", "D7", "D6", "A5", "B5", "C5"],
    white: ["C9", "C8", "B7", "C7", "A6", "B6", "C6"],
    target: "C9",
    area: ["A9", "A8", "B8", "A7", "B9", "B7"],
    solution: "A8",
  },
];

type RawShape = RawLife & { goal: "live" | "kill"; shape: LifeShape };

/**
 * 이름 있는 모양. 눈 자리(`area`)가 그 모양이고, 정답은 모양의 급소다.
 * 바깥 돌은 귀(A9·J9·A1·H1·F1 등)에 한 집씩 두 눈을 가진 한 무리라 그대로 산다
 */
const SHAPES: readonly RawShape[] = [
  // 직삼: 위 변 D9·E9·F9, 가운데 E9
  {
    goal: "live",
    shape: "straight-three",
    black: ["C9", "C8", "D8", "E8", "F8", "G8", "G9"],
    white: [
      "A8",
      "B9",
      "B8",
      "B7",
      "C7",
      "D7",
      "E7",
      "F7",
      "G7",
      "H7",
      "H8",
      "H9",
      "J8",
    ],
    target: "C9",
    area: ["D9", "E9", "F9"],
    solution: "E9",
  },
  // 직삼: 왼쪽 변 A6·A5·A4, 가운데 A5
  {
    goal: "kill",
    shape: "straight-three",
    black: [
      "B9",
      "A8",
      "B8",
      "C8",
      "C7",
      "C6",
      "C5",
      "C4",
      "C3",
      "C2",
      "B2",
      "A2",
      "B1",
    ],
    white: ["A7", "B7", "B6", "B5", "B4", "B3", "A3"],
    target: "A7",
    area: ["A6", "A5", "A4"],
    solution: "A5",
  },
  // 곡삼: D9·E9·E8, 꺾인 자리 E9
  {
    goal: "live",
    shape: "bent-three",
    black: ["C9", "C8", "D8", "D7", "E7", "F7", "F8", "F9"],
    white: [
      "B9",
      "A8",
      "B8",
      "B7",
      "C7",
      "C6",
      "D6",
      "E6",
      "F6",
      "G6",
      "G7",
      "G8",
      "G9",
      "H8",
      "J8",
      "J9",
    ],
    target: "C9",
    area: ["D9", "E9", "E8"],
    solution: "E9",
  },
  // 곡삼: 아래 변 D1·E1·E2, 꺾인 자리 E1
  {
    goal: "kill",
    shape: "bent-three",
    black: [
      "A2",
      "B1",
      "B2",
      "B3",
      "C3",
      "C4",
      "D4",
      "E4",
      "F4",
      "G4",
      "G3",
      "G2",
      "G1",
      "H2",
      "J2",
      "J1",
    ],
    white: ["C1", "C2", "D2", "D3", "E3", "F3", "F2", "F1"],
    target: "C1",
    area: ["D1", "E1", "E2"],
    solution: "E1",
  },
  // T자 네 집: D9·E9·F9·E8, 가운데 E9
  {
    goal: "live",
    shape: "pyramid-four",
    black: ["C9", "C8", "D8", "D7", "E7", "F7", "F8", "G8", "G9"],
    white: [
      "A8",
      "B9",
      "B8",
      "B7",
      "C7",
      "C6",
      "D6",
      "E6",
      "F6",
      "G6",
      "G7",
      "H7",
      "H8",
      "H9",
      "J8",
    ],
    target: "C9",
    area: ["D9", "E9", "F9", "E8"],
    solution: "E9",
  },
  // T자 네 집: 오른쪽 변 J5·J4·J3·H4, 가운데 J4
  {
    goal: "kill",
    shape: "pyramid-four",
    black: [
      "H9",
      "H8",
      "J8",
      "J7",
      "H7",
      "G7",
      "G6",
      "F6",
      "F5",
      "F4",
      "F3",
      "F2",
      "E2",
      "E1",
      "G2",
      "G1",
      "H1",
      "J1",
    ],
    white: ["J6", "H6", "H5", "G5", "G4", "G3", "H3", "H2", "J2"],
    target: "J6",
    area: ["J5", "J4", "J3", "H4"],
    solution: "J4",
  },
  // 오궁도화: 왼쪽 변 B6·A5·B5·C5·B4, 한가운데 B5
  {
    goal: "live",
    shape: "flower-five",
    black: [
      "A7",
      "A6",
      "B7",
      "C7",
      "C6",
      "D6",
      "D5",
      "D4",
      "C4",
      "C3",
      "B3",
      "A3",
      "A4",
    ],
    white: [
      "B9",
      "A8",
      "B8",
      "C8",
      "D8",
      "D7",
      "E7",
      "E6",
      "E5",
      "E4",
      "E3",
      "D3",
      "D2",
      "C2",
      "B2",
      "A2",
      "B1",
    ],
    target: "A7",
    area: ["B6", "A5", "B5", "C5", "B4"],
    solution: "B5",
  },
  // 오궁도화: E9·D8·E8·F8·E7, 한가운데 E8
  {
    goal: "kill",
    shape: "flower-five",
    black: [
      "A8",
      "B9",
      "B8",
      "B7",
      "B6",
      "C6",
      "C5",
      "D5",
      "E5",
      "F5",
      "G5",
      "G6",
      "H6",
      "H7",
      "H8",
      "H9",
      "J8",
    ],
    white: [
      "C9",
      "D9",
      "C8",
      "C7",
      "D7",
      "D6",
      "E6",
      "F6",
      "F7",
      "G7",
      "G8",
      "G9",
      "F9",
    ],
    target: "C9",
    area: ["E9", "D8", "E8", "F8", "E7"],
    solution: "E8",
  },
  // 뭉친 다섯 집: 네모 D9·E9·D8·E8에 F8, 세 집에 붙은 E8
  {
    goal: "kill",
    shape: "bulky-five",
    black: [
      "A8",
      "B9",
      "B8",
      "B7",
      "B6",
      "C6",
      "D6",
      "E6",
      "F6",
      "G6",
      "H6",
      "H7",
      "H8",
      "H9",
      "J8",
    ],
    white: ["C9", "C8", "C7", "D7", "E7", "F7", "G7", "G8", "G9", "F9"],
    target: "C9",
    area: ["D9", "E9", "D8", "E8", "F8"],
    solution: "E8",
  },
  // 매화육궁: E9·D8·E8·F8·E7·F7, 네 집에 붙은 E8
  {
    goal: "kill",
    shape: "rabbity-six",
    black: [
      "A8",
      "B9",
      "B8",
      "B7",
      "B6",
      "C6",
      "C5",
      "D5",
      "E5",
      "F5",
      "G5",
      "H5",
      "H6",
      "H7",
      "H8",
      "H9",
      "J8",
    ],
    white: [
      "C9",
      "D9",
      "C8",
      "C7",
      "D7",
      "D6",
      "E6",
      "F6",
      "G6",
      "G7",
      "G8",
      "G9",
      "F9",
    ],
    target: "C9",
    area: ["E9", "D8", "E8", "F8", "E7", "F7"],
    solution: "E8",
  },
];

const captureSet = (
  id: CaptureTheme,
  title: string,
  summary: string,
  raws: readonly RawCapture[],
): BadukPuzzleSet => ({
  id,
  title,
  summary,
  puzzles: raws.map(({ no, ...p }, i) => ({
    id: `${id}-${no ?? i + 1}`,
    kind: "capture",
    theme: id,
    ...p,
  })),
});

const koFightSet = (
  mode: KoFightMode,
  title: string,
  summary: string,
  raws: readonly RawKoFight[],
): BadukPuzzleSet => ({
  id: `ko-${mode}`,
  title,
  summary,
  puzzles: raws.map((p, i) => ({
    id: `ko-${mode}-${i + 1}`,
    kind: "kofight",
    mode,
    ...p,
  })),
});

const endgameSet = (
  mode: EndgameMode,
  title: string,
  summary: string,
  raws: readonly RawEndgame[],
): BadukPuzzleSet => ({
  id: `endgame-${mode}`,
  title,
  summary,
  puzzles: raws.map((p, i) => ({
    id: `endgame-${mode}-${i + 1}`,
    kind: "endgame",
    mode,
    target: p.solution,
    ...p,
  })),
});

const lifeSet = (
  goal: "live" | "kill",
  title: string,
  summary: string,
  raws: readonly (RawLife & Renumbered)[],
): BadukPuzzleSet => ({
  id: goal,
  title,
  summary,
  puzzles: raws.map(({ no, ...p }, i) => ({
    id: `${goal}-${no ?? i + 1}`,
    kind: "life",
    goal,
    ...p,
  })),
});

const shapeSet = (
  title: string,
  summary: string,
  raws: readonly RawShape[],
): BadukPuzzleSet => ({
  id: "shapes",
  title,
  summary,
  puzzles: raws.map((p, i) => ({
    id: `shapes-${i + 1}`,
    kind: "life",
    ...p,
  })),
});

const widenSet = (
  title: string,
  summary: string,
  raws: readonly RawLife[],
): BadukPuzzleSet => ({
  id: "widen",
  title,
  summary,
  puzzles: raws.map((p, i) => ({
    id: `widen-${i + 1}`,
    kind: "life",
    goal: "live",
    widen: true,
    ...p,
  })),
});

/** 좁혀서 잡기(`narrow`)·옥집(`falseEye`): 흑이 백 무리를 잡는 사활 문제 */
const killSet = (
  id: "narrow" | "false-eye",
  title: string,
  summary: string,
  raws: readonly RawLife[],
): BadukPuzzleSet => ({
  id,
  title,
  summary,
  puzzles: raws.map((p, i) => ({
    id: `${id}-${i + 1}`,
    kind: "life",
    goal: "kill",
    ...(id === "narrow" ? { narrow: true } : { falseEye: true }),
    ...p,
  })),
});

const raceSet = (
  title: string,
  summary: string,
  raws: readonly (RawRace & Renumbered)[],
): BadukPuzzleSet => ({
  id: "race",
  title,
  summary,
  puzzles: raws.map(({ no, ...p }, i) => ({
    id: `race-${no ?? i + 1}`,
    kind: "race",
    ...p,
  })),
});

/** 수상전 응용(끝까지 두어 따내기) */
const raceApplySet = (
  title: string,
  summary: string,
  raws: typeof RACE_APPLIES,
): BadukPuzzleSet => ({
  id: "race-apply",
  title,
  summary,
  puzzles: raws.map(({ no, lead, ...p }, i) => ({
    id: `race-apply-${no ?? i + 1}`,
    kind: "race",
    playOut: lead,
    ...p,
  })),
});

/**
 * 수상전 「유가무가·큰 눈」을 보이는 차례. 숫자는 `RACE_EYES`에 적은 차례이고, 판을 바꾼 문제(`no`)만 번호가 다르다.
 * 번호대로 보이면 흑·백이 번갈아 따내고 유가무가 넷의 백 수가 모두 3수라, 앞 문제 답만 보고 맞힌다(race-eyes.test.ts)
 */
const RACE_EYES_ORDER = [1, 2, 5, 3, 7, 4, 6, 8] as const;

/** 수상전 「유가무가·큰 눈」(판단 문제, 흑이 따내는 판은 이어서 끝까지 두기). 판 둘레 벽을 돌에 더한다 */
const raceEyesSet = (
  title: string,
  summary: string,
  raws: typeof RACE_EYES,
): BadukPuzzleSet => {
  const made = raws.map(
    ({ no, concept, black, white, ...p }, i): BadukPuzzle => ({
      id: `race-eyes-${no ?? i + 1}`,
      kind: "race",
      eyes: { concept },
      black: [...black, ...(RACE_EYE_WALLS[i]?.black ?? [])],
      white: [...white, ...(RACE_EYE_WALLS[i]?.white ?? [])],
      ...p,
    }),
  );
  return {
    id: "race-eyes",
    title,
    summary,
    puzzles: RACE_EYES_ORDER.flatMap((n) => made[n - 1] ?? []),
  };
};

export const BADUK_PUZZLE_SETS: readonly BadukPuzzleSet[] = [
  captureSet(
    "atari",
    "단수 방향",
    "활로가 둘인 돌의 활로 하나를 막아 단수로 만드는 것을 단수를 친다고 해요. 달아날 길을 막는 쪽에서 쳐야 따내요.",
    ATARI,
  ),
  captureSet(
    "ladder",
    "축",
    "상대 돌을 단수로 만드는 것을 단수를 친다고 하고, 단수를 계속 쳐서 쫓는 것을 몬다고 해요. 계속 몰아 판 끝이나 내 돌에 부딪히게 해 따내는 것을 축이라고 해요.",
    LADDERS,
  ),
  captureSet(
    "net",
    "장문",
    "상대 돌을 단수로 만드는 것을 단수를 친다고 해요. 바로 단수를 치지 않고 한 칸 떨어져 길을 막아 가두는 것을 장문이라고 해요. 어느 쪽으로 나와도 잡혀요.",
    NETS,
  ),
  captureSet(
    "snapback",
    "환격(되따내기)",
    "일부러 한 점을 내줘요. 백이 따내면 그 자리에 다시 두어 더 많은 백 돌을 되따내요.",
    SNAPBACKS,
  ),
  captureSet(
    "ko",
    "패 따내기",
    "상대 돌을 단수로 만드는 것을 단수를 친다고 해요. 패를 따내며 단수를 쳐요. 백은 바로 되따낼 수 없어(같은 판 모양 금지) 달아날 틈이 없어요.",
    KOS,
  ),
  lifeSet(
    "live",
    "두 눈 만들기",
    "눈이 둘이면 상대가 아무리 두어도 잡히지 않아요. 무리 안의 빈 칸(눈 자리)을 둘로 나누는 자리를 찾아요.",
    LIVE,
  ),
  lifeSet(
    "kill",
    "눈 빼앗기",
    "상대 눈 자리 한가운데(급소)에 두어 두 눈을 못 만들게 해요.",
    KILL,
  ),
  shapeSet(
    "이름 있는 모양",
    "직삼·곡삼·T자 네 집·오궁도화·뭉친 다섯 집·매화육궁처럼 이름 있는 눈 모양은 급소 하나로 살고 죽어요. 급소를 먼저 차지해요.",
    SHAPES,
  ),
  koFightSet(
    "threat",
    "팻감 쓰기",
    "상대가 방금 패를 따내 바로 되따낼 수 없어요. 다른 곳에 팻감을 두고, 상대가 받으면 그때 되따내요.",
    KO_THREATS,
  ),
  koFightSet(
    "answer",
    "팻감 받기",
    "내가 패를 따냈더니 상대가 팻감을 썼어요. 노리는 돌이 패를 지면 잃는 돌보다 많으면 받아요.",
    KO_ANSWERS,
  ),
  koFightSet(
    "connect",
    "패 잇기",
    "상대가 팻감을 썼지만, 패를 지면 잃는 돌이 노리는 돌보다 많아요. 받지 않고 패를 이어 끝내요.",
    KO_CONNECTS,
  ),
  captureSet(
    "long-ladder",
    "긴 축",
    "단수를 이어 쳐서 판 끝까지 몰아요. 어느 쪽에서 단수를 쳐야 축이 되는지 골라요.",
    LONG_LADDERS,
  ),
  captureSet(
    "breaker",
    "축머리",
    "축이 가는 길에 상대 돌(축머리)이 있으면 축이 깨져요. 축머리가 없는 쪽으로 몰아요.",
    BREAKERS,
  ),
  captureSet(
    "blocked-net",
    "축이 막히면 장문",
    "어느 쪽에서 단수를 쳐도 축머리에 막혀 축으로는 못 잡아요. 바로 단수 치지 않고 장문으로 잡아요.",
    BLOCKED_NETS,
  ),
  endgameSet(
    "bigger",
    "큰 끝내기부터",
    "집의 경계가 거의 다 정해졌어요. 남은 두 곳이 몇 점짜리인지 세어 큰 곳부터 둬요.",
    ENDGAME_BIGGER,
  ),
  endgameSet(
    "sente",
    "선수 끝내기부터",
    "상대가 꼭 받아야 하는 선수가 있으면 그것부터 둬요. 상대가 받은 사이 남은 곳도 내가 둬요.",
    ENDGAME_SENTE,
  ),
  endgameSet(
    "reverse",
    "역끝내기",
    "상대가 두면 내가 꼭 받아야 하는 곳(상대의 선수)이 있어요. 그곳을 내가 먼저 막는 후수 끝내기를 역끝내기라고 해요. 크기가 같은 후수보다 먼저 둬요.",
    ENDGAME_REVERSE,
  ),
  endgameSet(
    "double",
    "양선수",
    "누가 두어도 상대가 꼭 받아야 하는 곳을 양선수라고 해요. 다른 끝내기보다 먼저 둬요.",
    ENDGAME_DOUBLE,
  ),
  endgameSet(
    "compare",
    "역끝내기냐 큰 후수냐",
    "역끝내기를 미루면 상대가 그곳에 선수로 두고, 다시 상대 차례라 남은 후수 하나까지 가져가요. 그래서 역끝내기 크기에 남은 작은 후수 크기를 더해 큰 후수와 견줘요. 더한 쪽이 크면 역끝내기부터, 큰 후수가 크면 큰 후수부터 둬요.",
    ENDGAME_COMPARE,
  ),
  widenSet(
    "넓혀서 살기",
    "눈 자리가 좁아 이대로는 두 눈을 만들 수 없어요. 판 맨 끝 줄에서 백이 눈 자리로 들어올 길목을 먼저 막아 눈 자리를 넓혀요.",
    WIDEN,
  ),
  killSet(
    "narrow",
    "좁혀서 잡기",
    "백 무리의 눈 자리가 좁아 지금은 두 눈을 만들 수 없어요. 그런데 백이 판 맨 끝 줄의 길목에 먼저 두면 눈 자리가 넓어져 살아요. 그 길목을 흑이 먼저 막아 눈 자리를 좁혀 잡아요.",
    NARROWS,
  ),
  killSet(
    "false-eye",
    "옥집",
    "사방이 백 돌로 막힌 빈 자리라도, 둘레 백 돌이 서로 끊겨 있으면 눈이 되지 못할 수 있어요. 흑이 끊긴 백 돌 한쪽을 단수로 만들면, 백은 그 빈 자리에 두어 이어야 해서 빈 자리가 사라지거든요. 이렇게 눈처럼 보여도 끝내 메워야 하는 가짜 눈을 옥집이라고 해요. 백 돌이 이어질 자리를 흑이 먼저 두어, 백의 눈 하나를 옥집으로 만들어요.",
    FALSE_EYES,
  ),
  captureSet(
    "throw-in",
    "먹여치기",
    "상대 돌을 단수로 만드는 것을 단수를 친다고 해요. 백 무리의 활로 둘 가운데 한쪽에서 바로 단수를 치면, 백이 다른 쪽 활로에 이어 활로를 늘려요. 그래서 백이 이을 그 활로에 흑 한 점을 먼저 넣어요. 따일 줄 알면서 일부러 내주는 이 수를 먹여치기라고 해요. 백이 그 돌을 따내도 백 무리는 끝내 잡혀요.",
    THROW_INS,
  ),
  captureSet(
    "double-atari",
    "양단수",
    "한 수로 백 무리 둘을 함께 단수로 만드는 수를 양단수라고 해요. 백은 한 번에 한쪽만 살릴 수 있어, 흑이 남은 쪽을 따내요. 두 백 무리의 활로가 함께 닿은 자리를 찾아요.",
    DOUBLE_ATARIS,
  ),
  captureSet(
    "connect-die",
    "촉촉수",
    "상대 돌을 단수로 만드는 것을 단수를 친다고 해요. 단수를 쳤는데 백이 단수된 곳에 이어도, 이어진 무리가 다시 단수인 모양을 촉촉수라고 해요. 백이 이으면 더 많은 돌이 잡히니, 이어도 소용없어요. 어느 쪽에서 단수를 쳐야 백이 이은 뒤에도 활로가 하나뿐인지 찾아요.",
    CONNECT_DIES,
  ),
  raceSet(
    "수상전",
    "흑 무리와 백 무리가 맞붙어, 서로 상대 활로를 먼저 메워 따내려는 싸움을 수상전이라고 해요. 수상전에서는 두 무리의 활로를 공배라고 불러요. 백 무리에만 붙은 바깥 공배부터 메우고, 두 무리가 함께 쓰는 공동 공배는 마지막에 메워요.",
    RACES,
  ),
  raceApplySet(
    "수상전 응용",
    "맞붙은 흑 무리와 백 무리가 상대 활로에 돌을 놓아 먼저 따내려는 싸움을 수상전이라고 하고, 활로에 돌을 놓는 것을 메운다고 해요. 두 무리의 활로를 공배라고 하고, 한 무리에만 붙은 공배를 바깥 공배, 두 무리가 함께 쓰는 공배를 공동 공배라고 해요. 공동 공배를 메우면 내 공배도 함께 줄어요. 상대 돌에 둘러싸여 혼자서는 살 수 없는 돌을 약한 돌이라고 해요. 흑이 두면 백도 흑 공배를 메우며 버텨요. 첫 수는 세 갈래 가운데 하나예요. 백이 넓은 빈 곳으로 나갈 길목을 먼저 막거나, 백이 약한 백 돌과 이을 자리에 먼저 두어 끊거나, 흑 무리를 약한 흑 돌과 이어 흑 공배를 늘려요. 공배를 늘리는 수를 수 늘리기라고 해요. 그다음에는 백의 바깥 공배부터 메우고, 공동 공배는 마지막에 메워 따내요. 메운 흑 돌이 스스로 단수가 되는 바깥 공배는 그 돌의 활로부터 메워요.",
    RACE_APPLIES,
  ),
  raceEyesSet(
    "유가무가·큰 눈",
    "맞붙은 두 무리가 상대 활로에 돌을 놓아(메워) 먼저 따내려는 싸움을 수상전이라고 하고, 활로를 공배라고 해요. 한 무리에만 붙은 공배 가운데 눈이 아닌 것을 바깥 공배, 두 무리에 함께 붙은 공배를 공동 공배라고 해요. 누가 먼저 따내는지 견주려고 세는 값을 수라고 하고, 차례인 쪽의 수가 상대 수보다 적지 않으면 차례인 쪽이 먼저 따내요. 한쪽 무리에만 눈이 있는 수상전을 유가무가라고 해요. 공동 공배를 메우면 두 무리 공배가 함께 줄지만 눈 있는 쪽은 눈이 남아 괜찮아, 공동 공배는 눈 있는 쪽 수로만 세요. 눈 있는 쪽 수에는 눈도 더해요. 이 단원에서는 네모 모양 네 칸 눈을 큰 눈이라고 부르고, 다섯 수로 세요. 한 칸 눈은 한 수예요. 문제마다 흑이 먼저 둘 때 두 무리의 수를 세고 누가 먼저 따내는지 골라요. 흑이 따내는 판이면 이어서 따낼 때까지 둬요.",
    RACE_EYES,
  ),
  endgameSet(
    "four",
    "네 곳 끝내기",
    "끝내기가 네 곳 남았어요. 곳마다 몇 점짜리인지, 두면 상대가 꼭 받아야 하는지 살펴봐요. 양선수가 있으면 양선수부터, 그다음 내 선수, 그다음 큰 후수 차례로 둬요.",
    ENDGAME_FOUR,
  ),
  endgameSet(
    "four-reverse",
    "네 곳의 역끝내기",
    "끝내기가 네 곳 남았고, 그 가운데 한 곳은 백의 선수 자리예요. 이곳을 먼저 막는 역끝내기부터 둘지, 가장 큰 후수부터 둘지 골라요. 역끝내기부터 두면 백이 가장 큰 후수에 두니, 흑은 둘째로 큰 후수에도 먼저 둬요. 가장 큰 후수부터 두면 백이 선수 자리와 둘째로 큰 후수에 두니, 흑은 셋째로 큰 후수에도 먼저 둬요. 흑이 먼저 두는 두 곳의 크기를 더해 합이 큰 쪽을 골라요.",
    ENDGAME_FOUR_REVERSE,
  ),
];
