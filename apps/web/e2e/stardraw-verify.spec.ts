import { WARN_BOX } from "../src/stardraw/verify/warn-box";
import { expect, fixStardrawClock, test } from "./test";
import { brokenWords, renderedLines, widenText } from "./word-wrap";

test.beforeEach(({ page }) => fixStardrawClock(page));

// 검증하기 페이지: 시험 값이 이 브라우저에서 다시 계산돼 기대값과 같고, 장부 전체 검사가 통과를 보이며,
// 휴대폰 세로에서 가로로 넘치지 않는다(배치는 한 크기로 충분하다)
test(
  "검증하기: 시험 값 다시 계산과 장부 전체 검사가 통과한다",
  { tag: "@only-phone-portrait" },
  async ({ page }, info) => {
    // 휴대폰 세로 한 크기로 본다
    await page.goto("/stardraw/verify");
    await expect(page.getByRole("heading", { name: "검증하기" })).toBeVisible();
    // 화면을 거치지 않는 길: 터미널 검사기와 화면 코드 해시 비교
    await expect(
      page.getByRole("heading", { name: "터미널 검사기" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "/build-hashes.json" }),
    ).toHaveAttribute("href", "/build-hashes.json");

    // 무거운 것(Argon2 16MB)을 뺀 시험 값은 저절로 계산된다
    await expect(
      page
        .locator("[data-vector][data-status='wait']")
        .filter({ hasNot: page.getByRole("button") }),
    ).toHaveCount(0);
    await expect(page.locator("[data-vector][data-status='fail']")).toHaveCount(
      0,
    );
    expect(
      await page.locator("[data-vector][data-status='pass']").count(),
    ).toBeGreaterThan(20);

    // 빌드에 서버 주소가 없으면 이 기기의 연습 장부를 검사한다
    await page.getByRole("button", { name: "장부 전체 검사" }).click();
    const result = page.locator("[data-check-result]");
    await expect(result).toHaveAttribute("data-check-result", "pass");
    await expect(
      result.locator("[data-check-item='timestamp'][data-status='skip']"),
    ).toBeVisible();
    // 항목 이름과 설명은 가장 좁은 휴대폰에서도 낱말 중간에서 갈리지 않는다
    const size = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 700 });
    const words = await brokenWords(result.locator("[data-check-text]"));
    expect(words.checked).toBeGreaterThan(10);
    expect(words.broken).toEqual([]);
    // 이 빌드에는 서버 장부가 없어, 서버 장부에서만 나오는 글은 같은 칸에 넣어 잰다.
    // 앵커에서 받지 못한 회차가 여섯이면 다섯까지 적고 나머지는 수로 적는다
    const detail = result
      .locator("[data-check-item='anchor'] [data-check-text]")
      .last();
    const before = await detail.evaluate((el) => el.innerHTML);
    const write = (text: string) =>
      detail.evaluate((el, t) => {
        el.textContent = t;
      }, text);
    for (const text of [
      "앵커 저장소에서 처음 일정표를 받지 못했습니다",
      "10개 가운데 4개 확인 / 받지 못함: 5회차, 6회차, 7회차, 8회차, 9회차 외 1개",
    ]) {
      await write(text);
      expect((await brokenWords(detail)).broken).toEqual([]);
    }
    // 주의는 항목 목록이 아니라 위 상자에 적는다
    await result.evaluate((el, className) => {
      const box = document.createElement("p");
      box.className = className;
      box.dataset.testWarn = "";
      box.textContent =
        "주의: 앵커의 기록 해시 — 10개 가운데 2개 확인 / 중간에 빠진 기록: 2회차, 3회차 / 기록 없음: 5회차, 6회차, 7회차, 8회차, 9회차 외 1개";
      el.firstElementChild?.after(box);
    }, WARN_BOX);
    const box = result.locator("[data-test-warn]");
    expect((await brokenWords(box)).broken).toEqual([]);
    // 실패 설명에는 빈칸 없는 64자 해시가 든다. 항목 칸도 주의 상자도 이런 글에 넘치지 않는다
    const hash = `계산 ${"0f".repeat(32)}, 파일 ${"1e".repeat(32)}`;
    await write(hash);
    await box.evaluate((el, text) => {
      el.textContent = text;
    }, hash);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
    for (const el of [result, box])
      expect(
        await el.evaluate((e) => e.scrollWidth - e.clientWidth),
      ).toBeLessThanOrEqual(0);
    await box.evaluate((el) => el.remove());
    await detail.evaluate((el, html) => {
      el.innerHTML = html;
    }, before);
    // 큰 글이 두 줄이 되면 「건너뜀 n」이 통째로 아랫줄로 간다(글꼴이 넓은 기기에서도)
    const headline = result.locator("[data-check-headline]");
    await widenText(headline);
    const lines = await renderedLines(headline);
    expect(lines.at(-1)).toMatch(/(^|· )건너뜀 \d+$/);
    expect(lines.join(" ").replaceAll("\u00a0", " ")).toMatch(
      /^확인한 항목은 모두 통과했습니다 · 건너뜀 \d+$/,
    );
    if (size) await page.setViewportSize(size);
    // 국장 열쇠 내력(운영 기록, docs/36 11-12)
    await expect(result.locator("[data-director-history]")).toContainText(
      "국장 패스키 지정 기록이 없습니다",
    );

    // 콘솔 함수도 같은 검사를 부른다
    const viaConsole = await page.evaluate(async () => {
      const api = (
        window as unknown as {
          stardraw: { verify(): Promise<{ problems: unknown[] }> };
        }
      ).stardraw;
      return (await api.verify()).problems.length;
    });
    expect(viaConsole).toBe(0);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({
      path: info.outputPath("stardraw-verify.png"),
      fullPage: true,
    });
  },
);
