// 끝내기 「역끝내기냐 큰 후수냐」 문제 자료(docs/23 바둑). 판은 엔진으로 찾았고 남의 책·기보에서 옮긴 것은 없다.
// - 크기 조합(역끝내기 / 큰 후수 / 작은 후수): 역끝내기부터 2/8/8, 6/8/4, 6/10/6, 큰 후수부터 2/10/6, 2/8/4, 6/10/2.
//   큰 후수 크기 하나, 두 후수가 같은지처럼 옛 판을 모두 풀던 요령은 여섯 가운데 넷까지만 맞힌다. 큰 후수가 모두 8점 아니면 10점이라
//   「역끝내기 + 작은 후수가 10점 이상이면 역끝내기부터」는 여섯을 모두 맞힌다(endgame-compare.test.ts의 이름 붙은 예외)
// - 정답은 첫 수 하나다. 가장 좋은 첫 수가 둘째보다 2점 앞서는지, 상대가 판 어디에 두어도 그 값을 지키는지는
//   bench endgame-checked.strength.ts가 끝까지 읽어 endgame-checked.json에 적는다. `line`도 그 기록의 수순이다
// - 6점짜리 백의 선수 모양은 세 판에 되풀이되지만 두 답에 모두 나오고, 판마다 다르게 돌려 놓았다

/** `rows`는 판 그림이다(위가 9줄, 왼쪽이 A, X 흑·O 백·「.」 빈 점). `line`은 정답부터 두 편이 끝까지 가장 좋게 둔 수순 */
const BOARDS: {
  id: string;
  rows: string[];
  spots: string[][];
  solution: string;
  line: string[];
}[] = [
  // 역끝내기 2점, 후수 8점·8점: 10점이 8점보다 커서 역끝내기부터
  {
    id: "endgame-compare-7",
    rows: [
      ".XXX.OOO.",
      "XXXO.XOOO",
      ".XXO.XOO.",
      "XXXXXOOOO",
      "XXXO..OOO",
      ".XXO.XXO.",
      "XXXOOOOO.",
      "X.X.XXXO.",
      "XXXX.XXOO",
    ],
    spots: [["E9", "E8", "E7"], ["E5", "F5", "E4"], ["D2"]],
    solution: "D2",
    line: ["D2", "E9", "E5", "E8", "E7", "F5", "E4"],
  },
  // 역끝내기 2점, 후수 10점·6점: 10점이 8점보다 커서 큰 후수부터
  {
    id: "endgame-compare-8",
    rows: [
      "OOXXX.XX.",
      "OOOXX.XXX",
      ".OOOOOXXX",
      ".OOX.OXXX",
      "OOOX.OOXX",
      ".OOX.OXXX",
      "OOOOXXXX.",
      "OOOXX.OXX",
      "OOOOO..X.",
    ],
    spots: [
      ["F9", "F8"],
      ["E6", "E5", "E4"],
      ["F2", "F1", "G1"],
    ],
    solution: "E4",
    line: ["E4", "F8", "F9", "F1", "E6", "E5", "F2", "G1"],
  },
  // 역끝내기 6점, 후수 8점·4점: 10점이 8점보다 커서 역끝내기부터
  {
    id: "endgame-compare-9",
    rows: [
      "XXX..OOO.",
      "XXX.XOOO.",
      "XXXXOOOOO",
      "XXO..OOOO",
      ".XO.XOOO.",
      "XXXXOOOO.",
      "XO.XO.OOO",
      "X..OOOXOO",
      "X.XXXXXXO",
    ],
    spots: [
      ["D9", "E9", "D8"],
      ["D6", "E6", "D5"],
      ["C3", "B2", "C2", "B1"],
    ],
    solution: "C2",
    line: ["C2", "D6", "E9", "E6", "D5", "C3", "B2"],
  },
  // 역끝내기 2점, 후수 8점·4점: 8점이 6점보다 커서 큰 후수부터
  {
    id: "endgame-compare-10",
    rows: [
      "OOOO..O.O",
      "XXOOOOOOO",
      "XOOXX.OO.",
      "XXOO..O..",
      ".XOOOXOOX",
      "X.OOXXXOX",
      "XXXXXXXXX",
      ".XXXXXXXX",
      "XXXX..X.X",
    ],
    spots: [["F7", "E6", "F6"], ["J7", "H6", "J6"], ["B4"]],
    solution: "F6",
    line: ["F6", "F7", "E6", "B4", "A5", "J6"],
  },
  // 역끝내기 6점, 후수 10점·2점: 10점이 8점보다 커서 큰 후수부터
  {
    id: "endgame-compare-11",
    rows: [
      "X.XXXXXXX",
      "X..OOOXXO",
      "XO.XO.OOO",
      "XXXXOO..O",
      ".XX.OOOOO",
      "XXXOOOXXO",
      "XOOOXXX..",
      "XXXXXOOO.",
      "...XXXXXX",
    ],
    spots: [["B9", "B8", "C8", "C7"], ["D5"], ["H3", "J3", "J2"]],
    solution: "J3",
    line: ["J3", "C8", "B9", "B8", "C7", "D5", "H3", "쉬기", "J2"],
  },
  // 역끝내기 6점, 후수 10점·6점: 12점이 10점보다 커서 역끝내기부터
  {
    id: "endgame-compare-12",
    rows: [
      "OXXXXXX.X",
      "OXXOOO..X",
      "OOO.OX.OX",
      ".OOOOXXXX",
      "OOXX..XXX",
      ".OOX.OXXX",
      "OOOOOXXX.",
      "OOX.OOXXX",
      "OO..XXXX.",
    ],
    spots: [
      ["H9", "G8", "H8", "G7"],
      ["E5", "F5", "E4"],
      ["D2", "C1", "D1"],
    ],
    solution: "G8",
    line: ["G8", "F5", "E5", "E4", "D1", "G7", "H8", "D2", "C1"],
  },
];

/** 판 그림에서 `stone`이 놓인 자리 이름 */
const pointsOf = (rows: readonly string[], stone: string) =>
  rows.flatMap((row, y) =>
    [...row].flatMap((c, x) =>
      c === stone ? [`${"ABCDEFGHJ"[x]}${9 - y}`] : [],
    ),
  );

export const ENDGAME_COMPARE = BOARDS.map(({ rows, ...rest }) => ({
  black: pointsOf(rows, "X"),
  white: pointsOf(rows, "O"),
  ...rest,
}));
