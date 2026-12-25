/*
 * 마이티 고급 5 「내 판 복기하기」(review-lessons.ts)의 판과 해설 값. 표준 5마에서 나는 입문 컴퓨터, 나머지는 중수가 둔 판을 씨앗 차례로
 * 훑어 조건에 맞는 첫 판을 골랐다(docs/60-curriculum-mighty.md 고급 5). 평균 돈은 다시 보기 해설이 그 걸음에서 셈한 값을 화면 돈으로
 * 반올림한 것이다. `review-values.test.ts`가 판을 엔진으로 다시 두고 모두 다시 셈한다.
 */

/** 나눠 준 패부터 적은 판 하나. 0번 자리가 나 */
export interface ReviewRound {
  /** 공약을 맨 먼저 정하는 자리 */
  first: number;
  /** 자리마다 받은 10장(빈칸으로 나눔) */
  hands: readonly string[];
  kitty: string;
  /** 공약 단계의 차례대로. 「H14」는 출마, 「-」는 포기 */
  bids: readonly string[];
  goal: string;
  /** 주공이 묻은 3장 */
  buried: string;
  /** 프렌드 카드. 「none」은 노프렌드 */
  friend: string;
  /** 턴마다 낸 카드(선부터). 「JK>H」는 조커로 ♥를 부른 것, 「C3!」은 조커콜 */
  tricks: readonly string[];
}

/** 카드 한 장을 낸 걸음 */
export interface PlayMove {
  kind: "play";
  turn: number;
  /** 낼 수 있던 카드마다의 평균 돈. 내가 낸 카드가 맨 앞이다 */
  values: Record<string, number>;
}
/** 내 첫 공약 차례 */
export interface BidMove {
  kind: "bid";
  chose: "bid" | "pass";
  /** 해설이 출마의 평균을 셈한 공약 */
  goal: string;
  bid: number;
  pass: number;
}
export type ReviewMove = PlayMove | BidMove;

/** 판이 내게 어떻게 끝났는지 */
interface RoundEnd {
  /** 여당이 공약을 지켰는지 */
  won: boolean;
  side: "주공" | "프렌드" | "야당";
  money: number;
}
export interface ReviewScene<M extends ReviewMove> {
  round: ReviewRound;
  move: M;
  end: RoundEnd;
}
/** 한 판에서 내가 고른 것 여럿 */
export interface RoundScene {
  round: ReviewRound;
  moves: readonly ReviewMove[];
  end: RoundEnd;
}

/** 「평균 돈 읽기」의 표 */
export const EXAMPLE_MOVE: ReviewScene<PlayMove> = {
  round: {
    first: 4,
    hands: [
      "S8 D5 S9 D10 D9 D4 D3 H9 C8 SA",
      "D7 CA CJ H5 S3 H2 CQ D2 H3 S7",
      "DA HJ H10 C2 HQ C3 S10 DK H6 S6",
      "S5 HA C10 C7 D8 CK SQ H4 D6 H8",
      "SK HK C6 JK H7 C4 DQ C5 DJ SJ",
    ],
    kitty: "S2 S4 C9",
    bids: ["-", "D13", "-", "-", "-"],
    goal: "D13",
    buried: "S2 C8 H9",
    friend: "JK",
    tricks: [
      "S4 S7 S10 SQ SK",
      "JK>D D3 D2 DK D6",
      "DQ D4 D7 DA D8",
      "S6 S5 SJ S8 S3",
      "C4 C9 CJ C2 C10",
      "CA C3 CK C5 D5",
      "D10 H2 H6 H4 DJ",
      "C6 S9 CQ H10 C7",
      "H3 HJ H8 HK D9",
      "SA H5 HQ HA H7",
    ],
  },
  move: {
    kind: "play",
    turn: 7,
    values: { D10: -3, S9: 16, D9: 11, SA: -7 },
  },
  end: { won: true, side: "주공", money: 20 },
};

