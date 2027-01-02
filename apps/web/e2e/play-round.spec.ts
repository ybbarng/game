import { bestSaid } from "../src/review/commentary";
import { lowContrast } from "./contrast";
import { prepareFast } from "./fast";
import { resizeTable } from "./resize";
import { bannerPassed } from "./round-banner";
import { startSolo } from "./start";
import {
  endHeld,
  expect,
  type Locator,
  type Page,
  SAVE_SCREENSHOTS,
  test,
} from "./test";
import { expectDragPlays, expectSecondTapPlays, firstCard } from "./touch-hand";
import {
  brokenWords,
  closeBracketSplits,
  everyPixel,
  tableSpills,
  widenText,
} from "./word-wrap";

/** 켜고 끄는 공용 스위치(docs/standing-rules.md 3절): 이 이름의 스위치 하나가 누르면 켜짐·꺼짐이 바뀐다 */
async function expectSwitchFlips(page: Page, name: string | RegExp) {
  const sw = page.getByRole("switch", { name, exact: true });
  const was = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !was });
}

/** 화면 크기 셋(playwright.config.ts의 PC, 휴대폰 세로, 휴대폰 가로) */
const SIZES = [
  { width: 1280, height: 720 },
  { width: 412, height: 839 },
  { width: 863, height: 360 },
] as const;

/** `i`번째 걸음을 할 창 크기. 걸음마다 바꿔, 한 번 두면서 크기마다 누를 수 있는지 함께 본다 */
const resizeFor = (page: Page, i: number) =>
  page.setViewportSize(SIZES[(i % SIZES.length) as 0 | 1 | 2]);

/** 창을 세 크기로 바꿔 가며, 손패 카드 `count`장이 모두 화면 너비 안에 있는지 본다. 끝나면 원래 크기로 돌린다 */
async function expectHandFits(page: Page, count: number) {
  const before = page.viewportSize();
  for (const size of SIZES) {
    await resizeTable(page, size.width, size.height);
    const hand = await page
      .locator("button[data-card]")
      .evaluateAll((cards) => {
        const boxes = cards.map((c) => c.getBoundingClientRect());
        return {
          cards: boxes.length,
          outside: boxes.filter(
            (b) => b.left < -1 || b.right > window.innerWidth + 1,
          ).length,
        };
      });
    expect(hand, `손패가 ${size.width}×${size.height} 화면 안에 있다`).toEqual({
      cards: count,
      outside: 0,
    });
  }
  if (before) await resizeTable(page, before.width, before.height);
}

/** 지금 낼 수 있는 손패 카드. 낼 수 있는 카드만 밝게 보이고 누를 수 있다 */
const playableCards = (page: Page) =>
  page.locator("button[data-card]:not([disabled]):not([class*='brightness'])");

/**
 * 내 차례가 오기를 기다려, 할 일 하나를 누르고 그 이름을 낸다. 판이 끝나면 「판 끝」. `playCards`가 거짓이면 카드를 낼
 * 차례에는 누르지 않고 이름만 낸다
 */
async function stepOnce(page: Page, playCards = true): Promise<string> {
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true, disabled: false });
  // 무늬 단추는 공약 화면에도, 누를 수 있는 손패는 버리기 화면에도 있다. 화면이 바뀌는 사이에 보면 다른 할 일로
  // 잘못 알 수 있어, 그 할 일에만 있는 글이 함께 보일 때만 고른다
  const suits = page
    .locator(".panel")
    .filter({ hasText: "조커로 부를 무늬를 고르세요" });
  const tasks: Record<string, Locator> = {
    "판 끝": page.locator("[data-result-banner]"),
    출마: button(/^출마/),
    // 바닥에서 받은 세 장이 버릴 카드로 골라져 있다
    버리기: button(/로 확정$/),
    프렌드: button("확정"),
    // 은어(기본으로 켜짐)면 「그냥 내기」가 「쪼콜 아님」으로 보인다
    "조커콜 안 함": button(/^(그냥 내기|쪼콜 아님)$/),
    "조커로 부를 무늬": suits.locator("button[title='스페이드']"),
    카드: page.getByText(/낼 카드를 고르세요/),
  };
  let name = "";
  await expect
    .poll(
      async () => {
        for (const [task, sign] of Object.entries(tasks))
          if (await sign.isVisible()) {
            name = task;
            return true;
          }
        return false;
      },
      {
        message: "내 할 일이나 판 끝이 보인다",
        intervals: [20],
        timeout: 30_000,
      },
    )
    .toBe(true);
  if (name === "카드") {
    // 겹친 손패는 카드의 보이는 왼쪽 위를 누른다
    if (playCards)
      await playableCards(page)
        .first()
        .click({ position: { x: 8, y: 8 } });
  } else if (name !== "판 끝") await tasks[name]?.click();
  return name;
}

