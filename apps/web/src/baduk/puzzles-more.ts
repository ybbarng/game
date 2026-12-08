/*
 * 바둑 수 배우기 단원 나누기(2026-12-08) 때 더한 문제 넷(docs/25 7절). puzzles.ts가 묶음으로 엮는다.
 * 모두 엔진으로 무작위 판을 만들어 조건에 맞는 판을 골랐다. 같은 묶음 안에서는 정답 둘레 모양이 판 대칭으로도 겹치지 않고
 * (`shapeKey`), 판 대칭으로 돌려 여러 귀·변에 놓았다. 정한 자리 안에서는 어떤 수순으로 두어도 패 모양이 생기지 않는다
 * (읽기가 패를 둘 수 없는 수로 보아 결과가 달라지지 않게, widen-race.test.ts·endgame-four.test.ts).
 * - 넓혀서 살기: 판 끝 두 줄의 흑 무리를 셋째 줄 백 벽이 누른다. 흑이 먼저 두면 사는 첫 수가 하나뿐이고(다른 수는 실제로 따임),
 *   정답은 판 맨 끝 줄이며 지금 흑이 둘러싼 눈 자리 밖이다. 두면 눈 자리가 늘고, 백이 먼저 두면 흑이 살 수 없다
 *   (life.test.ts·widen-race.test.ts)
 * - 먹여치기: 첫 수는 노리는 무리의 활로에 두는 한 점 단수(아무것도 따내지 않고 환격도 아니다)이고,
 *   `within`수 안에 따내는 첫 수가 그 하나뿐이다. 반대쪽에서 바로 단수를 치면 백이 정답 자리에 이어 활로가 는다.
 *   판 전체 첫 수부터 잡기 읽기가 훑는 모든 수순(오답 쪽 포함)에서 같은 판 금지에 막히는 수가 0번이다
 *   (2026-12-08 HQ 결정으로 오답 쪽에 막힘이 있던 1·5·6·8번을 바꿈, study.test.ts·widen-race.test.ts)
 * - 수상전: 판 끝 띠 안에서 흑·백 무리가 맞붙고 셋째 줄은 벽이다. 빈 자리는 모두 두 무리의 공배이고,
 *   정답은 공동 공배가 아닌 백의 바깥 공배이며, 흑이 둘 수 있는 백의 바깥 공배는 정답 하나뿐이다(7번은 2026-12-08 검토로 바꿈).
 *   정답이면 백 무리를, 다른 수면 흑 무리를 실제로 따낸다(빅으로 끝나는 판 없음)
 *   (widen-race.test.ts)
 * - 네 곳 끝내기: 경계를 두 겹 벽으로 두고 네 줄에서 경계를 흔들어 곳 넷을 만들었다. 엔진 정답이 하나뿐이고,
 *   「양선수 → 흑의 선수 → 큰 후수」 차례와 같으며, 흑이 선수를 두면 백이 꼭 받고, 네 곳을 합친 자리에서도 패가 생기지 않는 판만
 *   골랐다(2026-12-08 검토로 곳끼리 맞닿아 패가 생기던 판을 바꿈, endgame-four.test.ts)
 */

import type { RaceLead } from "./puzzles";

type Stones = { black: string[]; white: string[] };

