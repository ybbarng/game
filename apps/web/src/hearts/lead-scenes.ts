/*
 * 하트 초급 4 「선을 잡을 때」의 판. 실제 게임처럼 처음부터 규칙대로 둔 판에서 골랐다(네 자리는 컴퓨터와 아무 카드나 내는 자리를
 * 섞었다). 받은 13장과 낸 카드만 적고 엔진이 다시 둔다(hearts-record.ts `replayGame`). 보기마다 그 카드부터 판 끝까지 서로 가장
 * 좋은 카드를 내는 수순(`lines`)을 적어 두고 풀이 표를 만든다. 정답이 하나뿐인지, 수순이 정말 서로 가장 좋은지는
 * 시험(lead-lessons.test.ts)이 끝까지 읽어 확인한다.
 */
import { dealt, type EndScene } from "./endgame-scenes";

/**
 * 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 답을 하나로 정하지 못한다(lead-ideas-suite.ts). 낮은지는 남에게 남은
 * 카드와 견준다(`low`), 무늬가 없는 사람은 점수 카드를 버린다(`void`), 하트로 시작한 턴에는 점수가 나온다(`hearts`), 낮은 ♠로
 * ♠Q를 끌어낸다(`hunt`), ♠Q를 쥔 사람이 다른 ♠를 내고 버틸 수 있다(`keep`), ♠A·♠K로 시작하면 ♠Q를 먹는다(`high`)
 */
export type LeadIdea = "low" | "void" | "hearts" | "hunt" | "keep" | "high";

