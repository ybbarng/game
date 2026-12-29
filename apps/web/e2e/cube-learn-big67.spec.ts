import {
  cubeDrawn,
  goStep,
  goToStep,
  lowQuality,
  no3d,
  PAGES,
  shot,
} from "./cube";
import { openStep } from "./cube-step";
import { expect, type Page, test } from "./test";

/**
 * 6×6·7×7로 넓히기(docs/47 16-29): 해법 배우기 6×6·7×7 탭 둘에 같은 과정이 보이고, 5×5 축소법 끝 「다음에 할 것」이
 * 이 과정을 권하며, 단원은 그 크기 큐브로 열린다. 공식과 해 보기 상황은 단위 시험 big67-path.test.ts가 본다.
 */

/** 사이트 지금 크기(docs/47 16-28)를 미리 둔다 */
async function currentSize(page: Page, n: number) {
  await page.addInitScript((size) => {
    localStorage.setItem("cube.size.v1", JSON.stringify({ v: 1, n: size }));
  }, n);
}

test("6×6·7×7로 넓히기: 지금 크기 7이면 7×7 탭에 과정이 보이고, 6×6 탭에도 같은 과정이 있다", async ({
  page,
}, info) => {
  await no3d(page);
  await currentSize(page, 7);
  await page.goto("/cube/methods");
  await expect(page.locator("[data-course-sizes]")).toHaveAttribute(
    "data-value",
    "7",
  );
  await expect(
    page.locator('[data-course-size="7"] [data-card-course="big-666-777"]'),
  ).toBeVisible();
  await shot(page, "big67-methods-7", info.project.name);
  await page.locator('[data-size-tab="6"]').click();
  await expect(
    page.locator('[data-course-size="6"] [data-card-course="big-666-777"]'),
  ).toBeVisible();
  // 카드를 누르면 강의 화면에 강 셋
  await page.locator('[data-card-course="big-666-777"]').click();
  await expect(
    page.locator('[data-course-screen="big-666-777"] [data-lesson]'),
  ).toHaveCount(3);
  // 탭을 누르면 지금 크기도 바뀐다(하는 화면 규칙)
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("cube.size.v1") ?? ""))
    .toContain('"n":6');
});

test("6×6·7×7로 넓히기: 5×5 축소법 끝 「다음에 할 것」이 권하고, 단원은 7×7·6×6 큐브로 열린다", async ({
  page,
}) => {
  await no3d(page);
  // 5×5 축소법의 마지막 강(2026-12-02부터 「3×3 맞추기」)
  await page.goto("/cube/learn/555-as-333");
  await goStep(page, (await page.locator(`${PAGES} li`).count()) - 1);
  const next = page.locator(
    '[data-course-next="555-reduction"] [data-next-course="big-666-777"]',
  );
  await expect(next).toHaveAttribute("data-next-recommended", "");
  await next.click();
  await expect(page.locator("main")).toHaveAttribute(
    "data-cube-learn",
    "big67-centers",
  );
  await goToStep(page, "try");
  await expect(page.locator('[data-cube-poster="7"]').first()).toBeVisible();

  await page.goto("/cube/learn/big67-parity-666");
  await goToStep(page, "try");
  await expect(page.locator('[data-cube-poster="6"]').first()).toBeVisible();
});

// 3D 장면을 강마다 따로 띄워 시험을 셋으로 나눈다(한 시험에 이으면 GPU 없는 CI에서 1분 가까이 걸렸다).
// 7×7 둘은 그려지는지만 보므로 `lowQuality`로 돌리고, 6×6은 기본 품질로 큰 큐브를 그려 본다
test(
  "6×6·7×7로 넓히기: 3D로 7×7 막대 넣기 시연이 그려진다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await lowQuality(page);
    await openStep(page, "big67-centers", (s) => s.kind === "demo");
    // 보이는 첫 장까지(그 전에 끝내면 남은 GPU 일이 같은 작업자의 다음 시험을 멈춘다)
    await cubeDrawn(
      page.locator("[data-cube-demo] [data-cube-canvas][data-cube-ready]"),
    );
    await shot(page, "big67-centers-demo", info.project.name);
  },
);

test(
  "6×6·7×7로 넓히기: 3D로 7×7 엣지 해 보기가 그려진다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await lowQuality(page);
    await openStep(page, "big67-edges", (s) => s.kind === "try");
    await cubeDrawn(
      page.locator("[data-cube-canvas][data-cube-ready]").first(),
    );
    await shot(page, "big67-edges-try", info.project.name);
  },
);

test(
  "6×6·7×7로 넓히기: 3D로 6×6 패리티 해 보기가 그려지고 안쪽 두 층 칩이 보인다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 큐브 자리를 줄인다. 기본 품질은 GPU 없는 CI에서 그리는 넓이만큼 오래 걸린다
    await page.setViewportSize({ width: 360, height: 640 });
    await openStep(page, "big67-parity-666", (s) => s.kind === "try");
    // 보이는 첫 장까지 기다린 뒤 다음 쪽으로 간다(그 전에는 GPU 없는 CI에서 페이지가 몇 초 멈춘다)
    await cubeDrawn(
      page.locator("[data-cube-canvas][data-cube-ready]").first(),
    );
    await shot(page, "big67-parity-try", info.project.name);
    // 안쪽 두 층(2-3Rw) 토끼이빨: 글 속 2-3Rw2가 한 수 칩으로 보인다
    await goStep(page, 3);
    await expect(
      page.locator('[data-move-chip="2-3Rw2"]').first(),
    ).toBeVisible();
    await shot(page, "big67-parity-both", info.project.name);
  },
);

