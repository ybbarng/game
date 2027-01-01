import {
  captureMoves,
  groupOf,
  ladderMoves,
  step as playStep,
  pointAt,
  pointName,
  solveEndgame,
} from "@game/baduk-engine";

import { BADUK_PUZZLE_SETS, type BadukPuzzle } from "../src/baduk/puzzles";
import { eyesQuestions } from "../src/baduk/race-eyes-quiz";
import {
  defenseFor,
  endgameArea,
  judgeEyesMove,
  puzzleState,
  raceProblem,
  spotMoveOf,
  spotsOf,
  targetOf,
  targetsOf,
} from "../src/baduk/study";
import { BADUK_LESSONS } from "../src/baduk/tutorial";
import { expectSeatFits } from "./board-seat-fit";
import { useTestSpeed } from "./fast";
import { slowCpu, stopFrames, watchFrames } from "./frames";
import { setSize } from "./set-size";
import { replied } from "./study-reply";
import {
  endHeld,
  expect,
  holdClock,
  leaveOnline,
  type Page,
  ready,
  test,
} from "./test";
import {
  everyPixel,
  linesBreakAtSpaces,
  middotSplits,
  openBracketSplits,
} from "./word-wrap";

/** 이름이 `title`인 문제 묶음의 문제 수 */
const puzzleCount = (title: string) =>
  setSize(BADUK_PUZZLE_SETS, title, (s) => s.puzzles);
/** 묶음에서 한 문제만 빼고 모두의 번호. 판을 바꾸면 번호가 바뀌어 차례로 만들지 않는다 */
const idsExcept = (title: string, left: string) => {
  const ids = BADUK_PUZZLE_SETS.find((s) => s.title === title)?.puzzles.map(
    (p) => p.id,
  );
  if (!ids?.includes(left)) throw new Error(`${title}에 ${left}가 없다`);
  return ids.filter((id) => id !== left);
};

/** 9줄 판과 가장자리 여백(BadukBoard의 BADUK_PAD) */
const SIZE = 9;
const PAD = 1;
const VIEW = SIZE - 1 + PAD * 2;
const COLUMNS = "ABCDEFGHJ";

const board = (page: Page) => page.getByRole("img", { name: /바둑판/ });
const stones = (page: Page) => page.locator("[data-stone]");

/** 자리 이름("E5")을 누른다. 손가락은 한 번 겨누고 다시 눌러 둔다 */
async function placeAt(page: Page, name: string, touch: boolean) {
  const box = await board(page).boundingBox();
  if (!box) throw new Error("판이 안 보인다");
  const unit = box.width / VIEW;
  const x = COLUMNS.indexOf(name[0] as string);
  const y = SIZE - Number(name.slice(1));
  const px = box.x + (x + PAD) * unit;
  const py = box.y + (y + PAD) * unit;
  if (touch) {
    await page.touchscreen.tap(px, py);
    // 처음 누르면 겨누기만 한다(다시 누르거나 대국 화면의 「여기 두기」로 둔다)
    await expect(board(page)).toHaveAttribute("data-aim", String(y * SIZE + x));
    await page.touchscreen.tap(px, py);
  } else await page.mouse.click(px, py);
}

/** 자리 이름("E5")의 판 자리 번호 */
const indexOfName = (name: string) =>
  (SIZE - Number(name.slice(1))) * SIZE + COLUMNS.indexOf(name[0] as string);

/** 자리 이름("E5")을 한 번 누른다(마우스는 클릭, 손가락은 탭) */
async function pressPoint(page: Page, name: string, touch: boolean) {
  const box = await board(page).boundingBox();
  if (!box) throw new Error("판이 안 보인다");
  const unit = box.width / VIEW;
  const px = box.x + (COLUMNS.indexOf(name[0] as string) + PAD) * unit;
  const py = box.y + (SIZE - Number(name.slice(1)) + PAD) * unit;
  if (touch) await page.touchscreen.tap(px, py);
  else await page.mouse.click(px, py);
}

/** 자리 이름("E5")을 둔다. 손가락은 그 자리를 이미 겨눴으면(정답 보기가 보인 자리) 한 번, 아니면 겨누고 다시 눌러 둔다 */
async function placeAimed(page: Page, name: string, touch: boolean) {
  const aimed = await board(page).getAttribute("data-aim");
  if (!touch || aimed !== String(indexOfName(name)))
    return placeAt(page, name, touch);
  await pressPoint(page, name, touch);
}

/** 빈 자리 하나에 내 돌을 둔다 */
async function playOne(page: Page, touch: boolean, stone = "black") {
  for (const name of ["E5", "C3", "G7", "C7", "G3", "E3", "E7", "C5", "G5"]) {
    if ((await page.locator(`[data-point="${name}"]`).count()) > 0) continue;
    await placeAt(page, name, touch);
    await expect(
      page.locator(`[data-point="${name}"][data-stone="${stone}"]`),
    ).toHaveCount(1);
    return name;
  }
  throw new Error("둘 곳이 없다");
}

/** 첫 화면 → 옵션에서 9줄·컴퓨터(고르면)·흑을 고르고 → 나홀로 바둑 */
async function startSolo(page: Page, level?: string) {
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  // 기본은 19줄이다. 시험은 짧게 9줄로 둔다.
  await page.getByRole("button", { name: "9줄", exact: true }).click();
  if (level) await page.getByRole("button", { name: level }).click();
  await page.getByRole("button", { name: "흑(먼저)" }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 바둑/ }).click();
}

test.beforeEach(async ({ page, context }) => {
  await useTestSpeed(context);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
  });
});

