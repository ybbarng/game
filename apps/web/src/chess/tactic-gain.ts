// 전술 문제의 이득이 어디서 나오는지, 해설에 쓴 사실이 판과 맞는지 엔진으로 본다(시험 tactics-suite.ts가 쓴다. 화면은 쓰지 않는다).
// 지키는 기물 없애기·과부하는 이득이 잡은 기물이 아니라 판정이 짚은 대상(지킴이 무너진 기물)에서 나와야 한다(`gainProblems`).
// 엑스레이는 잡은 기물이 곧 노린 기물이라 같은 `gainProblems`로 보고, 흑이 되잡으면 줄 너머 그 백 기물의 되잡기만 전술이 말하는 수로
// 센다. 끌어들이기는 끌려온 기물을 노리는 다음 수를 전술이 말하는 수로 세고, 이득이 그 수의 대상에서 나는지 `lureGainProblems`가 본다.
import {
  evaluate,
  material,
  negamax,
  newContext,
  see,
  VALUE,
} from "@game/chess-ai";
import {
  applyMove,
  attacked,
  type Board,
  inCheck,
  type Kind,
  legalMoves,
  type Move,
  moveToSan,
  type Position,
  type Side,
  sanToMove,
  squareName,
} from "@game/chess-engine";
import { ro } from "@/lib/josa";

import {
  followValue,
  MATERIAL_MATE,
  materialGain,
  materialValue,
  replyValue,
} from "./material-line";
import {
  asTurn,
  attacksFrom,
  bestCaptureSee,
  between,
  explainTactic,
  guardFirst,
  guardFirstLoses,
  guardFirstMisses,
  guardSwap,
  intermezzoWhy,
  type LineMore,
  lureFollows,
  lureTargets,
  lureWin,
  type MainLine,
  type Tactic,
  tacticsOf,
  tradeOf,
  trappedEscapes,
} from "./tactics";

/** 백이 이 수를 둔 뒤 세 수(흑·백·흑) 앞과 잡기 끝까지 읽은 백 쪽 값(폰 100, 기물 값 + 자리 값) */
export const scoreAfter = (pos: Position, move: Move) =>
  -negamax(applyMove(pos, move), 3, -Infinity, Infinity, newContext());

/**
 * 이 수의 값이 limit 이하인지만 판정한다(같은 깊이, 좁은 창). negamax는 fail-soft 알파베타라
 * 상대 쪽 값이 -limit 이상으로 나오면 참값도 그 이상, 곧 이 수는 limit 이하다.
 * 정확한 값을 다 읽지 않아 빠르다.
 */
export const atMost = (pos: Position, move: Move, limit: number) =>
  negamax(applyMove(pos, move), 3, -limit - 1, -limit, newContext()) >= -limit;

/**
 * 정답 뒤 흑이 잡아 이득을 보는(흑의 잡기 손익이 0보다 큰) 백 기물(킹 말고) 칸들. 이런 기물이 있으면 흑이 갇힌 기물을 두고 그
 * 기물을 잡는 수순이 생겨, 해설이 말하는 「갇힌 기물을 잡는다」와 다른 수순이 주된 수순이 되기 쉽다(2026-12-12 HQ 리뷰, b7 Bxb7
 * Rxe6). 전술 더하기 둘째 묶음은 이런 판을 쓰지 않는다
 */
export function exposedAfter(pos: Position, move: Move): string[] {
  const after = applyMove(pos, move);
  return after.board.flatMap((c, at) =>
    c[0] === "w" && c[1] !== "K" && bestCaptureSee(after, at) > 0
      ? [squareName(at)]
      : [],
  );
}

/**
 * 전술이 말하는 이득이 일어나는 흑 기물 칸들(정답 뒤 판 기준): 그 전술이 노린다고 말하는 기물이다.
 * - 포크·발견 공격: 함께 노린 기물들(발견 공격은 길이 열려 노린 기물과 비킨 기물이 노리는 기물 모두)
 * - 핀·스큐어: 줄 앞 기물과 줄 뒤 기물
 * - 지키는 기물 없애기·사이에 끼우기·중간 수: 지킴을 잃은 기물, 남겨 둔 기물
 * - 과부하: 혼자 지키던 다른 기물(되잡은 뒤 지킴이 무너진 기물)
 * - 갇힌 기물: 갇힌 기물
 */
function toldSquares(pos: Position, move: Move, tactic: Tactic): number[] {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  if (!shape) return [];
  const after = applyMove(pos, move).board;
  switch (tactic) {
    case "overload":
      return shape.targets.slice(1);
    case "pin":
    case "skewer":
      return [...shape.targets, shape.back as number];
    case "interference":
      // 지키던 기물이 끼워 넣은 기물을 잡으러 오면 그 기물이 대신 잡힌다
      return [...shape.targets, shape.guard as number];
    case "discovered":
      return [
        ...shape.targets,
        ...attacksFrom(after, move.to).filter((t) => {
          const c = after[t] ?? "";
          return c[0] === "b" && c[1] !== "K" && c[1] !== "P";
        }),
      ];
    default:
      return shape.targets;
  }
}

/**
 * 주된 수순(흑의 받기 `reply`, 백의 수 `follow`)에서 전술이 말하는 이득이 일어나는가.
 * - 길 비우기: 백의 수가 비운 칸을 쓰는 그 기물(`helper`)의 수다
 * - 끌어들이기: 흑이 내준 칸에서 잡았고, 백의 수가 그 칸에 끌려온 흑 기물을 포크·핀·스큐어·발견 공격으로 노린다(`lureFollows`,
 *   판정과 같은 수). 끌어들이기의 이득은 끌려온 기물을 노리는 그 다음 전술에서 나온다(그 칸을 바로 되잡는 수는 서로 잡고 되잡기일
 *   뿐이고, 킹을 끌어들였으면 둘 수도 없다). 이득이 그 수의 대상에서 나는지는 `lureGainProblems`가 본다
 * - 엑스레이: 흑이 정답 칸을 되잡았고, 흑 기물 너머 같은 줄의 그 백 기물(`by`)이 다시 잡는다(해설이 말하는 수)
 * - 그 밖: 백의 수가 전술이 노린다고 말한 흑 기물(`toldSquares`, 흑이 그 기물을 옮겼으면 옮긴 칸)을 잡는다. 핀·스큐어는 흑이
 *   줄 사이에 끼워 막은 기물도 노린 기물로 친다(막으러 온 기물이 대신 잡힌다)
 */
export function lineTells(
  pos: Position,
  move: Move,
  tactic: Tactic,
): (reply: Move, follow: Move) => boolean {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  const told = toldSquares(pos, move, tactic);
  const after = applyMove(pos, move);
  const line =
    (tactic === "pin" || tactic === "skewer") && shape
      ? between(shape.by, shape.targets[0] as number)
      : [];
  const lured = new Map<string, Move[]>();
  return (reply, f) => {
    if (tactic === "clearance")
      return (
        f.from === shape?.helper &&
        (f.to === move.from || between(f.from, f.to).includes(move.from))
      );
    if (tactic === "xray")
      return (
        !!shape &&
        reply.to === move.to &&
        f.from === shape.by &&
        f.to === move.to
      );
    if (tactic === "decoy") {
      if (!shape || reply.to !== move.to) return false;
      // 받기마다 한 번만 센다(백의 수마다 부른다)
      const key = `${reply.from}-${reply.to}-${reply.promotion ?? ""}`;
      let follows = lured.get(key);
      if (!follows) {
        follows = lureFollows(applyMove(after, reply), move.to);
        lured.set(key, follows);
      }
      return follows.some(
        (x) =>
          x.from === f.from && x.to === f.to && x.promotion === f.promotion,
      );
    }
    const next = applyMove(after, reply);
    const moved = told.map((t) => (reply.from === t ? reply.to : t));
    if (line.includes(reply.to)) moved.push(reply.to);
    return moved.includes(f.to) && next.board[f.to]?.[0] === "b";
  };
}

/** 주된 수순에서 일어나야 하는 이득(어긋남 글) */
const TOLD: Partial<Record<Tactic, string>> = {
  trapped: "갇힌 기물을 잡는 수",
  clearance: "비운 칸을 쓰는 그 기물의 수",
  decoy: "끌려온 기물을 노리는 수",
  xray: "줄 너머 그 백 기물이 다시 잡는 수",
};