export const WIDEN: readonly (Stones & {
  target: string;
  area: string[];
  solution: string;
})[] = [
  {
    black: ["A2", "B2", "C2", "D2", "E2", "B1", "C1"],
    white: ["A3", "B3", "C3", "D3", "E3", "F3", "F2", "F1"],
    target: "A2",
    area: ["A1", "D1", "E1"],
    solution: "E1",
  },
  {
    black: ["E2", "F2", "G2", "H2", "E1", "G1", "H1"],
    white: ["D3", "E3", "F3", "G3", "H3", "J3", "D2", "D1"],
    target: "H2",
    area: ["J2", "F1", "J1"],
    solution: "J2",
  },
  {
    black: ["B9", "A8", "B8", "C8", "D8", "E8"],
    white: ["E9", "F9", "F8", "A7", "B7", "C7", "D7", "E7", "F7"],
    target: "A8",
    area: ["A9", "C9", "D9"],
    solution: "D9",
  },
  {
    black: ["D9", "F9", "D8", "E8", "F8", "G8", "H8"],
    white: ["C9", "J9", "C8", "J8", "C7", "D7", "E7", "F7", "G7", "H7", "J7"],
    target: "H8",
    area: ["E9", "G9", "H9"],
    solution: "H9",
  },
  {
    black: ["H8", "J8", "H7", "H6", "H5", "J5"],
    white: ["G9", "G8", "G7", "G6", "G5", "G4", "H4", "J4"],
    target: "H8",
    area: ["H9", "J9", "J7", "J6"],
    solution: "H9",
  },
  {
    black: ["A8", "B8", "A7", "A6", "B6", "B5", "A4", "B4"],
    white: ["C9", "C8", "C7", "C6", "C5", "C4", "A3", "B3", "C3"],
    target: "B8",
    area: ["A9", "B9", "B7", "A5"],
    solution: "B9",
  },
  {
    black: ["H8", "J8", "H7", "H6", "J6", "H5", "J5", "J4", "J3", "H2", "J2"],
    white: [
      "G9",
      "H9",
      "J9",
      "G8",
      "G7",
      "G6",
      "G5",
      "G4",
      "G3",
      "H3",
      "G2",
      "G1",
    ],
    target: "H2",
    area: ["J7", "H4", "H1", "J1"],
    solution: "H1",
  },
  {
    black: ["B7", "B6", "A5", "B5", "B4", "A3", "B3", "A2", "B2", "A1"],
    white: [
      "A9",
      "B9",
      "C9",
      "A8",
      "C8",
      "C7",
      "C6",
      "C5",
      "C4",
      "C3",
      "C2",
      "C1",
    ],
    target: "B2",
    area: ["B8", "A7", "A6", "A4", "B1"],
    solution: "A7",
  },
];

export const THROW_INS: readonly (Stones & {
  target: string;
  solution: string;
  within: number;
})[] = [
  {
    black: ["F4", "F3", "G3", "G2", "F1"],
    white: ["H4", "J3", "G1", "H1", "J1"],
    target: "J1",
    solution: "J2",
    within: 3,
  },
  {
    black: ["E4", "D3", "F3", "D2", "D1"],
    white: ["D4", "E3", "E2", "E1", "G1"],
    target: "E3",
    solution: "F1",
    within: 3,
  },
  {
    black: ["C9", "D9", "C8", "C7", "C6", "D6"],
    white: ["A9", "B9", "A7", "B6"],
    target: "A9",
    solution: "A8",
    within: 3,
  },
  {
    black: ["F7", "G7", "H7", "J7", "J6"],
    white: ["F9", "H9", "J9", "J8", "H6"],
    target: "J8",
    solution: "G9",
    within: 4,
  },
  {
    black: ["B7", "C7", "D6", "A5", "B5", "C5"],
    white: ["A9", "B9", "C9", "A7", "A6"],
    target: "A6",
    solution: "A8",
    within: 4,
  },
  {
    black: ["E8", "E7", "G7", "H7", "J7", "G6", "J6"],
    white: ["E9", "G9", "J9", "J8"],
    target: "J8",
    solution: "H9",
    within: 3,
  },
  {
    black: ["G4", "H4", "J4", "F3", "G3"],
    white: ["H3", "J3", "F2", "J2", "G1", "J1"],
    target: "H3",
    solution: "H1",
    within: 3,
  },
  {
    black: ["G8", "F7", "G7", "J7", "H6", "J6"],
    white: ["F9", "G9", "H8", "H7", "F6"],
    target: "H8",
    solution: "H9",
    within: 4,
  },
];

