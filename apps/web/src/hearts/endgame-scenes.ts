/*
 * 하트 고급 1 「판 끝 읽기」의 판. 컴퓨터끼리 처음부터 둔 판에서 고른 것이라 받은 13장과 낸 카드만 적고, 엔진이 다시 둔다
 * (hearts-record.ts `replayGame`). 보기마다 그 카드부터 판 끝까지 서로 가장 좋은 카드를 내는 수순(`lines`)을 적어 두고 풀이 표를
 * 만든다. 정답이 하나뿐인지, 수순이 정말 서로 가장 좋은지는 시험(endgame-lessons.test.ts)이 끝까지 읽어 확인한다.
 */
import type { HeartsGame } from "./hearts-record";

/** 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(endgame-ideas-suite.ts) */
export type EndConcept = "exit" | "long" | "last" | "queen";

export interface EndScene {
  game: HeartsGame;
  answer: string;
  /** 내가 낼 수 있는 카드마다 그 카드부터 판 끝까지. 턴은 「/」로 나눈다 */
  lines: Record<string, string>;
}

export interface EndProblem extends EndScene {
  concept: EndConcept;
  /** 카드마다 그렇게 되는 까닭. 몇 점을 먹는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
}

/** 카드를 넘기지 않는 판 */
const dealt = (hands: string[], tricks: string[]): HeartsGame => ({
  direction: "none",
  hands,
  tricks,
});

export const ENDGAME_EXAMPLES = {
  first: {
    answer: "S3",
    game: dealt(
      [
        "D6 S8 H5 C4 HK D4 H6 H3 DK SA S2 S3 S10",
        "HQ S6 H4 H2 SK S5 C6 H8 D3 C2 H10 H7 C10",
        "C9 D8 HA D7 CQ DQ C8 SQ DJ HJ DA SJ S9",
        "D10 C7 S4 H9 CA CK D2 D9 C5 D5 S7 C3 CJ",
      ],
      [
        "C2 CQ CJ C4",
        "D7 D5 D6 D3",
        "D8 D2 D4 SK",
        "C8 C7 S2 C6",
        "S9 S7 S8 S5",
        "SJ S4 S10 S6",
        "C9 C5 SA C10",
        "HQ HJ H9 H6",
        "H2 HA D10 HK",
        "DJ D9 DK H10",
      ],
    ),
    lines: {
      H5: "H5 H4 SQ C3 / H3 H7 DQ CK / H8 DA CA S3",
      H3: "H3 H7 DQ C3 / H4 SQ CK H5 / S3 H8 DA CA",
      S3: "S3 H4 SQ C3 / DQ CK H3 H7 / DA CA H5 H8",
    },
  },
  back: {
    answer: "H7",
    game: dealt(
      [
        "SA H4 C4 HA H7 S3 CK SQ DK C10 C6 DQ C2",
        "H8 CA H3 H2 S2 S7 SK HQ S5 D2 DA H6 D7",
        "S9 D10 S4 D3 D9 HK S8 H9 D5 CQ C3 S10 H5",
        "CJ C7 SJ S6 H10 DJ D4 C8 HJ C5 D6 D8 C9",
      ],
      [
        "C2 CA CQ CJ",
        "DA D10 DJ DK",
        "SK S10 SJ SQ",
        "S7 S4 S6 S3",
        "S2 S9 HJ SA",
        "C4 HQ C3 C9",
        "D4 DQ D7 D9",
        "H4 H2 H5 H10",
        "D6 HA D2 D5",
        "C5 CK H8 HK",
      ],
    ),
    lines: {
      H7: "H7 H3 H9 C7 / D3 D8 C10 S5 / C8 C6 H6 S8",
      C10: "C10 H3 H9 C7 / C6 S5 D3 C8 / D8 H7 H6 S8",
      C6: "C6 S5 D3 C7 / C8 C10 H3 H9 / H7 H6 S8 D8",
    },
  },
  long: {
    answer: "C8",
    game: dealt(
      [
        "D7 D2 C8 D9 H3 CQ C2 DA CK C3 D5 H7 HJ",
        "DQ D3 SJ S4 C6 DK C10 H5 SQ H9 S6 SA H6",
        "S8 S7 CJ C4 D8 H10 S3 D6 S2 HQ S5 C7 H8",
        "D4 H2 C5 HA S10 DJ C9 CA HK H4 S9 SK D10",
      ],
      [
        "C2 C10 C7 C9",
        "D3 D8 D4 DA",
        "D2 DK D6 DJ",
        "S4 S3 SK CK",
        "S9 CQ S6 S8",
        "CA C3 C6 CJ",
        "S10 HJ SJ S7",
        "DQ HQ D10 D9",
        "H5 H8 H4 H7",
        "S2 HA H3 SA",
        "H6 H10 H2",
      ],
    ),
    lines: {
      D7: "D7 / C4 C5 C8 H9 / D5 SQ S5 HK",
      C8: "C8 / C4 C5 D5 H9 / HK D7 SQ S5",
      D5: "D5 / C4 C5 C8 H9 / D7 SQ S5 HK",
    },
  },
  last: {
    answer: "HJ",
    game: dealt(
      [
        "SA S7 HJ DJ SQ C5 D3 S8 D9 H3 DA C8 CQ",
        "D6 SK H6 C10 S4 S10 C7 C6 DK SJ H9 H8 S5",
        "CK HA H7 C2 H2 C3 HQ CJ S2 DQ D4 C9 D5",
        "H4 S9 D7 H10 HK S3 H5 S6 C4 CA D8 D10 D2",
      ],
      [
        "C2 CA CQ C10",
        "S3 SA S4 S2",
        "D3 D6 D5 D2",
        "S5 HA S6 S8",
        "C5 C6 C3 C4",
        "SK HQ S9 SQ",
        "DK DQ D10 DJ",
        "H6 H2 H5 H3",
        "C7 CK HK C8",
        "D4 D8 DA SJ",
      ],
    ),
    lines: {
      S7: "S7 S10 C9 D7 / H8 H7 H4 HJ / D9 H9 CJ H10",
      HJ: "HJ H8 H7 H4 / S7 S10 C9 D7 / H9 CJ H10 D9",
      D9: "D9 S10 H7 D7 / S7 H8 C9 H4 / HJ H9 CJ H10",
    },
  },
  take: {
    answer: "H10",
    game: dealt(
      [
        "H10 D6 S9 DJ D5 CJ HJ HK CA S7 H4 C10 D10",
        "SJ H8 S2 D3 D8 H5 DQ C7 H2 SQ S4 C4 CK",
        "SK S10 C2 S6 S5 C3 H3 H6 DA S3 DK CQ C9",
        "D2 C8 D7 S8 HA D4 D9 C6 C5 SA HQ H9 H7",
      ],
      [
        "C2 C8 CA CK",
        "S7 S4 S6 S8",
        "D2 DJ D8 DA",
        "C3 C5 CJ C7",
        "S9 S2 S5 SA",
        "D4 D10 D3 DK",
        "S3 C6 HK SJ",
        "C4 CQ HA C10",
        "H3 HQ HJ H8",
        "D7 D6 DQ SK",
        "H2 H6 H7",
      ],
    ),
    lines: {
      H10: "H10 / H4 H5 C9 H9 / D9 D5 SQ S10",
      H4: "H4 / D9 D5 H5 C9 / H9 H10 SQ S10",
    },
  },
  dump: {
    answer: "SQ",
    game: dealt(
      [
        "C7 CK SQ S9 D10 SK C3 C2 D9 D2 H3 H4 H5",
        "SA H8 C9 DK C6 S5 C8 HA CJ C5 H9 HK D4",
        "DJ H10 S4 SJ D7 H2 HJ S8 DA DQ CA D6 HQ",
        "D3 S10 S6 D8 S3 C10 D5 H7 H6 C4 S2 S7 CQ",
      ],
      [
        "C2 CJ CA CQ",
        "DA D8 D10 DK",
        "S4 S3 SK S5",
        "D2 D4 D6 D5",
        "D7 D3 D9 C5",
        "C3 C9 DQ C4",
        "C6 HQ C10 C7",
        "S2 S9 SA S8",
        "H8 H2 H7 H5",
        "H9 H10 H6 H4",
        "DJ S10",
      ],
    ),
    lines: {
      CK: "CK C8 / SJ S6 SQ HK / H3 HA HJ S7",
      SQ: "SQ C8 / SJ S6 H3 HK / HJ S7 CK HA",
      H3: "H3 C8 / SJ S6 SQ HK / CK HA HJ S7",
    },
  },
  pass: {
    answer: "C4",
    game: dealt(
      [
        "H8 DJ S5 H9 SQ C2 SA D4 C3 H4 C8 D9 C4",
        "SJ HK D5 C6 HA S4 S9 S10 H7 H2 CK D8 S8",
        "DQ H6 D7 D3 D6 CJ HQ C7 CA D2 CQ HJ H3",
        "S3 S2 C9 C10 DK H5 SK C5 D10 S6 DA H10 S7",
      ],
      [
        "C2 CK CA C10",
        "DQ D10 DJ D8",
        "CQ C9 C8 C6",
        "D2 DA D9 D5",
        "S2 SA SJ HQ",
        "C3 HA C7 C5",
        "D3 DK D4 HK",
        "H5 H4 H2 H3",
        "H10 H9 H7 HJ",
        "H6 SK H8 S10",
      ],
    ),
    lines: {
      S5: "S5 S4 D6 S6 / S3 SQ S8 D7 / C4 S9 CJ S7",
      SQ: "SQ S4 D6 S3 / C4 S8 CJ S6 / D7 S7 S5 S9",
      C4: "C4 S4 CJ S3 / D6 S6 S5 S8 / D7 S7 SQ S9",
    },
  },
  keep: {
    answer: "H10",
    game: dealt(
      [
        "D7 SQ H5 S9 CQ S8 C8 D6 H2 D8 S5 S4 H10",
        "S10 D10 HA H4 CJ S2 D4 C9 C4 D2 C5 H8 H7",
        "DK C10 SA SK H9 HJ C3 DQ DJ D9 S6 HQ C6",
        "C2 HK CK DA C7 CA D3 SJ S7 H6 H3 S3 D5",
      ],
      [
        "C2 CQ CJ C10",
        "S4 S2 SA SJ",
        "C3 CA C8 C9",
        "S3 S5 S10 S6",
        "D2 DK D5 D6",
        "C6 CK H2 C5",
        "S7 S8 HA SK",
        "D9 D3 D7 D4",
        "DJ DA D8 D10",
        "H3 H5 H4 HQ",
        "DQ HK",
      ],
    ),
    lines: {
      SQ: "SQ C4 / H9 H6 H10 H7 / S9 H8 HJ C7",
      S9: "S9 C4 / H9 H6 H10 H7 / SQ H8 HJ C7",
      H10: "H10 C4 / H9 H6 S9 H7 / HJ C7 SQ H8",
    },
  },
} satisfies Record<string, EndScene>;

/** 설명 쪽마다 뒤따르는 문제들 */
export const ENDGAME_PROBLEMS: Record<
  "exit" | "long" | "last" | "queen" | "keep",
  readonly EndProblem[]
> = {
  exit: [
    {
      concept: "exit",
      answer: "H6",
      game: dealt(
        [
          "DQ S5 HK S8 H5 D9 H6 C2 D4 S10 SQ H7 C10",
          "D6 S2 HA S7 SJ DA D7 C4 H8 D10 CQ S3 C9",
          "H2 CA C5 C6 D2 C7 CK HQ HJ SA C8 S9 D3",
          "CJ S6 H10 D8 SK H9 C3 DJ H3 D5 S4 DK H4",
        ],
        [
          "C2 CQ C5 CJ",
          "S2 S9 S6 S8",
          "D2 DK DQ D10",
          "C3 C10 C9 C6",
          "D4 DA D3 DJ",
          "S3 SA SK SQ",
          "CA H10 HK C4",
          "CK H9 H7 HA",
          "H2 H3 H5 H8",
          "D6 HQ D5 D9",
        ],
      ),
      lines: {
        S5: "S5 SJ C7 S4 / S7 HJ H4 S10 / H6 D7 C8 D8",
        H6: "H6 S7 HJ H4 / C7 S4 S5 D7 / C8 D8 S10 SJ",
        S10: "S10 S7 HJ S4 / S5 SJ C7 H4 / D7 C8 D8 H6",
      },
      why: {
        S5: "이번 턴은 민준이 먹지만 ♠10이 손에 남아요. 민준이 ♠7로 시작하면 ♠10으로 먹게 돼요. 다시 선이 된 마지막 턴에는 ♥를 가진 사람이 없어서 ♥6도 내가 먹어요.",
        H6: "서연에게 하나 남은 ♥가 ♥J라서, 서연은 그것을 내고 먹을 수밖에 없어요. 그 뒤로 서연이 시작하는 ♣는 다른 사람에게 없어서 서연이 계속 먹어요. ♠5와 ♠10은 뒤 두 턴에 버려요.",
        S10: "민준은 더 높은 ♠J를 아끼고 ♠7을 낼 수 있어서, ♠10이 먹어요. 서연이 버린 ♥J까지 함께 먹게 돼요. 다음 턴에 ♠5로 선을 넘겨도 이미 먹은 뒤예요.",
      },
    },
    {
      concept: "exit",
      answer: "D7",
      game: dealt(
        [
          "C3 H10 C8 S9 CK C9 S8 H8 D6 HK D2 DJ D7",
          "H6 S5 HA H2 H7 D9 S4 D10 H4 SK C4 HJ CJ",
          "DA C10 S10 D4 S3 H9 DQ SA C7 C5 DK S7 D5",
          "D8 S6 S2 D3 SJ CQ CA H3 C6 HQ H5 C2 SQ",
        ],
        [
          "C2 C3 CJ C10",
          "S4 S3 SQ S8",
          "S2 S9 S5 S7",
          "D2 D10 D5 D8",
          "C4 C7 C6 CK",
          "DJ D9 D4 D3",
          "D6 HA DQ HQ",
          "C5 CA C8 HJ",
          "S6 HK SK S10",
          "H2 H9 H5 H10",
        ],
      ),
      lines: {
        C9: "C9 H4 DK CQ / H3 H8 H6 DA / D7 H7 SA SJ",
        H8: "H8 H4 DK H3 / D7 H6 DA SJ / SA CQ C9 H7",
        D7: "D7 H4 DK H3 / DA SJ H8 H6 / SA CQ C9 H7",
      },
      why: {
        C9: "♣9는 지호의 ♣Q가 먹어요. 하지만 지호가 ♥3으로 시작하면 ♥8로 먹게 돼요. 선이 된 마지막 턴에는 ◆를 가진 사람이 없어서 ◆7로도 먹어요.",
        H8: "♥8보다 높은 ♥가 남아 있지 않아서 내가 먹어요. 다음에 ◆7로 선을 넘겨도 이미 먹은 뒤예요.",
        D7: "서연은 ◆A나 ◆K를 낼 수밖에 없어서 서연이 먹어요. 서연이 남은 ◆와 ♠A로 시작하는 턴도 모두 서연이 먹어요. ♥8과 ♣9는 뒤 두 턴에 버려요.",
      },
    },
    {
      concept: "exit",
      answer: "HQ",
      game: dealt(
        [
          "C3 H10 HQ D2 C2 SA C6 D10 HA CK DK H7 D4",
          "H9 S4 D8 S6 S2 S5 C7 S7 DQ H6 H8 S10 C10",
          "C8 H3 H2 CA DJ HK D7 S9 CQ C9 S3 C5 D5",
          "SJ H4 D6 H5 SK D9 S8 CJ D3 DA HJ C4 SQ",
        ],
        [
          "C2 C10 C9 CJ",
          "D3 D2 DQ DJ",
          "S2 S9 SK SA",
          "C3 C7 C5 C4",
          "S4 S3 S8 HA",
          "DA DK D8 D7",
          "H4 H7 H6 H3",
          "D4 H9 D5 D6",
          "H5 H10 H8 H2",
        ],
      ),
      lines: {
        HQ: "HQ S5 HK HJ / C8 D9 CK S6 / C6 S7 CQ SJ / CA SQ D10 S10",
        C6: "C6 S5 C8 D9 / CQ SQ CK S6 / HQ S7 HK HJ / CA SJ D10 S10",
        D10: "D10 S5 HK D9 / CK S6 C8 SQ / C6 S7 CQ SJ / CA HJ HQ S10",
        CK: "CK S5 C8 SQ / C6 S6 CQ D9 / HK HJ HQ S7 / CA SJ D10 S10",
      },
      why: {
        HQ: "서연은 하나 남은 ♥인 ♥K를 낼 수밖에 없어서 서연이 먹어요. 서연이 ♣8로 시작한 턴은 점수 카드가 없으니 ♣K로 먹고, 다음에 ♣6으로 다시 선을 넘겨요. 지호가 그 턴에 ♠Q를 버리면, ♣K 대신 ♣6을 내서 피할 수 있어요.",
        C6: "이번 턴은 서연이 먹지만 낮은 ♣가 없어졌어요. 서연이 ♣Q로 시작하고 지호가 ♠Q를 버리면, ♣K로 먹을 수밖에 없어요.",
        D10: "◆를 가진 지호에게도 더 낮은 ◆9뿐이라 ◆10이 먹어요. 다음에 ♣K로 시작하면 지호가 ♠Q를 버려서 그것까지 먹어요.",
        CK: "서연은 ♣8을 내서 피하고, ♣가 없는 지호는 ♠Q를 버려요. 이번 턴에 13점을 먹어요.",
      },
    },
  ],
  long: [
    {
      concept: "long",
      answer: "D5",
      game: dealt(
        [
          "HQ D4 SA CQ H3 H10 DJ D7 DK D5 H5 D2 H6",
          "C6 C8 D6 H8 S6 C4 H2 DQ SJ D8 C9 S7 HJ",
          "C2 CJ S8 DA C3 C7 D9 SK C5 HA S10 S3 SQ",
          "S5 H4 H9 CK S2 CA S4 H7 C10 S9 HK D10 D3",
        ],
        [
          "C2 C10 CQ C9",
          "D2 DQ D9 D10",
          "S6 S3 S9 SA",
          "D4 D8 DA D3",
          "C3 CK HQ C8",
          "S2 H10 S7 SK",
          "HA H4 H6 HJ",
          "C5 CA H5 C6",
          "HK H3 H8 C7",
          "S4 DK SJ S10",
          "D6 S8 S5",
        ],
      ),
      lines: {
        DJ: "DJ / D5 H2 CJ H7 / D7 C4 SQ H9",
        D7: "D7 / D5 H2 CJ H7 / DJ C4 SQ H9",
        D5: "D5 / H2 CJ H7 D7 / H9 DJ C4 SQ",
      },
      why: {
        DJ: "◆J로 먹으면 점수 카드는 없지만 선이 나에게 와요. ◆5는 낮아 보여도 따라 낼 사람이 없어서 내가 먹고, ◆7로 시작한 마지막 턴도 내가 먹어요.",
        D7: "◆7로 먹으면 점수 카드는 없지만 선이 나에게 와요. 남은 ◆5와 ◆J는 나만 가진 무늬라서, 뒤 두 턴을 모두 내가 먹어요.",
        D5: "민준의 ◆6보다 낮아서 민준이 먹어요. 이제 ◆는 나만 가지고 있어서 ◆로 시작할 사람이 없어요. ◆7과 ◆J는 뒤 두 턴에 버려요.",
      },
    },
    {
      concept: "long",
      answer: "H9",
      game: dealt(
        [
          "HA C8 H5 CK DJ C5 H9 SK D4 DQ C3 C4 S8",
          "D5 SA S9 S10 DA CQ S3 HK H4 CJ C9 H2 D3",
          "D6 S7 C10 D8 H8 C2 SQ S5 DK CA S6 H10 D7",
          "HJ C6 D10 H7 C7 SJ D9 H6 S4 D2 HQ H3 S2",
        ],
        [
          "C2 C7 C3 CQ",
          "S3 S7 SJ S8",
          "S2 SK S10 SQ",
          "CK CJ C10 C6",
          "D4 D3 DK D10",
          "S5 S4 C4 SA",
          "D5 D8 D2 DJ",
          "C5 C9 CA H3",
          "D6 D9 DQ DA",
          "H2 H8 H7 HA",
        ],
      ),
      lines: {
        C8: "C8 S9 H10 HJ / H5 HK S6 HQ / H4 D7 H6 H9",
        H5: "H5 HK H10 HJ / H4 S6 H6 H9 / C8 S9 D7 HQ",
        H9: "H9 H4 H10 H6 / S6 HJ H5 S9 / HK D7 HQ C8",
      },
      why: {
        C8: "♣는 나만 가진 무늬라서 ♣8로 시작하면 내가 먹어요. 다음에 ♥5로 선을 넘겨도 ♥9가 남아서, 민준이 ♥4로 시작한 마지막 턴까지 먹어요.",
        H5: "이번 턴은 민준이 ♥K로 먹지만 ♥9가 손에 남아요. 민준이 ♥4로 시작하면 ♥9로 먹게 되고, 마지막 턴은 나만 가진 ♣8로 시작해서 또 먹어요.",
        H9: "서연은 하나 남은 ♥인 ♥10을 낼 수밖에 없어서, 민준이 ♥K를 아껴도 서연이 먹어요. 그 뒤로 남이 시작하는 두 턴에 ♥5와 ♣8을 버려요. 나만 가진 ♣8로 시작할 일이 없어요.",
      },
    },
    {
      concept: "long",
      answer: "C10",
      game: dealt(
        [
          "CQ D10 CK D3 H2 H4 S7 D7 DQ HQ C3 C10 S10",
          "S4 S8 HA HK D6 SQ CJ S3 D2 S5 C2 C4 DJ",
          "H5 D9 H3 H8 H9 CA SA H7 SK H10 C7 HJ D4",
          "DA D5 C9 D8 S6 C8 SJ C5 S9 C6 H6 DK S2",
        ],
        [
          "C2 C7 C6 C3",
          "CA C9 CK CJ",
          "D4 DA DQ DJ",
          "S2 S10 SQ SA",
          "D9 D8 D7 D6",
          "SK SJ S7 S8",
          "H3 H6 H4 HA",
          "D2 HJ D5 D3",
          "C5 CQ C4 H10",
          "H2 HK H5 DK",
          "S3 H7 S6",
        ],
      ),
      lines: {
        D10: "D10 / C8 C10 S4 H8 / HQ S5 H9 S9",
        HQ: "HQ / C8 C10 S4 H8 / D10 S5 H9 S9",
        C10: "C10 / C8 D10 S4 H8 / S9 HQ S5 H9",
      },
      why: {
        D10: "♣10이 손에 남아요. 지호가 ♣8로 시작하면 ♣10으로 먹고 선이 돼요. 마지막 턴에는 ♥Q로 시작해서 또 먹어요.",
        HQ: "점수 카드는 버렸지만 ♣10이 손에 남아요. 지호가 ♣8로 시작하면 ♣10으로 먹고 선이 돼요. 마지막 턴에는 나만 가진 ◆10으로 시작해서 또 먹어요.",
        C10: "지호에게 남은 ♣8과 ♠9는 둘 다 더 높은 카드를 가진 사람이 없어서, 뒤 두 턴도 지호가 먹어요. ◆10은 나만 가진 무늬지만 선이 되지 않으면 버릴 수 있어요.",
      },
    },
  ],
  last: [
    {
      concept: "last",
      answer: "C9",
      game: dealt(
        [
          "D3 S10 S2 SQ C2 C9 C5 D8 C7 DK C10 S7 H6",
          "DA S5 H8 CA S6 D2 D7 SA H9 C3 S3 H4 H3",
          "HK C6 CK SK D5 D4 DQ C8 H10 C4 D10 SJ CJ",
          "H7 HQ CQ H2 H5 S4 DJ S8 HA HJ D9 S9 D6",
        ],
        [
          "C2 C3 CK CQ",
          "D4 DJ D8 DA",
          "D2 DQ D9 D3",
          "C4 HA C5 CA",
          "S3 SK S9 SQ",
          "D5 D6 DK D7",
          "S2 S5 SJ S8",
          "D10 HQ H6 SA",
          "H10 H7 S10 H3",
          "C6 HJ C10 H9",
        ],
      ),
      lines: {
        C9: "C9 H4 C8 H2 / C7 S6 CJ S4 / HK H5 S7 H8",
        C7: "C7 S6 CJ S4 / C8 H2 C9 H4 / S7 H8 HK H5",
        S7: "S7 S6 HK S4 / C7 H4 CJ H2 / C8 H5 C9 H8",
      },
      why: {
        C9: "♣9로 2점을 먹지만 서연의 ♣8이 함께 나와요. 다음에 ♣7을 내면 서연은 하나 남은 ♣J로 먹어야 해요. 선이 넘어가서 마지막 턴에 ♠7을 버려요.",
        C7: "이번 턴은 서연이 먹지만 ♣9가 손에 남아요. 서연이 ♣8로 시작하면 ♣9로 먹고, 마지막 턴에는 ♠를 가진 사람이 없어서 ♠7로도 먹어요.",
        S7: "♠7로 1점을 먹고 ♣7로 선을 넘겨요. 하지만 ♣9가 마지막까지 남아서, 서연이 ♣8로 시작한 마지막 턴에 또 먹어요.",
      },
    },
    {
      concept: "last",
      answer: "H8",
      game: dealt(
        [
          "C7 H8 D8 D7 SQ C8 S8 C10 CA D2 HQ HA H3",
          "S10 S6 S4 C2 H9 C9 DA H5 D9 HJ D10 H6 H7",
          "C6 D6 C4 H4 S5 S2 HK SK H2 SA D4 C3 CK",
          "DJ S9 D5 CQ S3 SJ DQ CJ D3 H10 DK C5 S7",
        ],
        [
          "C2 CK CQ C10",
          "S2 SJ S8 S4",
          "S3 SQ S6 S5",
          "D2 D9 D6 D5",
          "C9 C6 C5 C8",
          "S10 SA S9 HA",
          "C3 CJ C7 DA",
          "D3 D8 D10 D4",
          "H5 H4 H10 HQ",
          "D7 HJ HK DK",
          "S7",
        ],
      ),
      lines: {
        H8: "H8 H6 SK / C4 DJ CA H7 / H3 H9 H2 DQ",
        CA: "CA H6 SK / H2 DJ H3 H9 / H7 C4 DQ H8",
        H3: "H3 H6 SK / H2 DJ H8 H7 / CA H9 C4 DQ",
      },
      why: {
        H8: "낮은 ♥3이 손에 남아요. 서연이 ♣4로 시작하면 ♣A로 1점을 먹고 선이 돼요. 마지막 턴에 ♥3으로 시작하면 민준이 ♥9로 먹어요.",
        CA: "♥8이 마지막까지 남아요. 서연이 ♥2로 시작한 턴에 민준은 ♥9로 먹고 ♥7을 남겨요. 마지막 턴에 민준이 ♥7로 시작하면 ♥8로 먹어요.",
        H3: "선을 넘길 수 있는 낮은 카드를 버렸어요. 서연이 ♥2로 시작하면 ♥8로 먹고, 마지막 턴에는 ♣A로 시작해서 또 먹어요.",
      },
    },
    {
      concept: "last",
      answer: "HK",
      game: dealt(
        [
          "DQ C4 C9 DJ S6 DA HA HK SJ H5 S2 D8 H6",
          "HQ CA C5 CJ H10 S10 D2 D7 D6 H8 S9 SA S4",
          "H3 D5 C8 DK C6 D9 C3 D4 S8 SK C2 C10 S3",
          "C7 H9 D10 D3 H7 CQ S5 CK SQ H4 HJ H2 S7",
        ],
        [
          "C2 CK C9 CJ",
          "D3 DA D7 DK",
          "S2 SA SK SQ",
          "D2 D9 D10 DQ",
          "C4 CA C10 CQ",
          "S4 S3 S7 SJ",
          "S6 S10 S8 S5",
          "C5 C3 C7 HA",
          "H2 H5 H8 H3",
          "D6 D5 HJ DJ",
        ],
      ),
      lines: {
        HK: "HK H10 D4 H4 / H6 HQ C6 H7 / S9 C8 H9 D8",
        D8: "D8 S9 D4 H4 / H6 H10 C6 H7 / HQ C8 H9 HK",
        H6: "H6 H10 D4 H4 / HQ C6 H7 HK / D8 S9 C8 H9",
      },
      why: {
        HK: "♥K로 3점을 먹지만 낮은 ♥6이 남아요. 민준은 ♥6보다 높은 ♥만 가지고 있어서, 다음에 ♥6을 내면 선이 남에게 넘어가요. ◆8은 마지막 턴에 버려요.",
        D8: "◆를 가진 사람은 더 낮은 ◆4를 가진 서연뿐이라 ◆8이 먹어요. ♥6으로 선을 넘겨도 ♥K가 마지막까지 남아서, 민준이 ♥Q로 시작한 턴에 3점을 먹어요.",
        H6: "이번 턴은 민준이 먹지만 ♥K가 손에 남아요. 민준이 ♥Q로 시작하면 ♥K로 먹고, 마지막 턴에는 나만 가진 ◆8로 시작해서 또 먹어요.",
      },
    },
    {
      concept: "last",
      answer: "D9",
      game: dealt(
        [
          "D3 C3 H10 S3 D5 C4 D9 H9 D4 DA S4 S7 HJ",
          "D7 S5 C6 DJ D10 S2 C8 HQ D6 S10 H6 D8 CQ",
          "C9 H5 HA H2 S6 SQ SA S9 CA DK CJ C7 C2",
          "HK DQ H8 H7 SJ C5 CK H3 SK C10 S8 D2 H4",
        ],
        [
          "C2 CK C3 CQ",
          "D2 D3 DJ DK",
          "S6 SK S7 S10",
          "S8 S3 S5 SA",
          "C7 C5 C4 C6",
          "C9 C10 DA C8",
          "SJ S4 S2 S9",
          "DQ D4 D10 SQ",
          "H3 H9 H6 H5",
          "HJ HQ H2 H8",
          "D6 HA HK",
        ],
      ),
      lines: {
        D5: "D5 / D7 CJ H4 D9 / H10 D8 CA H7",
        D9: "D9 / D5 D7 CJ H4 / D8 CA H7 H10",
      },
      why: {
        D5: "이번 턴의 2점은 민준이 먹지만 ◆9가 손에 남아요. 민준이 ◆7로 시작하면 ◆9로 먹고, 마지막 턴에는 ♥10으로 시작해서 또 먹어요. 피한 점수보다 뒤에 먹는 점수가 더 많아요.",
        D9: "◆9로 2점을 먹지만 낮은 ◆5가 남아요. 민준에게는 더 높은 ◆뿐이라 다음 턴에 ◆5로 선을 넘겨요. ♥10은 마지막 턴에 버려요.",
      },
    },
  ],
  queen: [
    {
      concept: "queen",
      answer: "SQ",
      game: dealt(
        [
          "C4 CA CJ H4 HK S6 S3 D10 H9 S9 SQ CK C7",
          "C6 S5 D5 DJ C3 H10 DQ C10 HJ D6 C5 DA H3",
          "H5 S2 D2 S10 D9 S7 CQ D7 HA H6 C2 C8 SA",
          "H7 S8 D4 HQ SK D8 H8 D3 DK S4 SJ H2 C9",
        ],
        [
          "C2 C9 C7 C6",
          "D3 D10 D6 D2",
          "S3 S5 S2 S4",
          "C3 CQ SK CJ",
          "S7 SJ S9 H3",
          "S8 S6 HJ SA",
          "HA HQ HK H10",
          "H5 H2 H4 C10",
          "H6 H7 H9 C5",
          "C4 DA C8 H8",
          "D7 D4",
        ],
      ),
      lines: {
        CA: "CA D5 / S10 D8 SQ DJ / CK DQ D9 DK",
        SQ: "SQ D5 / D9 D8 CK DJ / DQ S10 DK CA",
        CK: "CK D5 / S10 D8 SQ DJ / CA DQ D9 DK",
      },
      why: {
        CA: "♠Q가 손에 남아요. 서연이 ♠10으로 시작하면 ♠Q를 낼 수밖에 없고, 더 높은 ♠를 가진 사람이 없어서 내가 먹어요.",
        SQ: "나에게는 ◆가 없어서, 이번 턴은 서연이나 민준이 먹어요. 지금 ♠Q를 버리면 13점이 그 사람에게 가요. ♣는 나만 가진 무늬지만 선이 되지 않으니, ♣A와 ♣K는 뒤 두 턴에 버려요.",
        CK: "♣A와 ♣K 가운데 무엇을 버려도 같아요. ♠Q가 손에 남아서, 서연이 ♠10으로 시작하면 ♠Q로 먹어요.",
      },
    },
    {
      concept: "queen",
      answer: "DJ",
      game: dealt(
        [
          "C3 H3 C2 S3 SQ S4 S10 SK D7 DJ DA H6 C4",
          "S9 CJ H8 C5 C9 DK H5 S8 SJ D8 HA S2 D4",
          "D9 S6 CK SA C8 H10 D5 H4 H9 S7 H7 D10 HJ",
          "C7 C6 DQ S5 D3 C10 CA CQ D6 HQ H2 HK D2",
        ],
        [
          "C2 C5 CK CQ",
          "D5 D3 DA DK",
          "C3 CJ C8 C10",
          "S2 SA S5 SK",
          "S6 HK S4 S8",
          "HA HJ HQ H6",
          "D4 D10 D6 D7",
          "S7 H2 S3 SJ",
          "H5 H4 DQ H3",
          "S9 H10 D2 S10",
        ],
      ),
      lines: {
        SQ: "SQ H8 H7 C6 / DJ D8 D9 C7 / C4 C9 H9 CA",
        DJ: "DJ D8 D9 C6 / C4 C9 H7 C7 / H8 H9 CA SQ",
        C4: "C4 C9 D9 C6 / D8 H7 C7 DJ / SQ H8 H9 CA",
      },
      why: {
        SQ: "♠는 나만 가진 무늬라서 ♠Q로 시작하면 그대로 내가 먹어요. 민준과 서연이 버린 하트까지 한 턴에 15점이에요.",
        DJ: "민준과 서연은 ◆를 따라 내야 하고 지호에게는 점수 카드가 없어서, 내가 먹어도 이번 턴은 0점이에요. 다음에 ♣4로 선을 넘기고 마지막 턴에 ♠Q를 버려요.",
        C4: "선은 바로 넘어가지만 ◆J가 손에 남아요. 민준이 ◆8로 시작하면 ◆J로 먹고 다시 선이 돼요. 마지막 턴은 ♠Q로 시작해야 해서 내가 먹어요.",
      },
    },
    {
      concept: "queen",
      answer: "D8",
      game: dealt(
        [
          "D3 H3 D10 CA D5 SQ D8 S10 S6 S2 C10 SJ CK",
          "H9 CQ H7 H6 H5 D6 C3 C2 C4 HK D2 C6 HA",
          "D7 HQ H2 H4 C7 DA D9 S9 H10 DK C5 C9 SK",
          "S7 S4 S3 DJ HJ CJ SA S5 D4 H8 S8 DQ C8",
        ],
        [
          "C2 C9 C8 CA",
          "S2 HA S9 S3",
          "C5 CJ C10 C6",
          "S4 SJ HK SK",
          "D7 DQ D10 D6",
          "D4 D3 D2 DA",
          "C7 SA CK CQ",
          "D5 H9 D9 DJ",
          "HJ H3 H7 H10",
          "S5 S10 H6 HQ",
        ],
      ),
      lines: {
        SQ: "SQ H5 H2 S7 / S6 C3 H4 S8 / H8 D8 C4 DK",
        D8: "D8 C3 DK S7 / H2 H8 SQ H5 / S8 S6 C4 H4",
        S6: "S6 C3 DK S7 / S8 SQ C4 H2 / D8 H5 H4 H8",
      },
      why: {
        SQ: "지호의 ♠7과 ♠8은 모두 ♠Q보다 낮아서 내가 먹어요. 민준과 서연이 버린 하트까지 한 턴에 15점이에요.",
        D8: "서연은 하나 남은 ◆인 ◆K를 낼 수밖에 없어서 서연이 먹어요. 서연에게는 하트만 남았고 나에게는 하트가 없어서, 다음 턴에 ♠Q를 버려요. 지호가 ♠8로 시작해도 ♠6이 더 낮아서 먹지 않아요.",
        S6: "이번 턴은 지호가 ♠7로 먹지만, 지호가 ♠8로 시작하면 ♠Q를 낼 수밖에 없어서 내가 먹어요. 마지막 턴에는 나만 가진 ◆8로 시작해서 또 먹어요.",
      },
    },
  ],
  keep: [
    {
      concept: "queen",
      answer: "HK",
      game: dealt(
        [
          "H7 S2 DA D5 S4 HQ C4 CK C7 HK S7 SA SQ",
          "D9 DQ D3 H5 SK S6 D7 S5 SJ C10 D4 H2 S3",
          "C5 H10 D8 H3 S9 H9 C9 CJ DK D10 C8 H4 S8",
          "CQ DJ C3 H6 D6 C6 S10 HJ C2 CA HA D2 H8",
        ],
        [
          "C2 CK C10 CJ",
          "S2 SK S9 S10",
          "S3 S8 CA S7",
          "C5 C3 C4 H5",
          "D8 DJ D5 D9",
          "D2 DA DQ DK",
          "H7 H2 H4 HA",
          "CQ C7 SJ C9",
          "H6 HQ S6 H10",
          "S4 S5 H9 D6",
          "D3 D10 HJ",
        ],
      ),
      lines: {
        HK: "HK / H3 H8 SQ D4 / C6 SA D7 C8",
        SA: "SA / H3 H8 HK D4 / SQ D7 C8 C6",
        SQ: "SQ / H3 H8 HK D4 / SA D7 C8 C6",
      },
      why: {
        HK: "♠는 나만 가지고 있어서 남이 ♠로 시작할 일이 없어요. ♥K를 버리면 먹을 카드가 없어지니, ♠Q는 다음 턴에 버려도 돼요.",
        SA: "♥K와 ♠Q가 함께 남아요. 서연이 ♥3으로 시작하면 ♥K로 먹고 선이 돼요. 마지막 턴은 ♠Q로 시작해야 해서 그것까지 먹어요.",
        SQ: "13점은 서연에게 갔지만 ♥K가 손에 남아요. 서연이 ♥3으로 시작하면 ♥K로 3점을 먹어요.",
      },
    },
  ],
};
