/*
 * 마이티 고급 4 「프렌드의 운영」(friend-play-lessons.ts)에서 다섯 손을 보이는 판. 판과 풀이 표의 꼴은 고급 1(endgame-lessons.ts)과 같다.
 * 나는 늘 주공이 아닌 프렌드다. 프렌드 카드(마이티)를 쥔 판은 조커가 이미 나온 판만 골랐다. 컴퓨터끼리 둔 판에서 골랐고, 정답이
 * 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import type { EndExample, EndScene } from "./endgame-lessons";
import type { JokerPlayDetour } from "./joker-play-boards";

/**
 * 다섯 손을 보이는 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(friend-play-ideas-suite.ts).
 * 프렌드 카드 말고 다른 카드로 이기기, 주공이 이기는 턴에 싣기, 프렌드 카드를 지금 쓰기, 주공에게 선 넘기기, 더 이기고 넘기기
 */
export type FriendConcept = "other" | "load" | "spend" | "pass" | "keep";

export interface FriendPlayProblem extends EndScene {
  concept: FriendConcept;
  answer: string;
  /** 카드마다 그렇게 되는 까닭. 몇 장을 얻는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
  /** 까닭 안에서 「누가 다르게 냈다면」을 말하는 글과 그 수순. 시험이 이 글만 이 수순과 견준다 */
  detours?: Record<string, readonly JokerPlayDetour[]>;
}

/** 설명 쪽마다 바로 뒤에 두는 문제 */
export const FRIEND_PLAY_PROBLEMS: Record<
  FriendConcept,
  readonly FriendPlayProblem[]
