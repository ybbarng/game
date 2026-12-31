import { BASEBALL_LESSONS } from "../src/baseball/tutorial";
import { expectSeatFits } from "./board-seat-fit";
import { useTestSpeed } from "./fast";
import {
  expectAlertInView,
  expectNoTurnAfterHostGone,
} from "./online-alert-in-view";
import { expectQuitEnd, quitFromSettings } from "./solo-quit";
import { endHeld, expect, leaveOnline, type Page, ready, test } from "./test";
import { overflowingGlue, SIGN_WIDTHS, signSplits } from "./word-wrap";

/** 켜고 끄는 공용 스위치(docs/standing-rules.md 3절): 이 이름의 스위치 하나가 누르면 켜짐·꺼짐이 바뀐다 */
async function expectSwitchFlips(page: Page, name: string | RegExp) {
  const sw = page.getByRole("switch", { name, exact: true });
  const was = await sw.isChecked();
  await sw.click();
  await expect(sw).toBeChecked({ checked: !was });
}

/** 세 자리·1~9 수를 작은 것부터(테스트가 차례로 물을 때) */
const NUMBERS: string[] = [];
for (const a of "123456789")
  for (const b of "123456789")
    for (const c of "123456789")
      if (a !== b && b !== c && a !== c) NUMBERS.push(a + b + c);

/**
 * 혼자 하기 판 씨앗(`?seed=`). 컴퓨터 비밀(`seatKey(씨앗, 1)`)과 컴퓨터 물음이 이것으로 정해진다. 씨앗 1이면 컴퓨터
 * 비밀은 495다. `Math.random`을 덮어 정하지 않는다: 효과음이 소리 상자를 처음 만들 때 오디오 표본율만큼 난수를
 * 불러 기기마다 판 씨앗이 달라진다(docs/standing-rules.md 4절)
 */
const SEED = 1;

/**
 * 컴퓨터와 겨루는 시험의 내 비밀 수. 컴퓨터 물음은 씨앗과 내 답으로 정해지니, 비밀을 「무작위」로 두면 씨앗이 같아도
 * 판이 달라진다. 씨앗 1에서 504개 가운데 10개는 내가 세 번 묻기 전에 컴퓨터가 맞혀 판이 끝났다(2026-11-29 CI,
 * 981·198 등). 586이면 컴퓨터(선)가 처음 여섯 번 안에 맞히지 못해, 아래 시험들은 늘 「내 차례」로 이어진다
 */
const MY_SECRET = "586";

/**
 * 온라인 대국의 두 비밀 수. 두 사람 모두 `askFitting`으로 물으면 방장은 참가자 수를 세 번째(123 → 134 → 135), 참가자는
 * 방장 수를 다섯 번째에 맞힌다. 무작위로 두면 한 판이 한 번에서 여덟 번까지 달라지고, 비기면 한 판을 더 해야 했다
 */
const HOST_SECRET = "172";
const GUEST_SECRET = "135";

/**
 * 배우기 실전 단원 미션 판 씨앗(`?seed=`, 미션마다 이 씨앗으로 판을 연다. `Math.random`을 덮지 않는다, 고정 규칙 4절).
 * 씨앗 9면 컴퓨터 비밀은 남은 후보 가운데 가장 작은 수를 차례로 물어 4번째에 맞고, 고수와 한 판은 내가 선공이라 내 비밀
 * 586으로 같은 풀이를 하면 4번째에 맞혀 이긴다(2026-12-13 단위 시험과 같은 LocalMatch로 씨앗 1~60을 두어 고름)
 */
const LEARN_SEED = 9;

const status = (page: Page) => page.getByRole("status").first();
/** 게임이 끝나면 혼자 하기·온라인 모두 「처음으로」가 뜬다(「다시 하기」는 혼자 하기만) */
const over = (page: Page) => page.getByRole("button", { name: "처음으로" });
/** 내가 물은 줄들(전광판 아래 "내 공격" 기록. 휴대폰 세로에서 탭에 가려져도 센다) */
const myRows = (page: Page) => page.locator('[data-log="mine"] li');

/** 숫자 패드로 수를 넣고 단추를 누른다. 휴대폰은 눌러서, PC는 키보드로 */
async function enter(
  page: Page,
  value: string,
  button: string,
  touch: boolean,
) {
  if (touch) {
    for (const d of value)
      await page.getByRole("button", { name: d, exact: true }).click();
    await page.getByRole("button", { name: button }).click();
  } else {
    await page.keyboard.type(value);
    await expect(
      page.getByRole("img", { name: `넣은 수 ${value}` }),
    ).toBeVisible();
    await page.keyboard.press("Enter");
  }
}

/** 아직 묻지 않은 가장 작은 수를 묻는다 */
async function askNext(page: Page, touch: boolean): Promise<void> {
  const asked = new Set(
    await myRows(page).evaluateAll((rows) =>
      rows.map((r) => r.getAttribute("data-guess") ?? ""),
    ),
  );
  const before = asked.size;
  const guess = NUMBERS.find((n) => !asked.has(n)) as string;
  await enter(page, guess, "물어보기", touch);
  await expect(myRows(page)).toHaveCount(before + 1);
}

