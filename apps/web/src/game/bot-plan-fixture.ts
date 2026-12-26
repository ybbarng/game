import { createHash } from "node:crypto";

import { STANDARD_RULES as BADUK_RULES } from "@game/baduk-engine";
import { STANDARD_RULES as BASEBALL_RULES } from "@game/baseball-engine";
import { STANDARD_RULES as CHESS_RULES } from "@game/chess-engine";
import { STANDARD_RULES as GALAXY_RULES } from "@game/galaxy-engine";
import { MATGO_RULES } from "@game/gostop-engine";
import { heartsIntermediateBot } from "@game/hearts-ai";
import { type HeartsRules, WINDOWS_RULES } from "@game/hearts-engine";
import { STANDARD_RULES as JANGGI_RULES } from "@game/janggi-engine";
import {
  type Action,
  type Card,
  createMatch,
  createRng,
  createScenario,
  type FriendDeclaration,
  type Goal,
  type MatchState,
  presetRules,
  step,
} from "@game/mighty-engine";
import { STANDARD_RULES as MINHWATU_RULES } from "@game/minhwatu-engine";
import { STANDARD_RULES as NYRONGPPONG_RULES } from "@game/nyrongppong-engine";
import { STANDARD_RULES as OMOK_RULES } from "@game/omok-engine";
import { STANDARD_ONECARD_RULES } from "@game/onecard-engine";
import {
  createYutScenario,
  type Position,
  type ThrowValue,
  HOME as YUT_HOME,
  STANDARD_RULES as YUT_RULES,
  travel as yutTravel,
} from "@game/yut-engine";
import { expect } from "vitest";

import { badukKit } from "../baduk/kit";
import { baseballKit } from "../baseball/kit";
import { chessKit } from "../chess/kit";
import { galaxyKit } from "../galaxy/kit";
import { gostopKit } from "../gostop/kit";
import { heartsKit } from "../hearts/kit";
import { janggiKit } from "../janggi/kit";
import { minhwatuKit } from "../minhwatu/kit";
import { nyrongppongKit } from "../nyrongppong/kit";
import { omokKit } from "../omok/kit";
import { onecardKit } from "../onecard/kit";
import { yutKit } from "../yut/kit";
import { botPlanOf, type GameKit } from "./kit";
import { mightyKit } from "./mighty-kit";

/**
 * 컴퓨터 계획 판 번호(`GameKit.botPlan`)를 올리는 것을 잊지 않게 하는 지문(docs/07 「컴퓨터 계획 판 번호」).
 *
 * 정해진 씨앗으로 판을 두어 가며 걸음마다 온라인 방이 쓰는 단계 컴퓨터들이 그 자리에서 둘 수를 모아 해시한다.
 * 컴퓨터 판단이 바뀌면 지문이 바뀌고, 그 게임의 지금 번호에 남긴 지문과 달라 시험이 실패한다. 그때는
 * ① 그 게임 `botPlan`을 하나 올리고 ② 아래 `PRINTS`에 새 번호와 새 지문을 **한 줄 더한다**(옛 줄은 고치지 않는다).
 * 컴퓨터 판단은 그대로인데 지문만 바뀌었다면(이 파일의 씨앗·걸음 수를 바꾼 경우) 모든 줄을 새로 잰다.
 *
 * 표본이라 드문 국면만 바꾸는 고침은 지문이 그대로일 수 있다. 컴퓨터를 고친 PR은 지문이 바뀌는지 보고, 그대로면
 * 그 국면이 나오도록 `steps`를 늘린다. 걸음을 늘려도 나오지 않으면 그 국면을 `scenes`에 둔다(윷은 6000걸음에도
 * 갈리지 않아 장면을 뒀다, 2026-12-09). 판 수만 쓰는 컴퓨터만 둔다(시계를 보는 컴퓨터는 온라인 방에서 쓰지 않는다)
 */
export const PRINTS: Readonly<
  Record<string, Readonly<Record<number, string>>>
