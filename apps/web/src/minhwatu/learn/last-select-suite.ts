// 시험 도우미(bench·단위 시험에서만 불러 쓴다): 민화투 「마지막 두 장」의 정답 정하기, 장면 모으기, 문제 조합 고르기.
//
// 정답: 못 본 카드가 놓일 수 있는 모든 경우를 엔진으로 끝까지 둔다(둘이서 24가지, 셋이서 720가지). 남이 어떻게 고르는지
// 모르니 카드마다 내 점수의 아래 값과 위 값을 낸다.
// - 아래 값: 나는 그때 바로 얻는 점수가 큰 쪽만 고르고, 남은 남은 카드를 다 알고 내 점수를 가장 작게 만든다
// - 위 값: 나도 남도 남은 카드를 다 알고 내 점수를 가장 크게 만든다
// 한 카드의 아래 값이 다른 카드의 위 값보다 `MIN_GAP`점 넘게 크면, 남이 어떻게 고르든 그 카드가 낫다. 그런 자리만 정답이 있다.

import { createRng, shuffleInPlace } from "@game/core/rng";
import { minhwatuIntermediateBot } from "@game/minhwatu-ai";
import {
  type Action,
  createMatch,
  floorMatches,
  type MinhwatuState,
  scoreRound,
  step,
  viewOf,
} from "@game/minhwatu-engine";

import {
  type GroupRules,
  groupFaults,
  lessonSlots,
} from "@/hwatu/learn/strategy-select-suite";

import {
  againstFloorLesson,
  bothYak,
  type HalfSum,
  keepWorth,
  LAST_CONCEPTS,
  LAST_FULL,
  LAST_LESSON_ID,
  type LastConcept,
  lastMoves,
  lastNaiveAllRight,
  lastShortcutHits,
  lastSlotSeed,
  lastSplitOf,
  lastWithout,
  matesOf,
  putWith,
  yakMakers,
} from "./last-quiz";
import { FULL, pickWith } from "./strategy-quiz";
import {
  ME,
  MIN_GAP,
  type Move,
  playersOf,
  rulesOf,
  unseenOf,
  type YakScene,
} from "./yak-quiz";

/* ───────────────────────── 모든 경우 두기 ───────────────────────── */

const over = (s: MinhwatuState) =>
  s.phase === "gameOver" || s.phase === "roundEnd";