> = {
  other: [
    {
      concept: "other",
      answer: "HK",
      game: {
        hands: [
          "HK C4 S7 H10 DK H7 DJ SA D10 C10",
          "C8 H3 H5 HA C3 CA JK D8 D6 DA",
          "S6 S3 D2 CQ C2 S5 H8 S9 C9 SQ",
          "S10 SK H4 S4 C6 D5 H9 HQ C5 SJ",
          "CK D7 CJ H6 HJ D9 D4 DQ H2 S2",
        ],
        kitty: "C7 D3 S8",
        declarer: 1,
        goal: "D17",
        buried: "H3 C3 S8",
        friend: "SA",
        tricks: [
          "HA H8 H4 H2 H10",
          "CA C2 C5 CJ C10",
          "JK>D D2 D5 D4 D10",
          "DA S3 S4 D7 DJ",
          "D8 S5 C6 D9 DK",
          "C4 C7 C9 H9 CK",
          "S2 S7 D3 S6 S10",
          "H5 S9 HQ H6",
        ],
      },
      lines: {
        HK: "HK / H7 D6 CQ SJ HJ / C8 SQ SK DQ SA",
        H7: "H7 / SJ HJ SA D6 SQ / HK C8 CQ SK DQ",
        SA: "SA / HK D6 CQ SJ HJ / C8 SQ SK DQ H7",
      },
      why: {
        HK: "내 뒤에 낼 사람이 없고 ♥K가 지호의 ♥Q보다 높아서, 마이티를 쓰지 않고도 이겨요. 다음 턴에 ♥7을 내면 주공인 민준이 ◆6으로 간을 쳐서 이겨요. 마지막 턴은 남긴 마이티로 이겨요.",
        H7: "지호가 ♥Q로 이겨요. 다음 턴은 마이티로 이겨요. 하지만 마지막 턴에 ♥K를 내면 하린이 ◆Q로 간을 쳐서 이겨요.",
        SA: "이 턴은 이겨요. 다음 턴에 ♥K를 내면 주공인 민준이 ◆6으로 간을 쳐서 이겨요. 하지만 마지막 턴에는 마이티가 없어서 하린이 ◆Q로 이겨요.",
      },
    },
    {
      concept: "other",
      answer: "D4",
      game: {
        hands: [
          "D2 D4 H7 S8 S4 S2 SA DJ C5 DK",
          "CJ S3 C2 C4 S7 C8 HJ H5 D6 H8",
          "JK S6 SQ C6 CK S10 D7 C7 H4 HQ",
          "D9 H9 C9 DA D3 H2 H6 D5 HA CA",
          "SK H3 C10 DQ CQ S5 SJ C3 H10 D10",
        ],
        kitty: "HK D8 S9",
        declarer: 3,
        goal: "D17",
        buried: "H2 C9 S9",
        friend: "SA",
        tricks: [
          "HA H3 H7 H5 H4",
          "CA C3 C5 C2 JK",
          "S6 D3 S5 S2 S3",
          "DA D10 D2 D6 D7",
          "D9 DQ DK C4 C6",
          "DJ S7 C7 D5 C10",
          "S4 C8 S10 D8 SJ",
          "H6 H10",
        ],
      },
      lines: {
        D4: "D4 H8 HQ / SA CJ SQ H9 SK / S8 HJ CK HK CQ",
        S8: "S8 HJ HQ / SQ H9 SK SA H8 / D4 CJ CK HK CQ",
        SA: "SA H8 HQ / D4 CJ SQ HK CQ / S8 HJ CK H9 SK",
      },
      why: {
        D4: "♥가 없으니 ◆4로 간을 쳐서 이겨요. 다음 턴에 마이티를 내면 ♠Q와 ♠K가 따라 나와요. 그래서 마지막 턴은 ♠8로 이겨요.",
        S8: "서연이 ♥Q로 이겨서 점수 카드 세 장을 빼앗겨요. 뒤의 두 턴을 마이티와 ◆4로 이겨도 한 장이 모자라요.",
        SA: "이 턴은 이겨요. 다음 턴도 ◆4로 이겨요. 하지만 마지막 턴에 ♠8을 내면 하린이 ♠K로 이겨요.",
      },
    },
  ],
  load: [
    {
      concept: "load",
      answer: "H10",
      game: {
        hands: [
          "H5 D3 SA C8 S3 H10 S5 SQ C9 S8",
          "D6 C4 JK S2 D8 S9 CJ DQ D7 H4",
          "HK SJ D2 H3 H8 S7 DK HQ DJ D9",
          "D10 S6 S4 S10 HJ H6 D5 CA C3 C7",
          "C6 CQ C2 DA D4 CK H2 H7 H9 C5",
        ],
        kitty: "SK HA C10",
        declarer: 4,
        goal: "C13",
        buried: "SK D4 H2",
        friend: "SA",
        tricks: [
          "DA D3 D6 D2 D5",
          "HA H5 H4 H3 H6",
          "CK C8 C4 S7 CA",
          "S4 C2 S3 S2 SJ",
          "CQ C9 JK H8 C3",
          "S9 DJ S10 C5 SQ",
          "C10 S5 CJ D9 C7",
          "D7 DK D10 C6",
        ],
      },
      lines: {
        SA: "SA / S8 D8 HQ S6 H7 / H10 DQ HK HJ H9",
        H10: "H10 / H7 SA D8 HQ HJ / S8 DQ HK S6 H9",
        S8: "S8 / H7 SA D8 HQ HJ / H10 DQ HK S6 H9",
      },
      why: {
        H10: "주공인 하린이 ♣6으로 간을 쳐서 이기고 있고, 내 뒤에 낼 사람이 없어요. 그래서 ♥10을 실어 세 장을 얻어요. 다음 턴은 마이티로, 마지막 턴은 ♠8로 이겨요.",
        SA: "주공인 하린이 이기고 있던 턴에 마이티를 썼어요. 다음 턴은 ♠8로 이겨요. 하지만 마지막 턴에 ♥10을 내면 서연이 ♥K로 이겨요.",
        S8: "주공인 하린이 이겨요. 다음 턴은 마이티로 이겨요. 하지만 마지막 턴에 남은 ♥10을 내면 서연이 ♥K로 이겨서 한 장이 모자라요.",
      },
    },
  ],
  spend: [
    {
      concept: "spend",
      answer: "SA",
      game: {
        hands: [
          "CQ C4 H2 D2 SK S2 SA S7 C10 C7",
          "HA SJ SQ CK H10 D10 D7 D4 C6 H7",
          "H8 S10 DJ S3 HK CA C2 C8 D8 S8",
          "DK JK H3 S6 DQ HJ C9 DA D9 C3",
          "HQ S5 D5 H5 S9 D6 C5 S4 H6 H9",
        ],
        kitty: "CJ D3 H4",
        declarer: 3,
        goal: "D14",
        buried: "S6 H3 C3",
        friend: "SA",
        tricks: [
          "H4 H5 H2 H7 H8",
          "S3 D3 S4 S2 SJ",
          "JK>D D5 D2 D4 D8",
          "DA D6 C4 D7 DJ",
          "DK S5 S7 D10 C2",
          "C9 C5 C7 CK CA",
          "S8 D9 S9 SK SQ",
          "HJ HQ",
        ],
      },
      lines: {
        CQ: "CQ H10 HK / C8 CJ H6 C10 C6 / DQ H9 SA HA S10",
        SA: "SA H10 HK / C10 C6 C8 CJ H6 / DQ H9 CQ HA S10",
        C10: "C10 H10 HK / C8 CJ H6 CQ C6 / SA HA S10 DQ H9",
      },
      why: {
        SA: "마이티로 이겨서 다섯 장을 얻어요. 다음 턴에 ♣10을 내면 주공인 지호가 ♣J로 이겨요. 마지막 턴도 지호가 ◆Q로 이겨요.",
        CQ: "서연이 ♥K로 이겨서 다섯 장을 빼앗겨요. 다음 턴은 주공인 지호가 ♣J로 이겨요. 마지막 턴을 남긴 마이티로 이겨도 한 장이 모자라요.",
        C10: "서연이 ♥K로 이겨서 다섯 장을 빼앗겨요. 다음 턴은 ♣Q로 이겨요. 마지막 턴을 남긴 마이티로 이겨도 한 장이 모자라요.",
      },
    },
  ],
  pass: [
    {
      concept: "pass",
      answer: "H10",
      game: {
        hands: [
          "H2 D7 H9 C9 C8 S7 D3 DA H10 CK",
          "D6 C2 CA S9 HA S4 D5 SJ C7 S3",
          "D9 H4 D8 D10 SK C6 H3 H8 S6 DK",
          "SQ CQ C10 S2 SA JK H7 H6 H5 S5",
          "D2 S10 S8 C3 DQ HJ C5 DJ CJ D4",
        ],
        kitty: "HK C4 HQ",
        declarer: 3,
        goal: "S13",
        buried: "CQ C10 C4",
        friend: "DA",
        tricks: [
          "H5 HJ H2 HA H3",
          "D5 D8 S2 D2 D3",
          "JK>S S8 S7 S3 S6",
          "SA S10 D7 S4 SK",
          "SQ C3 C8 S9 H4",
          "H6 D4 H9 SJ H8",
          "D6 D9 S5 DJ DA",
        ],
      },
      lines: {
        C9: "C9 C2 C6 H7 CJ / C5 CK CA D10 HQ / C7 DK HK DQ H10",
        H10: "H10 C2 C6 HQ C5 / H7 CJ C9 C7 D10 / HK DQ CK CA DK",
        CK: "CK CA C6 H7 C5 / C2 D10 HQ CJ C9 / DQ H10 C7 DK HK",
      },
      why: {
        H10: "♥는 나와 주공인 지호에게만 남았어요. 지호가 ♥Q로 이겨서 선을 잡아요. 뒤의 두 턴도 지호가 ♥7과 ♥K로 이겨요.",
        C9: "하린이 ♣J로 이겨요. 뒤의 두 턴은 민준이 ♣A와 ♣7로 이겨요. 주공인 지호는 ♥만 쥐고 있어서 한 턴도 이기지 못해요.",
        CK: "민준이 ♣A로 이겨요. 다음 턴은 하린이 ♣J로 이겨요. 마지막 턴은 서연이 ◆K로 이겨요.",
      },
    },
    {
      concept: "pass",
      answer: "D8",
      game: {
        hands: [
          "C10 D8 SA D3 H2 JK CQ C4 S6 D2",
          "CK CA S7 C2 SQ C5 S3 H4 D10 CJ",
          "H7 H10 D7 S2 H6 DQ D9 S9 HQ S4",
          "H9 HK DA C8 HA H3 DJ S5 DK HJ",
          "SK C6 H5 D5 D4 H8 D6 C9 S10 S8",
        ],
        kitty: "C3 C7 SJ",
        declarer: 3,
        goal: "H13",
        buried: "S5 SJ C7",
        friend: "SA",
        tricks: [
          "C3! C6 JK CJ H10",
          "S2 H3 S8 S6 S3",
          "DA D4 D2 D10 D7",
          "HA H5 H2 H4 H6",
          "HK H8 D3 C2 H7",
          "HJ D5 C4 C5 HQ",
          "S4 H9 S10 SA S7",
        ],
      },
      lines: {
        C10: "C10 CK D9 C8 C9 / CA S9 DJ D6 CQ / SQ DQ DK SK D8",
        D8: "D8 SQ D9 DJ D6 / DK C9 C10 CK DQ / C8 SK CQ CA S9",
        CQ: "CQ CK D9 C8 C9 / CA S9 DJ D6 C10 / SQ DQ DK SK D8",
      },
      why: {
        D8: "주공인 지호가 ◆J로 이겨서 선을 잡아요. 다음 턴은 지호가 ◆K로 이겨서 네 장을 얻어요.",
        C10: "민준이 ♣K로 이겨요. 다음 턴도 민준이 ♣A로 이겨요. 마지막 턴은 하린이 ♠K로 이겨요.",
        CQ: "민준이 ♣K로 이겨서 ♣Q를 빼앗겨요. 다음 턴도 민준이 ♣A로 이겨요. 마지막 턴은 하린이 ♠K로 이겨요.",
      },
    },
  ],
  keep: [
    {
      concept: "keep",
      answer: "SA",
      game: {
        hands: [
          "SQ C6 DQ D2 SA H8 D5 CA S4 H2",
          "HQ C9 S8 D6 S10 H3 HK D9 H9 H5",
          "HJ S2 DJ CJ H4 C5 C4 S6 D7 C10",
          "DA D4 H10 JK D3 C7 DK SJ S3 S9",
          "C2 S5 D10 HA CQ D8 H7 C8 H6 C3",
        ],
        kitty: "S7 CK SK",
        declarer: 3,
        goal: "D17",
        buried: "C7 S3 H10",
        friend: "SA",
        tricks: [
          "S7 S5 S4 S8 S2",
          "H3 H4 D3 H6 H2",
          "JK>D D8 D2 D6 D7",
          "DA D10 D5 D9 DJ",
          "DK C2 DQ H5 C4",
          "S9 C3 SQ S10 S6",
          "CA C9 C5 CK C8",
        ],
      },
      lines: {
        C6: "C6 HQ C10 D4 CQ / SJ H7 SA H9 HJ / H8 HK CJ SK HA",
        SA: "SA H9 C10 SJ H7 / C6 HQ CJ D4 CQ / SK HA H8 HK HJ",
        H8: "H8 HQ HJ D4 H7 / SJ CQ SA H9 C10 / C6 HK CJ SK HA",
      },
      why: {
        SA: "먼저 이 턴을 이겨요. 다음 턴에 ♣6을 내면 주공인 지호가 ◆4로 간을 쳐서 이겨요. 마지막 턴도 지호가 ♠K로 이겨요.",
        C6: "주공인 지호가 ◆4로 간을 쳐서 이겨요. 지호가 다음 턴에 ♠J를 내면 나는 같은 ♠인 마이티를 따라 내야 해요. 그래서 다시 선이 되고, 마지막 턴에 ♥8을 내면 하린이 ♥A로 이겨서 한 장이 모자라요.",
        H8: "주공인 지호가 ◆4로 간을 쳐서 이겨요. 다음 턴은 지호의 ♠J를 마이티로 이겨요. 하지만 마지막 턴에 ♣6을 내면 서연이 ♣J로 이겨서 한 장이 모자라요.",
      },
    },
  ],
};