> = {
  // 2: 조커콜 가리기(PR #321, 2026-11-17) · 3: 둘이 하는 판의 공약과 요령(2026-12-24). 다섯 명 판만 두면 2와 3이 같아
  // (b95fc6345c0bdcd9) 장면(`scenes`)을 더하고 1과 2도 그때의 컴퓨터로 새로 쟀다 ·
  // 4: 야당은 첫 턴에 조커를 버리지 않고, 3마·4마의 덱을 세고, 둘이 하는 판에서 부를 만한 패를 못 찾으면 가장
  // 가까운 패로 추측(2026-12-25). 장면 셋을 더하고 1~3도 그때의 컴퓨터로 새로 쟀다 ·
  // 5: 먼저 드러난 프렌드가 아직 쥔 프렌드 카드를 남의 손에 두지 않고, 점수를 땄는데 드러나지 않은 사람에게도 두지 않음
  // (2026-12-26). 장면을 더하지 않으면 4와 같아(1e816349c99125dc) 경기 5마 장면 둘을 더하고 1~4도 그때의 컴퓨터로 새로 쟀다 ·
  // 6: 드러나지 않은 프렌드의 카드를 묻은 카드로 추측하지 않고, 낸 카드로 알아내는 것을 엔진의 규칙에 맞춤(2026-12-26). 앞의 것이
  // 다섯 명 판에서 자주 갈려 장면을 더하지 않았다. 뒤의 것만으로는 지문이 달라지지 않는다
  mighty: {
    1: "05af48f116e5bd5e",
    2: "19db18587ab3bd2c",
    3: "4c993ae320b82624",
    4: "ab720ccbb96c9c61",
    5: "b95282968fbb2653",
    6: "233cb18f3887e25c",
  },
  // 2: 고수가 문 슛이 없는 규칙에서는 막지 않고, ◆J 옵션에서는 벌점 카드만 보고 막음(2026-12-23). 기본 규칙만 두면
  // 1과 2가 같아(ec73feddd42ca178) 장면(`scenes`)을 더하고 1도 새로 쟀다
  hearts: { 1: "0cb0be9ff8383753", 2: "cb0d13accce10626" },
  chess: { 1: "e92c3bbdf283ff79" },
  janggi: { 1: "11865a0ffd88dfbd" },
  omok: { 1: "e2719c82992f851d" },
  baduk: { 1: "86daaeceb8991321" },
  baseball: { 1: "d3ab961bcf234a58" },
  gostop: { 1: "99a869877fba3225" },
  minhwatu: { 1: "717685201ecc148f" },
  nyrongppong: { 1: "6dca13589bca4733" },
  // 2: 남은 평균 던지기를 지나온 길까지 셈(PR #604, 2026-12-09). 이때 장면(`scenes`)을 더해 지문 꼴이 바뀌어 1도 새로 쟀다
  // (장면 없이 600걸음만 둔 옛 지문 b9685dfb22fcb9c5는 1과 2가 같아 이 고침을 잡지 못했다)
  yut: { 1: "010a78e7f76f1ce3", 2: "156ef5ba4f7f74c5" },
  galaxy: { 1: "0f1c70be791ff78d" },
  onecard: { 1: "b6c7e2fa78cad443" },
};

// biome-ignore lint/suspicious/noExplicitAny: 게임마다 모양이 다르다
type AnyKit = GameKit<any, any, any, any, any, any>;

export interface PlanCase {
  kit: AnyKit;
  rules: unknown;
  /** 온라인 방이 쓰는 단계(판 끝에 다시 계산하는 컴퓨터). 첫 단계가 판을 이끈다 */
  levels: number[];
  /** 첫 단계 밖의 단계를 몇 걸음째마다 물어볼까(생각이 긴 컴퓨터는 듬성듬성, 없으면 걸음마다) */
  every?: Record<number, number>;
  /** 모두 몇 걸음 둘까(게임이 끝나면 다음 씨앗으로 새 게임, 없으면 600) */
  steps?: number;
  /**
   * 판을 두어서는 좀처럼 나오지 않는 국면(엔진 상태). 걸음을 다 둔 뒤 장면마다 온라인 방 단계 컴퓨터의 수를 더 모은다.
   * 걸음 수를 늘려도 지문이 갈리지 않는 고침을 잡으려고 둔다(윷 지나온 길, 2026-12-09)
   */
  scenes?: () => unknown[];
}

