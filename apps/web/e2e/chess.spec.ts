import { ENDGAME_SETS } from "../src/chess/endgame";
import { CHESS_OPENING_SETS } from "../src/chess/openings";
import { CHESS_PUZZLE_SETS } from "../src/chess/puzzles";
import { READING_SETS } from "../src/chess/reading";
import { CHESS_LESSONS } from "../src/chess/tutorial";
import { useTestSpeed } from "./fast";
import { slowCpu, stopFrames, watchFrames } from "./frames";
import { setSize } from "./set-size";
import { endHeld, expect, leaveOnline, type Page, ready, test } from "./test";
import {
  closeBracketSplits,
  everyPixel,
  openBracketSplits,
  overflowingGlue,
} from "./word-wrap";

/** 이름이 `title`인 문제 묶음의 문제 수 */
const puzzleCount = (title: string) =>
  setSize(CHESS_PUZZLE_SETS, title, (s) => s.puzzles);
/** 이름이 `title`인 오프닝 묶음의 수순 수 */
const openingCount = (title: string) =>
  setSize(CHESS_OPENING_SETS, title, (s) => s.lines);
/** 이름이 `title`인 끝내기 연습 묶음의 연습 수 */
const drillCount = (title: string) =>
  setSize(ENDGAME_SETS, title, (s) => s.drills);

const board = (page: Page) => page.getByRole("img", { name: /체스판/ });
const pieces = (page: Page) => page.locator("[data-piece]");

/** 수 배우기 목록에서 단원 탭(「오프닝」·「중반」·「종반」)을 고른다 */
async function studyUnit(page: Page, name: "오프닝" | "중반" | "종반") {
  const tab = page.getByRole("tab", { name });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

/**
 * 글 가운데 하나와 똑같은지 보는 정규식. 내 수 뒤 상태 줄은 「받는 중」을 600ms 보였다가 다음 수 안내로 바뀐다.
 * `page.clock.install()`은 시계를 멈추지 않아, 느린 기기에서는 시험이 「받는 중」을 보기 전에 다음 안내로 넘어가 있다.
 * 그래서 「받는 중」만 기다리지 않고 다음 안내까지 함께 받는다
 */
const oneOf = (...texts: string[]) =>
  new RegExp(
    `^(?:${texts.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})$`,
  );

/** 칸 이름("e2")을 눌러 고른다. 흑이면 판이 돌아가 있다(data-flipped) */
async function tapSquare(page: Page, name: string, touch: boolean) {
  const svg = board(page);
  const box = await svg.boundingBox();
  if (!box) throw new Error("판이 안 보인다");
  const flipped = (await svg.getAttribute("data-flipped")) !== null;
  const unit = box.width / 8;
  let x = name.charCodeAt(0) - 97;
  let y = 8 - Number(name[1]);
  if (flipped) {
    x = 7 - x;
    y = 7 - y;
  }
  const px = box.x + (x + 0.5) * unit;
  const py = box.y + (y + 0.5) * unit;
  if (touch) await page.touchscreen.tap(px, py);
  else await page.mouse.click(px, py);
}

/** 내 기물(폰부터)을 골라 처음 보이는 갈 곳으로 옮긴다 */
async function playOne(page: Page, touch: boolean, side: "w" | "b" = "w") {
  const order =
    side === "w"
      ? ["e2", "d2", "g1", "b1", "c2", "f2", "a2", "h2", "e3", "d3"]
      : ["e7", "d7", "g8", "b8", "c7", "f7", "a7", "h7", "e6", "d6"];
  for (const from of order) {
    if (
      (await page
        .locator(`[data-square="${from}"][data-piece^="${side}"]`)
        .count()) === 0
    )
      continue;
    await tapSquare(page, from, touch);
    const target = page.locator("[data-target]").first();
    // 갈 곳이 없는 기물이면 점이 생기지 않는다. 다음 기물로.
    const shown = await target
      .waitFor({ timeout: 1500 })
      .then(() => true)
      .catch(() => false);
    if (!shown) continue;
    const to = (await target.getAttribute("data-target")) as string;
    await tapSquare(page, to, touch);
    await expect(
      page.locator(`[data-square="${to}"][data-piece^="${side}"]`),
    ).toHaveCount(1);
    return { from, to };
  }
  throw new Error("둘 수가 없다");
}

/** 첫 화면에서 옵션을 연다. 미리 그린 HTML이 살아나기 전에 누르면 아무 일도 없어서, 열릴 때까지 다시 누른다 */
async function openOptions(page: Page) {
  await expect(async () => {
    await ready(page);
    await page.getByRole("button", { name: "옵션" }).click();
    await expect(page.getByRole("button", { name: "처음으로" })).toBeVisible({
      timeout: 1000,
    });
  }).toPass({ intervals: [50] });
}

/** 첫 화면 → 옵션에서 컴퓨터(고르면)와 백을 고르고 → 나홀로 체스 */
async function startSolo(page: Page, level?: string) {
  await openOptions(page);
  if (level)
    await page.getByRole("button", { name: level, exact: true }).click();
  await page.getByRole("button", { name: "백(먼저)" }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 체스/ }).click();
}

test.beforeEach(async ({ page, context }) => {
  await useTestSpeed(context);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
  });
});

test("체스: 게임 목록에서 들어가 두다가 이어하고, 무르고 기권한다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto("/");
  await page.getByRole("link", { name: /체스/ }).first().click();
  await expect(page).toHaveURL(/\/chess$/);
  await expect(page.getByRole("heading", { name: "체스" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("chess-home.png") });
  await startSolo(page, "입문");

  await expect(pieces(page)).toHaveCount(32);
  await expect(page.getByRole("status")).toContainText("내 차례");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({ path: info.outputPath("chess-start.png") });

  // 힌트: 고수가 고른 수의 출발·도착에 고리, 그 기물이 골라져 갈 곳 점이 보인다.
  await page.getByRole("button", { name: "힌트" }).click();
  await expect(page.locator("[data-hint]")).toHaveCount(2);
  await expect(page.locator("[data-target]").first()).toBeVisible();
  await page.screenshot({ path: info.outputPath("chess-hint.png") });

  // 한 수 두면 컴퓨터가 답하고 다시 내 차례. 기보 줄에 두 수가 보인다(힌트는 사라진다).
  await playOne(page, touch);
  await expect(page.locator("[data-hint]")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("내 차례", {
    timeout: 15_000,
  });
  await expect(page.locator("[data-move-list]")).toContainText("1. ");

  // 새로고침해도 이어서 둔다.
  await page.reload();
  await page.getByRole("button", { name: /하던 게임 이어하기/ }).click();
  await expect(page.getByRole("status")).toContainText("내 차례");
  await playOne(page, touch);
  await expect(page.getByRole("status")).toContainText("내 차례", {
    timeout: 15_000,
  });
  await page.screenshot({ path: info.outputPath("chess-play.png") });
  await page.getByRole("button", { name: "무르기" }).click();
  await expect(page.getByRole("status")).toContainText("내 차례");

  // 기권은 한 번 더 묻는다. 「계속하기」면 판이 그대로다.
  await page.getByRole("button", { name: "기권" }).click();
  await page.getByRole("button", { name: "계속하기" }).click();
  await expect(page.getByRole("status")).toContainText("내 차례");
  await page.getByRole("button", { name: "기권" }).click();
  await endHeld(page, () =>
    page.getByRole("button", { name: "기권하기" }).click(),
  );
  await expect(page.locator('[data-result-banner="lose"]')).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("기권했어요.");
  await page.screenshot({ path: info.outputPath("chess-end.png") });
  expect(errors).toEqual([]);
});

test("체스: 낮은 휴대폰에서 기권을 물으면 묻는 줄이 화면 안에 보인다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  // 이 크기에서는 묻는 줄이 판 단추 아래, 첫 화면 밖에 놓인다(판 게임 모두 같은 `ResignButton`)
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/chess");
  await startSolo(page);
  await page.getByRole("button", { name: "기권" }).click();
  for (const name of ["기권하기", "계속하기"])
    await expect(page.getByRole("button", { name })).toBeInViewport({
      ratio: 1,
    });
});

test(
  "체스 배우기: 첫 단원 미션을 틀렸다가 다시 해 룩으로 폰을 잡는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await expect(page.getByText(`0/${CHESS_LESSONS.length}`)).toBeVisible();
    // 첫 단원: 설명 둘 → 퀴즈 → 미션(룩으로 폰 잡기)
    await page.getByRole("button", { name: /체스는 어떤 게임/ }).click();
    await expect(board(page)).toBeVisible();
    for (let i = 0; i < 2; i++)
      await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByRole("button", { name: "상대 킹을 체크메이트한다" })
      .click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    // 먼저 틀린 수(룩을 한 칸)로 실패하고, 다시 해서 성공한다.
    await tapSquare(page, "d1", touch);
    await expect(page.locator('[data-target="d6"]')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("chess-mission.png") });
    await tapSquare(page, "d2", touch);
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    await tapSquare(page, "d1", touch);
    await tapSquare(page, "d6", touch);
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
  },
);

test("체스 옵션: 컴퓨터 실력에서 초고수를 고르면 설명이 바뀌고 첫 화면 요약에 보인다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await openOptions(page);
  const master = page.getByRole("button", { name: "초고수", exact: true });
  await master.click();
  await expect(master).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText(/처음 몇 수는 널리 알려진 수로 두고/),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("chess-options-master.png") });
  await page.getByRole("button", { name: "처음으로" }).click();
  await expect(page.getByRole("button", { name: /나홀로 체스/ })).toContainText(
    "초고수",
  );
});

