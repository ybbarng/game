/*
 * 룩 대 폰 연습 수순(docs/26 6절 「룩 대 폰」). 시작 판은 백 차례이고 [백 킹, 룩, 흑 킹, 흑 폰] 칸이다.
 * 수순은 백 수·흑 수 차례로 적고, 승급은 「d1=Q」다. 흑 수는 연습 표로 가장 오래 버티는 수(`rpDefense`), 백 수는
 * `@game/chess-ai` `rpPlanLine`이 고른 수다: 메이트하거나 폰·승급한 기물을 잡아 이기는 수, 다음으로 강의 갈래의 셈이 줄어드는
 * 수(`krkp-line.ts` `preferByBranch`: 경주는 내 킹이 승급 칸에 다가가거나 폰 앞에 서는 수, 그걸로 못 이기면 룩을 폰 뒤로,
 * 자르기는 자르기를 그대로 둔 채 내 킹이 폰에 다가가는 수), 그 밖은 메이트가 가장 빠른 수.
 * bench(`krkp.strength.ts`)가 같은 시작 판에서 `rpPlanLine`이 이 글과 같은 수순을 내는지, 수순 위 모든 판에서 연습 표와
 * 정확한 표의 승패와 흑의 수가 같은지, 첫 룩 수 앞 판에서 이기는 백 수가 무엇인지(`rookWins`) 본다.
 * 차례(강의 갈래):
 * 1. 경주, 내 킹이 늦지 않음: 내 킹이 승급 칸으로 걸어 폰 앞을 막고, 룩으로 흑 킹을 밀어낸 뒤 폰을 잡는다
 * 2. 경주, 내 킹이 2수 늦음: 내 킹이 한 걸음 다가간 뒤 이기는 수는 룩을 폰 뒤로 옮기는 Re6뿐이고, 승급한 퀸을 룩이 잡는다
 * 3. 자르기, 내 킹이 2수 늦음: 룩은 e1에서 움직이지 않고 흑 킹을 자른 채, 내 킹이 걸어와 폰을 잡는다
 * 2026-12-10 리뷰에서 연습 2(h5·b6 대 c4·d5, 첫 수 Kg5가 승급 칸 걸음을 줄이지 못함)와 연습 3(a8·f8 대 h4·d5, 흑 킹이 룩
 * 세로줄 옆에 와 자르기가 풀리고 룩이 퀸을 잡아 끝남)이 강의 셈과 맞지 않아 바꿨다
 */
import {
  type RpLine,
  type RpState,
  rpParseLine,
  rpStart,
} from "@game/chess-ai";

export const RP_DRILL_TEXTS: readonly {
  start: readonly [string, string, string, string];
  text: string;
}[] = [
  {
    start: ["g1", "a7", "d4", "e5"],
    text: "Kf2 e4 Ke2 e3 Rd7 Ke5 Ke3",
  },
  {
    start: ["a1", "c6", "d4", "e3"],
    text: "Kb2 e2 Re6 Kd3 Kc1 e1=Q Re1",
  },
  {
    start: ["h8", "e1", "h3", "d6"],
    text: "Kg7 d5 Kf6 Kg4 Ke6 d4 Ke5 d3 Ke4 Kg5 Kd3",
  },
];

/**
 * 강의·문제 설명 그림에 쓰는 판. 시작 판은 [백 킹, 룩, 흑 킹, 흑 폰], 차례는 `turn`. bench가 정확한 표의 결과(`expect`)를 본다.
 * - draw: 흑 킹이 폰 곁에 있고 룩으로 자르지 못했는데 내 킹이 승급 칸에 세 수 늦는 판(비김)
 * - knight: 영어 위키백과 「Promotion (chess)」의 Kamsky–Bacrot 2006 판(흑 차례). 흑이 e1에서 나이트로 승급하며 체크하면 비기고,
 *   퀸·룩·비숍으로 승급하면 백이 이긴다(bench `knight`가 승급 넷의 결과를 센다)
 */
export const RP_SOURCE: Readonly<
  Record<
    "draw" | "knight",
    {
      start: readonly [string, string, string, string];
      turn: "w" | "b";
      expect: "win" | "draw";
    }
  >
> = {
  draw: { start: ["c6", "f6", "c4", "d3"], turn: "w", expect: "draw" },
  knight: { start: ["f3", "h2", "f1", "e2"], turn: "b", expect: "draw" },
};

let lines: RpLine[] | null = null;
/** 연습 수순들(`RP_DRILL_TEXTS`의 글) */
export function rpDrillLines(): RpLine[] {
  lines ??= RP_DRILL_TEXTS.map((d) => rpParseLine(rpStart(...d.start), d.text));
  return lines;
}

/** 그림 판(`RP_SOURCE`) */
export function rpSourceState(key: keyof typeof RP_SOURCE): RpState {
  const src = RP_SOURCE[key];
  const st = rpStart(...src.start);
  return { ...st, s: { ...st.s, stm: src.turn } };
}
