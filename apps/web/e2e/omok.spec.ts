import { OMOK_PUZZLE_SETS } from "../src/omok/puzzles";
import {
  reviveChoices,
  reviveHint,
  revivePrompt,
  reviveSolved,
} from "../src/omok/revive";
import {
  REVIVE_IDS,
  REVIVE_PUZZLES,
  REVIVE_SET,
} from "../src/omok/revive-puzzles";
import { OMOK_LESSONS } from "../src/omok/tutorial";
import { prepareFast, useTestSpeed } from "./fast";
import { startSticks } from "./lobby-start";
import { setSize } from "./set-size";
import { expectQuitEnd, quitFromSettings } from "./solo-quit";
import { endHeld, expect, leaveOnline, type Page, ready, test } from "./test";
import { brokenWords, everyPixel, renderedLines } from "./word-wrap";

/** 켜고 끄는 공용 스위치(docs/standing-rules.md 3절): 이 이름의 스위치 하나가 누르면 켜짐·꺼짐이 바뀐다 */
async function expectSwitchFlips(page: Page, name: string | RegExp) {
  const sw = page.getByRole("switch", { name, exact: true });
  const was = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !was });
}

/** 이름이 `title`인 문제 묶음의 문제 수 */
const puzzleCount = (title: string) =>
  setSize(OMOK_PUZZLE_SETS, title, (s) => s.puzzles);

/** 판 한 변 줄 수와, 그림에서 첫 줄이 놓이는 자리(OmokBoard의 PAD) */
const SIZE = 15;
const PAD = 0.7;

const pointName = (x: number, y: number) =>
  `${String.fromCharCode(65 + x)}${SIZE - y}`;

/** 가운데에서 바깥으로 도는 순서(빈칸을 찾을 때) */
const SPIRAL: [number, number][] = [];
for (let r = 0; r <= 7; r++)
  for (let y = 7 - r; y <= 7 + r; y++)
    for (let x = 7 - r; x <= 7 + r; x++)
      if (Math.max(Math.abs(x - 7), Math.abs(y - 7)) === r) SPIRAL.push([x, y]);

const board = (page: Page) => page.getByRole("img", { name: /오목 판/ });
const stones = (page: Page) => page.locator("[data-stone]");

/** 판 위 교차점의 화면 좌표 */
async function pointXY(page: Page, x: number, y: number) {
  const box = await board(page).boundingBox();
  const view = await board(page).getAttribute("viewBox");
  if (!box || !view) throw new Error("판이 안 보인다");
  // 좌표를 붙인 판은 왼쪽·위로 조금 더 보인다
  const [left, top, width] = view.split(" ").map(Number) as [
    number,
    number,
    number,
  ];
  const unit = box.width / width;
  return {
    x: box.x + (x + PAD - left) * unit,
    y: box.y + (y + PAD - top) * unit,
  };
}

/** 빈 자리 하나에 둔다. 휴대폰은 한 번 눌러 겨누고 다시 눌러 둔다 */
async function placeOne(page: Page, touch: boolean): Promise<void> {
  const before = await stones(page).count();
  for (const [x, y] of SPIRAL) {
    const taken = await page
      .locator(`[data-point="${pointName(x, y)}"]`)
      .count();
    if (taken > 0) continue;
    const p = await pointXY(page, x, y);
    if (touch) {
      await page.touchscreen.tap(p.x, p.y);
      await expect(page.getByRole("status")).toContainText(
        `내 차례 · ${pointName(x, y)}`,
      );
      await page.touchscreen.tap(p.x, p.y);
    } else await page.mouse.click(p.x, p.y);
    // 금지 자리면 돌이 늘지 않는다. 다음 빈칸으로.
    try {
      await expect(stones(page)).toHaveCount(before + 1, { timeout: 1500 });
      return;
    } catch {}
    // 그사이 판이 끝났으면(컴퓨터가 이김) 더 둘 곳을 찾지 않는다.
    // 빈칸 225곳을 1.5초씩 다 눌러 보다 시험 시간을 넘기던 경합이다.
    // 판 끝 단추: 혼자 하기는 「다시 하기」, 온라인은 「처음으로」만 늘 있다.
    if (
      await page
        .getByRole("button", { name: /^(다시 하기|처음으로)$/ })
        .first()
        .isVisible()
    )
      return;
  }
  throw new Error("둘 곳이 없다");
}

/**
 * 이 브라우저의 복기 기록(IndexedDB `mighty-review`)에 남은 끝난 오목 게임 수.
 * 앱이 DB를 만들기 전에 열면 빈 DB가 먼저 생겨 앱의 저장소 만들기가 건너뛰어지므로, 있을 때만 연다
 */
async function finishedOmokGames(): Promise<number> {
  const names = await indexedDB.databases();
  if (!names.some((d) => d.name === "mighty-review")) return 0;
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("mighty-review", 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains("games")) {
        db.close();
        resolve(0);
        return;
      }
      const all = db.transaction("games").objectStore("games").getAll();
      all.onerror = () => reject(all.error);
      all.onsuccess = () => {
        const games = all.result as { game: string; over: boolean }[];
        db.close();
        resolve(games.filter((g) => g.game === "omok" && g.over).length);
      };
    };
  });
}

/** 첫 화면 → 옵션에서 컴퓨터(고르면)와 흑을 고르고 → 나홀로 오목 */
async function startSolo(page: Page, level?: string) {
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  if (level) await page.getByRole("button", { name: level }).click();
  await page.getByRole("button", { name: /흑\(먼저\)/ }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 오목/ }).click();
}

test.beforeEach(async ({ page, context }) => {
  await useTestSpeed(context);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    if (!sessionStorage.getItem("keep")) localStorage.removeItem("omok-save");
  });
});

