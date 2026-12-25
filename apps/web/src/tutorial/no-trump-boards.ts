/*
 * 마이티 고급 3 「노기루다·노프렌드·런」(no-trump-lessons.ts)에서 다섯 손을 보이는 판. 판과 풀이 표의 꼴은 고급 1(endgame-lessons.ts)과
 * 같다. 컴퓨터끼리 둔 판에서 골랐고, 정답이 하나인지는 시험이 끝까지 읽어 확인한다. `run`이 붙은 판은 지금까지 나온 점수 카드를 모두
 * 여당이 얻어서, 공약이 아니라 런을 다툰다.
 */
import type { EndExample, EndScene } from "./endgame-lessons";
import type { JokerPlayDetour } from "./joker-play-boards";

/**
 * 다섯 손을 보이는 문제가 가르치는 개념. 문제마다 하나이고, 그 개념만 모르는 풀이는 틀린다(no-trump-ideas-suite.ts).
 * 간이 없어 이기는 낮은 카드, 먼저 지고 선을 되찾기, 주공에게 없는 무늬로 이어 가기, 런 하기, 런 막기
 */
export type NoTrumpConcept = "long" | "back" | "away" | "run" | "stop";

export interface NoTrumpProblem extends EndScene {
  concept: NoTrumpConcept;
  answer: string;
  /** 카드마다 그렇게 되는 까닭. 몇 장을 얻는지는 뒤에 셈해 붙인다 */
  why: Record<string, string>;
  /** 까닭 안에서 「누가 다르게 냈다면」을 말하는 글과 그 수순. 시험이 이 글만 이 수순과 견준다 */
  detours?: Record<string, readonly JokerPlayDetour[]>;
}

/** 설명 쪽마다 바로 뒤에 두는 문제 */
export const NO_TRUMP_PROBLEMS: Record<
  NoTrumpConcept,
  readonly NoTrumpProblem[]
