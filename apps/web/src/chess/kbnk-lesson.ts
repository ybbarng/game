/*
 * 종반 「비숍과 나이트로 메이트」 단원의 글과 그림(docs/26 6절 「비숍과 나이트로 메이트」).
 * 방법은 W 기동 수순(`@game/chess-ai` `kbnk-line.ts`, 영어 위키백과 「Bishop and knight checkmate」)을 이 단원이 나눈
 * 세 단계로 가르친다(위키백과는 수순을 한 덩어리로 보인다). 단계 글의 수는 수순 자료에서 만들어(손으로 적은 수가 없다),
 * 시험이 판에서 다시 둔다.
 * 연습의 흑(`kbnkDefense`, 메이트 거리 표로 가장 오래 버팀)은 수순의 흑 수를 그대로 둔다(bench `kbnk.strength.ts`).
 * 흑이 수순과 다른 수를 두면 메이트까지 수가 같거나 줄지만(같은 bench), 그 판들을 닫는 사람용 규칙은 아직 없다.
 * 그런 판에서 「수 보기」는 표로 센 가장 빠른 수를 보인다(단계 「수순 밖」).
 * 「수 보기」 글(`kbnkMoveNote`)은 지금 판에서 둘 수와, 두면 흑 킹이 갈 수 있는 칸을 판에서 세어 보인다. 칸 이름은 둘 수
 * 자체에서 나오므로 뒤집은 수순(어두운 칸 비숍)에서도 판과 맞다.
 * 시험: `kbnk-lesson.test.ts`(그림·글의 사실을 판에서 다시 셈, 기록의 값), `endgame-terms.test.ts`(용어 순서),
 * `study-text.test.ts`(해요체 + 마침표).
 */

import {
  KBNK_FINISH_FROM,
  type KbnkBoard,
  type KbnkLine,
  type KbnkStage,
  kbnkBlackMoves,
  kbnkCheck,
  kbnkDrillLines,
  kbnkLineBoard,
  kbnkMated,
  kbnkMirrorLine,
  kbnkPlay,
  kbnkWLine,
} from "@game/chess-ai";

import { obj, ro, subj } from "@/lib/josa";

import type { EndgamePage, MethodStep } from "./endgame";
import CHECKED from "./kbnk-checked.json";

/** 단계 이름(수 보기가 보이는 단계 글) */
export type KbnkRule = "kbnk-walk" | "kbnk-box" | "kbnk-mate" | "kbnk-fast";

/** 수순 단계 → 단계 이름 */
export const KBNK_RULE: Record<KbnkStage, KbnkRule> = {
  walk: "kbnk-walk",
  box: "kbnk-box",
  mate: "kbnk-mate",
};

/** 단계마다 수순의 백 수 번호 범위(이 단원이 나눈 단계) */
export function stageRange(stage: KbnkStage): { from: number; to: number } {
  const numbers = kbnkWLine()
    .white.map((m, i) => ({ stage: m.stage, n: i + 1 }))
    .filter((m) => m.stage === stage)
    .map((m) => m.n);
  return { from: Math.min(...numbers), to: Math.max(...numbers) };
}

/** 칸 이름 */
const name = (i: number) =>
  String.fromCharCode(97 + (i & 7)) + String(8 - (i >> 3));

const PIECE_NAME = { K: "내 킹", B: "비숍", N: "나이트" } as const;