/**
 * 지금까지 내 기록(화면의 "1S 2B" 글자)과 모두 맞는 수 가운데 가장 작은 것을 묻는다.
 * 123, 124…를 차례로 물으면 무작위 비밀에 따라 판이 수백 회까지 늘어져 시험 시간이 흔들린다
 */
async function askFitting(page: Page): Promise<void> {
  const rows = await myRows(page).evaluateAll((els) =>
    els.map((el) => ({
      guess: el.getAttribute("data-guess") ?? "",
      text: el.textContent ?? "",
    })),
  );
  const clues = rows.map((r) => {
    const s = /(\d)S/.exec(r.text);
    const b = /(\d)B/.exec(r.text);
    return { guess: r.guess, s: s ? Number(s[1]) : 0, b: b ? Number(b[1]) : 0 };
  });
  const fits = (n: string) =>
    clues.every((c) => {
      let s = 0;
      let b = 0;
      for (let k = 0; k < 3; k++) {
        if (n[k] === c.guess[k]) s++;
        else if (n.includes(c.guess[k] as string)) b++;
      }
      return s === c.s && b === c.b;
    });
  const guess = NUMBERS.find(fits) as string;
  await enter(page, guess, "물어보기", false);
  await expect(myRows(page)).toHaveCount(rows.length + 1);
}

/** 내 할 일이 생기거나 게임이 끝날 때까지 기다렸다가, 묻기 차례면 하나 묻는다. 끝났으면 false */
async function playStep(page: Page, touch: boolean): Promise<boolean> {
  await expect(
    status(page).filter({
      hasText: /내 차례|마지막 기회|이겼|졌|비겼|이긴 사람/,
    }),
  ).toBeVisible({ timeout: 15_000 });
  if (await over(page).isVisible()) return false;
  const text = (await status(page).textContent()) ?? "";
  if (/이겼|졌|비겼|이긴 사람/.test(text)) {
    // 여러 판이면 다음 판. 한 판 게임이면 다시 하기가 보인다.
    await expect(over(page)).toBeVisible();
    return false;
  }
  await askNext(page, touch);
  return true;
}

/** IndexedDB 복기 기록에 남은 끝난 숫자야구 게임 수(omok.spec과 같은 방식) */
async function finishedBaseballGames(): Promise<number> {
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
        resolve(games.filter((g) => g.game === "baseball" && g.over).length);
      };
    };
  });
}

/** 옵션에서 컴퓨터 단계와 혼자 하기 방식을 고르고 → 나홀로 숫자야구 */
async function startSolo(page: Page, level = "입문", mode = "서로 맞히기") {
  await ready(page);
  await page.getByRole("button", { name: "옵션" }).click();
  await page.getByRole("button", { name: level, exact: true }).click();
  await page.getByRole("button", { name: mode, exact: true }).click();
  await page.getByRole("button", { name: "처음으로" }).click();
  await page.getByRole("button", { name: /나홀로 숫자야구/ }).click();
}

/** 비밀 수 정하기: 숫자 패드로 정한 수를 넣는다 */
async function chooseSecret(page: Page, secret: string): Promise<void> {
  await expect(status(page)).toContainText("내 비밀 수를 정하세요");
  for (const d of secret)
    await page.getByRole("button", { name: d, exact: true }).click();
  await expect(
    page.getByRole("img", { name: `넣은 수 ${secret}` }),
  ).toBeVisible();
  await page.getByRole("button", { name: "이 수로 정하기" }).click();
}

test.beforeEach(async ({ page, context }) => {
  await useTestSpeed(context);
  await page.addInitScript(() => {
    sessionStorage.setItem("mighty-splash-seen", "1");
    if (!sessionStorage.getItem("keep"))
      localStorage.removeItem("baseball-save");
  });
});