test("오목: 게임 목록에서 들어가 입문 컴퓨터와 한 판을 끝까지 둔다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/");
  await page.getByRole("link", { name: /오목/ }).first().click();
  await expect(page).toHaveURL(/\/omok$/);
  await expect(page.getByRole("heading", { name: "오목" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("omok-home.png") });
  await startSolo(page, "입문");

  await expect(board(page)).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await expect(page.getByRole("status")).toContainText("내 차례");
  await page.screenshot({ path: info.outputPath("omok-start.png") });

  // 첫 수와 컴퓨터 답을 보고 무르기로 되돌린다.
  await placeOne(page, touch);
  await expect(stones(page)).toHaveCount(2);
  await page.getByRole("button", { name: "무르기" }).click();
  await expect(stones(page)).toHaveCount(0);

  for (let i = 0; i < 120; i++) {
    if (await page.getByRole("button", { name: "다시 하기" }).isVisible())
      break;
    await expect(page.getByRole("status")).toContainText("내 차례", {
      timeout: 10_000,
    });
    await placeOne(page, touch);
    // 내 수 다음에는 컴퓨터가 두거나 판이 끝난다.
    await expect(
      page.getByRole("status").filter({ hasText: /내 차례|이겼|졌|비겼/ }),
    ).toBeVisible({ timeout: 10_000 });
  }
  await expect(page.getByRole("status")).toHaveText(/이겼어요|졌어요|비겼어요/);
  await page.screenshot({ path: info.outputPath("omok-end.png") });

  // 다 끝난 게임은 이어하기에 남지 않는다.
  await page.getByRole("button", { name: "처음으로" }).click();
  await expect(page.getByRole("button", { name: /나홀로 오목/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
});

test(
  "오목: 판 화면 「설정」에서 효과음을 끄고 새 게임 단계를 고르며, Esc로 닫으면 「설정」 단추로 초점이 돌아간다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    await page.goto("/omok");
    await startSolo(page, "입문");
    const open = page.getByRole("button", { name: "설정", exact: true });
    await open.click();
    const menu = page.getByRole("dialog", { name: "설정" });
    await expect(menu).toBeVisible();
    await page.screenshot({ path: info.outputPath("omok-settings.png") });

    await menu.getByRole("button", { name: "끄기" }).click();
    await expect(menu.getByRole("button", { name: "끄기" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(menu.getByRole("slider", { name: "효과음 크기" })).toHaveCount(
      0,
    );
    await menu.getByRole("button", { name: "고수", exact: true }).click();

    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(open).toBeFocused();

    // 다시 열어도 고른 것이 남아 있다(공통 효과음 설정·오목 단계 설정)
    await open.click();
    await expect(menu.getByRole("button", { name: "끄기" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(
      menu.getByRole("button", { name: "고수", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  },
);

test("오목: 오른쪽 단추나 판 밖에서 시작한 누름으로는 돌이 놓이지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.goto("/omok");
  await startSolo(page, "입문");
  await expect(page.getByRole("status")).toContainText("내 차례");
  const at = await pointXY(page, 7, 7);
  await page.mouse.click(at.x, at.y, { button: "right" });
  await page.mouse.move(2, 2);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y, { steps: 3 });
  await page.mouse.up();
  await expect(stones(page)).toHaveCount(0);

  // 판 안에서 누른 채 옮기면 뗀 자리에 놓인다
  const from = await pointXY(page, 3, 3);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y, { steps: 3 });
  await page.mouse.up();
  await expect(
    page.locator(`[data-stone="black"][data-point="${pointName(7, 7)}"]`),
  ).toHaveCount(1);
});

test("오목: 두던 게임은 새로고침해도 이어 둔다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 저장은 화면 크기와 상관없다
  await page.goto("/omok");
  await startSolo(page);
  await placeOne(page, false);
  await expect(stones(page)).toHaveCount(2);
  // 처음에 지운 저장을 다시 지우지 않게 한다.
  await page.evaluate(() => sessionStorage.setItem("keep", "1"));
  await page.goto("/omok?keep");
  await page.getByRole("button", { name: /이어하기/ }).click();
  await expect(stones(page)).toHaveCount(2);

  // 힌트: 고수가 고른 자리에 초록 고리, 그 자리를 겨눠 두어 Enter로 둘 수 있다.
  await page.getByRole("button", { name: "힌트" }).click();
  await expect(page.locator("[data-hint]")).toHaveCount(1);
  await expect(page.getByRole("status")).toContainText("고수가 고른 자리");
  await board(page).press("Enter");
  await expect(stones(page)).toHaveCount(4, { timeout: 10_000 });
  await expect(page.locator("[data-hint]")).toHaveCount(0);
});

const over = (page: Page) => page.getByRole("button", { name: "처음으로" });

/** 방장이 방을 만들고 친구가 링크로 들어와 대국을 시작한다 */
async function openRoom(host: Page, guest: Page) {
  await host.goto("/omok?net=local");
  await host.getByRole("button", { name: /다함께 오목/ }).click();
  await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
  await host.getByRole("button", { name: "방 만들기", exact: true }).click();
  // 친구가 들어오기 전에는 시작할 수 없고, 못 누르는 단추는 화면 아래에 붙어 있지 않는다.
  const waiting = host.getByRole("button", {
    name: "친구가 들어오면 시작할 수 있어요",
  });
  await expect(waiting).toBeDisabled();
  expect(await startSticks(waiting)).toBe(false);
  const link = await host.locator("input[readonly]").inputValue();
  expect(link).toContain("/omok");
  expect(link).toContain("room=");

  await guest.goto(link);
  await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
  await guest.getByRole("button", { name: "들어가기" }).click();
  await expect(guest.getByText("방장이 시작하기를 기다리는 중")).toBeVisible();
  await expect(host.getByText("철수")).toBeVisible();
  await host.getByRole("button", { name: "시작하기" }).click();
  await expect(board(guest)).toBeVisible();
  await expect(guest.getByText("방장", { exact: true })).toBeVisible();
}

test(
  "오목: 참가자는 방장이 고른 판 수를 대국 중 설정에서도 본다",
  {
    tag: "@only-desktop",
  },
  async ({ context }, info) => {
    const host = await context.newPage();
    const guest = await context.newPage();
    await prepareFast(host, {
      "omok-settings": { state: { winsToFinish: 2 }, version: 0 },
    });
    await guest.setViewportSize({ width: 320, height: 640 });
    await openRoom(host, guest);
    await guest.getByRole("button", { name: "설정", exact: true }).click();
    await expect(guest.locator("[data-rule-list]")).toHaveText(
      /^3판 2승\s· .+ 규칙\(.+\)\s· 첫 판 흑\(먼저 둠\)은 무작위\s· 판마다 흑백 바꿈$/,
    );
    // 줄이 바뀌어도 「·」가 줄 첫머리에 오지 않는다
    const line = guest.locator("[data-rule-list] > p");
    const heads: string[] = [];
    for (const width of everyPixel(150, 220)) {
      await line.evaluate((p, w) => {
        p.style.maxWidth = `${w}px`;
      }, width);
      const lines = await renderedLines(line);
      expect(lines.length).toBeGreaterThan(1);
      heads.push(...lines.map((l) => l.trim().charAt(0)));
    }
    expect(heads).not.toContain("·");
    await line.evaluate((p) => {
      p.style.maxWidth = "";
    });
    await guest.screenshot({ path: info.outputPath("omok-rules-playing.png") });
  },
);

/** 둘 차례인 쪽이 기권해 게임을 바로 끝낸다 */
async function resignOnTurn(host: Page, guest: Page) {
  const turnOf = async () => {
    for (const p of [host, guest])
      if ((await p.getByRole("status").textContent())?.includes("내 차례"))
        return p;
    return null;
  };
  await expect.poll(turnOf, { intervals: [50] }).not.toBeNull();
  const mover = (await turnOf()) as Page;
  await mover.getByRole("button", { name: "기권" }).click();
  await mover.getByRole("button", { name: "기권하기" }).click();
}

test(
  "오목: 방장이 방을 만들고 친구가 링크로 들어와 한 판을 두고, 같은 방에서 한 판 더 둔다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest])
      p.on("pageerror", (e) => errors.push(e.message));

    await openRoom(host, guest);

    // 온라인 판 끝: 방장은 「한 판 더」·「처음으로」, 참가자는 기다림 꼬리표와 「처음으로」.
    for (let i = 0; i < 300; i++) {
      if ((await over(host).isVisible()) && (await over(guest).isVisible()))
        break;
      for (const p of [host, guest])
        if (
          (await p.getByRole("status").textContent())?.includes("내 차례") &&
          !(await over(p).isVisible())
        )
          await placeOne(p, false);
      await host.waitForTimeout(50);
    }
    await expect(over(host)).toBeVisible();
    await expect(over(guest)).toBeVisible();
    // 두 화면의 판이 같다.
    expect(await stones(guest).count()).toBe(await stones(host).count());
    await guest.screenshot({ path: info.outputPath("omok-online-guest.png") });

    // 게임이 끝나면 기록이 공개되고, 참가자가 처음부터 다시 둬 보며 확인한다.
    const verified = guest.getByText(/검증.*문제없음/);
    await expect(verified).toHaveCount(1, { timeout: 10_000 });
    // 알릴 것이 없으면 알림 자리가 줄을 차지하지 않는다.
    await expect(guest.locator("[data-board-alerts]")).toHaveCount(1);
    await expect(guest.locator("[data-board-alerts]")).toBeHidden();

    // 한 판 더: 방장만 고르고 참가자는 기다린다. 누르면 두 화면 모두 빈 판의 새 게임으로 넘어간다.
    await expect(guest.locator("[data-rematch-wait]")).toHaveText(
      "방장이 고르는 중",
    );
    await expect(guest.getByRole("button", { name: "한 판 더" })).toHaveCount(
      0,
    );
    await host.getByRole("button", { name: "한 판 더" }).click();
    for (const p of [host, guest]) {
      await expect(over(p)).toBeHidden();
      await expect(stones(p)).toHaveCount(0);
    }
    // 새 게임은 둘 차례인 쪽이 기권해 바로 끝낸다.
    await resignOnTurn(host, guest);
    await expect(over(host)).toBeVisible();
    await expect(over(guest)).toBeVisible();
    // 새 게임도 따로 검증한다.
    await expect(verified).toHaveCount(2, { timeout: 10_000 });
    await host.screenshot({ path: info.outputPath("omok-rematch-host.png") });

    await leaveOnline(host, "← 오목");
    await expect(guest.locator("[data-rematch-wait]")).toHaveCount(0);
    expect(errors).toEqual([]);
  },
);

test(
  "오목: 끝낸 판은 내 기록에 쌓이고 복기에서 한 수씩 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 기록은 화면 크기와 상관없다
    await page.goto("/omok");
    await startSolo(page);
    await placeOne(page, false);
    await expect(stones(page)).toHaveCount(2);
    // 키보드로 자리를 겨눠 둔다(「여기 두기」가 뜬다).
    await page
      .getByRole("img", { name: "오목 판, 내 차례" })
      .press("ArrowRight");
    const placeHere = page.getByRole("button", { name: "여기 두기" });
    await expect(placeHere).toBeVisible();
    // 기권은 한 번 더 묻는다. 물을 때 겨눈 자리를 푼다. 「계속하기」면 판이 그대로다.
    await page.getByRole("button", { name: "기권" }).click();
    await expect(page.getByText("정말 기권할까요?")).toBeVisible();
    await expect(placeHere).toBeHidden();
    await page.screenshot({ path: info.outputPath("omok-resign-confirm.png") });
    await page.getByRole("button", { name: "계속하기" }).click();
    await expect(page.getByRole("status")).toContainText("내 차례");
    await expect(placeHere).toBeHidden();
    await page.getByRole("button", { name: "기권" }).click();
    await page.getByRole("button", { name: "기권하기" }).click();
    await expect(page.getByRole("status")).toHaveText("기권했어요.");
    // 복기 기록은 IndexedDB에 비동기로 쓴다. 끝난 판이 실제로 쓰인 뒤에 떠난다(바로 떠나면 쓰기가 끊긴다).
    await expect
      .poll(() => page.evaluate(finishedOmokGames), { intervals: [50] })
      .toBe(1);

    await page.goto("/profile?game=omok");
    await expect(page.getByRole("tab", { name: "● 오목" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("0승 1패 0무")).toBeVisible();

    await page.goto("/review");
    await page.getByRole("button", { name: /● 오목 · 혼자/ }).click();
    // 끝난 장면부터 보인다. 처음으로 가면 빈 판, 한 수 앞으로 가면 돌 하나.
    await expect(stones(page)).toHaveCount(2);
    await page.getByRole("button", { name: "처음" }).click();
    await expect(stones(page)).toHaveCount(0);
    await page.getByRole("button", { name: "한 수 앞으로" }).click();
    await expect(stones(page)).toHaveCount(1);
    await expect(page.getByText(/다음 수: /)).toBeVisible();
    await page.screenshot({ path: info.outputPath("omok-review.png") });
  },
);

test("오목: 게임이 끝나면 「다시 하기」로 같은 규칙의 새 게임을 바로 시작한다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await page.goto("/omok");
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "3판 2승" }).click();
  await page.getByRole("button", { name: /흑\(먼저\)/ }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 오목/ }).click();

  // 내 차례에 기권한다(둘째 판은 흑백이 바뀌어 컴퓨터가 먼저 두고, 수가 오가면 묻기가 닫힌다).
  const resign = async () => {
    await expect(page.getByRole("status")).toContainText("내 차례");
    await page.getByRole("button", { name: "기권" }).click();
    await page.getByRole("button", { name: "기권하기" }).click();
  };
  // 두 판을 기권해 게임을 끝낸다.
  await resign();
  await page.getByRole("button", { name: "다음 판" }).click();
  await resign();
  await expect(page.getByText(/나 0 : 2 .* · 2승 먼저/)).toBeVisible();
  await expect(page.getByRole("button", { name: "처음으로" })).toBeVisible();

  await page.getByRole("button", { name: "다시 하기" }).click();
  // 첫 화면으로 가지 않고 같은 규칙(3판 2승, 내가 흑)으로 새 게임이 시작된다.
  await expect(page).toHaveURL(/\/omok$/);
  await expect(page.getByText(/· 1판째/)).toBeVisible();
  await expect(page.getByRole("region", { name: "상대 자리" })).toContainText(
    "0승",
  );
  await expect(stones(page)).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("내 차례");
  // 3판 2승 그대로: 한 판을 져도 게임이 끝나지 않고 다음 판으로 간다.
  await resign();
  await expect(page.getByText(/나 0 : 1 .* · 2승 먼저/)).toBeVisible();
  await expect(page.getByRole("button", { name: "다음 판" })).toBeVisible();
});

/** 판의 한 자리에 둔다. 휴대폰은 겨누고 다시 눌러 둔다 */
async function placeAt(page: Page, x: number, y: number, touch: boolean) {
  const p = await pointXY(page, x, y);
  if (touch) {
    await page.touchscreen.tap(p.x, p.y);
    await page.touchscreen.tap(p.x, p.y);
  } else await page.mouse.click(p.x, p.y);
}

test(
  "오목 배우기: 단원을 끝내고, 미션은 틀리면 다시 한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await expect(page.getByText(`0/${OMOK_LESSONS.length}`)).toBeVisible();

    // 1단원: 설명(판 그림) → 퀴즈 → 다섯 잇기 미션
    await page.getByRole("button", { name: /오목은 어떤 게임/ }).click();
    await expect(board(page)).toBeVisible();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "ㄱ자로 꺾인 줄" }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(stones(page)).toHaveCount(8);
    await page.screenshot({ path: info.outputPath("omok-mission.png") });
    await placeAt(page, 11, 7, touch); // L8
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`1/${OMOK_LESSONS.length}`)).toBeVisible();

    // 2단원: 넷을 막지 않으면 실패, 다시 해서 막으면 성공
    // 「수 배우기」 단추 설명에도 「막기」가 있어 그 단추는 뺀다.
    await page
      .getByRole("button", { name: /막기/ })
      .filter({ hasNotText: "수 배우기" })
      .click();
    for (let i = 0; i < 2; i++)
      await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: /한쪽만 막을 수 있어/ }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await placeAt(page, 0, 14, touch); // A1
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    await expect(stones(page)).toHaveCount(8);
    await placeAt(page, 7, 7, touch); // H8
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });

    // 튜토리얼 대국은 이어하기에 남지 않는다.
    await page.goto("/omok");
    await expect(
      page.getByText(`1/${OMOK_LESSONS.length} 단원 마침`),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
  },
);