test("바둑: 게임 목록에서 들어가 두고, 새로고침 뒤 이어 두고, 무르고 기권한다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.install();
  await page.goto("/");
  await page.getByRole("link", { name: /바둑/ }).first().click();
  await expect(page).toHaveURL(/\/baduk$/);
  await expect(page.getByRole("heading", { name: "바둑" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("baduk-home.png") });
  await startSolo(page, "입문");

  await expect(page.getByRole("status")).toContainText("내 차례");
  await expect(stones(page)).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await page.screenshot({ path: info.outputPath("baduk-start.png") });

  // 한 수 두면 컴퓨터가 답하고 다시 내 차례.
  await playOne(page, touch);
  await expect(page.getByRole("status")).toContainText("내 차례", {
    timeout: 15_000,
  });
  await expect(stones(page)).toHaveCount(2);

  // 새로고침해도 이어 둘 수 있다.
  await page.reload();
  await page.getByRole("button", { name: /이어하기/ }).click();
  await expect(stones(page)).toHaveCount(2);
  await expect(page.getByRole("status")).toContainText("내 차례");

  // 키보드로 겨누면 상태 줄에 자리가 보이고, 확정 단추 「여기 두기」로 둔다.
  // 처음 화살표는 가운데(E5)를 겨누고, 왼쪽·아래로 넷씩 가면 구석 A1이다(입문 컴퓨터가 두 수 만에 두지 않는 자리).
  await board(page).focus();
  for (const key of [
    "ArrowDown",
    ...Array(4).fill("ArrowLeft"),
    ...Array(4).fill("ArrowDown"),
  ])
    await page.keyboard.press(key);
  await expect(page.getByRole("status")).toHaveText("내 차례 · A1");
  // 화면 읽기 도구에는 판이 자리와 놓인 것을 알리고, 상태 줄은 같은 자리를 또 읽지 않는다.
  await expect(page.locator("[data-voice=cursor]")).toHaveText("A1, 빈자리");
  await expect(page.getByRole("status")).toHaveAttribute("aria-live", "off");
  await page.getByRole("button", { name: "여기 두기" }).click();
  await expect(page.getByRole("status")).toContainText("내 차례", {
    timeout: 15_000,
  });
  await expect(stones(page)).toHaveCount(4);
  // 「세어 보기」는 켜고 끄는 스위치다.
  const counting = page.getByRole("switch", { name: "세어 보기" });
  await expect(counting).toHaveAttribute("aria-checked", "false");
  await counting.click();
  await expect(counting).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText(/지금 세면 흑/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("baduk-play.png") });
  await counting.click();
  await expect(counting).toHaveAttribute("aria-checked", "false");
  await expect(page.getByText(/지금 세면 흑/)).toHaveCount(0);

  await page.getByRole("button", { name: "무르기" }).click();
  await expect(stones(page)).toHaveCount(2);
  await expect(page.getByRole("status")).toContainText("내 차례");

  // 힌트는 컴퓨터가 고른 자리에 초록 고리를 두고 그 자리를 겨눈다.
  await page.getByRole("button", { name: "힌트" }).click();
  await expect(page.locator("[data-hint]")).toHaveCount(1);
  await expect(page.getByRole("status")).toContainText("힌트: 초록 고리");
  await page.screenshot({ path: info.outputPath("baduk-hint.png") });

  await page.getByRole("button", { name: "기권" }).click();
  // 기권은 한 번 더 묻는다. 「계속하기」면 판이 그대로다.
  await page.getByRole("button", { name: "계속하기" }).click();
  await expect(page.getByRole("button", { name: "쉬기" })).toBeVisible();
  await expect(stones(page)).toHaveCount(2);
  await page.getByRole("button", { name: "기권" }).click();
  await endHeld(page, () =>
    page.getByRole("button", { name: "기권하기" }).click(),
  );
  await expect(page.locator('[data-result-banner="lose"]')).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("기권했어요.");
  await page.screenshot({ path: info.outputPath("baduk-end.png") });

  // 다 끝난 게임은 이어하기에 남지 않는다.
  await page.getByRole("button", { name: "처음으로" }).click();
  await expect(page.getByRole("button", { name: /나홀로 바둑/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test(
  "바둑: 둘이 이어 쉬면 판 위 그대로 세어 끝난다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 세기는 화면 크기와 상관없다
    await page.goto("/baduk");
    await startSolo(page);
    await playOne(page, false);
    await expect(page.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    // 컴퓨터가 쉬면 따라 쉬고, 아니면 내가 먼저 쉰다. 어느 쪽이든 결국 둘이 이어 쉰다.
    const over = page.getByRole("button", { name: "다시 하기" });
    const pass = page.getByRole("button", { name: "쉬기" });
    for (let i = 0; i < 80; i++) {
      // 판이 끝났거나 내 차례가 올 때까지 기다린다.
      await expect(over.or(pass)).toBeVisible({ timeout: 15_000 });
      if (await over.isVisible()) break;
      await pass.click();
      await expect(pass).toBeHidden();
    }
    await expect(page.getByRole("status")).toContainText("세어 보니");
    await expect(page.getByText(/흑 \d+ : 백 [\d.]+/).first()).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-count.png") });
  },
);

test(
  "바둑 배우기: 첫 단원 미션을 틀렸다가 다시 해서 백 한 점을 따낸다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await expect(page.getByText(`0/${BADUK_LESSONS.length}`)).toBeVisible();
    await page.getByRole("button", { name: /바둑은 어떤 게임/ }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    // 둘째 설명(활로와 따내기)에는 판 그림이 있다.
    await expect(board(page)).toBeVisible();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByRole("button", { name: "그 돌의 활로를 모두 막았을 때" })
      .click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(stones(page)).toHaveCount(4);
    // 활로가 하나 남은 백 E5에 단수 표시(빨간 테두리)가 있다.
    await expect(page.locator("[data-atari]")).toHaveCount(1);
    await expect(page.locator('[data-atari="E5"]')).toHaveCount(1);
    await placeAt(page, "A1", touch);
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    await expect(stones(page)).toHaveCount(4);
    await page.screenshot({ path: info.outputPath("baduk-mission.png") });
    await placeAt(page, "E4", touch);
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
  },
);

test(
  "바둑 배우기: 「위·아래·왼쪽·오른쪽」의 가운뎃점과 「활로(숨 쉴 곳)」의 여는 괄호는 앞 낱말과 다른 줄로 떨어지지 않는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 글은 모든 게임이 공통 RichText로 그린다. 글 폭을 바꿔 가며 재므로 화면 크기 하나로 본다
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /바둑은 어떤 게임/ }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    const line = page.locator("p", { hasText: "왼쪽·오른쪽의 빈 점을" });
    await expect(line).toHaveCount(1);
    const seen = await middotSplits(line, everyPixel(120, 400));
    expect(seen.checked, "「·」 자리를 하나도 재지 않았다").toBeGreaterThan(0);
    expect(seen.split).toEqual([]);
    // 「·」 뒤는 줄바꿈 자리로 남아 「위·아래·왼쪽·오른쪽의」가 좁은 폭에서도 넘치지 않는다
    expect(
      seen.after,
      "「·」 뒤에서 한 번도 줄이 바뀌지 않았다",
    ).toBeGreaterThan(0);
    // 「활로 / (숨 쉴 곳)라고」처럼 풀이 괄호가 앞 낱말과 갈리지 않는다
    const open = await openBracketSplits(line, everyPixel(120, 400));
    expect(open.checked, "여는 괄호 자리를 하나도 재지 않았다").toBeGreaterThan(
      0,
    );
    expect(open.split).toEqual([]);
    await line.evaluate((el) => {
      (el as HTMLElement).style.maxWidth = "160px";
    });
    await page.screenshot({ path: info.outputPath("baduk-middot.png") });
  },
);

test(
  "바둑: 방장이 방을 만들고 친구가 링크로 들어와 두고, 둘이 쉬어 세고, 판 끝 검증을 통과한다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest])
      p.on("pageerror", (e) => errors.push(e.message));

    await host.goto("/baduk?net=local");
    await ready(host);
    await host.getByRole("button", { name: "옵션" }).click();
    await host.getByRole("button", { name: "9줄", exact: true }).click();
    await host.getByRole("button", { name: "처음으로" }).click();
    await host.getByRole("button", { name: /다함께 바둑/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    expect(link).toContain("/baduk");

    await guest.goto(link);
    await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();
    await expect(board(guest)).toBeVisible();
    await expect(board(host)).toBeVisible();

    const black = (await host.getByText("나는 흑").count()) > 0 ? host : guest;
    const white = black === host ? guest : host;
    await expect(black.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    await playOne(black, false);
    await expect(white.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    await expect(white.locator('[data-point="E5"]')).toHaveCount(1);
    // 백이 쉬고 흑도 쉬면 판 위 그대로 센다: 흑 81 : 백 7.5
    await white.getByRole("button", { name: "쉬기" }).click();
    await expect(black.getByRole("status")).toContainText("상대가 쉬었어요", {
      timeout: 15_000,
    });
    await black.getByRole("button", { name: "쉬기" }).click();
    await expect(black.getByRole("status")).toHaveText("세어 보니 이겼어요!");
    await expect(white.getByRole("status")).toHaveText("세어 보니 졌어요.", {
      timeout: 15_000,
    });
    await expect(white.getByText("흑 81 : 백 7.5").first()).toBeVisible();
    await white.screenshot({ path: info.outputPath("baduk-online.png") });

    // 방장이 나가면 기록이 공개되고, 참가자가 처음부터 다시 둬 보며 확인한다.
    await leaveOnline(host, "← 바둑");
    await expect(guest.getByText(/검증.*문제없음/)).toBeVisible({
      timeout: 10_000,
    });
    expect(errors).toEqual([]);
  },
);

test(
  "바둑: 초읽기에 든 상대가 끊겨도 좁은 휴대폰의 자리 판에서 이름이 보이고 글이 겹치지 않는다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    await expectSeatFits(
      context,
      info,
      "/baduk",
      "바둑",
      async (host, guest) => {
        const mine = host.locator('[data-seat="me"][data-turn]');
        const theirs = host.locator('[data-seat="opponent"][data-turn]');
        await expect(mine.or(theirs)).toHaveCount(1);
        // 판 한가운데에 둔다
        if (await mine.count()) await board(host).click();
        await expect(guest.getByRole("status")).toContainText("내 차례");
      },
    );
  },
);

test(
  "바둑: 끝낸 판은 내 기록에 쌓이고 복기에서 한 수씩 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 기록은 화면 크기와 상관없다
    await page.goto("/baduk");
    await startSolo(page);
    await playOne(page, false);
    await expect(page.getByRole("status")).toContainText("내 차례", {
      timeout: 15_000,
    });
    await page.getByRole("button", { name: "기권" }).click();
    await page.getByRole("button", { name: "기권하기" }).click();
    await expect(page.getByRole("status")).toHaveText("기권했어요.");
    // 복기 기록이 실제로 쓰인 뒤에 떠난다.
    await page.waitForFunction(
      () =>
        new Promise<boolean>((resolve) => {
          const open = indexedDB.open("mighty-review", 1);
          open.onsuccess = () => {
            const db = open.result;
            if (!db.objectStoreNames.contains("games")) {
              db.close();
              resolve(false);
              return;
            }
            const all = db.transaction("games").objectStore("games").getAll();
            all.onsuccess = () => {
              db.close();
              resolve(
                (all.result as { game: string; over: boolean }[]).some(
                  (g) => g.game === "baduk" && g.over,
                ),
              );
            };
          };
          open.onerror = () => resolve(false);
        }),
    );

    await page.goto("/profile?game=baduk");
    await expect(page.getByRole("tab", { name: "⚫ 바둑" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByText("0승 1패")).toBeVisible();

    await page.goto("/review");
    await page.getByRole("button", { name: /⚫ 바둑 · 혼자/ }).click();
    await page.getByRole("button", { name: "처음" }).click();
    await expect(stones(page)).toHaveCount(0);
    await expect(page.getByText(/다음 수: /)).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "한 수 앞으로" }).click();
    await expect(stones(page)).toHaveCount(1);
    await page.screenshot({ path: info.outputPath("baduk-review.png") });
  },
);

test(
  "바둑 개인 시간: 시계가 가고, 다 쓰면 시간패다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 시계는 화면 크기와 상관없다
    await page.clock.install();
    await page.goto("/baduk");
    await ready(page);
    await page.getByRole("button", { name: "옵션" }).click();
    await page.getByRole("button", { name: "빠른 3분" }).click();
    await page.getByRole("button", { name: "흑(먼저)" }).click();
    await page.getByRole("button", { name: "처음으로" }).click();
    await page.getByRole("button", { name: /나홀로 바둑/ }).click();
    await expect(page.locator('[data-seat="me"] [data-clock]')).toHaveText(
      "3:00",
    );
    await page.clock.runFor(270_001);
    await expect(page.getByRole("status")).toHaveText("시간이 다 돼 졌어요.");
    await page.screenshot({ path: info.outputPath("baduk-time.png") });
  },
);

test(
  "바둑 수 배우기: 단수 방향을 틀렸다 다시 풀고, 축으로 몰아 따내고, 급소로 잡는다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 문제 풀이 진행은 크기와 상관없다(공통 문제 화면의 배치는 장기 외통 문제가 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await openStudyUnit(page, "basics");
    const atari = page.getByRole("region", { name: "단수 방향" });
    const total = puzzleCount("단수 방향");
    await expect(atari.getByText(`0/${total}`)).toBeVisible();
    await atari.getByRole("button", { name: "풀기 시작" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "두 번 두어 △ 백 돌을 따내세요.",
    );

    // G1에서 단수 치면 백이 F2로 뻗어 활로가 는다.
    await placeAt(page, "G1", touch);
    await expect(page.getByRole("status")).toHaveText(
      "그 수로는 두 번 안에 따낼 수 없어요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();

    // 정답: F2에서 단수 → 백이 받고(달아날 곳이 없어 쉰다) → 따낸다.
    // 힌트는 F2를 겨눠 두고, 대국 화면처럼 「여기 두기」로 둔다.
    await page.getByRole("button", { name: "힌트" }).click();
    await page.getByRole("button", { name: "여기 두기" }).click();
    await expect(page.getByRole("status")).toHaveText("계속 몰아 따내세요.", {
      timeout: 10_000,
    });
    await placeAt(page, "G1", touch);
    await expect(page.getByRole("status")).toHaveText("따냈어요!");
    await expect(page.getByText(/번 만에 백 돌/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-atari.png") });
    await page.getByRole("button", { name: "← 목록" }).click();
    await expect(atari.getByText(`1/${total}`)).toBeVisible();

    // 축: 계속 단수로 몰아 따낸다(백은 늘 같은 수로 버틴다).
    await switchStudyUnit(page, "tactics");
    await page
      .getByRole("region", { name: "축", exact: true })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    for (const name of ["C3", "C6", "B6", "A6"]) {
      await placeAt(page, name, touch);
      await expect(page.getByRole("status")).toHaveText("계속 몰아 따내세요.", {
        timeout: 10_000,
      });
    }
    await placeAt(page, "A3", touch);
    await expect(page.getByRole("status")).toHaveText("따냈어요!");
    await page.screenshot({ path: info.outputPath("baduk-ladder.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 눈 빼앗기: 귀의 곧은 세 집은 가운데가 급소다.
    await switchStudyUnit(page, "basics");
    await page
      .getByRole("region", { name: "눈 빼앗기" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(page.getByRole("status")).toHaveText("△ 백 무리를 잡으세요.");
    await placeAt(page, "A8", touch);
    await expect(page.getByRole("status")).toHaveText("잡았어요!");
    await expect(page.getByText(/급소/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-kill.png") });
  },
);

test("바둑 수 배우기 단원 목록: 여섯 단원이 배우는 차례로 있고 잠그지 않으며, 중반 단원의 수상전은 공동 공배가 아닌 바깥 공배로 푼다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  const units = page.locator("[data-unit]");
  await expect(units).toHaveCount(6);
  expect(
    await units.evaluateAll((els) =>
      els.map((e) => (e as HTMLElement).dataset.unit),
    ),
  ).toEqual(["basics", "tactics", "fuseki", "joseki", "middle", "endgame"]);
  // 안 마친 맨 앞 단원만 눈에 띄게, 나머지도 열린다
  await expect(page.locator('[data-unit-state="next"]')).toHaveCount(1);
  await expect(page.locator('[data-unit="basics"]')).toHaveAttribute(
    "data-unit-state",
    "next",
  );
  await page.screenshot({ path: info.outputPath("baduk-units.png") });

  await openStudyUnit(page, "middle");
  await expect(
    page.getByRole("heading", { level: 1, name: "중반: 싸움" }),
  ).toBeVisible();
  const race = page.getByRole("region", { name: "수상전", exact: true });
  await race.getByRole("button", { name: "풀기 시작" }).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText("수상전이에요. △ 백 무리를 먼저 따내세요.");
  // 공동 공배 C1을 먼저 메우면 흑 공배도 줄어 진다
  await placeAt(page, "C1", touch);
  await expect(status).toHaveText("그 수로는 백이 먼저 흑 무리를 따내요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  // 백 무리에만 붙은 바깥 공배 E2
  await placeAt(page, "E2", touch);
  await expect(status).toHaveText("수상전에서 이겼어요!");
  await expect(page.getByText(/공동 공배라, 메우면 흑 공배도/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("baduk-race.png") });
  await page.getByRole("button", { name: "← 목록" }).click();
  await expect(race.getByText(`1/${puzzleCount("수상전")}`)).toBeVisible();
  await page.getByRole("button", { name: "처음으로" }).click();
  await expect(page.locator('[data-unit="middle"]')).toHaveAttribute(
    "data-unit-state",
    "open",
  );
});

/** 양단수 문제에서 백이 화면과 같이 한쪽을 살린 뒤 흑이 따낼 자리(남은 쪽의 하나뿐인 활로) */
function doubleAtariFinish(id: string): string {
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === id,
  ) as BadukPuzzle;
  const mine = playStep(puzzleState(p), 0, {
    type: "place",
    at: pointAt(p.solution, SIZE),
  });
  if (!mine.ok) throw new Error(mine.error);
  const theirs = playStep(mine.state, 1, defenseFor(p, mine.state, 0));
  if (!theirs.ok) throw new Error(theirs.error);
  const after = theirs.state.board;
  for (const t of targetsOf(p)) {
    const libs = after[t] === 2 ? groupOf(after, t).liberties : [];
    if (libs.length === 1) return pointName(libs[0] as number, SIZE);
  }
  throw new Error("단수인 무리가 없다");
}

test("바둑 수 배우기 양단수(수읽기와 맥): 한쪽만 단수를 치면 틀리고, 두 백 무리 사이에 두면 백이 한쪽을 살린 뒤 남은 쪽을 따낸다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "tactics");
  const set = page.getByRole("region", { name: "양단수" });
  await expect(set.getByText(/양단수라고 해요/)).toBeVisible();
  await set.getByRole("button", { name: "풀기 시작" }).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "양단수로 두 번 안에 △ 백 돌 가운데 하나를 따내세요.",
  );
  // △ 표시가 두 무리 모두에
  await expect(board(page).locator("text", { hasText: "△" })).toHaveCount(2);
  await page.screenshot({ path: info.outputPath("baduk-double-atari.png") });
  // E4 한쪽만 단수(F4)
  await placeAt(page, "F4", touch);
  await expect(status).toHaveText("그 수로는 두 번 안에 따낼 수 없어요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  await placeAt(page, "E3", touch);
  await expect(status).toHaveText("백이 한쪽을 살렸어요. 남은 쪽을 따내세요.");
  await placeAt(page, doubleAtariFinish("double-atari-1"), touch);
  await expect(status).toHaveText("따냈어요!");
  await expect(page.getByText(/둘 다 단수가 돼요/)).toBeVisible();
  await expect(page.getByText(/남은 쪽 .* 따냈어요/)).toBeVisible();
  await page.screenshot({
    path: info.outputPath("baduk-double-atari-solved.png"),
    fullPage: true,
  });
});

test("바둑 수 배우기 수상전 응용(중반): 길목 H2를 막은 뒤 공동 공배 E1을 먼저 메우면 틀리고, 바깥 공배 G1 뒤 E1로 끝까지 두어 따낸다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "middle");
  const set = page.getByRole("region", { name: "수상전 응용" });
  await expect(set.getByText(/수 늘리기라고 해요/)).toBeVisible();
  await set.getByRole("button", { name: "풀기 시작" }).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText("수상전을 끝까지 두어 △ 백 무리를 따내세요.");
  await page.screenshot({ path: info.outputPath("baduk-race-apply.png") });
  const follow = "백이 흑 공배를 메웠어요. 계속 두어 △ 백 무리를 따내세요.";
  // 길목 H2를 막으면 백이 흑 공배를 메운다. 그다음 공동 공배 E1을 먼저 메우면 진다
  await placeAt(page, "H2", touch);
  await expect(status).toHaveText(follow);
  await placeAt(page, "E1", touch);
  await expect(status).toHaveText("그 수로는 백이 먼저 흑 무리를 따내요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  await placeAt(page, "H2", touch);
  await expect(status).toHaveText(follow);
  await placeAt(page, "G1", touch);
  await expect(status).toHaveText(follow);
  await placeAt(page, "E1", touch);
  await expect(status).toHaveText("수상전을 끝까지 두어 이겼어요!");
  await expect(
    page.getByText(/H2는 백이 넓은 빈 곳으로 나갈 길목/),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("baduk-race-apply-solved.png"),
    fullPage: true,
  });
});

test("바둑 수 배우기 수상전 응용 8번: 메운 돌이 스스로 단수가 되는 바깥 공배를 먼저 메우면 그 까닭을 알린다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  // 1~7번을 푼 기록을 넣어 「이어 풀기」가 8번을 연다
  await page.goto("/baduk");
  await page.evaluate(
    (value) => {
      localStorage.setItem("baduk-study", value);
    },
    JSON.stringify({
      state: {
        records: Object.fromEntries(
          idsExcept("수상전 응용", "race-apply-8").map((id) => [
            id,
            { solvedAt: Date.now(), misses: 0 },
          ]),
        ),
      },
      version: 0,
    }),
  );
  await page.reload();
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "middle");
  await page
    .getByRole("region", { name: "수상전 응용" })
    .getByRole("button", { name: "이어 풀기" })
    .click();
  await expect(
    page.getByText(`수상전 응용 8/${puzzleCount("수상전 응용")}`),
  ).toBeVisible();
  const status = page.getByRole("status");
  await placeAt(page, "G3", touch);
  await expect(status).toHaveText(
    "백이 흑 공배를 메웠어요. 계속 두어 △ 백 무리를 따내세요.",
  );
  // J3을 J2보다 먼저 메우면 J3 흑 돌이 단수가 된다(흑이 이기더라도 틀린 수)
  await placeAt(page, "J3", touch);
  await expect(status).toHaveText(
    "그 자리를 지금 메우면 메운 흑 돌이 단수가 되어 백이 따낼 수 있어요.",
  );
  await page.screenshot({
    path: info.outputPath("baduk-race-apply-self-atari.png"),
  });
});

/** 유가무가·큰 눈 문제의 판단 물음 셋(묶음 차례로 보기를 만든다) */
function raceEyesQuestions(id: string) {
  const set = BADUK_PUZZLE_SETS.find((s) => s.id === "race-eyes");
  const p = set?.puzzles.find((q) => q.id === id);
  if (p?.kind !== "race" || !p.eyes)
    throw new Error(`${id}: 판단 문제가 아니다`);
  return eyesQuestions({ ...p, eyes: p.eyes }, set?.puzzles ?? []);
}

/** 유가무가·큰 눈 끝까지 두기: 판정이 맞다고 하는 수 가운데 정한 자리 차례로 첫 것을 두어 따낸 흑 수 */
function raceEyesLine(id: string): string[] {
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === id,
  );
  if (p?.kind !== "race") throw new Error(`${id}: 수상전이 아니다`);
  let state = puzzleState(p);
  const line: string[] = [];
  for (let i = 0; i < 30; i++) {
    const move = raceProblem(p).area.find(
      (m) =>
        state.board[m] === 0 &&
        judgeEyesMove(p, state, m, i).verdict !== "wrong",
    );
    if (move === undefined) throw new Error(`${id}: ${i + 1}수째 둘 수가 없다`);
    line.push(pointName(move, SIZE));
    if (judgeEyesMove(p, state, move, i).verdict === "solved") return line;
    const mine = playStep(state, 0, { type: "place", at: move });
    if (!mine.ok) throw new Error(mine.error);
    const theirs = playStep(mine.state, 1, defenseFor(p, mine.state, i));
    if (!theirs.ok) throw new Error(theirs.error);
    state = theirs.state;
  }
  throw new Error(`${id}: 30수 안에 따내지 못했다`);
}

/** 판단 물음 하나의 보기 단추(같은 보기 글이 다른 물음에도 있어 물음 줄로 좁힌다) */
const quizOption = (page: Page, question: string, option: string) =>
  page
    .locator("p", { hasText: question })
    .locator("xpath=..")
    .getByRole("button", { name: option, exact: true });

test("바둑 수 배우기 유가무가·큰 눈(중반): 수를 세어 판단을 맞힌 뒤 흑이 따내는 판은 끝까지 두고, 백이 따내는 판은 판단으로 푼다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "middle");
  const set = page.getByRole("region", { name: "유가무가·큰 눈" });
  await expect(set.getByText(/유가무가라고 해요/)).toBeVisible();
  await set.getByRole("button", { name: "풀기 시작" }).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "흑이 먼저 둘 때 □ 흑 무리와 △ 백 무리의 수를 세고, 누가 먼저 따낼지 골라요.",
  );
  await page.screenshot({ path: info.outputPath("baduk-race-eyes.png") });
  // 1번: 물음은 차례로 열린다. 흑 수를 맞혀야 백 수가, 백 수를 맞혀야 누가 따내나가 보인다
  const first = raceEyesQuestions("race-eyes-9");
  const [blackQ, whiteQ, winnerQ] = first;
  if (!blackQ || !whiteQ || !winnerQ) throw new Error("물음이 셋이 아니다");
  await expect(page.locator("p", { hasText: whiteQ.q })).toHaveCount(0);
  await quizOption(
    page,
    blackQ.q,
    blackQ.options[blackQ.answer] as string,
  ).click();
  // 백 수를 유가무가를 모르고 센 값(공동 공배를 더한 4수)으로 고르면 틀리고, 틀림이 기록에 남는다
  await quizOption(page, whiteQ.q, "4수").click();
  await expect(page.getByText("다시 세어 봐요.")).toBeVisible();
  await expect(page.locator("p", { hasText: winnerQ.q })).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("baduk-study") ?? "{}").state
            ?.records?.["race-eyes-9"]?.misses,
      ),
    )
    .toBe(1);
  for (const q of [whiteQ, winnerQ])
    await quizOption(page, q.q, q.options[q.answer] as string).click();
  await expect(status).toHaveText(
    "판단대로 흑이 먼저 따내요. 끝까지 두어 △ 백 무리를 따내세요.",
  );
  const line = raceEyesLine("race-eyes-9");
  for (const [i, move] of line.entries()) {
    await placeAt(page, move, touch);
    await expect(status).toHaveText(
      i === line.length - 1
        ? "수상전을 끝까지 두어 이겼어요!"
        : "백이 받았어요. 계속 두어 △ 백 무리를 따내세요.",
    );
  }
  await expect(page.getByText(/유가무가를 모르고 공동 공배/)).toBeVisible();
  await page.screenshot({
    path: info.outputPath("baduk-race-eyes-solved.png"),
    fullPage: true,
  });
  // 2번: 백이 따내는 판은 판단을 맞히면 푼 것이다
  await page.getByRole("button", { name: "다음 문제" }).click();
  await expect(
    page.getByText(`유가무가·큰 눈 2/${puzzleCount("유가무가·큰 눈")}`),
  ).toBeVisible();
  for (const q of raceEyesQuestions("race-eyes-2"))
    await quizOption(page, q.q, q.options[q.answer] as string).click();
  await expect(status).toHaveText("수를 바르게 세어 판단했어요!");
  await expect(page.getByText(/흑이 먼저 두어도 흑 수가/)).toBeVisible();
  await page.screenshot({
    path: info.outputPath("baduk-race-eyes-judged.png"),
    fullPage: true,
  });
});