export const RACES: readonly (Stones & {
  target: string;
  mine: string;
  area: string[];
  solution: string;
})[] = [
  {
    black: ["C3", "D3", "E3", "F3", "B2", "F2", "A1", "B1", "F1"],
    white: ["A3", "B3", "C2", "D2", "D1", "E1"],
    target: "C2",
    mine: "B2",
    area: ["A2", "E2", "C1"],
    solution: "E2",
  },
  {
    black: ["D3", "E3", "F3", "D2", "G2", "H2", "D1", "H1", "J1"],
    white: ["G3", "H3", "J3", "E2", "F2", "F1"],
    target: "F2",
    mine: "H2",
    area: ["J2", "E1", "G1"],
    solution: "E1",
  },
  {
    black: ["F9", "A8", "B8", "F8", "C7", "D7", "E7", "F7"],
    white: ["C9", "D9", "C8", "D8", "E8", "A7", "B7"],
    target: "C8",
    mine: "A8",
    area: ["A9", "B9", "E9"],
    solution: "E9",
  },
  {
    black: ["D9", "D8", "H8", "J8", "D7", "E7", "F7", "G7"],
    white: ["E9", "F9", "G9", "E8", "G8", "H7", "J7"],
    target: "G8",
    mine: "J8",
    area: ["H9", "J9", "F8"],
    solution: "F8",
  },
  {
    black: ["H9", "H8", "G7", "G6", "G5", "G4", "H4", "J4"],
    white: ["G9", "G8", "H7", "J7", "H6", "J6", "J5"],
    target: "H7",
    mine: "H9",
    area: ["J9", "J8", "H5"],
    solution: "H5",
  },
  {
    black: ["A9", "B9", "B8", "B7", "C6", "C5", "A4", "B4", "C4"],
    white: ["C9", "C8", "C7", "A6", "B6", "A5"],
    target: "B6",
    mine: "B9",
    area: ["A8", "A7", "B5"],
    solution: "B5",
  },
  {
    black: [
      "F6",
      "G6",
      "H6",
      "J6",
      "F5",
      "F4",
      "F3",
      "G2",
      "H2",
      "J2",
      "H1",
      "J1",
    ],
    white: ["G5", "H5", "J5", "H4", "J4", "G3", "H3", "F2", "F1"],
    target: "G3",
    mine: "G2",
    area: ["G4", "J3", "G1"],
    solution: "G4",
  },
  {
    black: ["A7", "B7", "C7", "C6", "C5", "C4", "C3", "A2", "B2"],
    white: ["B6", "A5", "B5", "B4", "A3", "B3", "C2", "C1"],
    target: "B3",
    mine: "B2",
    area: ["A6", "A4", "A1", "B1"],
    solution: "A6",
  },
];

/*
 * 2026-12-09 수상전 응용: 끝까지 두어 따내기(docs/25 7-1 「수상전 응용」). 고른 조건은 race-apply.test.ts(처음 판·해설),
 * race-apply-play-a·b.test.ts(끝까지 두기), race-apply.strength.ts(정한 자리를 넓혀 읽기, 기록 race-apply-widened.json)가 다시 본다.
 * 판 끝 두 줄에 흑·백 무리가 맞붙고, 셋째 줄은 벽이다. 공동 공배가 하나이고, block·cut 판은 흑·백 바깥 공배가 같은 수,
 * extend 판은 흑 바깥 공배가 하나 적다. 여기에 첫 수를 하나로 정하는 갈래 하나를 더했다.
 * - block: 백의 바깥 공배 하나가 넓은 곳(정한 자리 밖 빈 점)으로 이어진다. 흑이 먼저 막지 않으면 백이 나가 잡을 수 없다
 * - cut: 백의 바깥 공배 하나가 약한 백 돌과 닿는다. 약한 백 돌의 활로는 넷이고, 끊는 자리를 빼면 셋이라 백이 이으면 공배가 둘 는다
 * - extend: 흑 바깥 공배가 백보다 하나 적고, 흑 공배 하나가 약한 흑 돌과 닿는다. 흑이 이으면 공배가 둘 늘어 이긴다(수 늘리기)
 * 그 뒤로는 백이 흑 공배를 메우며 가장 오래 버티고(엔진 `raceDefense`), 흑은 백의 바깥 공배부터 메우고 공동 공배는 마지막에 메워 따낸다.
 * 6·8번은 바깥 공배 둘 가운데 한쪽을 먼저 메우면 흑 돌이 스스로 단수가 되어, 판정이 틀린 수로 보고 해설이 차례를 짚는다.
 * 판은 손으로 짜고(바깥 공배 수를 세어 한 수 차로) 엔진으로 모든 수순을 확인했다. 갈래마다 판 대칭으로 여러 귀·변에 놓았다
 * (대칭에 따라 백 응수의 차례가 달라져 흑에게 남는 수가 생기는 놓임은 뺐다). 1번은 검토(#601)에서 넓혀 읽으니 막은 돌이 약해
 * 가르치는 수가 지는 판이라, 길목 오른쪽(J2)을 열고 J열 흑 돌을 뺐다
 */