test(
  "오목 개인 시간: 빠른 3분으로 두면 내 시계가 가고, 다 쓰면 시간패다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 시계는 화면 크기와 상관없다
    // 시계를 시험이 움직인다(실제로 4분 반을 기다리지 않는다).
    await page.clock.install();
    await page.goto("/omok");
    await ready(page);
    await page.getByRole("button", { name: "옵션" }).click();
    await page.getByRole("button", { name: "빠른 3분" }).click();
    await page.getByRole("button", { name: /흑\(먼저\)/ }).click();
    await page.getByRole("button", { name: "처음으로" }).click();
    await expect(
      page.getByRole("button", { name: /나홀로 오목/ }),
    ).toContainText("빠른 3분");
    await page.getByRole("button", { name: /나홀로 오목/ }).click();
    const myClock = page.locator('[data-seat="me"] [data-clock]');
    await expect(myClock).toHaveText("3:00");

    await page.clock.runFor(20_000);
    await expect(myClock).toHaveText("2:40");
    await placeOne(page, false);
    await expect(page.getByRole("status")).toContainText("내 차례", {
      timeout: 10_000,
    });

    // 남은 기본 시간(약 2분 40초) + 초읽기 30초×3을 넘기면 시간패. 느린 기기에서는 여기까지 오는 사이에도 시계가 가므로
    // 남은 시간을 화면에서 읽는다(초는 올림이라 1초까지 적을 수 있다)
    const { main, at } = await myClock.evaluate((el) => {
      const [m, s] = (el.textContent ?? "").split(":").map(Number);
      return { main: ((m ?? 0) * 60 + (s ?? 0)) * 1_000, at: Date.now() };
    });
    await endHeld(page, async () => {}, 1_000);
    const took = (await page.evaluate(() => Date.now())) - at - main;
    expect(took).toBeGreaterThanOrEqual(89_000);
    // 띠가 떠 있는 2.6초 안에 봤으니 늦어도 세 걸음 뒤다
    expect(took).toBeLessThanOrEqual(93_000);
    await expect(page.locator('[data-result-banner="lose"]')).toBeVisible();
    await expect(page.getByRole("status")).toHaveText("시간이 다 돼 졌어요.");
    await page.screenshot({ path: info.outputPath("omok-time.png") });
  },
);

