// 시험 도우미(bench에서만 불러 쓴다): 「비숍과 나이트로 메이트」 메이트 거리 표와 연습 수순 확인.
// 표 하나를 만드는 데 몇 초 걸려 단위 시험 밖(kbnk.strength.ts)에서 돌고, 결과를 kbnk-checked.json에 남긴다.
// 단위 시험 kbnk-lesson.test.ts는 그 기록이 지금 소스로 만든 것인지(kbnk-hash-suite.ts) 보고, 강의 글이 기록의 값을 쓰는지 본다.
import {
  buildKbnkTable,
  KBNK_SIZE,
  type KbnkBoard,
  type KbnkLine,
  kbnkBlackDistance,
  kbnkBlackMoves,
  kbnkCheck,
  kbnkDefense,
  kbnkDrillLines,
  kbnkDriveLength,
  kbnkDriveLine,
  kbnkIndex,
  kbnkLineBoard,
  kbnkMirror,
  kbnkPhase1Line,
  kbnkPlay,
  kbnkTable,
  kbnkVerdict,
  kbnkWhiteDistance,
  kbnkWhiteMoves,
  kbnkWLine,
} from "@game/chess-ai";
import { mateInOneMoves, parseFen } from "@game/chess-engine";

const square = (name: string) =>
  (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

/** 표 확인 결과 */
export interface KbnkTableCheck {
  /** 백 차례 판 가운데 가장 긴 메이트(수) */
  longest: number;
  /** 백 차례로 이기는 판 수(밝은 칸 비숍) */
  whiteWins: number;
  /** 흑 차례로 지는 판 수(밝은 칸 비숍, 지금 메이트된 판 포함) */
  blackLosses: number;
  /** 어두운 칸 비숍 표를 따로 만들어 좌우로 뒤집은 밝은 칸 표와 다른 판 수(0이어야 한다) */
  darkMismatches: number;
  /** 표가 한 수 메이트라고 한 판과 엔진이 한 수 메이트를 찾은 판이 다른 수(표본, 0이어야 한다) */
  mateInOneMismatches: number;
  /** 위 표본 판 수 */
  mateInOneSamples: number;
  /** 알려진 판의 메이트 거리: 위키백과 W 기동 시작 판, 델레토르 삼각형 시작 판(둘 다 백 차례) */
  known: { wStart: number | null; deletangStart: number | null };
}

/** 연습 수순 하나의 확인 결과 */
export interface KbnkLineCheck {
  /** 시작 판(칸 이름: 백 킹·비숍·나이트·흑 킹) */
  start: string;
  /** 수순의 백 수 */
  moves: number;
  /** 시작 판의 메이트 거리(표) */
  startDistance: number | null;
  /** 수순의 백 수마다 판정이 「next」(마지막은 「mate」)가 아닌 곳, 흑 컴퓨터가 수순과 다른 수를 고른 곳 */
  problems: string[];
  /** 흑의 다른 응수가 수순의 흑 수보다 메이트까지 더 먼 곳(0이어야 한다: 수순의 흑 수가 가장 오래 버틴다) */
  longerElsewhere: string[];
  /** 흑의 다른 응수가 수순의 흑 수와 메이트 거리가 같은 곳(흑 수 번호) */
  ties: number[];
  /**
   * 가운데에서 몰기(앞 수순)의 흑 수마다, 수순의 흑 수보다 바른 구석(수순이 메이트하는 칸)에 킹 걸음으로 가까운 다른
   * 응수가 메이트까지 수를 줄이지 않는 곳(0이어야 한다: 강의 「흑 킹이 다른 쪽으로 가면」). 앞 수순이 없으면 빈 목록
   */
  nearRightNotShorter: string[];
  /** 위 확인에서 본 「바른 구석에 더 가까운 다른 응수」 수 */
  nearRightChecked: number;
}

/** 가운데에서 몰기(앞 수순)와 출처 「Phase 1」 수순 확인 */
export interface KbnkDriveCheck {
  /** 앞 수순의 백 수 가운데 표로 가장 빠른 수(메이트 거리가 1 주는 수)가 아닌 것(0이어야 한다) */
  notFastest: string[];
  /** 출처 수순에서 둘 수 없는 수(0이어야 한다) */
  sourceIllegal: string[];
  /** 출처 수순의 흑 수가 가장 오래 버티는 수와 다른 곳: 흑 수 번호, 출처 칸, 가장 오래 버티는 칸, 같은 거리(tie)인지 더 빨리 지는지(shorter) */
  sourceBlack: {
    move: number;
    source: string;
    longest: string;
    kind: "tie" | "shorter";
  }[];
}

export interface KbnkCheck {
  table: KbnkTableCheck;
  lines: KbnkLineCheck[];
  drive: KbnkDriveCheck;
}

/** 앞 수순이 표로 가장 빠른 수인지, 출처 「Phase 1」 수순의 흑 수가 가장 오래 버티는 수와 어디서 다른지 */
export function checkKbnkDrive(): KbnkDriveCheck {
  const drive = kbnkDriveLine();
  const notFastest: string[] = [];
  for (let i = 0; i < kbnkDriveLength(); i++) {
    const before = kbnkLineBoard(drive, i);
    const move = drive.white[i] as KbnkLine["white"][number];
    const d = kbnkWhiteDistance(before);
    const after = kbnkBlackDistance(kbnkPlay(before, move));
    if (d === null || after !== d - 1)
      notFastest.push(`${i + 1}수 ${name(move.to)}: ${d} → ${after}`);
  }
  const source = kbnkPhase1Line();
  const sourceIllegal: string[] = [];
  const sourceBlack: KbnkDriveCheck["sourceBlack"] = [];
  let s = source.start;
  source.white.forEach((move, i) => {
    if (
      !kbnkWhiteMoves(s).some((m) => m.from === move.from && m.to === move.to)
    )
      sourceIllegal.push(`${i + 1}수 백 ${name(move.to)}`);
    s = kbnkPlay(s, move);
    const reply = source.black[i] as number;
    if (!kbnkBlackMoves(s).some((m) => m.to === reply))
      sourceIllegal.push(`${i + 1}수 흑 ${name(reply)}`);
    const pick = kbnkDefense(s);
    if (pick && pick.to !== reply) {
      const mine = kbnkWhiteDistance({ ...s, bk: reply }) ?? 0;
      const best = kbnkWhiteDistance({ ...s, bk: pick.to }) ?? 0;
      sourceBlack.push({
        move: i + 1,
        source: name(reply),
        longest: name(pick.to),
        kind: mine === best ? "tie" : "shorter",
      });
    }
    s = { ...s, bk: reply };
  });
  return { notFastest, sourceIllegal, sourceBlack };
}

const name = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

const boardName = (s: KbnkBoard) =>
  `K${name(s.wk)} B${name(s.b)} N${name(s.n)} k${name(s.bk)}`;

/** 판을 FEN으로(엔진 한 수 메이트 확인용) */
function fenOf(s: KbnkBoard): string {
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
  return `${rows.join("/")} w - - 0 1`;
}

/** 표 확인: 가장 긴 메이트, 두 칸 색이 같은지, 엔진과 한 수 메이트가 같은지 */
export function checkKbnkTable(): KbnkTableCheck {
  const light = kbnkTable();
  let longest = 0;
  let whiteWins = 0;
  let blackLosses = 0;
  for (let i = 0; i < KBNK_SIZE; i++) {
    const w = light.white[i] as number;
    if (w) {
      whiteWins++;
      if (w > longest) longest = w;
    }
    if (light.black[i]) blackLosses++;
  }
  // 어두운 칸 표(비숍 번호 k는 뒤집은 밝은 칸)와 뒤집은 밝은 칸 표를 판마다 견준다
  const dark = buildKbnkTable(false);
  let darkMismatches = 0;
  for (let i = 0; i < KBNK_SIZE; i++) {
    const n = i & 63;
    const k = (i >> 6) & 31;
    const bk = (i >> 11) & 63;
    const wk = i >> 17;
    const j =
      ((kbnkMirror(wk) * 64 + kbnkMirror(bk)) * 32 + k) * 64 + kbnkMirror(n);
    if (dark.white[i] !== light.white[j] || dark.black[i] !== light.black[j])
      darkMismatches++;
  }
  // 엔진 한 수 메이트와 견주기: 두 칸 색 모두, 칸 번호로 고르게 뽑은 표본
  let mateInOneMismatches = 0;
  let mateInOneSamples = 0;
  let count = 0;
  for (let wk = 0; wk < 64; wk++)
    for (let bk = 0; bk < 64; bk++)
      for (let b = 0; b < 64; b++)
        for (let n = 0; n < 64; n++) {
          if (kbnkIndex(wk, bk, b, n) < 0) continue;
          if (count++ % 997 !== 0) continue;
          const s = { wk, bk, b, n };
          // 백 차례인데 흑 킹이 체크를 받는 판은 놓일 수 없다. 그 밖의 판은 표가 비김(null)이어도 엔진과 견준다
          if (kbnkCheck(s)) continue;
          const d = kbnkWhiteDistance(s);
          mateInOneSamples++;
          const engine = mateInOneMoves(parseFen(fenOf(s))).length > 0;
          if (engine !== (d === 1)) mateInOneMismatches++;
        }
  return {
    longest,
    whiteWins,
    blackLosses,
    darkMismatches,
    mateInOneMismatches,
    mateInOneSamples,
    known: {
      wStart: kbnkWhiteDistance(kbnkWLine().start),
      // 위키백과 델레토르 삼각형 그림: 백 킹 b2·비숍 g6·나이트 e6, 흑 킹 d2
      deletangStart: kbnkWhiteDistance({
        wk: square("b2"),
        bk: square("d2"),
        b: square("g6"),
        n: square("e6"),
      }),
    },
  };
}

/** 킹 걸음 수(두 칸 사이) */
const kingSteps = (a: number, b: number) =>
  Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));

