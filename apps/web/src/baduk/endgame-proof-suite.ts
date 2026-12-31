// 시험 도우미(bench와 시험에서만 불러 쓴다): 끝내기 판의 정답을 두 걸음으로 확인한다.
//
// 1. `settleMoves`: 정한 자리와 단수를 잇거나 따내는 자리 안에서, 첫 수마다 끝까지 두었을 때의 점수 차를 구한다.
//    나올 수 있는 장면(판·차례·쉬었는지·바로 되따낼 수 없는 자리)을 모두 이은 그림에서 흑이 적어도 얻는 값과 많아야 얻는 값을 따로 구해,
//    둘이 같고 두 편 모두 그 값을 「같은 판이 되돌아오지 않는 두는 법」으로 지킬 때만 `proven`이다. 그런 두는 법은 판 모양이 되풀이되는 것을
//    금지하는 규칙에서도 그대로 둘 수 있어, 엔진 규칙에서도 그 값이다. 지나온 길에 기댄 답을 기억하지 않으므로 패가 있는 판에서도 믿을 수 있다.
// 2. `keepsWhole`: 상대가 판 어디에 두어도 정답이 그 값 이상을, 다른 모든 첫 수가 둘째 값 이하를 지키는지 본다.
//    지키는 편이 두는 자리는 줄여서 보므로 「지킨다」는 답은 참이고, 「못 지킨다」는 답은 모른다는 뜻이다.
//
// `keepsWhole`이 보지 못하는 것
// - 산 돌(`passAliveStones`)로 둘러싸인 `ROOM`점 이하의 땅 안에 두는 수. 좁아서 살 수 없다고 보고 열지 않는다
// - 같은 판이 두 번 넘게 되풀이되는 긴 패. 패는 「바로 되따내기 금지」로만 막고, 판이 되풀이되면 지키지 못한 것으로 친다
// - 상한을 넘는 판. 넘으면 읽은 것으로 치지 않고 멈춘다
import {
  areaOwners,
  type Board,
  groupOf,
  neighbors,
  type Stone,
} from "@game/baduk-engine";

import {
  playScene,
  type Scene,
  scoreOf,
  sureLand,
  wholeArea,
} from "./endgame-whole-suite";

const other = (stone: Stone): Stone => (stone === 1 ? 2 : 1);

/** 한 편이 둘 자리: 정한 자리, 단수인 상대 무리를 따내는 자리, 단수인 제 무리를 제 집에서 잇는 자리(엔진 `endgameReader`와 같다) */
export function movesIn(area: readonly number[], size: number) {
  const inArea = new Set(area);
  const watched = [
    ...new Set([...area, ...area.flatMap((p) => [...neighbors(p, size)])]),
  ].sort((a, b) => a - b);
  return (board: Board, turn: Stone): number[] => {
    const extra = new Set<number>();
    for (const p of watched) {
      if (!board[p]) continue;
      const { liberties } = groupOf(board, p);
      const [last] = liberties;
      if (liberties.length !== 1 || last === undefined || inArea.has(last))
        continue;
      if (board[p] !== turn || areaOwners(board)[last] === turn)
        extra.add(last);
    }
    return [...area, ...extra].filter((p) => board[p] === 0);
  };
}

export interface SettledMove {
  /** 첫 수. null은 쉬기 */
  at: number | null;
  /** 끝까지 두었을 때의 점수 차(흑 − 백): 흑이 적어도 얻는 값과 많아야 얻는 값 */
  low: number;
  high: number;
  /** 두 값이 같고, 두 편 모두 판 모양을 되풀이하지 않고 그 값을 지킨다 */
  proven: boolean;
}

/** 판 모양을 이은 그림에 고리가 없나(들어오는 줄이 없는 판부터 지워 본다) */
function loopFree(next: ReadonlyMap<string, ReadonlySet<string>>): boolean {
  const into = new Map<string, number>();
  for (const [from, tos] of next) {
    if (!into.has(from)) into.set(from, 0);
    for (const to of tos) into.set(to, (into.get(to) ?? 0) + 1);
  }
  const free = [...into].flatMap(([look, n]) => (n === 0 ? [look] : []));
  let left = into.size;
  for (const look of free) {
    left--;
    for (const to of next.get(look) ?? []) {
      const n = (into.get(to) as number) - 1;
      into.set(to, n);
      if (n === 0) free.push(to);
    }
  }
  return left === 0;
}

