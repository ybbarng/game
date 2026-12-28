import { expect, type Locator } from "./test";

/**
 * 하나씩 볼 요소들. 하나도 없으면 실패한다. `locator.all()`과 `evaluateAll`은 기다리지 않고 그 순간의 것만 돌려줘서,
 * 화면이 아직 뜨지 않았거나 고르는 글이 낡으면 빈 목록을 돌고 아무것도 보지 않은 채 통과한다
 */
export async function atLeastOne(locator: Locator): Promise<Locator[]> {
  await expect(locator).not.toHaveCount(0);
  return locator.all();
}