export const RACE_APPLIES: readonly (Stones & {
  lead: RaceLead;
  target: string;
  mine: string;
  area: string[];
  solution: string;
})[] = [
  {
    lead: "block",
    black: ["E3", "F3", "G3", "B2", "C2", "D2", "D1", "H1"],
    white: ["A3", "B3", "C3", "D3", "A2", "E2", "F2", "G2", "A1", "F1"],
    target: "E2",
    mine: "B2",
    area: ["H2", "B1", "C1", "E1", "G1"],
    solution: "H2",
  },
  {
    lead: "cut",
    black: [
      "B8",
      "B7",
      "A6",
      "B6",
      "D6",
      "C5",
      "E5",
      "F4",
      "C3",
      "E3",
      "A2",
      "B2",
      "C2",
      "D2",
      "A1",
      "B1",
    ],
    white: ["A9", "B9", "C9", "C8", "C7", "C6", "B5", "A4", "B4", "D4", "B3"],
    target: "B5",
    mine: "B8",
    area: ["A8", "A7", "A5", "D5", "C4", "E4", "A3", "D3"],
    solution: "C4",
  },
  {
    lead: "block",
    black: ["D9", "H9", "B8", "C8", "D8", "H8", "E7", "G7"],
    white: ["A9", "F9", "A8", "E8", "F8", "G8", "A7", "B7", "C7", "D7"],
    target: "E8",
    mine: "B8",
    area: ["B9", "C9", "E9", "G9", "F7"],
    solution: "F7",
  },
  {
    lead: "cut",
    black: [
      "E9",
      "G9",
      "H9",
      "J9",
      "D8",
      "J8",
      "E7",
      "G7",
      "F6",
      "G6",
      "H5",
      "H4",
      "H3",
      "H2",
    ],
    white: [
      "F8",
      "H8",
      "H7",
      "H6",
      "J6",
      "G5",
      "G4",
      "G3",
      "G2",
      "J2",
      "G1",
      "H1",
      "J1",
    ],
    target: "H6",
    mine: "H2",
    area: ["F9", "E8", "G8", "F7", "J7", "J5", "J4", "J3"],
    solution: "G8",
  },
  {
    lead: "extend",
    black: [
      "H8",
      "J8",
      "H6",
      "J6",
      "G5",
      "G4",
      "G3",
      "G2",
      "J2",
      "G1",
      "H1",
      "J1",
    ],
    white: [
      "F9",
      "G9",
      "F8",
      "F7",
      "G7",
      "H7",
      "F6",
      "G6",
      "H5",
      "H4",
      "J4",
      "H3",
    ],
    target: "H5",
    mine: "H6",
    area: ["H9", "J9", "G8", "J7", "J5", "J3", "H2"],
    solution: "J7",
  },
  {
    lead: "block",
    black: ["A9", "A8", "E8", "F8", "G8", "H8", "A7", "C7", "D7"],
    white: ["D9", "J9", "B8", "C8", "D8", "J8", "E7", "F7", "G7", "H7", "J7"],
    target: "D8",
    mine: "H8",
    area: ["B9", "C9", "E9", "F9", "G9", "H9", "B7"],
    solution: "B7",
  },
  {
    lead: "extend",
    black: [
      "A3",
      "B3",
      "C3",
      "D3",
      "E3",
      "H3",
      "A2",
      "F2",
      "H2",
      "A1",
      "B1",
      "F1",
      "H1",
    ],
    white: ["F4", "G4", "H4", "J4", "F3", "G3", "C2", "D2", "E2", "G2", "D1"],
    target: "E2",
    mine: "F2",
    area: ["J3", "B2", "J2", "C1", "E1", "G1", "J1"],
    solution: "G1",
  },
  {
    lead: "block",
    black: ["H8", "H7", "H6", "H5", "G4", "G2", "G1", "H1", "J1"],
    white: ["G9", "H9", "J9", "G8", "G7", "G6", "G5", "H4", "J4", "H3", "H2"],
    target: "H4",
    mine: "H8",
    area: ["J8", "J7", "J6", "J5", "G3", "J3", "J2"],
    solution: "G3",
  },
];

