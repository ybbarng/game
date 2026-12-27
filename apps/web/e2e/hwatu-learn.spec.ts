import { GOSTOP_LESSONS } from "../src/gostop/tutorial";
import { HWATU_CARD_IDS, NYRONGPPONG_CARD_IDS } from "../src/hwatu/learn/ids";
import { MINHWATU_LESSON_IDS } from "../src/minhwatu/tutorial";
import { NYRONGPPONG_LESSONS } from "../src/nyrongppong/tutorial";
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 화투패 익히기(세 화투 게임 배우기 맨 앞 공통 단원, hwatu/learn). 정답·숫자·개념은 단위 시험(card-lessons.test.ts)이 본다.
 * 여기서는 세 게임 목록 맨 앞에 같은 단원이 있고, 한 게임에서 마친 단원이 다른 게임에서도 마친 것으로 보이는지,
 * 숫자를 가린 퀴즈 그림에 달 숫자가 없는지, 카드가 많은 쪽도 화면을 넘치지 않는지 본다.
 */

const next = (page: Page) =>
  page.getByRole("button", { name: "다음", exact: true }).click();

const lessonButton = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(title) });

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

/**
 * 글이 낱말(띄어쓰기) 경계나 「·」 바로 뒤에서만 줄이 바뀌었는지 본다. 「·」 뒤는 긴 나열이 넘치지 않게
 * 일부러 남긴 줄바꿈 자리다(고정 규칙 3절, `middotRanges`)
 */
async function breaksAtSpaces(locator: Locator, what: string) {
  const { lines, words, lineWords } = await linesBreakAtSpaces(locator);
  const pieces = (ws: string[]) => ws.flatMap((w) => w.split(/(?<=·)/));
  expect(
    pieces(lineWords),
    `${what} 줄 ${JSON.stringify(lines)}이 낱말 중간에서 끊겼다`,
  ).toEqual(pieces(words));
}

/**
 * 단원 위쪽 막대가 「지금 몇 번째 쪽인지」만큼(전체 N쪽 가운데 pageNo/N) 찼는지 잰다. 폭 전환 연출이 있어
 * 기대 폭이 될 때까지 기다린다. tutorial.spec.ts에도 같은 도우미가 있다(e2e/ 공용 파일로 두면 화면 시험 전부가 돈다)
 */
async function expectLessonPage(page: Page, pageNo: number) {
  const bar = page.getByRole("progressbar", { name: "단원 쪽" });
  await expect(bar).toHaveAttribute("aria-valuenow", String(pageNo));
  const total = Number(await bar.getAttribute("aria-valuemax"));
  const fill = bar.locator("[data-lesson-progress-fill]");
  await expect
    .poll(
      async () => {
        const [f, t] = await Promise.all([
          fill.boundingBox(),
          bar.boundingBox(),
        ]);
        return f && t ? f.width / t.width : -1;
      },
      { message: `${total}쪽 가운데 ${pageNo}번째 쪽 막대 폭` },
    )
    .toBeCloseTo(pageNo / total, 2);
  return total;
}

/** 열두 달 단원 퀴즈 정답(차례대로) */
const MONTH_ANSWERS = [
  "가 1월 · 나 3월",
  "가 5월 · 나 2월",
  "가 9월 · 나 6월",
  "가 10월 · 나 8월",
  "가 12월 · 나 11월",
  "가 7월 · 나 4월",
  "가 12월 · 나 11월",
];

