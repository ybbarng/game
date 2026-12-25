import {
  type Action,
  chainCommit,
  chainLink,
  createMatch,
  derivedSeed,
  derivedThrow,
  legalMoves,
  pendingSeats,
  sideOf,
  step,
  type YutRules,
  type YutState,
} from "@game/yut-engine";

interface Logged {
  seat: number;
  action: Action;
  bot?: true;
}

/** 던지는 사람마다 첫 던지기에 쓴 시간(ms). 「빠른 3분」의 기본 시간을 다 써 초읽기로 넘어간다 */
const FIRST_THROW_MS = 181_000;

/** 정해진 재료로 만든 이 자리의 다음 행동. 말은 늘 처음 고를 수 있는 것을 옮긴다 */
function nextOf(state: YutState, seat: number, thrown: boolean): Action {
  const key = state.keys[seat] as string;
  switch (state.phase) {
    case "commit":
      return {
        type: "commit",
        hash: chainCommit(derivedSeed(key, state.generation)),
      };
    case "reveal":
      return {
        type: "reveal",
        link: chainLink(
          derivedSeed(key, state.generation),
          (state.chains[seat]?.used ?? 0) + 1,
        ),
      };
    case "open": {
      const { gesture, salt } = derivedThrow(key, state.throwCount);
      return { type: "open", gesture, salt };
    }
    case "throw":
      return {
        type: "throw",
        seal: derivedThrow(key, state.throwCount).seal,
        ...(state.clocks ? { spent: thrown ? 0 : FIRST_THROW_MS } : {}),
      };
    default: {
      const [move] = legalMoves(state);
      if (!move) throw new Error("움직일 말이 없다");
      return {
        type: "move",
        value: move.value,
        from: move.from,
        ...(state.clocks ? { spent: 0 } : {}),
      };
    }
  }
}

/**
 * 혼자 하기 이어하기 저장본: 모두 두다가 `stop`이 참인 때에 멈춘 판. 참이 되기 전에 게임이 끝나면 null.
 * `ends`는 지금 차례가 움직이면 게임이 끝나는지다
 */
function savedAt(
  rules: YutRules,
  seed: number,
  stop: (state: YutState, ends: boolean) => boolean,
): string | null {
  let { state } = createMatch(rules, seed);
  const log: Logged[] = [];
  const thrown = new Set<number>();
  while (state.phase !== "gameOver") {
    const seat = pendingSeats(state)[0] as number;
    const action = nextOf(state, seat, thrown.has(seat));
    if (action.type === "throw") thrown.add(seat);
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(result.error);
    if (stop(state, result.state.phase === "gameOver"))
      return JSON.stringify({
        version: 1,
        level: 0,
        rules,
        seed,
        humanSeat: 0,
        log,
      });
    log.push({ seat, action, ...(seat === 0 ? {} : { bot: true as const }) });
    state = result.state;
  }
  return null;
}

/** 씨앗을 1부터 넣어 처음 맞는 저장본 */
function firstSaved(
  rules: YutRules,
  stop: (state: YutState, ends: boolean) => boolean,
): string {
  for (let seed = 1; seed < 200; seed++) {
    const saved = savedAt(rules, seed, stop);
    if (saved) return saved;
  }
  throw new Error("맞는 판이 없다");
}

/** 다음 한 수로 마지막 자리의 컴퓨터가 말을 모두 내는 판. 컴퓨터가 고를 수가 그것뿐이다 */
export const savedBeforeLoss = (rules: YutRules): string =>
  firstSaved(
    rules,
    (state, ends) =>
      ends &&
      state.turn === rules.players - 1 &&
      sideOf(rules, state.turn) !== sideOf(rules, 0) &&
      legalMoves(state).length === 1,
  );

/** 내가 던질 차례이고 모두 초읽기에 들어간 판 */
export const savedInByoyomi = (rules: YutRules): string =>
  firstSaved(
    rules,
    (state) =>
      state.phase === "throw" &&
      state.turn === 0 &&
      (state.clocks ?? []).every((clock) => clock.main === 0),
  );
