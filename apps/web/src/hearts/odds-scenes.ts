/*
 * 하트 중급 3 「♠Q와 남은 카드의 확률」의 판. 중수 컴퓨터끼리 처음부터 둔 판에서 골라 묻는 턴의 내 차례까지 적었다. 한 판은 한 문제에만
 * 쓴다. 주석은 고를 때 쓴 게임 번호(시드)와 몇째 판인지다. 「내가 넘긴 석 장만 따로 골랐다」는 판은 내가 가장 높은 카드를 남기고 그 무늬의
 * 다음 석 장을 넘겼고, 나머지는 모두 컴퓨터가 두었다.
 */
import type { HeartsGame } from "./hearts-record";

/** 설명 쪽이 쓰는 판 */
export const ODDS_EXAMPLES = {
  /** 10번 게임 4판. 사람마다 남은 장수가 다르다 */
  cells: {
    direction: "none",
    hands: [
      "C6 CQ D2 D3 D9 DJ DA S5 S7 H3 H4 H8 HJ",
      "C4 C8 C9 D8 DQ DK S2 S4 SJ SK H2 H6 HA",
      "C3 C10 CJ CA D4 D7 D10 S3 S8 SQ SA H5 H7",
      "C2 C5 C7 CK D5 D6 S6 S9 S10 H9 H10 HQ HK",
    ],
    tricks: [
      "C2 CQ C9 CJ",
      "S5 S4 S3 S10",
      "S6 S7 S2 SA",
      "C3 CK C6 C8",
      "S9 HJ SJ S8",
      "C4 CA C7 H8",
      "D4 D6 D3 DK",
      "D8 D7 D5 D2",
      "DQ D10 HK DJ",
      "H2 H5 H9 H4",
      "H10",
    ],
  },
  /** 1152번 게임 2판. 넘긴 석 장 가운데 ♣A는 나왔고 ◆K·◆Q는 지호 손에 있다 */
  passed: {
    direction: "right",
    hands: [
      "C2 C3 C4 C6 C10 CA D5 DQ DK S3 S4 S5 H6",
      "C7 C9 CK D4 D8 D10 DA S8 SK H3 H5 H8 HK",
      "C5 C8 D6 D7 DJ S6 S9 S10 SJ SQ H7 HQ HA",
      "CJ CQ D2 D3 D9 S2 S7 SA H2 H4 H9 H10 HJ",
    ],
    passes: ["CA DK DQ", "SK HK DA", "HA HQ SJ", "SA CQ HJ"],
    tricks: [
      "C2 CK CQ CJ",
      "S8 S6 S7 S5",
      "SJ S10 S2 S4",
      "D4 DJ D9 D5",
      "C5 CA C10 C9",
      "D2 DA D10 D7",
      "C3 C7 C8 H10",
      "D6 D3 SK D8",
      "H3 H7 H4",
    ],
  },
  /** 51번 게임 4판. 민준에게 ◆가 없다 */
  empty: {
    direction: "none",
    hands: [
      "C4 CJ D2 D4 D5 D6 D8 DQ DK S4 HJ HQ HK",
      "C2 C5 C8 C9 S2 S5 S9 SK H4 H5 H6 H8 H9",
      "C6 C7 C10 CK D3 D7 D10 DJ DA S3 S6 H3 H7",
      "C3 CQ CA D9 S7 S8 S10 SJ SQ SA H2 H10 HA",
    ],
    tricks: [
      "C2 CK CQ CJ",
      "S3 SA S4 SK",
      "C3 C4 C9 C7",
      "S2 S6 SJ HK",
      "D9 D8 H9 D7",
      "CA HQ C8 C10",
      "H2 HJ H8 H7",
    ],
  },
  /** 38번 게임 4판. 못 본 ♠는 ♠Q와 ♠K·♠J */
  alone: {
    direction: "none",
    hands: [
      "C3 C6 C8 D6 D7 D10 DJ S3 S4 S7 SA H3 H8",
      "C5 C9 C10 CJ CQ D3 D5 D8 S2 S9 SK H2 H4",
      "C2 C4 D2 D9 DQ S5 S8 SJ SQ H6 H9 H10 HJ",
      "C7 CK CA D4 DK DA S6 S10 H5 H7 HQ HK HA",
    ],
    tricks: ["C2 CA C8 CQ", "S6 S4 S2 S5", "S10 S7 S9 S8", "D4 DJ D8 D9"],
  },
  /** 2634번 게임 4판. 내 ♣A와 ◆A보다 높은 못 본 카드가 없고, 못 본 ♣는 6장, ◆는 4장 */
  compare: {
    direction: "none",
    hands: [
      "C2 C8 CQ CA D5 D8 DA S6 S10 H4 H5 H8 HA",
      "C9 CJ D2 D6 D7 D9 DQ S4 S5 SQ H7 H9 HJ",
      "C5 C6 D3 D4 DK S7 S8 SJ SA H3 H6 H10 HQ",
      "C3 C4 C7 C10 CK D10 DJ S2 S3 S9 SK H2 HK",
    ],
    tricks: ["C2 CJ C6 C10", "D2 DK DJ D8", "D3 D10 D5 D9", "S2 S10 S5 S8"],
  },
  /** 9096번 게임 4판. 지호에게 ♣가 없다. 못 본 ♣는 8장, ◆는 5장 */
  compareVoid: {
    direction: "none",
    hands: [
      "C7 CJ CA D3 D4 D5 DQ DK S6 SJ SA H8 H9",
      "C2 C4 C5 C6 C8 CK DJ DA S2 S5 S7 H2 H6",
      "C3 C9 C10 CQ D7 D10 S9 S10 SQ H7 H10 HJ HK",
      "D2 D6 D8 D9 S3 S4 S8 SK H3 H4 H5 HQ HA",
    ],
    tricks: ["C2 CQ SK CJ", "D7 D6 D5 DA", "S2 S10 S8 S6", "S9 S4 SA S7"],
  },
  /** 1624번 게임 1판. 내가 넘긴 석 장만 따로 골랐다. 못 본 ♣와 ◆가 4장씩이고, 그중 ♣ 3장은 내가 넘긴 것 */
  compareKept: {
    direction: "left",
    hands: [
      "C6 C7 C8 CK D9 D10 DA S8 SA H7 H10 HJ HQ",
      "C4 C9 CJ D2 D4 DJ S2 S5 SJ SQ SK H4 HK",
      "C2 C10 D5 D6 DQ DK S3 S6 S9 S10 H2 H9 HA",
      "C3 C5 CQ CA D3 D7 D8 S4 S7 H3 H5 H6 H8",
    ],
    passes: ["C8 C7 C6", "SQ SK HK", "HA DK DQ", "CA CQ H8"],
    tricks: [
      "C2 C5 CA CJ",
      "S8 S5 S6 S7",
      "D9 D4 D6 D8",
      "D10 D2 D5 D7",
      "CQ C9 C10 C3",
    ],
  },
} satisfies Record<string, HeartsGame>;