test("체스 옵션: 기물 모양을 기호로 바꾸면 판의 기물이 기호 글자가 되고, 다시 입체로 돌아온다", async ({
  page,
}) => {
  await page.goto("/chess");
  await openOptions(page);
  // 기본은 입체 그림이다.
  await expect(page.getByRole("button", { name: "입체" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "기호", exact: true }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 체스/ }).click();
  await expect(board(page)).toHaveAttribute("data-piece-art", "glyph");
  const king = page.locator('[data-square="e1"][data-piece="wK"]');
  await expect(king).toHaveAttribute("aria-label", "백 킹 e1");
  await expect(king).toHaveText("♚︎");

  // 다시 들어와도 고른 모양이 남는다. 입체로 돌리면 미리 보기와 문제 풀기 판이 그림(<use>)이 된다.
  await page.goto("/chess");
  await openOptions(page);
  const preview = page.locator("section", { hasText: "기물 모양" });
  await expect(
    page.getByRole("button", { name: "기호", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(preview.locator('[data-piece-art="glyph"]')).toHaveCount(6);
  await page.getByRole("button", { name: "입체" }).click();
  await expect(preview.locator('[data-piece-art="3d"]')).toHaveCount(6);
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "중반");
  await page
    .getByRole("region", { name: "한 수 메이트" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  await expect(board(page)).toHaveAttribute("data-piece-art", "3d");
  const rook = page.locator('[data-square="b5"][data-piece="wR"]');
  await expect(rook.locator("use")).toHaveCount(1);
  await expect(rook).toHaveAttribute("aria-label", "백 룩 b5");
});

test(
  "체스 배우기: 폰이 끝줄에 닿으면 고르기 창에서 퀸을 고른다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    // 셋째 단원을 바로 연다(단원은 잠그지 않는다).
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /폰과 승급/ }).click();
    for (let i = 0; i < 3; i++)
      await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "앞쪽 대각선 한 칸으로" }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await tapSquare(page, "e7", touch);
    await tapSquare(page, "e8", touch);
    await expect(page.getByText("폰을 무엇으로 바꿀까요?")).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-promotion.png") });
    await page.getByRole("button", { name: "퀸", exact: true }).click();
    await expect(
      page.locator('[data-square="e8"][data-piece="wQ"]'),
    ).toHaveCount(1);
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
  },
);

test(
  "체스: 방장이 방을 만들고 친구가 링크로 들어와 두고, 판 끝 검증을 통과한다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest])
      p.on("pageerror", (e) => errors.push(e.message));

    await host.goto("/chess?net=local");
    await host.getByRole("button", { name: /다함께 체스/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    expect(link).toContain("/chess");

    await guest.goto(link);
    await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(board(guest)).toBeVisible();

    const white = (await host.getByText("나는 백").count()) > 0 ? host : guest;
    const black = white === host ? guest : host;
    await expect(white.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    await playOne(white, false, "w");
    await expect(black.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    // 흑은 돌아간 판에서 한 수 두고, 백이 기권한다.
    await playOne(black, false, "b");
    await expect(white.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    await white.getByRole("button", { name: "기권" }).click();
    await white.getByRole("button", { name: "기권하기" }).click();
    await expect(black.getByRole("status")).toHaveText("상대가 기권했어요.");
    await black.screenshot({ path: info.outputPath("chess-online.png") });

    // 방장이 나가면 기록이 공개되고, 참가자가 처음부터 다시 둬 보며 확인한다.
    await leaveOnline(host, "← 체스");
    await expect(guest.getByText(/검증.*문제없음/)).toBeVisible({
      timeout: 10_000,
    });
    expect(errors).toEqual([]);
  },
);

test(
  "체스: 온라인에서 둔 뒤 무승부를 제안하고 상대가 받으면 합의해 비긴다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest])
      p.on("pageerror", (e) => errors.push(e.message));

    await host.goto("/chess?net=local");
    await host.getByRole("button", { name: /다함께 체스/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    await guest.goto(link);
    await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(board(guest)).toBeVisible();

    const white = (await host.getByText("나는 백").count()) > 0 ? host : guest;
    const black = white === host ? guest : host;
    await expect(white.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    // 아직 아무도 두지 않았으면 제안 단추가 없다.
    await expect(
      white.getByRole("button", { name: "무승부 제안" }),
    ).toHaveCount(0);
    await playOne(white, false, "w");
    // 백은 흑이 생각하는 동안(내 차례가 아닐 때) 제안한다.
    await white.getByRole("button", { name: "무승부 제안" }).click();
    await expect(white.getByRole("status")).toContainText("답을 기다려요");
    await expect(black.getByText(/무승부를 제안했어요/)).toBeVisible({
      timeout: 15_000,
    });
    await black.getByRole("button", { name: "받기" }).click();
    await expect(black.getByRole("status")).toHaveText("합의해 비겼어요.");
    await expect(white.getByRole("status")).toHaveText("합의해 비겼어요.");
    await white.screenshot({ path: info.outputPath("chess-draw.png") });

    // 비긴 판은 승수에 들지 않아 아직 다음 판이 남았다(먼저 1승).
    await leaveOnline(host, "← 체스");
    await expect(
      guest.getByText(
        "[검증] 나 — 게임이 도중에 끝났어요. 여기까지의 기록에는 문제가 없어요.",
      ),
    ).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  },
);

test(
  "체스: 끝낸 판은 내 기록에 쌓이고 복기에서 한 수씩 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 기록은 화면 크기와 상관없다
    await page.goto("/chess");
    await startSolo(page);
    await playOne(page, false);
    await expect(page.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    await page.getByRole("button", { name: "기권" }).click();
    await page.getByRole("button", { name: "기권하기" }).click();
    await expect(page.getByRole("status")).toHaveText("기권했어요.");
    // 복기 기록이 실제로 쓰인 뒤에 떠난다.
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const names = await indexedDB.databases();
          return names.some((d) => d.name === "mighty-review");
        }),
      )
      .toBe(true);
    await page.waitForFunction(
      () =>
        new Promise<boolean>((resolve) => {
          const open = indexedDB.open("mighty-review", 1);
          open.onsuccess = () => {
            const all = open.result
              .transaction("games")
              .objectStore("games")
              .getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve(
                (all.result as { game: string; over: boolean }[]).some(
                  (g) => g.game === "chess" && g.over,
                ),
              );
            };
          };
        }),
    );

    await page.goto("/profile?game=chess");
    await expect(page.getByRole("tab", { name: "♞ 체스" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("0승 0무 1패")).toBeVisible();

    await page.goto("/review");
    await page.getByRole("button", { name: /♞ 체스 · 혼자/ }).click();
    await page.getByRole("button", { name: "처음" }).click();
    await expect(pieces(page)).toHaveCount(32);
    await expect(page.locator("[data-move-list]")).toHaveText(
      "기보: 아직 둔 수가 없어요.",
    );
    await expect(page.getByText(/다음 수: /)).toBeVisible({ timeout: 10_000 });
    // 해설은 화면이 멈추지 않게 워커에서 셈한다(화면 스레드에서 이어서 셈한 답이면 워커가 없다)
    expect(page.workers()).toHaveLength(1);
    await page.getByRole("button", { name: "한 수 앞으로" }).click();
    await expect(page.locator("[data-move-list]")).toContainText("1. ");
    await expect(page.getByText(/다음 수: /)).toBeVisible({ timeout: 10_000 });
    await page.screenshot({ path: info.outputPath("chess-review.png") });
  },
);

test(
  "체스 수 배우기: 메이트 문제를 틀렸다 다시 풀고, 진행이 목록에 남는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 문제 풀이 진행은 크기와 상관없다(공통 문제 화면의 배치는 장기 외통 문제가 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");
    const mate1 = page.getByRole("region", { name: "한 수 메이트" });
    const mate1Count = puzzleCount("한 수 메이트");
    await expect(mate1.getByText(`0/${mate1Count}`)).toBeVisible();
    await mate1.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "한 수로 체크메이트하세요.",
    );

    // 킹을 한 칸 옮기는 수는 메이트가 아니다.
    await tapSquare(page, "a2", touch);
    const to = await page
      .locator("[data-target]")
      .first()
      .getAttribute("data-target");
    await tapSquare(page, to as string, touch);
    await expect(page.getByRole("status")).toHaveText("메이트가 아니에요.");
    await page.getByRole("button", { name: "다시 하기" }).click();

    // 정답: 룩 b5 → b8
    await tapSquare(page, "b5", touch);
    await tapSquare(page, "b8", touch);
    await expect(page.getByRole("status")).toHaveText("체크메이트!");
    await expect(page.getByText("룩을 b8로(Rb8#): 체크!")).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-puzzle.png") });
    await page.getByRole("button", { name: "다음 문제" }).click();
    await expect(page.getByText(`한 수 메이트 2/${mate1Count}`)).toBeVisible();
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(mate1.getByText(`1/${mate1Count}`)).toBeVisible();
    await expect(
      mate1.getByRole("button", { name: "한 수 메이트 1번 (풂)" }),
    ).toBeVisible();
  },
);

test(
  "체스 수 배우기: 포크 문제를 틀렸다 다시 풀고, 진행이 목록에 남는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 문제 풀이 진행은 크기와 상관없다(공통 문제 화면의 배치는 장기 외통 문제가 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");
    const fork = page.getByRole("region", { name: "포크" });
    const forkCount = puzzleCount("포크");
    await expect(fork.getByText(`0/${forkCount}`)).toBeVisible();
    await fork.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "한 기물로 두 곳을 함께 노려 기물을 얻으세요(포크).",
    );

    // 킹을 옮기는 수로는 기물을 얻지 못한다.
    await tapSquare(page, "b3", touch);
    const to = await page
      .locator("[data-target]")
      .first()
      .getAttribute("data-target");
    await tapSquare(page, to as string, touch);
    await expect(page.getByRole("status")).toHaveText(
      "이 문제에서 찾는 수가 아니에요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();

    // 정답: 퀸 d5 → h1. 킹과 비숍을 함께 노린다.
    await tapSquare(page, "d5", touch);
    await tapSquare(page, "h1", touch);
    await expect(page.getByRole("status")).toHaveText("포크!");
    await expect(page.getByText(/함께 노려요\(포크\)/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-fork.png") });
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(fork.getByText(`1/${forkCount}`)).toBeVisible();
  },
);

test(
  "체스 수 배우기: 전술 해설이 수순 뒤 흑이 되찾는 수와 다른 받기마다 잃는 기물을 말한다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 해설 글은 단위 시험(tactic-line-text.test.ts)이 보고, 여기서는 문제 화면에 그 글이 보이는지와 배치를 본다
    const touch = info.project.name.startsWith("phone");
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");

    // 사이에 끼우기 1번: Bf3+ 뒤 Qxf3 Rxf3, 그 뒤 흑 Bxb6+
    await page
      .getByRole("region", { name: "사이에 끼우기" })
      .getByRole("button", { name: "사이에 끼우기 1번" })
      .click();
    await tapSquare(page, "d1", touch);
    await tapSquare(page, "f3", touch);
    const regain = page.getByText(/그 뒤 흑 비숍\(e3\)이 백 비숍\(b6\)을/);
    await expect(regain).toBeVisible();
    await expect(page.getByText(/^다른 받기에서는 /)).toBeVisible();
    await regain.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("chess-interference-regain.png"),
    });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 길 비우기 2번: Qc4+ Ke3 Re4+ 포크, 흑 룩이 포크한 룩을 잡으면 백이 체크로 퀸과 룩을 얻는다(수마다 누가 두는지 밝힘)
    await page
      .getByRole("region", { name: "길 비우기" })
      .getByRole("button", { name: "길 비우기 2번" })
      .click();
    await tapSquare(page, "g4", touch);
    await tapSquare(page, "c4", touch);
    const recapture = page.getByText(/백은 비숍\(h2\)을 g1로 옮겨 체크해요/);
    await expect(recapture).toBeVisible();
    await expect(
      page.getByText("흑이 체크를 풀면", { exact: false }),
    ).toBeVisible();
    await recapture.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("chess-clearance-recapture.png"),
    });
  },
);