/** 자리 이름("H8")을 판 좌표로 */
const xyOfName = (name: string): [number, number] => [
  name.charCodeAt(0) - 65,
  SIZE - Number(name.slice(1)),
];

/** 자리 이름("H8")의 판 자리 번호 */
const indexOfName = (name: string) => {
  const [x, y] = xyOfName(name);
  return y * SIZE + x;
};

/** 자리 이름("H8")을 한 번 누른다(마우스는 클릭, 손가락은 탭) */
async function pressPoint(page: Page, name: string, touch: boolean) {
  const p = await pointXY(page, ...xyOfName(name));
  if (touch) await page.touchscreen.tap(p.x, p.y);
  else await page.mouse.click(p.x, p.y);
}

/** 자리 이름("H8")을 둔다. 손가락은 그 자리를 이미 겨눴으면(정답 보기가 보인 자리) 한 번, 아니면 겨누고 다시 눌러 둔다 */
async function placeAimed(page: Page, name: string, touch: boolean) {
  const aimed = await board(page).getAttribute("data-aim");
  if (!touch || aimed !== String(indexOfName(name)))
    return placeAt(page, ...xyOfName(name), touch);
  await pressPoint(page, name, touch);
}

test(
  "오목 수 배우기: 넷으로 몰아붙이기에서 「정답 보기」를 누르면 백이 막은 뒤에도 매 수 고리를 둘러, 화면만 보고 따라 두어 다섯을 만들고, 다른 자리는 겨누거나 두지 않는다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    const touch = info.project.name.startsWith("phone");
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await page
      .getByRole("region", { name: "넷으로 몰아붙이기", exact: true })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    const status = page.getByRole("status");
    await expect(status).toHaveText("넷으로 몰아붙여 세 번 안에 이기세요.");
    await page.getByRole("button", { name: "정답 보기" }).click();
    // 시험은 자리를 미리 알지 않고, 화면에 보인 고리(`data-hint`)를 읽어 둔다
    for (let i = 0; i < 3; i++) {
      const ring = page.locator("[data-hint]");
      await expect(ring).toHaveCount(1, { timeout: 10_000 });
      if (i === 1)
        await page.screenshot({
          path: info.outputPath("omok-reveal-second.png"),
        });
      const name = (await ring.getAttribute("data-hint")) as string;
      if (i === 1) {
        // 보인 자리가 아닌 빈 자리를 누르거나 화살표로 옮겨도 그 자리를 겨누거나 두지 않는다.
        // 겨눔은 보인 자리에 남고, 「여기 두기」는 보인 자리에 둔다
        let other = "";
        for (const p of ["O15", "A15", "O1", "A1"])
          if (
            p !== name &&
            (await page.locator(`[data-point="${p}"]`).count()) === 0
          ) {
            other = p;
            break;
          }
        await pressPoint(page, other, touch);
        await expect(page.locator(`[data-point="${other}"]`)).toHaveCount(0);
        await expect(board(page)).toHaveAttribute(
          "data-aim",
          String(indexOfName(name)),
        );
        await board(page).press("ArrowLeft");
        await expect(board(page)).toHaveAttribute(
          "data-aim",
          String(indexOfName(name)),
        );
        await page.getByRole("button", { name: "여기 두기" }).click();
      } else await placeAimed(page, name, touch);
      await expect(page.locator(`[data-point="${name}"]`)).toHaveAttribute(
        "data-stone",
        "black",
      );
      await expect(status).toHaveText(
        /^(백이 막는 중…|계속 넷으로 몰아 남은 두 번 안에 다섯을 만드세요\.|이제 한 번 남았어요\. 다섯을 만드세요\.|다섯!)$/,
      );
      if ((await status.textContent()) === "다섯!") break;
    }
    await expect(status).toHaveText("다섯!");
    await expect(
      page.getByText("정답을 본 뒤 풀었어요. 다음에 다시 풀어 보세요."),
    ).toBeVisible();
  },
);

