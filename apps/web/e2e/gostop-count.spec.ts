import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 「남은 패 세기·확률」 두 단원(gostop/learn/count-lessons.ts). 정답·숫자·개념·지름길은 단위 시험(count-lessons.test.ts)이 본다.
 * 여기서는 그림이 내 자리에서 보이는 곳마다 한 줄로 나뉘는지(흔든 장면은 흔들어 보인 카드 줄까지), 그림 위에 「맞고」가 있는지,
 * 먹은 패가 많은 줄과 물음·풀이 글(분수를 곱하는 긴 풀이 포함)이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지,
 * 두 단원을 끝까지 풀 수 있는지 세 화면 크기로 본다.
 */

const next = (page: Page) =>
  page.getByRole("button", { name: "다음", exact: true }).click();

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

/** 글이 낱말(띄어쓰기) 경계나 「·」 바로 뒤에서만 줄이 바뀌었는지 본다(고정 규칙 3절) */
async function breaksAtSpaces(locator: Locator, what: string) {
  const { lines, words, lineWords } = await linesBreakAtSpaces(locator);
  const pieces = (ws: string[]) => ws.flatMap((w) => w.split(/(?<=·)/));
  expect(
    pieces(lineWords),
    `${what} 줄 ${JSON.stringify(lines)}이 낱말 중간에서 끊겼다`,
  ).toEqual(pieces(words));
}

async function allBreakAtSpaces(page: Page, what: string) {
  for (const [i, p] of (await atLeastOne(page.locator("main p"))).entries())
    await breaksAtSpaces(p, `${what} ${i + 1}째 문단`);
}

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();
const caption = (page: Page) => page.locator("[data-picture-caption]");

const ROWS = ["내 손패", "바닥", "내 먹은 패", "상대 먹은 패"];
const SHAKEN_ROWS = [...ROWS, "흔들어 보인 카드"];

async function open(page: Page, summary: string) {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await page.getByRole("button", { name: new RegExp(summary) }).click();
}

/** 설명 쪽: 제목이 보이고 글이 넘치지 않고 낱말 경계에서 줄이 바뀐다 */
async function explain(page: Page, title: string) {
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await allBreakAtSpaces(page, `${title} 설명`);
  await noOverflow(page);
  await next(page);
}

/** 문제 차례대로 정답 보기와, 흔든 장면(흔들어 보인 카드 줄이 있다)인지 */
type Step = readonly [answer: string, shaken: boolean];

/** 못 본 카드 세기 */
const LEFT: readonly Step[] = [
  ["0장", false],
  ["3장", false],
  ["2장", true],
  ["1장", false],
  ["3장", false],
  ["2장", true],
  ["2장", true],
  ["4장", false],
  ["2장", false],
  ["3장", true],
  ["3장", false],
  ["2장", false],
  ["3장", false],
  ["4장", true],
  ["1장", false],
  ["3장", false],
  ["2장", true],
  ["3장", false],
  ["0장", true],
  ["2장", false],
  ["3장", false],
  ["3장", true],
];

/** 뒤집을 카드와 상대 손패의 확률 */
const ODDS: readonly Step[] = [
  ["9장", false],
  ["17%", true],
  ["45%", true],
  ["30장", false],
  ["83%", true],
  ["57%", false],
  ["33%", false],
  ["40%", false],
  ["12장", false],
  ["86%", true],
  ["54%", false],
  ["43%", true],
  ["20%", true],
  ["11%", false],
  ["70%", false],
  ["46%", false],
];

for (const [name, summary, titles, steps] of [
  [
    "못 본 카드 세기",
    "달마다 아직 못 본 카드가 몇 장인지 센다",
    ["보이는 카드와 못 본 카드", "흔들어 보인 카드", "못 본 광"],
    LEFT,
  ],
  [
    "확률",
    "다음 뒤집을 카드와 상대가 쥔 카드의 확률",
    ["못 본 카드는 어디에", "다음에 뒤집을 카드", "상대가 쥐었을 확률"],
    ODDS,
  ],
] as const)
  test(`고스톱 ${name}: 보이는 곳마다 한 줄(흔든 장면은 흔들어 보인 카드 줄), 그림 위에 「맞고」, 물음·풀이가 넘치지 않고 문제를 모두 풀어 단원을 마친다`, async ({
    page,
  }, info) => {
    await open(page, summary);
    for (const title of titles) await explain(page, title);
    for (const [k, [answer, shaken]] of steps.entries()) {
      expect(await rowLabels(page), `${k + 1}번 문제 그림`).toEqual(
        shaken ? SHAKEN_ROWS : ROWS,
      );
      await expect(caption(page)).toHaveText("맞고");
      await noOverflow(page);
      await page.getByRole("button", { name: answer, exact: true }).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await noOverflow(page);
      await allBreakAtSpaces(page, `${k + 1}번 문제 풀이`);
      if (k === 0 || shaken)
        await page.screenshot({
          path: info.outputPath(`${name}-${k + 1}.png`),
          fullPage: true,
        });
      await next(page);
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
  });
