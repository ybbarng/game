// 종반 「비숍과 나이트로 메이트」 단원(kbnk-lesson.ts)과 연습. 글이 말하는 칸·사실을 판에서 다시 세고, 그림의 초록 고리 수가
// 「수 보기」와 같은지 본다. 메이트 거리 표가 필요한 확인(가장 긴 33수, 흑 컴퓨터가 수순대로 받음, 흑의 다른 응수는 메이트가
// 같거나 빠름)은 bench `kbnk.strength.ts`가 하고, 이 시험은 그 기록(kbnk-checked.json)이 지금 소스로 만든 것인지 본다.
// 이 파일은 표를 만들지 않는다(마지막 시험이 본다).
import {
  type KbnkBoard,
  type KbnkLine,
  kbnkAttacked,
  kbnkBlackMoves,
  kbnkCheck,
  kbnkDrillLines,
  kbnkLineBoard,
  kbnkMated,
  kbnkMirrorLine,
  kbnkPlay,
  kbnkReady,
  kbnkWhiteMoves,
  kbnkWLine,
} from "@game/chess-ai";
import { squareAt } from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import {
  drillBoard,
  drillGuide,
  ENDGAME_LIMIT,
  ENDGAME_SETS,
  endgamePages,
  judgeDrill,
  methodSteps,
} from "./endgame";
import CHECKED from "./kbnk-checked.json";
import { kbnkSourceCount, kbnkSourceHash } from "./kbnk-hash-suite";
import {
  KBNK_RULE,
  kbnkFen,
  kbnkLineEnd,
  kbnkMoveNote,
  lineParagraphs,
  stageRange,
} from "./kbnk-lesson";

const sq = squareAt;
const pages = endgamePages("BN");
const pageOf = (title: string) => {
  const page = pages.find((p) => p.title === title);
  if (!page) throw new Error(`쪽이 없다: ${title}`);
  return page;
};
const boardOf = (fen: string): KbnkBoard => {
  const b = drillBoard("BN", fen);
  return { wk: b.wk, bk: b.bk, b: b.p, n: b.n ?? -1 };
};
const w = kbnkWLine();
/** 수순 백 수 n번째를 둔 뒤(흑 차례)의 판 */
const afterMove = (line: KbnkLine, n: number) =>
  kbnkPlay(kbnkLineBoard(line, n - 1), line.white[n - 1] as never);
const attacks = (s: KbnkBoard, ...names: string[]) =>
  names.map((name) => kbnkAttacked(s.wk, s.b, s.n, sq(name)));

const set = ENDGAME_SETS.find((s) => s.piece === "BN");
if (!set) throw new Error("비숍과 나이트 묶음이 없다");

describe("확인 기록(bench)", () => {
  it("기록이 지금 소스로 만든 것이다(다르면 bench를 UPDATE=1로 다시 돌린다)", () => {
    expect(kbnkSourceCount()).toBe(3);
    expect(CHECKED.source).toBe(kbnkSourceHash());
    expect(CHECKED.limit).toBe(ENDGAME_LIMIT.BN);
  });

  it("표는 알려진 값(가장 긴 메이트 33수)과 같고, 두 칸 색 표와 엔진 한 수 메이트가 어긋나지 않는다", () => {
    expect(CHECKED.table.longest).toBe(33);
    expect(CHECKED.table.darkMismatches).toBe(0);
    expect(CHECKED.table.mateInOneMismatches).toBe(0);
  });

  it("연습 수순 셋 모두 흑 컴퓨터가 수순대로 받고, 흑의 다른 응수는 메이트까지 수가 같거나 줄며, 정해진 수 안에 끝난다", () => {
    const lines = kbnkDrillLines();
    expect(CHECKED.lines.length).toBe(lines.length);
    CHECKED.lines.forEach((r, i) => {
      expect(r.problems).toEqual([]);
      expect(r.longerElsewhere).toEqual([]);
      expect(r.moves).toBe(lines[i]?.white.length);
      expect(r.moves).toBeLessThanOrEqual(ENDGAME_LIMIT.BN);
    });
  });
});

