/*
 * 퀸 대 폰 연습 수순(docs/26 6절 「퀸 대 폰」). 시작 판은 백 차례이고 [백 킹, 퀸, 흑 킹, 흑 폰] 칸이다.
 * 수순은 백 수·흑 수 차례로 적고, 승급은 「e1=Q」다. 흑 수는 연습 표로 가장 오래 버티는 수(`qpDefense`), 백 수는
 * `@game/chess-ai` `qpPlanLine`이 단계(퀸 다가가기·흑 킹을 폰 앞에 세우기·내 킹 다가가기·폰 잡기)에 맞춰 고른 수다.
 * bench(`kqkp.strength.ts`)가 같은 시작 판에서 `qpPlanLine`이 이 글과 같은 수순을 내는지, 수순 위 모든 판에서 연습 표와
 * 정확한 표의 값과 흑의 수가 같은지 본다.
 * 차례: 가운데(e) 폰 → 나이트(b) 폰(내 킹이 h8에서 걸어온다) → 비숍(c) 폰·룩(a) 폰(내 킹이 가까워 이긴다)
 */
import { type QpLine, qpParseLine, qpStart } from "@game/chess-ai";

/**
 * 강의 그림에 쓰는 출처 판과 수순(영어 위키백과 「Queen versus pawn endgame」). 시작 판은 [백 킹, 퀸, 흑 킹, 흑 폰], 차례는
 * `turn`. bench가 수순이 규칙에 맞는지와 정확한 표의 결과(`expect`)를 본다.
 * - bishop: 비숍 폰 비김(백 퀸 d8·킹 e4, 흑 킹 b2·폰 c2). 흑 킹이 a1 구석으로 가 퀸이 폰을 잡으면 스테일메이트
 * - rook: 룩 폰 비김(백 퀸 d8·킹 b7, 흑 킹 b2·폰 a2). 흑 킹이 a1 구석(승급 칸)에 들어간다
 * - blocked: 가운데 폰인데 내 킹(d5)이 퀸의 체크 길을 막아 비김
 */
export const QP_SOURCE: Readonly<
  Record<
    "bishop" | "rook" | "blocked",
    {
      start: readonly [string, string, string, string];
      turn: "w" | "b";
      text: string;
      expect: "win" | "draw";
    }
  >
> = {
  bishop: {
    start: ["e4", "d8", "b2", "c2"],
    turn: "w",
    text: "Qb6 Ka1 Qd4 Kb1 Qb4 Ka1 Qc3 Kb1 Qb3 Ka1",
    expect: "draw",
  },
  rook: {
    start: ["b7", "d8", "b2", "a2"],
    turn: "w",
    text: "Qd4 Kb1 Qb4 Kc2 Qa3 Kb1 Qb3 Ka1",
    expect: "draw",
  },
  blocked: {
    start: ["d5", "c8", "d2", "e2"],
    turn: "w",
    text: "",
    expect: "draw",
  },
};

export const QP_DRILL_TEXTS: readonly {
  start: readonly [string, string, string, string];
  text: string;
}[] = [
  {
    start: ["b7", "d8", "e3", "e2"],
    text: "Qh4 Kd2 Qd4 Kc2 Qe3 Kd1 Qd3 Ke1 Kc6 Kf2 Qd2 Kf1 Qf4 Kg2 Qe3 Kf1 Qf3 Ke1 Kd5 Kd2 Qf2 Kd3 Ke5 e1=Q Qe1",
  },
  {
    start: ["h8", "d8", "c2", "b2"],
    text: "Qc8 Kd2 Qf5 Kc1 Qf1 Kc2 Qc4 Kd2 Qb3 Kc1 Qc3 Kb1 Kg7 Ka2 Qc2 Ka1 Qa4 Kb1 Kf6 Kc1 Qc4 Kd2 Qb3 Kc1 Qc3 Kb1 Ke5 Ka2 Qc2 Ka1 Qa4 Kb1 Kd4 Kc1 Qa3 Kc2 Qc3 Kb1 Kc4 Ka2 Qa5 Kb1 Kb3 Kc1 Qe1",
  },
  {
    start: ["e3", "e8", "b2", "c2"],
    text: "Qb5 Kc3 Qc5 Kb3 Kd2 c1=Q Kc1",
  },
  {
    start: ["d3", "h5", "b2", "a2"],
    text: "Qe5 Kb1 Qe1 Kb2 Qc3 Kb1 Qc2 Ka1 Qc1",
  },
];

let lines: QpLine[] | null = null;
/** 연습 수순들(`QP_DRILL_TEXTS`의 글) */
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