/** 「출마와 포기의 평가」의 표 */
export const EXAMPLE_BID: ReviewScene<BidMove> = {
  round: {
    first: 4,
    hands: [
      "D3 H2 HK S9 SA DK C8 C9 H8 S8",
      "DQ H5 C10 D7 C7 D6 C3 HA H9 JK",
      "H7 D5 D2 CA S4 DA C2 S6 H10 C5",
      "H3 HJ CJ HQ D9 S10 H4 DJ D10 S3",
      "SJ S2 SQ S5 SK H6 D8 C4 CQ D4",
    ],
    kitty: "S7 C6 CK",
    bids: ["-", "H13", "-", "-", "-"],
    goal: "H13",
    buried: "D3 C6 S7",
    friend: "JK",
    tricks: [
      "C8 C3 CA CJ C4",
      "S4 S10 SJ SA C10",
      "HK H5 H7 H3 H6",
      "H8 H9 H10 HJ S2",
      "S3 S5 S8 D6 S6",
      "S9 D7 D2 H4 SQ",
      "D9 D4 DK JK D5",
      "C7 C2 HQ CQ C9",
      "D10 D8 H2 DQ DA",
      "CK HA C5 DJ SK",
    ],
  },
  move: { kind: "bid", chose: "bid", goal: "S13", bid: -15, pass: 8 },
  end: { won: true, side: "주공", money: 0 },
};

/** 「진 판에도 좋은 수가 있어요」의 표. 해설이 돈을 셈한 내 걸음을 모두 적었다 */
export const EXAMPLE_ROUND: RoundScene = {
  round: {
    first: 0,
    hands: [
      "HK H5 HJ C7 D7 H4 S9 DQ S3 H2",
      "S4 C10 DA SA D6 SQ CQ D8 CA C5",
      "H6 SJ C9 H8 D9 S7 D2 D10 C4 SK",
      "S8 C3 HQ H7 C6 H9 D3 S2 D4 D5",
      "C8 H3 H10 DJ CJ JK HA C2 DK S10",
    ],
    kitty: "S5 S6 CK",
    bids: ["-", "C13", "-", "-", "-"],
    goal: "C13",
    buried: "S4 S5 D6",
    friend: "JK",
    tricks: [
      "DA D2 D3 DJ D7",
      "CA C4 C3 C2 C7",
      "CK C9 C6 C8 H2",
      "CQ H6 S2 JK S3",
      "HA H4 S6 H8 H7",
      "H3 H5 C5 S7 H9",
      "D8 D9 D4 DK DQ",
      "H10 HJ C10 D10 HQ",
      "SQ SK S8 S10 S9",
      "SJ D5 CJ HK SA",
    ],
  },
  moves: [
    { kind: "bid", chose: "pass", goal: "H13", bid: -31, pass: -4 },
    { kind: "play", turn: 1, values: { D7: -1, DQ: -8 } },
    {
      kind: "play",
      turn: 3,
      values: { H2: 5, S3: 3, H5: 3, H4: 3, S9: 1, HJ: -1, HK: -2, DQ: -9 },
    },
    {
      kind: "play",
      turn: 4,
      values: { S3: -27, S9: -27, H5: -28, H4: -28, HJ: -32, HK: -34, DQ: -41 },
    },
    {
      kind: "play",
      turn: 5,
      values: { H4: -39, HK: -38, HJ: -39, H5: -39 },
    },
    { kind: "play", turn: 6, values: { H5: -31, HJ: -31, HK: -31 } },
    { kind: "play", turn: 8, values: { HJ: -42, HK: -43 } },
  ],
  end: { won: true, side: "야당", money: -40 },
};

/** 평균 돈의 뜻을 묻는 문제 */
export const MEANING_SCENE: ReviewScene<PlayMove> = {
  round: {
    first: 4,
    hands: [
      "C5 D5 D3 C10 SQ C2 D2 H3 DQ HJ",
      "C7 DA H9 S4 S2 DJ HQ S8 CJ C3",
      "C9 H4 HK S6 HA CQ JK D4 H2 DK",
      "H6 CK D8 H8 S7 D10 H5 SJ C4 SA",
      "S10 C8 S3 D7 C6 SK S9 D9 S5 D6",
    ],
    kitty: "H7 H10 CA",
    bids: ["-", "-", "-", "H13", "-"],
    goal: "H13",
    buried: "D4 DK S6",
    friend: "SA",
    tricks: [
      "CA C4 C6 C2 C3",
      "JK>H H5 S3 H3 H9",
      "HA H6 S5 HJ HQ",
      "HK H8 D6 D2 S2",
      "C9 CK C8 C5 C7",
      "S7 S9 SQ S4 H10",
      "CQ D8 D7 C10 CJ",
      "H2 D10 D9 D3 S8",
      "H4 SJ S10 D5 DJ",
      "H7 SA SK DQ DA",
    ],
  },
  move: { kind: "play", turn: 8, values: { D3: -57, D5: -56, DQ: -62 } },
  end: { won: true, side: "야당", money: -140 },
};