test(
  "오목 수 배우기: 다섯 자리를 틀렸다 다시 찾고, 열린 넷으로 이기고, 백의 몰아붙이기를 끊는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 문제 풀이 진행은 크기와 상관없다(공통 문제 화면의 배치는 장기 외통 문제가 세 크기로 본다)
    const play = (name: string) => placeAt(page, ...xyOfName(name), false);
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    const five = page.getByRole("region", { name: "다섯 만들기" });
    const total = puzzleCount("다섯 만들기");
    await expect(five.getByText(`0/${total}`)).toBeVisible();
    await five.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "한 수로 다섯을 만드세요.",
    );

    // 흑 H8·H7·H6·H5, 백이 H9를 막았다. 위(H9)가 아니라 아래 H4가 다섯 자리다.
    await play("A1");
    await expect(page.getByRole("status")).toHaveText(
      "그 자리에 두어도 다섯이 되지 않아요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    // 힌트는 다섯 자리를 겨눠 두고, 대국 화면처럼 「여기 두기」로 둔다.
    await expect(page.getByRole("button", { name: "여기 두기" })).toHaveCount(
      0,
    );
    await page.getByRole("button", { name: "힌트" }).click();
    await page.getByRole("button", { name: "여기 두기" }).click();
    await expect(page.getByRole("status")).toHaveText("다섯!");
    await expect(page.getByText("H4: 다섯!")).toBeVisible();
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(five.getByText(`1/${total}`)).toBeVisible();

    // 열린 넷: G9로 가로 넷을 열면 백은 한쪽만 막는다. 남은 쪽에 두어 다섯.
    await page
      .getByRole("region", { name: "열린 넷" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await play("G9");
    await expect(page.getByRole("status")).toHaveText(
      "이제 한 번 남았어요. 다섯을 만드세요.",
      { timeout: 10_000 },
    );
    const blocked = await page.locator("[data-last]").getAttribute("data-last");
    await play(blocked === "E9" ? "J9" : "E9");
    await expect(page.getByRole("status")).toHaveText("다섯!");
    await expect(
      page.getByText(/두 곳이 되어 한 번에 다 막을 수 없어요/),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("omok-study-open-four.png"),
    });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 끊기: 백의 몰아붙이기 급소를 먼저 막는다.
    await page
      .getByRole("region", { name: "몰아붙이기 끊기" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(page.getByRole("status")).toHaveText(
      "백의 공격을 미리 막으세요.",
    );
    await play("F7");
    await expect(page.getByRole("status")).toHaveText("막았어요!");
    await expect(
      page.getByText(/백이 넷으로 몰아붙여 다섯을 만들어요/),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("omok-study-defend.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 렌주 금수: F11은 흑 4·4 금지라 안내만 하고, B11로 열린 넷을 만들어 이긴다.
    await page
      .getByRole("region", { name: "렌주 금지 자리 피하기" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await play("F11");
    await expect(page.getByRole("status")).toHaveText(
      "F11: 흑은 4·4 금지예요.",
    );
    // 힌트를 누르면 금지 안내는 지워지고 힌트 자리를 겨눈다.
    await page.getByRole("button", { name: "힌트" }).click();
    await expect(page.getByRole("status")).not.toHaveText(
      "F11: 흑은 4·4 금지예요.",
    );
    await play("B11");
    await expect(page.getByRole("status")).toHaveText(
      "이제 한 번 남았어요. 다섯을 만드세요.",
      { timeout: 10_000 },
    );
    const renjuBlock = await page
      .locator("[data-last]")
      .getAttribute("data-last");
    await play(renjuBlock === "A11" ? "F11" : "A11");
    await expect(page.getByRole("status")).toHaveText("다섯!");
    await expect(page.getByText(/4·4 금지라 둘 수 없어요/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("omok-study-renju.png") });
  },
);

test(
  "오목 수 배우기: 3·3 함정을 피해 열린 셋으로 백을 막게 하고 4·3으로 이긴다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    const play = (name: string) => placeAt(page, ...xyOfName(name), false);
    const last = () => page.locator("[data-last]").getAttribute("data-last");
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    const set = page.getByRole("region", { name: "3·3 함정 피하기" });
    const total = puzzleCount("3·3 함정 피하기");
    await expect(set.getByText(`0/${total}`)).toBeVisible();
    await set.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "넷과 열린 셋으로 몰아붙여 네 번 안에 이기세요.",
    );

    // J9는 열린 셋 둘이 한 번에 생겨 흑에게 3·3 금지다. 안내만 하고 틀린 것으로 치지 않는다.
    await play("J9");
    await expect(page.getByRole("status")).toHaveText("J9: 흑은 3·3 금지예요.");
    // F9로 열린 셋 하나를 만들면 백이 E9를 막는다.
    await play("F9");
    await expect(page.getByRole("status")).toHaveText(
      "계속 넷과 열린 셋으로 몰아 남은 세 번 안에 다섯을 만드세요.",
      { timeout: 10_000 },
    );
    await expect.poll(last).toBe("E9");
    // I12는 넷과 열린 셋(4·3). 백이 넷을 막으면 셋을 열린 넷으로 잇는다.
    await play("I12");
    await expect.poll(last, { timeout: 10_000 }).toBe("I8");
    // G10은 열린 넷(다섯 자리 J13·E8). 백이 한쪽을 막을 때까지 기다린다(마지막 수 표시는 내 수에도 붙는다).
    await play("G10");
    await expect.poll(last, { timeout: 10_000 }).toMatch(/^(J13|E8)$/);
    await play((await last()) === "J13" ? "E8" : "J13");
    await expect(page.getByRole("status")).toHaveText("다섯!");
    await expect(
      page.getByText(/흑에게 3·3 금지라 둘 수 없어요/),
    ).toBeVisible();
    await expect(
      page.getByText(/넷과 열린 셋을 한 번에 만들어요/),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("omok-study-threes.png") });
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(set.getByText(`1/${total}`)).toBeVisible();
  },
);

test(
  "오목 수 배우기: 백으로 흑이 막을 자리를 3·3 금지로 만들어 이긴다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 PC로 본다(내가 백인 문제 화면)
    const touch = info.project.name.startsWith("phone");
    const play = (name: string) => placeAt(page, ...xyOfName(name), touch);
    const last = () => page.locator("[data-last]").getAttribute("data-last");
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();

    // 금지로 이기기: 백 K11로 넷을 만들면 흑이 막을 K12가 흑에게 3·3이라 막지 못한다.
    const win = page.getByRole("region", { name: "금지로 이기기(백)" });
    await expect(win.getByText(/^0\/\d+$/)).toBeVisible();
    await win.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "백 차례예요. 흑이 막아야 할 자리를 금지 자리로 만들어 두 번 안에 이기세요.",
    );
    await play("K11");
    await expect.poll(last, { timeout: 10_000 }).toBe("J13");
    await play("K12");
    await expect(page.getByRole("status")).toHaveText("다섯!");
    await expect(
      page.getByText(
        /흑이 막아야 할 K12는 흑이 두면 열린 셋이 둘 생겨 3·3 금지라 막을 수 없어요/,
      ),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("omok-study-forbidden-win.png"),
    });
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(win.getByText(/^1\/\d+$/)).toBeVisible();
  },
);

