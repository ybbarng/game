import { NAME_DOT } from "@/lib/bracket-josa";

/**
 * 세로 휴대폰 상황판의 점수 한 줄. 마이티는 「여당 5장」·「여당 3턴」처럼 짧게 적고,
 * 이름과 수가 다른 줄로 갈리지 않게 붙인다
 */
export function tallyLine(
  tally: readonly { label: string; value: string; seat?: number }[],
  name: (seat: number) => string,
): string {
  return tally
    .map(({ label, value, seat }) =>
      seat !== undefined
        ? `${name(seat)} ${value}`
        : `${label.replace(/ 점수 카드$|이 이긴 턴$| 턴$/, "")}\u00a0${value}`,
    )
    .join(NAME_DOT);
}
