// 그림 큐브 큐브 창 비교판(docs/47 16-64): 네이티브(Core Animation, 화면 밖 PNG)와 웹 미니 화면(앱과 같은 엔진 WebKit,
// 배율 2, 투명 바탕)을 같은 장면으로 찍어 바탕 넷(#000·어두운 회색·흰색·사진 흉내, `native-compare.mjs`와 같다) 위에 나란히 얹는다.
// 앱 창을 띄우지 않는다.
//
//   swift build(apps/cubie) 뒤
//     CUBIE_NATIVE_SHOT=<폴더> CUBIE_NATIVE_SHOT_SIDE=<변> apps/cubie/.build/debug/Cubie
//   node apps/cubie/scripts/picture-compare.mjs <폴더> [사이트 주소, 기본 https://game.byb.kr] [변, 기본 96]
//
// 장면: 맞춘 그림 큐브 · U 한 번(윗면 화살표가 오른쪽) · 씨앗 42 그림 섞기 · 같은 섞기에 거울 보임.
// 결과: <폴더>/web-picture-*.png, <폴더>/compare-picture.png. 문서 그림은 `cwebp -q 82`로
// docs/cubie-native/compare-picture-*.webp에 둔다.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, "../../web/package.json"));
const { webkit, chromium } = require("@playwright/test");
// 이 맥에 Playwright WebKit이 없으면 `PICTURE_COMPARE_BROWSER=chrome`으로 시스템 Chrome을 쓴다(`playwright install`은 하지 않는다).
// 고정 규칙 2-1대로 생김새 판단은 WebKit 그림이 기준이라, Chrome으로 찍은 판은 그 사실을 PR에 적는다
const useChrome = process.env.PICTURE_COMPARE_BROWSER === "chrome";

const dir = path.resolve(process.argv[2] ?? ".");
const BASE = process.argv[3] ?? "https://game.byb.kr";
const SIDE = Number(process.argv[4] ?? 96);

const DESKS = {
  "#000": "#000",
  "어두운 회색": "#2a2b30",
  흰색: "#ffffff",
  사진: [
    "radial-gradient(circle at 70% 30%, rgb(255 236 180 / 0.9) 0 6%, transparent 18%)",
    "repeating-linear-gradient(115deg, rgb(0 0 0 / 0.12) 0 3px, transparent 3px 9px)",
    "linear-gradient(#5d8fc4 0%, #b9d3ea 42%, #e7cf97 49%, #6a7f3c 53%, #34461f 75%, #1d2612 100%)",
  ].join(", "),
};

function appLike() {
  window.webkit = { messageHandlers: { cubie: { postMessage: () => {} } } };
  // 그림 큐브 3×3으로 연다(Cubie 큐브 창과 같은 칸 `kind`)
  localStorage.setItem(
    "cube.mini.v1",
    JSON.stringify({ version: 1, n: 3, mirror: false, kind: "picture" }),
  );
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

const browser = useChrome
  ? await chromium.launch({ channel: "chrome" })
  : await webkit.launch();
try {
  const ctx = await browser.newContext({
    viewport: { width: SIDE, height: SIDE },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
    colorScheme: "dark",
  });
  await ctx.addInitScript(appLike);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/cube/mini`);
  await page.waitForSelector("[data-cube-canvas][data-cube-ready]", {
    timeout: 60_000,
  });
  await page.waitForSelector("main[data-mini][data-input-ready]", {
    timeout: 60_000,
  });
  // 포커스를 주어 떠 있을 때 연출이 돌지 않게 한다(맞춘 큐브는 거울이 없다)
  await fromApp(page, { type: "focus", focused: true });
  await page.waitForTimeout(800);
  const shot = async (name) => {
    const buf = await page.screenshot({ omitBackground: true, type: "png" });
    writeFileSync(path.join(dir, `web-${name}.png`), buf);
    return buf;
  };
  const solved = await shot("picture-solved");
  // J = U(두 손 배치)
  await page.keyboard.press("j");
  await page.waitForTimeout(800);
  const u = await shot("picture-u");
  await fromApp(page, { type: "scramble", seed: 42 });
  await page.waitForSelector('main[data-mini][data-mini-phase="ready"]', {
    timeout: 30_000,
  });
  await page.waitForTimeout(800);
  const scrambled = await shot("picture-scrambled");
  await fromApp(page, { type: "mirror", on: true });
  await page.waitForTimeout(800);
  const mirror = await shot("picture-mirror");

  const native = (name) => {
    const f = path.join(dir, name);
    return existsSync(f) ? readFileSync(f) : null;
  };
  const cols = [
    ["웹 · 맞춘 그림 큐브", solved],
    ["네이티브 · 맞춘 그림 큐브", native("native-picture-solved.png")],
    ["웹 · U 한 번", u],
    ["네이티브 · U 한 번", native("native-picture-u.png")],
    ["웹 · 그림 섞기(씨앗 42)", scrambled],
    ["네이티브 · 그림 섞기(씨앗 42)", native("native-picture-scrambled.png")],
    ["웹 · 맞추는 중(거울)", mirror],
    ["네이티브 · 맞추는 중(거울)", native("native-picture-mirror.png")],
  ].filter(([, b]) => b);
  const img = (buf) => `data:image/png;base64,${buf.toString("base64")}`;
  const cell = (desk, buf) =>
    `<div class="c" style="background:${desk}"><img src="${img(buf)}"></div>`;
  const html = `<!doctype html><meta charset="utf-8"><style>
    body{margin:0;background:#888;font:12px -apple-system,sans-serif;color:#111}
    table{border-collapse:collapse} td,th{padding:4px} th{font-weight:600;text-align:center;max-width:${SIDE}px}
    .c{width:${SIDE}px;height:${SIDE}px} img{width:${SIDE}px;height:${SIDE}px;display:block}
  </style><table><tr><th></th>${cols.map(([t]) => `<th>${t}</th>`).join("")}</tr>
  ${Object.entries(DESKS)
    .map(
      ([name, desk]) =>
        `<tr><th>${name}</th>${cols.map(([, b]) => `<td>${cell(desk, b)}</td>`).join("")}</tr>`,
    )
    .join("")}</table>`;
  const sheet = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 200 + cols.length * (SIDE + 8), height: 1200 },
  });
  await sheet.setContent(html);
  const out = path.join(dir, "compare-picture.png");
  await sheet.locator("table").screenshot({ path: out });
  console.log(out);
} finally {
  await browser.close();
}
