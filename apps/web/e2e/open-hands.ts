import type { TestInfo } from "@playwright/test";

import { resizeTable } from "./resize";
import { expect, type Page } from "./test";
import { widenText } from "./word-wrap";

/** 다시 보기에서 모든 패를 펼쳤을 때 재는 화면: 좁은 휴대폰 둘, 보통 휴대폰, 눕힌 휴대폰, PC */
const OPEN_SIZES = [
  { width: 320, height: 568 },
  { width: 320, height: 640 },
  { width: 390, height: 844 },
  { width: 740, height: 360 },
  { width: 1280, height: 720 },
];

/**
 * 펼친 패·자리 판·판에 놓인 카드 가운데 서로 가리거나 화면 밖으로 나간 것, 제 상자를 벗어난 펼친 카드를 찾는다.
 * 손패끼리는 본디 포개 놓으니 펼친 패나 자리 판이 낀 짝만 본다. 낸 카드는 조금 기울어 있어 6px까지는 봐준다
 */
function openHandProblems(page: Page) {
  return page.evaluate(() => {
    type Item = {
      name: string;
      kind: "open" | "plate" | "card";
      rect: DOMRect;
    };
    const items: Item[] = [];
    const add = (kind: Item["kind"], el: Element, name: string) => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) items.push({ kind, name, rect });
    };
    const problems: string[] = [];
    const opens = [...document.querySelectorAll("[data-open-hand]")];
    let chips = 0;
    opens.forEach((el, i) => {
      add("open", el, `펼친 패 ${i + 1}`);
      const box = el.getBoundingClientRect();
      for (const chip of el.children) {
        chips++;
        const face = chip.firstElementChild as HTMLElement;
        const r = face.getBoundingClientRect();
        if (
          r.right > box.right + 0.5 ||
          r.bottom > box.bottom + 0.5 ||
          face.scrollWidth > face.clientWidth + 1
        )
          problems.push(`펼친 패 ${i + 1}의 「${face.innerText}」가 넘친다`);
      }
    });
    for (const el of document.querySelectorAll("[data-joker-tag]"))
      add("open", el, `「${(el as HTMLElement).innerText}」`);
    // 자리 판에 적은 공약은 가장 긴 글이어도 판 안에 든다
    for (const bid of document.querySelectorAll("[data-open-bid]")) {
      const longest = bid.cloneNode() as HTMLElement;
      longest.textContent = "노기루다 13";
      longest.style.whiteSpace = "nowrap";
      bid.after(longest);
      const b = bid.getBoundingClientRect();
      const width = longest.getBoundingClientRect().width;
      longest.remove();
      const plate = bid.closest("[data-seat]")?.getBoundingClientRect();
      if (
        !plate ||
        b.left + width > plate.right - 1 ||
        b.top < plate.top ||
        b.bottom > plate.bottom
      )
        problems.push(`공약 「${bid.textContent}」이 자리 판을 벗어난다`);
    }
    for (const el of document.querySelectorAll("[data-seat]")) {
      add("plate", el, `자리 판 ${el.getAttribute("data-seat")}`);
      // 글자 칸은 글자보다 조금 높아, 테두리(1px) 안에 들면 이름이 테두리에 닿지 않는다
      const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const name = document.createRange();
      if (texts.nextNode()) name.selectNodeContents(texts.currentNode);
      const gap =
        name.getBoundingClientRect().top - el.getBoundingClientRect().top;
      if (gap < 1)
        problems.push(
          `자리 판 ${el.getAttribute("data-seat")}의 「${name}」이 위 테두리에 닿는다`,
        );
    }
    for (const el of document.querySelectorAll("[data-card], [data-pile]"))
      if (!el.closest("[data-open-hand]"))
        add("card", el, `카드 ${el.getAttribute("data-card") ?? "더미"}`);
    // 자리 판 안에 뜬 말풍선(원카드 「잡혔다!」)과 공약은 그 판의 이름·장수를 가리지 않는다
    for (const bubble of document.querySelectorAll(
      "[data-bubble], [data-open-bid]",
    )) {
      const b = bubble.getBoundingClientRect();
      const plate = bubble.closest("[data-seat]");
      if (!plate) continue;
      const texts = document.createTreeWalker(plate, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const node = texts.currentNode;
        if (bubble.contains(node)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const r = range.getBoundingClientRect();
        const w = Math.min(b.right, r.right) - Math.max(b.left, r.left);
        const h = Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top);
        if (w > 0 && h > 1)
          problems.push(`말풍선이 「${node.textContent}」를 가린다`);
      }
    }
    const SLACK = 6;
    items.forEach((a, i) => {
      if (
        a.kind !== "card" &&
        (a.rect.left < 0 || a.rect.right > window.innerWidth)
      )
        problems.push(`${a.name} 화면 밖`);
      for (const b of items.slice(i + 1)) {
        if (a.kind === "card" && b.kind === "card") continue;
        const slack = a.kind === "card" || b.kind === "card" ? SLACK : 1;
        const w =
          Math.min(a.rect.right, b.rect.right) -
          Math.max(a.rect.left, b.rect.left);
        const h =
          Math.min(a.rect.bottom, b.rect.bottom) -
          Math.max(a.rect.top, b.rect.top);
        if (w > slack && h > slack) problems.push(`${a.name} × ${b.name}`);
      }
    });
    return { chips, problems };
  });
}

