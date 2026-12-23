/*
 * 하트 고급 4 「내 판 복기하기」의 판과 해설 값(docs/60-curriculum-hearts.md 고급 4). 컴퓨터 넷이 끝까지 둔 판이고(내 자리는 입문,
 * 나머지는 중수), 값은 다시 보기 해설이 그 걸음에서 보여 주는 것을 소수 한 자리로 적었다. 해설을 바꾸면 값도 바뀌므로 시험
 * `review-lessons.test.ts`가 판을 엔진으로 다시 두고 해설 셈을 돌려 견준다. 추측을 여러 번 새로 해도 답이 같은 판만 골랐다.
 */
import type { Card } from "@game/mighty-engine";

import type { HeartsGame } from "./hearts-record";

/** 내가 낸 수 하나: 몇 번째 턴에 무엇을 냈고, 해설이 카드마다 몇 점이라고 했는지 */
export interface ReviewMove {
  turn: number;
  card: Card;
  /** 글에 쓰는 카드마다의 평균. 낸 카드가 맨 앞이고 가장 좋은 카드가 꼭 들어 있다 */
  values: Partial<Record<Card, number>>;
  /** 이 턴에 내가 먹은 점수 */
  ate: number;
}

export interface ReviewScene {
  game: HeartsGame;
  move: ReviewMove;
}

export type VerdictConcept = "gap" | "result";

/** 설명 쪽 내내 쓰는 판 */
export const EXAMPLE_GAME: HeartsGame = {
  direction: "left",
  hands: [
    "SA C8 C5 DK DJ C7 S6 SQ D8 S3 D6 S4 D2",
    "D3 SK HQ C9 C6 CK S8 DQ C3 S2 H8 H3 CQ",
    "S7 H7 H6 HJ D7 S5 S10 D10 D4 H10 HA H9 DA",
    "S9 C10 C4 H4 C2 H5 HK CJ D5 D9 SJ H2 CA",
  ],
  passes: ["D2 S3 S4", "SK HQ DQ", "HA DA HJ", "HK CA SJ"],
  tricks: [
    "C2 C5 C3 SK",
    "SA S8 S10 S9",
    "CA CK HQ CJ",
    "S6 S4 S5 HA",
    "D6 D3 D4 D5",
    "C7 C6 H10 C4",
    "C8 CQ H9 C10",
    "S2 S7 HJ SQ",
    "D8 D2 D7 DA",
    "D9 DJ H8 D10",
    "SJ S3 H7 H5",
    "DK H3 DQ H4",
  ],
};

/** 그 판에서 표에 보이는 네 수 */
export const EXAMPLE_MOVES = {
  third: { turn: 3, card: "CA", values: { CA: -8.1, SJ: -9.6 }, ate: 1 },
  seventh: {
    turn: 7,
    card: "C8",
    values: { C8: -21, HK: -7.9, DK: -9.5, DJ: -10.2 },
    ate: 0,
  },
  eighth: { turn: 8, card: "SQ", values: { SQ: -22.6, SJ: -20 }, ate: 14 },
  twelfth: { turn: 12, card: "DK", values: { DK: -23.2, HK: -23.2 }, ate: 2 },
} as const satisfies Record<string, ReviewMove>;

/** 평균의 뜻을 묻는 수 */
export const MEANING_SCENE: ReviewScene = {
  game: {
    direction: "left",
    hands: [
      "H9 S3 S5 HK D6 DQ HA S6 S4 SQ SK C10 CK",
      "DA H6 D8 C6 H5 C5 D10 D7 H3 D4 C9 S10 HJ",
      "DK S9 C3 C7 H7 CJ CA C4 S8 DJ H2 S7 SA",
      "C8 SJ C2 D2 S2 D5 H4 D3 H10 CQ D9 H8 HQ",
    ],
    passes: ["S3 S4 S5", "DA HJ S10", "DK CA DJ", "HQ SJ CQ"],
    tricks: [
      "C2 C10 C9 C7",
      "SK S5 S10 S2",
      "CK C6 CJ C8",
      "D6 D4 DA DK",
      "C3 CA CQ C5",
      "D2 DQ D10 SA",
      "S6 S4 S9 H10",
    ],
  },
  move: { turn: 7, card: "S6", values: { S6: -13.4, SJ: -9.5 }, ate: 0 },
};

