/** 부호를 붙인 수: +1.2, −0.4. 반올림해 0이면 부호 없이 「0.0」 */
export function signed(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return value > 0 ? `+${text}` : `−${text}`;
}

/** 음수에만 부호를 붙인 수: 1.2, −0.4. 벌점처럼 양수가 보통인 평균에 쓴다. 반올림해 0이면 「0.0」 */
export const minusOnly = (value: number, digits = 1): string =>
  signed(value, digits).replace("+", "");

/** 천 단위로 끊은 정수: 1,200, −1,200 */
export const grouped = (value: number): string =>
  value.toLocaleString("ko-KR").replace("-", "−");

/** 천 단위로 끊고 부호를 붙인 정수: +1,200, −1,200, 0 */
export const signedGrouped = (value: number): string =>
  `${value > 0 ? "+" : ""}${grouped(value)}`;