/*
 * 2026-12-08 둘째 묶음(양단수·촉촉수·옥집·좁혀서 잡기, docs/25 7-1). 고른 조건은 tesuji-more.test.ts·life-more.test.ts가 판마다 다시 본다.
 * - 양단수: 첫 수 한 점으로 활로 둘이던 서로 다른 백 무리 둘이 함께 단수가 되고, 두 무리 가운데 하나를 두 수 안에 따내는 첫 수가
 *   그 하나뿐이다(엔진 `captureMoves`에 두 무리를 함께 넘김). 어느 한 무리만 노리면 두 수 안에 못 따낸다
 * - 촉촉수: 첫 수는 한 점을 내주지 않는 단수이고, 백이 단수된 곳에 이으면 다른 백 돌과 이어진 무리도 활로가 하나뿐이다.
 *   `within`수 안에 따내는 첫 수가 그 하나뿐이고, 판 전체 첫 수부터 잡기 읽기가 훑는 모든 수순에서 같은 판 금지에 막히는 수가 0번이다
 */
export const DOUBLE_ATARIS: readonly (Stones & {
  target: string;
  also: string;
  solution: string;
  within: number;
})[] = [
  {
    black: ["E5", "D4", "D2", "E1"],
    white: ["E4", "E2"],
    target: "E4",
    also: "E2",
    solution: "E3",
    within: 2,
  },
  {
    black: ["C7", "D6", "E5"],
    white: ["C6", "D5"],
    target: "C6",
    also: "D5",
    solution: "C5",
    within: 2,
  },
  {
    black: ["A7", "C7", "C6", "D5", "B4", "C4"],
    white: ["B7", "B5", "C5"],
    target: "B7",
    also: "B5",
    solution: "B6",
    within: 2,
  },
  {
    black: ["E7", "G7", "E6", "G6", "G4"],
    white: ["F7", "F6", "G5"],
    target: "F7",
    also: "G5",
    solution: "F5",
    within: 2,
  },
  {
    black: ["F5", "H5", "J5", "E4", "J3"],
    white: ["F4", "H4", "J4"],
    target: "F4",
    also: "H4",
    solution: "G4",
    within: 2,
  },
  {
    black: ["F9", "D8", "G8", "E7", "G6"],
    white: ["C9", "D9", "E8", "F8", "G7"],
    target: "E8",
    also: "G7",
    solution: "F7",
    within: 2,
  },
  {
    black: ["J5", "G4", "H4", "F3"],
    white: ["J4", "G3", "J3"],
    target: "J4",
    also: "G3",
    solution: "H3",
    within: 2,
  },
  {
    black: ["J7", "G6", "F5", "J5"],
    white: ["H6", "J6", "G5"],
    target: "H6",
    also: "G5",
    solution: "H5",
    within: 2,
  },
];