test("바둑 수 배우기 유가무가·큰 눈 7번: 판단을 맞힌 뒤 「정답 보기」가 두는 첫 수(백 큰 눈 안)로 끝까지 두어 따낸다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  // 1~6번을 푼 기록을 넣어 「이어 풀기」가 다섯째로 보이는 7번을 연다
  await page.goto("/baduk");
  await page.evaluate(
    (value) => {
      localStorage.setItem("baduk-study", value);
    },
    JSON.stringify({
      state: {
        records: Object.fromEntries(
          idsExcept("유가무가·큰 눈", "race-eyes-7").map((id) => [
            id,
            { solvedAt: Date.now(), misses: 0 },
          ]),
        ),
      },
      version: 0,
    }),
  );
  await page.reload();
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "middle");
  await page
    .getByRole("region", { name: "유가무가·큰 눈" })
    .getByRole("button", { name: "이어 풀기" })
    .click();
  await expect(
    page.getByText(`유가무가·큰 눈 5/${puzzleCount("유가무가·큰 눈")}`),
  ).toBeVisible();
  for (const q of raceEyesQuestions("race-eyes-7"))
    await quizOption(page, q.q, q.options[q.answer] as string).click();
  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "판단대로 흑이 먼저 따내요. 끝까지 두어 △ 백 무리를 따내세요.",
  );
  // 정답 보기가 겨눈 수를 「여기 두기」로 그대로 둔다(지는 수를 가리키면 여기서 틀린다)
  await page.getByRole("button", { name: "정답 보기" }).click();
  await expect(page.locator("[data-hint]")).toHaveAttribute("data-hint", "E8");
  await page.getByRole("button", { name: "여기 두기" }).click();
  await expect(status).toHaveText(
    "백이 받았어요. 계속 두어 △ 백 무리를 따내세요.",
  );
  // 그 뒤로는 화면이 매 수 고리를 두른 자리를 읽어 둔다
  for (let i = 1; i < 30; i++) {
    const ring = page.locator("[data-hint]");
    await expect(ring).toHaveCount(1);
    const name = (await ring.getAttribute("data-hint")) as string;
    await placeAimed(page, name, touch);
    await expect(status).toHaveText(
      /^(수상전을 끝까지 두어 이겼어요!|백이 받았어요\. 계속 두어 △ 백 무리를 따내세요\.)$/,
    );
    if ((await status.textContent()) === "수상전을 끝까지 두어 이겼어요!")
      break;
  }
  await expect(status).toHaveText("수상전을 끝까지 두어 이겼어요!");
  await page.screenshot({
    path: info.outputPath("baduk-race-eyes-7-solved.png"),
    fullPage: true,
  });
});