/** 판을 FEN으로(그림용). `turn`은 그림이 누구 차례인지 */
export function kbnkFen(s: KbnkBoard, turn: "w" | "b" = "w"): string {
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

/**
 * 수순의 백 수 `from`~`to`번째(1부터)를 문단으로: 「3수: 비숍을 h7로 옮겨요. 흑 킹은 e8로 가요.」
 * 체크·체크메이트는 판에서 세어 붙인다
 */
export function lineParagraphs(
  line: KbnkLine,
  from: number,
  to: number,
): string[] {
  const out: string[] = [];
  let s = kbnkLineBoard(line, from - 1);
  for (let n = from; n <= to; n++) {
    const move = line.white[n - 1];
    if (!move) break;
    s = kbnkPlay(s, move);
    const what = `${n}수: ${obj(PIECE_NAME[move.piece])} ${ro(name(move.to))} 옮겨`;
    const reply = line.black[n - 1];
    if (kbnkMated(s)) {
      out.push(`${what} 체크메이트해요.`);
      break;
    }
    const check = kbnkCheck(s) ? " 체크해요." : "요.";
    out.push(
      reply === undefined
        ? `${what}${check}`
        : `${what}${check} 흑 킹은 ${ro(name(reply))} 가요.`,
    );
    if (reply !== undefined) s = { ...s, bk: reply };
  }
  return out;
}

/** 수순을 끝까지 둔 판(마지막 수가 메이트라 흑 차례) */
export function kbnkLineEnd(line: KbnkLine): KbnkBoard {
  const last = line.white.length;
  const before = kbnkLineBoard(line, last - 1);
  const move = line.white[last - 1];
  return move ? kbnkPlay(before, move) : before;
}

/**
 * 방법의 단계들. 단계 글은 칸 이름 없이 그 단계가 하는 일만 말한다(뒤집은 수순에서도 맞게).
 * 「수 보기」는 이 이름에 `kbnkMoveNote`(지금 판에서 둘 수와 그 까닭)를 붙여 보인다
 */
export function kbnkSteps(): MethodStep[] {
  return [
    {
      rule: "kbnk-walk",
      name: "흑 킹을 가장자리를 따라 몰기",
      text: "나이트 체크와 비숍으로 흑 킹을 잘못된 구석에서 꺼내, 판 가장자리를 따라 바른 구석 쪽으로 몰아요.",
    },
    {
      rule: "kbnk-box",
      name: "바른 구석 둘레에 가두기",
      text: "내 킹이 따라가고 나이트와 비숍이 길을 막아, 흑 킹을 바른 구석 둘레에 가둬요.",
    },
    {
      rule: "kbnk-mate",
      name: "메이트",
      text: "흑 킹이 바른 구석과 그 옆 칸만 오가는 동안 나이트와 비숍으로 체크해 메이트해요.",
    },
    {
      rule: "kbnk-fast",
      name: "수순 밖",
      text: "판이 수순에 없어, 메이트가 가장 빠른 수를 보여 줘요.",
    },
  ];
}

/**
 * 「수 보기」 글: 지금 판(백 차례)에서 둘 수와 그 까닭. 「나이트를 c7로 옮겨 체크해요. 두면 흑 킹은 b8·d8로만 갈 수 있어요.」
 * 체크·메이트와 흑 킹이 갈 수 있는 칸은 그 수를 둔 판에서 센다
 */
export function kbnkMoveNote(
  s: KbnkBoard,
  move: { from: number; to: number },
): string {
  const piece: keyof typeof PIECE_NAME =
    move.from === s.wk ? "K" : move.from === s.b ? "B" : "N";
  const after = kbnkPlay(s, move);
  const what = `${obj(PIECE_NAME[piece])} ${ro(name(move.to))} 옮겨`;
  if (kbnkMated(after)) return `${what} 체크메이트해요.`;
  const squares = kbnkBlackMoves(after)
    .map((m) => name(m.to))
    .sort();
  const check = kbnkCheck(after) ? " 체크해요." : "요.";
  return `${what}${check} 두면 흑 킹은 ${ro(squares.join("·"))}만 갈 수 있어요.`;
}

/** 단원 쪽들: 맥락 → 비숍 색 구석 → 늘 지킬 것 → W 기동 → 세 단계 → 흑이 다르게 둘 때 → 어두운 칸 비숍 → 다른 메이트 모양. `limit`은 연습에서 메이트해야 하는 수 */
export function kbnkPages(limit: number): EndgamePage[] {
  const w = kbnkWLine();
  const walk = stageRange("walk");
  const box = stageRange("box");
  const mate = stageRange("mate");
  const boxStart = kbnkLineBoard(w, box.from - 1);
  const mateStart = kbnkLineBoard(w, mate.from - 1);
  const mirror = kbnkMirrorLine(w);
  const lines = kbnkDrillLines();
  // W 기동 시작 판의 가장 빠른 메이트(bench 기록, 표로 셈)
  const fastest = CHECKED.lines[1]?.startDistance ?? w.white.length;
  const first = (line: KbnkLine, n: number) => {
    const m = line.white[n - 1];
    if (!m) throw new Error(`수순에 ${n}수가 없다`);
    return { from: name(m.from), to: name(m.to) };
  };
  return [
    {
      title: "비숍과 나이트로 끝내기",
      body: [
        "퀸이나 룩 하나로 메이트하는 방법을 익혔다면, 이번에는 내 킹과 비숍 하나, 나이트 하나로 흑 킹을 메이트해요. 판에는 이 넷만 있어요.",
        `판에 이 넷만 있고 내 차례면, 메이트까지 가장 오래 걸리는 판도 **${CHECKED.table.longest}수**면 끝나요(넷이 놓일 수 있는 모든 판을 컴퓨터로 셌어요). 다만 길을 모르면 50수 규칙(폰을 움직이지도 기물을 잡지도 않고 양쪽이 50수씩 두면 비김)에 걸리기 쉬워요.`,
        `이 단원은 길이 정해져 있는 판 하나를 익혀요. 연습에서는 흑 킹(컴퓨터)이 메이트까지 가장 오래 버티는 수를 골라요. 연습 판은 셋이고, 셋 모두 **${limit}수 안에** 메이트하면 성공이에요.`,
      ],
    },
    {
      title: "비숍 색 구석",
      body: [
        "비숍은 대각선으로만 움직여서, 처음 선 칸과 같은 색 칸에만 다녀요. 이 단원에서는 내 비숍이 다니는 칸의 색을 **비숍 색**이라고 불러요.",
        "흑이 가장 오래 버티는 수를 고르면, 흑 킹을 비숍 색 구석으로 몰아야 메이트할 수 있다고 알려져 있어요. 비숍은 다른 색 칸을 노리지 못해서, 다른 색 구석 칸은 비숍으로 체크할 수 없어요. 비숍 색 구석을 **바른 구석**, 다른 색 구석을 **잘못된 구석**이라고 불러요.",
        "그림은 바른 구석 a8에서 메이트한 판이에요. 비숍(c6)이 대각선으로 a8을 체크하고, 나이트(a6)가 b8을, 내 킹(b6)이 a7·b7을 막아요. 이 비숍은 밝은 칸에 있어서 a8·h1이 바른 구석, h8·a1이 잘못된 구석이에요.",
      ],
      fen: kbnkFen(kbnkLineEnd(w), "b"),
    },
    {
      title: "늘 지킬 것",
      body: [
        "① 비숍이나 나이트를 흑 킹 바로 옆에 두지 않아요. 내 킹이나 다른 기물이 그 칸을 지킬 때만 괜찮아요. 흑 킹이 하나를 잡으면, 남은 킹과 기물 하나로는 메이트할 수 없어 비겨요.",
        "② 스테일메이트가 되는 수는 두지 않아요. 체크가 아닌 수를 둘 때는, 두고 나서 흑 킹이 갈 수 있는 칸이 하나라도 남는지 세어 봐요.",
      ],
    },
    {
      title: "W 기동",
      body: [
        "흑 킹이 잘못된 구석 칸에 있고 내 기물이 그 둘레를 막고 있으면, 판 가장자리를 따라 바른 구석까지 데려가 메이트해요. 이 단원은 그 길로 널리 알려진 **W 기동**을 익혀요. 기동은 기물을 정해진 길로 옮겨 다니며 상대 킹을 모는 것을 말해요. 나이트가 f7 → e5 → d7 → c5 → b7로 옮겨 다니는데, 이 칸들을 이으면 W 글자 모양이라 이런 이름이 붙었어요.",
        "그림이 W 기동을 시작하는 판이에요. 흑 킹은 잘못된 구석 h8에, 내 킹은 f6, 나이트는 e5, 비숍은 밝은 칸 d3에 있어요. 흑 킹을 6~8번째 가로줄에서 바른 구석 a8 쪽으로 몰아요.",
        `W 기동은 처음부터 정해 둔 수의 줄, 곧 **수순**으로 익혀요. 흑이 가장 오래 버티면 W 기동은 세 단계, 모두 ${w.white.length}수로 메이트해요. ① 흑 킹을 d8까지 데려오고(${walk.from}~${walk.to}수), ② 바른 구석 둘레에 가둔 뒤(${box.from}~${box.to}수), ③ 메이트해요(${mate.from}~${mate.to}수). 다음 쪽부터 단계마다 수를 차례대로 보여요.`,
        `이 시작 판에서 가장 빠른 메이트는 ${fastest}수라, 수순은 그보다 ${w.white.length - fastest}수 길어요.`,
        `연습 판 셋은 W 기동에서 ${KBNK_FINISH_FROM}수를 둘 차례인 판(${lines[0]?.white.length}수), 이 그림의 시작 판(${lines[1]?.white.length}수), 비숍이 어두운 칸인 시작 판(${lines[2]?.white.length}수)이에요. 수순대로 두면 셋 모두 ${limit}수보다 적게 걸려요.`,
      ],
      fen: kbnkFen(w.start),
    },
    {
      title: "1단계: 흑 킹을 d8까지",
      body: [
        "나이트 체크와 비숍으로 흑 킹을 6~8번째 가로줄에서 a8 쪽으로 몰아요. 비숍을 h7에 두면 흑 킹은 g8로 돌아가지 못해요. 다만 흑 킹이 g8에 있을 때 비숍을 바로 h7로 옮기면 흑 킹이 잡아 버려요. 그래서 먼저 f5로 옮겨 h7을 막고, 흑 킹이 f8로 떠난 뒤 h7로 옮겨요.",
        "흑 킹이 d8까지 오면 내 킹을 e6으로 데려와 d7·e7을 막고, 나이트를 d7로 옮겨 b6·b8을 막아요. 흑 킹은 c7 → b7 → c6으로 6번째 가로줄까지 나오는데, 수순대로 가는 것이에요. 흑 킹이 b7에 오면 비숍을 d3으로 옮겨 a6·b5를 막고, c6까지 오면 비숍을 e2를 거쳐 f3으로 옮겨 b7·c6을 막아요. 그러면 흑 킹은 d8로 물러나요.",
        ...lineParagraphs(w, walk.from, walk.to),
      ],
      fen: kbnkFen(w.start),
      shows: { ...first(w, walk.from), rule: "kbnk-walk" },
    },
    {
      title: "2단계: 바른 구석 둘레에 가두기",
      body: [
        "내 킹을 d6으로 옮기고, 비숍을 h5(체크)를 거쳐 f7로 옮겨 흑 킹이 e8 쪽으로 돌아가지 못하게 막아요. 나이트는 c5를 거쳐 b7로 옮겨 d8을 막아요. 여기서 W 모양이 끝나요. 그다음 내 킹이 c6 → b6으로 따라가고, 비숍으로 e6에서 체크해 흑 킹을 b8로 보내요.",
        ...lineParagraphs(w, box.from, box.to),
      ],
      fen: kbnkFen(boxStart),
      shows: { ...first(w, box.from), rule: "kbnk-box" },
    },
    {
      title: "3단계: 메이트",
      body: [
        "이제 흑 킹은 a8·b8 두 칸만 오가요. 나이트를 c5로, 비숍을 d7로 옮긴 뒤 나이트로 a6에서 체크해 흑 킹을 a8로 보내요. 마지막으로 비숍을 c6으로 옮겨 대각선으로 체크하면 메이트예요.",
        ...lineParagraphs(w, mate.from, mate.to),
      ],
      fen: kbnkFen(mateStart),
      shows: { ...first(w, mate.from), rule: "kbnk-mate" },
    },
    {
      title: "흑이 다른 칸으로 가면",
      body: [
        "위 수순은 흑이 메이트까지 가장 오래 버티는 수를 고른 것이에요. 연습의 흑도 그렇게 둬서, 수순대로 두면 연습은 늘 이 수순 그대로 끝나요.",
        "흑 킹이 수순과 다른 칸으로 가면 메이트까지 남은 수가 같거나 줄어요. 그런 판은 수순에 없으니, 연습에서는 「수 보기」를 눌러 보이는 수를 둬요.",
      ],
    },
    {
      title: "비숍이 어두운 칸이면",
      body: [
        "비숍이 어두운 칸에 있으면 바른 구석은 a1·h8, 잘못된 구석은 a8·h1이에요. 흑 킹이 a8에 있으면 수순의 칸을 좌우로 뒤집어 둬요. 칸 이름의 글자(세로줄)를 a↔h, b↔g, c↔f, d↔e로 바꾸면 돼요.",
        `그림이 뒤집은 시작 판이에요. 첫 수 나이트 f7은 ${subj(`나이트 ${first(mirror, 1).to}`)} 되고, 흑 킹은 바른 구석 h8까지 가요.`,
        "잘못된 구석은 비숍 색마다 둘이라 모두 넷이에요. 수순의 칸을 이렇게 바꿔 둬요. 밝은 칸 비숍에 흑 킹 h8이면 그대로, 밝은 칸 비숍에 흑 킹 a1이면 글자(a↔h…)와 숫자(1↔8, 2↔7, 3↔6, 4↔5)를 모두, 어두운 칸 비숍에 흑 킹 a8이면 글자만, 어두운 칸 비숍에 흑 킹 h1이면 숫자만 바꿔요.",
      ],
      fen: kbnkFen(mirror.start),
      shows: { ...first(mirror, 1), rule: "kbnk-walk" },
    },
    {
      title: "바른 구석 옆에서 메이트",
      body: [
        "흑 킹을 바른 구석 둘레로 몰았으면, 구석 바로 옆 칸 a7에서도 메이트할 수 있어요. 나이트(c6)가 a7을 체크하고, 비숍(b7)이 a8·a6을, 내 킹(c7)이 b8·b6을 막으면서 비숍을 지켜요.",
      ],
      fen: "8/kBK5/2N5/8/8/8/8/8 b - - 0 1",
    },
  ];
}

/** 연습 판(FEN): 수순의 시작 판 */
export const kbnkDrillFen = (line: KbnkLine) => kbnkFen(line.start);
