import { HWATU_CARD_IDS } from "../src/hwatu/learn/ids";
import { PICK_FOR_FLIPPED, PICK_FOR_HAND } from "../src/minhwatu/status-text";
import { MINHWATU_LESSON_IDS } from "../src/minhwatu/tutorial";
import { useTestSpeed } from "./fast";
import { expectEndBoxFitsPhone } from "./hwatu-end";
import { lookAway } from "./lobby-start";
import { bannerPassed } from "./round-banner";
import {
  endHeld,
  expect,
  fastForwardUntil,
  leaveOnline,
  type Page,
  ready,
  test,
} from "./test";
import { expectDragPlays, firstCard } from "./touch-hand";
import { brokenWords, renderedLinesAll } from "./word-wrap";

/*
 * 민화투 화면 시험. 시드(`?seed=`)로 같은 판을 다시 쳐 결과가 기기 속도와 상관없게 한다.
 * 차례를 기다릴 때는 상태 글·손패 장수가 바뀌기를 기다린다(시간을 재지 않는다)
 */

const hand = (page: Page) => page.getByRole("region", { name: "내 손패" });
const handCards = (page: Page) => hand(page).locator("[data-card]");
const floorButtons = (page: Page) =>
  page.getByRole("region", { name: "바닥" }).getByRole("button");
const status = (page: Page) => page.getByRole("status");
/**
 * 상태 줄 글을 기다리지 않고 읽는다. 판이 끝나 결과 띠가 떠 있는 동안은 상태 줄이 없어, `textContent()`는 띠가
 * 사라질 때까지 붙잡혀 띠를 놓친다(2026-11-05 CI)
 */
const statusNow = async (page: Page) =>
  (await status(page).allTextContents()).join("");
/** 내가 손패를 내거나 뒤집은 패로 먹을 패를 고를 차례인가. 남이 고르는 중이면 아니다 */
const myTurn = async (page: Page) => {
  const text = await statusNow(page);
  return text.includes("내 차례") || text.includes(PICK_FOR_FLIPPED);
};

/** 옵션에서 판 수·컴퓨터를 고른다 */
async function chooseOptions(page: Page, rounds: string, level?: string) {
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: rounds, exact: true }).click();
  if (level) await page.getByRole("button", { name: level }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
}

/**
 * 내 차례면 한 번 낸다(같은 달이 둘이거나 뒤집은 패를 고르면 바닥 패도 고른다).
 * 낸 뒤 손패가 한 장 줄 때까지 기다린다. 게임이 끝났으면 false
 */
async function playTurn(page: Page, touch: boolean): Promise<boolean> {
  // 판 끝: 결과 띠가 먼저 뜨고, 띠가 사라진 뒤 결과 상자(data-outcome)가 뜬다
  const ended = page.locator("[data-result-banner], [data-outcome]");
  await expect
    .poll(
      async () =>
        (await ended.count()) > 0 ||
        // 띠가 떠 있는 동안 상태 줄이 없다. 기다리지 않고 읽는다
        (await myTurn(page)),
      { timeout: 20_000, intervals: [50] },
    )
    .toBe(true);
  if ((await ended.count()) > 0) return false;
  const text = await statusNow(page);
  if (text.includes(PICK_FOR_FLIPPED)) {
    await floorButtons(page).first().click();
    await expect(status(page)).not.toContainText(PICK_FOR_FLIPPED);
    return true;
  }
  const before = await handCards(page).count();
  const card = hand(page).getByRole("button").first();
  if (touch) {
    await card.tap();
    await expect(status(page)).toHaveText(/^내 차례 · /);
    await page.getByRole("button", { name: "내기" }).click();
  } else await card.click();
  // 바닥에 같은 달이 둘이면 하나를 고른다.
  if ((await statusNow(page)).includes(PICK_FOR_HAND))
    await floorButtons(page).first().click();
  await expect(handCards(page)).toHaveCount(before - 1);
  return true;
}

async function noOverflow(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
}

/** 복기 기록이 실제로 쓰일 때까지 기다린다 */
async function archived(page: Page) {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) => {
        const open = indexedDB.open("mighty-review", 1);
        open.onupgradeneeded = () =>
          open.result.createObjectStore("games", { keyPath: "id" });
        open.onsuccess = () => {
          const all = open.result
            .transaction("games")
            .objectStore("games")
            .getAll();
          all.onsuccess = () => {
            open.result.close();
            resolve(
              (all.result as { game: string; over: boolean }[]).some(
                (g) => g.game === "minhwatu" && g.over,
              ),
            );
          };
        };
      }),
  );
}