/** 평가를 묻는 문제. 공약은 차이가 작으면 추측마다 평가가 바뀌어, 차이가 큰 둘만 묻는다 */
export const GRADE_SCENES: {
  gap: readonly ReviewScene<PlayMove>[];
  bid: readonly ReviewScene<BidMove>[];
} = {
  gap: [
    {
      round: {
        first: 0,
        hands: [
          "CA D3 HK H2 H4 SA H7 S4 C9 H10",
          "H5 DQ C8 H3 S7 S6 JK S3 C4 SK",
          "D8 S8 C3 HQ D2 DJ C10 D7 C6 H9",
          "H8 CK CJ H6 C7 D4 DA DK D5 HJ",
          "S5 D6 S10 C5 SJ C2 S9 HA D9 S2",
        ],
        kitty: "SQ D10 CQ",
        bids: ["H13", "-", "-", "-", "-"],
        goal: "H13",
        buried: "D3 S4 D10",
        friend: "JK",
        tricks: [
          "CA C4 C3 C7 C2",
          "HK H3 H9 H6 HA",
          "S2 SQ S3 S8 HJ",
          "DA D6 H2 JK D2",
          "S6 HQ CJ S10 SA",
          "H10 H5 C6 H8 S5",
          "H7 DQ D7 D4 C5",
          "C9 C8 C10 CK SJ",
          "D5 D9 H4 SK D8",
          "CQ S7 DJ DK S9",
        ],
      },
      move: {
        kind: "play",
        turn: 6,
        values: { H10: -19, C9: -24, CQ: -32, H4: -32, H7: -32 },
      },
      end: { won: true, side: "주공", money: 0 },
    },
    {
      round: {
        first: 2,
        hands: [
          "S7 C5 S6 S2 C10 CQ D2 DQ SK SA",
          "C6 C7 S4 H4 S10 D10 S9 D5 HK H8",
          "D4 C2 H6 DA D3 H2 C8 D8 S8 D9",
          "DJ HA H7 D7 C3 CJ HQ C4 JK C9",
          "H3 H10 CK DK H5 S3 CA D6 SQ H9",
        ],
        kitty: "S5 SJ HJ",
        bids: ["-", "C13", "-", "S14", "-", "-"],
        goal: "S14",
        buried: "D2 C5 HJ",
        friend: "DA",
        tricks: [
          "C10 C6 C2 CJ CK",
          "D6 DQ D5 D3 JK",
          "D7 DK S2 D10 D4",
          "SA S4 S8 C3 S3",
          "SK S9 H2 C4 SQ",
          "SJ S10 H6 H7 H3",
          "S7 H4 C8 C9 H5",
          "S6 C7 D8 DJ H9",
          "CQ H8 D9 HQ CA",
          "H10 S5 HK DA HA",
        ],
      },
      move: {
        kind: "play",
        turn: 8,
        values: { S6: -18, CQ: -7, S5: -18 },
      },
      end: { won: false, side: "주공", money: -20 },
    },
    {
      round: {
        first: 1,
        hands: [
          "SJ CA D5 S5 SA DA D7 H8 S7 DQ",
          "S6 DJ S4 HK C10 H3 H2 HA CJ D9",
          "S10 D6 D8 HJ S3 CK DK JK S8 HQ",
          "D10 H5 C8 C4 H4 S2 SQ D3 S9 D4",
          "H9 C9 C7 SK C6 H10 H7 CQ C5 D2",
        ],
        kitty: "H6 C2 C3",
        bids: ["-", "-", "-", "-", "D13"],
        goal: "D13",
        buried: "H6 C2 H8",
        friend: "JK",
        tricks: [
          "C3! C10 JK C4 C5",
          "S4 S8 S9 SK SA",
          "CA CJ CK C8 C6",
          "DA D9 DK D3 D2",
          "DQ DJ D6 D4 C7",
          "D7 H2 D8 D10 H10",
          "S2 CQ S5 S6 S10",
          "S3 SQ H7 S7 HK",
          "H4 H9 D5 H3 HJ",
          "SJ HA HQ H5 C9",
        ],
      },
      move: {
        kind: "play",
        turn: 6,
        values: { D7: 10, S5: 36, S7: 35, SJ: 22, D5: 10 },
      },
      end: { won: true, side: "주공", money: 40 },
    },
    {
      round: {
        first: 0,
        hands: [
          "S8 S3 C5 D10 C2 CQ H4 D3 H7 CA",
          "H9 H8 H3 CK H2 S4 H5 H6 S10 DJ",
          "D5 SA D6 S9 C6 DQ HK HQ DK JK",
          "SQ DA CJ C4 SK D9 C7 SJ C9 C3",
          "C8 H10 D4 S6 D8 D2 S5 S7 HA S2",
        ],
        kitty: "D7 HJ C10",
        bids: ["-", "-", "D13", "-", "-"],
        goal: "D13",
        buried: "C6 S9 C10",
        friend: "DA",
        tricks: [
          "HJ C3 HA H4 H2",
          "S2 S3 S4 JK SJ",
          "D5 D9 D2 D10 DJ",
          "H3 HQ C4 H10 H7",
          "D6 DA D4 D3 H5",
          "C7 C8 C2 CK D7",
          "DK CJ D8 C5 H6",
          "HK SQ S5 S8 H8",
          "DQ SK S6 CQ H9",
          "SA C9 S7 CA S10",
        ],
      },
      move: {
        kind: "play",
        turn: 6,
        values: { C2: 5, CA: 9, CQ: 6, C5: 5 },
      },
      end: { won: true, side: "야당", money: -30 },
    },
  ],
  bid: [
    {
      round: {
        first: 0,
        hands: [
          "CK HQ C2 C6 C5 C8 DJ D7 D4 S8",
          "H9 HA H8 JK CA S3 D6 H10 C10 S6",
          "H6 HJ S10 H3 SJ C7 DA C9 S4 C3",
          "DQ D5 D2 DK SQ H5 SA D10 D9 HK",
          "H7 S9 H2 C4 H4 S2 D8 CJ S5 SK",
        ],
        kitty: "S7 D3 CQ",
        bids: ["-", "H13", "-", "D14", "-", "-"],
        goal: "D14",
        buried: "H5 S7 CQ",
        friend: "JK",
        tricks: [
          "SQ SK S8 S3 S4",
          "S2 D4 S6 S10 SA",
          "DK D8 D7 D6 DA",
          "C3! D2 C4 C2 JK",
          "DQ H2 DJ H10 H3",
          "HK H4 HQ H8 H6",
          "D3 S5 C5 C10 C7",
          "D5 H7 C6 HA C9",
          "D9 S9 C8 CA HJ",
          "D10 CJ CK H9 SJ",
        ],
      },
      move: { kind: "bid", chose: "pass", goal: "C13", bid: -46, pass: -18 },
      end: { won: true, side: "야당", money: -40 },
    },
    {
      round: {
        first: 0,
        hands: [
          "DA H8 HA S8 C3 H9 C10 SK DK C9",
          "HQ D9 C5 H5 DJ H10 H2 S9 H4 CQ",
          "DQ S10 H3 S3 D5 S5 D8 H7 D6 HJ",
          "S7 H6 C2 CA JK C6 D7 SA D3 S2",
          "C4 SJ S4 D10 HK S6 C7 CJ D2 C8",
        ],
        kitty: "SQ D4 CK",
        bids: ["-", "-", "-", "C13", "-"],
        goal: "C13",
        buried: "H6 S2 D3",
        friend: "DA",
        tricks: [
          "D4 D10 DK D9 D5",
          "DA DJ D6 D7 D2",
          "HA H2 H3 S7 HK",
          "C10 CQ S10 CK C4",
          "JK>C C7 C3 C5 S3",
          "CA C8 C9 H4 S5",
          "C6 CJ H8 H10 HJ",
          "S4 S8 S9 DQ SQ",
          "C2 S6 SK H5 H7",
          "SA SJ H9 HQ D8",
        ],
      },
      move: { kind: "bid", chose: "pass", goal: "NT13", bid: 27, pass: 11 },
      end: { won: true, side: "프렌드", money: 40 },
    },
  ],
};