/**
 * 전술이 말하는 이득이 흑의 모든 받기에서 일어나는지 보고, 해설이 말할 주된 수순을 고른다(2026-12-13 HQ 리뷰로 넓힘).
 * - 기준(`missing`이 비어야 함): 흑의 받기마다, 전술이 말하는 백 수(`lineTells`) 가운데 하나가 기물 값만 센 탐색으로 처음 판보다
 *   폰 둘 이상에 닿는다(`followValue`). 백이 그 수를 바로 두는 것이 가장 좋은 수일 필요는 없다(다른 체크로 더 얻어도 된다).
 *   지키는 기물 없애기·과부하는 흑이 정답 칸을 되잡지 않으면 백이 잡은 기물을 그대로 가져 이득이 이미 났으므로 그 받기는 보지 않는다.
 *   엑스레이도 같되, 그 받기 직후 기물 셈이 처음 판보다 폰 둘 이상일 때만이다(잡은 기물이 곧 노린 기물).
 *   흑이 체크로 받아 전술이 말하는 백 수를 둘 수 없으면 백의 가장 좋은 수로, 흑이 방금 옮긴 기물을 내주면 그 기물을 잡는 수로
 *   폰 둘에 닿으면 되고, 백이 메이트할 수 있는 받기도 된다
 * - 주된 수순: 흑은 백 값(`replyValue`)이 가장 작은 받기를 고른다. 값이 같은 받기가 여럿이면 ① 전술이 말하는 백 수가 그 뒤 가장 좋은
 *   수와 같은 값인 받기 ② 정답 칸을 되잡는 받기 ③ 백 기물을 잡지 않는 받기 ④ 둘 수 있는 수 차례로 정한다. 백 수는 전술이 말하는 수
 *   가운데 값이 가장 큰 수(없으면 백의 가장 좋은 수 가운데 흑에게 노려진 기물을 피하는 수, 그것도 없으면 가장 좋은 수)다. 흑의 모든
 *   받기가 같은 값이면 셋째 칸에 "every"를 적어 해설이 「흑이 어떻게 받아도 백이 얻는 것은 같아요」라고 말한다. 모두는 아니어도 가장
 *   좋은 받기가 여럿이면 "some"을 적어 「흑의 가장 좋은 받기는 여럿이에요」라고 말한다(하나를 대표로 든다는 것이 보이게)
 * - `picked`: 위 차례로 고른 수순을 깊게 읽으니 손해여서(`shownProblems`) 자료가 대신 정한 수순. 받기는 값이 가장 작은 받기나 정답
 *   칸을 되잡는 받기, 백 수는 전술이 말하면서 폰 둘에 닿는 수나 그 받기 뒤 값이 가장 큰 수여야 하고, 아니면 쓰지 않는다
 */
export function tacticLine(
  pos: Position,
  move: Move,
  tactic: Tactic,
  picked?: MainLine,
): { line: MainLine | null; missing: string[]; offTell?: boolean } {
  const start = material(pos.board, "w");
  const tells = lineTells(pos, move, tactic);
  const after = applyMove(pos, move);
  // 정답이 흑 기물을 잡는 전술에서 흑이 정답 칸을 되잡지 않으면 백은 잡은 기물을 그대로 가져 이득이 이미 났다. 엑스레이는 잡은
  // 기물이 곧 노린 기물이라, 그 받기 직후 기물 셈이 처음 판보다 폰 둘 이상일 때만 센다(흑이 받기로 다른 백 기물을 잡아 되찾으면
  // 이득이 잡은 기물에서 나지 않는다). 이 받기 뒤에는 이미 잡은 노린 기물을 다시 잡는 수가 없어 따로 센다
  const exempt = (r: Move) =>
    r.to !== move.to &&
    (tactic === "undermining" ||
      tactic === "overload" ||
      (tactic === "xray" &&
        material(applyMove(after, r).board, "w") >= start + 200));
  const missing: string[] = [];
  const best = (xs: readonly { f: Move; v: number }[]) =>
    xs.reduce<{ f: Move; v: number } | null>(
      (b, x) => (!b || x.v > b.v ? x : b),
      null,
    );
  const rows = legalMoves(after).map((reply) => {
    const next = applyMove(after, reply);
    // 백의 수마다 값(전술이 말하는 수인지와 함께). 가장 큰 값이 그 받기의 값(`replyValue`)과 같다
    const others = legalMoves(next).map((f) => ({
      f,
      v: followValue(next, f),
    }));
    const told = others.filter((x) => tells(reply, x.f));
    const bestTold = best(told);
    // 전술이 말하는 백 수로 닿지 못해도 되는 받기 셋: 흑이 체크로 받아 그 수를 아예 둘 수 없음(백은 체크부터 풀어야 한다, 백의 가장
    // 좋은 수로 닿으면 됨), 흑이 방금 옮긴 기물을 내줌(그 기물을 잡아 닿으면 됨, `gainProblems`와 같은 셈), 백이 메이트할 수 있음
    const checkedAway = told.length === 0 && inCheck(next.board, "w");
    const reached =
      (!!bestTold && bestTold.v >= start + 200) ||
      (checkedAway && others.some((x) => x.v >= start + 200)) ||
      others.some((x) => x.f.to === reply.to && x.v >= start + 200) ||
      others.some((x) => x.v >= MATERIAL_MATE / 2);
    if (!exempt(reply) && !reached) missing.push(moveToSan(after, reply));
    const top = best(others);
    return {
      reply,
      next,
      value: top ? top.v : replyValue(after, reply),
      bestTold,
      top,
      others,
    };
  });
  if (rows.length === 0) return { line: null, missing };
  const min = Math.min(...rows.map((r) => r.value));
  // 동점 고르기: 전술이 말하는 수가 가장 좋은 수인 받기 → 정답 칸을 되잡는 받기(잡는 전술이면 그것이 자연스러운 수순) → 잡지 않는
  // 받기 → 그 밖에 잡는 받기
  const key = (r: (typeof rows)[number]) =>
    (r.bestTold && r.bestTold.v >= r.value ? 0 : 4) +
    (r.reply.to === move.to ? 0 : after.board[r.reply.to]?.[0] === "w" ? 2 : 1);
  const pickedRow = picked
    ? rows.find(
        (r) =>
          moveToSan(after, r.reply) === picked[0] &&
          (r.value === min || r.reply.to === move.to),
      )
    : undefined;
  const pickedFollow = pickedRow?.others.find(
    (x) =>
      moveToSan(pickedRow.next, x.f) === picked?.[1] &&
      (x.v === pickedRow.value ||
        (tells(pickedRow.reply, x.f) && x.v >= start + 200)),
  );
  const chosen =
    (pickedFollow && pickedRow) ??
    rows
      .filter((r) => r.value === min)
      .reduce((b, r) => (key(r) < key(b) ? r : b));
  // 전술이 말하는 수가 없으면(되잡지 않는 받기 등) 백의 가장 좋은 수 가운데 흑에게 노려진 기물을 피하는 수를 먼저 고른다.
  // 전술이 말하는 수가 있어도 폰 둘에 닿지 못하면(흑이 방금 옮긴 기물을 내준 받기라 기준을 지킨 경우) 그 기물을 잡아 닿는 수를,
  // 그것도 없으면 가장 좋은 수를 고른다. 예전에는 닿지 못하는 그 수를 보여, clearance-4 후보 Bc3+ d2 뒤 해설이 손해 보는 Qxd2+
  // (기물 셈 320, 처음 판 550)를 말했다(2026-12-13 독자 점검)
  const threatened = (f: Move) =>
    attacksFromSide(chosen.next.board, "b").includes(f.from);
  const toldReaches = !!chosen.bestTold && chosen.bestTold.v >= start + 200;
  const takeBack = best(
    chosen.others.filter(
      (x) => x.f.to === chosen.reply.to && x.v >= start + 200,
    ),
  );
  const follow =
    pickedFollow?.f ??
    (chosen.bestTold && (toldReaches || exempt(chosen.reply))
      ? chosen.bestTold.f
      : (takeBack?.f ??
        chosen.others.find((x) => x.v === chosen.top?.v && threatened(x.f))
          ?.f ??
        chosen.top?.f));
  if (!follow) return { line: null, missing };
  // 대표 받기 뒤 백 수가 전술이 말하는 수가 아니면 해설 수순이 전술을 보이지 않는다. 지키는 기물 없애기·과부하·엑스레이의 되잡지 않는
  // 받기(이득이 이미 났다)와 흑이 체크로 받아 그 수를 둘 수 없는 받기만 된다
  const offTell =
    !exempt(chosen.reply) &&
    !(chosen.bestTold === null && inCheck(chosen.next.board, "w")) &&
    !tells(chosen.reply, follow);
  // 값이 가장 작지 않은 되잡기를 자료가 정했으면 「여럿 가운데」라고 하지 않는다
  const tied =
    chosen.value === min ? rows.filter((r) => r.value === min).length : 1;
  const every = tied === rows.length;
  const pair: [string, string] = [
    moveToSan(after, chosen.reply),
    moveToSan(chosen.next, follow),
  ];
  return {
    line:
      every && tied > 1
        ? [...pair, "every"]
        : tied > 1
          ? [...pair, "some"]
          : pair,
    missing,
    offTell,
  };
}

/** 흑의 받기가 더 비싼 흑 기물로 백 기물을 잡고, 주된 수순의 백 수가 그 기물을 되잡는가(흑이 기물을 내주는 받기) */
function givesUp(after: Position, reply: Move, follow: Move): boolean {
  const taken = after.board[reply.to] ?? "";
  const mover = after.board[reply.from] ?? "";
  return (
    taken[0] === "w" &&
    follow.to === reply.to &&
    VALUE[mover[1] as Kind] > VALUE[taken[1] as Kind]
  );
}