/**
 * `first`가 먼저 둘 때 첫 수마다의 점수 차와, 가장 좋은 첫 수부터 두 편이 끝까지 가장 좋게 둔 수순(`lineFrom`).
 * 장면이 `limit`를 넘으면 멈춘다
 */
export function settleMoves(
  start: Board,
  area: readonly number[],
  first: Stone,
  limit: number,
) {
  const size = Math.sqrt(start.length);
  const moves = movesIn(area, size);
  const index = new Map<string, number>();
  const kids: number[][] = [];
  const turns: Stone[] = [];
  /** 한 편이 쉰 장면에서 상대도 쉬어 끝낼 때의 점수 차 */
  const ends: (number | null)[] = [];
  const looks: string[] = [];
  const kos: number[] = [];
  const todo: { board: Board; passed: boolean; n: number }[] = [];
  const add = (board: Board, turn: Stone, passed: boolean, ko: number) => {
    const look = board.join("");
    const id = `${look}${turn}${passed ? 1 : 0}${ko}`;
    const known = index.get(id);
    if (known !== undefined) return known;
    const n = kids.length;
    if (n >= limit) throw new Error(`장면이 ${limit}개를 넘는다`);
    index.set(id, n);
    kids.push([]);
    turns.push(turn);
    looks.push(look);
    kos.push(ko);
    ends.push(passed ? scoreOf(board) : null);
    todo.push({ board, passed, n });
    return n;
  };
  const scenes = (board: Board, turn: Stone, ko: number) =>
    moves(board, turn).flatMap((at) => {
      const scene = playScene(board, at, turn, ko);
      return scene ? [{ at, scene }] : [];
    });
  add(start, first, false, -1);
  for (let now = todo.pop(); now; now = todo.pop()) {
    const turn = turns[now.n] as Stone;
    const mine = kids[now.n] as number[];
    for (const { scene } of scenes(now.board, turn, kos[now.n] as number))
      mine.push(add(scene.board, other(turn), false, scene.ko));
    if (!now.passed) mine.push(add(now.board, other(turn), true, -1));
  }
  /** 모든 장면의 값을 `from`에서 시작해 더 바뀌지 않을 때까지 고친다 */
  const settle = (from: number) => {
    const values = kids.map(() => from);
    for (let changed = true; changed; ) {
      changed = false;
      for (let n = kids.length - 1; n >= 0; n--) {
        const pick = turns[n] === 1 ? Math.max : Math.min;
        const end = ends[n];
        let best = turns[n] === 1 ? -Infinity : Infinity;
        if (end !== null && end !== undefined) best = end;
        for (const k of kids[n] as number[])
          best = pick(best, values[k] as number);
        if (best !== values[n]) {
          values[n] = best;
          changed = true;
        }
      }
    }
    return values;
  };
  const low = settle(-999);
  const high = settle(999);

  const fineFor =
    (me: Stone, goal: number) => (end: number | null | undefined) =>
      end !== null &&
      end !== undefined &&
      (me === 1 ? end >= goal : end <= goal);
  const ranks = new Map<string, Float64Array>();
  /** 장면마다 `me`가 `goal`을 몇 걸음 안에 끝내 지키는지. 지키지 못하면 Infinity */
  const ranksOf = (me: Stone, goal: number) => {
    const known = ranks.get(`${me}/${goal}`);
    if (known) return known;
    const fine = fineFor(me, goal);
    const rank = new Float64Array(kids.length).fill(Number.POSITIVE_INFINITY);
    const safe = (k: number) => (rank[k] as number) < Infinity;
    let left = kids.map((_, n) => n);
    for (let round = 0, found = true; found; round++) {
      const now: number[] = [];
      const rest: number[] = [];
      for (const n of left) {
        const to = kids[n] as number[];
        const ok =
          turns[n] === me
            ? fine(ends[n]) || to.some(safe)
            : (ends[n] === null || fine(ends[n])) && to.every(safe);
        (ok ? now : rest).push(n);
      }
      for (const n of now) rank[n] = round;
      left = rest;
      found = now.length > 0;
    }
    ranks.set(`${me}/${goal}`, rank);
    return rank;
  };

  /** `me`가 장면 `from`부터 `goal`을 판 모양의 되풀이 없이 지키는 두는 법이 있나 */
  const keeps = (from: number, me: Stone, goal: number) => {
    const fine = fineFor(me, goal);
    const rank = ranksOf(me, goal);
    if (rank[from] === Infinity) return false;
    // 두는 법은 여럿이다. 가장 빨리 끝나는 것부터 보고, 고리가 있으면 다른 수를 섞어 본다(씨앗을 정해 늘 같다)
    let seed = 7;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    for (let attempt = 0; attempt < 30; attempt++) {
      const next = new Map<string, Set<string>>();
      const link = (a: string, b: string) => {
        if (a === b) return;
        const tos = next.get(a) ?? new Set<string>();
        next.set(a, tos.add(b));
      };
      link(looks[0] as string, looks[from] as string);
      const seen = new Set([from]);
      for (const n of seen) {
        let to = kids[n] as number[];
        if (turns[n] === me) {
          if (fine(ends[n])) continue;
          const good = to.filter(
            (k) => (rank[k] as number) < (rank[n] as number),
          );
          const soon = Math.min(...good.map((k) => rank[k] as number));
          to = [
            attempt === 0
              ? (good.find((k) => rank[k] === soon) as number)
              : (good[Math.floor(random() * good.length)] as number),
          ];
        }
        for (const k of to) {
          link(looks[n] as string, looks[k] as string);
          seen.add(k);
        }
      }
      if (loopFree(next)) return true;
    }
    return false;
  };

  const names: (number | null)[] = [
    ...scenes(start, first, -1).map((s) => s.at),
    null,
  ];
  const rows: SettledMove[] = (kids[0] as number[]).map((k, i) => {
    const value = low[k] as number;
    return {
      at: names[i] ?? null,
      low: value,
      high: high[k] as number,
      proven: value === high[k] && keeps(k, 1, value) && keeps(k, 2, value),
    };
  });

  /**
   * `at`부터 두 편이 값을 지키며 끝까지 둔 수순 가운데 가장 짧은 것. 누구 것도 아닌 점이 없고 판의 점수가 그 값이면 끝이다.
   * 값을 지켜도 뜻 없는 수(제 땅에 두기, 잡힐 돌 두기)가 이어지지 않게 짧은 것을 고르고, 쉬기는 다른 수가 없을 때만 나오게
   * 네 수로 친다. 길이가 같으면 정한 자리에서 앞선 것이다. `fits`를 주면 그것이 받아들이는 수만 따라간다
   */
  const lineFrom = (at: number, fits: Fits = () => true): (number | null)[] => {
    const from = (kids[0] as number[])[names.indexOf(at)] as number;
    const value = low[from] as number;
    /** 걸음 수마다 아직 보지 않은 장면과, 거기로 온 길 */
    const queue: Step[][] = [[{ n: from, by: at, back: null }]];
    const seen = new Set<number>();
    for (let far = 0; far < queue.length; far++)
      for (const step of queue[far] ?? []) {
        if (seen.has(step.n)) continue;
        seen.add(step.n);
        const { n } = step;
        const board = [...(looks[n] as string)].map(Number) as unknown as Board;
        const owners = areaOwners(board);
        const open = board.some((c, p) => c === 0 && owners[p] === 0);
        if (!open && scoreOf(board) === value) {
          const line: (number | null)[] = [];
          for (let s: Step | null = step; s; s = s.back) line.unshift(s.by);
          return line;
        }
        const plays = scenes(board, turns[n] as Stone, kos[n] as number);
        (kids[n] as number[]).forEach((k, j) => {
          if (low[k] !== value || high[k] !== value) return;
          const by = plays[j]?.at ?? null;
          if (!fits(board, turns[n] as Stone, by)) return;
          const cost = far + (by === null ? 4 : 1);
          const later = queue[cost] ?? [];
          later.push({ n: k, by, back: step });
          queue[cost] = later;
        });
      }
    throw new Error("값을 지키며 끝나는 수순이 없다");
  };

  /** 정한 자리의 돌 놓임과 차례가 같은 장면 가운데 하나 */
  const alike = new Map<string, number>();
  const likeness = (look: string, turn: Stone) =>
    `${area.map((p) => look[p]).join("")}${turn}`;
  looks.forEach((look, n) => {
    const id = likeness(look, turns[n] as Stone);
    if (!alike.has(id)) alike.set(id, n);
  });
  /**
   * `me`가 `goal`을 지키려 할 때 먼저 볼 수: 정한 자리의 돌 놓임이 같은 장면에서 가장 빨리 끝내 지키는 것부터(null은 쉬기).
   * 볼 차례만 정하는 것이라, 틀린 수를 알려 주어도 `keepsWhole`의 답은 달라지지 않고 오래 걸릴 뿐이다
   */
  const guide: Guide = (me, goal) => {
    const rank = ranksOf(me, goal);
    const told = new Map<string, (number | null)[]>();
    return (look) => {
      const id = likeness(look, me);
      const known = told.get(id);
      if (known) return known;
      const n = alike.get(id);
      const moves: (number | null)[] = [];
      if (n !== undefined) {
        const board = [...(looks[n] as string)].map(Number) as unknown as Board;
        const plays = scenes(board, me, kos[n] as number);
        const to = (kids[n] as number[]).map((k, j) => ({
          at: plays[j]?.at ?? null,
          rank: rank[k] as number,
        }));
        moves.push(
          ...to
            .filter((x) => x.rank < Infinity)
            .sort((a, b) => a.rank - b.rank)
            .slice(0, 4)
            .map((x) => x.at),
        );
      }
      told.set(id, moves);
      return moves;
    };
  };
  return { rows, scenes: kids.length, lineFrom, guide };
}