/** 셋 가운데 가장 좋은 카드를 고르는 수 */
export const BEST_SCENE: ReviewScene = {
  game: {
    direction: "left",
    hands: [
      "S6 D10 H5 H9 H10 H7 HK D4 D2 H6 SK SA S5",
      "S3 C8 DK D3 D5 SJ D9 S4 C3 S8 HJ H4 C5",
      "S7 H3 HQ C6 HA C9 S10 DQ C4 H2 S9 D8 C7",
      "CA S2 H8 SQ C2 C10 CJ D6 D7 DJ CK CQ DA",
    ],
    passes: ["D2 D4 H5", "HJ DK SJ", "HA HQ DQ", "SQ CA DA"],
    tricks: [
      "C2 CA C8 C9",
      "SA S8 SJ S2",
      "DA D9 DK DQ",
      "S5 S4 S10 HA",
      "S7 HQ S6 S3",
    ],
  },
  move: {
    turn: 5,
    card: "S6",
    values: { S6: -14.4, SQ: -16, SK: -2.6 },
    ate: 0,
  },
};

/** 표를 보고 평가를 고르는 수. 개념 `gap`은 가장 좋은 카드와의 차이, `result`는 이 턴에 먹은 점수로 정하지 않는 것 */
export const VERDICT_SCENES: Record<VerdictConcept, readonly ReviewScene[]> = {
  gap: [
    {
      game: {
        direction: "left",
        hands: [
          "SK D3 CK D4 C10 D10 C5 C9 HA S7 C2 SJ DQ",
          "SQ H4 C3 C6 S10 H3 D2 C4 CJ DA C7 D7 H6",
          "CA DK H10 HJ D5 CQ H5 D6 D8 HQ H8 DJ H7",
          "HK S8 S5 H9 S2 H2 S3 S4 S9 D9 S6 SA C8",
        ],
        passes: ["C2 D3 D4", "SQ DA S10", "CA HQ CQ", "HK H9 S9"],
        tricks: [
          "C2 S10 CA CK",
          "S2 SK H6 SQ",
          "HA H4 HJ HQ",
          "C5 C4 H10 CQ",
          "D9 D10 D7 D8",
          "S7 H3 H8 S6",
          "C9 C7 H7 C8",
          "H9 CJ H5 H2",
        ],
      },
      move: {
        turn: 8,
        card: "H9",
        values: { H9: -24.6, C10: -24.4, SJ: -24.6 },
        ate: 3,
      },
    },
    {
      game: {
        direction: "left",
        hands: [
          "SA HK SJ C5 S2 DQ CJ S10 C9 S3 H4 CA H9",
          "S9 C8 CK H5 D7 S7 C6 D3 C2 D2 HQ S6 C7",
          "DA SK S4 H6 H10 S8 D4 DJ S5 D8 C3 H2 DK",
          "HA C4 H7 CQ C10 H3 D10 H8 D6 HJ SQ D5 D9",
        ],
        passes: ["S2 S3 H4", "HQ CK S9", "DA DK DJ", "SQ HA HJ"],
        tricks: [
          "C2 CK CQ CA",
          "SA S7 SK H8",
          "HA H5 HQ H7",
          "C5 C8 C3 C4",
          "S2 S9 H3 SQ",
          "C9 C7 H10 C10",
        ],
      },
      move: {
        turn: 6,
        card: "C9",
        values: { C9: 10, HK: 19.2, CJ: 13.3, SJ: 11.6 },
        ate: 0,
      },
    },
    {
      game: {
        direction: "left",
        hands: [
          "D2 D8 S7 H6 H3 S10 C2 S5 CQ S2 H7 S9 S4",
          "D3 DJ C7 D10 C6 D4 DQ H9 S3 HJ D6 DK S8",
          "C5 H10 SJ C8 HK CK CJ H8 CA C3 HA HQ SQ",
          "SK C10 SA C9 H4 C4 D9 DA H2 D5 S6 H5 D7",
        ],
        passes: ["D2 C2 S2", "HJ DK DQ", "SQ HA HK", "SK SA DA"],
        tricks: [
          "C2 CA C10 CQ",
          "SJ S6 S4 S8",
          "C3 C9 SA C7",
          "D5 D8 D6 DK",
          "DQ D9 DA DJ",
          "S5 S3 HQ SQ",
          "D7 H3 D4 HJ",
          "H2 H6 H9 H8",
          "D2 H10 HA S7",
        ],
      },
      move: {
        turn: 9,
        card: "S7",
        values: { S7: 5.2, H7: 6.1, S10: 5.2 },
        ate: 0,
      },
    },
    {
      game: {
        direction: "left",
        hands: [
          "DK H6 DJ HJ H7 HQ S5 HK H2 SJ C2 C8 D3",
          "H5 D10 H4 DQ S3 H9 SA D2 CA D5 C10 D7 CQ",
          "C6 HA S4 C4 C9 H3 S2 SK C5 D4 D9 S6 SQ",
          "H10 S10 S7 H8 S8 C7 CK D8 DA C3 D6 CJ S9",
        ],
        passes: ["H2 C2 D3", "SA CA DQ", "SQ SK HA", "DA CK H10"],
        tricks: [
          "C2 CA CJ CK",
          "S2 SK S5 S3",
          "C3 C8 CQ C9",
          "D2 DQ D8 DA",
          "DJ D10 D9 D6",
          "SJ H9 S6 S10",
          "H6 H5 H3 HA",
          "C7 DK C10 C6",
          "D3 D4 SQ H7",
        ],
      },
      move: {
        turn: 9,
        card: "H7",
        values: { H7: 1.1, HJ: 3.8, HQ: 3.8 },
        ate: 0,
      },
    },
  ],
  result: [
    {
      game: {
        direction: "left",
        hands: [
          "S10 C3 SA S8 CJ H10 H8 DJ SQ DA S3 H3 C10",
          "D4 C9 C7 H9 C4 HA D8 DK S7 C8 D5 DQ HK",
          "C2 S2 H5 CQ SK D2 SJ H2 CA D3 D9 S4 D7",
          "HQ D6 S5 H4 H7 S9 H6 C6 HJ CK S6 C5 D10",
        ],
        passes: ["C3 S3 H3", "HA HK DK", "CA CQ SJ", "HQ HJ CK"],
        tricks: [
          "C2 CA C10 C9",
          "S5 SA S7 SK",
          "DA DQ DK D10",
          "S8 S3 S4 S6",
          "S10 H9 S2 S9",
          "H8 H3 H5 H7",
          "H10 D8 H2 H6",
          "CJ C8 HA C6",
          "DJ D5 D9 D6",
          "HJ D4 HK H4",
        ],
      },
      move: {
        turn: 10,
        card: "HJ",
        values: { HJ: -13.1, SQ: -0.7, CK: -3.3 },
        ate: 0,
      },
    },
    {
      game: {
        direction: "left",
        hands: [
          "S4 D9 SK CJ DJ D3 CQ D7 H5 C5 C7 HA H10",
          "SJ S9 H9 DA S6 CA S7 D5 C2 CK D8 H2 S10",
          "H6 S3 C10 SA HJ H4 D10 C8 C4 HK C6 S5 S2",
          "C9 H7 DQ SQ HQ S8 D2 D6 C3 H8 DK H3 D4",
        ],
        passes: ["D3 S4 H5", "DA CA CK", "HK HJ D10", "SQ HQ DK"],
        tricks: [
          "C2 CA C9 CQ",
          "S2 S8 SQ SJ",
          "SK S10 S5 HK",
          "C5 H9 C4 C3",
          "D7 D5 DA DQ",
          "H4 H3 H10 H5",
        ],
      },
      move: {
        turn: 6,
        card: "H10",
        values: { H10: 14.4, HA: 11.4, HQ: 11.4 },
        ate: 4,
      },
    },
  ],
};