test("손가락으로 카드를 낸다: 한 번 누르면 골라지고 다시 누르면 나가며, 위로 끌어 놓아도 나간다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await prepareFast(page);
  await page.goto("/mighty?seed=7");
  await startSolo(page);
  const myTurn = async () => {
    for (let i = 0; i < 10; i++)
      if ((await stepOnce(page, false)) === "카드") return;
    throw new Error("카드를 낼 차례가 오지 않는다");
  };
  await myTurn();
  await expectSecondTapPlays(await firstCard(page, playableCards(page)));
  await myTurn();
  await expectDragPlays(page, await firstCard(page, playableCards(page)));
});

// 한 판은 한 번만 두고, 크기마다 다른 배치는 창 크기를 바꿔 잰다(docs/38 24절)
test(
  "컴퓨터 4명과 한 판을 끝까지 하고, 내 기록과 복기에 남는다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, testInfo) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    // 사건 사이의 기다림을 거의 없앤다(진행 순서는 같다). 판 끝 띠가 떠 있는 시간은 이 속도를 따르지 않는다
    await prepareFast(page, {
      "mighty-settings": { state: { speed: 1000, sound: false }, version: 0 },
    });
    await page.clock.install();
    // 판을 씨앗으로 고정한다(사람 자리는 늘 출마하고 낼 수 있는 첫 카드를 내니 판 전체가 같다). 내가 주공이 되고, 복기의
    // 상황판·해설 견주기가 운에 따라 견줄 걸음을 못 찾는 일이 없게
    await page.goto("/mighty?seed=7");

    await expect(page.getByRole("img", { name: /마이티/ })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("1-start.png") });

    await startSolo(page);
    await expect(page.getByRole("button", { name: "포기" })).toBeVisible({
      timeout: 15_000,
    });
    await page.screenshot({ path: testInfo.outputPath("2-election.png") });
    await expectHandFits(page, 10);

    const did: string[] = [];
    const cardsPlayed = () => did.filter((d) => d === "카드").length;
    let tookTrickShot = false;
    const playUntil = async (done: () => boolean) => {
      // 내 할 일은 공약, 버리기, 프렌드, 카드 열 장과 이어 묻는 것뿐이라 한 판에 서른 번이 안 된다
      while (!done()) {
        expect(did.length, `판이 끝난다: ${did}`).toBeLessThan(60);
        await resizeFor(page, did.length);
        did.push(await stepOnce(page));
        if (
          !tookTrickShot &&
          (await page
            .getByText(/\d+\/10( ·|턴)/)
            .first()
            .isVisible())
        ) {
          await page.screenshot({ path: testInfo.outputPath("3-trick.png") });
          tookTrickShot = true;
        }
      }
    };
    // 시계는 판 끝 띠를 놓치지 않게 마지막 카드를 낼 때만 멈춘다. 판 내내 멈춰 두면 컴퓨터가 둘 때마다 도는 타이머를 밖에서 하나씩
    // 감아야 해, 오가는 데만 몇 초가 걸린다
    await playUntil(() => cardsPlayed() === 9);
    await endHeld(page, () => playUntil(() => did.at(-1) === "판 끝"));

    // 내가 주공인 판이라 공약부터 마지막 카드까지 내 할 일을 모두 지났다
    expect(did, "내가 주공이 되지 못했으면 `?seed=`를 다시 고른다").toEqual(
      expect.arrayContaining(["출마", "버리기", "프렌드"]),
    );
    expect(did.filter((d) => d === "카드")).toHaveLength(10);

    // 판이 끝나면 가운데에 크게 승패 문구가 떴다가 사라진다.
    const banner = page.locator("[data-result-banner]");
    await expect(banner).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("4-banner.png") });
    await bannerPassed(page);

    await expect(page.getByRole("button", { name: "다음 판" })).toBeVisible();
    await expect(
      page.getByRole("heading", { name: /승리|패배/ }),
    ).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("5-result.png") });
    // 결과 상자와 분석 표 모두 여당·야당 표시가 붙는다.
    await page.getByText("이번 판 분석").click();
    await expect(page.getByText("여당", { exact: true }).first()).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("6-analysis.png") });

    // 가장 좁은 휴대폰(화면 320px)의 패널 폭에서 가장 긴 이름과 큰 돈도 두 표 안에 다 보이고, 편 표시가 갈리지 않는다.
    // 방 이름은 12자까지다. 컴퓨터 이름은 짧아 칸 글만 바꿔 잰다
    const panel = page.locator(".panel");
    await panel.evaluate((el) => {
      el.style.width = "304px";
      const long = [
        "가나다라마바사아자차카타",
        "WWWWWWWWWWWW",
        "하늘 보는 별지기 하나",
        "서연이네고양이두마리째",
        "민준",
      ];
      el.querySelectorAll("table").forEach((table, t) => {
        table.querySelectorAll("tbody tr").forEach((row, i) => {
          const name = row.children[1] as Element;
          const role =
            name.textContent?.match(/ \((주공|프렌드)\)$/)?.[0] ?? "";
          name.textContent = `${long[i]}${role}`;
          if (t === 0) (row.children[2] as Element).textContent = "−102400";
        });
      });
    });
    const tables = await panel.locator("table").all();
    expect(tables).toHaveLength(2);
    for (const table of tables) {
      expect(await tableSpills(table)).toEqual([]);
      const cells = table.locator("th, td:not(:nth-child(2))");
      expect((await brokenWords(cells)).broken).toEqual([]);
    }
    expect(
      await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(0);

    // 끝낸 판은 내 기록에 쌓인다. 여기부터 복기를 열기까지는 휴대폰 세로로 본다
    await resizeFor(page, 1);
    await page.goto("/profile");
    await expect(page.getByText(/1판 · 게임 0번/)).toBeVisible();
    await expect(page.getByText("역할별 승률")).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("7-profile.png"),
      fullPage: true,
    });
    // 복기: 남긴 게임을 열어 판 한눈에 보기와 다시 보기를 확인한다.
    await page.getByRole("link", { name: /지난 게임 복기/ }).click();
    await page.getByRole("button", { name: /마이티 · 혼자/ }).click();
    await expect(page.getByText("1판").first()).toBeVisible();
    await expect(page.getByText("턴 표").first()).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("8-review.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "▶ 이 판 다시 보기" })
      .first()
      .click();
    await expect(
      page.getByRole("toolbar", { name: "다시 보기" }),
    ).toBeVisible();
    const forward = page.getByRole("button", { name: "한 걸음 앞으로" });
    for (let k = 0; k < 12; k++) await forward.click();
    // 상황판 없이 모든 패만 펼친 화면
    const reveal = page.getByRole("switch", { name: "모든 패 보기" });
    await reveal.click();
    await expect(reveal).toHaveAttribute("aria-checked", "true");
    await page.screenshot({ path: testInfo.outputPath("9-replay-open.png") });
    await reveal.click();
    await expect(reveal).toHaveAttribute("aria-checked", "false");
    await page.getByRole("button", { name: "상황판" }).click();
    await expect(
      page.getByRole("complementary", { name: "상황판" }),
    ).toBeVisible();
    // 다음 수를 고수의 수와 견준다(고수는 생각하는 데 조금 걸린다).
    await expect(page.getByText(/실제:/)).toBeVisible();
    await expect(page.getByText("생각하는 중…")).toHaveCount(0, {
      timeout: 15_000,
    });
    // 걸음 해설(고수의 계산)
    await expect(page.getByText("해설을 계산하는 중…")).toHaveCount(0, {
      timeout: 15_000,
    });
    await page.screenshot({ path: testInfo.outputPath("10-replay.png") });
    // 상황판 「고수라면:」과 해설은 같은 수를 말한다: 해설이 둔 수가 가장 좋다면 「(같다)」, 다른 수가 가장 좋다면 「(같다)」가 아니다.
    // 해설 글은 해설이 쓰는 상수(`BEST_WORDS`)로 읽고, 두 갈래를 모두 견줄 때까지 걸음을 넘긴다
    const board = page.getByRole("complementary", { name: "상황판" });
    const compared = { played: 0, other: 0 };
    for (
      let k = 0;
      k < 20 && (compared.played === 0 || compared.other === 0);
      k++
    ) {
      await resizeFor(page, k);
      const before = await board.textContent();
      await forward.click();
      await expect.poll(() => board.textContent()).not.toBe(before);
      await expect(board.getByText("생각하는 중…")).toHaveCount(0, {
        timeout: 15_000,
      });
      await expect(board.getByText("해설을 계산하는 중…")).toHaveCount(0, {
        timeout: 15_000,
      });
      // 휴대폰은 해설 근거가 접혀 있어 숨은 글까지 읽는다. 「(같다)」는 「고수라면:」 줄에만 붙는다
      const text = (await board.textContent()) ?? "";
      const said = bestSaid(text);
      if (said === "played") expect(text).toContain("(같다)");
      if (said === "other") {
        expect(text).not.toContain("(같다)");
        if (compared.other === 0)
          await page.screenshot({
            path: testInfo.outputPath("11-replay-expert-differs.png"),
          });
      }
      if (said) compared[said]++;
    }
    const missed =
      "20걸음 안에 해설의 두 갈래를 모두 만나지 못했다. 컴퓨터나 해설 셈이 바뀌었으면 `?seed=`를 다시 고른다";
    expect(compared.played, `둔 수가 가장 좋다: ${missed}`).toBeGreaterThan(0);
    expect(compared.other, `다른 수가 가장 좋다: ${missed}`).toBeGreaterThan(0);
    // 복기 기록을 파일로 내보낸다.
    await page.getByRole("button", { name: "다시 보기 나가기" }).click();
    await page.getByRole("button", { name: "← 목록" }).click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "내보내기" }).click();
    expect((await download).suggestedFilename()).toMatch(/^game-review-/);

    expect(errors).toEqual([]);
  },
);

