/*
 * 하트 초급 5 「낮은 카드와 긴 무늬·빈 무늬」의 판. 실제 게임처럼 처음부터 규칙대로 둔 판에서 골랐다(네 자리는 컴퓨터와 아무
 * 카드나 내는 자리를 섞었다). 받은 13장과 낸 카드만 적고 엔진이 다시 둔다(hearts-record.ts `replayGame`). 보기마다 그 카드부터 판
 * 끝까지 서로 가장 좋은 카드를 내는 수순(`lines`)을 적어 두고 풀이 표를 만든다. 정답이 하나뿐인지, 수순이 정말 서로 가장 좋은지는
 * 시험(shape-lessons.test.ts)이 끝까지 읽어 확인한다.
 */
import { dealt, type EndScene } from "./endgame-scenes";

/**
 * 가르치는 개념. 문제마다 하나이고, 그 개념만 모르면 단원의 규칙으로 정답 하나를 고르지 못한다(shape-ideas-suite.ts). 낮은 카드는
 * 남긴다(`low`), 낮은 하트는 점수 카드라도 남긴다(`heart`), 한 장뿐인 높은 카드부터 버려 무늬를 비운다(`empty`), 선일 때 낮은 카드가
 * 여러 무늬에 있으면 한 장뿐인 무늬로 시작한다(`lead`), 한 장뿐인 높은 카드도 높은 하트도 없으면 높은 카드와 낮은 카드가 섞인 무늬에서
 * 높은 카드를 버린다(`mixed`)
 */
export type ShapeIdea = "low" | "heart" | "empty" | "lead" | "mixed";

export interface ShapeProblem extends EndScene {
  concept: ShapeIdea;
  /** 카드마다 그렇게 되는 까닭. 몇 점을 먹는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
  /** 피할 수 있는데도 먹은 카드: 피했다면 몇 점인지. 이 판의 점수를 먼저 읽게 그 뒤에 붙인다 */
  ducked?: Record<string, string>;
}

export const SHAPE_EXAMPLES = {
  low: {
    answer: "D9",
    game: dealt(
      [
        "H8 S6 H2 S9 DJ H9 DQ CQ D9 CJ C3 C2 S3",
        "S10 S2 HK H5 S5 CK H4 S7 C7 D2 HJ SJ SQ",
        "DK D10 D3 H10 C9 H7 D6 S4 SK S8 D8 C6 D7",
        "DA CA D4 C5 C4 H6 D5 C10 H3 C8 HA HQ SA",
      ],
      [
        "C2 CK C9 CA",
        "DA DQ D2 DK",
        "D4 DJ S2 D10",
        "CQ C7 C6 C10",
        "CJ H4 SK C8",
        "S9 S7 S8 SA",
        "H3 H2 HK H10",
        "S5 S4 C4 S6",
        "H9 H5 H7 HA",
        "HQ H8 HJ D8",
        "H6",
      ],
    ),
    lines: {
      D9: "D9 S10 D3 / C5 C3 SJ D6 / D5 S3 SQ D7",
      C3: "C3 S10 D3 / D5 D9 SQ D6 / S3 SJ D7 C5",
      S3: "S3 S10 D3 / C5 C3 SJ D6 / D5 D9 SQ D7",
    },
  },
  exit: {
    answer: "H3",
    game: dealt(
      [
        "H8 H3 DA CK S6 C2 H5 C3 DJ HK D9 D4 CA",
        "D10 H6 D6 D7 S10 CJ H4 C4 S2 S7 CQ C9 DK",
        "SK SQ SA D2 H2 HA S8 HQ C6 H9 H7 C8 H10",
        "C10 D3 HJ S5 S4 S3 DQ C7 C5 S9 SJ D5 D8",
      ],
      [
        "C2 CQ C8 C10",
        "S2 SA SJ S6",
        "D2 DQ DJ D10",
        "S9 HK S7 S8",
        "D3 DA DK H2",
        "C3 CJ C6 C7",
        "S10 SK S5 H8",
        "H7 HJ H5 H6",
        "D8 D4 D7 H9",
        "C5 CA C9 H10",
      ],
    ),
    lines: {
      H3: "H3 H4 HQ S3 / SQ S4 D9 C4 / HA D5 CK D6",
      CK: "CK C4 SQ S3 / H3 H4 HQ S4 / HA D5 D9 D6",
      D9: "D9 D6 SQ D5 / H3 H4 HQ S3 / HA S4 CK C4",
    },
  },
  heart: {
    answer: "D9",
    game: dealt(
      [
        "S8 H4 D6 D9 H3 D8 H9 H5 CJ DA S9 CK SK",
        "H2 C2 S5 HQ DJ C6 D10 CA S2 H10 DQ CQ SJ",
        "D7 S4 D4 D5 SA S7 D2 C9 SQ D3 H6 HK C10",
        "HJ HA C3 C5 DK C7 C4 H7 S3 S10 C8 S6 H8",
      ],
      [
        "C2 C10 C8 CK",
        "D6 DQ D7 DK",
        "S10 SK SJ SA",
        "D2 HA D8 DJ",
        "S2 S7 S6 S9",
        "DA D10 D5 C3",
        "S8 S5 S4 S3",
        "CJ C6 C9 C7",
        "H3 H2 H6 HJ",
        "H8 H9 H10 HK",
        "SQ C4",
      ],
    ),
    lines: {
      H4: "H4 CQ / D3 H7 D9 HQ / H5 CA D4 C5",
      D9: "D9 HQ / D3 C5 H4 CQ / D4 H7 H5 CA",
      H5: "H5 CQ / D3 H7 D9 HQ / H4 CA D4 C5",
    },
  },
  empty: {
    answer: "D8",
    game: dealt(
      [
        "D5 D8 C6 DJ HJ H5 DA C4 D10 H9 C8 H3 H7",
        "S8 DK D3 S5 S2 H6 S4 CQ H10 H4 H2 C9 SA",
        "HK C5 D9 H8 D7 HQ HA D2 S9 D6 C7 C3 CK",
        "C10 S6 SJ S7 SK DQ SQ C2 D4 CA S10 S3 CJ",
      ],
      [
        "C2 C8 CQ C7",
        "S2 S9 S7 H3",
        "D2 DQ DA DK",
        "DJ D3 D9 D4",
        "C4 C9 C5 CA",
        "C10 C6 SA C3",
        "S3 D5 S8 HA",
        "S4 HK S6 HJ",
        "S10 D10 S5 HQ",
        "SJ H5 H10 H8",
        "CJ",
      ],
    ),
    lines: {
      D8: "D8 H2 CK / D6 SQ H9 H4 / D7 SK H7 H6",
      H9: "H9 H2 CK / D6 SQ D8 H4 / H7 H6 D7 SK",
      H7: "H7 H2 CK / D6 SQ D8 H4 / H9 H6 D7 SK",
    },
  },
  lead: {
    answer: "D3",
    game: dealt(
      [
        "S10 DK C6 HA DJ H4 S4 S6 D5 CJ C4 CQ D3",
        "S7 C5 D10 C10 H8 C9 S8 H3 C8 D6 S9 HQ C2",
        "HK SJ D8 H7 SA DQ SK CA H2 D2 C7 HJ H9",
        "S3 H10 D7 SQ DA CK D4 H6 D9 H5 S2 C3 S5",
      ],
      [
        "C2 CA CK CQ",
        "D2 DA DK D10",
        "S2 S10 S9 SA",
        "C7 C3 C6 C5",
        "D8 D7 D5 D6",
        "SJ S5 S6 S8",
        "DQ D9 DJ HQ",
        "H2 H5 H4 H3",
        "S3 S4 S7 SK",
        "H7 H6 HA H8",
      ],
    ),
    lines: {
      CJ: "CJ C8 H9 SQ / D3 C9 HJ D4 / H10 C4 C10 HK",
      C4: "C4 C8 H9 D4 / C9 HJ H10 CJ / D3 C10 HK SQ",
      D3: "D3 C8 H9 D4 / H10 CJ C9 HJ / HK SQ C4 C10",
    },
  },
  long: {
    answer: "D2",
    game: dealt(
      [
        "S4 C5 S2 C3 CK CQ HJ S7 DK H3 D2 D7 D3",
        "H4 H7 S9 HK D4 D9 C10 SQ D10 S3 HQ S6 SA",
        "D5 CJ C6 S5 SJ CA D8 H5 H8 C2 C7 SK C8",
        "HA S10 DQ H2 H6 DA DJ H9 C4 S8 C9 D6 H10",
      ],
      [
        "C2 C9 C5 C10",
        "S3 SK S10 S7",
        "S5 S8 S4 S6",
        "DA DK D10 D8",
        "C4 C3 SA CA",
        "SJ HA S2 S9",
        "D5 DQ D7 D9",
        "DJ D3 D4 H8",
        "H2 H3 HK H5",
        "H4 CJ H10 HJ",
      ],
    ),
    lines: {
      CK: "CK H7 C6 D6 / CQ SQ C7 H6 / D2 HQ C8 H9",
      CQ: "CQ H7 C6 D6 / CK SQ C7 H6 / D2 HQ C8 H9",
      D2: "D2 H7 C6 D6 / H6 CK HQ C7 / SQ C8 H9 CQ",
    },
  },
  mixed: {
    answer: "C8",
    game: dealt(
      [
        "DA S8 H10 SA C10 S4 S6 SJ C9 DK C8 C4 CQ",
        "D9 C5 D7 DQ HA S3 H9 H3 D10 D6 H5 D2 H6",
        "H2 HK S2 D3 S9 SK HJ H4 C2 S5 D4 CK SQ",
        "HQ C3 CA DJ H7 D8 C7 D5 S10 C6 S7 H8 CJ",
      ],
      [
        "C2 CA CQ C5",
        "C3 C10 HA CK",
        "S2 S10 S8 S3",
        "D5 DA DQ D4",
        "S4 D2 SK S7",
        "D3 DJ DK D10",
        "H10 H9 HK HQ",
        "H2 H7 SA H6",
        "CJ C9 D9 H4",
        "D8",
      ],
    ),
    lines: {
      S6: "S6 D6 S5 / C6 C8 H3 SQ / C4 H5 S9 C7 / H8 SJ D7 HJ",
      SJ: "SJ D6 S5 / C6 C8 H3 SQ / C4 H5 S9 C7 / H8 S6 D7 HJ",
      C8: "C8 D6 S9 / C6 C4 D7 SQ / H8 SJ H3 HJ / S5 C7 S6 H5",
      C4: "C4 D6 S9 / C6 C8 H3 SQ / S6 H5 S5 C7 / SJ D7 HJ H8",
    },
  },
} satisfies Record<string, EndScene>;

