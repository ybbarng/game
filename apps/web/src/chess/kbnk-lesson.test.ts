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
  kbnkDriveLine,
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
  KBNK_CENTER_LIMIT,
  kbnkDrillLimits,
  methodSteps,
} from "./endgame";
import CHECKED from "./kbnk-checked.json";
import { kbnkSourceCount, kbnkSourceHash } from "./kbnk-hash-suite";
import {
  bishopHits,
  KBNK_RULE,
  kbnkFen,
  kbnkLineEnd,
  kbnkMoveNote,
  kbnkTranspose,
  knightHits,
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
const drive = kbnkDriveLine();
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
    expect(CHECKED.limits).toEqual(kbnkDrillLimits());
  });

  it("가운데 연습의 정해진 수는 W 기동 전체 연습과 같은 여유를 둔 값이다(표의 메이트 거리 30수 + 5수)", () => {
    const wFull = CHECKED.lines[1];
    const center = CHECKED.lines[3];
    expect(wFull?.start).toBe("Kf6 Bd3 Ne5 kh8");
    expect(center?.start).toBe("Ke1 Bf1 Nc1 ke3");
    expect(center?.startDistance).toBe(30);
    expect(KBNK_CENTER_LIMIT).toBe(
      (center?.startDistance as number) +
        ENDGAME_LIMIT.BN -
        (wFull?.startDistance as number),
    );
    expect(kbnkDrillLimits()).toEqual([
      ENDGAME_LIMIT.BN,
      ENDGAME_LIMIT.BN,
      ENDGAME_LIMIT.BN,
      KBNK_CENTER_LIMIT,
      KBNK_CENTER_LIMIT,
    ]);
    expect(set.drills.map((d) => d.limit)).toEqual(kbnkDrillLimits());
  });

  it("앞 수순 12수는 모두 표로 가장 빠른 수이고, 출처 「Phase 1」의 흑 수는 3·4·7수째가 같은 거리의 다른 칸, 11·12수째가 더 빨리 지는 수다", () => {
    expect(CHECKED.drive.notFastest).toEqual([]);
    expect(CHECKED.drive.sourceIllegal).toEqual([]);
    expect(CHECKED.drive.sourceBlack.map((d) => [d.move, d.kind])).toEqual([
      [3, "tie"],
      [4, "tie"],
      [7, "tie"],
      [11, "shorter"],
      [12, "shorter"],
    ]);
  });

  it("가운데 수순 둘: 흑 킹이 수순보다 바른 구석에 가까운 칸으로 가는 응수는 모두 메이트를 앞당긴다", () => {
    for (const r of CHECKED.lines.slice(3)) {
      expect(r.nearRightNotShorter).toEqual([]);
      expect(r.nearRightChecked).toBe(14);
    }
  });

  it("표는 알려진 값(가장 긴 메이트 33수)과 같고, 두 칸 색 표와 엔진 한 수 메이트가 어긋나지 않는다", () => {
    expect(CHECKED.table.longest).toBe(33);
    expect(CHECKED.table.darkMismatches).toBe(0);
    expect(CHECKED.table.mateInOneMismatches).toBe(0);
  });

  it("연습 수순 다섯 모두 흑 컴퓨터가 수순대로 받고, 흑의 다른 응수는 메이트까지 수가 같거나 줄며, 정해진 수 안에 끝난다", () => {
    const lines = kbnkDrillLines();
    const limits = kbnkDrillLimits();
    expect(CHECKED.lines.length).toBe(lines.length);
    CHECKED.lines.forEach((r, i) => {
      expect(r.problems).toEqual([]);
      expect(r.longerElsewhere).toEqual([]);
      expect(r.moves).toBe(lines[i]?.white.length);
      expect(r.moves).toBeLessThanOrEqual(limits[i] as number);
    });
  });
});

