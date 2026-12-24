// 글이 부른 스티커(「오른쪽 면 앞쪽 끝」)를 그림에서 찾는 도구. 마지막 층을 한 번에 알아보는 강(1LLL·COLL·ZBLL)이 쓴다.
import type { Look } from "./quiz-fixture";
import { row, type SIDES } from "./quiz-read-fixture";

/** 「앞면 왼쪽 끝」·「오른쪽 면 앞쪽 끝」·「오른쪽 면 가운데」 스티커의 색 */
export function namedSticker(p: Look, text: string): number {
  const m = text.match(
    /(앞면|뒷면|오른쪽 면|왼쪽 면) (?:(앞|뒤|왼|오른)쪽 끝|가운데)/,
  );
  if (!m) throw new Error(`스티커 이름이 아니다: ${text}`);
  const f = { 앞면: "F", 뒷면: "B", "오른쪽 면": "R", "왼쪽 면": "L" }[
    m[1] as string
  ] as (typeof SIDES)[number];
  const line = row(p, f);
  if (!m[2]) return line[1] as number;
  // 뒷면의 왼쪽·오른쪽은 앞에서 볼 때로 부른다(ZZ COLL 알아보기 강)
  const first = { F: "왼", B: "오른", R: "앞", L: "뒤" }[f];
  return (m[2] === first ? line[0] : line[2]) as number;
}
