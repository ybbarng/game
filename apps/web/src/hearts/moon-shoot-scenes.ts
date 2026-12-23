/*
 * 하트 고급 2 「문 슛 노리기」의 판. 컴퓨터끼리 처음부터 둔 판에서 고른 것이라 받은 13장과 낸 카드만 적고, 엔진이 다시
 * 둔다(hearts-record.ts `replayGame`). 모두 나 혼자 점수 카드를 먹어 온 판이다. 보기마다 그 카드부터 판 끝까지 서로 가장 좋은 카드를
 * 내는 수순(`lines`)을 적어 두고 풀이 표를 만든다. 정답이 하나뿐인지, 수순이 맞는지는 시험(moon-shoot-lessons.test.ts)이 끝까지
 * 읽어 확인한다.
 */
import { dealt, type EndScene } from "./endgame-scenes";
import type { HeartsGame } from "./hearts-record";

/**
 * 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 답을 하나로 정하지 못한다(moon-shoot-ideas-suite.ts).
 * `top` 하트는 어느 것부터 내는지가 중요하다, `bare` 남에게 그 무늬가 없으면 낮은 카드도 이긴다, `lose` 점수 카드가 나오지 않는 턴은
 * 져도 된다, `stop` 틀림없는 문 슛이 없으면 가장 적게 받는다
 */
export type ShootConcept = "top" | "bare" | "lose" | "stop";