/** 문제의 판 */
export const ODDS_GAMES = {
  // 29번 게임 4판 12턴
  sizeA: {
    direction: "none",
    hands: [
      "C4 C7 C8 D2 D7 D10 S2 S3 S5 S8 SJ H5 H10",
      "C3 C6 CK D4 D8 D9 DQ S6 S10 H3 H4 H7 HA",
      "C5 CJ CQ D3 D5 DJ S4 S7 S9 SQ H2 HJ HK",
      "C2 C9 C10 CA D6 DK DA SK SA H6 H8 H9 HQ",
    ],
    tricks: [
      "C2 C8 C6 C5",
      "S2 S10 S9 SA",
      "D6 D2 D4 D5",
      "C9 C7 C3 CQ",
      "D3 DA D10 DQ",
      "C10 C4 CK CJ",
      "S6 S4 SK SJ",
      "DK D7 D9 DJ",
      "CA H10 HA SQ",
      "H6 H5 H4 H2",
      "H8 S8 H7 HK",
      "S7 HQ",
    ],
  },
  // 28번 게임 4판 10턴
  sizeB: {
    direction: "none",
    hands: [
      "C4 C9 CK D4 D6 D7 D10 DJ DQ S2 S3 S6 H7",
      "C7 C10 CA D3 DK S4 S9 S10 H3 H4 H5 H8 H9",
      "C2 C3 C5 C8 D2 D8 S5 S7 S8 SJ H6 HQ HK",
      "C6 CJ CQ D5 D9 DA SQ SK SA H2 H10 HJ HA",
    ],
    tricks: [
      "C2 CQ C9 C10",
      "D5 D4 D3 D2",
      "C6 C4 CA C8",
      "S4 SJ SA S6",
      "D9 D7 DK D8",
      "S9 S8 SK S3",
      "CJ CK C7 C5",
      "S2 S10 S7 SQ",
      "DA DQ H9 HK",
      "H2",
    ],
  },
  // 266번 게임 3판 8턴
  kept: {
    direction: "across",
    hands: [
      "C4 C7 CK D2 D9 S6 S10 H3 H4 H7 H10 HQ HK",
      "C6 CJ D6 DQ DK DA S5 S8 SQ H2 H8 HJ HA",
      "C2 C3 C5 CQ CA D3 D5 D7 D10 S3 S4 S7 H5",
      "C8 C9 C10 D4 D8 DJ S2 S9 SJ SK SA H6 H9",
    ],
    passes: ["HK HQ CK", "SQ HA DA", "CA CQ D10", "SJ DJ C10"],
    tricks: [
      "C2 C9 C7 C6",
      "S2 S10 S8 S7",
      "S6 S5 S4 SA",
      "D4 D2 DK D7",
      "SJ S3 S9 H10",
      "D6 D5 DA D10",
      "D8 D9 DQ D3",
      "C10 C5 C8",
    ],
  },
  // 22번 게임 1판 6턴
  gone: {
    direction: "left",
    hands: [
      "C2 C7 CJ D2 D3 D4 D7 DJ SJ H4 H7 H9 HJ",
      "C4 C6 C10 CQ D5 DQ DA S4 S8 H3 H5 HQ HK",
      "C3 C8 C9 CK D8 D10 DK S3 S5 S10 H2 H10 HA",
      "C5 CA D6 D9 S2 S6 S7 S9 SQ SK SA H6 H8",
    ],
    passes: ["HJ SJ DJ", "HK DA HQ", "HA CK DK", "SK SA CA"],
    tricks: [
      "C2 CQ C9 C5",
      "S4 S3 S2 SA",
      "D2 DQ D10 D9",
      "S8 S5 S7 SK",
      "D3 DJ D8 D6",
      "SJ S10 S9",
    ],
  },
  // 44번 게임 4판 7턴
  void: {
    direction: "none",
    hands: [
      "C5 C6 C7 CQ D2 D5 D8 D10 DK S2 S8 H3 H6",
      "C4 CK CA D3 D4 D6 D7 S6 H2 H4 H7 H10 HK",
      "C2 C8 C9 C10 D9 DJ S3 S4 S9 SJ SK H5 H8",
      "C3 CJ DQ DA S5 S7 S10 SQ SA H9 HJ HQ HA",
    ],
    tricks: [
      "C2 CJ C7 C4",
      "C3 CQ CA C10",
      "S6 S4 S5 S2",
      "D3 DJ DA DK",
      "S7 S8 HK S3",
      "D2 D7 D9 DQ",
      "H9",
    ],
  },
  // 500번 게임 4판 10턴
  filled: {
    direction: "none",
    hands: [
      "C6 C10 CK D2 D8 D10 DK S3 S5 H7 H9 HJ HA",
      "C2 C4 C7 DQ DA S2 S9 S10 SQ SA H8 H10 HK",
      "CJ CQ CA D4 DJ S6 SJ SK H3 H4 H5 H6 HQ",
      "C3 C5 C8 C9 D3 D5 D6 D7 D9 S4 S7 S8 H2",
    ],
    tricks: [
      "C2 CA C9 CK",
      "D4 D3 D2 DA",
      "S2 SK S8 S5",
      "S6 S4 S3 SA",
      "C4 CQ C8 C10",
      "SJ S7 HA S10",
      "DJ D9 D10 DQ",
      "C7 CJ C5 C6",
      "H3 H2 H7 HK",
      "H8 H6 C3",
    ],
  },
  // 20번 게임 4판 4턴
  noneA: {
    direction: "none",
    hands: [
      "C6 C8 C9 C10 CJ D4 DA S4 S5 S8 H2 H6 H7",
      "C2 C5 D2 D3 D5 D9 DK S3 S7 SJ SQ SA H3",
      "C4 CQ CA D6 D7 D8 S2 S9 H4 H5 H10 HJ HQ",
      "C3 C7 CK D10 DJ DQ S6 S10 SK H8 H9 HK HA",
    ],
    tricks: ["C2 CA CK CJ", "S2 SK S8 SQ", "C3 C10 C5 C4"],
  },
  // 1번 게임 2판 11턴
  noneB: {
    direction: "right",
    hands: [
      "CJ CQ D2 D6 D8 DK DA S2 S8 S10 SJ H10 HA",
      "C4 C8 C9 D4 D5 DJ S4 S9 SA H2 H3 H6 HK",
      "C6 C10 CK D7 D10 DQ S5 S7 SQ SK H4 H5 H9",
      "C2 C3 C5 C7 CA D3 D9 S3 S6 H7 H8 HJ HQ",
    ],
    passes: ["HA DA CQ", "SA HK DJ", "SQ SK CK", "HQ CA HJ"],
    tricks: [
      "C2 CJ C9 C10",
      "D2 D5 DQ D9",
      "S5 S3 S2 S4",
      "S7 S6 SA SK",
      "S8 S9 HQ HA",
      "C4 CA CQ HK",
      "D7 D3 D6 D4",
      "D10 DA DK SQ",
      "H7 H10 H6 H9",
      "D8 H3 HJ H8",
    ],
  },
  // 60번 게임 4판 10턴
  two: {
    direction: "none",
    hands: [
      "C2 C9 CQ D3 D8 DJ DA S9 SA H2 H4 H5 HQ",
      "C3 C8 CK D2 D4 D9 S2 S3 S4 S6 S8 H9 HK",
      "C5 C6 C7 D6 D7 DK S5 S7 SJ H3 H6 HJ HA",
      "C4 C10 CJ CA D5 D10 DQ S10 SQ SK H7 H8 H10",
    ],
    tricks: [
      "C2 CK C7 CJ",
      "S2 SJ S10 S9",
      "S5 SK SA S8",
      "D3 D2 DK DQ",
      "S7 SQ HQ S6",
      "C4 CQ C8 C6",
      "D8 D4 D7 D5",
      "C9 C3 C5 CA",
      "D10 DA D9 D6",
    ],
  },
  // 1번 게임 4판 5턴
  gather: {
    direction: "none",
    hands: [
      "C2 C6 C8 C10 D4 S6 S7 S9 S10 SK H6 H10 HK",
      "C4 C7 CA D3 D8 D10 DQ S8 SQ H2 H4 H7 H8",
      "C3 C9 CJ CQ D5 D7 D9 DK S2 S5 H5 H9 HA",
      "C5 CK D2 D6 DJ DA S3 S4 SJ SA H3 HJ HQ",
    ],
    tricks: [
      "C2 CA CQ CK",
      "D3 DK DJ D4",
      "S2 SA SK SQ",
      "D2 HK D8 D7",
      "C4 C3 C5",
    ],
  },
  // 206번 게임 4판 9턴
  apart: {
    direction: "none",
    hands: [
      "C2 C6 C8 C9 D4 D6 S6 SA H4 H6 H7 H9 HJ",
      "C4 C5 D7 D8 D10 DJ S8 S9 SJ SK H2 HK HA",
      "C3 C10 CJ CK D3 D5 DK DA S4 S5 SQ H8 H10",
      "C7 CQ CA D2 D9 DQ S2 S3 S7 S10 H3 H5 HQ",
    ],
    tricks: [
      "C2 C5 C3 CA",
      "S2 SA SK SQ",
      "D4 DJ D5 D9",
      "C4 CK CQ C9",
      "D3 D2 D6 D10",
      "D7 DA DQ HJ",
      "S4 S3 S6 SJ",
      "S8 S5 S7 H9",
      "H2 H8 H5",
    ],
  },
  // 4번 게임 4판 4턴
  pair: {
    direction: "none",
    hands: [
      "C7 C9 CJ CK D8 DJ DA S7 S9 H7 H8 H10 HA",
      "C2 C3 C6 CQ CA D5 D7 D9 S2 SJ SQ SA HK",
      "C4 C10 D3 D6 D10 DQ S3 S4 S5 S6 SK H3 H9",
      "C5 C8 D2 D4 DK S8 S10 H2 H4 H5 H6 HJ HQ",
    ],
    tricks: ["C2 C10 C8 C9", "S3 S10 S9 S2", "S8 S7 SA SK", "C3 C4 C5"],
  },
  // 120번 게임 4판 6턴
  forcedA: {
    direction: "none",
    hands: [
      "C4 CJ DQ DK DA S2 S3 S5 S10 SJ H9 HJ HA",
      "C2 C5 C6 C9 D5 D6 D8 DJ S6 S8 SK H4 H7",
      "C3 C10 D2 D3 D4 D7 D10 S4 S9 H3 H6 H8 HQ",
      "C7 C8 CQ CK CA D9 S7 SQ SA H2 H5 H10 HK",
    ],
    tricks: [
      "C2 C10 C8 C4",
      "S4 SA SJ SK",
      "C7 CJ C9 C3",
      "S2 S8 S9 S7",
      "D2 D9 DA DJ",
    ],
  },
  // 65번 게임 4판 4턴
  forcedB: {
    direction: "none",
    hands: [
      "C5 C6 CA D4 DA S2 S4 S9 SK SA H10 HJ HQ",
      "C2 C4 C8 D3 D8 D10 DQ S5 H3 H7 H8 H9 HK",
      "C3 C7 C10 CJ CK D9 DK S3 S8 S10 H2 H6 HA",
      "C9 CQ D2 D5 D6 D7 DJ S6 S7 SJ SQ H4 H5",
    ],
    tricks: ["C2 CK CQ C6", "S3 SJ S9 S5", "D2 DA DQ DK"],
  },
  // 카드를 견주는 네 판은 견주는 두 카드 모두 그 무늬의 못 본 카드보다 높다(그 턴은 꼭 내가 먹는다)
  // 741번 게임 4판 6턴
  dumpA: {
    direction: "none",
    hands: [
      "C3 C8 C9 CQ CA D10 DQ DK DA S6 S7 H4 H8",
      "C2 CJ D5 D7 D8 S9 SQ SK SA H9 HJ HK HA",
      "C6 C7 C10 D2 D3 D4 S3 S5 S8 S10 H6 H7 HQ",
      "C4 C5 CK D6 D9 DJ S2 S4 SJ H2 H3 H5 H10",
    ],
    tricks: [
      "C2 C10 C5 C9",
      "S3 S2 S7 SA",
      "D5 D4 DJ D10",
      "S4 S6 SK S10",
      "D7 D3 D6 DA",
    ],
  },
  // 2284번 게임 4판 6턴
  dumpB: {
    direction: "none",
    hands: [
      "C9 CQ CK CA D2 D8 D10 DA S8 S9 SK H5 H6",
      "C3 C6 C8 C10 DJ DK S3 SJ SQ SA H3 H7 H10",
      "C4 C5 CJ D9 DQ S2 S4 S10 H2 H9 HJ HQ HK",
      "C2 C7 D3 D4 D5 D6 D7 S5 S6 S7 H4 H8 HA",
    ],
    tricks: [
      "C2 CA C10 CJ",
      "D2 DK DQ D7",
      "S3 S2 S7 SK",
      "S8 SA S10 S6",
      "C3 C5 C7 CK",
    ],
  },
  // 8777번 게임 4판 6턴
  dumpVoid: {
    direction: "none",
    hands: [
      "C4 CK CA DQ DK DA S3 S8 SJ SA H7 H8 H10",
      "D3 D8 DJ S4 S5 SK H2 H3 H4 H5 H9 HQ HK",
      "C2 C3 C5 C6 C9 C10 CJ D2 D6 S2 S7 S9 HJ",
      "C7 C8 CQ D4 D5 D7 D9 D10 S6 S10 SQ H6 HA",
    ],
    tricks: [
      "C2 CQ C4 SK",
      "D4 DA DJ D6",
      "S3 S5 S2 S10",
      "D5 DK D8 D2",
      "S8 S4 S7 S6",
    ],
  },
  // 4283번 게임 1판 7턴. 내가 넘긴 석 장만 따로 골랐다
  dumpKept: {
    direction: "left",
    hands: [
      "C3 D4 D6 D7 D10 DJ DQ DA SJ SA H4 H7 HJ",
      "C2 C7 C9 D3 D5 D9 S6 S7 S8 S9 S10 H5 HK",
      "C4 C5 C8 C10 CQ D2 S5 SQ H2 H9 H10 HQ HA",
      "C6 CJ CK CA D8 DK S2 S3 S4 SK H3 H6 H8",
    ],
    passes: ["DQ DJ D10", "HK S10 S9", "SQ HA HQ", "DK CA CK"],
    tricks: [
      "C2 CQ CJ C3",
      "S5 S4 SA S8",
      "SJ S7 S10 S3",
      "D4 D3 D2 D8",
      "S2 HJ S6 S9",
      "C4 C6 CA C9",
    ],
  },
} satisfies Record<string, HeartsGame>;
