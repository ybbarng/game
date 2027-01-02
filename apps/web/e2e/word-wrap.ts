import type { Locator } from "@playwright/test";

/** 글이 화면에서 바뀐 줄과 요소의 글(`innerText`), 이름 끝의 괄호 풀이(`KeepName`이 앞에서 줄을 바꾸는 것, 없으면 빈 글) */
interface RenderedText {
  lines: string[];
  text: string;
  note: string;
}

/**
 * 브라우저 안에서 도는 재기(`evaluate`·`evaluateAll`이 함께 쓴다). 바깥 값을 쓰지 않는다. `widths`를 주면 요소의 최대 폭을
 * 그 값으로 바꿔 가며 폭마다 잰다
 */
function measureLines(
  target: Element | Element[],
  widths?: readonly number[],
): RenderedText[] {
  const measure = (el: Element): RenderedText => {
    const lines: string[] = [];
    let line = "";
    let top: number | null = null;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? "";
      for (let i = 0; i < text.length; i++) {
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        // 카드 무늬는 그림이고 옆 글자는 크기가 0이라(`SuitIcon`) 그림 자리로 잰다
        const icon = node.parentElement?.previousElementSibling;
        const rect =
          text.length === 1 && icon?.tagName === "svg"
            ? icon.getBoundingClientRect()
            : range.getClientRects()[0];
        // 줄 끝 띄어쓰기는 너비 없는 상자가 되거나 사라진다. 자리 없는 글자는 지금 줄에 붙인다
        if (!rect || rect.width === 0) {
          line += text[i];
          continue;
        }
        if (top !== null && rect.top > top + rect.height / 2) {
          lines.push(line);
          line = "";
        }
        top = rect.top;
        line += text[i];
      }
    }
    lines.push(line);
    return {
      lines: lines.map((l) => l.trim()).filter((l) => l.length > 0),
      text: (el as HTMLElement).innerText,
      note: el.querySelector("[data-name-note]")?.textContent ?? "",
    };
  };
  const els = Array.isArray(target) ? target : [target];
  if (!widths) return els.map(measure);
  return els.flatMap((el) => {
    const box = el as HTMLElement;
    const out = widths.map((w) => {
      box.style.maxWidth = `${w}px`;
      return measure(el);
    });
    box.style.maxWidth = "";
    return out;
  });
}

/**
 * 요소의 글이 화면에서 어떻게 줄 바뀌었는지 줄마다 글로 돌려준다.
 * 글자마다 Range로 자리(getClientRects)를 재서, 윗변이 앞 글자보다 아래로 내려간 글자에서 새 줄로 본다.
 * 한국어는 CSS 기본이 글자 단위 줄바꿈이라 「끝내기를 잘 골랐어 / 요!」처럼 낱말 중간에서 끊길 수 있다.
 */
export async function renderedLines(locator: Locator): Promise<string[]> {
  return (await locator.evaluate(measureLines))[0]?.lines ?? [];
}

/**
 * 요소의 최대 폭을 `widths`로 바꿔 가며 잰 `renderedLines`(폭마다 하나). 폭마다 브라우저를 오가지 않는다: 시험은 trace를 남기며
 * 돌아 부를 때마다 화면을 통째로 떠 둔다(2027-01-02)
 */
export async function renderedLinesAt(
  locator: Locator,
  widths: readonly number[],
): Promise<string[][]> {
  return (await locator.evaluate(measureLines, widths)).map((t) => t.lines);
}

/** `renderedLines`를 맞는 요소 모두에 한 번에(요소마다 브라우저를 오가지 않는다). 기다리지 않으니 뜬 뒤에 부른다 */
export function renderedLinesAll(locator: Locator): Promise<RenderedText[]> {
  return locator.evaluateAll(measureLines);
}

