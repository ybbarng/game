/** 부호를 붙인 수: +1.2, −0.4. 반올림해 0이면 부호 없이 「0.0」 */
export function signed(value: number, digits = 1): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return value > 0 ? `+${text}` : `−${text}`;
}
