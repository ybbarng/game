import {
  goToStep,
  inputReady,
  keysFor,
  no3d,
  shot,
  useNotationKeys,
} from "./cube";
import { expect, test } from "./test";

/**
 * 큐브 배우기의 단계 지도와 같은 공식 되풀이(/cube/learn, docs/47 8-2·8-6).
 * 3D 그림은 보지 않으므로 끈다(`no3d`).
 */

test.beforeEach(({ page }) => no3d(page));

test("배우기: 3×3 초보자 지도는 일곱 단계 띠와 단계별 시연, 고르기", async ({
  page,
}, info) => {
  // 해법 화면의 걸음 줄도 일곱(강의 단계 지도와 같은 나눔)
  await page.goto("/cube/methods/beginner");
  await expect(page.locator("[data-step-group]")).toHaveCount(7);

  await page.goto("/cube/learn/333-beginner-map");
  await expect(page.locator("[data-stage-header]")).toHaveAttribute(
    "data-stage-header",
    "map",
  );
  const demo = page.locator("[data-stage-demo]");
  await expect(demo).toHaveAttribute("data-stage-demo", "0");
  await expect(page.locator("[data-stage-strip='7'] li")).toHaveCount(7);
  await page.locator("[data-stage-next]").click();
  await expect(demo).toHaveAttribute("data-stage-demo", "1");
  await expect(page.locator("[data-stage-now]")).toContainText("첫 층 코너");
  // 띠의 마지막 칸을 누르면 그 단계 시연
  await page.locator("[data-stage-pick='6']").click();
  await expect(demo).toHaveAttribute("data-stage-demo", "6");
  await expect(
    page.locator("[data-stage-strip] li[aria-current='step']"),
  ).toHaveAttribute("data-stage", "6");
  await shot(page, "learn-map-demo", info.project.name);

  // 고르기: 흰 십자 다음 단계(답은 가운데)
  await goToStep(page, "quiz");
  await expect(page.locator("[data-stage-strip]")).toBeVisible();
  const quiz = page.locator('[data-act="quiz"]');
  await page.locator("[data-learn-quiz] [data-choice='1']").click();
  await expect(quiz).toHaveAttribute("data-act-passed", "");

  // 단계 단원 머리: 7단계 중 5단계
  await page.goto("/cube/learn/333-ll-edges");
  await expect(page.locator("[data-stage-label]")).toHaveText("7단계 중 5단계");
  await expect(
    page.locator("[data-stage-header] li[aria-current='step']"),
  ).toHaveAttribute("data-stage", "4");
});

test("배우기: 2단계 OLL·PLL 지도는 해법 카드 띠와 같은 여섯 단계(십자 → F2L → 노란 십자 → 노란 면 → 코너 자리 → 엣지 자리), 걸음 강마다 제 칸", async ({
  page,
}, info) => {
  // 아래 두 층은 CFOP와 같은 십자 → F2L(docs/47 16-86)
  await page.goto("/cube/learn/333-2look-map");
  const demo = page.locator("[data-stage-demo]");
  await expect(demo).toHaveAttribute("data-stage-demo", "0");
  await expect(page.locator("[data-stage-strip='6'] li")).toHaveCount(6);
  await page.locator("[data-stage-next]").click();
  await expect(demo).toHaveAttribute("data-stage-demo", "1");
  await expect(page.locator("[data-stage-now]")).toContainText("F2L");
  await shot(page, "learn-2look-map", info.project.name);

  for (const [lesson, label] of [
    ["333-2look-cross", "6단계 중 3단계"],
    ["333-2look-face", "6단계 중 4단계"],
    ["333-2look-corners", "6단계 중 5단계"],
    ["333-2look-edges", "6단계 중 6단계"],
  ] as const) {
    await page.goto(`/cube/learn/${lesson}`);
    await expect(page.locator("[data-stage-label]"), lesson).toHaveText(label);
  }
  // 옛 주소(나누기 전 OLL 강)는 첫 걸음 강으로 간다(progress.ts LESSON_RENAMES)
  await page.goto("/cube/learn?lesson=cfop-2look-oll");
  await expect(page).toHaveURL(/\/cube\/learn\/333-2look-cross$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "3강 노란 십자(OLL 첫 걸음)",
  );
  // CFOP 지도의 OLL·PLL 칸은 전체 OLL·PLL 강으로 잇는다(docs/57: OLL 칸은 첫 강, PLL 칸은 PLL 강)
  // 십자·F2L 강은 「3×3 십자와 F2L」 강의로 옮겨(docs/47 16-86) CFOP 띠의 그 두 칸은 강 없이 이름만
  await page.goto("/cube/learn/cfop-full");
  await expect(page.locator("[data-stage-header] li")).toHaveCount(4);
  await expect(page.locator("[data-stage-header] li a")).toHaveCount(2);
  // 해법 카드가 없는 강의의 강은 머리에 단계 띠가 없다
  await page.goto("/cube/learn/cfop-f2l-pair");
  await expect(page.locator("[data-lesson-title]")).toBeVisible();
  await expect(page.locator("[data-stage-header]")).toHaveCount(0);
  await page.goto("/cube/learn/cfop-pll-g");
  await expect(page.locator("[data-stage-label]")).toHaveText("4단계 중 4단계");
});