/** 수순을 찾을 때의 한 걸음: 장면 `n`, 거기로 온 수 `by`(null은 쉬기), 앞 걸음 */
interface Step {
  n: number;
  by: number | null;
  back: Step | null;
}

/** 판 `board`에서 `mover`가 `at`(null은 쉬기)에 두는 것을 수순에 넣어도 되나 */
export type Fits = (board: Board, mover: Stone, at: number | null) => boolean;

type Guide = (me: Stone, goal: number) => (look: string) => (number | null)[];

/** 깊이를 늘려 가며 읽는 걸음(두 편 합) */
const DEPTHS = [6, 9, 12, 16, 20, 26, 34] as const;

/**
 * 상대가 판 어디에 두어도 흑의 첫 수 `best`는 점수 차 `score` 이상을, 다른 모든 첫 수(쉬기 포함)는 `rest` 이하를 지키나.
 * `guide`는 `settleMoves`가 준 볼 차례다. 지키지 못한 첫 수(`lost`, 비면 확인됐다)와 읽은 장면 수(`read`)를 돌려준다. `limit`를 넘게 읽으면 답을 내지 않고 멈춘다
 */
export function keepsWhole(
  start: Board,
  area: readonly number[],
  { best, score, rest }: { best: number; score: number; rest: number },
  guide: Guide,
  limit: number,
): { lost: (number | null)[]; read: number } {
  const size = Math.sqrt(start.length);
  const local = movesIn(area, size);
  const playable = new Set(wholeArea(start).open);
  let read = 0;
  const put = (board: Board, at: number, mover: Stone, ko: number) =>
    playable.has(at) || start[at] !== 0
      ? playScene(board, at, mover, ko)
      : null;
  const sureCount = new Map<string, readonly [number, number]>();
  /** 앞으로 무엇을 두어도 흑·백 것인 점 수 */
  const sure = (board: Board, look: string) => {
    const known = sureCount.get(look);
    if (known) return known;
    const [black, white] = ([1, 2] as const).map((own) => {
      const { alive, land } = sureLand(board, own);
      return alive.size + land.length;
    }) as [number, number];
    const pair = [black, white] as const;
    sureCount.set(look, pair);
    return pair;
  };

  const keeper = (me: Stone, goal: number) => {
    const foe = other(me);
    const fine = (value: number) => (me === 1 ? value >= goal : value <= goal);
    const kept = new Set<string>();
    /** 지키지 못한 장면과 그때 읽은 깊이 */
    const failed = new Map<string, number>();
    const path = new Set<string>();
    const tell = guide(me, goal);
    /** 상대가 자리마다 깨는 데 통한 횟수 */
    const broke = start.map(() => 0);
    /** 지키는 편이 볼 자리: 방금 상대가 둔 돌 둘레, 정한 자리와 단수, 활로가 셋 이하인 상대 무리의 활로 */
    const answers = (board: Board, last: number): number[] => {
      const out = new Set<number>();
      if (last >= 0) {
        const { stones, liberties } = groupOf(board, last);
        for (const p of liberties) out.add(p);
        for (const s of stones)
          for (const n of neighbors(s, size)) {
            if (board[n] !== me) continue;
            const near = groupOf(board, n).liberties;
            if (near.length <= 2) for (const p of near) out.add(p);
          }
      }
      for (const p of local(board, me)) out.add(p);
      const seen = new Set<number>();
      for (let p = 0; p < board.length; p++) {
        if (board[p] !== foe || seen.has(p)) continue;
        const { stones, liberties } = groupOf(board, p);
        for (const s of stones) seen.add(s);
        if (liberties.length <= 3) for (const q of liberties) out.add(q);
      }
      return [...out];
    };
    const plays = (
      board: Board,
      points: readonly number[],
      mover: Stone,
      ko: number,
    ): (Scene & { at: number })[] =>
      points
        .flatMap((at) => {
          const scene = put(board, at, mover, ko);
          return scene ? [{ ...scene, at }] : [];
        })
        .sort((a, b) => Number(b.took) - Number(a.took));
    const every = start.map((_, p) => p);

    const keeps = (
      board: Board,
      turn: Stone,
      passed: boolean,
      ko: number,
      last: number,
      left: number,
    ): boolean => {
      const look = board.join("");
      const id = `${look}${turn}${passed ? 1 : 0}${ko}`;
      if (kept.has(id)) return true;
      if (path.has(id) || (failed.get(id) ?? -1) >= left) return false;
      const [black, white] = sure(board, look);
      const least = 2 * black - board.length;
      const most = board.length - 2 * white;
      if (fine(me === 1 ? least : most)) return true;
      if (!fine(me === 1 ? most : least) || left === 0) return false;
      if (++read > limit) throw new Error(`장면을 ${limit}개 넘게 읽었다`);
      path.add(id);
      const over = fine(scoreOf(board));
      const pass = () => keeps(board, other(turn), true, -1, -1, left - 1);
      const after = (s: Scene & { at: number }) =>
        keeps(s.board, other(turn), false, s.ko, s.at, left - 1);
      /** 확정에서 배운 수부터 본다. 지금 판이 좋으면 쉬기를 그다음에, 아니면 맨 나중에 본다 */
      const holds = () => {
        const list = plays(board, answers(board, last), me, ko);
        const rest = list.map((s) => s.at);
        const order = [...tell(look), ...(over ? [null] : []), ...rest, null];
        return [...new Set(order)].some((at) => {
          if (at === null) return !passed && pass();
          const scene = list.find((s) => s.at === at);
          return scene !== undefined && after(scene);
        });
      };
      /** 상대의 수는 지금까지 자주 깬 자리부터 본다 */
      const survives = () =>
        plays(board, every, foe, ko)
          .sort((a, b) => (broke[b.at] as number) - (broke[a.at] as number))
          .every((s) => {
            if (after(s)) return true;
            broke[s.at] = (broke[s.at] as number) + 1;
            return false;
          }) &&
        (passed || pass());
      const ok =
        turn === me
          ? (over && passed) || holds()
          : (!passed || over) && survives();
      path.delete(id);
      if (ok) kept.add(id);
      else failed.set(id, left);
      return ok;
    };
    return (scene: Scene, passed: boolean, last: number) =>
      DEPTHS.some((left) =>
        keeps(scene.board, 2, passed, scene.ko, last, left),
      );
  };

  const black = keeper(1, score);
  const white = keeper(2, rest);
  const bad = start.flatMap((_, at) => {
    const scene = put(start, at, 1, -1);
    if (!scene) return at === best ? [at] : [];
    return (at === best ? black : white)(scene, false, at) ? [] : [at];
  });
  const lost = white({ board: start, ko: -1, took: false }, true, -1)
    ? bad
    : [...bad, null];
  return { lost, read };
}
