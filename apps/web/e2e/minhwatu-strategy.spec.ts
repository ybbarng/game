import FLOOR from "../src/minhwatu/learn/floor-bench.json" with {
  type: "json",
};
import LAST from "../src/minhwatu/learn/last-bench.json" with { type: "json" };
import ORDER from "../src/minhwatu/learn/order-bench.json" with {
  type: "json",
};
import REVIEW from "../src/minhwatu/learn/review-bench.json" with {
  type: "json",
};
import RECORD from "../src/minhwatu/learn/strategy-bench.json" with {
  type: "json",
};
import { atLeastOne } from "./at-least-one";
import { expect, type Locator, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 민화투 배우기 기본 전략 「무엇을 먹을까」(minhwatu/learn/strategy-lessons.ts). 정답·숫자·개념·장면 고르기 기준은 단위 시험
 * (strategy-lessons.test.ts)이 본다. 여기서는 설명 둘 뒤에 문제 그림이 내 손패·바닥·사람마다 먹은 패 다섯 줄로 나뉘고 보기
 * 카드에만 가·나·다가 붙는지, 물음·풀이 글이 화면을 넘치지 않고 낱말 경계에서 줄이 바뀌는지, 문제를 끝까지 풀어 단원을
 * 마치는지 본다. 정답 화면 자리는 장면 고르기가 기록(strategy-bench.json)에 남긴 `at`이다.
 * 「바닥에 둘 때」는 둘이서·넷이서 장면도 있어, 그림의 먹은 패 줄과 그림 위 인원이 문제마다 맞는지도 본다(기록 floor-bench.json).
 * 고급 판단 「광 먼저냐 약 먼저냐」(learn/order-lessons.ts, 기록 order-bench.json)도 같은 꼴로 끝까지 풀고, 문제마다 풀이 글을 본다.
 * 「마지막 두 장」(learn/last-lessons.ts, 기록 last-bench.json)은 설명 일곱 뒤 둘이서·셋이서 문제를 끝까지 푼다.
 * 「복기」(learn/review-lessons.ts, 기록 review-bench.json)도 설명 셋 뒤 나쁜 수 찾기 문제를 끝까지 푼다.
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

const PILES = ["내 먹은 패", "지우 먹은 패", "하준 먹은 패"];
const TAGS = ["가", "나", "다"];

test("민화투 무엇을 먹을까: 설명 둘, 문제 열(다섯 줄과 가·나·다)을 끝까지 풀어 단원을 마친다", async ({
  page,
}, info) => {
  const answers = RECORD.problems.map((p) => TAGS[p.at] as string);
  expect(answers).toHaveLength(10);

  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page
    .getByRole("button", { name: /내 약을 함께 따져 먹을 카드를 고른다/ })
    .click();

  for (const title of ["카드 점수와 약", "무엇을 먹을까"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    await next(page);
  }

  for (const [k, answer] of answers.entries()) {
    expect(await rowLabels(page)).toEqual(["내 손패", "바닥", ...PILES]);
    await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
    const tags = await picture(page)
      .locator("[data-tag]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-tag")));
    const shown = TAGS.slice(0, tags.length);
    expect([...tags].sort()).toEqual(shown);
    expect(shown).toContain(answer);
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "첫 문제 풀이");
      await page.screenshot({
        path: info.outputPath("strategy-eat-answer.png"),
        fullPage: true,
      });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

test("민화투 광 먼저냐 약 먼저냐: 설명 둘, 문제(다섯 줄과 가·나·다)를 끝까지 풀어 단원을 마친다", async ({
  page,
}, info) => {
  const answers = ORDER.problems.map((p) => TAGS[p.at] as string);
  expect(answers.length).toBeGreaterThanOrEqual(4);

  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page
    .getByRole("button", { name: /미뤄도 안전한지 따져 먹는 차례를 정한다/ })
    .click();

  for (const title of ["카드 점수와 약", "먹는 차례"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    if (title === "먹는 차례")
      await page.screenshot({
        path: info.outputPath("strategy-order.png"),
        fullPage: true,
      });
    await next(page);
  }

  for (const [k, answer] of answers.entries()) {
    expect(await rowLabels(page)).toEqual(["내 손패", "바닥", ...PILES]);
    await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    await allBreakAtSpaces(page, `${k + 1}째 문제 풀이`);
    if (k < 2)
      await page.screenshot({
        path: info.outputPath(`strategy-order-answer-${k + 1}.png`),
        fullPage: true,
      });
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

/** 해설이 붙이는 평가 이름(어림 값 차이 = 고수의 수 − 내 수, 0보다 작으면 0, 경계 2·10·25점 이하) */
const verdictLabel = (mine: number, expert: number) => {
  const loss = Math.max(expert - mine, 0);
  if (loss <= 2) return "좋은 수";
  if (loss <= 10) return "괜찮은 수";
  if (loss <= 25) return "아쉬운 수";
  return "나쁜 수";
};

test("민화투 복기: 설명, 해설 평가 읽기 문제, 나쁜 수 찾기 문제(다섯 줄과 가·나·다)를 끝까지 풀어 단원을 마친다", async ({
  page,
}, info) => {
  const verdicts = REVIEW.verdict.problems.map((c) =>
    verdictLabel(c.mineValue, c.expertValue),
  );
  const answers = REVIEW.problems.map((p) => TAGS[p.at] as string);
  expect(verdicts.length).toBeGreaterThanOrEqual(6);
  expect(answers.length).toBeGreaterThanOrEqual(8);

  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page
    .getByRole("button", {
      name: /다시 보기 해설의 평가를 읽고 정해 둔 판에서 나쁜 수를 찾는다/,
    })
    .click();

  const explainPage = async (title: string, shot?: string) => {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    if (shot)
      await page.screenshot({ path: info.outputPath(shot), fullPage: true });
    await next(page);
  };
  await explainPage("카드 점수와 약");
  await explainPage("다시 보기 해설 읽기", "review-explain-2.png");

  for (const [k, label] of verdicts.entries()) {
    expect(await rowLabels(page)).toEqual(["내 손패", "바닥", ...PILES]);
    await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    await allBreakAtSpaces(page, `해설 평가 ${k + 1}째 풀이`);
    await page.screenshot({
      path: info.outputPath(`review-verdict-${k + 1}.png`),
      fullPage: true,
    });
    await next(page);
  }

  await explainPage("나쁜 수 찾기", "review-explain-3.png");

  for (const [k, answer] of answers.entries()) {
    expect(await rowLabels(page)).toEqual(["내 손패", "바닥", ...PILES]);
    await expect(caption(page)).toHaveText("셋이서 · 기본 규칙");
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    await allBreakAtSpaces(page, `${k + 1}째 문제 풀이`);
    await page.screenshot({
      path: info.outputPath(`review-answer-${k + 1}.png`),
      fullPage: true,
    });
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

const PLAYERS_LABEL: Record<number, string> = {
  2: "둘이서",
  3: "셋이서",
  4: "넷이서",
};
const SEATS: Record<number, string[]> = {
  2: ["내 먹은 패", "상대 먹은 패"],
  3: PILES,
  4: [...PILES, "서연 먹은 패"],
};

test("민화투 마지막 두 장: 설명 일곱, 문제(인원만큼 먹은 패 줄과 가·나)를 끝까지 풀어 단원을 마친다", async ({
  page,
}, info) => {
  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page
    .getByRole("button", { name: /맨 나중에 낼 때 끝까지 쥘 카드를 고른다/ })
    .click();

  for (const [i, title] of [
    "끝까지 쥔 카드는 내 것",
    "먹는 법과 카드 점수",
    "약과 판 점수",
    "첫째, 못 본 짝 세기",
    "둘째, 약 보기",
    "셋째, 점수 보기",
    "대개 맞지만 늘 맞지는 않아요",
  ].entries()) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    await page.screenshot({
      path: info.outputPath(`last-two-explain-${i + 1}.png`),
      fullPage: true,
    });
    await next(page);
  }

  for (const [k, p] of LAST.problems.entries()) {
    const players = p.scene.captured.length;
    expect(await rowLabels(page)).toEqual([
      "내 손패",
      "바닥",
      ...(SEATS[players] ?? []),
    ]);
    await expect(caption(page)).toHaveText(
      `${PLAYERS_LABEL[players]} · 기본 규칙`,
    );
    await page
      .getByRole("button", { name: TAGS[p.at] as string, exact: true })
      .click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    // 풀이 꼴은 개념마다 하나라, 개념이 처음 나오는 문제에서만 줄을 잰다
    if (LAST.problems.findIndex((x) => x.concept === p.concept) === k)
      await allBreakAtSpaces(page, `${k + 1}째 문제 풀이`);
    await page.screenshot({
      path: info.outputPath(`last-two-answer-${k + 1}.png`),
      fullPage: true,
    });
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});

test("민화투 바닥에 둘 때: 설명 둘, 문제(인원만큼 먹은 패 줄과 가·나·다)를 끝까지 풀어 단원을 마친다", async ({
  page,
}, info) => {
  const problems = FLOOR.problems.map((p) => ({
    answer: TAGS[p.at] as string,
    players: p.scene.captured.length,
  }));
  expect(problems.length).toBeGreaterThanOrEqual(4);

  await page.goto("/minhwatu");
  await page.getByRole("button", { name: /민화투 배우기/ }).click();
  await page
    .getByRole("button", { name: /먹을 짝이 없을 때 남에게 덜 내줄 카드/ })
    .click();

  for (const title of ["카드 점수와 약", "바닥에 둘 때"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await allBreakAtSpaces(page, `${title} 설명`);
    await noOverflow(page);
    if (title === "바닥에 둘 때")
      await page.screenshot({
        path: info.outputPath("strategy-floor.png"),
        fullPage: true,
      });
    await next(page);
  }

  for (const [k, { answer, players }] of problems.entries()) {
    expect(await rowLabels(page)).toEqual([
      "내 손패",
      "바닥",
      ...(SEATS[players] ?? []),
    ]);
    await expect(caption(page)).toHaveText(
      `${PLAYERS_LABEL[players]} · 기본 규칙`,
    );
    await page.getByRole("button", { name: answer, exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await noOverflow(page);
    if (k === 0) {
      await allBreakAtSpaces(page, "첫 문제 풀이");
      await page.screenshot({
        path: info.outputPath("strategy-floor-answer.png"),
        fullPage: true,
      });
    }
    await next(page);
  }
  await expect(page.getByText("단원 완료!")).toBeVisible();
});