test(
  "오목 수 배우기: 흑으로 백의 금지 노림에서 빠져나온다(지는 수는 틀리고, 노린 자리를 먼저 차지하면 풀며, 방법에 맞는데 지는 수는 백의 이기는 첫 수를 짚는다)",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 PC로 본다
    const touch = info.project.name.startsWith("phone");
    const play = (name: string) => placeAt(page, ...xyOfName(name), touch);
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();

    // 첫 문제: 백 차례라면 백은 J12에 사를 만들고, 그 다섯 자리 J13은 흑에게 3·3 금지라 막을 수 없다.
    const set = page.getByRole("region", { name: "금지에서 빠져나오기(흑)" });
    await expect(set.getByText(/^0\/\d+$/)).toBeVisible();
    await expect(
      set.getByText(/그 수 뒤에 백이 어디에 둘지까지 읽어 봐요/),
    ).toBeVisible();
    await set.screenshot({
      path: info.outputPath("omok-study-forbidden-escape-summary.png"),
    });
    await set.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "흑 차례예요. 백이 다섯 번 두는 동안 다섯을 만들지 못하게 하는 자리에 두세요.",
    );
    // 먼 곳(A15)에 두면 백이 이긴다
    await play("A15");
    await expect(page.getByRole("status")).toHaveText(
      "그 수를 두면 백이 다섯 번 안에 다섯을 만들어요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    // 힌트는 노린 자리 J12를 겨눈다. 흑이 먼저 차지한다
    await page.getByRole("button", { name: "힌트" }).click();
    await page.getByRole("button", { name: "여기 두기" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "백이 다섯 번 안에 다섯을 못 만들어요!",
    );
    await expect(
      page.getByText(
        /백이 바로 둘 수 있다면 J12에 두어 사를 만들어요. 그 사가 다섯이 되는 J13은 흑에게 3·3 금지라 막을 수 없어요/,
      ),
    ).toBeVisible();
    await expect(
      page.getByText(/J12: 백이 사를 만들 자리를 흑이 먼저 차지해요/),
    ).toBeVisible();
    await expect(
      page.getByText(/사와 열린 셋이 함께 생겨요\(4·3\)/),
    ).toBeVisible();
    await expect(page.getByText(/거짓 금지/)).toBeVisible();
    await page.screenshot({
      path: info.outputPath("omok-study-forbidden-escape.png"),
      fullPage: true,
    });
    // 2·3번은 힌트로 풀고 넘어간다
    for (let i = 0; i < 2; i++) {
      await page.getByRole("button", { name: "다음 문제" }).click();
      await page.getByRole("button", { name: "힌트" }).click();
      await page.getByRole("button", { name: "여기 두기" }).click();
      await expect(page.getByRole("status")).toHaveText(
        "백이 다섯 번 안에 다섯을 못 만들어요!",
      );
    }
    // 4번: F8은 F7의 꼴을 4·3으로 바꾸는 방법에 맞지만, 백이 F7에 두면 네 번 안에 이긴다
    await page.getByRole("button", { name: "다음 문제" }).click();
    await play("F8");
    await expect(page.getByRole("status")).toHaveText(
      "빠져나오는 방법에 맞는 수지만, 백이 F7에 두면 네 번 안에 다섯을 만들어요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    await page.getByRole("button", { name: "힌트" }).click();
    await page.getByRole("button", { name: "여기 두기" }).click();
    await expect(
      page.getByText(
        /F8도 빠져나오는 방법에 맞지만 져요\. 흑이 F8에 두면 F7의 꼴이 4·3으로 바뀌지만, 백이 F7에 두면 새 사가 생겨 흑은 E7을 막아야 해요/,
      ),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("omok-study-forbidden-escape-trap.png"),
      fullPage: true,
    });
    // 5~8번은 힌트로 풀고, 9번(금지 자리 M6이 장목)은 노린 자리 K6을 차지한다
    for (let i = 0; i < 4; i++) {
      await page.getByRole("button", { name: "다음 문제" }).click();
      await page.getByRole("button", { name: "힌트" }).click();
      await page.getByRole("button", { name: "여기 두기" }).click();
      await expect(page.getByRole("status")).toHaveText(
        "백이 다섯 번 안에 다섯을 못 만들어요!",
      );
    }
    await page.getByRole("button", { name: "다음 문제" }).click();
    await play("K6");
    await expect(page.getByRole("status")).toHaveText(
      "백이 다섯 번 안에 다섯을 못 만들어요!",
    );
    await expect(
      page.getByText(/그 사가 다섯이 되는 M6은 흑에게 장목 금지라/),
    ).toBeVisible();
    await expect(
      page.getByText(/흑이 어디에 두어도 M6은 흑의 다섯 자리가 되지 않아/),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("omok-study-forbidden-escape-overline.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(set.getByText(/^9\/\d+$/)).toBeVisible();
  },
);

test(
  "오목 수 배우기: 막힌 셋을 찾고 금지가 풀리는 수를 고른 뒤, 되살아난 셋으로 이기는 장면을 따라 둔다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    const touch = info.project.name.startsWith("phone");
    const play = (name: string) => placeAt(page, ...xyOfName(name), touch);
    const status = page.getByRole("status");
    const shot = async (name: string) => {
      const size = page.viewportSize();
      await page.screenshot({
        path: info.outputPath(`omok-revive-${name}.png`),
        fullPage: true,
      });
      if (!touch || !size) return;
      // 가장 좁은 휴대폰에서도 글이 낱말 중간에서 갈리거나 옆으로 넘치지 않는다
      await page.setViewportSize({ width: 320, height: 568 });
      await page.screenshot({
        path: info.outputPath(`omok-revive-${name}-320.png`),
        fullPage: true,
      });
      const words = await brokenWords(
        page.locator("main :is(h2, p, li):visible"),
      );
      expect(words.checked).toBeGreaterThan(0);
      expect(words.broken).toEqual([]);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        ),
      ).toBe(false);
      await page.setViewportSize(size);
    };
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    const set = page.getByRole("region", { name: REVIVE_SET.title });
    await expect(
      set.getByText(`0/${REVIVE_IDS.length}`, { exact: true }),
    ).toBeVisible();
    await shot("list");
    await set.getByRole("button", { name: "풀기 시작" }).click();

    for (const [i, puzzle] of REVIVE_PUZZLES.entries()) {
      if (i > 0) await page.getByRole("button", { name: "다음 문제" }).click();
      await expect(status).toHaveText(revivePrompt(puzzle));
      await shot(`${puzzle.id}-ask`);
      if (i === 0) {
        // 고리 밖(A1)은 안내만 하고, 고리 안의 다른 자리는 까닭을 말한다
        await play("A1");
        await expect(status).toHaveText(reviveChoices(puzzle));
        await play("N5");
        await expect(status).toContainText(
          "N5는 금지가 없어도 열린 넷이 되지 않는 자리예요.",
        );
        await shot("wrong");
        await page.getByRole("button", { name: "다시 하기" }).click();
      }
      if (i === 1) {
        // 정답을 본 뒤에는 고리 안의 다른 자리(D5)를 눌러도 고르지 않는다
        await page.getByRole("button", { name: "정답 보기" }).click();
        await play("D5");
        await expect(status).toHaveText(revivePrompt(puzzle));
      }
      if (i === 2) {
        // 힌트는 정답 자리를 짚지 않고 글로 말한다
        await page.getByRole("button", { name: "힌트" }).click();
        await expect(
          page.locator("main [data-live-box]:not(.sr-only)"),
        ).toHaveText(reviveHint(puzzle));
        await expect(
          page.getByRole("button", { name: "여기 두기" }),
        ).toHaveCount(0);
        await shot("hint");
      }
      await placeAimed(page, puzzle.answer, touch);
      await expect(status).toContainText(reviveSolved(puzzle));
      await shot(`${puzzle.id}-solved`);
    }

    await page.getByRole("button", { name: "다음 문제" }).click();
    await expect(status).toHaveText("수순의 다음 수를 두세요.");
    const ban = page.locator("svg title", { hasText: "G5 3·3 금지" });
    await expect(ban).toHaveCount(1);
    await shot("line-start");
    await play("F9");
    // 백이 G8에 막으면 G5의 ×가 사라진다
    await expect(page.locator('[data-last="G8"]')).toHaveCount(1);
    await expect(ban).toHaveCount(0);
    await shot("line-freed");
    await play("G5");
    await expect(
      page.locator('[data-last="D8"], [data-last="I3"]'),
    ).toHaveCount(1);
    await page.getByRole("button", { name: "힌트" }).click();
    await page.getByRole("button", { name: "여기 두기" }).click();
    await expect(status).toHaveText("수순을 끝까지 두었어요!");
    await shot("line-done");
    await page.getByRole("button", { name: "목록으로" }).click();
    // 정답을 보고 푼 한 문제는 푼 것으로 세지 않는다
    await expect(
      set.getByText(`${REVIVE_IDS.length - 1}/${REVIVE_IDS.length}`, {
        exact: true,
      }),
    ).toBeVisible();
  },
);

