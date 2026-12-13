// 킹+비숍+나이트 대 킹: 수 만들기가 엔진과 같은지, W 기동 수순이 규칙에 맞고 메이트로 끝나는지, 연습 판정의 표 없는 갈래.
// 메이트 거리 표 자체(가장 긴 33수, 두 칸 색, 엔진 한 수 메이트)는 만드는 데 몇 초 걸려 bench(apps/web `kbnk.strength.ts`)가 본다.
// 이 파일의 시험은 표를 만들지 않는다(`kbnkReady`가 끝까지 거짓인지 마지막 시험이 본다).
import {
  legalMoves,
  type Position,
  parseFen,
  applyMove as play,
  squareAt,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  type KbnkBoard,
  kbnkBlackMoves,
  kbnkCheck,
  kbnkIndex,
  kbnkMated,
  kbnkMirror,
  kbnkReady,
  kbnkStalemate,
  kbnkWhiteMoves,
} from "./kbnk";
import {
  KBNK_DRIVE_JOIN,
  KBNK_DRIVE_START,
  KBNK_FINISH_FROM,
  type KbnkLine,
  kbnkDrillLines,
  kbnkDriveLength,
  kbnkDriveLine,
  kbnkLineBoard,
  kbnkLineMove,
  kbnkMirrorLine,
  kbnkPhase1Line,
  kbnkPlay,
  kbnkVerdict,
  kbnkWLine,
} from "./kbnk-line";

const sq = squareAt;

