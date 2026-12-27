import { NYRONGPPONG_CARD_IDS } from "../src/hwatu/learn/ids";
import { NYRONGPPONG_LESSONS } from "../src/nyrongppong/tutorial";
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 나이롱뽕 배우기 「판 끝 점수」 단원(nyrongppong/learn/endscore-lessons.ts). 정답·숫자·개념은 단위 시험
 * (endscore-lessons.test.ts)이 본다. 여기서는 판이 끝난 손패 그림이 자리마다 손패 줄과 뽕 묶음 줄을 나누는지,
 * 넷의 손패·뽕 묶음이 다 든 그림도 화면을 넘치지 않는지, 설명·풀이 글이 낱말 경계에서 줄이 바뀌는지,
 * 문제를 끝까지 풀면 단원을 마치는지 세 화면 크기로 본다.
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

/** 문제 차례대로 정답(단원 데이터와 같은 차례) */
const ANSWERS = [
  "0점",
  "21점",
  "34점",
  "38점",
  "33점",
  "35점",
  "56점",
  "28점",
  "30점",
  "7점",
  "−50점",
  "−27점",
  "2점",
  "−100점",
  "30점",
  "12점",
  "7점",
  "29점",
];

test("나이롱뽕 판 끝 점수: 자리마다 손패·뽕 묶음 줄을 나눠 보이고, 문제를 끝까지 풀면 단원을 마친다", async ({
  page,
}, info) => {
  await page.goto("/nyrongppong");
  await page.getByRole("button", { name: /나이롱뽕 배우기/ }).click();
  // 화투패 익히기 단원까지 센다
  const total = NYRONGPPONG_CARD_IDS.length + NYRONGPPONG_LESSONS.length;
  await expect(page.getByText(`0/${total}`)).toBeVisible();
  await page.getByRole("button", { name: /판 끝 점수/ }).click();

  // 설명 셋: 손패 합(그림: 자연뽕이 든 내 손패, 뽕을 한 번 한 민수) · 스톱 · 박·약·더미
  await expect(page.getByRole("heading", { name: "손패 합" })).toBeVisible();
  expect(await rowLabels(page)).toEqual(["나", "민수", "민수 뽕"]);
  for (const title of ["손패 합", "스톱으로 끝날 때", "박·약·더미로 끝날 때"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await paragraphsBreakAtSpaces(page, title);
    await noOverflow(page);
    await page.screenshot({
      path: info.outputPath(`explain-${title}.png`),
      fullPage: true,
    });
    await next(page);
  }

  for (const [i, option] of ANSWERS.entries()) {
    if (i === 0) {
      // 첫 문제(내가 스톱): 넷의 손패와 내 뽕 묶음
      expect(await rowLabels(page)).toEqual([
        "나",
        "나 뽕",
        "민수",
        "지은",
        "현우",
      ]);
    }
    if (i === 6) {
      // 박: 털어 낸 민수는 뽕 묶음 줄만
      expect(await rowLabels(page)).toEqual(["나", "민수 뽕", "지은", "현우"]);
      await expect(picture(page).locator("[data-picture-card]")).toHaveCount(
        21,
      );
    }
    await answer(page, option);
    if (i === 0 || i === 6 || i === 11) {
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
