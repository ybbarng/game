import {
  goStep,
  goToStep,
  inputReady,
  keysFor,
  no3d,
  PAGES,
  shot,
  useNotationKeys,
} from "./cube";
import { expect, type Page, test } from "./test";

/**
 * 큐브 배우기의 무작위 해 보기 두 단계 힌트, 마무리 진행 띠, 단계까지 남는 진도(docs/47 8-1).
 * 「표기」 배치로 친다. 3D 그림은 보지 않으므로 끈다(`no3d`).
 */

test.beforeEach(({ page }) => no3d(page));

/** 마지막 단계(무작위 해 보기)로 간다 */
async function goLast(page: Page) {
  const count = await page.locator(`${PAGES} li`).count();
  await goStep(page, count - 1);
}

/** 힌트 2가 보이는 다음 수를 친다(접혀 있으면 힌트 2를 누른다) */
async function playHint(page: Page): Promise<void> {
  const chip = page.locator("[data-cube-hint]");
  if ((await chip.count()) === 0)
    await page.locator("[data-cube-hint-move]").click();
  const move = (await chip.getAttribute("data-cube-hint")) as string;
  const before = await page.locator("[data-cube-try]").textContent();
  for (const k of keysFor(move)) await page.keyboard.press(k);
  // 친 수가 들어갔을 때까지(수 세기가 바뀐다. 큐브 돌리기는 세지 않으니 힌트 칩이 바뀌는 것으로도 본다)
  await expect
    .poll(async () => {
      const now = await page.locator("[data-cube-try]").textContent();
      return now !== before;
    })
    .toBe(true);
}

test(
  "무작위 해 보기: 힌트 1은 지금 경우, 힌트 2는 다음 수, 따라 치면 통과",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/learn?lesson=333-white-cross");
    await goLast(page);
    await inputReady(page);
    await expect(page.getByText("정해진 모범 답 없음")).toHaveCount(0);
    await page.locator("[data-cube-hint-case]").click();
    await expect(page.locator("[data-cube-taught-case]")).toHaveAttribute(
      "data-cube-taught-case",
      /^흰-(빨강|초록|주황|파랑) 엣지: (아래|가운데|위) 층.*$/,
    );
    await expect(page.locator("[data-cube-hint]")).toHaveCount(0);
    await shot(page, "learn-hint-case", info.project.name);
    await page.locator("[data-cube-hint-move]").click();
    await expect(page.locator("[data-cube-hint]")).toHaveCount(1);
    await shot(page, "learn-hint-move", info.project.name);

    // 키보드 조작은 데스크톱만
    const tryBox = page.locator("[data-cube-try]");
    for (let i = 0; i < 40; i++) {
      if ((await tryBox.getAttribute("data-cube-passed")) !== null) break;
      await playHint(page);
    }
    await expect(tryBox).toHaveAttribute("data-cube-passed", "");
  },
);

test(
  "마무리: 일곱 단계 진행 띠가 맞은 단계를 따라가고 칸마다 단원으로 잇는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await useNotationKeys(page);
    await page.goto("/cube/learn?lesson=333-beginner-finale");
    await goToStep(page, "try");
    await inputReady(page);
    const progress = page.locator("[data-finale-progress]");
    await expect(progress).toHaveAttribute("data-finale-progress", "0");
    await expect(progress.locator("[data-finale-cell]")).toHaveCount(7);
    await expect(progress.locator("[data-finale-review]")).toHaveAttribute(
      "data-finale-review",
      "333-white-cross",
    );
    await expect(progress.locator("[data-finale-cell='4'] a")).toHaveAttribute(
      "href",
      "/cube/learn?lesson=333-ll-edges",
    );
    await page.locator("[data-cube-hint-case]").click();
    await shot(page, "learn-finale-strip", info.project.name);

    // 키보드 조작은 데스크톱만
    // 힌트대로 흰 십자까지: 띠가 1단계 맞음으로 바뀐다
    for (let i = 0; i < 40; i++) {
      if ((await progress.getAttribute("data-finale-progress")) !== "0") break;
      await playHint(page);
    }
    await expect(progress).toHaveAttribute("data-finale-progress", "1");
    await expect(progress.locator("[data-finale-cell='0']")).toHaveAttribute(
      "data-done",
      "",
    );
  },
);

test("진도: 마지막으로 본 단계로 다시 열고, 해 보기가 남으면 꼬리표, 첫 화면은 「이어서 배우기」", async ({
  page,
}, info) => {
  await page.goto("/cube/learn?lesson=333-ll-edges");
  await goStep(page, 3);
  await page.reload();
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step",
    "3",
  );
  // 마지막 단계가 해 보기가 아닌 단원(첫 층 코너: 끝에 뒤집기 둘러보기·고르기)의 끝에서 꼬리표
  await page.goto("/cube/learn?lesson=333-first-corners-up");
  await goLast(page);
  const left = page.locator("[data-lesson-try-left]");
  await expect(left).toBeVisible();
  // 해 보기가 남으면 「다음 강」은 강조색이 아니다
  await expect(page.locator("[data-lesson-next]")).toHaveAttribute(
    "data-lesson-next",
    "plain",
  );
  await shot(page, "learn-try-left", info.project.name);
  // 누르면 그 해 보기로
  const at = (await left.getAttribute("data-lesson-try-left")) as string;
  await left.click();
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step",
    at,
  );
  await page.goto("/cube/learn?lesson=333-ll-edges");
  await page.goto("/cube");
  // 첫 화면 「다음에 할 것」이 보던 단원으로 잇는다(docs/47 16-5)
  const cont = page.locator("[data-cube-next]");
  await expect(cont).toHaveAttribute("data-cube-next", "first-solve");
  await expect(cont).toContainText("처음 맞추기 이어서: 옆면 맞추기");
  await expect(cont).toHaveAttribute("href", "/cube/learn?lesson=333-ll-edges");
  await shot(page, "home-next-continue", info.project.name);
});