/**
 * 좁은 휴대폰과 눕힌 휴대폰에서 다음 걸음으로 가면 뜨는 효과 글자(「지호에게서 3장을 받았어요.」)가 화면 안에 든다.
 * 글자는 1초쯤 뒤에 사라지니 뜨는 순간의 자리를 적어 두고 본다. 걸음은 그 걸음에 머문 채 끝난다
 */
export async function expectEffectInside(page: Page, text: RegExp) {
  for (const size of [
    { width: 740, height: 360 },
    { width: 320, height: 640 },
  ]) {
    await resizeTable(page, size.width, size.height);
    await page.evaluate(() => {
      const seen: { text: string; left: number; right: number }[] = [];
      Object.assign(window, { seenEffects: seen });
      new MutationObserver(() => {
        const el = document.querySelector<HTMLElement>("[data-effect]");
        if (!el || seen.some((s) => s.text === el.innerText)) return;
        // 튀어나오는 연출로 커지고 작아져, 배치에서 정한 폭으로 센다
        const left = el.offsetLeft - el.offsetWidth / 2;
        const right = left + el.offsetWidth;
        seen.push({ text: el.innerText, left, right });
      }).observe(document.body, { childList: true, subtree: true });
    });
    await page.getByRole("button", { name: "한 걸음 앞으로" }).click();
    const effect = async () => {
      const seen = await page.evaluate(
        () =>
          (
            window as unknown as {
              seenEffects: { text: string; left: number; right: number }[];
            }
          ).seenEffects,
      );
      return seen.find((s) => text.test(s.text));
    };
    await expect.poll(effect, `${size.width}×${size.height}`).toBeTruthy();
    const { left, right } = (await effect()) as { left: number; right: number };
    expect(left, `${size.width} 왼쪽`).toBeGreaterThanOrEqual(0);
    expect(right, `${size.width} 오른쪽`).toBeLessThanOrEqual(size.width);
    if (size.width === 740)
      await page.getByRole("button", { name: "한 걸음 뒤로" }).click();
  }
}

/** 도중에 그만둔 게임의 끝: 손패가 남아 있어도 결과 상자가 화면 안에 다 보이고, 펼친 패가 그 뒤에 남지 않는다 */
export async function expectQuitPanel(page: Page, info: TestInfo) {
  for (const size of OPEN_SIZES) {
    await resizeTable(page, size.width, size.height);
    const message = `${size.width}×${size.height}`;
    await expect(
      page.getByText("게임을 중간에 끝냈어요"),
      message,
    ).toBeInViewport({ ratio: 1 });
    for (const name of ["처음으로", "게임 목록"])
      await expect(
        page.locator(".panel-area").getByText(name, { exact: true }),
        message,
      ).toBeInViewport({ ratio: 1 });
    await expect(page.locator("[data-open-hand]")).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`quit-${size.width}x${size.height}.png`),
    });
  }
}