/**
 * 맞는 요소 가운데 낱말 중간에서 줄이 바뀐 것을 「앞 줄 / 뒷 줄」 꼴로 모은다. 가운뎃점 「·」 뒤는 일부러 남긴 줄바꿈 자리라
 * 낱말 끝으로 본다. 이름 끝의 괄호 풀이 앞도 그렇다. `checked`는 잰 요소 수(0이면 아무것도 지키지 않은 것)
 */
export async function brokenWords(
  locator: Locator,
): Promise<{ checked: number; broken: string[] }> {
  const split = (text: string, note: string) =>
    (note ? text.replace(note, ` ${note}`) : text)
      .replaceAll("·", "· ")
      .split(/\s+/)
      .filter(Boolean);
  const all = await renderedLinesAll(locator);
  return {
    checked: all.length,
    broken: all
      .filter(
        ({ lines, text, note }) =>
          lines.flatMap((l) => split(l, note)).join(" ") !==
          split(text, note).join(" "),
      )
      .map(({ lines }) => lines.join(" / ")),
  };
}

/** 표의 글이 제 칸 밖으로 나갔거나 말줄임으로 잘린 것, 표가 상자보다 넓은 것을 모은다 */
export function tableSpills(table: Locator): Promise<string[]> {
  return table.evaluate((el) => {
    const out: string[] = [];
    for (const cell of el.querySelectorAll<HTMLElement>("th, td")) {
      // 빈 칸은 글 자리가 (0, 0)으로 나와 칸 밖으로 잘못 잡힌다
      if (!cell.innerText.trim()) continue;
      const c = cell.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(cell);
      const t = range.getBoundingClientRect();
      if (
        t.left < c.left - 0.5 ||
        t.right > c.right + 0.5 ||
        cell.scrollWidth > cell.clientWidth + 1
      )
        out.push(cell.innerText);
    }
    const box = el.parentElement as HTMLElement;
    if (box.scrollWidth > box.clientWidth)
      out.push(`표가 상자보다 넓음 ${box.scrollWidth} > ${box.clientWidth}`);
    return out;
  });
}

/**
 * 한 줄로 둘 글이 감싼 상자 폭에서 얼마나 남는지(비율, 0~1). 글꼴이 다른 기기(CI 리눅스 글꼴 등)에서도 한 줄이려면
 * 이 맥에서 잰 한 줄만 보지 말고 여유를 둔다(2026-11-28 이동 경로가 맥에서 한 줄, CI에서 두 줄).
 * `text`는 글 요소, `box`는 그 글이 들어갈 수 있는 폭을 가진 상자(안쪽 여백은 뺀다)
 */
export async function lineSlack(text: Locator, box: Locator): Promise<number> {
  const used = await text.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect().width;
  });
  const room = await box.evaluate((el) => {
    const s = getComputedStyle(el);
    return (
      el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)
    );
  });
  return (room - used) / room;
}

/**
 * 가운뎃점 「·」가 줄 첫머리로 떨어진 자리를 찾는다(「제철 하늘 / ·달의 길」, 2026-12-09). `break-keep`도 한글·칩과
 * 「·」 사이는 앞뒤 모두 끊어, 그리는 쪽이 「·」를 앞 조각과 묶는다(`lib/bracket-josa.ts` `middotRanges`).
 * 요소의 최대 폭을 `widths`로 바꿔 가며 「·」마다 바로 앞에 보이는 글자(칩 안 글자 포함)와 같은 줄인지 잰다.
 * 「·」 앞에서 줄이 바뀌는 것은 「·」만 한 줄 끝에 들어가지 않는 몇 px 폭에서뿐이라 `widths`는 1px 간격으로 넘긴다.
 * `checked`는 잰 「·」 수(0이면 아무것도 지키지 않은 것), `split`은 앞 글자와 다른 줄에 간 자리,
 * `after`는 「·」 바로 뒤에서 줄이 바뀐 수(「·」로 이은 나열이 넘치지 않게 그 자리는 줄바꿈 자리로 남는다)
 */
export function middotSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; split: string[]; after: number }> {
  return splitsBefore(locator, widths, "·");
}

