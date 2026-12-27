// 하트 배우기 입문 단원: 미션 앞까지 쪽마다 넘기며 글과 점수 표가 좁은 휴대폰에서도 읽히는지 보고, 퀴즈를 모두 맞힌다.
// 미션과 진도 저장은 hearts.spec.ts가 본다
import { HEARTS_LESSONS } from "../src/hearts/tutorial";
import { atLeastOne } from "./at-least-one";
import { prepareFast } from "./fast";
import { expect, test } from "./test";
import {
  checkMarkSplits,
  everyPixel,
  linesBreakAtSpaces,
  renderedLinesAll,
} from "./word-wrap";

for (const id of ["goal", "pass", "queen", "moon", "options"]) {
  const lesson = HEARTS_LESSONS.find((l) => l.id === id);
  if (!lesson) throw new Error(`없는 단원: ${id}`);
  test(`하트 배우기 「${lesson.title}」: 글은 낱말 경계에서만 줄이 바뀌고, 점수 표는 상자 안에 들고, 퀴즈를 모두 푼다`, async ({
    page,
  }, info) => {
    const project = info.project.name;
    await prepareFast(page, {});
    if (project === "phone-portrait")
      await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/hearts");
    await page.getByRole("button", { name: /하트 배우기/ }).click();
    await page.getByRole("button", { name: new RegExp(lesson.title) }).click();
    const bar = page.getByRole("progressbar", { name: "단원 쪽" });
    for (const [i, step] of lesson.steps.entries()) {
      const what = `${i + 1}쪽`;
      const shot = (solved = "") =>
        page.screenshot({
          path: `test-results/hearts-${id}-${String(i + 1).padStart(2, "0")}${solved}-${project}.png`,
          fullPage: true,
        });
      await expect(bar).toHaveAttribute("aria-valuenow", String(i + 1));
      if (step.kind === "mission") {
        await expect(
          page.getByRole("button", { name: "미션 시작" }),
        ).toBeVisible();
        return;
      }
      if (step.kind === "explain")
        await expect(
          page.getByRole("heading", { name: step.title }),
        ).toBeVisible();
      for (const p of await atLeastOne(page.locator("main p"))) {
        const { words, lineWords } = await linesBreakAtSpaces(p);
        // 무늬 그림의 숨은 글자는 너비가 없어 앞줄 끝에 붙어 재지고, 「·」 뒤는 줄이 바뀌어도 된다
        const pieces = (ws: string[]) =>
          ws
            .flatMap((w) => w.split(/(?<=·)/))
            .map((w) => w.replace(/[♠◆♥♣]/g, ""))
            .filter(Boolean);
        expect(pieces(lineWords), what).toEqual(pieces(words));
      }
      if (step.kind === "quiz" && step.scene?.board) {
        const table = page.locator("[data-scene] table");
        await expect(table.locator("tbody tr")).toHaveCount(4);
        const overflow = await table.evaluate((el) => {
          const box = (el.parentElement as HTMLElement).getBoundingClientRect();
          return el.getBoundingClientRect().right - box.right;
        });
        expect(overflow, what).toBeLessThanOrEqual(0);
        // 이름과 수는 한 줄이다(「민 / 준」으로 갈리지 않는다)
        for (const { lines } of await renderedLinesAll(
          table.locator("tbody th, tbody td"),
        ))
          expect(lines, what).toHaveLength(1);
      }
      await shot();
      if (step.kind === "quiz") {
        // 무늬 기호는 그림으로 그려져 읽는 이름에서 「·」 뒤에 빈칸이 붙는다
        const option = (step.options[step.answer] as string)
          .replace(/[()]/g, "\\$&")
          .replace(/\s/g, "\\s")
          .replaceAll("·", "· ?");
        await page
          .getByRole("button", { name: new RegExp(`^${option}$`) })
          .click();
        await expect(page.getByText("정답이에요!")).toBeVisible();
        await shot("-solved");
      }
      await page.getByRole("button", { name: "다음", exact: true }).click();
    }
    await expect(page.getByText("단원 완료!")).toBeVisible();
  });
}

test("배우기 정답 표시 ✓는 어느 폭에서도 마지막 낱말과 같은 줄에 있다", {
  tag: "@only-desktop",
}, async ({ page }) => {
  await prepareFast(page, {});
  await page.goto("/hearts");
  await page.getByRole("button", { name: /하트 배우기/ }).click();
  await page.getByRole("button", { name: /하트는 어떤 게임/ }).click();
  for (let i = 0; i < 2; i++)
    await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "나와 서연", exact: true }).click();
  const option = page.getByRole("button", { name: /^나와 서연\s✓$/ });
  // 「서연 ✓」 한 덩이가 들어가는 폭부터 잰다(더 좁으면 넘침을 막으려고 낱말 안도 끊는다)
  const widths = everyPixel(90, 240);
  const glued = await checkMarkSplits(option, widths);
  expect(glued.checked).toBe(widths.length);
  expect(glued.split).toEqual([]);
  // 대조: 보통 빈칸이면 ✓만 떨어지는 폭이 있다(이 재는 법이 실제로 잡는다)
  await option.evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode())
      n.textContent = (n.textContent ?? "").replace("\u00a0✓", " ✓");
  });
  const loose = await checkMarkSplits(option, widths);
  expect(loose.split.length).toBeGreaterThan(0);
});
