import { NYRONGPPONG_CARD_IDS } from "../src/hwatu/learn/ids";
import { NYRONGPPONG_LESSONS } from "../src/nyrongppong/tutorial";
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 나이롱뽕 배우기 「약일까?」 단원(nyrongppong/learn/yak-lessons.ts). 정답·숫자·개념은 단위 시험
 * (yak-lessons.test.ts)이 본다. 여기서는 손패 그림이 내 손패 줄(뽕한 뒤라면 내 뽕 줄)을 보이는지,
 * 화면을 넘치지 않는지, 설명·풀이 글이 낱말 경계에서 줄이 바뀌는지, 문제를 끝까지 풀면 단원을 마치는지
 * 세 화면 크기로 본다.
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

async function paragraphsBreakAtSpaces(page: Page, what: string) {
  for (const [i, p] of (await atLeastOne(page.locator("main p"))).entries())
    await breaksAtSpaces(p, `${what} ${i + 1}째 문단`);
}

/** 보기를 골라 정답인지 보고 넘어간다 */
async function answer(page: Page, option: string) {
  await page.getByRole("button", { name: option, exact: true }).click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
}

const picture = (page: Page) => page.locator("[data-hwatu-picture]");
const rowLabels = (page: Page) =>
  picture(page).locator("[data-picture-row-label]").allTextContents();

const NONE = "약을 낼 수 없어요";
/** 문제 차례대로 정답(단원 데이터와 같은 차례) */
const ANSWERS = [
  "또이또이 0점",
  "네 장 또이 −50점",
  "또이또이 0점",
  NONE,
  "또이또이 0점",
  NONE,
  "네 장 또이 −50점",
  "또이또이 0점",
  "줄 −39점",
  NONE,
  "줄 −33점",
  NONE,
  "줄 −21점",
  NONE,
  "줄 −51점",
  NONE,
  "10 부족 −100점",
  "60 이상 −100점",
  NONE,
  "10 부족 −100점",
  "60 이상 −100점",
  "60 이상 −100점",
  "10 부족 −100점",
  "60 이상 −100점",
  "10 부족 −100점",
  "또이또이 0점",
  NONE,
  "네 장 또이 −50점",
  NONE,
];
/** 뽕한 뒤 장면(내 뽕 줄이 함께 보이는 문제) */
const AFTER_PPONG = new Set([26, 28]);

test("나이롱뽕 약일까?: 내 손패(뽕한 뒤라면 내 뽕)를 보이고, 문제를 끝까지 풀면 단원을 마친다", async ({
  page,
}, info) => {
  await page.goto("/nyrongppong");
  await page.getByRole("button", { name: /나이롱뽕 배우기/ }).click();
  // 화투패 익히기 단원까지 센다
  const total = NYRONGPPONG_CARD_IDS.length + NYRONGPPONG_LESSONS.length;
  await expect(page.getByText(`0/${total}`)).toBeVisible();
  await page.getByRole("button", { name: /약일까/ }).click();

  // 설명 셋: 약이 되는 손패(그림: 줄) · 모양과 합 · 약을 낼 수 있는 때(그림: 뽕한 뒤)
  const titles = ["약이 되는 손패", "모양과 합을 꼼꼼히", "약을 낼 수 있는 때"];
  for (const title of titles) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    if (title === titles[0]) expect(await rowLabels(page)).toEqual(["내 손패"]);
    if (title === titles[2])
      expect(await rowLabels(page)).toEqual(["내 손패", "내 뽕"]);
    await paragraphsBreakAtSpaces(page, title);
    await noOverflow(page);
    await page.screenshot({
      path: info.outputPath(`explain-${title}.png`),
      fullPage: true,
    });
    await next(page);
  }

  for (const [i, option] of ANSWERS.entries()) {
    expect(await rowLabels(page), `${i + 1}번 문제 그림`).toEqual(
      AFTER_PPONG.has(i) ? ["내 손패", "내 뽕"] : ["내 손패"],
    );
    // 여섯 장 손패, 또는 뽕한 뒤 손패 석 장과 뽕 묶음 석 장
    await expect(picture(page).locator("[data-picture-card]")).toHaveCount(6);
    await answer(page, option);
    if (i === 0 || i === 8 || i === 22 || i === 26) {
      await paragraphsBreakAtSpaces(page, `${i + 1}번 문제`);
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath(`quiz-${i + 1}-answer.png`),
        fullPage: true,
      });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