/**
 * 낱말 바로 뒤 여는 괄호·낫표가 앞 낱말과 다른 줄로 떨어진 자리를 찾는다(「활로 / (숨 쉴 곳)라고」, 2026-12-09).
 * `break-keep`도 한글·칩 뒤 여는 괄호 앞은 끊어, 그리는 쪽이 앞 낱말과 괄호 안 첫 조각을 묶는다
 * (`lib/bracket-josa.ts` `openBracketRanges`). 재는 법과 돌려주는 값은 `middotSplits`와 같다
 */
export function openBracketSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; split: string[]; after: number }> {
  return splitsBefore(locator, widths, "(「『");
}

/**
 * 정답 표시 「✓」만 다음 줄로 떨어진 폭을 찾는다(「두 번째 판 안 넘김 / ✓」, 2026-12-22). 그리는 쪽이 ✓ 앞을 줄바꿈 없는
 * 빈칸으로 잇는다. 요소의 폭을 `widths`로 바꿔 가며 ✓와 바로 앞 글자(빈칸은 건너뜀)가 같은 줄인지 잰다.
 * ✓ 하나만 안 들어가는 폭은 몇 px뿐이라 `widths`는 1px 간격으로 넘긴다
 */
export function checkMarkSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; split: string[] }> {
  return locator.evaluate((el, ws) => {
    const box = el as HTMLElement;
    const split: string[] = [];
    let checked = 0;
    for (const w of ws) {
      box.style.width = `${w}px`;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let prev: DOMRect | null = null;
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? "";
        for (let i = 0; i < text.length; i++) {
          if (/\s/.test(text[i] ?? "")) continue;
          const r = document.createRange();
          r.setStart(n, i);
          r.setEnd(n, i + 1);
          const rect = r.getClientRects()[0];
          if (!rect || rect.width === 0) continue;
          if (text[i] === "✓" && prev) {
            checked++;
            if (rect.top >= prev.bottom) split.push(`${w}px`);
          }
          prev = rect;
        }
      }
    }
    box.style.width = "";
    return { checked, split };
  }, widths);
}

/**
 * 카드 무늬 그림과 바로 뒤에 붙은 글자(끗수·조사)나 바로 앞의 여는 괄호·낫표가 다른 줄로 떨어진 자리를 찾는다(「◆ / A예요」,
 * 2026-12-22. 「뒤의 「 / ♥A의 무게」」, 2026-12-26).
 * 무늬는 svg이고 무늬 글자는 폭 없이 숨어 있어(`SuitIcon`) 글자만 재는 다른 도우미로는 보이지 않는다.
 * 요소의 최대 폭을 `widths`로 바꿔 가며 잰다. `checked`는 뒤 글자를 잰 자리 수, `opened`는 앞의 여는 것을 잰 자리 수(0이면
 * 아무것도 지키지 않은 것)
 */