describe("연습 판", () => {
  it("연습 판은 연습 수순 다섯의 시작 판이다(쉬운 것부터)", () => {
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

  it("방법 단계는 가운데에서 몰기 세 단계, W 기동 세 단계와 「수순 밖」이다", () => {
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
    for (const [title, stage, line] of [
      ["1단계: 벽 세우기", "wall", drive],
      ["2단계: 킹으로 밀기", "push", drive],
      ["3단계: W 기동으로 들어가기", "enter", drive],
      ["4단계: 흑 킹을 가장자리를 따라 몰기", "walk", w],
      ["5단계: 바른 구석 둘레에 가두기", "box", w],
      ["6단계: 메이트", "mate", w],
    ] as const) {
      const page = pageOf(title);
      // 쪽 제목의 번호와 이름은 연습 「수 보기」가 보이는 방법 단계의 번호(차례)·이름과 같다
      const index = methodSteps("BN").findIndex(
        (s) => s.rule === KBNK_RULE[stage],
      );
      expect(title).toBe(`${index + 1}단계: ${methodSteps("BN")[index]?.name}`);
      const r = stageRange(stage);
      const first = line.white[r.from - 1];
      if (!first) throw new Error("수가 없다");
      expect(first.stage).toBe(stage);
      expect(line.white[r.to - 1]?.stage).toBe(stage);
      expect(boardOf(page.fen as string)).toEqual(
        kbnkLineBoard(line, r.from - 1),
      );
      expect(page.shows).toEqual({
        from: squareName(first.from),
        to: squareName(first.to),
        rule: KBNK_RULE[stage],
      });
      const count = r.to - r.from + 1;
      expect(page.body.slice(-count)).toEqual(
        lineParagraphs(line, r.from, r.to),
      );
      // 수 문단 앞은 단계를 설명하는 문단이고, 수 문단 꼴(「n수:」)이 아니다
      expect(
        page.body.slice(0, -count).filter((p) => /^\d+수:/.test(p)),
      ).toEqual([]);
    }
  });

  it("「가운데에서 구석 둘레로」: 흑 킹 e3, 내 기물은 1번째 가로줄, 가장 빠른 메이트 30수, 흑 킹은 잘못된 구석 h8 쪽으로 간다", () => {
    const page = pageOf("가운데에서 구석 둘레로");
    expect(boardOf(page.fen as string)).toEqual(drive.start);
    expect(page.body[0]).toContain(
      "흑 킹이 e3에 있고, 내 킹·비숍·나이트가 1번째 가로줄 e1·f1·c1에 있는 판",
    );
    for (const at of [drive.start.wk, drive.start.b, drive.start.n])
      expect(at >> 3).toBe(7);
    // 흑 킹이 가는 구석은 비숍과 다른 색(잘못된 구석)이고, 수순은 바른 구석 a8에서 메이트한다
    const corner = drive.black[stageRange("enter").from - 1] as number;
    expect(squareName(corner)).toBe("h8");
    const light = (i: number) => ((i & 7) + (i >> 3)) % 2 === 0;
    expect(light(corner)).not.toBe(light(drive.start.b));
    expect(kbnkLineEnd(drive).bk).toBe(sq("a8"));
    expect(light(sq("a8"))).toBe(light(drive.start.b));
    expect(page.body[1]).toContain("잘못된 구석 h8 쪽으로");
    expect(page.body[1]).toContain("바른 구석 a8까지");
    expect(page.body[2]).toBe(
      `W 기동까지 가는 앞 12수는 1단계 벽 세우기(1~5수), 2단계 킹으로 밀기(6~9수), 3단계 W 기동으로 들어가기(10~12수)로 나눠요. 그 뒤는 W 기동 수순의 3수째부터 그대로 이어 두고, 모두 31수로 메이트해요. 이 판에서 가장 빠른 메이트는 ${CHECKED.lines[3]?.startDistance}수라, 수순이 그보다 1수 길어요.`,
    );
    expect(kbnkLineBoard(drive, 12)).toEqual(kbnkLineBoard(w, 2));
    expect(drive.white.length).toBe(31);
    expect(CHECKED.lines[3]?.startDistance).toBe(30);
  });

  it("「벽 세우기」: 5수 뒤 나이트 d3이 c5·e5를, 비숍 e4가 d5·f5를 노려 5번째 가로줄은 그 넷만 막히고, 킹 e3은 둘을 지킨다", () => {
    const page = pageOf("1단계: 벽 세우기");
    const s = afterMove(drive, 5);
    expect(s).toMatchObject({ b: sq("e4"), n: sq("d3"), wk: sq("e3") });
    expect(page.body[1]).toBe(
      "5수 뒤(다음 쪽 그림) 나이트(d3)가 c5·e5를, 비숍(e4)이 d5·f5를 노려 5번째 가로줄의 c5·d5·e5·f5가 막혀요. 내 킹(e3)은 나이트와 비숍 바로 옆에서 둘을 지켜요. 6번째 가로줄의 흑 킹(e6)은 이 네 칸으로는 아래로 내려오지 못해요.",
    );
    // 흑 킹 e6에서 한 칸 아래(5번째 가로줄) 칸은 모두 막혀 있다
    expect(drive.black[4]).toBe(sq("e6"));
    expect(attacks(s, "d5", "e5", "f5")).toEqual([true, true, true]);
    // 다음 쪽 그림은 5수와 흑 응수 뒤 판이고, 기물 셋은 같은 자리다
    expect(boardOf(pageOf("2단계: 킹으로 밀기").fen as string)).toMatchObject({
      b: s.b,
      n: s.n,
      wk: s.wk,
    });
    // 기물마다 센 칸이 엔진 판정의 칸과 같고, 내 킹은 5번째 가로줄을 노리지 않는다
    const row = ["a5", "b5", "c5", "d5", "e5", "f5", "g5", "h5"];
    expect(row.filter((n) => knightHits(s.n, sq(n)))).toEqual(["c5", "e5"]);
    expect(row.filter((n) => bishopHits(s, sq(n)))).toEqual(["d5", "f5"]);
    expect(row.filter((n) => kingSteps(s.wk, sq(n)) <= 1)).toEqual([]);
    expect(attacks(s, "a5", "b5", "c5", "d5", "e5", "f5", "g5", "h5")).toEqual([
      false,
      false,
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    // 셋이 붙어 선다: 킹과 나이트, 킹과 비숍이 이웃 칸
    expect(kingSteps(s.wk, s.n)).toBe(1);
    expect(kingSteps(s.wk, s.b)).toBe(1);
  });

  it("「킹으로 밀기」: 6~9수는 모두 내 킹 수이고, 흑 킹은 8번째 가로줄 g8까지 물러난다", () => {
    const r = stageRange("push");
    expect(drive.white.slice(r.from - 1, r.to).map((m) => m.piece)).toEqual([
      "K",
      "K",
      "K",
      "K",
    ]);
    expect(drive.black[r.to - 1]).toBe(sq("g8"));
    expect(pageOf("2단계: 킹으로 밀기").body[1]).toBe(
      "9수 뒤 흑 킹은 8번째 가로줄 g8까지 물러나요.",
    );
  });

  it("「W 기동으로 들어가기」: 나이트 e5 → f7, 비숍 f5로 옮기고, 13수는 W 기동 3수 비숍 h7이다", () => {
    const r = stageRange("enter");
    const moves = drive.white.slice(r.from - 1, r.to);
    expect(moves.map((m) => [m.piece, squareName(m.to)])).toEqual([
      ["N", "e5"],
      ["N", "f7"],
      ["B", "f5"],
    ]);
    const page = pageOf("3단계: W 기동으로 들어가기");
    expect(page.body[0]).toBe(
      "흑 킹이 잘못된 구석 h8 둘레에 왔어요. 나이트를 e5를 거쳐 f7로 옮기고, 비숍을 f5로 옮겨요.",
    );
    expect(page.body[1]).toBe(
      "12수 뒤 판은 W 기동 수순에서 2수를 둔 판과 같아요. 그래서 13수부터는 W 기동 수순의 3수(비숍 h7)부터 그대로 이어 둬요. 뒤 W 기동 쪽들의 수 번호는 W 기동 시작 판부터 센 번호라, 이 수순의 13수가 W 기동의 3수예요.",
    );
    expect(drive.white[12]).toEqual(w.white[2]);
    expect(w.white[2]).toMatchObject({ piece: "B", to: sq("h7") });
  });

  it("「흑 킹이 다른 쪽으로 가면」: 글자와 숫자를 맞바꾼 수순(f7 → g6, d3 → c4)도 규칙에 맞고, 같은 색 바른 구석에서 메이트한다", () => {
    const page = pageOf("흑 킹이 다른 쪽으로 가면");
    expect(page.body[0]).toContain("바른 구석(a8)에 킹 걸음 수로 더 가까운 칸");
    expect(page.body[1]).toContain("f7은 g6, d3은 c4가 돼요");
    expect(page.body[1]).toContain("메이트하는 바른 구석은 h1이 돼요");
    expect(page.body[1]).toContain(
      "칸 이름의 글자는 숫자로, 숫자는 글자로 바꿔(a↔1, b↔2 … h↔8)",
    );
    expect(page.body[1]).toContain("판 전체(내 킹·비숍·나이트·흑 킹)가");
    // 글자는 숫자로, 숫자는 글자로: 칸 이름 두 글자를 맞바꾼 것과 같다
    for (let i = 0; i < 64; i++) {
      const n = squareName(i);
      const swapped = `${"abcdefgh"[Number(n[1]) - 1]}${"abcdefgh".indexOf(n[0] as string) + 1}`;
      expect(squareName(kbnkTranspose(i))).toBe(swapped);
    }
    expect(squareName(kbnkTranspose(sq("f7")))).toBe("g6");
    expect(squareName(kbnkTranspose(sq("d3")))).toBe("c4");
    const t = mapLine(drive, kbnkTranspose);
    const light = (i: number) => ((i & 7) + (i >> 3)) % 2 === 0;
    expect(light(t.start.b)).toBe(light(drive.start.b));
    const end = playLine(t);
    expect(kbnkMated(end)).toBe(true);
    // 바른 구석(비숍 색 구석)에서 메이트: a8을 접으면 h1
    expect(squareName(end.bk)).toBe("h1");
    expect(light(end.bk)).toBe(light(t.start.b));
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
    const light = (i: number) => ((i & 7) + (i >> 3)) % 2 === 0;
    const cases = [
      { f: (i: number) => i, light: true, from: "h8", to: "a8" },
      { f: (i: number) => file(rank(i)), light: true, from: "a1", to: "h1" },
      { f: file, light: false, from: "a8", to: "h8" },
      { f: rank, light: false, from: "h1", to: "a1" },
    ];
    for (const c of cases) {
      const line = mapLine(w, c.f);
      expect(light(line.start.b)).toBe(c.light);
      expect(line.start.bk).toBe(sq(c.from));
      const s = playLine(line);
      expect(kbnkMated(s)).toBe(true);
      expect(s.bk).toBe(sq(c.to));
      // 가운데에서 시작하는 수순도 같은 칸 바꾸기로 그 잘못된 구석 둘레를 거쳐 바른 구석에서 메이트한다
      const center = mapLine(drive, c.f);
      expect(light(center.start.b)).toBe(c.light);
      expect(center.black[stageRange("enter").from - 1]).toBe(sq(c.from));
      const end = playLine(center);
      expect(kbnkMated(end)).toBe(true);
      expect(end.bk).toBe(sq(c.to));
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

/** 수순의 모든 칸을 바꾼 수순 */
function mapLine(line: KbnkLine, f: (i: number) => number): KbnkLine {
  return {
    start: {
      wk: f(line.start.wk),
      bk: f(line.start.bk),
      b: f(line.start.b),
      n: f(line.start.n),
    },
    white: line.white.map((m) => ({ ...m, from: f(m.from), to: f(m.to) })),
    black: line.black.map(f),
  };
}

/** 수순을 끝까지 둔 판. 수마다 둘 수 있는 수에 들고, 흑 수도 흑 킹이 갈 수 있는 칸인지 본다 */
function playLine(line: KbnkLine): KbnkBoard {
  let s = line.start;
  line.white.forEach((m, i) => {
    expect(
      kbnkWhiteMoves(s).some((x) => x.from === m.from && x.to === m.to),
    ).toBe(true);
    s = kbnkPlay(s, m);
    const reply = line.black[i];
    if (reply === undefined) return;
    expect(kbnkBlackMoves(s).map((x) => x.to)).toContain(reply);
    s = { ...s, bk: reply };
  });
  return s;
}

function kingSteps(a: number, b: number) {
  return Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
}

function squareName(i: number) {
  return String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));
}