for (const preset of ["표준 5마", "표준 7마"]) {
  test(`${preset}: 공약 단추가 스크롤 없이 다 보인다`, async ({ page }) => {
    await prepareFast(page);
    await page.goto("/mighty");
    await startSolo(page, preset);
    const bid = page.getByRole("button", { name: /^출마/ });
    await bid.waitFor({ timeout: 20_000 });
    // 눕힌 폰처럼 낮은 화면에서도 패널 안에서 잘리지 않아야 한다.
    await expect(bid).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "올리기" })).toBeInViewport({
      ratio: 1,
    });
  });
}

test("게임이 끝나면 「다시 하기」로 같은 규칙·새 씨앗의 게임을 바로 시작한다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await prepareFast(page);
  // 첫 판은 주소 씨앗으로 연다. 「다시 하기」는 주소 씨앗을 쓰지 않고 새로 뽑는다.
  await page.goto("/mighty?seed=7");
  await startSolo(page);
  await expect(page.getByText("공약을 정하세요")).toBeVisible();
  // 끝까지 두지 않고, 저장된 대국 기록 끝에 「그만하기」를 넣어 끝난 게임으로 이어 한다.
  const saved = await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem("mighty-save") as string);
    raw.log = [{ seat: 0, action: { type: "retire" } }];
    localStorage.setItem("mighty-save", JSON.stringify(raw));
    return raw as { rules: unknown; seed: number };
  });
  await page.reload();
  await page.getByRole("button", { name: /하던 게임 이어하기/ }).click();
  await expect(page.getByText("게임을 중간에 끝냈어요")).toBeVisible();
  await expect(page.getByRole("button", { name: "처음으로" })).toBeVisible();

  await page.getByRole("button", { name: "다시 하기" }).click();
  await expect(page).toHaveURL(/\/mighty\?seed=7$/);
  await expect(page.getByText("게임을 중간에 끝냈어요")).toHaveCount(0);
  await expect(page.getByText("공약을 정하세요")).toBeVisible();
  const next = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("mighty-save") as string) as {
        rules: unknown;
        seed: number;
      },
  );
  expect(saved.seed).toBe(7);
  expect(next.rules).toEqual(saved.rules);
  expect(next.seed).not.toBe(7);
});