export interface LeadProblem extends EndScene {
  concept: LeadIdea;
  /** 카드마다 그렇게 되는 까닭. 몇 점을 먹는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
}

export const LEAD_EXAMPLES = {
  low: {
    answer: "C8",
    game: dealt(
      [
        "C8 C6 CA H5 C2 D9 D8 S2 D4 H6 DJ S3 D3",
        "S7 C7 H9 D2 CQ C10 S8 S4 H4 S10 C4 H10 SK",
        "DQ D5 HQ H7 D7 HK H3 HJ S5 DA DK C9 S9",
        "D6 CJ H8 CK SQ S6 SA HA H2 D10 C5 SJ C3",
      ],
      [
        "C2 C4 C9 C5",
        "S5 S6 S3 S4",
        "C3 CA C7 DA",
        "D3 D2 DK D10",
        "S9 SJ S2 S7",
        "D6 D4 H9 DQ",
        "H7 H8 H6 H10",
        "CQ HJ CK C6",
        "H2 H5 H4 HQ",
        "D7 CJ DJ S8",
      ],
    ),
    lines: {
      C8: "C8 C10 H3 SQ / S10 D5 SA D8 / HA D9 SK HK",
      D9: "D9 C10 D5 SQ / C8 S10 H3 SA / D8 SK HK HA",
      D8: "D8 C10 D5 SQ / C8 S10 H3 SA / D9 SK HK HA",
    },
  },
  void: {
    answer: "C3",
    game: dealt(
      [
        "S7 S5 SK CJ C3 H8 DJ D3 D7 CA S9 DQ D10",
        "H6 C10 S6 C7 S3 HJ SQ S2 DA S10 S4 D2 D6",
        "HA SA D5 HK D9 H5 H4 H2 DK H10 SJ D8 H3",
        "H7 C5 C8 CK CQ D4 C6 C2 H9 S8 C4 HQ C9",
      ],
      [
        "C2 CJ C10 D8",
        "S5 S6 SJ S8",
        "D5 D4 DJ D6",
        "S7 S4 SA CK",
        "DK H7 DQ D2",
        "H3 H9 H8 H6",
        "C9 CA C7 H2",
        "D7 DA D9 C5",
        "S3 HA C6 S9",
        "D10 S10 H10 C8",
      ],
    ),
    lines: {
      SK: "SK SQ H4 HQ / C3 S2 H5 C4 / CQ D3 HJ HK",
      C3: "C3 S2 H4 C4 / CQ D3 HJ H5 / HQ SK SQ HK",
      D3: "D3 SQ H4 HQ / C3 S2 H5 C4 / CQ SK HJ HK",
    },
  },
  hearts: {
    answer: "C4",
    game: dealt(
      [
        "C4 CA S10 SJ H4 HQ H6 S7 DA HA CJ SK HK",
        "H3 S6 H9 H8 H2 H10 S3 S4 D10 CQ H5 DQ CK",
        "SA S9 HJ C8 C10 DK DJ D2 D8 C3 S2 D7 C5",
        "S5 C7 H7 D9 C9 D4 D6 D5 C2 S8 C6 D3 SQ",
      ],
      [
        "C2 CA CK C3",
        "S7 S3 SA S5",
        "DJ D3 DA DQ",
        "CJ CQ C8 C9",
        "D10 D8 D4 S10",
        "S4 S2 SQ SJ",
        "D5 HK H5 D2",
        "D6 HA H9 D7",
        "HJ H7 H6 H10",
        "S9 S8 SK S6",
      ],
    ),
    lines: {
      C4: "C4 H2 C5 C6 / C7 H4 H3 C10 / DK D9 HQ H8",
      H4: "H4 H8 C5 C6 / H2 C10 C7 HQ / C4 H3 DK D9",
      HQ: "HQ H2 C5 C6 / C4 H3 C10 C7 / DK D9 H4 H8",
    },
  },
  hunt: {
    answer: "S3",
    game: dealt(
      [
        "DA C6 D8 DJ C4 H9 H3 S3 SJ H10 DQ S2 S7",
        "HJ H7 D4 SQ H4 C2 S8 S4 D7 HQ HK CJ S5",
        "SA D3 HA C3 C7 D2 C5 CK D5 H2 D6 DK D9",
        "C10 H5 SK C8 S10 S6 C9 CA H8 H6 S9 D10 CQ",
      ],
      [
        "C2 C5 C8 C4",
        "CQ C6 CJ C7",
        "SK S7 S4 SA",
        "D6 D10 DA D4",
        "SJ S8 H2 S10",
        "S2 S5 HA S6",
        "H5 H3 H4 CK",
        "H8 H10 HJ C3",
        "HQ DK H6 H9",
        "D7 D5 CA DQ",
      ],
    ),
    lines: {
      D8: "D8 SQ D2 S9 / S3 H7 D3 C9 / DJ HK D9 C10",
      DJ: "DJ SQ D2 S9 / S3 H7 D9 C9 / D8 HK D3 C10",
      S3: "S3 SQ D2 S9 / H7 D3 C9 D8 / HK D9 C10 DJ",
    },
  },
  keep: {
    answer: "CQ",
    game: dealt(
      [
        "S9 D2 CQ H9 D5 HQ S4 S6 HK C10 C6 S2 DK",
        "D3 DA C5 H4 S8 HA S7 H10 DQ SK H5 D8 D10",
        "C4 S3 D7 D4 SA D6 CJ C7 H2 CK S10 SQ C8",
        "H6 HJ H3 C2 SJ D9 CA DJ H8 S5 C9 H7 C3",
      ],
      [
        "C2 C10 C5 C4",
        "S2 S7 S10 SJ",
        "DJ D5 DQ D7",
        "D10 D6 D9 DK",
        "S4 S8 S3 S5",
        "D8 D4 H3 D2",
        "D3 C8 HJ C6",
        "H10 H2 H6 H9",
        "DA CK CA S9",
        "H5 CJ H8 HK",
      ],
    ),
    lines: {
      CQ: "CQ HA C7 C3 / S6 SK SQ C9 / H4 SA H7 HQ",
      HQ: "HQ H4 SQ H7 / S6 SK SA C3 / C7 C9 CQ HA",
      S6: "S6 SK SA C3 / C7 C9 CQ HA / HQ H4 SQ H7",
    },
  },
  high: {
    answer: "D4",
    game: dealt(
      [
        "H7 S7 C4 SA C8 D2 D4 CJ H2 DA S9 SK C7",
        "H5 S2 CQ C10 H8 D10 SQ C2 H6 S6 DQ SJ CA",
        "S3 HJ S10 D9 HK S5 HQ S4 H9 HA DK D5 D3",
        "D6 C6 D7 H3 C9 D8 H4 S8 H10 DJ C3 CK C5",
      ],
      [
        "C2 DK C6 C4",
        "C3 C8 CQ HA",
        "CA D5 CK C7",
        "H6 H9 H10 H2",
        "H3 H7 H5 HJ",
        "S10 S8 S9 S6",
        "HQ H4 S7 H8",
        "D9 DJ D2 DQ",
        "C10 HK C5 CJ",
        "DA D10 D3 D7",
      ],
    ),
    lines: {
      SA: "SA SQ S3 D6 / D4 S2 S4 D8 / C9 SK SJ S5",
      D4: "D4 S2 S3 D6 / D8 SK SJ S4 / C9 SA SQ S5",
      SK: "SK SQ S3 D6 / D4 S2 S4 D8 / C9 SA SJ S5",
    },
  },
} satisfies Record<string, EndScene>;

/** 묶음마다 그것을 가르치는 설명 바로 뒤에 둔다 */
export const LEAD_PROBLEMS: Record<
  "low" | "void" | "hearts" | "hunt" | "high",
  LeadProblem[]
> = {
  low: [
    {
      concept: "low",
      answer: "D3",
      game: dealt(
        [
          "H5 S2 C5 D3 H6 D7 CJ SA D5 S8 D9 DA SK",
          "C6 HQ D8 C3 H8 HK CA DQ H9 CQ HJ D4 S5",
          "S10 C9 CK S4 H10 S3 D2 HA DK H7 DJ D6 H4",
          "H3 C8 C10 H2 C2 C7 SJ S9 C4 S6 SQ S7 D10",
        ],
        [
          "C2 CJ C6 C9",
          "DA DQ DK D10",
          "C5 CQ CK C10",
          "S3 S6 S2 S5",
          "SJ S8 H8 S4",
          "H3 H6 HQ H4",
          "CA DJ C7 SA",
          "HJ HA H2 H5",
          "H10 S9 D5 H9",
          "D6 C4 D9 D8",
        ],
      ),
      lines: {
        D3: "D3 D4 D2 S7 / C3 H7 C8 SK / SQ D7 HK S10",
        D7: "D7 D4 D2 S7 / D3 C3 H7 C8 / SK HK S10 SQ",
        SK: "SK D4 S10 S7 / D3 C3 D2 C8 / D7 HK H7 SQ",
      },
      why: {
        D3: "다른 사람에게 남은 ◆는 민준의 ◆4와 서연의 ◆2예요. 서연은 피하지만, 민준은 ◆3보다 높은 ◆4밖에 없어서 그 턴을 먹어요. 뒤 두 턴에는 ♠K와 ◆7을 버려요.",
        D7: "◆7은 남은 ◆ 가운데 가장 높아서 내가 먹고 다시 선이 돼요. 이제 ◆는 나만 가지고 있어서 ◆3으로도 먹고, 마지막 턴에는 ♠K로 ♠Q까지 먹어요.",
        SK: "♠K는 남은 ♠ 가운데 가장 높아서 내가 먹고 다시 선이 돼요. 민준이 그 턴에 ◆4를 버려서 ◆3으로도 먹고, 마지막 턴에는 ◆7로 시작해 ♠Q까지 먹어요.",
      },
    },
    {
      concept: "low",
      answer: "C8",
      game: dealt(
        [
          "D5 CA SK C4 DJ HJ H5 D8 D3 C8 DA D7 CK",
          "C10 D9 D6 D2 S2 H7 C2 H3 H10 H6 S10 DQ S8",
          "D10 SA HA H2 DK HQ S7 C7 D4 C3 CQ C5 H8",
          "S9 C6 SQ S6 C9 SJ HK S3 H9 H4 CJ S4 S5",
        ],
        [
          "C2 CQ CJ C4",
          "S7 S6 SK S2",
          "D3 D2 D4 H4",
          "C7 C6 CA C10",
          "DJ DQ DK S4",
          "D10 S5 D7 D9",
          "H8 HK H5 H3",
          "H9 HJ H10 HA",
          "H2 S9 DA H7",
          "D6 C5 SJ D8",
        ],
      ),
      lines: {
        D5: "D5 H6 C3 C9 / C8 S8 HQ S3 / CK S10 SA SQ",
        C8: "C8 H6 C3 C9 / S3 D5 S8 SA / HQ SQ CK S10",
        CK: "CK H6 C3 C9 / D5 S8 HQ S3 / C8 S10 SA SQ",
      },
      why: {
        D5: "◆는 나만 가지고 있어서 ◆5로도 내가 먹어요. 그 턴에 ♣3과 ♣9가 버려져서, ♣8과 ♣K로 시작한 턴도 내가 먹어요.",
        C8: "다른 사람에게 남은 ♣는 서연의 ♣3과 지호의 ♣9예요. 지호는 ♣8보다 높은 ♣9밖에 없어서 그 턴을 먹어요. 뒤 두 턴에는 ◆5와 ♣K를 버려요.",
        CK: "♣K는 남은 ♣ 가운데 가장 높아서 내가 먹어요. 그 뒤에는 ◆도 ♣도 나만 가지고 있어서 끝까지 내가 먹어요.",
      },
    },
    {
      concept: "low",
      answer: "S8",
      game: dealt(
        [
          "H10 HQ C2 H8 DJ S8 S3 C6 CJ HK D7 S5 SK",
          "C3 H2 C7 H3 S7 S2 S6 DA C5 S9 D8 H7 D5",
          "H6 SQ CK HJ H9 C8 H5 C4 DK C9 H4 D3 S4",
          "D10 D4 SJ D6 SA C10 D9 CQ DQ CA S10 HA D2",
        ],
        [
          "C2 C7 C9 CQ",
          "D9 DJ D5 DK",
          "SQ SJ S3 S6",
          "D3 D6 D7 DA",
          "D8 CK DQ H10",
          "S10 S5 S2 S4",
          "D2 SK H3 H9",
          "HA H8 H2 HJ",
          "CA C6 C3 C8",
          "C10 CJ C5 C4",
        ],
      ),
      lines: {
        HQ: "HQ H7 H4 SA / S8 S7 H5 D4 / HK S9 H6 D10",
        S8: "S8 S7 H4 SA / D4 HQ H7 H5 / D10 HK S9 H6",
        HK: "HK H7 H4 SA / S8 S7 H5 D4 / HQ S9 H6 D10",
      },
      why: {
        HQ: "♥Q는 다른 사람의 ♥보다 높아서 내가 먹어요. 지호가 그 턴에 ♠A를 버리고 민준은 ♠7로 피해서, ♠8로 시작한 턴도 먹어요. 마지막 턴도 ♥K로 먹어요.",
        S8: "민준은 ♠7로 피하지만, 지호는 ♠8보다 높은 ♠A밖에 없어서 그 턴을 먹어요. 뒤 두 턴은 지호가 ◆로 시작해서 ♥Q와 ♥K를 버려요.",
        HK: "♥K는 다른 사람의 ♥보다 높아서 내가 먹어요. 지호가 그 턴에 ♠A를 버리고 민준은 ♠7로 피해서, ♠8로 시작한 턴도 먹어요. 마지막 턴도 ♥Q로 먹어요.",
      },
    },
    {
      concept: "low",
      answer: "H6",
      game: dealt(
        [
          "C5 S3 C2 C10 D5 CK H8 S9 H6 C6 H2 H7 C3",
          "S10 S7 DA C4 D6 D4 DK HJ D8 S8 D7 C8 HA",
          "HK S2 SK DQ DJ SQ S5 CQ H9 CJ H4 C7 H3",
          "S6 H10 D10 H5 D9 S4 SA C9 D3 D2 CA HQ SJ",
        ],
        [
          "C2 C4 C7 CA",
          "C9 C5 C8 CQ",
          "DQ D3 D5 DK",
          "D8 DJ D9 S3",
          "S2 SJ S9 S10",
          "S4 H7 S8 S5",
          "HA H9 H5 H8",
          "D6 H4 D2 C10",
          "HJ HK HQ H2",
          "CJ S6 CK D4",
        ],
      ),
      lines: {
        H6: "H6 S7 H3 H10 / D10 C3 D7 SQ / SA C6 DA SK",
        C6: "C6 S7 H3 H10 / C3 D7 SQ D10 / H6 DA SK SA",
        C3: "C3 S7 H3 H10 / H6 D7 SQ D10 / C6 DA SK SA",
      },
      why: {
        H6: "다른 사람에게 남은 ♥는 서연의 ♥3과 지호의 ♥10이에요. 지호는 ♥6보다 높은 ♥10밖에 없어서 그 턴을 먹어요. 뒤 두 턴에는 ♣3과 ♣6을 버려요.",
        C6: "♣는 나만 가지고 있어서 내가 먹고 다시 선이 돼요. ♣3으로 시작한 턴에는 ♠Q까지 먹고, 마지막 턴도 ♥6으로 먹어요.",
        C3: "♣는 나만 가지고 있어서 ♣3으로도 내가 먹어요. 그 턴에 ♥3과 ♥10이 버려져서 ♥6으로 시작한 턴에 ♠Q까지 먹고, 마지막 턴도 ♣6으로 먹어요.",
      },
    },
  ],
  void: [
    {
      concept: "void",
      answer: "D4",
      game: dealt(
        [
          "CA S6 DJ D4 HA C3 D6 C9 HQ H4 H5 S2 H3",
          "D10 D7 H8 S10 D5 H10 C7 C4 D9 SJ S9 D3 CK",
          "SK C6 DQ S7 D2 S4 H6 HJ C5 S3 SQ HK D8",
          "DK C2 H2 SA C8 CJ H9 S5 C10 S8 CQ H7 DA",
        ],
        [
          "C2 C9 C4 C6",
          "S2 SJ S7 SA",
          "S5 S6 S10 S4",
          "D3 D2 DA D6",
          "S8 HA S9 S3",
          "D5 D8 DK DJ",
          "H2 H3 H8 H6",
          "C7 C5 CQ C3",
          "H7 H5 H10 HK",
          "HJ H9 HQ D10",
        ],
      ),
      lines: {
        CA: "CA CK SQ C8 / D4 D7 DQ C10 / SK CJ H4 D9",
        D4: "D4 D7 DQ C8 / SQ C10 H4 D9 / SK CJ CA CK",
        H4: "H4 D7 DQ C8 / D4 D9 SK C10 / CK SQ CJ CA",
      },
      why: {
        CA: "♣A는 가장 높은 ♣라 내가 먹어요. ♣가 없는 서연이 그 턴에 ♠Q를 버려요.",
        D4: "◆가 있는 민준과 서연은 ◆4보다 높은 카드밖에 없어서 내가 먹지 않아요. ◆가 없는 지호가 무엇을 버려도 남에게 가요. 뒤 두 턴에는 ♥4와 ♣A를 버려요.",
        H4: "♥는 나만 가지고 있어서 ♥4로도 내가 먹어요. 다음 턴은 ◆4로 시작해 민준이 먹지만, 민준이 마지막 턴을 ♣K로 시작하면 ♣A로 ♠Q까지 먹어요.",
      },
    },
    {
      concept: "void",
      answer: "H3",
      game: dealt(
        [
          "H3 DJ D10 SA H10 D3 S4 HA D8 CQ H8 DQ S7",
          "HK C5 C3 HQ H6 C4 DA SK D2 C9 C8 CA H2",
          "D4 H5 C10 HJ SJ S2 S10 D7 S3 S9 CJ C2 SQ",
          "D6 S5 S8 C6 D9 S6 CK H4 H9 H7 D5 DK C7",
        ],
        [
          "C2 C6 CQ CA",
          "D2 D4 D9 DQ",
          "DJ DA D7 D6",
          "C4 C10 C7 S7",
          "S9 S6 S4 SK",
          "C3 CJ CK D3",
          "S8 SA C5 S10",
          "D10 H6 H5 DK",
          "H4 H10 HK HJ",
          "H2 S3 H7 H8",
        ],
      ),
      lines: {
        H3: "H3 HQ S2 H9 / C8 SJ S5 D8 / C9 SQ D5 HA",
        HA: "HA HQ S2 H9 / H3 C8 SJ S5 / D8 C9 SQ D5",
        D8: "D8 HQ SQ D5 / H3 C8 S2 H9 / S5 HA C9 SJ",
      },
      why: {
        H3: "민준의 ♥Q와 지호의 ♥9가 모두 ♥3보다 높아서 내가 먹지 않아요. ♥가 없는 서연이 무엇을 버려도 남에게 가요. 뒤 두 턴은 민준이 ♣로 시작해서 ◆8과 ♥A를 버려요.",
        HA: "♥A로 먹고 나면 ♥는 나만 가지고 있어서 ♥3으로도 먹어요. 마지막 턴은 ◆8로 시작하는데, ◆가 없는 서연이 ♠Q를 버려요.",
        D8: "◆가 있는 다른 사람은 ◆5를 든 지호뿐이라 내가 먹어요. ◆가 없는 민준은 ♥Q를, 서연은 ♠Q를 버려요.",
      },
    },
    {
      concept: "void",
      answer: "C6",
      game: dealt(
        [
          "DJ H7 D10 C8 D5 D4 HQ H5 C4 D9 C6 HA H9",
          "S7 CK D6 D8 H8 C3 HK D7 H3 SK C7 S4 DQ",
          "C5 S3 C10 S2 SJ S5 CA S9 H6 S6 C2 H10 DK",
          "H4 C9 CQ CJ S10 D3 DA S8 HJ SA H2 SQ D2",
        ],
        [
          "C2 CQ C8 C7",
          "D2 D9 DQ DK",
          "S5 S10 D4 S4",
          "CJ C4 C3 C5",
          "S8 H7 SK S2",
          "HK H6 H2 H5",
          "D8 C10 DA DJ",
          "H4 HA H3 H10",
          "D5 D7 SJ D3",
          "H8 S3 HJ HQ",
        ],
      ),
      lines: {
        D10: "D10 D6 S6 SQ / C6 CK CA C9 / S9 SA H9 S7",
        C6: "C6 CK CA C9 / S6 SQ H9 S7 / SA D10 D6 S9",
        H9: "H9 D6 S6 SQ / C6 CK CA C9 / S9 SA D10 S7",
      },
      why: {
        D10: "민준의 ◆6이 더 낮아서 내가 먹어요. ◆가 없는 지호가 그 턴에 ♠Q를 버려요.",
        C6: "세 사람에게 ♣가 한 장씩 남았고 모두 ♣6보다 높아요. 모두 ♣를 내야 해서 점수 카드도 나오지 않고, 서연이 ♣A로 먹어요. 뒤 두 턴에는 ♥9와 ◆10을 버려요.",
        H9: "♥는 나만 가지고 있어서 내가 먹고, 지호가 ♠Q를 버려요.",
      },
    },
    {
      concept: "void",
      answer: "H4",
      game: dealt(
        [
          "C10 CQ H4 H3 HK S8 DK DJ SK D2 D8 CJ C3",
          "S2 C7 S3 DQ D7 H2 D4 D6 C6 HA H6 D3 S9",
          "CK HQ D5 C2 SJ S4 H9 C5 SQ CA S6 H10 S5",
          "D10 H8 C8 S7 H7 C9 C4 S10 HJ H5 DA SA D9",
        ],
        [
          "C2 C9 CJ C6",
          "S8 S2 S4 SA",
          "S7 SK S3 S6",
          "CQ C7 C5 C8",
          "DK D4 D5 DA",
          "D10 DJ D3 CK",
          "D2 D6 H9 D9",
          "H7 H3 H2 HQ",
          "CA C4 C10 HA",
          "H10 H5 HK H6",
        ],
      ),
      lines: {
        H4: "H4 D7 S5 H8 / S10 C3 S9 SJ / SQ HJ D8 DQ",
        D8: "D8 D7 SQ H8 / H4 S9 S5 HJ / S10 C3 DQ SJ",
        C3: "C3 D7 SQ H8 / H4 S9 S5 HJ / S10 D8 DQ SJ",
      },
      why: {
        H4: "♥가 있는 다른 사람은 지호뿐이고, 지호의 ♥8과 ♥J는 모두 ♥4보다 높아서 지호가 먹어요. ♥가 없는 민준과 서연이 무엇을 버려도 지호에게 가요. 뒤 두 턴에는 ♣3과 ◆8을 버려요.",
        D8: "민준의 ◆7이 더 낮아서 내가 먹어요. ◆가 없는 서연은 ♠Q를, 지호는 ♥8을 버려요.",
        C3: "♣는 나만 가지고 있어서 ♣3으로도 내가 먹어요. 서연은 ♠Q를, 지호는 ♥8을 버려요.",
      },
    },
  ],
  hearts: [
    {
      concept: "hearts",
      answer: "D3",
      game: dealt(
        [
          "H9 C8 S10 D2 S3 DA HA D9 D3 C9 H3 HJ DQ",
          "S4 SK CK D6 S2 H10 S9 H4 D7 CQ S5 S8 HK",
          "H6 C6 C5 S7 H8 SJ H2 D5 H5 C2 DK C10 CJ",
          "D10 SA DJ C7 SQ CA D4 H7 C4 HQ S6 C3 D8",
        ],
        [
          "C2 C4 C8 CQ",
          "S9 SJ S6 S3",
          "C5 C7 C9 CK",
          "D6 DK D8 D9",
          "C6 CA HJ S8",
          "DJ D2 D7 D5",
          "HQ HA HK H2",
          "H3 H10 H5 H7",
          "S5 S7 SQ S10",
          "D4 DQ S4 H6",
        ],
      ),
      lines: {
        H9: "H9 H4 H8 C3 / D3 S2 C10 D10 / SA DA SK CJ",
        DA: "DA S2 H8 D10 / D3 H4 C10 C3 / H9 SK CJ SA",
        D3: "D3 S2 H8 D10 / C3 H9 H4 C10 / CJ SA DA SK",
      },
      why: {
        H9: "♥9는 남은 ♥ 가운데 가장 높아서 내가 먹어요. 내 ♥9에 민준의 ♥4와 서연의 ♥8까지 3점이에요.",
        DA: "◆A는 가장 높은 ◆라 내가 먹고, 서연이 ♥8을 버려요. 그다음에는 ◆3으로 민준의 ♥4를 먹고, 마지막 턴도 ♥9로 먹어요.",
        D3: "지호는 ◆3보다 높은 ◆10밖에 없어서 그 턴을 먹어요. 서연이 버린 ♥8도 지호에게 가요. 뒤 두 턴에는 ♥9와 ◆A를 버려요.",
      },
    },
    {
      concept: "hearts",
      answer: "C6",
      game: dealt(
        [
          "C4 S3 C6 H7 D10 CQ CJ C5 S5 H5 HA S8 HQ",
          "DA C8 H6 DK D2 CK D9 D8 D4 S6 H3 S9 SA",
          "DJ H8 H9 H2 S2 C3 SK C2 H4 HK D3 S10 SQ",
          "C9 D6 CA DQ D7 S4 HJ C10 H10 C7 D5 S7 SJ",
        ],
        [
          "C2 CA CQ CK",
          "SJ S3 SA SK",
          "D2 DJ D6 D10",
          "S10 S4 S5 S6",
          "S2 S7 S8 S9",
          "DK D3 D5 C4",
          "DA H9 D7 C5",
          "H3 HK H10 H7",
          "C3 C9 CJ C8",
          "HA H6 H2 HJ",
        ],
      ),
      lines: {
        C6: "C6 D4 H4 C7 / C10 H5 D8 H8 / DQ HQ D9 SQ",
        H5: "H5 D4 H8 C7 / H4 C10 HQ D8 / C6 D9 SQ DQ",
        HQ: "HQ D4 H4 C7 / H5 D8 H8 C10 / SQ DQ C6 D9",
      },
      why: {
        C6: "♣가 있는 다른 사람은 지호뿐이고, 지호의 ♣7과 ♣10이 모두 ♣6보다 높아서 지호가 먹어요. 서연이 버린 ♥도 지호에게 가요. 뒤 두 턴에는 ♥5와 ♥Q를 버려요.",
        H5: "서연이 ♥8로 먹고 다음 턴을 ♥4로 시작해서, ♥Q로 내가 먹어요. 그사이 지호가 ♣를 모두 버려서, 마지막 턴에는 ♣6으로 ♠Q까지 먹어요.",
        HQ: "♥Q는 다른 사람의 ♥보다 높아서 내가 먹어요. 내 ♥Q에 서연의 ♥4까지 2점이에요.",
      },
    },
    {
      concept: "hearts",
      answer: "H6",
      game: dealt(
        [
          "S9 H9 HQ C8 C3 H6 H2 C6 DA S8 DK D8 S2",
          "CK CQ SJ SA D5 S7 DJ C4 S3 D3 D9 H10 H8",
          "H7 H5 HJ SQ S6 CA C5 C2 HK S10 C9 H4 D7",
          "DQ HA C7 D4 C10 D2 D10 S4 SK H3 CJ S5 D6",
        ],
        [
          "C2 CJ C3 CQ",
          "D3 D7 D10 D8",
          "S5 S2 S7 S10",
          "C9 C7 C6 C4",
          "CA C10 C8 CK",
          "S6 S4 S9 SJ",
          "S3 SQ SK S8",
          "DQ DA DJ HK",
          "H2 H10 H4 HA",
          "D6 DK D5 C5",
        ],
      ),
      lines: {
        H9: "H9 H8 H7 H3 / H6 D9 H5 D2 / HQ SA HJ D4",
        HQ: "HQ H8 HJ H3 / H6 D9 H5 D2 / H9 SA H7 D4",
        H6: "H6 H8 HJ H3 / H5 D2 H9 D9 / HQ SA H7 D4",
      },
      why: {
        H9: "민준과 지호의 ♥가 더 낮고 서연도 ♥7로 피해서 4점을 모두 먹어요. 뒤 두 턴도 ♥6과 ♥Q로 2점씩 먹어요.",
        HQ: "♥Q는 남은 ♥ 가운데 가장 높아서 4점을 모두 먹어요. 뒤 두 턴도 ♥6과 ♥9로 2점씩 먹어요.",
        H6: "♥만 남아서 ♥로 시작할 수밖에 없어요. 민준은 ♥6보다 높은 ♥8밖에 없어서, 네 사람이 ♥를 내는 이번 턴의 4점은 남에게 가요. 뒤 두 턴에는 ♥9와 ♥Q로 2점씩 먹어요.",
      },
    },
    {
      concept: "hearts",
      answer: "D5",
      game: dealt(
        [
          "D2 C4 S4 C10 C9 D5 SK HA HJ HK S8 D6 C3",
          "C6 SQ C2 H2 D9 HQ H10 H9 H3 S5 SJ DJ CK",
          "H4 D3 CA H5 C5 CQ SA H8 S10 D7 H6 DK H7",
          "C7 S7 D8 S6 S9 S2 C8 D4 DA DQ S3 D10 CJ",
        ],
        [
          "C2 CA CJ C10",
          "S10 S6 S4 SJ",
          "C6 CQ C7 C9",
          "D3 DA D6 DJ",
          "S3 SK S5 SA",
          "DK D8 D2 D9",
          "C5 C8 C4 CK",
          "SQ H4 S7 S8",
          "H2 H5 DQ HA",
          "HJ H3 H8 D4",
        ],
      ),
      lines: {
        D5: "D5 H9 D7 D10 / S2 C3 H10 H6 / S9 HK HQ H7",
        HK: "HK H9 H6 S2 / D5 H10 D7 D10 / S9 C3 HQ H7",
        C3: "C3 H9 D7 D10 / D5 H10 H6 S2 / HK HQ H7 S9",
      },
      why: {
        D5: "서연의 ◆7과 지호의 ◆10이 모두 ◆5보다 높아서 내가 먹지 않아요. 민준이 버린 ♥도 지호에게 가요. 뒤 두 턴에는 ♣3과 ♥K를 버려요.",
        HK: "♥K는 남은 ♥ 가운데 가장 높아서 내가 먹어요. 민준과 서연도 ♥를 내서 3점이에요.",
        C3: "♣는 나만 가지고 있어서 ♣3으로도 먹어요. 그 턴에 ◆7과 ◆10이 버려져서 ◆5로도 먹고, 마지막 턴도 ♥K로 먹어요.",
      },
    },
  ],
  hunt: [
    {
      concept: "hunt",
      answer: "S4",
      game: dealt(
        [
          "D4 SA C9 C5 CQ S4 S10 D6 H9 DK H10 C2 DQ",
          "DJ C4 HQ C3 HJ D8 H5 CA H6 S9 S6 C8 SK",
          "D9 SQ H3 H8 S5 S8 D10 HK H4 CK S3 HA S2",
          "H2 C7 D3 DA C10 S7 D7 H7 D2 C6 SJ CJ D5",
        ],
        [
          "C2 CA CK CJ",
          "C4 HK C6 C5",
          "S7 SA S9 S8",
          "H10 HJ HA H7",
          "S2 SJ S10 S6",
          "D2 DQ DJ D9",
          "D6 D8 D10 D7",
          "H4 H2 H9 H6",
          "CQ C3 S3 C10",
          "D4 SK S5 D3",
        ],
      ),
      lines: {
        C9: "C9 C8 SQ C7 / S4 H5 H3 DA / DK HQ H8 D5",
        S4: "S4 H5 SQ D5 / H3 C7 C9 HQ / C8 H8 DA DK",
        DK: "DK H5 SQ D5 / S4 C8 H3 C7 / C9 HQ H8 DA",
      },
      why: {
        C9: "♣9는 남은 ♣ 가운데 가장 높아서 내가 먹고, ♣가 없는 서연이 ♠Q를 버려요. 그 뒤에는 ♠를 가진 사람이 없어서 ♠4로도 먹고, 마지막 턴도 ◆K로 먹어요.",
        S4: "서연에게 남은 ♠는 ♠Q뿐이라 ♠Q를 낼 수밖에 없어요. ♠Q가 ♠4보다 높으니 13점은 서연이 먹어요. 뒤 두 턴에는 ♣9와 ◆K를 버려요.",
        DK: "지호가 ◆A 대신 ◆5를 내서 내가 먹어요. ◆가 없는 민준은 ♥5를, 서연은 ♠Q를 버려요. 뒤 두 턴도 ♠4와 ♣9로 먹어요.",
      },
    },
    {
      concept: "keep",
      answer: "D9",
      game: dealt(
        [
          "S4 C8 H4 H3 D9 H5 H10 D10 CK S5 D8 C3 S8",
          "S6 C4 H9 D3 C6 C10 DA S7 SQ S3 SA SJ D6",
          "H2 C5 H8 H7 C2 S9 DK HK S2 SK D5 HA CA",
          "S10 DQ D7 DJ D2 HJ D4 CJ HQ C7 H6 CQ C9",
        ],
        [
          "C2 C9 C8 C10",
          "C6 C5 C7 CK",
          "C3 C4 CA CQ",
          "S9 S10 S4 S6",
          "D2 D8 DA D5",
          "SJ S2 HJ S5",
          "D3 DK D7 D10",
          "HK HQ H4 H9",
          "H8 H6 H5 S3",
          "H2 DQ H3 S7",
        ],
      ),
      lines: {
        D9: "D9 D6 HA D4 / S8 SQ SK DJ / H7 CJ H10 SA",
        H10: "H10 SQ H7 DJ / S8 SA SK D4 / D6 HA CJ D9",
        S8: "S8 SA SK DJ / D6 HA D4 D9 / H10 SQ H7 CJ",
      },
      why: {
        D9: "내가 먹어도 민준은 ◆6을 내야 해서 ♠Q를 버리지 못하고, 서연이 버린 ♥A 1점만 먹어요. 다음 턴에 ♠8로 시작하면 남은 ♠가 모두 더 높아서 내가 먹지 않아요. 마지막 턴에 ♥10으로 2점을 더 먹어요.",
        H10: "서연이 ♥7로 피해서 내가 먹고, ♥가 없는 민준이 ♠Q를 버려요. 마지막 턴에도 ◆9로 서연의 ♥A를 먹어요.",
        S8: "민준이 ♠Q 대신 ♠A를 내고 버텨요. 다음 턴은 민준이 ◆6으로 시작해서 ◆9로 내가 먹고, 마지막 턴에 ♥10으로 시작하면 민준이 ♠Q를 버려요.",
      },
    },
    {
      concept: "hunt",
      answer: "S6",
      game: dealt(
        [
          "H7 S6 H8 S9 D8 D3 D4 D6 C9 CA SA CQ H5",
          "DA C3 CJ DK SJ C8 C7 D10 HK S8 H6 SQ C4",
          "S4 D5 S7 H3 DQ CK D9 S3 HA D2 S5 D7 C10",
          "H9 DJ H4 H2 S2 S10 C2 HJ C6 H10 C5 SK HQ",
        ],
        [
          "C2 CQ C3 C10",
          "D3 D10 D2 DJ",
          "S10 SA S8 S7",
          "D4 DK DQ H10",
          "C4 CK C5 C9",
          "S3 S2 S9 SJ",
          "HK H3 HJ H5",
          "DA D7 SK D8",
          "C7 HA C6 CA",
          "H7 H6 D9 H2",
        ],
      ),
      lines: {
        S6: "S6 SQ S4 H4 / C8 D5 H9 D6 / CJ S5 HQ H8",
        H8: "H8 SQ S4 H4 / S6 C8 S5 H9 / D6 CJ D5 HQ",
        D6: "D6 SQ D5 H9 / S6 C8 S4 HQ / H8 CJ S5 H4",
      },
      why: {
        S6: "서연은 더 낮은 ♠로 피하지만, 민준에게 남은 ♠는 ♠Q뿐이에요. 민준이 ♠Q를 내고 그 13점을 먹어요. 뒤 두 턴에는 ◆6과 ♥8을 버려요.",
        H8: "지호가 ♥4로 피해서 내가 먹고, ♥가 없는 민준이 ♠Q를 버려요. 뒤 두 턴도 ♠6과 ◆6으로 먹어요.",
        D6: "서연의 ◆5가 더 낮아서 내가 먹어요. ◆가 없는 민준은 ♠Q를, 지호는 ♥9를 버려요. 뒤 두 턴도 ♠6과 ♥8로 먹어요.",
      },
    },
    {
      concept: "keep",
      answer: "H6",
      game: dealt(
        [
          "S6 D6 S4 S9 D5 C10 H6 C2 C6 D9 D2 CK CJ",
          "C5 S10 H8 HQ H10 D7 S8 D8 SA S3 H2 D4 H9",
          "DK CQ S5 C3 D10 D3 C9 DA C7 SJ CA H3 DQ",
          "C4 HA C8 S7 HJ SQ H4 SK HK DJ H7 H5 S2",
        ],
        [
          "C2 C5 CA C8",
          "SJ S2 S6 S10",
          "CQ C4 CJ D8",
          "D3 DJ D5 D4",
          "S7 S9 S8 S5",
          "C6 H9 C9 H7",
          "D10 HJ D2 D7",
          "DA HK D9 HQ",
          "DK HA D6 H10",
          "C3 H4 CK H8",
        ],
      ),
      lines: {
        S4: "S4 S3 C7 SK / H5 H6 H2 H3 / C10 SA DQ SQ",
        C10: "C10 H2 C7 SQ / S4 S3 DQ SK / H5 H6 SA H3",
        H6: "H6 H2 H3 H5 / S4 S3 C7 SQ / SK C10 SA DQ",
      },
      why: {
        S4: "지호가 ♠Q 대신 ♠K를 내고 버텨요. 다음 턴은 지호가 ♥5로 시작해서 ♥6으로 4점을 먹고, 마지막 턴에 ♣10으로 시작하면 지호가 ♠Q를 버려요.",
        C10: "서연의 ♣7이 더 낮아서 내가 먹어요. ♣가 없는 민준은 ♥2를, 지호는 ♠Q를 버려요. 마지막 턴에도 ♥6으로 3점을 먹어요.",
        H6: "세 사람이 모두 더 낮은 ♥를 내서 4점을 먹지만, 지호도 ♥5를 내야 해서 ♠Q를 버리지 못해요. 다음 턴에 ♠4로 시작하면 지호에게 남은 ♠가 ♠Q와 ♠K뿐이라 내가 먹지 않고, 마지막 턴에는 ♣10을 버려요.",
      },
    },
    {
      concept: "hunt",
      answer: "S2",
      game: dealt(
        [
          "H9 C9 S2 H3 S8 H10 DK C6 S5 D10 C3 D8 DQ",
          "D6 D3 C2 H6 DA HJ H4 SJ S3 CA S7 S9 S6",
          "D5 SQ D2 C8 S10 S4 HA C4 CQ C10 D7 C7 HQ",
          "CJ CK D4 D9 HK H2 SK H5 H8 SA H7 DJ C5",
        ],
        [
          "C2 CQ C5 C9",
          "D2 D9 D10 D3",
          "DQ DA D5 D4",
          "S6 S10 SK S8",
          "CK C3 CA C8",
          "S7 S4 SA S5",
          "DJ DK D6 D7",
          "D8 HJ HQ CJ",
          "H10 H6 HA HK",
          "C4 H7 C6 SJ",
        ],
      ),
      lines: {
        H9: "H9 H4 SQ H2 / S2 S3 C7 H5 / S9 C10 H8 H3",
        S2: "S2 S3 SQ H2 / C7 H5 H3 H4 / C10 H8 H9 S9",
        H3: "H3 H4 C7 H5 / H2 H9 S3 SQ / S2 S9 C10 H8",
      },
      why: {
        H9: "민준은 ♥4로, 지호는 ♥2로 피해서 내가 먹어요. ♥가 없는 서연이 그 턴에 ♠Q를 버려요.",
        S2: "서연에게 남은 ♠는 ♠Q뿐이라 ♠Q를 낼 수밖에 없어요. 민준의 ♠3과 ♠9도 ♠Q보다 낮아서 13점은 서연이 먹어요. 뒤 두 턴에는 ♥3과 ♥9를 버려요.",
        H3: "지호가 ♥5로 먹고 다음 턴을 ♥2로 시작해서, ♥9로 내가 먹어요. ♥가 없는 서연이 그 턴에 ♠Q를 버려요.",
      },
    },
  ],
  high: [
    {
      concept: "high",
      answer: "D2",
      game: dealt(
        [
          "D10 DQ S6 HK SA H8 C9 D2 C2 HQ H10 SJ D8",
          "D7 HJ H5 S10 CQ CJ H9 C8 C10 S7 S5 S4 SK",
          "D4 S2 C3 C7 C6 H3 D9 S9 H2 D6 H7 CK DA",
          "HA D3 DJ CA SQ H4 S8 D5 DK C4 C5 H6 S3",
        ],
        [
          "C2 CQ C6 CA",
          "C4 C9 C10 C7",
          "D7 D9 DJ DQ",
          "S6 S5 S2 S3",
          "SJ S7 S9 S8",
          "D8 CJ D4 D3",
          "D10 H5 D6 DK",
          "H6 HQ HJ H7",
          "H10 H9 H2 HA",
          "H4 HK S4 H3",
        ],
      ),
      lines: {
        SA: "SA S10 C3 SQ / D2 C8 DA D5 / CK C5 H8 SK",
        H8: "H8 C8 C3 SQ / D2 S10 DA D5 / CK C5 SA SK",
        D2: "D2 C8 DA D5 / C3 C5 SA S10 / SQ H8 SK CK",
      },
      why: {
        SA: "지호에게 남은 ♠는 ♠Q뿐이라 이번 턴에 ♠Q가 나와요. ♠A가 가장 높으니 그 13점을 내가 먹어요.",
        H8: "♥는 나만 가지고 있어서 내가 먹고, 지호가 ♠Q를 버려요.",
        D2: "서연의 ◆A와 지호의 ◆5가 모두 ◆2보다 높아서 내가 먹지 않아요. 다음 턴은 서연이 ♣로 시작해서 ♠A를 버리고, 마지막 턴에는 ♥8을 버려요.",
      },
    },
    {
      concept: "high",
      answer: "H7",
      game: dealt(
        [
          "CJ D8 D5 H6 H7 S10 SK SJ D2 HA DJ S6 C6",
          "H9 D6 H2 H3 S2 HQ S5 DA HJ S7 C10 C5 HK",
          "H10 DQ CQ H8 S9 CA C9 H5 SQ S3 C8 SA D3",
          "H4 DK D10 C3 S8 D9 D4 D7 S4 C4 CK C7 C2",
        ],
        [
          "C2 CJ C10 C8",
          "S10 S5 S9 S8",
          "DJ DA DQ D4",
          "C5 CQ C4 C6",
          "D3 D7 D5 D6",
          "DK D2 H3 C9",
          "D9 D8 HK H8",
          "C3 HA H2 CA",
          "H5 H4 H6 HQ",
          "S7 S3 S4 SJ",
        ],
      ),
      lines: {
        H7: "H7 H9 H10 C7 / SQ D10 S6 S2 / SA CK SK HJ",
        SK: "SK S2 SQ C7 / S6 H9 SA D10 / H10 CK H7 HJ",
        S6: "S6 S2 SA C7 / H10 D10 H7 H9 / SQ CK SK HJ",
      },
      why: {
        H7: "민준의 ♥9와 ♥J, 서연의 ♥10이 모두 ♥7보다 높아서 내가 먹지 않아요. 뒤 두 턴에도 서연의 ♠Q와 ♠A 아래로 ♠6과 ♠K를 내서 먹지 않아요.",
        SK: "서연이 ♠A 대신 ♠Q를 내서, ♠K로 내가 먹어요.",
        S6: "서연이 ♠Q 대신 ♠A를 내고 버텨요. 마지막 턴을 서연이 ♠Q로 시작하면, 나는 남은 ♠K를 낼 수밖에 없어서 ♠Q를 먹어요.",
      },
    },
    {
      // 여섯 턴까지 둔 판에서 뒤 턴을 여러 번 이어 두어 찾고, ♥와 ♣의 4와 5를 서로 바꿨다(보기의 수만 보고 맞히지 못하게)
      concept: "high",
      answer: "C4",
      game: dealt(
        [
          "C2 H5 H7 HJ SA C4 C3 D7 SK H4 S2 D10 CQ",
          "D8 CA S8 D4 C8 CJ HK D9 C5 S4 CK DJ H6",
          "D6 H10 S7 DA H2 S5 SJ D2 H3 HA DQ C6 D3",
          "S3 C10 C7 DK S6 C9 HQ H8 D5 S10 SQ H9 S9",
        ],
        [
          "C2 CA C6 C10",
          "S4 SJ S10 S2",
          "D2 DK D10 DJ",
          "S3 SA S8 S7",
          "C3 CK DA C9",
          "D4 DQ D5 D7",
          "D3 HQ H5 D9",
          "H6 HA H9 HJ",
          "H10 H8 H7 HK",
          "C5 D6 C7 CQ",
        ],
      ),
      lines: {
        C4: "C4 C8 H2 S6 / D8 S5 SQ SK / CJ H3 S9 H4",
        SK: "SK D8 S5 SQ / C4 C8 H2 S6 / CJ H3 S9 H4",
        H4: "H4 D8 H2 SQ / C4 C8 S5 S6 / CJ H3 S9 SK",
      },
      why: {
        C4: "♣가 있는 다른 사람은 민준뿐이고, 민준의 ♣8과 ♣J는 모두 ♣4보다 높아서 민준이 먹어요. 뒤 두 턴은 민준이 ◆와 ♣로 시작해서 ♠K와 ♥4를 버려요.",
        SK: "지호가 ♠9 대신 ♠Q를 내요. ♠K가 더 높아서 그 13점을 내가 먹어요.",
        H4: "서연의 ♥2와 ♥3이 모두 더 낮아서 내가 먹어요. ♥가 없는 지호가 그 턴에 ♠Q를 버려요.",
      },
    },
    {
      // ♠K를 쥐었지만 낮은지로 갈린다: 숫자가 가장 낮은 ♣7로는 내가 먹고, 더 높은 ♥9로는 먹지 않는다
      concept: "low",
      answer: "H9",
      game: dealt(
        [
          "H9 S7 CA S4 DK SK C5 C7 C8 H4 H5 DA S8",
          "H6 HQ D5 D6 S2 SA HK D9 S3 S9 SQ DJ CK",
          "H10 D10 S10 D2 H8 C4 D4 CJ DQ D7 HJ HA C3",
          "H7 H2 SJ S6 C6 D8 CQ C9 D3 S5 C10 C2 H3",
        ],
        [
          "C2 C5 CK C3",
          "S9 S10 S5 S4",
          "D4 D3 DA D9",
          "C8 D5 C4 CQ",
          "SJ S8 S3 H8",
          "H7 H5 H6 H10",
          "DQ D8 DK D6",
          "CA HQ CJ C10",
          "H4 HK HJ H3",
          "S2 D10 S6 S7",
        ],
      ),
      lines: {
        H9: "H9 DJ HA H2 / D2 C6 C7 SQ / D7 C9 SK SA",
        SK: "SK SQ HA H2 / C7 DJ D2 C6 / H9 SA D7 C9",
        C7: "C7 DJ HA C6 / H9 SQ D2 H2 / SK SA D7 C9",
      },
      why: {
        H9: "다른 사람에게 남은 ♥는 서연의 ♥A와 지호의 ♥2예요. 서연은 ♥9보다 높은 ♥A밖에 없어서 그 턴을 먹어요. 뒤 두 턴에는 ♣7과 ♠K를 버려요.",
        SK: "민준이 ♠A 대신 ♠Q를 내서, ♠K로 내가 먹어요. ♠가 없는 서연은 ♥A를, 지호는 ♥2를 버려요.",
        C7: "지호가 ♣6으로 피해서 내가 먹고, ♣가 없는 서연이 ♥A를 버려요. 다음 턴에 ♥9로 시작해도 지호의 ♥2가 더 낮아서 내가 먹고, 민준이 거기에 ♠Q를 버려요.",
      },
    },
  ],
};