/**
 * 한 판의 내 수 넷 가운데 먼저 다시 볼 턴을 고르는 판. 답은 가장 좋은 카드와 차이가 가장 큰 턴이다.
 * 네 턴 모두 더 좋은 카드가 있었고 점수를 먹지 않은 턴이 둘 이상이라, 두 평균을 빼 봐야 답이 나온다
 */
export const FIRST_SCENES: readonly {
  game: HeartsGame;
  moves: readonly ReviewMove[];
}[] = [
  {
    game: {
      direction: "left",
      hands: [
        "DK CJ SQ D5 C8 CK H8 H9 HJ D6 S7 H4 D9",
        "SK H7 D2 C2 S3 C6 HA HQ C3 D8 CQ C9 SA",
        "S5 DA S10 H5 C10 C7 D7 D10 S8 C5 S4 S6 S2",
        "D4 SJ H6 H10 HK CA H3 H2 DJ DQ D3 C4 S9",
      ],
      passes: ["H4 D5 D6", "SK SA HA", "DA S10 C10", "CA HK SJ"],
      tricks: [
        "C2 C7 C4 CA",
        "DK D8 D10 DQ",
        "CK CQ C5 C10",
        "S7 S3 S6 S10",
        "S9 SJ HQ S8",
        "C8 C6 SA H10",
        "H8 H7 H5 H6",
        "H9 H4 HA H3",
        "D7 D4 D9 D6",
        "CJ C9 SK H2",
      ],
    },
    moves: [
      { turn: 4, card: "S7", values: { S7: -3.7, SJ: -0.8 }, ate: 0 },
      { turn: 7, card: "H8", values: { H8: -8, SQ: 2.3 }, ate: 4 },
      { turn: 8, card: "H9", values: { H9: -15.4, CJ: 2.7 }, ate: 0 },
      { turn: 10, card: "CJ", values: { CJ: -20.6, SQ: -17.8 }, ate: 1 },
    ],
  },
  {
    game: {
      direction: "left",
      hands: [
        "S7 C10 SQ H9 S10 D10 CJ HA H4 D2 C3 S4 CK",
        "C9 HQ H8 C5 H7 H3 S9 S2 D7 S5 DQ C4 SA",
        "HK H2 SJ CQ S6 DA D8 D4 C2 D3 D5 SK D9",
        "S3 H6 H10 C6 HJ DJ D6 C8 S8 CA DK C7 H5",
      ],
      passes: ["D2 C3 H4", "HQ DQ C9", "SK HK DA", "CA HJ DK"],
      tricks: [
        "C2 C8 C10 C5",
        "CA C4 CQ C7",
        "CK C3 C9 C6",
        "S4 S2 SJ S8",
        "S6 S3 S7 S5",
        "S10 S9 HQ SK",
        "D6 DK D7 DQ",
        "H9 H8 H2 H6",
        "D10 D2 D9 DA",
        "DJ HA SA D8",
      ],
    },
    moves: [
      { turn: 4, card: "S4", values: { S4: -4, S7: -2.4 }, ate: 0 },
      { turn: 8, card: "H9", values: { H9: -20.4, SQ: -17.8 }, ate: 4 },
      { turn: 9, card: "D10", values: { D10: -21.6, SQ: -19.8 }, ate: 0 },
      { turn: 10, card: "HA", values: { HA: -16.5, SQ: -2.6 }, ate: 0 },
    ],
  },
  {
    game: {
      direction: "left",
      hands: [
        "C8 CK H5 H9 S5 D2 H8 D9 SJ C5 C2 HJ SK",
        "C7 S2 H2 CJ D6 H6 C6 DA C3 C10 D4 S4 H4",
        "HK S9 D7 D5 S8 CQ S10 S3 DQ C9 D3 SA C4",
        "H10 H7 DK HQ S6 H3 SQ HA DJ S7 CA D10 D8",
      ],
      passes: ["D2 C2 H5", "DA CJ C10", "HK CQ DQ", "SQ HA CA"],
      tricks: [
        "C2 CJ CQ CA",
        "CK C7 C10 HK",
        "HA H6 SA HQ",
        "S5 S4 S3 S7",
        "S6 SJ S2 S10",
        "C5 C3 C4 H10",
        "C8 C6 C9 H7",
        "S8 H3 SQ H5",
        "H8 H4 S9 DK",
        "H9 H2 DA DQ",
        "D9 D6 D7 D8",
      ],
    },
    moves: [
      { turn: 5, card: "SJ", values: { SJ: -1.1, SK: 2.3 }, ate: 0 },
      { turn: 7, card: "C8", values: { C8: -13.3, H9: -3.2 }, ate: 0 },
      { turn: 10, card: "H9", values: { H9: -24.1, SK: -23.8 }, ate: 2 },
      { turn: 11, card: "D9", values: { D9: -24.7, SK: -24.4 }, ate: 0 },
    ],
  },
];

