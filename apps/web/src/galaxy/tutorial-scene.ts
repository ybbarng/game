import {
  BOARD_SIZE,
  boardOfSky,
  createGalaxyScenario,
  DEFAULT_SKY,
  type GalaxyBoard,
  type GalaxyRules,
  type GalaxyState,
  meteorFor,
  NUMBERS,
  type ScenarioStar,
  STANDARD_RULES,
  seasonFor,
} from "@game/galaxy-engine";

/*
 * 은하 한 바퀴 배우기의 판 장면(설명·퀴즈 그림과 미션 시작 상태). 단원 자료(`tutorial.ts`)와
 * 이용료·자산 퀴즈(`tutorial-rent.ts`)가 함께 쓴다.
 */

/** 판 그림 장면(미션도 이것). 적지 않은 것은 새 판과 같다 */
export interface BoardScene {
  kind: "board";
  positions?: number[];
  cash?: number[];
  stars?: ScenarioStar[];
  jailed?: number[];
  /** 미션: 굴림 눈을 차례로(누가 굴리든) */
  dice?: [number, number][];
  /** 그림 아래 보일 공문 번호 */
  card?: number;
  /** 판에서 테두리로 짚어 줄 칸 */
  marked?: number[];
  /**
   * 몇째 차례인가(1부터, 적지 않으면 1). 내가 먼저 하는 판의 내 차례라 모든 자리가 (이 값 − 1)차례를 마쳤다.
   * 별을 가진 사람이 있으면 차례가 지나야 하므로 2 이상이다(시험이 본다)
   */
  round?: number;
  /**
   * 제철 판 장면: 제철 하늘과 달의 길을 켠 기본 판. 계절과 달 자리는 `round`로 정한다
   * (달은 누구든 차례를 마칠 때마다 한 칸씩 돈다, `sceneMoon`)
   */
  sky?: boolean;
  /** 제철 판 장면에 유성우의 밤을 켠다(마지막 두 차례에만 이용료가 2배) */
  meteor?: boolean;
  /**
   * 몇이서 하는 판인가(적지 않으면 둘, 나와 컴퓨터). 넷이면 나와 컴퓨터 셋이 하는 기본 판(20차례)이고,
   * 전략 단원(「무엇을 살까」·「언제 올릴까」)이 기본 4인 판으로 셈한다
   */
  players?: 2 | 4;
  /**
   * 내가 돌림의 마지막 자리다(판의 첫 차례는 내 다음 자리). 「판 끝 셈」 장면이 쓴다: 마지막 차례(`round`가 판의 차례 수)에
   * 내 차례를 마치면 판이 끝나, 내 뒤로 아무도 굴리지 않는다
   */
  last?: boolean;
  /** 미션 상대 컴퓨터 단계(`GALAXY_BOTS` 차례, 적지 않으면 입문). 「막기」 미션은 고수와 둔다 */
  bot?: number;
}

/** 배우기 판: 둘이서(나와 입문 컴퓨터), 기본 판, 제철 하늘은 끈다(이용료 계산을 단순하게) */
export const GALAXY_TUTORIAL_RULES = {
  ...STANDARD_RULES,
  players: 2 as const,
  seasonal: false,
  moon: false,
};

/** 제철 판 장면(`sky`)의 규칙: 둘이서 기본 판, 제철 하늘·달의 길을 켠다 */
export const GALAXY_SKY_RULES = {
  ...GALAXY_TUTORIAL_RULES,
  seasonal: true,
  moon: true,
};

/** 배우기 판(사계절 하늘) */
export const TUTORIAL_BOARD: GalaxyBoard = boardOfSky(DEFAULT_SKY);

/** 별 id → 칸 */
export function squareOfStar(id: string): number {
  const sq = TUTORIAL_BOARD.squares.find((s) => s.star?.star.id === id);
  if (!sq) throw new Error(`판에 없는 별 ${id}`);
  return sq.index;
}

/** 별 id → 칸의 별(값·별자리 번호 포함) */
export function boardStar(id: string) {
  const sq = TUTORIAL_BOARD.squares[squareOfStar(id)];
  if (!sq?.star) throw new Error(`판에 없는 별 ${id}`);
  return sq.star;
}

/** 별자리 IAU 약어 → 판 위 별자리 */
export function boardGroup(id: string) {
  const g = TUTORIAL_BOARD.groups.find((x) => x.id === id);
  if (!g) throw new Error(`판에 없는 별자리 ${id}`);
  return g;
}

