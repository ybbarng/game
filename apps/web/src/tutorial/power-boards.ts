/*
 * 마이티 초급 6 「마이티·조커·조커콜 쓰는 때」(power-lessons.ts)에서 다섯 손을 보이는 판. 판과 풀이 표의 꼴은
 * 고급 1(endgame-lessons.ts)과 같다. 컴퓨터끼리 둔 판에서 골랐는데, 세 턴이 남을 때까지 마이티·조커·조커콜이 남아 있는 판이
 * 드물어서 일곱째 턴까지는 이 카드들을 되도록 아끼게 했다. 정답이 하나인지는 시험이 끝까지 읽어 확인한다.
 */
import type { EndExample, EndScene } from "./endgame-lessons";

/**
 * 다섯 손을 보이는 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(power-ideas-suite.ts).
 * 상대편 조커에 외치기, 외치지 않기, 마이티가 나오게 하기, 같은 무늬가 더 있으면 마이티가 나오지 않는 것, 센 카드 지금 쓰기, 센 카드 아끼기
 */
export type PowerConcept =
  | "call"
  | "hold"
  | "pull"
  | "guarded"
  | "spend"
  | "save";

export interface PowerProblem extends EndScene {
  concept: PowerConcept;
  answer: string;
  /** 카드마다 그렇게 되는 까닭. 몇 장을 얻는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
}

export type PowerPage =
  | "call"
  | "hold"
  | "pull"
  | "mightySpend"
  | "mightySave"
  | "jokerSpend"
  | "jokerSave";

/** 설명 쪽마다 바로 뒤에 두는 문제 */
export const POWER_PROBLEMS: Record<PowerPage, readonly PowerProblem[]> = {
  call: [
    {
      concept: "call",
      standard: true,
      answer: "C3!",
      game: {
        hands: [
          "HA H8 S4 CA C2 HQ C3 C8 H6 S3",
          "D10 C5 DK SA S5 S10 C7 C6 S2 DA",
          "D7 C9 S9 S8 HK DJ SJ C10 H9 H7",
          "CJ H2 HJ S7 H10 SK SQ DQ D6 JK",
          "D5 H4 CK C4 H5 S6 D4 CQ D2 H3",
        ],
        kitty: "D8 D3 D9",
        declarer: 1,
        goal: "S14",
        buried: "C5 C7 C6",
        friend: "JK",
        tricks: [
          "D3 D7 DQ D2 S3",
          "C2 S2 C9 CJ C4",
          "SA S8 S7 S6 S4",
          "S10 SJ SQ H3 H6",
          "H2 H4 H8 S5 H7",
          "D8 DJ D6 D4 C8",
          "H9 H10 H5 HQ D9",
        ],
      },
      lines: {
        HA: "HA D10 HK JK D5 / HJ CQ C3 DA S9 / DK C10 SK CK CA",
        CA: "CA D10 C10 JK CQ / HJ D5 HA DA HK / DK S9 SK CK C3",
        C3: "C3 D10 C10 JK CQ / HJ D5 HA DA HK / DK S9 SK CK CA",
        "C3!": "C3! D10 C10 JK CQ / D5 HA DK S9 SK / HJ CK CA DA HK",
      },
      why: {
        HA: "♥A는 지호의 조커에 져요. 선도 지호에게 넘어가서 뒤의 두 턴도 여당이 이겨요.",
        CA: "♣A는 지호의 조커에 져요. 그다음에는 민준이 마이티 ◆A로, 마지막 턴은 지호가 ♠K로 이겨요.",
        C3: "외치지 않으면 지호가 조커로 이 턴을 이겨요. 선도 지호에게 넘어가서 세 턴을 모두 내줘요.",
        "C3!":
          "지호의 조커가 힘없이 나오고, 같은 야당인 하린이 ♣Q로 이 턴까지 이겨요. 여당은 뒤의 두 턴만 이겨요.",
      },
    },
  ],
  hold: [
    {
      concept: "hold",
      standard: true,
      answer: "DJ",
      game: {
        hands: [
          "D8 CJ SQ C9 HK S3 S9 C4 HJ DJ",
          "H2 DQ CQ CK HA C5 DA DK C2 C6",
          "D3 S10 D5 D6 D7 SJ D4 D10 H3 C3",
          "SK S4 S6 D9 C7 HQ CA SA H10 C8",
          "C10 S2 D2 S7 H7 JK S8 H4 H6 H8",
        ],
        kitty: "S5 H9 H5",
        declarer: 1,
        goal: "C16",
        buried: "S5 H2 H5",
        friend: "SA",
        tricks: [
          "HA H3 H10 H4 HJ",
          "DA D3 D9 D2 D8",
          "CK C3 C7 C10 C4",
          "CQ D4 C8 S2 C9",
          "C6 D5 CA H6 CJ",
          "S4 S7 S9 C2 S10",
          "H9 D6 HQ H7 HK",
        ],
      },
      lines: {
        SQ: "SQ C5 SJ S6 JK / S8 S3 DQ D7 SK / SA H8 DJ DK D10",
        S3: "S3 C5 SJ S6 JK / S8 SQ DQ D7 SK / SA H8 DJ DK D10",
        "S3!": "S3! C5 SJ S6 JK / DQ D7 SK S8 DJ / DK D10 SA H8 SQ",
        DJ: "DJ DQ D10 S6 JK / S8 S3 C5 SJ SK / DK D7 SA H8 SQ",
      },
      why: {
        SQ: "하린이 조커로 이기지만 점수 카드는 ♠Q와 ♠J 두 장뿐이에요. ◆J를 냈을 때보다 한 장이 적어요.",
        S3: "하린이 조커로 이기지만 점수 카드는 ♠J 한 장뿐이에요. 남긴 ◆J는 마지막 턴에 여당 것이 돼요.",
        "S3!":
          "같은 야당인 하린의 조커가 힘을 잃어요. 민준이 ♣5로 간을 쳐서 이기고, 뒤의 두 턴도 여당이 이겨요.",
        DJ: "같은 야당인 하린이 조커로 이겨서 ◆Q와 ◆10까지 가져와요. 뒤의 두 턴은 여당이 이겨도 한 장이 모자라요.",
      },
    },
  ],
  pull: [
    {
      concept: "pull",
      standard: true,
      answer: "S10",
      game: {
        hands: [
          "D7 C8 H10 D3 S10 DK H6 S5 SK CJ",
          "JK H9 DA HK HQ D6 S9 C5 S7 C6",
          "D10 D8 S8 D2 C10 CK C4 CA S4 C3",
          "HA SJ H5 H4 H7 D4 H3 S3 CQ D9",
          "SQ HJ C7 C9 DJ H2 H8 C2 SA S6",
        ],
        kitty: "DQ S2 D5",
        declarer: 2,
        goal: "C13",
        buried: "D2 S2 C3",
        friend: "SA",
        tricks: [
          "S4 SJ SQ SK S7",
          "S5 S9 S8 S3 S6",
          "DA D5 D4 DJ D3",
          "D6 D8 D9 C2 D7",
          "C9 CJ C5 CK CQ",
          "CA H3 C7 C8 C6",
          "D10 H4 H2 DK H9",
        ],
      },
      lines: {
        H10: "H10 JK C4 H5 SA / H8 H6 HQ C10 H7 / DQ HA HJ S10 HK",
        S10: "S10 HQ DQ H5 SA / H8 H10 JK C4 HA / HK C10 H7 HJ H6",
        H6: "H6 JK C4 H5 H8 / HQ C10 H7 HJ H10 / DQ HA SA S10 HK",
      },
      why: {
        H10: "민준이 조커를 내도 하린의 마이티에 져요. 뒤의 두 턴도 여당이 이겨요.",
        S10: "하린에게 남은 ♠는 마이티뿐이라 마이티를 내야 해요. 마이티가 나갔으니 다음 턴은 민준이 조커로 이겨요.",
        H6: "민준이 조커로 이기지만 이 턴에는 점수 카드가 없어요. 마지막 턴에 하린이 마이티로 다섯 장을 가져가요.",
      },
    },
    {
      concept: "guarded",
      standard: true,
      answer: "HK",
      game: {
        hands: [
          "HK HJ S6 DJ S5 H2 D2 H4 D3 CA",
          "CJ DK S2 C4 C7 H9 SJ C3 H3 H5",
          "S9 C8 SK C2 S4 CK DQ SA SQ H6",
          "D4 D5 D7 C9 DA S8 H7 D9 C6 H10",
          "C10 C5 S3 D10 S10 CQ D6 S7 HQ JK",
        ],
        kitty: "D8 HA H8",
        declarer: 2,
        goal: "S15",
        buried: "DQ D8 C2",
        friend: "DA",
        tricks: [
          "HA H7 HQ H2 H3",
          "SA S8 S3 S5 S2",
          "SK D4 S7 S6 SJ",
          "SQ D5 S10 D2 C4",
          "H6 H10 C5 HJ H5",
          "D3 DK S4 D7 D6",
          "C8 C6 C10 CA C7",
        ],
      },
      lines: {
        HK: "HK H9 H8 C9 D10 / H4 C3 S9 D9 JK / CQ DJ CJ CK DA",
        DJ: "DJ C3 S9 D9 JK / D10 H4 H9 H8 DA / C9 CQ HK CJ CK",
        H4: "H4 H9 H8 C9 D10 / C3 CK DA JK DJ / D9 CQ HK CJ S9",
      },
      why: {
        HK: "♥K로 바로 이겨서 ◆10까지 두 장을 가져와요. 다음 턴은 하린이 조커로 이겨요. 마지막 턴에 지호가 마이티로 이겨도 여당은 한 장이 모자라요.",
        DJ: "지호에게 ◆9도 있어서 마이티를 남기고 ◆9를 내요. 하린이 조커로 이기지만, 다음 턴은 지호가 남긴 마이티로 이겨요. 마지막 턴에는 ♥K도 내줘요.",
        H4: "민준이 ♥9로 이겨요. 다음 턴에 하린이 조커를 내도 지호가 마이티로 이겨요. 마지막 턴에는 ♥K도 내줘요.",
      },
    },
  ],
  mightySpend: [
    {
      concept: "spend",
      answer: "SA",
      game: {
        hands: [
          "S8 C9 H8 SA H6 CJ H2 HA D4 H5",
          "D9 DQ S6 DK C5 D5 C7 D6 CK DA",
          "S5 D2 HJ SJ C3 HK S3 S10 HQ D7",
          "C8 S9 DJ C2 D8 S2 S4 C6 C4 CA",
          "H7 JK D3 S7 C10 SK CQ H4 H10 SQ",
        ],
        kitty: "D10 H9 H3",
        declarer: 1,
        goal: "D14",
        buried: "H3 S6 H9",
        friend: "SA",
        tricks: [
          "C5 C3 C6 C10 CJ",
          "HA D5 HJ DJ H4",
          "S2 S7 S8 D6 S3",
          "DA D2 D8 D3 D4",
          "DK D7 C2 H7 H2",
          "C7 S5 C8 CQ C9",
          "H10 H5 D9 HQ S4",
          "CK S10 CA JK",
        ],
      },
      lines: {
        H8: "H8 / SQ SA D10 SJ S9 / H6 DQ HK C4 SK",
        SA: "SA / H6 D10 HK C4 SQ / DQ SJ S9 SK H8",
        H6: "H6 / SQ SA D10 SJ S9 / H8 DQ HK C4 SK",
      },
      why: {
        H8: "하린이 조커로 점수 카드 세 장을 가져가요. 다음 턴을 마이티로 이겨도 한 장이 모자라요.",
        SA: "나온 점수 카드 세 장에 마이티까지 네 장을 바로 얻어요. 뒤의 두 턴은 민준이 ◆10과 ◆Q로 이겨요.",
        H6: "하린이 조커로 점수 카드 세 장을 가져가요. 뒤의 두 턴을 모두 이겨도 일곱 장뿐이에요.",
      },
    },
  ],
  mightySave: [
    {
      concept: "save",
      answer: "S8",
      game: {
        hands: [
          "HJ S7 H2 H4 C2 S8 CK SA SJ DQ",
          "D6 S2 C10 CQ C6 D2 D5 C5 SK CA",
          "DA S6 H10 HQ C4 HK SQ D4 JK C8",
          "S9 H3 CJ H8 C7 C9 HA S3 S5 D7",
          "H5 H9 S10 D9 DK D10 S4 D8 H6 C3",
        ],
        kitty: "DJ H7 D3",
        declarer: 1,
        goal: "C16",
        buried: "S2 D2 H7",
        friend: "SA",
        tricks: [
          "D3 D4 D7 D8 DQ",
          "CK CA C4 C7 C3",
          "CQ C8 C9 S4 C2",
          "C10 S6 CJ H5 H2",
          "H3 H6 HJ C5 H10",
          "D5 DA S5 D9 H4",
          "HQ HA H9 S7 C6",
          "D6 JK S3 D10",
        ],
      },
      lines: {
        S8: "S8 / SQ S9 S10 SJ SK / DJ HK H8 DK SA",
        SA: "SA / SJ SK SQ S9 S10 / DJ HK H8 DK S8",
        SJ: "SJ / SQ S9 S10 S8 SK / DJ HK H8 DK SA",
      },
      why: {
        S8: "나온 점수 카드는 ◆10 한 장뿐이에요. 마이티를 남기면 마지막 턴에 ♥K와 ◆K까지 네 장을 얻어요.",
        SA: "마이티까지 두 장을 얻지만 마지막에 ♠8이 남아요. 그 턴은 하린이 ◆K로 이겨서 세 장을 가져가요.",
        SJ: "마이티는 남겼지만 ♠J를 이 턴에 내줘서 한 장이 모자라요.",
      },
    },
  ],
  jokerSpend: [
    {
      concept: "spend",
      standard: true,
      answer: "JK",
      game: {
        hands: [
          "D3 H6 CQ H3 D5 H7 D2 JK C7 SK",
          "D8 S6 C8 C10 CK DJ DQ C3 S5 CA",
          "DA H2 HA D6 D7 H10 S10 D9 H9 D10",
          "H8 SQ S9 S4 C6 DK S7 C2 HQ SA",
          "C9 S8 D4 SJ H5 C5 HJ S2 H4 C4",
        ],
        kitty: "S3 CJ HK",
        declarer: 1,
        goal: "C14",
        buried: "HK S5 S6",
        friend: "SA",
        tricks: [
          "D8 D9 DK D4 D2",
          "C6 C9 CQ CK H2",
          "C3 D6 C2 C4 C7",
          "D3 DJ DA S4 C5",
          "S2 SK S3 S10 S7",
          "H3 C8 H9 H8 H4",
          "DQ D7 S9 H5 D5",
          "C10 H10 SQ S8",
        ],
      },
      lines: {
        H6: "H6 / CJ D10 SA SJ JK / HQ HJ H7 CA HA",
        H7: "H7 / CJ D10 SA SJ JK / HQ HJ H6 CA HA",
        JK: "JK / H6 CJ HA HQ HJ / CA D10 SA SJ H7",
      },
      why: {
        H6: "점수 카드 세 장을 민준이 가져가요. 아낀 조커는 다음 턴에 지호의 마이티에 져요.",
        H7: "점수 카드 세 장을 민준이 가져가요. 다음 턴에 조커를 내도 지호가 마이티로 이겨요.",
        JK: "나온 점수 카드 세 장을 바로 가져와요. 뒤의 두 턴을 내줘도 여당은 한 장이 모자라요.",
      },
    },
  ],
  jokerSave: [
    {
      concept: "save",
      standard: true,
      answer: "H7",
      game: {
        hands: [
          "S10 JK H7 SK HA H2 CA H3 C6 C7",
          "CK D4 D5 H9 DA S3 D10 DK C9 HQ",
          "H10 S5 SQ S2 S4 H8 S6 C10 H5 S7",
          "D9 C5 SA D7 D6 HK DQ H6 C8 C2",
          "D2 HJ S9 S8 SJ H4 C3 DJ C4 D3",
        ],
        kitty: "CJ D8 CQ",
        declarer: 1,
        goal: "D13",
        buried: "S3 H9 HQ",
        friend: "SA",
        tricks: [
          "C9 C10 C2 C4 CA",
          "HA D4 H5 H6 H4",
          "DA S2 D6 D2 H2",
          "DK S4 D7 D3 H3",
          "D10 S5 D9 DJ C6",
          "S8 S10 D5 S6 SA",
          "C5 C3 C7 CJ S7",
          "CQ H8 C8 S9",
        ],
      },
      lines: {
        JK: "JK / H7 D8 H10 HK HJ / CK SQ DQ SJ SK",
        H7: "H7 / CK H10 DQ HJ JK / SK D8 SQ HK SJ",
        SK: "SK / D8 H10 DQ HJ JK / H7 CK SQ HK SJ",
      },
      why: {
        JK: "♣Q 한 장만 얻고 조커가 없어져요. 뒤의 두 턴은 민준과 지호가 기루다로 이겨서 여덟 장을 가져가요.",
        H7: "나온 점수 카드는 ♣Q 한 장뿐이에요. 조커를 남겼다가 다음 턴에 쓰면 ♣K와 ◆Q까지 네 장을 가져와요.",
        SK: "조커는 남겼지만 ♠K를 민준에게 내줘서 여당의 점수 카드가 한 장 늘어요.",
      },
    },
  ],
};

/** 어느 방법을 쓸지 알리지 않고 이어 내는 문제. 문제마다 쓰는 방법이 다르다 */
export const POWER_MIXED: readonly PowerProblem[] = [
  {
    concept: "save",
    standard: true,
    answer: "C8",
    game: {
      hands: [
        "D5 C8 JK C7 C6 C5 H8 H4 HJ D8",
        "D2 HQ S4 HA CQ H7 D10 SJ S6 CK",
        "H5 D9 S10 D4 HK CJ C10 DA D7 C9",
        "H9 SQ S3 CA C2 H2 C3 S7 H3 D3",
        "DJ SA S5 SK H6 H10 S2 S9 S8 D6",
      ],
      kitty: "C4 DK DQ",
      declarer: 4,
      goal: "S15",
      buried: "C4 H6 H10",
      friend: "DA",
      tricks: [
        "D6 D8 D10 D4 D3",
        "D2 D7 S3 DJ D5",
        "C2 S2 C5 CQ C10",
        "SA H4 S4 S10 S7",
        "SK C6 S6 H5 SQ",
        "S9 C7 SJ D9 H2",
        "HA HK H3 S5 H8",
        "DQ",
      ],
    },
    lines: {
      C8: "C8 H7 DA C3 / C9 CA DK JK CK / HJ HQ CJ H9 S8",
      JK: "JK H7 DA C3 / C9 CA S8 C8 CK / DK HJ HQ CJ H9",
      HJ: "HJ H7 DA C3 / C9 CA S8 JK CK / C8 HQ CJ H9 DK",
    },
    why: {
      C8: "이 턴은 서연이 마이티로 이겨요. 마이티가 나갔으니, 남긴 조커로 다음 턴에 ♣A와 ♣K와 ◆K까지 세 장을 가져와요.",
      JK: "서연에게 남은 ◆는 마이티뿐이라 마이티가 나와요. 조커가 마이티에 져서, 뒤의 두 턴도 여당이 이겨요.",
      HJ: "조커는 남겼지만 이 턴에 ♥J를 내줘요. 다음 턴을 조커로 이겨도 한 장이 모자라요.",
    },
  },
  {
    concept: "call",
    standard: true,
    answer: "S3!",
    game: {
      hands: [
        "HJ S8 CA CK DA S9 H7 C8 C7 C5",
        "C4 HA D2 HK SQ D5 H8 H4 H3 S6",
        "DK S4 H10 C6 JK S10 D7 D10 D3 S2",
        "C3 DQ SK C10 D8 D6 DJ S5 H5 H6",
        "H9 D9 HQ CJ D4 C2 H2 SJ CQ SA",
      ],
      kitty: "S7 S3 C9",
      declarer: 0,
      goal: "C15",
      buried: "H7 HJ S7",
      friend: "SA",
      tricks: [
        "S8 SQ S2 SK SJ",
        "S5 SA S9 S6 S4",
        "CQ C5 C4 C6 C3",
        "CJ C7 D2 D3 C10",
        "H2 C8 H3 H10 H5",
        "C9 H4 D7 D6 C2",
        "CK D5 S10 H6 HQ",
      ],
    },
    lines: {
      CA: "CA HK JK DJ D4 / D10 D8 D9 DA H8 / S3 HA DK DQ H9",
      DA: "DA HK JK DJ D4 / D10 D8 D9 CA H8 / S3 HA DK DQ H9",
      S3: "S3 H8 D10 D8 D4 / CA HK JK DJ H9 / DK DQ D9 DA HA",
      "S3!": "S3! H8 JK D8 D4 / CA HK D10 DJ H9 / DA HA DK DQ D9",
    },
    why: {
      CA: "♣A가 서연의 조커에 져요. 뒤의 두 턴을 이겨도 한 장이 모자라요.",
      DA: "◆A가 서연의 조커에 져요. 뒤의 두 턴은 이기지만 이 턴에 내준 점수 때문에 한 장이 모자라요.",
      S3: "이 턴은 ♠3으로 이기지만 서연에게 조커가 남아요. 다음에 낸 ♣A가 조커에 져요.",
      "S3!":
        "서연의 조커가 힘없이 나와요. 다른 사람에게 ♠가 없어서 이 턴도 ♠3으로 이기고, 뒤에는 ♣A와 ◆A로 이겨요.",
    },
  },
  {
    concept: "spend",
    standard: true,
    answer: "JK",
    game: {
      hands: [
        "JK C8 D3 CJ D8 DA D2 C5 D10 S8",
        "S6 S2 D6 SJ S3 C7 D5 D7 H6 SQ",
        "H5 C9 CA H9 DQ C2 CK C4 H4 HK",
        "S9 S4 SK H8 C6 HA S10 DJ HJ HQ",
        "S7 H10 SA H2 DK D4 H3 C3 CQ S5",
      ],
      kitty: "D9 C10 H7",
      declarer: 2,
      goal: "C16",
      buried: "DQ D9 H4",
      friend: "SA",
      tricks: [
        "H5 H8 H10 C5 H6",
        "S8 SJ C2 S4 S5",
        "CA C6 C3 C8 C7",
        "CK S9 CQ CJ S2",
        "H7 HJ H2 D2 D5",
        "HA H3 D3 S6 H9",
        "S10 S7 D8 SQ C10",
        "HK HQ D4",
      ],
    },
    lines: {
      JK: "JK S3 / D10 D6 C4 DJ DK / C9 SK SA DA D7",
      DA: "DA S3 / C4 DJ SA JK D6 / DK D10 D7 C9 SK",
      D10: "D10 S3 / C4 DJ SA JK D6 / DK DA D7 C9 SK",
    },
    why: {
      JK: "나온 ♥K와 ♥Q를 바로 가져와요. 뒤의 두 턴을 내줘도 여당은 한 장이 모자라요.",
      DA: "나온 두 장에 ◆A까지 내줘요. 아낀 조커는 다음 턴에 하린의 마이티에 져요.",
      D10: "나온 두 장에 ◆10까지 내줘요. 다음 턴에 조커를 내도 하린이 마이티로 이겨요.",
    },
  },
  {
    concept: "hold",
    standard: true,
    answer: "SQ",
    game: {
      hands: [
        "DQ D2 C3 C2 S7 SQ SA DK DA S9",
        "CJ H4 H2 S10 C9 H7 HK DJ C10 CA",
        "D9 S8 S6 C4 D7 D4 HA D5 H8 HJ",
        "D10 SK D6 CK S5 D3 C5 H3 SJ HQ",
        "S2 H9 S3 JK H10 CQ H5 C6 C7 D8",
      ],
      kitty: "H6 C8 S4",
      declarer: 0,
      goal: "D14",
      buried: "H6 C2 S4",
      friend: "JK",
      tricks: [
        "S7 S10 S6 SJ S2",
        "S5 S3 S9 DJ S8",
        "CA C4 C5 C6 C8",
        "H2 H8 HQ H5 D2",
        "DA H4 D4 D3 D8",
        "DK H7 D5 D6 H10",
        "DQ C9 D7 D10 CQ",
      ],
    },
    lines: {
      C3: "C3 C10 HJ CK C7 / H3 JK SQ HK HA / H9 SA CJ D9 SK",
      "C3!": "C3! C10 HJ CK JK / H3 H9 SQ HK HA / D9 SK C7 SA CJ",
      SQ: "SQ HK D9 SK JK / C7 SA C10 HJ CK / C3 CJ HA H3 H9",
      SA: "SA HK D9 SK C7 / C3 C10 HJ CK JK / H9 SQ CJ HA H3",
    },
    why: {
      C3: "지호가 ♣K로 이겨요. 다음 턴을 하린이 조커로 이겨도 한 장이 모자라요.",
      "C3!":
        "프렌드인 하린의 조커가 힘을 잃고, 지호가 ♣K로 이겨요. 다음 턴에는 ♠Q도 져요.",
      SQ: "하린이 조커로 이겨서 ♥K와 ♠K까지 얻어요. 다음 턴에는 마이티 ♠A로 이겨서 네 장을 더 얻어요.",
      SA: "마이티로 이기고 다음 턴도 하린이 조커로 이기지만, 마지막 턴에 ♠Q가 져서 한 장이 모자라요.",
    },
  },
];

/** 설명 쪽에 보이는 판. `answer`는 설명이 권하는 카드 */
export const POWER_EXAMPLES: Record<PowerPage, EndExample> = {
  call: {
    answer: "C3!",
    game: {
      hands: [
        "C3 S6 D10 DK DJ H10 H9 H8 CA H6",
        "H5 H3 HA C6 D9 C10 D4 HJ S5 JK",
        "DA S7 SA D8 C4 SJ H4 DQ S4 SQ",
        "H2 D7 SK HQ C8 D3 S8 S10 CJ D5",
        "D2 C7 H7 S3 CK HK C5 C9 S2 C2",
      ],
      kitty: "CQ S9 D6",
      declarer: 1,
      goal: "H13",
      buried: "S5 D4 S9",
      friend: "SA",
      tricks: [
        "C6 C4 C8 C9 CA",
        "S6 H3 S4 S8 S2",
        "H5 H4 HQ HK H6",
        "S3 H8 HJ S7 S10",
        "D6 D8 D3 D2 D10",
        "H9 HA SJ H2 H7",
        "D9 DQ D5 CK DK",
      ],
    },
    lines: {
      C3: "C3 CQ SQ CJ C2 / JK>D DA D7 C5 DJ / C10 SA SK C7 H10",
      "C3!": "C3! JK SA CJ C2 / DA D7 C5 DJ C10 / SQ SK C7 H10 CQ",
      DJ: "DJ JK DA D7 C2 / CQ SQ CJ C5 C3 / C10 SA SK C7 H10",
      H10: "H10 JK SQ D7 C2 / C10 SA CJ C5 C3 / DA SK C7 DJ CQ",
    },
  },
  hold: {
    answer: "S3",
    game: {
      hands: [
        "D10 S6 SA D8 H2 S3 C2 HA CQ CA",
        "JK H7 C9 H10 C3 D6 HK SK DK DA",
        "C10 D2 DJ CK HQ H8 H4 S4 C7 S9",
        "S5 C5 SQ C4 H6 D5 S7 D7 S10 D4",
        "H9 DQ S8 CJ SJ H5 C6 C8 HJ H3",
      ],
      kitty: "D3 S2 D9",
      declarer: 0,
      goal: "C14",
      buried: "H2 S2 D3",
      friend: "JK",
      tricks: [
        "HA H10 H4 H6 H3",
        "CA C3 C7 C4 C6",
        "CQ C9 CK C5 C8",
        "S4 S5 S8 S6 SK",
        "DA D2 D4 DQ D8",
        "D6 DJ D5 CJ D9",
        "H5 C2 H7 H8 S7",
      ],
    },
    lines: {
      D10: "D10 JK HQ D7 H9 / HK C10 S10 HJ SA / S3 DK S9 SQ SJ",
      SA: "SA JK S9 S10 SJ / D10 DK C10 D7 HJ / HQ SQ H9 S3 HK",
      S3: "S3 JK S9 S10 SJ / HK HQ D7 H9 D10 / DK C10 SQ HJ SA",
      "S3!": "S3! JK S9 SQ SJ / D7 HJ D10 DK C10 / HQ S10 H9 SA HK",
    },
  },
  pull: {
    answer: "S10",
    game: {
      hands: [
        "C7 CQ H4 S10 S9 HK H7 HA H3 D7",
        "CJ C3 S3 D5 C4 D6 H2 DQ JK S8",
        "C8 H6 S6 S2 CK DJ SK C10 S7 H5",
        "H10 D9 DK C9 D10 D3 HQ SQ D2 DA",
        "C6 C2 D4 H9 S4 SJ HJ SA C5 H8",
      ],
      kitty: "CA S5 D8",
      declarer: 3,
      goal: "D13",
      buried: "SQ S5 C9",
      friend: "SA",
      tricks: [
        "CA C2 C7 C4 C8",
        "DA D4 D7 D5 DJ",
        "DK S4 H3 D6 S2",
        "D10 C5 H4 DQ H5",
        "S3 S6 D2 SJ S9",
        "H10 H8 HK H2 H6",
        "HA S8 S7 HQ H9",
      ],
    },
    lines: {
      CQ: "CQ C3 C10 D3 C6 / D8 SA H7 JK CK / HJ S10 CJ SK D9",
      S10: "S10 C3 SK D3 SA / C6 CQ JK C10 D8 / CJ CK D9 HJ H7",
      H7: "H7 C3 C10 D3 HJ / D8 SA S10 JK CK / C6 CQ CJ SK D9",
    },
  },
  mightySpend: {
    answer: "SA",
    game: {
      hands: [
        "D4 H9 CK H4 C2 SA S2 D7 CQ S8",
        "DJ HQ S5 H10 SJ S7 D2 D9 H7 DK",
        "C8 CA SK HK HA H2 C3 C9 S10 S4",
        "C4 JK CJ D3 H8 S9 DA SQ D10 C6",
        "S6 HJ S3 DQ H3 D6 C10 D8 D5 H5",
      ],
      kitty: "C7 H6 C5",
      declarer: 2,
      goal: "C16",
      buried: "SK S10 S4",
      friend: "SA",
      tricks: [
        "HA H8 H3 H4 H7",
        "CA C4 C10 C2 D2",
        "C9 CJ D5 CQ S5",
        "S2 S7 C3 S9 S6",
        "C8 C6 H5 CK D9",
        "D4 DJ C5 D3 D6",
        "H2 D10 HJ H9 HQ",
        "H10 HK JK S3",
      ],
    },
    lines: {
      SA: "SA / D7 DK C7 DA D8 / H6 SQ DQ S8 SJ",
      D7: "D7 / SQ D8 S8 SJ C7 / H6 DA DQ SA DK",
      S8: "S8 / SQ D8 SA SJ H6 / D7 DK C7 DA DQ",
    },
  },
  mightySave: {
    answer: "C3",
    game: {
      hands: [
        "S7 C4 D10 D2 SA S4 C3 D5 CJ H8",
        "C7 C9 HA H6 SQ C6 S3 D8 S6 DJ",
        "SJ S2 C5 H7 C2 S5 C8 HQ C10 DQ",
        "H3 HJ S10 H2 SK DK DA H9 JK D9",
        "CQ D4 CK H4 CA H10 HK H5 S8 D3",
      ],
      kitty: "D6 S9 D7",
      declarer: 3,
      goal: "H13",
      buried: "S10 SK S9",
      friend: "SA",
      tricks: [
        "DA D3 D2 D8 DQ",
        "H2 H4 H8 HA HQ",
        "S3 S5 H3 S8 S4",
        "D6 D4 D5 DJ H7",
        "S2 H9 H10 S7 S6",
        "CA C4 C6 C2 HJ",
        "D7 H5 D10 H6 C10",
        "C7 C8 D9 CQ",
      ],
    },
    lines: {
      SA: "SA / CJ C9 C5 JK CK / DK HK C3 SQ SJ",
      C3: "C3 / CK CJ C9 C5 JK / DK HK SA SQ SJ",
      CJ: "CJ / CK C3 C9 C5 JK / DK HK SA SQ SJ",
    },
  },
  jokerSpend: {
    answer: "JK",
    game: {
      hands: [
        "SQ HQ C2 H3 JK S10 C9 H9 S7 CJ",
        "H4 C10 D2 S9 C5 D9 H7 SJ D10 D6",
        "HK HA HJ S5 C7 H10 H6 DA D5 DQ",
        "S8 C6 C4 S2 CK D7 SA SK S3 H5",
        "C3 D3 CQ C8 S4 DJ S6 D8 DK CA",
      ],
      kitty: "D4 H2 H8",
      declarer: 3,
      goal: "S15",
      buried: "D4 D7 H2",
      friend: "DA",
      tricks: [
        "C4 C8 C9 C10 C7",
        "D2 D5 S2 D3 S10",
        "C2 C5 S5 C6 CQ",
        "HA H5 S4 H3 H4",
        "S6 S7 S9 H6 SK",
        "SA D8 SQ SJ H10",
        "H8 DJ H9 H7 HJ",
        "DQ S3 DK",
      ],
    },
    lines: {
      HQ: "HQ D6 / S8 C3 JK D9 DA / HK CK CA CJ D10",
      JK: "JK D10 / CJ D6 DA CK C3 / HK S8 CA HQ D9",
      CJ: "CJ D6 / S8 C3 JK D9 DA / HK CK CA HQ D10",
    },
  },
  jokerSave: {
    answer: "S6",
    game: {
      hands: [
        "S6 C4 JK H2 S5 CQ D3 SJ D7 S2",
        "D4 HA HQ C6 H10 DJ H3 C8 DA SK",
        "C9 S8 D8 S7 SA C10 S10 C2 C7 S4",
        "H4 CK CA DK CJ HK D5 C5 D6 D9",
        "S9 D10 H8 H9 H6 H7 C3 D2 S3 SQ",
      ],
      kitty: "DQ H5 HJ",
      declarer: 3,
      goal: "C14",
      buried: "H4 D5 H5",
      friend: "SA",
      tricks: [
        "D6 D10 D3 DJ D8",
        "HA C2 HJ H6 H2",
        "C10 CJ C3 CQ C6",
        "S2 SK S4 C5 S9",
        "CA D2 C4 C8 C7",
        "D9 H7 D7 DA C9",
        "S7 CK SQ S5 H3",
        "DQ S3",
      ],
    },
    lines: {
      S6: "S6 D4 S10 / DK H8 JK H10 S8 / SJ HQ SA HK H9",
      JK: "JK D4 S8 / S6 H10 S10 DK H8 / SA HK H9 SJ HQ",
      SJ: "SJ D4 S8 / DK H8 JK H10 SA / S10 HK H9 S6 HQ",
    },
  },
};
