/*
 * 배우기의 강을 볼 쪽에서 바로 여는 도우미. `cube.ts`에 두지 않는다: 주소를 여는 글이 거기 있으면 그 파일을 쓰는 큐브 화면
 * 시험이 모두 배우기 화면을 여는 것으로 계산된다(`scripts/affected-e2e.mjs`)
 */
import { STEP_REMAPS } from "../src/cube/learn/progress";
import { expect, type Page } from "./test";

/**
 * 강을 i번째(0부터) 쪽에서 연다. 나갔다 들어오면 마지막으로 본 쪽으로 여는 기록을 넣는다. 첫 쪽을 열고 쪽 칸을 누르면
 * 보지 않을 첫 쪽의 3D 장면까지 만들어, GPU 없는 CI에서 그만큼 기다렸다. `kind`로 찾던 쪽이 맞는지 본다
 */
export async function openStep(
  page: Page,
  lesson: string,
  i: number,
  kind: string,
): Promise<void> {
  // 쪽 차례를 새로 짠 강은 기록에 지금 판을 적어야 쪽 번호를 옛 번호로 보고 옮기지 않는다
  const v = STEP_REMAPS[lesson]?.v;
  const saved = JSON.stringify({
    lessons: {
      [lesson]: { passed: [], done: false, step: i, ...(v ? { v } : {}) },
    },
  });
  await page.addInitScript((json) => {
    if (localStorage.getItem("cube.learn.v1") === null)
      localStorage.setItem("cube.learn.v1", json);
  }, saved);
  await page.goto(`/cube/learn/${lesson}`);
  const now = page.locator("[data-step-kind]");
  await expect(now).toHaveAttribute("data-step", String(i));
  await expect(now).toHaveAttribute("data-step-kind", kind);
}