test(
  "화투패 익히기: 고스톱에서 마친 열두 달 단원은 민화투·나이롱뽕 배우기에서도 마친 단원이다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/gostop");
    await page.getByRole("button", { name: /고스톱 배우기/ }).click();
    // 세 게임 모두 화투패 익히기 단원까지 센다
    const gostop = HWATU_CARD_IDS.length + GOSTOP_LESSONS.length;
    await expect(page.getByText(`0/${gostop}`)).toBeVisible();
    await expect(lessonButton(page, "화투 열두 달")).toHaveAttribute(
      "data-lesson-state",
      "next",
    );
    await lessonButton(page, "화투 열두 달").click();
    for (let i = 0; i < 4; i++) await next(page);

    // 숫자를 가린 퀴즈: 그림 속 카드에 달 숫자 글자가 없다(띠 글씨 「홍」·「단」은 있다)
    const picture = page.locator("[data-hwatu-picture]");
    await expect(picture.locator("[data-picture-card]")).toHaveCount(2);
    await expect(picture.locator("svg text")).toHaveText(["홍", "단"]);
    await page.screenshot({ path: info.outputPath("months-quiz.png") });

    // 틀리면 다시 풀고, 맞히면 넘어간다
    await page.getByRole("button", { name: "가 3월 · 나 1월" }).click();
    await expect(page.getByText("아쉬워요")).toBeVisible();
    await page.getByRole("button", { name: "다시 풀기" }).click();
    for (const answer of MONTH_ANSWERS) {
      await page.getByRole("button", { name: answer, exact: true }).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await next(page);
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`1/${gostop}`)).toBeVisible();
    await expect(lessonButton(page, "화투 열두 달")).toHaveAttribute(
      "data-lesson-state",
      "done",
    );

    await page.goto("/minhwatu");
    await page.getByRole("button", { name: /민화투 배우기/ }).click();
    const minhwatu = HWATU_CARD_IDS.length + MINHWATU_LESSON_IDS.length;
    await expect(page.getByText(`1/${minhwatu}`)).toBeVisible();
    await expect(lessonButton(page, "화투 열두 달")).toHaveAttribute(
      "data-lesson-state",
      "done",
    );
    await expect(lessonButton(page, "광·열끗·띠·피")).toHaveAttribute(
      "data-lesson-state",
      "next",
    );

    await page.goto("/nyrongppong");
    await page.getByRole("button", { name: /나이롱뽕 배우기/ }).click();
    const nyrongppong =
      NYRONGPPONG_CARD_IDS.length + NYRONGPPONG_LESSONS.length;
    await expect(page.getByText(`1/${nyrongppong}`)).toBeVisible();
    await expect(lessonButton(page, "화투 열두 달")).toHaveAttribute(
      "data-lesson-state",
      "done",
    );
    await expect(lessonButton(page, "손패에서 짝 찾기")).toHaveAttribute(
      "data-lesson-state",
      "next",
    );
    await page.screenshot({
      path: info.outputPath("nyrongppong-list.png"),
      fullPage: true,
    });
  },
);

test("화투 열두 달: 위쪽 막대는 지금 몇 번째 쪽인지만큼 찬다(첫 쪽도 비어 있지 않다)", async ({
  page,
}, info) => {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await lessonButton(page, "화투 열두 달").click();
  expect(await expectLessonPage(page, 1)).toBe(11);
  await next(page);
  await expect(
    page.getByRole("heading", { name: "1월부터 6월까지" }),
  ).toBeVisible();
  await expectLessonPage(page, 2);
  await page.screenshot({ path: info.outputPath("months-progress-2.png") });
  await next(page);
  await expectLessonPage(page, 3);
});

test("화투 열두 달: 퀴즈 쪽에서 나갔다가 다시 열면(페이지를 새로 열어도) 그 퀴즈를 답하기 전 모습으로 잇는다", async ({
  page,
}, info) => {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await lessonButton(page, "화투 열두 달").click();
  for (let i = 0; i < 4; i++) await next(page);
  const [firstAnswer = "", secondAnswer = ""] = MONTH_ANSWERS;
  const first = page.getByRole("button", { name: firstAnswer, exact: true });
  await first.click();
  await expect(page.getByText("정답이에요!")).toBeVisible();
  await page.getByRole("button", { name: "단원 나가기" }).click();

  await lessonButton(page, "화투 열두 달").click();
  await expectLessonPage(page, 5);
  await expect(first).toBeEnabled();
  await expect(page.getByText("정답이에요!")).toHaveCount(0);

  await first.click();
  await next(page);
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await lessonButton(page, "화투 열두 달").click();
  await expectLessonPage(page, 6);
  await expect(
    page.getByRole("button", { name: secondAnswer, exact: true }),
  ).toBeEnabled();
  await page.screenshot({ path: info.outputPath("months-resume.png") });
});