/** 판의 결과와 다른 평가를 묻는 문제: 돈을 낸 판의 좋은 수, 돈을 받은 판의 나쁜 수 */
export const LUCK_SCENES: readonly ReviewScene<PlayMove>[] = [
  {
    round: {
      first: 0,
      hands: [
        "D6 S8 H5 C10 D7 S7 DK H9 D4 D5",
        "H4 H2 D10 C5 DJ SA S10 D8 D3 HQ",
        "H8 D9 H3 S9 S2 S6 CK SK DA C3",
        "DQ HA S3 SJ CQ JK SQ C4 CA S4",
        "H10 S5 HJ C9 D2 C2 C8 H7 CJ H6",
      ],
      kitty: "HK C6 C7",
      bids: ["-", "-", "-", "S13", "-"],
      goal: "S13",
      buried: "C4 C6 DQ",
      friend: "DA",
      tricks: [
        "HA H6 H5 H2 H3",
        "CA C2 C10 C5 CK",
        "JK>S S5 S7 S10 SK",
        "SQ D2 S8 SA DA",
        "S9 S3 H7 D4 D3",
        "S6 S4 C8 D5 H4",
        "C3 C7 C9 DK D10",
        "H10 H9 HQ H8 HK",
        "CQ CJ D6 D8 D9",
        "SJ HJ D7 DJ S2",
      ],
    },
    move: {
      kind: "play",
      turn: 7,
      values: { DK: -39, D6: -52, D7: -52, H9: -59 },
    },
    end: { won: true, side: "야당", money: -50 },
  },
  {
    round: {
      first: 4,
      hands: [
        "H8 DK D4 S3 D8 DA H9 H7 DJ HJ",
        "S2 D5 CQ SJ S9 S10 C7 SQ D10 DQ",
        "H5 CJ C9 CA C10 D9 H3 S7 HQ D2",
        "S5 H10 C6 C5 S4 C8 JK C2 H2 SA",
        "HA C3 D7 D6 C4 CK SK S6 D3 H6",
      ],
      kitty: "S8 H4 HK",
      bids: ["-", "D13", "-", "-", "-"],
      goal: "D13",
      buried: "S3 S8 H4",
      friend: "SA",
      tricks: [
        "H7 D5 H3 H2 H6",
        "S2 S7 S4 SK D4",
        "DA D10 D2 C2 D3",
        "DK DQ D9 S5 D6",
        "DJ C7 H5 C5 D7",
        "H8 S9 HQ JK HA",
        "C6 CK D8 CQ C9",
        "H9 S10 C10 H10 C3",
        "C8 C4 HJ SJ CJ",
        "CA SA S6 HK SQ",
      ],
    },
    move: {
      kind: "play",
      turn: 7,
      values: { D8: 2, H9: 44, HJ: -4, HK: -4 },
    },
    end: { won: true, side: "주공", money: 80 },
  },
];