export function suitSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; opened: number; split: string[] }> {
  return locator.evaluate((el, ws) => {
    const box = el as HTMLElement;
    const split: string[] = [];
    let checked = 0;
    let opened = 0;
    for (const w of ws) {
      box.style.maxWidth = `${w}px`;
      for (const svg of el.querySelectorAll("svg")) {
        const hidden = svg.nextElementSibling?.firstChild;
        if (!hidden) continue;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        walker.currentNode = hidden;
        const before = walker.previousNode();
        const open = before?.textContent?.at(-1) ?? "";
        if (before && /[「『(]/.test(open)) {
          const at = document.createRange();
          at.setStart(before, (before.textContent ?? "").length - 1);
          at.setEnd(before, (before.textContent ?? "").length);
          opened++;
          if (
            at.getBoundingClientRect().bottom <= svg.getBoundingClientRect().top
          )
            split.push(`${w}px: ${open} / ${hidden.textContent}`);
        }
        walker.currentNode = hidden;
        const next = walker.nextNode();
        const ch = next?.textContent?.[0] ?? "";
        if (!next || !ch || /\s/.test(ch)) continue;
        const r = document.createRange();
        r.setStart(next, 0);
        r.setEnd(next, 1);
        const rect = r.getClientRects()[0];
        if (!rect || rect.width === 0) continue;
        checked++;
        if (rect.top >= svg.getBoundingClientRect().bottom)
          split.push(`${w}px: ${hidden.textContent} / ${ch}`);
      }
    }
    box.style.maxWidth = "";
    return { checked, opened, split };
  }, widths);
}

/** `marks`의 글자마다 바로 앞에 보이는 글자(빈칸이 아닌 것)와 같은 줄인지 폭마다 잰다 */
function splitsBefore(
  locator: Locator,
  widths: readonly number[],
  marks: string,
): Promise<{ checked: number; split: string[]; after: number }> {
  return locator.evaluate(
    (el, [ws, marks]) => {
      const box = el as HTMLElement;
      const split: string[] = [];
      let checked = 0;
      let after = 0;
      for (const w of ws) {
        box.style.maxWidth = `${w}px`;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let prev: { ch: string; top: number; bottom: number } | null = null;
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.textContent ?? "";
          for (let i = 0; i < text.length; i++) {
            const r = document.createRange();
            r.setStart(n, i);
            r.setEnd(n, i + 1);
            const rect = r.getClientRects()[0];
            const ch = text[i] ?? "";
            // 줄 끝 빈칸은 폭 없는 상자가 된다. 건너뛰지 않고 앞 글자로 남겨 「을 / 「」처럼 빈칸에서 바뀐 줄을 잡지 않게 한다
            if (/\s/.test(ch)) {
              const last = prev as { top: number; bottom: number } | null;
              if (last) prev = { ch, top: last.top, bottom: last.bottom };
              continue;
            }
            if (!rect || rect.width === 0) continue;
            const newLine =
              prev !== null &&
              (rect.top >= prev.bottom || rect.bottom <= prev.top);
            if (prev && marks.includes(prev.ch) && newLine) after++;
            // 빈칸 뒤(꼬리표 「12수째 · 따낸 돌」, 「활로 (숨」)는 빈칸에서 줄을 바꿀 수 있어 보지 않는다
            if (marks.includes(ch) && prev && !/\s/.test(prev.ch)) {
              checked++;
              if (newLine) split.push(`${w}px: ${prev.ch} / ${ch}`);
            }
            prev = { ch, top: rect.top, bottom: rect.bottom };
          }
        }
      }
      box.style.maxWidth = "";
      return { checked, split, after };
    },
    [widths, marks] as const,
  );
}

/**
 * 닫는 괄호·낫표 바로 뒤에 붙은 글자(조사 등)가 다음 줄로 떨어진 자리를 찾는다(「비숍(f3) / 을」, 2026-12-14 체스 전술 해설).
 * `break-keep`도 닫는 괄호 뒤는 끊어, 그리는 쪽이 괄호와 뒤 조사를 묶는다(`lib/bracket-josa.ts` `bracketJosaRanges`).
 * 요소의 최대 폭을 `widths`로 바꿔 가며 잰다. `checked`는 잰 자리 수(0이면 아무것도 지키지 않은 것), `split`은 갈린 자리
 */
export function closeBracketSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; split: string[] }> {
  return splitsAfter(locator, widths, ")」』");
}

/**
 * 기호 바로 뒤에 붙은 글자(조사·어미)가 다음 줄로 떨어진 자리를 찾는다(「✓ / 예요」, 2026-12-23). `break-keep`도 기호 뒤는 끊어,
 * 그리는 쪽이 낱말을 묶는다(`lib/bracket-josa.ts` `symbolRanges`). 재는 법과 돌려주는 값은 `closeBracketSplits`와 같다
 */
export function symbolSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; split: string[] }> {
  return splitsAfter(locator, widths, "✓✕×▶←→↑↓↔★○●□△");
}