export const CONNECT_DIES: readonly (Stones & {
  target: string;
  solution: string;
  within: number;
})[] = [
  {
    black: ["A3", "C3", "D3", "E2"],
    white: ["A2", "C2", "D2", "A1", "C1"],
    target: "A2",
    solution: "B2",
    within: 2,
  },
  {
    black: ["B8", "C8", "D8"],
    white: ["A9", "C9", "D9"],
    target: "C9",
    solution: "E9",
    within: 2,
  },
  {
    black: ["E2", "F2", "G2"],
    white: ["E1", "G1"],
    target: "E1",
    solution: "D1",
    within: 2,
  },
  {
    black: ["B7", "D7", "B6", "D6", "D5", "B4", "C4"],
    white: ["C7", "C6", "B5"],
    target: "C7",
    solution: "C8",
    within: 2,
  },
  {
    black: ["B8", "C8", "D7", "B6", "A5"],
    white: ["A7", "C7", "A6"],
    target: "C7",
    solution: "C6",
    within: 2,
  },
  {
    black: ["H7", "F6", "E5", "H5", "J5", "F4", "G4"],
    white: ["J7", "G6", "J6", "F5", "G5"],
    target: "J7",
    solution: "J8",
    within: 2,
  },
  {
    black: ["G6", "H6", "J5", "H3", "J3"],
    white: ["G5", "H4", "J4"],
    target: "H4",
    solution: "G4",
    within: 2,
  },
  {
    black: ["G4", "H4", "E3", "J3", "F2", "G2"],
    white: ["F3", "H3"],
    target: "H3",
    solution: "H2",
    within: 2,
  },
];

/*
 * - 좁혀서 잡기: 판 끝 띠의 백 무리를 흑 벽이 누른다. 넓혀서 살기의 잡는 쪽이다. 정답은 판 맨 끝 줄, 지금 백이 둘러싼 눈 자리 밖이고,
 *   백이 먼저 그 자리에 두면 백이 둘러싼 눈 자리가 늘고 백이 산다. 흑이 먼저 두면 잡는 첫 수가 그 하나뿐이고 다른 수는 백이 산다
 * - 옥집: 귀·변의 백 무리. 정답을 두면 백의 눈 모양 빈 자리(사방이 백 돌·판 끝) 둘 가운데 하나는 둘레 백 돌이 한 무리라 진짜 눈이고,
 *   하나는 둘레 백 돌이 끊긴 옥집이라 백이 잡힌다. 백이 먼저 그 자리에 두면 두 눈으로 산다(벤슨 방법)
 * 두 묶음 모두 정한 자리 안에서 어떤 차례로 두어도 같은 판이 다시 나오지 않는다(life-ko.test.ts)
 */
export const NARROWS: readonly (Stones & {
  target: string;
  area: string[];
  solution: string;
})[] = [
  {
    black: ["E9", "E8", "A7", "B7", "C7", "D7", "E7"],
    white: ["B9", "D9", "B8", "C8", "D8"],
    target: "B8",
    area: ["A8", "A9", "C9"],
    solution: "A8",
  },
  {
    black: [
      "B9",
      "C9",
      "B8",
      "C8",
      "B7",
      "C7",
      "D7",
      "E7",
      "F7",
      "G7",
      "H7",
      "J7",
    ],
    white: ["F9", "G9", "H9", "D8", "E8", "F8", "G8", "H8", "J8"],
    target: "J8",
    area: ["J9", "E9", "D9"],
    solution: "D9",
  },
  {
    black: [
      "G9",
      "H9",
      "J9",
      "G8",
      "J8",
      "G7",
      "G6",
      "G5",
      "G4",
      "G3",
      "G2",
      "G1",
      "H1",
      "J1",
    ],
    white: ["H7", "H6", "H5", "J5", "H4", "H3", "J3", "J2"],
    target: "H7",
    area: ["H8", "J7", "J6", "J4", "H2"],
    solution: "J7",
  },
  {
    black: ["A6", "B6", "C6", "C5", "C4", "C3", "C2", "C1"],
    white: ["B5", "B4", "A3", "B3", "A2", "B2", "B1"],
    target: "B1",
    area: ["A1", "A4", "A5"],
    solution: "A5",
  },
  {
    black: ["B9", "B8", "G8", "B7", "C7", "D7", "E7", "F7", "G7", "H7", "J7"],
    white: ["D9", "F9", "G9", "H9", "C8", "D8", "E8", "F8", "H8"],
    target: "H8",
    area: ["J8", "J9", "E9", "C9"],
    solution: "J8",
  },
  {
    black: ["A3", "B3", "C3", "D3", "E3", "F3", "G3", "H3", "H2", "G1", "H1"],
    white: ["A2", "B2", "C2", "D2", "E2", "F2", "G2", "A1", "C1", "D1"],
    target: "A2",
    area: ["B1", "E1", "F1"],
    solution: "F1",
  },
  {
    black: ["A3", "B3", "C3", "D3", "E3", "F3", "G3", "A2", "G2", "A1", "G1"],
    white: ["B2", "C2", "D2", "E2", "F2", "D1", "F1"],
    target: "B2",
    area: ["B1", "C1", "E1"],
    solution: "B1",
  },
  {
    black: ["C9", "C8", "C7", "C6", "C5", "C4", "C3", "A2", "B2", "C2"],
    white: ["A8", "B8", "A7", "A6", "A5", "B5", "B4", "A3", "B3"],
    target: "B8",
    area: ["B9", "A9", "B7", "B6", "A4"],
    solution: "B9",
  },
];

