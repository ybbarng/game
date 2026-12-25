/*
 * 마이티 고급 2 「조커콜·조커 판단」(joker-play-lessons.ts)에서 다섯 손을 보이는 판. 판과 풀이 표의 꼴은 고급 1(endgame-lessons.ts)과
 * 같다. 컴퓨터끼리 둔 판에서 골랐는데, 세 턴이 남을 때까지 조커와 조커콜 카드가 모두 남아 있는 판이 드물어서 일곱째 턴까지는 두
 * 카드를 되도록 아끼게 했다. 정답이 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import type { EndExample, EndScene } from "./endgame-lessons";

/**
 * 다섯 손을 보이는 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(joker-play-ideas-suite.ts).
 * 외치려고 이 턴을 이기기, 이기지 않고 넘기기, 같은 편이 외치게 선 넘기기, 당하기 전에 조커 쓰기, 조커 아끼기, 상대편이 외치지 못하게 하기
 */
export type JokerPlayConcept =
  | "take"
  | "yield"
  | "pass"
  | "escape"
  | "wait"
  | "deny";

export interface JokerPlayProblem extends EndScene {
  concept: JokerPlayConcept;
  answer: string;
  /** 카드마다 그렇게 되는 까닭. 몇 장을 얻는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
  /** 까닭 안에서 「누가 다르게 냈다면」을 말하는 문장과 그 수순. 시험이 이 문장만 이 수순과 견준다 */
  detours?: Record<string, { text: string; line: string }>;
}

/** 설명 쪽의 주제. 쪽마다 개념 하나를 다룬다 */
export type JokerPlayPage = JokerPlayConcept;

/** 설명 쪽마다 바로 뒤에 두는 문제 */
export const JOKER_PLAY_PROBLEMS: Record<
  JokerPlayPage,
  readonly JokerPlayProblem[]