/**
 * 흑이 체크하며 잡은 수(`b`, 판 `p` 다음) 뒤 백이 그 기물을 잡고 흑이 되잡아 같은 종류끼리 바꾸는 두 수. 둘 다 탐색 값 `v`를
 * 지키는 수여야 한다. 없으면 null
 */
function queenSwap(p: Position, b: Move, v: number): [Move, Move] | null {
  const n3 = applyMove(p, b);
  const kind = p.board[b.from]?.[1];
  if (!inCheck(n3.board, "w")) return null;
  for (const w of legalMoves(n3)) {
    if (w.to !== b.to || n3.board[w.from]?.[1] !== kind) continue;
    const n4 = applyMove(n3, w);
    if (-materialValue(n4, 0) !== v) continue;
    const k = legalMoves(n4).find(
      (m) => m.to === b.to && materialValue(applyMove(n4, m), 0) === v,
    );
    if (k) return [w, k];
  }
  return null;
}

/**
 * 백 차례 판에서 흑이 막지 못하는 백 폰 승급: 폰 한 칸(승급까지 한 수면 그 수, 두 수면 한 칸 나아간 뒤 흑의 어떤 수에도 승급할 수
 * 있고 새 퀸을 흑이 잡을 수 없음). 폰의 수들(체크 표시 없이)과 얻는 값(퀸 − 폰). 없으면 null
 */
