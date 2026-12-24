import type { Locator } from "@playwright/test";

/**
 * 글마다 바탕과의 대비를 재서 `min`보다 낮은 것을 돌려준다. 반투명한 글자색·바탕과 조상의 `opacity`까지 겹쳐 셈한다.
 * 바탕 그림(그러데이션)은 보지 않는다
 */
export function lowContrast(texts: Locator, min = 4.5) {
  return texts.evaluateAll((els, least) => {
    // 계산된 색은 oklch 등으로 올 수 있어 캔버스에 칠해 sRGB로 읽는다
    const ctx = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    }) as CanvasRenderingContext2D;
    type Color = { rgb: number[]; a: number };
    const parse = (color: string): Color => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1, 1);
      const [r = 0, g = 0, b = 0, a = 0] = ctx.getImageData(0, 0, 1, 1).data;
      return { rgb: [r, g, b], a: a / 255 };
    };
    const over = (top: Color, under: number[]) =>
      under.map((v, i) => (top.rgb[i] ?? 0) * top.a + v * (1 - top.a));
    const luminance = (rgb: number[]) => {
      const [r = 0, g = 0, b = 0] = rgb.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    /** 뿌리까지의 `opacity`를 모두 곱한 값 */
    const shownAt = (el: Element) => {
      let shown = 1;
      for (let e: Element | null = el; e; e = e.parentElement)
        shown *= Number(getComputedStyle(e).opacity);
      return shown;
    };
    const measured = els.map((el) => {
      const layers: Color[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        layers.push({ ...c, a: c.a * shownAt(e) });
      }
      const under = layers.reduceRight((acc, c) => over(c, acc), [0, 0, 0]);
      const color = parse(getComputedStyle(el).color);
      const text = over({ ...color, a: color.a * shownAt(el) }, under);
      const [a, b] = [luminance(text), luminance(under)];
      return {
        text: (el as HTMLElement).innerText.slice(0, 30),
        ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
      };
    });
    return {
      checked: measured.length,
      low: measured
        .filter((m) => m.ratio < least)
        .map((m) => `「${m.text}」 ${m.ratio.toFixed(2)}`),
    };
  }, min);
}