/**
 * 눕힌 휴대폰의 낮은 자리 판에서 `button`을 `steps`번 눌러 가는 동안 이름과 장수가 판 안에서 제자리에 있는지 본다.
 * `marks`(「차례」·「주공」·「점수」)가 그 사이에 정말 붙거나 떨어졌는지도 확인한다. 걸음은 끝난 자리에 머문다
 */
export async function expectNamesStill(
  page: Page,
  button: "한 걸음 앞으로" | "한 걸음 뒤로",
  steps: number,
  marks: string[],
) {
  await resizeTable(page, 740, 360);
  const places = new Map<string, Set<string>>();
  const texts = new Map<string, Set<string>>();
  for (let k = 0; k <= steps; k++) {
    if (k > 0) await page.getByRole("button", { name: button }).click();
    const plates = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("[data-seat]")]
        .filter((el) => el.querySelector("[data-count]"))
        .map((el) => {
          const top = el.getBoundingClientRect().top;
          const at = (e: Element | null | undefined) =>
            Math.round(((e?.getBoundingClientRect().top ?? 0) - top) * 10) / 10;
          return {
            seat: el.dataset.seat ?? "",
            place: `이름 ${at(el.querySelector("span"))} 장수 ${at(el.querySelector("[data-count]"))}`,
            text: el.innerText,
          };
        }),
    );
    for (const { seat, place, text } of plates) {
      places.set(seat, (places.get(seat) ?? new Set()).add(place));
      texts.set(seat, (texts.get(seat) ?? new Set()).add(text));
    }
  }
  for (const mark of marks) {
    const changed = [...texts.values()].some(
      (seen) =>
        [...seen].some((t) => t.includes(mark)) &&
        [...seen].some((t) => !t.includes(mark)),
    );
    expect(changed, `「${mark}」가 붙거나 떨어진 자리가 있다`).toBe(true);
  }
  expect(places.size).toBeGreaterThan(0);
  for (const [seat, seen] of places)
    expect([...seen], `자리 ${seat}의 이름과 장수`).toHaveLength(1);
}

/** 마이티 자리 판에 가장 긴 장수·돈·점수를 넣고 CI의 넓은 글꼴만큼 키워도 줄이 판 밖으로 나가지 않는다 */
export async function expectLongestFits(page: Page) {
  const plates = page.locator("[data-seat]:has([data-count])");
  const n = await plates.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const copy = await plates.nth(i).evaluateHandle((el) => {
      const twin = el.cloneNode(true) as HTMLElement;
      twin.removeAttribute("data-seat");
      const rows = [...twin.children] as HTMLElement[];
      const [count, money] = rows[1]?.children ?? [];
      const last = rows.at(-1);
      if (!count || !money || !last) throw new Error("석 줄이 아니다");
      count.textContent = "13장";
      money.textContent = "-6400";
      last.innerHTML = "<span>점수 20장</span>";
      twin.dataset.longest = "";
      el.after(twin);
      return twin;
    });
    await widenText(page.locator("[data-longest]"));
    const over = await copy.evaluate((el) =>
      ([...el.children] as HTMLElement[])
        .filter((row) => row.scrollWidth > row.clientWidth)
        .map((row) => row.innerText),
    );
    await copy.evaluate((el) => el.remove());
    expect(over).toEqual([]);
  }
}

/** 화면 크기를 바꿔 가며, 펼친 카드가 `chips`장 모두 보이고 아무것도 서로 가리지 않는지 본다 */
export async function expectHandsApart(
  page: Page,
  chips: number,
  info: TestInfo,
  shot: string,
) {
  for (const size of OPEN_SIZES) {
    await resizeTable(page, size.width, size.height);
    // 카드는 새 자리로 미끄러져 가니 다 옮겨질 때까지 기다린다
    await expect
      .poll(() => openHandProblems(page), {
        message: `${shot} ${size.width}×${size.height}`,
      })
      .toEqual({ chips, problems: [] });
    await page.screenshot({
      path: info.outputPath(`open-${shot}-${size.width}x${size.height}.png`),
    });
  }
}