test("오목 초고수: 옵션에서 고르면 상대 이름에 보이고 한 수를 받는다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/omok");
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: /초고수/ }).click();
  await page.screenshot({ path: info.outputPath("omok-options.png") });
  // 가로로 넘치지 않는다(단계 단추가 넷이다).
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
  await page.getByRole("button", { name: /흑\(먼저\)/ }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 오목/ }).click();
  await expect(page.getByText("컴퓨터(초고수)")).toBeVisible();
  await placeOne(page, touch);
  await expect(stones(page)).toHaveCount(2, { timeout: 15_000 });
  await expect(page.getByRole("status")).toContainText("내 차례");
});

/** 규칙 단원 넷과 실전을 끝낸 배우기 기록(다음에 할 단원이 첫 세 수가 된다) */
async function afterRuleLessons(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "omok-tutorial",
      JSON.stringify({
        state: { completed: ["goal", "block", "attack", "forbidden", "real"] },
        version: 0,
      }),
    );
  });
}

test(
  "오목 배우기: 금지 수 단원에서 × 자리와 고리 친 자리를 보고 경우 여섯의 퀴즈를 맞힌다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 PC로 본다(가로 배치는 공통 배우기 화면이 tutorial.spec에서 본다)
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    /** 판에 ×로 보인 금지 자리(×마다 「H8 3·3 금지」 같은 제목이 붙는다) */
    const crosses = () => board(page).locator("title");
    const answer = async (option: string) => {
      await page.getByRole("button", { name: option, exact: true }).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
      await next();
    };
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /금지 수/ }).click();

    await expect(page.getByText("흑만 둘 수 없는 자리가 있어요")).toBeVisible();
    await next();
    await expect(page.getByText("3·3: 열린 셋 둘")).toBeVisible();
    await expect(crosses()).toHaveText(["H8 3·3 금지"]);
    await page.screenshot({ path: info.outputPath("omok-forbidden-33.png") });
    await next();
    await answer("둘 수 없다(3·3 금지)");

    await expect(page.getByText("4·4: 두 줄에 사 하나씩")).toBeVisible();
    await expect(crosses()).toHaveText(["H8 4·4 금지"]);
    await next();
    await answer("둘 수 없다(4·4 금지)");

    await expect(page.getByText("4·4: 한 줄 안에 사 둘")).toBeVisible();
    await expect(crosses()).toHaveText(["I8 4·4 금지"]);
    await next();
    await answer("둘 수 없다(4·4 금지)");

    await expect(page.getByText("장목: 여섯 이상")).toBeVisible();
    await expect(crosses()).toHaveText(["H8 장목 금지"]);
    await next();
    await answer("둘 수 없다(장목 금지)");

    // 다섯이 되는 I8에는 ×가 없다
    await expect(page.getByText("다섯이 되면 둘 수 있어요")).toBeVisible();
    await expect(stones(page)).toHaveCount(20);
    await expect(crosses()).toHaveCount(0);
    await next();
    await answer("둘 수 있다");

    // 거짓 금지: H8에는 ×가 없고, 가로 셋의 열린 넷 자리 J8만 장목 ×
    await expect(
      page.getByText("3·3처럼 보여도 둘 수 있는 자리"),
    ).toBeVisible();
    await expect(crosses()).toHaveText(["J8 장목 금지"]);
    await page.screenshot({
      path: info.outputPath("omok-forbidden-false.png"),
    });
    await next();
    // 퀴즈 판에는 ×가 없다(답을 미리 보이지 않는다)
    await expect(stones(page)).toHaveCount(14);
    await expect(crosses()).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("omok-forbidden-quiz.png") });
    await answer("둘 수 있다");

    await expect(page.getByText("세 규칙")).toBeVisible();
    await next();
    await expect(page.getByText("단원 완료!")).toBeVisible();
  },
);

