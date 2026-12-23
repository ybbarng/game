/*
 * 하트 고급 3 「문 슛 막기와 순위 보며 두기」의 판. 컴퓨터끼리 처음부터 둔 판에서 고른 것이라 받은 13장과 낸 카드만 적고, 엔진이 다시
 * 둔다(hearts-record.ts `replayGame`). 보기마다 그 카드부터 판 끝까지 서로 가장 좋은 카드를 내는 수순(`lines`)을 적어 두고 풀이
 * 표를 만든다. 정답이 하나뿐인지, 수순이 맞는지는 시험(moon-stop-lessons.test.ts)이 끝까지 읽어 확인한다.
 */
import { dealt, type EndScene } from "./endgame-scenes";
import type { HeartsGame } from "./hearts-record";

/**
 * 막기 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 답을 하나로 정하지 못한다(moon-stop-ideas-suite.ts).
 * `eat` 내가 점수 카드를 먹으면 막힌다, `already` 두 사람 이상이 먹었으면 이미 막혔다, `later` 나중에 막아도 될 때가 있다,
 * `keep` 노리는 사람이 먹는 턴에는 막을 하트를 남긴다, `give` 다른 사람이 먹는 턴에 점수 카드를 버려도 막힌다
 */
export type StopConcept = "eat" | "already" | "later" | "keep" | "give";