/** 쪽 칸마다 지금 쪽·마침, 글자 대비(반투명 바탕은 조상 바탕에 겹쳐 계산), 바탕색, 테두리 유무 */
async function pageCells(page: Page) {
  return page.locator(`${PAGES} li button`).evaluateAll((buttons) => {
    // 계산된 색은 oklch 등으로 올 수 있어 캔버스에 칠해 sRGB로 읽는다
    const ctx = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    }) as CanvasRenderingContext2D;
    const parse = (c: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r: r ?? 0, g: g ?? 0, b: b ?? 0, a: (a ?? 0) / 255 };
    };
    type C = ReturnType<typeof parse>;
    const over = (top: C, under: C): C => ({
      r: top.r * top.a + under.r * (1 - top.a),
      g: top.g * top.a + under.g * (1 - top.a),
      b: top.b * top.a + under.b * (1 - top.a),
      a: 1,
    });
    const bgOf = (el: Element): C => {
      const layers: C[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c.a > 0) layers.push(c);
        if (c.a >= 1) break;
      }
      let acc: C = { r: 0, g: 0, b: 0, a: 1 };
      for (const l of layers.reverse()) acc = over(l, acc);
      return acc;
    };
    const lum = (c: C) => {
      const ch = (v: number) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
    };
    return buttons.map((b) => {
      const bg = bgOf(b);
      const fg = over(parse(getComputedStyle(b).color), bg);
      const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x) as [
        number,
        number,
      ];
      return {
        current: b.getAttribute("aria-current") === "step",
        done: b.hasAttribute("data-step-done"),
        contrast: (hi + 0.05) / (lo + 0.05),
        bg: `${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)}`,
        ring: getComputedStyle(b).boxShadow !== "none",
      };
    });
  });
}

test("쪽 칸: 지금 쪽·마친 쪽·둘 다인 쪽·둘 다 아닌 쪽이 바탕·테두리로 갈리고, 글자 대비는 모두 4.5:1 이상", async ({
  page,
}, info) => {
  await page.goto("/cube/learn?lesson=333-ll-cross");
  // 5번(0부터 4) 고르기를 풀면 그 칸은 지금 쪽이면서 마친 쪽
  await goStep(page, 4);
  await page.locator('[data-choice="0"]').click();
  await expect(
    page.locator(`${PAGES} li`).nth(4).locator("button"),
  ).toHaveAttribute("data-step-done", "");
  const both = await pageCells(page);
  await shot(page, "lesson-pages-current-done", info.project.name);
  // 첫 쪽으로 가면 5번은 마친 쪽만, 첫 쪽은 지금 쪽
  await goStep(page, 0);
  const after = await pageCells(page);
  await shot(page, "lesson-pages-current", info.project.name);

  const cells = [...both, ...after];
  for (const c of cells)
    expect(c.contrast, JSON.stringify(c)).toBeGreaterThanOrEqual(4.5);
  const look = new Map<string, string>();
  for (const c of cells) {
    const kind = `${c.current ? "지금" : "-"}/${c.done ? "마침" : "-"}`;
    look.set(kind, `${c.bg} ${c.ring ? "테두리" : ""}`);
  }
  // 네 갈래가 모두 나왔고, 생김새(바탕·테두리)가 서로 다르다
  expect([...look.keys()].sort()).toEqual(
    ["-/-", "-/마침", "지금/-", "지금/마침"].sort(),
  );
  expect(new Set(look.values()).size).toBe(4);
  // 지금 쪽만 테두리
  for (const c of cells) expect(c.ring, JSON.stringify(c)).toBe(c.current);
});

test("진도: 해 보기 밖의 마친 단계(고르기)도 다시 열면 초록으로 남는다", async ({
  page,
}) => {
  await page.goto("/cube/learn?lesson=333-ll-cross");
  // 5번(0부터 4): ㄱ자를 어떻게 쥘지 고르기(답 0)
  await goStep(page, 4);
  const third = page.locator(`${PAGES} li`).nth(4).locator("button");
  await expect(page.locator("[data-step-kind]")).toHaveAttribute(
    "data-step-kind",
    "quiz",
  );
  await page.locator('[data-choice="0"]').click();
  await expect(third).toHaveAttribute("data-step-done", "");
  await page.reload();
  await goStep(page, 0);
  await expect(third).toHaveAttribute("data-step-done", "");
});