test("화투패 익히기: 카드가 많은 쪽도 넘치지 않고 글은 낱말 경계에서 줄이 바뀐다", async ({
  page,
}, info) => {
  await page.goto("/gostop");
  await page.getByRole("button", { name: /고스톱 배우기/ }).click();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("list.png"), fullPage: true });

  // 열두 달: 여섯 달을 한 쪽에
  await lessonButton(page, "화투 열두 달").click();
  await next(page);
  await expect(
    page.getByRole("heading", { name: "1월부터 6월까지" }),
  ).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("months-list.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "단원 나가기" }).click();

  // 이름 있는 카드: 띠 넷을 나눈 쪽과 여섯 장을 고르는 고도리 퀴즈
  await lessonButton(page, "이름 있는 카드").click();
  for (let i = 0; i < 5; i++) await next(page);
  await expect(
    page.getByRole("heading", { name: "홍단·청단·초단" }),
  ).toBeVisible();
  for (const [i, line] of (await atLeastOne(page.locator("main p"))).entries())
    await breaksAtSpaces(line, `홍단·청단·초단 ${i + 1}째 문단`);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("named-ribbons.png"),
    fullPage: true,
  });
  await next(page);
  await page.getByRole("button", { name: "나", exact: true }).click();
  await next(page);
  await expect(page.locator("[data-picture-card][data-tag]")).toHaveCount(6);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("named-godori.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "단원 나가기" }).click();

  // 같은 달 짝 찾기: 손패 한 장과 바닥 넉 장
  await lessonButton(page, "같은 달 짝 찾기").click();
  await next(page);
  await next(page);
  await expect(page.getByText("손패", { exact: true })).toBeVisible();
  await expect(page.locator("[data-picture-card][data-tag]")).toHaveCount(4);
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("pairs-floor.png"),
    fullPage: true,
  });

  // 나이롱뽕 손패에서 짝 찾기: 버린 카드와 내 손패 다섯 장
  await page.goto("/nyrongppong");
  await page.getByRole("button", { name: /나이롱뽕 배우기/ }).click();
  await lessonButton(page, "손패에서 짝 찾기").click();
  // 카드 값·손패 안의 짝·남이 버린 카드 세 쪽
  for (let i = 0; i < 3; i++) await next(page);
  for (const answer of ["나", "짝 없음", "4월"]) {
    await page.getByRole("button", { name: answer, exact: true }).click();
    await next(page);
  }
  await expect(page.getByText("버린 카드", { exact: true })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: info.outputPath("hand-call.png"),
    fullPage: true,
  });
});

test(
  "화투패 익히기: 375px 폭 청단 고르기 퀴즈의 카드는 글씨·띠를 알아볼 만큼 크다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/gostop");
    await page.getByRole("button", { name: /고스톱 배우기/ }).click();
    await lessonButton(page, "이름 있는 카드").click();
    for (let i = 0; i < 6; i++) await next(page);
    // 비광 → 고도리 → 국진 → 초단 퀴즈를 지나 청단 고르기
    for (const answer of ["나", "나·다·라", "나", "가·다·라"]) {
      await page.getByRole("button", { name: answer, exact: true }).click();
      await next(page);
    }
    await expect(
      page.getByRole("heading", { name: /청단을 모두 고른/ }),
    ).toBeVisible();
    const cards = page.locator("[data-picture-card] svg");
    await expect(cards).toHaveCount(5);
    const boxes = await cards.evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect()),
    );
    for (const box of boxes) expect(box.width).toBeGreaterThanOrEqual(48);
    // 다섯 장이 한 줄에 든다
    expect(new Set(boxes.map((b) => Math.round(b.top))).size).toBe(1);
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath("named-cheongdan-375.png") });

    // 쌍피 고르기: 12월 쌍피의 번개와 「쌍」 도장
    await page.getByRole("button", { name: "단원 나가기" }).click();
    // 고스톱 「점수: 광·열끗·띠·피」와 갈리게 요약 글로 집는다
    await lessonButton(page, "광·열끗·띠·피와 쌍피를 가린다").click();
    for (let i = 0; i < 5; i++) await next(page);
    for (const answer of ["광", "열끗", "띠", "피"]) {
      await page.getByRole("button", { name: answer, exact: true }).click();
      await next(page);
    }
    await expect(
      page.getByRole("heading", { name: /쌍피를 모두 고른/ }),
    ).toBeVisible();
    await noOverflow(page);
    await page.screenshot({ path: info.outputPath("kinds-ssangpi-375.png") });
  },
);
