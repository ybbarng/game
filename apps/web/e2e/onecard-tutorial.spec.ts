import type { Locator } from "@playwright/test";

import { ONECARD_LESSONS } from "../src/onecard/tutorial/lessons";
import { atLeastOne } from "./at-least-one";
import { expect, fastForwardUntil, holdClock, type Page, test } from "./test";
import { linesBreakAtSpaces } from "./word-wrap";

/*
 * 원카드 배우기 화면 시험(docs/42 15절). 단원 열기 → 첫 단원 미션(카드 내기)으로 단원 끝 →
 * 앞 단원을 건너뛰고(단원은 잠그지 않는다) 외치기 단원의 잡기 미션(컴퓨터가 한 장이 되면 더미 치기)과 외치기 미션(내고 나서 치기, o2 반응 속도 겨루기).
 * 미션 판정은 단위 시험(onecard/tutorial)이 본다. 여기서는 화면으로 끝까지 갈 수 있는지를 본다.
 * 컴퓨터 대기·누름 모으는 시간은 `page.clock`으로 감고(실제 시간으로 기다리지 않는다), 더미를 누르고 있는 시간도
 * 시계로 만든다
 */

const hand = (page: Page) => page.getByRole("region", { name: "내 손패" });
const pile = (page: Page) => page.locator("[data-pile]");

async function next(page: Page, times = 1) {
  for (let i = 0; i < times; i++)
    await page.getByRole("button", { name: "다음", exact: true }).click();
}

/** 글이 낱말(띄어쓰기) 경계에서만 줄이 바뀌었는지 본다 */
async function breaksAtSpaces(locator: Locator, what: string) {
  const { lines, words, lineWords } = await linesBreakAtSpaces(locator);
  expect(
    lineWords,
    `${what} 줄 ${JSON.stringify(lines)}이 낱말 중간에서 끊겼다`,
  ).toEqual(words);
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

/**
 * 지금 판을 그린 프레임이 적힐 때까지 시계를 한 프레임씩 감는다. 판 번호가 화면에 들어온 직후
 * 그 프레임 기록(requestAnimationFrame)이 아직 돌지 않았으면 누름이 앞 판 청구가 된다
 */
async function untilDrawn(page: Page) {
  await fastForwardUntil(
    page,
    () =>
      pile(page).evaluate(
        (el) =>
          el.getAttribute("data-shown-turn") ===
          el.getAttribute("data-turn-no"),
      ),
    { step: 16 },
  );
}

/** 가운데 더미를 150ms 넘게 누르고 있다 떼기(원카드!). 지금 판이 그려진 뒤에 친다 */
async function slap(page: Page) {
  await untilDrawn(page);
  await pile(page).dispatchEvent("pointerdown", {
    pointerId: 1,
    button: 0,
    isPrimary: true,
  });
  await page.clock.fastForward(200);
  await pile(page).dispatchEvent("pointerup", { pointerId: 1, button: 0 });
}

/** 손패 카드 하나를 낸다. 휴대폰은 한 번 겨누고 다시 눌러 낸다 */
async function playCard(page: Page, card: string, touch: boolean) {
  const button = hand(page).locator(`[data-card="${card}"]`);
  await expect(button).toHaveAttribute("data-playable", /.*/);
  if (touch) {
    await button.tap();
    await expect(button).toHaveAttribute("aria-pressed", "true");
    await button.tap();
  } else await button.click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
  });
});

