// 공식 연습에서 틀렸을 때 뜨는 정답 말풍선의 웹·네이티브 비교판(docs/57 6절 7번, docs/47 16-56).
// 같은 단계·같은 씨앗이면 웹과 네이티브가 같은 문제를 낸다(공통 자료 practice.json이 본다). 웹 미니 화면에 앱처럼
// 공식 연습을 보내고 씨앗을 고정한 뒤(crypto.getRandomValues 첫 값) 첫 수와 다른 키를 쳐서, 웹이 앱에 보낸 말풍선 줄을
// 글로 옮긴다. 네이티브는 화면 밖 스크린샷의 같은 장면(`native-practice-wrong-<단계>-<씨앗>.png`)이다.
//
//   apps/cubie/build.sh 뒤
//     CUBIE_NATIVE=1 CUBIE_NATIVE_SHOT=<폴더> CUBIE_NATIVE_SHOT_PRACTICE=pll:30,pll:36,pll:14,oll:79,oll:132 \
//       apps/cubie/Cubie.app/Contents/MacOS/Cubie
//   node apps/cubie/scripts/practice-answer-compare.mjs <폴더> <사이트 주소> [단계:씨앗,...]
// 기본 씨앗은 빈 기록으로 첫 문제가 Gb(pll:30)·Gd(pll:36)·Ja(pll:14)·OLL 2(oll:79)·OLL 20(oll:132)이 되는 값이다.
//
// 시스템 Chrome으로 웹을 띄운다(브라우저를 새로 받지 않는다, e2e/browser.ts). 결과: <폴더>/compare-practice-answer.png
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../web/package.json"));
const { chromium } = require("@playwright/test");

const dir = path.resolve(process.argv[2] ?? ".");
const BASE = process.argv[3] ?? "http://localhost:3999";
const SPECS = (process.argv[4] ?? "pll:30,pll:36,pll:14,oll:79,oll:132")
  .split(",")
  .map((s) => {
    const [stage, seed] = s.split(":");
    return { stage, seed: Number(seed) };
  });
const SIDE = 96;

function appLike(seed) {
  const sent = [];
  window.__toApp = sent;
  window.webkit = {
    messageHandlers: { cubie: { postMessage: (m) => sent.push(m) } },
  };
  // 공식 연습 씨앗(미니 화면 randomSeed)만 고정한다. 한 칸짜리 Uint32Array 요청이 그것이다
  const real = crypto.getRandomValues.bind(crypto);
  window.__seedNext = false;
  crypto.getRandomValues = (a) => {
    if (window.__seedNext && a instanceof Uint32Array && a.length === 1) {
      window.__seedNext = false;
      a[0] = seed;
      return a;
    }
    return real(a);
  };
}

const fromApp = (page, detail) =>
  page.evaluate(
    (d) => window.dispatchEvent(new CustomEvent("cubie", { detail: d })),
    detail,
  );
const lastSent = (page, type) =>
  page.evaluate(
    (t) => window.__toApp.filter((m) => m.type === t).at(-1) ?? null,
    type,
  );

const esc = (s) =>
  s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);

function bubbleHtml(lines) {
  if (!lines) return "<i>말풍선 없음</i>";
  return lines
    .map((l) => {
      const body = l.spans
        ? l.spans
            .map((s) => `<span class="s-${s.style}">${esc(s.text)}</span>`)
            .join("")
        : esc(l.text);
      return `<div class="l-${l.style}">${body}</div>`;
    })
    .join("");
}

