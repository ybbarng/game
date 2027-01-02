/*
 * 종반 「퀸 대 폰」 단원의 글·그림·연습 수순(docs/26 6절 「퀸 대 폰」).
 * 흑 폰이 2번째 가로줄(흑 쪽에서 센 7번째 줄, 한 칸이면 승급)에 있고 흑 킹이 지키는 판에서 내 퀸으로 폰을 막는다.
 * 방법은 영어 위키백과 「Queen versus pawn endgame」의 줄거리다: 체크하거나 폰을 노려 흑 킹을 폰 앞 칸(승급 칸)에 세우고,
 * 흑 킹이 폰 길을 막은 그 한 수 동안 내 킹을 한 걸음 데려온다. 이것을 되풀이해 폰을 잡는다.
 * 갈래는 폰 세로줄이다: 가운데(d·e)·나이트(b·g) 폰은 내 킹이 멀어도 이기고, 비숍(c·f)·룩(a·h) 폰은 흑 킹이 구석으로 가
 * 스테일메이트를 노려 내 킹이 멀면 비긴다(가까우면 이긴다).
 * 연습 수순은 표(`@game/chess-ai` `kqkp.ts`)로 흑이 가장 오래 버티는 수를 두고, 백은 단계(`qpStageOf`)에 맞는 수를 표로
 * 골랐다(`qpPlanLine`, bench가 수순이 그대로 나오는지 본다). 단계 글의 수와 칸은 수순 자료에서 만든다.
 * 「수 보기」 글(`qpMoveNote`)은 지금 판에서 둘 수와 그 까닭(체크, 두면 흑 킹이 갈 칸, 흑 킹이 폰 앞에 서는지)을 판에서 센다.
 */

import {
  KQKP,
  type QpLine,
  type QpStage,
  type QpState,
  qpFastest,
  qpFind,
  qpLineMove,
  qpLineState,
  qpMated,
  qpMoves,
  qpParseLine,
  qpPlay,
  qpPromotionSquare,
  qpSquareName,
  qpStart,
  type TbMove,
  tbInCheck,
} from "@game/chess-ai";
import { type Cell, parseFen, squareAt } from "@game/chess-engine";

import { copula, obj, ro } from "@/lib/josa";

import type { EndgamePage, MethodStep } from "./endgame";
import { QP_DRILL_TEXTS, QP_SOURCE } from "./kqkp-drills";
import { qpCorner, qpTargets } from "./kqkp-quiz";

/** 단계 이름(수 보기가 보이는 단계 글) */
export type QpRule =
  | "qp-approach"
  | "qp-front"
  | "qp-king"
  | "qp-finish"
  | "qp-fast";

/** 수순 단계 → 단계 이름 */
export const QP_RULE: Record<QpStage, QpRule> = {
  approach: "qp-approach",
  front: "qp-front",
  king: "qp-king",
  finish: "qp-finish",
};

const name = qpSquareName;

/** FEN을 연습 판으로(백 킹·퀸, 흑 킹·폰) */
export function qpFromFen(fen: string): QpState {
  const pos = parseFen(fen);
  const at = (c: string) => pos.board.indexOf(c as Cell);
  return {
    m: KQKP,
    s: {
      stm: pos.turn,
      wk: at("wK"),
      bk: at("bK"),
      a: at("wQ"),
      b: at("bP"),
    },
    since: 0,
  };
}

/** 연습 판을 엔진 판 그림(칸 64개)으로. 승급한 기물도 그린다 */
export function qpCells(st: QpState): Cell[] {
  const cells: Cell[] = Array<Cell>(64).fill("");
  cells[st.s.wk] = "wK";
  cells[st.s.bk] = "bK";
  if (st.s.a >= 0) cells[st.s.a] = "wQ";
  if (st.s.b >= 0 && st.m.black) cells[st.s.b] = `b${st.m.black}` as Cell;
  return cells;
}

/** 판을 FEN으로(그림용) */
export function qpFen(st: QpState): string {
  const cells = qpCells(st);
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
        row += c[0] === "w" ? (c[1] as string) : (c[1] as string).toLowerCase();
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  return `${rows.join("/")} ${st.s.stm} - - 0 1`;
}