/**
 * 연습 수순 확인: 수순의 백 수를 연습 판정(`kbnkVerdict`)으로 하나씩 두고, 흑 컴퓨터(`kbnkDefense`)가 수순의 흑 수를
 * 고르는지, 흑의 다른 응수가 수순의 흑 수보다 오래 버티지 않는지 본다. `limit`은 연습의 정해진 수.
 * 가운데에서 시작하는 수순이면 앞 수순(`kbnkDriveLength`수)의 흑 수마다 바른 구석 쪽 응수가 더 빨리 지는지도 본다
 */
export function checkKbnkLine(line: KbnkLine, limit: number): KbnkLineCheck {
  const problems: string[] = [];
  const longerElsewhere: string[] = [];
  const ties: number[] = [];
  const nearRightNotShorter: string[] = [];
  let nearRightChecked = 0;
  const drive = line.white[0]?.stage === "wall" ? kbnkDriveLength() : 0;
  // 바른 구석: 수순이 메이트하는 칸(마지막 흑 수)
  const right = line.black.at(-1) as number;
  let s = line.start;
  line.white.forEach((move, i) => {
    const last = i === line.white.length - 1;
    const verdict = kbnkVerdict(s, move, i, limit);
    if (verdict !== (last ? "mate" : "next"))
      problems.push(
        `${i + 1}수 ${name(move.from)}-${name(move.to)}: ${verdict}`,
      );
    s = kbnkPlay(s, move);
    if (last) return;
    const reply = line.black[i] as number;
    const pick = kbnkDefense(s);
    if (pick?.to !== reply)
      problems.push(
        `${i + 1}수 흑: 컴퓨터 ${pick ? name(pick.to) : "없음"}, 수순 ${name(reply)}`,
      );
    const mine = kbnkWhiteDistance({ ...s, bk: reply }) ?? 0;
    for (const m of kbnkBlackMoves(s)) {
      if (m.to === reply) continue;
      const other = m.capture
        ? 1000
        : (kbnkWhiteDistance({ ...s, bk: m.to }) ?? 1000);
      if (other > mine)
        longerElsewhere.push(`${i + 1}수 흑 ${name(m.to)}: ${other} > ${mine}`);
      else if (other === mine && !ties.includes(i + 1)) ties.push(i + 1);
      if (i < drive && kingSteps(m.to, right) < kingSteps(reply, right)) {
        nearRightChecked++;
        if (other >= mine)
          nearRightNotShorter.push(
            `${i + 1}수 흑 ${name(m.to)}: ${other} >= ${mine}`,
          );
      }
    }
    s = { ...s, bk: reply };
  });
  return {
    start: boardName(line.start),
    moves: line.white.length,
    startDistance: kbnkWhiteDistance(line.start),
    problems,
    longerElsewhere,
    ties,
    nearRightNotShorter,
    nearRightChecked,
  };
}

/** 모두 확인. `limits`는 연습 수순마다 정해진 수(`kbnkDrillLines` 차례) */
export function checkKbnk(limits: readonly number[]): KbnkCheck {
  return {
    table: checkKbnkTable(),
    lines: kbnkDrillLines().map((line, i) =>
      checkKbnkLine(line, limits[i] as number),
    ),
    drive: checkKbnkDrive(),
  };
}
