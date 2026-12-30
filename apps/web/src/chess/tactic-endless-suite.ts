/*
 * 전술 문제의 끝없는 체크(2026-12-30 HQ 정함). 깊은 읽기(`tactic-deep-suite.ts`)는 되풀이를 비김으로 세지만, 되풀이까지 가는 길이
 * 읽는 깊이보다 길면 기물 차이만 본다. 그래서 백이 기물을 얻고 앞선 값이 나와도 흑이 체크만 이어 비기는 판이 있었다. 여기서는
 * 흑은 체크만, 백은 둘 수 있는 수를 모두 넣어 판을 펼쳐 백이 벗어나는지 따로 본다. 까닭은 docs/26 6절 「기물을 얻고도 지는 판
 * 바꾸기」. 판을 수만 개 펼쳐 단위 시험은 기록(`tactics-endless-checked.json`, bench `tactics-endless.strength.ts`)만 본다.
 */
import { material } from "@game/chess-ai";
import {
  applyMove,
  inCheck,
  legalMoves,
  moveToSan,
  type Position,
  parseFen,
  positionKey,
} from "@game/chess-engine";

/** 한 자리에서 펼치는 판 수의 상한 */
export const ENDLESS_BOARDS = 60_000;

/** 백이 이만큼(폰 둘) 이상 얻는 수를 기물을 얻는 수로 본다 */
export const ENDLESS_GAIN = 200;

/** 백이 체크에서 벗어나는지. `unknown`은 상한까지 펼쳐도 알 수 없는 것 */
export type Endless = "free" | "held" | "unknown";

/**
 * 흑이 둘 차례인 판에서, 흑이 체크만 이어 갈 때 백이 벗어날 수 있는가. 다 펼치지 못한 판을 벗어난 것으로 쳐도 못 벗어나면
 * `held`, 못 벗어난 것으로 쳐도 벗어나면 `free`라, 상한에 닿아도 둘은 늘 옳다. 흑이 체크하며 메이트하는 것도, 흑이 스테일메이트가
 * 되어 비기는 것도 벗어나지 못한 것이다
 */
export function endlessChecks(root: Position, boards: number): Endless {
  interface Node {
    black: boolean;
    kids: number[];
    open: boolean;
    /** 흑이 체크가 아닌데 둘 수가 없다(스테일메이트) */
    stale: boolean;
  }
  const nodes: Node[] = [];
  const waiting: (Position | undefined)[] = [];
  const ids = new Map<string, number>();
  const add = (pos: Position, black: boolean) => {
    const key = positionKey(pos);
    const was = ids.get(key);
    if (was !== undefined) return was;
    ids.set(key, nodes.length);
    nodes.push({ black, kids: [], open: true, stale: false });
    waiting.push(pos);
    return nodes.length - 1;
  };
  add(root, true);
  let at = 0;
  for (; at < nodes.length && nodes.length < boards; at++) {
    const node = nodes[at] as Node;
    const pos = waiting[at] as Position;
    waiting[at] = undefined;
    node.open = false;
    const moves = legalMoves(pos);
    node.stale = node.black && moves.length === 0 && !inCheck(pos.board, "b");
    for (const m of moves) {
      const next = applyMove(pos, m);
      if (node.black && !inCheck(next.board, "w")) continue;
      node.kids.push(add(next, !node.black));
    }
  }
  // 백이 벗어나는 판을 끝에서부터 지운다: 흑은 이어 갈 체크가 하나도 없을 때(스테일메이트는 뺀다), 백은 벗어나는 수가 하나라도
  // 있을 때
  const parents: number[][] = nodes.map(() => []);
  nodes.forEach((n, i) => {
    for (const k of n.kids) parents[k]?.push(i);
  });
  const rootHeld = (openIsFree: boolean) => {
    const held = nodes.map((n) =>
      n.open ? !openIsFree : !(n.black && n.kids.length === 0) || n.stale,
    );
    const left = nodes.map((n) => n.kids.length);
    const freed = held.flatMap((h, i) => (h ? [] : [i]));
    for (let i = freed.pop(); i !== undefined; i = freed.pop())
      for (const p of parents[i] ?? []) {
        if (!held[p]) continue;
        left[p] = (left[p] ?? 0) - 1;
        if (nodes[p]?.black && left[p] !== 0) continue;
        held[p] = false;
        freed.push(p);
      }
    return held[0] === true;
  };
  if (rootHeld(true)) return "held";
  return rootHeld(false) ? "unknown" : "free";
}