test(
  "바둑 수 배우기: 축에서 「정답 보기」를 누르면 백이 받은 뒤에도 매 수 고리를 둘러, 화면만 보고 따라 두어 따내고, 다른 자리는 겨누거나 두지 않는다",
  { tag: "@no-phone-landscape" },
  async ({ page }, info) => {
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await openStudyUnit(page, "tactics");
    await page
      .getByRole("region", { name: "축", exact: true })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    const status = page.getByRole("status");
    await page.getByRole("button", { name: "정답 보기" }).click();
    // 시험은 자리를 미리 알지 않고, 화면에 보인 고리(`data-hint`)를 읽어 둔다
    for (let i = 0; i < 10; i++) {
      const ring = page.locator("[data-hint]");
      await expect(ring).toHaveCount(1, { timeout: 10_000 });
      if (i === 1)
        await page.screenshot({
          path: info.outputPath("baduk-reveal-second.png"),
        });
      const name = (await ring.getAttribute("data-hint")) as string;
      if (i === 1) {
        // 보인 자리가 아닌 빈 자리를 누르거나 화살표로 옮겨도 그 자리를 겨누거나 두지 않는다.
        // 겨눔은 보인 자리에 남고, 「여기 두기」는 보인 자리에 둔다
        let other = "";
        for (const p of ["J9", "A9", "J1", "A1"])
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
        /^(백이 받는 중…|계속 몰아 따내세요\.|따냈어요!)$/,
      );
      if ((await status.textContent()) === "따냈어요!") break;
    }
    await expect(status).toHaveText("따냈어요!");
    await expect(
      page.getByText("정답을 본 뒤 풀었어요. 다음에 다시 풀어 보세요."),
    ).toBeVisible();
  },
);

