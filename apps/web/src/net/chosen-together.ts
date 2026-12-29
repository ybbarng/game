/** 여럿이 차례 없이 함께 고르는 행동: 판 끝의 「다음 판」과 하트의 카드 넘기기 */
type Kind = "continue" | "pass";

export const CONTINUE = { type: "continue" } as const;

/** 함께 고르는 행동이면 그 종류. 넘길 카드가 없는 `pass`는 차례에 따라 두는 패스다(마이티 공약, 나이롱뽕 응답 창) */
export function kindOf(action: unknown): Kind | null {
  if (JSON.stringify(action) === JSON.stringify(CONTINUE)) return "continue";
  const { type, cards } = (action ?? {}) as { type?: unknown; cards?: unknown };
  return type === "pass" && Array.isArray(cards) ? "pass" : null;
}

/** 화면(JSON)에 자리마다 이미 골랐는지 보이면 그것. 하트·마이티의 판 끝처럼 보이지 않으면 null */
export function chosenIn(
  view: string,
): { kind: Kind; round: unknown; seats: readonly boolean[] } | null {
  const { roundNumber, phase, passReady, continued } = (JSON.parse(view) ??
    {}) as {
    roundNumber?: unknown;
    phase?: unknown;
    passReady?: unknown;
    continued?: unknown;
  };
  if (phase === "passing" && Array.isArray(passReady))
    return { kind: "pass", round: roundNumber, seats: passReady };
  return Array.isArray(continued)
    ? { kind: "continue", round: roundNumber, seats: continued }
    : null;
}

/**
 * 다시 이어진 방장이 보낸, 전에 본 적 없는 화면(`view`)이 함께 고르는 때와 이어지면 그때 누가 고른 것을 처음 본 자리.
 * `seen`의 마지막 화면이 고르는 때였거나, 고르는 때를 지나 온 뒤에 `view`가 그때로 돌아간 것이어야 한다. 고른 사람이 전에 본
 * 화면과 같은데 다른 칸이 다르면 고른 차례와 상관없는 것이라 null이다
 */
export function firstChosen(
  seen: readonly string[],
  view: string,
): number | null {
  const now = chosenIn(view);
  const last = chosenIn(seen.at(-1) ?? "null");
  // 화투는 고르는 때가 아니어도 고른 자리를 보인다. 누가 고른 화면이어야 고르는 때다.
  const during = last?.seats.some(Boolean) ? last : now;
  if (during === null) return null;
  const sameTime = (other: ReturnType<typeof chosenIn>) =>
    other?.kind === during.kind && other.round === during.round;
  const seats = (chosen: typeof during) => JSON.stringify(chosen.seats);
  const before = seen.map(chosenIn);
  if (
    now !== null &&
    sameTime(now) &&
    before.some((one) => one && sameTime(one) && seats(one) === seats(now))
  )
    return null;
  const first = before.findIndex(
    (one) => one !== null && sameTime(one) && one.seats.some(Boolean),
  );
  return first < 0 ? null : first;
}