> = {
  take: [
    {
      concept: "take",
      standard: true,
      answer: "SA",
      game: {
        hands: [
          "SA SQ DQ HJ C5 S3 DA C6 H3 S5",
          "DJ H5 HQ H4 H8 D6 C3 D5 S4 D2",
          "C10 S10 H2 H10 D9 S6 JK S2 C4 S8",
          "C7 C9 CQ H9 H6 CA CK D10 HK CJ",
          "C2 D3 D8 H7 SK D7 C8 SJ S7 D4",
        ],
        kitty: "S9 DK HA",
        declarer: 3,
        goal: "C17",
        buried: "D10 DK S9",
        friend: "SA",
        tricks: [
          "HA H7 H3 H4 H2",
          "CA C2 C5 C3 C4",
          "CK C8 C6 D2 C10",
          "H6 D3 HJ HQ H10",
          "S4 S6 C7 S7 SQ",
          "H9 D4 S5 H5 S2",
          "HK D7 DQ H8 S8",
          "C9 D8",
        ],
      },
      lines: {
        SA: "SA D5 D9 / S3! D6 JK CJ SJ / CQ SK DA DJ S10",
        S3: "S3 DJ JK / D9 CJ SJ SA D5 / DA D6 S10 CQ SK",
        DA: "DA DJ JK / D9 CJ SJ S3 D5 / CQ SK SA D6 S10",
      },
      why: {
        SA: "마이티로 이겨서 선이 돼요. 다음 턴에 ♠3을 내며 외치면 서연의 조커가 힘없이 나와요. 남은 두 턴은 지호가 기루다로 이겨요.",
        S3: "외치기 전에 서연이 조커로 이겨서 ◆J를 가져가요.",
        DA: "외치기 전에 서연이 조커로 이겨서 ◆A와 ◆J를 가져가요. 조커가 이미 나왔으니 내 ♠3은 보통 카드예요.",
      },
    },
  ],
  yield: [
    {
      concept: "yield",
      answer: "S3",
      game: {
        hands: [
          "S9 C8 DA HK H8 S2 C5 C4 S3 C9",
          "C2 C7 C10 CQ HA D2 H9 JK H10 S5",
          "D10 H6 DQ HQ D5 SK D9 S4 SA D3",
          "SQ S7 S10 D7 DK SJ H3 HJ CA CK",
          "CJ H4 H5 D6 S6 S8 D8 H2 D4 DJ",
        ],
        kitty: "C3 C6 H7",
        declarer: 1,
        goal: "C13",
        buried: "D2 S5 H7",
        friend: "SA",
        tricks: [
          "HA H6 H3 H2 H8",
          "C2 D3 CK CJ C4",
          "S7 S8 S9 C3 SK",
          "C6 S4 CA H4 C5",
          "D7 D8 DA C7 D10",
          "H9 HQ HJ H5 HK",
          "S2 C10 SA S10 S6",
          "D5 DK DJ",
        ],
      },
      lines: {
        C8: "C8 JK / CQ D9 SJ D4 C9 / H10 DQ SQ D6 S3",
        S3: "S3 JK / H10 D9 SJ D4 C8 / C9 CQ DQ SQ D6",
        C9: "C9 JK / CQ D9 SJ D4 C8 / H10 DQ SQ D6 S3",
      },
      why: {
        C8: "기루다로 간을 쳐도 뒤에 내는 민준이 조커로 이겨요. 다음 턴도 민준이 ♣Q로 이기고, 내 ♣9까지 가져가요.",
        S3: "이 턴은 민준이 조커로 이겨요. 조커가 나오면 외칠 일이 없으니 ♠3부터 버려요. 남은 두 턴에 낼 기루다 ♣8과 ♣9를 모두 남겨서, 민준이 ♥10과 ♣Q를 어느 차례로 내도 ♥10은 내가 가져와요.",
        C9: "기루다로 간을 쳐도 뒤에 내는 민준이 조커로 이겨요. 다음 턴도 민준이 ♣Q로 이기고, 내 ♣8까지 가져가요.",
      },
    },
  ],
  pass: [
    {
      concept: "pass",
      standard: true,
      answer: "D6",
      game: {
        hands: [
          "D4 H10 CA HK S3 DK HJ C4 S9 D6",
          "DJ D9 SJ SQ S6 S7 C6 DA S2 D8",
          "CQ D10 D3 D2 H7 C10 CJ C2 D7 H8",
          "C9 D5 S8 CK H3 S5 C3 H5 H9 S4",
          "S10 C8 HA C5 SA C7 SK H2 H4 JK",
        ],
        kitty: "H6 HQ DQ",
        declarer: 1,
        goal: "S16",
        buried: "S2 S6 C6",
        friend: "JK",
        tricks: [
          "H6 H7 H9 HA H10",
          "H2 HJ HQ H8 H3",
          "SQ D2 S4 S10 S3",
          "SJ C2 S5 SK S9",
          "H4 HK S7 D3 H5",
          "D8 D10 D5 SA D4",
          "C5 CA D9 C10 C9",
        ],
      },
      lines: {
        DK: "DK DJ D7 C3 C7 / C4 DQ CJ CK JK / C8 D6 DA CQ S8",
        C4: "C4 DJ CJ C3 C7 / D7 S8 JK D6 DQ / C8 DK DA CQ CK",
        D6: "D6 DJ D7 S8 C7 / C3! JK C4 DQ CJ / CQ CK C8 DK DA",
      },
      why: {
        DK: "지호가 ♠8로 간을 치면 하린이 조커로 이겨서 ◆K까지 가져가요. 간을 치지 않으면 내가 이겨서 선이 지호에게 가지 않아요. 다음 턴은 하린이 조커로 이겨요.",
        C4: "지호가 ♣K를 내면 뒤에 내는 하린이 조커로 이겨서 ♣K까지 가져가요. 그래서 지호는 ♣3을 내는데, 이제 외칠 카드가 없어서 다음 턴은 하린이 조커로 이겨요.",
        D6: "지호가 ♠8로 간을 쳐서 이기고 선이 돼요. 다음 턴에 지호가 ♣3을 내며 외쳐서 하린의 조커가 힘을 잃고, 서연이 ♣J로 이겨요. 하린이 이 턴에 조커로 이겨도, 내 ◆K가 아직 손에 있어서 여당은 한 장이 모자라요.",
      },
      detours: {
        DK: {
          text: "지호가 ♠8로 간을 치면 하린이 조커로 이겨서 ◆K까지 가져가요.",
          line: "DK DJ D7 S8 JK / C8 C4 DA CQ CK / DQ CJ C3 C7 D6",
        },
        C4: {
          text: "지호가 ♣K를 내면 뒤에 내는 하린이 조커로 이겨서 ♣K까지 가져가요.",
          line: "C4 DJ CJ CK JK / C8 D6 DA CQ C3 / DQ D7 S8 C7 DK",
        },
        D6: {
          text: "하린이 이 턴에 조커로 이겨도, 내 ◆K가 아직 손에 있어서 여당은 한 장이 모자라요.",
          line: "D6 DJ D7 S8 JK / C8 C4 DQ CQ CK / C3 C7 DK DA CJ",
        },
      },
    },
  ],
  escape: [
    {
      concept: "escape",
      standard: true,
      answer: "JK",
      game: {
        hands: [
          "CJ C8 C5 SQ JK D8 C7 S5 H6 S8",
          "DA H4 SA H7 C4 D7 C3 DQ C6 DJ",
          "HK D6 D3 HJ CK DK CA D10 SK D9",
          "D2 C2 SJ HQ C10 S6 C9 H8 H10 H5",
          "HA S3 S4 D4 S2 S7 S10 CQ S9 H3",
        ],
        kitty: "D5 H2 H9",
        declarer: 2,
        goal: "D17",
        buried: "SK H2 H9",
        friend: "SA",
        tricks: [
          "CA C2 CQ C5 C4",
          "DK D2 D4 D8 DJ",
          "D10 H5 S2 S5 D7",
          "D9 S6 S3 H6 DQ",
          "H4 HJ HQ HA C7",
          "S4 S8 SA HK SJ",
          "C6 CK C9 H3 C8",
          "D6 H8 S7",
        ],
      },
      lines: {
        CJ: "CJ DA / C3! D3 C10 S9 JK / D5 H10 S10 SQ H7",
        SQ: "SQ DA / C3! D3 C10 S9 JK / D5 H10 S10 CJ H7",
        JK: "JK DA / CJ C3 D3 C10 S9 / D5 H10 S10 SQ H7",
      },
      why: {
        CJ: "민준이 ◆A로 이겨서 선이 돼요. 다음 턴에 민준이 ♣3을 내며 외쳐서, 내 조커는 한 턴도 이기지 못해요.",
        SQ: "민준이 ◆A로 이겨서 선이 돼요. 다음 턴에 민준이 ♣3을 내며 외쳐서, 내 조커는 한 턴도 이기지 못해요.",
        JK: "조커로 이겨서 민준의 ◆A까지 가져와요. 조커를 이미 썼으니 민준의 ♣3은 보통 카드예요.",
      },
    },
  ],
  wait: [
    {
      concept: "wait",
      standard: true,
      answer: "S9",
      game: {
        hands: [
          "H10 HK S6 S9 D3 JK C2 D7 H8 S5",
          "SQ C10 C6 C4 H9 S10 C3 SK C5 D5",
          "S2 S8 H2 DJ DK H4 CQ S3 HJ S7",
          "DA SJ S4 SA CJ D2 D9 H6 D8 CK",
          "CA H3 HQ D6 D4 D10 H7 DQ H5 C7",
        ],
        kitty: "C9 HA C8",
        declarer: 3,
        goal: "D13",
        buried: "H6 S4 C8",
        friend: "JK",
        tricks: [
          "HA H3 H10 H9 H2",
          "DA D4 D3 D5 DJ",
          "D9 D10 D7 C4 DK",
          "S2 SJ D6 S5 S10",
          "CA C2 C10 CQ SA",
          "D8 DQ S6 C5 S3",
          "H5 H8 C6 HJ D2",
          "C9 C7",
        ],
      },
      lines: {
        HK: "HK C3 H4 / CJ H7 JK SQ S7 / S9 SK S8 CK HQ",
        S9: "S9 C3 H4 / CJ H7 JK SQ S7 / HK SK S8 CK HQ",
        JK: "JK C3 H4 / HK SQ S7 CJ H7 / S9 SK S8 CK HQ",
      },
      why: {
        HK: "이 턴은 지호가 ♣9로 이기고, 다음 턴은 내가 조커로 이겨요. 하지만 ♥K를 이미 써서, 마지막 턴은 민준이 ♠K로 이겨요.",
        S9: "이 턴은 주공인 지호가 ♣9로 이겨서 다음 턴의 선도 지호예요. 조커콜을 당할 일이 없으니, 다음 턴에 남긴 조커로 ♣J와 ♠Q를 가져와요. 마지막 턴도 내 ♥K가 이겨요.",
        JK: "같은 편인 지호가 이미 이기고 있는데 조커를 써요. 다음 턴은 ♥K로 이기지만, 마지막 턴은 민준이 ♠K로 이겨요.",
      },
    },
  ],
  deny: [
    {
      concept: "deny",
      standard: true,
      answer: "H8",
      game: {
        hands: [
          "D5 H4 DA S4 S10 HA S7 D7 SQ CQ",
          "S9 H9 C6 H7 H10 DJ D4 D8 S5 H5",
          "JK D2 C10 SJ C4 C8 D6 S6 S3 D3",
          "DK H3 CK SA HK HQ C3 CJ S2 C2",
          "HJ C5 C7 D9 D10 H6 SK DQ H2 S8",
        ],
        kitty: "C9 H8 CA",
        declarer: 0,
        goal: "S13",
        buried: "H4 D5 D7",
        friend: "JK",
        tricks: [
          "HA H5 D2 H3 H2",
          "CA C6 C4 C2 C5",
          "SQ S5 S3 SA S8",
          "S2 SK S4 S9 S6",
          "D9 DA D4 D3 DK",
          "S10 H7 SJ CJ H6",
          "D6 HQ D10 S7 D8",
        ],
      },
      lines: {
        CQ: "CQ H9 C8 CK C7 / C3! HJ C9 H10 JK / H8 DJ C10 HK DQ",
        C9: "C9 H10 C8 CK C7 / C3! HJ CQ H9 JK / H8 DJ C10 HK DQ",
        H8: "H8 H9 JK HK HJ / C10 C3 C7 CQ H10 / C9 DJ C8 CK DQ",
      },
      why: {
        CQ: "지호가 ♣K로 이겨서 선이 돼요. 다음 턴에 지호가 ♣3을 내며 외쳐서, 같은 편인 서연의 조커가 힘을 잃어요.",
        C9: "지호가 ♣K로 이겨서 선이 돼요. 다음 턴에 지호가 ♣3을 내며 외쳐서, 같은 편인 서연의 조커가 힘을 잃어요.",
        H8: "같은 편인 서연이 조커로 이겨서 ♥K와 ♥J를 가져와요. 지호는 선이 되지 못해 외칠 수 없고, 다음 턴은 내 ♣Q가 이겨요.",
      },
    },
  ],
};