/**
 * 추측을 새로 하면 가장 좋은 카드가 바뀌는 수(설명). `again`은 다른 씨앗으로 다시 셈한 값이다
 */
export const AGAIN_SEED = 1036;
export const AGAIN_SCENE: ReviewScene & {
  again: Partial<Record<Card, number>>;
} = {
  game: {
    direction: "left",
    hands: [
      "D9 HK S2 CJ DJ SQ H10 C8 D4 SK DK S4 H4",
      "D6 C3 C5 S3 S9 H8 H9 CQ H6 HA C9 D10 S6",
      "SA SJ C6 D2 S7 H3 DA CA HJ C4 H2 S10 C10",
      "C2 C7 HQ D5 D8 S8 DQ D3 S5 H7 D7 H5 CK",
    ],
    passes: ["S2 D4 S4", "HA CQ D10", "DA CA HJ", "HQ CK DQ"],
    tricks: [
      "C2 C8 C5 C6",
      "SK S9 SJ S8",
      "DK D6 D10 D8",
      "D9 D4 D2 D7",
      "CJ C9 C10 C7",
      "DJ H9 SA D5",
      "H4 H6 H3 H5",
      "S2 S10 S5 SQ",
      "H10 H8 H2 H7",
    ],
  },
  move: { turn: 9, card: "H10", values: { H10: -16.9, CK: -16.7 }, ate: 4 },
  again: { H10: -16.5, CK: -16.7 },
};

