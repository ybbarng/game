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
): { kind: Kind; seats: readonly boolean[] } | null {
  const { phase, passReady, continued } = (JSON.parse(view) ?? {}) as {
    phase?: unknown;
    passReady?: unknown;
    continued?: unknown;
  };
  if (phase === "passing" && Array.isArray(passReady))
    return { kind: "pass", seats: passReady };
  return Array.isArray(continued)
    ? { kind: "continue", seats: continued }
    : null;
}

/** 두 화면에서 이미 고른 자리가 다른가 */
export function chosenApart(one: string, other: string): boolean {
  const [a, b] = [chosenIn(one), chosenIn(other)];
  return (
    a !== null &&
    a.kind === b?.kind &&
    JSON.stringify(a.seats) !== JSON.stringify(b.seats)
  );
}
