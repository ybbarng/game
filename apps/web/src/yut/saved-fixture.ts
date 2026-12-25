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

/**
 * 화면 시험이 쓰는 혼자 하기 이어하기 저장본. 엔진을 직접 부르므로 `e2e/`가 아니라 여기 둔다(`e2e/`의 도우미가 부르면 윷
 * 엔진을 바꿀 때 화면 시험이 모두 돈다, `scripts/affected-e2e.mjs`)
 */

interface Logged {
  seat: number;
  action: Action;
  bot?: true;
}

/** 정해진 재료로 만든 이 자리의 다음 행동. 말은 늘 처음 고를 수 있는 것을 옮긴다 */
function nextOf(state: YutState, seat: number): Action {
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
      return { type: "throw", seal: derivedThrow(key, state.throwCount).seal };
    default: {
      const [move] = legalMoves(state);
      if (!move) throw new Error("움직일 말이 없다");
      return { type: "move", value: move.value, from: move.from };
    }
  }
}

/** 마지막 자리의 컴퓨터가 다음 한 수로 이기고 그 밖에 둘 수가 없는 때까지 둔 기록. 다르게 끝나면 null */
function logBeforeLoss(rules: YutRules, seed: number): Logged[] | null {
  let { state } = createMatch(rules, seed);
  const log: Logged[] = [];
  while (state.phase !== "gameOver") {
    const seat = pendingSeats(state)[0] as number;
    const action = nextOf(state, seat);
    const result = step(state, seat, action);
    if (!result.ok) throw new Error(result.error);
    if (result.state.phase === "gameOver")
      return seat === rules.players - 1 &&
        sideOf(rules, seat) !== sideOf(rules, 0) &&
        legalMoves(state).length === 1
        ? log
        : null;
    log.push({ seat, action, ...(seat === 0 ? {} : { bot: true as const }) });
    state = result.state;
  }
  return null;
}

/** 이어하면 마지막 자리의 컴퓨터가 남은 말을 내 곧바로 지는 저장본. 개인 시간이 없는 규칙만 받는다 */
export function savedBeforeLoss(rules: YutRules): string {
  for (let seed = 1; seed < 200; seed++) {
    const log = logBeforeLoss(rules, seed);
    if (log)
      return JSON.stringify({
        version: 1,
        level: 0,
        rules,
        seed,
        humanSeat: 0,
        log,
      });
  }
  throw new Error("맞는 판이 없다");
}