/** 어느 방법을 쓸지 알리지 않는 문제 */
export const JOKER_PLAY_MIXED: readonly JokerPlayProblem[] = [
  {
    concept: "deny",
    standard: true,
    answer: "HQ",
    game: {
      hands: [
        "SQ C9 H4 S8 D2 HQ S3 D10 S2 DQ",
        "H10 H3 D6 H8 S6 S4 C6 DK D5 D7",
        "C2 S5 HK HA SK S7 C7 SA CA S10",
        "H6 CK D8 H2 H9 H7 DA H5 C3 CJ",
        "SJ C4 C8 HJ JK D3 D9 C5 CQ S9",
      ],
      kitty: "D4 DJ C10",
      declarer: 2,
      goal: "S16",
      buried: "D4 C2 DJ",
      friend: "DA",
      tricks: [
        "HA H2 HJ H4 H3",
        "CA CJ C4 C9 C6",
        "SA H5 S9 S2 S4",
        "SK H6 SJ S3 S6",
        "S10 H7 D3 SQ D5",
        "D2 D6 S5 D8 D9",
        "C7 CK C5 S8 D7",
      ],
    },
    lines: {
      HQ: "HQ H8 HK H9 JK / C8 D10 H10 C10 C3 / S7 DA CQ DQ DK",
      D10: "D10 DK C10 DA C8 / C3! JK HQ H8 S7 / HK H9 CQ DQ H10",
      DQ: "DQ DK C10 DA C8 / C3! JK D10 H8 S7 / HK H9 CQ HQ H10",
    },
    why: {
      HQ: "같은 야당인 하린이 조커로 이겨서 서연의 ♥K까지 가져와요. 지호가 마이티로 이겨서 선이 되려 해도, 뒤에 내는 하린이 조커를 버려서 외칠 일이 없어져요.",
      D10: "지호가 마이티 ◆A로 이겨서 선이 돼요. 다음 턴에 지호가 ♣3을 내며 외쳐서 하린의 조커가 힘을 잃어요.",
      DQ: "지호가 마이티 ◆A로 이겨서 선이 돼요. 다음 턴에 지호가 ♣3을 내며 외쳐서 하린의 조커가 힘을 잃어요.",
    },
    detours: {
      HQ: {
        text: "지호가 마이티로 이겨서 선이 되려 해도, 뒤에 내는 하린이 조커를 버려서 외칠 일이 없어져요.",
        line: "HQ H8 HK DA JK / H9 C8 D10 H10 C10 / DK S7 C3 CQ DQ",
      },
    },
  },
  {
    concept: "take",
    standard: true,
    answer: "S7",
    game: {
      hands: [
        "CA H8 CJ CQ D3 D5 S5 S9 C3 S7",
        "H9 C4 CK H7 S10 C6 D6 D4 HJ H4",
        "S4 SJ DA H5 H6 C2 SA D9 DJ S2",
        "SK S3 C7 S8 SQ C8 HQ DK D10 H10",
        "JK S6 HA C9 DQ C10 D2 H2 D8 D7",
      ],
      kitty: "HK C5 H3",
      declarer: 2,
      goal: "S14",
      buried: "C2 C5 H3",
      friend: "JK",
      tricks: [
        "H5 H10 HA H8 H4",
        "D2 D3 D4 D9 D10",
        "C7 C9 CJ CK SJ",
        "SA S3 S6 S5 S10",
        "S4 S8 H2 S9 C4",
        "D5 D6 DJ DK D7",
        "C8 C10 CQ C6 S2",
        "H6 HQ D8",
      ],
    },
    lines: {
      CA: "CA HJ / SQ JK S7 H7 HK / DQ C3 H9 DA SK",
      C3: "C3 HJ / SQ JK S7 H7 HK / DQ CA H9 DA SK",
      S7: "S7 H7 / C3! HJ HK SQ JK / SK DQ CA H9 DA",
    },
    why: {
      CA: "같은 야당인 지호가 ♥Q로 이겨서 점수는 얻지만, 외칠 수 있는 내가 선이 되지 못해요. 다음 턴은 하린이 조커로 이겨요.",
      C3: "이 턴은 지호가 ♥Q로 이겨요. 조커콜 카드를 버려서 외칠 수 없고, 다음 턴은 하린이 조커로 이겨요.",
      S7: "간을 쳐서 이기고 선이 돼요. 다음 턴에 ♣3을 내며 외치면 하린의 조커가 힘없이 나오고, 지호가 ♠Q로 이겨요.",
    },
  },
  {
    concept: "escape",
    standard: true,
    answer: "JK",
    game: {
      hands: [
        "JK S5 H3 S4 CA HK H10 DJ H5 D9",
        "D2 SA S2 D7 H8 C9 D5 S6 DQ C7",
        "C6 S3 CK C8 H4 D3 D6 D10 SK H9",
        "C4 SQ CQ D4 H2 CJ DK S7 C2 SJ",
        "H7 S9 C5 DA H6 S8 C10 HQ C3 HJ",
      ],
      kitty: "S10 HA D8",
      declarer: 0,
      goal: "H13",
      buried: "S5 S4 S10",
      friend: "SA",
      tricks: [
        "CA C7 C6 C2 C5",
        "H3 H8 H9 H2 HJ",
        "H6 H10 D2 H4 C4",
        "H5 S2 S3 D4 H7",
        "S8 HK S6 SK S7",
        "D8 D5 D10 DK DA",
        "S9 HA SA D3 SJ",
        "D7 D6 CJ HQ",
      ],
    },
    lines: {
      JK: "JK / DJ DQ C8 SQ C3 / C9 CK CQ C10 D9",
      DJ: "DJ / C3! JK C9 C8 CQ / SQ C10 D9 DQ CK",
      D9: "D9 / C3! JK C9 C8 CQ / SQ C10 DJ DQ CK",
    },
    why: {
      JK: "조커로 이겨서 ♣J와 ♥Q를 가져와요. 조커를 이미 썼으니 하린의 ♣3은 보통 카드이고, 다음 턴은 같은 편인 민준이 ◆Q로 이겨요.",
      DJ: "하린이 ♥Q로 이겨서 선이 돼요. 다음 턴에 하린이 ♣3을 내며 외쳐서 내 조커가 힘을 잃어요.",
      D9: "하린이 ♥Q로 이겨서 선이 돼요. 다음 턴에 하린이 ♣3을 내며 외쳐서 내 조커가 힘을 잃어요.",
    },
  },
  {
    concept: "pass",
    standard: true,
    answer: "H6",
    game: {
      hands: [
        "D9 D7 C9 H6 D3 D5 HA D8 DQ CQ",
        "H2 C3 S4 H4 S5 CA SA H10 H7 C7",
        "SK C5 H5 DJ H9 HJ D2 D4 D6 C2",
        "C8 H3 C10 SQ S2 SJ S9 H8 CK S7",
        "C4 D10 HQ S8 DK JK S6 C6 CJ S3",
      ],
      kitty: "S10 DA HK",
      declarer: 0,
      goal: "D17",
      buried: "C9 CQ S10",
      friend: "SA",
      tricks: [
        "HA H2 H5 H3 HQ",
        "DA S4 D2 S2 D10",
        "DQ H4 D4 S7 DK",
        "S3 D3 S5 SK S9",
        "D9 H7 DJ C8 C4",
        "C2 C10 CJ D5 CA",
        "D8 C7 D6 H8 S6",
      ],
    },
    lines: {
      D7: "D7 C3 HJ SJ JK / C6 H6 SA C5 CK / H10 H9 SQ S8 HK",
      H6: "H6 SA H9 SJ C6 / C3! C5 CK JK D7 / HK H10 HJ SQ S8",
      HK: "HK SA H9 SJ C6 / C3 C5 CK JK H6 / S8 D7 H10 HJ SQ",
    },
    why: {
      D7: "하린이 조커로 이겨서 ♥J와 ♠J를 가져가요. 조커가 이미 나왔으니 민준의 ♣3은 보통 카드예요.",
      H6: "민준이 마이티로 이겨서 선이 돼요. 다음 턴에 민준이 ♣3을 내며 외쳐서 하린의 조커가 힘없이 나오고, 내 ◆7이 이겨요.",
      HK: "민준이 마이티로 이겨서 선이 돼요. 다음 턴에 민준이 ♣3을 내며 외치고 내가 ◆7로 이겨도, 마지막 턴은 서연이 ♥J로 이겨요. 외치지 않으면 다음 턴은 하린이 조커로 이기고, 마지막 턴에 내 ◆7이 이겨도 한 장이 모자라요.",
    },
    detours: {
      HK: {
        text: "다음 턴에 민준이 ♣3을 내며 외치고 내가 ◆7로 이겨도, 마지막 턴은 서연이 ♥J로 이겨요.",
        line: "HK SA H9 SJ C6 / C3! C5 CK JK D7 / H6 H10 HJ SQ S8",
      },
    },
  },
];

