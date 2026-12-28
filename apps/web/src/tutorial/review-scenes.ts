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
    { kind: "play", turn: 1, values: { D7: -1, DQ: -10 } },
    {
      kind: "play",
      turn: 3,
      values: {
        H2: -8,
        H5: -9,
        H4: -9,
        S9: -10,
        S3: -11,
        HJ: -14,
        HK: -15,
        DQ: -21,
      },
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
  move: { kind: "play", turn: 8, values: { D3: -64, D5: -63, DQ: -69 } },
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
      move: { kind: "play", turn: 8, values: { S6: 20, CQ: 28, S5: 20 } },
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
      // 내 평균이 −인데 좋은 수가 아니다. 「−면 좋은 수」로는 풀리지 않게 한다
      round: 1101,
      move: {
        kind: "play",
        turn: 7,
        values: { SJ: -17, S5: -14, DJ: -15, D7: -17 },
      },
      end: { won: false, side: "야당", money: 20 },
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
    round: 1472,
    move: { kind: "play", turn: 4, values: { C9: 53, SA: 83, CQ: 28 } },
    end: { won: true, side: "주공", money: 40 },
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
    // 공약의 차이가 가장 크지만 다시 볼 만큼은 아니다. 공약 단계의 기준을 알아야 풀린다
    round: 1723,
    moves: [
      { kind: "bid", chose: "pass", goal: "C14", bid: 54, pass: 27 },
      {
        kind: "play",
        turn: 3,
        values: { C3: -2, C10: 0, CK: -1, CQ: -1, JK: -2 },
      },
      {
        kind: "play",
        turn: 6,
        values: { CK: 10, D9: 18, HK: 16, C10: 10, CQ: 10 },
      },
      { kind: "play", turn: 8, values: { D9: 17, HK: 20, C10: 8 } },
    ],
    end: { won: true, side: "프렌드", money: 40 },
  },
  {
    round: 4023,
    moves: [
      {
        kind: "play",
        turn: 3,
        values: {
          D2: -14,
          H8: -13,
          S5: -14,
          H3: -14,
          S3: -14,
          D9: -18,
          SK: -22,
          DA: -28,
        },
      },
      { kind: "play", turn: 5, values: { D9: -34, DA: -19 } },
      { kind: "play", turn: 6, values: { S3: -36, SK: -28, S5: -36 } },
      { kind: "play", turn: 7, values: { SK: -8, S5: -3, H8: -10, DA: -10 } },
    ],
    end: { won: true, side: "야당", money: -30 },
  },
  {
    round: 2553,
    moves: [
      {
        kind: "play",
        turn: 3,
        values: {
          CK: 8,
          C8: 14,
          C5: 11,
          H7: 9,
          D10: 8,
          SA: 7,
          DK: 7,
          CJ: -1,
        },
      },
      {
        kind: "play",
        turn: 4,
        values: { CJ: 12, SA: 17, C8: 16, H7: 14, C5: 13, D10: 10, DK: 3 },
      },
      { kind: "play", turn: 8, values: { C5: -57, D10: -34, DK: -77 } },
      { kind: "play", turn: 9, values: { D10: -54, DK: 9 } },
    ],
    end: { won: false, side: "주공", money: -100 },
  },
];

/** 순서가 바뀌기 쉬운 두 카드를 묻는 문제 */
export const CLOSE_SCENES: readonly ReviewScene<PlayMove>[] = [
  {
    // 정답처럼 낮은 카드끼리의 짝이다. 카드의 높낮이만 봐서는 풀리지 않게 한다
    round: 1808,
    move: { kind: "play", turn: 8, values: { H3: 49, D8: 20, SQ: 14 } },
    end: { won: true, side: "프렌드", money: 60 },
  },
  {
    round: 1057,
    move: { kind: "play", turn: 5, values: { SA: 1, S6: -10, S7: -10 } },
    end: { won: true, side: "야당", money: 0 },
  },
  {
    round: 1054,
    move: { kind: "play", turn: 1, values: { H2: -2, H7: -3, HQ: -10 } },
    end: { won: true, side: "야당", money: -40 },
  },
];

/** 추측을 새로 하면 가장 좋은 카드가 바뀌는 걸음. `again`이 새 추측의 평균 돈 */
export const AGAIN_SCENE: ReviewScene<PlayMove> & {
  again: Record<string, number>;
} = {
  round: 1893,
  move: { kind: "play", turn: 1, values: { C3: -33, C8: -29, CJ: -31 } },
  end: { won: true, side: "프렌드", money: 20 },
  again: { C3: -24, C8: -25, CJ: -26 },
};
