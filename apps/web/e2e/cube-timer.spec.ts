import { TIMER_TEST_SEEDS } from "../src/cube/timer/test-seeds";
import { installClock, no3d, pauseClock } from "./cube";
import { expect, type Page, SAVE_SCREENSHOTS, test } from "./test";

/** 켜고 끄는 공용 스위치(docs/standing-rules.md 3절): 이 이름의 스위치 하나가 누르면 켜짐·꺼짐이 바뀐다 */
async function expectSwitchFlips(page: Page, name: string | RegExp) {
  const sw = page.getByRole("switch", { name, exact: true });
  const was = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !was });
}

/**
 * 큐브 타이머(/cube/timer, docs/47 6절). 아직 게임 목록에 없는 주소다.
 * 시계를 Playwright 가짜 시계로 바꿔, 살펴보기·준비 시간을 `fastForward`로 정확히 넘긴다.
 * 데스크톱은 스페이스바, 휴대폰은 화면 누르기로 한 번 재고 기록 한 줄이 생기는지 본다.
 */

async function phase(page: Page, value: string): Promise<void> {
  await expect(page.locator("[data-cube-timer]")).toHaveAttribute(
    "data-phase",
    value,
  );
}

/**
 * 섞기 씨앗을 정해 둔다(타이머 갈고리 `__cubeTimerSeeds`, 차례로 돌려 쓴다). 3×3 무작위 상태 섞기는 씨앗에 따라
 * 몇 ms에서 1초 넘게 걸려(잰 값은 `src/cube/timer/test-seeds.test.ts`), 무작위 씨앗이면 섞기를 기다리는 시험이 운에 따라 흔들렸다
 * (2026-12-14 CI). 씨앗 목록과 그 씨앗들이 짧게 끝나는지 지키는 단위 시험은 `src/cube/timer/test-seeds.ts`.
 */
async function fixTimerSeeds(page: Page): Promise<void> {
  await page.addInitScript(
    (seeds) => {
      const w = window as {
        __cubeTestHooks?: boolean;
        __cubeTimerSeeds?: number[];
      };
      w.__cubeTestHooks = true;
      w.__cubeTimerSeeds = seeds;
    },
    [...TIMER_TEST_SEEDS],
  );
}

/** 섞기가 나온 섞인 모습 그림(기다리는 동안의 흐린 그림이 아니라) */
function scramblePicture(page: Page) {
  return page.locator("[data-cube-scramble-picture]:not([data-waiting])");
}

test.describe("섞인 모습 3D", () => {
  // 3D 큐브는 사람이 스크린샷으로 본다. CI는 GPU가 없어 3D를 띄우지 않는다(e2e/cube.ts `no3d`)
  test.skip(!SAVE_SCREENSHOTS, "스크린샷을 찍을 때만(E2E_SCREENSHOTS=1)");
  test(
    "섞인 모습을 3D 큐브로 보인다",
    { tag: "@no-phone-landscape" },
    async ({ page }, info) => {
      // 세로·데스크톱만 본다
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await fixTimerSeeds(page);
      await page.goto("/cube/timer");
      await expect(scramblePicture(page)).toHaveAttribute(
        "data-cube-scramble-picture",
        "3d",
      );
      await expect(
        scramblePicture(page).locator("[data-cube-canvas][data-cube-ready]"),
      ).toBeAttached();
      await page.screenshot({
        path: info.outputPath("cube-timer-3d.png"),
        fullPage: true,
      });
    },
  );
});

