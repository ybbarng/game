import FLIP from "../src/gostop/learn/flip-bench.json" with { type: "json" };
import RECORD from "../src/gostop/learn/go-bench.json" with { type: "json" };
import REVIEW from "../src/gostop/learn/review-bench.json" with {
  type: "json",
};
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 고스톱 배우기 고급 판단 단원(gostop/learn/go-lessons.ts): 「흔들기·폭탄 할까」(「폭탄 뒤 더미만 뒤집을까」 문제 여덟),
 * 「고 할까 스톱할까」(문제 여덟), 「복기」. 정답·숫자·개념·장면 고르기 기준은 단위 시험(go-lessons.test.ts·
 * flip-lessons.test.ts 등)이 본다. 여기서는 설명 글이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지, 문제 그림이 내 자리에서
 * 보이는 곳마다 한 줄로 나뉘고 보기가 맞는지, 단원을 끝까지 마칠 수 있는지 세 화면 크기로 본다.
 */

const LABEL = { go: "고", stop: "스톱" } as const;
const ANSWERS = RECORD.go.problems.map(
  (p) => LABEL[p.answer as keyof typeof LABEL],
);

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

async function open(page: Page, summary: string) {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await page.getByRole("button", { name: new RegExp(summary) }).click();
}

/** 설명 쪽을 넘긴다(넘치지 않고 낱말 경계에서 바뀌는지 보며) */
async function explains(page: Page, titles: string[]) {
  for (const title of titles) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    await next(page);
  }
}

/** 「폭탄 뒤 더미만 뒤집을까」 문제의 정답 보기 글(뒤집기, 또는 손패 차례로 가·나를 단 카드) */
const FLIP_ANSWERS = FLIP.problems.map((p) => {
  const card = p.options[0]?.card as string;
  return card === "flip"
    ? "더미만 뒤집기"
    : `${["가", "나"][p.scene.hand.indexOf(card)]} 카드 내기`;
});

test("고스톱 흔들기·폭탄 할까: 설명 넷이 넘치지 않고 낱말 경계에서 줄이 바뀌며, 그림 네 줄·손패에만 가·나·보기 셋인 「더미만 뒤집을까」 문제를 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "흔들기·폭탄의 득실");
  await explains(page, [
    "판을 보는 법",
    "흔들기와 폭탄",
    "할까 말까",
    "더미만 뒤집는 차례",
  ]);
  for (const [k, answer] of FLIP_ANSWERS.entries()) {
    expect(await rowLabels(page)).toEqual(ROWS);
    await expect(caption(page)).toHaveText("맞고");
    const tags = await picture(page)
      .locator("[data-tag]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-tag")));
    expect(tags).toEqual(["가", "나"]);
    for (const label of ["더미만 뒤집기", "가 카드 내기", "나 카드 내기"])
      await expect(
        page.getByRole("button", { name: label, exact: true }),
      ).toBeVisible();
    if (k === 0) await noOverflow(page);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "더미만 뒤집을까 첫 문제 풀이");
      await page.screenshot({
        path: info.outputPath("judge-flip-answer.png"),
        fullPage: true,
      });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

test("고스톱 고 할까 스톱할까: 설명 셋, 그림 네 줄과 보기 고·스톱, 문제를 끝까지 푼다", async ({
  page,
}, info) => {
  await open(page, "남은 차례와 상대 점수를 따져");
  await explains(page, ["판을 보는 법", "따질 것 둘", "정답을 정한 방법"]);
  for (const [k, answer] of ANSWERS.entries()) {
    expect(await rowLabels(page)).toEqual(ROWS);
    await expect(caption(page)).toHaveText("맞고");
    for (const label of Object.values(LABEL))
      await expect(
        page.getByRole("button", { name: label, exact: true }),
      ).toBeVisible();
    if (k === 0) await noOverflow(page);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "고·스톱 첫 문제 풀이");
      await page.screenshot({
        path: info.outputPath("judge-go-answer.png"),
        fullPage: true,
      });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

test("고스톱 복기: 설명 셋, 그림 네 줄과 보기 카드에만 가·나·다, 나쁜 수 찾기 문제를 끝까지 푼다", async ({
  page,
}, info) => {
  const TAGS = ["가", "나", "다"];
  await open(page, "나쁜 수를 찾는다");
  await explains(page, ["판을 보는 법", "다시 보기 해설 읽기", "나쁜 수 찾기"]);
  for (const [k, p] of REVIEW.problems.entries()) {
    expect(await rowLabels(page)).toEqual(ROWS);
    const tags = await picture(page)
      .locator("[data-tag]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-tag")));
    expect([...tags].sort()).toEqual(TAGS);
    if (k === 0) await noOverflow(page);
    await page
      .getByRole("button", { name: TAGS[p.at] as string, exact: true })
      .click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "복기 첫 문제 풀이");
      await page.screenshot({
        path: info.outputPath("review-answer.png"),
        fullPage: true,
      });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