/**
 * 마이티: 지문을 재는 판은 표준 5마라, 다른 인원과 다른 규칙에서만 갈리는 국면을 둔다. 컴퓨터에 묻지 않고 만들어 컴퓨터를
 * 고쳐도 같은 국면이다.
 * - 둘이 하는 판: 처음 부르는 사람의 공약, 상대가 높이 부른 뒤의 공약, 당선된 뒤의 바닥 카드 교환
 * - 둘이 하는 판: 조커콜 카드로 상대의 조커를 부를 수 있는 선
 * - 세 명이 하는 판: 기루다를 다 쥔 주공의 선
 * - 첫 턴에 조커를 낼 수 있는 방: 조커콜에 끌려 나올 수 있는 야당
 * - 프렌드가 점수를 따면 드러나는 방: 드러난 프렌드가 프렌드 카드를 아직 쥔 턴의 주공, 야당이 점수를 땄는데 드러나지 않은 턴의 주공
 */
function mightyScenes(): unknown[] {
  const rules = presetRules("standard2");
  const act = (state: MatchState, action: Action): MatchState => {
    const result = step(state, state.round.turn as number, action);
    if (!result.ok) throw new Error(`마이티 장면: ${result.error}`);
    return result.state;
  };
  let { state } = createMatch({ rules, seed: 20261224 });
  while (state.round.phase === "pick")
    state = act(state, { type: "pick", index: 0 });
  const election = state;
  state = act(state, { type: "bid", goal: { kiruda: "S", score: 9 } });
  const exchange = act(state, { type: "pass" });
  const jokerCall = createScenario({
    rules,
    phase: "play",
    declarer: 0,
    goal: { kiruda: "H", score: 9 },
    hands: [
      ["C3", "H9", "H5", "D7", "S4", "S6"],
      ["JK", "HQ", "C9", "D2", "D8", "S9"],
    ],
    trickIndex: 7,
  });
  // 여덟 장뿐인 기루다를 다 쥔 3마 주공의 선
  const allKiruda = createScenario({
    rules: presetRules("standard3"),
    phase: "play",
    declarer: 0,
    goal: { kiruda: "H", score: 13 },
    leader: 0,
    hands: [
      ["HA", "HK", "HQ", "HJ", "H10", "H9", "H8", "H3", "D8", "D9"],
      ["SA", "SK", "SQ", "SJ", "S10", "S9", "S8", "S3", "C8", "C9"],
      ["CA", "CK", "CQ", "CJ", "C10", "C3", "DQ", "DJ", "D10", "D3"],
    ],
    trickIndex: 0,
    discarded: ["DA", "DK", "JK"],
  });
  // 주공이 ♣A를 프렌드로 부른 판의 첫 턴에 조커를 쥔 야당
  let foeJoker = createScenario({
    rules: { ...presetRules("standard5"), jokerInFirstTrick: true },
    phase: "play",
    declarer: 0,
    goal: { kiruda: "H", score: 13 },
    friend: { kind: "card", card: "CA" },
    leader: 0,
    trickIndex: 0,
    hands: [
      ["HA", "HK", "HQ", "HJ", "H10", "DA", "DK", "C3", "S5", "S4"],
      ["CA", "CK", "C9", "C8", "S2", "S3", "S6", "S7", "H2", "H3"],
      ["JK", "D3", "D4", "D5", "CQ", "CJ", "S8", "S9", "H4", "H5"],
      ["D6", "D7", "D8", "D9", "C4", "C5", "SA", "SQ", "H6", "H7"],
      ["D10", "DJ", "DQ", "D2", "C6", "C7", "SJ", "S10", "H8", "H9"],
    ],
    discarded: ["SK", "C2", "C10"],
  });
  for (const card of ["DA", "S2"] as const)
    foeJoker = act(foeJoker, { type: "play", card });
  // 상대가 노기루다로 높이 불러, 그런 패를 찾기 어려운 공약 차례
  const highBid = act(election, {
    type: "bid",
    goal: { kiruda: "NT", score: 10 },
  });
  return [
    election,
    exchange,
    jokerCall,
    allKiruda,
    foeJoker,
    highBid,
    revealedFriend(),
    scoredFoe(),
  ];
}

