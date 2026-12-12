/*
 * 「스테일메이트로 비기는 수비」 문제 묶음(docs/26 6절 「스테일메이트로 비기는 수비」). 설명 다섯 쪽(스테일메이트, 킹과 폰,
 * 퀸과 비숍 폰, 무한 체크, 요새)과 스테일메이트를 노리는 수비 문제. 무한 체크·요새는 설명만 둔다(까닭은 docs/26).
 * 물음은 「고리를 두른 칸 가운데 어디로 흑 킹을 옮기면 비기나요?」이고 고를 칸은 흑 킹이 갈 수 있는 모든 칸이다.
 * 정답 칸은 판정(`draw-defense-judge.ts` `ddAnswer`)으로 정하고, 다른 칸은 이름 붙은 틀린 생각(`DD_MISTAKES`) 가운데 하나다.
 * 「이 수만 비기고 다른 수는 모두 진다」는 표로 증명한 판만 쓴다(bench 기록과 시험).
 */

import { applyMove, moveToSan, parseFen } from "@game/chess-engine";

import { obj, ro, topic } from "@/lib/josa";

import { DD_CASES, type DdCase } from "./draw-defense-cases";
import {
  type DdIdea,
  ddAnswer,
  ddMove,
  ddSquares,
  stalemateReplies,
} from "./draw-defense-judge";
import type { ReadingPage, ReadingQuiz, ReadingSet } from "./reading";

export { ddAnswer };

/** 물음 */
export const DD_QUESTION =
  "흑 차례예요. 고리를 두른 칸 가운데 어디로 흑 킹을 옮기면 비기나요?";

/** 문제 하나를 찾는다 */
export const ddCaseOf = (id: string) => DD_CASES.find((c) => c.id === id);

/** 틀린 생각이 고른 칸이 왜 비기지 못하는지(구석·승급 칸은 그 문제의 개념이 아닐 때만 쓴다) */
const WHY_NOT: Readonly<Record<DdIdea, string>> = {
  corner: "구석이지만 이 판에서는 백이 흑을 스테일메이트로 만들 수 없어 져요.",
  promo:
    "승급 칸이지만 이 판에서는 백이 흑을 스테일메이트로 만들 수 없어 져요.",
  near: "승급 칸도 구석도 아닌 폰 곁이라 스테일메이트를 노리지 못해 져요.",
  flee: "폰에서 떨어져 스테일메이트를 노리지 못해 져요.",
};

/** 정답 칸으로 옮긴 뒤 백이 스테일메이트를 만드는 수들(기보) */
export function ddStalemateLines(c: DdCase): string[] {
  const answer = ddAnswer(c) as string;
  const pos = parseFen(c.fen);
  const m = ddMove(c, answer);
  const after = applyMove(pos, m);
  return stalemateReplies(pos, m).map((r) => moveToSan(after, r));
}

/** 맞힌 뒤 해설: 스테일메이트를 만드는 백의 수, 다른 칸을 틀린 생각마다 묶어 그 까닭, 증명한 방법 */
export function explainDd(c: DdCase): string[] {
  const answer = ddAnswer(c) as string;
  const lines = ddStalemateLines(c);
  const groups = (["corner", "promo", "near", "flee"] as const)
    .map((idea) => ({
      idea,
      squares: ddSquares(c, idea).filter((sq) => sq !== answer),
    }))
    .filter((g) => g.squares.length > 0)
    .map((g) => `${topic(g.squares.join("·"))} ${WHY_NOT[g.idea]}`);
  return [
    `흑 킹을 ${ro(answer)} 옮기면, 백이 ${obj(lines.join("·"))} 두는 순간 흑은 체크가 아닌데 둘 수가 없어 스테일메이트예요.`,
    ...groups,
    "흑의 다른 수는 모두 지고 이 수만 비긴다는 것을, 기물이 적은 판의 결과를 모두 계산해 둔 표로 확인했어요.",
  ];
}