/** 방법의 단계들. 단계 글은 칸 이름 없이 그 단계가 하는 일만 말한다 */
export function qpSteps(): MethodStep[] {
  return [
    {
      rule: "qp-approach",
      name: "퀸 다가가기",
      text: "체크하며 퀸을 폰 가까이 옮겨요. 폰이 승급하며 막을 수 있는 체크는 피해요. 체크가 아닌 수는 흑이 승급해도 그 기물을 되잡히지 않고 잡을 수 있을 때만 둬요. 흑 킹이 폰을 떠나면 폰을 잡아요.",
    },
    {
      rule: "qp-front",
      name: "흑 킹을 폰 앞에 세우기",
      text: "퀸으로 흑 킹을 몰아, 흑 킹이 폰을 지키려면 승급 칸으로 들어갈 수밖에 없게 해요.",
    },
    {
      rule: "qp-king",
      name: "내 킹 다가가기",
      text: "흑 킹이 승급 칸에 서 있어 폰이 나갈 수 없거나, 흑이 승급해도 그 기물을 되잡히지 않고 잡을 수 있으면 내 킹을 폰 쪽으로 한 걸음 옮겨요. 스테일메이트가 되지 않는지도 봐요.",
    },
    {
      rule: "qp-finish",
      name: "폰 잡기",
      text: "폰이나 승급한 기물을 잡거나 메이트해요.",
    },
    {
      rule: "qp-fast",
      name: "수순 밖",
      text: "판이 수순에 없어, 메이트가 가장 빠른 수를 보여 줘요.",
    },
  ];
}

const PIECE_NAME: Record<string, string> = {
  Q: "퀸",
  R: "룩",
  B: "비숍",
  N: "나이트",
  P: "폰",
};

/**
 * 「수 보기」 글: 지금 판(백 차례)에서 둘 수와 그 까닭. 「퀸을 d3으로 옮겨 체크해요. 두면 흑 킹은 e1·f2로만 갈 수 있어요.」
 * 잡기·체크·메이트와 흑 킹이 갈 칸은 그 수를 둔 판에서 센다. `reply`(수순의 흑 수, bench가 표로 가장 오래 버티는 수와 같다고
 * 확인)가 흑 킹을 승급 칸에 세우면 그것도 말한다
 */
export function qpMoveNote(
  st: QpState,
  move: { from: number; to: number },
  reply?: { to: number },
): string {
  const mv = qpFind(st, move.from, move.to) as TbMove;
  const who = move.from === st.s.wk ? "내 킹" : "퀸";
  const after = qpPlay(st, mv);
  if (qpMated(after))
    return `${obj(who)} ${ro(name(move.to))} 옮겨 체크메이트해요.`;
  if (mv.capture && st.m.black)
    return `${obj(who)} ${ro(name(move.to))} 옮겨 ${obj(PIECE_NAME[st.m.black] as string)} 잡아요.`;
  const kingTo = qpMoves(after)
    .filter((m) => m.from === after.s.bk)
    .map((m) => name(m.to))
    .sort();
  const check = tbInCheck(after.m, after.s) ? " 체크해요." : "요.";
  const head = `${obj(who)} ${ro(name(move.to))} 옮겨${check}`;
  const front =
    after.m.black === "P" && reply && reply.to === qpPromotionSquare(after.s)
      ? ` 흑이 가장 오래 버티면 흑 킹은 승급 칸 ${ro(name(reply.to))} 들어가요.`
      : "";
  if (kingTo.length === 0) return `${head}${front}`;
  return `${head} 두면 흑 킹은 ${ro(kingTo.join("·"))}만 갈 수 있어요.${front}`;
}

/** 단계 쪽 제목: 「n단계: 단계 이름」(「수 보기」와 같은 자료에서) */
export function qpStageTitle(rule: QpRule): string {
  const steps = qpSteps();
  const index = steps.findIndex((s) => s.rule === rule);
  const step = steps[index];
  if (!step) throw new Error(`방법 단계가 없다: ${rule}`);
  return `${index + 1}단계: ${step.name}`;
}

