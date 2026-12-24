import type { TestInfo } from "@playwright/test";

import { resizeTable } from "./resize";
import { expect, type Page } from "./test";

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
    for (const el of document.querySelectorAll("[data-seat]"))
      add("plate", el, `자리 판 ${el.getAttribute("data-seat")}`);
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