/** 수 배우기 단원 목록에서 단원 하나를 연다(docs/25 7절 단원 짜임) */
async function openStudyUnit(page: Page, unit: string) {
  await page.locator(`[data-unit="${unit}"]`).click();
}

/** 단원 화면에서 「처음으로」로 단원 목록에 돌아가 다른 단원을 연다 */
async function switchStudyUnit(page: Page, unit: string) {
  await page.getByRole("button", { name: "처음으로" }).click();
  await openStudyUnit(page, unit);
}

/** 19줄 판의 자리("E17")를 누른다. 손가락은 한 번 겨누고 다시 눌러 둔다 */
async function placeAt19(page: Page, name: string, touch: boolean) {
  const size = 19;
  const view = size - 1 + PAD * 2;
  const columns = "ABCDEFGHJKLMNOPQRST";
  const box = await board(page).boundingBox();
  if (!box) throw new Error("판이 안 보인다");
  const unit = box.width / view;
  const px = box.x + (columns.indexOf(name[0] as string) + PAD) * unit;
  const py = box.y + (size - Number(name.slice(1)) + PAD) * unit;
  if (touch) {
    await page.touchscreen.tap(px, py);
    await page.touchscreen.tap(px, py);
  } else await page.mouse.click(px, py);
}

/**
 * 긴 축 문제에서 흑이 둘 수: 화면과 같은 백 응수(`defenseFor`)를 받으며, 축으로 가장 빨리 잡는 단수를 고른다.
 * 화면이 쓰는 규칙 자료를 그대로 읽으니, 자료가 바뀌어도 시험을 고칠 일이 없다
 */
function ladderLine(id: string): string[] {
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === id,
  ) as BadukPuzzle;
  const target = targetOf(p);
  let state = puzzleState(p);
  let move = p.solution;
  const moves: string[] = [];
  for (let i = 0; i < 30; i++) {
    moves.push(move);
    const mine = playStep(state, 0, {
      type: "place",
      at: pointAt(move, SIZE),
    });
    if (!mine.ok) throw new Error(mine.error);
    state = mine.state;
    if (state.board[target] === 0) return moves;
    const theirs = playStep(state, 1, defenseFor(p, state, i));
    if (!theirs.ok) throw new Error(theirs.error);
    state = theirs.state;
    let best: { at: number; n: number } | null = null;
    for (const l of groupOf(state.board, target).liberties) {
      const n = ladderMoves(
        state.board,
        1,
        target,
        l,
        new Set(state.positions),
      );
      if (n !== null && (best === null || n < best.n)) best = { at: l, n };
    }
    if (!best) throw new Error("축이 끊겼다");
    move = pointName(best.at, SIZE);
  }
  throw new Error("따내지 못했다");
}