test(
  "체스 수 배우기: 전술 해설은 닫는 괄호 뒤 조사에서 줄이 바뀌지 않고 묶음이 넘치지 않으며, 판에 나이트가 둘이면 어느 나이트인지 밝힌다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 해설 목록은 공용 문제 화면(PuzzleScreen)이 그린다. 글 폭을 바꿔 가며 재므로 화면 크기 하나로 본다
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");

    // 사이에 끼우기 3번: c1·g1 나이트가 모두 e2를 노린다(g1은 묶임). 정답은 c1 나이트
    await page
      .getByRole("region", { name: "사이에 끼우기" })
      .getByRole("button", { name: "사이에 끼우기 3번" })
      .click();
    await tapSquare(page, "c1", false);
    await tapSquare(page, "e2", false);
    await expect(page.getByText(/^나이트\(c1\)를 e2로\(Ne2\+\)/)).toBeVisible();
    const explain = page.locator("ul", { hasText: "나이트(c1)를 e2로" });
    const seen = await closeBracketSplits(explain, everyPixel(160, 420));
    expect(
      seen.checked,
      "닫는 괄호 뒤 자리를 하나도 재지 않았다",
    ).toBeGreaterThan(0);
    // 「나이트(c1) / 를」처럼 괄호와 뒤 조사가 갈리지 않는다
    expect(seen.split).toEqual([]);
    // 같은 폭 범위에서 줄바꿈 없는 묶음이 해설 상자 밖으로 넘치지 않는다
    const glue = await overflowingGlue(explain, everyPixel(160, 420));
    expect(glue.checked, "묶음을 하나도 재지 않았다").toBeGreaterThan(0);
    expect(glue.over).toEqual([]);
    await explain.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("chess-explain-wrap-full.png"),
    });
    // 대조: 묶음을 풀면 같은 폭에서 갈린다(이 재는 법이 실제로 갈림을 잡는다)
    const style = await page.addStyleTag({
      content: "[data-keep-josa]{white-space:normal !important}",
    });
    const loose = await closeBracketSplits(explain, everyPixel(160, 420));
    expect(loose.split.length).toBeGreaterThan(0);
    await style.evaluate((el) => (el as HTMLElement).remove());
    await explain.evaluate((el) => {
      (el as HTMLElement).style.maxWidth = "220px";
    });
    await explain.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: info.outputPath("chess-explain-wrap.png"),
    });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 중간 수 5번: 「·」로 이은 긴 낱말 「퀸(d4)·나이트(g2)는」도 「나이트 / (g2)는」으로 갈리지 않는다
    await page
      .getByRole("region", { name: "중간 수" })
      .getByRole("button", { name: "중간 수 5번" })
      .click();
    await tapSquare(page, "e3", false);
    await tapSquare(page, "e8", false);
    const named = page.locator("ul", { hasText: "퀸(d4)·나이트(g2)는" });
    const open = await openBracketSplits(named, everyPixel(160, 420));
    expect(open.checked, "여는 괄호를 하나도 재지 않았다").toBeGreaterThan(0);
    expect(open.split).toEqual([]);
  },
);

test(
  "체스 개인 시간: 내 시계가 가고, 다 쓰면 시간패다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 시계는 화면 크기와 상관없다
    await page.clock.install();
    await page.goto("/chess");
    await openOptions(page);
    await page.getByRole("button", { name: "빠른 3분" }).click();
    await page.getByRole("button", { name: "백(먼저)" }).click();
    await page.getByRole("button", { name: "처음으로" }).click();
    await page.getByRole("button", { name: /나홀로 체스/ }).click();
    await expect(page.locator('[data-seat="me"] [data-clock]')).toHaveText(
      "3:00",
    );
    await page.clock.runFor(270_001);
    await expect(page.getByRole("status")).toHaveText("시간이 다 돼 졌어요.");
    await page.screenshot({ path: info.outputPath("chess-time.png") });
  },
);

test("체스 수 배우기: 오프닝·중반·종반 단원을 탭으로 고르고, 문제를 풀고 돌아와도 고른 단원이 남는다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await expect(page.getByRole("tab")).toHaveText(["오프닝", "중반", "종반"]);

  // 처음은 오프닝 단원: 등급 넷이 입문부터 차례로 있고 중반·종반 묶음은 보이지 않는다.
  const panel = page.getByRole("tabpanel");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText([
    "입문 오프닝",
    "초급 오프닝",
    "중급 오프닝",
    "고급 오프닝",
  ]);
  await expect(panel).toContainText("등급 차례로");
  await page.screenshot({
    path: info.outputPath("chess-study-opening.png"),
    fullPage: true,
  });

  // ←·→ 키로도 단원을 옮긴다.
  await page.getByRole("tab", { name: "오프닝" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "중반" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(panel.getByRole("heading", { level: 2 }).first()).toHaveText(
    "한 수 메이트",
  );
  await expect(panel.getByRole("heading", { level: 2 }).last()).toHaveText(
    "세 수 메이트",
  );
  await page.screenshot({
    path: info.outputPath("chess-study-middlegame.png"),
    fullPage: true,
  });

  await studyUnit(page, "종반");
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText([
    "퀸으로 메이트",
    "룩으로 메이트",
    "룩 둘로 사다리 메이트",
    "폰을 퀸으로 만들기",
    "킹과 폰",
    "바깥 패스 폰",
    "루세나 자리에서 이기기",
    "필리도르 자리에서 비기기",
    "퀸 대 폰",
    "퀸 대 폰: 이기나 비기나",
    "룩 대 폰",
    "룩 대 폰: 자르기와 경주 세기",
    "스테일메이트로 비기는 수비",
    "비숍과 나이트로 메이트",
  ]);
  await page.screenshot({
    path: info.outputPath("chess-study-endgame.png"),
    fullPage: true,
  });

  // 종반 문제를 열었다 목록으로 돌아오면 종반 단원 그대로다.
  await panel
    .getByRole("region", { name: "킹과 폰" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  await page.getByRole("button", { name: "← 목록" }).click();
  await expect(page.getByRole("tab", { name: "종반" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("체스 판 읽기: 처음 연 묶음은 설명부터 보이고, 퀴즈는 고를 칸만 판정하며 맞히면 판에서 만든 해설을 보인다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "중반");
  const panel = page.getByRole("tabpanel");
  // 판 읽기 넷은 전술 문제(전술 더하기 둘째 묶음까지) 뒤, 세 수 메이트 앞이다
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText([
    "한 수 메이트",
    "두 수 메이트",
    "포크",
    "핀",
    "스큐어",
    "발견 공격",
    "뒷줄 메이트",
    "빗나가게 하기",
    "이중 체크",
    "지키는 기물 없애기",
    "과부하",
    "사이에 끼우기",
    "중간 수",
    "갇힌 기물",
    "길 비우기",
    "엑스레이",
    "폰 구조 낱말",
    "열린 줄과 룩",
    "전초기지와 나이트",
    "좋은 비숍과 나쁜 비숍",
    "세 수 메이트",
  ]);
  await panel
    .getByRole("region", { name: "폰 구조 낱말" })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("chess-reading-list.png"),
    fullPage: true,
  });
  await panel
    .getByRole("region", { name: "폰 구조 낱말" })
    .getByRole("button", { name: "풀기 시작" })
    .click();

  // 설명 여섯 쪽: 쪽마다 판 그림과 짚을 칸의 고리
  const pages = page.getByRole("region", { name: "설명" });
  await expect(pages.getByRole("heading")).toHaveText("외톨이 폰");
  await expect(page.getByText("폰 구조 낱말 설명 1/6")).toBeVisible();
  await expect(page.locator("[data-mark]")).toHaveAttribute("data-mark", "d4");
  await page.screenshot({ path: info.outputPath("chess-reading-page.png") });
  for (let i = 1; i < 6; i++)
    await page.getByRole("button", { name: "다음" }).click();
  await expect(pages.getByRole("heading")).toHaveText("구멍");
  await page.getByRole("button", { name: "퀴즈 시작" }).click();

  const status = page.getByRole("status");
  await expect(status).toHaveText("백 폰 가운데 외톨이 폰을 누르세요.");
  // 고를 칸이 아닌 빈 칸(d5)은 판정하지 않는다
  await tapSquare(page, "d5", touch);
  await expect(status).toHaveText("백 폰 가운데 외톨이 폰을 누르세요.");
  await page.screenshot({ path: info.outputPath("chess-reading-quiz.png") });
  // 틀린 폰(c4)을 누르면 정의를 다시 보인다
  await tapSquare(page, "c4", touch);
  await expect(status).toContainText("아니에요.");
  await expect(page.getByText("바로 옆 세로줄에 같은 편 폰이")).toBeVisible();
  await page.getByRole("button", { name: "다시 하기" }).click();
  await tapSquare(page, "e4", touch);
  await expect(status).toContainText("외톨이 폰이에요!");
  await expect(
    page.getByText(
      "백 e4 폰 옆 세로줄(d줄과 f줄)에 백 폰이 없어요. 그래서 외톨이 폰이에요.",
    ),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("chess-reading-solved.png") });

  // 설명은 묶음에 한 번: 퀴즈 1을 푼 뒤 다음 퀴즈는 설명 없이 바로 연다
  await page.getByRole("button", { name: "다음 문제" }).click();
  await expect(status).toHaveText("흑 폰 가운데 외톨이 폰을 누르세요.");
  await expect(page.getByRole("region", { name: "설명" })).toHaveCount(0);
  const total = setSize(READING_SETS, "폰 구조 낱말", (s) => s.quizzes);
  await expect(page.getByText(`폰 구조 낱말 2/${total}`)).toBeVisible();
});

test("체스 끝내기 연습: 묶음에서 연습 하나라도 해 봤으면 다음 연습은 방법 읽기 없이 바로 연다", async ({
  page,
}) => {
  await page.goto("/chess");
  await page.evaluate(
    (value) => {
      localStorage.setItem("chess-study", value);
    },
    JSON.stringify({
      state: { records: { "end-q-1": { solvedAt: Date.now(), misses: 0 } } },
      version: 0,
    }),
  );
  await page.reload();
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "종반");
  // 「이어 풀기」는 안 푼 첫 연습(2번)을 연다
  await page
    .getByRole("region", { name: "퀸으로 메이트" })
    .getByRole("button", { name: "이어 풀기" })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    "흑 킹을 25수 안에 메이트하세요. 지금 1수째예요.",
  );
  await expect(
    page.getByText(`퀸으로 메이트 2/${drillCount("퀸으로 메이트")}`),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "방법" })).toHaveCount(0);
});

