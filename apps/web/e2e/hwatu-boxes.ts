import type { Locator } from "./test";

/*
 * 화투 판의 상자 재기: 가운데 판의 카드와 글, 내 단추 칸이 서로 겹치거나 밖으로 나갔는지. 바깥 값을 쓰지 않고 브라우저 안에서
 * 한 번에 잰다
 */

/** 가운데 판에서 더미·뒤집은 패·뻑 글, 바닥 카드, 상대 손패 뒷면, 판 아래 글이 서로 겹치거나 판 밖으로 나간 것 */
export const pileProblems = (board: Locator): Promise<string[]> =>
  board.evaluate((el) => {
    type Box = { name: string; r: DOMRect };
    const boxes = (kind: string, root: ParentNode, selector: string): Box[] =>
      [...root.querySelectorAll<HTMLElement>(selector)].map((e) => ({
        name: `${kind} ${e.dataset.card ?? ""}`.trim(),
        r: e.getBoundingClientRect(),
      }));
    /** 화면에 보이는 글 자리(줄임표로 줄인 글은 줄인 만큼만) */
    const text = (e: HTMLElement): Box => {
      const range = document.createRange();
      range.selectNodeContents(e);
      const all = range.getBoundingClientRect();
      const box = e.getBoundingClientRect();
      const left = Math.max(all.left, box.left);
      const right = Math.min(all.right, box.right);
      return {
        name: `글 「${e.innerText}」`,
        r: new DOMRect(left, all.top, right - left, all.height),
      };
    };
    const deck = el.querySelector('[aria-label^="더미"]') as Element;
    const flipped = [...el.querySelectorAll("[data-card]")].find(
      (e) => !e.closest('[aria-label="바닥"]'),
    )?.parentElement;
    const piles: Box[] = [
      { name: "더미", r: deck.getBoundingClientRect() },
      ...(flipped
        ? [{ name: "뒤집은 패", r: flipped.getBoundingClientRect() }]
        : []),
      ...boxes("뻑", el, "[data-ppuk]"),
      ...[...el.querySelectorAll<HTMLElement>("[data-pile-count]")].map(text),
    ];
    const lines = [...el.querySelectorAll<HTMLElement>("p")]
      .filter(
        (p) =>
          !p.matches("[data-ppuk]") &&
          !p.closest('[aria-label="바닥"]') &&
          p.innerText.trim() !== "",
      )
      .map(text);
    const fans = boxes("뒷면", document, "[data-fan] > span");
    const cards = boxes("바닥", el, '[aria-label="바닥"] [data-card]');
    const over = (a: Box, b: Box) =>
      Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 &&
      Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1;
    const problems: string[] = [];
    for (const list of [piles, lines])
      for (const [i, a] of list.entries())
        for (const b of list.slice(i + 1))
          if (over(a, b)) problems.push(`${a.name}·${b.name}`);
    for (const a of [...piles, ...cards])
      for (const b of [...lines, ...fans])
        if (over(a, b)) problems.push(`${a.name}·${b.name}`);
    const board = el.getBoundingClientRect();
    for (const { name, r } of [...piles, ...cards, ...lines])
      if (
        r.left < board.left ||
        r.right > board.right ||
        r.top < board.top - 1 ||
        r.bottom > board.bottom + 1
      )
        problems.push(`판 밖: ${name}`);
    // 뻑으로 쌓인 달은 줄이지 않는다
    for (const e of el.querySelectorAll("[data-ppuk-line]"))
      if (
        e.getBoundingClientRect().right >
        (e.parentElement as Element).getBoundingClientRect().right + 0.5
      )
        problems.push(`잘림: ${e.textContent}`);
    return problems;
  });

/** 내 단추 칸에서 화면·칸 밖으로 나가거나, 서로 겹치거나, 글이 넘치거나, 누르기에 낮은 단추와 글 */
export const actionProblems = (actions: Locator): Promise<string[]> =>
  actions.evaluate((el) => {
    const narrow = "narrow" in (el as HTMLElement).dataset;
    const box = el.getBoundingClientRect();
    const items = [...el.querySelectorAll<HTMLElement>("button, p")].map(
      (e) => ({ e, name: e.innerText, r: e.getBoundingClientRect() }),
    );
    const problems: string[] = [];
    for (const [i, { e, name, r }] of items.entries()) {
      if (
        r.top < box.top - 0.5 ||
        r.bottom > box.bottom + 0.5 ||
        r.left < box.left - 0.5 ||
        r.right > box.right + 0.5 ||
        r.bottom > window.innerHeight
      )
        problems.push(`칸 밖: ${name}`);
      if (e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight)
        problems.push(`넘침: ${name}`);
      if (e.tagName === "BUTTON" && r.height < (narrow ? 40 : 36))
        problems.push(`낮음: ${name} ${r.height}px`);
      for (const b of items.slice(i + 1))
        if (
          Math.min(r.right, b.r.right) - Math.max(r.left, b.r.left) > 0.5 &&
          Math.min(r.bottom, b.r.bottom) - Math.max(r.top, b.r.top) > 0.5
        )
          problems.push(`겹침: ${name}·${b.name}`);
    }
    return problems;
  });
