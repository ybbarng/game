// 확률 문제의 보기만 보는 요령: 「36%」와 「64%」처럼 더해서 100%가 되는 짝은 정답과 그 반대 확률일 때가 많다.
// 그 짝의 작은 쪽(또는 큰 쪽)을 고르는 풀이를 기대값으로 세게 고를 보기를 돌려준다.

/** 「36%」 → 36. 확률 보기가 아니면 null */
const percent = (text: string) => {
  const m = /^(\d+(?:\.\d+)?)%$/.exec(text);
  return m ? Number(m[1]) : null;
};

/** 더해서 100%가 되는 짝의 작은 쪽이나 큰 쪽. 짝이 없으면 아무거나 고르므로 보기 모두를 돌려준다 */
export function percentPairPicks(
  options: readonly string[],
  side: "small" | "large",
): string[] {
  const picks = options.filter((text) => {
    const v = percent(text);
    return (
      v !== null &&
      (side === "small" ? v < 50 : v > 50) &&
      options.some((other) => percent(other) === 100 - v)
    );
  });
  return picks.length > 0 ? picks : [...options];
}