test("체스 오프닝 수순: 수순에 없는 수는 두지 않고 안내하며, 런던 시스템을 끝까지 따라 두면 목록에 남는다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  const set = page.getByRole("region", { name: "입문 오프닝" });
  const total = openingCount("입문 오프닝");
  await expect(set.getByText(`0/${total}`)).toBeVisible();
  await set
    .getByRole("button", { name: "런던 시스템 · 백", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("수순의 다음 수를 두세요.");

  // e4는 좋은 수지만 이 수순의 수가 아니다. 판에 두지 않는다.
  await tapSquare(page, "e2", touch);
  await tapSquare(page, "e4", touch);
  await expect(page.getByRole("status")).toHaveText(
    /이 수순에서 두는 수가 아니에요/,
  );
  await expect(page.locator('[data-square="e2"][data-piece="wP"]')).toHaveCount(
    1,
  );

  // 백 수를 두면 흑이 수순대로 받는다.
  const mine: [string, string, string][] = [
    ["d2", "d4", 'f6"][data-piece="bN'],
    ["c1", "f4", 'd5"][data-piece="bP'],
    ["e2", "e3", 'e6"][data-piece="bP'],
    ["b1", "d2", 'c5"][data-piece="bP'],
  ];
  for (const [from, to, reply] of mine) {
    await tapSquare(page, from, touch);
    await tapSquare(page, to, touch);
    await expect(page.locator(`[data-square="${reply}"]`)).toHaveCount(1);
  }
  await expect(page.getByTestId("line-note")).toContainText("c5");
  await tapSquare(page, "c2", touch);
  await tapSquare(page, "c3", touch);
  await expect(page.getByRole("status")).toHaveText("수순을 끝까지 두었어요!");
  await expect(page.getByTestId("line-moves")).toContainText("5. c3 Nc6");
  await page.screenshot({ path: info.outputPath("chess-line.png") });
  await page.getByRole("button", { name: "← 목록" }).click();
  await expect(set.getByText(`1/${total}`)).toBeVisible();
  await expect(
    set.getByRole("button", { name: "런던 시스템 · 백 (끝냄)", exact: true }),
  ).toBeVisible();

  // 흑 수순은 판이 돌아가 있고, 백 첫 수를 저절로 둔다.
  await page
    .getByRole("region", { name: "초급 오프닝" })
    .getByRole("button", { name: "카로칸 디펜스 · 흑", exact: true })
    .click();
  await expect(
    page.getByText(`초급 오프닝 3/${openingCount("초급 오프닝")}`),
  ).toBeVisible();
  await expect(board(page)).toHaveAttribute("data-flipped", /.*/);
  await expect(page.locator('[data-square="e4"][data-piece="wP"]')).toHaveCount(
    1,
  );
  await expect(page.getByRole("status")).toHaveText("수순의 다음 수를 두세요.");
});

/** 칸 가운데의 화면 좌표(백이 아래인 판) */
async function squareCenter(page: Page, name: string) {
  const box = await board(page).boundingBox();
  if (!box) throw new Error("판이 안 보인다");
  const unit = box.width / 8;
  return {
    x: box.x + (name.charCodeAt(0) - 97 + 0.5) * unit,
    y: box.y + (8 - Number(name[1]) + 0.5) * unit,
  };
}

test("체스: 기물을 끌어 갈 칸에 놓으면 옮기고, 못 가는 칸에 놓으면 제자리로 돌아온다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 끌기는 포인터 사건이라 크기와 상관없다(Playwright는 손가락 끌기를 흉내 내지 못한다)
  await page.goto("/chess");
  await startSolo(page, "입문");
  await expect(page.getByRole("status")).toContainText("내 차례");

  // 못 가는 칸(e5)에 놓으면 폰은 e2에 남고 고른 채로 갈 곳이 보인다.
  const e2 = await squareCenter(page, "e2");
  const e5 = await squareCenter(page, "e5");
  await page.mouse.move(e2.x, e2.y);
  await page.mouse.down();
  await page.mouse.move(e5.x, e5.y, { steps: 6 });
  await expect(page.locator("[data-dragging='e2']")).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator("[data-dragging]")).toHaveCount(0);
  await expect(page.locator('[data-square="e2"][data-piece="wP"]')).toHaveCount(
    1,
  );
  await expect(page.locator('[data-target="e4"]')).toHaveCount(1);

  // 갈 칸(e4)에 놓으면 옮긴다.
  const e4 = await squareCenter(page, "e4");
  await page.mouse.move(e2.x, e2.y);
  await page.mouse.down();
  await page.mouse.move(e4.x, e4.y, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator('[data-square="e4"][data-piece="wP"]')).toHaveCount(
    1,
  );
  await expect(page.locator("[data-move-list]")).toContainText("1. e4");
});

test(
  "체스 수 배우기: 킹과 폰 문제에서 폰부터 밀면 틀리고, 킹을 앞세우면 이긴다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 문제 풀이 진행은 크기와 상관없다
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const set = page.getByRole("region", { name: "킹과 폰" });
    await set.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "백이 이기는 단 하나의 수를 찾으세요.",
    );
    await tapSquare(page, "e5", false);
    await tapSquare(page, "e6", false);
    await expect(page.getByRole("status")).toHaveText(
      "그 수는 흑이 막아 비겨요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    await tapSquare(page, "c5", false);
    await tapSquare(page, "d6", false);
    await expect(page.getByRole("status")).toHaveText("이기는 수예요!");
    await expect(page.getByText(/폰부터 밀면\(e6\)/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-king-pawn.png") });
  },
);

test(
  "체스 수 배우기: 바깥 패스 폰 문제에서 a폰만 밀면 틀리고, 킹이 반대쪽 흑 폰으로 가면 이긴다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 문제 풀이 진행은 크기와 상관없다
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const set = page.getByRole("region", { name: "바깥 패스 폰" });
    await expect(set).toContainText("패스 폰이라고 해요.");
    await set.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "백이 이기는 단 하나의 수를 찾으세요.",
    );
    await tapSquare(page, "a4", false);
    await tapSquare(page, "a5", false);
    await expect(page.getByRole("status")).toHaveText(
      "그 수로는 이기지 못해요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    await tapSquare(page, "f3", false);
    await tapSquare(page, "f4", false);
    await expect(page.getByRole("status")).toHaveText("이기는 수예요!");
    await expect(
      page.getByText(/반대쪽 흑 폰\(f5·h7\)을 잡으러 가요/),
    ).toBeVisible();
    await expect(
      page.getByText("흑이 어떻게 받아도 백이 체크메이트까지 갈 수 있어요."),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-outside-pawn.png") });
  },
);

test(
  "체스: 잡힐 수 있는 내 기물에 주황 점선이 보이고, 옵션에서 감출 수 있다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 판 위 표시는 크기와 상관없다
    // 「체크」 단원을 바로 연다(단원은 잠그지 않는다).
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    // 「체크」 단원 미션: 흑 룩 e5가 지키는 이 없는 백 룩 a5를 노린다
    await page.getByRole("button", { name: /체크 / }).first().click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByRole("button", { name: "체크를 두고 다른 기물을 움직인다" })
      .click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(page.locator("[data-danger]")).toHaveCount(1);
    await expect(page.locator('[data-danger="a5"]')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("chess-danger.png") });

    // 옵션에서 감추면 같은 장면에 표시가 없다.
    await page.goto("/chess");
    await openOptions(page);
    await page
      .locator("section", { hasText: "잡힐 기물 표시" })
      .getByRole("button", { name: "감추기" })
      .click();
    await page.getByRole("button", { name: "처음으로" }).click();
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    // 앞에서 미션 쪽까지 간 단원이라 다시 열면 그 미션 쪽부터 잇는다
    await page.getByRole("button", { name: /체크 / }).first().click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(board(page)).toBeVisible();
    await expect(page.locator("[data-piece]")).toHaveCount(4);
    await expect(page.locator("[data-danger]")).toHaveCount(0);
  },
);

test(
  "체스: 고수가 생각하는 동안에도 화면이 멈추지 않는다(CPU 4배 느리게, 워커 계산)",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // CPU 느리게 하기는 Chromium CDP라 데스크톱 한 화면에서만 본다.
    // 데스크톱에서만
    await page.goto("/chess");
    await startSolo(page, "고수");
    await expect(page.getByRole("status")).toContainText("내 차례");
    await slowCpu(page, 4);
    await playOne(page, false);
    await watchFrames(page);
    // 컴퓨터가 답할 때까지(기보에 흑의 첫 수가 적힐 때까지) 잰다. 잠깐 지나가는 「생각하는 중」은 기다리지 않는다
    // (계산이 아주 빠르면 놓친다). 느린 CPU라 넉넉히 기다린다.
    await expect(page.locator("[data-move-list]")).toHaveText(/1\. \S+ \S+/, {
      timeout: 30_000,
    });
    const { maxGap, span } = await stopFrames(page);
    info.annotations.push({
      type: "frames",
      description: `가장 긴 프레임 간격 ${maxGap}ms, 잰 시간 ${span}ms`,
    });
    console.info(`[체스 고수] 가장 긴 프레임 간격 ${maxGap}ms / ${span}ms`);
    // 화면 스레드에서 세면 CPU 4배 느린 판에서 한 번에 0.8초 넘게 멈춘다(고수 한 수 약 0.2초 × 4).
    // 재는 구간에 컴퓨터 수를 그리는 순간도 들어가 CI 기기 속도에 따라 흔들리지 않게 넉넉히 400ms로 가린다
    expect(maxGap).toBeLessThan(400);
  },
);