describe("연습 판", () => {
  it("연습 판은 연습 수순 셋의 시작 판이다(쉬운 것부터)", () => {
    expect(set.drills.map((d) => d.fen)).toEqual(
      kbnkDrillLines().map((l) => kbnkFen(l.start)),
    );
    expect(set.drills.map((d) => boardOf(d.fen))).toEqual(
      kbnkDrillLines().map((l) => l.start),
    );
  });

  it("수순 위의 판에서 「수 보기」는 수순의 다음 수와 그 단계, 그 판에서 센 글을 보인다(뒤집은 수순도, 표 없이)", () => {
    for (const line of kbnkDrillLines()) {
      let s = line.start;
      line.white.forEach((m, i) => {
        const guide = drillGuide("BN", {
          wk: s.wk,
          bk: s.bk,
          p: s.b,
          n: s.n,
        });
        const after = kbnkPlay(s, m);
        const squares = kbnkBlackMoves(after).map((x) => squareName(x.to));
        // 글이 말하는 칸은 판에서 둘 칸과, 둔 뒤 흑 킹이 갈 수 있는 칸뿐이다
        const said = guide?.note?.match(/[a-h][1-8]/g) ?? [];
        expect(guide).toEqual({
          from: m.from,
          to: m.to,
          rule: KBNK_RULE[m.stage],
          note: kbnkMoveNote(s, m),
        });
        expect(said).toEqual([squareName(m.to), ...squares.sort()]);
        expect(guide?.note).toContain(
          kbnkMated(after) ? "체크메이트" : "갈 수 있어요",
        );
        s = { ...after, bk: line.black[i] ?? s.bk };
      });
    }
  });

  it("어두운 칸 연습의 첫 「수 보기」는 뒤집은 칸(나이트 d5 → c7)을 말한다", () => {
    const mirror = kbnkDrillLines()[2] as KbnkLine;
    const s = mirror.start;
    const guide = drillGuide("BN", { wk: s.wk, bk: s.bk, p: s.b, n: s.n });
    expect(guide?.note).toBe(
      "나이트를 c7로 옮겨 체크해요. 두면 흑 킹은 b8로만 갈 수 있어요.",
    );
  });

  it("단계 글에는 칸 이름이 없다(뒤집은 수순에서도 맞게)", () => {
    for (const step of methodSteps("BN"))
      expect(`${step.name} ${step.text}`.match(/[a-h][1-8]/g)).toBeNull();
  });

  it("수순의 마지막 수는 메이트로 판정한다", () => {
    const before = kbnkLineBoard(w, w.white.length - 1);
    const last = w.white.at(-1);
    if (!last) throw new Error("수순이 비었다");
    expect(
      judgeDrill(
        "BN",
        { wk: before.wk, bk: before.bk, p: before.b, n: before.n },
        last,
        20,
      ),
    ).toEqual({ verdict: "solved" });
  });

  it("지켜지지 않은 나이트를 흑 킹 옆에 두면 「내줌」으로 실패한다", () => {
    const b = { wk: sq("e1"), bk: sq("e5"), p: sq("a8"), n: sq("c3") };
    expect(judgeDrill("BN", b, { from: sq("c3"), to: sq("d4") }, 0)).toEqual({
      verdict: "wrong",
      miss: "lost",
    });
  });

  it("방법 단계는 수순 세 단계와 「수순 밖」이다", () => {
    expect(methodSteps("BN").map((s) => s.rule)).toEqual([
      ...Object.values(KBNK_RULE),
      "kbnk-fast",
    ]);
  });
});