test("움직임 줄이기를 켜면 섞고 나눠 주는 연출 없이 바로 공약을 정한다", async ({
  page,
}) => {
  await prepareFast(page);
  await page.goto("/mighty");
  await startSolo(page);
  // 연출이 있으면 2초 넘게 걸린다.
  await expect(page.getByText("공약을 정하세요")).toBeVisible({
    timeout: 1500,
  });
});

test(
  "연출을 켜면 섞고 나눠 주는 장면을 지나 공약을 정한다",
  { tag: "@only-desktop" },
  async ({ page }, testInfo) => {
    // 다른 시험은 움직임 줄이기로 연출을 건너뛴다. 연출이 있는 길은 여기서 한 번 본다.
    // 데스크톱에서만 돌린다
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      sessionStorage.setItem("mighty-splash-seen", "1");
      localStorage.setItem(
        "mighty-settings",
        JSON.stringify({ state: { speed: 1.6, sound: false }, version: 0 }),
      );
    });
    await page.goto("/mighty");
    await startSolo(page);
    // 나눠 주는 연출이 돌고, 끝나면 사라지고 공약을 정한다.
    await expect(page.locator("[data-dealing]")).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("dealing.png") });
    await expect(page.getByText("공약을 정하세요")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.locator("[data-dealing]")).toHaveCount(0);
  },
);