/** 프렌드가 점수를 따면 드러나는 경기 5마에서 첫 턴부터 그 카드들을 차례로 낸 뒤 주공이 낼 차례 */
function gyeonggiScene(
  scene: {
    declarer: number;
    goal: Goal;
    friend: FriendDeclaration;
    hands: Card[][];
    discarded: Card[];
  },
  cards: readonly Card[],
  friendRevealed: boolean,
): MatchState {
  let state = createScenario({
    ...scene,
    rules: presetRules("gyeonggi5"),
    phase: "play",
    trickIndex: 0,
  });
  for (const card of cards) {
    const seat = state.round.turn as number;
    const result = step(state, seat, { type: "play", card });
    if (!result.ok) throw new Error(`마이티 장면 ${card}: ${result.error}`);
    state = result.state;
  }
  const { round } = state;
  if (round.friendRevealed !== friendRevealed || round.turn !== scene.declarer)
    throw new Error("마이티 장면: 생각한 주공 차례가 아니다");
  return state;
}

/**
 * 야당(1번)이 첫 턴에 ♠3으로 간을 쳐 점수를 땄는데 드러나지 않은 뒤 선으로 ◆6을 냈다. 그 사람에게 마이티(◆A)가 없는 것을 알면
 * 고수의 수가 달라진다
 */
const scoredFoe = () =>
  gyeonggiScene(
    {
      declarer: 3,
      goal: { kiruda: "S", score: 13 },
      friend: { kind: "card", card: "DA" },
      hands: [
        ["D7", "CA", "C8", "S8", "H4", "SJ", "S7", "C10", "H2", "S10"],
        ["CJ", "D6", "JK", "SK", "C6", "S4", "DJ", "C2", "S3", "C3"],
        ["CQ", "D5", "H5", "D4", "HK", "H6", "D3", "D9", "D2", "HQ"],
        ["C9", "SA", "S6", "S2", "S9", "HJ", "HA", "SQ", "CK", "H8"],
        ["DQ", "C5", "S5", "C4", "C7", "H9", "H10", "DA", "H7", "D10"],
      ],
      discarded: ["D8", "DK", "H3"],
    },
    ["HA", "H7", "H2", "S3", "H5", "D6", "D9"],
    false,
  );

/** 마이티(◆A) 프렌드(4번)가 첫 턴에 조커로 드러난 뒤 선으로 ♠9를 냈다. 프렌드에게 마이티가 있는 것을 알면 고수의 수가 달라진다 */
const revealedFriend = () =>
  gyeonggiScene(
    {
      declarer: 1,
      goal: { kiruda: "S", score: 13 },
      friend: { kind: "card", card: "DA" },
      hands: [
        ["D6", "C3", "D4", "DJ", "S7", "DK", "D3", "H8", "CQ", "S6"],
        ["SQ", "CA", "SA", "S2", "S5", "HA", "S4", "S10", "SJ", "C7"],
        ["C10", "C6", "H3", "C2", "HK", "D5", "HQ", "D8", "H7", "H10"],
        ["H9", "SK", "S8", "C9", "C4", "D7", "C8", "H5", "C5", "CJ"],
        ["CK", "DA", "H2", "S9", "HJ", "S3", "JK", "H6", "D9", "H4"],
      ],
      discarded: ["D10", "D2", "DQ"],
    },
    ["CA", "C2", "C4", "JK", "C3", "S9", "S6"],
    true,
  );

/** 윷: 4번 칸 말과 뒷모 지름길로 와 방에 선 말, 모은 결과 걸. 방 말의 지나온 길로 남은 던지기를 재야 중수가 4번 칸 말을 민다 */
function yutScenes(): unknown[] {
  const arrive = (via: ThrowValue[]): Position => {
    let pos: Position = { point: YUT_HOME, trail: [] };
    for (const v of via) {
      const moved = yutTravel(pos, v, YUT_RULES.landOnHome);
      if (!moved || moved.finished) throw new Error("윷 장면 길이 틀렸다");
      pos = moved.to;
    }
    return pos;
  };
  const four = arrive([4]);
  const center = arrive([4, 4, 2, 3]);
  return [
    createYutScenario({
      pieces: [
        { side: 0, point: four.point, trail: four.trail },
        { side: 0, point: center.point, trail: center.trail },
      ],
      pending: [3],
    }),
  ];
}