test("원카드 배우기: 첫 단원을 끝내고, 깜빡한 컴퓨터를 잡고, 외치고 낸다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/onecard");
  await page.getByRole("button", { name: /원카드 배우기/ }).click();
  await expect(page.getByText(`0/${ONECARD_LESSONS.length}`)).toBeVisible();
  await noOverflow(page);
  // 단원 목록·설명·미션 띠는 낱말 경계에서만 줄이 바뀐다(공통 배우기 틀, 「이긴 / 다」가 아니게)
  for (const summary of await atLeastOne(
    page.getByRole("listitem").locator("span.text-xs"),
  ))
    await breaksAtSpaces(summary, "단원 요약");
  await page.screenshot({ path: info.outputPath("onecard-learn-home.png") });

  // 1단원: 설명 셋(둘째 쪽에 판 그림), 퀴즈 둘, 미션
  await page.getByRole("button", { name: /원카드는 어떤 게임/ }).click();
  await next(page);
  await expect(page.locator("[data-scene]")).toBeVisible();
  for (const line of await atLeastOne(page.locator("main p")))
    await breaksAtSpaces(line, "설명");
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-learn-scene.png") });
  // 셋째 쪽 「손에 든 카드(**손패**)가」: 닫는 괄호 뒤 조사에서 줄이 바뀌지 않는다(break-keep도 괄호 뒤는 끊는다)
  await next(page);
  await expect(
    page.locator("[data-keep-josa]", { hasText: ")가" }),
  ).toHaveCount(1);
  for (const line of await atLeastOne(page.locator("main p")))
    await breaksAtSpaces(line, "설명");
  await page.screenshot({ path: info.outputPath("onecard-learn-paren.png") });
  await next(page);
  await page.getByRole("button", { name: "♠5" }).click();
  await next(page);
  await page.getByRole("button", { name: "한 장 먹고 차례를 넘긴다" }).click();
  await next(page);
  await page.getByRole("button", { name: "미션 시작" }).click();
  await expect(hand(page).locator('[data-card="S5"]')).toBeVisible();
  await noOverflow(page);
  await breaksAtSpaces(
    page.locator("p", { hasText: "낼 수 있는 카드를 내세요." }),
    "미션 띠",
  );
  await page.screenshot({ path: info.outputPath("onecard-learn-mission.png") });
  await playCard(page, "S5", touch);
  await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible();
  await next(page);
  await expect(page.getByText("단원 완료!")).toBeVisible();
  await page.getByRole("button", { name: "단원 목록으로" }).click();
  await expect(page.getByText(`1/${ONECARD_LESSONS.length}`)).toBeVisible();

  // 단원은 잠그지 않는다: 2·3단원을 건너뛰고 이 사이트만의 규칙(「원카드!」 겨루기) 단원으로 바로 간다.
  // 다음에 할 단원은 안 마친 맨 앞 단원(특수 카드) 하나만 눈에 띈다.
  const lessons = page.getByRole("listitem").getByRole("button");
  await expect(lessons).toHaveCount(ONECARD_LESSONS.length);
  for (const lesson of await lessons.all()) await expect(lesson).toBeEnabled();
  expect(
    await lessons.evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-lesson-state")),
    ),
  ).toEqual(["done", "next", "open", "open", "open"]);
  await page.screenshot({
    path: info.outputPath("onecard-learn-unlocked.png"),
  });
  await page.getByRole("button", { name: /외치기와 잡기/ }).click();
  await next(page, 4);
  await page.getByRole("button", { name: "내가 한 장 먹는다" }).click();
  await next(page);
  await page.getByRole("button", { name: "컴퓨터가 잡혀 1장 먹는다" }).click();
  await next(page);

  // 잡기: 컴퓨터가 ◆4를 내고 한 장이 됐는데 외치지 않는다. 한 장이 된 것을 보고 더미를 친다.
  // 잡힘 말풍선은 잠깐 떠 있어, 볼 때까지는 시계를 멈추고 감을 때만 가게 한다.
  await holdClock(page);
  await page.getByRole("button", { name: "미션 시작" }).click();
  // 컴퓨터가 낼 때까지 시계를 감는다(`data-count`는 장수가 아니라 자리 번호다. 1번 자리가 컴퓨터).
  // 끝내 한 장이 되지 않으면 그때의 장수가 실패 글에 남는다
  const botCount = page.locator('[data-count="1"]');
  await expect(async () => {
    const count = (await botCount.textContent())?.trim();
    if (count !== "1장") await page.clock.fastForward(50);
    expect(count).toBe("1장");
  }).toPass({ intervals: [0], timeout: 30_000 });
  await slap(page);
  // 누름은 모으는 시간(150ms) 뒤 반응 시간 순으로 처리된다
  await fastForwardUntil(
    page,
    async () => (await page.locator('[data-bubble="caught"]').count()) > 0,
    { step: 50 },
  );
  await expect(page.locator('[data-bubble="caught"]')).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-learn-catch.png") });
  await page.clock.resume();
  await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible();
  await next(page);

  // 외치기: 두 장에서 한 장을 내고, 한 장이 된 뒤 더미를 친다(미리 치면 헛외침).
  await page.getByRole("button", { name: "미션 시작" }).click();
  await expect(hand(page).getByRole("button")).toHaveCount(2);
  await playCard(page, "H5", touch);
  await expect(hand(page).getByRole("button")).toHaveCount(1);
  await slap(page);
  await fastForwardUntil(
    page,
    async () =>
      (await page.getByRole("dialog", { name: "미션 성공" }).count()) > 0,
    { step: 50 },
  );
  await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("onecard-learn-shout.png") });
  await next(page);
  await expect(page.getByText("단원 완료!")).toBeVisible();
  expect(errors).toEqual([]);
});