> = {
  long: [
    {
      concept: "long",
      answer: "CJ",
      game: {
        hands: [
          "DA D5 JK DQ HK D3 C6 HA D8 C5",
          "H10 S8 C8 DK CQ D10 SQ H5 C3 SK",
          "SJ D6 HQ H3 H2 D4 S5 CK C4 CA",
          "H6 C2 H9 S10 S4 S9 S6 C7 H7 C9",
          "D7 H8 C10 H4 S7 S2 DJ S3 D9 HJ",
        ],
        kitty: "D2 CJ SA",
        declarer: 0,
        goal: "NT13",
        buried: "D2 D3 D5",
        friend: "CA",
        tricks: [
          "DA D10 D4 C2 D7",
          "HA H5 HQ H6 H4",
          "JK>C C3 CK C7 C10",
          "C5 C8 CA C9 S2",
          "H2 H7 H8 HK H10",
          "C6 CQ C4 S10 DJ",
          "S8 SJ S4 S3 SA",
        ],
      },
      lines: {
        DQ: "DQ DK D6 S6 D9 / SQ S5 S9 S7 D8 / SK H3 H9 HJ CJ",
        D8: "D8 DK D6 S6 D9 / SQ S5 S9 S7 CJ / SK H3 H9 HJ DQ",
        CJ: "CJ SQ H3 S6 S7 / D8 DK D6 H9 D9 / SK S5 S9 HJ DQ",
      },
      why: {
        CJ: "♣는 나에게만 남았고 간을 칠 사람도 없어서 ♣J가 이겨요. 이 턴에 두 장을 얻어서 공약을 채워요. 뒤의 두 턴은 져도 돼요.",
        DQ: "민준의 ◆K에 져요. 다음 턴부터는 민준이 ♠로 이어 가서, 남긴 ♣J는 이길 기회가 없어요.",
        D8: "민준의 ◆K에 져요. 선을 되찾을 카드가 없어서 남긴 ♣J는 이길 기회가 없어요.",
      },
    },
    {
      concept: "long",
      answer: "D8",
      game: {
        hands: [
          "DA DK CA D8 S9 D3 D7 SA S7 D4",
          "HJ JK C2 S10 SJ DJ S4 D9 HA SQ",
          "D2 C7 D5 H5 C4 CJ D10 H8 S2 H7",
          "HQ H9 C9 S5 CK H4 CQ DQ H10 H3",
          "C6 C10 H6 SK S3 S6 C3 C5 HK S8",
        ],
        kitty: "C8 D6 H2",
        declarer: 0,
        goal: "NT16",
        buried: "H2 D3 D4",
        friend: "JK",
        tricks: [
          "DA DJ D2 DQ S3",
          "CA C2 C4 C9 C3",
          "D6 D9 D10 H3 C5",
          "S2 S5 S6 S7 S4",
          "D7 JK D5 H4 C6",
          "HA H5 H9 H6 DK",
          "S10 C7 H10 SK SA",
        ],
      },
      lines: {
        D8: "D8 HJ H7 HQ S8 / S9 SJ H8 CQ C10 / SQ CJ CK HK C8",
        S9: "S9 SJ H7 HQ S8 / SQ H8 CQ C10 D8 / HJ CJ CK HK C8",
        C8: "C8 HJ CJ CQ C10 / CK S8 D8 SJ H7 / HQ HK S9 SQ H8",
      },
      why: {
        D8: "◆는 나에게만 남아서 ◆8이 이겨요. 다음 턴에 ♠9를 내면 프렌드인 민준이 ♠J로 이겨요. 마지막 턴도 민준이 ♠Q로 이겨요.",
        S9: "이 턴은 민준이 ♠J로 이겨요. 그 뒤로는 내가 선이 되지 못해서 남긴 ◆8이 이길 기회가 없어요. 마지막 턴은 하린이 ♥K로 이겨서 네 장을 가져가요.",
        C8: "지호가 ♣Q로 이겨서 네 장을 가져가요. 그 뒤로는 내가 선이 되지 못해서 남긴 ◆8이 이길 기회가 없어요.",
      },
    },
  ],
  back: [
    {
      concept: "back",
      answer: "D7",
      game: {
        hands: [
          "D2 DJ CA D4 CK DA SA D7 H5 S3",
          "CJ H6 D5 S8 D8 CQ S2 HK HJ C5",
          "D3 H9 D9 C6 C9 DK SJ C3 H7 H2",
          "D10 H10 H8 HA C10 C8 JK S9 C7 S5",
          "HQ C4 H4 S7 H3 S6 DQ SQ D6 C2",
        ],
        kitty: "S4 SK S10",
        declarer: 0,
        goal: "NT14",
        buried: "D2 S3 D4",
        friend: "JK",
        tricks: [
          "CA C5 C3 C10 C2",
          "DA D5 D3 JK D6",
          "HA H3 H5 H6 H2",
          "S5 S6 S10 S2 SJ",
          "C6 C7 C4 CK CJ",
          "S4 S8 DK S9 SQ",
          "S7 SK D8 H7 D10",
        ],
      },
      lines: {
        DJ: "DJ HJ D9 H8 DQ / H4 SA HK H9 H10 / D7 CQ C9 C8 HQ",
        SA: "SA HJ H9 H10 H4 / D7 CQ D9 H8 DQ / HQ DJ HK C9 C8",
        D7: "D7 HJ D9 H8 DQ / H4 SA HK H9 H10 / DJ CQ C9 C8 HQ",
      },
      why: {
        D7: "이 턴은 하린이 ◆Q로 이겨요. 이제 ◆는 나에게만 남아요. 다음 턴에 마이티로 선을 되찾고, 마지막 턴은 ◆J로 이겨요.",
        DJ: "하린의 ◆Q가 나오는 것은 같지만, 점수 카드인 ◆J까지 하린이 가져가요. 다음 턴에 마이티로 선을 되찾고 마지막 턴을 ◆7로 이겨도 한 장이 모자라요.",
        SA: "마이티로 먼저 이기면 선을 되찾을 카드가 없어요. 다음 턴은 하린이 ◆Q로 이기고, 마지막 턴은 민준이 ♥K로 이겨요.",
      },
    },
    {
      concept: "back",
      answer: "CK",
      game: {
        hands: [
          "S7 HK H8 SA HA SK S10 S9 H3 SJ",
          "DJ C10 H7 H2 CJ D5 D6 S6 CA C8",
          "H4 H9 D4 SQ H6 C9 S3 H5 D8 D10",
          "DQ C7 C3 H10 CQ HQ DK DA C6 S8",
          "D2 S5 C2 S2 C5 S4 D3 JK D7 HJ",
        ],
        kitty: "D9 CK C4",
        declarer: 0,
        goal: "NT14",
        buried: "H3 C4 S7",
        friend: "JK",
        tricks: [
          "HA H2 H4 H10 HJ",
          "H8 H7 H9 HQ JK",
          "D2 D9 DJ D10 DQ",
          "S8 S2 S9 S6 SQ",
          "S3 CQ S4 S10 D5",
          "SJ D6 D4 C3 S5",
          "HK C8 H5 C6 C2",
        ],
      },
      lines: {
        SA: "SA C10 H6 C7 D3 / SK CJ D8 DK C5 / CK CA C9 DA D7",
        SK: "SK C10 H6 C7 D3 / CK CA C9 DK C5 / CJ D8 DA D7 SA",
        CK: "CK CA C9 C7 C5 / C10 H6 DK D3 SA / SK CJ D8 DA D7",
      },
      why: {
        CK: "♣K는 언제 내도 민준의 ♣A에 져요. 지금 내면 지호가 ♣7을 따라 내야 해서 점수 카드를 싣지 못해요. 다음 턴에 마이티로 선을 되찾고, 마지막 턴은 ♠K로 이겨서 세 장을 얻어요.",
        SA: "이 턴은 이겨요. 하지만 마지막 턴에 ♣K를 내면 지호가 ◆A까지 실어서 세 장을 빼앗겨요. 다음 턴에 ♣K를 내면 선을 되찾을 카드가 없어서, 남긴 ♠K는 이길 기회가 없어요.",
        SK: "이 턴은 이겨요. 다음 턴에는 ♣K가 져요. 이번에는 지호가 ◆K를 실을 수 있어서 세 장을 빼앗겨요. 마지막 턴을 마이티로 이겨도 한 장이 모자라요.",
      },
      detours: {
        SA: [
          {
            text: "다음 턴에 ♣K를 내면 선을 되찾을 카드가 없어서, 남긴 ♠K는 이길 기회가 없어요.",
            line: "SA C10 H6 C7 D3 / CK CA C9 DK C5 / CJ D8 DA D7 SK",
          },
        ],
      },
    },
  ],
  away: [
    {
      concept: "away",
      answer: "DJ",
      game: {
        hands: [
          "C9 SJ C8 DJ C2 D8 S4 D6 C4 SK",
          "CQ H10 HJ D9 D5 HK DQ D10 S9 D3",
          "C7 HQ H7 C6 C10 S3 H6 C3 D7 H3",
          "S5 H8 S7 S6 CA CJ HA D4 H5 H4",
          "D2 H9 DA DK CK SA S2 S10 SQ S8",
        ],
        kitty: "H2 JK C5",
        declarer: 4,
        goal: "NT13",
        buried: "D2 S2 H2",
        friend: "HA",
        tricks: [
          "DA D6 D3 D7 D4",
          "JK>S S4 S9 S3 S5",
          "C5 C8 CQ C3 CA",
          "HA H9 C2 H10 H3",
          "H4 S8 C4 HJ H6",
          "D5 C10 H5 DK D8",
          "S10 SJ D10 HQ S6",
        ],
      },
      lines: {
        C9: "C9 D9 C6 CJ CK / SA SK DQ C7 S7 / SQ DJ HK H7 H8",
        DJ: "DJ DQ C6 S7 SQ / D9 C7 H8 SA C9 / CK SK HK H7 CJ",
        SK: "SK D9 C6 S7 SA / SQ C9 DQ C7 H8 / CK DJ HK H7 CJ",
      },
      why: {
        DJ: "◆는 주공에게 없어요. 같은 야당인 민준이 ◆Q로 이겨서 세 장을 얻어요. 이제 남은 점수 카드는 다섯 장뿐이라, 뒤의 두 턴을 모두 이겨도 여당은 한 장이 모자라요. 주공인 하린이 마이티로 이 턴을 이기면, 마지막 턴에 하린의 ♠Q를 내가 남긴 ♠K로 이겨요.",
        C9: "주공인 하린이 ♣K로 이겨요. 뒤의 두 턴도 하린이 마이티와 ♠Q로 이겨요.",
        SK: "주공인 하린이 마이티로 이겨요. ♠7까지 나와서 이제 ♠는 하린에게만 남아요. 뒤의 두 턴도 하린이 ♠Q와 ♣K로 이겨요.",
      },
      detours: {
        DJ: [
          {
            text: "주공인 하린이 마이티로 이 턴을 이기면, 마지막 턴에 하린의 ♠Q를 내가 남긴 ♠K로 이겨요.",
            line: "DJ DQ C6 S7 SA / CK C9 D9 C7 CJ / SQ SK HK H7 H8",
          },
        ],
      },
    },
    {
      concept: "away",
      answer: "S6",
      game: {
        hands: [
          "S6 CJ D10 C2 CA D6 C10 S4 H3 D3",
          "H8 DJ DQ HK H10 C9 SK D9 DA DK",
          "C8 H5 HJ S7 JK CK SQ S3 S8 S2",
          "C6 D2 C4 H9 H4 S9 S5 SJ D8 S10",
          "D4 C7 CQ H7 H2 HA SA D7 H6 C5",
        ],
        kitty: "HQ D5 C3",
        declarer: 1,
        goal: "NT13",
        buried: "D5 H8 C9",
        friend: "SA",
        tricks: [
          "C3! JK C4 C5 C10",
          "S4 SK S2 S5 SA",
          "HA H3 H10 H5 H4",
          "H2 C2 HQ HJ H9",
          "DA S3 D2 D4 D3",
          "D9 S7 D8 D7 D10",
          "CA DJ CK C6 C7",
        ],
      },
      lines: {
        S6: "S6 DQ SQ S9 H6 / S8 S10 H7 D6 HK / SJ CQ CJ DK C8",
        CJ: "CJ DQ C8 S9 CQ / H6 S6 HK S8 S10 / DK SQ SJ H7 D6",
        D6: "D6 DQ C8 S9 H6 / HK S8 S10 H7 S6 / DK SQ SJ CQ CJ",
      },
      why: {
        S6: "♠는 주공에게 없어요. 같은 야당인 서연이 ♠Q로 이겨요. 다음 턴에 서연이 ♠8을 내면 지호가 ♠10으로 이기고, 마지막 턴도 지호가 ♠J로 이겨요.",
        CJ: "♣는 주공에게 없지만, 프렌드인 하린이 ♣Q로 이겨요. 다음 턴은 하린의 ♥6을 주공인 민준이 ♥K로 이기고, 마지막 턴도 민준이 ◆K로 이겨요.",
        D6: "주공인 민준이 ◆Q로 이겨요. 뒤의 두 턴도 민준이 ♥K와 ◆K로 이겨요.",
      },
    },
  ],
  run: [
    {
      concept: "run",
      run: true,
      answer: "H7",
      game: {
        hands: [
          "S10 D8 H7 C2 S5 HK DJ D4 DA C3",
          "H8 C7 C5 C9 H3 CQ H4 C6 C4 D3",
          "S2 S6 CA SK D6 HJ CJ SJ H10 D7",
          "HQ SQ C8 CK S4 C10 S7 H2 D9 S9",
          "D2 S3 D5 S8 JK SA DK H5 DQ D10",
        ],
        kitty: "H6 HA H9",
        declarer: 4,
        goal: "D16",
        buried: "S3 H5 H6",
        friend: "DA",
        tricks: [
          "HA HK H3 H10 H2",
          "JK>D DJ D3 D6 D9",
          "D2 D4 H4 D7 S4",
          "S2 S7 S8 S5 C4",
          "D5 D8 C5 S6 C8",
          "C2 C6 CJ CK D10",
          "DQ DA C7 HJ S9",
        ],
      },
      lines: {
        S10: "S10 H8 SJ SQ SA / H9 H7 CQ SK HQ / C10 DK C3 C9 CA",
        H7: "H7 H8 SJ HQ SA / H9 C3 C9 SK C10 / DK S10 CQ CA SQ",
        C3: "C3 C9 CA C10 H9 / SJ SQ SA S10 H8 / DK H7 CQ SK HQ",
      },
      why: {
        H7: "지호의 ♥Q를 주공인 하린이 마이티로 이겨요. 이제 ♥는 하린에게만 남아서, 다음 턴은 하린이 ♥9로 이겨요. 마지막 턴은 하린이 기루다인 ◆K로 이겨요.",
        S10: "하린이 마이티로 이겨요. 하지만 지호가 남긴 ♥Q가 있어서, 다음 턴은 하린의 ♥9를 지호가 ♥Q로 이겨요. 다음 턴에 하린이 ◆K를 먼저 내도, 마지막 턴에 ♥9가 져요.",
        C3: "서연이 ♣A로 이겨서 두 장을 가져가요. 뒤의 두 턴을 모두 이겨도 이미 늦었어요. 하린이 ◆K로 이 턴에 간을 쳐도, 마지막 턴은 하린의 ♥9를 지호가 ♥Q로 이겨요.",
      },
      detours: {
        S10: [
          {
            text: "다음 턴에 하린이 ◆K를 먼저 내도, 마지막 턴에 ♥9가 져요.",
            line: "S10 C9 SJ SQ SA / DK H7 H8 SK C10 / H9 C3 CQ CA HQ",
          },
        ],
        C3: [
          {
            text: "하린이 ◆K로 이 턴에 간을 쳐도, 마지막 턴은 하린의 ♥9를 지호가 ♥Q로 이겨요.",
            line: "C3 C9 CA C10 DK / SA S10 H8 SJ SQ / H9 H7 CQ SK HQ",
          },
        ],
      },
    },
    {
      concept: "run",
      run: true,
      standard: true,
      answer: "S6",
      game: {
        hands: [
          "H7 CQ HA S2 HK SA D8 S6 HQ H8",
          "S7 HJ H5 C3 SJ D5 H10 C10 SQ DQ",
          "D6 D10 H9 D2 DJ SK S5 S10 JK C5",
          "D7 S4 D9 D4 C2 H4 S8 CA D3 CK",
          "C6 DK CJ C4 S9 H2 H6 C8 C9 H3",
        ],
        kitty: "S3 C7 DA",
        declarer: 0,
        goal: "H16",
        buried: "CQ C7 S2",
        friend: "JK",
        tricks: [
          "DA D5 D10 D3 DK",
          "HA H5 H9 H4 H2",
          "HK H10 D2 C2 H3",
          "HQ HJ S5 S4 H6",
          "S3 S7 S10 S8 S9",
          "JK>H D4 C4 H7 C3",
          "C5 CK CJ H8 C10",
        ],
      },
      lines: {
        SA: "SA SJ SK D7 C6 / S6 SQ D6 D9 C8 / DQ DJ CA C9 D8",
        D8: "D8 DQ D6 D7 C6 / SJ SK D9 C8 S6 / DJ CA C9 SA SQ",
        S6: "S6 SJ SK D7 C6 / D6 D9 C8 SA DQ / D8 SQ DJ CA C9",
      },
      why: {
        S6: "프렌드인 서연이 ♠K로 이겨요. 다음 턴에 서연은 ◆6을 내요. 내가 마이티로 이기면 민준의 ◆Q도 나와서, 서연이 남긴 ◆J보다 높은 ◆가 없어져요. 마지막 턴에 ◆8을 내면 서연이 ◆J로 이겨요.",
        D8: "민준의 ◆Q에 져서 한 장을 빼앗겨요. 뒤의 두 턴을 모두 이겨도 런은 깨졌어요.",
        SA: "이 턴은 이기지만 서연의 ♠K가 나와 버려요. 다음 턴에 ♠6을 내면 민준이 ♠Q로 이겨요. 다음 턴에 ◆8을 내도 민준이 ◆Q로 이겨요.",
      },
      detours: {
        SA: [
          {
            text: "다음 턴에 ◆8을 내도 민준이 ◆Q로 이겨요.",
            line: "SA SJ SK D7 C6 / D8 DQ D6 D9 C8 / SQ DJ CA C9 S6",
          },
        ],
      },
    },
  ],
  stop: [
    {
      concept: "stop",
      run: true,
      standard: true,
      answer: "C8",
      game: {
        hands: [
          "C2 D6 SJ CK D5 S10 DJ S4 S2 C8",
          "C5 CJ HJ H2 HQ H7 D9 D3 H10 H6",
          "S7 S5 C9 C3 C6 SK H8 S6 H5 S3",
          "D7 D2 D8 D10 JK C7 HA H9 SQ H3",
          "CQ D4 DK S9 CA SA DA S8 DQ C4",
        ],
        kitty: "C10 H4 HK",
        declarer: 4,
        goal: "D16",
        buried: "H4 HK C4",
        friend: "JK",
        tricks: [
          "CA C2 C5 C3 C7",
          "DA D5 D3 S3 D10",
          "DK D6 D9 S5 D2",
          "DQ DJ H2 H5 D7",
          "S8 S10 H6 SK JK",
          "HA S9 S2 H7 H8",
          "H3 D4 S4 H10 C6",
          "C10",
        ],
      },
      lines: {
        CK: "CK CJ C9 D8 / H9 SA C8 HJ S6 / CQ SJ HQ S7 SQ",
        C8: "C8 CJ C9 H9 / HJ S6 D8 CQ SJ / SQ SA CK HQ S7",
      },
      why: {
        C8: "이 턴은 같은 야당인 민준이 ♣J로 이길 수 있어요. 지호가 ◆8로 이 턴에 간을 치고 다음 턴을 하린이 마이티로 이겨도, 마지막 턴은 하린의 ♣Q를 내가 남긴 ♣K로 이겨요. 다음 턴에 지호가 ♠Q를 내면 하린은 같은 ♠인 마이티를 따라 내야 해요. 그래서 남긴 ♣Q가 마지막 턴에 져요.",
        CK: "지금은 이기고 있지만 지호가 ◆8로 간을 쳐서 ♣K까지 가져가요. 뒤의 두 턴도 하린이 마이티와 ♣Q로 이겨요.",
      },
      detours: {
        C8: [
          {
            text: "지호가 ◆8로 이 턴에 간을 치고 다음 턴을 하린이 마이티로 이겨도, 마지막 턴은 하린의 ♣Q를 내가 남긴 ♣K로 이겨요.",
            line: "C8 CJ C9 D8 / H9 SA SJ HJ S6 / CQ CK HQ S7 SQ",
          },
          {
            text: "다음 턴에 지호가 ♠Q를 내면 하린은 같은 ♠인 마이티를 따라 내야 해요. 그래서 남긴 ♣Q가 마지막 턴에 져요.",
            line: "C8 CJ C9 D8 / SQ SA SJ HJ S6 / CQ CK HQ S7 H9",
          },
        ],
      },
    },
    {
      concept: "stop",
      run: true,
      answer: "CK",
      game: {
        hands: [
          "S3 C4 H8 C8 H2 C6 CK H7 SQ DA",
          "SA S6 D10 CJ S10 HA S7 C10 C7 CQ",
          "DK D5 H9 CA H6 DJ C5 D4 JK DQ",
          "SK SJ S8 S4 D8 D9 HK C3 H10 D6",
          "D7 C2 HJ HQ H4 S5 H5 S2 D3 D2",
        ],
        kitty: "S9 C9 H3",
        declarer: 2,
        goal: "D16",
        buried: "H3 S9 C5",
        friend: "SA",
        tricks: [
          "CA C3 C2 C4 C10",
          "JK>D D6 D2 DA D10",
          "DK D8 D3 H2 S10",
          "DQ D9 D7 S3 CJ",
          "H6 H10 HJ H7 HA",
          "S6 D4 S4 S2 SQ",
          "H9 HK H4 H8 SA",
          "S7 C9 S8 S5",
        ],
      },
      lines: {
        C8: "C8 / SJ H5 C6 C7 D5 / DJ SK HQ CK CQ",
        C6: "C6 / SJ H5 C8 C7 D5 / DJ SK HQ CK CQ",
        CK: "CK / SJ H5 C6 C7 D5 / DJ SK HQ C8 CQ",
      },
      why: {
        CK: "같은 야당인 지호가 ♠8로 이기고 있고, 내 뒤에 낼 사람이 없어요. ♣K를 실으면 점수 카드 한 장을 가져와요.",
        C8: "이 턴은 지호가 이기지만 점수 카드가 없어요. 뒤의 두 턴은 주공인 서연이 기루다 ◆5와 ◆J로 이기고, 남긴 ♣K도 마지막 턴에 빼앗겨요.",
        C6: "이 턴은 지호가 이기지만 점수 카드가 없어요. 뒤의 두 턴은 주공인 서연이 기루다 ◆5와 ◆J로 이기고, 남긴 ♣K도 마지막 턴에 빼앗겨요.",
      },
    },
  ],
};