test.beforeEach(async ({ page, context }) => {
  await useTestSpeed(context);
  // 처음 열 때만 저장을 지운다(새로고침 뒤 이어하기를 보려고)
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    if (!sessionStorage.getItem("minhwatu-e2e")) {
      sessionStorage.setItem("minhwatu-e2e", "1");
      localStorage.removeItem("minhwatu-save");
    }
  });
});

test("민화투: 손패를 손가락으로 위로 끌어 놓으면 나간다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.goto("/minhwatu?seed=7");
  await page.getByRole("button", { name: /나홀로 민화투/ }).click();
  await expect(status(page)).toContainText("내 차례", { timeout: 20_000 });
  await expectDragPlays(page, await firstCard(hand(page), handCards(page)));
});

test("민화투: 목록에서 들어가 컴퓨터와 한 판을 끝까지 치고, 중간에 새로고침해도 이어 친다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto("/");
  await page
    .getByRole("link", { name: /민화투/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/minhwatu$/);
  await expect(page.getByRole("heading", { name: "민화투" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("minhwatu-home.png") });
  await chooseOptions(page, "한 판", "입문");

  // 시드를 정해 같은 판을 친다.
  await page.goto("/minhwatu?seed=7");
  await page.getByRole("button", { name: /나홀로 민화투/ }).click();
  await expect(handCards(page)).toHaveCount(7);
  await expect(page.getByRole("region", { name: "바닥" })).toBeVisible();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("minhwatu-start.png") });

  // 두 번 내고 새로고침 → 이어하기
  expect(await playTurn(page, touch)).toBe(true);
  expect(await playTurn(page, touch)).toBe(true);
  await expect(status(page)).toHaveText(/내 차례/, { timeout: 20_000 });
  const left = await handCards(page).count();
  await page.screenshot({ path: info.outputPath("minhwatu-play.png") });
  await page.reload();
  await page.getByRole("button", { name: /하던 게임 이어하기/ }).click();
  await expect(handCards(page)).toHaveCount(left);

  // 무르기: 내 마지막 패가 손으로 돌아온다
  await page.getByRole("button", { name: "무르기" }).click();
  await expect(handCards(page)).toHaveCount(left + 1);

  await endHeld(page, async () => {
    for (let guard = 0; guard < 12; guard++) {
      if (!(await playTurn(page, touch))) break;
      await noOverflow(page);
    }
  });
  // 결과 띠가 먼저 뜨고, 띠가 사라진 뒤에야 점수표 상자가 뜬다(한꺼번에 뜨지 않는다)
  await expect(page.locator("[data-result-banner]")).toBeVisible();
  await expect(page.locator("[data-outcome]")).toHaveCount(0);
  await bannerPassed(page);
  await expect(page.locator("[data-outcome]")).toBeVisible();
  await expect(page.locator("[data-seat-score]")).toHaveCount(3);
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath("minhwatu-end.png") });
  expect(errors).toEqual([]);
});

test(
  "민화투 배우기: 첫 단원 미션은 틀리면 실패하고 다시 해서 성공한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/minhwatu");
    await page.getByRole("button", { name: /민화투 배우기/ }).click();
    // 화투패 익히기 단원까지 센다
    const total = HWATU_CARD_IDS.length + MINHWATU_LESSON_IDS.length;
    await expect(page.getByText(`0/${total}`)).toBeVisible();
    await page.getByRole("button", { name: /민화투는 어떤 게임/ }).click();
    for (let i = 0; i < 2; i++)
      await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "3월 피" }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();

    const play = async (name: string) => {
      const card = hand(page).getByRole("button", { name });
      if (touch) {
        await card.tap();
        await card.tap();
      } else await card.click();
    };
    // 틀린 카드(5월 피)를 내면 실패
    await play("난초 피");
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    await expect(handCards(page)).toHaveCount(3);
    await page.screenshot({ path: info.outputPath("minhwatu-mission.png") });
    await play("벚꽃 광");
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();

    // 튜토리얼 대국은 이어하기에 남지 않는다.
    await page.goto("/minhwatu");
    await expect(page.getByText(`1/${total} 단원 마침`)).toBeVisible();
    await expect(
      page.getByRole("button", { name: /하던 게임 이어하기/ }),
    ).toHaveCount(0);
  },
);