function runaway(p: Position): { sans: string[]; gain: number } | null {
  const gain = VALUE.Q - VALUE.P;
  const plain = (s: string) => s.replace(/[+#]$/, "");
  const promotes = (q: Position, from: number) =>
    legalMoves(q).find(
      (m) =>
        m.from === from &&
        m.promotion === "Q" &&
        q.board[m.to] === "" &&
        !attacked(applyMove(q, m).board, m.to, "b"),
    );
  for (const m of legalMoves(p)) {
    if (p.board[m.from] !== "wP" || p.board[m.to] !== "") continue;
    if (m.promotion) {
      if (m.promotion === "Q" && promotes(p, m.from))
        return { sans: [plain(moveToSan(p, m))], gain };
      continue;
    }
    const q = applyMove(p, m);
    const replies = legalMoves(q);
    if (replies.length === 0) continue;
    const ok = replies.every((r) => {
      const n = applyMove(q, r);
      return n.board[m.to] === "wP" && !!promotes(n, m.to);
    });
    if (!ok) continue;
    const n = applyMove(q, replies[0] as Move);
    return {
      sans: [
        plain(moveToSan(p, m)),
        plain(moveToSan(n, promotes(n, m.to) as Move)),
      ],
      gain,
    };
  }
  return null;
}

/**
 * 정답 뒤 판 `after`에서 흑의 받기 `r`(탐색 값 `value`) 뒤 백·흑·백의 가장 좋은 수(백은 값이 같은 수 가운데 가장 비싼 기물을 잡는
 * 수). 기보 넷(받기 포함). 이어지지 않으면 null. 흑의 수는 값이 같은 첫 수이고, `retakeAt` 칸을 주면 그 칸에서 되잡는 수를 먼저,
 * 없으면 가장 비싼 백 기물을 잡는 수를 고른다
 */
function principal(
  after: Position,
  r: Move,
  value: number,
  retakeAt?: number,
): string[] | null {
  const n1 = applyMove(after, r);
  const w1 = richestCapture(
    n1,
    legalMoves(n1).filter((f) => followValue(n1, f) === value),
  );
  if (!w1) return null;
  const n2 = applyMove(n1, w1);
  const best = legalMoves(n2).filter(
    (m) => materialValue(applyMove(n2, m), 1) === value,
  );
  const k =
    retakeAt === undefined
      ? best[0]
      : (best.find((m) => m.to === retakeAt) ?? richestCapture(n2, best));
  if (!k) return null;
  const n3 = applyMove(n2, k);
  const w2 = richestCapture(
    n3,
    legalMoves(n3).filter(
      (m) =>
        n3.board[m.to] !== "" && -materialValue(applyMove(n3, m), 0) === value,
    ),
  );
  if (!w2) return null;
  return [
    moveToSan(after, r),
    moveToSan(n1, w1),
    moveToSan(n2, k),
    moveToSan(n3, w2),
  ];
}

/**
 * 사이에 끼우기에서 줄을 지키던 흑 기물이 끼어든 백 기물을 잡은 뒤의 수순(`LineMore.block`). 백이 바로 잡는 데까지의 셈이 탐색
 * 값을 넘지 않고 그다음 흑의 가장 좋은 수가 백 기물을 잡는 수도 아니면 두 수에서 멈춘다(그 뒤 백이 더 얻는 것은 말하지 않는다.
 * interference-5 Bxc4 뒤 Rxg2의 폰은 물음과 상관없다). 그 밖에는 흑·백의 가장 좋은 수 둘을 더해 셈이 탐색 값과 같을 때만 든다.
 * 아니면 null. 셈이 맞아도 흑이 바로 되잡을 수 있는데 멈추면 이득이 커 보인다(interference-2 Nxc4 뒤 Kxc4 Bxf4, 2026-12-30 리뷰)
 */
function blockTaken(
  pos: Position,
  move: Move,
  after: Position,
): string[] | null {
  const guard = tacticsOf(pos, move).find(
    (s) => s.tactic === "interference",
  )?.guard;
  const take = legalMoves(after).find(
    (m) => m.from === guard && m.to === move.to,
  );
  if (!take) return null;
  const value = replyValue(after, take);
  const start = material(pos.board, "w");
  const next = applyMove(after, take);
  const back = richestCapture(
    next,
    legalMoves(next).filter((f) => followValue(next, f) === value),
  );
  if (!back || next.board[back.to] === "") return null;
  const said = (seq: readonly string[]) => {
    const t = tradeOf(pos, move, seq);
    return t ? worth(t.got) - worth(t.gave) : Number.POSITIVE_INFINITY;
  };
  const two = [moveToSan(after, take), moveToSan(next, back)];
  const taken = applyMove(next, back);
  const retaken = legalMoves(taken).some(
    (m) =>
      taken.board[m.to] !== "" &&
      materialValue(applyMove(taken, m), 1) === value,
  );
  if (!retaken && said(two) <= value - start) return two;
  const four = principal(after, take, value, move.to);
  return four && said(four) === value - start ? four : null;
}

/** 값이 같은 수 가운데 잡는 기물이 가장 비싼 수(잡는 수가 없으면 첫 수) */
function richestCapture(pos: Position, moves: readonly Move[]): Move | null {
  const worth = (m: Move) => {
    const c = pos.board[m.to] ?? "";
    return c === "" ? -1 : VALUE[c[1] as Kind];
  };
  return moves.reduce<Move | null>(
    (b, m) => (!b || worth(m) > worth(b) ? m : b),
    null,
  );
}

/**
 * 해설이 주된 수순 뒤에 더 말할 자료(`LineMore`)를 기물 값만 센 탐색으로 센다.
 * - regain: 주된 수순 뒤 흑의 가장 좋은 수(백의 수 값 `followValue`에 닿는 수) 가운데 백 기물을 잡는 수가 있으면, 가장 비싼 백
 *   기물을 잡는 수를 든다(흑이 되찾는 기물, 포크한 기물 잡기 등). 그 뒤 백이 잡는 수까지 이을지는 아래 후보 고르기가 정한다
 * - others: 흑의 가장 좋은 받기가 하나뿐이고 그 받기가 기물을 내줄 때(`givesUp`), 다른 받기마다 백의 가장 좋은 수(가장 비싼 흑
 *   기물을 잡는 수, 메이트할 수 있으면 "#")
 *   끌어들이기는 기물을 내주지 않아도 든다(내준 기물을 흑이 잡지 않으면 어떻게 되는지 배우는 사람이 묻는다)
 * - close: 흑의 가장 좋은 받기가 하나뿐이고 다음 받기와 값(`replyValue`) 차가 100보다 작을 때
 * - block: 사이에 끼우기에서 줄을 지키던 흑 기물이 끼어든 백 기물을 잡을 수 있고, 위 수순들이 그 받기를 말하지 않을 때(`blockTaken`)
 *
 * `picked`는 위 차례로 고른 백 수를 깊게 읽으니 손해여서(`shownProblems`) 자료가 대신 정한 것이다. 셋만 받아들인다: 다른 받기의
 * 백 수를 기물 셈으로 값이 같은 다른 잡는 수로 바꾸기, 되찾는 수순을 흑이 되찾는 수에서 멈추기, 끼어든 기물을 잡는 받기(`block`)를
 * 말하지 않기(그래도 되는 문제는 `tactic-line-block.test.ts`에 이름을 적는다)
 */
export function lineMore(
  pos: Position,
  move: Move,
  line: MainLine,
  tactic: Tactic,
  picked?: LineMore,
): LineMore {
  const after = applyMove(pos, move);
  const reply = sanToMove(after, line[0]);
  if (!reply) return {};
  const next = applyMove(after, reply);
  const follow = sanToMove(next, line[1]);
  if (!follow) return {};
  const more: {
    regain?: string[];
    promote?: string[];
    others?: [string, string][];
    close?: true;
    retake?: string[];
    block?: string[];
    guard?: [string, string];
  } = {};
  const n2 = applyMove(next, follow);
  const v = followValue(next, follow);
  if (v < MATERIAL_MATE / 2) {
    const blacks = legalMoves(n2).filter(
      (b) => materialValue(applyMove(n2, b), 1) === v,
    );
    const b = richestCapture(n2, blacks);
    if (b && n2.board[b.to] !== "") {
      // 후보 수순: 흑의 잡기만, 그 뒤 백의 잡기까지, 백의 체크에 흑의 수가 하나뿐이면 그 뒤 백의 잡기까지(clearance-2 Rxe4 Bg1+
      // Qf2 Bxf2+), 그 잡기 뒤에도 흑의 수가 하나뿐이면 백이 한 번 더 잡는 수까지(Kd2 Qxe4). 해설이 말하는 주고받은 기물 값이
      // 탐색 값과 같은 후보 가운데 가장 짧은 것을 든다. 넘으면 그 뒤 흑이 되찾는 것을 빠뜨려 이득을 부풀리고(interference-7
      // Qxg4+ Qxg4+ 뒤 Kxg4), 모자라면 해설이 말하는 셈과 「흑이 어떻게 받아도 얻는 것은 같아요」 같은 말이 어긋난다(skewer-6
      // Kxg8 뒤 백 폰 승급, 2026-12-14 처음 보는 독자 점검). 같은 후보가 없으면 되찾는 수를 말하지 않는다
      const n3 = applyMove(n2, b);
      const bestOf = (p: Position, moves: readonly Move[]) =>
        moves.filter((m) => -materialValue(applyMove(p, m), 0) === v);
      const takes = (p: Position) =>
        richestCapture(
          p,
          bestOf(
            p,
            legalMoves(p).filter((m) => p.board[m.to] !== ""),
          ),
        );
      const candidates: Move[][] = [[b]];
      const w = takes(n3);
      if (w) candidates.push([b, w]);
      for (const c of bestOf(n3, legalMoves(n3))) {
        const n4 = applyMove(n3, c);
        const forced = legalMoves(n4);
        if (!inCheck(n4.board, "b") || forced.length !== 1) continue;
        const n5 = applyMove(n4, forced[0] as Move);
        const x = takes(n5);
        if (!x) continue;
        const seq = [b, c, forced[0] as Move, x];
        candidates.push(seq);
        const n6 = applyMove(n5, x);
        const again = legalMoves(n6);
        if (again.length !== 1) continue;
        const n7 = applyMove(n6, again[0] as Move);
        const y = takes(n7);
        if (y) candidates.push([...seq, again[0] as Move, y]);
      }
      const start = material(pos.board, "w");
      const sans = (ms: readonly Move[]) => {
        let cur = n2;
        return ms.map((m) => {
          const s = moveToSan(cur, m);
          cur = applyMove(cur, m);
          return s;
        });
      };
      const said = (ms: readonly Move[]) => {
        const t = tradeOf(pos, move, [line[0], line[1], ...sans(ms)]);
        return t && t.got.length > 0 ? worth(t.got) - worth(t.gave) : null;
      };
      const pick = candidates.find((ms) => said(ms) === v - start);
      // 흑이 체크하며 잡았으면 백이 그 기물을 잡고 흑이 되잡아 같은 종류끼리 바꾸는 데까지 잇는다(값은 그대로). 흑의 체크에서
      // 멈추면 백이 체크를 어떻게 푸는지 안 보였다(interference-7 Qxg4+ 뒤 Qxg4+ Kxg4, 2026-12-14 독자 점검)
      const swap =
        pick?.length === 1 ? queenSwap(n2, pick[0] as Move, v) : null;
      if (swap && said([...(pick as Move[]), ...swap]) === v - start)
        more.regain = sans([...(pick as Move[]), ...swap]);
      else if (pick) more.regain = sans(pick);
      else {
        // 되찾은 뒤 흑이 막지 못하는 백 폰 승급까지 세면 탐색 값과 같은가(skewer-6 Kxg8 뒤 c7·c8=Q)
        const promo = runaway(n3);
        const s = said([b]);
        if (promo && s !== null && s + promo.gain === v - start) {
          more.regain = sans([b]);
          more.promote = promo.sans;
        }
      }
    }
  }
  const short = picked?.regain;
  if (
    short &&
    more.regain &&
    short.length % 2 === 1 &&
    short.length < more.regain.length &&
    short.every((s, i) => s === more.regain?.[i])
  )
    more.regain = [...short];
  const replies = legalMoves(after);
  // 가장 좋은 받기가 하나뿐이어도 다음 받기와 기물 셈 차가 폰 하나(100)보다 작으면 기물 점수로는 같을 수 있다(나이트 320·
  // 비숍 330처럼 엔진 값만 다르다). 해설은 「가장 좋게 받아」라고 단정하지 않는다(interference-1 Qxf3 240·Kh2 330,
  // overload-4 Kh6 640·Kg7 650, 2026-12-14 HQ 리뷰)
  const isChosen = (r: Move) => r.from === reply.from && r.to === reply.to;
  if (!line[2] && replies.length > 1) {
    const second = Math.min(
      ...replies.filter((r) => !isChosen(r)).map((r) => replyValue(after, r)),
    );
    if (second - replyValue(after, reply) < 100) more.close = true;
  }
  // 주된 수순 끝에 백이 잡은 기물을 흑이 잡을 수 있지만 그러면 탐색 값이 더 나쁘면(흑이 더 잃으면), 그 잡기와 백의 되잡기
  // (overload-4 Kh6 Bxb7 뒤 Rxb7 Qxb7). 흑이 되찾는 수(`regain`)가 있으면 그것이 말해 주므로 보지 않는다
  if (!more.regain && v < MATERIAL_MATE / 2 && next.board[follow.to] !== "") {
    const takes = legalMoves(n2)
      .filter((m) => m.to === follow.to)
      .map((m) => ({ m, value: materialValue(applyMove(n2, m), 1) }))
      .filter((x) => x.value > v)
      .sort((a, b) => a.value - b.value);
    for (const { m } of takes) {
      const n3 = applyMove(n2, m);
      const back = legalMoves(n3)
        .filter((x) => x.to === follow.to)
        .sort(
          (a, b) =>
            VALUE[n3.board[a.from]?.[1] as Kind] -
            VALUE[n3.board[b.from]?.[1] as Kind],
        )[0];
      if (back) {
        more.guard = [moveToSan(n2, m), moveToSan(n3, back)];
        break;
      }
    }
  }
  // 흑이 정답 칸을 되잡지 않는 받기가 하나뿐인 가장 좋은 받기면, 되잡았을 때의 수순(되잡기, 백·흑·백의 가장 좋은 수)을 든다.
  // 해설이 말하는 주고받은 기물 값이 그 받기의 탐색 값과 같을 때만 든다(overload-4 Rxd5 Qxb7+ Kh6 Qxd5, 2026-12-14 독자 점검)
  if (
    !line[2] &&
    replies.length > 1 &&
    pos.board[move.to] !== "" &&
    reply.to !== move.to
  ) {
    const start = material(pos.board, "w");
    const best = replies
      .filter((r) => r.to === move.to)
      .map((r) => ({ r, value: replyValue(after, r) }))
      .sort((a, b) => a.value - b.value)[0];
    if (best) {
      const seq = principal(after, best.r, best.value);
      const t = seq ? tradeOf(pos, move, seq) : null;
      if (seq && t && worth(t.got) - worth(t.gave) === best.value - start)
        more.retake = seq;
    }
  }
  // 다른 받기마다 흑이 무엇을 잃는지: 가장 좋은 받기가 하나뿐이고 그 받기가 기물을 내주거나 그 뒤 흑이 되찾을 때(왜 그 받기인지
  // 다른 받기와 견주어야 보인다, skewer-1 Kd7은 e8을 되잡고 Kc7은 못 되잡음). 다른 받기마다 백의 가장 좋은 수가 흑 기물을 잡거나
  // 메이트일 때만 든다(잡지 않는 수면 받기마다 잃는 기물을 말할 수 없고, 받기가 수십이면 한 줄로 읽을 수 없다. 2026-12-14
  // 처음 넓혔을 때 overload-2는 32줄이었고 Ra7+ 같은 잡지 않는 수가 섞였다)
  if (
    !line[2] &&
    replies.length > 1 &&
    (tactic === "decoy" || givesUp(after, reply, follow) || more.regain)
  ) {
    const others = replies
      .filter((r) => r.from !== reply.from || r.to !== reply.to)
      .map((r) => {
        const nx = applyMove(after, r);
        const rows = legalMoves(nx).map((f) => ({ f, v: followValue(nx, f) }));
        const top = Math.max(...rows.map((x) => x.v));
        const tops = rows.filter((x) => x.v === top).map((x) => x.f);
        const san = moveToSan(after, r);
        const own = picked?.others?.find(([reply]) => reply === san)?.[1];
        const f =
          tops.find((m) => own !== undefined && moveToSan(nx, m) === own) ??
          (richestCapture(nx, tops) as Move);
        const mate = top >= MATERIAL_MATE / 2;
        return {
          pair: [san, mate ? "#" : moveToSan(nx, f)] as [string, string],
          told: mate || nx.board[f.to]?.[0] === "b",
        };
      });
    if (others.every((x) => x.told)) more.others = others.map((x) => x.pair);
  }
  if (tactic === "interference" && (!picked || picked.block)) {
    const block = blockTaken(pos, move, after);
    const told = [line[0], ...(more.others ?? []).map(([r]) => r)];
    if (block && !told.includes(block[0] as string)) more.block = block;
  }
  return more;
}

/**
 * 자료의 `LineMore`가 탐색으로 센 것(`lineMore`)과 같은지, 해설이 말하는 주고받은 기물(정답부터 주된 수순과 `regain`까지, 기물
 * 값)이 주된 수순의 탐색 값과 같은지. 어긋난 곳을 글로 돌려준다(없으면 빈 목록)
 */
export function moreProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line: MainLine | undefined,
  more: LineMore | undefined,
  picked = false,
): string[] {
  if (!line) return [];
  const want = lineMore(pos, move, line, tactic, picked ? more : undefined);
  const got = more ?? {};
  // 되찾는 수순을 흑의 수에서 멈춘 것은 `lineMore`가 자료(`picked`)를 받아들였을 때만 있다. 그 뒤 백이 더 얻는 것은 말하지 않으니
  // 셈이 탐색 값보다 작을 수 있고, 넘으면 부풀린 것이다
  const full = picked ? lineMore(pos, move, line, tactic).regain : want.regain;
  const cut = (full?.length ?? 0) > (want.regain?.length ?? 0);
  const same = (k: keyof LineMore) =>
    JSON.stringify(got[k] ?? null) === JSON.stringify(want[k] ?? null);
  const out = (
    [
      "regain",
      "promote",
      "others",
      "close",
      "retake",
      "block",
      "guard",
    ] as const
  ).every(same)
    ? []
    : [`자료 more ${JSON.stringify(got)} · 탐색 more ${JSON.stringify(want)}`];
  const after = applyMove(pos, move);
  const reply = sanToMove(after, line[0]) as Move;
  const next = applyMove(after, reply);
  const v = followValue(next, sanToMove(next, line[1]) as Move);
  const start = material(pos.board, "w");
  const trade = tradeOf(pos, move, [line[0], line[1], ...(got.regain ?? [])]);
  const said = trade
    ? worth(trade.got) -
      worth(trade.gave) +
      (got.promote ? VALUE.Q - VALUE.P : 0)
    : null;
  if (got.regain) {
    // 해설이 말하는 주고받은 기물 값이 탐색 값과 같다(되찾기를 빠뜨려 부풀리지도, 더 얻는 것을 빠뜨려 모자라지도 않는다)
    if (cut ? said === null || said > v - start : said !== v - start)
      out.push(`해설이 말하는 주고받은 기물 값 ${said} · 탐색 값 ${v - start}`);
  } else if (trade && trade.gave.length > 0 && v < MATERIAL_MATE / 2) {
    // 되찾는 수가 없어도 주된 수순에서 흑이 백 기물을 잡으면 해설이 「여기까지」 셈을 말한다. 그 셈이 탐색 값을 넘으면 흑이
    // 그 뒤 되찾는 것을 빠뜨려 부풀린 것이다
    if (said === null || said > v - start)
      out.push(`해설이 말하는 여기까지 셈 ${said} · 탐색 값 ${v - start}`);
  }
  // 끌어들이기 해설은 노리는 수 다음에 잡는 기물까지 센다(`lureWin`). 그 셈도 탐색 값을 넘지 않는다
  const win =
    tactic === "decoy" && !got.regain ? lureWin(pos, move, line) : null;
  if (win && said !== null && said + VALUE[win.kind] > v - start)
    out.push(
      `해설이 말하는 잡은 뒤 셈 ${said + VALUE[win.kind]} · 탐색 값 ${v - start}`,
    );
  return tactic === "xray" ? [...out, ...xrayProblems(pos, move)] : out;
}

/**
 * 엑스레이 해설이 말하는 셈이 기물 값만 센 탐색과 맞는지(`gain`은 첫 수의 이득, `reply`는 정답 뒤 흑의 받기의 값).
 * - 지키던 기물부터 잡으면(`guardFirst`) 정답보다 적게 얻고, 말한 셈이 그 수의 값보다 작지 않다(얻는 것을 줄여 말하지 않는다)
 * - 「오히려 손해예요」라고 한 수는 값이 0보다 작고, 「정답은 나이트까지 얻어요」라고 하면 정답이 그 기물 값만큼 더 얻는다
 * - 되잡고 다시 잡는 두 수(`guardSwap`)로 얻는다고 말한 셈이 그 받기의 값을 넘지 않는다(부풀리지 않는다)
 */
export function xrayProblems(
  pos: Position,
  move: Move,
  gain: (pos: Position, move: Move) => number = materialGain,
  reply: (after: Position, reply: Move) => number = replyValue,
): string[] {
  const out: string[] = [];
  const firsts = guardFirst(pos, move);
  const answer = firsts.length > 0 ? gain(pos, move) : 0;
  const loses = guardFirstLoses(firsts);
  firsts.forEach((first, i) => {
    const { take, gave, got } = first;
    const value = gain(pos, take);
    const said = worth(got) - worth(gave);
    if (value >= answer || said < value)
      out.push(
        `먼저 ${moveToSan(pos, take)}: 탐색 값 ${value} · 해설의 셈 ${said} · 정답 ${answer}`,
      );
    if (loses && value >= 0)
      out.push(
        `먼저 ${moveToSan(pos, take)}: 손해라고 하지만 탐색 값 ${value}`,
      );
    const target = VALUE[(pos.board[move.to] as string)[1] as Kind];
    if (
      i === firsts.length - 1 &&
      guardFirstMisses(first, move) &&
      answer - value < target
    )
      out.push(
        `먼저 ${moveToSan(pos, take)}: 정답이 더 얻는 것 ${answer - value} · 정답이 잡는 기물 ${target}`,
      );
  });
  const after = applyMove(pos, move);
  const swap = guardSwap(pos, move);
  if (swap) {
    const sans = [
      moveToSan(after, swap[0]),
      moveToSan(applyMove(after, swap[0]), swap[1]),
    ];
    const trade = tradeOf(pos, move, sans);
    const said = trade ? worth(trade.got) - worth(trade.gave) : 0;
    const value = reply(after, swap[0]) - material(pos.board, "w");
    if (said > value)
      out.push(
        `되잡기 ${sans.join(" ")}: 해설의 셈 ${said} · 탐색 값 ${value}`,
      );
  }
  return out;
}

/** 기물 종류들의 값 합(폰 100) */
const worth = (kinds: readonly Kind[]) =>
  kinds.reduce((s, k) => s + VALUE[k], 0);

/**
 * 문제 자료에 적은 주된 수순(`line`)이 맞는지. 어긋난 곳을 글로 돌려준다(없으면 빈 목록).
 * - 흑의 모든 받기에서 전술이 말하는 백 수가 폰 둘 이상에 닿는다(`tacticLine`의 `missing`)
 * - 자료 수순이 `tacticLine`이 고른 수순과 같다
 * - 해설이 그 수순을 한 줄로 말한다
 */
export function lineProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line: MainLine | undefined,
  found: ReturnType<typeof tacticLine> = tacticLine(pos, move, tactic),
): string[] {
  if (!line) return ["주된 수순이 자료에 없음"];
  const after = applyMove(pos, move);
  const out = found.missing.map((r) =>
    // 엑스레이에서 흑이 정답 칸을 되잡지 않은 받기는 따로 세는 조건(받기 직후 기물 셈)에서 걸린 것이다
    tactic === "xray" && sanToMove(after, r)?.to !== move.to
      ? `${r} 뒤 받기 직후 기물 셈이 처음 판보다 폰 둘에 못 미침`
      : `${r} 뒤 ${ro(TOLD[tactic] ?? "전술이 노린 기물을 잡는 수")} 폰 둘에 닿지 못함`,
  );
  if (!found.line) return [...out, "주된 수순을 찾지 못함"];
  if (found.offTell)
    out.push(
      `주된 수순 ${found.line[0]} 뒤 백 수(${found.line[1]})는 ${TOLD[tactic] ?? "전술이 노린 기물을 잡는 수"} 아님`,
    );
  if (found.line.join(" ") !== line.join(" "))
    out.push(`자료 수순 ${line.join(" ")} · 탐색 수순 ${found.line.join(" ")}`);
  const text = explainTactic(pos, move, tactic, line);
  if (!text.some((t) => t.includes(`(${line[0]})`) && t.includes(line[1])))
    out.push("해설에 주된 수순 줄 없음");
  return out;
}