test.describe("체스 수 배우기: 날짜 간격 복습", () => {
  // 복습 날은 기기의 달력 날짜로 센다. 시간대와 오늘(11월 17일)을 정해 둔다
  test.use({ timezoneId: "Asia/Seoul" });
  const kst = (day: number) =>
    new Date(
      `2026-11-${String(day).padStart(2, "0")}T12:00:00+09:00`,
    ).getTime();

  /** 체스 수 배우기 기록을 저장해 두고 목록을 연다 */
  async function openWith(page: Page, records: Record<string, object>) {
    await page.clock.setFixedTime(kst(17));
    await page.goto("/chess");
    await page.evaluate(
      (value) => {
        localStorage.setItem("chess-study", value);
      },
      JSON.stringify({ state: { records }, version: 0 }),
    );
    await page.reload();
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
  }

  test(
    "틀린 문제와 날이 된 문제를 첫 화면 「오늘 복습」에 모으고, 풀면 빠진다",
    { tag: "@only-desktop" },
    async ({ page }, info) => {
      await openWith(page, {
        // 어제 틀림 → 오늘
        "mate1-1": { misses: 1, streak: 0, missedAt: kst(16) },
        // 옛 기록(푼 때·틀린 횟수만): 11월 10일에 풂 → 11일부터 늦음
        "fork-1": { solvedAt: kst(10), misses: 1 },
        // 두 번 잇달아 맞춤 → 3일 뒤(19일)라 오늘은 아님
        "king-pawn-1": { solvedAt: kst(16), misses: 0, streak: 2 },
      });
      const review = page.getByRole("region", { name: "오늘 복습" });
      await expect(review.getByText("2문제")).toBeVisible();
      // 배우기 목록에서 내려 둔 자리가 아니라 맨 위에서 열려 복습 칸이 보인다
      await expect(review).toBeInViewport();
      // 늦은 것부터
      await expect(review.getByRole("button")).toHaveText([
        "포크 1번",
        "한 수 메이트 1번",
        "복습 시작",
      ]);
      await page.screenshot({
        path: info.outputPath("chess-review-today.png"),
      });

      await review.getByRole("button", { name: "한 수 메이트 1번" }).click();
      // 복습 칸에서 연 문제는 머리줄이 복습 줄 차례다(누른 문제부터: 한 수 메이트 1번 → 포크 1번)
      await expect(page.getByText("오늘 복습 1/2")).toBeVisible();
      await tapSquare(page, "b5", false);
      await tapSquare(page, "b8", false);
      await expect(page.getByRole("status")).toHaveText("체크메이트!");
      await page.getByRole("button", { name: "← 목록" }).click();
      await expect(review.getByText("1문제")).toBeVisible();
      await expect(review.getByRole("button")).toHaveText([
        "포크 1번",
        "복습 시작",
      ]);
    },
  );

  test(
    "복습 줄을 따라 다음 문제로 가고, 줄 끝이면 목록에서 끝을 알린다",
    { tag: "@only-desktop" },
    async ({ page }, info) => {
      // 한 수 메이트 1·3번을 어제 틀렸다. 묶음 차례라면 1번 다음은 2번이지만 복습 줄은 3번이다
      await openWith(page, {
        "mate1-1": { misses: 1, streak: 0, missedAt: kst(16) },
        "mate1-3": { misses: 1, streak: 0, missedAt: kst(16) },
      });
      const review = page.getByRole("region", { name: "오늘 복습" });
      await review.getByRole("button", { name: "복습 시작" }).click();
      await expect(page.getByText("오늘 복습 1/2")).toBeVisible();
      await tapSquare(page, "b5", false);
      await tapSquare(page, "b8", false);
      await expect(page.getByRole("status")).toHaveText("체크메이트!");
      await page.getByRole("button", { name: "다음 문제" }).click();
      await expect(page.getByText("오늘 복습 2/2")).toBeVisible();
      // 3번 문제: 룩 c1 → c8
      await tapSquare(page, "c1", false);
      await tapSquare(page, "c8", false);
      await expect(page.getByRole("status")).toHaveText("체크메이트!");
      await page.screenshot({
        path: info.outputPath("chess-review-last.png"),
      });
      await page.getByRole("button", { name: "복습 마치기" }).click();
      await expect(
        review.getByText("오늘 복습을 다 했어요. 다음 복습은 11월 18일이에요."),
      ).toBeVisible();
      await page.screenshot({
        path: info.outputPath("chess-review-done.png"),
      });
    },
  );

  test(
    "오늘 낼 문제가 없으면 다음 복습 날을 알린다",
    { tag: "@only-desktop" },
    async ({ page }, info) => {
      await openWith(page, {
        "king-pawn-1": { solvedAt: kst(16), misses: 0, streak: 2 },
      });
      const review = page.getByRole("region", { name: "오늘 복습" });
      await expect(
        review.getByText(
          "오늘은 복습할 문제가 없어요. 다음 복습은 11월 19일이에요.",
        ),
      ).toBeVisible();
      await page.screenshot({
        path: info.outputPath("chess-review-next.png"),
      });
    },
  );
});

test(
  "체스 수 배우기: 세 수 메이트는 첫 수 뒤 흑이 받고, 남은 수를 알려 준다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");
    const mate3 = page.getByRole("region", { name: "세 수 메이트" });
    await expect(
      mate3.getByText(`0/${puzzleCount("세 수 메이트")}`),
    ).toBeVisible();
    await mate3.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "세 수 만에 메이트: 첫 수를 두세요.",
    );
    // 정답: 룩 g4 → g7
    await tapSquare(page, "g4", false);
    await tapSquare(page, "g7", false);
    await expect(page.getByRole("status")).toHaveText(
      "메이트까지 두 수: 다음 수를 두세요.",
    );
    await page.screenshot({ path: info.outputPath("chess-mate3.png") });
  },
);

test(
  "체스 수 배우기: 두 수 메이트에서 「정답 보기」를 누르면 흑이 받은 뒤에도 매 수 고리를 둘러, 화면만 보고 따라 두어 메이트한다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    const touch = info.project.name.startsWith("phone");
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");
    await page
      .getByRole("region", { name: "두 수 메이트", exact: true })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    const status = page.getByRole("status");
    await expect(status).toHaveText("두 수 만에 메이트: 첫 수를 두세요.");
    await page.getByRole("button", { name: "정답 보기" }).click();
    // 시험은 칸을 미리 알지 않고, 화면에 보인 고리(출발 `data-hint` 첫째, 도착 둘째)를 읽어 누른다
    for (let i = 0; i < 2; i++) {
      const rings = page.locator("[data-hint]");
      await expect(rings).toHaveCount(2);
      const from = (await rings.nth(0).getAttribute("data-hint")) as string;
      const to = (await rings.nth(1).getAttribute("data-hint")) as string;
      // 정답 보기는 첫 수의 기물을 골라 둔다. 그 뒤로는 고리를 두른 기물부터 누른다
      if (i > 0) await tapSquare(page, from, touch);
      // 고른 기물이 갈 칸은 고리를 두른 칸 하나뿐이다
      await expect(page.locator("[data-target]")).toHaveCount(1);
      if (i === 1)
        await page.screenshot({
          path: info.outputPath("chess-reveal-second.png"),
        });
      await tapSquare(page, to, touch);
      await expect(status).toHaveText(oneOf("흑이 받는 중…", "체크메이트!"));
      if ((await status.textContent()) === "체크메이트!") break;
      await expect(status).toHaveText("이제 체크메이트하세요.", {
        timeout: 10_000,
      });
    }
    await expect(status).toHaveText("체크메이트!");
    await expect(
      page.getByText("정답을 본 뒤 풀었어요. 다음에 다시 풀어 보세요."),
    ).toBeVisible();
  },
);

test(
  "체스 수 배우기: 퀸 엔드게임은 방법을 먼저 읽고, 방법대로 두면 흑이 버텨도 정해진 수 안에 메이트한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const queen = page.getByRole("region", { name: "퀸으로 메이트" });
    await expect(
      queen.getByText(`0/${drillCount("퀸으로 메이트")}`),
    ).toBeVisible();
    await queen.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 낱말 → 늘 지킬 것 → 방법 → 그림
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText("퀸 하나로 끝내기");
    await expect(page.getByText("퀸으로 메이트 방법 1/9")).toBeVisible();
    await page.getByRole("button", { name: "다음" }).click();
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("마주 보기");
    // 그림에서 방법이 고르는 수(b6 → b7)를 초록 고리로 보인다
    await expect(page.locator("[data-hint]")).toHaveCount(2);
    await page.screenshot({
      path: info.outputPath("chess-endgame-lesson.png"),
    });
    for (let i = 3; i < 9; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 킹을 25수 안에 메이트하세요. 지금 1수째예요.",
    );
    // 「수 보기」가 보이는 방법의 수를 그대로 둔다. 흑은 메이트 거리 표로 가장 오래 버틴다
    let shot = false;
    for (let move = 1; move <= 25; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot) {
        await page.screenshot({
          path: info.outputPath("chess-endgame-show.png"),
        });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      // 「수 보기」는 옮길 기물을 이미 골라 둔다. 갈 칸만 누른다
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑 킹을 25수 안에 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑 킹이 받는 중…", "체크메이트!", next),
      );
      if ((await status.textContent()) === "체크메이트!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("체크메이트!");
    // 수를 보며 끝냈으니 푼 것으로 치지 않는다. 요약 글은 단추 이름(「수 보기」)에 맞춘다
    await expect(
      page.getByText("수를 본 뒤 풀었어요. 다음에 다시 풀어 보세요."),
    ).toBeVisible();
    await expect(page.getByText(/수 만에 메이트했어요\./)).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-endgame-mate.png") });
  },
);

test(
  "체스 수 배우기: 룩 둘 사다리 메이트는 방법을 먼저 읽고, 「수 보기」대로 두면 흑이 버텨도 정해진 수 안에 메이트한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const ladder = page.getByRole("region", { name: "룩 둘로 사다리 메이트" });
    await expect(
      ladder.getByText(`0/${drillCount("룩 둘로 사다리 메이트")}`),
    ).toBeVisible();
    await ladder.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 줄 이름 → 밀기(그림의 초록 고리) → … → 연습
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText("룩 둘로 끝내기");
    await expect(
      page.getByText("룩 둘로 사다리 메이트 방법 1/10"),
    ).toBeVisible();
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("줄 이름 붙이기");
    await page.screenshot({ path: info.outputPath("chess-ladder-names.png") });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("한 줄씩 밀기");
    // 그림에서 방법이 고르는 수(h3 → h5)를 초록 고리로 보인다
    await expect(page.locator("[data-hint]")).toHaveCount(2);
    await page.screenshot({ path: info.outputPath("chess-ladder-lesson.png") });
    for (let i = 3; i < 10; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "그림으로 보기: 마지막 메이트",
    );
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 킹을 20수 안에 메이트하세요. 지금 1수째예요.",
    );
    // 「수 보기」가 보이는 방법의 수를 그대로 둔다. 흑은 짧은 깊이 탐색으로 버틴다
    let shot = false;
    for (let move = 1; move <= 20; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot) {
        await page.screenshot({
          path: info.outputPath("chess-ladder-show.png"),
        });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑 킹을 20수 안에 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑 킹이 받는 중…", "체크메이트!", next),
      );
      if ((await status.textContent()) === "체크메이트!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("체크메이트!");
    await expect(page.getByText(/수 만에 메이트했어요\./)).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-ladder-mate.png") });
  },
);

