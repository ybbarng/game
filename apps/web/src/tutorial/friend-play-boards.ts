/*
 * 마이티 고급 4 「프렌드의 운영」(friend-play-lessons.ts)에서 다섯 손을 보이는 판. 판과 풀이 표의 꼴은 고급 1(endgame-lessons.ts)과 같다.
 * 나는 늘 주공이 아닌 프렌드다. 프렌드 카드(마이티)를 쥔 판은 조커가 이미 나온 판만 골랐다. 컴퓨터끼리 둔 판에서 골랐고, 정답이
 * 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import type { EndExample, EndScene } from "./endgame-lessons";
import type { JokerPlayDetour } from "./joker-play-boards";

/**
 * 다섯 손을 보이는 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(friend-play-ideas-suite.ts).
 * 프렌드 카드 말고 다른 카드로 이기기, 주공이 이기는 턴에 싣기, 이길 수 있어도 프렌드 카드를 아끼기, 프렌드 카드를 지금 쓰기,
 * 주공에게 선 넘기기, 더 이기고 넘기기
 */
export type FriendConcept =
  | "other"
  | "load"
  | "save"
  | "spend"
  | "pass"
  | "keep";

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
        HK: "내 뒤에 낼 사람이 없고 ♥K가 지호의 ♥Q보다 높아서, 마이티를 쓰지 않고도 이겨요. 다음 턴에 ♥7을 내면 주공인 민준이 ◆6으로 간을 쳐서 이겨요. 하린은 ♥J를 따라 내야 해서 더 높은 기루다로 간을 치지 못해요. 마지막 턴은 남긴 마이티로 이겨요.",
        H7: "지호가 ♥Q로 이겨요. 지호가 다음 턴에 ♠J를 내면 나는 같은 ♠인 마이티를 따라 내야 해요. 그래서 다음 턴은 마이티로 이겨요. 하지만 마지막 턴에 ♥K를 내면 하린이 ◆Q로 간을 쳐서 이겨요.",
        SA: "이 턴은 이겨요. 다음 턴에 ♥K를 내면 주공인 민준이 ◆6으로 간을 쳐서 이겨요. 하지만 마지막 턴에는 마이티가 없어서 하린이 ◆Q로 이겨요.",
      },
    },
  ],
  load: [
    {
      concept: "load",
      answer: "DJ",
      game: {
        hands: [
          "DJ DK D6 C7 D9 SQ SA H3 C8 H5",
          "HQ D5 D7 H4 S6 CQ C5 S7 D10 SK",
          "SJ D3 H7 CJ S3 S8 H10 DQ S10 S9",
          "C6 D4 CK H8 HJ C9 H2 S5 C10 HK",
          "S2 CA C4 S4 H6 C3 D2 JK DA C2",
        ],
        kitty: "H9 D8 HA",
        declarer: 4,
        goal: "C13",
        buried: "S2 S4 D2",
        friend: "SA",
        tricks: [
          "DA D6 D5 D3 D4",
          "HA H3 H4 H7 H2",
          "JK>C C7 C5 CJ C6",
          "CA C8 CQ S3 C9",
          "C4 H5 S6 S8 C10",
          "S5 C2 SQ S7 S9",
          "H6 D9 HQ H10 HK",
          "H8 H9",
        ],
      },
      lines: {
        DJ: "DJ D7 S10 / C3 SA D10 SJ CK / DK SK DQ HJ D8",
        DK: "DK D7 S10 / C3 DJ D10 SJ CK / HJ D8 SA SK DQ",
        SA: "SA D7 S10 / DK D10 DQ HJ D8 / DJ SK SJ CK C3",
      },
      why: {
        DJ: "주공인 하린이 ♥9로 이기고 있고, 뒤에 낼 민준과 서연에게는 ♥도 기루다도 없어요. 그래서 점수 카드를 실어요. ◆J는 서연의 ◆Q보다 낮아 남겨도 이기기 어려우니, ◆K가 아니라 ◆J를 실어요. 다음 턴은 마이티로, 마지막 턴은 남긴 ◆K로 이겨요.",
        DK: "주공인 하린이 이겨요. 다음 턴에 하린이 ♣3을 낼 때 ◆J를 내면 지호가 ♣K로 이겨요. 마지막 턴을 마이티로 이겨도 한 장이 모자라요. 다음 턴을 마이티로 이겨도 모자라요. 그러면 마지막 턴에 ◆J를 내야 하고, 서연이 ◆Q로 이겨요.",
        SA: "주공인 하린이 이기고 있던 턴에 마이티를 썼어요. 다음 턴은 ◆K로 이겨요. 하지만 마지막 턴에 ◆J를 내면 지호가 ♣K로 간을 쳐서 이겨요.",
      },
      detours: {
        DK: [
          {
            text: "다음 턴을 마이티로 이겨도 모자라요. 그러면 마지막 턴에 ◆J를 내야 하고, 서연이 ◆Q로 이겨요.",
            line: "DK D7 SJ / C3 SA D10 S10 CK / DJ SK DQ HJ D8",
          },
        ],
      },
    },
  ],
  save: [
    {
      concept: "save",
      answer: "HQ",
      game: {
        hands: [
          "C3 SQ HQ C5 S9 SA S8 HJ S4 HA",
          "DQ C6 SK H10 D5 D4 H5 C10 SJ H4",
          "DJ DA H9 CA CK C8 JK S10 CQ D8",
          "C2 CJ C4 H3 D6 C9 H6 D2 H2 HK",
          "D10 S3 DK C7 D9 D3 S5 D7 H7 S6",
        ],
        kitty: "S7 S2 H8",
        declarer: 2,
        goal: "C14",
        buried: "S2 H8 H9",
        friend: "SA",
        tricks: [
          "DA D2 D3 S4 D4",
          "JK>C C2 C7 C3 C6",
          "CA C4 S3 C5 C10",
          "CK C9 S5 S8 H4",
          "CQ CJ S6 S9 D5",
          "S7 H2 D7 SQ SK",
          "H5 C8 H3 H7 HJ",
          "D8 D6 D9",
        ],
      },
      lines: {
        HQ: "HQ DQ / H10 S10 H6 D10 SA / HA SJ DJ HK DK",
        SA: "SA DQ / HQ H10 S10 HK D10 / H6 DK HA SJ DJ",
        HA: "HA DQ / SJ S10 H6 D10 SA / HQ H10 DJ HK DK",
      },
      why: {
        HQ: "민준이 ◆Q로 이겨서 두 장을 빼앗겨요. 지호가 더 높은 ♥를 쥐고 있어서, ♥Q는 남겨도 지기 쉬운 카드라 지금 내줘요. 다음 턴은 마이티로 이겨서 네 장, 마지막 턴은 ♥A로 이겨서 다섯 장을 얻어요.",
        SA: "이 턴은 이겨서 두 장을 얻어요. 다음 턴에 ♥Q를 내면 지호가 ♥K로 이겨요. 마지막 턴을 ♥A로 이겨도 한 장이 모자라요. 다음 턴을 ♥A로 이겨도 모자라요. 그러면 마지막 턴에 ♥Q를 내야 하고, 지호가 ♥K로 이겨요.",
        HA: "민준이 ◆Q로 이겨요. 다음 턴은 마이티로 이겨요. 하지만 마지막 턴에 ♥Q를 내면 지호가 ♥K로 이겨서 세 장이 모자라요.",
      },
      detours: {
        SA: [
          {
            text: "다음 턴을 ♥A로 이겨도 모자라요. 그러면 마지막 턴에 ♥Q를 내야 하고, 지호가 ♥K로 이겨요.",
            line: "SA DQ / HA H10 S10 H6 D10 / HQ SJ DJ HK DK",
          },
        ],
      },
    },
  ],
  spend: [
    {
      concept: "spend",
      answer: "SA",
      game: {
        hands: [
          "D2 C10 H2 SJ D4 CA DK SK SA S6",
          "D9 S9 D5 HA C5 S10 HQ CK H10 HK",
          "H3 CJ S8 S4 C8 CQ S7 H8 H7 H4",
          "DJ SQ D7 S3 H6 C9 D8 C7 S5 C6",
          "C2 D6 JK H9 D10 DA S2 C4 H5 DQ",
        ],
        kitty: "C3 D3 HJ",
        declarer: 4,
        goal: "D17",
        buried: "S2 C2 C3",
        friend: "SA",
        tricks: [
          "C4 C10 CK C8 C6",
          "S9 S4 SQ D3 SJ",
          "JK>D D2 D5 H3 D7",
          "DA D4 D9 H4 D8",
          "DQ DK C5 S7 DJ",
          "CA S10 CJ C7 D10",
          "H5 H2 H10 H7 H6",
          "HA H8 S3 H9",
        ],
      },
      lines: {
        SA: "SA / SK HQ S8 S5 HJ / S6 HK CQ C9 D6",
        SK: "SK / HQ S8 C9 HJ SA / S6 HK CQ S5 D6",
        S6: "S6 / HQ S8 C9 HJ SA / SK HK CQ S5 D6",
      },
      why: {
        SA: "마이티로 이겨서 두 장을 얻어요. 다음 턴은 ♠K로 이겨요. 마지막 턴에 ♠6을 내면 주공인 하린이 ◆6으로 간을 쳐서 이겨요. 마이티가 없어도 뒤의 두 턴을 이기니, 나온 점수 카드가 한 장뿐이어도 지금 써요.",
        SK: "민준이 ♥A로 이겨서 ♠K까지 두 장을 빼앗겨요. 뒤의 두 턴을 마이티와 하린의 ◆6으로 이겨도 두 장이 모자라요.",
        S6: "민준이 ♥A로 이겨서 한 장을 빼앗겨요. 뒤의 두 턴은 마이티와 하린의 ◆6으로 이겨요. 하지만 마이티 없이도 이길 수 있던 턴이라, 빼앗긴 한 장이 모자라요.",
      },
    },
  ],
  pass: [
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
        D8: "주공인 지호가 ◆J로 이겨서 두 장을 얻고 선을 잡아요. 다음 턴도 지호가 ◆K로 이겨서 네 장을 얻어요. 마지막 턴은 민준이 ♣A로 이겨요. 만약 서연이 이 턴에 ◆Q를 내면, 지호가 ◆K로 이기고 선을 잡아요. 그래도 얻는 장수는 같아요.",
        C10: "지호의 ♣는 ♣8뿐이라 ♣로는 선을 넘길 수 없어요. 민준이 ♣K로 이겨요. 다음 턴도 민준이 ♣A로 이겨요. 마지막 턴은 하린이 ♠K로 이겨요.",
        CQ: "지호의 ♣는 ♣8뿐이라 ♣로는 선을 넘길 수 없어요. 민준이 ♣K로 이겨서 ♣Q를 빼앗겨요. 다음 턴도 민준이 ♣A로 이겨요. 마지막 턴은 하린이 ♠K로 이겨요.",
      },
      detours: {
        D8: [
          {
            text: "만약 서연이 이 턴에 ◆Q를 내면, 지호가 ◆K로 이기고 선을 잡아요. 그래도 얻는 장수는 같아요.",
            line: "D8 SQ DQ DK D6 / DJ C9 C10 CK D9 / C8 SK CQ CA S9",
          },
        ],
      },
    },
    {
      concept: "pass",
      answer: "H9",
      game: {
        hands: [
          "CJ CQ D8 SA H9 DK C8 C5 H3 C4",
          "SQ HK D5 HQ C9 H5 S5 D2 S4 SJ",
          "H10 DQ H8 C6 H6 DJ S7 HJ C2 S6",
          "C3 D6 D9 CA CK SK D7 D4 C10 C7",
          "D10 D3 S3 H2 HA S2 S8 H4 DA S9",
        ],
        kitty: "H7 S10 JK",
        declarer: 3,
        goal: "C16",
        buried: "C3 D4 D6",
        friend: "SA",
        tricks: [
          "D7 D10 DK D2 DJ",
          "CQ C9 C2 CK H2",
          "JK>C S2 C4 S4 C6",
          "CA D3 C5 D5 H6",
          "C10 S3 C8 H5 S6",
          "H7 HA H3 HQ H8",
          "S8 SA S5 S7 S10",
        ],
      },
      lines: {
        CJ: "CJ HK H10 C7 S9 / D8 SQ DQ D9 DA / H4 H9 SJ HJ SK",
        D8: "D8 SQ DQ D9 DA / S9 CJ SJ H10 SK / H9 HK HJ C7 H4",
        H9: "H9 HK H10 C7 H4 / SK S9 D8 SQ DQ / D9 DA CJ SJ HJ",
      },
      why: {
        H9: "♥가 없는 주공 지호가 ♣7로 간을 쳐서 이겨요. 다음 턴은 지호가 ♠K로 이겨요. 이때 ◆8을 버려서, 마지막 턴은 ♣J로 간을 쳐서 이겨요.",
        D8: "주공인 지호는 ◆9를 따라 내야 해서 간을 치지 못해요. 하린이 ◆A로 이겨서 세 장을 빼앗겨요. 뒤의 두 턴을 내 ♣J와 지호의 ♣7로 이겨도 한 장이 모자라요.",
        CJ: "이 턴은 이겨요. 하지만 주공인 지호의 마지막 기루다 ♣7까지 나와요. 다음 턴에 ◆8을 내면 하린이 ◆A로 이겨요. 마지막 턴은 서연이 ♥J로 이겨서 네 장이 모자라요.",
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
        SA: "마이티를 남기면 주공이 ♠를 낼 때 따라 내서, 주공이 이길 턴을 대신 이기게 돼요. 그래서 이 턴에 먼저 써요. 다음 턴에 ♣6을 내면 주공인 지호가 ◆4로 간을 쳐서 이겨요. 마지막 턴도 지호가 ♠K로 이겨요.",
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
      H9: "주공인 하린이 이겨요. 다음 턴은 서연이 ♥A로 이겨서 세 장을 빼앗겨요. 마지막 턴을 마이티로 이겨도 한 장이 모자라요. 다음 턴을 마이티로 이겨도 모자라요. 그러면 마지막 턴에 ♠Q를 내야 하고, 서연이 ♠K로 이겨요.",
      SA: "주공인 하린이 이기고 있던 턴에 마이티를 썼어요. 뒤의 두 턴은 서연이 ♥A와 ♠K로 이겨요.",
    },
    detours: {
      H9: [
        {
          text: "다음 턴을 마이티로 이겨도 모자라요. 그러면 마지막 턴에 ♠Q를 내야 하고, 서연이 ♠K로 이겨요.",
          line: "H9 / H10 SA H8 HA S8 / SQ D9 SK S9 HK",
        },
      ],
    },
  },
  {
    concept: "save",
    answer: "S8",
    game: {
      hands: [
        "CK H2 S8 SA D7 C10 S4 S6 CJ S2",
        "S9 HA H9 H5 SQ CQ C6 H3 DJ D3",
        "HK H6 HJ D2 D6 C7 D8 H10 H7 D4",
        "SJ C5 D9 D10 C4 H4 C9 D5 S10 SK",
        "HQ DA DQ C8 JK H8 S3 C3 S5 DK",
      ],
      kitty: "S7 CA C2",
      declarer: 4,
      goal: "D15",
      buried: "HQ H8 C2",
      friend: "SA",
      tricks: [
        "CA C10 C6 C7 C4",
        "JK>D D7 D3 D2 D5",
        "DA H2 DJ D4 D9",
        "DK S2 H3 D6 D10",
        "S3 S4 S9 D8 S10",
        "H6 H4 DQ S6 H5",
        "C3 CJ CQ H7 C5",
        "HA H10 C9 S5",
      ],
    },
    lines: {
      SA: "SA / CK H9 HK SJ C8 / S8 SQ HJ SK S7",
      CK: "CK / H9 HK SJ C8 S8 / HJ SK S7 SA SQ",
      S8: "S8 / H9 HK SJ C8 SA / CK SQ HJ SK S7",
    },
    why: {
      S8: "민준이 ♥A로 이겨서 두 장을 빼앗겨요. 지호가 더 높은 ♠를 쥐고 있어서, ♠8은 남겨도 지기 쉬운 카드라 지금 버려요. 뒤의 두 턴은 마이티와 ♣K로 이겨서 일곱 장을 얻어요.",
      SA: "이 턴을 이겨서 세 장을 얻고, 다음 턴도 ♣K로 이겨요. 하지만 마지막 턴에 ♠8을 내면 지호가 ♠K로 이겨서 한 장이 모자라요.",
      CK: "민준이 ♥A로 이겨서 ♣K까지 세 장을 빼앗겨요. 다음 턴은 서연이 ♥K로 이겨요. 마지막 턴을 마이티로 이겨도 세 장이 모자라요. 다음 턴에 민준의 ♠Q를 마이티로 이겨도 모자라요. 그러면 마지막 턴에 ♠8을 내야 하고, 지호가 ♠K로 이겨요.",
    },
    detours: {
      CK: [
        {
          text: "다음 턴에 민준의 ♠Q를 마이티로 이겨도 모자라요. 그러면 마지막 턴에 ♠8을 내야 하고, 지호가 ♠K로 이겨요.",
          line: "CK / SQ HK SJ S7 SA / S8 H9 HJ SK C8",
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
      HK: "이 턴을 이기고, 다음 턴도 ♥10으로 이겨요. 이때 주공인 서연이 ◆Q를 버려서 ◆가 없어져요. 그래서 마지막 턴에 ◆10을 내면 서연이 ♣7로 간을 쳐서 이겨요.",
      H10: "주공인 서연이 ♥Q로 이겨요. 다음 턴도 서연이 ♣7로 이겨요. 하지만 마지막 턴에 서연이 ◆Q를 내면, 남긴 ♥K로는 이기지 못하고 민준이 ◆A로 이겨서 한 장이 모자라요.",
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
      D8: "♥가 없으니 ◆8로 간을 쳐서 이겨요. 뒤에 낼 야당 가운데 민준은 ♥9를 따라 내야 하고, 지호에게는 ♥도 기루다도 없어요. 다음 턴에 ♣J를 내면 주공인 서연이 ♣K로 이겨요. 마지막 턴은 남긴 마이티로 이겨요.",
      SA: "이 턴은 이겨요. 하지만 다음 턴에 ◆8을 내면 하린이 ◆J로 이겨요. 마지막 턴을 주공인 서연이 ♣K로 이겨도 한 장이 모자라요. 다음 턴에 ♣J를 내서 서연이 ♣K로 이겨도 모자라요. 그러면 마지막 턴은 하린이 ◆J로 이겨요.",
      CJ: "하린이 ♥Q로 이겨서 네 장을 빼앗겨요. 뒤의 두 턴을 마이티와 ◆8로 이겨도 두 장이 모자라요.",
    },
    detours: {
      SA: [
        {
          text: "다음 턴에 ♣J를 내서 서연이 ♣K로 이겨도 모자라요. 그러면 마지막 턴은 하린이 ◆J로 이겨요.",
          line: "SA H9 HJ S9 / CJ S10 CK S6 CQ / D7 SK DJ D8 SJ",
        },
      ],
    },
  },
  {
    concept: "pass",
    answer: "C10",
    game: {
      hands: [
        "S9 C4 HA SJ D6 DA D8 SA D10 C10",
        "S4 S5 C8 CQ H4 H10 H9 C5 DK H8",
        "H5 SQ D5 H2 C2 C7 S2 DQ C6 CJ",
        "S3 HK JK CK DJ HJ HQ H6 D7 CA",
        "C3 H3 D2 S10 C9 D9 S7 H7 SK D4",
      ],
      kitty: "S6 D3 S8",
      declarer: 3,
      goal: "H14",
      buried: "S3 D3 H6",
      friend: "SA",
      tricks: [
        "CA C3 C4 C5 C2",
        "JK>H H3 HA H4 H2",
        "HK H7 D6 H8 H5",
        "HQ D2 D8 H9 S2",
        "S6 S7 S9 S4 SQ",
        "D5 D7 D9 D10 DK",
        "S5 C6 S8 S10 SA",
      ],
    },
    lines: {
      SJ: "SJ C8 DQ DJ SK / C9 C10 CQ C7 CK / HJ D4 DA H10 CJ",
      DA: "DA H10 DQ DJ D4 / C8 C7 CK C9 C10 / HJ SK SJ CQ CJ",
      C10: "C10 C8 C7 CK C9 / HJ SK SJ H10 DQ / DJ D4 DA CQ CJ",
    },
    why: {
      C10: "주공인 지호가 ♣K로 이겨서 선을 잡아요. 다음 턴도 지호가 ♥J로 이겨서 다섯 장을 얻어요. 이때 민준의 마지막 기루다 ♥10도 나와서, 마지막 턴은 ◆A로 이겨요.",
      SJ: "하린이 ♠K로 이겨서 네 장을 빼앗겨요. 뒤의 두 턴을 주공인 지호가 ♣K와 ♥J로 이겨도 한 장이 모자라요.",
      DA: "◆가 없는 민준이 ♥10으로 간을 쳐서 이겨요. 네 장을 빼앗겨서, 뒤의 두 턴을 주공인 지호가 ♣K와 ♥J로 이겨도 한 장이 모자라요.",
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
      SK: "SK C10 CJ / S10 SQ CK S6 H6 / HJ DK SA CA C8",
      SQ: "SQ C10 CJ / S10 SK CK S6 H6 / HJ DK SA CA C8",
    },
    why: {
      SA: "마이티로 이겨서 네 장을 얻어요. 다음 턴에 ♠Q를 내면 주공인 지호가 ♥6으로 간을 쳐서 이겨요. 마지막 턴도 지호가 ♥J로 이겨요.",
      SQ: "선이 낸 무늬가 ◆라서 ♠Q로는 이기지 못해요. 하린이 ◆J로 이겨서 다섯 장을 빼앗겨요. 다음 턴은 주공인 지호가 ♥6으로 간을 쳐서 이겨요. 마지막 턴을 남긴 마이티로 이겨도 한 장이 모자라요.",
      SK: "선이 낸 무늬가 ◆라서 ♠K로는 이기지 못해요. 하린이 ◆J로 이겨서 다섯 장을 빼앗겨요. 다음 턴은 주공인 지호가 ♥6으로 간을 쳐서 이겨요. 마지막 턴을 남긴 마이티로 이겨도 한 장이 모자라요.",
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
  save: {
    answer: "S9",
    game: {
      hands: [
        "C8 D4 S9 CQ D6 DK SA S7 S4 H9",
        "S2 D8 C2 H4 SQ DJ D10 C5 DQ H3",
        "D5 S3 C6 H6 CJ SK H8 HQ C4 H5",
        "S6 D2 DA SJ CA CK C10 C9 D3 D7",
        "S8 HK D9 S10 H2 C7 HJ C3 JK HA",
      ],
      kitty: "H7 S5 H10",
      declarer: 3,
      goal: "C13",
      buried: "H7 H10 D2",
      friend: "SA",
      tricks: [
        "DA D9 D4 D8 D5",
        "CA C3 C8 C2 C4",
        "CK C7 CQ C5 C6",
        "C10 H2 S4 S2 CJ",
        "S3! S5 JK S7 SQ",
        "H3 H5 C9 HJ H9",
        "D3 S8 D6 D10 H6",
        "H4 H8 S6 HK",
      ],
    },
    lines: {
      S9: "S9 / S10 SA DJ SK SJ / DK DQ HQ D7 HA",
      DK: "DK / HA S9 DJ HQ D7 / S10 SA DQ SK SJ",
      SA: "SA / DK DJ HQ D7 S10 / S9 DQ SK SJ HA",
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