export const FALSE_EYES: readonly (Stones & {
  target: string;
  area: string[];
  solution: string;
})[] = [
  {
    black: ["G9", "G8", "G7", "G6", "G5", "G4", "H4", "J4"],
    white: ["H9", "H8", "J8", "J7", "H6", "H5", "J5"],
    target: "H9",
    area: ["J9", "H7", "J6"],
    solution: "H7",
  },
  {
    black: ["D3", "E3", "F3", "G3", "H3", "J3", "D2", "D1"],
    white: ["E2", "G2", "H2", "J2", "E1", "F1", "H1"],
    target: "J2",
    area: ["J1", "G1", "F2"],
    solution: "F2",
  },
  {
    black: ["D9", "E9", "E8", "E7", "A6", "B6", "C6", "D6", "E6"],
    white: ["B9", "C9", "A8", "B8", "D8", "C7", "D7"],
    target: "A8",
    area: ["A7", "A9", "B7", "C8"],
    solution: "B7",
  },
  {
    black: [
      "A9",
      "G9",
      "A8",
      "B8",
      "G8",
      "A7",
      "G7",
      "A6",
      "B6",
      "C6",
      "D6",
      "E6",
      "F6",
      "G6",
    ],
    white: ["B9", "C9", "E9", "F9", "D8", "F8", "B7", "C7", "D7", "E7", "F7"],
    target: "B7",
    area: ["C8", "D9", "E8"],
    solution: "C8",
  },
  {
    black: ["D4", "E4", "F4", "G4", "H4", "J4", "D3", "G3", "H3", "D2", "D1"],
    white: ["E3", "F3", "E2", "G2", "H2", "J2", "F1", "G1", "H1"],
    target: "J2",
    area: ["J3", "J1", "F2", "E1"],
    solution: "E1",
  },
  {
    black: ["D4", "E4", "F4", "G4", "H4", "J4", "D3", "D2", "D1", "E1", "F1"],
    white: ["F3", "G3", "J3", "E2", "F2", "H2", "J2", "G1", "H1"],
    target: "J3",
    area: ["J1", "H3", "G2", "E3"],
    solution: "H3",
  },
  {
    black: ["A4", "B4", "C4", "D4", "E4", "F4", "F3", "F2", "D1", "E1", "F1"],
    white: ["A3", "B3", "C3", "A2", "B2", "D2", "E2", "B1", "C1"],
    target: "A3",
    area: ["A1", "C2", "D3", "E3"],
    solution: "D3",
  },
  {
    black: [
      "A7",
      "B7",
      "C7",
      "D7",
      "A6",
      "D6",
      "D5",
      "D4",
      "D3",
      "D2",
      "A1",
      "B1",
      "C1",
      "D1",
    ],
    white: ["B6", "C6", "A5", "C5", "A4", "B4", "B3", "C3", "A2", "B2"],
    target: "A5",
    area: ["B5", "C4", "A3", "C2"],
    solution: "C4",
  },
];