test("규칙 고치기: 켜고 끄는 규칙은 스위치, 이름은 규칙 이름과 풀이", async ({
  page,
}, testInfo) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("mighty-splash-seen", "1"),
  );
  await page.goto("/mighty");
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "규칙 자세히 보기·고치기" }).click();
  // 이름은 규칙 이름과 그 아래 풀이를 함께 담는다
  await expectSwitchFlips(
    page,
    /^프렌드 제도\s*끄면 주공 혼자 나머지 모두와 겨뤄요\.$/,
  );
  await expectSwitchFlips(page, /^조커 프렌드 허용\s*주공이 조커를/);
  await page.screenshot({
    path: `test-results/screens/toggle-switch-mighty-rules-${testInfo.project.name}.png`,
  });
});

test("규칙 고치기: 가장 좁은 휴대폰에서도 글이 낱말 중간이나 닫는 괄호 뒤에서 갈리지 않고, 흐린 풀이까지 읽히고, 아래 단추 줄에 뒤의 글이 비치지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await prepareFast(page);
  await page.goto("/mighty");
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: "규칙 자세히 보기·고치기" }).click();
  const dialog = page.getByRole("dialog", { name: "규칙 자세히" });
  await expect(dialog).toBeVisible();
  // 백런 2배를 켜면 바로 아래에 조건이 나온다
  await dialog.getByRole("switch", { name: /^백런 2배/ }).click();
  await expect(
    dialog.locator("[role='switch']:has-text('백런 2배') + div > p"),
  ).toHaveText("백런 조건");
  // 둘이 하면 풀이가 달라진다
  for (const players of ["5명", "2명"]) {
    await dialog.getByRole("combobox").selectOption({ label: players });
    // 휴대폰마다 한글 너비가 달라 넓은 글꼴로 잰다
    await widenText(dialog);
    const { checked, broken } = await brokenWords(
      dialog.locator("h3, p, label > span, [role='switch'], [data-card-rule]"),
    );
    expect(checked).toBeGreaterThan(30);
    expect(broken, players).toEqual([]);
    if (SAVE_SCREENSHOTS)
      await dialog.screenshot({
        path: test.info().outputPath(`rules-320-${players}.png`),
      });
  }
  // 이름과 작은 풀이 모두, 꺼진 옵션의 흐린 글까지 읽을 수 있다
  const contrast = await lowContrast(
    dialog.locator(
      "h3, p, label > span, [data-card-rule],[data-card-rule] > span, [role='switch'] > span:not([aria-hidden]), [role='switch'] > span:not([aria-hidden]) > span",
    ),
  );
  expect(contrast.checked).toBeGreaterThan(60);
  expect(contrast.low).toEqual([]);

  // 아래에 붙은 단추 줄은 화면 끝까지 덮고, 뒤로 지나가는 글이 비치지 않는다(뒤의 글을 숨겨도 단추가 똑같이 보인다)
  const cancel = dialog.getByRole("button", { name: "취소" });
  const showOptions = (shown: boolean) =>
    dialog.locator("section").evaluateAll(
      (els, visibility) => {
        for (const el of els) (el as HTMLElement).style.visibility = visibility;
      },
      shown ? "visible" : "hidden",
    );
  for (const title of ["진행", "공약", "딜미스"]) {
    await dialog
      .getByRole("heading", { name: title, exact: true })
      .evaluate((el) => el.scrollIntoView({ block: "start" }));
    expect(
      await dialog
        .locator("[data-rule-buttons]")
        .evaluate((el) =>
          Math.abs(window.innerHeight - el.getBoundingClientRect().bottom),
        ),
      title,
    ).toBeLessThanOrEqual(0.5);
    const over = await cancel.screenshot();
    await showOptions(false);
    expect(over.equals(await cancel.screenshot()), title).toBe(true);
    await showOptions(true);
  }

  const formula = dialog.getByText("식으로 나온 값에 따라 돈이 오가요.");
  const splits = await closeBracketSplits(formula, everyPixel(200, 290));
  expect(splits.checked).toBeGreaterThan(0);
  expect(splits.split).toEqual([]);
});