test(
  "체스 수 배우기: 비숍과 나이트는 W 기동 수순을 먼저 읽고, 「수 보기」대로 두면 가장 오래 버티는 흑을 정해진 수 안에 메이트한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다. 메이트 거리 표는 일꾼이 만들어 시계와 상관없다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const bn = page.getByRole("region", { name: "비숍과 나이트로 메이트" });
    await expect(
      bn.getByText(`0/${drillCount("비숍과 나이트로 메이트")}`),
    ).toBeVisible();
    await bn.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 비숍 색 구석 → 늘 지킬 것 → 가운데에서 구석 둘레로(다섯 쪽) → W 기동 → 세 단계 → …
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText(
      "비숍과 나이트로 끝내기",
    );
    await expect(
      page.getByText("비숍과 나이트로 메이트 방법 1/15"),
    ).toBeVisible();
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("비숍 색 구석");
    await page.screenshot({ path: info.outputPath("chess-bn-corner.png") });
    for (let i = 2; i < 10; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "4단계: 흑 킹을 가장자리를 따라 몰기",
    );
    // 그림에서 수순의 첫 수(나이트 e5 → f7)를 초록 고리로 보인다
    await expect(page.locator("[data-hint]")).toHaveCount(2);
    await expect(
      page.getByText("1수: 나이트를 f7로 옮겨 체크해요."),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("chess-bn-stage1.png"),
      fullPage: true,
    });
    for (let i = 10; i < 15; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "바른 구석 옆에서 메이트",
    );
    await page.getByRole("button", { name: "연습 시작" }).click();

    // 첫 연습은 W 기동 뒤쪽(8수). 표가 준비되면 연습판이 뜬다
    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 킹을 25수 안에 메이트하세요. 지금 1수째예요.",
      { timeout: 30_000 },
    );
    let shot = false;
    for (let move = 1; move <= 25; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot) {
        await page.screenshot({ path: info.outputPath("chess-bn-show.png") });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑 킹을 25수 안에 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑 킹이 받는 중…", "체크메이트!", next),
      );
      if ((await status.textContent()) === "체크메이트!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("체크메이트!");
    await expect(page.getByText("8수 만에 메이트했어요.")).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-bn-mate.png") });
  },
);

test(
  "체스 수 배우기: 비숍과 나이트의 어두운 칸 비숍 연습은 「수 보기」 글이 판과 같은 뒤집은 칸을 말하고, 그대로 두면 h8에서 메이트한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    await page
      .getByRole("button", { name: "비숍과 나이트로 메이트 3번" })
      .click();
    // 처음 여는 묶음은 단원부터 읽는다
    for (let i = 1; i < 15; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 킹을 25수 안에 메이트하세요. 지금 1수째예요.",
      { timeout: 30_000 },
    );
    // 첫 「수 보기」: 뒤집은 수순의 첫 수(나이트 d5 → c7)를 고리와 글이 함께 말한다
    await page.getByRole("button", { name: "수 보기" }).click();
    await expect(page.getByTestId("endgame-step")).toHaveText(
      "4. 흑 킹을 가장자리를 따라 몰기: 나이트를 c7로 옮겨 체크해요. 두면 흑 킹은 b8로만 갈 수 있어요.",
    );
    await expect(page.locator('[data-hint="d5"]')).toHaveCount(1);
    await expect(page.locator('[data-hint="c7"]')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("chess-bn-dark-show.png") });
    for (let move = 1; move <= 25; move++) {
      if (move > 1) await page.getByRole("button", { name: "수 보기" }).click();
      const step = await page.getByTestId("endgame-step").textContent();
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      // 글이 말하는 둘 칸이 고리가 가리키는 칸이다
      expect(step).toContain(`${to}`);
      await tapSquare(page, to, false);
      const next = `흑 킹을 25수 안에 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑 킹이 받는 중…", "체크메이트!", next),
      );
      if ((await status.textContent()) === "체크메이트!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("체크메이트!");
    await expect(page.getByText("21수 만에 메이트했어요.")).toBeVisible();
    await expect(
      page.getByText("이 시작 판은 가장 빠르면 20수예요."),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-bn-dark-mate.png") });
  },
);

test(
  "체스 수 배우기: 비숍과 나이트의 가운데 연습은 벽 세우기부터 「수 보기」대로 두면 W 기동으로 이어져 정해진 수(35수) 안에 메이트한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    await page
      .getByRole("button", { name: "비숍과 나이트로 메이트 4번" })
      .click();
    // 처음 여는 묶음은 단원부터: 넷째 쪽부터 가운데에서 구석 둘레로 모는 다섯 쪽
    const lesson = page.getByRole("region", { name: "방법" });
    for (let i = 1; i < 4; i++)
      await page.getByRole("button", { name: "다음" }).click();
    const titles = [
      "가운데에서 구석 둘레로",
      "1단계: 벽 세우기",
      "2단계: 킹으로 밀기",
      "3단계: W 기동으로 들어가기",
      "흑 킹이 다른 쪽으로 가면",
    ];
    for (const [k, title] of titles.entries()) {
      await expect(lesson.getByRole("heading")).toHaveText(title);
      await page.screenshot({
        path: info.outputPath(`chess-bn-drive-${k + 1}.png`),
        fullPage: true,
      });
      await page.getByRole("button", { name: "다음" }).click();
    }
    for (let i = 9; i < 15; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 킹을 35수 안에 메이트하세요. 지금 1수째예요.",
      { timeout: 30_000 },
    );
    // 첫 「수 보기」: 벽 세우기 단계의 첫 수(비숍 f1 → g2)
    await page.getByRole("button", { name: "수 보기" }).click();
    await expect(page.getByTestId("endgame-step")).toHaveText(
      /^1\. 벽 세우기: 비숍을 g2로 옮겨요\. 두면 흑 킹은 .+만 갈 수 있어요\.$/,
    );
    await expect(page.locator('[data-hint="f1"]')).toHaveCount(1);
    await expect(page.locator('[data-hint="g2"]')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("chess-bn-drive-show.png") });
    for (let move = 1; move <= 35; move++) {
      if (move > 1) await page.getByRole("button", { name: "수 보기" }).click();
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑 킹을 35수 안에 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑 킹이 받는 중…", "체크메이트!", next),
      );
      if ((await status.textContent()) === "체크메이트!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
      if (move === 12) {
        // 12수 뒤에는 W 기동 수순으로 이어진다(4단계 「흑 킹을 가장자리를 따라 몰기」)
        await page.getByRole("button", { name: "수 보기" }).click();
        await expect(page.getByTestId("endgame-step")).toHaveText(
          /^4\. 흑 킹을 가장자리를 따라 몰기: 비숍을 h7로 옮겨요\./,
        );
        await page.screenshot({
          path: info.outputPath("chess-bn-drive-join.png"),
        });
      }
    }
    await expect(status).toHaveText("체크메이트!");
    await expect(page.getByText("31수 만에 메이트했어요.")).toBeVisible();
    await expect(
      page.getByText("이 시작 판은 가장 빠르면 30수예요."),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-bn-drive-mate.png") });
  },
);

test(
  "체스 수 배우기: 킹과 폰은 방법을 먼저 읽고, 「수 보기」대로 두면 흑이 버텨도 정해진 수 안에 퀸이 된다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const pawn = page.getByRole("region", { name: "폰을 퀸으로 만들기" });
    await expect(
      pawn.getByText(`0/${drillCount("폰을 퀸으로 만들기")}`),
    ).toBeVisible();
    await pawn.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 폰의 사각형(그림의 초록 고리) → … → 연습
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText("폰을 퀸으로 만들기");
    await expect(page.getByText("폰을 퀸으로 만들기 방법 1/10")).toBeVisible();
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("폰의 사각형");
    // 그림에서 방법이 고르는 수(c4 → c5)를 초록 고리로 보인다
    await expect(page.locator("[data-hint]")).toHaveCount(2);
    await page.screenshot({ path: info.outputPath("chess-pawn-square.png") });
    for (let i = 2; i < 10; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "그림으로 보기: 퀸 되기",
    );
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "폰을 10수 안에 퀸으로 만드세요. 지금 1수째예요.",
    );
    let shot = false;
    for (let move = 1; move <= 10; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot) {
        await page.screenshot({ path: info.outputPath("chess-pawn-show.png") });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `폰을 10수 안에 퀸으로 만드세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑 킹이 받는 중…", "퀸이 됐어요!", next),
      );
      if ((await status.textContent()) === "퀸이 됐어요!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("퀸이 됐어요!");
    await expect(page.getByText(/수 만에 퀸을 만들었어요\./)).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-pawn-queen.png") });
  },
);

test(
  "체스 수 배우기: 루세나 자리는 방법을 먼저 읽고, 「수 보기」대로 두면 흑이 어떻게 두어도 정해진 수 안에 이기는 판이 된다",
  // 휴대폰 세로에서도 눌러 두는지 보고 두 크기의 스크린샷을 남긴다
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const rook = page.getByRole("region", { name: "루세나 자리에서 이기기" });
    await expect(
      rook.getByText(`0/${drillCount("루세나 자리에서 이기기")}`),
    ).toBeVisible();
    await rook.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 루세나 자리 → 자르는 세로줄 → 다리 놓기 → 늘 지킬 것 → 방법 → 그림 다섯(둘째 킹 나가기, 초록 고리) → 연습
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText(
      "룩 끝내기: 이기는 쪽",
    );
    await expect(
      page.getByText("루세나 자리에서 이기기 방법 1/11"),
    ).toBeVisible();
    for (let i = 1; i < 8; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "그림으로 보기: 킹 나가기",
    );
    // 그림에서 방법이 고르는 수(b8 → c7)를 초록 고리로 보인다
    await expect(page.locator('[data-hint="b8"]')).toHaveCount(1);
    await expect(page.locator('[data-hint="c7"]')).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("chess-lucena-out.png") });
    for (let i = 8; i < 11; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "그림으로 보기: 다리 놓기",
    );
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    const prompt = (n: number) =>
      `12수 안에 폰을 퀸으로 만들거나 흑 룩을 잡아 이기는 판을 만드세요. 지금 ${n}수째예요.`;
    await expect(status).toHaveText(prompt(1));
    let shot = false;
    for (let move = 1; move <= 12; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot && move === 3) {
        await page.screenshot({
          path: info.outputPath("chess-lucena-show.png"),
        });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      await expect(status).toHaveText(
        oneOf("흑이 두는 중…", "이기는 판이 됐어요!", prompt(move + 1)),
      );
      if ((await status.textContent()) === "이기는 판이 됐어요!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(prompt(move + 1));
    }
    await expect(status).toHaveText("이기는 판이 됐어요!");
    // 방법대로 두면 b폰이 퀸이 되어 끝난다(흑 룩을 잡아 끝나지 않는다)
    await expect(
      page.getByText(
        /\d+수 만에 폰을 퀸으로 만들었고, 흑이 그 퀸을 되잡히지 않고 잡을 수 없어요\./,
      ),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-lucena-won.png") });
  },
);