/**
 * 퀸 대 폰 「수 보기」: 연습 수순 위의 판이면 수순의 다음 수(그 단계), 아니면 표로 센 가장 빠른 수(「수순 밖」).
 * 가장 빠른 수는 표가 있어야 해서, 표가 아직 없으면 수순 밖 판에서는 null
 */
export function qpGuide(
  st: QpState,
): { from: number; to: number; rule: QpRule; note: string } | null {
  for (const line of qpDrillLines()) {
    const at = qpLineMove(line, st);
    if (at)
      return {
        from: at.move.from,
        to: at.move.to,
        rule: QP_RULE[at.move.stage],
        note: qpMoveNote(st, at.move, line.black[at.number - 1]),
      };
  }
  const fast = qpFastest(st);
  return fast
    ? {
        from: fast.from,
        to: fast.to,
        rule: "qp-fast",
        note: qpMoveNote(st, fast),
      }
    : null;
}

/* ───────────────────────── 연습 수순 ───────────────────────── */

/** 연습 수순들(`kqkp-drills.ts`의 글) */
let lines: QpLine[] | null = null;
export function qpDrillLines(): QpLine[] {
  lines ??= QP_DRILL_TEXTS.map((d) => qpParseLine(qpStart(...d.start), d.text));
  return lines;
}

/** 출처 수순(강의 그림, `QP_SOURCE`) */
export function qpSourceLine(key: keyof typeof QP_SOURCE): QpLine {
  const src = QP_SOURCE[key];
  const start = qpStart(...src.start);
  const st = { ...start, s: { ...start.s, stm: src.turn } };
  return src.text
    ? qpParseLine(st, src.text)
    : { start: st, white: [], black: [] };
}

/* ───────────────────────── 강의 글 ───────────────────────── */

/** 두 칸 사이 킹 걸음 수(칸 이름) */
const kingSteps = (a: string, b: string) => {
  const i = squareAt(a);
  const j = squareAt(b);
  return Math.max(Math.abs((i & 7) - (j & 7)), Math.abs((i >> 3) - (j >> 3)));
};

/** 흑 킹 둘레 칸 가운데 폰이 선 칸을 뺀 칸(칸 번호 차례) */
export function qpKingRing(bk: number, p: number): number[] {
  const out: number[] = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const x = (bk & 7) + dx;
      const y = (bk >> 3) + dy;
      if (x < 0 || x > 7 || y < 0 || y > 7) continue;
      const at = y * 8 + x;
      if (at !== p) out.push(at);
    }
  return out;
}

const WHO = (st: QpState, from: number) => (from === st.s.wk ? "내 킹" : "퀸");

/**
 * 수순의 백 수 `from`~`to`번째(1부터)를 문단으로: 「4수: 퀸을 d3으로 옮겨 체크해요. 흑 킹은 승급 칸 e1로 들어가요.」
 * 체크·메이트·잡기, 흑 킹이 승급 칸에 서는지, 흑 폰의 승급은 판에서 세어 붙인다
 */
export function qpLineParagraphs(
  line: QpLine,
  from: number,
  to: number,
): string[] {
  const out: string[] = [];
  let st = qpLineState(line, from - 1);
  for (let n = from; n <= to; n++) {
    const w = line.white[n - 1];
    if (!w) break;
    const mv = qpFind(st, w.from, w.to) as TbMove;
    const after = qpPlay(st, mv);
    const what = `${n}수: ${obj(WHO(st, w.from))} ${ro(name(w.to))} 옮겨`;
    if (qpMated(after)) {
      out.push(`${what} 체크메이트해요.`);
      break;
    }
    if (mv.capture && st.m.black) {
      out.push(`${what} ${obj(PIECE_NAME[st.m.black] as string)} 잡아요.`);
      break;
    }
    const check = tbInCheck(after.m, after.s) ? " 체크해요." : "요.";
    const b = line.black[n - 1];
    if (!b) {
      out.push(`${what}${check}`);
      break;
    }
    const reply = qpFind(after, b.from, b.to, b.promotion) as TbMove;
    const said = b.promotion
      ? ` 흑 폰이 ${name(b.to)}에서 ${ro(PIECE_NAME[b.promotion] as string)} 승급해요.`
      : b.to === qpPromotionSquare(after.s)
        ? ` 흑 킹은 승급 칸 ${ro(name(b.to))} 들어가요.`
        : ` 흑 킹은 ${ro(name(b.to))} 가요.`;
    out.push(`${what}${check}${said}`);
    st = qpPlay(after, reply);
  }
  return out;
}