/** 어느 방법을 쓸지 알리지 않는 문제 */
export const NO_TRUMP_MIXED: readonly NoTrumpProblem[] = [
  {
    concept: "away",
    answer: "H4",
    game: {
      hands: [
        "H4 D6 H9 H2 C7 H3 HK S10 S9 D2",
        "D8 D4 HA H8 S4 D9 H10 DK HQ D3",
        "SA JK CA S2 CQ C9 HJ C6 CK CJ",
        "S3 DJ C10 C8 D7 D10 C3 C5 DQ H7",
        "SK D5 SQ SJ C4 C2 S8 S7 S6 DA",
      ],
      kitty: "H5 H6 S5",
      declarer: 2,
      goal: "NT13",
      buried: "S2 H5 S5",
      friend: "DA",
      tricks: [
        "CA C3 C2 C7 D3",
        "JK>C C5 C4 H2 D4",
        "C6 C8 D5 D2 S4",
        "S3 S6 S9 D8 SA",
        "H6 H7 S7 H9 H10",
        "HA HJ D7 S8 H3",
        "H8 C9 C10 SJ HK",
      ],
    },
    lines: {
      H4: "H4 HQ CJ D10 SQ / D9 CQ DJ DA D6 / SK S10 DK CK DQ",
      D6: "D6 D9 CJ D10 DA / SQ S10 HQ CQ DJ / SK H4 DK CK DQ",
      S10: "S10 D9 CJ D10 SQ / SK H4 HQ CQ DJ / DA D6 DK CK DQ",
    },
    why: {
      H4: "♥는 주공에게 없어요. 같은 야당인 민준이 ♥Q로 이겨요. 뒤의 두 턴은 프렌드인 하린이 ◆A와 ♠K로 이기지만, 여당은 세 장이 모자라요.",
      D6: "◆도 주공에게 없지만, 프렌드인 하린이 ◆A로 이겨요. 뒤의 두 턴도 하린이 ♠Q와 ♠K로 이겨요.",
      S10: "♠도 주공에게 없지만, 프렌드인 하린이 ♠Q로 이겨요. 뒤의 두 턴도 하린이 ♠K와 ◆A로 이겨요.",
    },
  },
  {
    concept: "run",
    run: true,
    // 마이티를 아끼지 않고 먼저 내야 하는 판. 「마이티는 늘 아낀다」로 배우지 않게 하나는 둔다
    answer: "SA",
    game: {
      hands: [
        "SA HA SK H7 DQ D7 DJ CA DA CQ",
        "HQ SQ D4 H10 H8 D5 C10 HK D9 S4",
        "S3 C2 D10 C6 HJ S5 CJ S9 C7 CK",
        "H3 S7 D3 H4 H9 C9 S2 SJ S8 C3",
        "H2 D8 D2 S6 DK D6 C4 JK H6 C8",
      ],
      kitty: "H5 S10 C5",
      declarer: 0,
      goal: "D16",
      buried: "H5 C5 H7",
      friend: "JK",
      tricks: [
        "HA H8 HJ H3 H2",
        "CA C10 C2 C3 C4",
        "DA D4 D10 D3 DK",
        "DQ D5 S3 S2 D2",
        "DJ D9 S5 H4 D6",
        "S10 SQ S9 S7 JK",
        "S6 SK S4 C6 S8",
      ],
    },
    lines: {
      SA: "SA H10 C7 SJ C8 / CQ HQ CJ C9 H6 / D7 HK CK H9 D8",
      D7: "D7 H10 C7 H9 D8 / C8 CQ HQ CK C9 / CJ SJ H6 SA HK",
      CQ: "CQ H10 CK C9 C8 / C7 H9 H6 D7 HQ / SA HK CJ SJ D8",
    },
    why: {
      SA: "마이티로 이기는 이 턴에 프렌드인 하린이 ♣8을 버려요. 다음 턴에 ♣Q를 내면, 서연이 ♣K를 내도 하린이 기루다인 ◆8로 간을 쳐서 이겨요. 마지막 턴은 내가 ◆7로 이겨요.",
      D7: "하린도 기루다인 ◆8을 따라 내야 해서, 우리 편 기루다가 이 턴에 다 나와요. 다음 턴에 하린이 ♣8을 내면 서연이 ♣K로 이겨요. 하린이 다음 턴에 ♥6을 내도 민준이 ♥10으로 이겨요.",
      CQ: "하린이 ♣8을 따라 내야 해서 이 턴에는 간을 칠 수 없어요. 서연이 ♣K로 이겨서 세 장을 가져가요.",
    },
    detours: {
      SA: [
        {
          text: "다음 턴에 ♣Q를 내면, 서연이 ♣K를 내도 하린이 기루다인 ◆8로 간을 쳐서 이겨요. 마지막 턴은 내가 ◆7로 이겨요.",
          line: "SA H10 C7 SJ C8 / CQ HQ CK C9 D8 / H6 D7 HK CJ H9",
        },
      ],
      D7: [
        {
          text: "하린이 다음 턴에 ♥6을 내도 민준이 ♥10으로 이겨요.",
          line: "D7 HQ C7 SJ D8 / H6 CQ H10 CJ H9 / HK CK C9 C8 SA",
        },
      ],
    },
  },
  {
    concept: "long",
    answer: "C10",
    game: {
      hands: [
        "C3 CA C4 JK CK H8 SA C10 D9 HA",
        "C5 C2 D2 D6 HQ H5 H9 D5 H10 S6",
        "S10 C7 DQ H7 S7 D3 C8 S5 S8 SJ",
        "SK DA HJ C6 DK SQ CJ S9 D7 H6",
        "H3 CQ H2 HK D10 C9 S4 S2 D8 S3",
      ],
      kitty: "DJ D4 H4",
      declarer: 0,
      goal: "NT17",
      buried: "C3 C4 D4",
      friend: "DA",
      tricks: [
        "CA C2 C7 CJ C9",
        "HA H5 H7 HJ H2",
        "JK>D D2 D3 DK D8",
        "H4 H9 S5 H6 HK",
        "S2 SA S6 S7 SQ",
        "H8 H10 C8 C6 H3",
        "C5 S8 D7 CQ CK",
      ],
    },
    lines: {
      C10: "C10 D5 S10 S9 S3 / D9 D6 DQ DA D10 / SK S4 DJ HQ SJ",
      D9: "D9 D5 DQ DA D10 / S9 S3 C10 HQ S10 / SJ SK S4 DJ D6",
      DJ: "DJ D5 DQ DA D10 / S9 S3 D9 HQ S10 / SJ SK S4 C10 D6",
    },
    why: {
      C10: "♣는 나에게만 남았고 간을 칠 사람도 없어서 ♣10이 이겨요. 다음 턴에 ◆9를 내면 프렌드인 지호가 ◆A로 이기고, 마지막 턴도 지호가 ♠K로 이겨요.",
      D9: "지호가 ◆A로 이겨요. 그 뒤로는 내가 선이 되지 못해서, 남긴 ♣10은 이길 기회가 없어요. 다음 턴은 지호의 ♠9를 서연이 ♠10으로 이겨요. 지호가 다음 턴에 ♠K를 먼저 내도, 마지막 턴은 서연이 ♠J로 이겨요.",
      DJ: "지호가 ◆A로 이겨서 네 장을 얻어요. 하지만 다음 턴은 지호의 ♠9를 서연이 ♠10으로 이겨요. 남긴 ♣10은 이길 기회가 없어서 한 장이 모자라요.",
    },
    detours: {
      D9: [
        {
          text: "지호가 다음 턴에 ♠K를 먼저 내도, 마지막 턴은 서연이 ♠J로 이겨요.",
          line: "D9 D6 DQ DA D10 / SK S3 C10 D5 S10 / S9 S4 DJ HQ SJ",
        },
      ],
    },
  },
  {
    concept: "stop",
    run: true,
    answer: "D6",
    game: {
      hands: [
        "S6 S5 D5 H2 C6 DK C9 S2 D6 H4",
        "D2 H8 SA C5 S8 D10 H10 H5 H6 H3",
        "DQ C8 C3 S4 SQ D8 CK C2 C10 C4",
        "C7 HK CQ DA JK CA HA D9 HJ HQ",
        "S7 S10 DJ CJ SJ S9 SK H9 D4 D7",
      ],
      kitty: "H7 D3 S3",
      declarer: 3,
      goal: "H16",
      buried: "S3 D3 C7",
      friend: "SA",
      tricks: [
        "DA D4 D5 D2 D8",
        "CA CJ C6 C5 C2",
        "JK>H H9 H2 H3 C3",
        "HA S7 H4 H5 S4",
        "HK D7 S2 H6 C4",
        "HQ S9 S5 H8 C8",
        "HJ S10 S6 H10 C10",
        "D9 DJ",
      ],
    },
    lines: {
      DK: "DK SA DQ / D10 SQ CQ SJ D6 / S8 CK H7 SK C9",
      D6: "D6 D10 DQ / SQ H7 SJ C9 S8 / CQ SK DK SA CK",
    },
    why: {
      D6: "이 턴은 같은 야당인 서연이 ◆Q로 이길 수 있어요. 민준이 마이티로 이 턴을 이기고 다음 턴에 ◆10을 내면, 지호는 내 ◆K를 막으려고 ♥7로 간을 쳐야 해요. 그러면 마지막 턴은 지호의 ♣Q를 서연이 ♣K로 이겨요. 다음 턴에 민준이 ♠8을 내도 서연이 ♠Q로 이겨요. 지호가 다음 턴에 ♥7로 간을 쳐도, 마지막 턴은 서연이 ♣K로 이겨요.",
      DK: "이기려고 낸 ◆K를 민준이 마이티로 이겨서 네 장을 가져가요. 다음 턴은 민준이 ◆10으로 이기고, 마지막 턴은 지호가 ♥7로 간을 쳐서 이겨요.",
    },
    detours: {
      D6: [
        {
          text: "민준이 마이티로 이 턴을 이기고 다음 턴에 ◆10을 내면, 지호는 내 ◆K를 막으려고 ♥7로 간을 쳐야 해요. 그러면 마지막 턴은 지호의 ♣Q를 서연이 ♣K로 이겨요.",
          line: "D6 SA DQ / D10 SQ H7 SJ DK / CQ SK C9 S8 CK",
        },
        {
          text: "다음 턴에 민준이 ♠8을 내도 서연이 ♠Q로 이겨요.",
          line: "D6 SA DQ / S8 SQ CQ SJ DK / CK H7 SK C9 D10",
        },
        {
          text: "지호가 다음 턴에 ♥7로 간을 쳐도, 마지막 턴은 서연이 ♣K로 이겨요.",
          line: "D6 SA DQ / S8 SQ H7 SJ DK / CQ SK C9 D10 CK",
        },
      ],
    },
  },
  {
    concept: "back",
    answer: "S10",
    game: {
      hands: [
        "DJ D9 SA SK S3 DK H8 S8 JK S10",
        "DA CJ H4 CA S4 CQ CK DQ H3 D4",
        "D2 H9 S9 C10 H10 D8 D7 SJ H6 S7",
        "H7 HK S6 C2 S5 D5 SQ C5 HJ HQ",
        "D10 C3 HA H5 C9 D3 C4 D6 H2 C7",
      ],
      kitty: "C6 S2 C8",
      declarer: 0,
      goal: "NT14",
      buried: "S2 S3 C6",
      friend: "DA",
      tricks: [
        "H8 H3 H9 HJ HA",
        "C3! JK CJ C10 C2",
        "DA D2 D5 D3 DJ",
        "CA H6 C5 C4 C8",
        "H4 H10 H7 H2 SA",
        "S8 S4 S9 S5 D10",
        "D7 SQ D6 D9 D4",
      ],
    },
    lines: {
      SK: "SK CQ S7 S6 H5 / S10 DQ SJ HQ C7 / D8 HK C9 DK CK",
      DK: "DK DQ D8 S6 H5 / S10 CQ SJ HQ C7 / S7 HK C9 SK CK",
      S10: "S10 CQ SJ S6 H5 / S7 HQ C7 SK DQ / DK CK D8 HK C9",
    },
    why: {
      S10: "♠10은 언제 내도 서연의 ♠J에 져요. 지금 내면 지호가 ♠6을 따라 내야 해서 점수 카드를 싣지 못해요. 다음 턴에 ♠K로 선을 되찾고, 마지막 턴은 ◆K로 이겨요.",
      SK: "이 턴은 이겨요. 하지만 지호의 ♠6이 나와 버려요. 다음 턴에 ♠10을 내면 서연이 ♠J로 이기고, 지호가 ♥Q를 실어요. 네 장을 빼앗겨서, 마지막 턴을 ◆K로 이겨도 한 장이 모자라요. 다음 턴에 ◆K를 먼저 내도, 마지막 턴에 ♠10이 져요.",
      DK: "이 턴은 이겨요. 하지만 지호가 ♠6을 버려서, 다음 턴에 ♠10을 내면 ♥Q를 실을 수 있어요. 네 장을 빼앗겨서, 마지막 턴을 ♠K로 이겨도 한 장이 모자라요.",
    },
    detours: {
      SK: [
        {
          text: "다음 턴에 ◆K를 먼저 내도, 마지막 턴에 ♠10이 져요.",
          line: "SK CQ S7 S6 H5 / DK DQ D8 HQ C7 / S10 CK SJ HK C9",
        },
      ],
    },
  },
];

