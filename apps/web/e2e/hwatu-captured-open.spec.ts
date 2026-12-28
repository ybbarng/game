import { prepareFast, TEST_SPEED } from "./fast";
import { openScene, type Scene } from "./hwatu-scene";
import { resizeTable } from "./resize";
import { expect, holdClock, type Page, test } from "./test";
import { widenText } from "./word-wrap";

/*
 * 고스톱·민화투에서 자리 판을 누르면 그 사람이 먹은 패가 겹치지 않게 펼쳐지는지. 펼친 배치의 셈은 단위 시험
 * (`hwatu/captured-open.test.ts`)이 보고, 여기서는 화면에 놓인 자리와 여닫기를 본다
 */

const SIZES = [
  [320, 568],
  [390, 844],
  [568, 320],
  [1280, 800],
] as const;

async function open(
  page: Page,
  game: "gostop" | "minhwatu",
  players: number,
  scene: Scene,
) {
  await prepareFast(page, {
    [`${game}-settings`]: { state: { players }, version: 0 },
    "mighty-settings": {
      state: {
        speed: TEST_SPEED,
        sound: false,
        botNames: ["하늘빛", "민준", "서연"],
      },
      version: 0,
    },
  });
  await page.goto(`/${game}?seed=7`);
  await page.getByRole("button", { name: /나홀로/ }).click();
  await openScene(page, game, scene);
}

const panel = (page: Page) =>
  page.getByRole("region", { name: "펼친 먹은 패" });

/** 펼친 상자에서 밖으로 나가거나 서로 겹친 카드·글, 상자가 가린 가운데 판·손패·차례 안내 */
const openProblems = (page: Page) =>
  panel(page).evaluate((el) => {
    const problems: string[] = [];
    const box = el.getBoundingClientRect();
    const over = (a: DOMRect, b: DOMRect) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const textBox = (e: Element) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      return range.getBoundingClientRect();
    };
    const items = [
      ...[...el.querySelectorAll<HTMLElement>("[data-card]")].map((e) => ({
        name: `카드 ${e.dataset.card}`,
        rect: e.getBoundingClientRect(),
      })),
      ...[...el.querySelectorAll<HTMLElement>("[data-open-label]")].map(
        (e) => ({ name: `이름 ${e.innerText}`, rect: textBox(e) }),
      ),
    ];
    for (const [i, { name, rect }] of items.entries()) {
      if (
        rect.left < box.left ||
        rect.right > box.right ||
        rect.top < box.top ||
        rect.bottom > box.bottom
      )
        problems.push(`밖: ${name}`);
      for (const other of items.slice(i + 1))
        if (over(rect, other.rect))
          problems.push(`겹침: ${name}·${other.name}`);
    }
    for (const [name, selector] of [
      ["가운데 판", 'section[aria-label="판"]'],
      ["내 손패", 'section[aria-label="내 손패"]'],
      ["차례 안내", '[role="status"]'],
    ] as const) {
      const seen = [...document.querySelectorAll(selector)].map((e) =>
        e.getBoundingClientRect(),
      );
      if (!seen.some((rect) => rect.width > 0 && rect.height > 0))
        problems.push(`없음: ${name}`);
      if (seen.some((rect) => over(box, rect))) problems.push(`가림: ${name}`);
    }
    return problems;
  });