/** 어느 방법을 쓸지부터 고르는 문제 */
export const FRIEND_PLAY_MIXED: readonly FriendPlayProblem[] = [
  {
    concept: "load",
    answer: "SQ",
    game: {
      hands: [
        "SQ D5 S6 H5 CQ D10 H9 C2 C3 SA",
        "DK H6 H8 D4 DA C10 D3 D9 S7 D8",
        "S10 S3 D7 HA C5 C4 SK HJ S4 HQ",
        "H4 DJ JK S9 C6 H7 S5 S2 CJ S8",
        "CK SJ CA H10 C8 C9 D6 C7 H3 HK",
      ],
      kitty: "H2 D2 DQ",
      declarer: 4,
      goal: "C14",
      buried: "SJ H2 D2",
      friend: "SA",
      tricks: [
        "H3 H5 H6 HJ H4",
        "S3! JK C7 S6 S7",
        "CA C2 C10 C4 C6",
        "CK C3 D3 C5 CJ",
        "C9 CQ D4 S4 S2",
        "D5 D8 D7 DJ DQ",
        "D6 D10 DK S10 S5",
        "DA HQ H7 C8",
      ],
    },
    lines: {
      SQ: "SQ / H10 SA H8 HA S8 / H9 D9 SK S9 HK",
      H9: "H9 / H10 SQ H8 HA S8 / SK S9 HK SA D9",
      SA: "SA / H9 H8 HA S8 H10 / SK S9 HK SQ D9",
    },
    why: {
      SQ: "주공인 하린이 ♣8로 이기고 있으니 ♠Q를 실어 세 장을 얻어요. 다음 턴은 마이티로 이겨요. 마지막 턴에 ♥9를 내면 하린이 ♥K로 이겨요.",
      H9: "주공인 하린이 이겨요. 다음 턴은 서연이 ♥A로 이겨서 세 장을 빼앗겨요. 마지막 턴을 마이티로 이겨도 한 장이 모자라요. 다음 턴을 마이티로 이겨도, 마지막 턴에 ♠Q를 내면 서연이 ♠K로 이겨요.",
      SA: "주공인 하린이 이기고 있던 턴에 마이티를 썼어요. 뒤의 두 턴은 서연이 ♥A와 ♠K로 이겨요.",
    },
    detours: {
      H9: [
        {
          text: "다음 턴을 마이티로 이겨도, 마지막 턴에 ♠Q를 내면 서연이 ♠K로 이겨요.",
          line: "H9 / H10 SA H8 HA S8 / SQ D9 SK S9 HK",
        },
      ],
    },
  },
  {
    concept: "keep",
    answer: "HK",
    game: {
      hands: [
        "H3 D10 HK C6 H10 C9 C3 JK H8 S5",
        "D8 SK CJ D7 DJ C10 S9 D3 DA D5",
        "C4 CA CQ DQ SA H9 HJ C7 S6 H7",
        "C5 HA H2 DK H6 C8 S4 D6 D9 S3",
        "S7 C2 SQ D4 S2 H5 S8 SJ S10 D2",
      ],
      kitty: "HQ CK H4",
      declarer: 2,
      goal: "C14",
      buried: "C4 H4 S6",
      friend: "JK",
      tricks: [
        "H7 HA H5 H3 C10",
        "S9 SA S3 S2 S5",
        "CA C5 C2 C3 CJ",
        "CK C8 D2 C6 D3",
        "CQ H2 D4 C9 D5",
        "H9 H6 S7 H8 D7",
        "HJ S4 S8 JK D8",
      ],
    },
    lines: {
      D10: "D10 DJ DQ DK S10 / D6 SJ H10 DA C7 / HQ D9 SQ HK SK",
      HK: "HK DJ HQ D6 S10 / H10 SK DQ D9 SJ / D10 DA C7 DK SQ",
      H10: "H10 DJ HQ D6 S10 / C7 D9 SJ D10 SK / DQ DK SQ HK DA",
    },
    why: {
      HK: "이 턴을 이기고, 다음 턴도 ♥10으로 이겨요. 주공인 서연은 그사이 ◆Q를 버려요. 마지막 턴에 ◆10을 내면 서연이 ♣7로 간을 쳐서 이겨요.",
      H10: "주공인 서연이 ♥Q로 이겨요. 다음 턴도 서연이 ♣7로 이겨요. 하지만 마지막 턴에 서연이 ◆Q를 내면 민준이 ◆A로 이겨서 한 장이 모자라요.",
      D10: "지호가 ◆K로 이겨서 다섯 장을 빼앗겨요. 뒤의 두 턴을 서연의 ♣7과 내 ♥K로 이겨도 한 장이 모자라요.",
    },
  },
  {
    concept: "other",
    answer: "D8",
    game: {
      hands: [
        "D5 H4 C7 D2 SA DQ C4 S5 CJ D8",
        "SJ C6 S7 H9 H5 H7 C5 H6 D9 S10",
        "CA D3 DA CK S8 D7 DK SQ H2 HA",
        "HK S9 H8 JK S6 C9 D6 S2 C3 SK",
        "HQ DJ D4 C2 H3 C10 D10 S4 H10 CQ",
      ],
      kitty: "C8 S3 HJ",
      declarer: 2,
      goal: "D16",
      buried: "S8 SQ S3",
      friend: "SA",
      tricks: [
        "CA C3 C2 C4 C5",
        "HA H8 H3 H4 H5",
        "DA JK D4 D2 D9",
        "S2 S4 S5 S7 D3",
        "DK D6 D10 D5 C6",
        "H2 HK H10 DQ H6",
        "C7 H7 C8 C9 C10",
        "HQ",
      ],
    },
    lines: {
      SA: "SA H9 HJ S6 / D8 S10 D7 SK DJ / CQ CJ SJ CK S9",
      CJ: "CJ H9 HJ SK / DJ SA S10 D7 S6 / D8 SJ CK S9 CQ",
      D8: "D8 H9 HJ S6 / CJ S10 CK S9 CQ / D7 SK DJ SA SJ",
    },
    why: {
      D8: "♥가 없으니 ◆8로 간을 쳐서 이겨요. 다음 턴에 ♣J를 내면 주공인 서연이 ♣K로 이겨요. 마지막 턴은 남긴 마이티로 이겨요.",
      SA: "이 턴은 이겨요. 하지만 다음 턴에 ◆8을 내면 하린이 ◆J로 이겨요. 마지막 턴을 주공인 서연이 ♣K로 이겨도 한 장이 모자라요.",
      CJ: "하린이 ♥Q로 이겨서 네 장을 빼앗겨요. 뒤의 두 턴을 마이티와 ◆8로 이겨도 두 장이 모자라요.",
    },
  },
  {
    concept: "pass",
    answer: "HJ",
    game: {
      hands: [
        "H9 S5 DJ C4 S4 HJ CK D10 SA C6",
        "H8 H5 S9 D5 C10 H3 H4 JK S10 CQ",
        "D3 HA SQ S7 CJ C5 D4 DQ S6 H2",
        "HQ DA D7 H10 DK S2 H6 SJ D8 D6",
        "HK SK S8 D2 C3 CA C9 C7 S3 C8",
      ],
      kitty: "D9 H7 C2",
      declarer: 3,
      goal: "D13",
      buried: "S2 SJ C2",
      friend: "SA",
      tricks: [
        "H6 HK H9 H3 HA",
        "S6 D6 S3 S4 JK",
        "S9 SQ D7 S8 S5",
        "DA D2 D10 D5 D3",
        "DK C3 DJ H4 D4",
        "D9 C7 C4 H5 DQ",
        "S7 D8 SK SA S10",
      ],
    },
    lines: {
      HJ: "HJ H8 H2 HQ C8 / H7 C9 C6 C10 C5 / H10 CA CK CQ CJ",
      CK: "CK C10 C5 H7 CA / C8 C6 CQ CJ H10 / H8 H2 HQ C9 HJ",
      C6: "C6 C10 C5 H7 C8 / CQ CJ H10 CA CK / C9 HJ H8 H2 HQ",
    },
    why: {
      HJ: "주공인 지호가 ♥Q로 이겨서 선을 잡아요. ♥8과 ♥2가 함께 나와서 이제 ♥는 지호에게만 남아요. 뒤의 두 턴도 지호가 ♥7과 ♥10으로 이겨요.",
      CK: "하린이 ♣A로 이겨요. 다음 턴은 민준이 ♣Q로 이겨요. 마지막 턴을 주공인 지호가 ♥Q로 이겨도 두 장이 모자라요.",
      C6: "민준이 ♣10으로 이겨요. 뒤의 두 턴은 하린이 ♣A와 ♣9로 이겨요.",
    },
  },
  {
    concept: "spend",
    answer: "SA",
    game: {
      hands: [
        "S7 D6 S3 SA SJ SQ C3 DQ H7 SK",
        "C5 D8 C10 C2 H10 H5 CA CK D4 C9",
        "D2 CJ H2 H8 S4 D3 H9 C8 H4 S6",
        "DA D10 HK C4 CQ D5 H6 HQ JK HJ",
        "S5 S10 DJ C6 D9 DK C7 S8 D7 S9",
      ],
      kitty: "HA H3 S2",
      declarer: 3,
      goal: "H16",
      buried: "C4 CQ S2",
      friend: "SA",
      tricks: [
        "DA D7 D6 D4 D2",
        "JK>H S5 H7 H5 H2",
        "HA C6 S3 H10 H4",
        "HK C7 C3 C2 H8",
        "HQ S8 S7 C5 H9",
        "D5 D9 DQ D8 D3",
        "SJ C9 S4 H3 S9",
        "D10 DJ",
      ],
    },
    lines: {
      SA: "SA C10 S6 / SQ CK C8 H6 S10 / HJ DK SK CA CJ",
      SQ: "SQ C10 CJ / S10 SK CK S6 H6 / HJ DK SA CA C8",
      SK: "SK C10 CJ / S10 SQ CK S6 H6 / HJ DK SA CA C8",
    },
    why: {
      SA: "마이티로 이겨서 네 장을 얻어요. 다음 턴에 ♠Q를 내면 주공인 지호가 ♥6으로 간을 쳐서 이겨요. 마지막 턴도 지호가 ♥J로 이겨요.",
      SQ: "하린이 ◆J로 이겨서 다섯 장을 빼앗겨요. 다음 턴은 주공인 지호가 ♥6으로 간을 쳐서 이겨요. 마지막 턴을 남긴 마이티로 이겨도 한 장이 모자라요.",
      SK: "선이 낸 무늬가 ◆라서 ♠K로는 이기지 못해요. 하린이 ◆J로 이겨서 다섯 장을 빼앗겨요. 마지막 턴을 남긴 마이티로 이겨도 한 장이 모자라요.",
    },
  },
];