/** 먼저 다시 볼 곳을 묻는 문제. 한 판에서 내가 고른 것 넷 */
export const FIRST_SCENES: readonly RoundScene[] = [
  {
    round: {
      first: 2,
      hands: [
        "D8 SA D2 H7 C6 D4 CA CJ C10 S5",
        "DK CQ H8 H10 SQ SK JK CK C4 S4",
        "H4 S3 D3 HJ S2 C5 DA S6 H6 D5",
        "D10 HK C3 D6 H5 C9 C7 HA S8 H9",
        "HQ S7 C2 D9 DQ H3 D7 S10 C8 DJ",
      ],
      kitty: "S9 SJ H2",
      bids: ["-", "-", "-", "C13", "-"],
      goal: "C13",
      buried: "H2 D2 H7",
      friend: "JK",
      tricks: [
        "D4 DK DA D6 D7",
        "S3! S8 S10 SJ JK",
        "CA CQ C5 C3 C2",
        "CJ C4 S2 C7 C8",
        "C10 CK D3 C9 H3",
        "S4 S6 D10 S7 S9",
        "S5 SQ H4 H5 D9",
        "H8 HJ H9 HQ C6",
        "D8 H10 D5 HK DJ",
        "DQ SA SK H6 HA",
      ],
    },
    moves: [
      { kind: "bid", chose: "bid", goal: "C13", bid: -6, pass: 5 },
      {
        kind: "play",
        turn: 4,
        values: { CJ: -19, S5: -2, S9: -5, C6: -6, D8: -13, C10: -19, SA: -20 },
      },
      {
        kind: "play",
        turn: 5,
        values: { C10: -18, S5: 11, S9: 2, D8: 1, C6: -7, SA: -45 },
      },
      { kind: "play", turn: 7, values: { S5: 1, SA: 10, D8: 9, C6: 0 } },
    ],
    end: { won: true, side: "주공", money: 40 },
  },
  {
    round: {
      first: 3,
      hands: [
        "DA D6 SJ SA JK H7 D3 SK SQ CA",
        "C5 C2 S3 D9 H5 S10 S2 D2 H10 D8",
        "DJ D5 H6 HQ C6 DK C9 S9 S4 CJ",
        "C3 H4 H3 C4 S7 CQ D7 HJ C8 D4",
        "HK S8 H9 D10 HA C7 CK H8 DQ S5",
      ],
      kitty: "S6 H2 C10",
      bids: ["-", "-", "S13", "-", "-"],
      goal: "S13",
      buried: "H2 H7 D3",
      friend: "HA",
      tricks: [
        "CA C2 C6 C3 CK",
        "JK>S S2 S4 S7 S5",
        "SA S3 S9 H3 S8",
        "SK S10 D5 H4 D10",
        "SQ D2 H6 C4 DQ",
        "SJ C5 C9 D4 HK",
        "D6 D8 DJ D7 C7",
        "CJ CQ H8 DA H5",
        "C10 D9 HQ C8 HA",
        "S6 H10 DK HJ H9",
      ],
    },
    moves: [
      { kind: "play", turn: 1, values: { CA: 62, C10: 63, D6: 58, DA: 55 } },
      {
        kind: "play",
        turn: 3,
        values: {
          SA: 68,
          C10: 103,
          S6: 81,
          DA: 70,
          SJ: 68,
          SK: 68,
          SQ: 68,
          D6: 68,
        },
      },
      {
        kind: "play",
        turn: 4,
        values: { SK: 71, C10: 86, SJ: 71, SQ: 71, S6: 67, D6: 63, DA: 61 },
      },
      { kind: "play", turn: 7, values: { D6: 61, S6: 77, C10: 61, DA: 52 } },
    ],
    end: { won: true, side: "주공", money: 120 },
  },
  {
    round: {
      first: 3,
      hands: [
        "C2 DA HA HK D4 D9 H8 C7 SA S5",
        "D3 D8 C5 S9 S4 CQ D10 S3 HJ S8",
        "D6 SJ S6 SK HQ S2 H10 D2 CK S7",
        "DQ H7 D7 H5 CA H3 C6 C9 H9 JK",
        "H4 SQ DJ H6 C10 C3 CJ S10 D5 C8",
      ],
      kitty: "DK H2 C4",
      bids: ["-", "-", "H13", "-", "-"],
      goal: "H13",
      buried: "S5 C2 D4",
      friend: "JK",
      tricks: [
        "DA D3 D2 DQ D5",
        "HA HJ H10 H3 H4",
        "HK S3 HQ H5 H6",
        "H8 S4 S2 H7 C3",
        "C4 C5 CK CA C8",
        "JK>H C10 H2 D8 D6",
        "C6 CJ C7 CQ SJ",
        "S8 S6 H9 S10 SA",
        "D9 D10 SK D7 DJ",
        "SQ DK S9 S7 C9",
      ],
    },
    moves: [
      {
        kind: "play",
        turn: 1,
        values: { DA: 10, DK: 12, C7: 11, C4: 10, SA: 6, D9: -6 },
      },
      {
        kind: "play",
        turn: 2,
        values: {
          HA: 8,
          C7: 13,
          C4: 11,
          H2: 8,
          HK: 8,
          H8: 8,
          DK: -2,
          D9: -4,
          SA: -5,
        },
      },
      { kind: "play", turn: 7, values: { C7: 28, SA: 40 } },
      { kind: "play", turn: 9, values: { D9: 12, DK: 34 } },
    ],
    end: { won: false, side: "주공", money: -20 },
  },
];