test(
  "체스 수 배우기: 필리도르 자리는 방법을 먼저 읽고, 「수 보기」대로 두면 흑이 어떻게 두어도 정해진 수를 버텨 비긴다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const rook = page.getByRole("region", { name: "필리도르 자리에서 비기기" });
    await expect(
      rook.getByText(`0/${drillCount("필리도르 자리에서 비기기")}`),
    ).toBeVisible();
    await rook.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 타라시 규칙 → 필리도르 자리 → 셋째 줄에서 기다리기(그림의 초록 고리) → … → 연습
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText(
      "룩 끝내기: 지키는 쪽",
    );
    await expect(
      page.getByText("필리도르 자리에서 비기기 방법 1/11"),
    ).toBeVisible();
    for (let i = 1; i < 4; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "셋째 줄에서 기다리기",
    );
    // 그림에서 방법이 고르는 수(a3 → b3)를 초록 고리로 보인다
    await expect(page.locator('[data-hint="a3"]')).toHaveCount(1);
    await expect(page.locator('[data-hint="b3"]')).toHaveCount(1);
    await page.screenshot({
      path: info.outputPath("chess-philidor-third.png"),
    });
    for (let i = 4; i < 11; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "그림으로 보기: 킹 올리기",
    );
    await page.getByRole("button", { name: "연습 시작" }).click();

    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑이 폰을 퀸으로 만들지 못하게 12수를 버티세요. 지금 1수째예요.",
    );
    let shot = false;
    for (let move = 1; move <= 12; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot && move === 3) {
        await page.screenshot({
          path: info.outputPath("chess-philidor-show.png"),
        });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑이 폰을 퀸으로 만들지 못하게 12수를 버티세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑이 두는 중…", "버텼어요!", next),
      );
      if ((await status.textContent()) === "버텼어요!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("버텼어요!");
    await page.screenshot({ path: info.outputPath("chess-philidor-held.png") });
  },
);

test(
  "체스 수 배우기: 빗나가게 하기는 첫 수로 지키는 룩을 끌어내고, 해설이 끌려간 기물을 말한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "중반");
    const set = page.getByRole("region", { name: "빗나가게 하기" });
    await expect(
      set.getByText(`0/${puzzleCount("빗나가게 하기")}`),
    ).toBeVisible();
    await set.getByRole("button", { name: "풀기 시작" }).click();
    const status = page.getByRole("status");
    await expect(status).toHaveText("두 수 만에 메이트: 첫 수를 두세요.");
    // 정답: 비숍 d4 → g7(룩 g8이 잡으러 온다), 그다음 퀸 a5 → a8
    await tapSquare(page, "d4", false);
    await tapSquare(page, "g7", false);
    await expect(status).toHaveText("이제 체크메이트하세요.");
    await tapSquare(page, "a5", false);
    await tapSquare(page, "a8", false);
    await expect(status).toHaveText("체크메이트!");
    await expect(
      page.getByText(
        "흑 룩(g8)은 a8을 지키고 있었는데, g7로 끌려가 더는 지키지 못해요.",
      ),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-deflection.png") });
  },
);

test("체스 수 배우기: 과부하는 혼자서 두 기물을 지키는 흑 기물을 짚고, 해설이 무너진 지킴을 말한다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "중반");
  const set = page.getByRole("region", { name: "과부하" });
  await expect(set.getByText(`0/${puzzleCount("과부하")}`)).toBeVisible();
  await set.getByRole("button", { name: "풀기 시작" }).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "혼자서 두 기물을 지키는 흑 기물에게 일을 더 맡겨 기물을 얻으세요(과부하).",
  );
  await page.screenshot({ path: info.outputPath("chess-overload-start.png") });
  // 정답: 룩 b5 → b2(흑 룩을 잡는다. 되잡을 수 있는 나이트 c4는 나이트 b6도 혼자 지킨다)
  await tapSquare(page, "b5", false);
  await tapSquare(page, "b2", false);
  await expect(status).toHaveText("과부하!");
  await expect(
    page.getByText(
      "룩(b5)을 b2로(Rxb2): 잡은 흑 룩(b2)과 나이트(b6), 두 기물을 흑 나이트(c4)가 혼자서 지키고 있었어요(과부하).",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "나이트(c4)가 b2로 되잡으러 가면 나이트(b6)는 지키는 흑 기물 없이 백에게 노려져요.",
    ),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-overload.png"),
    fullPage: true,
  });
});

test("체스 수 배우기: 갇힌 기물은 도망칠 곳이 없는 흑 기물을 노리고, 해설이 그 기물이 갈 칸을 모두 짚는다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "중반");
  const set = page.getByRole("region", { name: "갇힌 기물" });
  await expect(set.getByText(`0/${puzzleCount("갇힌 기물")}`)).toBeVisible();
  await set.getByRole("button", { name: "풀기 시작" }).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "흑 기물이 갈 칸까지 막으며 그 기물을 노려, 도망칠 곳 없이 가두세요(갇힌 기물).",
  );
  await page.screenshot({ path: info.outputPath("chess-trapped-start.png") });
  // 정답: 룩 c4 → c8(흑 비숍 a8이 갈 b7·c6을 모두 백이 노린다)
  await tapSquare(page, "c4", false);
  await tapSquare(page, "c8", false);
  await expect(status).toHaveText("갇힌 기물!");
  await expect(
    page.getByText(
      "룩(c4)을 c8로(Rc8): 흑 비숍(a8)을 노려요. 피할 곳이 없는 기물이에요(갇힌 기물).",
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      "비숍(a8)이 갈 수 있는 칸 b7·c6은 모두 백이 노리는 칸이라, 그대로 있어도 어디로 옮겨도 잡혀요.",
    ),
  ).toBeVisible();
  // 흑이 가장 좋게 받았을 때의 주된 수순(기물 값만 센 탐색이 고른 수순, 가장 좋은 받기가 여럿이라 그 가운데 하나)
  await expect(
    page.getByText(
      "흑의 가장 좋은 받기는 여럿이에요. 그 가운데 비숍(a8)을 c6으로 옮기면(Bc6), 백 룩(c8)이 흑 비숍(c6)을 잡아요(Rcxc6).",
    ),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-trapped.png"),
    fullPage: true,
  });
});