test(
  "바둑 수 배우기 단원: 패로 버티기를 읽고, 팻감을 써 되따내고, 팻감을 받고, 긴 축을 끝까지 몰고, 삼연성을 따라 둔다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 풀이 진행은 크기와 상관없다(공통 문제·단원 화면의 배치는 다른 시험이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.clock.install();
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await openStudyUnit(page, "middle");

    // 단원: 설명 넷(둘째에서 팻감 그림, 넷째에서 패 잇기 그림) → 퀴즈 셋 → 끝
    const lessons = page.getByRole("region", { name: "단원 읽기" });
    await lessons.getByRole("button", { name: "패로 버티기" }).click();
    await expect(
      page.getByRole("heading", { name: "패를 따인 쪽" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "팻감을 쓴다" }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-lesson-ko.png") });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "패를 잇는 때" }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baduk-lesson-ko-connect.png"),
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByRole("button", { name: /없다\. 먼저 다른 곳에 팻감을/ })
      .click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: /두 점을 살려 받는다/ }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "패를 이어 끝낸다" }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(
      lessons.getByRole("button", { name: "패로 버티기 (끝냄)" }),
    ).toBeVisible();

    // 팻감 쓰기: × 자리는 둘 수 없다 → 팻감 → 백이 받는다 → 되따낸다
    const threat = page.getByRole("region", { name: "팻감 쓰기" });
    await threat.getByRole("button", { name: "풀기 시작" }).click();
    const status = page.getByRole("status");
    await expect(status).toHaveText(
      "× 자리는 지금 되따낼 수 없어요. 팻감을 쓰세요.",
    );
    await holdClock(page);
    await placeAt(page, "E6", touch);
    await expect(page.locator('[data-point="E6"]')).toHaveCount(0);
    await placeAt(page, "J2", touch);
    await replied(
      page,
      "백이 받는 중…",
      "백이 받았어요. 이제 패를 되따내세요.",
    );
    await expect(
      page.locator('[data-point="J5"][data-stone="white"]'),
    ).toHaveCount(1);
    // 백이 받은 뒤에 틀리면 팻감이 아니라 되따낼 자리를 말한다
    await placeAt(page, "A1", touch);
    await expect(status).toHaveText("그 수로는 패를 되따내지 못해요.");
    await expect(
      page.getByText(/× 표시가 있던 자리에 이제 둘 수 있어요/),
    ).toBeVisible();
    await page.getByRole("button", { name: "다시 하기" }).click();
    await placeAt(page, "J2", touch);
    await replied(
      page,
      "백이 받는 중…",
      "백이 받았어요. 이제 패를 되따내세요.",
    );
    await placeAt(page, "E6", touch);
    await expect(status).toHaveText("되따냈어요!");
    await expect(page.getByText(/팻감이에요/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-ko-threat.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 팻감 받기: 노림받은 흑 두 점을 잇는다
    await page
      .getByRole("region", { name: "팻감 받기" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "백이 팻감을 썼어요. △ 흑 돌을 살려 받으세요.",
    );
    await placeAt(page, "A6", touch);
    await expect(status).toHaveText("받았어요!");
    await page.getByRole("button", { name: "← 목록" }).click();

    // 긴 축: 판 끝까지 몬다
    await switchStudyUnit(page, "tactics");
    await page
      .getByRole("region", { name: "긴 축" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    const line = ladderLine("long-ladder-1");
    expect(line.length).toBeGreaterThanOrEqual(10);
    for (const [i, name] of line.entries()) {
      await placeAt(page, name, touch);
      if (i < line.length - 1)
        await replied(page, "백이 받는 중…", "계속 몰아 따내세요.");
    }
    await expect(status).toHaveText("따냈어요!");
    await page.screenshot({ path: info.outputPath("baduk-long-ladder.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 축머리: 첫 문제 그림
    await page
      .getByRole("region", { name: "축머리" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "□ 축머리를 피해 축으로 △ 백 돌을 잡으세요.",
    );
    await page.screenshot({ path: info.outputPath("baduk-breaker.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 포석 따라 두기: 삼연성. 여기는 두 번만 기다리니 시계를 다시 흐르게 한다
    await page.clock.resume();
    await switchStudyUnit(page, "fuseki");
    await page
      .getByRole("region", { name: "포석 따라 두기" })
      .getByRole("button", { name: "삼연성 · 흑" })
      .click();
    await placeAt19(page, "Q16", touch);
    await expect(
      page.locator('[data-point="D4"][data-stone="white"]'),
    ).toHaveCount(1);
    await placeAt19(page, "Q4", touch);
    await expect(
      page.locator('[data-point="D16"][data-stone="white"]'),
    ).toHaveCount(1);
    await placeAt19(page, "Q10", touch);
    await expect(status).toHaveText("수순을 끝까지 두었어요!");
    await page.screenshot({ path: info.outputPath("baduk-fuseki.png") });
  },
);

/**
 * 장문 문제에서 흑이 둘 수: 화면과 같은 백 응수(`defenseFor`)를 받으며, 남은 수 안에 따내는 첫 수를 고른다.
 * 화면이 쓰는 자료와 판정을 그대로 읽으니, 자료가 바뀌어도 시험을 고칠 일이 없다
 */
function netLine(id: string): string[] {
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === id,
  ) as Extract<BadukPuzzle, { kind: "capture" }>;
  const target = targetOf(p);
  let state = puzzleState(p);
  let move = pointAt(p.solution, SIZE);
  const moves: string[] = [];
  for (let i = 0; i < p.within; i++) {
    moves.push(pointName(move, SIZE));
    const mine = playStep(state, 0, { type: "place", at: move });
    if (!mine.ok) throw new Error(mine.error);
    state = mine.state;
    if (state.board[target] === 0) return moves;
    const theirs = playStep(state, 1, defenseFor(p, state, i));
    if (!theirs.ok) throw new Error(theirs.error);
    state = theirs.state;
    const next = captureMoves(state.board, 1, target, p.within - i - 1)[0];
    if (next === undefined) throw new Error("장문이 끊겼다");
    move = next;
  }
  throw new Error("따내지 못했다");
}

/** 끝내기 문제의 A·B 자리(화면 그림과 같은 엔진 읽기): [정답, 다른 곳] */
function endgameMoves(id: string): [string, string] {
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === id,
  ) as Extract<BadukPuzzle, { kind: "endgame" }>;
  const { board } = puzzleState(p);
  const marks = spotsOf(p).map((spot) =>
    pointName(spotMoveOf(board, spot), SIZE),
  );
  const other = marks.find((m) => m !== p.solution) as string;
  return [p.solution, other];
}

test(
  "바둑 수 배우기: 끝내기 단원을 읽고, 패를 잇고, 축이 막히면 장문으로 잡고, 큰 끝내기·선수 끝내기를 고른다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await openStudyUnit(page, "endgame");
    const status = page.getByRole("status");

    // 끝내기 단원: 설명 → 퀴즈 → 끝
    const lessons = page.getByRole("region", { name: "단원 읽기" });
    await lessons.getByRole("button", { name: "끝내기 기초" }).click();
    await expect(page.getByRole("heading", { name: "끝내기란" })).toBeVisible();
    for (const title of [
      "점수를 다시 세기",
      "몇 점짜리일까",
      "큰 곳부터",
      "선수와 후수",
      "단수가 아니어도 선수인 수",
      "상대의 선수 자리",
      "누가 두어도 선수인 곳",
      "주인이 바뀌는 자리 세기",
      "단수여도 백의 선수가 아닌 곳",
      "역끝내기냐 큰 후수냐",
      "백의 선수 자리를 후수로 세면",
      "곳이 넷이면",
      "선수를 두고 받으면",
      "어디부터 둘까",
    ]) {
      await page.getByRole("button", { name: "다음", exact: true }).click();
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      if (
        title === "몇 점짜리일까" ||
        title === "상대의 선수 자리" ||
        title === "누가 두어도 선수인 곳" ||
        title === "주인이 바뀌는 자리 세기" ||
        title === "단수여도 백의 선수가 아닌 곳" ||
        title === "역끝내기냐 큰 후수냐" ||
        title === "곳이 넷이면" ||
        title === "선수를 두고 받으면" ||
        title === "백의 선수 자리를 후수로 세면" ||
        title === "어디부터 둘까"
      )
        await page.screenshot({
          path: info.outputPath(`baduk-lesson-endgame-${title}.png`),
        });
    }
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "2점짜리" }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: /^선수/ }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByRole("button", { name: "백이 두면 흑이 꼭 받아야 하는 곳" })
      .click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "백의 선수 자리 2점짜리" }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "양선수", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(
      lessons.getByRole("button", { name: "끝내기 기초 (끝냄)" }),
    ).toBeVisible();

    // 패 잇기: 받지 않고 패를 잇는다
    await switchStudyUnit(page, "middle");
    await page
      .getByRole("region", { name: "패 잇기" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "백이 팻감을 썼어요. 받을지, 패를 이을지 골라 두세요.",
    );
    const connect = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
      (q) => q.id === "ko-connect-1",
    ) as BadukPuzzle;
    await placeAt(page, connect.solution, touch);
    await expect(status).toHaveText("패를 이었어요!");
    await expect(page.getByText(/패를 지면 흑/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-ko-connect.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 축이 막히면 장문
    await switchStudyUnit(page, "tactics");
    await page
      .getByRole("region", { name: "축이 막히면 장문" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "□ 축머리가 두 쪽에 있어요. 장문으로 세 번 안에 △ 백 돌을 따내세요.",
    );
    const net = netLine("blocked-net-1");
    // 둘째 수를 틀리면 첫 수 이야기가 아니라 지금 판의 활로를 말한다
    await placeAt(page, net[0] as string, touch);
    await expect(status).toHaveText("계속 몰아 따내세요.", {
      timeout: 10_000,
    });
    await placeAt(page, "A9", touch);
    await expect(status).toHaveText(
      "그 수로는 남은 두 번 안에 따낼 수 없어요.",
    );
    await expect(
      page.getByText(/백이 남은 활로로 뻗어도 활로가 둘을 넘지 않는 쪽/),
    ).toBeVisible();
    await page.getByRole("button", { name: "다시 하기" }).click();
    for (const [i, name] of net.entries()) {
      await placeAt(page, name, touch);
      if (i < net.length - 1)
        await expect(status).toHaveText("계속 몰아 따내세요.", {
          timeout: 10_000,
        });
    }
    await expect(status).toHaveText("따냈어요!");
    await page.screenshot({ path: info.outputPath("baduk-blocked-net.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 큰 끝내기부터: 작은 곳은 틀리고, 큰 곳은 푼다
    await switchStudyUnit(page, "endgame");
    await page
      .getByRole("region", { name: "큰 끝내기부터" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "끝내기가 두 곳(A·B) 남았어요. 큰 곳에 두세요.",
    );
    const [big, small] = endgameMoves("endgame-bigger-1");
    await placeAt(page, small, touch);
    await expect(status).toHaveText("그곳은 작은 끝내기예요.");
    await page.getByRole("button", { name: "다시 하기" }).click();
    await placeAt(page, big, touch);
    await expect(status).toHaveText("끝내기를 잘 골랐어요!");
    await expect(page.getByText(/점짜리 후수 끝내기예요/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-endgame-big.png") });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 선수 끝내기부터: 선수 → 백이 받는다 → 남은 곳
    await page
      .getByRole("region", { name: "선수 끝내기부터" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    const [sente, gote] = endgameMoves("endgame-sente-1");
    await placeAt(page, sente, touch);
    await expect(status).toHaveText("백이 받았어요. 남은 곳에 두세요.", {
      timeout: 10_000,
    });
    await placeAt(page, gote, touch);
    await expect(status).toHaveText("끝내기를 잘 골랐어요!");
    await expect(page.getByText(/선수예요/)).toBeVisible();
    await page.screenshot({ path: info.outputPath("baduk-endgame-sente.png") });
  },
);

test("바둑 수 배우기: 맞힌 뒤 큰 결과 제목과 해설은 낱말 중간에서 줄이 바뀌지 않고 상자를 넘치지 않는다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "endgame");
  await page
    .getByRole("region", { name: "큰 끝내기부터" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  const [big] = endgameMoves("endgame-bigger-1");
  await placeAt(page, big, touch);
  const title = page.getByRole("status");
  await expect(title).toHaveText("끝내기를 잘 골랐어요!");
  // 결과 상자는 pop-in으로 커진다. 연출이 끝난 뒤에 줄을 잰다
  const box = page.locator("[data-outcome]");
  await box.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const { lines, words, lineWords } = await linesBreakAtSpaces(title);
  expect(
    lineWords,
    `화면 줄 ${JSON.stringify(lines)}이 낱말 ${JSON.stringify(words)} 중간에서 끊겼다`,
  ).toEqual(words);
  // 아래 해설 줄도 같은 화면 틀이라 낱말 단위로 바뀐다(「끝내기예 / 요.」가 아니게)
  const notes = page.getByRole("listitem");
  await expect(notes).not.toHaveCount(0);
  for (const note of await notes.all()) {
    const wrap = await linesBreakAtSpaces(note);
    expect(
      wrap.lineWords,
      `해설 줄 ${JSON.stringify(wrap.lines)}이 낱말 중간에서 끊겼다`,
    ).toEqual(wrap.words);
  }
  // 긴 낱말이 상자 밖으로 삐져나가지 않는다
  const overflow = await box.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBe(0);
  await page.screenshot({
    path: info.outputPath(`baduk-outcome-wrap-${info.project.name}.png`),
  });
});

/**
 * 세 곳 끝내기(역끝내기·양선수)를 화면과 같은 엔진 읽기로 푼다: [정답, 틀린 첫 수(다른 곳), 백이 둔 뒤 흑이 둘 곳]
 */
function endgameThree(id: string): [string, string, string] {
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === id,
  ) as Extract<BadukPuzzle, { kind: "endgame" }>;
  const start = puzzleState(p);
  const solution = pointAt(p.solution, SIZE);
  const wrong = spotsOf(p)
    .map((spot) => spotMoveOf(start.board, spot))
    .find((m) => m !== solution) as number;
  const mine = playStep(start, 0, { type: "place", at: solution });
  if (!mine.ok) throw new Error(mine.error);
  const theirs = playStep(mine.state, 1, defenseFor(p, mine.state, 0));
  if (!theirs.ok) throw new Error(theirs.error);
  const next = solveEndgame(theirs.state.board, endgameArea(p), 1).best.find(
    (m) => m !== null,
  ) as number;
  return [p.solution, pointName(wrong, SIZE), pointName(next, SIZE)];
}

/** 「역끝내기냐 큰 후수냐」 첫 문제의 [정답, 다른 곳의 첫 수] */
function compareFirst(): [string, string] {
  const p = BADUK_PUZZLE_SETS.find((s) => s.id === "endgame-compare")
    ?.puzzles[0] as Extract<BadukPuzzle, { kind: "endgame" }>;
  const { board: start } = puzzleState(p);
  const other = spotsOf(p)
    .map((spot) => pointName(spotMoveOf(start, spot), SIZE))
    .find((at) => at !== p.solution) as string;
  return [p.solution, other];
}

test(
  "바둑 수 배우기: 역끝내기는 다른 곳부터 두면 틀리고 백의 선수 자리를 먼저 막아 풀며, 양선수는 먼저 두어 풀고, 역끝내기냐 큰 후수냐는 셈이 큰 쪽부터 둔다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await openStudyUnit(page, "endgame");
    const status = page.getByRole("status");

    // 역끝내기: 다른 곳 → 틀림, 다시 하기 → 백의 선수 자리 → 백이 둔다 → 남은 곳
    await page
      .getByRole("region", { name: "역끝내기", exact: true })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "끝내기가 세 곳(A·B·C) 남았어요. 먼저 둘 곳에 두세요.",
    );
    await expect(
      board(page).locator(`text[fill="#b91c1c"]`, { hasText: /^C$/ }),
    ).toHaveCount(1);
    const [block, wrongFirst, rest] = endgameThree("endgame-reverse-1");
    await placeAt(page, wrongFirst, touch);
    await expect(status).toHaveText(
      "그곳부터 두면 백이 선수로 두고 남은 곳까지 가져가요.",
    );
    await page.getByRole("button", { name: "다시 하기" }).click();
    await placeAt(page, block, touch);
    await expect(status).toHaveText("백이 뒀어요. 남은 곳에 두세요.", {
      timeout: 10_000,
    });
    await placeAt(page, rest, touch);
    await expect(status).toHaveText("끝내기를 잘 골랐어요!");
    await expect(page.getByText(/역끝내기예요/)).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baduk-endgame-reverse.png"),
    });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 양선수: 양선수 자리 → 백이 받는다 → 남은 곳
    await page
      .getByRole("region", { name: "양선수" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    const [both, , after] = endgameThree("endgame-double-1");
    await placeAt(page, both, touch);
    await expect(status).toHaveText("백이 받았어요. 남은 곳에 두세요.", {
      timeout: 10_000,
    });
    await placeAt(page, after, touch);
    await expect(status).toHaveText("끝내기를 잘 골랐어요!");
    await expect(page.getByText(/양선수예요/)).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baduk-endgame-double.png"),
    });
    await page.getByRole("button", { name: "← 목록" }).click();

    // 역끝내기냐 큰 후수냐: 다른 곳부터 → 틀림과 두 순서의 셈, 다시 하기 → 정답 → 한 수로 풀림과 두 순서의 셈
    await page
      .getByRole("region", { name: "역끝내기냐 큰 후수냐" })
      .getByRole("button", { name: "풀기 시작" })
      .click();
    await expect(status).toHaveText(
      "끝내기가 세 곳(A·B·C) 남았어요. 어디부터 둘지 첫 수만 두세요.",
    );
    const [first, other] = compareFirst();
    await placeAt(page, other, touch);
    await expect(status).toHaveText(
      "그곳부터 두면 다른 순서보다 흑이 손해예요.",
    );
    await expect(
      page.getByText(/2 \+ 8 = 10점이에요\. .*에만 먼저 둬 8점이에요\./),
    ).toBeVisible();
    await page.getByRole("button", { name: "다시 하기" }).click();
    await placeAt(page, first, touch);
    await expect(status).toHaveText("끝내기를 잘 골랐어요!");
    await expect(
      page.getByText(/막으면 2 \+ 8 = 10점, .*10점이 더 커서 [A-C]\(/),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baduk-endgame-compare.png"),
    });
  },
);

test("바둑 네 곳의 역끝내기: 다른 곳부터 두면 틀리고, 두 합이 큰 쪽의 곳에 두면 한 수로 풀려 해설이 나온다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "endgame");
  const p = BADUK_PUZZLE_SETS.flatMap((s) => s.puzzles).find(
    (q) => q.id === "endgame-four-reverse-1",
  ) as Extract<BadukPuzzle, { kind: "endgame" }>;
  await page
    .getByRole("region", { name: "네 곳의 역끝내기" })
    .getByRole("button", { name: "풀기 시작" })
    .click();
  const status = page.getByRole("status");
  await expect(status).toHaveText(
    "끝내기가 네 곳(A·B·C·D) 남았어요. 어디부터 둘지 첫 수만 두세요.",
  );
  await expect(
    board(page).locator(`text[fill="#b91c1c"]`, { hasText: /^D$/ }),
  ).toHaveCount(1);
  const other = p.spots?.find((s) => !s.includes(p.solution))?.[0] as string;
  await placeAt(page, other, touch);
  await expect(status).toHaveText("그곳부터 두면 다른 순서보다 흑이 손해예요.");
  await page.getByRole("button", { name: "다시 하기" }).click();
  // 정답 곳의 다른 자리: 곳을 잘못 고른 것으로 읽히지 않게 따로 알린다
  const near = p.spots
    ?.find((s) => s.includes(p.solution))
    ?.find((at) => at !== p.solution) as string;
  await placeAt(page, near, touch);
  await expect(status).toHaveText(
    /^[A-D]를 고른 것은 맞지만, 이 점에 두면 정답보다 흑이 손해예요\.$/,
  );
  await page.getByRole("button", { name: "다시 하기" }).click();
  await placeAt(page, p.solution, touch);
  await expect(status).toHaveText("끝내기를 잘 골랐어요!");
  await expect(
    page.getByText(
      /^흑이 먼저 두는 두 곳의 크기를 더하면 C\(G5\)부터 둘 때 10점, .*C부터 둬요\.$/,
    ),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("baduk-endgame-four-reverse.png"),
  });
});

test("바둑 정석 따라 두기: 수순에 없는 수는 두지 않고, 마늘모 붙임을 끝까지 둔다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/baduk");
  await page.getByRole("button", { name: /바둑 배우기/ }).click();
  await page.getByRole("button", { name: /수 배우기/ }).click();
  await openStudyUnit(page, "joseki");
  const set = page.getByRole("region", { name: "정석 따라 두기" });
  await set
    .getByRole("button", { name: "화점 날일자 걸침 — 마늘모 붙임 · 흑" })
    .click();
  // 백이 먼저 걸쳐 온다.
  await expect(
    page.locator('[data-point="F17"][data-stone="white"]'),
  ).toHaveCount(1);
  await expect(page.getByRole("status")).toHaveText("수순의 다음 수를 두세요.");

  await placeAt19(page, "A1", touch);
  await expect(page.getByRole("status")).toHaveText(
    /이 수순에서 두는 수가 아니에요/,
  );
  await expect(page.locator('[data-point="A1"]')).toHaveCount(0);

  await placeAt19(page, "E17", touch);
  await expect(
    page.locator('[data-point="F16"][data-stone="white"]'),
  ).toHaveCount(1);
  await placeAt19(page, "D14", touch);
  await expect(page.getByRole("status")).toHaveText("수순을 끝까지 두었어요!");
  await page.screenshot({ path: info.outputPath("baduk-joseki.png") });
});

test(
  "바둑 정석 단원과 소목 한 칸 높은 걸침: 돌 모양 이름을 읽고, 백이 어느 쪽으로 이어도 수순을 끝까지 둔다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 수순 진행은 크기와 상관없다(수순 화면 배치는 위 마늘모 붙임 시험이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baduk");
    await page.getByRole("button", { name: /바둑 배우기/ }).click();
    await page.getByRole("button", { name: /수 배우기/ }).click();
    await openStudyUnit(page, "joseki");

    // 단원: 설명 일곱 → 퀴즈 둘 → 끝
    const lessons = page.getByRole("region", { name: "단원 읽기" });
    await lessons
      .getByRole("button", { name: "정석: 귀에서 주고받기" })
      .click();
    await expect(page.getByRole("heading", { name: "정석이란" })).toBeVisible();
    for (const title of [
      "걸침과 날일자",
      "한 칸 뛰기",
      "붙임, 젖힘, 마늘모",
      "끊는 자리, 서기, 기기",
      "벽과 두터움",
      "따라 둘 정석",
    ]) {
      await page.getByRole("button", { name: "다음", exact: true }).click();
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      if (title === "붙임, 젖힘, 마늘모" || title === "끊는 자리, 서기, 기기")
        await page.screenshot({
          path: info.outputPath(`baduk-lesson-joseki-${title}.png`),
        });
    }
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "걸침", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "끊는다", exact: true }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(
      lessons.getByRole("button", { name: "정석: 귀에서 주고받기 (끝냄)" }),
    ).toBeVisible();

    // 수순: 흑이 먼저 붙인다 → 백 젖힘 → 물러서기 → 백은 F16(곧게) 또는 G16(한 칸 건너) → 한 칸 뛰기 → 백 벌림
    await page
      .getByRole("region", { name: "정석 따라 두기" })
      .getByRole("button", {
        name: "소목 한 칸 높은 걸침 — 붙이고 물러서기 · 흑",
      })
      .click();
    const status = page.getByRole("status");
    await expect(status).toHaveText("수순의 다음 수를 두세요.");
    await placeAt19(page, "E17", touch);
    await expect(
      page.locator('[data-point="F17"][data-stone="white"]'),
    ).toHaveCount(1);
    await placeAt19(page, "D17", touch);
    const connected = page.locator(
      '[data-point="F16"][data-stone="white"], [data-point="G16"][data-stone="white"]',
    );
    await expect(connected).toHaveCount(1);
    await placeAt19(page, "C14", touch);
    await expect(status).toHaveText("수순을 끝까지 두었어요!");
    await page.screenshot({
      path: info.outputPath("baduk-joseki-34-high.png"),
    });
  },
);

test("바둑 초고수: 옵션에서 고르고, 생각하는 동안 「생각하는 중」을 보이다가 한 수 받는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 컴퓨터 단계는 화면 크기와 상관없다
  await page.goto("/baduk");
  await startSolo(page, "초고수");
  await expect(page.getByRole("status")).toContainText("내 차례");
  // 상태 줄이 지나간 글자를 모두 적어 둔다. 생각이 짧아도 놓치지 않는다(기다리는 시간에 기대지 않는다).
  await page.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { __seen: string[] }).__seen = seen;
    const status = document.querySelector('[role="status"]');
    if (!status) throw new Error("상태 줄이 없다");
    new MutationObserver(() => seen.push(status.textContent ?? "")).observe(
      status,
      { childList: true, characterData: true, subtree: true },
    );
  });
  await placeAt(page, "E5", false);
  await expect(page.getByRole("status")).toContainText("내 차례", {
    timeout: 30_000,
  });
  await expect(stones(page)).toHaveCount(2);
  const seen = await page.evaluate(
    () => (window as unknown as { __seen: string[] }).__seen,
  );
  // 계산은 웹 워커에서 돌아 화면이 멈추지 않고, 컴퓨터 수가 오기 전에 상태 줄이 먼저 바뀐다.
  expect(seen).toContain("컴퓨터가 생각하는 중…");
});