test("선거·공약 바꾸기: 가장 좁은 휴대폰에서 단추가 패널 안에 다 보이고, 글이 낱말 중간에서 갈리지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await prepareFast(page);
  // 내가 가장 높이 부르면 바로 당선된다
  await page.goto("/mighty?seed=7");
  await startSolo(page);
  const panel = page.locator(".panel");
  const texts = panel.locator("h2, p, button");
  const outside = () =>
    panel.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll("button")]
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return r.left < box.left || r.right > box.right;
        })
        .map((b) => b.title || b.ariaLabel || b.innerText);
    });

  await expect(panel).toContainText("공약을 정하세요", { timeout: 15_000 });
  expect(await outside()).toEqual([]);
  expect((await brokenWords(texts)).broken).toEqual([]);

  const up = panel.getByRole("button", { name: "올리기" });
  while (await up.isEnabled()) await up.click();
  await panel.getByRole("button", { name: /^출마/ }).click();
  await panel.getByRole("button", { name: /^공약 바꾸기/ }).click();
  await expect(panel).toContainText("기루다만 바꿀 수 있어요");
  expect(await outside()).toEqual([]);
  expect((await brokenWords(texts)).broken).toEqual([]);
});

test(
  "점수판: 가장 좁은 휴대폰에서 이름이 한 줄이고, 가장 긴 이름과 큰 돈도 칸 안에 다 보인다",
  {
    tag: "@only-phone-portrait",
  },
  async ({ page }, info) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await prepareFast(page);
    await page.goto("/mighty");
    await startSolo(page);
    await page.getByRole("button", { name: "점수판" }).click();
    const table = page
      .getByRole("dialog", { name: /^점수판/ })
      .locator("table");
    await expect(table).toBeVisible();
    const names = await brokenWords(table.locator("th, td:nth-child(2)"));
    expect(names.checked).toBe(7 + 5);
    expect(names.broken).toEqual([]);
    // 방 이름은 12자까지다. 첫 판에는 큰 값이 없어 칸 글만 바꿔 잰다
    await table.evaluate((el) => {
      const long = [
        "가나다라마바사아자차카타",
        "WWWWWWWWWWWW",
        "하늘 보는 별지기 하나",
        "서연이네고양이두마리째",
        "민준",
      ];
      const money = ["123450", "−102400", "−21050", "880", "0"];
      const row = (i: number) => el.querySelectorAll("tbody tr")[i] as Element;
      for (let i = 0; i < 5; i++) {
        (row(i).children[1] as Element).textContent = long[i] as string;
        (row(i).children[2] as Element).textContent = money[i] as string;
        for (let c = 3; c < 7; c++)
          (row(i).children[c] as Element).textContent = "15/16 (48%)";
      }
    });
    expect(await tableSpills(table)).toEqual([]);
    // 글꼴이 15% 넓은 기기에서도 네 자리 돈까지는 들어간다
    await table.evaluate((el) => {
      for (const row of el.querySelectorAll("tbody tr"))
        (row.children[2] as Element).textContent = "−6400";
    });
    await widenText(table);
    await table.screenshot({ path: info.outputPath("scoreboard-wide.png") });
    expect(await tableSpills(table)).toEqual([]);
  },
);