/** 설명 쪽에 보이는 판 */
export const NO_TRUMP_EXAMPLES: Record<NoTrumpConcept, EndExample> = {
  long: {
    answer: "S9",
    game: {
      hands: [
        "HA H7 S5 DA S9 S8 S3 CA SA DQ",
        "D5 D4 D2 D6 HJ S2 SJ S7 D8 H10",
        "HQ C2 C6 S10 JK C5 H8 DJ D9 SK",
        "C10 D10 S4 C8 C4 H5 H9 HK H3 SQ",
        "CQ CJ H4 S6 D7 CK DK C3 H6 C9",
      ],
      kitty: "C7 D3 H2",
      declarer: 0,
      goal: "NT13",
      buried: "H2 S3 D3",
      friend: "JK",
      tricks: [
        "HA H10 HQ H3 H4",
        "DA D2 D9 D10 D7",
        "CA S2 C2 C4 C3",
        "S5 S7 S10 SQ S6",
        "S4 H6 S8 SJ SK",
        "JK>C C8 C9 C7 D4",
        "C5 C10 CJ SA D5",
      ],
    },
    lines: {
      H7: "H7 HJ H8 H5 CQ / D6 DJ H9 DK DQ / CK S9 D8 C6 HK",
      S9: "S9 D6 DJ H5 CQ / H7 HJ H8 H9 CK / D8 C6 HK DK DQ",
      DQ: "DQ D6 DJ H5 DK / CQ H7 D8 C6 H9 / CK S9 HJ H8 HK",
    },
  },
  back: {
    answer: "D9",
    game: {
      hands: [
        "D9 S6 DA D4 D10 DK S8 HK D6 CA",
        "S7 D3 C5 H7 SK D8 H2 S3 C6 S4",
        "H6 S9 C4 C8 CK H3 HQ S10 CQ C3",
        "S2 SJ SA H8 D5 D2 C9 C10 HJ CJ",
        "D7 DJ H9 DQ H4 SQ C2 H10 JK S5",
      ],
      kitty: "C7 H5 HA",
      declarer: 0,
      goal: "NT15",
      buried: "D4 H5 S6",
      friend: "SA",
      tricks: [
        "DA D3 H3 D2 D7",
        "CA C5 C3 C9 JK",
        "S5 S8 SK S9 SA",
        "S2 SQ D6 S3 S10",
        "C2 C7 C6 C8 C10",
        "D5 DJ DK D8 C4",
        "HA H2 H6 HJ H4",
      ],
    },
    lines: {
      D9: "D9 S4 HQ H8 DQ / H9 HK H7 CQ SJ / D10 S7 CK CJ H10",
      D10: "D10 S4 HQ H8 DQ / H9 HK H7 CQ SJ / D9 S7 CK CJ H10",
      HK: "HK H7 HQ H8 H9 / D9 S4 CQ SJ DQ / H10 D10 S7 CK CJ",
    },
  },
  away: {
    answer: "C5",
    game: {
      hands: [
        "CJ H7 SJ H8 H5 S5 D8 C4 C5 DJ",
        "H10 H4 DQ CQ H3 C2 C3 D6 CK D5",
        "C9 H6 H2 S8 S4 SQ HJ D2 S7 CA",
        "HQ DA HA S3 D9 D4 D10 S2 DK SK",
        "H9 C8 C7 D3 JK S10 C10 S6 S9 SA",
      ],
      kitty: "C6 HK D7",
      declarer: 3,
      goal: "NT13",
      buried: "S2 S3 D4",
      friend: "SA",
      tricks: [
        "DA D3 D8 D5 D2",
        "HA H9 H5 H3 H2",
        "C6 C7 CJ CQ CA",
        "S4 SK S6 S5 C2",
        "D7 C8 DJ DQ H6",
        "C3! C9 D9 JK C4",
        "S7 D10 S9 SJ H4",
      ],
    },
    lines: {
      H7: "H7 H10 HJ HQ S10 / DK C10 C5 D6 S8 / HK SA H8 CK SQ",
      H8: "H8 H10 HJ HQ S10 / DK C10 C5 D6 S8 / HK SA H7 CK SQ",
      C5: "C5 CK HJ HQ C10 / D6 S8 DK S10 H7 / HK SA H8 H10 SQ",
    },
  },
  run: {
    run: true,
    answer: "S8",
    game: {
      hands: [
        "DA D3 D9 D8 SA D2 HA DQ CK C7",
        "H2 SK D4 C3 C8 S9 S4 S10 C2 D5",
        "SJ S3 D10 S6 H3 HJ DK H5 S7 H10",
        "C9 CQ D7 C6 JK C10 D6 DJ HQ HK",
        "H7 C4 S2 H9 S5 H4 C5 H8 CA SQ",
      ],
      kitty: "S8 CJ H6",
      declarer: 0,
      goal: "D16",
      buried: "CK C7 CJ",
      friend: "JK",
      tricks: [
        "HA H2 H3 HQ H4",
        "DA D4 D10 D6 S2",
        "DQ D5 DK JK C4",
        "DJ S5 D2 C2 S3",
        "C6 CA D3 C3 H5",
        "D9 S4 S6 D7 C5",
        "H6 C8 H10 HK H7",
        "C9 H8",
      ],
    },
    lines: {
      D8: "D8 S9 S7 / SA S10 SJ C10 SQ / S8 SK HJ CQ H9",
      SA: "SA S9 S7 / D8 S10 SJ C10 H9 / S8 SK HJ CQ SQ",
      S8: "S8 S9 S7 / C10 H9 D8 S10 SJ / SA SK HJ CQ SQ",
    },
  },
  stop: {
    run: true,
    answer: "S2",
    game: {
      hands: [
        "D5 HK C2 SK C10 S2 CA H5 D9 D6",
        "H10 S10 JK D3 DJ SQ C7 CK D10 D7",
        "CJ CQ H3 DQ S3 S5 H9 C6 S8 H2",
        "H7 S7 C3 C9 H6 C8 SJ C4 S4 HQ",
        "S9 DK D4 D8 C5 HA S6 DA D2 SA",
      ],
      kitty: "H4 H8 HJ",
      declarer: 4,
      goal: "D16",
      buried: "C5 H4 S6",
      friend: "JK",
      tricks: [
        "HA H5 H10 H2 H6",
        "DA D5 D3 DQ C3",
        "DK D6 D7 H3 C4",
        "D8 D9 D10 S3 S4",
        "JK>D S5 H7 D2 C2",
        "C7 CJ C8 D4 C10",
        "H8 HK DJ H9 HQ",
        "S10 S8 SJ SA",
      ],
    },
    lines: {
      SK: "SK / HJ S2 SQ C6 S7 / S9 CA CK CQ C9",
      S2: "S2 / HJ CA SQ C6 S7 / S9 SK CK CQ C9",
    },
  },
};
