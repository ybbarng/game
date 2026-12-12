/*
 * 「스테일메이트로 비기는 수비」 문제 묶음(docs/26 6절 「스테일메이트로 비기는 수비」). 개념 둘(스테일메이트를 노리는 수비, 무한
 * 체크)에 여섯씩이고, 물음은 「흑 킹(퀸)을 고리를 두른 칸 가운데 어디로 옮기면 비기나요?」 하나다. 요새는 설명 쪽에만 둔다.
 * 정답 칸은 개념 판정(`draw-defense-cases.ts` `ddAnswer`)으로 정하고, 오답 칸은 이름 붙은 틀린 생각(`DD_MISTAKES`)이 고른 칸뿐이다.
 * 「비기는 수가 하나뿐이고 다른 수는 모두 진다」는 증명(표·되풀이를 아는 증명 탐색)으로 확인한 판만 쓴다(시험·bench 기록).
 * 개념 짝: 모르는 풀이도 같은 판정 함수를 거친다(`ddPick(c, 틀린 생각)`).
 */

import { applyMove, moveToSan, parseFen } from "@game/chess-engine";

import { obj, ro, topic } from "@/lib/josa";

import {
  DD_CASES,
  type DdCase,
  type DdMistake,
  ddAnswer,
  ddIdeas,
  ddMove,
  stalemateReplies,
} from "./draw-defense-cases";
import type { ReadingPage, ReadingQuiz, ReadingSet } from "./reading";

export { ddAnswer };

/** 물음 */
export const DD_QUESTION: Readonly<Record<DdCase["concept"], string>> = {
  stalemate:
    "흑 차례예요. 흑 킹을 고리를 두른 칸 가운데 어디로 옮기면 비기나요?",
  perpetual:
    "흑 차례예요. 흑 퀸을 고리를 두른 칸 가운데 어디로 옮기면 지지 않나요?",
};

/** 문제 하나를 찾는다 */
export const ddCaseOf = (id: string) => DD_CASES.find((c) => c.id === id);

/** 틀린 생각이 고른 칸이 왜 비기지 못하는지 */
const WHY_NOT: Readonly<Record<DdMistake, string>> = {
  near: "폰 곁에 서지만 스테일메이트를 노리지 못해 져요.",
  flee: "폰에서 떨어져 스테일메이트를 노리지 못해 져요.",
  capture: "체크가 아니어서 백이 다음 수에 메이트해요.",
  hang: "체크지만 백이 그 칸의 퀸을 바로 잡아 져요.",
  defend: "체크가 아니어서 백이 다음 수에 메이트해요.",
};

/** 정답 칸으로 옮긴 뒤 백이 스테일메이트를 만드는 수들(기보) */
export function ddStalemateLines(c: DdCase): string[] {
  const answer = ddAnswer(c) as string;
  const pos = parseFen(c.fen);
  const m = ddMove(c, answer);
  const after = applyMove(pos, m);
  return stalemateReplies(pos, m).map((r) => moveToSan(after, r));
}

/** 맞힌 뒤 해설: 판정이 본 것(스테일메이트를 만드는 백의 수, 체크)과 다른 칸마다 틀린 생각, 비김과 짐을 증명한 방법 */
export function explainDd(c: DdCase): string[] {
  const answer = ddAnswer(c) as string;
  const others = c.choices
    .filter((sq) => sq !== answer)
    .map((sq) => {
      const idea = ddIdeas(c, sq)[0] as DdMistake;
      return `${topic(sq)} ${WHY_NOT[idea]}`;
    });
  const proof =
    c.concept === "stalemate"
      ? "흑의 다른 수는 모두 지고 이 수만 비긴다는 것을, 기물이 적은 판의 결과를 모두 계산해 둔 표로 셌어요."
      : "흑의 다른 수는 모두 지고 이 수만 지지 않는다는 것을 컴퓨터가 끝까지 읽어 확인했어요.";
  if (c.concept === "stalemate") {
    const lines = ddStalemateLines(c);
    return [
      `흑 킹을 ${ro(answer)} 옮기면, 백이 ${obj(lines.join("·"))} 두는 순간 흑은 체크가 아닌데 둘 수가 없어 스테일메이트예요.`,
      ...others,
      proof,
    ];
  }
  const takes = parseFen(c.fen).board[ddMove(c, answer).to] !== "";
  return [
    `흑 퀸을 ${ro(answer)} 옮기면 ${takes ? "폰을 잡으며 " : ""}체크예요. 백이 어떻게 받아도 흑 퀸이 다시 체크할 수 있어, 같은 판이 되풀이돼요.`,
    ...others,
    proof,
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
        "흑 킹이 승급 칸이 아닌 폰 곁에 서거나 폰에서 떨어지면, 백 킹이 승급 칸을 지켜 폰이 퀸이 돼요.",
      ],
      fen: "4k3/4P3/5K2/8/8/8/8/8 w - - 0 1",
      marks: ["e8"],
    },
    {
      title: "퀸과 비숍 폰을 막는 흑 킹",
      body: [
        "백이 킹과 퀸, 흑이 킹과 c나 f 세로줄 폰 하나를 가진 판이에요. c·f 세로줄 폰을 **비숍 폰**이라고 불러요. 흑 폰이 2번째 가로줄까지 와 승급을 앞두고 있어요.",
        "퀸이 흑 킹과 폰을 한 가로줄에 두고 노리면, 폰이 움직일 때 흑 킹이 체크를 받으니 폰은 바로 승급하지 못해요. 이때 흑 킹은 폰 곁을 지나 폰 옆 구석(c폰이면 a1, f폰이면 h1)으로 갈 수 있어요.",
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
        "무한 체크 문제에서는 흑이 지는 쪽이에요. 백 퀸과 폰이 흑 킹 앞 칸(g7이나 b7)을 노려, 흑이 체크하지 않으면 백이 다음 수에 메이트해요. 그래서 흑 퀸은 체크를 끝없이 이어 갈 칸을 골라야 해요.",
        "백이 그 칸의 퀸을 바로 잡을 수 있는 체크는 체크가 끊겨 져요. 폰을 잡으면서 하는 체크라도 퀸이 잡히지 않고 체크를 이어 갈 수 있으면 지지 않아요.",
      ],
      fen: "6k1/6p1/8/6KQ/1r6/q2b4/8/8 w - - 0 1",
      marks: ["h5"],
    },
    {
      title: "요새",
      body: [
        "기물이 적은 편이 상대 킹이 들어올 수 없게 막아 비기는 것을 **요새**라고 불러요. 지키기만 해도 상대가 뚫을 길이 없어요.",
        "그림은 백이 a폰(a6)을 퀸으로 만들려는 판이에요. 승급 칸 a8에 흑 킹이 있어요. 백 비숍은 어두운 칸만 다니는데 a8은 밝은 칸이라, 비숍으로는 흑 킹을 a8에서 몰아낼 수 없어요. 흑 킹이 a8과 옆 칸을 오가면 백은 이기지 못하고 비겨요.",
        "요새는 판마다 모양이 달라 문제로 내지 않아요. 이 묶음 문제는 스테일메이트를 노리는 수비와 무한 체크예요.",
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
    question: DD_QUESTION[c.concept],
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
    "지는 쪽에서 비길 길을 찾아요. 킹을 스테일메이트가 되는 칸에 두거나, 퀸으로 체크를 끝없이 이어 가는 칸을 골라요.",
  pages: pages(),
  quizzes: DD_CASES.map(quizOf),
};