/**
 * 승급이 가까운 흑 폰(2·3번째 가로줄, 승급까지 한두 수)의 길을 막던 백 기물이 정답이나 주된 수순에서 떠나는지. 어긋난 곳을 글로
 * 돌려준다(없으면 빈 목록). 길은 폰 앞 칸부터 승급 칸까지이고, 백 기물이 그 칸에 서 있거나 그 칸을 노리면 막는다고 본다. 처음 판에서
 * 막혔는데 정답·주된 수순(흑 받기, 백 수) 뒤에는 막히지 않고 폰이 그대로 있으면 거른다(2026-12-13 HQ 리뷰: interference-1 후보는
 * Bxa6로 g2를 노리던 비숍이 떠나 흑 g3 폰이 승급했다). 정답 판 모두(92문제)에 적용한다
 */
export function promotionGuardProblems(
  pos: Position,
  move: Move,
  line: MainLine,
): string[] {
  const after = applyMove(pos, move);
  const reply = sanToMove(after, line[0]);
  const next = reply ? applyMove(after, reply) : after;
  const follow = reply ? sanToMove(next, line[1]) : null;
  const end = follow ? applyMove(next, follow).board : next.board;
  const path = (at: number) => {
    const out: number[] = [];
    for (let s = at + 8; s < 64; s += 8) out.push(s);
    return out;
  };
  const guarded = (board: Board, at: number) => {
    const white = attacksFromSide(board, "w");
    return path(at).some((s) => board[s]?.[0] === "w" || white.includes(s));
  };
  return pos.board.flatMap((c, at) =>
    c === "bP" &&
    (at >> 3 === 5 || at >> 3 === 6) &&
    guarded(pos.board, at) &&
    end[at] === "bP" &&
    !guarded(end, at)
      ? [`흑 ${squareName(at)} 폰 · 승급 길을 막던 백 기물이 떠남`]
      : [],
  );
}