/**
 * 별의 온도가 숫자와 K 사이에서 갈린 자리를 찾는다(「12,500 / K」, 2026-12-25). 빈칸에서 바뀐 줄이라 `brokenWords`에는 보이지
 * 않는다. 맞는 요소마다 최대 폭을 `widths`로 바꿔 가며 잰다. `checked`는 잰 온도 수(0이면 아무것도 지키지 않은 것)
 */
export function kelvinSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<{ checked: number; split: string[] }> {
  return locator.evaluateAll((els, ws) => {
    const split: string[] = [];
    let checked = 0;
    for (const el of els as HTMLElement[]) {
      const topOf = (node: Node, at: number) => {
        const r = document.createRange();
        r.setStart(node, at);
        r.setEnd(node, at + 1);
        return r.getBoundingClientRect().top;
      };
      for (const w of ws) {
        el.style.maxWidth = `${w}px`;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode())
          for (const m of (n.textContent ?? "").matchAll(/[\d,]+만? K/g)) {
            checked++;
            const k = m.index + m[0].length - 1;
            if (Math.abs(topOf(n, k) - topOf(n, k - 2)) > 2)
              split.push(`${w}px: ${m[0]}`);
          }
      }
      el.style.maxWidth = "";
    }
    return { checked, split };
  }, widths);
}

/**
 * 숫자 셈식의 기호가 줄 끝에 남은 자리를 찾는다(「3×3 + / 2×2」, 2027-01-01). 묶음이 풀린 셈식은 `overflowingGlue`에 보이지
 * 않으니, 묶음과 상관없이 글에서 숫자 사이의 기호를 찾아 뒤 숫자와 같은 줄인지 잰다. 요소의 폭을 `widths`로 바꿔 가며
 * 잰다. 갈리는 폭은 빈칸과 뒤 숫자를 더한 폭만큼 이어지고, 한 자리 수도 빈칸까지 더하면 10px이 넘어 8px 간격이면 놓치지 않는다.
 * 요소가 그 폭이 되지 않으면 실패한다. `checked`는 잰 기호 수
 */
export function signSplits(
  locator: Locator,
  widths: readonly number[],
): Promise<SignSplits> {
  return locator.evaluate(measureSigns, widths);
}

/** `signSplits`를 맞는 요소 모두에 한 번에(요소마다 브라우저를 오가지 않는다). 기다리지 않으니 뜬 뒤에 부른다 */
export function signSplitsAll(
  locator: Locator,
  widths: readonly number[],
): Promise<SignSplits> {
  return locator.evaluateAll(measureSigns, widths);
}

interface SignSplits {
  checked: number;
  split: string[];
}

function measureSigns(
  target: Element | Element[],
  ws: readonly number[],
): SignSplits {
  const split: string[] = [];
  let checked = 0;
  if (Array.isArray(target) && target.length === 0)
    throw new Error("잴 글 상자가 하나도 없다");
  for (const el of Array.isArray(target) ? target : [target]) {
    const box = el as HTMLElement;
    // 굵은 글씨와 묶음이 글 마디를 나누니, 글 마디를 이어 붙인 글에서 찾는다
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    const places: { node: Node; at: number }[] = [];
    let text = "";
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const own = n.textContent ?? "";
      for (let at = 0; at < own.length; at++) places.push({ node: n, at });
      text += own;
    }
    const signs = [
      ...text.matchAll(/(?<=\d\S*\s)[÷×+−=](?=\s(?:약 )?\(*✦?\d)/g),
    ];
    const rectOf = (i: number) => {
      const { node, at } = places[i] as { node: Node; at: number };
      const r = document.createRange();
      r.setStart(node, at);
      r.setEnd(node, at + 1);
      return r.getBoundingClientRect();
    };
    for (const w of ws) {
      // 최대 폭만 정하면 좁은 창에서는 요소가 더 넓어지지 않아 같은 폭만 되풀이해 잰다
      box.style.width = box.style.maxWidth = `${w}px`;
      const { width } = box.getBoundingClientRect();
      if (Math.abs(width - w) > 0.5)
        throw new Error(`글 상자를 ${w}px로 정했는데 ${width}px이 되었다`);
      for (const { index } of signs) {
        checked++;
        if (rectOf(index + 2).top >= rectOf(index).bottom)
          split.push(
            `${w}px: ${text.slice(Math.max(0, index - 6), index + 8)}`,
          );
      }
    }
    box.style.width = box.style.maxWidth = "";
  }
  return { checked, split };
}

