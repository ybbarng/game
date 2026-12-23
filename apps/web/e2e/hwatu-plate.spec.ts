import { textWidth } from "../src/hwatu/plate-plan";
import { prepareFast, TEST_SPEED } from "./fast";
import { openScene, type Scene } from "./hwatu-scene";
import { expect, type Locator, type Page, test } from "./test";
import { lineSlack } from "./word-wrap";

/*
 * 화투 자리 판(`HwatuPlateHead`·`HwatuCaptured`)의 글과 카드가 판 안에 들고 서로 가리지 않는지. 표시와 먹은 패가 많은 장면을
 * 화면 크기마다 상자로 잰다. 씨앗과 걸음 수는 막 두기를 되풀이해 찾은 값이다
 */

const SIZES = [
  [320, 568],
  [390, 844],
  [740, 360],
  [1280, 800],
] as const;

/** 판 밖으로 나가거나, 잘리거나, 서로 겹친 글·카드와 어림보다 넓은 글 */
async function plateProblems(plate: Locator): Promise<string[]> {
  const { texts, problems } = await plate.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const problems: string[] = [];
    const leaves = [...el.querySelectorAll<HTMLElement>("span, b")].filter(
      (e) => e.children.length === 0 && e.innerText.trim() !== "",
    );
    const texts = leaves
      .filter((e) => !e.closest("[data-card]"))
      .map((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        const r = range.getBoundingClientRect();
        const size = Number.parseFloat(getComputedStyle(e).fontSize);
        const middle = (r.top + r.bottom) / 2;
        return {
          name: e.innerText,
          size,
          width: r.width,
          cut: e.clientWidth > 0 && e.scrollWidth > e.clientWidth,
          left: r.left,
          right: r.right,
          top: middle - size / 2,
          bottom: middle + size / 2,
        };
      });
    const cards = (selector: string) =>
      [...el.querySelectorAll<HTMLElement>(selector)].map((e) => {
        const { left, right, top, bottom } = e.getBoundingClientRect();
        return { name: `카드 ${e.dataset.card}`, left, right, top, bottom };
      });
    const taken = cards("[data-captured] [data-card]");
    const shown = cards("[data-revealed] [data-card]");
    type Box = (typeof taken)[number];
    const over = (a: Box, b: Box) =>
      Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 &&
      Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    for (const b of [...texts, ...taken])
      if (
        b.left < box.left ||
        b.right > box.right ||
        b.top < box.top ||
        b.bottom > box.bottom
      )
        problems.push(`밖: ${b.name}`);
    for (const t of texts) if (t.cut) problems.push(`잘림: ${t.name}`);
    for (const [i, a] of texts.entries())
      for (const b of [...texts.slice(i + 1), ...taken, ...shown])
        if (over(a, b)) problems.push(`겹침: ${a.name}·${b.name}`);
    for (const a of shown)
      for (const b of taken)
        if (over(a, b)) problems.push(`겹침: 흔든 ${a.name}·먹은 ${b.name}`);
    return { texts, problems };
  });
  for (const t of texts)
    if (t.width > textWidth(t.name, t.size) + 0.5)
      problems.push(`어림보다 넓음: ${t.name} ${t.width.toFixed(1)}px`);
  return problems;
}

/** 이름과 점수가 같은 줄에 있나 */
const oneLine = (plate: Locator) =>
  plate.locator("[data-seat]").evaluate((row) => {
    const mid = (e: Element | null) => {
      const r = (e as Element).getBoundingClientRect();
      return (r.top + r.bottom) / 2;
    };
    return (
      Math.abs(
        mid(row.querySelector("span")) -
          mid([...row.querySelectorAll("span")].at(-1) ?? null),
      ) < 4
    );
  });

async function open(
  page: Page,
  game: "gostop" | "minhwatu" | "nyrongppong",
  start: RegExp,
  players: number,
) {
  await prepareFast(page, {
    [`${game}-settings`]: { state: { players }, version: 0 },
    "mighty-settings": {
      state: {
        speed: TEST_SPEED,
        sound: false,
        botNames: ["하늘빛", "하늘빛", "하늘빛"],
      },
      version: 0,
    },
  });
  await page.goto(`/${game}?seed=7`);
  await page.getByRole("button", { name: start }).click();
}

const GOSTOP: { what: string; scene: Scene; see: string }[] = [
  {
    what: "2고·흔들·뻑이 모두 붙고 먹은 패가 열아홉 장",
    scene: { seed: 414692, moves: 18 },
    see: "뻑 1",
  },
  {
    what: "두 번 흔들어 넉 장을 펴 보인",
    scene: { seed: 20371, moves: 8 },
    see: "흔들 2",
  },
  {
    what: "광 없이 다섯 장, 피만 넉 장을 먹은",
    scene: { seed: 4697, moves: 7 },
    see: "피",
  },
];

