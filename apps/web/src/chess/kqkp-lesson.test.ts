// 「퀸 대 폰」 강의와 연습: bench 기록(kqkp-checked.json)이 지금 소스로 만든 것인지, 강의·연습이 기록과 판에서 센 사실을 쓰는지.
// 표는 만들지 않는다(기물 넷 표 여러 벌이라 bench가 만든다). 마지막 시험이 표가 끝까지 없는지 본다.
import {
  kqkpReady,
  type QpLine,
  type QpState,
  qpFind,
  qpLineState,
  qpMated,
  qpMoves,
  qpPlay,
  qpPromotionSquare,
  type TbMove,
  tbInCheck,
} from "@game/chess-ai";
import {
  applyMove,
  legalMoves,
  type Position,
  parseFen,
  setupProblems,
  squareAt,
} from "@game/chess-engine";
import { describe, expect, it } from "vitest";

import { ENDGAME_SETS, endgamePages, methodSteps } from "./endgame";
import CHECKED from "./kqkp-checked.json";
import { QP_DRILL_TEXTS } from "./kqkp-drills";
import { kqkpSourceCount, kqkpSourceHash } from "./kqkp-hash-suite";
import {
  qpCycles,
  qpDrillLimits,
  qpDrillLines,
  qpFen,
  qpGuide,
  qpKingRing,
  qpSourceLine,
} from "./kqkp-lesson";

const name = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

/** 수순을 엔진으로 끝까지 두어, 수마다 엔진의 둘 수 있는 수에 드는지(승급 기물까지) 본다 */
function playOnEngine(line: QpLine): string[] {
  let pos: Position = parseFen(qpFen(line.start));
  const illegal: string[] = [];
  line.white.forEach((m, i) => {
    const w = legalMoves(pos).find((x) => x.from === m.from && x.to === m.to);
    if (!w) illegal.push(`${i + 1}수 백`);
    else pos = applyMove(pos, w);
    const b = line.black[i];
    if (!b) return;
    const r = legalMoves(pos).find(
      (x) =>
        x.from === b.from &&
        x.to === b.to &&
        (x.promotion ?? undefined) === b.promotion,
    );
    if (!r) illegal.push(`${i + 1}수 흑`);
    else pos = applyMove(pos, r);
  });
  return illegal;
}

describe("퀸 대 폰 bench 기록", () => {
  it("기록이 지금 소스(표·판정·수순·문제 판·확인 도구 일곱 파일)로 만든 것이다", () => {
    expect(kqkpSourceCount()).toBe(7);
    expect(CHECKED.source).toBe(kqkpSourceHash());
  });

  it("폰 칸만 모은 표가 전체 표와 같고, 빠른 연습 표가 일반 표 만들기와 같다", () => {
    expect(CHECKED.table.sliceVsFull).toBe(0);
    expect(CHECKED.table.gameVsShallow).toBe(0);
  });

  it("이기는 칸 규칙(예외 칸 포함)이 비숍·룩 폰 가족 열둘에서 모든 내 킹 칸의 표 결과와 같다", () => {
    expect(CHECKED.zone.length).toBe(12);
    expect(CHECKED.zone.filter((z) => z.agree !== z.total)).toEqual([]);
  });

  it("내 킹이 멀면 가운데·나이트 폰은 비숍·룩 폰보다 이기는 판이 훨씬 많다(알려진 값)", () => {
    const rate = (f: string) => {
      const x = CHECKED.files[f as keyof typeof CHECKED.files];
      return x.wins / x.total;
    };
    expect(Math.min(...["b", "d", "e", "g"].map(rate))).toBeGreaterThan(0.99);
    expect(Math.max(...["a", "c", "f", "h"].map(rate))).toBeLessThan(0.01);
  });

  it("위키백과 판과 출처 수순의 결과가 표와 같다", () => {
    expect(CHECKED.known.filter((k) => k.got !== k.expect)).toEqual([]);
    expect(CHECKED.sources.filter((s) => s.got !== s.expect)).toEqual([]);
  });

  it("연습 수순은 수순 만들기가 낸 그대로이고, 수순 위에서 연습 표와 정확한 표가 같다", () => {
    expect(CHECKED.drills.map((d) => d.start)).toEqual(
      QP_DRILL_TEXTS.map((d) => d.start.join(" ")),
    );
    expect(
      CHECKED.drills.filter((d) => !d.planned || d.mismatches.length),
    ).toEqual([]);
    expect(CHECKED.drills.map((d) => d.moves)).toEqual(
      qpDrillLines().map((l) => l.white.length),
    );
  });

  it("연습마다 정해진 수가 기록과 같고 수순보다 길다", () => {
    expect(qpDrillLimits()).toEqual(CHECKED.limits);
    const set = ENDGAME_SETS.find((s) => s.id === "end-qp");
    expect(set?.drills.map((d) => d.limit)).toEqual(CHECKED.limits);
    expect(
      qpDrillLines().filter(
        (l, i) => (CHECKED.limits[i] ?? 0) <= l.white.length,
      ),
    ).toEqual([]);
  });
});

