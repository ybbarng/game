/*
 * 종반 「룩 대 폰」 단원의 글·그림·연습 수순(docs/26 6절 「룩 대 폰」).
 * 내 킹·룩으로 흑 킹·폰을 막는다. 갈래는 넷이다(독일어 위키백과 「Turmendspiel」 「Turm gegen Bauer」의 줄거리에 표로 센 셈을 더함):
 * - 자르기: 룩을 흑 킹과 폰 사이 세로줄에 두고 흑 킹과 룩 사이에 세로줄이 한 줄 이상 비어 있으면 이긴다
 * - 경주: 흑 킹이 폰 곁이면 내 킹이 승급 칸까지 가는 걸음을 폰이 승급할 때까지 남은 수와 견준다. 늦지 않으면 이긴다
 * - 비기는 판: 흑 킹이 폰 곁이고 폰이 3·2번째 가로줄인데 내 킹이 세 수 이상 늦으면 비긴다(한두 수 늦으면 흑 킹 자리에 따라 갈림)
 * - 흑 킹이 폰 곁도 아니고 자르지도 못한 판: 규칙으로 닫히지 않아 칸마다 표로 센 이기는 비율을 알리고 「수 보기」로 돕는다
 * 연습 수순은 연습 표(`@game/chess-ai` `krkp.ts`)로 흑이 가장 오래 버티는 수를 두고, 백은 `rpPlanLine`이 고른 수다(bench가 본다).
 * 「수 보기」 글(`rpMoveNote`)은 지금 판에서 둘 수와 그 까닭(체크, 폰 앞을 막는지, 흑 킹을 자르는지)을 판에서 센다.
 */

import {
  KRKP,
  type RpLine,
  type RpStage,
  type RpState,
  rpCutOff,
  rpFastest,
  rpFind,
  rpLineMove,
  rpLineState,
  rpMated,
  rpParseLine,
  rpPlay,
  rpSquareName,
  rpStart,
  type TbMove,
  tbInCheck,
} from "@game/chess-ai";
import { type Cell, parseFen } from "@game/chess-engine";

import { obj, ro, subj } from "@/lib/josa";

import type { EndgamePage, MethodStep } from "./endgame";
import { rpKingSteps, rpPawnMoves, rpPromotionSquare } from "./krkp-cases";
import CHECKED from "./krkp-checked.json" with { type: "json" };
import { RP_DRILL_TEXTS, RP_SOURCE } from "./krkp-drills";

/** 단계 이름(수 보기가 보이는 단계 글) */
export type RpRule = "rp-rook" | "rp-king" | "rp-finish" | "rp-fast";

/** 수순 단계 → 단계 이름 */
export const RP_RULE: Record<RpStage, RpRule> = {
  rook: "rp-rook",
  king: "rp-king",
  finish: "rp-finish",
};

const name = rpSquareName;

/** FEN을 연습 판으로(백 킹·룩, 흑 킹·폰) */
export function rpFromFen(fen: string): RpState {
  const pos = parseFen(fen);
  const at = (c: string) => pos.board.indexOf(c as Cell);
  return {
    m: KRKP,
    s: {
      stm: pos.turn,
      wk: at("wK"),
      bk: at("bK"),
      a: at("wR"),
      b: at("bP"),
    },
    since: 0,
  };
}

/** 연습 판을 엔진 판 그림(칸 64개)으로. 승급한 기물도 그린다 */
export function rpCells(st: RpState): Cell[] {
  const cells: Cell[] = Array<Cell>(64).fill("");
  cells[st.s.wk] = "wK";
  cells[st.s.bk] = "bK";
  if (st.s.a >= 0) cells[st.s.a] = "wR";
  if (st.s.b >= 0 && st.m.black) cells[st.s.b] = `b${st.m.black}` as Cell;
  return cells;
}