test(
  "민화투: 방장이 방을 만들고 친구가 들어와 컴퓨터 하나와 셋이 끝까지 치고, 판 끝 검증을 통과한다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest]) {
      p.on("pageerror", (e) => errors.push(e.message));
      await p.clock.install();
    }

    await host.goto("/minhwatu?net=local");
    await chooseOptions(host, "한 판");
    await host.getByRole("button", { name: /다함께 민화투/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    expect(link).toContain("/minhwatu");

    await guest.goto(link);
    await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(handCards(guest)).toHaveCount(7);
    await expect(handCards(host)).toHaveCount(7);

    // 차례인 쪽이 낸다. 둘 다 결과 띠나 끝 상자가 뜰 때까지
    const ended = async (p: Page) =>
      (await p.locator("[data-result-banner], [data-outcome]").count()) > 0;
    const over = async () => (await ended(host)) && (await ended(guest));
    for (let guard = 0; guard < 60; guard++) {
      await expect
        .poll(
          async () =>
            (await myTurn(host)) || (await myTurn(guest)) || (await over()),
          { timeout: 20_000, intervals: [50] },
        )
        .toBe(true);
      if (await over()) break;
      if (await myTurn(host)) await playTurn(host, false);
      else if (await myTurn(guest)) await playTurn(guest, false);
    }
    // 결과 띠가 떠 있는 동안을 실제 시간으로 기다리지 않는다
    await fastForwardUntil(guest, () =>
      guest.locator("[data-outcome]").isVisible(),
    );
    await expect(guest.locator("[data-seat-score]")).toHaveCount(3);
    await guest.screenshot({ path: info.outputPath("minhwatu-online.png") });

    // 방장이 나가면 기록이 공개되고, 참가자가 처음부터 다시 돌려 확인한다.
    await leaveOnline(host, "← 민화투");
    await expect(guest.getByText(/\[검증\] 나 — 문제없음/)).toBeVisible({
      timeout: 20_000,
    });
    await expectEndBoxFitsPhone(guest, info, { scoreTable: true });
    expect(errors).toEqual([]);
  },
);

/** `selector`가 가리키는 것마다, 늦음 알림에 덮인 자리의 한가운데. 덮인 것이 없으면 빈 목록 */
const underNotice = (page: Page, selector: string) =>
  page.evaluate((selector) => {
    const a = document
      .querySelector("[data-late-notice]")
      ?.getBoundingClientRect();
    if (!a) throw new Error("늦음 알림이 없음");
    return [...document.querySelectorAll(selector)].flatMap((el) => {
      const b = el.getBoundingClientRect();
      const left = Math.max(a.left, b.left);
      const right = Math.min(a.right, b.right);
      const top = Math.max(a.top, b.top);
      const bottom = Math.min(a.bottom, b.bottom);
      return right - left > 4 && bottom - top > 4
        ? [{ x: (left + right) / 2, y: (top + bottom) / 2 }]
        : [];
    });
  }, selector);

test("민화투 대기실: 가장 좁은 화면에서 긴 빈자리 글 옆의 컴퓨터 이름이 갈리지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 옵션에서 바꾼 컴퓨터 이름은 8자까지다
  const bots = ["가나다라마바사아", "하늘땅별구름바람", "WWWWWWWW"];
  await page.addInitScript(
    (botNames) =>
      localStorage.setItem(
        "mighty-settings",
        JSON.stringify({ state: { botNames }, version: 0 }),
      ),
    bots,
  );
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/minhwatu?net=local");
  await chooseOptions(page, "4명");
  await page.getByRole("button", { name: /다함께 민화투/ }).click();
  await page.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await page.getByRole("button", { name: "방 만들기", exact: true }).click();
  const seats = page.locator("[data-lobby-seat]");
  await expect(seats).toHaveCount(4);
  const lines = await renderedLinesAll(seats.locator("> span:first-child"));
  expect(lines.slice(1).map((seat) => seat.lines)).toEqual(
    bots.map((name) => [name]),
  );
  // 빈자리 글은 낱말 경계에서만 줄을 바꾸고 화면을 넘지 않는다
  const notes = await brokenWords(seats.locator("> span:last-child"));
  expect(notes).toEqual({ checked: 4, broken: [] });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(320);
});