/** 한 편 기물이 노리는 칸들(그 편 기물이 선 칸에서 지금 판의 줄 막힘대로) */
const attacksFromSide = (board: Board, side: Side): number[] =>
  board.flatMap((c, at) => (c[0] === side ? attacksFrom(board, at) : []));

/** 깔끔한 판 기준이 허락하는, 전술과 상관없는 기물 수 상한 */
export const UNRELATED_MAX = 2;

/**
 * 다시 고르는 판이 깔끔한지(2026-12-13 HQ 리뷰). 어긋난 곳을 글로 돌려준다(없으면 빈 목록).
 * - 처음부터 공짜로 잡히는 백 기물(킹·폰 말고)이 없다: 흑이 잡으면 백이 그 칸을 되잡을 합법 수가 없는 기물(흑 쪽은 `hangingAtStart`)
 * - 주된 수순의 흑 첫 받기가 백 기물을 공짜로 잡는 수가 아니다(잡은 칸을 백이 되잡을 합법 수가 없음)
 * - 곁 위협이 없다: 처음 판에 승급 직전 폰(백 폰 7번째 가로줄, 흑 폰 2번째 가로줄)이 없다
 * - 전술과 상관없는 기물(킹 말고)이 `UNRELATED_MAX` 이하다. 상관있는 기물은 정답·주된 수순에서 움직이거나 잡히는 기물, 전술
 *   판정이 짚은 기물(노린 기물·줄 뒤 기물·지키는 기물·길을 쓰는 기물·전술을 거는 기물), 그리고 처음 판이나 정답 뒤 판에서 그 칸들
 *   가운데 하나를 노리는(지키는) 기물이다. 체크가 아닌 끌어들이기는 흑이 내준 기물을 잡지 않으면 백이 메이트하는 그물을 이루는
 *   기물(메이트하는 기물, 흑 킹 이웃 칸을 막는 흑 기물, 그 이웃 빈칸을 노리는 백 기물)도 판정이 짚은 기물로 센다(2026-12-16 HQ
 *   정함, `mateNet`). 이 그물은 끌어들이기 판정만 짚고, 다른 전술의 상관없는 기물 셈은 그대로다
 * - 중간 수는 「왜 체크부터 두는지」가 판에서 읽힌다(`intermezzoWhy`, 해설이 그 까닭을 말한다)
 */
export function cleanProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line: MainLine,
): string[] {
  return [
    ...cleanStartProblems(pos, move, tactic),
    ...cleanLineProblems(pos, move, tactic, line),
  ];
}

/**
 * 깔끔한 판 기준 가운데 주된 수순 없이 셀 수 있는 것(공짜로 잡히는 백 기물, 승급 직전 폰, 중간 수의 까닭). 탐색이 무거운 단계
 * 앞에서 거르려고 따로 둔다
 */
export function cleanStartProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
): string[] {
  const out: string[] = [];
  // 곁 위협: 승급 직전 폰
  pos.board.forEach((c, at) => {
    if ((c === "wP" && at >> 3 === 1) || (c === "bP" && at >> 3 === 6))
      out.push(`처음 판: ${squareName(at)} 폰 · 승급 직전`);
  });
  if (tactic === "intermezzo" && !intermezzoWhy(pos, move))
    out.push("중간 수 · 체크부터 두는 까닭이 판에서 읽히지 않음");
  // 공짜로 잡히는 백 기물
  const asBlack = asTurn(pos, "b");
  for (const m of legalMoves(asBlack)) {
    const cell = pos.board[m.to] ?? "";
    if (cell[0] !== "w" || cell[1] === "K" || cell[1] === "P") continue;
    const text = `처음 판: 백 ${squareName(m.to)} · 공짜로 잡힘`;
    if (
      !out.includes(text) &&
      !legalMoves(applyMove(asBlack, m)).some((r) => r.to === m.to)
    )
      out.push(text);
  }
  return out;
}

/** 깔끔한 판 기준 가운데 주된 수순이 있어야 셀 수 있는 것(첫 받기의 공짜 잡기, 전술과 상관없는 기물 수) */
function cleanLineProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
  line: MainLine,
): string[] {
  const out: string[] = [];
  const after = applyMove(pos, move);
  const reply = sanToMove(after, line[0]);
  const next = reply ? applyMove(after, reply) : null;
  const follow = next ? sanToMove(next, line[1]) : null;
  // 정답 칸에서 방금 옮긴 백 기물을 되잡는 것은 전술의 한 부분이라 보지 않는다
  if (
    reply &&
    next &&
    reply.to !== move.to &&
    after.board[reply.to]?.[0] === "w" &&
    !legalMoves(next).some((r) => r.to === reply.to)
  )
    out.push(`첫 받기 ${line[0]} · 백 기물을 공짜로 잡음`);
  // 전술과 상관없는 기물
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  const keys = new Set<number>([
    move.from,
    move.to,
    ...(reply ? [reply.from, reply.to] : []),
    ...(follow && reply ? [follow.from, follow.to] : []),
    ...(shape?.targets ?? []),
    ...[shape?.back, shape?.guard, shape?.helper, shape?.by].filter(
      (x): x is number => x !== undefined,
    ),
    // 체크가 아닌 끌어들이기의 메이트 그물(2026-12-16 HQ 정함, 끌어들이기 판정만 짚는다)
    ...(shape?.net ?? []),
  ]);
  const touches = (board: Board, at: number) =>
    attacksFrom(board, at).some((t) => keys.has(t));
  const unrelated = pos.board.flatMap((c, at) =>
    c !== "" &&
    c[1] !== "K" &&
    !keys.has(at) &&
    !touches(pos.board, at) &&
    !(after.board[at] === c && touches(after.board, at))
      ? [squareName(at)]
      : [],
  );
  if (unrelated.length > UNRELATED_MAX)
    out.push(`전술과 상관없는 기물 ${unrelated.join("·")}`);
  return out;
}

/**
 * 정답 뒤 흑이 두면 백이 바로 스테일메이트(둘 수가 없는데 체크가 아님)가 되는 받기들(기보). 기물 값만 센 탐색은 스테일메이트를 0으로
 * 세어, 기물이 모자란 백에게는 흑이 그 받기를 피하는 것이 「이득」처럼 보인다(2026-12-13 독자 점검: Qe6+ 뒤 Qxe6이 스테일메이트라
 * 흑이 퀸을 버리고 피함). 이런 판은 전술이 아니라 스테일메이트 덕에 얻는 판이라 쓰지 않는다
 */
export function stalemateReplies(pos: Position, move: Move): string[] {
  const after = applyMove(pos, move);
  return legalMoves(after).flatMap((r) => {
    const next = applyMove(after, r);
    return legalMoves(next).length === 0 && !inCheck(next.board, "w")
      ? [moveToSan(after, r)]
      : [];
  });
}

/** 그 칸을 노리는(지키는) 한 편 기물 칸들. 그 칸에 선 기물 자신은 빼고, 지금 판의 줄 막힘대로 센다 */
function guardsOf(board: Board, at: number, side: Side): number[] {
  return board.flatMap((cell, from) =>
    from !== at && cell[0] === side && attacksFrom(board, from).includes(at)
      ? [from]
      : [],
  );
}