export interface StopProblem extends EndScene {
  concept: StopConcept;
  /** 카드마다 그렇게 되는 까닭. 몇 점을 받는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
}

/* ---------- 알아채기: 일곱 턴을 둔 판 ---------- */

export const NOTICE_EXAMPLE: HeartsGame = dealt(
  [
    "HQ HA SJ C9 CQ C4 CK H2 D9 D6 DA S3 S10",
    "S2 H7 H4 SQ D5 C2 S7 D3 D2 C5 H6 CA C7",
    "S6 DK C10 C3 H9 D7 C8 S9 HJ H5 CJ D4 D10",
    "DQ S4 SK H8 H10 D8 S8 HK DJ S5 SA H3 C6",
  ],
  [
    "C2 CJ C6 C9",
    "S6 S5 S3 S2",
    "S9 S8 SJ S7",
    "S10 SQ HJ S4",
    "D2 DK DQ D9",
    "C3 HK C4 CA",
    "D3 D10 D8 D6",
  ],
);

export const NOTICE_GAMES: readonly HeartsGame[] = [
  dealt(
    [
      "H3 DK S2 S3 D7 HK S10 C10 CA H5 C4 S6 D2",
      "C9 H4 H6 HA H8 H2 C6 H7 S5 HQ D10 CJ D8",
      "S8 CK SQ H10 D6 DJ D5 S9 C8 SK C3 C7 C5",
      "DQ D3 C2 HJ D4 CQ DA SA D9 SJ S4 H9 S7",
    ],
    [
      "C2 CA CJ CK",
      "S2 S5 SK SJ",
      "C3 CQ C10 C9",
      "D3 D2 D10 D6",
      "C6 C5 SA C4",
      "D8 D5 D4 D7",
      "H2 H10 H9 H5",
    ],
  ),
  dealt(
    [
      "C2 S7 H3 S2 DQ DJ C10 D4 SJ DA S4 H9 S10",
      "C8 D8 D7 HQ SQ C5 S3 H10 DK S8 HJ H7 H5",
      "C7 D6 CJ SK H8 CQ H4 HK D5 H6 CA HA CK",
      "H2 C6 C9 C4 C3 D3 D10 D2 SA S6 D9 S5 S9",
    ],
    [
      "C2 C8 C7 C6",
      "DK D6 D10 DQ",
      "SQ SK S9 SJ",
      "D5 D3 D4 D8",
      "S8 HA S6 S7",
      "HQ H8 H2 H9",
      "HJ H6 SA H3",
    ],
  ),
  dealt(
    [
      "S6 DK C4 S7 D4 H10 CK D2 HK D9 D7 H3 H7",
      "S9 D8 SQ C7 HQ S3 C8 H5 CA C5 D10 D5 S8",
      "S2 C10 S10 H4 S4 S5 H8 DJ DA SK CJ H2 C9",
      "HA D6 D3 C2 SJ CQ SA C3 HJ C6 DQ H6 H9",
    ],
    [
      "C2 CK C8 C9",
      "S6 S3 SK SJ",
      "DA DQ DK D10",
      "CJ C6 C4 C7",
      "DJ D6 D9 D8",
      "S10 SA S7 SQ",
      "D3 D2 D5 S2",
    ],
  ),
  dealt(
    [
      "D9 SJ HK DJ HQ DA S4 D3 H8 DK HJ S10 D7",
      "D10 H6 S6 C9 C8 H10 D2 S2 D8 H2 C4 S7 C3",
      "D5 HA C2 H4 SQ S3 C5 CK H9 DQ S8 SA H7",
      "SK CQ C10 C7 S5 S9 D4 C6 H3 CJ D6 CA H5",
    ],
    [
      "C2 CA SJ C3",
      "D4 D3 D10 D5",
      "C9 C5 C7 HK",
      "H10 H9 H5 H8",
      "C8 CK CQ HQ",
      "S3 SK S10 S2",
      "S5 S4 S7 SA",
    ],
  ),
];

/* ---------- 막기: 네 손이 모두 보이는 판 ---------- */

export const STOP_EXAMPLES = {
  eat: {
    answer: "HA",
    game: dealt(
      [
        "DA CJ SK HA H2 S8 S7 C9 C7 H7 S3 H5 C5",
        "H9 D2 C4 D8 D9 S2 S5 HJ SA C10 H10 D6 H8",
        "D3 H3 CK H6 D10 D4 S9 C8 DJ CQ D5 S6 H4",
        "HQ S4 DK HK CA SJ DQ C6 SQ S10 C2 C3 D7",
      ],
      [
        "C2 CJ C10 CK",
        "CQ C6 C9 C4",
        "DJ D7 DA D9",
        "S3 S2 S9 S4",
        "D10 DK SK D8",
        "C3 C7 SA C8",
        "S6 SJ S8 S5",
        "S10 S7 HJ D3",
        "HQ H7 H10 H3",
        "HK",
      ],
    ),
    lines: {
      HA: "HA H8 H4 / H2 H9 H6 DQ / D2 D4 SQ H5 / D5 CA C5 D6",
      H2: "H2 H8 H4 / DQ H5 D2 D4 / SQ C5 D6 D5 / CA HA H9 H6",
      H5: "H5 H8 H4 / DQ H2 D2 D4 / SQ C5 D6 D5 / CA HA H9 H6",
    },
  },
  already: {
    answer: "C7",
    game: dealt(
      [
        "C7 S7 S10 D2 H2 C10 CA C9 CQ DK S5 C4 S2",
        "DA CK HQ SK C6 S3 H8 S8 SQ H3 HJ D6 H4",
        "DQ C8 C5 H5 CJ SJ D5 HA H10 C2 D4 HK D10",
        "D7 S9 D9 H9 H6 DJ H7 D3 S4 D8 S6 SA C3",
      ],
      [
        "C2 C3 CA C6",
        "S2 SK SJ SA",
        "DJ D2 DA D4",
        "CK CJ D3 CQ",
        "S3 HA S9 S7",
        "D9 DK D6 D5",
        "S5 S8 HK S4",
        "HQ H5 H6 H2",
        "H3 H10 H7 S10",
        "C5 S6 C4 SQ",
        "C8 D7",
      ],
    ),
    lines: {
      C7: "C7 H4 / D10 D8 C9 H8 / DQ H9 C10 HJ",
      C10: "C10 H4 / C7 H8 D10 D8 / C9 HJ DQ H9",
      C9: "C9 H4 / C7 H8 D10 D8 / C10 HJ DQ H9",
    },
  },
  later: {
    answer: "H3",
    game: dealt(
      [
        "CK HK C4 D3 D9 S5 C10 S6 H3 S2 S10 HJ C8",
        "HQ H9 D8 C7 H4 D6 H7 H8 S4 C5 DA D10 C6",
        "H10 HA H5 C9 S3 S8 C3 CJ DK D2 D4 S7 DJ",
        "SA SQ S9 D5 SJ D7 DQ CA SK H6 C2 CQ H2",
      ],
      [
        "C2 CK C7 CJ",
        "S2 S4 S3 SA",
        "CA C10 C6 C9",
        "SK S10 HQ S8",
        "SQ S6 H9 S7",
        "DQ D9 D10 DJ",
        "CQ C8 C5 C3",
        "SJ S5 H8 HA",
        "S9 HK H7 H10",
        "D7 D3 D6 D4",
        "H6",
      ],
    ),
    lines: {
      H3: "H3 H4 H5 / H2 HJ D8 D2 / C4 DA DK D5",
      HJ: "HJ H4 H5 / H3 D8 D2 H2 / C4 DA DK D5",
    },
  },
  keep: {
    answer: "H2",
    game: dealt(
      [
        "H9 S8 C4 H2 S9 D8 S6 H5 H7 SQ S2 HA CK",
        "S5 DJ DQ H3 D6 C3 CA S3 DA HK D9 H4 D5",
        "CQ C8 SJ H6 C7 D10 DK D2 C2 C5 C6 D3 D4",
        "CJ D7 C9 H8 C10 S10 HJ H10 S4 SK HQ S7 SA",
      ],
      [
        "C2 CJ C4 C3",
        "SA SQ S5 SJ",
        "SK S9 S3 H6",
        "HQ H9 H4 DK",
        "HJ H7 H3 D10",
        "S10 S8 HK D4",
        "C10 CK CA CQ",
        "D5 D3 D7 D8",
        "S2 DA D2 S7",
        "H10 H5 DQ C8",
        "C9",
      ],
    ),
    lines: {
      H2: "H2 D6 C5 / S4 S6 D9 C6 / HA DJ C7 H8",
      S6: "S6 D6 C5 / H8 HA D9 C6 / H2 DJ C7 S4",
      HA: "HA D6 C5 / S4 S6 D9 C6 / H2 DJ C7 H8",
    },
  },
  give: {
    answer: "H3",
    game: dealt(
      [
        "D6 C6 D3 HJ H4 H3 D10 H5 HA S8 S6 H8 D5",
        "H9 S9 C3 D2 SK HK CJ DA H6 CK CQ S2 S7",
        "SJ C4 HQ H2 C9 DK DQ SQ H10 S4 SA C2 H7",
        "C5 C10 CA C8 D8 DJ S10 D7 C7 S3 S5 D4 D9",
      ],
      [
        "C2 CA C6 C3",
        "S3 S8 SK SQ",
        "DA DK DJ D10",
        "CK C9 C10 HA",
        "HK HQ S10 HJ",
        "CQ C4 C8 H8",
        "CJ H10 C7 H5",
        "S9 S4 S5 S6",
        "H9 H7 C5 H4",
        "S7 SA D9",
      ],
    ),
    lines: {
      D6: "D6 / H2 D4 H3 H6 / D2 DQ D7 D3 / SJ D8 D5 S2",
      D3: "D3 / H2 D4 H3 H6 / D2 DQ D7 D5 / SJ D8 D6 S2",
      H3: "H3 / H2 D4 D3 H6 / D2 DQ D7 D5 / SJ D8 D6 S2",
      D5: "D5 / H2 D4 H3 H6 / D2 DQ D7 D3 / SJ D8 D6 S2",
    },
  },
} satisfies Record<StopConcept, EndScene>;

/** 묶음마다 앞에 나온 설명이 모두 끝난 뒤에 푼다. `turn` 먹을지 피할지, `discard` 무엇을 버릴지 */
export const STOP_PROBLEMS: Record<"turn" | "discard", readonly StopProblem[]> =
  {
    turn: [
      {
        concept: "eat",
        answer: "CK",
        game: dealt(
          [
            "C4 S2 D9 C5 SJ C2 H3 D2 CK CJ D8 D3 C8",
            "H6 H4 CA C9 H5 H7 S3 HQ SK DQ S10 S5 C6",
            "S9 SA H10 DK DA C10 D10 DJ C7 HJ S4 SQ CQ",
            "D7 D5 S7 H2 H8 S6 S8 H9 HA HK D4 C3 D6",
          ],
          [
            "C2 CA C7 C3",
            "S3 SA S8 SJ",
            "DA D7 D9 DQ",
            "DK D6 D8 SK",
            "SQ S7 S2 S10",
            "CQ HA CJ C9",
            "DJ D5 D3 HQ",
            "HJ H9 H3 H7",
            "H10 H8 D2 H6",
            "C10 HK",
          ],
        ),
        lines: {
          C4: "C4 C6 / S4 S6 C5 S5 / D4 C8 H4 D10 / S9 H2 CK H5",
          C5: "C5 C6 / S4 S6 C4 S5 / D4 C8 H4 D10 / S9 H2 CK H5",
          CK: "CK C6 / C4 H4 S4 H2 / C5 H5 S9 D4 / C8 S5 D10 S6",
          C8: "C8 C6 / S4 S6 C4 S5 / D4 C5 H4 D10 / S9 H2 CK H5",
        },
        why: {
          C4: "서연이 ♣10으로 ♥K를 먹어요. 이제 ♣는 나만 가지고 있어서 남이 시작한 턴을 먹을 수 없어요. 남은 하트도 모두 서연에게 가요.",
          C5: "서연이 ♣10으로 ♥K를 먹어요. 이제 ♣는 나만 가지고 있어서, 남은 ♣K로 먹을 기회가 다시 오지 않아요. 남은 하트도 모두 서연에게 가요.",
          CK: "♥K 한 장을 내가 먹어서 문 슛이 막혀요. 남은 ♣도 나만 가지고 있어서 뒤 세 턴까지 먹지만, 남은 하트는 세 장뿐이에요.",
          C8: "♣10보다 낮아서 서연이 ♥K를 먹어요. ♣K를 아껴도 ♣로 시작할 사람이 없어서, 마지막 턴에 버리게 돼요.",
        },
      },
      {
        concept: "already",
        answer: "H3",
        game: dealt(
          [
            "D2 C5 HJ HA H9 H3 D10 D9 HK C3 S5 H10 CA",
            "D6 SK DJ SA C9 DA D7 DQ H7 C10 C4 S6 S10",
            "CQ S2 SJ D8 S3 CJ CK HQ H5 C7 D3 S4 H6",
            "H4 H8 D4 C8 S8 S9 C6 S7 SQ C2 DK H2 D5",
          ],
          [
            "C2 CA C4 CK",
            "S5 SA SJ SQ",
            "DA D8 DK D10",
            "SK S4 S9 HA",
            "DQ D3 D5 D9",
            "DJ HQ D4 D2",
            "C10 C7 C8 C5",
            "S10 S3 S8 HK",
            "C9 CQ C6 C3",
            "CJ H8 HJ S6",
            "H5 H4",
          ],
        ),
        lines: {
          H9: "H9 H7 / H3 D6 H6 H2 / S2 S7 H10 D7",
          H3: "H3 H7 / D6 S2 H2 H9 / D7 H6 S7 H10",
          H10: "H10 H7 / H3 D6 H6 H2 / S2 S7 H9 D7",
        },
        why: {
          H9: "민준의 ♥7보다 높아서 내가 하트 네 장을 먹어요. 민준과 서연이 이미 점수 카드를 나눠 먹어서, 막으려고 먹을 까닭이 없는 판이에요.",
          H3: "민준이 16점을 먹었지만 서연도 2점을 먹어서 문 슛은 이미 막혔어요. 이번 턴은 민준이 ♥7로 먹어요. ♥9와 ♥10은 민준이 시작하는 뒤 두 턴에 버려요.",
          H10: "내가 하트 네 장을 먹어요. 서연이 이미 2점을 먹어서 민준은 문 슛을 할 수 없으니, 4점을 괜히 받는 셈이에요.",
        },
      },
      {
        concept: "eat",
        answer: "CQ",
        game: dealt(
          [
            "H2 S8 C7 C5 H7 DK H4 H9 CQ S7 CA D10 D2",
            "S10 S4 HA CK HQ D3 DJ HK H5 D4 C2 D9 D8",
            "H3 D7 H6 D6 S3 S2 C3 DA S6 H10 SK D5 DQ",
            "HJ H8 CJ C10 C9 S5 C6 C8 SA C4 S9 SJ SQ",
          ],
          [
            "C2 C3 CJ C7",
            "C4 CA CK SK",
            "S7 S10 S6 S9",
            "DJ D7 SQ D10",
            "D9 D6 HJ D2",
            "HA H10 H8 H9",
            "HK H6 SA H7",
            "HQ H3 SJ H4",
            "D8 D5 S5 DK",
            "S8 S4 S3 C10",
          ],
        ),
        lines: {
          H2: "H2 H5 S2 C6 / D3 DQ C8 C5 / DA C9 CQ D4",
          C5: "C5 D3 S2 C6 / C8 CQ D4 DQ / H2 H5 DA C9",
          CQ: "CQ H5 S2 C6 / C5 D3 DQ C8 / C9 H2 D4 DA",
        },
        why: {
          H2: "민준은 하나 남은 하트인 ♥5를 낼 수밖에 없어서 민준이 먹어요. 남은 하트 두 장이 모두 민준에게 가요.",
          C5: "지호가 ♣6으로 먹고 ♣8로 시작하면, 나는 하나 남은 ♣Q로 먹고 다시 선이 돼요. 마지막 턴에는 ♥2만 남아서, 민준이 ♥5로 하트 두 장을 먹어요.",
          CQ: "지호의 ♣보다 높아서 내가 먹어요. 민준이 ♥5를 버리면 그 한 장으로 문 슛이 막혀요. 민준이 ♥5를 아끼면, 다음에 ♣5로 지호에게 선을 주고 지호가 ♣로 시작한 턴에 ♥2를 버려서 막아요.",
        },
      },
      {
        concept: "later",
        answer: "D3",
        game: dealt(
          [
            "D3 H7 S10 SA D5 SJ DJ S4 DK D6 DA HQ H3",
            "CA H4 S3 S5 CK S6 C7 S7 S9 C2 H2 HA C4",
            "D7 H5 C3 HJ H8 CJ SK S8 C5 D8 D10 DQ C9",
            "H10 HK H9 D9 C10 D4 CQ C8 SQ C6 D2 H6 S2",
          ],
          [
            "C2 CJ C10 SA",
            "SK SQ SJ S9",
            "DQ D9 DJ HA",
            "HJ H10 H7 H4",
            "D10 D4 D6 H2",
            "C9 C8 HQ C7",
            "H8 H6 H3 CA",
            "D8 D2 D5 CK",
            "S8 S2 S4 S7",
            "D7 HK",
          ],
        ),
        lines: {
          D3: "D3 S3 / C3 C6 S10 C4 / H9 DK S5 H5 / CQ DA S6 C5",
          DK: "DK S3 / D3 C4 C3 C6 / S10 S5 H5 H9 / DA S6 C5 CQ",
          DA: "DA S3 / D3 C4 C3 C6 / S10 S5 H5 H9 / DK S6 C5 CQ",
        },
        why: {
          D3: "서연이 ♥K를 먹지만 ♥5와 ♥9가 남아 있어요. 서연의 남은 ♥5, ♣3, ♣5는 지호의 ♥9와 ♣6보다 낮아서, 서연이 무엇으로 시작해도 다른 사람이 먹어요. 남은 하트가 서연에게 다 가지 않아서 문 슛이 막혀요.",
          DK: "♥K를 먹어서 지금 막았지만 선이 나에게 와요. ◆3으로 시작하면 따라 낼 사람이 없어 또 내가 먹고, ♠10으로 시작한 턴에는 하트 두 장까지 먹어요.",
          DA: "♥K 한 장으로 막는 것처럼 보이지만 선이 나에게 와요. 남은 ◆3과 ♠10으로 시작하는 턴도 내가 먹어서 하트가 두 장 더 와요.",
        },
      },
    ],
    discard: [
      {
        concept: "keep",
        answer: "C10",
        game: dealt(
          [
            "C3 S8 HA H9 C4 S5 HK CJ C10 H5 S2 S3 S4",
            "HQ CA HJ C8 H3 SA SK S9 H6 D7 DA S6 S10",
            "SQ C5 D9 D6 D5 C6 CQ CK S7 H10 C7 DQ H4",
            "D4 D8 D10 C2 SJ H2 D2 DJ DK C9 H8 H7 D3",
          ],
          [
            "C2 CJ CA CK",
            "SA SQ SJ S8",
            "DA DQ DK HA",
            "SK S7 H8 S5",
            "HQ H10 H7 H9",
            "HJ H4 H2 H5",
            "S10 D9 C9 S4",
            "S9 D6 DJ S3",
            "C8 C7 D10 C4",
            "D7 D5 D4",
          ],
        ),
        lines: {
          C3: "C3 / S6 C5 D2 S2 / H3 CQ D3 HK / C10 H6 C6 D8",
          HK: "HK / H3 C5 D2 S2 / H6 C6 D3 C3 / S6 CQ D8 C10",
          C10: "C10 / H3 C5 D2 HK / S2 S6 C6 D3 / H6 CQ D8 C3",
          S2: "S2 / H3 C5 D2 HK / C3 S6 CQ D3 / C6 D8 C10 H6",
        },
        why: {
          C3: "♥K로 막을 수는 있지만 ♣10이 손에 남아요. ♥K로 먹은 뒤 ♣10으로 시작하면, 서연의 ♣6보다 높아서 민준이 버리는 ♥6까지 내가 먹어요.",
          HK: "민준의 ♥3과 ♥6을 이길 하트가 없어졌어요. 민준이 남은 턴을 모두 먹고, 내가 버린 ♥K도 민준에게 가요.",
          C10: "이번 턴은 노리는 민준이 먹지만 ♥K가 남아 있어요. 민준이 ♥3으로 시작하면 ♥K로 먹어서 막아요. 그다음에는 ♠2로 시작해서 민준에게 선을 넘기고, ♣3은 마지막 턴에 버려요.",
          S2: "♥K로 먹은 뒤 ♣3으로 서연에게 선을 넘겨도, 서연이 ♣6으로 다시 시작하면 ♣10으로 먹게 돼요. 민준은 거기에 ♥6을 버려요.",
        },
      },
      {
        concept: "give",
        answer: "H5",
        game: dealt(
          [
            "C6 DJ S7 S8 D3 S10 SA H7 C5 H5 C9 S3 C7",
            "HK H2 S5 SQ D4 CJ HA D2 H3 S2 DK C8 DQ",
            "H6 D9 HJ D8 CK C4 S6 H4 H8 H10 S4 D6 S9",
            "DA D10 HQ CA C3 C10 SJ D5 D7 CQ C2 H9 SK",
          ],
          [
            "C2 C9 C8 C4",
            "D3 D2 D9 DA",
            "CA C7 CJ CK",
            "SK S10 SQ S9",
            "CQ C6 HA HJ",
            "HQ H7 H3 H10",
            "SJ S8 S5 S6",
            "D10 DJ D4 D8",
            "S3 S2 S4 C3",
            "D6 D7",
          ],
        ),
        lines: {
          S7: "S7 DQ / H2 H4 H9 H5 / C10 C5 DK H6 / D5 SA HK H8",
          SA: "SA DQ / H2 H4 H9 H5 / C10 C5 DK H6 / D5 S7 HK H8",
          C5: "C5 DQ / H2 H4 H9 H5 / C10 S7 DK H6 / D5 SA HK H8",
          H5: "H5 DQ / H2 H4 H9 SA / D5 S7 DK H6 / HK H8 C10 C5",
        },
        why: {
          S7: "이번 턴은 0점이에요. 민준이 ♥2로 시작하면 나는 ♥5를 낼 수밖에 없고, 지호가 ♥9로 하트 네 장을 먹어요. 뒤 두 턴에 나오는 하트도 지호에게 가요.",
          SA: "높은 카드를 털어 냈지만 ♥5를 버릴 기회를 놓쳤어요. 민준이 ♥2로 시작하면 ♥5까지 지호의 ♥9가 먹고, 남은 하트도 지호에게 가요.",
          C5: "막을 하트를 버리지 않았어요. 민준이 ♥2로 시작하면 지호가 ♥9로 네 장을 먹고, 다음에 시작하는 ♣10과 ◆5로 나머지도 먹어요.",
          H5: "민준은 ◆K나 ◆Q를 낼 수밖에 없어서, 지호가 아니라 민준이 먹어요. ♥5 한 장이 민준에게 가면 문 슛은 막혀요.",
        },
      },
      {
        concept: "keep",
        answer: "S3",
        game: dealt(
          [
            "D4 HA H2 D7 S3 C10 S5 H8 H9 H5 S9 H10 D9",
            "D6 S8 S7 DK D2 C7 C4 C6 SJ CA D3 C5 SK",
            "HK C8 H4 CK H6 D10 C2 DQ DA SQ C9 S10 D8",
            "HQ HJ D5 SA DJ H7 S4 S6 C3 CQ S2 CJ H3",
          ],
          [
            "C2 CQ C10 C7",
            "S2 S9 S8 SQ",
            "DA DJ D9 DK",
            "CK CJ HA C6",
            "HK HQ H10 CA",
            "DQ D5 D7 D6",
            "D10 HJ D4 D3",
            "S10 S6 S5 S7",
            "C9 C3 H9 C5",
            "C8 H7 H8 C4",
            "D8 H3",
          ],
        ),
        lines: {
          H2: "H2 D2 / H6 S4 H5 SJ / H4 SA S3 SK",
          S3: "S3 D2 / H4 S4 H5 SJ / H2 SK H6 SA",
          H5: "H5 D2 / H4 S4 H2 SJ / H6 SA S3 SK",
        },
        why: {
          H2: "서연이 ♥6으로 시작하면 하나 남은 ♥5를 내야 하고 서연이 먹어요. 다음에 ♥4로 시작할 때는 이길 하트가 없어요.",
          S3: "서연에게는 ♥4와 ♥6이 남아 있어요. ♥4로 시작하면 ♥5로 먹어요. ♥6으로 시작하면 ♥2를 내고, 다음 ♥4를 ♥5로 먹어요. 어느 쪽이든 하트 두 장으로 막아요.",
          H5: "남은 ♥2로는 서연의 ♥4도 ♥6도 이길 수 없어요. 뒤 두 턴의 하트가 모두 서연에게 가요.",
        },
      },
      {
        concept: "give",
        answer: "H6",
        game: dealt(
          [
            "HQ H9 HK S10 C3 C10 CK D10 CJ S2 H2 D3 H6",
            "DA S5 DK D7 D8 C7 S6 CQ SA H5 HA D2 C8",
            "C4 SK DQ C9 S8 DJ SJ SQ S9 D4 HJ H3 D5",
            "CA S4 C6 H7 D6 C2 H8 S3 C5 S7 H4 D9 H10",
          ],
          [
            "C2 CK C7 C9",
            "S2 SA SK S7",
            "DA DQ D9 D10",
            "DK DJ D6 D3",
            "CQ C4 C6 CJ",
            "D8 D5 H10 HK",
            "HA HJ H8 HQ",
            "C8 SQ C5 C3",
            "D7 D4 H7 H9",
            "S6 SJ S4 S10",
            "S8 S3",
          ],
        ),
        lines: {
          C10: "C10 S5 / H3 H4 H6 H5 / H2 D2 S9 CA",
          H2: "H2 S5 / H3 H4 H6 H5 / C10 D2 S9 CA",
          H6: "H6 S5 / H3 H4 H2 H5 / D2 S9 CA C10",
        },
        why: {
          C10: "이번 턴에 막을 기회를 놓쳤어요. 서연이 ♥3으로 시작하면 ♥6으로 하트 네 장을 먹어서 막게 되고, 다음에 ♥2로 시작한 턴도 내가 먹어요.",
          H2: "♥2가 서연에게 가서 문 슛은 막혔지만, ♥6이 손에 남았어요. 서연이 ♥3으로 시작하면 ♥6이 가장 높아서 하트 네 장을 내가 먹어요.",
          H6: "민준은 하나 남은 ♠인 ♠5를 내야 해서, 이번 턴은 ♠8을 낸 서연이 먹어요. ♥6이 서연에게 가서 문 슛이 막혀요. 남은 ♥2로는 하트 턴을 먹지 않아요.",
        },
      },
    ],
  };