/*
 * 화투 셋이 같은 알림 상자(`HwatuOnlineNotes`)를 쓴다. 온라인 방은 패를 고를 수 없어 민화투로 본다: 고스톱은 총통
 * (같은 달 넉 장)을 나눠 받으면 판이 바로 끝나 결과 상자가 바닥을 덮는다(2026-12-24 CI)
 */
test(
  "민화투: 방장이 시작 직전에 바꾼 것을 알리는 동안에도 바닥 패가 가려지지 않고, 알림 아래의 자리 판이 눌린다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    const host = await context.newPage();
    const guest = await context.newPage();
    await guest.setViewportSize({ width: 320, height: 640 });
    await host.goto("/minhwatu?net=local");
    // 컴퓨터가 없어 아무도 치지 않으니 바닥이 처음 그대로다
    await chooseOptions(host, "2명");
    await host.getByRole("button", { name: /다함께 민화투/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    await guest.goto(await host.locator("input[readonly]").inputValue());
    await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(host.getByText("철수")).toBeVisible();
    // 다른 탭을 보는 동안은 알림이 사라지지 않아, 시험 기기가 느려도 결과가 같다
    await lookAway(guest);
    await host.getByRole("button", { name: "일반방으로" }).click();
    await host.getByRole("button", { name: "시작하기" }).click();
    const floor = guest.getByRole("region", { name: "바닥" });
    await expect(floor.locator("[data-card]").first()).toBeVisible();
    const captured = guest.getByRole("region", { name: "펼친 먹은 패" });

    for (const [width, height] of [
      [320, 640],
      [740, 360],
    ] as const) {
      await guest.setViewportSize({ width, height });
      const late = guest.locator("[data-late-notice]");
      await expect(late).toBeInViewport({ ratio: 1 });
      expect((await brokenWords(late)).broken).toEqual([]);
      // 창 크기를 바꾼 뒤 판이 자리를 잡는 동안은 잰 자리와 누른 자리가 다를 수 있어, 자리부터 다시 재어 누른다.
      // 자리 판을 누르면 먹은 패가 그 위에 펼쳐지므로 먼저 접는다
      await expect
        .poll(async () => {
          await guest.keyboard.press("Escape");
          const cards = '[aria-label="바닥"] [data-card]';
          const covered = (await underNotice(guest, cards)).length;
          const [at] = await underNotice(guest, "[data-seat]");
          if (!at) return { covered, opened: "알림에 덮인 자리 판이 없음" };
          await expect(captured).toHaveCount(0);
          await guest.mouse.click(at.x, at.y);
          return { covered, opened: await captured.isVisible() };
        })
        .toEqual({ covered: 0, opened: true });
      await guest.screenshot({
        path: info.outputPath(`minhwatu-late-${width}.png`),
      });
    }
  },
);

test(
  "민화투: 끝낸 게임은 내 기록에 쌓이고 복기에서 한 걸음씩 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 기록은 화면 크기와 상관없다
    await page.goto("/minhwatu");
    await chooseOptions(page, "한 판", "입문");
    await page.goto("/minhwatu?seed=11");
    await page.getByRole("button", { name: /나홀로 민화투/ }).click();
    for (let guard = 0; guard < 12; guard++)
      if (!(await playTurn(page, false))) break;
    await expect(page.locator("[data-outcome]")).toBeVisible();
    await archived(page);

    await page.goto("/profile?game=minhwatu");
    await expect(page.getByRole("tab", { name: "🎴 민화투" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("판 평균 점수")).toBeVisible();

    await page.goto("/review");
    await page.getByRole("button", { name: /🎴 민화투 · 혼자/ }).click();
    await page.getByRole("button", { name: "처음" }).click();
    await expect(page.getByRole("status")).toContainText("1판 · 0/");
    await page.getByRole("button", { name: "한 수 앞으로" }).click();
    await expect(page.getByRole("status")).toContainText("1판 · 1/");
    await expect(page.getByText(/다음 수: |고수도 같은 수/)).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({ path: info.outputPath("minhwatu-review.png") });
  },
);
