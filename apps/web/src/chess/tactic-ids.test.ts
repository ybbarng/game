// @vitest-environment node
// 전술 문제의 번호와 판을 짝지은 고정 목록. 푼 기록이 번호로 기기에 남으므로, 한번 내보낸 번호는 늘 같은 문제를 가리켜야 한다.
// 이 목록은 손으로만 고치고, 있는 줄은 바꾸거나 지우지 않는다. 문제를 바꾸면 `puzzles.ts`에 새 번호(`no`)를 적고 옛 번호를
// `RETIRED_TACTIC_IDS`에 넣은 뒤, 여기에는 새 번호의 줄만 더한다. 앞 문제를 빼서 뒤 번호가 밀려도 여기서 실패한다
import { describe, expect, it } from "vitest";

import { CHESS_PUZZLE_SETS, RETIRED_TACTIC_IDS } from "./puzzles";

/** 번호, 판(FEN의 말 자리), 정답 */
const ISSUED = `
fork-1 7k/8/8/Pp1Q4/8/1K1n4/3p4/5b2 Qh1+
fork-2 8/7k/7r/1N6/5b2/2K2B2/Q7/8 Qf7+
fork-3 5R2/8/B2nk1q1/8/8/5K2/6NR/8 Nf4+
fork-4 8/1k6/8/6p1/6rb/8/1P1Q4/5K2 Qd7+
fork-5 4n3/5b2/2k5/8/6p1/1P1R1NK1/7P/8 Ne5+
fork-6 1KN1B3/5p2/2Q2R2/8/8/k6q/8/8 Rf3+
fork-7 8/8/n5k1/8/1R1N4/8/Kp6/8 Rb6+
fork-8 1q5k/8/1N5n/3B4/8/8/5K1N/2R5 Rc8+
pin-1 8/2b4k/8/3b4/8/R4p2/5R2/2K5 Ra7
pin-2 3bk3/5b2/8/8/8/6K1/8/2RR4 Rc8
pin-3 8/8/2k2n2/4p3/6R1/6P1/7K/8 Rg6
pin-4 4kq2/8/8/p7/4P2R/7R/1K6/5n1B Rh8
pin-5 4n3/8/6k1/8/8/K7/4P1n1/2R5 Rg1
pin-6 6k1/4p3/8/6nP/8/R7/2K5/8 Rg3
pin-7 2R5/1p3K2/8/3n3k/8/8/3P4/8 Rc5
pin-8 8/6k1/8/8/8/2q5/8/1KBB4 Bb2
skewer-1 3kq3/8/3p2PQ/3P4/8/8/1R6/3K4 Rb8+
skewer-2 8/4Q3/K7/8/5k1P/8/3b4/8 Qg5+
skewer-3 8/8/1B3k2/8/5p1r/2N5/4K1b1/1N6 Bd8+
skewer-4 5bq1/8/1B1k4/5Q2/8/P5p1/1n2K3/7R Bc5+
skewer-5 8/8/3b1p2/7Q/5k2/8/R5K1/8 Qh2+
skewer-6 6q1/6k1/2P5/8/3N4/7K/7R/5B2 Rg2+
skewer-7 8/K7/5Q2/8/8/4k1P1/4r3/6q1 Qb6+
discovered-1 8/k7/8/8/7p/r1B1RR2/8/3K4 Bd4+
discovered-2 6K1/3R4/8/1P6/1r1N4/3k4/n6q/3B4 Nf3+
discovered-3 8/5k2/2R5/4p3/2N3nP/3R4/2q5/7K Nd6+
discovered-4 7r/6k1/4KN2/q1BR4/8/1P4N1/3r4/8 Bf8+
discovered-5 8/1R3Bk1/2p5/8/5P2/3q2p1/8/2K5 Bc4+
discovered-6 8/q7/8/4Pk2/2N2r2/2K5/B7/R7 Bb1+
discovered-7 B2k4/8/1R2P3/B4r2/8/6r1/8/1K4n1 Rb5+
discovered-8 7K/7p/1q6/8/8/2kB4/3R4/1rNR4 Ne2+
undermining-1 6K1/8/b5k1/8/8/4R3/4rB2/4n3 Rxe2
undermining-2 8/8/5bk1/2n5/7r/6K1/5R2/N7 Rxf6+
undermining-3 3KR3/8/p7/8/4r1nR/1kn5/8/8 Rxe4
undermining-4 6k1/8/8/4rb2/1P3N2/K2n4/1Q6/4B3 Nxd3
undermining-5 8/2N5/8/3K3P/3bB1k1/5n2/7r/8 Bxf3+
undermining-6 r7/8/8/4kp1K/P2n4/4B3/2b5/2Q5 Bxd4+
undermining-7 2R5/B7/3b4/1k6/8/3n4/2n5/2r2RK1 Rxc1
undermining-8 1r6/2Nn1nK1/8/8/Q7/1q1r4/3k4/8 Qxb3
overload-1 8/5N2/1n3R2/1R6/k1n5/6K1/1r6/8 Rxb2
overload-2 R7/7k/3R4/r4q2/8/2P5/8/5bK1 Rxa5
overload-3 3q4/1k6/2Rr3B/6n1/5K2/8/7P/8 Rxd6
overload-4 1Q6/1n5k/6b1/pr1n4/8/K1P5/R5B1/8 Bxd5
overload-5 8/3B4/6n1/3rR1K1/1k1Bb3/8/8/8 Rxd5
overload-6 8/8/5b2/2K2Q2/1n6/r2R3B/1q1n4/k7 Rxa3+
overload-7 qr1n3R/8/1r6/7P/1k1B4/8/Q4N2/4K3 Qxa8
overload-8 5R1K/4r2b/1p6/6P1/B6B/7k/8/4n3 Bxe1
overload-9 8/1K6/Qn2B3/6r1/2p3R1/4b3/8/2n4k Rxg5
interference-1 3K4/8/1B3R2/7N/8/P2bb2q/8/3B3k Bf3+
interference-2 6B1/7K/R7/Nk6/q4n2/6B1/1r6/8 Bc4+
interference-3 8/8/8/5PR1/3k2n1/4p3/8/2Nq2NK Ne2+
interference-4 4B3/2b4q/3N3k/2RKp3/8/2P5/8/7r Nf7+
interference-5 8/4N3/3NnR2/k7/6R1/8/q3B1p1/4K3 Nc4+
interference-6 q7/8/p7/2k2K2/8/5n2/P4N2/3Q4 Ne4+
interference-7 2K4b/7p/5k2/8/4q1P1/1R4Q1/6n1/8 Rf3+
interference-8 7n/2R5/1B3K2/4r3/4N3/8/k7/q4b2 Nc3+
intermezzo-1 2n5/1K6/8/2k3Br/8/2P5/8/8 Be3+
intermezzo-2 8/6k1/2KN4/1Q4B1/3b4/2n1R1q1/6P1/8 Qb7+
intermezzo-3 5B2/1R6/qnK5/8/8/8/8/4k3 Bb4+
intermezzo-4 8/q7/8/7B/5k1N/2K3n1/R3Q3/8 Qg4+
intermezzo-5 1n3K2/7r/R7/8/8/3B1k2/8/8 Rf6+
intermezzo-6 8/8/7b/7K/8/1r3N1k/3R4/8 Ng1+
intermezzo-7 8/8/1N6/k5p1/6R1/3n4/4K3/8 Nc4+
intermezzo-8 8/6B1/1Q1r4/4b2K/k7/8/8/8 Qa7+
intermezzo-9 8/5R2/7n/5p1B/2k5/3q4/8/KN1R4 Rc7+
intermezzo-10 6k1/8/7b/P4N2/3q4/1p2RB2/6n1/7K Re8+
trapped-1 b2K4/8/1R6/1N1k4/2R5/4P1n1/8/1N6 Rc8
trapped-2 8/8/1n6/3Q2n1/3K2k1/P1B5/8/8 Qc6
trapped-3 3n4/2k3N1/8/3P4/2N5/6b1/2PB4/6K1 Nf5
trapped-4 8/4R3/8/8/5k2/1Q6/6n1/3K4 Qh3
trapped-5 n1K5/8/8/1p3P2/8/7k/8/1B6 Kb7
trapped-6 3b4/8/5p2/1K6/1Q6/8/2k5/3n4 Qd6
trapped-7 8/n7/P2K4/2P5/4Q3/k7/8/8 Qb7
trapped-8 6n1/3k4/8/3K4/P7/8/5n2/7Q Qf3
clearance-1 7N/2RQ1K2/k7/8/1q6/6r1/2Pr4/8 Ra7+
clearance-2 2N1r3/1p6/8/8/6QR/3k2K1/3q3B/2n5 Qc4+
clearance-3 8/K7/8/B2q1p1N/k5r1/8/2R1Q3/7N Ra2+
clearance-4 5K2/8/1N6/8/2Q4b/k7/3q4/7r Qa4+
clearance-5 8/8/8/5rr1/6NK/4pp1R/5N2/5bk1 Rg3+
clearance-6 5nbk/8/8/8/6RB/5K2/7q/8 Bf6+
clearance-7 8/8/1n6/3r4/3NK3/3Q1R2/3q2rk/8 Rh3+
clearance-8 6bk/8/8/8/3R4/7K/1q1n4/6B1 Rh4+
clearance-9 8/8/8/5rr1/P5NK/4p2R/5N2/5bk1 Rg3+
xray-1 1n4R1/1rr3n1/1R6/B7/7P/8/8/1K4k1 Rxb8
xray-2 2n2r2/1nR5/1r6/4k3/2B5/1R5K/8/8 Rxb7
xray-3 R1n5/8/8/8/2r5/1k6/8/n1rRK3 Rxa1
xray-4 4k3/8/2Rb1rR1/2n5/7N/8/5r2/4K3 Rxd6
xray-5 2K5/8/R5b1/b3r1q1/8/6Q1/5B2/5k2 Rxg6
xray-6 3bQ3/8/2B1n1q1/3R3b/8/8/k4K2/8 Rxh5
xray-7 3RR1n1/3n4/4q3/5Q1K/4Pr2/8/b2k1r2/8 Rxd7+
xray-8 1k4K1/8/5R2/Rnr2Q2/8/b3q2P/8/8 Rxb5+
discovered-9 R7/5q1k/6r1/N5p1/8/1R2K3/B7/8 Rb7
interference-9 n4R2/7k/P7/8/4q3/1R6/5K2/8 Rb7+
clearance-10 5b1N/5R2/P2q2Pk/8/K7/8/8/8 Rh7+
clearance-11 7q/N4Q2/3N2n1/1KB1b1k1/7r/8/8/8 Qf5+
clearance-12 k7/prRN4/4N3/1q6/8/2K5/8/8 Rc8+
overload-10 2rk4/1Qb5/1nPn4/8/8/2P4K/7B/8 Bxd6
overload-11 8/4R2K/2B5/Nb6/8/1r2Pn2/3n4/3k4 Bxf3+
overload-12 8/Q6R/2K5/8/1P1q4/5n2/5k1r/8 Rxh2+
overload-13 3K4/5b2/P5Pn/8/6n1/7B/8/3k4 Bxg4+
intermezzo-11 n7/1Kp5/7P/6Br/7Q/5k1r/8/8 Qf4+
decoy-1 3b4/4q3/Kn6/5B2/5P2/7N/R7/7k Be4+
decoy-2 k7/p3q3/B4p2/1R2N3/2KP4/8/6n1/8 Rb8+
decoy-3 8/8/3Pq3/6KN/8/6R1/7k/7n Rg2+
decoy-4 1k6/p4q2/2R5/Kp6/2N5/3P4/8/8 Rc8+
decoy-5 k7/8/NP1q4/7p/7p/8/B3K3/8 Bd5+
decoy-6 5k2/6p1/p3R3/5K2/2q1N3/5P2/8/8 Re8+
decoy-7 3N2kn/3K1R2/1P2p3/2q5/8/8/8/8 Rg7+
undermining-9 4RK2/8/6R1/2P5/2n1r3/6nk/8/8 Rxg3+
xray-9 3RR1n1/3n4/1P2q1P1/5Q1K/5r2/6N1/b2k1r2/8 Rxd7+
`
  .trim()
  .split("\n");

