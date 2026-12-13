// 「룩 대 폰」 강의와 연습: bench 기록(krkp-checked.json)이 지금 소스로 만든 것인지, 강의·연습이 기록과 판에서 센 사실을 쓰는지.
// 표는 만들지 않는다(연습 표도 세로줄마다 1초 남짓이라 bench가 만든다). 마지막 시험이 표가 끝까지 없는지 본다.
import {
  krkpFileReady,
  type RpLine,
  rpCutOff,
  rpFind,
  rpLineState,
  rpMated,
  rpMoves,
  rpPlay,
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
import CHECKED from "./krkp-checked.json";
import { RP_DRILL_TEXTS } from "./krkp-drills";
import { krkpSourceCount, krkpSourceHash } from "./krkp-hash-suite";
import {
  RP_LIMIT,
  rpDrillLimits,
  rpDrillLines,
  rpFen,
  rpGuide,
  rpRace,
  rpSourceState,
} from "./krkp-lesson";
import { RP_DRILL_FILES } from "./krkp-load";

const name = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

/** 수순을 엔진으로 끝까지 두어, 수마다 엔진의 둘 수 있는 수에 드는지(승급 기물까지) 본다 */
function playOnEngine(line: RpLine): string[] {
  let pos: Position = parseFen(rpFen(line.start));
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

describe("룩 대 폰 bench 기록", () => {
  it("기록이 지금 소스(표·판정·수순·문제 판·확인 도구 여덟 파일)로 만든 것이다", () => {
    expect(krkpSourceCount()).toBe(8);
    expect(CHECKED.source).toBe(krkpSourceHash());
  });

  it("빠른 연습 표가 세로줄 여덟 모두에서 일반 표 만들기와 판마다 같다", () => {
    expect(CHECKED.table.files.map((f) => f.file)).toEqual([..."abcdefgh"]);
    expect(CHECKED.table.files.filter((f) => f.fastVsSlow !== 0)).toEqual([]);
  });

  it("판정 규칙(자르기 이김·경주 이김·경주 비김)이 정확한 표와 갈래마다 99% 넘게 맞는다", () => {
    const { cut, raceWin, raceDraw } = CHECKED.families;
    for (const [k, v] of Object.entries({ cut, raceWin, raceDraw }))
      expect(v.agree / v.total, k).toBeGreaterThan(0.99);
  });

  it("넷째 갈래(흑 킹이 폰 곁도 아니고 자르지도 못한 판)는 칸 여섯을 더하면 전체이고, 전체에서 3,582,486/3,943,060판을 백이 이긴다", () => {
    const { all, three, two } = CHECKED.families.loose;
    const cells = [...Object.values(three), ...Object.values(two)];
    expect([
      cells.reduce((s, x) => s + x.win, 0),
      cells.reduce((s, x) => s + x.total, 0),
    ]).toEqual([all.win, all.total]);
    expect([all.win, all.total]).toEqual([3_582_486, 3_943_060]);
  });

  it("그림 판의 결과가 표와 같고, Kamsky–Bacrot 판은 나이트 승급만 비긴다(알려진 값)", () => {
    expect(CHECKED.sources.filter((s) => s.got !== s.expect)).toEqual([]);
    expect(CHECKED.knight).toEqual([
      { piece: "Q", got: "win" },
      { piece: "R", got: "win" },
      { piece: "B", got: "win" },
      { piece: "N", got: "draw" },
    ]);
  });

  it("연습 수순은 수순 만들기가 낸 그대로이고, 수순 위에서 연습 표와 정확한 표의 승패·흑의 수가 같다", () => {
    expect(CHECKED.drills.map((d) => d.start)).toEqual(
      RP_DRILL_TEXTS.map((d) => d.start.join(" ")),
    );
    expect(
      CHECKED.drills.filter((d) => !d.planned || d.mismatches.length),
    ).toEqual([]);
    expect(CHECKED.drills.map((d) => d.moves)).toEqual(
      rpDrillLines().map((l) => l.white.length),
    );
  });

  it("연습마다 정해진 수가 기록과 같고 수순보다 길며, 기본값 RP_LIMIT는 가장 긴 연습 이상이다", () => {
    expect(rpDrillLimits()).toEqual(CHECKED.limits);
    expect(Math.max(...rpDrillLimits())).toBeLessThanOrEqual(RP_LIMIT);
    const set = ENDGAME_SETS.find((s) => s.id === "end-rp");
    expect(set?.drills.map((d) => d.limit)).toEqual(CHECKED.limits);
    expect(
      rpDrillLines().filter(
        (l, i) => (CHECKED.limits[i] ?? 0) <= l.white.length,
      ),
    ).toEqual([]);
  });
});

describe("룩 대 폰 연습 수순", () => {
  it.each(rpDrillLines().map((l, i) => [i + 1, l] as const))(
    "%i번째 수순은 엔진 규칙에 맞고, 폰이나 승급한 기물을 잡거나 메이트하며 끝난다",
    (_, line) => {
      expect(playOnEngine(line)).toEqual([]);
      const before = rpLineState(line, line.white.length - 1);
      const last = line.white.at(-1) as { from: number; to: number };
      const after = rpPlay(
        before,
        rpFind(before, last.from, last.to) as TbMove,
      );
      expect(rpMated(after) || after.m.black === null).toBe(true);
      expect(line.white.at(-1)?.stage).toBe("finish");
    },
  );

  it("연습 판은 수순의 시작 판이고 기본 규칙 점검을 통과하며, 표를 만드는 세로줄에 폰이 있다", () => {
    const set = ENDGAME_SETS.find((s) => s.id === "end-rp");
    expect(set?.drills.map((d) => d.fen)).toEqual(
      rpDrillLines().map((l) => rpFen(l.start)),
    );
    for (const d of set?.drills ?? [])
      expect(setupProblems(parseFen(d.fen))).toEqual([]);
    for (const l of rpDrillLines())
      expect(RP_DRILL_FILES).toContain(l.start.s.b & 7);
  });

  it("시작 판: 경주 1은 내 킹이 늦지 않고, 경주 2는 2수 늦고, 자르기는 룩이 흑 킹을 자른 채 내 킹이 2수 늦다", () => {
    const [front, behind, cut] = rpDrillLines() as [RpLine, RpLine, RpLine];
    const late = (l: RpLine) => {
      const r = rpRace(l.start);
      return r.king - r.pawn;
    };
    expect([late(front), late(behind), late(cut)]).toEqual([-2, 2, 2]);
    expect([front, behind, cut].map((l) => rpCutOff(l.start.s))).toEqual([
      false,
      false,
      true,
    ]);
  });

  /** 수순을 따라가며 백 수마다 두기 전 판·둔 뒤 판을 낸다 */
  const walk = (line: RpLine) =>
    line.white.map((w, i) => {
      const before = rpLineState(line, i);
      const after = rpPlay(before, rpFind(before, w.from, w.to) as TbMove);
      return { i, w, before, after, king: w.from === before.s.wk };
    });
  const steps = (a: number, b: number) =>
    Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
  const inFront = (s: { wk: number; b: number }) =>
    (s.wk & 7) === (s.b & 7) && s.wk >> 3 > s.b >> 3;

  it("경주 1(강의 「내 킹이 폰 앞으로」): 내 킹 수는 승급 칸 걸음을 줄이거나 폰 앞에 서고, 폰 앞에 선 뒤에는 룩으로 밀어내고 폰을 잡는다", () => {
    const moves = walk(rpDrillLines()[0] as RpLine);
    const firstFront = moves.findIndex((m) => inFront(m.after.s));
    expect(firstFront).toBeGreaterThan(0);
    for (const m of moves.slice(0, firstFront + 1)) {
      const promo = 56 + (m.before.s.b & 7);
      expect(m.king, `${m.i + 1}수`).toBe(true);
      expect(
        steps(m.after.s.wk, promo) < steps(m.before.s.wk, promo) ||
          inFront(m.after.s),
        `${m.i + 1}수`,
      ).toBe(true);
    }
    const rest = moves.slice(firstFront + 1);
    expect(rest.map((m) => m.w.stage)).toEqual(["rook", "finish"]);
  });

  it("경주 2(강의 「룩을 폰 뒤로」): 내 킹이 승급 칸 걸음을 줄이며 걷다가, 폰이 2번째 가로줄에 오면 룩을 폰 뒤로 옮기고 승급한 퀸을 잡는다", () => {
    const line = rpDrillLines()[1] as RpLine;
    const moves = walk(line);
    const behind = moves.findIndex(
      (m) =>
        !m.king &&
        (m.after.s.a & 7) === (m.after.s.b & 7) &&
        m.after.s.a >> 3 < m.after.s.b >> 3,
    );
    expect(behind).toBeGreaterThan(0);
    expect(behind + 1).toBe(
      (CHECKED.drills[1] as { rookMove: number }).rookMove,
    );
    expect(name(moves[behind]?.before.s.b ?? 0)[1]).toBe("2");
    for (const m of moves.filter((x) => x.king)) {
      const promo = 56 + (m.before.s.b & 7);
      expect(steps(m.after.s.wk, promo), `${m.i + 1}수`).toBeLessThan(
        steps(m.before.s.wk, promo),
      );
    }
    expect(line.black.some((b) => b.promotion === "Q")).toBe(true);
    expect(moves.at(-1)?.w.stage).toBe("finish");
    expect(moves.at(-1)?.king).toBe(false);
  });

  it("자르기(강의 「흑 킹을 떼어 두고 걸어오기」): 룩은 움직이지 않고, 백 수마다 자르기가 남으며 내 킹이 폰에 한 걸음씩 다가가 폰을 잡는다", () => {
    const moves = walk(rpDrillLines()[2] as RpLine);
    for (const m of moves) {
      expect(m.king, `${m.i + 1}수`).toBe(true);
      expect(steps(m.after.s.wk, m.before.s.b), `${m.i + 1}수`).toBeLessThan(
        steps(m.before.s.wk, m.before.s.b),
      );
      if (m.after.m.black === "P")
        expect(rpCutOff(m.after.s), `${m.i + 1}수`).toBe(true);
    }
    expect(moves.at(-1)?.after.m.black).toBeNull();
  });

  it("수순 위 판에서 「수 보기」는 수순의 수이고, 그 글이 말하는 칸은 둘 칸뿐이며 체크를 맞게 말한다", () => {
    const bad: string[] = [];
    rpDrillLines().forEach((line, k) => {
      line.white.forEach((m, i) => {
        const st = rpLineState(line, i);
        const g = rpGuide(st);
        if (!g || g.from !== m.from || g.to !== m.to) {
          bad.push(`${k + 1}번째 ${i + 1}수 수`);
          return;
        }
        const a = rpPlay(st, rpFind(st, m.from, m.to) as TbMove);
        const said = g.note.match(/[a-h][1-8]/g) ?? [];
        for (const sq of said)
          if (sq !== name(m.to)) bad.push(`${k + 1}번째 ${i + 1}수 글 ${sq}`);
        if (tbInCheck(a.m, a.s) !== /체크/.test(g.note))
          bad.push(`${k + 1}번째 ${i + 1}수 체크`);
        if (/세로줄을 넘지/.test(g.note) && !rpCutOff(a.s))
          bad.push(`${k + 1}번째 ${i + 1}수 자르기`);
        if (/폰 앞을 막아요/.test(g.note)) {
          const same = (a.s.wk & 7) === (a.s.b & 7) && a.s.wk >> 3 > a.s.b >> 3;
          if (!same) bad.push(`${k + 1}번째 ${i + 1}수 폰 앞`);
        }
      });
    });
    expect(bad).toEqual([]);
  });

  it("「룩을 폰 뒤로」 연습: 첫 룩 수 앞 판에서 정확한 표로 이기는 수는 모두 룩을 폰 세로줄의 폰 뒤로 옮기는 수이고, 수순의 수가 그 가운데 하나다", () => {
    const line = rpDrillLines()[1] as RpLine;
    const rec = CHECKED.drills[1] as { rookMove: number; rookWins: string[] };
    const st = rpLineState(line, rec.rookMove - 1);
    const pawn = name(st.s.b);
    expect(rec.rookWins.length).toBeGreaterThan(0);
    for (const w of rec.rookWins) {
      expect(w[0], w).toBe("R");
      expect(w[1], w).toBe(pawn[0]);
      expect(Number(w[2]), w).toBeGreaterThan(Number(pawn[1]));
    }
    const played = line.white[rec.rookMove - 1] as { to: number };
    expect(rec.rookWins).toContain(`R${name(played.to)}`);
  });

  it("흑이 승급한 바로 다음 수순의 백 수는 그 기물을 잡는다", () => {
    for (const line of rpDrillLines())
      line.black.forEach((b, i) => {
        if (!b.promotion) return;
        expect(line.white[i + 1]?.to, `${b.to}`).toBe(b.to);
      });
  });

  it("단계 글에는 칸 이름이 없다(어느 판에서도 맞게)", () => {
    for (const s of methodSteps("RP"))
      expect(s.text.match(/[a-h][1-8]/g), s.name).toBeNull();
  });
});

describe("룩 대 폰 강의 그림과 글", () => {
  const pages = endgamePages("RP");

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

  it("수순 쪽은 수순의 모든 수를 한 번씩 보인다", () => {
    const lines = rpDrillLines();
    const drillPages = pages.filter((p) => p.shows);
    expect(drillPages.length).toBe(lines.length);
    drillPages.forEach((p, k) => {
      const said = p.body
        .filter((b) => /^\d+수: /.test(b))
        .map((b) => Number(b.split("수")[0]));
      expect(said, p.title).toEqual(lines[k]?.white.map((_, i) => i + 1));
    });
  });

  it("「네 갈래」 쪽은 갈래 넷을 말하고, 넷째 갈래의 이기는 비율을 기록에서 읽어 쓰며 「수 보기」로 돕는다고 밝힌다", () => {
    const page = pages.find((p) => p.title === "네 갈래");
    const text = page?.body.join(" ") ?? "";
    for (const k of ["첫째", "둘째", "셋째", "넷째"])
      expect(text).toContain(`${k} 갈래`);
    expect(text).toContain("이런 판을 모두 표로 세면 90.9%가 이겨요.");
    expect(text).toContain(
      "늦지 않을 때 99.4%, 한두 수 늦을 때 98.9%, 세 수 이상 늦을 때도 97.4%가 이겨요.",
    );
    expect(text).toContain(
      "늦지 않을 때 99.7%, 한두 수 늦을 때 82.6%, 세 수 이상 늦을 때 37.3%가 이겨요.",
    );
    expect(text).toContain("「수 보기」");
    expect(text).not.toContain("룩이 어디에 있든");
  });

  it("비기는 판 그림: 자르지 못했고 흑 킹이 폰 곁이며, 내 킹이 승급 칸에 세 수 늦는다", () => {
    const st = rpSourceState("draw");
    expect(rpCutOff(st.s)).toBe(false);
    const r = rpRace(st);
    expect([r.king - r.pawn, r.pawn]).toEqual([3, 2]);
  });

  it("나이트 승급 그림: 흑 차례이고, 나이트로 승급하면 내 킹이 체크를 받는다", () => {
    const st = rpSourceState("knight");
    expect(st.s.stm).toBe("b");
    const n = rpMoves(st).find((m) => m.promotion === "N") as TbMove;
    const after = rpPlay(st, n);
    expect(tbInCheck(after.m, after.s)).toBe(true);
  });

  it("이 시험 파일은 표를 만들지 않는다", () => {
    expect(RP_DRILL_FILES.some(krkpFileReady)).toBe(false);
  });
});