/**
 * 하트: 기본 규칙 판에서는 나오지 않는 옵션 규칙 두 국면. 고수가 카드를 낼 차례다.
 * - 문 슛이 없는 규칙에서 한 사람이 혼자 14점을 먹었다(막을 것이 없다)
 * - ◆J 규칙에서 한 사람이 ◆J와 하트 두 장(−8점), 다른 사람이 17점을 먹었다(문 슛은 이미 깨졌다)
 */
function heartsScenes(): unknown[] {
  const at = (rules: HeartsRules, seed: number, steps: number) => {
    let { state } = heartsKit.createMatch(rules, seed);
    for (let i = 0; i < steps; i++) {
      const seat = heartsKit.pendingSeats(state)[0] as number;
      const view = heartsKit.viewOf(state, seat);
      const result = heartsKit.step(
        state,
        seat,
        heartsIntermediateBot.decide(view, createRng(i)),
      );
      if (!result.ok) throw new Error(`하트 장면: ${i}번째 수가 틀렸다`);
      state = result.state;
    }
    return state;
  };
  const offRules: HeartsRules = { ...WINDOWS_RULES, moon: "off" };
  const jackRules: HeartsRules = { ...WINDOWS_RULES, jackOfDiamonds: true };
  const scenes = [
    { state: at(offRules, 16, 24), points: [0, 0, 0, 14] },
    { state: at(jackRules, 27, 35), points: [-8, 0, 0, 17] },
  ];
  // 중수나 난수가 바뀌면 같은 씨앗·걸음이 다른 국면이 된다. 그때 새 지문만 적고 넘어가지 않게 멈춘다
  for (const [i, { state, points }] of scenes.entries()) {
    const seat = heartsKit.pendingSeats(state)[0] as number;
    const view = heartsKit.viewOf(state, seat);
    const taken = [...view.takenPoints].sort((a, b) => a - b);
    if (view.decision?.kind !== "play" || taken.join() !== points.join())
      throw new Error(
        `하트 장면 ${i + 1}: 먹은 점수가 ${taken.join()}이다. ${points.join()}인 국면의 씨앗과 걸음을 새로 찾는다`,
      );
  }
  return scenes.map(({ state }) => state);
}

/** 카드 게임(온라인 방이 고른 단계를 쓰는 마이티·하트는 세 단계 모두) */
export const CARD_CASES: PlanCase[] = [
  {
    kit: mightyKit,
    rules: presetRules("standard5"),
    levels: [0, 1, 2],
    every: { 2: 150 },
    steps: 3000,
    scenes: mightyScenes,
  },
  {
    kit: heartsKit,
    rules: WINDOWS_RULES,
    levels: [0, 1, 2],
    every: { 2: 40 },
    steps: 1000,
    scenes: heartsScenes,
  },
  { kit: gostopKit, rules: MATGO_RULES, levels: [1] },
  { kit: minhwatuKit, rules: MINHWATU_RULES, levels: [1] },
  { kit: nyrongppongKit, rules: NYRONGPPONG_RULES, levels: [1] },
  { kit: onecardKit, rules: STANDARD_ONECARD_RULES, levels: [1] },
];

/** 판 게임(온라인 방은 중수 하나, `RoomScreen`의 `boardRoom`) */
export const BOARD_CASES: PlanCase[] = [
  { kit: chessKit, rules: CHESS_RULES, levels: [1], steps: 40 },
  { kit: janggiKit, rules: JANGGI_RULES, levels: [1], steps: 30 },
  { kit: omokKit, rules: OMOK_RULES, levels: [1], steps: 120 },
  { kit: badukKit, rules: BADUK_RULES, levels: [1], steps: 4 },
  { kit: baseballKit, rules: BASEBALL_RULES, levels: [1] },
  { kit: yutKit, rules: YUT_RULES, levels: [1], scenes: yutScenes },
  { kit: galaxyKit, rules: GALAXY_RULES, levels: [1] },
];