/** 초고수 중반 시험의 판 씨앗(주소 `?seed=`) */
const MID_SEED = 20261118;

/** 9줄 자리를 가운데에서 가까운 차례로(1선은 뺀다). 같은 거리는 이름 차례 */
const NEAR_CENTER = Array.from({ length: SIZE * SIZE }, (_, i) => ({
  x: i % SIZE,
  y: Math.floor(i / SIZE),
}))
  .filter(({ x, y }) => x > 0 && y > 0 && x < SIZE - 1 && y < SIZE - 1)
  .map(({ x, y }) => ({
    name: `${COLUMNS[x]}${SIZE - y}`,
    far: Math.max(Math.abs(x - 4), Math.abs(y - 4)),
  }))
  .sort((a, b) => a.far - b.far || a.name.localeCompare(b.name))
  .map((p) => p.name);

/**
 * 빈 이웃이 있는 빈 자리 하나에 흑을 두고 컴퓨터 답을 기다린다. 빈 이웃이 있으면 스스로 단수도 패도 아니라
 * 늘 둘 수 있다. 판 씨앗을 고정하면 컴퓨터 수도 같아 언제 돌려도 같은 판이 된다
 */
async function playNearCenter(page: Page, touch: boolean) {
  const taken = new Set(
    await stones(page).evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-point")),
    ),
  );
  const empty = (name: string) => !taken.has(name);
  const name = NEAR_CENTER.find((p) => {
    if (!empty(p)) return false;
    const x = COLUMNS.indexOf(p[0] as string);
    const row = Number(p.slice(1));
    return [
      [x - 1, row],
      [x + 1, row],
      [x, row - 1],
      [x, row + 1],
    ].some(([nx, ny]) => empty(`${COLUMNS[nx as number]}${ny}`));
  });
  if (!name) throw new Error("둘 곳이 없다");
  await placeAt(page, name, touch);
  // 쉬면 상태 줄이 「상대가 쉬었어요」다. 둘 다 내 차례다.
  await expect(page.getByRole("status")).toContainText(
    /내 차례|상대가 쉬었어요/,
    { timeout: 30_000 },
  );
}