/** `marks`의 글자마다 바로 뒤에 붙은 글자와 같은 줄인지 폭마다 잰다 */
function splitsAfter(
  locator: Locator,
  widths: readonly number[],
  marks: string,
): Promise<{ checked: number; split: string[] }> {
  return locator.evaluate(
    (el, [ws, marks]) => {
      const box = el as HTMLElement;
      const split: string[] = [];
      let checked = 0;
      for (const w of ws) {
        box.style.maxWidth = `${w}px`;
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let prev: { ch: string; top: number; bottom: number } | null = null;
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const text = n.textContent ?? "";
          for (let i = 0; i < text.length; i++) {
            const ch = text[i] ?? "";
            if (/\s/.test(ch)) {
              prev = null;
              continue;
            }
            const r = document.createRange();
            r.setStart(n, i);
            r.setEnd(n, i + 1);
            const rect = r.getClientRects()[0];
            if (!rect || rect.width === 0) continue;
            if (prev && marks.includes(prev.ch)) {
              checked++;
              if (rect.top >= prev.bottom || rect.bottom <= prev.top)
                split.push(`${w}px: ${prev.ch} / ${ch}`);
            }
            prev = { ch, top: rect.top, bottom: rect.bottom };
          }
        }
      }
      box.style.maxWidth = "";
      return { checked, split };
    },
    [widths, marks] as const,
  );
}

/**
 * 줄바꿈 없는 묶음(`[data-keep-josa]`)이 글 상자보다 넓어 넘친 자리를 찾는다(2026-12-09 큐브 ZZ 강 24자 괄호 묶음이 200px
 * 본문에서 261px). 요소의 폭을 `widths`로 바꿔 가며 견준다. 요소가 그 폭이 되지 않으면 실패한다. `checked`는 잰 묶음 수.
 * 묶음 바로 옆이 줄바꿈 없는 빈칸(U+00A0)이면 그 너머까지 끊을 곳 없는 한 덩이라, 묶음 하나가 아니라 덩이 전체의 폭을 본다
 * (2026-12-31 셈식 묶음 둘이 U+00A0으로 이어져 259px이 되었는데 하나씩만 재서 놓쳤다)
 */
export function overflowingGlue(
  locator: Locator,
  widths: readonly number[],
): Promise<GlueWidths> {
  return locator.evaluate(measureGlue, widths);
}

/** `overflowingGlue`를 맞는 요소 모두에 한 번에(요소마다 브라우저를 오가지 않는다). 기다리지 않으니 뜬 뒤에 부른다 */
export function overflowingGlueAll(
  locator: Locator,
  widths: readonly number[],
): Promise<GlueWidths> {
  return locator.evaluateAll(measureGlue, widths);
}

interface GlueWidths {
  checked: number;
  over: string[];
}

