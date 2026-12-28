import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 「카드 점수 세기」(minhwatu/learn/points-lessons.ts)와 「남은 패 세기」·「뒤집을 카드와 남의 손패 확률」
 * (count-lessons.ts). 정답·숫자·개념·지름길은 단위 시험(points-lessons.test.ts·count-lessons.test.ts)이 본다.
 * 여기서는 카드 점수 그림이 내 먹은 패 한 줄, 남은 패 그림이 내 손패·바닥·세 사람의 먹은 패 다섯 줄이고 그림 위에 「셋이서」를
 * 보이는지, 설명·물음·풀이 글이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지, 문제를 끝까지 풀어 단원을 마치는지 세 화면 크기로 본다.
 * 문제 차례·정답은 단원 글의 문제 목록을 따른다. 문제를 다시 고르면 아래 목록도 고친다.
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

async function open(page: Page, summary: RegExp) {
  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page.getByRole("button", { name: summary }).click();
}

/** 설명 쪽: 제목이 보이고 글이 넘치지 않고 낱말 경계에서 줄이 바뀐다 */
async function explain(page: Page, title: string) {
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await allBreakAtSpaces(page, `${title} 설명`);
  await noOverflow(page);
  await next(page);
}

/** 정답을 골라 맞았는지 보고, 풀이 글을 본 뒤 넘어간다 */
async function solve(page: Page, option: string, what: string) {
  await page.getByRole("button", { name: option, exact: true }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
  await noOverflow(page);
  await allBreakAtSpaces(page, what);
  await next(page);
}

/** 카드 점수 세기: 문제 차례대로 정답 보기 */
const POINTS = [
  "75점",
  "65점",
  "60점",
  "25점",
  "65점",
  "70점",
  "80점",
  "70점",
  "90점",
  "30점",
  "30점",
  "25점",
];

test("민화투 카드 점수 세기: 설명 둘, 그림은 내 먹은 패 한 줄, 열두 문제를 풀어 단원을 마친다", async ({
  page,
}, info) => {
  await open(page, /먹은 패를 보고 카드 점수를 더한다/);
  await explain(page, "종류마다 점수");
  await expect(picture(page)).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("points-explain.png"),
    fullPage: true,
  });
  await explain(page, "헷갈리기 쉬운 카드");
  for (const [k, answer] of POINTS.entries()) {
    expect(await rowLabels(page), `${k + 1}번 문제 그림`).toEqual([
      "내 먹은 패",
    ]);
    if (k === 0) {
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath("points-question-1.png"),
        fullPage: true,
      });
    }
    await solve(page, answer, `${k + 1}번 문제 풀이`);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

const ROWS = ["내 손패", "바닥", "내 먹은 패", "지우 먹은 패", "하준 먹은 패"];
const THREE = "셋이서";

/** 남은 패 세기: 문제 차례대로 정답 보기 */
const LEFT = [
  "3장",
  "5점",
  "10점",
  "1장",
  "5점",
  "5점",
  "20점",
  "0점",
  "10점",
  "5점",
  "0점",
  "10점",
];

/** 뒤집을 카드와 남의 손패 확률: 문제 차례대로 정답 보기 */
const ODDS = [
  "35장",
  "33%",
  "67%",
  "12%",
  "30장",
  "50%",
  "39%",
  "15%",
  "64%",
  "60%",
  "33장",
  "39%",
  "39%",
  "36%",
];

for (const [name, summary, titles, answers] of [
  [
    "남은 패 세기",
    /달마다 아직 못 본 카드가 몇 장, 몇 점인지 센다/,
    ["보이는 카드와 못 본 카드", "못 본 카드의 점수"],
    LEFT,
  ],
  [
    "뒤집을 카드와 남의 손패 확률",
    /못 본 카드로 다음 뒤집을 카드와 남이 쥔 카드의 확률을 셈한다/,
    ["못 본 카드는 어디에", "다음에 뒤집을 카드", "남이 쥐었을 확률"],
    ODDS,
  ],
] as const)
  test(`민화투 ${name}: 설명 뒤 그림은 다섯 줄과 「셋이서」, 문제를 모두 풀어 단원을 마친다`, async ({
    page,
  }, info) => {
    await open(page, summary);
    for (const title of titles) await explain(page, title);
    for (const [k, answer] of answers.entries()) {
      expect(await rowLabels(page), `${k + 1}번 문제 그림`).toEqual(ROWS);
      await expect(caption(page)).toHaveText(THREE);
      if (k === 0) {
        await noOverflow(page);
        await page.screenshot({
          path: info.outputPath(`${name}-question-1.png`),
          fullPage: true,
        });
      }
      await solve(page, answer, `${k + 1}번 문제 풀이`);
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
  });