test("배우기: 단계 띠 밖에 덧붙은 강(오르테가 소개)은 머리에 띠가 없고, 마무리 강만 「마무리」", async ({
  page,
}) => {
  // 2026-12-05 2×2 처음 온 사람 점검: 오르테가 카드에서 연 「오르테가 소개」 머리에 「마무리」와 2×2 처음 맞추기 띠가 보였다
  await page.goto("/cube/learn/222-ortega");
  await expect(page.locator("[data-lesson-title]")).toBeVisible();
  await expect(page.locator("[data-stage-header]")).toHaveCount(0);
  await page.goto("/cube/learn/222-beginner-finale");
  await expect(page.locator("[data-stage-label]")).toHaveText("마무리");
});

test("배우기: 4×4 야우 지도도 다섯 단계를 단계별로 시연한다(야우 풀이 함수의 수)", async ({
  page,
}, info) => {
  await page.goto("/cube/learn/444-yau-map");
  const demo = page.locator("[data-stage-demo]");
  await expect(demo).toHaveAttribute("data-stage-demo", "0");
  await expect(page.locator("[data-stage-strip='5'] li")).toHaveCount(5);
  await page.locator("[data-stage-next]").click();
  await expect(demo).toHaveAttribute("data-stage-demo", "1");
  await expect(page.locator("[data-stage-now]")).toContainText("흰 십자 셋");
  await page.locator("[data-stage-pick='3']").click();
  await expect(demo).toHaveAttribute("data-stage-demo", "3");
  await shot(page, "learn-yau-map-demo", info.project.name);
});

test(
  "배우기: 노란 십자 ㄱ자는 U로 쥐고 거꾸로 공식 한 번에 통과한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 키보드 조작은 데스크톱만
    await useNotationKeys(page);
    await page.goto("/cube/learn/333-ll-cross");
    await goToStep(page, "try");
    await inputReady(page);
    const back = "F U R U' R' F'";
    const tryBox = page.locator("[data-cube-try]");
    // U'로 노란 두 칸을 뒤·왼쪽에 두기만 해서는 아직 통과가 아니다
    for (const k of keysFor("U'")) await page.keyboard.press(k);
    await expect(tryBox).toContainText("수 1");
    await expect(tryBox).not.toHaveAttribute("data-cube-passed", "");
    // 거꾸로 공식 한 번이면 십자
    for (const k of keysFor(back)) await page.keyboard.press(k);
    await expect(tryBox).toHaveAttribute("data-cube-passed", "");
    await shot(page, "learn-ll-cross-twice", info.project.name);
  },
);