test(
  "오목 배우기: 첫 세 수(주형)·흑과 백 단원을 끝까지 따라 하고, 중반 원칙의 4·3을 둔다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 PC로 본다(가로 배치는 공통 배우기 화면이 tutorial.spec에서 본다)
    const touch = info.project.name.startsWith("phone");
    const play = (name: string) => placeAt(page, ...xyOfName(name), touch);
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    await afterRuleLessons(page);
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await expect(page.getByText(`5/${OMOK_LESSONS.length}`)).toBeVisible();

    // 첫 세 수: 설명 여섯 → 퀴즈(화월 자리) → 포월 미션
    await page.getByRole("button", { name: /첫 세 수/ }).click();
    await expect(page.getByText("백은 흑 돌 옆에 붙여요")).toBeVisible();
    await next();
    await next();
    await expect(page.getByText("흑이 좋은 모양: 화월")).toBeVisible();
    await expect(stones(page)).toHaveCount(3);
    await page.screenshot({ path: info.outputPath("omok-opening-lesson.png") });
    for (let i = 0; i < 3; i++) await next();
    await expect(page.getByText("처음엔 이렇게 두세요")).toBeVisible();
    await next();
    await page.getByRole("button", { name: "I9", exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(stones(page)).toHaveCount(2);
    await play("I7");
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await next();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`6/${OMOK_LESSONS.length}`)).toBeVisible();

    // 흑과 백: 내가 백으로 흑을 3·3 금지 자리로 몬다.
    await page.getByRole("button", { name: /흑과 백/ }).click();
    for (let i = 0; i < 3; i++) await next();
    await page.getByRole("button", { name: "3·3으로 이기기" }).click();
    await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(stones(page)).toHaveCount(9);
    await play("K8");
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await next();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`7/${OMOK_LESSONS.length}`)).toBeVisible();

    // 중반 원칙: 4·3 설명과 미션
    await page.getByRole("button", { name: /중반 원칙/ }).click();
    await expect(page.getByText("4·3을 노려요")).toBeVisible();
    await page.screenshot({ path: info.outputPath("omok-middle-lesson.png") });
    await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(stones(page)).toHaveCount(10);
    await play("J8");
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await page.screenshot({ path: info.outputPath("omok-middle-mission.png") });
  },
);

test(
  "오목 수 배우기: 좋은 수 고르기에서 화월 자리를 고르고, 막으며 키우는 자리를 찾는다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 휴대폰 세로와 PC로 본다(공통 문제 화면의 배치는 장기 외통 문제가 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    const play = (name: string) => placeAt(page, ...xyOfName(name), touch);
    await page.goto("/omok");
    await page.getByRole("button", { name: /오목 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    const good = page.getByRole("region", { name: "좋은 수 고르기" });
    const total = puzzleCount("좋은 수 고르기");
    await expect(good.getByText(`0/${total}`)).toBeVisible();
    await good.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "흑 셋째 수예요. 흑이 이긴다고 알려진 모양(화월·포월)을 만드세요.",
    );

    // 백 H9(직접)에 J6(유성)은 틀리고, G9(화월)는 맞다.
    await play("J6");
    await expect(page.getByRole("status")).toHaveText(
      "그 자리는 흑이 이긴다고 알려진 모양(화월·포월)이 아니에요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    await play("G9");
    await expect(page.getByRole("status")).toHaveText("좋은 수예요!");
    await expect(page.getByText(/화월이에요\. 백이 가로·세로로/)).toBeVisible();
    // 판 가장자리 좌표(가로 A~O, 세로 1~15)
    await expect(board(page).locator("text", { hasText: /^O$/ })).toHaveCount(
      1,
    );
    await expect(board(page).locator("text", { hasText: /^15$/ })).toHaveCount(
      1,
    );
    await page.screenshot({ path: info.outputPath("omok-good-opening.png") });
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(good.getByText(`1/${total}`)).toBeVisible();

    // 다섯째 문제(막으며 키우기): F6으로 백 셋을 막으면서 흑 셋을 만든다.
    await good.getByRole("button", { name: "좋은 수 고르기 5번" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "백의 열린 셋을 막으면서 흑 열린 셋도 만드세요.",
    );
    await play("F6");
    await expect(page.getByRole("status")).toHaveText("좋은 수예요!");
    await expect(
      page.getByText(/막기만 하고 흑 셋은 생기지 않아요/),
    ).toBeVisible();
    // 해설이 짚는 자리: 정답 F6은 진한 고리, 다른 막는 자리 I3·K1은 점선 고리
    await expect(page.locator('[data-mark="main"]')).toHaveAttribute(
      "data-mark-at",
      "F6",
    );
    await expect(
      page.locator('[data-mark="other"][data-mark-at="I3"]'),
    ).toHaveCount(1);
    await expect(
      page.locator('[data-mark="other"][data-mark-at="K1"]'),
    ).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("omok-good-build.png") });
  },
);

test(
  "오목: 혼자 하기 설정의 「그만하기」로 끝내면 승패 없이 끝 화면이 뜨고 그만둔 게임으로 남는다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    await page.goto("/omok");
    await ready(page);
    await page.getByRole("button", { name: /나홀로 오목/ }).click();
    await expect(board(page)).toBeVisible();
    await quitFromSettings(page);
    await expectQuitEnd(page, "omok");
    await page.screenshot({ path: info.outputPath("omok-quit.png") });
    // 끝난 게임은 이어하기에 남지 않는다.
    await page.getByRole("button", { name: "처음으로" }).click();
    await expect(
      page.getByRole("button", { name: /나홀로 오목/ }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
  },
);

test("오목 옵션: 「금지 자리 ×」는 켜고 끄는 스위치", async ({
  page,
}, info) => {
  await page.goto("/omok");
  await page.getByRole("button", { name: "옵션" }).click();
  await expectSwitchFlips(page, "내 차례에 금지 자리를 ×로 보이기");
  await page.screenshot({
    path: `test-results/screens/toggle-switch-omok-${info.project.name}.png`,
    fullPage: true,
  });
});
