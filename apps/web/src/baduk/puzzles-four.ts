// 「네 곳 끝내기」 여섯 문제(docs/25 7절 「네 곳 끝내기를 새 판으로」). 경계에 곳이 넷 있고 흑이 어느 곳부터 둘지 고른다.
// 옛 번호를 다시 쓰지 않게 문제마다 번호를 적는다. 1·2·4·5·6번은 선수 이름표가 틀렸거나 요령으로 풀려 2027-01-01에 뺐고,
// 7·8·10·11번은 검토하다 올리기 전에 뺐다. 땅 안은 주인의 돌로 메워 읽을 자리를 줄였다(점수는 판 위의 돌과 땅을 함께 세니 그대로다)

export interface FourPuzzle {
  id: string;
  black: string[];
  white: string[];
  spots: string[][];
  solution: string;
  /** 곳마다, 거기부터 두면 정답보다 몇 점 손해인지(정답인 곳은 0) */
  losses: number[];
}

const four = (
  id: string,
  black: string,
  white: string,
  spots: string[][],
  solution: string,
  losses: number[],
): FourPuzzle => ({
  id: `endgame-four-${id}`,
  black: black.split(" "),
  white: white.split(" "),
  spots,
  solution,
  losses,
});

export const ENDGAME_FOUR: readonly FourPuzzle[] = [
  // 작은 흑의 선수(2점)와 더 큰 후수(6점). 크기 넷이 14·9번과 같아 크기만 보고는 갈리지 않는다
  four(
    "12",
    "F9 G9 H9 D8 E8 F8 H8 J8 D7 E7 F7 G7 H7 J7 E6 G6 H6 J6 F5 G5 H5 H4 D3 E3 H3 J3 E2 F2 G2 H2 F1 G1 H1 J1",
    "C9 D9 E9 A8 B8 A7 B7 C7 A6 B6 C6 B5 C5 D5 E5 B4 C4 D4 E4 A3 B3 C3 G3 B2 C2 D2 A1 B1 C1 D1",
    [["C8"], ["D6"], ["F4", "G4", "F3"], ["E1"]],
    "C8",
    [0, 4, 2, 4],
  ),
  // 두면 백이 단수가 되지만 후수인 곳(E2)과 가장 큰 후수(6점)
  four(
    "14",
    "A9 B9 C9 D9 E9 B8 C8 D8 B7 C7 D7 A6 B6 C6 D6 E6 F6 A5 B5 C5 B4 C4 A3 B3 C3 D3 E3 B2 C2 D2 B1 D1",
    "G9 H9 J9 E8 F8 G8 H8 F7 H7 G6 H6 J6 E5 G5 H5 J5 G4 H4 F3 G3 H3 J3 F2 H2 J2 E1 G1 H1",
    [["F9"], ["E7"], ["D5", "F5", "D4", "E4", "F4"], ["E2"]],
    "F5",
    [2, 2, 0, 2],
  ),
  // 흑의 선수가 가장 큰 곳이기도 하다(4점). 땅이 넓어 판 전체로는 읽지 못했다
  four(
    "3",
    "D9 D8 E8 D7 D6 E6 C5 D5 E5 C4 D4 D3 D2 E2 D1 E1",
    "F9 G8 F7 G7 F6 G6 F5 G5 E4 F4 E3 G3 G2 F1",
    [["E9"], ["F8"], ["E7"], ["F3", "F2"]],
    "F2",
    [2, 2, 2, 0],
  ),
  // 선수가 없다. 흑이 D4·C3에 두면 백 C4가 단수지만, 백이 이어도 다시 단수라 살릴 수 없다
  four(
    "9",
    "B6 B5 C5 D5 E5 A4 B4 E4 F4 B3 A2 C2 D2 B1 D1",
    "C9 D9 G9 B8 D8 G8 A7 B7 C7 E7 G7 A6 D6 E6 F6 G6 H6 J6 F5 G5 H5 J5 C4 G4 H4 J4 E3 F3 G3 H3 J3 E2 G2 J2 F1 H1",
    [["C6"], ["A5"], ["D4", "C3", "D3"], ["E1"]],
    "D3",
    [4, 4, 0, 4],
  ),
  // 작은 양선수(2점)와 더 큰 후수(4점). 크기 넷이 3번과 같다
  four(
    "13",
    "A9 A8 B8 C8 D8 A7 B7 E7 F7 B6 C6 D6 A5 B5 C5 D5 A4 B4 C4 D4 E4 A3 B3 C3 D3 E3 A2 B2 C2 D2 F2 G2 B1 C1 D1",
    "B9 C9 D9 E9 H9 F8 G8 H8 J8 G7 H7 J7 E6 F6 G6 J6 F5 G5 H5 J5 G4 H4 J4 F3 G3 H3 H2 J2 G1 H1 J1",
    [["E8"], ["E5"], ["F4"], ["E2", "E1", "F1"]],
    "E8",
    [0, 4, 4, 2],
  ),
  // 두면 백이 단수가 되지만 후수인 곳(D2)과 가장 큰 후수(8점)
  four(
    "15",
    "A9 B9 C9 E9 B8 C8 D8 E8 A7 B7 C7 F7 B6 C6 A5 B5 C5 D5 E5 B4 C4 D4 E4 A3 B3 B2 C2 B1 C1",
    "G9 H9 J9 F8 G8 H8 D7 G7 H7 J7 D6 G6 H6 F5 G5 H5 J5 G4 H4 C3 D3 E3 F3 G3 H3 J3 E2 F2 D1 F1",
    [["F9"], ["E7", "E6", "F6"], ["F4"], ["D2"]],
    "F6",
    [4, 0, 4, 4],
  ),
];
