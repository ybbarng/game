import { textWidth } from "../src/hwatu/plate-plan";
import { hwatuLayout, pilesBeside } from "../src/hwatu/table-layout";
import { prepareFast, TEST_SPEED } from "./fast";
import { openScene, type Scene } from "./hwatu-scene";
import { resizeTable } from "./resize";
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
        await resizeTable(page, width, height);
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
        await resizeTable(page, width, height);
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

/** 가운데 판에서 더미·뒤집은 패·뻑 글, 바닥 카드, 상대 손패 뒷면, 판 아래 두 줄 글이 서로 겹친 것 */
const pileProblems = (board: Locator) =>
  board.evaluate((el) => {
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
    )?.parentElement;
    const piles: Box[] = [
      { name: "더미", r: deck.getBoundingClientRect() },
      ...(flipped
        ? [{ name: "뒤집은 패", r: flipped.getBoundingClientRect() }]
        : []),
      ...boxes("뻑", el, "[data-ppuk]"),
    ];
    const lines = [
      text("앞 걸음", el.querySelector("p[aria-live]") as Element),
      text("상태 줄", el.querySelector("[role=status]") as Element),
    ];
    const fans = boxes("뒷면", document, "[data-fan] > span");
    const cards = boxes("바닥", el, '[aria-label="바닥"] [data-card]');
    const over = (a: Box, b: Box) =>
      Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 &&
      Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1;
    const problems: string[] = [];
    for (const [i, a] of piles.entries())
      for (const b of piles.slice(i + 1))
        if (over(a, b)) problems.push(`${a.name}·${b.name}`);
    for (const a of [...piles, ...cards])
      for (const b of [...lines, ...fans])
        if (over(a, b)) problems.push(`${a.name}·${b.name}`);
    return problems;
  });

/** 화투 판을 재는 작은 화면: 세로로 좁은 것과 눕힌 휴대폰 */
const BOARD_SIZES = [
  ...SIZES,
  [360, 640],
  [375, 667],
  [667, 375],
  [844, 390],
  [932, 430],
] as const;

/** 처음 손패 장수(`hwatuLayout`의 `handMax`) */
const HAND = { 2: 10, 3: 7, 4: 5 } as const;

/** 가운데 판에 놓을 것이 많은 내 차례 장면. `see`는 판에 보여야 하는 글, `months`는 바닥 묶음 수 */
const BOARDS: {
  what: string;
  game: "gostop" | "minhwatu";
  players: keyof typeof HAND;
  scene: Scene;
  see?: string[];
  months?: number;
}[] = [
  ...(
    [
      ["gostop", 2, { seed: 881, moves: 5 }],
      ["gostop", 3, { seed: 779, moves: 4 }],
      ["minhwatu", 2, { seed: 436, moves: 4 }],
      ["minhwatu", 3, { seed: 4089, moves: 12 }],
      ["minhwatu", 4, { seed: 480, moves: 7 }],
    ] as const
  ).map(([game, players, scene]) => ({
    what: "바닥이 열두 묶음으로 가득 찬",
    game,
    players,
    scene,
    months: 12,
  })),
  // 바닥에 같은 달이 둘이라 뒤집은 패로 무엇을 먹을지 내가 고른다
  ...(
    [
      [2, { seed: 13, moves: 5 }],
      [3, { seed: 4, moves: 6 }],
      [4, { seed: 19, moves: 6 }],
    ] as const
  ).map(([players, scene]) => ({
    what: "뒤집은 패를 고르는",
    game: "minhwatu" as const,
    players,
    scene,
    see: ["뒤집은 패"],
  })),
  {
    what: "뻑이 둘일 때 먹을 카드를 고르는",
    game: "gostop",
    players: 2,
    scene: { seed: 597, moves: 9 },
    see: ["뻑: "],
  },
  {
    what: "뻑이 둘일 때 먹을 카드를 고르는",
    game: "gostop",
    players: 3,
    scene: { seed: 1255, moves: 6 },
    see: ["뻑: "],
  },
];

for (const { what, game, players, scene, see = [], months } of BOARDS) {
  const name = game === "gostop" ? "고스톱" : "민화투";
  test(
    `${name} ${players}명: ${what} 장면에서 가운데 판의 카드와 글이 서로 겹치지 않는다`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await open(page, game, new RegExp(`나홀로 ${name}`), players);
      await openScene(page, game, scene);
      const board = page.getByRole("region", { name: "판", exact: true });
      if (months)
        await expect(board.locator("[data-month]")).toHaveCount(months);
      for (const text of see) await expect(board).toContainText(text);
      for (const [width, height] of BOARD_SIZES) {
        const at = `${width}×${height}`;
        await resizeTable(page, width, height);
        // 앞 크기의 배치를 재고 있지 않은지: 기다리지 않고 잰 판이 이 크기의 배치와 같다
        const layout = hwatuLayout(width, height, players, HAND[players]);
        const rect = await board.boundingBox();
        expect(rect?.width, at).toBeCloseTo(layout.center.w, 0);
        expect(rect?.height, at).toBeCloseTo(layout.center.h, 0);
        await expect.poll(() => pileProblems(board), at).toEqual([]);
        for (const text of see) await expect(board).toContainText(text);
        // 두 줄이 되면 앞 걸음 글을 카드 쪽으로 밀어 올린다. 글꼴이 넓은 기기에서도 한 줄이게 여유를 본다
        expect(
          await lineSlack(
            board.getByRole("status"),
            board.locator("p[aria-live]").locator(".."),
          ),
          `${at} 상태 줄`,
        ).toBeGreaterThan(0.15);
        if (pilesBeside(layout)) {
          const deck = board.getByRole("img", { name: /^더미/ });
          expect(
            await lineSlack(deck.getByText(/장$/), deck),
            `${at} 남은 장수`,
          ).toBeGreaterThan(0.15);
        }
        await page.screenshot({
          animations: "disabled",
          path: info.outputPath(
            `board-${game}-${players}-${scene.seed}-${width}.png`,
          ),
        });
      }
    },
  );
}

test("민화투: 내 자리 판은 약 셋이 붙어도 이름과 같은 줄에 둔다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await open(page, "minhwatu", /나홀로 민화투/, 4);
  await openScene(page, "minhwatu", { seed: 82927, moves: 20 });
  const mine = page.getByRole("region", { name: "내 먹은 패" });
  await expect(mine).toContainText("비약");
  for (const width of [360, 390]) {
    await resizeTable(page, width, 800);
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
