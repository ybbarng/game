import type { prepareGroup } from "@game/fair-play";

/**
 * 시험: 한 번 계산한 거듭제곱(`pow`)을 기억해 같은 계산을 거듭하지 않는다.
 *
 * 암호화방 시험은 시간의 절반 넘게를 `pow`에 쓴다. 시험 난수원(docs/13 8절 「시험」)이 섞기·열쇠를 씨앗으로 정하니, 여러
 * 기기가 같은 증명을 확인하거나 한 파일의 시험들이 같은 판을 다시 시작할 때마다 같은 밑과 지수를 다시 계산한다.
 * `pow`는 밑·지수·군만으로 답이 정해지고 답이 바뀌지 않는 값(bigint)이라, 기억한 답을 돌려줘도 섞기·증명의
 * 횟수와 나누는 방식, 판정은 그대로다.
 *
 * 못 보는 것:
 * - 같은 밑과 지수에 때마다 다른 답을 내는 고장. 그래서 진짜 `pow`만으로 한 판을 끝까지 도는 시험을 남긴다:
 *   `onecard/fair-room.test.ts`(섞기·다시 섞기와 그 증명 확인, 열쇠 증명, 판 끝 검증)가 `forgetPow()`를 부른다.
 *   군 계산 자체는 기억을 쓰지 않는 `packages/fair-play`의 시험이 본다.
 * - 제품이 같은 계산을 더 많이 하게 되어 느려진 것. 기억한 답을 돌려주니 이 시험들의 시간에는 거의 나타나지 않는다.
 *
 * 기억은 시험 파일마다 따로다(vitest가 파일마다 모듈을 새로 불러온다).
 */

type Group = Awaited<ReturnType<typeof prepareGroup>>;

interface Remembered {
  readonly real: Group["pow"];
  /** 밑 → 지수 → 답 */
  readonly answers: Map<bigint, Map<bigint, bigint>>;
}

/** 군마다 따로 기억한다(밑과 지수가 같아도 군이 다르면 답이 다르다) */
const groups = new Map<Group, Remembered>();

/** 이 군의 `pow`가 한 번 낸 답을 기억하게 한다. 여러 틀이 불러도 한 번만 바꾼다 */
export function rememberPow(group: Group): void {
  if (groups.has(group)) return;
  const real = group.pow;
  const answers: Remembered["answers"] = new Map();
  groups.set(group, { real, answers });
  group.pow = (x, e) => {
    let byExponent = answers.get(x);
    if (!byExponent) {
      byExponent = new Map();
      answers.set(x, byExponent);
    }
    const known = byExponent.get(e);
    if (known !== undefined) return known;
    const answer = real(x, e);
    byExponent.set(e, answer);
    return answer;
  };
}

/** 진짜 `pow`로 되돌린다. 틀을 불러온 시험 파일이 맨 위에서 부르면 그 파일은 아무것도 기억하지 않는다 */
export function forgetPow(): void {
  for (const [group, { real }] of groups) group.pow = real;
  groups.clear();
}

/** 지금 기억하는 답의 수 */
export function rememberedPows(): number {
  let n = 0;
  for (const { answers } of groups.values())
    for (const byExponent of answers.values()) n += byExponent.size;
  return n;
}
