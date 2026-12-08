// 룩 끝내기 방법(docs/26 6절 「룩 끝내기 기초」). 표본 판 모두를 따라가는 확인은 bench(`rook-ending.strength.ts`)가 맡고,
// 여기서는 방법이 위키백과의 수순과 같은 수를 고르는지, 표본 판 조건, 흑 컴퓨터의 수를 본다.
import { parseFen, squareAt, squareName } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  playRook,
  type RookEnding,
  rankFor,
  rookKey,
  toRookEnding,
} from "./krpkr";
import {
  lucenaCanonical,
  lucenaDefinition,
  lucenaMove,
  mirrorRook,
  philidorAttack,
  philidorMove,
  philidorStarts,
  proveLucena,
  rookOutcome,
} from "./rook-ending";

const fromFen = (fen: string): RookEnding => {
  const pos = parseFen(fen);
  const s = toRookEnding(pos.board, pos.turn);
  if (!s) throw new Error(`룩 끝내기 판이 아니다: ${fen}`);
  return s;
};

/** 칸 이름으로 수를 둔다 */
const play = (s: RookEnding, move: string) => {
  const [from, to] = move.split("-") as [string, string];
  return playRook(s, { from: squareAt(from), to: squareAt(to) });
};

const moveText = (g: { from: number; to: number; rule: string } | null) =>
  g ? `${squareName(g.from)}-${squareName(g.to)} ${g.rule}` : "없음";

describe("루세나 방법", () => {
  it("위키백과 첫 그림에서 1.Rd1+ … 7.Rb4(다리)까지 위키백과 수순과 같은 수를 둔다", () => {
    // 백 Kb8·b7·Rc1, 흑 Kd8·Ra2(위키백과 「Lucena position」 첫 그림)
    let s = fromFen("1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1");
    const line: string[] = [];
    for (const reply of [
      "d8-e7",
      "a2-a1",
      "a1-c1",
      "c1-b1",
      "b1-c1",
      "c1-b1",
    ]) {
      const g = lucenaMove(s);
      line.push(moveText(g));
      s = play(play(s, moveText(g).split(" ")[0] as string), reply);
    }
    line.push(moveText(lucenaMove(s)));
    expect(line).toEqual([
      "c1-d1 cut",
      "d1-d4 fourth",
      "b8-c7 out",
      "c7-b6 down",
      "b6-c6 down",
      "c6-b5 down",
      "d4-b4 bridge",
    ]);
  });

  it("다리를 놓은 뒤 흑이 어떻게 두어도 폰이 퀸이 된다(위키백과 첫 그림, 흑의 모든 응수)", () => {
    const s = fromFen("1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1");
    const p = proveLucena([s]);
    expect(p.failures).toEqual([]);
    expect(p.longest).toBe(10);
  });

  it("위키백과 첫 그림 꼴은 b~f폰과 흑 룩 가로줄 일곱을 바꾼 35판이다", () => {
    const list = lucenaCanonical();
    expect(list.length).toBe(35);
    for (const s of list) {
      expect(s.wk).toBe(s.p - 8);
      expect(rankFor("w", s.p)).toBe(7);
      expect(s.wr & 7).toBe((s.p & 7) + 1);
      expect(rankFor("w", s.wr)).toBe(1);
      expect(s.bk & 7).toBe((s.p & 7) + 2);
      expect(rankFor("w", s.bk)).toBe(8);
      expect(s.br & 7).toBe((s.p & 7) - 1);
    }
  });

  it("강의의 루세나 자리는 흑 킹이 h쪽인 245판과 그 거울 245판이고, 모두 흑 킹이 8번째 가로줄에서 폰과 두 세로줄 이상 떨어지고 백 룩이 그 사이 1번째 가로줄, 흑 룩이 폰 너머 옆 세로줄의 1~7번째 가로줄에 있다", () => {
    const list = lucenaDefinition();
    expect(list.length).toBe(490);
    // 거울 판은 서로 다른 판이다(같은 판이 두 번 들지 않는다)
    const keys = new Set(list.map(rookKey));
    expect(keys.size).toBe(490);
    // 위키백과 첫 그림 꼴(흑 킹이 두 세로줄)과 그 거울을 품는다
    expect(
      lucenaCanonical().every(
        (s) => keys.has(rookKey(s)) && keys.has(rookKey(mirrorRook(s))),
      ),
    ).toBe(true);
    for (const s of list) {
      const pf = s.p & 7;
      const side = Math.sign((s.bk & 7) - pf);
      expect(s.wk).toBe(s.p - 8);
      expect(rankFor("w", s.p)).toBe(7);
      expect(pf).toBeGreaterThanOrEqual(1);
      expect(pf).toBeLessThanOrEqual(6);
      expect(rankFor("w", s.bk)).toBe(8);
      expect(Math.abs((s.bk & 7) - pf)).toBeGreaterThanOrEqual(2);
      expect(rankFor("w", s.wr)).toBe(1);
      expect(((s.wr & 7) - pf) * side).toBeGreaterThan(0);
      expect(((s.bk & 7) - (s.wr & 7)) * side).toBeGreaterThan(0);
      expect(s.br & 7).toBe(pf - side);
      expect(rankFor("w", s.br)).toBeLessThanOrEqual(7);
    }
    expect(list.filter((s) => (s.bk & 7) > (s.p & 7)).length).toBe(245);
  });
});