function go(s: MinhwatuState, seat: number, action: Action): MinhwatuState {
  const r = step(s, seat, action);
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/** 지금 차례인 사람의 수 모두(바닥에 짝이 둘이면 먹을 카드마다 하나) */
function actionsOf(s: MinhwatuState): Action[] {
  if (s.phase === "pick") {
    const flipped = s.pending?.flipped;
    if (!flipped) throw new Error("뒤집은 카드가 없다");
    return floorMatches(s.floor, flipped).map((target) => ({
      type: "pick",
      target,
    }));
  }
  return (s.hands[s.turn] ?? []).flatMap((card): Action[] => {
    const m = floorMatches(s.floor, card);
    return m.length === 2
      ? m.map((target) => ({ type: "play", card, target }))
      : [{ type: "play", card }];
  });
}

const myScore = (captured: string[][], scene: YakScene) =>
  scoreRound(captured, rulesOf(scene))[ME]?.total ?? Number.NaN;

/** 판 끝까지 둔 내 점수: `lo`는 아래 값, `hi`는 위 값 */
function finish(s: MinhwatuState, scene: YakScene, mode: "lo" | "hi"): number {
  if (over(s)) return myScore(s.captured, scene);
  const acts = actionsOf(s);
  const after = (a: Action) => finish(go(s, s.turn, a), scene, mode);
  if (acts.length === 1) return after(acts[0] as Action);
  if (s.turn === ME && mode === "lo") {
    let best = -Infinity;
    let pick = acts[0] as Action;
    for (const a of acts) {
      if (!("target" in a) || !a.target) continue;
      const card = a.type === "pick" ? (s.pending?.flipped as string) : a.card;
      const target = a.target;
      const now = myScore(
        s.captured.map((c, i) => (i === ME ? [...c, card, target] : c)),
        scene,
      );
      if (now > best) {
        best = now;
        pick = a;
      }
    }
    return after(pick);
  }
  const all = acts.map(after);
  return mode === "hi" ? Math.max(...all) : Math.min(...all);
}

function* orders(xs: readonly string[]): Generator<string[]> {
  if (xs.length <= 1) {
    yield [...xs];
    return;
  }
  for (const [i, x] of xs.entries())
    for (const rest of orders([...xs.slice(0, i), ...xs.slice(i + 1)]))
      yield [x, ...rest];
}

/** 못 본 카드를 그 차례로 남의 손패와 더미에 놓은 판(0번이 나, 다음 차례부터 1번) */
function worldOf(scene: YakScene, order: readonly string[]): MinhwatuState {
  const n = playersOf(scene);
  const base = createMatch(rulesOf(scene), 1).state;
  return {
    ...base,
    phase: "play",
    turn: ME,
    // 내가 맨 나중에 내는 자리이니 선은 내 다음 사람이다
    dealer: 1 % n,
    hands: scene.captured.map((_, seat) =>
      seat === ME ? [...scene.hand] : [order[seat - 1] as string],
    ),
    floor: [...scene.floor],
    captured: scene.captured.map((c) => [...c]),
    deck: order.slice(n - 1),
  };
}

export interface Bounds {
  /** 본 경우 수(못 본 카드를 늘어놓는 모든 차례) */
  worlds: number;
  /** 손패마다(0·1번) 그 카드를 지금 놓을 때 내 평균 점수의 아래 값·위 값 */
  lo: [number, number];
  hi: [number, number];
}

export function boundsOf(scene: YakScene): Bounds {
  const lo: [number, number] = [0, 0];
  const hi: [number, number] = [0, 0];
  let worlds = 0;
  for (const order of orders(unseenOf(scene))) {
    worlds++;
    const s = worldOf(scene, order);
    for (const i of [0, 1] as const) {
      const next = go(s, ME, { type: "play", card: scene.hand[i] as string });
      lo[i] += finish(next, scene, "lo");
      hi[i] += finish(next, scene, "hi");
    }
  }
  const avg = (x: [number, number]): [number, number] => [
    x[0] / worlds,
    x[1] / worlds,
  ];
  return { worlds, lo: avg(lo), hi: avg(hi) };
}

/** 그 카드(0·1번)를 먼저 놓는 쪽이 남이 어떻게 고르든 적어도 이만큼 낫다 */
export const sureGap = (b: Bounds, put: 0 | 1) =>
  b.lo[put] - b.hi[put === 0 ? 1 : 0];

/** 정답: 지금 놓을 카드(기준 넘게 나은 쪽이 없으면 null) */
export const answerOf = (b: Bounds): 0 | 1 | null =>
  sureGap(b, 0) > MIN_GAP ? 0 : sureGap(b, 1) > MIN_GAP ? 1 : null;

/* ───────────────────────── 견줄 규칙 ───────────────────────── */

/**
 * 더 긴 셈: 못 본 짝이 적은 쪽, 같으면 약으로 주고받을 점수까지 더한 값(`keepWorth`)이 큰 쪽을 남긴다. 쉬운 규칙(약이 되는지
 * 먼저, 그다음 점수 합)이 이 셈과 같은 장면만 문제로 쓴다
 */
export function putByValue(scene: YakScene): 0 | 1 | null {
  const [a, b] = scene.hand.map(
    (card) => -100_000 * matesOf(scene, card).length + keepWorth(scene, card),
  ) as [number, number];
  return a === b ? null : a > b ? 1 : 0;
}

/** 앞 전략 단원의 판정(「무엇을 먹을까」·「바닥에 둘 때」까지 모두 앎)이 놓을 카드 */
const putByEarlier = (scene: YakScene) =>
  pickWith(scene, lastMoves(scene), FULL) as 0 | 1;

/* ───────────────────────── 장면 모으기 ───────────────────────── */

export interface LastPosition {
  game: number;
  scene: YakScene;
  /** 중수가 이 자리에서 놓은 카드 */
  bot: 0 | 1;
}

/**
 * 중수끼리 둔 첫 판에서 맨 나중에 내는 사람이 두 장을 쥔 자리(판마다 많아야 하나). 두 장 모두 바닥에 짝이 없고 달이 다를 때만
 */
export function* lastPositions(
  players: 2 | 3,
  games: number,
  seedStart: number,
): Generator<LastPosition> {
  const rules = rulesOf({
    captured: Array.from({ length: players }, () => []),
  });
  for (let g = 0; g < games; g++) {
    const game = seedStart + g;
    let s = createMatch(rules, game).state;
    const rng = createRng(game ^ 0x5bd1);
    while (!over(s)) {
      const me = s.turn;
      const view = viewOf(s, me);
      const action = minhwatuIntermediateBot.decide(view, rng);
      const hand = s.hands[me] ?? [];
      if (
        s.phase === "play" &&
        hand.length === 2 &&
        s.hands.every((h, i) => i === me || h.length === 1)
      ) {
        const [a, b] = hand as [string, string];
        if (
          a.slice(0, 2) !== b.slice(0, 2) &&
          hand.every((c) => floorMatches(s.floor, c).length === 0) &&
          action.type === "play"
        )
          yield {
            game,
            scene: {
              hand: [...hand],
              floor: [...s.floor],
              captured: s.hands.map((_, i) => [
                ...(s.captured[(me + i) % players] ?? []),
              ]),
            },
            bot: hand.indexOf(action.card) as 0 | 1,
          };
        break;
      }
      s = go(s, me, action);
    }
  }
}

/* ───────────────────────── 규칙마다 맞힌 비율 ───────────────────────── */

export const RULE_NAMES = ["easy", "value", "earlier", "bot"] as const;
export type RuleName = (typeof RULE_NAMES)[number];
export interface LastTable {
  players: 2 | 3;
  games: number;
  seedStart: number;
  /** 조건에 맞는 자리와, 그 가운데 정답이 정해지는 자리 */
  positions: number;
  clear: number;
  /** 정답이 정해지는 자리에서 규칙마다 맞힌 수(가릴 수 없으면 틀린 것으로 센다) */
  right: Record<RuleName, number>;
  /** 가르치는 규칙이 가리지 못한 자리(끝까지 봐도 두 카드의 값이 같다) */
  tied: number;
  /** 「바닥에 둘 때」와 반대로 놓는 것이 정답인 자리: 모두, 그 가운데 쉬운 규칙이 맞힌 자리 */
  against: { all: number; easy: number };
  /** 못 본 짝 수가 다른 자리와, 그 가운데 짝이 적은 카드를 남기는 것이 정답인 자리 */
  mates: { all: number; fewer: number };
  /**
   * 못 본 짝 수가 같고 두 카드가 모두 누군가의 약이 되는 자리와, 그 가운데 카드 점수만 더한 셈(`sum`)·약 점수까지 더한 셈
   * (`worth`)·가르치는 규칙(`easy`)이 맞힌 자리
   */
  bothYak: { all: number; sum: number; worth: number; easy: number };
  /** 못 본 짝 수가 같고 한 카드만 약이 되는데, 내 약이 아니라 남의 약만 되는 자리와, 그 약 쪽을 남기는 것이 정답인 자리 */
  theirsOnly: { all: number; easy: number };
  /** 두 카드가 모두 약인데 한 카드만 내 약이 되는 자리와, 내 약 쪽을 남기는 것이 정답인 자리 */
  mineOrTheirs: { all: number; mine: number };
}

export interface MeasuredPosition extends LastPosition {
  bounds: Bounds;
}

export function measure(
  players: 2 | 3,
  games: number,
  seedStart: number,
): { table: LastTable; clear: MeasuredPosition[] } {
  const table: LastTable = {
    players,
    games,
    seedStart,
    positions: 0,
    clear: 0,
    right: { easy: 0, value: 0, earlier: 0, bot: 0 },
    tied: 0,
    against: { all: 0, easy: 0 },
    mates: { all: 0, fewer: 0 },
    bothYak: { all: 0, sum: 0, worth: 0, easy: 0 },
    theirsOnly: { all: 0, easy: 0 },
    mineOrTheirs: { all: 0, mine: 0 },
  };
  const clear: MeasuredPosition[] = [];
  for (const p of lastPositions(players, games, seedStart)) {
    table.positions++;
    const bounds = boundsOf(p.scene);
    const answer = answerOf(bounds);
    if (answer === null) continue;
    table.clear++;
    clear.push({ ...p, bounds });
    const easy = putWith(p.scene, LAST_FULL);
    const puts: Record<RuleName, 0 | 1 | null> = {
      easy,
      value: putByValue(p.scene),
      earlier: putByEarlier(p.scene),
      bot: p.bot,
    };
    for (const name of RULE_NAMES)
      if (puts[name] === answer) table.right[name]++;
    if (easy === null) table.tied++;
    if (againstFloorLesson(p.scene, answer)) {
      table.against.all++;
      if (easy === answer) table.against.easy++;
    }
    const kept = 1 - answer;
    const mates = p.scene.hand.map((c) => matesOf(p.scene, c).length);
    const makers = p.scene.hand.map((c) =>
      yakMakers(p.scene, c).map((m) => m.seat),
    );
    if (mates[0] !== mates[1]) {
      table.mates.all++;
      if ((mates[kept] as number) < (mates[answer] as number))
        table.mates.fewer++;
      continue;
    }
    const mine = makers.filter((m) => m.includes(ME)).length;
    if (bothYak(p.scene)) {
      table.bothYak.all++;
      if (easy === answer) table.bothYak.easy++;
      if (puts.value === answer) table.bothYak.worth++;
      if (putWith(p.scene, lastWithout("yak")) === answer) table.bothYak.sum++;
      if (mine === 1) {
        table.mineOrTheirs.all++;
        if (makers[kept]?.includes(ME)) table.mineOrTheirs.mine++;
      }
    } else if (mine === 0 && makers.some((m) => m.length > 0)) {
      table.theirsOnly.all++;
      if (easy === answer) table.theirsOnly.easy++;
    }
  }
  return { table, clear };
}

/* ───────────────────────── 문제 고르기 ───────────────────────── */

export interface LastPicked {
  game: number;
  concept: LastConcept;
  /** 「both」 문제에서 모르는 꼴(내 카드만 셈·짝만 셈). 다른 개념은 「own」 */
  half: HalfSum;
  scene: YakScene;
  /** 0번 정답(지금 놓을 카드), 1번 남길 카드 */
  options: Move[];
  at: number;
  bounds: Bounds;
}
export type LastCandidate = Omit<LastPicked, "at">;

export const LAST_SELECT = {
  /** 규칙마다 맞힌 비율을 재는 판 수(인원마다)와 첫 씨앗 */
  games: 4000,
  seedStart: 5_000_000,
  /**
   * 문제 후보만 더 모으는 판 수(위 판들 바로 다음 씨앗부터, 비율 표에는 넣지 않는다). 점수 합 문제는 위 판들만으로는 거의 모두
   * 광이 든 달을 남겨 「광은 놓지 않는다」로 풀린다
   */
  moreGames: 8000,
  /** 문제 자리: 개념·인원(「both」는 모르는 꼴까지)마다 몇 개 */
  quota: [
    { concept: "mates", players: 2, count: 2 },
    { concept: "mates", players: 3, count: 2 },
    { concept: "yak", players: 2, count: 2 },
    { concept: "yak", players: 3, count: 2 },
    { concept: "both", half: "own", players: 2, count: 1 },
    { concept: "both", half: "own", players: 3, count: 1 },
    { concept: "both", half: "mate", players: 2, count: 1 },
    { concept: "both", half: "mate", players: 3, count: 1 },
  ] as readonly {
    concept: LastConcept;
    half?: HalfSum;
    players: 2 | 3;
    count: number;
  }[],
  /** 개념마다 볼 조합 수의 상한과 모을 묶음 수 */
  tries: 40_000,
  groups: 20,
} as const;

/** 개념마다 문제 수 */
export const lastPerConcept = (c: LastConcept) =>
  LAST_SELECT.quota
    .filter((q) => q.concept === c)
    .reduce((n, q) => n + q.count, 0);

/**
 * 문제로 쓸 만한 장면: 쉬운 규칙·긴 셈·엔진 정답이 모두 같고, 이름 붙인 개념 하나로만 갈린다. 약·점수 문제는 두 카드의 못 본
 * 짝이 한 장씩일 때만 쓴다(짝이 셋이면 「짝과 함께」가 어느 짝인지 정해지지 않는다)
 */
export function candidateOf(p: MeasuredPosition): LastCandidate | null {
  const { scene, bounds } = p;
  const split = lastSplitOf(scene);
  if (!split) return null;
  const { concept, half, put } = split;
  if (answerOf(bounds) !== put || putByValue(scene) !== put) return null;
  const mates = scene.hand.map((c) => matesOf(scene, c).length);
  if (concept !== "mates" && mates.some((n) => n !== 1)) return null;
  // 둘 다 약이 되면 짝 수를 모르는 사람이 어느 쪽에 끌리는지 한 문장으로 말하기 어려워 짝 수 문제로 내지 않는다
  if (concept === "mates" && (Math.min(...mates) !== 1 || bothYak(scene)))
    return null;
  return {
    game: p.game,
    concept,
    half,
    scene,
    options: [
      { card: scene.hand[put] as string },
      { card: scene.hand[1 - put] as string },
    ],
    bounds,
  };
}

/** 화투 공용 묶음 검사에 넘기는 셋 */
export const lastSelector: GroupRules<YakScene, Move, LastConcept> = {
  perConcept: lastPerConcept,
  lessonOf: () => LAST_LESSON_ID,
  lessonTarget: () => LAST_SELECT.quota.reduce((n, q) => n + q.count, 0),
  shortcutHits: lastShortcutHits,
  naiveAllRight: lastNaiveAllRight,
  conceptGroups: true,
  slotSeed: lastSlotSeed,
};

const putCard = (c: LastCandidate): 0 | 1 =>
  c.scene.hand[0] === c.options[0]?.card ? 0 : 1;
/** 「바닥에 둘 때」와 반대로 놓는 문제인가 */
export const isAgainst = (c: LastCandidate) =>
  againstFloorLesson(c.scene, putCard(c));
/** 남길 카드로 약을 이룰 수 있는 사람이 남뿐인가(내 약이 아니라 남의 약을 막는 문제) */
export const blocksOnly = (c: LastCandidate) => {
  const makers = yakMakers(c.scene, c.options[1]?.card as string);
  return makers.length > 0 && makers.every((m) => m.seat !== ME);
};

/**
 * 섞은 후보에서 자리(`LAST_SELECT.quota`)를 채운 조합을 하나씩 보며, 갈래가 고루 들고(앞 단원과 반대로 놓는 문제, 남의 약만 막는
 * 문제와 내 약을 이루는 문제) 화투 공용 묶음 검사와 정답 화면 자리를 지나는 첫 조합을 낸다. 씨앗이 정해져 있어 결정적이다
 */
export function selectLast(
  pool: readonly LastCandidate[],
  log?: (line: string) => void,
): LastPicked[] | null {
  const rng = createRng(LAST_SELECT.seedStart);
  const good = (cs: readonly LastCandidate[]) =>
    groupFaults(
      cs.map((c) => ({ ...c, at: 0 })),
      lastSelector,
      false,
    ).length === 0;
  // 개념마다 따로 그 개념 묶음의 기준을 지나는 조합을 모은 다음, 셋을 이어 단원 묶음을 본다
  const groups = LAST_CONCEPTS.map((concept) => {
    const found: LastCandidate[][] = [];
    const own = pool.filter((c) => c.concept === concept);
    for (let t = 0; t < LAST_SELECT.tries; t++) {
      if (found.length === LAST_SELECT.groups) break;
      const mixed = shuffleInPlace(rng, [...own]);
      const picked = LAST_SELECT.quota
        .filter((q) => q.concept === concept)
        .flatMap((q) =>
          mixed
            .filter(
              (c) =>
                playersOf(c.scene) === q.players &&
                (q.half === undefined || c.half === q.half),
            )
            .slice(0, q.count),
        );
      if (concept === "both" && !picked.some(isAgainst)) continue;
      if (concept === "yak") {
        const blocks = picked.filter(blocksOnly).length;
        if (blocks === 0 || blocks === picked.length) continue;
      }
      if (good(picked)) found.push(picked);
    }
    log?.(`${concept}: 후보 ${own.length}개, 묶음 ${found.length}개`);
    return found;
  });
  const [ms = [], ys = [], bs = []] = groups;
  for (const m of ms)
    for (const y of ys)
      for (const b of bs) {
        const members = shuffleInPlace(rng, [...m, ...y, ...b]);
        const slots = lessonSlots(LAST_LESSON_ID, members, lastSelector);
        if (slots)
          return members.map((c, i) => ({ ...c, at: slots[i] as number }));
      }
  return null;
}