describe("퀸 대 폰 연습 수순", () => {
  it.each(qpDrillLines().map((l, i) => [i + 1, l] as const))(
    "%i번째 수순은 엔진 규칙에 맞고, 폰이나 승급한 기물을 잡거나 메이트하며 끝난다",
    (_, line) => {
      expect(playOnEngine(line)).toEqual([]);
      const before = qpLineState(line, line.white.length - 1);
      const last = line.white.at(-1) as { from: number; to: number };
      const after = qpPlay(
        before,
        qpFind(before, last.from, last.to) as TbMove,
      );
      expect(qpMated(after) || after.m.black === null).toBe(true);
      expect(line.white.at(-1)?.stage).toBe("finish");
    },
  );

  it("내 킹 다가가기는 흑 킹이 승급 칸에 서 있거나, 흑이 승급해도 다음 수에 그 기물을 잡거나 메이트할 수 있을 때다", () => {
    const bad: string[] = [];
    qpDrillLines().forEach((line, k) => {
      line.white.forEach((m, i) => {
        if (m.stage !== "king") return;
        const st = qpLineState(line, i);
        if (st.s.bk === qpPromotionSquare(st.s)) return;
        const a = qpPlay(st, qpFind(st, m.from, m.to) as TbMove);
        for (const p of qpMoves(a).filter((x) => x.promotion)) {
          const b: QpState = qpPlay(a, p);
          const answer = qpMoves(b).some((w) => {
            const c = qpPlay(b, w);
            return w.capture || qpMated(c);
          });
          if (!answer) bad.push(`${k + 1}번째 ${i + 1}수 ${p.promotion}`);
        }
      });
    });
    expect(bad).toEqual([]);
  });

  it("흑 킹을 폰 앞에 세우기는 흑이 받은 수가 흑 킹을 승급 칸으로 옮긴 수다", () => {
    for (const line of qpDrillLines())
      line.white.forEach((m, i) => {
        if (m.stage !== "front") return;
        const st = qpLineState(line, i);
        expect(line.black[i]?.to).toBe(qpPromotionSquare(st.s));
      });
  });

  it("연습 판은 수순의 시작 판이고 기본 규칙 점검을 통과한다", () => {
    const set = ENDGAME_SETS.find((s) => s.id === "end-qp");
    expect(set?.drills.map((d) => d.fen)).toEqual(
      qpDrillLines().map((l) => qpFen(l.start)),
    );
    for (const d of set?.drills ?? [])
      expect(setupProblems(parseFen(d.fen))).toEqual([]);
  });

  it("수순 위 판에서 「수 보기」는 수순의 수이고, 그 글이 말하는 칸은 둘 칸·흑 킹이 갈 칸·승급 칸뿐이다", () => {
    const bad: string[] = [];
    qpDrillLines().forEach((line, k) => {
      line.white.forEach((m, i) => {
        const st = qpLineState(line, i);
        const g = qpGuide(st);
        if (!g || g.from !== m.from || g.to !== m.to) {
          bad.push(`${k + 1}번째 ${i + 1}수 수`);
          return;
        }
        const a = qpPlay(st, qpFind(st, m.from, m.to) as TbMove);
        const allowed = new Set([
          name(m.to),
          ...qpMoves({ ...a, s: { ...a.s, stm: "b" } })
            .filter((x) => x.from === a.s.bk)
            .map((x) => name(x.to)),
          ...(st.m.black === "P" ? [name(qpPromotionSquare(st.s))] : []),
        ]);
        const said = g.note.match(/[a-h][1-8]/g) ?? [];
        for (const sq of said)
          if (!allowed.has(sq)) bad.push(`${k + 1}번째 ${i + 1}수 글 ${sq}`);
        if (tbInCheck(a.m, a.s) !== /체크/.test(g.note))
          bad.push(`${k + 1}번째 ${i + 1}수 체크`);
      });
    });
    expect(bad).toEqual([]);
  });

  it("단계 글에는 칸 이름이 없다(어느 판에서도 맞게)", () => {
    for (const s of methodSteps("QP"))
      expect(s.text.match(/[a-h][1-8]/g), s.name).toBeNull();
  });
});