/** 먼저 다시 볼 판을 묻는 문제. 판마다 내가 가장 크게 놓친 걸음만 적었다 */
export const ROUND_SCENES: readonly RoundScene[] = [
  {
    round: {
      first: 2,
      hands: [
        "S9 DQ H2 CQ D6 S2 D10 D8 HJ H4",
        "C8 H10 H3 C7 S6 C5 H6 D5 H5 DJ",
        "CJ C3 S4 SQ C4 D3 S3 D7 C2 JK",
        "DK SJ C6 H9 C10 DA S8 C9 H7 CK",
        "HK H8 HA S7 HQ CA SA D2 S10 SK",
      ],
      kitty: "S5 D4 D9",
      bids: ["-", "-", "H13", "-", "-"],
      goal: "H13",
      buried: "D2 D4 D9",
      friend: "JK",
      tricks: [
        "CA CQ C5 CJ C6",
        "HA H2 H3 C2 H7",
        "HK H4 H5 C3 H9",
        "HQ HJ H6 D3 S8",
        "S5 S9 S6 SQ SJ",
        "JK>H C9 H8 S2 H10",
        "S3 C10 S7 D6 D5",
        "S10 D8 C7 S4 DK",
        "SK D10 C8 C4 CK",
        "SA DQ DJ D7 DA",
      ],
    },
    moves: [{ kind: "play", turn: 5, values: { S9: -28, S2: -25 } }],
    end: { won: true, side: "야당", money: -140 },
  },
  {
    round: {
      first: 3,
      hands: [
        "H5 S10 SK H7 D6 DJ SQ HQ HA H4",
        "D4 S2 CA S7 HJ H10 CJ D9 JK HK",
        "C2 SJ DQ S3 S4 H6 C3 S8 CQ C8",
        "H2 D10 S5 D3 C5 DK C7 D7 D2 C9",
        "H9 S6 CK DA H8 SA C10 D8 C4 S9",
      ],
      kitty: "D5 H3 C6",
      bids: ["-", "-", "H13", "-", "-"],
      goal: "H13",
      buried: "C6 D5 D6",
      friend: "SA",
      tricks: [
        "S10 S2 SJ S5 SA",
        "DA DJ JK DQ D10",
        "CA CQ C5 C4 H3",
        "HA H10 H6 H2 H8",
        "HQ HK C2 DK H9",
        "D4 S3 D2 D8 SQ",
        "S6 SK S7 S4 D3",
        "H7 HJ C3 C7 S9",
        "D9 S8 D7 C10 H4",
        "H5 CJ C8 C9 CK",
      ],
    },
    moves: [
      { kind: "play", turn: 1, values: { S10: 23, DJ: 48, SK: 28, SQ: 28 } },
    ],
    end: { won: false, side: "주공", money: -20 },
  },
  {
    round: {
      first: 3,
      hands: [
        "SA D10 CJ C7 CK C9 C5 S3 H2 DK",
        "DJ H9 D7 D2 D4 S7 D6 H6 C8 D5",
        "H8 HJ D3 HK CA DA SK S2 H3 S4",
        "H5 HA SQ D8 C10 S5 H4 D9 SJ DQ",
        "CQ S10 H10 S8 C4 S9 HQ S6 H7 C6",
      ],
      kitty: "C2 C3 JK",
      bids: ["-", "-", "C13", "-", "-"],
      goal: "C13",
      buried: "H2 S3 D10",
      friend: "CA",
      tricks: [
        "DK D2 D3 D8 C4",
        "S6 JK S7 SK S5",
        "CK C8 CA C10 C6",
        "DA D9 CQ SA D4",
        "CJ D5 HJ H4 H7",
        "C9 D6 HK H5 S8",
        "C7 H6 S2 SJ S9",
        "C5 D7 H3 SQ S10",
        "C3 H9 S4 DQ H10",
        "C2 DJ H8 HA HQ",
      ],
    },
    moves: [
      {
        kind: "play",
        turn: 3,
        values: {
          CK: 116,
          C9: 126,
          CJ: 125,
          C7: 124,
          C5: 124,
          C3: 124,
          C2: 124,
          SA: 123,
        },
      },
    ],
    end: { won: true, side: "주공", money: 120 },
  },
];