test(
  "체스 수 배우기: 퀸 대 폰은 흑 킹을 폰 앞에 세우는 수순을 먼저 읽고, 「수 보기」대로 두면 가장 오래 버티는 흑의 폰을 정해진 수 안에 막는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다. 표는 일꾼이 만들어 시계와 상관없다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const qp = page.getByRole("region", { name: "퀸 대 폰", exact: true });
    await expect(qp.getByText(`0/${drillCount("퀸 대 폰")}`)).toBeVisible();
    await qp.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 폰 세로줄 넷 → 방법 → 가운데 폰 수순(세 쪽) → …
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText("퀸 대 폰");
    await expect(page.getByText("퀸 대 폰 방법 1/14")).toBeVisible();
    for (let i = 1; i < 3; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "방법: 흑 킹을 폰 앞에 세우기",
    );
    await page.screenshot({
      path: info.outputPath("chess-qp-method.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "가운데 폰 수순 1~5수",
    );
    // 그림에서 수순의 첫 수(퀸 d8 → h4)를 초록 고리로 보인다
    await expect(page.locator("[data-hint]")).toHaveCount(2);
    await expect(page.getByText("1수: 퀸을 h4로 옮겨요.")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("chess-qp-line.png"),
      fullPage: true,
    });
    for (let i = 4; i < 8; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("비숍 폰은 왜 비기나");
    await page.screenshot({
      path: info.outputPath("chess-qp-bishop-draw.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "비숍 폰: 폰을 잡으면 스테일메이트",
    );
    await page.screenshot({
      path: info.outputPath("chess-qp-bishop-end.png"),
      fullPage: true,
    });
    for (let i = 9; i < 14; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "드물게 비기는 가운데 폰",
    );
    await page.getByRole("button", { name: "연습 시작" }).click();

    // 첫 연습은 가운데 폰 수순(13수, 정해진 수 18). 표가 준비되면 연습판이 뜬다
    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 폰을 18수 안에 잡거나 메이트하세요. 지금 1수째예요.",
      { timeout: 30_000 },
    );
    let shot = false;
    for (let move = 1; move <= 18; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot) {
        await page.screenshot({ path: info.outputPath("chess-qp-show.png") });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑 폰을 18수 안에 잡거나 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑이 두는 중…", "폰을 막았어요!", next),
      );
      if ((await status.textContent()) === "폰을 막았어요!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("폰을 막았어요!");
    await expect(
      page.getByText("13수 만에 승급한 퀸을 잡았어요."),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-qp-solved.png") });
  },
);

test(
  "체스 수 배우기: 룩 대 폰은 네 갈래와 수순을 먼저 읽고, 「수 보기」대로 두면 가장 오래 버티는 흑의 폰을 정해진 수 안에 막는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흑이 받기 전 잠깐 기다리는 시간(600ms)을 시계로 건너뛴다. 표는 일꾼이 만들어 시계와 상관없다
    await page.clock.install();
    await page.goto("/chess");
    await page.getByRole("button", { name: /체스 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await studyUnit(page, "종반");
    const rp = page.getByRole("region", { name: "룩 대 폰", exact: true });
    await expect(rp.getByText(`0/${drillCount("룩 대 폰")}`)).toBeVisible();
    await rp.getByRole("button", { name: "풀기 시작" }).click();

    // 처음 여는 연습은 단원부터: 맥락 → 네 갈래 → 방법 → 경주 둘 → 자르기 → 비기는 판 → 나이트 승급
    const lesson = page.getByRole("region", { name: "방법" });
    await expect(lesson.getByRole("heading")).toHaveText("룩 대 폰");
    await expect(page.getByText("룩 대 폰 방법 1/8")).toBeVisible();
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("네 갈래");
    await expect(
      page.getByText("넷째 갈래는 흑 킹이 폰 곁에 없는데", { exact: false }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("chess-rp-branches.png"),
      fullPage: true,
    });
    for (let i = 2; i < 4; i++)
      await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "경주: 내 킹이 폰 앞으로",
    );
    // 그림에서 수순의 첫 수(내 킹 g1 → f2)를 초록 고리로 보인다
    await expect(page.locator("[data-hint]")).toHaveCount(2);
    await expect(page.getByText("1수: 내 킹을 f2로 옮겨요.")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("chess-rp-race.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("경주: 룩을 폰 뒤로");
    // 연습 2: 내 킹이 2수 늦고, 폰이 e2에 온 2수째에 이기는 수는 룩을 폰 뒤로 옮기는 Re6뿐이다
    await expect(
      page.getByText(
        "폰이 e2에 온 2수째에는 룩을 e 세로줄의 폰 뒤로 옮기는 수만 이겨요.",
        { exact: false },
      ),
    ).toBeVisible();
    await expect(
      page.getByText("2수: 룩을 e6으로 옮겨요.", { exact: false }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("chess-rp-behind.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "자르기: 흑 킹을 떼어 두고 걸어오기",
    );
    await page.screenshot({
      path: info.outputPath("chess-rp-cut.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText("비기는 판");
    await page.screenshot({
      path: info.outputPath("chess-rp-draw.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "다음" }).click();
    await expect(lesson.getByRole("heading")).toHaveText(
      "흑의 마지막 꾀: 나이트 승급",
    );
    await page.screenshot({
      path: info.outputPath("chess-rp-knight.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "연습 시작" }).click();

    // 첫 연습은 내 킹이 폰 앞으로 가는 수순(4수, 정해진 수 9). 표가 준비되면 연습판이 뜬다
    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "흑 폰을 9수 안에 잡거나 메이트하세요. 지금 1수째예요.",
      { timeout: 30_000 },
    );
    let shot = false;
    for (let move = 1; move <= 9; move++) {
      await page.getByRole("button", { name: "수 보기" }).click();
      await expect(page.getByTestId("endgame-step")).toBeVisible();
      if (!shot) {
        await page.screenshot({ path: info.outputPath("chess-rp-show.png") });
        shot = true;
      }
      const hint = page.locator("[data-hint]");
      const to = (await hint.nth(1).getAttribute("data-hint")) as string;
      await tapSquare(page, to, false);
      const next = `흑 폰을 9수 안에 잡거나 메이트하세요. 지금 ${move + 1}수째예요.`;
      await expect(status).toHaveText(
        oneOf("흑이 두는 중…", "폰을 막았어요!", next),
      );
      if ((await status.textContent()) === "폰을 막았어요!") break;
      await page.clock.fastForward(700);
      await expect(status).toHaveText(next);
    }
    await expect(status).toHaveText("폰을 막았어요!");
    await expect(page.getByText("4수 만에 폰을 잡았어요.")).toBeVisible();
    await page.screenshot({ path: info.outputPath("chess-rp-solved.png") });
  },
);

test("체스 수 배우기: 룩 대 폰 문제는 설명 세 쪽 뒤 경주를 세어 몇 수 늦는지 고르고, 자르기 문제는 판에서 룩을 옮길 칸을 고른다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "종반");
  await page
    .getByRole("region", { name: "룩 대 폰: 자르기와 경주 세기" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  const pages = page.getByRole("region", { name: "설명" });
  await expect(pages.getByRole("heading")).toHaveText("룩으로 자르기");
  await expect(
    page.getByText("룩 대 폰: 자르기와 경주 세기 설명 1/3"),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-rp-judge-page.png"),
    fullPage: true,
  });
  for (let i = 1; i < 3; i++)
    await page.getByRole("button", { name: "다음" }).click();
  await expect(pages.getByRole("heading")).toHaveText("비기는 판");
  await page.getByRole("button", { name: "퀴즈 시작" }).click();

  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "백 차례예요. 경주를 세면 내 킹은 폰보다 몇 수 늦거나 빠른가요?",
  );
  // 첫 문제는 b3 폰(승급 칸 b1까지 2수, 내 킹 c4에서 b1까지 3걸음이라 1수 늦음). 보기 넷은 정답과 이름 붙은 틀린 셈의 값
  await expect(
    page.getByRole("button", { name: /^(\d수 빠름|같음|\d수 늦음)$/ }),
  ).toHaveCount(4);
  await page.screenshot({
    path: info.outputPath("chess-rp-race-ask.png"),
    fullPage: true,
  });
  // 남은 수에서 1을 빼지 않으면 「같음」을 고른다. 틀리면 세는 법을 다시 보인다
  await page.getByRole("button", { name: "같음", exact: true }).click();
  await expect(status).toContainText("아니에요.");
  await expect(
    page.getByText("내 킹 걸음은 폰이 아니라 승급 칸까지 세고", {
      exact: false,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "다시 하기" }).click();
  await page.getByRole("button", { name: "1수 늦음", exact: true }).click();
  await expect(status).toContainText("정답이에요!");
  await expect(page.getByText("내 킹이 1수 늦어요.")).toBeVisible();
  await expect(page.getByText("표로 세면 이 판은 백이 이겨요.")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-rp-judge-solved.png"),
    fullPage: true,
  });

  // 둘째 문제는 자르기: 룩(h8)을 고리를 두른 네 칸(a8·b8·d8·f8) 가운데 어디로 옮기면 흑 킹(g4)을 폰(b3)에서 자르나
  await page.getByRole("button", { name: "다음 문제" }).click();
  await expect(status).toHaveText(
    "백 차례예요. 룩을 고리를 두른 칸 가운데 어디로 옮기면 흑 킹을 폰에서 자르나요?",
  );
  await page.screenshot({
    path: info.outputPath("chess-rp-cut-ask.png"),
    fullPage: true,
  });
  // 흑 킹 바로 옆 세로줄(f8)은 흑 킹과 룩 사이에 빈 세로줄이 없어 틀린다
  await tapSquare(page, "f8", false);
  await expect(status).toContainText("아니에요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  await tapSquare(page, "d8", false);
  await expect(status).toContainText("정답이에요!");
  await expect(
    page.getByText("룩을 d8로 옮기면 흑 킹(g4)과 폰(b3) 사이 d 세로줄에 서고", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "f8은 흑 킹 바로 옆 세로줄이라 흑 킹과 룩 사이에 빈 세로줄이 없어요.",
    ),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-rp-cut-solved.png"),
    fullPage: true,
  });
});

test("체스 수 배우기: 스테일메이트로 비기는 수비는 설명 다섯 쪽 뒤 흑 킹을 옮길 칸을 판에서 고르고, 틀린 생각의 칸을 고르면 다시 하게 한다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "종반");
  await page
    .getByRole("region", { name: "스테일메이트로 비기는 수비" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  const pages = page.getByRole("region", { name: "설명" });
  await expect(pages.getByRole("heading")).toHaveText("스테일메이트로 비기기");
  await expect(
    page.getByText("스테일메이트로 비기는 수비 설명 1/5"),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-dd-page.png"),
    fullPage: true,
  });
  for (let i = 1; i < 5; i++)
    await page.getByRole("button", { name: "다음" }).click();
  await expect(pages.getByRole("heading")).toHaveText("요새");
  await page.getByRole("button", { name: "퀴즈 시작" }).click();

  // 첫 문제: 퀸이 c2 폰을 묶은 판에서 흑 킹(b2)을 갈 수 있는 칸 가운데 어디로 옮기면 비기나
  const status = page.getByRole("status");
  const question =
    "흑 차례예요. 고리를 두른 칸 가운데 어디로 흑 킹을 옮기면 비기나요?";
  await expect(status).toHaveText(question);
  // 흑 차례라 판을 돌려 흑이 아래에 온다
  await expect(board(page)).toHaveAttribute("data-flipped", "true");
  await page.screenshot({
    path: info.outputPath("chess-dd-stalemate-ask.png"),
    fullPage: true,
  });
  // 폰 곁(b1)에 서면 폰은 지키지만 스테일메이트를 노리지 못해 틀린다
  await tapSquare(page, "b1", false);
  await expect(status).toContainText("아니에요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  await tapSquare(page, "a1", false);
  await expect(status).toContainText("정답이에요!");
  await expect(
    page.getByText("흑 킹을 a1로 옮기면, 백이 Qxc2를 두는 순간", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "b1·b3·c3은 승급 칸도 구석도 아닌 폰 곁이라 스테일메이트를 노리지 못해 져요.",
    ),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-dd-corner-solved.png"),
    fullPage: true,
  });

  // 둘째 문제: 백 폰 c7·백 킹 d6 앞에서 흑 킹(b8)을 어디로 옮기면 비기나. 구석(a8)은 틀리고 승급 칸(c8)이 정답
  await page.getByRole("button", { name: "다음 문제" }).click();
  await expect(status).toHaveText(question);
  await tapSquare(page, "a8", false);
  await expect(status).toContainText("아니에요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  await tapSquare(page, "c8", false);
  await expect(status).toContainText("정답이에요!");
  await expect(
    page.getByText("흑 킹을 c8로 옮기면, 백이 Kc6을 두는 순간", {
      exact: false,
    }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-dd-promo-solved.png"),
    fullPage: true,
  });
});

test("체스 수 배우기: 퀸 대 폰 문제는 설명 세 쪽 뒤 이기나 비기나를 고르고, 맞히면 폰 세로줄과 내 킹 자리로 해설한다", async ({
  page,
}, info) => {
  await page.goto("/chess");
  await page.getByRole("button", { name: /체스 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await studyUnit(page, "종반");
  await page
    .getByRole("region", { name: "퀸 대 폰: 이기나 비기나" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  const pages = page.getByRole("region", { name: "설명" });
  await expect(pages.getByRole("heading")).toHaveText("폰 세로줄로 가르기");
  await expect(
    page.getByText("퀸 대 폰: 이기나 비기나 설명 1/3"),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-qp-judge-page.png"),
    fullPage: true,
  });
  for (let i = 1; i < 3; i++)
    await page.getByRole("button", { name: "다음" }).click();
  await expect(pages.getByRole("heading")).toHaveText("내 킹이 가까우면");
  await page.getByRole("button", { name: "퀴즈 시작" }).click();

  const status = page.getByRole("status");
  await expect(status).toHaveText("백 차례예요. 백이 이기나요, 비기나요?");
  // 첫 문제는 e2 가운데 폰(내 킹 a8이 멀어도 이김). 비김을 고르면 틀리고 판정 기준을 다시 보인다
  await page.getByRole("button", { name: "비김", exact: true }).click();
  await expect(status).toContainText("아니에요.");
  await expect(
    page.getByText("가운데 폰과 나이트 폰은 내 킹이 멀어도 이겨요."),
  ).toBeVisible();
  await page.getByRole("button", { name: "다시 하기" }).click();
  await page.getByRole("button", { name: "백이 이김", exact: true }).click();
  await expect(status).toContainText("정답이에요!");
  await expect(page.getByText("e2 폰은 가운데 폰이에요.")).toBeVisible();
  await page.screenshot({
    path: info.outputPath("chess-qp-judge-solved.png"),
    fullPage: true,
  });
});