for (const { game, players, scene, cards } of [
  {
    game: "gostop",
    players: 3,
    scene: { seed: 414692, moves: 18 },
    cards: 19,
  },
  {
    game: "minhwatu",
    players: 3,
    scene: { seed: 67360, moves: 20 },
    cards: 24,
  },
] as const)
  test(
    `${game === "gostop" ? "고스톱" : "민화투"}: 가장 많이 먹은 자리 판을 누르면 먹은 패가 가려지는 카드 없이 펼쳐지고 바닥과 손패는 그대로 보인다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page, game, players, scene);
      await page.getByRole("button", { name: "하늘빛 먹은 패 펼치기" }).click();
      await expect(panel(page).locator("[data-card]")).toHaveCount(cards);
      for (const [width, height] of SIZES) {
        await resizeTable(page, width, height);
        const at = `${width}×${height}`;
        // 눕힌 휴대폰에서 스물넉 장은 한 줄뿐이라 겹친다. 그때는 달 숫자가 보이는 만큼 남긴다(단위 시험)
        const allowed = width === 568 && cards > 20;
        const problems = async () =>
          (await openProblems(page)).filter(
            (p) => !(allowed && /^겹침: 카드 \S+·카드 /.test(p)),
          );
        await expect.poll(problems, at).toEqual([]);
        // 글꼴이 넓은 기기에서도 묶음 이름이 카드에 닿지 않는다
        await widenText(panel(page));
        expect(await problems(), `${at} 넓은 글꼴`).toEqual([]);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`${game}-open-${width}.png`),
        });
      }
    },
  );

for (const { ask, scene, answers, play } of [
  {
    ask: "고 또는 스톱",
    // 이미 1고를 불러 글이 가장 길다
    scene: { seed: 1601, moves: 24 },
    answers: ["고", "스톱"],
  },
  {
    ask: "먹을 카드 고르기",
    scene: { seed: 3338, moves: 21 },
    answers: [],
  },
  {
    ask: "흔들기·폭탄",
    scene: { seed: 4397, moves: 14 },
    answers: ["폭탄", "한 장만 내기"],
    play: "02p",
  },
] as { ask: string; scene: Scene; answers: string[]; play?: string }[])
  test(
    `고스톱 「${ask}」: 답을 정하는 동안에도 상대가 먹은 패를 펼쳐 보고, 물음 창은 잘리지 않고 펼친 상자와 떨어져 있다`,
    {
      tag: "@only-phone-portrait",
    },
    async ({ page }, info) => {
      await open(page, "gostop", 3, scene);
      if (play) {
        const card = page.locator(
          `[aria-label="내 손패"] [data-card="${play}"]`,
        );
        await card.click();
        await card.click();
      }
      const prompt = page.getByRole("dialog", { name: ask });
      await expect(prompt).toBeVisible();
      for (const [width, height] of SIZES) {
        await resizeTable(page, width, height);
        const at = `${width}×${height}`;
        await page
          .getByRole("button", { name: "하늘빛 먹은 패 펼치기" })
          .click();
        await widenText(prompt);
        const gap = async () => {
          const box = await panel(page).boundingBox();
          const asked = await prompt.boundingBox();
          return box && asked ? asked.y - (box.y + box.height) : Number.NaN;
        };
        await expect.poll(gap, at).toBeGreaterThan(3);
        await expect(prompt, at).toBeInViewport({ ratio: 1 });
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`ask-${width}.png`),
        });
        await panel(page).getByRole("button", { name: "민준" }).click();
        await panel(page).getByRole("button", { name: "먹은 패 접기" }).click();
        for (const name of answers)
          await prompt
            .getByRole("button", { name, exact: true })
            .click({ trial: true });
      }
      await prompt.getByRole("button").last().click();
      await expect(prompt).toHaveCount(0);
    },
  );

test("고스톱: 손패를 거듭 누르던 손가락이 막 뜬 물음 창의 답을 누르지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.clock.install();
  await open(page, "gostop", 3, { seed: 4397, moves: 14 });
  // 눕힌 휴대폰에서는 답 단추가 손패 위에 뜬다
  await resizeTable(page, 568, 320);
  const card = page.locator('[aria-label="내 손패"] [data-card="02p"]');
  await card.click();
  // 답을 받지 않는 짧은 동안을 놓치지 않게 시계를 멈추고 낸다
  await holdClock(page);
  await card.click();
  const prompt = page.getByRole("dialog", { name: "흔들기·폭탄" });
  const answer = prompt.getByRole("button", { name: "폭탄" });
  const at = await answer.boundingBox();
  if (!at) throw new Error("답 단추가 보이지 않는다");
  const press = () =>
    page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await press();
  await expect(prompt).toBeVisible();
  await page.clock.fastForward(500);
  await expect(answer).toHaveCSS("pointer-events", "auto");
  await press();
  await expect(prompt).toHaveCount(0);
});

test("민화투: 펼친 먹은 패는 키보드로 여닫고, 판이 진행돼도 열린 채 새로 먹은 패를 더해 보인다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await open(page, "minhwatu", 2, { seed: 436, moves: 14 });
  await expect(page.getByRole("status")).toContainText("내 차례");
  const mine = page.getByRole("button", { name: "내 먹은 패 펼치기" });
  const pressed = panel(page).locator('[aria-pressed="true"]');

  await mine.focus();
  await page.keyboard.press("Enter");
  await expect(mine).toHaveAttribute("aria-expanded", "true");
  await expect(pressed).toHaveText("나");
  await expect(pressed).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(mine).toBeFocused();

  // 카드를 고르고 마우스로 이 사람 저 사람의 패를 펼쳐 본 뒤 Enter로 낸다. 초점이 마우스로 누른 단추에 남으면
  // Enter가 상자를 접는다
  await mine.evaluate((el) => (el as HTMLElement).blur());
  const hand = page.getByRole("region", { name: "내 손패" });
  const held = await hand.locator("[data-card]").count();
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "하늘빛 먹은 패 펼치기" }).click();
  await panel(page).getByRole("button", { name: "먹은 패 접기" }).click();
  await mine.click();
  await panel(page).getByRole("button", { name: "하늘빛" }).click();
  await expect(pressed).toHaveText("하늘빛");
  const cards = panel(page).locator("[data-card]");
  const before = await cards.count();
  await page.keyboard.press("Enter");
  await expect(hand.locator("[data-card]")).toHaveCount(held - 1);
  await expect(pressed).toHaveText("하늘빛");

  const status = page.getByRole("status");
  // 컴퓨터가 먹을 때까지 둔다. 씨앗으로 정한 판이라 늘 같은 차례에 먹는다
  await expect
    .poll(
      async () => {
        if ((await cards.count()) > before) return true;
        const text = (await status.count()) ? await status.innerText() : "";
        if (text.includes("내 차례"))
          await hand.getByRole("button").first().click();
        return false;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  await expect(pressed).toHaveText("하늘빛");
});