for (const { what, scene, see } of GOSTOP)
  test(
    `고스톱: ${what} 자리 판의 글과 카드가 판 안에 있고 서로 가리지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page, "gostop", /나홀로 고스톱/, 3);
      await openScene(page, "gostop", scene);
      const plates = page.getByRole("region", { name: /자리$/ });
      await expect(plates.filter({ hasText: see }).first()).toBeVisible();
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(async () => (await page.locator("main").boundingBox())?.width)
          .toBe(width);
        for (const plate of await plates.all()) {
          const at = `${width}×${height} ${await plate.innerText()}`;
          await expect.poll(() => plateProblems(plate), at).toEqual([]);
          // PC의 판은 표시가 많아도 한 줄이다
          if (width === 1280) expect(await oneLine(plate), at).toBe(true);
        }
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`gostop-${scene.seed}-${width}.png`),
        });
      }
    },
  );

for (const { players, scene, yaks, see } of [
  { players: 3, scene: { seed: 67360, moves: 20 }, yaks: 4, see: "130점" },
  { players: 4, scene: { seed: 167895, moves: 18 }, yaks: 3, see: "105점" },
])
  test(
    `민화투 ${players}명: 약 ${yaks}개가 붙은 자리 판의 글과 카드가 판 안에 있고 서로 가리지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page, "minhwatu", /나홀로 민화투/, players);
      await openScene(page, "minhwatu", scene);
      const plates = page.getByRole("region", { name: /자리$|내 먹은 패/ });
      await expect(plates.filter({ hasText: see })).toBeVisible();
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(async () => (await page.locator("main").boundingBox())?.width)
          .toBe(width);
        for (const plate of await plates.all()) {
          const at = `${width}×${height} ${await plate.innerText()}`;
          await expect.poll(() => plateProblems(plate), at).toEqual([]);
        }
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`minhwatu-${players}-${width}.png`),
        });
      }
    },
  );

/** 바닥에 같은 달이 둘이라 뒤집은 패로 무엇을 먹을지 내가 고르는 장면 */
const FLIPPED = [
  { players: 2, scene: { seed: 13, moves: 5 } },
  { players: 3, scene: { seed: 4, moves: 6 } },
  { players: 4, scene: { seed: 19, moves: 6 } },
];

/** 가운데 판에서 더미·뒤집은 패, 상대 손패 뒷면, 판 아래 두 줄 글이 서로 겹친 것. `floor`면 바닥 카드도 본다 */
const pileProblems = (board: Locator, floor: boolean) =>
  board.evaluate((el, floor) => {
    type Box = { name: string; r: DOMRect };
    const boxes = (kind: string, root: ParentNode, selector: string): Box[] =>
      [...root.querySelectorAll<HTMLElement>(selector)].map((e) => ({
        name: `${kind} ${e.dataset.card ?? ""}`.trim(),
        r: e.getBoundingClientRect(),
      }));
    const text = (kind: string, e: Element): Box => {
      const range = document.createRange();
      range.selectNodeContents(e);
      return { name: kind, r: range.getBoundingClientRect() };
    };
    const deck = el.querySelector('[aria-label^="더미"]') as Element;
    const flipped = [...el.querySelectorAll("[data-card]")].find(
      (e) => !e.closest('[aria-label="바닥"]'),
    )?.parentElement as Element;
    const piles: Box[] = [
      { name: "더미", r: deck.getBoundingClientRect() },
      { name: "뒤집은 패", r: flipped.getBoundingClientRect() },
    ];
    const lines = [
      text("앞 걸음", el.querySelector("p[aria-live]") as Element),
      text("상태 줄", el.querySelector("[role=status]") as Element),
    ];
    const fans = boxes("뒷면", document, "[data-fan] > span");
    const cards = floor
      ? boxes("바닥", el, '[aria-label="바닥"] [data-card]')
      : [];
    const over = (a: Box, b: Box) =>
      Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 &&
      Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1;
    const problems: string[] = [];
    if (over(piles[0] as Box, piles[1] as Box)) problems.push("더미·뒤집은 패");
    for (const a of [...piles, ...cards])
      for (const b of [...lines, ...fans])
        if (over(a, b)) problems.push(`${a.name}·${b.name}`);
    return problems;
  }, floor);

for (const { players, scene } of FLIPPED)
  test(
    `민화투 ${players}명: 뒤집은 패를 고를 때 더미와 뒤집은 패가 상대 손패나 판 아래 글과 겹치지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page, "minhwatu", /나홀로 민화투/, players);
      await openScene(page, "minhwatu", scene);
      const board = page.getByRole("region", { name: "판", exact: true });
      await expect(board).toContainText("뒤집은 패");
      for (const [width, height] of [...SIZES, [360, 640]] as const) {
        await page.setViewportSize({ width, height });
        await expect
          .poll(async () => (await page.locator("main").boundingBox())?.width)
          .toBe(width);
        await expect
          .poll(
            () => pileProblems(board, players === 4 && width < height),
            `${width}×${height}`,
          )
          .toEqual([]);
        // 두 줄이 되면 앞 걸음 글을 카드 쪽으로 밀어 올린다. 글꼴이 넓은 기기에서도 한 줄이게 여유를 본다
        const status = board.getByRole("status");
        expect(
          await lineSlack(status, status.locator("../..")),
          `${width}×${height}`,
        ).toBeGreaterThan(0.15);
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(`minhwatu-flip-${players}-${width}.png`),
        });
      }
    },
  );

test("민화투: 내 자리 판은 약 셋이 붙어도 이름과 같은 줄에 둔다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await open(page, "minhwatu", /나홀로 민화투/, 4);
  await openScene(page, "minhwatu", { seed: 82927, moves: 20 });
  const mine = page.getByRole("region", { name: "내 먹은 패" });
  await expect(mine).toContainText("비약");
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await expect.poll(() => oneLine(mine), `${width}px`).toBe(true);
    expect(await plateProblems(mine)).toEqual([]);
  }
});

test("나이롱뽕: 넷이 하는 가장 좁은 휴대폰에서 자리 판의 글이 판 안에 있고 서로 가리지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await open(page, "nyrongppong", /나홀로 나이롱뽕/, 4);
  const plates = page.getByRole("region", { name: /자리$/ });
  await expect(plates.filter({ hasText: "선" }).first()).toBeVisible();
  for (const plate of await plates.all())
    await expect.poll(() => plateProblems(plate)).toEqual([]);
});
