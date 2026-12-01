import { goStep, no3d, shot } from "./cube";
import { expect, test } from "./test";

/**
 * 「공식 하나로 맞추기」 강(docs/56): 단계마다 첫머리의 모든 경우 그림, 트위스트 덩어리 짜임, 쥐는 기준 고리가 화면에
 * 보이는지 본다. 모범 답·경우·고리가 규칙과 같은지는 단위 시험(one-alg-lessons.test.ts)이 엔진으로 본다.
 */

test.beforeEach(({ page }) => no3d(page));

test("배우기: 공식 하나로 맞추기 강은 트위스트를 먼저 세우고, 단계마다 모든 경우 그림·덩어리 짜임·쥐는 기준 고리를 보인다", async ({
  page,
}, info) => {
  const cases = (name: string) =>
    page.locator(`[data-sheet="${name}"] [data-sheet-case]`);
  const chunks = page.locator("[data-alg-chunks] [data-alg-chunk]");
  const body = page.locator("[data-step-body]");

  // 첫 강: 공식을 먼저 보이고 이름을 붙인다. 세 번 시연은 고리 넷(코너 블럭 두 쌍)
  await page.goto("/cube/learn?lesson=333-one-alg-intro");
  // 공식 칩(PC는 키캡이 함께 보인다)이 이름보다 앞에 있다
  await expect(body.locator('[data-move-chip="R"]').first()).toBeVisible();
  await expect(body).toContainText("「트위스트」");
  await shot(page, "learn-oa-intro", info.project.name);
  await goStep(page, 2);
  await expect(chunks).toHaveCount(2);
  await shot(page, "learn-oa-intro-six", info.project.name);

  // 첫 층 코너: 여섯 경우(첫머리는 횟수 없이), 다섯 번 시연은 트위스트 덩어리 다섯, 고리는 넣을 자리
  await page.goto("/cube/learn?lesson=333-one-alg-corners");
  await goStep(page, 1);
  await expect(cases("beginner-oa-corners-look")).toHaveCount(6);
  await shot(page, "learn-oa-corners-look", info.project.name);
  await goStep(page, 3);
  await expect(chunks).toHaveCount(5);
  await shot(page, "learn-oa-corners-cycle", info.project.name);
  await goStep(page, 4);
  const corners = page.locator('[data-sheet="beginner-oa-corners"]');
  await expect(corners.locator("[data-sheet-case]")).toHaveCount(6);
  await expect(corners.locator('[data-sheet-case="up-top"]')).toContainText(
    "세 번",
  );
  // 넣을 자리(앞-오른쪽 아래 코너 자리)의 칸에 고리
  await expect(
    corners.locator('[data-sheet-case="up-right"] [data-sticker-mark="focus"]'),
  ).not.toHaveCount(0);
  await shot(page, "learn-oa-corners-cases", info.project.name);

  // 둘째 층: 세 경우, 공식은 역트위스트 + 앞면으로 친 왼손 역트위스트
  await page.goto("/cube/learn?lesson=333-one-alg-second");
  await goStep(page, 1);
  await expect(cases("beginner-oa-second")).toHaveCount(3);
  await shot(page, "learn-oa-second-cases", info.project.name);
  await goStep(page, 2);
  await expect(chunks).toHaveCount(2);
  await expect(body).toContainText("역트위스트");
  await shot(page, "learn-oa-second-chunks", info.project.name);

  // 노란 십자: 모양 넷, F · 트위스트 · F'
  await page.goto("/cube/learn?lesson=333-one-alg-eo");
  await goStep(page, 1);
  await expect(cases("beginner-oa-eo")).toHaveCount(4);
  await shot(page, "learn-oa-eo-cases", info.project.name);
  await goStep(page, 2);
  await expect(chunks).toHaveCount(3);
  await expect(body).toContainText("트위스트 덩어리 밖의 수가 드는 공식은");
  await shot(page, "learn-oa-eo-chunks", info.project.name);

  // 위 엣지 위치: 경우 넷, 트위스트 넷을 이은 공식
  await page.goto("/cube/learn?lesson=333-one-alg-ep");
  await goStep(page, 1);
  await expect(cases("beginner-oa-ep")).toHaveCount(4);
  await shot(page, "learn-oa-ep-cases", info.project.name);
  await goStep(page, 2);
  await expect(chunks).toHaveCount(4);
  await shot(page, "learn-oa-ep-chunks", info.project.name);

  // 위 코너 방향: 노란 면 아래, 경우 넷, 두 번 시연
  await page.goto("/cube/learn?lesson=333-one-alg-twist");
  await goStep(page, 1);
  await expect(cases("beginner-oa-twist")).toHaveCount(4);
  await shot(page, "learn-oa-twist-cases", info.project.name);
  await goStep(page, 2);
  await expect(chunks).toHaveCount(2);
  await shot(page, "learn-oa-twist-chunks", info.project.name);

  // 위 코너 위치: 경우 다섯, 덩어리 넷(A, B, A 되돌리기, B 되돌리기)
  await page.goto("/cube/learn?lesson=333-one-alg-place");
  await goStep(page, 1);
  await expect(cases("beginner-oa-place")).toHaveCount(5);
  await shot(page, "learn-oa-place-cases", info.project.name);
  await goStep(page, 2);
  await expect(chunks).toHaveCount(4);
  await shot(page, "learn-oa-place-chunks", info.project.name);
});

test("해법 카드 「공식 하나로 맞추기」를 누르면 해법 화면에 이 강의의 강이 있고, 흰 십자는 3×3 처음 맞추기 강으로 잇는다", async ({
  page,
}) => {
  await page.goto("/cube/methods");
  await page.locator('[data-card="one-alg"]').click();
  await expect(page).toHaveURL(/\/cube\/methods\?method=one-alg$/);
  const screen = page.locator('[data-method-screen="one-alg"]');
  await expect(screen.locator("h2")).toContainText("공식 하나로 맞추기");
  await expect(screen.locator("h2 [data-method-alias]")).toHaveCount(0);
  for (const id of [
    "333-white-cross",
    "333-one-alg-corners",
    "333-one-alg-second",
    "333-one-alg-eo",
    "333-one-alg-ep",
    "333-one-alg-twist",
    "333-one-alg-place",
  ])
    await expect(screen.locator(`[data-lesson="${id}"]`).first()).toBeVisible();
});