/** 순서가 바뀌기 쉬운 두 카드를 묻는 문제 */
export const CLOSE_SCENES: readonly ReviewScene<PlayMove>[] = [
  {
    round: {
      first: 2,
      hands: [
        "C9 CQ CA HJ CK C8 HK C5 D3 H7",
        "S6 H3 C4 H8 S8 D4 C7 DQ D10 S5",
        "H4 S10 D7 D5 CJ JK H5 SA DJ C6",
        "SQ D2 SJ C2 H6 C3 H9 D9 S9 S7",
        "D6 S4 HQ S3 C10 HA DA SK DK D8",
      ],
      kitty: "S2 H2 H10",
      bids: ["D13", "-", "-", "C14", "-", "-"],
      goal: "C14",
      buried: "S2 H2 D3",
      friend: "SA",
      tricks: [
        "H7 H8 H4 H9 HQ",
        "S3! C5 S5 JK S7",
        "CA C4 C6 C2 C10",
        "CK C7 CJ C3 S4",
        "CQ H3 D5 D2 D6",
        "C9 D4 H5 H6 D8",
        "H10 S6 D7 D9 HA",
        "DA C8 D10 DJ S9",
        "HJ S8 S10 SJ SK",
        "HK DQ SA SQ DK",
      ],
    },
    move: { kind: "play", turn: 8, values: { C8: 67, HJ: 12, HK: 12 } },
    end: { won: true, side: "주공", money: 100 },
  },
  {
    round: {
      first: 3,
      hands: [
        "H6 D8 C2 S4 S9 H10 SK S2 D3 HA",
        "SQ D6 H2 S6 S5 CK C8 S10 H9 SJ",
        "S3 C6 C7 D9 S7 DJ S8 D7 CJ DK",
        "D2 H5 JK C5 DQ HJ C10 C3 C4 H3",
        "H7 D5 H4 HQ H8 D10 SA C9 D4 CA",
      ],
      kitty: "DA HK CQ",
      bids: ["-", "H13", "-", "-", "-"],
      goal: "H13",
      buried: "D4 D5 C9",
      friend: "JK",
      tricks: [
        "CA C2 C8 C6 C10",
        "DA D3 D6 D7 DQ",
        "HK HA H2 S3 JK",
        "HJ H4 H6 H9 C7",
        "H5 H7 H10 S10 DJ",
        "S2 S5 S7 H3 SA",
        "D10 D8 S6 DK D2",
        "S8 C3 H8 S4 SJ",
        "CQ S9 CK CJ C4",
        "SQ D9 C5 HQ SK",
      ],
    },
    move: { kind: "play", turn: 3, values: { HA: 3, H6: -5, H10: -9 } },
    end: { won: false, side: "야당", money: 10 },
  },
  {
    round: {
      first: 0,
      hands: [
        "D2 H9 S10 HK SQ C9 S7 CK C8 DA",
        "CQ D4 S6 D7 C7 HQ CA H2 S3 H8",
        "D8 SK S8 C4 HA H6 D9 CJ S4 SJ",
        "C2 H10 DK D6 DQ S5 C5 D3 C3 C10",
        "JK S9 H4 C6 SA HJ DJ H7 S2 D5",
      ],
      kitty: "D10 H3 H5",
      bids: ["-", "-", "-", "-", "H13"],
      goal: "H13",
      buried: "C6 S2 D5",
      friend: "HA",
      tricks: [
        "S9 S10 S3 SJ S5",
        "HA H10 H3 H9 H2",
        "C4 C5 H4 C8 C7",
        "JK>H HK H8 H6 C2",
        "HJ D2 HQ S4 C10",
        "S6 S8 D3 SA S7",
        "D10 DA D4 D8 DQ",
        "C9 CQ CJ C3 H5",
        "DJ SQ D7 D9 DK",
        "D6 H7 CK CA SK",
      ],
    },
    move: { kind: "play", turn: 1, values: { S10: 33, SQ: 32, S7: 27 } },
    end: { won: false, side: "야당", money: 20 },
  },
];