test(
  "바둑 초고수: 중반까지 두어도 휴대폰에서 화면이 굳지 않는다(CPU 4배 느리게, 워커 계산)",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 주소 씨앗으로 판을 정해 언제 돌려도 같은 판이 되게 한다(컴퓨터는 판 씨앗의 난수만 쓴다).
    // Math.random을 덮지 않는다(효과음이 기기마다 다른 횟수로 불러 씨앗이 흔들린다, e2e-math-random.test.ts).
    await page.goto(`/baduk?seed=${MID_SEED}`);
    await startSolo(page, "초고수");
    await expect(page.getByRole("status")).toContainText("내 차례");
    // 옵션 화면을 오가도 주소 씨앗이 남아 이 판이 그 씨앗으로 열렸다(이어하기 저장본의 씨앗).
    await playNearCenter(page, true);
    expect(
      await page.evaluate(
        () => JSON.parse(localStorage.getItem("baduk-save") ?? "{}").seed,
      ),
    ).toBe(MID_SEED);
    // 중반까지: 내 수 여섯 개(두 편 합 열두 수, 9줄 판의 15%)를 보통 속도로 둔다.
    for (let i = 1; i < 6; i++) await playNearCenter(page, true);
    // 휴대폰처럼 CPU를 4배 느리게 하고, 네 수 동안 화면 스레드의 긴 작업(50ms 넘는 일)과 프레임 간격을 잰다.
    await page.evaluate(() => {
      const w = window as unknown as { __long: number[] };
      w.__long = [];
      new PerformanceObserver((list) => {
        for (const e of list.getEntries())
          w.__long.push(Math.round(e.duration));
      }).observe({ type: "longtask" });
    });
    await slowCpu(page, 4);
    let maxGap = 0;
    for (let i = 0; i < 4; i++) {
      // 컴퓨터는 내 수가 들어가자마자 생각을 시작하니 내 수 전부터 잰다.
      await watchFrames(page);
      await playNearCenter(page, true);
      maxGap = Math.max(maxGap, (await stopFrames(page)).maxGap);
    }
    const long = await page.evaluate(
      () => (window as unknown as { __long: number[] }).__long,
    );
    await slowCpu(page, 1);
    const note = `중반 CPU 4배: 가장 긴 프레임 간격 ${maxGap}ms, 긴 작업 ${long.length}개 가장 긴 ${Math.max(0, ...long)}ms, 돌 ${await stones(page).count()}개`;
    info.annotations.push({ type: "frames", description: note });
    console.info(`[바둑 초고수] ${note}`);
    await page.screenshot({ path: info.outputPath("baduk-master-mid.png") });
    // 컴퓨터 수는 워커에서 세니 화면 스레드는 돌을 그리는 일만 한다. 화면 스레드에서 세면 이 맥에서 긴 작업이
    // 730ms 남짓 생긴다(2026-11-18). CI 기기 속도에 흔들리지 않게 넉넉히 400ms로 가린다.
    expect(maxGap).toBeLessThan(400);
    expect(Math.max(0, ...long)).toBeLessThan(400);
  },
);