test("큰 큐브 해 보기: 강이 쓰는 안쪽 층·여러 층 수를 큐브 아래 단추로 칠 수 있다", async ({
  page,
}) => {
  // 2026-12-06 큰 큐브 처음 온 사람 점검: 해 보기의 「2R U 2R'을 쳐 보세요」에 2R 단추가 없어, 휴대폰에서는 칠 길이
  // 없었다(3D를 밀면 한 층씩만 돌고, 3D가 없는 기기는 안쪽 층도 못 돌린다). learn/lesson-buttons.ts
  await no3d(page);
  await page.goto("/cube/learn/444-centers");
  await goToStep(page, "try");
  const buttons = page.locator("[data-cube-buttons]");
  await expect(buttons.locator('[data-cube-button="2R"]')).toBeVisible();
  await expect(buttons.locator('[data-cube-button="Uw"]')).toBeVisible();
  await expect(
    page.locator("[data-cube-stage][data-input-ready]"),
  ).toBeVisible();
  await buttons.locator('[data-cube-button="2R"]').click();
  await buttons.locator('[data-cube-button="U"]').click();
  await buttons.getByRole("switch", { name: "' 반대" }).click();
  await buttons.locator('[data-cube-button="2R"]').click();
  await expect(page.locator("[data-cube-try]")).toHaveAttribute(
    "data-cube-passed",
    "",
  );

  // 키 해석기가 읽지 못하는 안쪽 두 층(2-3Rw)도 단추로 돈다
  await page.goto("/cube/learn/big67-parity-666");
  await goToStep(page, "try");
  await expect(
    page.locator("[data-cube-stage][data-input-ready]"),
  ).toBeVisible();
  const colors = () =>
    page
      .locator("[data-cube-stage] [data-cube-posters] [data-sticker]")
      .evaluateAll((rs) => rs.map((r) => r.getAttribute("fill")).join(","));
  const start = await colors();
  await page.locator('[data-cube-buttons] [data-cube-button="2-3Rw"]').click();
  await expect.poll(colors).not.toBe(start);
  // 긴 이름(2-3Rw)도 단추 안에서 꺾이거나 넘치지 않는다(폭 44px 고정일 때 「2- / 3Rw」로 꺾였다)
  const moves = page.locator("[data-cube-buttons] [data-cube-button]");
  await expect(moves).not.toHaveCount(0);
  const overflow = await moves.evaluateAll((els) =>
    els
      .filter(
        (el) =>
          el.scrollWidth > el.clientWidth ||
          getComputedStyle(el).whiteSpace !== "nowrap",
      )
      .map((el) => el.getAttribute("data-cube-button")),
  );
  expect(overflow).toEqual([]);
});

test("휴대폰 강·해법 화면: 시연 조작·먼저 배울 강의·해 보기 곁 단추·마지막 쪽·크기 탭도 누르는 자리 44px 이상", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 2026-12-06 큰 큐브 처음 온 사람 점검: 시연 조작 32px, 「먼저 배우면 좋아요」 링크 32px, 「거울」·「키·색 설정」 32px,
  // 마지막 쪽 「강 끝내기」·「다음 강」 36px, 「N쪽 해 보기 남음」 26px, 해법 목록 크기 탭 28px였다
  await no3d(page);
  const heights = (sel: string) =>
    page
      .locator(sel)
      .evaluateAll((els) =>
        els
          .filter((el) => el.getBoundingClientRect().height > 0)
          .map(
            (el) =>
              `${(el.textContent ?? "").trim().slice(0, 12)}:${Math.round(el.getBoundingClientRect().height)}`,
          ),
      );
  const short = async (sel: string) => {
    await expect(page.locator(sel).filter({ visible: true })).not.toHaveCount(
      0,
    );
    return (await heights(sel)).filter((s) => Number(s.split(":").pop()) < 44);
  };

  await page.goto("/cube/learn/444-centers");
  expect(await short("[data-course-requires] a")).toEqual([]);
  for (const name of ["⏮ 처음으로", "◀ 한 수 뒤", "▶ 재생", "한 수 앞 ▶"]) {
    const box = await page.getByRole("button", { name }).boundingBox();
    expect(Math.round(box?.height ?? 0), name).toBeGreaterThanOrEqual(44);
  }
  await goToStep(page, "try");
  expect(await short('a[href="/cube/settings"]')).toEqual([]);
  // 마지막 쪽(끝내기·연습·다음 강·해 보기 남음)
  await goStep(page, (await page.locator(`${PAGES} li`).count()) - 1);
  expect(await short("[data-lesson-nav] a, [data-lesson-nav] button")).toEqual(
    [],
  );

  await page.goto("/cube/methods");
  expect(await short("[data-size-tab]")).toEqual([]);
});