const browser = await chromium.launch({
  channel: "chrome",
  chromiumSandbox: true,
});
const rows = [];
try {
  for (const { stage, seed } of SPECS) {
    const ctx = await browser.newContext({
      viewport: { width: SIDE, height: SIDE },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
      colorScheme: "dark",
    });
    await ctx.addInitScript(appLike, seed);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/cube/mini`);
    await page.waitForSelector("main[data-mini][data-input-ready]", {
      timeout: 60_000,
    });
    await fromApp(page, { type: "focus", focused: true });
    await fromApp(page, { type: "caps", hintBubble: true });
    await page.evaluate(() => {
      window.__seedNext = true;
    });
    await fromApp(page, { type: "practice", stage, mode: "follow" });
    await page.waitForSelector(`main[data-mini-practice='${stage}']`);
    await page.waitForFunction(() =>
      window.__toApp.some(
        (m) => m.type === "hint" && m.lines?.some((l) => l.style === "alg"),
      ),
    );
    const first = (await lastSent(page, "hint")).lines.find(
      (l) => l.style === "alg",
    );
    const firstMove = first.text.split(" ")[0] ?? "";
    const before = await page.evaluate(
      () => window.__toApp.filter((m) => m.type === "hint").length,
    );
    // 「두 손」 S 키 = D, D 키 = L(네이티브 스크린샷과 같은 틀린 수)
    await page.keyboard.press(firstMove.startsWith("L") ? "KeyS" : "KeyD");
    await page.waitForFunction(
      (n) => window.__toApp.filter((m) => m.type === "hint").length > n,
      before,
    );
    const hint = await lastSent(page, "hint");
    await ctx.close();
    const f = path.join(dir, `native-practice-wrong-${stage}-${seed}.png`);
    rows.push({
      stage,
      seed,
      webLines: hint?.lines ?? null,
      native: existsSync(f) ? readFileSync(f) : null,
    });
  }

  const img = (buf) =>
    buf
      ? `<img src="data:image/png;base64,${buf.toString("base64")}" style="zoom:0.5">`
      : "<i>없음</i>";
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:12px;background:#1b1c20;font:13px -apple-system,sans-serif;color:#eee}
    h1{font-size:15px;margin:0 0 4px} p{margin:0 0 10px;color:#bbb;max-width:760px}
    table{border-collapse:collapse} td,th{padding:6px 8px;vertical-align:middle;border-top:1px solid #333}
    th{font-weight:600;text-align:left}
    .bubble{background:rgb(20 20 24 / 0.92);border:1px solid #444;border-radius:8px;padding:6px 10px;width:300px}
    .l-title{font-weight:700} .l-note{color:#9ec5ff;font-size:12px} .l-wrong{color:#ff9e9e}
    .l-alg{font-family:ui-monospace,monospace;margin-top:2px}
    .s-move{font-family:ui-monospace,monospace}
    .s-key{display:inline-block;border:1px solid #888;border-radius:4px;padding:0 4px;margin:0 1px;font-weight:700;font-size:11px}
    .s-arrow,.s-plain{color:#aaa}
  </style>
  <h1>공식 연습 정답 말풍선: 대표 공식을 옮긴 경우</h1>
  <p>확인하실 것: 대표 공식을 CFOP 강의 고른 공식으로 옮긴 PLL Gb·Gd·Ja, OLL 2·20에서 웹과 네이티브가 같은 정답 공식과 같은 키를 보이는지. 볼 곳: 말풍선의 공식 줄, 키캡 줄. 「두 손」 배치에서 Gb는 대표 공식보다 키가 하나 넘게 싼 후보 공식을 고른다(고르는 규칙은 그대로). 나머지는 새 대표 공식이다.</p>
  <table><tr><th>단계:씨앗</th><th>웹 말풍선(앱에 보낸 줄)</th><th>네이티브 말풍선</th></tr>
  ${rows
    .map(
      (r) => `<tr><th>${esc(r.stage)}:${r.seed}</th>
      <td><div class="bubble">${bubbleHtml(r.webLines)}</div></td>
      <td>${img(r.native)}</td></tr>`,
    )
    .join("")}</table>`;
  const sheet = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 900, height: 600 },
  });
  await sheet.setContent(html);
  const out = path.join(dir, "compare-practice-answer.png");
  await sheet.locator("body").screenshot({ path: out });
  writeFileSync(
    path.join(dir, "practice-answer-lines.json"),
    JSON.stringify(
      rows.map((r) => ({ ...r, native: !!r.native })),
      null,
      1,
    ),
  );
  console.log(out);
} finally {
  await browser.close();
}