/**
 * 해설(`explainTactic`)이 쓴 사실을 판에서 다시 센다. 어긋난 문장을 글로 돌려준다(없으면 빈 목록).
 * - 과부하 「잡은 흑 A와 B, 두 기물을 흑 G가 혼자서 지키고 있었어요」: 처음 판에서 A·B를 지키는 흑 기물이 G 하나뿐.
 *   「G가 되잡으러 가면 B는 지키는 흑 기물 없이 백에게 노려져요」: G가 되잡은 판에서 B를 지키는 흑 기물이 없고 백이 노림
 * - 지키는 기물 없애기 「T를 지키던 흑 G를 잡아요」: 처음 판에서 G가 T를 지킴.
 *   「이제 T는 지키는 흑 기물이 없는데, 백이 노리고 있어요」: 정답 뒤 판에서 그대로
 * - 사이에 끼우기 「흑 G와 T 사이에 끼어들어, 지키던 줄을 끊어요」: 처음 판에서 G가 T를 지키고 정답 뒤에는 못 지킴.
 *   「이제 T는 지키는 흑 기물이 없는데, 백이 노리고 있어요」: 정답 뒤 판에서 그대로
 * - 중간 수 「지금 잡으면 이득인 흑 X」: 처음 판에서 X를 잡는 합법 수 가운데 잡기 손익(`see`)이 0보다 큰 수가 있음.
 *   「흑이 체크를 어떻게 풀어도 X는 그 자리에 남아 백이 잡을 수 있어요」: 흑의 모든 합법 응수 뒤 그대로
 */
export function explainFacts(
  pos: Position,
  move: Move,
  tactic: Tactic,
): string[] {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  if (!shape) return ["판정 모양 없음"];
  const after = applyMove(pos, move);
  const out: string[] = [];
  const name = (at: number) => squareName(at);
  const alone = (board: Board, at: number, guard: number, where: string) => {
    const guards = guardsOf(board, at, "b");
    if (guards.length !== 1 || guards[0] !== guard)
      out.push(
        `${where}: ${name(at)} 지키는 흑 기물 ${guards.map(name).join("·") || "없음"} · 혼자 지킨다는 해설과 다름`,
      );
  };
  const unguarded = (board: Board, at: number, where: string) => {
    if (
      guardsOf(board, at, "b").length > 0 ||
      guardsOf(board, at, "w").length === 0
    )
      out.push(
        `${where}: ${name(at)} · 지키는 흑 기물 없이 백이 노린다는 해설과 다름`,
      );
  };
  const guard = shape.guard as number;
  const target = shape.targets[0] as number;
  switch (tactic) {
    case "pin": {
      // 뒤에 킹이 있을 때 「앞 기물은 아예 움직일 수 없어」: 그 기물의 합법 수가 없다. 합법 수가 있으면 해설은 「그 줄을 벗어날 수
      // 없어요. 줄을 따라 옮겨도 백이 그 칸에서 잡아요」라서, 옮긴 칸마다 백 기물이 그 칸을 노린다
      const said = explainTactic(pos, move, tactic)[1] ?? "";
      const moves = legalMoves(after).filter((x) => x.from === target);
      if (said.includes("아예 움직일 수 없어") && moves.length > 0)
        out.push(
          `${name(target)} · 움직일 수 없다는 해설과 다름(${moves.map((r) => moveToSan(after, r)).join("·")})`,
        );
      if (said.includes("줄을 따라 옮겨도"))
        for (const r of moves) {
          const board = applyMove(after, r).board;
          if (guardsOf(board, r.to, "w").length === 0)
            out.push(
              `${moveToSan(after, r)} 뒤: ${name(r.to)} · 줄을 따라 옮긴 기물을 백이 잡는다는 해설과 다름`,
            );
        }
      break;
    }
    case "overload": {
      const other = shape.targets[1] as number;
      alone(pos.board, move.to, guard, "처음 판");
      alone(pos.board, other, guard, "처음 판");
      const recapture = legalMoves(after).find(
        (r) => r.from === guard && r.to === move.to,
      );
      if (!recapture) out.push("지키는 기물이 되잡을 수 없음");
      else unguarded(applyMove(after, recapture).board, other, "되잡은 판");
      break;
    }
    case "undermining":
      if (!guardsOf(pos.board, target, "b").includes(guard))
        out.push(`처음 판: ${name(guard)} · ${name(target)} 지키지 않음`);
      unguarded(after.board, target, "정답 뒤 판");
      break;
    case "interference":
      if (!guardsOf(pos.board, target, "b").includes(guard))
        out.push(`처음 판: ${name(guard)} · ${name(target)} 지키지 않음`);
      if (guardsOf(after.board, target, "b").includes(guard))
        out.push(`정답 뒤 판: ${name(guard)} · 줄이 끊기지 않음`);
      unguarded(after.board, target, "정답 뒤 판");
      break;
    case "intermezzo": {
      // 해설이 남겨 둔 기물 모두를 말하므로 하나하나 본다
      for (const t of shape.targets) {
        const cell = pos.board[t];
        if (!legalMoves(pos).some((m) => m.to === t && see(pos.board, m) > 0))
          out.push(`처음 판: ${name(t)} · 잡아서 이득인 수 없음`);
        for (const r of legalMoves(after)) {
          const board = applyMove(after, r).board;
          if (board[t] !== cell || guardsOf(board, t, "w").length === 0)
            out.push(
              `${moveToSan(after, r)} 뒤: ${name(t)} · 남아서 백이 잡는다는 해설과 다름`,
            );
        }
      }
      break;
    }
    case "decoy": {
      // 「흑이 잡을 수 있는 칸으로 내줘요」·「Xx… 뒤에는 …」: 흑이 그 칸을 잡는 합법 수가 있고, 잡기 손익이 백에게 0보다 작고,
      // 해설이 든 흑의 잡는 수마다 다음 수가 있다
      if (see(pos.board, move) >= 0)
        out.push("정답 칸 잡기 손익이 백에게 손해가 아님");
      const recaptures = legalMoves(after).filter((r) => r.to === move.to);
      if (recaptures.length === 0) out.push("흑이 정답 칸을 잡을 수 없음");
      const line = explainTactic(pos, move, tactic)[1] ?? "";
      if (line.includes("노리는 수가 없어")) out.push("다음 수가 없는 해설");
      break;
    }
    case "xray": {
      // 「흑 G가 S를 지키지만, 그 뒤 같은 줄에 백 W가 있어요」·「G가 S에서 잡으면 길이 열려 W가 다시 잡아요」
      const w = shape.by;
      if (!guardsOf(after.board, move.to, "b").includes(guard))
        out.push(`정답 뒤 판: ${name(guard)} · ${name(move.to)} 지키지 않음`);
      const mid = between(w, move.to).filter((s) => after.board[s] !== "");
      if (mid.length !== 1 || mid[0] !== guard)
        out.push(
          `정답 뒤 판: ${name(w)}·${name(move.to)} 사이 · ${name(guard)} 하나가 아님`,
        );
      const r = legalMoves(after).find(
        (x) => x.from === guard && x.to === move.to,
      );
      if (!r) out.push(`${name(guard)} · ${name(move.to)} 잡는 수 없음`);
      else if (!attacksFrom(applyMove(after, r).board, w).includes(move.to))
        out.push(`${name(guard)} 잡은 뒤 ${name(w)} · 다시 잡지 못함`);
      break;
    }
    case "trapped": {
      // 「흑 T를 노려요」·「T가 갈 수 있는 칸 …은 모두 백이 잡아 흑이 손해를 봐요」
      if (!attacksFrom(after.board, move.to).includes(target))
        out.push(`정답 뒤 판: ${name(target)} 노리지 않음`);
      const escapes = trappedEscapes(pos, move, target);
      if (escapes.length === 0) out.push(`${name(target)} · 갈 칸 없음`);
      for (const to of escapes) {
        const r = legalMoves(after).find(
          (x) => x.from === target && x.to === to,
        ) as Move;
        const next = applyMove(after, r);
        const back =
          after.board[to] === "" ? 0 : VALUE[after.board[to]?.[1] as Kind];
        if (bestCaptureSee(asTurn(next, "w"), to) <= back)
          out.push(`${name(to)} 칸 · 흑이 손해 보지 않음`);
      }
      break;
    }
    case "clearance": {
      // 「흑이 어떻게 두어도 백 H가 비운 칸을 써서 기물을 얻어요」(주된 수순 한 줄은 `lineProblems`가 본다)
      const helper = shape.helper as number;
      for (const r of legalMoves(after)) {
        const next = applyMove(after, r);
        const uses = legalMoves(next).filter(
          (f) =>
            f.from === helper &&
            (f.to === move.from || between(f.from, f.to).includes(move.from)),
        );
        if (uses.length === 0)
          out.push(
            `${moveToSan(after, r)} 뒤: ${name(helper)} · 비운 칸을 쓰는 수 없음`,
          );
      }
      break;
    }
    case "battery": {
      // 「백 F와 R이 한 줄로 겹쳐 흑 T를 노려요」·「F가 T를 잡고 되잡혀도 뒤에 선 R이 다시 잡아」
      const front = shape.helper as number;
      const rear = shape.by;
      const line = between(rear, front).filter((s) => after.board[s] !== "");
      if (line.length > 0) out.push("겹친 두 기물 사이에 기물이 있음");
      const take = { from: front, to: target };
      if (see(after.board, take) <= 0)
        out.push(`${name(front)} · ${name(target)} 잡아 이득 아님`);
      const alone = after.board.map((c, i) => (i === rear ? "" : c));
      if (see(alone, take) > 0)
        out.push(`${name(rear)} 없이도 ${name(target)} 잡아 이득`);
      break;
    }
    case "desperado": {
      // 「흑에게 잡힐 백 D로 흑 X를 먼저 잡아요」·「D는 S에서도 잡힐 수 있지만」
      if (bestCaptureSee(asTurn(pos, "b"), move.from) <= 0)
        out.push(`처음 판: ${name(move.from)} · 흑이 잡아 이득 아님`);
      if (!legalMoves(after).some((r) => r.to === move.to))
        out.push(`정답 뒤 판: ${name(move.to)} · 흑이 잡을 수 없음`);
      break;
    }
    default:
      break;
  }
  return out;
}