/**
 * 판 게임 지문은 무거워서(바둑 한 수 약 0.1초 등) 시험 파일 둘로 나눠 동시에 돈다. 묶음마다 게임 id.
 * `bot-plan-board.test.ts`가 첫 묶음, `bot-plan-board-b.test.ts`가 둘째 묶음을 보고, 모든 판 게임이
 * 한 묶음에만 드는지는 `bot-plan-board.test.ts` 「판 게임은 모두 한 시험 파일에서만 지문을 잰다」가 본다
 */
export const BOARD_GROUPS: readonly (readonly string[])[] = [
  ["chess", "janggi", "omok"],
  ["baduk", "baseball", "yut", "galaxy"],
];

/** 묶음 하나의 판 게임 경우들(묶음 차례대로) */
export function boardGroup(index: number): PlanCase[] {
  const ids = BOARD_GROUPS[index] ?? [];
  return BOARD_CASES.filter((c) => ids.includes(c.kit.id));
}

/** 지문 하나(16자리) */
export function fingerprint({
  kit,
  rules,
  levels,
  every = {},
  steps = 600,
  scenes,
}: PlanCase): string {
  const bots = levels.map((l) => kit.botFor?.(l));
  if (bots.some((b) => !b)) throw new Error(`${kit.id}: 컴퓨터가 없다`);
  const hash = createHash("sha256");
  let seed = 20261117;
  let { state } = kit.createMatch(rules, seed);
  let moved = false;
  const next = () => {
    if (!moved) throw new Error(`${kit.id}: 한 수도 두지 못하고 끝났다`);
    seed++;
    state = kit.createMatch(rules, seed).state;
    moved = false;
  };
  for (let i = 0; i < steps; i++) {
    let seat = kit.pendingSeats(state)[0];
    let action: unknown;
    if (seat === undefined) {
      const auto = kit.autoAction?.(state, i);
      if (!auto) {
        next();
        continue;
      }
      seat = auto.seat;
      action = auto.action;
    } else {
      const view = kit.viewOf(state, seat);
      if (kit.isOver(view)) {
        next();
        continue;
      }
      // 첫 단계는 걸음마다 묻고 그 수로 둔다. 생각이 긴 단계는 `every` 걸음마다
      for (const [b, bot] of bots.entries()) {
        if (b > 0 && i % (every[levels[b] as number] ?? 1) !== 0) continue;
        const decided = bot?.decide(view, createRng(i));
        if (b === 0) action = decided;
        hash.update(`${i}:${levels[b]}:${JSON.stringify(decided)}\n`);
      }
    }
    const result = kit.step(state, seat, action);
    if (!result.ok)
      throw new Error(`${kit.id}: ${i}번째 수를 엔진이 받지 않았다`);
    state = result.state;
    moved = true;
  }
  for (const [j, scene] of (scenes?.() ?? []).entries()) {
    const seat = kit.pendingSeats(scene)[0];
    if (seat === undefined)
      throw new Error(`${kit.id}: ${j}번 장면에 둘 사람이 없다`);
    const view = kit.viewOf(scene, seat);
    for (const [b, bot] of bots.entries())
      hash.update(
        `scene${j}:${levels[b]}:${JSON.stringify(bot?.decide(view, createRng(j)))}\n`,
      );
  }
  return hash.digest("hex").slice(0, 16);
}

/** 그 게임의 지금 번호에 남긴 지문과 맞는가 */
export function expectPlanPrint(c: PlanCase): void {
  const plan = botPlanOf(c.kit);
  const print = fingerprint(c);
  const known = PRINTS[c.kit.id]?.[plan];
  const hint =
    known === undefined
      ? `PRINTS의 ${c.kit.id}에 ${plan}: "${print}"를 더한다`
      : `컴퓨터 판단을 바꿨으면 botPlan을 ${plan + 1}(으)로 올리고 PRINTS에 ${plan + 1}: "${print}"를 더한다`;
  expect(
    { plan, print },
    `${c.kit.id} 컴퓨터 지문이 번호 ${plan}에 남긴 것과 다르다. ${hint}(bot-plan-fixture.ts 설명)`,
  ).toEqual({ plan, print: known });
}