describe("강의 글이 말하는 사실", () => {
  it("첫 쪽의 가장 긴 메이트는 기록의 값이다", () => {
    expect(pageOf("비숍과 나이트로 끝내기").body[1]).toContain(
      `**${CHECKED.table.longest}수**`,
    );
  });

  it("「비숍 색 구석」 그림은 a8 메이트: 비숍 c6이 a8을 체크하고, 나이트 a6이 b8을, 킹 b6이 a7·b7을 막는다", () => {
    const page = pageOf("비숍 색 구석");
    const s = boardOf(page.fen as string);
    expect(s).toEqual(kbnkLineEnd(w));
    expect(s).toEqual({
      wk: sq("b6"),
      bk: sq("a8"),
      b: sq("c6"),
      n: sq("a6"),
    });
    expect(kbnkMated(s)).toBe(true);
    expect(attacks(s, "a8", "b8", "a7", "b7")).toEqual([
      true,
      true,
      true,
      true,
    ]);
    // 밝은 칸 비숍: a8·h1은 밝은 칸, h8·a1은 어두운 칸
    const light = (n: string) => ((sq(n) & 7) + (sq(n) >> 3)) % 2 === 0;
    expect(["a8", "h1", "h8", "a1", "c6"].map(light)).toEqual([
      true,
      true,
      false,
      false,
      true,
    ]);
  });

  it("「W 기동」 쪽 그림은 수순 시작 판이고, 단계 범위는 1~9·10~17·18~21수다", () => {
    expect(boardOf(pageOf("W 기동").fen as string)).toEqual(w.start);
    expect(
      (["walk", "box", "mate"] as const).map((s) => stageRange(s)),
    ).toEqual([
      { from: 1, to: 9 },
      { from: 10, to: 17 },
      { from: 18, to: 21 },
    ]);
    expect(pageOf("W 기동").body[2]).toContain(`모두 ${w.white.length}수로`);
    // 시작 판의 가장 빠른 메이트(표)는 기록의 W 기동 시작 판 값이고, 수순은 그보다 한 수 길다
    const start = CHECKED.lines[1];
    expect(start?.start).toBe("Kf6 Bd3 Ne5 kh8");
    expect(start?.startDistance).toBe(w.white.length - 1);
    expect(pageOf("W 기동").body[3]).toBe(
      `이 시작 판에서 가장 빠른 메이트는 ${start?.startDistance}수라, 수순은 그보다 1수 길어요.`,
    );
  });

  it("단계 쪽: 그림은 그 단계 시작 판, 초록 고리는 첫 수, 문단은 그 단계의 수마다 하나", () => {
    for (const [title, stage] of [
      ["1단계: 흑 킹을 d8까지", "walk"],
      ["2단계: 바른 구석 둘레에 가두기", "box"],
      ["3단계: 메이트", "mate"],
    ] as const) {
      const page = pageOf(title);
      const r = stageRange(stage);
      const first = w.white[r.from - 1];
      if (!first) throw new Error("수가 없다");
      expect(boardOf(page.fen as string)).toEqual(kbnkLineBoard(w, r.from - 1));
      expect(page.shows).toEqual({
        from: squareName(first.from),
        to: squareName(first.to),
        rule: KBNK_RULE[stage],
      });
      const count = r.to - r.from + 1;
      expect(page.body.slice(-count)).toEqual(lineParagraphs(w, r.from, r.to));
      // 수 문단 앞은 단계를 설명하는 문단이고, 수 문단 꼴(「n수:」)이 아니다
      expect(
        page.body.slice(0, -count).filter((p) => /^\d+수:/.test(p)),
      ).toEqual([]);
    }
  });

  it("수 문단은 체크·체크메이트를 판에서 센다: 1수 나이트 f7은 체크, 21수 비숍 c6은 체크메이트", () => {
    const all = lineParagraphs(w, 1, 21);
    expect(all[0]).toBe("1수: 나이트를 f7로 옮겨 체크해요. 흑 킹은 g8로 가요.");
    expect(all[1]).toBe("2수: 비숍을 f5로 옮겨요. 흑 킹은 f8로 가요.");
    expect(all[20]).toBe("21수: 비숍을 c6으로 옮겨 체크메이트해요.");
    expect(kbnkCheck(afterMove(w, 1))).toBe(true);
    expect(kbnkCheck(afterMove(w, 2))).toBe(false);
  });

  it("1단계 글: 흑 킹 g8일 때 비숍을 바로 h7로 옮기면 흑 킹이 잡고, f5로 옮기면 흑 킹은 f8로만 간다", () => {
    const g8 = kbnkLineBoard(w, 1);
    expect(g8.bk).toBe(sq("g8"));
    const straight = kbnkPlay(g8, { from: g8.b, to: sq("h7") });
    expect(kbnkBlackMoves(straight)).toContainEqual({
      to: sq("h7"),
      capture: true,
    });
    expect(w.white[1]?.to).toBe(sq("f5"));
    expect(attacks(afterMove(w, 2), "h7")).toEqual([true]);
    expect(kbnkBlackMoves(afterMove(w, 2)).map((m) => m.to)).toEqual([
      sq("f8"),
    ]);
  });

  it("1단계 글: 내 킹 e6은 d7·e7을, 나이트 d7은 b6·b8을 막고, 흑 킹은 c7 → b7 → c6으로 나온다", () => {
    expect([w.white[4]?.to, w.white[5]?.to]).toEqual([sq("e6"), sq("d7")]);
    expect(attacks(afterMove(w, 5), "d7", "e7")).toEqual([true, true]);
    expect(attacks(afterMove(w, 6), "b6", "b8")).toEqual([true, true]);
    expect(w.black.slice(4, 7)).toEqual(["c7", "b7", "c6"].map(sq));
  });

  it("1단계 글: 비숍 h7은 g8을, 비숍 d3은 a6·b5를, 비숍 f3은 b7·c6을 막고, 흑 킹은 d8로 물러난다", () => {
    expect(w.white[2]?.to).toBe(sq("h7"));
    expect(attacks(afterMove(w, 3), "g8")).toEqual([true]);
    expect(w.black[5]).toBe(sq("b7"));
    expect(w.white[6]?.to).toBe(sq("d3"));
    expect(attacks(afterMove(w, 7), "a6", "b5")).toEqual([true, true]);
    expect(w.black[6]).toBe(sq("c6"));
    expect([w.white[7]?.to, w.white[8]?.to]).toEqual([sq("e2"), sq("f3")]);
    expect(attacks(afterMove(w, 9), "b7", "c6")).toEqual([true, true]);
    expect(w.black[8]).toBe(sq("d8"));
  });

  it("2단계 글: 킹 d6, 비숍 h5(체크) → f7이 e8을, 나이트 c5 → b7이 d8을 막고, 킹 c6 → b6, 비숍 e6 체크로 흑 킹이 b8로 간다", () => {
    expect(w.white.slice(9, 17).map((m) => m.to)).toEqual(
      ["d6", "h5", "f7", "c5", "b7", "c6", "b6", "e6"].map(sq),
    );
    expect(kbnkCheck(afterMove(w, 11))).toBe(true);
    expect(attacks(afterMove(w, 12), "e8")).toEqual([true]);
    expect(attacks(afterMove(w, 14), "d8")).toEqual([true]);
    expect(kbnkCheck(afterMove(w, 17))).toBe(true);
    expect(w.black[16]).toBe(sq("b8"));
  });

  it("3단계 글: 흑 킹은 a8·b8만 오가고, 나이트 c5·비숍 d7·나이트 a6(체크)·비숍 c6(메이트) 차례다", () => {
    expect(w.white.slice(17).map((m) => m.to)).toEqual(
      ["c5", "d7", "a6", "c6"].map(sq),
    );
    for (let n = 17; n <= 20; n++) {
      const moves = kbnkBlackMoves(afterMove(w, n)).map((m) => m.to);
      for (const to of moves) expect([sq("a8"), sq("b8")]).toContain(to);
    }
    expect(kbnkCheck(afterMove(w, 20))).toBe(true);
    expect(kbnkMated(afterMove(w, 21))).toBe(true);
  });

  it("「비숍이 어두운 칸이면」: 뒤집은 시작 판, 첫 수 나이트 c7, 흑 킹은 h8에서 메이트된다", () => {
    const mirror = kbnkMirrorLine(w);
    const page = pageOf("비숍이 어두운 칸이면");
    expect(boardOf(page.fen as string)).toEqual(mirror.start);
    expect(mirror.white[0]?.to).toBe(sq("c7"));
    expect(page.body[1]).toContain("나이트 c7");
    expect(kbnkLineEnd(mirror).bk).toBe(sq("h8"));
    expect(kbnkMated(kbnkLineEnd(mirror))).toBe(true);
  });

  it("「비숍이 어두운 칸이면」: 잘못된 구석 넷마다 칸을 바꾼 수순이 규칙에 맞게 그 구석에서 시작해 바른 구석에서 메이트로 끝난다", () => {
    const file = (i: number) => (i & ~7) | (7 - (i & 7));
    const rank = (i: number) => ((7 - (i >> 3)) << 3) | (i & 7);
    const map = (line: KbnkLine, f: (i: number) => number): KbnkLine => ({
      start: {
        wk: f(line.start.wk),
        bk: f(line.start.bk),
        b: f(line.start.b),
        n: f(line.start.n),
      },
      white: line.white.map((m) => ({ ...m, from: f(m.from), to: f(m.to) })),
      black: line.black.map(f),
    });
    const light = (i: number) => ((i & 7) + (i >> 3)) % 2 === 0;
    const cases = [
      { line: w, light: true, from: "h8", to: "a8" },
      { line: map(w, (i) => file(rank(i))), light: true, from: "a1", to: "h1" },
      { line: map(w, file), light: false, from: "a8", to: "h8" },
      { line: map(w, rank), light: false, from: "h1", to: "a1" },
    ];
    for (const c of cases) {
      expect(light(c.line.start.b)).toBe(c.light);
      expect(c.line.start.bk).toBe(sq(c.from));
      // 수마다 둘 수 있는 수에 들고, 흑 수도 흑 킹이 갈 수 있는 칸이다
      let s = c.line.start;
      c.line.white.forEach((m, i) => {
        expect(
          kbnkWhiteMoves(s).some((x) => x.from === m.from && x.to === m.to),
        ).toBe(true);
        s = kbnkPlay(s, m);
        const reply = c.line.black[i];
        if (reply === undefined) return;
        expect(kbnkBlackMoves(s).map((x) => x.to)).toContain(reply);
        s = { ...s, bk: reply };
      });
      expect(kbnkMated(s)).toBe(true);
      expect(s.bk).toBe(sq(c.to));
    }
  });

  it("「바른 구석 옆에서 메이트」: 흑 킹 a7, 나이트 c6이 체크, 비숍 b7이 a8·a6을, 킹 c7이 b8·b6과 비숍을 막는다", () => {
    const s = boardOf(pageOf("바른 구석 옆에서 메이트").fen as string);
    expect(s).toEqual({
      wk: sq("c7"),
      bk: sq("a7"),
      b: sq("b7"),
      n: sq("c6"),
    });
    expect(kbnkMated(s)).toBe(true);
    expect(kbnkCheck(s)).toBe(true);
    expect(attacks(s, "a8", "a6", "b8", "b6", "b7")).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it("이 파일의 시험은 메이트 거리 표를 만들지 않는다", () => {
    expect(kbnkReady()).toBe(false);
  });
});

function squareName(i: number) {
  return String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));
}