export const ENDGAME_FOUR: readonly (Stones & {
  spots: string[][];
  solution: string;
})[] = [
  {
    black: [
      "C9",
      "C8",
      "C7",
      "C6",
      "D6",
      "E6",
      "D5",
      "E5",
      "D4",
      "E4",
      "D3",
      "E3",
      "D2",
      "D1",
      "E1",
    ],
    white: [
      "D9",
      "F9",
      "E8",
      "F7",
      "F6",
      "G6",
      "F5",
      "G5",
      "F4",
      "G4",
      "G3",
      "F2",
      "G2",
      "G1",
    ],
    spots: [["D8", "D7", "E7"], ["F3"], ["E2"], ["F1"]],
    solution: "D8",
  },
  {
    black: [
      "F9",
      "G9",
      "E8",
      "F8",
      "G8",
      "G7",
      "F6",
      "G6",
      "F5",
      "G5",
      "E4",
      "F4",
      "G4",
      "E3",
      "F2",
      "E1",
    ],
    white: [
      "D9",
      "E9",
      "C8",
      "C7",
      "E7",
      "D6",
      "E6",
      "D5",
      "E5",
      "C4",
      "D3",
      "C2",
      "D2",
      "D1",
    ],
    spots: [["D8", "D7"], ["F7"], ["D4"], ["E2"]],
    solution: "D8",
  },
  {
    black: [
      "D9",
      "D8",
      "E8",
      "D7",
      "D6",
      "E6",
      "C5",
      "D5",
      "E5",
      "C4",
      "D4",
      "D3",
      "D2",
      "E2",
      "D1",
      "E1",
    ],
    white: [
      "F9",
      "G8",
      "F7",
      "G7",
      "F6",
      "G6",
      "F5",
      "G5",
      "E4",
      "F4",
      "E3",
      "G3",
      "G2",
      "F1",
    ],
    spots: [["E9"], ["F8"], ["E7"], ["F3", "F2"]],
    solution: "F2",
  },
  {
    black: [
      "F9",
      "F8",
      "G8",
      "G7",
      "F6",
      "G6",
      "F5",
      "G5",
      "F4",
      "G4",
      "D3",
      "F3",
      "G3",
      "E2",
      "F2",
      "E1",
      "F1",
    ],
    white: [
      "D9",
      "D8",
      "E8",
      "D7",
      "E7",
      "D6",
      "E6",
      "D5",
      "E5",
      "D4",
      "E4",
      "C3",
      "C2",
      "D1",
    ],
    spots: [["E9"], ["F7"], ["E3"], ["D2"]],
    solution: "D2",
  },
  {
    black: [
      "D9",
      "E9",
      "D8",
      "E8",
      "D7",
      "E7",
      "F7",
      "D6",
      "E6",
      "C5",
      "F5",
      "C4",
      "D4",
      "C3",
      "D3",
      "C2",
      "D2",
      "C1",
    ],
    white: [
      "G9",
      "F8",
      "G7",
      "G6",
      "G5",
      "E4",
      "F4",
      "E3",
      "F3",
      "E2",
      "F2",
      "E1",
      "F1",
    ],
    spots: [["F9"], ["F6"], ["D5", "E5"], ["D1"]],
    solution: "F9",
  },
  {
    black: [
      "F9",
      "E8",
      "F8",
      "E7",
      "F7",
      "E6",
      "F6",
      "F5",
      "G5",
      "F4",
      "E3",
      "G3",
      "G2",
      "F1",
      "G1",
    ],
    white: [
      "C9",
      "D9",
      "C8",
      "D8",
      "C7",
      "D7",
      "C6",
      "D6",
      "C5",
      "E5",
      "D4",
      "D3",
      "D2",
      "E2",
      "F2",
      "C1",
      "D1",
    ],
    spots: [["E9"], ["E4"], ["F3"], ["E1"]],
    solution: "E4",
  },
];