describe("퀸 대 폰 강의 그림과 글", () => {
  const pages = endgamePages("QP");

  it("그림은 모두 기본 규칙 점검을 통과하고, 고리로 보인 수는 그 쪽 수순의 첫 수다", () => {
    for (const p of pages) {
      if (p.fen) expect(setupProblems(parseFen(p.fen)), p.title).toEqual([]);
      if (!p.shows || !p.fen) continue;
      const pos = parseFen(p.fen);
      expect(
        legalMoves(pos).some(
          (m) =>
            m.from === squareAt(p.shows?.from ?? "") &&
            m.to === squareAt(p.shows?.to ?? ""),
        ),
        p.title,
      ).toBe(true);
    }
  });

  it("가운데 폰 수순은 내 킹이 다가간 수마다 쪽을 나눠 모든 수를 한 번씩 보인다", () => {
    const center = qpDrillLines()[0] as QpLine;
    const cycles = qpCycles(center);
    expect(cycles[0]?.from).toBe(1);
    expect(cycles.at(-1)?.to).toBe(center.white.length);
    const said = pages
      .filter((p) => p.title.startsWith("가운데 폰 수순"))
      .flatMap((p) => p.body.filter((b) => /^\d+수: /.test(b)))
      .map((b) => Number(b.split("수")[0]));
    expect(said).toEqual(center.white.map((_, i) => i + 1));
  });

  it("비숍 폰 그림: 퀸이 폰을 잡으면 흑 킹은 둘 곳이 없는데 체크가 아니다(스테일메이트)", () => {
    const line = qpSourceLine("bishop");
    const end = qpLineState(line, line.white.length);
    const take =
      qpFind(end, end.s.a, end.s.b) ?? qpFind(end, end.s.wk, end.s.b);
    expect(take).not.toBeNull();
    const after = qpPlay(end, take as TbMove);
    expect(qpMoves(after)).toEqual([]);
    expect(tbInCheck(after.m, after.s)).toBe(false);
  });

  it("룩 폰 그림: 흑이 둘 수는 킹 수뿐이고, 흑 킹이 갈 수 있는 칸은 둘레 칸 가운데 폰 칸을 뺀 칸 안이다", () => {
    const line = qpSourceLine("rook");
    const end = qpLineState(line, line.white.length);
    const blackTurn: QpState = { ...end, s: { ...end.s, stm: "b" } };
    const moves = qpMoves(blackTurn);
    expect(moves.every((m) => m.from === end.s.bk)).toBe(true);
    const ring = new Set(qpKingRing(end.s.bk, end.s.b));
    expect(moves.every((m) => ring.has(m.to))).toBe(true);
    expect(ring.has(end.s.b)).toBe(false);
  });

  it("글의 승급 칸·폰 세로줄 이름은 뜻을 알린 뒤에 쓴다(첫 두 쪽이 알린다)", () => {
    const first = pages.findIndex((p) =>
      p.body.some((b) => b.includes("**승급 칸**")),
    );
    const files = pages.findIndex((p) =>
      p.body.some((b) => b.includes("**나이트 폰**")),
    );
    expect([first, files]).toEqual([0, 1]);
  });

  it("이 시험 파일은 표를 만들지 않는다", () => {
    expect(kqkpReady()).toBe(false);
  });
});