/** 추측을 새로 하면 가장 좋은 카드가 바뀌는 걸음. `again`이 새 추측의 평균 돈 */
export const AGAIN_SCENE: ReviewScene<PlayMove> & {
  again: Record<string, number>;
} = {
  round: {
    first: 2,
    hands: [
      "H9 HQ S2 C9 CJ D8 D5 C6 HJ H6",
      "C4 SQ S5 D10 S3 CA H3 D9 JK SA",
      "D4 D6 CK HK H5 S6 C3 H2 C2 DJ",
      "H4 D2 H8 HA C7 S10 C10 D3 C8 CQ",
      "DK S8 D7 C5 H10 H7 S7 S9 SK DQ",
    ],
    kitty: "S4 SJ DA",
    bids: ["-", "-", "-", "-", "S13"],
    goal: "S13",
    buried: "H3 C4 D9",
    friend: "SK",
    tricks: [
      "CA C2 C7 C5 C6",
      "JK>S S6 S10 SK S2",
      "SA H2 D2 S7 D5",
      "SQ C3 D3 S8 H6",
      "SJ D4 H4 S9 D8",
      "D10 DJ C10 DQ H9",
      "D7 C9 DA D6 H8",
      "S3 H5 C8 H10 CJ",
      "S4 CK CQ DK HJ",
      "S5 HK HA H7 HQ",
    ],
  },
  move: { kind: "play", turn: 1, values: { C6: 17, C9: 15, CJ: 10 } },
  end: { won: true, side: "야당", money: -140 },
  again: { C6: -2, C9: -1, CJ: -5 },
};
