import { PICK_FOR_FLIPPED, PICK_FOR_HAND } from "../src/minhwatu/status-text";
import { atLeastOne } from "./at-least-one";
import { useTestSpeed } from "./fast";
import {
  expect,
  fastForwardUntil,
  type Locator,
  type Page,
  test,
} from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 고급 판단 「인원에 따라」(minhwatu/learn/players-lessons.ts). 정답·숫자·개념·보기 고르기 기준은 단위 시험
 * (players-lessons.test.ts)이 본다. 여기서는 설명 넷이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지, 퀴즈 여덟을 정답 글로 풀어
 * 넘어가는지, 미션 둘이 둘이서(손패 10장)·넷이서(손패 5장) 처음 나눈 판으로 열리고 끝까지 치면 성공하는지 본다.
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

/** 퀴즈 정답 글(단원 문제 차례, players-lessons.ts `PLAYERS_QUIZZES`의 엔진 정답) */
const ANSWERS = [
  "60점",
  "+40점",
  "−20점",
  "+30점",
  "−25점",
  "둘이서",
  "−10점",
  "넷이서",
];

const hand = (page: Page) => page.getByRole("region", { name: "내 손패" });
const handCards = (page: Page) => hand(page).locator("[data-card]");
const status = (page: Page) => page.getByRole("status");
const statusNow = async (page: Page) =>
  (await status(page).allTextContents()).join("");
/** 내가 손패를 내거나 뒤집은 패로 먹을 패를 고를 차례인가. 남이 고르는 중이면 아니다 */
const myTurn = async (page: Page) => {
  const text = await statusNow(page);
  return text.includes("내 차례") || text.includes(PICK_FOR_FLIPPED);
};

/** 내 차례면 한 장 낸다(같은 달이 둘이면 바닥 패도 고른다). 판이 끝났거나 미션 결과가 떴으면 false */
async function playTurn(page: Page): Promise<boolean> {
  const ended = page.locator(
    '[data-result-banner], [data-outcome], [role="dialog"][aria-label^="미션"]',
  );
  await expect
    .poll(async () => (await ended.count()) > 0 || (await myTurn(page)), {
      timeout: 20_000,
      intervals: [50],
    })
    .toBe(true);
  if ((await ended.count()) > 0) return false;
  const floor = page.getByRole("region", { name: "바닥" }).getByRole("button");
  if ((await statusNow(page)).includes(PICK_FOR_FLIPPED)) {
    await floor.first().click();
    await expect(status(page)).not.toContainText(PICK_FOR_FLIPPED);
    return true;
  }
  const before = await handCards(page).count();
  await hand(page).getByRole("button").first().click();
  if ((await statusNow(page)).includes(PICK_FOR_HAND))
    await floor.first().click();
  await expect(handCards(page)).toHaveCount(before - 1);
  return true;
}

test(
  "민화투 인원에 따라: 설명 넷, 퀴즈 여덟, 둘이서·넷이서 미션을 끝까지 해 단원을 마친다",
  { tag: "@only-desktop" },
  async ({ page, context }, info) => {
    await useTestSpeed(context);
    await page.clock.install();
    await page.goto("/minhwatu");
    await page.getByRole("button", { name: /민화투 배우기/ }).click();
    await page
      .getByRole("button", { name: /둘이서·넷이서 본과 약의 무게/ })
      .click();

    for (const title of [
      "카드 점수와 약",
      "인원마다 달라지는 것",
      "약 하나의 무게",
      "인원에 따라 판단 바꾸기",
    ]) {
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await allBreakAtSpaces(page, `${title} 설명`);
      await noOverflow(page);
      if (title !== "카드 점수와 약")
        await page.screenshot({
          path: info.outputPath(`players-${title}.png`),
          fullPage: true,
        });
      await next(page);
    }

    for (const [k, answer] of ANSWERS.entries()) {
      await page.getByRole("button", { name: answer, exact: true }).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await noOverflow(page);
      await allBreakAtSpaces(page, `${k + 1}째 퀴즈 풀이`);
      if (k < 2)
        await page.screenshot({
          path: info.outputPath(`players-quiz-${k + 1}.png`),
          fullPage: true,
        });
      await next(page);
    }

    for (const cards of [10, 5]) {
      await page.getByRole("button", { name: "미션 시작" }).click();
      await expect(handCards(page)).toHaveCount(cards);
      await noOverflow(page);
      await page.screenshot({
        path: info.outputPath(`players-mission-${cards}.png`),
      });
      for (let guard = 0; guard < cards + 2; guard++)
        if (!(await playTurn(page))) break;
      // 결과 띠가 떠 있는 동안을 실제 시간으로 기다리지 않는다
      const result = page.getByRole("dialog", { name: /^미션 (성공|실패)$/ });
      await fastForwardUntil(page, () => result.isVisible());
      await expect(result).toHaveAccessibleName("미션 성공");
      await next(page);
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
  },
);