/** 장면의 규칙 */
export function sceneRules(scene: BoardScene): GalaxyRules {
  const base: GalaxyRules = !scene.sky
    ? GALAXY_TUTORIAL_RULES
    : { ...GALAXY_SKY_RULES, meteor: scene.meteor ?? false };
  return scene.players === 4 ? { ...base, players: 4 } : base;
}

/** 제철 판 장면의 달 자리: 판 처음 자리에서 지난 차례 수만큼(내가 먼저, 적지 않으면 둘이서) */
export function moonOfRound(
  round: number,
  players: number = GALAXY_SKY_RULES.players,
): number {
  return (NUMBERS.moonStart + players * (round - 1)) % BOARD_SIZE;
}

/**
 * 장면의 달 자리(제철 판 장면만, 아니면 null). 달은 누구든 차례를 마칠 때마다 한 칸 간다. 내가 돌림의 마지막 자리(`last`)면
 * 이번 돌림에 남들이 먼저 차례를 마쳐, 내가 먼저 하는 판보다 (사람 수 − 1)칸 더 가 있다
 */
export function sceneMoon(scene: BoardScene): number | null {
  if (!scene.sky) return null;
  const players = sceneRules(scene).players;
  const first = moonOfRound(scene.round ?? 1, players);
  return scene.last ? (first + players - 1) % BOARD_SIZE : first;
}

/** 장면으로 만든 상태(나는 0번 자리, 차례는 나) */
export function sceneState(
  scene: BoardScene,
  extra: { deck?: number[] } = {},
): GalaxyState {
  const moon = sceneMoon(scene);
  const state = createGalaxyScenario({
    board: TUTORIAL_BOARD,
    rules: sceneRules(scene),
    ...(scene.positions ? { positions: scene.positions } : {}),
    ...(scene.cash ? { cash: scene.cash } : {}),
    ...(scene.stars ? { stars: scene.stars } : {}),
    ...(scene.jailed ? { jailed: scene.jailed } : {}),
    ...(scene.round !== undefined ? { round: scene.round } : {}),
    ...(moon !== null ? { moon } : {}),
    ...(extra.deck ? { deck: extra.deck } : {}),
  });
  // 내가 마지막 자리면 판의 첫 차례는 내 다음 자리다(엔진은 차례가 첫 차례 자리로 돌아올 때 돌림을 센다)
  return scene.last
    ? { ...state, starter: 1 % sceneRules(scene).players }
    : state;
}

/** 이용료·자산·순위 셈에 드는 판 사실(엔진 `rentOf`·`assetsOf`·`standingsOf`가 읽는 칸만) */
export type SceneFacts = Pick<
  GalaxyState,
  "board" | "owners" | "levels" | "mortgaged" | "cash" | "out" | "season"
> & { meteor: boolean; moon: number | null };

/**
 * 장면의 판 사실. `sceneState`와 같은 값이지만 주사위 약속(해시)을 만들지 않아 가볍다.
 * 배우기 자료를 읽을 때 퀴즈 답을 셈하는 데 쓴다(`sceneState`는 한 번에 약 3ms, 시험이 두 값이 같은지 본다)
 */
export function sceneFacts(scene: BoardScene): SceneFacts {
  const rules = sceneRules(scene);
  const round = scene.round ?? 1;
  const owners = Array.from({ length: BOARD_SIZE }, () => -1);
  const levels = Array.from({ length: BOARD_SIZE }, () => 0);
  const mortgaged = Array.from({ length: BOARD_SIZE }, () => false);
  for (const s of scene.stars ?? []) {
    owners[s.square] = s.owner;
    levels[s.square] = s.level ?? 1;
    mortgaged[s.square] = s.mortgaged ?? false;
  }
  const seats = Array.from({ length: rules.players }, (_, s) => s);
  return {
    board: TUTORIAL_BOARD,
    owners,
    levels,
    mortgaged,
    cash: scene.cash
      ? [...scene.cash]
      : seats.map(() => NUMBERS.startFunds[rules.length]),
    out: seats.map(() => false),
    season: seasonFor(rules, round),
    meteor: meteorFor(rules, round),
    moon: sceneMoon(scene),
  };
}

/** 별 목록 → 장면의 별(주인 `owner`, 기본은 나) */
export const starsOf = (owner: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner }));

/** 내 별 목록 → 장면의 별 */
export const mine = (...ids: string[]): ScenarioStar[] => starsOf(0, ...ids);
