import { goStep, no3d, shot } from "./cube";
import { expect, test } from "./test";

/**
 * 「코너 먼저」 강(docs/47 16-59): 단계마다 첫머리의 모든 경우 그림, 공식 덩어리 짜임, 쥐는 기준 고리가 화면에 보이는지
 * 본다. 모범 답·경우·고리가 규칙과 같은지는 단위 시험(corners-first-lessons.test.ts)이 엔진으로 본다.
 */

test.beforeEach(({ page }) => no3d(page));

test("배우기: 코너 먼저 강은 M·E를 먼저 세우고, 코너 여덟·엣지 열둘마다 모든 경우 그림·덩어리 짜임·쥐는 기준 고리를 보인다", async ({
  page,
}, info) => {
  const cases = (name: string) =>
    page.locator(`[data-sheet="${name}"] [data-sheet-case]`);
  const chunks = page.locator("[data-alg-chunks] [data-alg-chunk]");
  const body = page.locator("[data-step-body]");

  // 첫 강: 코너 블럭 먼저, M·E 표기, 바깥 층을 돌렸다 되돌리는 공식
  await page.goto("/cube/learn/333-cf-intro");
  await expect(body).toContainText("코너 블럭 여덟을 모두 맞추고");
  await shot(page, "learn-cf-intro", info.project.name);
  await goStep(page, 1);
  // PC는 수 칩 옆에 키캡이 함께 보여 표기 글자 바로 뒤 글은 보지 않는다
  await expect(body.locator('[data-move-chip="M"]').first()).toBeVisible();
  await expect(body).toContainText("가운데 층을 돌리는 것을");
  await goStep(page, 3);
  await expect(body).toContainText("코너 블럭이 제자리를 알려 줘요");
  await shot(page, "learn-cf-intro-centers", info.project.name);
  await goStep(page, 4);
  await expect(chunks).toHaveCount(3);
  await shot(page, "learn-cf-intro-keyhole", info.project.name);

  // 코너 여덟: 첫 층 코너 여섯 경우(첫머리는 할 일 없이), 코너 돌리기 덩어리 넷, 고리는 넣을 자리
  await page.goto("/cube/learn/333-cf-corners");
  await expect(cases("beginner-cf-corners-look")).toHaveCount(6);
  await shot(page, "learn-cf-corners-look", info.project.name);
  await goStep(page, 1);
  await expect(chunks).toHaveCount(4);
  await shot(page, "learn-cf-corners-demo", info.project.name);
  await goStep(page, 2);
  const corners = page.locator('[data-sheet="beginner-cf-corners"]');
  await expect(corners.locator("[data-sheet-case]")).toHaveCount(6);
  await expect(
    corners.locator(
      '[data-sheet-case="bottom-right"] [data-sticker-mark="focus"]',
    ),
  ).not.toHaveCount(0);
  await goStep(page, 4);
  await shot(page, "learn-cf-corners-try", info.project.name);
  // 위 코너 자리: 경우 넷, 「코너 자리」 공식 덩어리 넷
  await goStep(page, 10);
  await expect(cases("beginner-cf-place")).toHaveCount(4);
  await shot(page, "learn-cf-place-cases", info.project.name);
  await goStep(page, 11);
  await expect(chunks).toHaveCount(4);
  // 위 코너 방향: 경우 셋, 고르기 보기 셋(오답은 이름 붙은 틀린 생각 둘)
  await goStep(page, 17);
  await expect(cases("beginner-cf-twist")).toHaveCount(3);
  await expect(page.locator("[data-learn-quiz] [data-choice]")).toHaveCount(3);
  await shot(page, "learn-cf-twist-cases", info.project.name);

  // 엣지 열둘: 흰 엣지(경우 넷과 끝맺기), 키홀 공식 덩어리 셋, 고리는 넣을 엣지 블럭
  await page.goto("/cube/learn/333-cf-edges");
  await shot(page, "learn-cf-edges-first", info.project.name);
  await goStep(page, 1);
  await expect(chunks).toHaveCount(3);
  await shot(page, "learn-cf-white-demo", info.project.name);
  await goStep(page, 2);
  await expect(cases("beginner-cf-white")).toHaveCount(5);
  await expect(
    page.locator(
      '[data-sheet="beginner-cf-white"] [data-sheet-case="front"] [data-sticker-mark="focus"]',
    ),
  ).not.toHaveCount(0);
  await shot(page, "learn-cf-white-cases", info.project.name);
  await goStep(page, 4);
  await shot(page, "learn-cf-white-try", info.project.name);
  // 노란 엣지: 경우 셋, R' E' R + R E' R'
  await goStep(page, 10);
  await expect(cases("beginner-cf-yellow")).toHaveCount(3);
  await shot(page, "learn-cf-yellow-cases", info.project.name);
  await goStep(page, 11);
  await expect(chunks).toHaveCount(2);
  await shot(page, "learn-cf-yellow-demo", info.project.name);
  // 가운데 층: 경우 다섯, 셋 돌리기 덩어리 넷
  await goStep(page, 17);
  await expect(cases("beginner-cf-middle")).toHaveCount(6);
  await shot(page, "learn-cf-middle-cases", info.project.name);
  await goStep(page, 19);
  await expect(chunks).toHaveCount(4);
  await shot(page, "learn-cf-middle-demo", info.project.name);
  // 뒤집기: 이웃·대각선·넷·없음
  await goStep(page, 25);
  await expect(cases("beginner-cf-flip")).toHaveCount(4);
  await shot(page, "learn-cf-flip-cases", info.project.name);
});

test("해법 카드 「코너 먼저」는 해법 카드 목록에 기본으로 보이고, 누르면 해법 화면에 이 강의의 강이 차례대로 있다", async ({
  page,
}, info) => {
  await page.goto("/cube/methods");
  await expect(page.locator('[data-card="corners-first"]')).toBeVisible();
  await shot(page, "learn-cf-cards", info.project.name);
  await page.locator('[data-card="corners-first"]').click();
  await expect(page).toHaveURL(/\/cube\/methods\/corners-first$/);
  const screen = page.locator('[data-method-screen="corners-first"]');
  await expect(screen.locator("h2")).toContainText("코너 먼저");
  const ids = [
    "333-cf-intro",
    "333-corners-first-map",
    "333-cf-corners",
    "333-cf-edges",
    "333-corners-first-finale",
  ];
  for (const id of ids)
    await expect(screen.locator(`[data-lesson="${id}"]`).first()).toBeVisible();
  // 단계 줄에는 「강 없음」이 없다(두 걸음 모두 강이 있다)
  await expect(screen).not.toContainText("강 없음");
  await shot(page, "learn-cf-method", info.project.name);
});
