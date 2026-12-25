/*
 * 마이티 고급 5 「내 판 복기하기」(review-lessons.ts)의 해설 값. 표준 5마에서 나는 입문 컴퓨터, 나머지는 중수가 둔 판에서 조건에 맞는
 * 걸음을 골랐다(docs/60-curriculum-mighty.md 고급 5). 평균 돈은 다시 보기 해설이 그 걸음에서 셈한 값을 화면 돈으로 반올림한 것이다.
 * 판 기록은 시험만 읽어 `review-record-suite.ts`에 두고, `review-values.test.ts`가 판을 엔진으로 다시 두고 모두 다시 셈한다.
 */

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
  /** 내가 부른 공약(포기했으면 없음) */
  called?: string;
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
  /** 판의 씨앗(`review-record-suite.ts`) */
  round: number;
  move: M;
  end: RoundEnd;
}
/** 한 판에서 내가 고른 것 여럿 */
export interface RoundScene {
  round: number;
  moves: readonly ReviewMove[];
  end: RoundEnd;
}

/** 「평균 돈 읽기」의 표 */
export const EXAMPLE_MOVE: ReviewScene<PlayMove> = {
  round: 1524,
  move: { kind: "play", turn: 7, values: { D10: -3, S9: 16, D9: 11, SA: -7 } },
  end: { won: true, side: "주공", money: 20 },
};

/** 「출마와 포기의 평가」의 표. 내가 부른 무늬와 해설이 셈한 무늬가 다르다 */
export const EXAMPLE_BID: ReviewScene<BidMove> = {
  round: 1004,
  move: {
    kind: "bid",
    chose: "bid",
    called: "H13",
    goal: "S13",
    bid: -15,
    pass: 8,
  },
  end: { won: true, side: "주공", money: 0 },
};

/** 「진 판에도 좋은 수가 있어요」의 표. 해설이 돈을 셈한 내 걸음을 모두 적었다 */
export const EXAMPLE_ROUND: RoundScene = {
  round: 1075,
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
    { kind: "play", turn: 5, values: { H4: -39, HK: -38, HJ: -39, H5: -39 } },
    { kind: "play", turn: 6, values: { H5: -31, HJ: -31, HK: -31 } },
    { kind: "play", turn: 8, values: { HJ: -42, HK: -43 } },
  ],
  end: { won: true, side: "야당", money: -40 },
};

/** 평균 돈의 뜻을 묻는 문제 */
export const MEANING_SCENE: ReviewScene<PlayMove> = {
  round: 1014,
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
      round: 1066,
      move: {
        kind: "play",
        turn: 7,
        values: { S9: -22, SJ: -21, D10: -22, DQ: -27 },
      },
      end: { won: true, side: "야당", money: -50 },
    },
    {
      round: 1042,
      move: { kind: "play", turn: 8, values: { S6: -18, CQ: -7, S5: -18 } },
      end: { won: false, side: "주공", money: -20 },
    },
    {
      round: 1436,
      move: {
        kind: "play",
        turn: 6,
        values: { D7: 10, S5: 36, S7: 35, SJ: 22, D5: 10 },
      },
      end: { won: true, side: "주공", money: 40 },
    },
    {
      round: 1040,
      move: { kind: "play", turn: 6, values: { C2: 5, CA: 9, CQ: 6, C5: 5 } },
      end: { won: true, side: "야당", money: -30 },
    },
  ],
  bid: [
    {
      round: 1080,
      move: { kind: "bid", chose: "pass", goal: "C13", bid: -46, pass: -18 },
      end: { won: true, side: "야당", money: -40 },
    },
    {
      round: 1026,
      move: { kind: "bid", chose: "pass", goal: "C14", bid: 67, pass: -14 },
      end: { won: true, side: "프렌드", money: 60 },
    },
  ],
};

/** 판의 결과와 다른 평가를 묻는 문제. 돈을 낸 판과 받은 판마다 좋은 수와 그렇지 않은 수를 하나씩 둔다 */
export const LUCK_SCENES: readonly ReviewScene<PlayMove>[] = [
  {
    round: 1273,
    move: { kind: "play", turn: 2, values: { S6: 8, S10: 18, DA: -4, SA: -9 } },
    end: { won: false, side: "주공", money: -60 },
  },
  {
    round: 1061,
    move: { kind: "play", turn: 8, values: { C10: 24, SK: 25, C6: 18 } },
    end: { won: true, side: "프렌드", money: 20 },
  },
  {
    round: 1264,
    move: { kind: "play", turn: 7, values: { D8: 2, H9: 44, HJ: -4, HK: -4 } },
    end: { won: true, side: "주공", money: 80 },
  },
  {
    round: 1085,
    move: {
      kind: "play",
      turn: 7,
      values: { DK: -39, D6: -52, D7: -52, H9: -59 },
    },
    end: { won: true, side: "야당", money: -50 },
  },
];

/** 먼저 다시 볼 곳을 묻는 문제. 한 판에서 내가 고른 것 넷 */
export const FIRST_SCENES: readonly RoundScene[] = [
  {
    round: 2228,
    moves: [
      {
        kind: "play",
        turn: 1,
        values: {
          HA: -20,
          HK: -13,
          D10: -21,
          DA: -21,
          S9: -25,
          H10: -28,
          H8: -34,
        },
      },
      {
        kind: "play",
        turn: 2,
        values: {
          DA: -17,
          HK: -11,
          H8: -12,
          CJ: -14,
          CQ: -14,
          H10: -14,
          CK: -14,
          D10: -24,
          S9: -32,
        },
      },
      {
        kind: "play",
        turn: 6,
        values: { H8: -40, HK: -20, CQ: -34, H10: -35, D10: -41 },
      },
      { kind: "play", turn: 8, values: { CQ: -57, H10: -49, HK: -56 } },
    ],
    end: { won: false, side: "주공", money: -40 },
  },
  {
    round: 1008,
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
    round: 1683,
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

/** 순서가 바뀌기 쉬운 두 카드를 묻는 문제 */
export const CLOSE_SCENES: readonly ReviewScene<PlayMove>[] = [
  {
    round: 1237,
    move: { kind: "play", turn: 8, values: { C8: 67, HJ: 12, HK: 12 } },
    end: { won: true, side: "주공", money: 100 },
  },
  {
    round: 1053,
    move: { kind: "play", turn: 3, values: { HA: 3, H6: -5, H10: -9 } },
    end: { won: false, side: "야당", money: 10 },
  },
  {
    round: 1015,
    move: { kind: "play", turn: 1, values: { S10: 33, SQ: 32, S7: 27 } },
    end: { won: false, side: "야당", money: 20 },
  },
];

/** 추측을 새로 하면 가장 좋은 카드가 바뀌는 걸음. `again`이 새 추측의 평균 돈 */
export const AGAIN_SCENE: ReviewScene<PlayMove> & {
  again: Record<string, number>;
} = {
  round: 1642,
  move: { kind: "play", turn: 5, values: { HA: -13, HJ: -10, H8: -14 } },
  end: { won: true, side: "야당", money: -140 },
  again: { HA: -6, HJ: -8, H8: -9 },
};