function fenOf(s: KbnkBoard, turn: "w" | "b"): string {
  const cells = Array<string>(64).fill("");
  cells[s.wk] = "K";
  cells[s.bk] = "k";
  cells[s.b] = "B";
  cells[s.n] = "N";
  const rows: string[] = [];
  for (let y = 0; y < 8; y++) {
    let row = "";
    let empty = 0;
    for (let x = 0; x < 8; x++) {
      const c = cells[y * 8 + x] as string;
      if (!c) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += c;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join("/")} ${turn} - - 0 1`;
}

/** 놓일 수 있는 판 가운데 칸 번호로 고르게 뽑은 표본(두 칸 색 비숍 모두, 늘 같은 판) */
function samples(every: number): KbnkBoard[] {
  const out: KbnkBoard[] = [];
  let i = 0;
  for (let wk = 0; wk < 64; wk++)
    for (let bk = 0; bk < 64; bk++)
      for (let b = 0; b < 64; b++)
        for (let n = 0; n < 64; n++) {
          if (kbnkIndex(wk, bk, b, n) < 0) continue;
          if (i++ % every === 0) out.push({ wk, bk, b, n });
        }
  return out;
}

/** 판을 180도 돌린 칸(a1↔h8). 칸 색이 그대로다 */
const rotate = (i: number) => 63 - i;

function rotateLine(line: KbnkLine): KbnkLine {
  const r = rotate;
  return {
    start: {
      wk: r(line.start.wk),
      bk: r(line.start.bk),
      b: r(line.start.b),
      n: r(line.start.n),
    },
    white: line.white.map((m) => ({ ...m, from: r(m.from), to: r(m.to) })),
    black: line.black.map(r),
  };
}

/** 수순을 엔진으로 끝까지 두어, 수마다 엔진의 둘 수 있는 수에 들고 마지막이 체크메이트인지 본다 */
function playOnEngine(line: KbnkLine): { illegal: string[]; mated: boolean } {
  let pos: Position = parseFen(fenOf(line.start, "w"));
  const illegal: string[] = [];
  line.white.forEach((m, i) => {
    const white = legalMoves(pos).find(
      (x) => x.from === m.from && x.to === m.to,
    );
    if (!white) illegal.push(`${i + 1}수 백`);
    else pos = play(pos, white);
    const reply = line.black[i];
    if (reply === undefined) return;
    const black = legalMoves(pos).find((x) => x.to === reply);
    if (!black) illegal.push(`${i + 1}수 흑`);
    else pos = play(pos, black);
  });
  return { illegal, mated: legalMoves(pos).length === 0 };
}

describe("킹+비숍+나이트 대 킹: 수 만들기가 엔진과 같다", () => {
  const boards = samples(4999);

  it("표본은 두 칸 색 비숍을 모두 담는다", () => {
    const light = boards.filter((s) => ((s.b & 7) + (s.b >> 3)) % 2 === 0);
    expect(light.length).toBeGreaterThan(100);
    expect(boards.length - light.length).toBeGreaterThan(100);
  });

  it("흑 킹이 둘 수 있는 칸이 엔진과 같다", () => {
    for (const s of boards) {
      const engine = legalMoves(parseFen(fenOf(s, "b")))
        .map((m) => m.to)
        .sort((a, b) => a - b);
      const mine = kbnkBlackMoves(s)
        .map((m) => m.to)
        .sort((a, b) => a - b);
      expect(mine).toEqual(engine);
    }
  });

  it("백이 둘 수 있는 수가 엔진과 같다(흑 킹이 체크가 아닌 판)", () => {
    for (const s of boards) {
      if (kbnkCheck(s)) continue;
      const engine = legalMoves(parseFen(fenOf(s, "w")))
        .map((m) => `${m.from}-${m.to}`)
        .sort();
      const mine = kbnkWhiteMoves(s)
        .map((m) => `${m.from}-${m.to}`)
        .sort();
      expect(mine).toEqual(engine);
    }
  });

  it("체크와 메이트·스테일메이트 판정이 엔진과 같다", () => {
    for (const s of boards) {
      const pos = parseFen(fenOf(s, "b"));
      const none = legalMoves(pos).length === 0;
      expect(kbnkMated(s)).toBe(none && kbnkCheck(s));
      expect(kbnkStalemate(s)).toBe(none && !kbnkCheck(s));
    }
  });

  it("좌우로 뒤집으면 비숍 칸 색이 바뀐다(어두운 칸 비숍 판을 밝은 칸 표로 찾는 까닭)", () => {
    for (const s of boards)
      expect(((kbnkMirror(s.b) & 7) + (kbnkMirror(s.b) >> 3)) % 2).not.toBe(
        ((s.b & 7) + (s.b >> 3)) % 2,
      );
  });
});

describe("W 기동 수순", () => {
  it("위키백과 수순 21수가 규칙에 맞고 체크메이트로 끝난다(뒤집은 수순, 거꾸로 돌린 수순도)", () => {
    const w = kbnkWLine();
    expect(w.white.length).toBe(21);
    for (const line of [w, kbnkMirrorLine(w), rotateLine(w)])
      expect(playOnEngine(line)).toEqual({ illegal: [], mated: true });
  });

  it("시작 판은 위키백과 그림(흑 킹 h8, 백 킹 f6·나이트 e5·비숍 d3)이고 비숍은 밝은 칸이다", () => {
    const { start } = kbnkWLine();
    expect(start).toEqual({
      wk: sq("f6"),
      bk: sq("h8"),
      b: sq("d3"),
      n: sq("e5"),
    });
    expect(((start.b & 7) + (start.b >> 3)) % 2).toBe(0);
  });

  it("나이트가 f7 → e5 → d7 → c5 → b7로 옮겨 다닌다(W 모양)", () => {
    const route = kbnkWLine()
      .white.filter((m) => m.piece === "N")
      .map((m) => m.to);
    expect(route.slice(0, 5)).toEqual(["f7", "e5", "d7", "c5", "b7"].map(sq));
  });

  it("이 단원이 나눈 단계는 1~9수, 10~17수, 18~21수다", () => {
    const stages = kbnkWLine().white.map((m) => m.stage);
    expect(stages.filter((s) => s === "walk").length).toBe(9);
    expect(stages.filter((s) => s === "box").length).toBe(8);
    expect(stages.filter((s) => s === "mate").length).toBe(4);
  });

  it("연습 수순 다섯: 뒤쪽 수순은 W 기동 뒤쪽과 같은 판에서 시작하고, 다섯 모두 수순 위 판에서 다음 수를 찾는다", () => {
    const lines = kbnkDrillLines();
    expect(lines.length).toBe(5);
    const [finish, w, , drive, driveMirror] = lines as KbnkLine[];
    if (!finish || !w || !drive || !driveMirror) throw new Error("수순");
    expect(finish.start).toEqual(kbnkLineBoard(w, KBNK_FINISH_FROM - 1));
    expect(finish.white.length).toBe(w.white.length - KBNK_FINISH_FROM + 1);
    expect(drive).toEqual(kbnkDriveLine());
    expect(driveMirror).toEqual(kbnkMirrorLine(drive));
    for (const line of lines) {
      let s = line.start;
      line.white.forEach((m, i) => {
        expect(kbnkLineMove(line, s)?.move).toEqual(m);
        s = { ...kbnkPlay(s, m), bk: line.black[i] ?? s.bk };
      });
    }
  });
});

describe("가운데에서 W 기동까지(앞 수순)", () => {
  it("시작 판은 위키백과 「Phase 1」 그림(흑 킹 e3, 백 킹 e1·비숍 f1·나이트 c1)이고 비숍은 밝은 칸이다", () => {
    const { start } = kbnkDriveLine();
    expect(start).toEqual(KBNK_DRIVE_START);
    expect(start).toEqual({
      wk: sq("e1"),
      bk: sq("e3"),
      b: sq("f1"),
      n: sq("c1"),
    });
    expect(((start.b & 7) + (start.b >> 3)) % 2).toBe(0);
  });

  it("처음 다섯 백 수는 위키백과 수순(1.Bg2 2.Kd2 3.Ke3 4.Nd3 5.Be4)과 같다", () => {
    const white = kbnkDriveLine().white.slice(0, 5);
    expect(white.map((m) => [m.piece, m.to])).toEqual([
      ["B", sq("g2")],
      ["K", sq("d2")],
      ["K", sq("e3")],
      ["N", sq("d3")],
      ["B", sq("e4")],
    ]);
  });

  it("출처 「Phase 1」 수순(14수)은 규칙에 맞게 둘 수 있고, 앞 수순과 시작 판·처음 다섯 백 수가 같다", () => {
    const source = kbnkPhase1Line();
    expect(source.white.length).toBe(14);
    expect(source.start).toEqual(kbnkDriveLine().start);
    expect(source.white.slice(0, 5).map((m) => [m.piece, m.to])).toEqual(
      kbnkDriveLine()
        .white.slice(0, 5)
        .map((m) => [m.piece, m.to]),
    );
    // 마지막 흑 수 뒤 판(백 차례)까지 엔진 수 만들기로 따라 둔다
    let s = source.start;
    source.white.forEach((m, i) => {
      expect(
        kbnkWhiteMoves(s).some((x) => x.from === m.from && x.to === m.to),
      ).toBe(true);
      s = kbnkPlay(s, m);
      const reply = source.black[i] as number;
      expect(kbnkBlackMoves(s).map((x) => x.to)).toContain(reply);
      s = { ...s, bk: reply };
    });
    expect(s).toEqual({
      wk: sq("f6"),
      bk: sq("f8"),
      b: sq("e4"),
      n: sq("f7"),
    });
  });

  it("12수 뒤 판은 W 기동 수순에서 2수를 둔 판과 같고, 그 뒤는 W 기동 3수째부터 그대로다", () => {
    const drive = kbnkDriveLine();
    const w = kbnkWLine();
    const n = kbnkDriveLength();
    expect(n).toBe(12);
    expect(kbnkLineBoard(drive, n)).toEqual(
      kbnkLineBoard(w, KBNK_DRIVE_JOIN - 1),
    );
    expect(drive.white.slice(n)).toEqual(w.white.slice(KBNK_DRIVE_JOIN - 1));
    expect(drive.black.slice(n)).toEqual(w.black.slice(KBNK_DRIVE_JOIN - 1));
    expect(drive.white.length).toBe(n + w.white.length - KBNK_DRIVE_JOIN + 1);
  });

  it("수순이 규칙에 맞고 체크메이트로 끝난다(뒤집은 수순, 거꾸로 돌린 수순도)", () => {
    const drive = kbnkDriveLine();
    for (const line of [drive, kbnkMirrorLine(drive), rotateLine(drive)])
      expect(playOnEngine(line)).toEqual({ illegal: [], mated: true });
  });

  it("단계는 벽 세우기 1~5수, 킹으로 밀기 6~9수, W 기동으로 들어가기 10~12수, 그 뒤는 W 기동 단계다", () => {
    const stages = kbnkDriveLine().white.map((m) => m.stage);
    expect(stages.slice(0, 12)).toEqual([
      ...Array(5).fill("wall"),
      ...Array(4).fill("push"),
      ...Array(3).fill("enter"),
    ]);
    expect(stages.slice(12)).toEqual(
      kbnkWLine()
        .white.slice(KBNK_DRIVE_JOIN - 1)
        .map((m) => m.stage),
    );
  });
});

describe("연습 판정의 표 없는 갈래", () => {
  it("메이트·스테일메이트·기물을 내줌은 판만 보고 정한다", () => {
    const w = kbnkWLine();
    // 마지막 수(비숍 c6)는 메이트
    const before = kbnkLineBoard(w, w.white.length - 1);
    expect(kbnkVerdict(before, w.white.at(-1) as never, 20, 25)).toBe("mate");
    // 흑 킹 a8, 백 킹 b6(a7·b7을 막음): 나이트 e5 → c6은 b8까지 막아 흑 킹이 갈 곳이 없고 체크도 아니다
    const stale: KbnkBoard = {
      wk: sq("b6"),
      bk: sq("a8"),
      b: sq("f1"),
      n: sq("e5"),
    };
    expect(kbnkVerdict(stale, { from: sq("e5"), to: sq("c6") }, 0, 25)).toBe(
      "stalemate",
    );
    expect(
      legalMoves(
        parseFen(fenOf(kbnkPlay(stale, { from: sq("e5"), to: sq("c6") }), "b")),
      ),
    ).toEqual([]);
    // 나이트를 흑 킹 바로 옆 아무도 지키지 않는 칸에 두면 내줌
    const hang: KbnkBoard = {
      wk: sq("e1"),
      bk: sq("e5"),
      b: sq("a8"),
      n: sq("c3"),
    };
    expect(kbnkVerdict(hang, { from: sq("c3"), to: sq("d4") }, 0, 25)).toBe(
      "lost",
    );
  });

  it("이 파일의 시험은 메이트 거리 표를 만들지 않는다", () => {
    expect(kbnkReady()).toBe(false);
  });
});