/**
 * 한 문제의 결과. 자리는 정답 뒤부터의 수순으로 적는다. 정답 바로 뒤는 빈 글이고, 수 하나면 흑의 받기다. 받기는 백이 바로 메이트하면
 * 벗어난 것이고, 아니면 바로 기물을 얻는 수들로만 본다. 그래서 받기의 `held`는 그 수들이 모두 못 벗어난다는 뜻이지, 기물을 바로
 * 얻지 않는 수까지 비긴다는 뜻이 아니다. 나머지 자리의 `held`는 그 판에서 흑이 체크를 끝없이 잇거나 메이트하거나 스테일메이트가 된다
 */
export interface EndlessRead {
  /** 백이 못 벗어나는 자리 */
  held: string[];
  /** 상한까지 펼쳐도 알 수 없는 자리 */
  unknown: string[];
  /** 백이 바로 폰 둘 이상 얻는 수가 없어 보지 못한 받기 */
  quiet: string[];
}

/** 결과를 bench 출력으로. 벗어난 자리는 적지 않는다 */
export const endlessText = (r: EndlessRead) =>
  (
    [
      ["못 벗어남", r.held.map(placeText)],
      ["모름", r.unknown.map(placeText)],
      ["못 본 받기", r.quiet],
    ] as const
  )
    .filter(([, at]) => at.length > 0)
    .map(([name, at]) => `${name} [${at.join(", ")}]`)
    .join(" ");

const placeText = (at: string) => {
  if (at === "") return "정답 뒤";
  return at.includes(" ") ? at : `${at} 뒤 바로 얻는 수`;
};

/** 정답 뒤, 해설이 보이는 백의 수 뒤(`shown`, 정답 다음부터의 수순), 그리고 흑의 받기마다 백이 기물을 얻은 판을 모두 본다 */
export function endlessRead(
  p: { fen: string; solution: string },
  shown: readonly (readonly string[])[],
  boards: number,
): EndlessRead {
  const out: EndlessRead = { held: [], unknown: [], quiet: [] };
  const note = (where: string, is: Endless) => {
    if (is !== "free") out[is].push(where);
  };
  const play = (from: Position, san: string) => {
    const move = legalMoves(from).find((m) => moveToSan(from, m) === san);
    if (!move) throw new Error(`없는 수: ${positionKey(from)} ${san}`);
    return applyMove(from, move);
  };
  const start = parseFen(p.fen);
  const before = material(start.board, "w");
  const after = play(start, p.solution);
  note("", endlessChecks(after, boards));
  for (const line of shown)
    note(line.join(" "), endlessChecks(line.reduce(play, after), boards));
  for (const reply of legalMoves(after)) {
    const pos = applyMove(after, reply);
    const moves = legalMoves(pos).map((m) => {
      const next = applyMove(pos, m);
      const now = material(next.board, "w");
      const replies = legalMoves(next).map((b) =>
        material(applyMove(next, b).board, "w"),
      );
      const mate = replies.length === 0 && inCheck(next.board, "b");
      return { next, now, safe: Math.min(now, ...replies), mate };
    });
    if (moves.some((m) => m.mate)) continue;
    // 흑이 무엇을 잡아도 얻은 채인 수를 보고, 그런 수가 없으면 두자마자 얻는 수를 본다
    const safe = moves.filter((m) => m.safe - before >= ENDLESS_GAIN);
    const wins = (
      safe.length > 0
        ? safe
        : moves.filter((m) => m.now - before >= ENDLESS_GAIN)
    ).sort((a, b) => b.safe - a.safe);
    const san = moveToSan(after, reply);
    if (wins.length === 0) {
      out.quiet.push(san);
      continue;
    }
    let is: Endless = "held";
    for (const w of wins) {
      const now = endlessChecks(w.next, boards);
      if (now !== "held") is = now;
      if (now === "free") break;
    }
    note(san, is);
  }
  return out;
}
