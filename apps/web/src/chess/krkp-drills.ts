/*
 * 룩 대 폰 연습 수순(docs/26 6절 「룩 대 폰」). 시작 판은 백 차례이고 [백 킹, 룩, 흑 킹, 흑 폰] 칸이다.
 * 수순은 백 수·흑 수 차례로 적고, 승급은 「d1=Q」다. 흑 수는 연습 표로 가장 오래 버티는 수(`rpDefense`), 백 수는
 * `@game/chess-ai` `rpPlanLine`이 고른 수(메이트하거나 폰·승급한 기물을 잡아 이기는 수가 있으면 메이트가 더 멀어져도 그 수,
 * 없으면 메이트가 가장 빠른 수)다.
 * bench(`krkp.strength.ts`)가 같은 시작 판에서 `rpPlanLine`이 이 글과 같은 수순을 내는지, 수순 위 모든 판에서 연습 표와
 * 정확한 표의 승패와 흑의 수가 같은지, 첫 룩 수 앞 판에서 이기는 백 수가 무엇인지(`rookWins`) 본다.
 * 차례: 내 킹이 폰 앞으로(경주) → 경주에 룩을 폰 뒤로(Rd6 앞 판에서 이기는 수는 룩을 d 세로줄 폰 뒤로 옮기는 수뿐) →
 * 룩으로 흑 킹을 자른 채 내 킹이 걸어오기.
 * 연습 2는 처음에 h2·a7 대 c4·d5였는데, 내 킹이 폰을 바로 잡을 수 있어(Kxd2) 룩을 폰 뒤로 옮길 까닭이 없어 바꿨다
 */
export const RP_DRILL_TEXTS: readonly {
  start: readonly [string, string, string, string];
  text: string;
}[] = [
  {
    start: ["g1", "a7", "d4", "e5"],
    text: "Kf2 e4 Ke2 e3 Rd7 Ke5 Ke3",
  },
  {
    start: ["h5", "b6", "c4", "d5"],
    text: "Kg5 d4 Kf5 d3 Ke4 d2 Rd6 Kc3 Ke3 d1=Q Rd1",
  },
  {
    start: ["a8", "f8", "h4", "d5"],
    text: "Kb7 Kg5 Kc7 d4 Kd6 d3 Ke5 d2 Rg8 Kh5 Kf5 Kh4 Rg1 d1=Q Rd1",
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
