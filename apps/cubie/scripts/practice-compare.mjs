// 크기마다 공식 연습 장면의 웹·네이티브 비교판(docs/47 16-43).
// 웹은 앱과 같은 엔진 WebKit(배율 2, 앱처럼 투명 바탕, 96pt 창)으로 미니 화면에 크기 → 그 크기 메뉴 첫 단계 따라 치기를
// 보내 찍고, 웹이 앱에 보낸 말풍선 줄(`hint`)을 글로 옮긴다. 네이티브는 화면 밖 스크린샷의 그 크기 큐브와 말풍선이다.
// 문제는 웹(무작위 씨앗)과 네이티브(씨앗 7)가 달라 상황이 다를 수 있다. 크기·단계·가리기·말풍선 꼴을 본다.
//
//   apps/cubie/build.sh 뒤 크기마다
//     CUBIE_NATIVE=1 CUBIE_NATIVE_N=<n> CUBIE_NATIVE_SHOT=<폴더>/n<n> apps/cubie/Cubie.app/Contents/MacOS/Cubie
//   node apps/cubie/scripts/practice-compare.mjs <폴더> [사이트 주소, 기본 https://game.byb.kr] [크기들, 기본 2,3,4,5]
//
// 결과: <폴더>/compare-practice-sizes.png
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../web/package.json"));
const { webkit, chromium } = require("@playwright/test");

const dir = path.resolve(process.argv[2] ?? ".");
const BASE = process.argv[3] ?? "https://game.byb.kr";
const SIZES = (process.argv[4] ?? "2,3,4,5").split(",").map(Number);
const SIDE = 96;
const DESK = "#2a2b30";

function appLike() {
  const sent = [];
  window.__toApp = sent;
  window.webkit = {
    messageHandlers: { cubie: { postMessage: (m) => sent.push(m) } },
  };
  const put = () => {
    const s = document.createElement("style");
    s.textContent =
      "html,body,main[data-mini]{background:transparent!important}";
    document.head.append(s);
  };
  if (document.head) put();
  else document.addEventListener("DOMContentLoaded", put);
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

/** 웹 말풍선 줄을 글로(줄 꼴을 앞에, 낱말 꼴이 있으면 낱말마다) */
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

// 이 Playwright 판의 WebKit이 없으면 `PRACTICE_COMPARE_CHROME=1`로 시스템 Chrome(화면 시험과 같은 브라우저)을 쓴다.
// 브라우저를 새로 받지 않는다(e2e/browser.ts)
const browser = process.env.PRACTICE_COMPARE_CHROME
  ? await chromium.launch({ channel: "chrome", chromiumSandbox: true })
  : await webkit.launch();
const rows = [];
try {
  for (const n of SIZES) {
    const ctx = await browser.newContext({
      viewport: { width: SIDE, height: SIDE },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
      colorScheme: "dark",
    });
    await ctx.addInitScript(appLike);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/cube/mini`);
    await page.waitForSelector("main[data-mini][data-input-ready]", {
      timeout: 60_000,
    });
    await fromApp(page, { type: "focus", focused: true });
    await fromApp(page, { type: "caps", hintBubble: true });
    await fromApp(page, { type: "mirror", on: false });
    await fromApp(page, { type: "size", n });
    await page.waitForSelector(`main[data-mini-n='${n}']`);
    // 그 크기의 메뉴 단계를 앱에 알린 뒤
    await page.waitForFunction(
      (want) =>
        window.__toApp.filter((m) => m.type === "state").at(-1)?.n === want,
      n,
    );
    const menu = (await lastSent(page, "state")).practiceStages;
    const stage = menu[0].id;
    await fromApp(page, { type: "practice", stage, mode: "follow" });
    await page.waitForSelector(
      `main[data-mini-practice='${stage}'][data-mini-cube-n='${n}']`,
    );
    await page.waitForSelector("[data-cube-canvas][data-cube-ready]");
    await page.waitForTimeout(800);
    const web = await page.screenshot({ omitBackground: true, type: "png" });
    writeFileSync(path.join(dir, `web-practice-${n}.png`), web);
    const hint = await lastSent(page, "hint");
    await ctx.close();
    const file = (name) => {
      const f = path.join(dir, `n${n}`, name);
      return existsSync(f) ? readFileSync(f) : null;
    };
    rows.push({
      n,
      menu,
      web,
      webLines: hint?.lines ?? null,
      native: file("native-practice-scene.png"),
      nativeBubble: file("native-practice.png"),
    });
  }

  // 너비를 주지 않으면 배율 2 그림을 제 크기(절반)로
  const img = (buf, w) =>
    buf
      ? `<img src="data:image/png;base64,${buf.toString("base64")}" style="${w ? `width:${w}px` : "zoom:0.5"}">`
      : "<i>없음</i>";
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;padding:12px;background:#1b1c20;font:13px -apple-system,sans-serif;color:#eee}
    h1{font-size:15px;margin:0 0 4px} p{margin:0 0 10px;color:#bbb}
    table{border-collapse:collapse} td,th{padding:6px 8px;vertical-align:middle;border-top:1px solid #333}
    th{font-weight:600;text-align:left}
    .desk{background:${DESK};width:${SIDE}px;height:${SIDE}px}
    .bubble{background:rgb(20 20 24 / 0.92);border:1px solid #444;border-radius:8px;padding:6px 10px;width:210px}
    .l-title{font-weight:700} .l-note{color:#9ec5ff;font-size:12px} .l-alg{font-family:ui-monospace,monospace;margin-top:2px}
    .s-now{text-decoration:underline;font-weight:700} .s-next{color:#aaa} .s-done{color:#666}
    .menu{color:#bbb;font-size:12px;max-width:220px}
  </style>
  <h1>공식 연습: 큐브 크기마다 웹·네이티브</h1>
  <p>확인하실 것: 크기마다 그 크기 큐브와 그 크기 단계로 연습하는지, 웹과 네이티브의 가리기·말풍선 꼴이 같은지. 볼 곳: 큐브 크기, 말풍선 첫 줄(단계 이름), 메뉴 단계. 문제는 웹(무작위)과 네이티브(씨앗 7)가 달라 상황이 다를 수 있어요.</p>
  <table><tr><th>크기</th><th>메뉴 단계</th><th>웹 큐브</th><th>네이티브 큐브</th><th>웹 말풍선(앱에 보낸 줄)</th><th>네이티브 말풍선</th></tr>
  ${rows
    .map(
      (r) => `<tr><th>${r.n}×${r.n}</th>
      <td class="menu">${r.menu.map((s) => `${esc(s.group)} · ${esc(s.title)}`).join("<br>")}</td>
      <td><div class="desk">${img(r.web, SIDE)}</div></td>
      <td><div class="desk">${img(r.native, SIDE)}</div></td>
      <td><div class="bubble">${bubbleHtml(r.webLines)}</div></td>
      <td>${img(r.nativeBubble, null)}</td></tr>`,
    )
    .join("")}</table>`;
  const sheet = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 1000, height: 700 },
  });
  await sheet.setContent(html);
  const out = path.join(dir, "compare-practice-sizes.png");
  await sheet.locator("body").screenshot({ path: out });
  console.log(out);
} finally {
  await browser.close();
}