const idOf = (row: string) => row.split(" ")[0] as string;

describe("전술 문제의 번호", () => {
  const now = CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
    p.kind === "tactic" ? [`${p.id} ${p.fen.split(" ")[0]} ${p.solution}`] : [],
  );

  it("지금 문제는 모두 그 번호로 처음 내보낸 판과 정답 그대로다", () => {
    expect(now.filter((row) => !ISSUED.includes(row))).toEqual([]);
  });

  it("옛 번호만 고정했다는 표시(`moved`)는 여기 정해 둔 문제에만 있다", () => {
    // 새로 고른 문제에 이 표시를 달면 새 문제 기준(`DEEP_SELECTED`)을 비켜 간다. 문제를 빼거나 차례를 바꿔 늘어날 때만 여기에 더한다
    expect(
      CHESS_PUZZLE_SETS.flatMap((s) => s.puzzles).flatMap((p) =>
        p.kind === "tactic" && p.moved ? [p.id] : [],
      ),
    ).toEqual(["interference-6", "interference-1", "interference-2"]);
  });

  it("번호 하나는 한 문제만 가리키고, 지금 쓰지 않는 번호는 다시 쓰지 않는 목록에 있다", () => {
    expect(new Set(ISSUED.map(idOf)).size).toBe(ISSUED.length);
    const used = new Set(now.map(idOf));
    expect(ISSUED.map(idOf).filter((id) => !used.has(id))).toEqual(
      ISSUED.map(idOf).filter((id) => RETIRED_TACTIC_IDS.includes(id)),
    );
  });
});