function measureGlue(
  target: Element | Element[],
  ws: readonly number[],
): GlueWidths {
  const over: string[] = [];
  let checked = 0;
  if (Array.isArray(target) && target.length === 0)
    throw new Error("잴 글 상자가 하나도 없다");
  for (const el of Array.isArray(target) ? target : [target]) {
    const box = el as HTMLElement;
    // 글자마다 어느 글 마디의 몇째인지, 어느 묶음 안인지. 문단이 바뀌면 사이에 보통 빈칸을 둔다
    type Letter = { ch: string; node: Node | null; at: number; glue: unknown };
    const letters: Letter[] = [];
    const gap: Letter = { ch: " ", node: null, at: 0, glue: null };
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let block: Element | null = null;
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const parent = n.parentElement as HTMLElement;
      const own = parent.closest("p, li, div, td, dd, h1, h2, h3");
      if (own !== block) letters.push(gap);
      block = own;
      const glue = parent.closest("[data-keep-josa]");
      // 이모지는 글 마디에서 두 자리를 차지하니 몇 번째 글자인지가 아니라 자리를 센다
      let at = 0;
      for (const ch of n.textContent ?? "") {
        letters.push({ ch, node: n, at, glue });
        at += ch.length;
      }
    }
    letters.push(gap);
    const letter = (i: number) => letters[i] ?? gap;
    /** `from` 옆이 줄바꿈 없는 빈칸이면 그 너머 묶음이나 낱말의 끝까지 간다 */
    const reach = (from: number, step: 1 | -1) => {
      let i = from;
      while (letter(i + step).ch === "\u00a0") {
        i += 2 * step;
        const { glue } = letter(i);
        while (
          glue
            ? letter(i + step).glue === glue
            : !/\s/.test(letter(i + step).ch) && !letter(i + step).glue
        )
          i += step;
      }
      return i;
    };
    const units: { text: string; width: number }[] = [];
    letters.forEach(({ glue }, i) => {
      if (!glue || letter(i - 1).glue === glue) return;
      let end = i;
      while (letter(end + 1).glue === glue) end++;
      const [first, last] = [letter(reach(i, -1)), letter(reach(end, 1))];
      const range = document.createRange();
      range.setStart(first.node as Node, first.at);
      range.setEnd(last.node as Node, last.at + last.ch.length);
      // 덩이가 이미 여러 줄로 갈렸어도 줄마다의 폭을 더하면 한 줄일 때의 폭이다
      const width = [...range.getClientRects()].reduce(
        (s, r) => s + r.width,
        0,
      );
      units.push({ text: range.toString(), width });
    });
    for (const w of ws) {
      box.style.width = box.style.maxWidth = `${w}px`;
      const { width } = box.getBoundingClientRect();
      if (Math.abs(width - w) > 0.5)
        throw new Error(`글 상자를 ${w}px로 정했는데 ${width}px이 되었다`);
      const style = getComputedStyle(box);
      const room =
        box.clientWidth -
        Number.parseFloat(style.paddingLeft) -
        Number.parseFloat(style.paddingRight);
      for (const { text, width } of units) {
        checked++;
        if (width > room + 0.5)
          over.push(`${w}px: ${text} ${Math.round(width)}px`);
      }
    }
    box.style.width = box.style.maxWidth = "";
  }
  return { checked, over };
}

/**
 * 경우 이름(「F2L 16 코너 블럭 흰색 앞 · 엣지 블럭 위-뒤, 초록이 위」)이 붙임표 뒤(「위- / 뒤」)에서 갈리거나 「·」가 줄
 * 첫머리에 온(「흰색 앞 / · 엣지」) 자리를 폭마다 찾는다(2026-12-14, docs/47 16-88). 요소의 최대 폭을 `widths`로 바꿔 가며
 * 글자마다 줄을 잰다. 돌려주는 값은 「폭px: 앞 줄 / 뒷 줄」
 */
export function nameBreaks(
  locator: Locator,
  widths: readonly number[],
): Promise<string[]> {
  return locator.evaluate((el, ws) => {
    const box = el as HTMLElement;
    const bad: string[] = [];
    for (const w of ws) {
      box.style.maxWidth = `${w}px`;
      const lines: string[] = [];
      let line = "";
      let top: number | null = null;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const text = n.textContent ?? "";
        for (let i = 0; i < text.length; i++) {
          const r = document.createRange();
          r.setStart(n, i);
          r.setEnd(n, i + 1);
          const rect = r.getClientRects()[0];
          if (!rect || rect.width === 0) {
            line += text[i];
            continue;
          }
          if (top !== null && rect.top > top + rect.height / 2) {
            lines.push(line);
            line = "";
          }
          top = rect.top;
          line += text[i];
        }
      }
      lines.push(line);
      const shown = lines.map((l) => l.trim()).filter(Boolean);
      for (let i = 1; i < shown.length; i++) {
        const a = shown[i - 1] as string;
        const b = shown[i] as string;
        if (a.endsWith("-") || b.startsWith("·"))
          bad.push(`${w}px: ${a} / ${b}`);
      }
    }
    box.style.maxWidth = "";
    return bad;
  }, widths);
}