/** 설명 쪽(묶음을 처음 열면 보인다). 이 묶음만 열어도 풀 수 있게 판정에 쓰는 사실을 모두 적는다 */
function pages(): ReadingPage[] {
  return [
    {
      title: "스테일메이트로 비기기",
      body: [
        "둘 차례인 편이 체크를 받지 않았는데 둘 수 있는 수가 하나도 없으면 **스테일메이트**(stalemate)예요. 스테일메이트는 비김이에요.",
        "그림은 백 차례예요. 백이 Qb3을 두면 흑 킹(a1)은 체크를 받지 않았지만 갈 칸이 모두 막히고, 폰(a2)은 킹에 막혀 움직이지 못해요. 흑은 둘 수가 없어 스테일메이트예요.",
        "지는 편은 이 규칙을 노릴 수 있어요. 킹을 갈 칸이 적은 곳에 두어, 상대가 이기려고 다가오는 수가 스테일메이트가 되게 하는 것이에요. 이것을 **스테일메이트를 노리는 수비**라고 불러요.",
      ],
      fen: "8/8/8/6K1/1Q6/8/p7/k7 w - - 0 1",
      marks: ["a1"],
    },
    {
      title: "킹과 폰을 막는 흑 킹",
      body: [
        "백이 킹과 폰, 흑이 킹만 가진 판이에요. 폰이 끝줄에 닿아 퀸이 되는 칸을 **승급 칸**이라고 불러요. 폰 바로 둘레 여덟 칸을 **폰 곁**이라고 불러요.",
        "백 폰이 7번째 가로줄에 왔을 때 흑 킹이 승급 칸에 서면, 백 킹이 폰 바로 뒤 칸으로 오는 순간 흑 킹은 갈 칸이 없어 스테일메이트예요.",
        "그림은 흑 킹이 승급 칸 e8에 선 판이고 백 차례예요. 백 킹이 폰 바로 뒤 칸 e6으로 오면(Ke6) 흑은 스테일메이트예요. 1898년 번–필스버리 대국도 한 줄 옆에서 이 모양의 스테일메이트로 끝났어요.",
        "흑 킹이 승급 칸이 아닌 폰 곁에 서거나 폰에서 떨어지면, 백 킹이 승급 칸을 지켜 폰이 퀸이 돼요. a·h 세로줄 폰(룩 폰)은 승급 칸이 구석이라 이 규칙이 그대로 맞지 않아 문제에 넣지 않았어요.",
      ],
      fen: "4k3/4P3/5K2/8/8/8/8/8 w - - 0 1",
      marks: ["e8"],
    },
    {
      title: "퀸과 비숍 폰을 막는 흑 킹",
      body: [
        "백이 킹과 퀸, 흑이 킹과 c나 f 세로줄 폰 하나를 가진 판이에요. c·f 세로줄 폰을 **비숍 폰**이라고 불러요. 흑 폰이 2번째 가로줄까지 와 승급을 앞두고 있어요.",
        "퀸이 흑 킹과 폰을 한 가로줄에 두고 노리면, 폰이 움직일 때 흑 킹이 체크를 받으니 폰은 바로 승급하지 못해요. 이때 흑 킹은 폰 옆 구석(c폰이면 a1, f폰이면 h1)으로 갈 수 있어요.",
        "구석에 선 흑 킹은 퀸이 폰을 잡는 순간 갈 칸이 없어 스테일메이트예요. 그림은 흑 킹이 a1에 선 판이고 백 차례예요. 백이 Qxc2로 폰을 잡으면 흑은 스테일메이트예요. 백 킹이 멀면 백은 폰을 잡지 못하고 비겨요.",
        "흑 킹이 구석이 아닌 칸으로 가면, 폰 곁에 서서 폰을 지키든 폰에서 떨어지든 퀸과 백 킹이 다가와 폰을 잡고 이겨요.",
      ],
      fen: "8/8/8/6K1/8/8/2p1Q3/k7 w - - 0 1",
      marks: ["a1"],
    },
    {
      title: "무한 체크",
      body: [
        "체크를 끝없이 이어 가 상대 킹이 벗어나지 못하게 하는 것을 **무한 체크**라고 불러요. 그러면 같은 판이 거듭 나와요. 같은 판이 세 번 나오면 비길 수 있어, 기물이 적은 편도 지지 않아요.",
        "그림은 흑이 룩·비숍·폰을 더 가진 판이에요. 백 퀸이 Qe8+ Kh7 Qh5+ Kg8 Qe8+로 e8과 h5를 오가며 체크하면, 흑 킹은 g8과 h7만 오가서 같은 판이 되풀이돼 비겨요.",
        "무한 체크가 되려면 상대 킹이 어디로 피하든 다시 체크할 수 있어야 하고, 체크하는 퀸이 잡히지 않아야 해요.",
      ],
      fen: "6k1/6p1/8/6KQ/1r6/q2b4/8/8 w - - 0 1",
      marks: ["h5"],
    },
    {
      title: "요새",
      body: [
        "기물이 적은 편이 상대 킹이 들어올 수 없게 막아 비기는 것을 **요새**라고 불러요. 지키기만 해도 상대가 뚫을 길이 없어요.",
        "그림은 백이 a폰(a6)을 퀸으로 만들려는 판이에요. 승급 칸 a8에 흑 킹이 있어요. 백 비숍은 어두운 칸만 다니는데 a8은 밝은 칸이라, 비숍으로는 흑 킹을 a8에서 몰아낼 수 없어요. 흑 킹이 a8과 옆 칸을 오가면 백은 이기지 못하고 비겨요.",
      ],
      fen: "k7/8/PK6/8/8/8/8/4B3 b - - 0 1",
      marks: ["a8"],
    },
  ];
}

/** 문제 하나 */
function quizOf(c: DdCase): ReadingQuiz {
  return {
    id: c.id,
    fen: c.fen,
    question: DD_QUESTION,
    ask: { kind: "draw-defense" },
    choices: [...c.choices],
    marked: true,
    piece: c.piece,
    answer: [ddAnswer(c) as string],
  };
}

/** 스테일메이트로 비기는 수비 문제 묶음 */
export const DRAW_DEFENSE_SET: ReadingSet = {
  id: "draw-defense",
  title: "스테일메이트로 비기는 수비",
  summary:
    "지는 쪽에서 비길 길을 찾아요. 흑 킹을 스테일메이트가 되는 칸에 세우는 문제를 풀고, 무한 체크와 요새는 설명으로 익혀요.",
  pages: pages(),
  quizzes: DD_CASES.map(quizOf),
};
