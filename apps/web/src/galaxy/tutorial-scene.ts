import {
  BOARD_SIZE,
  boardOfSky,
  createGalaxyScenario,
  DEFAULT_SKY,
  type GalaxyBoard,
  type GalaxyRules,
  type GalaxyState,
  NUMBERS,
  type ScenarioStar,
  STANDARD_RULES,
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
   * 실전 판 장면: 제철 하늘과 달의 길을 켠 기본 판의 몇째 차례인가(1부터). 계절과 달 자리는 이 값으로 정한다
   * (둘이서, 내가 먼저 하는 판이라 달은 차례마다 한 칸씩 돌아 내 차례에는 짝수 칸만큼 가 있다)
   */
  round?: number;
  /** 실전 판 장면에 유성우의 밤 옵션을 켠다(마지막 두 차례에만 이용료가 2배) */
  meteor?: boolean;
}

/** 배우기 판: 둘이서(나와 입문 컴퓨터), 기본 판, 제철 하늘은 끈다(이용료 계산을 단순하게) */
export const GALAXY_TUTORIAL_RULES = {
  ...STANDARD_RULES,
  players: 2 as const,
  seasonal: false,
  moon: false,
};

/** 실전 판 장면(`round`가 있는 장면)의 규칙: 둘이서 기본 판, 제철 하늘·달의 길을 켠다 */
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
  if (scene.round === undefined) return GALAXY_TUTORIAL_RULES;
  return { ...GALAXY_SKY_RULES, meteor: scene.meteor ?? false };
}

/** 실전 판 장면의 달 자리: 판 처음 자리에서 지난 차례 수만큼(둘이서, 내가 먼저) */
export function moonOfRound(round: number): number {
  const players = GALAXY_SKY_RULES.players;
  return (NUMBERS.moonStart + players * (round - 1)) % BOARD_SIZE;
}

/** 장면으로 만든 상태(나는 0번 자리, 차례는 나) */
export function sceneState(
  scene: BoardScene,
  extra: { deck?: number[] } = {},
): GalaxyState {
  return createGalaxyScenario({
    board: TUTORIAL_BOARD,
    rules: sceneRules(scene),
    ...(scene.positions ? { positions: scene.positions } : {}),
    ...(scene.cash ? { cash: scene.cash } : {}),
    ...(scene.stars ? { stars: scene.stars } : {}),
    ...(scene.jailed ? { jailed: scene.jailed } : {}),
    ...(scene.round !== undefined
      ? { round: scene.round, moon: moonOfRound(scene.round) }
      : {}),
    ...(extra.deck ? { deck: extra.deck } : {}),
  });
}

/** 별 목록 → 장면의 별(주인 `owner`, 기본은 나) */
export const starsOf = (owner: number, ...ids: string[]): ScenarioStar[] =>
  ids.map((id) => ({ square: squareOfStar(id), owner }));

/** 내 별 목록 → 장면의 별 */
export const mine = (...ids: string[]): ScenarioStar[] => starsOf(0, ...ids);