// 흑 폰 e4·Kf4·Rh2, 백 Ke1·Ra3(위키백과 「Philidor position」 첫 그림). 위키백과는 흑 차례로 1...Rb2부터 보인다
const PHILIDOR = "8/8/8/8/4pk2/R7/7r/4K3 b - - 0 1";

describe("필리도르 방법", () => {
  it("폰이 셋째 줄에 오기 전에는 룩이 셋째 가로줄에서 기다린다(위키백과 2.Rc3·3.Rb3처럼)", () => {
    const s = play(fromFen(PHILIDOR), "h2-b2");
    const g = philidorMove(s);
    expect(g?.rule).toBe("hold");
    expect(rankFor("w", g?.to ?? -1)).toBe(3);
  });

  it("폰이 셋째 줄에 오면 룩이 8번째 가로줄로 가고, 흑 킹이 다가오면 뒤에서 체크한다(위키백과 4.Rb8! 5.Rf8+)", () => {
    // 위키백과 1...Rb2 2.Rc3 Ra2 3.Rb3 e3 뒤
    const s = fromFen("8/8/8/8/5k2/1R2p3/r7/4K3 w - - 0 1");
    expect(moveText(philidorMove(s))).toBe("b3-b8 behind");
    const t = play(play(s, "b3-b8"), "f4-f3");
    const g = philidorMove(t);
    expect(moveText(g)).toBe("b8-f8 check");
  });

  it("흑이 룩을 셋째 줄로 와서 바꾸자고 하면, 킹과 폰만 남아 비기는 판일 때 바꾼다", () => {
    // 흑 룩 d3(흑 폰 e4가 지킴)을 백 룩 a3이 잡으면 exd3 뒤 백 킹이 폰 앞
    const s = fromFen("8/8/8/8/4pk2/R2r4/8/4K3 w - - 0 1");
    const g = philidorMove(s);
    expect(moveText(g)).toBe("a3-d3 capture");
    const after = playRook(s, g as { from: number; to: number });
    for (const reply of ["e4-d3"])
      expect(rookOutcome(play(after, reply))).toBe("hold");
  });

  it("표본 판은 백 킹이 승급 칸, 폰 4번째 가로줄, 백 룩 셋째 가로줄, 흑 킹은 폰 옆이나 뒤", () => {
    const list = philidorStarts();
    expect(list.length).toBe(77872);
    for (const s of list.filter((_, i) => i % 97 === 0)) {
      expect(s.wk).toBe(s.p + 3 * 8);
      expect(rankFor("w", s.p)).toBe(4);
      expect(rankFor("w", s.wr)).toBe(3);
      expect(rankFor("w", s.bk)).toBeGreaterThanOrEqual(4);
    }
  });
});

describe("필리도르 연습의 흑 컴퓨터", () => {
  it("바로 이기는 수가 있으면 둔다(지키지 않은 백 룩 잡기)", () => {
    // 흑 룩 a3이 같은 가로줄의 지키지 않은 백 룩 h3을 잡을 수 있다
    const s = fromFen("8/8/8/8/4pk2/r6R/8/4K3 b - - 0 1");
    const m = philidorAttack(s);
    expect(m && `${squareName(m.from)}-${squareName(m.to)}`).toBe("a3-h3");
  });
});