test.describe("3D 없이", () => {
  // 3D 그림은 보지 않으므로 끈다(e2e/cube.ts `no3d`)
  test.beforeEach(async ({ page }) => {
    await no3d(page);
    await fixTimerSeeds(page);
  });

  test(
    "한 번 재면 기록 한 줄이 생긴다",
    { tag: "@no-phone-landscape" },
    async ({ page }, info) => {
      // 세로·데스크톱만 본다
      const phone = info.project.name === "phone-portrait";
      await installClock(page);
      await page.goto("/cube/timer");
      await expect(
        page.locator("[data-cube-timer][data-loaded]"),
      ).toBeAttached();
      // 3D를 끄고 움직임 줄이기라 섞인 모습은 비스듬한 큐브 둘(위·앞·오른쪽, 아래·왼쪽·뒤)
      await expect(
        scramblePicture(page).locator("[data-cube-poster]"),
      ).toHaveCount(2);
      await expect(page.locator("[data-cube-solve]")).toHaveCount(0);
      // 시계를 멈춘다: 이제 시간은 fastForward로만 흘러, 부하로 늦어져도 잰 시간이 늘지 않는다
      await pauseClock(page);

      const face = page.locator("[data-cube-face]");
      const box = await face.boundingBox();
      if (!box) throw new Error("누름 자리가 보이지 않는다");
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const down = async () => {
        if (phone) {
          await page.mouse.move(at.x, at.y);
          await page.mouse.down();
        } else await page.keyboard.down("Space");
      };
      const up = async () => {
        if (phone) await page.mouse.up();
        else await page.keyboard.up("Space");
      };

      // 첫 누름: 15초 살펴보기
      await down();
      await up();
      await phase(page, "inspecting");
      await page.clock.fastForward(3000);
      // 누르고 있다가 준비(초록) → 떼면 시작
      await down();
      await phase(page, "holding");
      await page.clock.fastForward(400);
      await phase(page, "ready");
      await up();
      await phase(page, "running");
      await page.clock.fastForward(2500);
      if (SAVE_SCREENSHOTS)
        await page.screenshot({
          path: info.outputPath("cube-timer-running.png"),
        });
      // 멈춤: 데스크톱은 아무 키, 휴대폰은 화면 누르기
      if (phone) {
        await page.mouse.down();
        await page.mouse.up();
      } else await page.keyboard.press("a");
      await phase(page, "idle");

      const rows = page.locator("[data-cube-solve]");
      await expect(rows).toHaveCount(1);
      await expect(rows.first()).toContainText("2.50");
      // 기록을 남기면 새 섞기가 나온다
      await expect(scramblePicture(page)).toBeVisible();
      if (SAVE_SCREENSHOTS)
        await page.screenshot({
          path: info.outputPath("cube-timer.png"),
          fullPage: true,
        });

      // 새로고침해도 기록이 남는다
      await page.reload();
      await expect(
        page.locator("[data-cube-timer][data-loaded]"),
      ).toBeAttached();
      await expect(page.locator("[data-cube-solve]")).toHaveCount(1);
    },
  );

  test("키보드로 초점을 옮긴 스위치는 Space로 켜고 끄고, 그 밖에서는 Space가 타이머를 돌린다", {
    tag: "@only-desktop",
  }, async ({ page }) => {
    // 키보드가 있는 데스크톱만 본다
    await page.goto("/cube/timer");
    await expect(page.locator("[data-cube-timer][data-loaded]")).toBeAttached();
    await expect(scramblePicture(page)).toBeVisible();
    await page.getByText("설정·내보내기").click();
    for (const name of ["블라인드", "15초 살펴보기", "소리"]) {
      const sw = page.getByRole("switch", { name, exact: true });
      // Tab으로 초점을 옮긴다(키보드로 옮긴 초점)
      await sw.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      await expect(sw).toBeFocused();
      const was = await sw.isChecked();
      await page.keyboard.press("Space");
      await expect(sw).toBeChecked({ checked: !was });
      await phase(page, "idle");
      // 되돌려 둔다
      await page.keyboard.press("Space");
      await expect(sw).toBeChecked({ checked: was });
    }
    // 마우스로 누른 단추에 초점이 남아 있어도 Space는 타이머 것이다(단추가 다시 눌리지 않는다)
    await page.getByRole("button", { name: "다음 섞기" }).click();
    await expect(scramblePicture(page)).toBeVisible();
    await page.keyboard.down("Space");
    await page.keyboard.up("Space");
    await phase(page, "inspecting");
  });

  test("휴대폰: 두 손가락이 함께 닿아도 먼저 닿은 손가락 한 번으로 센다", {
    tag: "@only-phone-portrait",
  }, async ({ page }) => {
    await openPaused(page);
    const box = await page.locator("[data-cube-face]").boundingBox();
    if (!box) throw new Error("누름 자리가 보이지 않는다");
    const y = box.y + box.height / 2;
    const left = { x: box.x + box.width / 3, y, id: 1 };
    const right = { x: box.x + (box.width * 2) / 3, y, id: 2 };
    const cdp = await page.context().newCDPSession(page);
    type Finger = typeof left;
    const down = (finger: Finger) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [finger],
      });
    /** `touchEnd`에는 남은 손가락이 아니라 떼는 손가락을 적는다 */
    const up = (finger: Finger) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [finger],
      });

    // 블라인드: 누르고 있는 동안 다른 손가락이 스쳐도 시작하지 않는다
    await page.getByRole("switch", { name: "블라인드", exact: true }).click();
    await expect(scramblePicture(page)).toBeVisible();
    await down(left);
    await phase(page, "holding");
    await page.clock.fastForward(400);
    await phase(page, "ready");
    await down(right);
    await up(right);
    await phase(page, "ready");
    await up(left);
    await phase(page, "running");

    // 두 손가락으로 외우기 끝을 눌러도 멈추지 않는다
    await page.clock.fastForward(2000);
    await down(left);
    await down(right);
    await up(left);
    await up(right);
    await phase(page, "running");
    await page.clock.fastForward(1000);
    await down(left);
    await down(right);
    await phase(page, "idle");
    await up(left);
    await up(right);
    const solves = page.locator("[data-cube-solve]");
    await expect(solves).toHaveCount(1);
    await expect(solves).toContainText("3.00");

    // 멈춘 손가락이 닿아 있는 동안에는 새 섞기가 나와도 다른 손가락이 새 풀이를 시작하지 않는다
    await expect(scramblePicture(page)).toBeVisible();
    await down(left);
    await page.clock.fastForward(400);
    await up(left);
    await phase(page, "running");
    await down(left);
    await up(left);
    await page.clock.fastForward(1500);
    await down(left);
    await phase(page, "idle");
    await expect(solves).toHaveCount(2);
    await expect(scramblePicture(page)).toBeVisible();
    await down(right);
    await phase(page, "idle");

    // 멈춘 손가락을 떼면, 다른 손가락이 닿아 있어도 다음 누름을 센다
    await up(left);
    await down(left);
    await phase(page, "holding");
    await up(left);
    await phase(page, "idle");
    await up(right);
  });

  test("키보드: 두 키를 함께 눌러도 먼저 누른 키 한 번으로 센다", {
    tag: "@only-desktop",
  }, async ({ page }) => {
    await openPaused(page);
    const keys = page.keyboard;
    await page.getByRole("switch", { name: "블라인드", exact: true }).click();
    await expect(scramblePicture(page)).toBeVisible();
    await keys.down("Space");
    await page.clock.fastForward(400);
    await keys.up("Space");
    await phase(page, "running");

    // 외우기 끝을 두 키로 눌러도 멈추지 않는다
    await page.clock.fastForward(2000);
    await keys.down("j");
    await keys.down("Space");
    await keys.up("j");
    await keys.up("Space");
    await phase(page, "running");
    await page.clock.fastForward(1000);

    // 멈춘 키를 누르고 있는 동안에는 새 섞기가 나와도 Space가 새 풀이를 시작하지 않는다
    await keys.down("j");
    await phase(page, "idle");
    await expect(page.locator("[data-cube-solve]")).toContainText("3.00");
    await expect(scramblePicture(page)).toBeVisible();
    await keys.down("Space");
    await phase(page, "idle");
    await keys.up("Space");
    await keys.up("j");
    await keys.down("Space");
    await phase(page, "holding");
    await keys.up("Space");
    await phase(page, "idle");
  });

  test("키보드: 떼는 것이 오지 않아도 Space가 막히거나 준비에 남지 않는다", {
    tag: "@only-desktop",
  }, async ({ page }) => {
    await openPaused(page);
    const keys = page.keyboard;
    await page.getByRole("switch", { name: "블라인드", exact: true }).click();
    await expect(scramblePicture(page)).toBeVisible();
    await keys.down("Space");
    await page.clock.fastForward(400);
    await keys.up("Space");
    await phase(page, "running");

    // 외우기 끝을 누른 j의 떼기가 오지 않았다. 다 맞추고 누른 Space가 멈춘다
    await page.clock.fastForward(2000);
    await keys.down("j");
    await page.clock.fastForward(1000);
    await keys.press("Space");
    await phase(page, "idle");
    await expect(page.locator("[data-cube-solve]")).toContainText("3.00");

    // Space를 누르고 있는데 창이 뒤로 가면 준비를 그만둔다
    await expect(scramblePicture(page)).toBeVisible();
    await page.clock.fastForward(1000);
    await keys.down("Space");
    await page.clock.fastForward(400);
    await phase(page, "ready");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await phase(page, "idle");
  });
});

/** 타이머를 열고 시계를 멈춘다. 이제 시간은 `fastForward`로만 흐른다 */
async function openPaused(page: Page): Promise<void> {
  await installClock(page);
  await page.goto("/cube/timer");
  await expect(page.locator("[data-cube-timer][data-loaded]")).toBeAttached();
  await expect(scramblePicture(page)).toBeVisible();
  await pauseClock(page);
}

test("타이머 설정: 켜고 끄는 세 설정이 스위치", async ({ page }, info) => {
  await no3d(page);
  await page.goto("/cube/timer");
  await page.getByText("설정·내보내기").click();
  for (const name of ["15초 살펴보기", "도는 동안 숫자 숨기기", "소리"])
    await expectSwitchFlips(page, name);
  if (SAVE_SCREENSHOTS)
    await page.screenshot({
      path: `test-results/screens/toggle-switch-cube-timer-${info.project.name}.png`,
      fullPage: true,
    });
});