/** 설명 쪽에 보이는 판. `answer`는 그 쪽이 권하는 카드다 */
export const FRIEND_PLAY_EXAMPLES: Record<FriendConcept, EndExample> = {
  other: {
    answer: "CQ",
    game: {
      hands: [
        "S9 C2 S4 C5 SA H8 CQ HQ D9 C6",
        "H6 HJ S2 D7 C10 DJ SK DQ C4 DA",
        "S6 S8 S7 C7 D10 HK JK H4 D2 D6",
        "CJ S5 H10 CK CA DK S3 HA C9 C8",
        "H2 H3 H5 SJ S10 H9 D5 H7 C3 SQ",
      ],
      kitty: "D3 D4 D8",
      declarer: 3,
      goal: "C13",
      buried: "S5 D3 D4",
      friend: "SA",
      tricks: [
        "S3! S10 S4 SK JK",
        "S2 S6 C8 SJ S9",
        "HA H2 H8 H6 H4",
        "CA C3 C2 C4 C7",
        "CK H3 C5 C10 D2",
        "CJ H5 C6 D7 D6",
        "D8 D5 D9 DJ D10",
        "DA S7 DK SQ",
      ],
    },
    lines: {
      SA: "SA / CQ HJ S8 C9 H7 / HQ DQ HK H10 H9",
      CQ: "CQ / SA HJ S8 H10 H7 / HQ DQ HK C9 H9",
      HQ: "HQ / HJ HK H10 H7 CQ / SA DQ S8 C9 H9",
    },
  },
  load: {
    answer: "DQ",
    game: {
      hands: [
        "S9 SA S3 S6 D8 C2 DQ H9 H4 S8",
        "C10 C6 C8 H5 CQ HJ DJ C3 H2 SK",
        "S2 H10 DA CK D10 D6 C5 D7 HK D2",
        "D3 S4 SJ HA C4 H8 CJ HQ JK CA",
        "S5 H6 H7 D4 D9 DK SQ C7 D5 S10",
      ],
      kitty: "S7 C9 H3",
      declarer: 3,
      goal: "H13",
      buried: "D3 H3 S4",
      friend: "SA",
      tricks: [
        "CA C7 C2 C3 C5",
        "JK>H H6 H4 H2 H10",
        "HA H7 H9 H5 HK",
        "HQ D4 S3 HJ S2",
        "C4 S5 S6 C6 CK",
        "DA H8 D5 D8 DJ",
        "S7 S10 S8 SK D10",
        "C8 D2 C9 D9",
      ],
    },
    lines: {
      S9: "S9 / SJ SQ SA C10 D6 / DQ CQ D7 CJ DK",
      SA: "SA / S9 C10 D6 SJ SQ / DK DQ CQ D7 CJ",
      DQ: "DQ / SJ SQ SA C10 D6 / S9 CQ D7 CJ DK",
    },
  },
  spend: {
    answer: "DA",
    game: {
      hands: [
        "DA S6 C3 S10 S5 H10 HA S3 DJ H4",
        "C7 S9 D6 S4 C5 D3 DQ H9 S2 H3",
        "CQ DK D8 CA C9 H2 D7 CJ D5 C6",
        "HQ C10 C8 SA D9 H5 HK H7 D10 H8",
        "S7 S8 D2 C4 JK H6 SQ CK HJ SK",
      ],
      kitty: "C2 D4 SJ",
      declarer: 4,
      goal: "S14",
      buried: "D2 D4 H6",
      friend: "DA",
      tricks: [
        "C2 C3 C5 C6 C8",
        "D9 S7 DJ D3 D5",
        "JK>S S3 S2 H2 SA",
        "SK S5 S4 D7 H5",
        "SQ S6 S9 D8 H7",
        "SJ S10 H3 C9 H8",
        "C4 H4 C7 CJ C10",
        "CA D10 CK",
      ],
    },
    lines: {
      DA: "DA D6 / HA H9 CQ HQ HJ / H10 DQ DK HK S8",
      H10: "H10 DQ / CQ HQ S8 DA D6 / HA H9 DK HK HJ",
      HA: "HA DQ / CQ HQ S8 H10 D6 / HJ DA H9 DK HK",
    },
  },
  pass: {
    answer: "H6",
    game: {
      hands: [
        "S4 H2 SA H3 D7 H6 CQ H5 D4 DJ",
        "DQ C2 CK S3 C7 D3 HQ S5 D9 H9",
        "CA D5 H4 S7 SK SJ D8 S10 C8 D2",
        "C6 HK CJ S9 H7 C3 C5 JK C10 H10",
        "C9 DA S6 D6 HA C4 SQ S2 DK S8",
      ],
      kitty: "D10 H8 HJ",
      declarer: 3,
      goal: "C13",
      buried: "S9 D10 H7",
      friend: "SA",
      tricks: [
        "H8 HA H2 H9 H4",
        "S2 S4 S5 S7 C10",
        "JK>C C4 CQ C2 C8",
        "CJ C9 H3 CK CA",
        "D2 C3 D6 D4 D3",
        "C6 S6 H5 C7 D5",
        "S3 S10 C5 S8 SA",
      ],
    },
    lines: {
      D7: "D7 D9 D8 H10 DK / SQ H6 DQ SJ HJ / DA DJ HQ SK HK",
      H6: "H6 HQ D8 HK SQ / H10 DK D7 D9 SJ / HJ DA DJ DQ SK",
      DJ: "DJ D9 D8 H10 DK / SQ H6 DQ SJ HJ / DA D7 HQ SK HK",
    },
  },
  keep: {
    answer: "CA",
    game: {
      hands: [
        "S3 D8 C4 CQ D7 CJ CA SK SA HQ",
        "H10 DQ C3 DK C10 C7 S10 D3 S4 HK",
        "JK H9 H5 DA CK S8 D10 H3 D2 HA",
        "C2 S5 S6 D6 H4 C8 D9 DJ H6 C5",
        "S7 H2 HJ D4 H7 C9 D5 SJ S2 S9",
      ],
      kitty: "C6 H8 SQ",
      declarer: 2,
      goal: "H14",
      buried: "S8 SQ C6",
      friend: "SA",
      tricks: [
        "DA D6 D4 D7 D3",
        "JK>H H4 H2 HQ H10",
        "HA H6 H7 S3 HK",
        "H9 C2 HJ C4 C3",
        "S2 SK S10 H3 S5",
        "D2 D9 D5 D8 DQ",
        "S4 H5 S6 S7 SA",
      ],
    },
    lines: {
      CQ: "CQ C7 CK C5 C9 / H8 C8 S9 CJ C10 / D10 DJ SJ CA DK",
      CJ: "CJ C7 CK C5 C9 / H8 C8 S9 CQ C10 / D10 DJ SJ CA DK",
      CA: "CA C7 CK C5 C9 / CJ C10 D10 C8 S9 / CQ DK H8 DJ SJ",
    },
  },
};