test("숫자야구: 게임 목록에서 들어가 입문 컴퓨터와 서로 맞히기 한 판을 끝까지 한다", async ({
  page,
}, info) => {
  const touch = info.project.name.startsWith("phone");
  await page.goto("/");
  await page
    .getByRole("link", { name: /숫자야구/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/baseball$/);
  await expect(page.getByRole("heading", { name: "숫자야구" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("baseball-home.png") });
  // 판을 늘 같게 둔다. 무작위면 504판에 한 판은 컴퓨터 비밀이 123이라 첫 물음(123)에 판이 끝나
  // 무르기를 확인하지 못한다(2026-10-30 CI에서 두 번). 판 씨앗은 주소로 준다(SEED 설명)
  await page.goto(`/baseball?seed=${SEED}`);
  await startSolo(page);

  await expect(page.getByRole("button", { name: "무작위" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("baseball-setup.png") });
  // 「무작위」는 세 자리를 채운다. 판은 늘 같게 정한 수로 한다(MY_SECRET 설명).
  await page.getByRole("button", { name: "무작위" }).click();
  await expect(
    page.getByRole("img", { name: /^넣은 수 \d{3}$/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "비우기" }).click();
  const secret = MY_SECRET;
  await chooseSecret(page, secret);
  await expect(
    page.getByRole("img", { name: secret.split("").join(" ") }).first(),
  ).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);

  // 첫 물음과 컴퓨터 답을 보고 무르기로 되돌린다(씨앗 1은 컴퓨터가 선이라 컴퓨터가 먼저 묻는다).
  await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
  await askNext(page, touch);
  await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
  await page.screenshot({ path: info.outputPath("baseball-play.png") });
  // 전광판: 회와 두 팀 줄
  await expect(page.locator("[data-inning]")).toHaveAttribute(
    "data-inning",
    /^\d+회 [초말]$/,
  );
  await expect(page.locator("[data-team]")).toHaveCount(2);
  // 마주 앉은 경기: 상대 기록은 전광판 너머 상대 자리에, 내 기록은 전광판 아래 내 자리에 함께 보인다.
  const theirs = page.locator('[data-seat="opponent"] [data-log="theirs"]');
  const mine = page.locator('[data-seat="me"] [data-log="mine"]');
  await expect(theirs).toBeVisible();
  await expect(mine).toBeVisible();
  const board = await page
    .getByRole("region", { name: "전광판" })
    .boundingBox();
  const theirBox = await theirs.boundingBox();
  const myBox = await mine.boundingBox();
  expect(theirBox && board && theirBox.y < board.y).toBe(true);
  expect(myBox && board && myBox.y > board.y).toBe(true);
  await page.getByRole("button", { name: "무르기" }).click();
  await expect(myRows(page)).toHaveCount(0);

  for (let i = 0; i < 60; i++) if (!(await playStep(page, touch))) break;
  await expect(over(page)).toBeVisible();
  await expect(status(page)).toHaveText(/이겼|졌|비겼|이긴 사람/);
  // 판 끝: 두 사람 비밀과 다시 계산한 결과
  await expect(page.locator("[data-reveal]")).toHaveCount(2);
  await expect(page.getByText("약속·답 모두 맞음 ✓")).toHaveCount(2);
  // 주소 씨앗이 판을 정했다(컴퓨터 자리 1의 비밀)
  await expect(
    page.locator('[data-reveal="1"]').getByRole("img", { name: "4 9 5" }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("baseball-end.png") });

  // 다 끝난 게임은 이어하기에 남지 않는다.
  await over(page).click();
  await expect(
    page.getByRole("button", { name: /나홀로 숫자야구/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
});

test(
  "숫자야구: 휴대폰 세로·가로에서 숫자 패드·물어보기·기권이 내리지 않아도 첫 화면 안에 있다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 두 화면 크기를 이 시험 안에서 바꿔 본다
    // 판을 늘 같게 둔다(첫 시험과 같은 씨앗)
    await page.goto(`/baseball?seed=${SEED}`);
    await startSolo(page);
    await chooseSecret(page, MY_SECRET);
    // 두 사람 기록에 줄이 쌓인 뒤에 본다(기록이 늘어도 패드가 밀려나지 않아야 한다).
    for (let i = 0; i < 3; i++) {
      await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
      await askNext(page, true);
    }
    await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
    const targets = [
      page.getByRole("img", { name: /^넣은 수 / }),
      page.getByRole("button", { name: "1", exact: true }),
      page.getByRole("button", { name: "지우기", exact: true }),
      page.getByRole("button", { name: "물어보기" }),
      page.getByRole("button", { name: "기권" }),
    ];
    for (const size of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(size);
      await page.evaluate(() => window.scrollTo(0, 0));
      for (const target of targets)
        await expect(async () => {
          const box = await target.first().boundingBox();
          expect(box).not.toBeNull();
          if (!box) return;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.y).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
          expect(box.y + box.height).toBeLessThanOrEqual(size.height);
        }).toPass({ intervals: [50], timeout: 5_000 });
      await page.screenshot({
        path: info.outputPath(
          `baseball-fit-${size.width > size.height ? "landscape" : "portrait"}.png`,
        ),
      });
    }
  },
);

test("숫자야구 전광판: 좁은 휴대폰에서도 두 팀 이름이 가려지지 않는다", {
  tag: "@only-phone-portrait",
}, async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/baseball?seed=${SEED}`);
  await startSolo(page);
  const board = page.getByRole("region", { name: "전광판" });
  const table = board.locator("div:has(> table)");
  await expect(board.locator("[data-team]")).toHaveCount(2);
  // 9회까지는 굴리지 않고 다 보인다
  expect(
    await table.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(0);
  // 표가 상자보다 넓어져(회가 늘거나 더 좁은 화면) 오른쪽 끝까지 굴려도 이름은 왼쪽에 남는다
  // (폭 200px: 회 칸이 이름 칸 왼쪽 끝을 지나갈 만큼 굴러간다)
  await page.setViewportSize({ width: 200, height: 640 });
  const rows = await table.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    const left = el.getBoundingClientRect().left;
    return [...el.querySelectorAll("[data-team]")].map((row) => {
      const [name, first] = row.querySelectorAll("td");
      if (!name || !first) throw new Error("전광판 칸이 없다");
      const r = name.getBoundingClientRect();
      // 상자 왼쪽 끝부터 이름 칸 끝까지 1px마다 맨 위에 보이는 것이 이름 칸이다(틈으로 회 칸이 비치지 않는다)
      let seen = 0;
      for (let x = left + 0.5; x < r.right; x++)
        if (!name.contains(document.elementFromPoint(x, r.top + r.height / 2)))
          seen++;
      return {
        passed: first.getBoundingClientRect().left < left,
        seen,
      };
    });
  });
  expect(rows).toEqual([
    { passed: true, seen: 0 },
    { passed: true, seen: 0 },
  ]);
});

test(
  "숫자야구 퍼즐: 컴퓨터 수만 맞히기",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 흐름은 화면 크기와 상관없다. 컴퓨터 수를 늘 같게 둔다(SEED 설명)
    await page.clock.install();
    await page.goto(`/baseball?seed=${SEED}`);
    await startSolo(page, "입문", "컴퓨터 수만 맞히기");
    await expect(page.getByRole("button", { name: "무작위" })).toHaveCount(0);
    await expect(status(page)).toContainText("컴퓨터 수를 맞혀 보세요");
    const solved = status(page).filter({ hasText: "맞혔어요" });
    // 후보 수 도움말을 보며 남은 후보 가운데 첫 수를 묻는다(앞 답을 화면에서 읽는다). 맞혔으면 false
    const askFirstLeft = async () => {
      const rows = await myRows(page).evaluateAll((els) =>
        els.map((el) => ({
          guess: el.getAttribute("data-guess") ?? "",
          text: el.textContent ?? "",
        })),
      );
      const clues = rows.map((r) => {
        const s = /(\d)S/.exec(r.text);
        const b = /(\d)B/.exec(r.text);
        return {
          guess: r.guess,
          s: s ? Number(s[1]) : 0,
          b: b ? Number(b[1]) : 0,
        };
      });
      const fits = (n: string) =>
        clues.every((c) => {
          let s = 0;
          let b = 0;
          for (let k = 0; k < 3; k++) {
            if (n[k] === c.guess[k]) s++;
            else if (n.includes(c.guess[k] as string)) b++;
          }
          return s === c.s && b === c.b;
        });
      const left = NUMBERS.filter(fits);
      await expect(page.locator("[data-candidates]")).toHaveAttribute(
        "data-candidates",
        String(left.length),
      );
      await enter(page, left[0] as string, "물어보기", false);
      await expect(
        status(page).filter({ hasText: /내 차례|맞혔어요/ }),
      ).toBeVisible({ timeout: 10_000 });
      return (await solved.count()) === 0;
    };
    await endHeld(page, async () => {
      for (let i = 0; i < 12; i++) if (!(await askFirstLeft())) return;
    });
    await expect(page.locator('[data-result-banner="win"]')).toBeVisible();
    await expect(status(page)).toContainText("번 만에 맞혔어요!");
    await page.screenshot({ path: info.outputPath("baseball-puzzle.png") });
  },
);

test("숫자야구 숫자 패드: 키보드로 넣고 지우고, 메모는 수를 넣지 않는다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 입력 흐름은 화면 크기와 상관없다
  await page.goto("/baseball");
  await startSolo(page, "입문", "컴퓨터 수만 맞히기");
  await expect(status(page)).toContainText("컴퓨터 수를 맞혀 보세요");
  const entered = (v: string) =>
    expect(page.getByRole("img", { name: `넣은 수 ${v}` })).toBeVisible();

  // 키보드: 숫자, Backspace 한 자리, Escape 전부. 넣은 숫자와 쓰지 않는 0은 막힌다.
  await page.keyboard.type("12");
  await entered("12");
  await expect(
    page.getByRole("button", { name: "1", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "0", exact: true }),
  ).toBeDisabled();
  await page.keyboard.press("Backspace");
  await entered("1");
  await page.keyboard.press("Escape");
  await entered("없음");
  // 단추: 넣고, 지우기(한 자리), 비우기(전부)
  for (const d of "345")
    await page.getByRole("button", { name: d, exact: true }).click();
  await entered("345");
  await page.getByRole("button", { name: "지우기", exact: true }).click();
  await entered("34");
  await page.getByRole("button", { name: "비우기" }).click();
  await entered("없음");

  // 메모: 숫자를 누르면 넣지 않고 표시만 바꾼다. 끄면 다시 넣는다.
  // 메모는 켜고 끄는 스위치다(한 번 누르는 단추와 다른 꼴, docs/standing-rules.md 3절).
  const memo = page.getByRole("switch", { name: "✎ 메모" });
  await expect(memo).toHaveAttribute("aria-checked", "false");
  await memo.click();
  await expect(memo).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "7", exact: true }).click();
  await entered("없음");
  // 빨간 줄은 화면 읽기 도구에 이름으로 들린다
  const seven = page.getByRole("button", { name: "7, 없는 숫자" });
  await expect(seven).toBeVisible();
  // 키보드(Enter·Space)로도 켜고 끈다.
  await memo.focus();
  await page.keyboard.press("Enter");
  await expect(memo).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("Space");
  await expect(memo).toHaveAttribute("aria-checked", "true");
  await memo.click();
  await expect(memo).toHaveAttribute("aria-checked", "false");
  await seven.click();
  await entered("7");
  // 메모는 대국 저장에 들어가지 않는다(화면에만 있다).
  const saved = await page.evaluate(() =>
    localStorage.getItem("baseball-save"),
  );
  expect(saved ?? "").not.toContain("memo");
});

test("숫자야구: 하던 게임은 새로고침해도 이어 하고, 내 비밀 수도 그대로다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  // 저장은 화면 크기와 상관없다. 판을 늘 같게 둔다(SEED·MY_SECRET 설명)
  await page.goto(`/baseball?seed=${SEED}`);
  await startSolo(page);
  const secret = MY_SECRET;
  await chooseSecret(page, secret);
  await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
  await askNext(page, false);
  await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
  await page.evaluate(() => sessionStorage.setItem("keep", "1"));
  await page.goto("/baseball?keep");
  await page.getByRole("button", { name: /이어하기/ }).click();
  await expect(myRows(page)).toHaveCount(1);
  await expect(
    page.getByRole("img", { name: secret.split("").join(" ") }).first(),
  ).toBeVisible();
  // 이어서 컴퓨터 물음에도 자동으로 답한다.
  await askNext(page, false);
  await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
});

test(
  "숫자야구: 방장이 방을 만들고 친구가 링크로 들어와 한 판을 하고 판 끝 검증을 통과한다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    // 데스크톱에서만 돌린다
    const host = await context.newPage();
    const guest = await context.newPage();
    const errors: string[] = [];
    for (const p of [host, guest])
      p.on("pageerror", (e) => errors.push(e.message));

    await host.goto("/baseball?net=local");
    await host.getByRole("button", { name: /다함께 숫자야구/ }).click();
    await host.getByPlaceholder("친구에게 보일 이름").fill("방장");
    await host.getByRole("button", { name: "방 만들기", exact: true }).click();
    const link = await host.locator("input[readonly]").inputValue();
    expect(link).toContain("/baseball");

    await guest.goto(link);
    await guest.getByPlaceholder("친구에게 보일 이름").fill("철수");
    await guest.getByRole("button", { name: "들어가기" }).click();
    await expect(
      guest.getByText("방장이 시작하기를 기다리는 중"),
    ).toBeVisible();
    await expect(host.getByText("철수")).toBeVisible();
    await host.getByRole("button", { name: "시작하기" }).click();

    await chooseSecret(host, HOST_SECRET);
    await chooseSecret(guest, GUEST_SECRET);
    await guest.screenshot({
      path: info.outputPath("baseball-online-guest-start.png"),
    });

    /** 물을 차례인가(판이 끝나지 않았고) */
    const myTurn = async (p: Page) =>
      /내 차례|마지막 기회/.test((await status(p).textContent()) ?? "") &&
      !(await over(p).isVisible());
    const ended = async () =>
      (await over(host).isVisible()) && (await over(guest).isVisible());
    // 방장이 세 번째 물음에서 맞히므로 두 사람 물음은 많아야 여섯이다
    for (let i = 0; i < 6; i++) {
      await expect
        .poll(
          async () =>
            (await ended()) || (await myTurn(host)) || (await myTurn(guest)),
          { intervals: [50], timeout: 15_000 },
        )
        .toBe(true);
      if (await ended()) break;
      // 판 끝 전에는 방장 화면에 공개 결과가 없다(참가자 비밀이 보이지 않는다).
      // 판 끝(결과 상자)과 공개 줄을 한 번에 읽어, 그 사이에 판이 끝나도 틀리지 않게 한다.
      const leaked = await host.evaluate(
        () =>
          document.querySelector("[data-reveal]") !== null &&
          document.querySelector("[data-outcome]") === null,
      );
      expect(leaked).toBe(false);
      for (const p of [host, guest]) if (await myTurn(p)) await askFitting(p);
    }
    await expect(over(host)).toBeVisible();
    await expect(over(guest)).toBeVisible();
    // 판 끝: 방장 화면에 참가자 비밀이 처음 보이고, 참가자가 정한 그 수다.
    const guestSeatReveal = host.locator("[data-reveal]").nth(1);
    await expect(guestSeatReveal).toContainText("약속·답 모두 맞음");
    await expect(
      guestSeatReveal.getByRole("img", {
        name: GUEST_SECRET.split("").join(" "),
      }),
    ).toBeVisible();
    await host.screenshot({
      path: info.outputPath("baseball-online-host-end.png"),
    });

    // 방장이 나가면 기록이 공개되고, 참가자가 처음부터 다시 계산해 확인한다.
    await leaveOnline(host, "← 숫자야구");
    await expect(guest.getByText(/검증.*문제없음/)).toBeVisible({
      timeout: 15_000,
    });
    await guest.screenshot({
      path: info.outputPath("baseball-online-guest-end.png"),
    });
    expect(errors).toEqual([]);
  },
);

test(
  "숫자야구: 온라인 알림이 떠도 알림과 단추가 굴리지 않고 보인다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    await expectAlertInView(context, info, "/baseball", "숫자야구");
  },
);

test(
  "숫자야구: 방장의 창이 닫혀 게임이 끝나면 차례 안내가 남지 않는다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    await expectNoTurnAfterHostGone(
      context,
      info,
      "/baseball",
      "숫자야구",
      async (host, guest) => {
        await chooseSecret(host, HOST_SECRET);
        await chooseSecret(guest, GUEST_SECRET);
        await expect(guest.getByText("공격 중")).toHaveCount(1);
      },
    );
  },
);

test(
  "숫자야구: 초읽기에 든 상대가 끊겨도 좁은 휴대폰의 자리 판에서 이름이 보이고 글이 겹치지 않는다",
  { tag: "@only-desktop" },
  async ({ context }, info) => {
    await expectSeatFits(
      context,
      info,
      "/baseball",
      "숫자야구",
      async (host, guest) => {
        await chooseSecret(host, HOST_SECRET);
        await chooseSecret(guest, GUEST_SECRET);
        await expect(status(host)).toContainText("차례");
        if ((await status(host).textContent())?.includes("내 차례"))
          await askFitting(host);
        await expect(status(guest)).toContainText("내 차례");
      },
    );
  },
);

test(
  "숫자야구: 끝낸 판은 내 기록에 쌓이고 복기에서 한 걸음씩 다시 본다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 기록은 화면 크기와 상관없다. 판을 늘 같게 둔다(SEED·MY_SECRET 설명)
    await page.goto(`/baseball?seed=${SEED}`);
    await startSolo(page);
    await chooseSecret(page, MY_SECRET);
    await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
    await askNext(page, false);
    await expect(status(page)).toContainText("내 차례", { timeout: 15_000 });
    // 기권은 한 번 더 묻는다. 「계속하기」면 판이 그대로다.
    await page.getByRole("button", { name: "기권" }).click();
    await page.getByRole("button", { name: "계속하기" }).click();
    await expect(status(page)).toContainText("내 차례");
    await page.getByRole("button", { name: "기권" }).click();
    await page.getByRole("button", { name: "기권하기" }).click();
    await expect(status(page)).toHaveText("기권했어요.");
    await expect
      .poll(() => page.evaluate(finishedBaseballGames), { intervals: [50] })
      .toBe(1);

    await page.goto("/profile?game=baseball");
    await expect(
      page.getByRole("tab", { name: "⚾ 숫자야구" }),
    ).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("0승 1패 0무")).toBeVisible();

    await page.goto("/review");
    await page.getByRole("button", { name: /⚾ 숫자야구 · 혼자/ }).click();
    const rows = page.locator("li[data-guess]");
    // 끝난 장면부터 보인다. 처음으로 가면 물은 수가 없다.
    await expect(rows.first()).toBeVisible();
    await page.getByRole("button", { name: "처음" }).click();
    await expect(rows).toHaveCount(0);
    for (let i = 0; i < 6 && (await rows.count()) === 0; i++)
      await page.getByRole("button", { name: "한 수 앞으로" }).click();
    await expect(rows.first()).toBeVisible();
    await expect(
      page.getByText(/번째 물음/).or(page.getByText(/답: /)),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("baseball-review.png") });
  },
);

test(
  "숫자야구 배우기: 단원을 끝내고, 미션은 틀리면 다시 한다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 배우기 진행은 크기와 상관없다(공통 배우기 화면의 배치는 tutorial.spec이 세 크기로 본다)
    const touch = info.project.name.startsWith("phone");
    await page.goto("/baseball");
    await page.getByRole("button", { name: /숫자야구 배우기/ }).click();
    await expect(page.getByText(`0/${BASEBALL_LESSONS.length}`)).toBeVisible();

    // 1단원: 설명 둘 → 퀴즈 → 하나 남은 수 미션
    await page.getByRole("button", { name: /숫자야구는 어떤 게임/ }).click();
    for (let i = 0; i < 2; i++)
      await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "1S 2B" }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(myRows(page)).toHaveCount(4);
    await page.screenshot({ path: info.outputPath("baseball-mission.png") });
    await enter(page, "573", "물어보기", touch);
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await expect(page.getByText("단원 완료!")).toBeVisible();
    await page.getByRole("button", { name: "단원 목록으로" }).click();
    await expect(page.getByText(`1/${BASEBALL_LESSONS.length}`)).toBeVisible();

    // 2단원: 자리를 틀리면 실패, 다시 해서 맞히면 성공
    await page.getByRole("button", { name: /아웃으로 숫자 지우기/ }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "1·5·9" }).click();
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await enter(page, "195", "물어보기", touch);
    await expect(page.getByRole("dialog", { name: "미션 실패" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "다시 하기" }).click();
    await expect(myRows(page)).toHaveCount(4);
    await enter(page, "915", "물어보기", touch);
    await expect(page.getByRole("dialog", { name: "미션 성공" })).toBeVisible({
      timeout: 10_000,
    });
    // 미션 다음 쪽으로 이어진다. 모든 단원의 모든 쪽과 정답은 lessons-walk.test.tsx가 같은 화면으로 끝까지 넘긴다
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    await next();
    await expect(page.getByText("답은 아홉 가지")).toBeVisible();
    await next();
    await page.getByRole("button", { name: "768", exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await page.screenshot({ path: info.outputPath("baseball-learn-nine.png") });

    // 튜토리얼 대국은 이어하기에 남지 않는다.
    await page.goto("/baseball");
    await expect(
      page.getByText(`1/${BASEBALL_LESSONS.length} 단원 마침`),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /이어하기/ })).toHaveCount(0);
  },
);

/** 비밀 수 `secret`에 `guess`를 물으면 나오는 답(「스트라이크-볼」) */
function countOf(secret: string, guess: string): string {
  let strikes = 0;
  let balls = 0;
  [...guess].forEach((d, i) => {
    if (secret[i] === d) strikes++;
    else if (secret.includes(d)) balls++;
  });
  return `${strikes}-${balls}`;
}

/** 기록 줄 글(「1회 … 1S 2B」, 「아웃」)에서 읽은 답(「스트라이크-볼」) */
function countInRow(text: string): string {
  const strikes = text.match(/(\d)S/)?.[1] ?? "0";
  const balls = text.match(/(\d)B/)?.[1] ?? "0";
  return `${strikes}-${balls}`;
}

/** 화면의 내 물음과 답에 모두 맞는 수 가운데 가장 작은 수를 묻고, 답이 올 때까지 기다린다. 맞혔으면 참 */
async function askCandidate(page: Page, touch: boolean): Promise<boolean> {
  const rows = await myRows(page).evaluateAll((items) =>
    items.map((r) => ({
      guess: r.getAttribute("data-guess") ?? "",
      text: r.textContent ?? "",
    })),
  );
  const guess = NUMBERS.find((n) =>
    rows.every((r) => countOf(n, r.guess) === countInRow(r.text)),
  ) as string;
  await enter(page, guess, "물어보기", touch);
  await expect(myRows(page)).toHaveCount(rows.length + 1);
  const last = myRows(page).last();
  await expect(last).not.toContainText("답 기다리는 중");
  return countInRow((await last.textContent()) ?? "") === "3-0";
}

test(
  "숫자야구 배우기 실전: 처음부터 맞히는 미션을 마치면 후보 밖의 수 묻기로 이어진다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto(`/baseball?seed=${LEARN_SEED}`);
    await page.getByRole("button", { name: /숫자야구 배우기/ }).click();
    // 단원은 잠그지 않으니 실전부터 바로 연다
    await page.getByRole("button", { name: /실전/ }).click();
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    await next();
    await page.getByRole("button", { name: "미션 시작" }).click();
    // 남은 후보 가운데 가장 작은 수를 차례로 물으면 어떤 비밀이든 8번 안에 맞힌다(1절 ①)
    const success = page.getByRole("dialog", { name: "미션 성공" });
    for (let i = 0; i < 10; i++) if (await askCandidate(page, false)) break;
    await expect(success).toBeVisible({ timeout: 10_000 });
    await next();
    await expect(page.getByText("후보 밖의 수 묻기")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baseball-learn-outside.png"),
    });
    await next();
    await page.getByRole("button", { name: "741", exact: true }).click();
    await expect(page.getByText("정답이에요!")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baseball-learn-outside-quiz.png"),
    });
    // 괄호 안의 항이 많은 풀이 셈식도 좁은 칸에서 기호가 줄 끝에 남거나 넘치지 않는다(「(2×2 + 3×3 + / 2×2 …) ÷ 9」)
    const solution = page
      .locator("main [data-live-box]")
      .filter({ hasText: "정답이에요!" });
    const signs = await signSplits(solution, SIGN_WIDTHS);
    expect(signs.split).toEqual([]);
    expect(signs.checked).toBeGreaterThan(0);
    expect((await overflowingGlue(solution, [160, 200, 240])).over).toEqual([]);
  },
);

test(
  "숫자야구 배우기 실전 뒷부분: 남긴 쪽부터 이어 6번 안에·고수와 한 판 미션을 마치면 단원을 마친다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    // 앞의 퀴즈 열여섯은 lessons-walk.test.tsx가 넘긴다. 여기서는 「남은 후보 화면 쓰기」 쪽까지 보다 나간 진행 기록을 두고
    // 잇는다. 단원에 쪽이 늘거나 줄면 아래 「남은 후보 화면 쓰기」 확인이 실패하니 이 번호를 고친다
    const SCREEN_PAGE = 20;
    await page.addInitScript(
      (resume) =>
        localStorage.setItem(
          "baseball-tutorial",
          JSON.stringify({ state: { completed: [], resume }, version: 0 }),
        ),
      { real: SCREEN_PAGE },
    );
    await page.goto(`/baseball?seed=${LEARN_SEED}`);
    await page.getByRole("button", { name: /숫자야구 배우기/ }).click();
    await page.getByRole("button", { name: /실전/ }).click();
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    const success = page.getByRole("dialog", { name: "미션 성공" });
    // 남은 후보 화면 쓰기: 설명 한 쪽 → 6번 안에 미션. 미션 판에 후보 수와 메모 스위치가 있다
    // (횟수 판정은 tutorial.test.ts가 ③으로 504개를 모두 풀어 본다). 씨앗 9의 비밀은 4번째에 맞는다
    await expect(page.getByText("남은 후보 화면 쓰기")).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baseball-learn-screen.png"),
    });
    await next();
    await expect(
      page.getByRole("heading", { name: "미션: 6번 안에" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(page.locator("[data-candidates]").first()).toHaveAttribute(
      "data-candidates",
      "504",
    );
    await expect(page.getByRole("switch", { name: "✎ 메모" })).toBeVisible();
    await page.screenshot({
      path: info.outputPath("baseball-learn-screen-mission.png"),
    });
    for (let i = 0; i < 6; i++) if (await askCandidate(page, false)) break;
    await expect(success).toBeVisible({ timeout: 10_000 });
    await next();
    // 고수와 한 판: 서로 맞히기 미션. 상대는 컴퓨터 고수이고 먼저 내 비밀 수를 정한다. 판 끝까지 두어 성공 덮개를 본다
    // (지지 않으면 성공·지면 실패는 tutorial.test.ts, ③대로 두었을 때 이김·비김·짐 수는 bench duel-expert.strength.ts)
    await expect(
      page.getByRole("heading", { name: "미션: 고수와 한 판" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "미션 시작" }).click();
    await expect(page.getByText("컴퓨터(고수)").first()).toBeVisible();
    await expect(status(page)).toContainText("내 비밀 수를 정하세요");
    await page.screenshot({
      path: info.outputPath("baseball-learn-expert-mission.png"),
    });
    await chooseSecret(page, MY_SECRET);
    for (let i = 0; i < 10; i++) {
      await expect(
        status(page)
          .filter({ hasText: /내 차례|마지막 기회/ })
          .or(success),
      ).toBeVisible({ timeout: 15_000 });
      if (await success.isVisible()) break;
      if (await askCandidate(page, false)) break;
    }
    await expect(success).toBeVisible({ timeout: 15_000 });
    await page.screenshot({
      path: info.outputPath("baseball-learn-expert-success.png"),
    });
    await next();
    await expect(page.getByText("단원 완료!")).toBeVisible();
  },
);

test(
  "숫자야구 배우기 「비밀 수와 공정한 답」: 공정 규칙 퀴즈 뒤에 맞힐 확률 키우기 여덟 문제가 이어진다",
  { tag: "@only-desktop" },
  async ({ page }, info) => {
    await page.goto("/baseball");
    await page.getByRole("button", { name: /숫자야구 배우기/ }).click();
    // 단원은 잠그지 않으니 넷째 단원부터 바로 연다
    await page.getByRole("button", { name: /비밀 수와 공정한 답/ }).click();
    const next = () =>
      page.getByRole("button", { name: "다음", exact: true }).click();
    const answer = async (option: string) => {
      await page.getByRole("button", { name: option, exact: true }).click();
      await expect(page.getByText("정답이에요!")).toBeVisible();
    };
    await next();
    await next();
    await answer("판이 끝나 내가 공개할 때");
    await next();
    await answer("비긴다");
    await next();
    await expect(page.getByText("맞힐 확률 키우기")).toBeVisible();
    await page.screenshot({ path: info.outputPath("baseball-learn-win.png") });
    await next();
    // 정답은 win-lessons.test.ts가 비밀 수마다 따라가 직접 센 확률로 다시 센다(한 번 남음·두 번 남음이 번갈아)
    for (const [i, option] of [
      "138",
      "213",
      "375",
      "465",
      "846",
      "981",
      "549",
      "534",
    ].entries()) {
      await answer(option);
      if (i < 2)
        await page.screenshot({
          path: info.outputPath(`baseball-learn-win-quiz-${i + 1}.png`),
        });
      await next();
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
  },
);

test(
  "숫자야구: 비밀 수를 정하기 전에 설정의 「그만하기」로 끝내도 기권패로 세지 않고 그만둔 게임으로 남는다",
  {
    tag: "@only-desktop",
  },
  async ({ page }, info) => {
    await page.goto(`/baseball?seed=${SEED}`);
    await startSolo(page);
    // 컴퓨터는 비밀 수를 정했고 나만 남은 때: 끊긴 사람을 기다리지 않는 끝내기였다면 내가 졌다.
    await expect(status(page)).toContainText("내 비밀 수를 정하세요");
    await quitFromSettings(page);
    await expectQuitEnd(page, "baseball");
    // 혼자 그만둔 게임에는 공개 확인 상자(「아직 공개하지 않았어요.」)가 없다.
    await expect(page.getByText("아직 공개하지 않았어요.")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("baseball-quit.png") });
  },
);

test("숫자야구 옵션: 「후보 수 보이기」는 켜고 끄는 스위치", async ({
  page,
}, info) => {
  await page.goto("/baseball");
  await page.getByRole("button", { name: "옵션" }).click();
  await expectSwitchFlips(page, "지금까지 답과 맞는 후보 수 보이기");
  await page.screenshot({
    path: `test-results/screens/toggle-switch-baseball-${info.project.name}.png`,
    fullPage: true,
  });
});