export interface ShootProblem extends EndScene {
  concept: ShootConcept;
  /** 카드마다 그렇게 되는 까닭. 몇 점을 받는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
}

/** 노릴 패: 왼쪽으로 세 장을 넘긴 뒤 A·K·Q가 일곱 장이고 ♥A도 있다 */
export const GOOD_HAND: HeartsGame = {
  direction: "left",
  hands: [
    "S3 C6 S5 HA CK CJ HK DK D2 SA H2 C10 DQ",
    "S8 S4 C7 SK CQ S10 H10 C8 DJ C5 H6 C9 S7",
    "D5 HQ D4 H7 H9 C4 SJ H3 DA D8 S9 SQ S2",
    "H4 D10 S6 CA D7 C2 HJ H8 C3 D3 H5 D6 D9",
  ],
  passes: ["D2 H2 S3", "DJ CQ H10", "DA HQ SQ", "CA HJ D10"],
  tricks: [],
};

export const SHOOT_EXAMPLES = {
  /** 가장 높은 하트로 시작하면 남의 하트가 모두 나온다 */
  top: {
    answer: "H7",
    game: dealt(
      [
        "CQ H7 DQ SK SJ SA HA HK CA D10 H5 CJ H4",
        "H9 S5 S9 D7 C8 C4 D9 S3 DK H8 HJ S7 H6",
        "HQ CK C3 C10 SQ C2 D6 D3 H3 C9 H10 S4 C5",
        "D2 S6 D8 S2 S10 D5 D4 H2 S8 DA C7 DJ C6",
      ],
      [
        "C2 C7 CA C8",
        "SA S9 SQ S10",
        "SK S7 S4 S8",
        "CQ C4 CK C6",
        "C3 H2 CJ HJ",
        "HA H9 HQ S6",
        "HK H8 H10 S2",
        "DQ D9 D6 DJ",
        "SJ S5 D3 DA",
      ],
    ),
    lines: {
      H7: "H7 H6 H3 D8 / H5 DK C10 D5 / D10 D7 C9 D4 / H4 S3 C5 D2",
      D10: "D10 DK H3 D8 / D7 C10 D5 H7 / H6 C9 D4 H5 / S3 C5 D2 H4",
      H5: "H5 H6 H3 D8 / D7 C10 D5 D10 / H7 DK C9 D4 / H4 S3 C5 D2",
      H4: "H4 H6 H3 D8 / D7 C10 D5 D10 / H7 DK C9 D4 / H5 S3 C5 D2",
    },
  },
  /** 따라 낼 때는 이길 만큼만 높은 하트를 낸다 */
  follow: {
    answer: "H10",
    game: dealt(
      [
        "D7 HA C9 SQ D5 D4 HK D8 D10 HQ S2 SJ H10",
        "C5 C10 S3 S5 H3 DQ C6 S7 H7 DJ CQ CJ S9",
        "H8 D3 S10 H5 HJ H2 SA C3 C2 DA D2 S4 CA",
        "CK DK H4 S6 H6 C7 C4 D6 S8 D9 H9 C8 SK",
      ],
      [
        "C2 CK C9 CQ",
        "C4 S2 CJ C3",
        "DQ D3 DK D4",
        "S6 SQ S9 S10",
        "SJ S7 S4 SK",
        "D6 D10 DJ D2",
        "S3 SA S8 D5",
        "DA D9 D7 C10",
        "CA C8 D8 C6",
        "H2 H9",
      ],
    ),
    lines: {
      HA: "HA H7 / H10 H3 HJ H6 / H8 H4 HK C5 / HQ S5 H5 C7",
      HK: "HK H7 / H10 H3 HJ H6 / H8 H4 HA C5 / HQ S5 H5 C7",
      HQ: "HQ H7 / H10 H3 HJ H6 / H8 H4 HA C5 / HK S5 H5 C7",
      H10: "H10 H7 / HA H3 HJ H6 / HK C5 H8 H4 / HQ S5 H5 C7",
    },
  },
  /** 남에게 하트가 없으면 ♥2로도 이긴다 */
  bare: {
    answer: "H2",
    game: dealt(
      [
        "CJ H2 HA S9 HJ S10 SA CQ C10 HK S6 C3 DA",
        "H7 C6 H10 S7 C2 SQ DJ D4 D7 H5 S4 C9 CK",
        "HQ H9 C4 SJ S3 H3 H6 S2 D9 H4 D5 SK S8",
        "S5 D3 D10 D2 DQ D6 C8 D8 C7 DK C5 CA H8",
      ],
      [
        "C2 C4 CA C3",
        "S5 SA SQ SK",
        "DA DJ D9 DK",
        "CQ C9 HQ C8",
        "HA H10 H9 H8",
        "HK H7 H6 C7",
        "CJ C6 H4 C5",
        "HJ H5 H3 DQ",
        "S10 S7 S8 D10",
      ],
    ),
    lines: {
      H2: "H2 CK SJ D8 / C10 D7 D5 D6 / S9 S4 S3 D3 / S6 D4 S2 D2",
      S9: "S9 S4 SJ D8 / D5 D6 C10 D7 / CK S3 D3 S6 / D4 S2 D2 H2",
      C10: "C10 CK SJ D8 / D7 D5 D6 S9 / D4 S3 D3 S6 / S4 S2 D2 H2",
      S6: "S6 S4 SJ D8 / D5 D6 C10 D7 / CK S3 D3 S9 / D4 S2 D2 H2",
    },
  },
  /** 점수 카드가 나올 수 없는 턴에 질 카드를 낸다 */
  lose: {
    answer: "D5",
    game: dealt(
      [
        "H7 C8 DA S5 H5 C5 CQ HA D5 SQ D7 C7 CJ",
        "D9 H6 C3 H9 SK D2 C6 C4 C10 H2 H3 D10 H8",
        "S7 S2 S10 CK D8 S3 C2 D3 D4 C9 D6 HJ DQ",
        "HK SJ DJ CA S9 S8 DK H10 H4 SA HQ S6 S4",
      ],
      [
        "C2 CA C5 C10",
        "SA S5 SK S10",
        "DK DA D10 DQ",
        "CQ C6 C9 HK",
        "HA H9 HJ HQ",
        "SQ H8 S7 SJ",
        "CJ C4 CK DJ",
        "D3 H10 D7 D2",
        "C8 C3 S3 H4",
      ],
    ),
    lines: {
      H7: "H7 H3 D8 S9 / D5 D9 D6 S8 / H6 D4 S6 H5 / H2 S2 S4 C7",
      H5: "H5 H6 D8 S9 / D9 D6 S8 D5 / H3 D4 S6 H7 / C7 H2 S2 S4",
      D5: "D5 D9 D8 S9 / H6 D6 S8 H7 / C7 H3 D4 S6 / H5 H2 S2 S4",
      C7: "C7 D9 D8 S9 / H7 H3 S2 S8 / D5 H2 D4 S6 / H5 H6 D6 S4",
    },
  },
  /** 문 슛이 틀림없는 카드가 없다 */
  stop: {
    answer: "S3",
    game: dealt(
      [
        "CA CK HA D9 S3 S8 DK D4 SK D5 S10 C4 C8",
        "SJ H2 S5 S4 D6 D10 C6 C2 C9 H9 H10 H5 HK",
        "H4 S6 H3 SA SQ DA D2 S7 H6 C7 C10 DQ S9",
        "HJ CJ CQ DJ D3 H7 C3 D8 HQ C5 S2 D7 H8",
      ],
      [
        "C2 C10 C5 CA",
        "DK D10 DQ DJ",
        "SK SJ SQ S2",
        "CK C9 C7 CQ",
        "S10 S5 S9 CJ",
        "D9 D6 D2 D8",
        "S8 S4 S7 C3",
        "C8 C6 DA D7",
        "D5 HK SA D3",
        "HA H10 H6 HQ",
      ],
    ),
    lines: {
      S3: "S3 H9 S6 HJ / H4 H8 D4 H5 / H7 C4 H2 H3",
      D4: "D4 H9 H4 HJ / S3 H5 S6 H8 / H3 H7 C4 H2",
      C4: "C4 H9 H4 HJ / S3 H5 S6 H8 / H3 H7 D4 H2",
    },
  },
} satisfies Record<string, EndScene>;

/** 문제 묶음. `shoot` 문 슛이 되는 카드가 있는 판, `stop` 그런 카드가 있는 판과 없는 판을 섞었다 */
export const SHOOT_PROBLEMS: Record<"shoot" | "stop", ShootProblem[]> = {
  shoot: [
    {
      concept: "top",
      answer: "H8",
      game: dealt(
        [
          "D8 SK SA C10 C4 DK H2 D10 HA H8 S4 HQ DJ",
          "D4 SQ C9 S2 H5 D6 D2 H10 C5 H9 S10 S9 CK",
          "S7 SJ C2 S3 D7 H6 D5 DA CJ C8 DQ S6 H4",
          "D3 C7 HJ CQ C3 H3 CA C6 D9 HK S5 H7 S8",
        ],
        [
          "C2 CA C4 CK",
          "S5 SA SQ SJ",
          "DK D6 DQ D9",
          "SK S10 S7 S8",
          "DJ D4 D7 D3",
          "D10 D2 D5 HK",
          "HA H10 H6 HJ",
          "HQ H9 H4 H7",
          "C10 C9 C8 C7",
        ],
      ),
      lines: {
        D8: "D8 H5 DA CQ / S3 H3 S4 S2 / H8 S9 CJ C6 / H2 C5 S6 C3",
        H2: "H2 H5 DA H3 / S2 S3 CQ S4 / D8 S9 CJ C6 / H8 C5 S6 C3",
        H8: "H8 H5 DA H3 / D8 S9 CJ CQ / H2 C5 S6 C6 / S4 S2 S3 C3",
        S4: "S4 S9 S6 H3 / H5 DA CQ H2 / C5 CJ C6 D8 / S3 C3 H8 S2",
      },
      why: {
        D8: "서연의 ◆A가 이겨요. 그 턴에 민준이나 지호가 하트를 버리면 문 슛이 막혀요.",
        H2: "민준이 하나뿐인 하트 ♥5로 이겨서 문 슛이 바로 막혀요.",
        H8: "남은 하트 가운데 가장 높아서 틀림없이 이기고, 남에게 있던 ♥5와 ♥3이 모두 나와요. 이제 남은 점수 카드는 내 ♥2뿐이고, 남에게 하트가 없어서 ♥2로 시작한 턴도 내가 이겨요.",
        S4: "민준이 ♠9로 이기고 지호가 ♥3을 버리면 문 슛이 막혀요.",
      },
    },
    {
      concept: "top",
      answer: "H6",
      game: dealt(
        [
          "C10 CA D5 CJ C3 DQ DA HK H9 H4 SK H6 SA",
          "S7 S5 S2 S4 D6 D7 S10 DJ H3 D2 S8 S9 HJ",
          "CK H7 SQ S6 D3 D9 SJ C2 H10 H2 C7 CQ S3",
          "D4 D8 C9 H5 C6 HQ D10 C5 C8 C4 HA H8 DK",
        ],
        [
          "C2 C9 CA DJ",
          "DA D7 D9 DK",
          "SA S10 SQ HA",
          "HK HJ H10 HQ",
          "SK S9 SJ D10",
          "DQ D6 D3 D8",
          "CJ H3 C7 C8",
          "C10 D2 CK C6",
          "CQ C5 C3 S8",
          "H2 H5",
        ],
      ),
      lines: {
        H9: "H9 S7 / H6 S5 H7 H8 / D4 D5 S4 S6 / H4 S2 S3 C4",
        H4: "H4 S7 / H8 H6 S5 H7 / D4 D5 S4 S6 / H9 S2 S3 C4",
        H6: "H6 S7 / H9 S5 H7 H8 / D5 S4 S6 D4 / H4 S2 S3 C4",
      },
      why: {
        H9: "이번 턴은 이기지만 남은 ♥6과 ♥4로는 ♥7과 ♥8을 이길 수 없어서, 그 하트를 남이 먹게 돼요.",
        H4: "지호의 ♥5가 더 높아서 문 슛이 바로 막혀요.",
        H6: "민준에게는 하트가 없어서 ♥5보다 높은 ♥6이면 이겨요. 남겨 둔 ♥9로 시작하면 ♥7과 ♥8이 모두 나오고, 그 뒤에는 ♥4도 이길 사람이 없어요.",
      },
    },
    {
      concept: "bare",
      answer: "H5",
      game: dealt(
        [
          "SK C4 S10 C3 D9 HJ CQ C10 HA CK H5 HQ DJ",
          "D6 D7 S8 SJ D5 DA D2 HK H10 H9 H2 CA S9",
          "C7 C8 S3 H8 D10 S5 D4 C6 SA H3 DK D8 H7",
          "H4 DQ SQ H6 D3 S4 C9 CJ C5 S6 C2 S7 S2",
        ],
        [
          "C2 CK CA C8",
          "DA DK DQ D9",
          "D2 D10 D3 DJ",
          "SK SJ S5 SQ",
          "CQ H2 C7 CJ",
          "HA HK H8 H6",
          "HQ H10 H7 H4",
          "HJ H9 H3 S2",
          "C10 S9 C6 C9",
        ],
      ),
      lines: {
        C4: "C4 S8 D8 C5 / S7 S10 D7 SA / D4 S6 H5 D6 / D5 S3 S4 C3",
        S10: "S10 S8 SA S7 / D8 S6 H5 D7 / D4 C5 C4 D6 / D5 S3 S4 C3",
        C3: "C3 S8 D8 C5 / S7 S10 D7 SA / D4 S6 H5 D6 / D5 S3 S4 C4",
        H5: "H5 S8 SA S7 / S10 D7 S3 S6 / C4 D6 D8 C5 / S4 C3 D5 D4",
      },
      why: {
        C4: "지호의 ♣5가 이겨요. 그 뒤로 내가 이기지 못하면 하나 남은 점수 카드 ♥5를 남이 먹는 턴에 내게 돼요.",
        S10: "서연의 ♠A가 이겨요. 그 뒤로 내가 이기지 못하면 하나 남은 점수 카드 ♥5를 남이 먹는 턴에 내게 돼요.",
        C3: "지호의 ♣5가 이겨요. 그 뒤로 내가 이기지 못하면 하나 남은 점수 카드 ♥5를 남이 먹는 턴에 내게 돼요.",
        H5: "남은 점수 카드는 내 ♥5뿐이고 남에게는 하트가 없어요. 그래서 ♥5로 시작하면 틀림없이 내가 이겨요. 그 뒤 턴은 누가 이겨도 상관없어요.",
      },
    },
    {
      concept: "lose",
      answer: "D7",
      game: dealt(
        [
          "D8 HA S7 H4 C9 S8 HJ DA CA CK D7 H9 HK",
          "SQ H2 D3 C8 S2 S5 D4 S6 CJ C10 C2 DQ S9",
          "S10 D2 C3 SA C4 HQ D10 S4 D6 S3 C5 SJ C6",
          "H8 D5 DJ C7 H6 H5 SK H10 H7 CQ D9 H3 DK",
        ],
        [
          "C2 C6 CQ CA",
          "DA DQ D10 DK",
          "CK CJ C5 C7",
          "C9 C8 C4 SK",
          "D8 D4 D6 D5",
          "S8 S6 S4 H10",
          "HA H2 HQ H8",
          "HK SQ C3 H7",
          "HJ C10 D2 H6",
        ],
      ),
      lines: {
        S7: "S7 S9 S3 H5 / D3 SA DJ D7 / H3 H9 S5 SJ / H4 S2 S10 D9",
        H4: "H4 S9 SA H5 / DJ D7 D3 SJ / H3 H9 S5 S10 / S7 S2 S3 D9",
        D7: "D7 D3 SA DJ / D9 S7 S9 SJ / H5 H9 S5 S10 / H4 S2 S3 H3",
        H9: "H9 S9 SA H3 / S7 S5 SJ H5 / S10 DJ D7 S2 / S3 D9 H4 D3",
      },
      why: {
        S7: "민준이나 서연이 더 높은 ♠로 이기고, ♠가 없는 지호가 하트를 버리면 문 슛이 막혀요.",
        H4: "지호의 ♥5가 더 높아서 문 슛이 막혀요.",
        D7: "지호가 더 높은 ◆로 이기지만, ◆를 따라 내야 해서 하트를 버릴 수 없어요. 민준과 서연에게는 하트가 없으니 점수 카드가 나오지 않는 턴이에요. 그 뒤 지호의 ♥5와 ♥3은 내 ♥9와 ♥4로 이겨요.",
        H9: "이번 턴은 이기지만 지호가 ♥3을 내고 ♥5를 남겨요. 내게 남은 ♠7, ◆7, ♥4는 모두 남이 이길 수 있어서 ♥5를 내가 먹지 못해요.",
      },
    },
    {
      concept: "top",
      answer: "H7",
      game: dealt(
        [
          "H4 HA H7 HQ SQ D4 SJ D9 C5 DK C10 C9 S7",
          "D6 CA S8 DJ D2 DA CQ S3 H5 H3 CK D7 CJ",
          "C3 H10 C8 SA S4 S9 SK DQ H8 H6 D10 C2 D3",
          "H2 C7 C6 S6 D8 S10 S2 HK C4 H9 D5 S5 HJ",
        ],
        [
          "C2 C7 C10 CA",
          "DA DQ D8 D4",
          "CK C8 C6 C5",
          "D2 D10 D5 DK",
          "SQ S8 S9 S10",
          "SJ S3 S4 S6",
          "D9 D7 D3 HK",
          "HA H5 H10 HJ",
          "HQ H3 H8 H9",
        ],
      ),
      lines: {
        H4: "H4 CQ H6 H2 / SA S5 S7 CJ / C3 C4 C9 DJ / H7 D6 SK S2",
        H7: "H7 CQ H6 H2 / H4 DJ SA S5 / C9 CJ C3 C4 / D6 SK S2 S7",
        C9: "C9 CQ C3 C4 / DJ H6 H2 H7 / CJ SA S5 S7 / D6 SK S2 H4",
        S7: "S7 CQ SA S5 / SK S2 C9 DJ / C3 C4 H7 CJ / D6 H6 H2 H4",
      },
      why: {
        H4: "서연이 하나뿐인 하트 ♥6으로 이겨서 문 슛이 바로 막혀요.",
        H7: "남은 하트 가운데 가장 높아서 서연의 ♥6과 지호의 ♥2를 모두 먹어요. 그 뒤에는 남에게 하트가 없어서 ♥4로 시작해도 이겨요.",
        C9: "민준의 ♣ 두 장이 모두 더 높아서 민준이 이겨요. 이 턴에는 점수 카드가 나오지 않지만, 민준이 이어서 ◆로 시작하면 서연과 지호가 하트를 민준에게 버릴 수 있어요.",
        S7: "서연의 ♠ 두 장이 모두 더 높아서 서연이 이겨요. 이 턴에는 점수 카드가 나오지 않지만, 나중에 민준이 ◆로 시작하면 서연과 지호가 하트를 민준에게 버릴 수 있어요.",
      },
    },
    {
      concept: "lose",
      answer: "C6",
      game: dealt(
        [
          "SK CA D9 S5 SJ SQ H5 S3 H9 S9 C6 DJ HA",
          "D5 CQ S8 D3 S7 H8 C3 S4 C7 H7 HJ DQ C5",
          "H4 DK H6 SA C8 HQ D6 CK H3 H10 CJ C2 H2",
          "D2 S2 C9 D4 S6 D8 C10 C4 S10 DA D7 D10 HK",
        ],
        [
          "C2 C10 CA CQ",
          "SK S8 SA S10",
          "D6 D4 DJ D5",
          "SQ S7 HQ S6",
          "HA HJ H10 HK",
          "SJ S4 DK S2",
          "S9 H8 CK C9",
          "H9 H7 H6 C4",
          "D9 D3 CJ D8",
        ],
      ),
      lines: {
        S5: "S5 DQ C8 DA / C6 C7 H4 D10 / C5 H3 D7 H5 / C3 H2 D2 S3",
        H5: "H5 DQ H4 DA / C6 C7 C8 D10 / H3 D7 S5 C5 / H2 D2 S3 C3",
        S3: "S3 DQ C8 DA / C6 C7 H4 D10 / C5 H3 D7 S5 / C3 H2 D2 H5",
        C6: "C6 C7 C8 DA / H4 D10 H5 DQ / S5 C5 H3 D7 / S3 C3 H2 D2",
      },
      why: {
        S5: "남에게 ♠가 없어서 이기지만, 서연이 하나뿐인 ♣8을 버려요. 나중에 ♣6으로 시작하면 민준이 ♣7로 이기고, ♣가 없어진 서연이 하트를 버려요.",
        H5: "이번 턴은 이기지만 이길 하트를 먼저 써 버려요. 뒤에 ♣6으로 시작하면 서연이 이기고, 남은 ♥3과 ♥2를 직접 먹어요.",
        S3: "남에게 ♠가 없어서 이기지만, 서연이 하나뿐인 ♣8을 버려요. 나중에 ♣6으로 시작하면 민준이 ♣7로 이기고, ♣가 없어진 서연이 하트를 버려요.",
        C6: "서연이 하나뿐인 ♣8로 이기고, 하트를 버릴 수 있는 사람이 없어요. 서연에게는 하트만 남아서 하트로 시작할 수밖에 없고, 나는 ♥5로 이겨요. 그 뒤 내 ♠는 따라 낼 사람이 없어서 모두 이겨요.",
      },
    },
    {
      concept: "lose",
      answer: "D2",
      game: dealt(
        [
          "C3 C8 D6 D10 DJ CJ HQ HA H7 S4 D2 CA SA",
          "SK C4 C7 H5 S6 H3 C5 DK CK C2 D8 H10 S9",
          "SJ SQ D3 D4 D5 S5 D7 D9 C6 C9 S8 H2 H9",
          "C10 S2 H6 H4 DA CQ HJ S7 HK DQ S10 S3 H8",
        ],
        [
          "C2 C9 CQ CA",
          "SA SK SQ S10",
          "DJ DK D9 DQ",
          "CK C6 C10 C3",
          "S9 S8 S7 S4",
          "C4 H9 HK CJ",
          "HA H10 H2 HJ",
          "HQ H5 SJ H8",
          "D10 D8 D7 DA",
          "S2",
        ],
      ),
      lines: {
        C8: "C8 S6 S5 / H3 D5 H6 H7 / D6 C7 D4 S3 / D2 C5 D3 H4",
        D6: "D6 S6 S5 / H3 D5 H6 H7 / C8 C7 D4 S3 / D2 C5 D3 H4",
        H7: "H7 S6 S5 / C7 D5 H6 C8 / D6 H3 D4 H4 / D2 C5 D3 S3",
        D2: "D2 S6 S5 / C7 D5 H6 C8 / H7 H3 D4 H4 / D6 C5 D3 S3",
      },
      why: {
        C8: "◆2가 남아요. 나중에 ◆2로 시작하면 서연이 이기고, 지호가 하트를 버리면 문 슛이 막혀요.",
        D6: "◆2가 남아요. 나중에 ◆2로 시작하면 서연이 이기고, 지호가 하트를 버리면 문 슛이 막혀요.",
        H7: "이번 턴은 민준이 ♠6으로 이겨요. 버린 ♥7 때문에 문 슛이 바로 막혀요.",
        D2: "이번 턴은 민준이 ♠6으로 이기지만, 민준과 서연 모두 ♠를 따라 내야 해서 점수 카드가 나오지 않아요. 질 카드 ◆2를 버리면 남은 ♣8, ◆6, ♥7은 저마다 그 무늬에서 가장 높아요.",
      },
    },
  ],
  stop: [
    {
      concept: "stop",
      answer: "S6",
      game: dealt(
        [
          "S10 CK C2 DK CA S6 DA HA S4 D3 H4 C3 D10",
          "C9 C8 CJ C7 H6 H2 SA H7 S3 S9 HQ SQ C6",
          "H9 DQ D5 C5 D6 D4 H10 DJ S5 S7 D9 CQ SJ",
          "C4 D2 HJ S2 H8 C10 D8 H3 S8 SK D7 H5 HK",
        ],
        [
          "C2 CJ C5 C10",
          "S3 SJ S8 S4",
          "DQ D8 DA SQ",
          "CA C9 CQ C4",
          "DK SA DJ D7",
          "CK C8 D4 HK",
          "HA HQ H10 HJ",
          "S10 S9 S7 S2",
          "D10 C7 D9 D2",
        ],
      ),
      lines: {
        S6: "S6 H7 S5 SK / H8 H4 H6 H9 / D6 H5 D3 H2 / D5 H3 C3 C6",
        D3: "D3 C6 D6 SK / H9 H8 H4 H7 / S5 H5 S6 H6 / C3 H2 D5 H3",
        H4: "H4 H7 H9 H8 / D6 SK D3 C6 / S5 H5 S6 H6 / C3 H2 D5 H3",
        C3: "C3 C6 H9 SK / H2 D6 H3 H4 / S6 H7 S5 H8 / D3 H6 D5 H5",
      },
      why: {
        S6: "지호가 하나뿐인 ♠K로 이기고, 민준이 하트를 버리면 문 슛은 막혀요. 대신 ♠6이 없어져서, 남은 ♥4, ◆3, ♣3으로는 점수를 모두 피할 수 있어요.",
        D3: "서연이 이기고, 지호가 하나뿐인 ♠K를 버려요. 그러면 ♠6을 이길 카드가 없어져서, ♠ 턴에 버려진 하트를 내가 먹게 돼요.",
        H4: "더 높은 하트가 남에게 여럿 있어서 문 슛이 바로 막혀요. 뒤에 지호가 하나뿐인 ♠K를 버리면 ♠6을 이길 카드가 없어져서, ♠ 턴에 버려진 하트를 내가 먹게 돼요.",
        C3: "민준이 하나뿐인 ♣6으로 이기고, 지호가 하나뿐인 ♠K를 버려요. 뒤에 ♥4나 ♠6으로 점수를 먹게 돼요.",
      },
    },
    {
      concept: "top",
      answer: "H7",
      game: dealt(
        [
          "C10 CQ S10 H7 CA D9 SJ HK CJ D8 C8 HA S7",
          "SA DK D2 DJ H4 H9 H10 DQ H6 S8 C4 SQ CK",
          "S3 H3 C6 S5 C2 SK D4 S2 C3 S9 D5 D3 H2",
          "C5 S6 H8 D6 DA HJ C7 D7 HQ H5 S4 D10 C9",
        ],
        [
          "C2 C9 CA CK",
          "CQ C4 C6 C7",
          "SJ S8 S9 S6",
          "CJ SQ C3 C5",
          "C10 SA S2 DA",
          "S10 DK S5 S4",
          "D9 D2 D5 D10",
          "D6 D8 DQ D4",
          "DJ D3 D7 S7",
          "H4 H3 H5",
        ],
      ),
      lines: {
        H7: "H7 / HA H10 H2 HQ / HK H9 SK HJ / C8 H6 S3 H8",
        HK: "HK / HA H10 H2 HQ / H7 H9 SK HJ / H8 C8 H6 S3",
        HA: "HA / HK H10 H2 HQ / H7 H9 SK HJ / H8 C8 H6 S3",
      },
      why: {
        H7: "내가 마지막 차례이고 나온 하트가 모두 ♥7보다 낮아서 이겨요. ♥A와 ♥K를 남겨서 다음 두 턴도 이기고, 남에게 ♣가 없어서 ♣8로 시작한 턴도 이겨요.",
        HK: "이번 턴은 이기지만 ♥7이 남아요. 남에게는 ♥7보다 높은 하트가 여럿 있어서, ♥7을 내는 턴에 문 슛이 막혀요.",
        HA: "이번 턴은 이기지만 ♥7이 남아요. 남에게는 ♥7보다 높은 하트가 여럿 있어서, ♥7을 내는 턴에 문 슛이 막혀요.",
      },
    },
    {
      concept: "stop",
      answer: "H8",
      game: dealt(
        [
          "DA DK SA D7 SK C6 C2 DQ H8 D6 S9 DJ SJ",
          "D10 H5 HJ S6 HA CK H4 C10 CJ H7 C7 C5 S8",
          "C9 D3 C4 H3 HQ HK C3 S10 H10 CQ D8 S2 D4",
          "S3 S7 H2 SQ D2 CA S4 C8 D5 D9 H6 H9 S5",
        ],
        [
          "C2 CK CQ C8",
          "C5 C4 CA C6",
          "D2 DA D10 D8",
          "SA S8 S10 SQ",
          "DK H4 D4 D9",
          "SK S6 S2 S7",
          "DQ H5 D3 D5",
          "DJ HA HK H9",
          "SJ H7 HQ S5",
        ],
      ),
      lines: {
        D7: "D7 HJ H3 H6 / S9 CJ C9 S4 / H8 C10 H10 H2 / C3 S3 D6 C7",
        H8: "H8 HJ H10 H6 / CJ C9 H2 S9 / C10 C3 S4 D7 / C7 H3 S3 D6",
        D6: "D6 HJ H3 H6 / S9 CJ C9 S4 / H8 C10 H10 H2 / C3 S3 D7 C7",
        S9: "S9 HJ H3 S4 / H8 CJ H10 H6 / C9 H2 D7 C10 / C7 C3 S3 D6",
      },
      why: {
        D7: "◆는 나에게만 있어서 이겨요. 세 사람이 하트를 버리면 3점을 먹지만, ♥8이 ♥J나 ♥10에 져서 문 슛은 결국 막혀요.",
        H8: "민준이 하나뿐인 하트 ♥J로 이겨서 문 슛은 막혀요. 대신 선이 민준에게 넘어가서, 남은 ♠9와 ◆를 남이 먹는 턴에 버릴 수 있어요.",
        D6: "◆는 나에게만 있어서 이겨요. 세 사람이 하트를 버리면 3점을 먹지만, ♥8이 ♥J나 ♥10에 져서 문 슛은 결국 막혀요.",
        S9: "지호의 ♠ 두 장이 모두 더 낮아서 이겨요. 민준과 서연이 하트를 버리면 2점을 먹지만, ♥8이 ♥10에 져서 문 슛은 결국 막혀요.",
      },
    },
    {
      concept: "bare",
      answer: "H3",
      game: dealt(
        [
          "H3 DK CJ C2 HK DJ S9 H10 HA SA SK S7 D8",
          "C4 SJ D10 DA D2 H2 CA H4 CQ S3 D5 D4 S10",
          "C3 C6 C7 D6 C10 C8 H6 C9 H9 H5 H7 DQ S8",
          "S4 S2 S6 C5 D7 SQ D9 CK D3 H8 HJ HQ S5",
        ],
        [
          "C2 CA C10 CK",
          "S3 S8 S6 SA",
          "DK D10 DQ D9",
          "SK SJ H9 SQ",
          "HA H4 H7 HQ",
          "HK H2 H6 HJ",
          "DJ D5 D6 D7",
          "CJ C4 C9 C5",
          "H10 CQ H5 H8",
        ],
      ),
      lines: {
        H3: "H3 DA C8 S5 / S9 S10 C7 S4 / D4 C6 D3 D8 / S7 D2 C3 S2",
        S9: "S9 S10 C8 S5 / DA C7 D3 D8 / D4 C6 S4 S7 / D2 C3 S2 H3",
        S7: "S7 S10 C8 S5 / DA C7 D3 D8 / D4 C6 S4 S9 / D2 C3 S2 H3",
        D8: "D8 DA C8 D3 / S10 C7 S5 S9 / D4 C6 S4 S7 / D2 C3 S2 H3",
      },
      why: {
        H3: "남은 점수 카드는 내 ♥3뿐이고 남에게는 하트가 없어요. ♥3으로 시작하면 틀림없이 내가 이기고, 그 뒤 턴은 누가 이겨도 상관없어요.",
        S9: "민준의 ♠10이 이겨요. 그 뒤로 내가 이기지 못하면 하나 남은 점수 카드 ♥3을 남이 먹는 턴에 내게 돼요.",
        S7: "민준의 ♠10이 이겨요. 그 뒤로 내가 이기지 못하면 하나 남은 점수 카드 ♥3을 남이 먹는 턴에 내게 돼요.",
        D8: "민준의 ◆A가 이겨요. 그 뒤로 내가 이기지 못하면 하나 남은 점수 카드 ♥3을 남이 먹는 턴에 내게 돼요.",
      },
    },
    {
      concept: "stop",
      answer: "C4",
      game: dealt(
        [
          "D7 S4 DK D10 C4 DJ SA SK HK C2 S6 DA CK",
          "C9 CA H4 D2 H10 CQ D4 C10 HQ SQ H6 C7 CJ",
          "D3 S3 D6 HJ C6 D9 H2 S7 C8 H9 HA H8 H7",
          "D5 S5 S9 DQ S10 C5 S2 D8 H3 C3 SJ S8 H5",
        ],
        [
          "C2 CA C8 C5",
          "D2 D9 DQ DA",
          "SA SQ S7 SJ",
          "DK D4 D6 D8",
          "SK CQ S3 S10",
          "CK CJ C6 C3",
          "DJ C10 D3 D5",
          "D10 C9 HA S2",
          "HK HQ HJ H5",
        ],
      ),
      lines: {
        D7: "D7 C7 H9 H3 / S6 H10 H8 S5 / S4 H6 H7 S9 / S8 C4 H4 H2",
        S4: "S4 C7 H9 S9 / S5 S6 H10 H8 / D7 H6 H7 H3 / C4 H4 H2 S8",
        C4: "C4 C7 H9 H3 / H10 H8 S9 D7 / H6 H7 S8 S6 / H2 S5 S4 H4",
        S6: "S6 H10 H9 S5 / S4 H6 H8 S9 / S8 D7 H4 H7 / H3 C4 C7 H2",
      },
      why: {
        D7: "◆는 나에게만 있어서 이겨요. 하트를 먹지만, 뒤에 ♠4로 시작하는 턴은 지호의 ♠가 모두 더 높아서 문 슛이 막혀요.",
        S4: "지호의 ♠가 모두 더 높아서 지호가 이겨요. 지호가 ♠5로 다시 시작하면 남은 ♠6으로 이겨 하트를 먹고, 그다음 ◆7로 시작한 턴도 먹어요.",
        C4: "민준이 하나뿐인 ♣7로 이겨서, 서연과 지호가 버린 하트를 먹어요. 민준에게는 하트만 남아서 하트로 시작하고, 나는 하트가 없으니 남은 카드를 모두 버려요.",
        S6: "지호가 ♠5를 내면 내가 이겨서 하트를 먹어요. 뒤에 ♠4로 시작하는 턴은 지호의 ♠가 모두 더 높아서 문 슛이 막혀요.",
      },
    },
    {
      concept: "top",
      answer: "H10",
      game: dealt(
        [
          "S9 H10 D10 C2 HK CA CJ DK H3 D2 CK SQ HJ",
          "HA S2 H5 D4 C6 HQ D3 D6 S4 D9 C3 H4 S8",
          "H7 DA C8 C10 H2 DJ DQ S3 SJ H8 H9 H6 S6",
          "SK C4 S10 D5 D8 C5 CQ C7 C9 D7 S5 S7 SA",
        ],
        [
          "C2 C6 C10 C9",
          "S3 SA S9 S8",
          "C4 CA C3 C8",
          "DK D9 DQ D8",
          "CK HA H9 CQ",
          "HK HQ H8 SK",
          "SQ S4 SJ S10",
          "HJ H5 H7 C7",
          "CJ S2 H6 C5",
        ],
      ),
      lines: {
        H10: "H10 H4 H2 D7 / H3 D6 DA S7 / D10 D4 DJ D5 / S6 S5 D2 D3",
        D10: "D10 D6 DA D7 / DJ D5 D2 D4 / S6 S5 H10 H4 / H2 S7 H3 D3",
        H3: "H3 H4 H2 D7 / D6 DA D5 D10 / DJ S7 D2 D4 / S6 S5 H10 D3",
        D2: "D2 D6 DA D7 / DJ D5 D10 D4 / S6 S5 H10 H4 / H2 S7 H3 D3",
      },
      why: {
        H10: "남은 하트 가운데 가장 높아서 민준의 ♥4와 서연의 ♥2를 모두 먹어요. 그 뒤에는 남에게 하트가 없어서 ♥3으로 시작해도 이겨요.",
        D10: "서연의 ◆ 두 장이 모두 더 높아서 서연이 이겨요. 서연이 이어서 ◆J와 ♠6으로 시작하면 나는 이길 카드가 없어서, ♥10을 서연에게 버리게 돼요.",
        H3: "민준이 하나뿐인 하트 ♥4로 이겨서 문 슛이 바로 막혀요.",
        D2: "서연이 ◆A로 이기고, 이어서 ◆J와 ♠6으로 시작하면 나는 이길 카드가 없어요. 그러면 ♥10을 서연에게 버리게 돼요.",
      },
    },
    {
      concept: "stop",
      answer: "C6",
      game: dealt(
        [
          "H6 S9 CA SQ SA D7 D9 CK C6 HQ H3 DJ HA",
          "H7 C9 S4 C7 H4 C10 C5 D4 S7 C8 S8 C3 S2",
          "C2 H8 H9 S5 H2 D2 HJ S6 D8 D6 S3 HK S10",
          "D3 C4 D10 DQ SJ DK D5 H10 CJ DA SK H5 CQ",
        ],
        [
          "C2 CQ CA C10",
          "SA S8 S10 SK",
          "CK C9 HK CJ",
          "HA H7 HJ H10",
          "HQ H4 H9 H5",
          "SQ S7 S6 SJ",
          "DJ D4 D8 D10",
          "D9 S4 D6 DA",
          "DK D7 S2 D2",
          "D3",
        ],
      ),
      lines: {
        H6: "H6 C8 S5 / C4 C6 C5 H8 / S9 C7 S3 DQ / H3 C3 H2 D5",
        S9: "S9 C8 H8 / C4 C6 C5 H2 / H6 C7 S5 DQ / H3 C3 S3 D5",
        C6: "C6 C8 H8 / DQ S9 C7 H2 / D5 H6 C5 S5 / C4 H3 C3 S3",
        H3: "H3 C8 S5 / C4 C6 C5 H8 / S9 C7 S3 DQ / H6 C3 H2 D5",
      },
      why: {
        H6: "이번 턴은 지호가 이겨서, 버린 ♥6 때문에 문 슛이 바로 막혀요. 뒤에 지호가 ♣4로 시작하면 ♣6으로 내가 이기고, 이어지는 턴까지 점수를 더 먹게 돼요.",
        S9: "이번 턴은 지호가 이기고, 서연이 하트를 버리면 문 슛은 막혀요. 뒤에 지호가 ♣4로 시작하면 ♣6으로 내가 이기고, 이어지는 턴까지 점수를 더 먹게 돼요.",
        C6: "이번 턴은 지호가 이기고, 서연이 하트를 버리면 문 슛은 막혀요. 대신 ♣6이 없어져서 지호가 ♣4로 시작한 턴에도 나는 선이 되지 않아요. 남은 카드를 모두 버릴 수 있어요.",
        H3: "이번 턴은 지호가 이겨서, 버린 ♥3 때문에 문 슛이 바로 막혀요. 뒤에 지호가 ♣4로 시작하면 ♣6으로 내가 이기고, 이어지는 턴까지 점수를 더 먹게 돼요.",
      },
    },
    {
      concept: "lose",
      answer: "D4",
      game: dealt(
        [
          "HQ S9 C3 DJ C10 SQ S10 S6 D4 SA DQ HA H7",
          "CQ CK H10 C2 S7 D10 CA S8 D6 C9 S5 S2 D9",
          "D7 CJ D3 C5 SJ D5 H9 H4 S3 C4 H5 C8 H8",
          "C7 D2 HJ S4 DK H3 C6 H6 SK D8 DA HK H2",
        ],
        [
          "C2 CJ C7 C3",
          "D3 D2 DQ D10",
          "SA S8 SJ SK",
          "SQ S7 S3 S4",
          "DJ D9 D7 D8",
          "S10 S5 H4 C6",
          "HA H10 H9 HK",
          "HQ D6 H8 HJ",
          "C10 C9 C8 DA",
        ],
      ),
      lines: {
        S9: "S9 S2 C5 DK / H7 CA H5 H6 / D4 CK D5 H3 / C4 H2 S6 CQ",
        S6: "S6 S2 C5 DK / H7 CA H5 H6 / D4 CK D5 H3 / C4 H2 S9 CQ",
        D4: "D4 CA D5 DK / H6 H7 CK H5 / S9 S2 C5 H3 / S6 CQ C4 H2",
        H7: "H7 CA H5 H6 / D4 CK D5 DK / H3 S9 CQ C5 / H2 S6 S2 C4",
      },
      why: {
        S9: "이번 턴은 이기지만, 지호가 하나뿐인 ◆K를 버려요. 나중에 ◆4로 시작하면 서연이 ◆5로 이기고, ◆가 없어진 지호가 하트를 버려요.",
        S6: "이번 턴은 이기지만, 지호가 하나뿐인 ◆K를 버려요. 나중에 ◆4로 시작하면 서연이 ◆5로 이기고, ◆가 없어진 지호가 하트를 버려요.",
        D4: "지호가 하나뿐인 ◆K로 이기고, 하트를 버릴 수 있는 사람이 없어요. 지호에게는 하트만 남아서 하트로 시작할 수밖에 없고, 나는 가장 높은 ♥7로 이겨요. 그 뒤 내 ♠를 이길 사람도 없어요.",
        H7: "이번 턴은 이기지만 이길 하트를 먼저 써 버려요. 뒤에 ◆4로 시작하면 지호가 이기고, 남은 하트로 시작해 직접 먹어요.",
      },
    },
    {
      concept: "stop",
      answer: "H10",
      game: dealt(
        [
          "S3 DA C7 CK C5 H10 SK SQ C8 HQ D6 C10 D9",
          "S7 D10 H8 D7 S6 C6 H3 H5 CA SA H9 D4 D8",
          "S4 C3 S9 D3 H4 S10 D2 SJ HK CQ CJ D5 HA",
          "H6 H7 C4 S5 HJ S2 S8 DQ C2 H2 C9 DJ DK",
        ],
        [
          "C2 CK C6 CQ",
          "DA D10 D5 DK",
          "SK S7 SJ S8",
          "SQ S6 S10 S5",
          "C10 CA CJ C9",
          "D4 D3 DQ D6",
          "S2 S3 SA S9",
          "D7 D2 DJ D9",
          "C4 C8 H9 C3",
          "HQ H8 H4 HJ",
        ],
      ),
      lines: {
        C7: "C7 H5 HA H7 / H10 H3 HK H6 / S4 H2 C5 D8",
        C5: "C5 H5 HA H7 / H10 H3 HK H6 / S4 H2 C7 D8",
        H10: "H10 H5 HA H7 / HK H6 C7 H3 / S4 H2 C5 D8",
      },
      why: {
        C7: "♣는 나에게만 있어서 이겨요. 세 사람이 하트를 버리면 3점을 먹지만, 뒤에 ♥10이 서연의 하트에 져서 문 슛은 결국 막혀요.",
        C5: "♣는 나에게만 있어서 이겨요. 세 사람이 하트를 버리면 3점을 먹지만, 뒤에 ♥10이 서연의 하트에 져서 문 슛은 결국 막혀요.",
        H10: "서연의 하트 두 장이 모두 더 높아서 문 슛은 막혀요. 대신 선이 서연에게 넘어가고, 남은 ♣7과 ♣5는 남이 먹는 턴에 버릴 수 있어요.",
      },
    },
  ],
};