/** 가장 좋은 카드와 다음 카드. 답은 추측을 새로 하면 순서가 바뀌기 가장 쉬운 판(차이가 가장 작은 판) */
export const CLOSE_SCENES: readonly ReviewScene[] = [
  {
    game: {
      direction: "left",
      hands: [
        "HA C5 SA H8 CK H5 H3 D8 S7 H2 SK S10 C2",
        "CQ S6 SQ DK S4 D3 C6 H10 DQ D7 H4 S9 D6",
        "D4 D5 H7 S2 D9 HK H9 CA HQ DJ DA D2 S8",
        "C10 C4 D10 S5 C3 H6 SJ C7 C9 S3 HJ C8 CJ",
      ],
      passes: ["H2 C2 H3", "SQ CQ DK", "CA HK HQ", "HJ D10 SJ"],
      tricks: [
        "C2 CQ CJ CK",
        "SA S9 SQ S5",
        "SK S6 S8 S3",
        "C5 C6 H9 C4",
        "D3 D2 HK D10",
        "H5 H4 H7 H6",
        "S2 HQ S7 S4",
        "H8 H3 DA CA",
      ],
    },
    move: { turn: 8, card: "H8", values: { H8: -12.5, D8: -18.7 }, ate: 2 },
  },
  {
    game: {
      direction: "left",
      hands: [
        "S10 S3 HA C4 SJ C8 S2 H8 S5 D10 H2 D7 SA",
        "CA H5 CJ HJ DQ CQ C10 D2 D8 S4 DJ S9 C9",
        "S8 H10 C2 DK C6 SQ H3 H4 SK D6 D9 H9 H6",
        "D3 S7 HK C5 HQ DA D4 D5 S6 H7 C7 C3 CK",
      ],
      passes: ["S2 H2 S3", "HJ CA DQ", "SQ SK DK", "HK HQ DA"],
      tricks: [
        "C2 CK C4 CQ",
        "D3 DA DJ DQ",
        "SA S9 S8 SK",
        "S5 S4 HJ S7",
        "C3 C8 CJ C6",
        "S2 H10 S6 S10",
        "D7 D2 D6 D5",
        "H8 H5 H6 H7",
        "D10 D8 D9 D4",
      ],
    },
    move: { turn: 9, card: "D10", values: { D10: -12.5, SJ: -12.7 }, ate: 0 },
  },
  {
    game: {
      direction: "left",
      hands: [
        "DA S2 D7 S4 C4 HA H10 HK S6 HQ DK H7 H4",
        "S9 D3 D2 C2 H9 H2 C8 H5 H3 SJ S7 CK S5",
        "HJ DQ D5 D9 C9 C10 S8 C5 C3 SK D10 CA C7",
        "D6 DJ D8 D4 C6 S10 CQ SA H6 CJ H8 S3 SQ",
      ],
      passes: ["S2 S4 C4", "CK SJ S9", "SK HJ CA", "SQ SA CQ"],
      tricks: [
        "C2 CK CJ CQ",
        "S8 S3 S6 S7",
        "S9 SK SQ S5",
        "D4 D7 D3 D5",
        "DK D2 DQ DJ",
        "DA H9 D10 D8",
        "H4 H3 SJ HJ",
        "C6 HA C4 C5",
        "S10 SA S4 D9",
        "H7 H5 C10 H6",
      ],
    },
    move: { turn: 10, card: "H7", values: { H7: 0.1, H10: -2 }, ate: 3 },
  },
];