/**
 * 글 칸이 줄을 잘라 숨겼나(`line-clamp`·높이 제한으로 내용 높이가 칸 높이보다 큼). 경우 이름 칸은 자르지 않는다(docs/47 16-88).
 * 반올림 차이로 1px 넘을 때만 잘린 것으로 본다
 */
export function clippedLines(locator: Locator): Promise<boolean> {
  return locator.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
}

/** 상자 안에서 한 줄 자르기(`truncate`)로 가로가 잘린 글을 모은다. 아무것도 자르지 않으면 빈 목록 */
export function cutTexts(box: Locator): Promise<string[]> {
  return box.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>("*")]
      .filter(
        (e) =>
          getComputedStyle(e).textOverflow === "ellipsis" &&
          e.scrollWidth > e.clientWidth,
      )
      .map((e) => e.innerText),
  );
}

/** [from, to] 폭을 1px 간격으로 */
export function everyPixel(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/** `signSplits`로 잴 폭: 160~280px을 8px 간격으로 */
export const SIGN_WIDTHS = everyPixel(0, 15).map((n) => 160 + n * 8);

/** 이 맥 한글 글꼴(Apple SD Gothic Neo)의 한 글자 너비는 글자 크기의 0.865배다. 그보다 15% 넓은 글꼴 */
const WIDE_HANGUL = 0.865 * 1.15;

/**
 * 상자 안의 글자를 키워 한글 한 글자가 이 맥 글꼴보다 15% 넓은 기기처럼 만든다. 어느 기기에서 돌려도 같은 너비가 되게,
 * 지금 글꼴의 너비를 재서 모자란 만큼만 키운다. 칸과 여백은 그대로다
 */
export function widenText(box: Locator): Promise<void> {
  return box.evaluate((el, target) => {
    const probe = document.createElement("span");
    probe.textContent = "가나다라마바사아자차";
    probe.style.cssText =
      "position:absolute;white-space:nowrap;font-size:100px";
    el.append(probe);
    const hangul = probe.getBoundingClientRect().width / 1000;
    probe.remove();
    const scale = Math.max(1, target / hangul);
    const all = [el, ...el.querySelectorAll("*")].filter(
      (e): e is HTMLElement => e instanceof HTMLElement,
    );
    // 다시 불러도 한 번만 키우고, 크기를 물려받는 요소가 두 번 커지지 않게 모두 잰 뒤에 바꾼다
    for (const e of all) e.style.fontSize = "";
    const sizes = all.map((e) => parseFloat(getComputedStyle(e).fontSize));
    all.forEach((e, i) => {
      e.style.fontSize = `${(sizes[i] as number) * scale}px`;
    });
  }, WIDE_HANGUL);
}

/**
 * 줄이 낱말(띄어쓰기) 경계에서만 바뀌었는지 본다: 줄마다 이어 붙이면 띄어쓰기로 나눈 낱말 목록과 같아야 한다.
 * 실패하면 화면 줄과 낱말을 함께 보여 어디서 끊겼는지 알 수 있다.
 */
export async function linesBreakAtSpaces(locator: Locator) {
  const lines = await renderedLines(locator);
  const words = (await locator.innerText()).split(/\s+/).filter(Boolean);
  const lineWords = lines.flatMap((l) => l.split(/\s+/).filter(Boolean));
  return { lines, words, lineWords };
}