/** 설명에 쓰는 판 */
export const JOKER_PLAY_EXAMPLES: Record<JokerPlayPage, EndExample> = {
  take: {
    answer: "C9",
    game: {
      hands: [
        "C8 S3 HJ SJ C2 D3 DQ C9 C4 S10",
        "SK H7 S4 S7 D9 CA DA CK CJ HK",
        "D8 H8 D7 SQ HQ D10 S2 C10 S9 H5",
        "D6 H6 D2 C7 HA S8 H10 DK D5 H3",
        "D4 H9 DJ CQ C5 H2 JK SA S5 C6",
      ],
      kitty: "H4 S6 C3",
      declarer: 4,
      goal: "C13",
      buried: "D4 DJ H2",
      friend: "CA",
      tricks: [
        "H4 HJ HK H5 HA",
        "S8 S5 S10 SK S2",
        "DA D7 D2 C3 D3",
        "C5 C8 CJ C10 C7",
        "CA D8 H3 C6 C2",
        "S4 S9 H10 S6 SJ",
        "C4 CK H8 D5 CQ",
        "H7 HQ H6 H9",
      ],
    },
    lines: {
      S3: "S3 / D10 D6 JK DQ D9 / SA C9 S7 SQ DK",
      DQ: "DQ / D10 D6 JK S3 D9 / SA C9 S7 SQ DK",
      C9: "C9 / S3! S7 SQ DK JK / D10 D6 SA DQ D9",
    },
  },
  yield: {
    answer: "S3",
    game: {
      hands: [
        "HK S9 SA C6 S3 SK S4 SJ DJ C9",
        "S8 H3 D8 H9 D4 CJ HA DA S6 HJ",
        "S2 H5 S5 SQ D6 D5 CQ C8 C10 S10",
        "C2 C5 CA H8 CK D2 H6 C4 D10 HQ",
        "H10 S7 JK H2 DQ H7 H4 D9 C3 DK",
      ],
      kitty: "D3 C7 D7",
      declarer: 3,
      goal: "C14",
      buried: "H8 H6 HQ",
      friend: "SA",
      tricks: [
        "D2 D9 DJ DA D5",
        "S6 S10 C2 S7 SJ",
        "CA C3 C6 CJ C8",
        "CK H2 C9 H3 C10",
        "C7 H4 S4 D4 CQ",
        "S2 C4 H7 S9 S8",
        "D3 DQ HK D8 D6",
        "H10",
      ],
    },
    lines: {
      SA: "SA H9 H5 C5 / S3! HJ SQ D7 JK / S5 D10 DK SK HA",
      S3: "S3 H9 H5 C5 / D7 JK SA HJ S5 / SK HA SQ D10 DK",
      SK: "SK H9 H5 C5 / D7 JK S3 HJ SQ / DK SA HA S5 D10",
    },
  },
  pass: {
    answer: "D9",
    game: {
      hands: [
        "SK C7 S5 HA H8 CA D3 H3 H7 H6",
        "DK C10 S3 D6 DQ D8 SQ S7 S9 C2",
        "C9 D10 C5 CK D4 H4 S4 H10 S2 S8",
        "HK C3 H2 D7 SA D5 C8 CJ H5 SJ",
        "CQ C4 JK S6 D2 HJ S10 DJ C6 H9",
      ],
      kitty: "D9 DA HQ",
      declarer: 0,
      goal: "H17",
      buried: "SK S5 C7",
      friend: "SA",
      tricks: [
        "CA C2 C5 C8 C4",
        "DA D6 D4 D5 D2",
        "HA S3 H4 H2 H9",
        "HQ S7 H10 H5 HJ",
        "H8 D8 S2 HK S6",
        "D7 DJ D3 DQ D10",
        "S9 S4 SJ S10 H3",
      ],
    },
    lines: {
      H7: "H7 C10 S8 C3 JK / C6 H6 SQ C9 CJ / D9 DK CK SA CQ",
      H6: "H6 C10 S8 C3 JK / C6 H7 SQ C9 CJ / D9 DK CK SA CQ",
      D9: "D9 DK S8 SA C6 / C3! JK H6 C10 C9 / H7 SQ CK CJ CQ",
    },
  },
  escape: {
    answer: "JK",
    game: {
      hands: [
        "S10 JK DA HA D10 S5 S2 SQ C2 C5",
        "C4 D2 D4 SA CQ D3 D6 DQ H7 H3",
        "D5 H9 C8 C9 CA D7 C10 S9 H4 H10",
        "CK H6 S3 H5 D9 HQ S8 C7 CJ SK",
        "S4 C3 SJ DJ D8 H2 S6 C6 DK S7",
      ],
      kitty: "H8 HK HJ",
      declarer: 1,
      goal: "D13",
      buried: "C4 H3 CQ",
      friend: "JK",
      tricks: [
        "H7 H9 HQ H2 HA",
        "S2 SA S9 S3 S4",
        "DQ D5 D9 DK D10",
        "S6 S10 D2 D7 S8",
        "CA C7 C6 C2 D3",
        "D6 H4 H5 D8 DA",
        "S5 D4 C8 SK S7",
        "H8 H10 H6 DJ",
      ],
    },
    lines: {
      JK: "JK / SQ HJ C9 CJ SJ / C5 HK C10 CK C3",
      SQ: "SQ / C3! JK HJ C9 CJ / CK SJ C5 HK C10",
      C5: "C5 / C3! JK HJ C9 CJ / CK SJ SQ HK C10",
    },
  },
  wait: {
    answer: "S9",
    game: {
      hands: [
        "S7 H8 SJ JK S9 D7 D5 HA S3 H9",
        "S5 C2 HK H7 D6 C4 D4 HJ SA SQ",
        "SK H2 C7 DK DA C8 HQ D9 S2 C5",
        "C3 DJ D10 S10 CK CQ H5 S6 D8 H6",
        "H3 C9 C6 H4 D2 CA H10 D3 DQ S8",
      ],
      kitty: "CJ C10 S4",
      declarer: 0,
      goal: "S14",
      buried: "D5 D7 C10",
      friend: "DA",
      tricks: [
        "HA H7 H2 H5 H3",
        "S3 S5 SK S6 S8",
        "C5 CQ CA CJ C2",
        "D2 S4 D4 D9 D8",
        "S7 SQ S2 S10 D3",
        "D6 DK D10 DQ SJ",
        "H8 HJ HQ H6 H4",
        "C7 CK C6",
      ],
    },
    lines: {
      JK: "JK C4 / S9 SA DA C3 H10 / C8 DJ C9 H9 HK",
      S9: "S9 C4 / JK>S SA C8 C3 C9 / H9 HK DA DJ H10",
      H9: "H9 C4 / DJ C9 JK HK DA / C8 C3 H10 S9 SA",
    },
  },
  deny: {
    answer: "D7",
    game: {
      hands: [
        "HQ D10 DJ C2 HA D7 DQ C4 SA H10",
        "SK D6 CJ C10 D5 SJ H4 D2 S6 S8",
        "C8 HJ HK D9 CA D8 H5 CQ S10 C9",
        "H2 S7 JK DA H8 D3 H6 DK S4 S9",
        "D4 S5 H3 C7 S2 SQ H9 CK C5 C3",
      ],
      kitty: "C6 H7 S3",
      declarer: 0,
      goal: "D13",
      buried: "C2 C4 C6",
      friend: "JK",
      tricks: [
        "HA H4 H5 H2 H3",
        "DQ D2 D8 D3 D4",
        "DJ D5 D9 DK S2",
        "S4 S5 S3 S6 S10",
        "CA DA C5 SA C10",
        "D10 D6 C8 H6 C7",
        "H7 S8 HJ H8 H9",
        "C9 S7 CK",
      ],
    },
    lines: {
      HQ: "HQ CJ / C3! H10 SJ CQ JK / HK S9 SQ D7 SK",
      D7: "D7 CJ / H10 SJ HK JK C3 / S9 SQ HQ SK CQ",
      H10: "H10 CJ / C3! HQ SJ CQ JK / HK S9 SQ D7 SK",
    },
  },
};
