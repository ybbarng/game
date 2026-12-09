import type { RaceEyeConcept } from "./puzzles";

/*
 * 수상전 「유가무가·큰 눈」 판단 문제(2026-12-09, docs/25 7-1 「유가무가·큰 눈」). puzzles.ts가 묶음으로 엮는다.
 * 흑이 먼저 둘 때 □ 흑 무리 수, △ 백 무리 수, 누가 먼저 따내는지 고른다. 흑이 따내는 판은 판단을 맞힌 뒤 끝까지 두어 따낸다.
 * 판은 공배 수를 바꾸기 쉬운 짜임 둘로 손으로 짰다(무작위로 두 무리를 키우는 판 찾기로는 공동 공배가 있는 눈 판이 나오지 않았다).
 * - 유가무가: 귀 한 칸 눈, 공동 공배 하나. 흑 눈·흑 승, 흑 눈·백 승, 백 눈·흑 승, 백 눈·백 승이 하나씩이다
 * - 큰 눈: 변의 네모 네 칸 눈(공동 공배 없음). 같은 넷이다. 귀의 네 칸 눈은 안을 메우는 수순에 패 모양이 끼어 변에 두었다
 * 「늘 흑」·「눈 있는 쪽이 이긴다」·「공배가 많은 쪽이 이긴다」 같은 지름길이 개념 묶음마다 둘씩만 맞게 나눴다(race-eyes.test.ts).
 * 판단(정답 셈)이 엔진 수상전 읽기와 같은지, 패·벽·끝까지 두기·넓혀 읽기는 bench race-eyes.strength.ts가 본다.
 * `solution`은 끝까지 두기에서 「정답 보기」가 두는 첫 수(흑이 이기는 수 가운데 하나)다. 백이 따내는 판은 끝까지 두기가 없어
 * 쓰지 않고, 정한 자리의 첫 점을 적어 둔다
 */
export const RACE_EYES: readonly {
  concept: RaceEyeConcept;
  black: string[];
  white: string[];
  target: string;
  mine: string;
  area: string[];
  solution: string;
}[] = [
  // 흑 눈(A9), 흑 3수(바깥 A7·공동 C9·눈) 대 백 3수: 흑 차례라 흑 승
  {
    concept: "yugamuga",
    black: ["A8", "B9", "B8", "B7", "C8", "C7"],
    white: ["D9", "D8", "D7"],
    target: "D8",
    mine: "B8",
    area: ["A9", "C9", "A7", "E9", "E8", "E7"],
    solution: "E8",
  },
  // 흑 눈(J1), 흑 바깥 공배 없음: 백 승
  {
    concept: "yugamuga",
    black: ["J2", "H1", "H2", "H3", "G2", "G3"],
    white: ["F1", "F2", "F3"],
    target: "F2",
    mine: "H2",
    area: ["J1", "G1", "E1", "E2", "E3"],
    solution: "J1",
  },
  // 백 눈(A1), 흑 바깥 공배 셋: 흑 승
  {
    concept: "yugamuga",
    black: ["D1", "D2", "D3"],
    white: ["A2", "B1", "B2", "B3", "C2", "C3"],
    target: "B2",
    mine: "D2",
    area: ["A1", "C1", "A3", "E1", "E2", "E3"],
    solution: "A3",
  },
  // 백 눈(J9), 흑 바깥 공배 둘: 백 승
  {
    concept: "yugamuga",
    black: ["F9", "F8", "F7"],
    white: ["J8", "H9", "H8", "H7", "G8", "G7"],
    target: "H8",
    mine: "F8",
    area: ["J9", "G9", "J7", "E9", "E8"],
    solution: "J9",
  },
  // 흑 네모 네 칸 눈(5수) 대 백 5수: 흑 차례라 흑 승
  {
    concept: "bigEye",
    black: ["C9", "C8", "C7", "D7", "E7", "F7", "F8", "F9"],
    white: ["G9", "G8", "G7", "H9", "H8", "H7", "H6"],
    target: "G9",
    mine: "C9",
    area: ["D9", "E9", "D8", "E8", "J9", "J8", "J7", "J6", "H5"],
    solution: "J9",
  },
  // 흑 네모 네 칸 눈(5수) 대 백 6수: 백 승
  {
    concept: "bigEye",
    black: ["C1", "C2", "C3", "D3", "E3", "F3", "F2", "F1"],
    white: ["G1", "G2", "G3", "H1", "H2", "H3", "H4", "H5"],
    target: "G1",
    mine: "C1",
    area: ["D1", "E1", "D2", "E2", "J1", "J2", "J3", "J4", "J5", "H6"],
    solution: "D1",
  },
  // 백 네모 네 칸 눈(5수) 대 흑 5수: 흑 차례라 흑 승
  {
    concept: "bigEye",
    black: ["C9", "C8", "C7", "B9", "B8", "B7", "B6"],
    white: ["G9", "G8", "G7", "F7", "E7", "D7", "D8", "D9"],
    target: "G9",
    mine: "C9",
    area: ["F9", "E9", "F8", "E8", "A9", "A8", "A7", "A6", "B5"],
    solution: "A9",
  },
  // 백 네모 네 칸 눈(5수) 대 흑 4수: 백 승
  {
    concept: "bigEye",
    black: ["C1", "C2", "C3", "B1", "B2", "B3"],
    white: ["G1", "G2", "G3", "F3", "E3", "D3", "D2", "D1"],
    target: "G1",
    mine: "C1",
    area: ["F1", "E1", "F2", "E2", "A1", "A2", "A3", "B4"],
    solution: "F1",
  },
];

/** 판 둘레의 벽(바깥에 활로가 있어 수상전에 끼지 않는 돌). 문제마다 `RACE_EYES`와 같은 차례 */
export const RACE_EYE_WALLS: readonly { black: string[]; white: string[] }[] = [
  {
    black: ["D6", "E6", "F6", "F7", "F8", "F9"],
    white: ["A6", "B6", "C6"],
  },
  {
    black: ["F4", "E4", "D4", "D3", "D2", "D1"],
    white: ["J4", "H4", "G4", "J3"],
  },
  {
    black: ["A4", "B4", "C4"],
    white: ["D4", "E4", "F4", "F3", "F2", "F1"],
  },
  {
    black: ["J6", "H6", "G6"],
    white: ["F6", "E6", "D6", "D7", "D8", "D9", "E7"],
  },
  {
    black: ["G6", "G5", "G4", "H4", "J4", "J5"],
    white: ["B9", "B8", "B7", "B6", "C6", "D6", "E6", "F6"],
  },
  {
    black: ["G4", "G5", "G6", "G7", "H7", "J7", "J6"],
    white: ["B1", "B2", "B3", "B4", "C4", "D4", "E4", "F4"],
  },
  {
    black: ["H9", "H8", "H7", "H6", "G6", "F6", "E6", "D6"],
    white: ["C6", "C5", "C4", "B4", "A4", "A5"],
  },
  {
    black: ["H1", "H2", "H3", "H4", "G4", "F4", "E4", "D4"],
    white: ["C4", "C5", "B5", "A5", "A4"],
  },
];