/** 판을 FEN으로(그림용) */
export function rpFen(st: RpState): string {
  const cells = rpCells(st);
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
export function rpSteps(): MethodStep[] {
  return [
    {
      rule: "rp-rook",
      name: "룩으로 자르고 막기",
      text: "룩을 흑 킹과 폰 사이 세로줄에 두어 흑 킹이 폰 곁으로 오지 못하게 하거나, 체크로 흑 킹을 밀어내거나, 폰과 같은 세로줄의 폰이 지나온 쪽에 서서 폰이 가는 길을 노려요.",
    },
    {
      rule: "rp-king",
      name: "내 킹 다가가기",
      text: "내 킹을 승급 칸 쪽으로, 폰 앞을 막도록 한 걸음씩 옮겨요.",
    },
    {
      rule: "rp-finish",
      name: "폰 잡기",
      text: "폰이나 승급한 기물을 잡거나 메이트해요.",
    },
    {
      rule: "rp-fast",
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

/** 내 킹이 흑 폰 앞(같은 세로줄, 승급 칸 쪽)에 있나 */
const kingInFront = (st: RpState) =>
  st.m.black === "P" &&
  (st.s.wk & 7) === (st.s.b & 7) &&
  st.s.wk >> 3 > st.s.b >> 3;

/**
 * 백 수 하나를 글로: 「룩을 d7로 옮겨 체크해요.」, 「내 킹을 e2로 옮겨요. 내 킹이 폰 앞을 막아요.」.
 * 잡기·체크·메이트, 내 킹이 폰 앞에 서는지, 룩이 흑 킹을 자르는지는 그 수를 둔 판에서 센다
 */
export function rpMoveNote(
  st: RpState,
  move: { from: number; to: number },
): string {
  const mv = rpFind(st, move.from, move.to) as TbMove;
  const king = move.from === st.s.wk;
  const who = king ? "내 킹" : "룩";
  const after = rpPlay(st, mv);
  const head = `${obj(who)} ${ro(name(move.to))} 옮겨`;
  if (rpMated(after)) return `${head} 체크메이트해요.`;
  if (mv.capture && st.m.black)
    return `${head} ${obj(PIECE_NAME[st.m.black] as string)} 잡아요.`;
  const check = tbInCheck(after.m, after.s) ? " 체크해요." : "요.";
  const front =
    king && kingInFront(after) && !kingInFront(st)
      ? " 내 킹이 폰 앞을 막아요."
      : "";
  const cut =
    !king && after.m.black === "P" && rpCutOff(after.s)
      ? " 흑 킹은 룩이 선 세로줄을 넘지 못해요."
      : "";
  return `${head}${check}${front}${cut}`;
}

/** 단계 쪽 제목: 「n단계: 단계 이름」 */
export function rpStageTitle(rule: RpRule): string {
  const steps = rpSteps();
  const index = steps.findIndex((s) => s.rule === rule);
  const step = steps[index];
  if (!step) throw new Error(`방법 단계가 없다: ${rule}`);
  return `${index + 1}단계: ${step.name}`;
}

/**
 * 룩 대 폰 「수 보기」: 연습 수순 위의 판이면 수순의 다음 수(그 단계), 아니면 연습 표로 센 가장 빠른 수(「수순 밖」).
 * 그 세로줄 연습 표가 아직 없으면 이 자리에서 만든다(화면은 일꾼이 미리 만들어 둔다). 이기는 수가 없으면 null
 */
export function rpGuide(
  st: RpState,
): { from: number; to: number; rule: RpRule; note: string } | null {
  for (const line of rpDrillLines()) {
    const at = rpLineMove(line, st);
    if (at)
      return {
        from: at.move.from,
        to: at.move.to,
        rule: RP_RULE[at.move.stage],
        note: rpMoveNote(st, at.move),
      };
  }
  const fast = rpFastest(st);
  return fast
    ? {
        from: fast.from,
        to: fast.to,
        rule: "rp-fast",
        note: rpMoveNote(st, fast),
      }
    : null;
}

/* ───────────────────────── 연습 수순 ───────────────────────── */

let lines: RpLine[] | null = null;
/** 연습 수순들(`krkp-drills.ts`의 글) */
export function rpDrillLines(): RpLine[] {
  lines ??= RP_DRILL_TEXTS.map((d) => rpParseLine(rpStart(...d.start), d.text));
  return lines;
}

/** 그림 판(`RP_SOURCE`) */
export function rpSourceState(key: keyof typeof RP_SOURCE): RpState {
  const src = RP_SOURCE[key];
  const st = rpStart(...src.start);
  return { ...st, s: { ...st.s, stm: src.turn } };
}

/* ───────────────────────── 강의 글 ───────────────────────── */

/**
 * 수순의 백 수 `from`~`to`번째(1부터)를 문단으로: 「2수: 내 킹을 e2로 옮겨요. 내 킹이 폰 앞을 막아요. 흑 폰은 e3으로 가요.」
 * 백 수 글은 「수 보기」와 같은 `rpMoveNote`, 흑 수는 판에서 읽는다
 */
export function rpLineParagraphs(
  line: RpLine,
  from: number,
  to: number,
): string[] {
  const out: string[] = [];
  let st = rpLineState(line, from - 1);
  for (let n = from; n <= to; n++) {
    const w = line.white[n - 1];
    if (!w) break;
    const mv = rpFind(st, w.from, w.to) as TbMove;
    const after = rpPlay(st, mv);
    const said = `${n}수: ${rpMoveNote(st, w)}`;
    const b = line.black[n - 1];
    if (!b) {
      out.push(said);
      break;
    }
    const reply = rpFind(after, b.from, b.to, b.promotion) as TbMove;
    const black = b.promotion
      ? ` 흑 폰이 ${name(b.to)}에서 ${ro(PIECE_NAME[b.promotion] as string)} 승급해요.`
      : b.from === after.s.bk
        ? ` 흑 킹은 ${ro(name(b.to))} 가요.`
        : ` 흑 폰은 ${ro(name(b.to))} 가요.`;
    out.push(`${said}${black}`);
    st = rpPlay(after, reply);
  }
  return out;
}

/** 수순에서 백 수 `n`번째(1부터)의 칸 이름 둘 */
const shown = (line: RpLine, n: number) => {
  const m = line.white[n - 1];
  if (!m) throw new Error(`수순에 ${n}수가 없다`);
  return { from: name(m.from), to: name(m.to) };
};

/** 판에서 내 킹이 승급 칸까지 가는 걸음과 폰이 승급할 때까지 남은 수 */
export function rpRace(st: RpState): {
  promo: string;
  king: number;
  pawn: number;
} {
  const p = name(st.s.b);
  const promo = rpPromotionSquare(p);
  return {
    promo,
    king: rpKingSteps(name(st.s.wk), promo),
    pawn: rpPawnMoves(p),
  };
}

/** 이기는 비율(소수 첫째 자리 %) */
const percent = (c: { win: number; total: number }) =>
  `${((c.win / c.total) * 100).toFixed(1)}%`;

/**
 * 넷째 갈래(흑 킹이 폰 곁도 아니고 자르지도 못한 판, `rpLooseOf`) 문단. 비율은 bench가 정확한 표로 센 기록(`families.loose`,
 * 백 차례·폰 5~2번째 가로줄의 놓일 수 있는 모든 판)에서 읽는다
 */
export function rpLooseParagraphs(): string[] {
  const l = CHECKED.families.loose;
  return [
    `넷째 갈래는 흑 킹이 폰 곁에 없는데 룩으로 자르지도 못한 판이에요. 내 차례에 룩으로 자르기도 하고, 그러지 못하면 흑 킹이 다음 수에 폰 곁으로 오기도 해서 경주만으로는 가려지지 않아요. 내 차례이고 폰이 5번째에서 2번째 가로줄 사이에 있는 이런 판을 모두 표로 세면 ${subj(percent(l.all))} 이겨요.`,
    `흑 킹이 폰에서 세 걸음 이상 떨어져 있으면 내 킹이 경주에서 늦지 않을 때 ${percent(l.three.none)}, 한두 수 늦을 때 ${percent(l.three["one-two"])}, 세 수 이상 늦을 때도 ${subj(percent(l.three.three))} 이겨요. 흑 킹이 폰에서 두 걸음이면 늦지 않을 때 ${percent(l.two.none)}, 한두 수 늦을 때 ${percent(l.two["one-two"])}, 세 수 이상 늦을 때 ${subj(percent(l.two.three))} 이겨요.`,
    "이 갈래는 하나의 규칙으로 닫히지 않아요. 이런 판에서는 연습 화면의 「수 보기」 단추를 눌러요. 표로 센, 메이트가 가장 빠른 수를 보여 줘요.",
  ];
}

/**
 * 「룩을 폰 뒤로」 수순에서 첫 룩 수 앞 판의 이기는 수(bench 기록 `drills[1].rookWins`, 정확한 표)를 글로.
 * 시험이 기록의 이기는 수가 모두 룩을 폰 세로줄의 폰 뒤로 옮기는 수인지 본다
 */
function behindWins(line: RpLine): string {
  const rec = CHECKED.drills[1] as { rookMove: number };
  const pawn = name(rpLineState(line, rec.rookMove - 1).s.b);
  return `폰이 ${pawn}에 온 ${rec.rookMove}수째에는 룩을 ${pawn[0]} 세로줄의 폰 뒤로 옮기는 수만 이겨요. 다른 수를 두면 흑이 바르게 받을 때 이기지 못해요.`;
}

/** 강의 쪽: 맥락 → 네 갈래 → 방법 → 경주 둘 → 자르기 → 비기는 판 → 나이트 승급 */
export function rpPages(): EndgamePage[] {
  const [front, behind, cut] = rpDrillLines() as [RpLine, RpLine, RpLine];
  const steps = rpSteps().filter((s) => s.rule !== "rp-fast");
  const limits = rpDrillLimits();
  const r1 = rpRace(front.start);
  const r2 = rpRace(behind.start);
  const r3 = rpRace(cut.start);
  const draw = rpSourceState("draw");
  const rd = rpRace(draw);
  const knight = rpSourceState("knight");
  const cutFile = name(cut.start.s.a)[0] as string;
  // 흑 킹과 룩 사이의 빈 세로줄 이름(「f·g」)
  const [lo, hi] = [cut.start.s.a & 7, cut.start.s.bk & 7].sort(
    (a, b) => a - b,
  ) as [number, number];
  const gap = Array.from({ length: hi - lo - 1 }, (_, i) =>
    String.fromCharCode(97 + lo + 1 + i),
  ).join("·");
  const drillPage = (
    line: RpLine,
    title: string,
    lead: string[],
  ): EndgamePage => ({
    title,
    body: [...lead, ...rpLineParagraphs(line, 1, line.white.length)],
    fen: rpFen(line.start),
    shows: {
      ...shown(line, 1),
      rule: RP_RULE[line.white[0]?.stage ?? "rook"],
    },
  });
  return [
    {
      title: "룩 대 폰",
      body: [
        "규칙 배우기에서 폰이 끝줄에 닿으면 퀸 같은 기물로 바뀌는 승급을 익혔어요. 이번에는 내 룩 하나로 흑 폰이 승급하지 못하게 막아요. 나는 백이고, 판에는 내 킹·룩과 흑 킹·폰, 기물 네 개만 있어요.",
        "흑 폰은 1번째 가로줄에 닿으면 승급해요. 폰이 서 있는 세로줄의 1번째 가로줄 칸을 **승급 칸**이라고 불러요.",
        "이런 판 모두에서 백이 이기는지, 이기면 메이트까지 몇 수인지 컴퓨터로 미리 세어 둔 것을 **표**라고 불러요. 연습에서는 흑(컴퓨터)이 표를 보고 가장 오래 버티는 수를 둬요.",
        `연습 판은 ${limits.length}개이고, 판마다 정해진 수 안에 폰을 잡거나 메이트하면 성공이에요. 연습에만 있는 약속이 하나 있어요. 흑 폰이 승급하면 바로 다음 내 차례에 그 기물을 잡거나 메이트해야 성공으로 쳐요.`,
      ],
    },
    {
      title: "네 갈래",
      body: [
        "룩은 폰 하나보다 훨씬 세지만, 흑 킹이 폰 바로 옆에서 폰을 지키고 폰이 승급 칸 가까이 나아갔으면 비기기도 해요. 폰 둘레 여덟 칸 가운데 한 칸을 **폰 곁**이라고 부를게요. 이기는지는 네 갈래로 가려요.",
        "첫째 갈래는 **자르기**예요. 룩을 흑 킹과 폰 사이 세로줄에 두어, 흑 킹이 그 세로줄을 넘어 폰 곁으로 오지 못하게 하는 것이에요. 흑 킹과 룩 사이에 빈 세로줄이 한 줄 이상 있으면 내 킹이 멀어도 이겨요.",
        "둘째 갈래는 **경주**예요. 흑 킹이 폰 곁에 있어 자를 수 없을 때, 내 킹이 승급 칸까지 가는 걸음을 세어 폰이 승급할 때까지 남은 수와 견주는 것이에요. 킹은 대각선으로도 한 걸음에 한 칸 가고, 폰이 승급할 때까지 남은 수는 폰이 선 가로줄 번호에서 1을 뺀 수예요. 내 킹 걸음이 남은 수보다 많은 만큼 내 킹이 늦다고 해요. 내 킹이 늦지 않으면 이겨요. 폰과 같은 세로줄에서 폰이 지나온 쪽 칸을 **폰 뒤**라고 해요. 폰 뒤는 흑 킹과 폰 사이 세로줄이 아니라서 룩이 폰 뒤에 있어도 자른 것이 아니에요. 그래서 흑 킹이 폰 곁에 있으면 룩이 폰 뒤에 있어도 경주로 가려요.",
        "셋째 갈래는 비기는 판이에요. 흑 킹이 폰 곁에 있고, 폰이 3번째나 2번째 가로줄까지 나왔는데 내 킹이 경주에서 세 수 이상 늦으면 비겨요. 한두 수 늦으면 흑 킹 자리에 따라 이기기도 하고 비기기도 해요.",
        ...rpLooseParagraphs(),
      ],
    },
    {
      title: "방법: 자르고, 다가가고, 잡기",
      body: [
        "내 차례마다 아래 단계 가운데 맞는 것을 둬요. 연습 화면의 「수 보기」 단추도 이 단계 이름으로 둘 수를 알려 줘요.",
        ...steps.map((s, i) => `${i + 1}. **${s.name}**: ${s.text}`),
        "이제부터는 미리 정해 둔 수의 차례, 곧 **수순**으로 익혀요. 연습의 흑도 이 수순 그대로 받아요.",
      ],
    },
    drillPage(front, "경주: 내 킹이 폰 앞으로", [
      `그림은 흑 폰이 ${name(front.start.s.b)}, 흑 킹이 폰 곁 ${name(front.start.s.bk)}, 내 룩이 ${name(front.start.s.a)}에 있는 판이에요. 폰은 승급 칸 ${r1.promo}까지 ${r1.pawn}수가 남았고, 내 킹은 ${name(front.start.s.wk)}에서 ${r1.promo}까지 ${r1.king}걸음이라 늦지 않아요.`,
      "내 킹이 폰 앞을 막으면 폰은 더 나가지 못해요. 그때 룩으로 흑 킹을 밀어내고 폰을 잡아요.",
    ]),
    drillPage(behind, "경주: 룩을 폰 뒤로", [
      `그림은 흑 폰이 ${name(behind.start.s.b)}, 흑 킹이 폰 곁 ${name(behind.start.s.bk)}, 내 룩이 ${name(behind.start.s.a)}에 있는 판이에요. 폰은 ${r2.promo}까지 ${r2.pawn}수, 내 킹은 ${name(behind.start.s.wk)}에서 ${r2.king}걸음이라 ${r2.king - r2.pawn}수 늦어요.`,
      "경주로는 늦지만 흑 킹 자리에 따라 룩으로 이기는 판도 있어요. 내 킹을 승급 칸 쪽으로 한 걸음씩 옮기다가, 폰이 승급 칸 바로 앞까지 오면 룩을 폰 뒤로 옮겨요. 폰이 승급하는 순간 룩이 그 기물을 잡아요.",
      behindWins(behind),
    ]),
    drillPage(cut, "자르기: 흑 킹을 떼어 두고 걸어오기", [
      `그림에서 룩(${name(cut.start.s.a)})은 흑 킹(${name(cut.start.s.bk)})과 폰(${name(cut.start.s.b)}) 사이 ${cutFile}줄에 있고, 흑 킹과 룩 사이에 ${gap}줄이 비어 있어요. 흑 킹은 ${cutFile}줄을 넘지 못해요.`,
      `내 킹은 ${name(cut.start.s.wk)}에서 ${r3.promo}까지 ${r3.king}걸음이라 폰(${r3.pawn}수)보다 ${r3.king - r3.pawn}수 늦어요. 자른 판은 경주를 세지 않아요. 룩은 그 자리에 두고, 흑 킹이 폰을 지키러 오지 못하는 동안 내 킹이 폰에 한 걸음씩 다가가 폰을 잡아요.`,
    ]),
    {
      title: "비기는 판",
      body: [
        `그림은 흑 킹(${name(draw.s.bk)})이 폰(${name(draw.s.b)}) 곁에 있고, 룩(${name(draw.s.a)})은 흑 킹과 폰 사이에 있지 않아 자르지 못한 판이에요.`,
        `폰은 ${rd.promo}까지 ${rd.pawn}수, 내 킹은 ${name(draw.s.wk)}에서 ${rd.promo}까지 ${rd.king}걸음이라 ${rd.king - rd.pawn}수 늦어요. 폰이 3번째 가로줄까지 나와 있어, 흑이 바르게 받으면 백은 이기지 못해요.`,
        "내 킹이 한두 수 늦은 판은 흑 킹 자리에 따라 갈려요. 그런 판이나 수순과 달라진 판에서는 연습 화면의 「수 보기」 단추를 눌러요. 표로 센, 메이트가 가장 빠른 수를 보여 줘요.",
      ],
      fen: rpFen(draw),
    },
    {
      title: "흑의 마지막 꾀: 나이트 승급",
      body: [
        "「경주: 룩을 폰 뒤로」 수순에서는 흑이 퀸으로 승급하고 룩이 바로 잡았어요. 흑이 다른 기물로 승급하면 결과가 달라지기도 해요.",
        `그림은 캄스키와 바크로가 2006년에 둔 실제 대국의 판이고 흑 차례예요. 흑 폰이 ${name(knight.s.b)}에서 승급할 차례예요.`,
        "영어 위키백과의 승급 문서(「Promotion (chess)」)는, 흑이 퀸·룩·비숍으로 승급하면 백이 룩으로 메이트하거나 승급한 기물을 잡을 수 있다고 알려 줘요. 흑은 나이트로 승급하며 백 킹을 체크해 비겼어요. 표로 세어도 퀸·룩·비숍 승급은 백이 이기고, 나이트 승급은 비겨요.",
        "그래서 연습에서도 흑이 승급하면 그 기물이 무엇인지 보고 다음 수에 잡거나 메이트해요.",
      ],
      fen: rpFen(knight),
    },
  ];
}

/** 연습 판(FEN): 수순의 시작 판 */
export const rpDrillFen = (line: RpLine) => rpFen(line.start);

/** 수순보다 넉넉히 두는 수 */
export const RP_SLACK = 5;

/** 연습마다 정해진 수: 수순의 백 수 + 여유 */
export const rpDrillLimits = () =>
  rpDrillLines().map((l) => l.white.length + RP_SLACK);

/**
 * 기물마다 정해진 수 표(`ENDGAME_LIMIT.RP`)에 두는 값. 연습은 판마다 `rpDrillLimits`(수순 + 5)를 쓰고, 이 값은 연습 수가
 * 주어지지 않을 때 판정(`judgeDrill`)의 기본값이다. 가장 긴 연습(자르기 13)보다 작으면 그 연습이 기본값으로 먼저 끝나므로
 * 넉넉히 20으로 둔다(시험 「연습마다 정해진 수…」가 가장 긴 연습 이상인지 본다)
 */
export const RP_LIMIT = 20;

export { rpLineState };