/** 수순에서 백 수 `n`번째(1부터)의 칸 이름 둘 */
const shown = (line: QpLine, n: number) => {
  const m = line.white[n - 1];
  if (!m) throw new Error(`수순에 ${n}수가 없다`);
  return { from: name(m.from), to: name(m.to) };
};

/** 수순을 흑 킹이 승급 칸에 선 바로 뒤 내 킹이 다가간 수마다 끊은 덩어리(백 수 번호 범위) */
export function qpCycles(line: QpLine): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  let start = 1;
  line.white.forEach((m, i) => {
    const n = i + 1;
    const cycle = m.stage === "king" && line.white[i - 1]?.stage === "front";
    if (cycle || n === line.white.length) {
      out.push({ from: start, to: n });
      start = n + 1;
    }
  });
  return out;
}

/** 강의 쪽: 맥락 → 폰 세로줄 넷 → 방법 → 가운데 폰 수순 → 나이트 폰 → 비숍 폰·룩 폰이 비기는 까닭 → 내 킹이 가까우면 → 드문 비김 */
export function qpPages(): EndgamePage[] {
  const [center, knight, bishopNear, rookNear] = qpDrillLines() as [
    QpLine,
    QpLine,
    QpLine,
    QpLine,
  ];
  const cycles = qpCycles(center);
  const promo = name(qpPromotionSquare(center.start.s));
  const firstFront = center.white.findIndex((m) => m.stage === "front") + 1;
  const firstKing = center.white.findIndex((m) => m.stage === "king") + 1;
  const kingWalk = knight.white
    .map((m, i) => ({ m, n: i + 1 }))
    .filter((x) => x.m.stage === "king");
  const bishop = qpSourceLine("bishop");
  const rook = qpSourceLine("rook");
  const bishopEnd = qpLineState(bishop, bishop.white.length);
  const rookEnd = qpLineState(rook, rook.white.length);
  const blocked = qpSourceLine("blocked").start;
  const limits = qpDrillLimits();
  const steps = qpSteps().filter((s) => s.rule !== "qp-fast");
  // 나이트 폰 수순에서 흑 킹이 구석에 간 뒤 퀸이 체크한 칸, 내 킹이 마지막으로 간 칸
  const corner = squareAt(qpCorner(name(knight.start.s.b)));
  const cornerCheck = knight.black
    .map((b, i) => ({ b, w: knight.white[i + 1] }))
    .find((x) => x.b.to === corner)?.w;
  const lastKing = kingWalk.at(-1)?.m.to as number;
  // 비숍 폰·룩 폰 비김: 흑 킹이 오간 칸, 폰과 승급 칸, 구석 둘레에서 폰 칸을 뺀 칸
  const bishopKing = [...new Set(bishop.black.map((b) => name(b.to)))].sort();
  const rookRing = qpKingRing(rookEnd.s.bk, rookEnd.s.b);
  // 가까운 킹이 한 수(두 수)에 닿는 이기는 칸
  const reachOf = (line: QpLine) => {
    const p = name(line.start.s.b);
    const t = qpTargets(p) as { squares: string[]; moves: number };
    const wk = name(line.start.s.wk);
    const steps = Math.min(...t.squares.map((s) => kingSteps(wk, s)));
    const hit = t.squares.find((s) => kingSteps(wk, s) === steps) as string;
    return { square: hit, steps };
  };
  const nearB = reachOf(bishopNear);
  const nearR = reachOf(rookNear);
  const stepWord = (n: number) => (n === 1 ? "한 수에" : "두 수에");
  const rules = (["c2", "f2", "a2", "h2"] as const).map((p) => ({
    p,
    t: qpTargets(p) as { squares: string[]; moves: number },
  }));
  const ruleText = (p: string) =>
    `${p} 폰이면 ${rules.find((r) => r.p === p)?.t.squares.join("·")}`;
  return [
    {
      title: "퀸 대 폰",
      body: [
        "규칙 배우기에서 폰이 끝줄에 닿으면 퀸 같은 기물로 바뀌는 승급을 익혔어요. 이번에는 흑 폰이 한 칸만 가면 승급하는 판에서 내 퀸 하나로 그 폰을 막아요. 판에는 내 킹·퀸과 흑 킹·폰 넷만 있어요.",
        "폰이 승급하는 칸, 곧 폰 바로 앞 칸을 **승급 칸**이라고 불러요. 흑 킹은 폰 옆에서 폰을 지키고, 내 킹은 멀리 있어요.",
        "이런 판 모두에서 백이 이기는지, 이기면 메이트까지 몇 수인지 컴퓨터로 미리 세어 둔 것을 **표**라고 불러요. 연습에서는 흑(컴퓨터)이 표를 보고 가장 오래 버티는 수를 둬요.",
        `연습 판은 ${limits.length}개이고, 판마다 정해진 수 안에 폰을 잡거나 메이트하면 성공이에요. 연습에만 있는 약속이 하나 있어요. 흑 폰이 승급하면 바로 다음 내 차례에 그 기물을 잡거나 메이트해야 성공으로 쳐요.`,
      ],
    },
    {
      title: "폰 세로줄 넷",
      body: [
        "이기는지 비기는지는 폰이 어느 세로줄에 있는지로 먼저 갈라요. d·e줄 폰은 **가운데 폰**, b·g줄 폰은 **나이트 폰**, c·f줄 폰은 **비숍 폰**, a·h줄 폰은 **룩 폰**이라고 불러요. 처음 판에서 나이트·비숍·룩이 서는 세로줄이라 붙은 이름이에요.",
        "가운데 폰과 나이트 폰은 내 킹이 멀어도 이겨요. 폰이 서 있는 쪽의 판 구석(c·a줄 폰이면 a1, f·h줄 폰이면 h1)을 **폰 쪽 구석**이라고 불러요. 비숍 폰은 흑 킹이 폰 쪽 구석으로, 룩 폰은 흑 킹이 폰 쪽 구석인 승급 칸으로 들어가 스테일메이트를 노려요. 그래서 내 킹이 멀면 비기고 가까우면 이겨요. 넷 모두 이 단원에서 차례로 익혀요.",
      ],
    },
    {
      title: "방법: 흑 킹을 폰 앞에 세우기",
      body: [
        "흑 킹이 승급 칸에 서면 폰은 막혀 나가지 못해요. 그러면 내 차례에 퀸 대신 내 킹을 한 걸음 옮겨도 흑은 승급할 수 없어요. 흑 킹이 승급 칸을 떠나면 다시 퀸으로 흑 킹을 승급 칸에 세워요. 이것을 되풀이해 내 킹이 폰 곁에 오면 폰을 잡아요.",
        "내 차례마다 아래 단계 가운데 맞는 것을 둬요. 연습의 「수 보기」도 이 단계 이름으로 수를 알려 줘요.",
        ...steps.map((s, i) => `${i + 1}. **${s.name}**: ${s.text}`),
      ],
    },
    ...cycles.map((c, k) => ({
      title: `가운데 폰 수순 ${c.from}~${c.to}수`,
      body: [
        ...(k === 0
          ? [
              "이제부터 처음부터 정해 둔 수의 줄, 곧 **수순**으로 익혀요. 연습의 흑도 이 수순 그대로 받아요.",
              `그림은 흑 폰이 ${name(center.start.s.b)}, 흑 킹이 ${name(center.start.s.bk)}, 내 퀸이 ${name(center.start.s.a)}, 내 킹이 ${name(center.start.s.wk)}에 있는 판이에요. 승급 칸은 ${copula(promo)}. 퀸을 폰 쪽으로 옮기며 ${firstFront}수에 흑 킹을 승급 칸에 세우고, ${firstKing}수에 내 킹을 한 걸음 옮겨요.`,
            ]
          : []),
        ...qpLineParagraphs(center, c.from, c.to),
      ],
      fen: qpFen(qpLineState(center, c.from - 1)),
      shows: {
        ...shown(center, c.from),
        rule: QP_RULE[center.white[c.from - 1]?.stage ?? "approach"],
      },
    })),
    {
      title: "나이트 폰도 같아요",
      body: [
        `나이트 폰도 같은 방법으로 이겨요. 그림은 흑 폰이 ${name(knight.start.s.b)}, 내 킹이 멀리 ${name(knight.start.s.wk)}에 있는 판이에요. 흑 킹이 승급 칸 ${ro(name(qpPromotionSquare(knight.start.s)))} 들어갈 때마다 내 킹이 ${ro(kingWalk.map((x) => name(x.m.to)).join(" → "))} 한 걸음씩 다가가요. ${kingWalk.map((x) => `${x.n}수`).join("·")}에 둔 킹 수예요.`,
        `흑 킹이 폰 쪽 구석 ${ro(name(corner))} 가도 퀸이 ${name(cornerCheck?.to ?? corner)}에서 체크해 흑 킹을 다시 승급 칸으로 보낼 수 있어요. 내 킹이 ${name(lastKing)}에 닿으면 ${knight.white.length}수에 메이트해요.`,
      ],
      fen: qpFen(knight.start),
      shows: {
        ...shown(knight, 1),
        rule: QP_RULE[knight.white[0]?.stage ?? "approach"],
      },
    },
    {
      title: "비숍 폰은 왜 비기나",
      body: [
        `비숍 폰은 흑 킹이 승급 칸으로 가지 않고 폰 쪽 구석으로 가요. 그림은 영어 위키백과에 나오는 판이에요. 퀸이 체크하면 흑 킹은 ${obj(bishopKing.join("·"))} 오가요.`,
        ...qpLineParagraphs(bishop, 1, bishop.white.length),
      ],
      fen: qpFen(bishop.start),
    },
    {
      title: "비숍 폰: 폰을 잡으면 스테일메이트",
      body: [
        `그림은 앞 쪽 수순을 다 둔 판이에요. 흑 킹은 ${name(bishopEnd.s.bk)}, 내 퀸은 ${name(bishopEnd.s.a)}에 있어요.`,
        `이제 퀸이 ${name(bishopEnd.s.b)} 폰을 잡으면 흑 킹(${name(bishopEnd.s.bk)})은 갈 칸이 없는데 체크도 아니라 스테일메이트예요. 폰을 그냥 두면 흑은 ${name(qpPromotionSquare(bishopEnd.s))}에서 승급해요. 흑 킹이 승급 칸에 서지 않으니 내 킹을 데려올 틈이 없어, 내 킹이 멀면 비겨요.`,
      ],
      fen: qpFen(bishopEnd),
    },
    {
      title: "룩 폰은 왜 비기나",
      body: [
        `룩 폰은 흑 킹이 폰 쪽 구석, 곧 승급 칸에 들어가요. 그림은 영어 위키백과에 나오는 판이고, 수순 끝에 흑 킹이 ${name(rookEnd.s.bk)}에 들어가요.`,
        ...qpLineParagraphs(rook, 1, rook.white.length),
      ],
      fen: qpFen(rook.start),
    },
    {
      title: "룩 폰: 흑 킹이 구석에 갇히면",
      body: [
        `그림은 앞 쪽 수순을 다 둔 판이에요. 흑 킹이 ${name(rookEnd.s.bk)}에 들어가 폰은 막혀 나가지 못하고, 흑이 둘 수는 킹 수뿐이에요.`,
        `흑 킹 둘레 칸은 폰이 선 ${obj(name(rookEnd.s.b))} 빼면 ${rookRing.map(name).join("·")}뿐이에요. 퀸이 이 칸들을 모두 막으면 흑은 둘 수가 없어 스테일메이트예요. 퀸이 비켜 주면 흑 킹이 다시 나와요. 그래서 내 킹이 멀면 비겨요.`,
      ],
      fen: qpFen(rookEnd),
    },
    {
      title: "내 킹이 가까우면",
      body: [
        "비숍 폰과 룩 폰도 내 킹이 가까우면 이겨요. 영어 위키백과가 흑 킹이 폰과 폰 쪽 구석 사이(c2 폰이면 b2·b1, a2 폰이면 b2·b1)에 있을 때의 규칙을 알려 줘요. 내 차례에 내 킹이 지금 자리에서 아래 칸까지 정해진 수 안에 갈 수 있으면 이겨요. 이 단원에서는 이 칸을 **이기는 칸**이라고 불러요.",
        `비숍 폰은 **한 수에** 갈 수 있으면 이겨요. ${ruleText("c2")}, ${copula(ruleText("f2"))}. 다만 표로 세어 보면 내 킹이 d1(f2 폰이면 e1)일 때는 비겨요.`,
        `룩 폰은 **두 수 안에** 갈 수 있으면 이겨요. ${ruleText("a2")}, ${copula(ruleText("h2"))}.`,
        `그림은 ${name(bishopNear.start.s.b)} 폰이고 내 킹(${name(bishopNear.start.s.wk)})이 ${stepWord(nearB.steps)} ${ro(nearB.square)} 갈 수 있어요.`,
        ...qpLineParagraphs(bishopNear, 1, bishopNear.white.length),
      ],
      fen: qpFen(bishopNear.start),
      shows: {
        ...shown(bishopNear, 1),
        rule: QP_RULE[bishopNear.white[0]?.stage ?? "approach"],
      },
    },
    {
      title: "룩 폰과 가까운 킹",
      body: [
        `그림은 ${name(rookNear.start.s.b)} 폰이고 내 킹(${name(rookNear.start.s.wk)})이 ${stepWord(nearR.steps)} ${ro(nearR.square)} 갈 수 있어요. 내 킹이 가까이 있어 퀸이 흑 킹 바로 곁에서도 체크할 수 있고, 체크로 흑 킹을 폰 쪽 구석에 몰아 메이트해요.`,
        ...qpLineParagraphs(rookNear, 1, rookNear.white.length),
      ],
      fen: qpFen(rookNear.start),
      shows: {
        ...shown(rookNear, 1),
        rule: QP_RULE[rookNear.white[0]?.stage ?? "approach"],
      },
    },
    {
      title: "드물게 비기는 가운데 폰",
      body: [
        `가운데 폰도 내 킹이 퀸이 체크할 길을 막으면 비길 수 있어요. 그림은 내 킹이 ${name(blocked.s.wk)}에 서서 퀸(${name(blocked.s.a)})이 ${name(blocked.s.bk)[0]}줄로 체크하는 길을 막은 판이에요. 영어 위키백과는 이 판에서 내 킹이 d5·d6·d7이면 비긴다고 알려 줘요.`,
        "그 밖에 판이 수순과 달라지면 연습 화면의 「수 보기」 단추를 눌러요. 메이트가 가장 빠른 수를 보여 줘요.",
      ],
      fen: qpFen(blocked),
    },
  ];
}

/** 연습 판(FEN): 수순의 시작 판 */
export const qpDrillFen = (line: QpLine) => qpFen(line.start);

/** 수순보다 넉넉히 두는 수 */
export const QP_SLACK = 5;

/** 연습마다 정해진 수: 수순의 백 수 + 여유 */
export const qpDrillLimits = () =>
  qpDrillLines().map((l) => l.white.length + QP_SLACK);

/** 연습의 정해진 수 가운데 가장 큰 것(기물마다 정해진 수 표에 둔다) */
export const QP_LIMIT = 40;

export { qpLineState };