/** 설명 뒤에 이어 푸는 묶음. 빈 무늬를 만드는 두 개념(`empty`, `lead`)은 한 묶음이다 */
export const SHAPE_PROBLEMS: Record<
  "low" | "heart" | "empty" | "mixed",
  ShapeProblem[]
> = {
  low: [
    {
      concept: "low",
      answer: "CQ",
      game: dealt(
        [
          "CK D7 S5 CQ H2 S4 SJ S7 DJ D4 HA C8 C5",
          "D3 SQ S3 SK D9 H6 S8 S6 S10 H4 H3 HK C2",
          "CA HQ C9 C4 H8 D10 C7 C6 D2 C10 CJ S9 H10",
          "DQ DK D6 HJ SA H5 D8 DA H9 D5 S2 H7 C3",
        ],
        [
          "C2 CA C3 CK",
          "CJ SA C8 D3",
          "D10 D8 D7 D9",
          "C10 HJ C5 SK",
          "D2 DA DJ S3",
          "S2 SJ S10 S9",
          "S4 S8 C4 H9",
          "HK HQ H7 H2",
          "H3 H8 H5 HA",
          "S5 S6 C6 DK",
          "H4 H10 DQ",
        ],
      ),
      lines: {
        CQ: "CQ / C9 D6 S7 SQ / C7 D5 D4 H6",
        S7: "S7 / C9 D6 CQ SQ / D4 H6 C7 D5",
        D4: "D4 / C9 D6 CQ SQ / S7 H6 C7 D5",
      },
      why: {
        CQ: "♣Q는 서연의 ♣7보다 높은 카드예요. 버리면 낮은 ♠7과 ◆4만 남아서, 뒤 두 턴에 ♠7과 ◆4를 버려요. ♠Q는 서연이 먹어요.",
        S7: "♠7을 버리면 ♣Q가 남아요. 서연이 ♣9로 시작한 턴을 ♣Q로 먹고, 민준이 거기에 ♠Q를 버려요.",
        D4: "◆4를 버리면 ♣Q가 남아요. 서연이 ♣9로 시작한 턴을 ♣Q로 먹어요. 민준이 그 턴에 ♠Q를 버려서, 마지막 턴의 ♠7까지 먹어요.",
      },
    },
    {
      concept: "low",
      answer: "D10",
      game: dealt(
        [
          "DA H2 C7 DJ HQ D10 D4 CQ C9 C6 SJ H7 S10",
          "SQ C4 CK S5 S3 C8 C10 HA H10 SK S8 H9 S4",
          "D6 DQ C5 S7 D7 H6 D9 H4 CA D3 S9 HJ DK",
          "SA D5 H3 CJ C3 HK C2 D2 H5 S2 D8 S6 H8",
        ],
        [
          "C2 CQ C10 CA",
          "D3 D2 DA S3",
          "C6 CK C5 CJ",
          "C4 DK C3 C9",
          "DJ HA D9 D8",
          "HQ H10 HJ H8",
          "SJ S8 S9 SA",
          "S2 S10 SK S7",
          "S4 H4 S6 H2",
          "HK H7 H9 H6",
          "H3",
        ],
      ),
      lines: {
        C7: "C7 S5 D6 / D5 D10 SQ D7 / D4 C8 DQ H5",
        D10: "D10 S5 D6 / D5 D4 C8 D7 / DQ H5 C7 SQ",
        D4: "D4 S5 D6 / D5 D10 C8 D7 / C7 SQ DQ H5",
      },
      why: {
        C7: "♣7은 민준의 ♣8보다 낮은 카드예요. 버리면 지호가 ◆5로 시작한 턴을 ◆10으로 먹고, 민준이 거기에 ♠Q를 버려요.",
        D10: "◆10은 지호의 ◆5보다 높은 카드예요. 버리면 지호가 ◆5로 시작한 턴을 ◆4로 피하고, 마지막 턴에는 ♣7을 버려요. ♠Q는 서연이 먹어요.",
        D4: "◆4를 버리면 지호가 ◆5로 시작한 턴을 ◆10으로 먹어요. 민준이 그 턴에 ♣8을 버려서, 마지막 턴의 ♣7까지 먹고 거기에 ♠Q가 버려져요.",
      },
      ducked: { C7: "그 턴을 ◆4로 피했다면 모두 19점이에요." },
    },
    {
      concept: "low",
      answer: "C6",
      game: dealt(
        [
          "H2 C7 S6 C8 H8 C6 D4 D8 CA D2 S3 S10 DK",
          "S8 HQ S9 C9 D9 DQ HJ SJ SK H6 C10 H3 S4",
          "DJ H10 D7 C3 HK C5 H5 H9 C4 S5 CQ HA D10",
          "H7 D3 CJ DA CK C2 D5 SQ SA D6 H4 S7 S2",
        ],
        [
          "C2 CA C10 CQ",
          "D2 DQ DJ D6",
          "S4 S5 SA S10",
          "S2 S6 SK HA",
          "C9 C5 CK C8",
          "D3 DK D9 D10",
          "D4 HQ D7 D5",
          "C3 CJ C7 H3",
          "H4 H2 HJ H10",
          "H6 HK H7 H8",
          "H9 S7",
        ],
      ),
      lines: {
        C6: "C6 S8 / C4 SQ S3 S9 / H5 DA D8 SJ",
        D8: "D8 S8 / C4 SQ C6 S9 / S3 SJ H5 DA",
        S3: "S3 S8 / C4 DA C6 S9 / D8 SJ H5 SQ",
      },
      why: {
        C6: "♣6은 서연의 ♣4보다 높은 카드예요. 버리면 낮은 ♠3과 ◆8만 남아서, 뒤 두 턴에 ♠3과 ◆8을 버려요. ♠Q는 서연이 먹어요.",
        D8: "◆8은 지호의 ◆A보다 낮은 카드예요. 버리면 ♣6이 남아요. 서연이 ♣4로 시작한 턴을 ♣6으로 먹고, 지호가 거기에 ♠Q를 버려요.",
        S3: "♠3을 버리면 ♣6이 남아요. 서연이 ♣4로 시작한 턴을 ♣6으로 먹어요. 지호가 그 턴에 ◆A를 버려서, 마지막 턴의 ◆8까지 먹고 거기에 ♠Q가 버려져요.",
      },
    },
    {
      concept: "low",
      answer: "S5",
      game: dealt(
        [
          "HQ C8 C5 S5 D3 S10 D9 S7 D6 D7 S8 C10 CJ",
          "CA C9 H6 SJ D10 S3 CK H2 S6 SK CQ D2 H7",
          "H4 SA C2 SQ HA D8 S9 D5 C4 H9 H3 S2 H8",
          "S4 DQ D4 C6 HK DA HJ C3 C7 DK H5 DJ H10",
        ],
        [
          "C2 C7 CJ C9",
          "D3 D2 D8 D4",
          "SA S4 S10 SK",
          "SQ C3 S8 SJ",
          "S9 DA S7 S6",
          "D5 DK D9 D10",
          "C6 C5 CA C4",
          "CQ S2 HK C10",
          "H2 HA HJ HQ",
          "H3 H5",
        ],
      ),
      lines: {
        C8: "C8 H6 / S3 H4 H10 S5 / D6 H7 H8 DJ / DQ D7 CK H9",
        S5: "S5 H6 / S3 H4 H10 D6 / H7 H8 DJ D7 / H9 DQ C8 CK",
        D6: "D6 H6 / CK H4 DJ C8 / S3 H8 DQ S5 / D7 H7 H9 H10",
        D7: "D7 H6 / CK H4 DJ C8 / S3 H8 DQ S5 / D6 H7 H9 H10",
      },
      why: {
        C8: "♣8은 민준의 ♣K보다 낮은 카드예요. 버리면 ♠5가 남아서, 민준이 ♠3으로 시작한 턴을 ♠5로 먹어요.",
        S5: "♠5는 민준의 ♠3보다 높은 카드예요. 버리면 낮은 카드만 남아서, 뒤 세 턴에 ◆6과 ◆7과 ♣8을 차례로 버려요.",
        D6: "◆6을 버리면 ♠5가 남아서, 민준이 ♠3으로 시작한 턴을 ♠5로 먹어요. 그때까지 지호가 ◆를 모두 버려서, 마지막 턴의 ◆7까지 먹어요.",
        D7: "◆7을 버리면 ♠5가 남아서, 민준이 ♠3으로 시작한 턴을 ♠5로 먹어요. 그때까지 지호가 ◆를 모두 버려서, 마지막 턴의 ◆6까지 먹어요.",
      },
    },
  ],
  heart: [
    {
      concept: "heart",
      answer: "S10",
      game: dealt(
        [
          "S2 S10 S6 H9 C6 H6 SA CJ HQ CK HK SK H3",
          "D10 C7 H5 D8 DA DJ S4 D5 S3 H10 S8 C2 SJ",
          "CQ HA H7 D4 C8 C3 SQ D7 H8 D9 S5 S7 D3",
          "H4 HJ DQ C4 S9 C5 CA DK D6 C10 D2 C9 H2",
        ],
        [
          "C2 CQ C10 CJ",
          "C3 CA CK C7",
          "S9 S6 SJ S7",
          "S3 S5 HJ S2",
          "D3 D2 SA DA",
          "H5 H7 H4 H6",
          "C8 C5 C6 S4",
          "H8 H2 H3 H10",
          "D5 D4 DK SK",
          "C4 HK D8 SQ",
          "D6",
        ],
      ),
      lines: {
        S10: "S10 D10 D7 / S8 D9 C9 H9 / DJ HA DQ HQ",
        H9: "H9 D10 D7 / S8 HA C9 S10 / HQ DJ D9 DQ",
        HQ: "HQ D10 D7 / S8 HA C9 S10 / H9 DJ D9 DQ",
      },
      why: {
        S10: "♠10은 민준의 ♠8보다 높은 카드이고, 하트 두 장은 모두 서연의 ♥A보다 낮아요. 뒤 두 턴에 ♥9와 ♥Q를 버려요.",
        H9: "♥9는 서연의 ♥A보다 낮은 카드예요. 버리면 민준이 ♠8로 시작한 턴을 ♠10으로 먹어요. 서연이 그 턴에 ♥A를 버려서, 마지막 턴의 ♥Q까지 먹어요.",
        HQ: "♥Q도 서연의 ♥A보다 낮은 카드예요. 버리면 민준이 ♠8로 시작한 턴을 ♠10으로 먹어요. 서연이 그 턴에 ♥A를 버려서, 마지막 턴의 ♥9까지 먹어요.",
      },
    },
    {
      concept: "heart",
      answer: "C5",
      game: dealt(
        [
          "S7 C5 D6 H5 D7 CJ C2 HK H6 C7 HJ H7 D2",
          "DJ S5 C10 SA SJ SQ S4 H8 H4 C6 H9 D4 S3",
          "D5 C9 C4 SK HA D3 S8 C8 DK C3 H2 DQ S9",
          "D8 CQ CA D9 H10 HQ H3 S10 D10 S6 S2 CK DA",
        ],
        [
          "C2 C10 C9 CA",
          "S2 S7 SA SK",
          "S3 S9 S10 HK",
          "D8 D7 D4 D5",
          "D9 D6 DJ D3",
          "C6 C4 CK CJ",
          "DA D2 S4 DK",
          "CQ C7 H4 C8",
          "HQ HJ H9 H2",
          "H3 H5 H8 HA",
          "DQ D10",
        ],
      ),
      lines: {
        C5: "C5 S5 / C3 S6 H6 SJ / S8 H10 H7 SQ",
        H6: "H6 S5 / C3 H10 C5 SJ / H7 SQ S8 S6",
        H7: "H7 S5 / C3 H10 C5 SJ / H6 SQ S8 S6",
      },
      why: {
        C5: "♣5는 서연의 ♣3보다 높은 카드이고, 하트 두 장은 모두 지호의 ♥10보다 낮아요. 뒤 두 턴에 ♥6과 ♥7을 버려요. ♠Q는 민준이 먹어요.",
        H6: "♥6은 지호의 ♥10보다 낮은 카드예요. 버리면 서연이 ♣3으로 시작한 턴을 ♣5로 먹어요. 지호가 그 턴에 ♥10을 버려서, 마지막 턴의 ♥7까지 먹고 거기에 ♠Q가 버려져요.",
        H7: "♥7은 지호의 ♥10보다 낮은 카드예요. 버리면 서연이 ♣3으로 시작한 턴을 ♣5로 먹어요. 지호가 그 턴에 ♥10을 버려서, 마지막 턴의 ♥6까지 먹고 거기에 ♠Q가 버려져요.",
      },
    },
    {
      concept: "low",
      answer: "H10",
      game: dealt(
        [
          "C8 D6 D9 H2 SK S5 H6 H10 CK DJ CQ SJ D2",
          "C10 DK D7 H3 D3 CJ C6 DA C7 S4 S7 S10 C3",
          "SA HJ DQ H4 H7 S6 S3 S2 HQ HK H5 D8 C9",
          "C5 C2 H8 D10 HA SQ D4 CA C4 S9 S8 H9 D5",
        ],
        [
          "C2 CK CJ C9",
          "D2 DA DQ D10",
          "DK D8 D5 DJ",
          "D3 S2 D4 D9",
          "S5 S10 SA SQ",
          "S3 S9 SK S7",
          "C8 C10 H4 C5",
          "S4 S6 S8 SJ",
          "CQ C7 H5 C4",
          "H2 H3 HK HA",
          "CA",
        ],
      ),
      lines: {
        D6: "D6 C3 HJ / H8 H6 C6 HQ / H7 H9 H10 D7",
        H6: "H6 C3 HJ / H8 H10 D7 H7 / D6 C6 HQ H9",
        H10: "H10 C3 H7 / H8 H6 C6 HJ / HQ H9 D6 D7",
      },
      why: {
        D6: "◆6은 민준의 ◆7보다 낮은 카드예요. 버리면 하트 두 장이 남아요. 지호가 ♥8로 시작한 턴은 ♥6으로 피해도, 서연이 ♥7로 시작한 마지막 턴을 ♥10으로 먹어요.",
        H6: "♥6은 남은 하트보다 모두 낮은 카드예요. 버리면 지호가 ♥8로 시작한 턴을 ♥10으로 먹어요. 민준이 그 턴에 ◆7을 버려서, 마지막 턴의 ◆6까지 먹어요.",
        H10: "♥10은 서연의 ♥7보다 높은 카드예요. 버리면 지호가 ♥8로 시작한 턴을 ♥6으로 피하고, 마지막 턴에는 ◆6을 버려요.",
      },
    },
    {
      concept: "heart",
      answer: "DA",
      game: dealt(
        [
          "S9 DA D2 C6 H2 CJ HA H3 D5 S2 H6 H10 D7",
          "DJ S7 C7 C8 D10 C2 SQ D4 D3 H9 C10 C3 SK",
          "C9 CA C4 D8 S3 HJ S8 HK CK H4 HQ SJ SA",
          "H8 DQ S5 CQ S6 S10 H5 H7 D6 DK S4 C5 D9",
        ],
        [
          "C2 CA CQ CJ",
          "SA S10 S9 SK",
          "CK C5 C6 C10",
          "SJ S6 S2 S7",
          "S3 S5 HA SQ",
          "D3 D8 D6 D7",
          "C4 H8 H10 C3",
          "HK H7 H6 H9",
          "H4 H5 H3 C8",
          "D9 D5 D4 S8",
          "S4",
        ],
      ),
      lines: {
        DA: "DA C7 C9 / DQ D2 D10 HJ / DK H2 DJ HQ",
        D2: "D2 C7 HJ / DQ DA D10 HQ / H2 DJ C9 DK",
        H2: "H2 C7 C9 / DQ D2 D10 HJ / DK DA DJ HQ",
      },
      why: {
        DA: "◆A는 남은 ◆ 가운데 가장 높은 카드예요. 버리면 지호가 ◆Q로 시작한 턴을 ◆2로 피하고, 마지막 턴에는 ♥2를 버려요.",
        D2: "◆2는 남은 ◆보다 모두 낮은 카드예요. 버리면 지호가 ◆Q로 시작한 턴을 ◆A로 먹어요. 그때까지 서연이 하트를 모두 버려서, 마지막 턴의 ♥2까지 먹어요.",
        H2: "♥2는 남은 하트보다 모두 낮은 카드예요. 버리면 ◆ 두 장이 남아요. 지호가 ◆Q로 시작한 턴은 ◆2로 피해도, 지호가 ◆K로 시작한 마지막 턴을 ◆A로 먹어요.",
      },
    },
    {
      concept: "low",
      answer: "HQ",
      game: dealt(
        [
          "SJ SQ S2 D9 D7 CJ DQ C8 CQ H2 HQ H3 CK",
          "CA DJ H6 C9 DK H5 S8 C3 S6 S10 C6 D8 DA",
          "D5 S9 H8 S4 HK D2 C2 C5 SA H10 H9 S5 D3",
          "S3 SK HA C10 S7 H4 C7 D10 D4 D6 H7 C4 HJ",
        ],
        [
          "C2 C10 C8 C9",
          "S3 S2 S10 S9",
          "S6 S5 SK SQ",
          "D4 DQ DJ D5",
          "D7 DA D3 D10",
          "C3 C5 C4 CK",
          "D9 D8 D2 D6",
          "SJ S8 S4 S7",
          "CJ C6 HK C7",
          "H2 H5 H8 H7",
          "SA HA",
        ],
      ),
      lines: {
        CQ: "CQ H6 / H9 H4 H3 DK / H10 HJ HQ CA",
        HQ: "HQ H6 / H9 H4 H3 DK / H10 HJ CQ CA",
        H3: "H3 CA / H9 H4 HQ H6 / CQ DK H10 HJ",
      },
      why: {
        CQ: "♣Q는 민준의 ♣A보다 낮은 카드예요. 버리면 하트 두 장이 남아요. 서연이 ♥9로 시작한 턴은 ♥3으로 피해도, 서연이 ♥10으로 시작한 마지막 턴을 ♥Q로 먹어요.",
        HQ: "♥Q는 남은 하트 가운데 가장 높은 카드예요. 버리면 서연이 ♥9로 시작한 턴을 ♥3으로 피하고, 마지막 턴에는 ♣Q를 버려요.",
        H3: "♥3은 남은 하트보다 모두 낮은 카드예요. 버리면 서연이 ♥9로 시작한 턴을 ♥Q로 먹어요. 지금 턴에 민준도 ♣A를 버려서, 마지막 턴의 ♣Q까지 먹어요.",
      },
    },
  ],
  empty: [
    {
      concept: "empty",
      answer: "C5",
      game: dealt(
        [
          "D5 C6 DA DQ C8 C7 C3 S5 D6 S8 DK C5 HJ",
          "D7 D10 D2 S4 S6 H4 H3 S9 SK D8 S3 SA H8",
          "CQ SQ HK H6 D9 S2 DJ CK H7 HQ C2 D3 S10",
          "H9 C4 HA C9 H5 H2 C10 SJ CA D4 CJ H10 S7",
        ],
        [
          "C2 CA C8 SA",
          "D4 DA D10 DJ",
          "D5 D2 D3 H2",
          "S5 S4 S2 SJ",
          "HA HJ H8 HK",
          "S7 S8 S6 S10",
          "H6 H5 C3 H4",
          "D9 CJ D6 D8",
          "CQ C10 C7 SK",
          "CK C9 C6 H3",
          "H7 H10",
        ],
      ),
      lines: {
        DQ: "DQ D7 / C4 C5 S9 SQ / DK S3 HQ H9",
        DK: "DK D7 / C4 C5 S9 SQ / DQ S3 HQ H9",
        C5: "C5 D7 / H9 DK S9 HQ / SQ C4 DQ S3",
      },
      why: {
        DQ: "◆Q도 높은 카드지만, 버려도 ◆K가 남아서 빈 무늬가 되지 않아요. 지호가 ♣4로 시작한 턴을 ♣5로 먹고, 서연이 거기에 ♠Q를 버려요. 마지막 턴도 ◆K로 먹어요.",
        DK: "◆K도 높은 카드지만, 버려도 ◆Q가 남아서 빈 무늬가 되지 않아요. 지호가 ♣4로 시작한 턴을 ♣5로 먹고, 서연이 거기에 ♠Q를 버려요. 마지막 턴도 ◆Q로 먹어요.",
        C5: "♣5는 지호의 ♣4보다 높은 카드이고, ♣는 ♣5 한 장뿐이에요. 버리면 ♣가 빈 무늬가 돼요. 뒤 두 턴에 ◆K와 ◆Q를 버려요. ♠Q는 서연이 먹어요.",
      },
    },
    {
      concept: "low",
      answer: "CA",
      game: dealt(
        [
          "C8 H2 HJ C6 S10 DQ S2 C2 C5 H8 D4 D6 CA",
          "S9 C4 C3 SA DA DK HA S6 SQ S7 CK D7 H4",
          "D2 S4 D8 DJ HK D10 H7 S8 H3 H5 S5 D3 D5",
          "H9 C10 C9 H10 SJ C7 HQ SK CQ CJ H6 D9 S3",
        ],
        [
          "C2 CK D2 CQ",
          "S6 S5 SK S10",
          "SJ S2 SA S8",
          "S7 S4 S3 H2",
          "D7 D5 D9 D6",
          "HQ HJ H4 HK",
          "DJ H6 DQ DA",
          "HA H7 H10 H8",
          "C3 H3 CJ C8",
          "C10 C6 C4 D3",
          "H9",
        ],
      ),
      lines: {
        C5: "C5 S9 H5 / C7 CA SQ D8 / D4 DK D10 C9",
        D4: "D4 S9 H5 / C7 C5 DK D8 / C9 CA SQ D10",
        CA: "CA S9 H5 / C7 C5 SQ D8 / C9 D4 DK D10",
      },
      why: {
        C5: "♣5는 남은 ♣보다 모두 낮은 카드예요. 버리면 지호가 ♣7로 시작한 턴을 ♣A로 먹고, 민준이 거기에 ♠Q를 버려요.",
        D4: "◆4를 버리면 ◆가 빈 무늬가 되지만, ◆4는 남은 ◆보다 모두 낮은 카드라 남겨요. 지호가 ♣7로 시작한 턴은 ♣5로 피해도, 지호가 ♣9로 시작한 마지막 턴을 ♣A로 먹고 거기에 ♠Q가 버려져요.",
        CA: "♣A는 남은 ♣ 가운데 가장 높은 카드예요. 버리면 지호가 ♣7로 시작한 턴을 ♣5로 피하고, 마지막 턴에는 ◆4를 버려요. ♠Q는 지호가 먹어요.",
      },
    },
    {
      concept: "empty",
      answer: "S9",
      game: dealt(
        [
          "S9 H10 C5 D8 S4 CK S7 C8 HA S2 DJ SJ H8",
          "S10 D4 CA C10 S5 D9 D7 SA D10 S8 C4 C3 C6",
          "DK DA D3 H4 HK C7 H9 CJ S6 H2 H5 S3 CQ",
          "C9 H3 H6 DQ SK D2 H7 HQ C2 SQ D5 HJ D6",
        ],
        [
          "C2 CK C10 CQ",
          "S2 SA S6 SK",
          "S5 S3 SQ SJ",
          "D2 DJ D10 DA",
          "D3 DQ D8 D9",
          "D5 S4 D4 DK",
          "CJ C9 C8 C6",
          "C7 HQ C5 C4",
          "HK HJ HA D7",
          "S7 S10 H9 H7",
          "C3 H5 H6",
        ],
      ),
      lines: {
        S9: "S9 / S8 H2 H3 H10 / CA H4 D6 H8",
        H10: "H10 / S8 H2 H3 S9 / H8 CA H4 D6",
        H8: "H8 / S8 H2 H3 S9 / H10 CA H4 D6",
      },
      why: {
        S9: "♠9는 민준의 ♠8보다 높은 카드이고, ♠는 ♠9 한 장뿐이에요. 버리면 ♠가 빈 무늬가 돼요. 뒤 두 턴에 ♥10과 ♥8을 버려요.",
        H10: "♥10도 높은 카드지만, 버려도 ♥8이 남아서 빈 무늬가 되지 않아요. 민준이 ♠8로 시작한 턴을 ♠9로 먹고, 마지막 턴도 ♥8로 먹어요.",
        H8: "♥8도 높은 카드지만, 버려도 ♥10이 남아서 빈 무늬가 되지 않아요. 민준이 ♠8로 시작한 턴을 ♠9로 먹고, 마지막 턴도 ♥10으로 먹어요.",
      },
    },
    {
      concept: "lead",
      answer: "C4",
      game: dealt(
        [
          "HQ D7 CQ C4 CJ DA S6 C5 D2 DJ H10 HJ D3",
          "S4 SK C7 S3 D8 SQ H6 HK CA S5 CK C8 H2",
          "D9 H7 S7 D5 D10 DQ SA S8 D4 S2 C6 C10 H9",
          "H4 H5 S10 C2 D6 C9 HA C3 DK H8 H3 SJ S9",
        ],
        [
          "C2 CQ CA C10",
          "SK S8 SJ S6",
          "S3 S2 S10 DA",
          "S9 HQ S5 S7",
          "C3 CJ CK C6",
          "C7 SA C9 C5",
          "D6 DJ D8 D10",
          "HJ H6 H9 H8",
          "D2 HK D4 DK",
          "H3 H10 H2 H7",
        ],
      ),
      lines: {
        D7: "D7 SQ D5 H4 / D3 S4 D9 H5 / DQ HA C4 C8",
        C4: "C4 C8 D5 H4 / S4 D9 H5 D7 / SQ DQ HA D3",
        D3: "D3 S4 D9 H4 / D5 H5 D7 C8 / C4 SQ DQ HA",
      },
      why: {
        D7: "◆7은 서연의 ◆5보다 높은 카드예요. 시작하면 서연이 ◆5로 피해서 내가 먹고, 민준이 거기에 ♠Q를 버려요.",
        C4: "♣4와 ◆3은 모두 남이 먹을 낮은 카드이고, ♣는 ♣4 한 장뿐이에요. ♣4로 시작하면 민준이 ♣8로 먹고, ♣는 빈 무늬가 돼요. 뒤 두 턴에 ◆7과 ◆3을 버려요.",
        D3: "◆3으로 시작해도 서연이 먹지만, 높은 ◆7이 남아서 빈 무늬가 되지 않아요. 서연이 ◆5로 시작한 턴을 ◆7로 먹어요. 민준이 그 턴에 ♣8을 버려서, 마지막 턴의 ♣4까지 먹고 거기에 ♠Q가 버려져요.",
      },
    },
    {
      concept: "low",
      answer: "DJ",
      game: dealt(
        [
          "C6 DJ D7 C8 HJ S5 HQ DK D4 C10 C7 D5 SJ",
          "S10 H9 CA D6 SQ S4 H8 H5 H2 H3 C2 D3 C5",
          "CJ H6 S9 S2 HK DQ CQ H4 SA H7 CK C9 HA",
          "D9 D8 D10 S7 S3 C3 S6 H10 D2 C4 DA SK S8",
        ],
        [
          "C2 CK C4 C10",
          "S2 SK SJ SQ",
          "D2 DK D6 DQ",
          "D4 D3 HA DA",
          "S3 S5 S4 SA",
          "S9 S8 HQ S10",
          "C5 CQ C3 C8",
          "C9 H10 C7 CA",
          "H2 H4 S7 HJ",
          "D5 H9 HK D10",
          "S6",
        ],
      ),
      lines: {
        C6: "C6 H3 H6 / D8 D7 H5 CJ / D9 DJ H8 H7",
        DJ: "DJ H3 H6 / D8 D7 H5 H7 / D9 C6 H8 CJ",
        D7: "D7 H3 CJ / D8 DJ H5 H6 / C6 H8 H7 D9",
      },
      why: {
        C6: "♣6을 버리면 ♣가 빈 무늬가 되지만, ♣6은 서연의 ♣J보다 낮은 카드라 남겨요. 지호가 ◆8로 시작한 턴은 ◆7로 피해도, 지호가 ◆9로 시작한 마지막 턴을 ◆J로 먹어요.",
        DJ: "◆J는 남은 ◆ 가운데 가장 높은 카드예요. 버리면 지호가 ◆8로 시작한 턴을 ◆7로 피하고, 마지막 턴에는 ♣6을 버려요.",
        D7: "◆7은 남은 ◆보다 모두 낮은 카드예요. 버리면 지호가 ◆8로 시작한 턴을 ◆J로 먹어요. 지금 턴에 서연도 ♣J를 버려서, 마지막 턴의 ♣6까지 먹어요.",
      },
    },
    {
      concept: "empty",
      answer: "S7",
      game: dealt(
        [
          "DQ S10 H4 C8 D8 S9 S2 S7 D7 C9 D5 DJ C3",
          "S8 S4 CK D6 SA CJ H7 SJ C6 H9 S5 CA C4",
          "DK C5 C10 SQ SK HA S6 HJ H3 S3 D9 DA C2",
          "H8 H5 D10 H10 HK D3 C7 D4 CQ D2 H2 H6 HQ",
        ],
        [
          "C2 CQ C9 CJ",
          "D10 D8 D6 D9",
          "D2 DQ SA DA",
          "DK D4 DJ H9",
          "HA HK H4 H7",
          "S3 H2 S10 S8",
          "S9 S5 SK HQ",
          "C5 C7 C3 C6",
          "H10 C8 SJ H3",
          "H8 S2 S4 HJ",
          "C10 H6",
        ],
      ),
      lines: {
        S7: "S7 CK / CA SQ H5 D7 / C4 S6 D3 D5",
        D7: "D7 C4 / S6 H5 S7 CK / D5 CA SQ D3",
        D5: "D5 C4 / S6 H5 S7 CK / D7 CA SQ D3",
      },
      why: {
        S7: "♠7은 서연의 ♠6보다 높은 카드이고, ♠는 ♠7 한 장뿐이에요. 버리면 ♠가 빈 무늬가 돼요. 뒤 두 턴에 ◆7과 ◆5를 버려요. ♠Q는 민준이 먹어요.",
        D7: "◆7도 높은 카드지만, 버려도 ◆5가 남아서 빈 무늬가 되지 않아요. 서연이 ♠6으로 시작한 턴을 ♠7로 먹고, 마지막 턴도 ◆5로 먹어요. ♠Q는 내가 먹어요.",
        D5: "◆5도 높은 카드지만, 버려도 ◆7이 남아서 빈 무늬가 되지 않아요. 서연이 ♠6으로 시작한 턴을 ♠7로 먹고, 마지막 턴도 ◆7로 먹어요. ♠Q는 내가 먹어요.",
      },
    },
    {
      concept: "lead",
      answer: "S4",
      game: dealt(
        [
          "D6 C4 C8 S8 C3 H2 D5 S3 S4 HQ S7 CQ HA",
          "CK H6 HK DK H4 H8 SQ CJ S9 DA S6 DJ D2",
          "S10 SJ CA H9 SK D7 C6 D10 H10 S5 D4 DQ H5",
          "S2 D3 C10 C2 SA D9 C5 H7 C7 HJ H3 C9 D8",
        ],
        [
          "C2 CQ CJ C6",
          "S3 S9 S5 S2",
          "D2 DQ D9 D6",
          "D4 D3 D5 DA",
          "S6 SK SA S8",
          "C5 C4 CK CA",
          "S10 HJ S7 SQ",
          "DJ D10 D8 HA",
          "H4 H5 H3 H2",
          "H9 H7 HQ H8",
        ],
      ),
      lines: {
        C8: "C8 H6 H10 C7 / C3 HK D7 C9 / C10 S4 DK SJ",
        C3: "C3 DK D7 C9 / C7 C8 H6 SJ / S4 HK H10 C10",
        S4: "S4 H6 SJ C7 / D7 C9 C8 DK / HK H10 C10 C3",
      },
      why: {
        C8: "♣8은 지호의 ♣7보다 높은 카드예요. 시작하면 지호가 ♣7로 피해서 내가 먹고, 민준이 거기에 ♥6을 버려요.",
        C3: "♣3으로 시작해도 지호가 먹지만, 높은 ♣8이 남아서 빈 무늬가 되지 않아요. 지호가 ♣7로 시작한 턴을 ♣8로 먹어요. 서연이 그 턴에 ♠J를 버려서, 마지막 턴의 ♠4까지 먹어요.",
        S4: "♠4와 ♣3은 모두 남이 먹을 낮은 카드이고, ♠는 ♠4 한 장뿐이에요. ♠4로 시작하면 서연이 ♠J로 먹고, ♠는 빈 무늬가 돼요. 뒤 두 턴에 ♣8과 ♣3을 버려요.",
      },
    },
    {
      concept: "low",
      answer: "HA",
      game: dealt(
        [
          "HA C4 D8 C7 S4 H4 S7 H3 C2 D9 D10 S10 DQ",
          "H8 C8 DA D7 C5 C9 D5 H9 S2 D4 H7 H10 H5",
          "HQ SA D6 CJ H6 CA S6 CK HK D3 D2 C10 S5",
          "C6 S3 CQ S8 HJ S9 H2 SK DJ DK C3 SQ SJ",
        ],
        [
          "C2 C9 CA CQ",
          "SA SK S10 S2",
          "D2 DK DQ D7",
          "S3 S7 H10 S6",
          "S4 H9 S5 SJ",
          "C3 C7 C5 CK",
          "D3 DJ D10 D5",
          "C6 C4 C8 CJ",
          "D6 SQ D8 D4",
          "H3 H5 HK HJ",
          "C10 H2",
        ],
      ),
      lines: {
        HA: "HA H7 / H6 S8 H4 H8 / DA HQ S9 D9",
        H4: "H4 DA / H6 S8 HA H7 / D9 H8 HQ S9",
        D9: "D9 DA / H6 S8 H4 H7 / H8 HQ S9 HA",
      },
      why: {
        HA: "♥A는 남은 하트 가운데 가장 높은 카드예요. 버리면 서연이 ♥6으로 시작한 턴을 ♥4로 피하고, 민준이 ◆A로 시작한 마지막 턴도 ◆9로 피해요.",
        H4: "♥4는 남은 하트보다 모두 낮은 카드예요. 버리면 서연이 ♥6으로 시작한 턴을 ♥A로 먹어요. 지금 턴에 민준도 ◆A를 버려서, 마지막 턴의 ◆9까지 먹어요.",
        D9: "◆9를 버리면 ◆가 빈 무늬가 되지만, ◆9는 민준의 ◆A보다 낮은 카드라 남겨요. 서연이 ♥6으로 시작한 턴은 ♥4로 피해도, 민준이 ♥8로 시작한 마지막 턴을 ♥A로 먹어요.",
      },
    },
  ],
  mixed: [
    {
      concept: "mixed",
      answer: "D9",
      game: dealt(
        [
          "D2 S6 SQ S4 SK D10 C5 D5 CJ D9 C10 D4 S9",
          "S10 H6 D6 HJ DJ C7 C6 S7 CK S8 D8 D7 DK",
          "S2 HK C4 D3 H4 SA H10 CA CQ H9 H3 SJ S5",
          "HA HQ C3 C8 H7 DA S3 H5 DQ C9 H2 C2 H8",
        ],
        [
          "C2 CJ C7 C4",
          "SK S10 SJ S3",
          "D2 DK D3 DQ",
          "CK CQ C9 C10",
          "DJ SA DA D10",
          "C8 C5 C6 CA",
          "S2 HA S4 S8",
          "H6 H4 HQ SQ",
          "C3 D4 D6 HK",
          "H2",
        ],
      ),
      lines: {
        S6: "S6 HJ H10 / S7 S5 H7 S9 / D5 D8 H9 H5 / D7 H3 H8 D9",
        D5: "D5 HJ H10 / S7 S5 H7 S6 / D8 H9 H5 D9 / S9 D7 H3 H8",
        D9: "D9 HJ H10 / S7 S5 H7 S6 / D8 H9 H5 D5 / D7 H3 H8 S9",
        S9: "S9 HJ H10 / S7 S5 H7 S6 / D8 H9 H5 D5 / D7 H3 H8 D9",
      },
      why: {
        S6: "♠6을 버려도 높은 ♠9가 남아요. 민준이 ♠7로 시작한 턴을 ♠9로 먹고, 민준이 ◆7로 시작한 마지막 턴도 ◆9로 먹어요.",
        D5: "◆5를 버리면 높은 카드만 남아요. 민준이 ♠7로 시작한 턴은 ♠6으로 피해도, 민준이 ◆8로 시작한 턴을 ◆9로 먹어요. 마지막 턴도 ♠9로 먹어요.",
        D9: "◆9는 민준의 ◆7과 ◆8보다 높은 카드예요. 버리면 ◆에는 낮은 ◆5만 남아요. 민준이 ♠7로 시작한 턴을 ♠6으로 피하고, 민준이 ◆8로 시작한 턴도 ◆5로 피해요. 마지막 턴에는 ♠9를 버려요.",
        S9: "♠9를 버려도 높은 ♠6이 남고, ◆에도 높은 ◆9가 남아요. 민준이 ◆8로 시작한 턴은 ◆5로 피해도, 민준이 ◆7로 시작한 마지막 턴을 ◆9로 먹어요.",
      },
    },
    {
      concept: "mixed",
      answer: "C10",
      game: dealt(
        [
          "S6 D6 DJ C8 CQ H3 SK C10 C3 S4 S10 D10 HQ",
          "S7 H7 S2 HA CK D3 S9 H9 H2 C5 D8 SA D9",
          "SQ CJ HJ S8 H5 H4 C2 D5 DQ S3 D7 DA DK",
          "C7 C9 H10 D4 CA S5 SJ H6 H8 C6 D2 C4 HK",
        ],
        [
          "C2 CA CQ CK",
          "SJ S10 S9 S8",
          "C9 C8 C5 CJ",
          "DA D4 DJ D9",
          "DK D2 D10 D8",
          "SQ S5 S6 S7",
          "DQ C4 D6 D3",
          "D7 H6 HQ HA",
          "HJ HK H3 H9",
          "H10",
        ],
      ),
      lines: {
        SK: "SK H7 H5 / C7 C10 H2 H4 / C3 S2 D5 C6 / H8 S4 SA S3",
        C10: "C10 H7 H5 / C7 C3 S2 H4 / H8 SK H2 D5 / C6 S4 SA S3",
        C3: "C3 H7 H5 / C7 C10 H2 H4 / SK S2 S3 H8 / S4 SA D5 C6",
        S4: "S4 H7 H5 / C7 C10 H2 H4 / C3 S2 D5 C6 / H8 SK SA S3",
      },
      why: {
        SK: "♠K를 버려도 높은 ♠4가 남고, ♣에도 높은 ♣10이 남아요. 지호가 ♣7로 시작한 턴을 ♣10으로 먹어요.",
        C10: "♣10은 지호의 ♣6과 ♣7보다 높은 카드예요. 버리면 ♣에는 낮은 ♣3만 남아요. 지호가 ♣7로 시작한 턴을 ♣3으로 피하고, 그 뒤 두 턴에 ♠K와 ♠4를 버려요.",
        C3: "♣3을 버리면 높은 카드만 남아요. 지호가 ♣7로 시작한 턴을 ♣10으로 먹고, 그다음 턴도 ♠K로 먹어요.",
        S4: "♠4를 버려도 높은 ♠K가 남고, ♣에도 높은 ♣10이 남아요. 지호가 ♣7로 시작한 턴을 ♣10으로 먹어요.",
      },
      ducked: {
        SK: "그 턴을 ♣3으로 피했다면 모두 3점이에요.",
        S4: "그 턴을 ♣3으로 피했다면 모두 3점이에요.",
      },
    },
    {
      concept: "mixed",
      answer: "SJ",
      game: dealt(
        [
          "SJ D6 H5 D9 C10 DJ SK S8 S5 DA DK H4 SA",
          "D8 H8 D7 H10 H6 S7 S4 C9 D5 CA D2 C8 H2",
          "HJ C2 H7 HA HQ C3 C4 D10 S6 DQ C7 HK D4",
          "H9 SQ S3 S9 H3 D3 S10 CK CQ CJ C6 C5 S2",
        ],
        [
          "C2 CK C10 C9",
          "S2 SA S7 S6",
          "DA D8 DQ D3",
          "S5 S4 HA S3",
          "D6 D5 D4 H3",
          "SK CA HK SQ",
          "H4 H2 H7 H9",
          "C5 DK C8 C7",
          "H10 HJ C6 H5",
          "C3 CQ",
        ],
      ),
      lines: {
        SJ: "SJ H8 / S9 S8 D7 HQ / S10 DJ H6 C4 / CJ D9 D2 D10",
        D9: "D9 H8 / S9 S8 D7 C4 / S10 SJ H6 HQ / DJ D2 D10 CJ",
        DJ: "DJ H8 / S9 S8 D7 C4 / S10 SJ H6 HQ / D9 D2 D10 CJ",
        S8: "S8 D7 / S9 SJ H8 D10 / D9 D2 HQ S10 / DJ H6 C4 CJ",
      },
      why: {
        SJ: "♠J는 지호의 ♠9와 ♠10보다 높은 카드예요. 버리면 ♠에는 낮은 ♠8만 남아요. 지호가 ♠9로 시작한 턴을 ♠8로 피하고, 그 뒤 두 턴에 ◆J와 ◆9를 버려요.",
        D9: "◆9를 버려도 높은 ◆J가 남고, ♠에도 높은 ♠J가 남아요. 지호가 ♠9로 시작한 턴은 ♠8로 피해도, 지호가 ♠10으로 시작한 턴을 ♠J로 먹어요.",
        DJ: "◆J를 버려도 높은 ◆9가 남고, ♠에도 높은 ♠J가 남아요. 지호가 ♠9로 시작한 턴은 ♠8로 피해도, 지호가 ♠10으로 시작한 턴을 ♠J로 먹어요.",
        S8: "♠8을 버리면 높은 카드만 남아요. 지호가 ♠9로 시작한 턴을 ♠J로 먹고, 뒤 두 턴도 내가 시작해서 모두 먹어요.",
      },
    },
    {
      concept: "mixed",
      answer: "S9",
      game: dealt(
        [
          "S4 S9 CK C5 D9 C9 DK SQ C2 CJ S2 S3 SA",
          "H4 CQ H3 DQ D6 HK D2 H7 CA S6 C3 H6 C8",
          "HA D4 SJ S7 HQ C6 C4 DA D7 HJ D8 S8 S10",
          "D5 C10 H10 H8 S5 D10 C7 SK H9 H5 D3 DJ H2",
        ],
        [
          "C2 CA C6 C10",
          "D2 DA DJ DK",
          "SJ SK SQ S6",
          "D3 D9 D6 D8",
          "S2 H3 S10 S5",
          "D4 D10 S3 DQ",
          "HK HA H10 SA",
          "HQ H9 CK H7",
          "C4 C7 C5 C3",
          "D5",
        ],
      ),
      lines: {
        S4: "S4 CQ D7 / S7 H8 S9 H4 / C9 C8 HJ H5 / CJ H6 S8 H2",
        S9: "S9 H4 D7 / S7 H8 S4 CQ / HJ H5 CJ H6 / S8 H2 C9 C8",
        C9: "C9 H4 D7 / S7 H8 S9 H6 / S4 CQ S8 H5 / HJ H2 CJ C8",
        CJ: "CJ H4 D7 / S7 H8 S9 H6 / S4 CQ S8 H5 / HJ H2 C9 C8",
      },
      why: {
        S4: "♠4를 버리면 높은 카드만 남아요. 서연이 ♠7로 시작한 턴을 ♠9로 먹고, 뒤 두 턴도 내가 시작해서 모두 먹어요.",
        S9: "♠9는 서연의 ♠7과 ♠8보다 높은 카드예요. 버리면 ♠에는 낮은 ♠4만 남아요. 서연이 ♠7로 시작한 턴을 ♠4로 피하고, 그 뒤 두 턴에 ♣J와 ♣9를 버려요.",
        C9: "♣9를 버려도 높은 ♣J가 남고, ♠에도 높은 ♠9가 남아요. 서연이 ♠7로 시작한 턴을 ♠9로 먹어요.",
        CJ: "♣J를 버려도 높은 ♣9가 남고, ♠에도 높은 ♠9가 남아요. 서연이 ♠7로 시작한 턴을 ♠9로 먹어요.",
      },
      ducked: {
        C9: "그 턴을 ♠4로 피했다면 모두 4점이에요.",
        CJ: "그 턴을 ♠4로 피했다면 모두 4점이에요.",
      },
    },
  ],
};