/** 둘 차례 편이 이 수를 둔 뒤 두 수 앞과 잡기 끝까지 읽은 그 편 값 */
const scoreOf = (pos: Position, move: Move) =>
  -negamax(applyMove(pos, move), 2, -Infinity, Infinity, newContext());

/** 둘 차례 편의 가장 좋은 수와 그 값 */
function best(pos: Position): { move: Move; score: number } | null {
  let found: { move: Move; score: number } | null = null;
  for (const move of legalMoves(pos)) {
    const score = scoreOf(pos, move);
    if (!found || score > found.score) found = { move, score };
  }
  return found;
}

/**
 * 처음 판에서 지키는 흑 기물 없이 백에게 노려진 흑 기물(킹·폰 말고): 백이 잡으면 흑이 그 칸을 되잡을 합법 수가 없다.
 * 정답 전에도 공짜로 얻을 수 있는 기물이다. 줄 뒤에서 지키는 기물(엑스레이)과 묶인 기물은 실제로 두어 보며 센다
 */
export function hangingAtStart(pos: Position): string[] {
  const squares = legalMoves(pos)
    .filter((m) => {
      const cell = pos.board[m.to] ?? "";
      if (cell[0] !== "b" || cell[1] === "P") return false;
      const after = applyMove(pos, m);
      return !legalMoves(after).some((r) => r.to === m.to);
    })
    .map((m) => squareName(m.to));
  return [...new Set(squares)];
}

/**
 * 잡는 전술(지키는 기물 없애기·과부하)의 이득이 판정 대상에서 나오는지. 어긋난 곳을 글로 돌려준다(없으면 빈 목록).
 * - 정답 칸을 되잡는 흑의 합법 수(킹 포함) 하나하나에 대해: 백의 가장 좋은 수가 대상을 잡는 수이고(같은 값이면 된다),
 *   대상을 잡은 뒤 흑이 가장 좋게 받아도 처음 판보다 폰 둘 이상 낫다(해설이 권하는 수를 실제로 두어도 이득이다).
 * - 되잡지 않는 흑 응수 가운데 흑에게 가장 좋은 수 뒤: 백의 가장 좋은 수가 무언가를 잡는다면 그것은 대상이거나
 *   흑이 방금 옮겨 내준 기물이다(되잡지 않으면 백은 잡은 기물을 그대로 가져, 더 잡지 않아도 된다).
 */
export function gainProblems(
  pos: Position,
  move: Move,
  tactic: Tactic,
): string[] {
  const shape = tacticsOf(pos, move).find((s) => s.tactic === tactic);
  if (!shape) return ["판정 모양 없음"];
  const targets =
    tactic === "overload" ? shape.targets.slice(1) : shape.targets;
  const start = evaluate(pos.board, "w");
  const after = applyMove(pos, move);
  const replies = legalMoves(after);
  const problems: string[] = [];
  for (const reply of replies.filter((r) => r.to === move.to)) {
    const next = applyMove(after, reply);
    const name = moveToSan(after, reply);
    const top = best(next);
    const takes = legalMoves(next).filter(
      (m) => targets.includes(m.to) && next.board[m.to] !== "",
    );
    const takeScore = Math.max(
      Number.NEGATIVE_INFINITY,
      ...takes.map((m) => scoreOf(next, m)),
    );
    if (!top || takeScore < top.score)
      problems.push(
        `${name} 뒤 백의 가장 좋은 수: ${top ? moveToSan(next, top.move) : "없음"} · 대상 ${targets.map(squareName).join("·")} 잡기 아님`,
      );
    if (takeScore < start + 200)
      problems.push(
        `${name} 뒤 대상을 잡아도 처음 판보다 폰 둘 이상 낫지 않음`,
      );
  }
  const others = replies.filter((r) => r.to !== move.to);
  let blackBest: { move: Move; score: number } | null = null;
  for (const reply of others) {
    const score = scoreOf(after, reply);
    if (!blackBest || score > blackBest.score)
      blackBest = { move: reply, score };
  }
  if (blackBest) {
    const next = applyMove(after, blackBest.move);
    const top = best(next);
    // 흑이 방금 옮겨 내준 기물을 잡는 것은 흑의 선택이라 센다
    if (
      top &&
      next.board[top.move.to] !== "" &&
      !targets.includes(top.move.to) &&
      top.move.to !== blackBest.move.to
    )
      problems.push(
        `되잡지 않는 응수 ${moveToSan(after, blackBest.move)} 뒤 백의 가장 좋은 수: ${moveToSan(next, top.move)} · 대상 아닌 기물 잡기`,
      );
  }
  return problems;
}

/**
 * 끌어들이기의 이득이 끌려온 기물을 노리는 다음 수의 대상에서 나오는지(엑스레이·지키는 기물 없애기의 `gainProblems`와 같은 역할).
 * 어긋난 곳을 글로 돌려준다(없으면 빈 목록). 흑이 내준 칸을 잡는 받기마다, 끌려온 기물을 노리는 백의 다음 수(`lureFollows`) 가운데
 * 하나가 다음을 지켜야 한다: 흑의 모든 받기 뒤(백이 메이트할 수 있는 받기는 빼고) 백이 그 수의 대상(`lureTargets`, 흑이 옮겼으면
 * 옮긴 칸)을 잡는 수가 있어, 그 뒤 잡기 끝까지 읽어도 처음 판보다 폰 둘 이상이다. 끝 탐색에서 흑은 체크나 승급 위협을 받지 않는
 * 한 그 자리 값으로 멈출 수 있어, 이 값은 대상을 잡은 그 순간의 기물 셈보다 크지 않다(대상 아닌 기물을 나중에 잡아 채우지
 * 못한다. 대상을 잡으며 체크하면 그 체크에서 이어진 잡기가 들어간다). 그 잡기가
 * 백의 가장 좋은 수일 필요는 없다(주된 수순 기준 `tacticLine`과 같다: 개념이 말하는 수로 폰 둘이 보장되면, 다른 수로 더 얻을 수
 * 있어도 이득은 그 개념에서 났다)
 */
export function lureGainProblems(pos: Position, move: Move): string[] {
  const start = material(pos.board, "w");
  const after = applyMove(pos, move);
  const bait = move.to;
  const holds = (next: Position, f: Move) => {
    const targets = lureTargets(next, f, bait);
    const n2 = applyMove(next, f);
    const replies = legalMoves(n2);
    // 흑이 둘 수가 없으면 메이트일 때만 된다(스테일메이트는 비김)
    if (replies.length === 0) return inCheck(n2.board, "b");
    return replies.every((r2) => {
      const n3 = applyMove(n2, r2);
      const moved = targets.map((t) => (r2.from === t ? r2.to : t));
      const moves = legalMoves(n3);
      // 백 차례 판에서 수 하나 뒤 잡기 끝까지 읽은 백 쪽 기물 값
      const worth = (c: Move) => -materialValue(applyMove(n3, c), 0);
      return (
        moves.some((c) => worth(c) >= MATERIAL_MATE / 2) ||
        moves.some(
          (c) =>
            moved.includes(c.to) &&
            n3.board[c.to]?.[0] === "b" &&
            worth(c) >= start + 200,
        )
      );
    });
  };
  return legalMoves(after)
    .filter((r) => r.to === bait)
    .flatMap((r) => {
      const next = applyMove(after, r);
      return lureFollows(next, bait).some((f) => holds(next, f))
        ? []
        : [
            `${moveToSan(after, r)} 뒤 끌려온 기물을 노리는 수가 그 대상을 잡아 폰 둘에 닿지 못함`,
          ];
    });
}
