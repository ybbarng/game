import { STANDARD_RULES as BASEBALL } from "@game/baseball-engine";
import { STANDARD_RULES as NYRONGPPONG } from "@game/nyrongppong-engine";
import { STANDARD_RULES as YUT } from "@game/yut-engine";

import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { cutTexts, widenText } from "./word-wrap";

/** 온라인 방에서 쓸 수 있는 가장 긴 이름(12자). 띄어쓰기가 있는 것과 없는 것 */
const NAMES = [
  "나는보이지않는사람이다요",
  "하늘을나는고래의친한친구",
  "바다를 걷는 여우 친구",
  "숲속에사는다람쥐의큰형님",
];

/** 아직 아무것도 두지 않은 대국의 복기 기록 파일 */
const archiveOf = (game: string, rules: unknown, seed: number) => ({
  name: `${game}.json`,
  mimeType: "application/json",
  buffer: Buffer.from(
    JSON.stringify({
      version: 1,
      games: [
        {
          id: `online:${game}`,
          game,
          mode: "online",
          startedAt: 1794884400000,
          updatedAt: 1794885000000,
          rules,
          seed,
          log: [],
          seat: 0,
          seatNames: NAMES,
          rounds: 1,
          over: false,
        },
      ],
    }),
  ),
});

/** 상자 안에서 이 글을 그대로 담은 가장 안쪽 요소의 글이 상자 밖으로 나가지 않고 모두 보인다 */
async function expectWhole(box: Locator, text: string) {
  const el = box.getByText(text).first();
  await expect(el).toBeVisible();
  const hidden = await el.evaluate(
    (e) =>
      e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1,
  );
  expect(hidden, text).toBe(false);
}

const GAMES: {
  game: string;
  rules: unknown;
  seed: number;
  /** 화면에 이대로 보여야 하는 이름(「나」 말고) */
  shown: string[];
  /** 이름이 놓인 상자 */
  box: (page: Page) => Locator;
}[] = [
  {
    // 이 씨앗은 마지막 자리가 선이다
    game: "nyrongppong",
    rules: NYRONGPPONG,
    seed: 3,
    shown: [`${NAMES[1]}`, `${NAMES[2]}`, `${NAMES[3]} (선)`],
    box: (page) => page.locator("[data-replay-seat]"),
  },
  {
    game: "baseball",
    rules: BASEBALL,
    seed: 1,
    shown: [`${NAMES[1]}의 물음`],
    box: (page) => page.locator("main section h2"),
  },
  {
    game: "yut",
    rules: YUT,
    seed: 1,
    shown: [`${NAMES[1]}`],
    box: (page) => page.locator("[data-side]"),
  },
];

for (const { game, rules, seed, shown, box } of GAMES)
  test(
    `다시 보기: 가장 좁은 휴대폰에서도 12자 이름이 잘리지 않는다(${game})`,
    { tag: "@only-phone-portrait" },
    async ({ page }, info) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto("/review");
      await page
        .getByLabel("복기 기록 파일")
        .setInputFiles(archiveOf(game, rules, seed));
      await page.getByRole("button", { name: /· 친구와/ }).click();
      await expect(box(page).first()).toBeVisible();
      // 휴대폰마다 한글 너비가 달라 넓은 글꼴로 잰다
      await widenText(page.locator("body"));
      await page.screenshot({ path: info.outputPath(`names-${game}.png`) });
      for (const name of shown) await expectWhole(box(page), name);
      for (const one of await atLeastOne(box(page)))
        expect(await cutTexts(one)).toEqual([]);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    },
  );
