/**
 * 3D 엠블럼을 미리 찍은 그림을 만들고 밝기 사다리를 잰다(docs/47 14-7). 3D 모양·재질·빛·바탕색이 바뀌면 다시 찍는다.
 * CI에서는 돌리지 않는다(GPU 없는 브라우저는 그림이 다르게 나온다).
 *
 * 0) 밝기 사다리 `src/cube/tiers/emblem3d/ladder-measure.json`(emblem3d/ladder.ts): 열 티어의 3D 장을 어두운·
 *    밝은 바탕, 정면·돌린 각에서 재서 엠블럼 전체·큐브·장식의 밝기(L*)와 반짝임을 표로 내고 남긴다. 위 티어일수록 크거나
 *    같아야 한다는 규칙을 어기면 그림을 찍지 않고 실패한다(값을 바꿔 순서가 뒤집히면 여기서 잡힌다).
 * 1) 대기 그림 `public/cube/tiers/emblem3d/<티어>-dark.webp`(emblem3d/poster.ts): 티어 화면의 내 티어 3D 칸이 그리는 첫
 *    장(정면) 그대로. 그래서 대기 그림과 3D 첫 장은 같은 카메라·같은 크기·같은 바탕이다(고정 규칙 2-1절).
 * 1-1) HDR 대기 그림 `public/cube/tiers/emblem3d/<보석 티어>-dark-hdr.avif`(`ONLY=hdr`): HDR 화면에서 보석 3D가 쓰는
 *    HDR 길의 첫 장(반짝임이 흰색보다 밝다)을 BT.2020 PQ로. 먼저 HDR 길 생김새가 SDR 길과 같은지 화소로 견주고, 다르면
 *    실패한다. 헤드리스 Chrome의 WebGPU를 쓴다(이 맥 화면이 SDR이어도 찍힌다).
 * 2) 진열 칸 그림 `public/cube/tiers/emblem3d/sprite/<티어>.webp`: 진열 칸 3D가 그리는 장을 좌우 각마다 한 장씩 가로로
 *    이어 붙인 그림. 칸은 이 그림을 넘겨 도는 것처럼 보인다(3D 문맥을 여럿 띄우지 않는다).
 * 3) 정지 그림 `public/cube/tiers/emblem3d/still/<티어>-<s|m|l>.webp`(emblem3d/still.ts): 정면 한 장, 투명 바탕. 작은
 *    단계(s)는 작게 봐도 알아보게 맞춰 찍는다(칸을 더 채움·밝힘·테두리, 티어 색 살리기 `SMALL_TINT`).
 * 4) Cubie 앱에 묶는 그림(`ONLY=cubie`, `cubie-sway`·`cubie-hdr`도 같은 일, 모두 AVIF, 크기 여섯을 한 번에 찍어야 한다):
 *    정지 그림 `apps/cubie/Resources/Emblems/<티어>.avif`(32pt·64px)·`big/<티어>.avif`(64pt·128px), 티어표 진열과 메뉴
 *    프로필 칸의 흔들기 그림 `sway/`, 사다리 칸 띠 `ladder/`(2) 진열 칸 그림과 같은 장), HDR 배율 지도 `hdr/`(보석 티어만,
 *    흔들기 그림과 같은 각마다 회색 한 장. HDR 화면에서 앱이 색 그림에 곱해 반짝임을 흰색보다 밝게 그린다, docs/52 5-16).
 *    3×3이 아닌 크기는 3×3 장과 다른 큐브 둘레 네모만 잘라 `<n>x<n>/` 아래에 두고, 앱이 3×3 장 위에 얹는다(네모 자리
 *    `Emblems/patches.json`, 얹은 결과와 원래 장의 차 `apps/cubie/docs/emblem-patch-check.json`, docs/47 16-63 「앱 용량」).
 * 5) README 그림 `apps/cubie/docs/tiers.webp`: 열 티어를 아래에서 위로 오르는 사다리로(투명 바탕, GitHub 밝은·어두운 화면 모두).
 *
 * 큐브 크기(docs/47 16-63): 위 그림을 모두 큐브 크기 여섯(2×2~7×7)마다 그 칸 수의 엠블럼으로 찍는다. 3×3은 위 자리 그대로,
 * 그 밖은 같은 꼴을 `<n>x<n>/` 아래에(사이트 `emblem3d/<n>x<n>/…`, Cubie `Emblems/<n>x<n>/…`, 사다리 `ladder-measure-<n>.json`).
 * README 그림은 3×3 하나.
 *
 * 쓰는 법(apps/web에서):
 *   pnpm build                                        # out/ 이 있어야 한다
 *   E2E_PORT=5892 node scripts/render-emblem-posters.mjs   # ONLY=ladder|posters|hdr|sprites|stills|cubie|cubie-sway|cubie-hdr|readme, TIER=gold, CUBES=2,7
 *   BASE=http://localhost:3456 …                      # 띄워 둔 서버를 쓴다(빌드 없이 잴 때)
 *
 * - 목록은 `poster.ts`·`still.ts`와 같아야 한다(.ts를 그대로 불러올 수 없어 여기 다시 적는다). 어긋나면 단위 시험
 *   `emblem3d/poster.test.ts`가 빠진 파일·남은 파일을 잡는다.
 * - 브라우저는 화면 시험과 같이 시스템 Chrome(`e2e/browser.ts`), 헤드리스. 찍는 고리는 티어 화면의 `?emblemCapture=1`.
 */
import { execFile, execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

import { chromium } from "@playwright/test";

import { BROWSER } from "../e2e/browser.ts";
import * as pack from "../src/cube/tiers/emblem3d/cubiePack.ts";

const web = join(dirname(fileURLToPath(import.meta.url)), "..");
const readmeFile = join(web, "../cubie/docs/tiers.webp");

/**
 * 큐브 크기(docs/47 16-63): 티어는 크기마다 매기므로 엠블럼 속 큐브도 그 크기 칸 수로 찍는다. 3×3은 예전 자리 그대로,
 * 그 밖은 `<n>x<n>/` 아래 같은 꼴로 둔다(`emblem3d/cubes.ts` `cubeDir`와 같게). `CUBES=2,7`로 몇 크기만 찍는다
 */
const ALL_CUBES = [2, 3, 4, 5, 6, 7];
const CUBES = process.env.CUBES
  ? process.env.CUBES.split(",").map(Number)
  : ALL_CUBES;
const cubeSub = (n) => (n === 3 ? "" : `${n}x${n}`);
let posterDir;
let stillDir;
let spriteDir;
let ladderFile;
/** 이 크기의 큐브로 찍게 자리를 바꾼다(찍기 고리에도 칸 수를 넘긴다) */
async function pickCube(page, n) {
  posterDir = join(web, "public/cube/tiers/emblem3d", cubeSub(n));
  stillDir = join(posterDir, "still");
  spriteDir = join(posterDir, "sprite");
  ladderFile = join(
    web,
    `src/cube/tiers/emblem3d/ladder-measure${n === 3 ? "" : `-${n}`}.json`,
  );
  await page.evaluate((c) => {
    window.__emblemCube = c;
  }, n);
  console.log(`\n== ${n}×${n} ==`);
}
const PORT = Number(process.env.E2E_PORT ?? 5892);
const QUALITY = 0.9;
const ONLY = process.env.ONLY ?? "";
const TIER = process.env.TIER ?? "";

// table.ts TIER_IDS와 같게
const ALL_TIERS = [
  "iron",
  "bronze",
  "silver",
  "gold",
  "platinum",
  "emerald",
  "diamond",
  "master",
  "grandmaster",
  "challenger",
];
const TIERS = ALL_TIERS.filter((t) => !TIER || t === TIER);
const LABEL = {
  iron: "아이언",
  bronze: "브론즈",
  silver: "실버",
  gold: "골드",
  platinum: "플래티넘",
  emerald: "에메랄드",
  diamond: "다이아몬드",
  master: "마스터",
  grandmaster: "그랜드마스터",
  challenger: "챌린저",
};
// poster.ts HERO_SIZE·POSTER_PAGE와 같게
const HERO_SIZE = 280;
const PAGE = { dark: "#171717", light: "#f5f5f5" };
// poster.ts LADDER_SIZE·SPRITE_YAWS와 같게
const LADDER_SIZE = 112;
const SPRITE_FRAMES = 17;
const SPRITE_AMP = 0.5;
const SPRITE_YAWS = Array.from(
  { length: SPRITE_FRAMES },
  (_, i) => -SPRITE_AMP + (2 * SPRITE_AMP * i) / (SPRITE_FRAMES - 1),
);
// ladder.ts MEASURE_*와 같게
const MEASURE_TIERS = ALL_TIERS;
const MEASURE_SIZE = 300;
const MEASURE_YAWS = [0, 0.6];
// still.ts STILL_CSS와 같게(파일은 두 배 화소). 작은 단계는 칸을 더 채우고 조금 밝히고 얇은 어두운 테두리를 두른다
const SMALL = JSON.parse(
  process.env.SMALL ?? '{"fill":1.12,"halo":1,"exposure":1.4,"outline":1}',
);
/**
 * 작은 단계만 티어 색을 살린다(2026-11-13 HQ 지시: 18·28·32px에서 다이아몬드가 흰 회색이라 실버·플래티넘과 갈리지
 * 않았다). 몸 색을 이 색 쪽으로 이만큼 물들인다(밝기는 그대로, 색 기운만). 비우면 예전처럼 찍는다(`SMALL_TINT={}`)
 */
const SMALL_TINT = JSON.parse(
  process.env.SMALL_TINT ??
    JSON.stringify({
      silver: { color: "#cfd8e6", amount: 0.25 },
      platinum: { color: "#2fd6c4", amount: 0.55 },
      diamond: { color: "#8ccdff", amount: 0.38 },
      challenger: { color: "#ffd36a", amount: 0.3 },
    }),
);
const STILLS = [
  { step: "s", px: 64, ...SMALL, small: true },
  { step: "m", px: 128 },
  { step: "l", px: 256 },
];

/**
 * Cubie 앱 티어표 창 진열의 흔들기 그림(docs/52 5-11). 앱은 3D를 띄우지 않고(GPU로 그리면 드라이버가 약 108MB를 붙인다)
 * 위쪽 큰 칸 3D가 그리는 장을 좌우 각마다 미리 찍어 넘긴다. 사이트 흔들기와 같은 ±0.5 라디안을 `CUBIE_SWAY_FRAMES`장으로
 * 고르게 나누고, 앱은 이웃한 두 장을 겹쳐 사이 각을 메운다. 한 장씩 파일로 둔다(앱이 지금 보이는 장만 풀어 메모리를
 * 아낀다). 메뉴 프로필 칸(32pt)은 정지 그림 작은 단계와 같은 맞춤으로 `CUBIE_MENU_FRAMES`각을 투명 바탕에 찍어 가로로
 * 이어 붙인다. 앱 `TierShowcase.heroFrames`·`menuFrames`와 같아야 한다(앱 시험 `TierShowcaseTests`가 묶은 파일 수를 본다).
 * 장 수는 앱 크기와 맞바꾼 값이다(docs/52 5-11). 품질은 AVIF q50(4:4:4): 예전 WebP q0.72와 평균 화소 차가 같고 0.6배쯤
 * 작다(docs/47 16-63 「앱 용량」)
 */
const evenYaws = (count) =>
  Array.from(
    { length: count },
    (_, i) => -SPRITE_AMP + (2 * SPRITE_AMP * i) / (count - 1),
  );
const CUBIE_SWAY_FRAMES = 21;
const CUBIE_SWAY_YAWS = evenYaws(CUBIE_SWAY_FRAMES);
const CUBIE_MENU_FRAMES = 13;
const CUBIE_MENU_YAWS = evenYaws(CUBIE_MENU_FRAMES);
/** Cubie: 32pt(64px)는 작은 단계 맞춤, 64pt(128px)는 보통 */
const CUBIE_SMALL = { px: 64, ...SMALL, small: true };
const CUBIE_BIG = { px: 128 };
/**
 * AVIF 품질 후보(낮은 것부터). 종류·티어마다 얹은 결과가 원래 장과 `CUBIE_AIM` 안인 가장 낮은 품질을 고른다(금속은 낮게,
 * 반짝이는 보석·작은 메뉴 띠는 높게). 알파 품질은 색 품질 + 20(최대 100)
 */
const CUBIE_QS = [35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95];
/** 고를 때 겨냥하는 차(상한 3보다 조금 낮게, 모든 장으로 다시 잴 때 넘지 않게) */
const CUBIE_AIM = 2.85;
const cubieOut = join(web, "../cubie/Resources/Emblems");
const cubieCheckFile = join(web, "../cubie/docs/emblem-patch-check.json");
/**
 * 크기마다 찍은 무손실 원본(짐을 꾸린 뒤 지운다). `CUBIE_SRC=<폴더>`면 남겨 둔 원본(`CUBIE_KEEP_SRC=1`)으로 찍지 않고
 * 짐만 다시 꾸린다(`ONLY=cubie-pack`)
 */
const cubieReuse = process.env.CUBIE_SRC ?? "";
const cubieSrc = cubieReuse || mkdtempSync(join(tmpdir(), "cubie-emblem-src-"));
/**
 * Cubie HDR 배율 지도(docs/52 5-16): 보석 티어의 흔들기 그림마다 같은 각의 회색 그림 한 장. 값 v는
 * 배율 1 + (HDR_HEADROOM-1)·v/255. HDR 화면이면 앱이 색 그림(4-1)을 선형으로 펴서 이 배율을 곱해 흰색보다 밝게 그린다.
 * 큰 칸은 사이트 HDR 길이 그 각에서 그리는 장 그대로에서 잰 배율(SDR 화면 값으로 찍은 장과 1/3로 줄여 찍은 장의 비),
 * 메뉴 칸은 정지 그림 작은 단계와 같은 맞춤에서 HDR 길과 같은 규칙으로 잰 배율(`ShotJob.boost`)
 */
/** 큰 칸 배율을 잴 때 이 아래 SDR 값(선형, 가장 큰 채널)은 키우지 않는다(키우는 곳은 톤 매핑 전 1.5 넘는 밝은 곳뿐) */
const BOOST_FLOOR = 0.2;

const want = (k) => !ONLY || ONLY === k;
/**
 * Cubie 그림은 크기 여섯을 견줘 네모를 정하므로 여섯을 한 번에, 열 티어를 모두 찍을 때만 만든다
 * (`ONLY=cubie`, 예전 이름 `cubie-sway`·`cubie-hdr`도 같은 일)
 */
const cubieWanted =
  (want("cubie") || ONLY === "cubie-sway" || ONLY === "cubie-hdr") &&
  !TIER &&
  ALL_CUBES.every((n) => CUBES.includes(n));
if (ONLY.startsWith("cubie") && ONLY !== "cubie-pack" && !cubieWanted) {
  console.error(
    "Cubie 그림은 크기 여섯·열 티어를 한 번에 찍는다(CUBES·TIER를 빼고 다시)",
  );
  if (!cubieReuse) rmSync(cubieSrc, { recursive: true, force: true });
  process.exit(1);
}

let server = null;
let base = process.env.BASE ?? "";
if (!base && ONLY !== "cubie-pack") {
  if (
    !existsSync(join(web, "out/cube/tiers.html")) &&
    !existsSync(join(web, "out/cube/tiers/index.html"))
  ) {
    console.error("out/ 에 /cube/tiers 가 없다. 먼저 pnpm build");
    process.exit(1);
  }
  // pnpm을 거치지 않고 serve를 바로 띄운다(pnpm 아래 자식은 server.kill()로 꺼지지 않는다)
  server = spawn(
    join(web, "node_modules/.bin/serve"),
    ["out", "-l", String(PORT), "--no-port-switching"],
    { cwd: web, stdio: "ignore" },
  );
  base = `http://localhost:${PORT}`;
}

async function waitServer() {
  for (let i = 0; i < 150; i++) {
    try {
      const r = await fetch(`${base}/cube/tiers`);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("서버가 뜨지 않았다");
}

/** PNG(바이트 또는 data URL) → WebP(바이트), 브라우저 안에서 */
async function toWebp(page, png) {
  const b64 = await page.evaluate(
    async ([src, quality]) => {
      const bin = Uint8Array.from(atob(src), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(
        new Blob([bin], { type: "image/png" }),
      );
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      c.getContext("2d").drawImage(bmp, 0, 0);
      const blob = await c.convertToBlob({ type: "image/webp", quality });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (const x of buf) s += String.fromCharCode(x);
      return btoa(s);
    },
    [png.toString("base64"), QUALITY],
  );
  return Buffer.from(b64, "base64");
}

const fromDataUrl = (url) =>
  Buffer.from(url.slice(url.indexOf(",") + 1), "base64");

/** 저장소 뿌리에서 본 경로(Cubie 쪽 파일도 읽기 쉽게) */
const shown = (file) => relative(join(web, "../.."), file);

function save(file, bytes) {
  writeFileSync(file, bytes);
  console.log(`${shown(file)} ${(bytes.length / 1024).toFixed(1)}KB`);
}

/** 티어 화면을 찍기 고리와 함께 연다 */
async function capturePage(browser) {
  const context = await browser.newContext({ deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(`${base}/cube/tiers?emblemCapture=1`);
  await page.waitForFunction(() => !!window.__emblemCapture, null, {
    timeout: 90_000,
  });
  // 찍는 일마다 지금 큐브 크기(`pickCube`)를 넘긴다
  await page.evaluate(() => {
    const c = window.__emblemCapture;
    const cube = (j) => ({ ...j, cubeCells: window.__emblemCube ?? 3 });
    const { frames, measure, stills } = c;
    c.frames = (j) => frames(cube(j));
    c.measure = (j) => measure(cube(j));
    c.stills = (js) => stills(js.map(cube));
  });
  return { context, page };
}

const PARTS = { body: "전체", core: "큐브", deco: "장식" };

/** 밝기 사다리를 재고 표를 낸다. 규칙을 어기면 false */
async function ladder(page) {
  const tiers = {};
  for (const tier of MEASURE_TIERS) {
    tiers[tier] = {};
    for (const bg of ["dark", "light"])
      for (const yaw of MEASURE_YAWS)
        tiers[tier][`${bg}-${yaw}`] = await page.evaluate(
          (j) => window.__emblemCapture.measure(j),
          { tier, size: MEASURE_SIZE, yaw, pageColor: PAGE[bg] },
        );
  }
  const print = await page.evaluate(() => window.__emblemCapture.print);
  const m = { print, tiers };
  // 표: 티어마다 영역별 네 조건 평균과 조건마다 값
  const avg = (t, part, k) => {
    const all = Object.values(tiers[t]).map((p) => p[part][k]);
    return all.reduce((s, x) => s + x, 0) / all.length;
  };
  console.log("\n밝기 사다리(L* 평균 / 반짝임 %, 네 조건 평균)");
  console.log(
    [
      "티어",
      ...Object.values(PARTS).flatMap((p) => [`${p} L*`, `${p} 반짝%`]),
    ].join("\t"),
  );
  for (const t of MEASURE_TIERS)
    console.log(
      [
        LABEL[t],
        ...Object.keys(PARTS).flatMap((p) => [
          avg(t, p, "meanL").toFixed(1),
          (avg(t, p, "sparkle") * 100).toFixed(2),
        ]),
      ].join("\t"),
    );
  console.log("\n조건마다(전체 L* · 장식 L* · 큐브 L*)");
  for (const t of MEASURE_TIERS)
    console.log(
      [
        LABEL[t],
        ...Object.entries(tiers[t]).map(
          ([k, v]) =>
            `${k} ${v.body.meanL.toFixed(1)}·${v.deco.meanL.toFixed(1)}·${v.core.meanL.toFixed(1)}`,
        ),
      ].join("\t"),
    );
  const bad = await page.evaluate(
    (x) => window.__emblemCapture.violations(x),
    m,
  );
  if (bad.length) {
    console.error(`\n사다리 규칙을 어김:\n${bad.join("\n")}`);
    if (process.env.LADDER_SAVE_ANYWAY !== "1") return false;
  }
  writeFileSync(ladderFile, `${JSON.stringify(m, null, 2)}\n`);
  console.log(`\n${ladderFile.slice(web.length + 1)} 남김`);
  return bad.length === 0;
}

async function posters(page) {
  mkdirSync(posterDir, { recursive: true });
  for (const tier of TIERS) {
    const [url] = await page.evaluate((j) => window.__emblemCapture.frames(j), {
      tier,
      size: HERO_SIZE,
      yaws: [0],
      pageColor: PAGE.dark,
    });
    save(
      join(posterDir, `${tier}-dark.webp`),
      await toWebp(page, fromDataUrl(url)),
    );
  }
}

// poster.ts HDR_POSTERS와 같게
const HDR_TIERS = ["emerald", "diamond", "master", "grandmaster", "challenger"];
/** HDR 길(키우기 1배)과 SDR 길의 정면 장 평균 화소 차(0~255) 상한. 넘으면 HDR 길 생김새가 어긋난 것 */
const HDR_PARITY_MAX = 3;
/** HDR 대기 그림의 보통 흰색 밝기(nit, ITU-R BT.2408) */
const SDR_WHITE_NITS = 203;

/** SMPTE ST 2084(PQ): 밝기(nit) → 0~1 신호 */
function pq(nits) {
  const m1 = 2610 / 16384;
  const m2 = (2523 / 4096) * 128;
  const c1 = 3424 / 4096;
  const c2 = (2413 / 4096) * 32;
  const c3 = (2392 / 4096) * 32;
  const p = (Math.max(0, nits) / 10000) ** m1;
  return ((c1 + c2 * p) / (1 + c3 * p)) ** m2;
}
const srgbToLinear = (c) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
/** 선형 sRGB(BT.709) → 선형 BT.2020 */
const TO_2020 = [
  [0.6274, 0.3293, 0.0433],
  [0.0691, 0.9195, 0.0114],
  [0.0164, 0.088, 0.8956],
];

function pngChunk(type, body) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(body.length);
  const tb = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tb, body])));
  return Buffer.concat([len, tb, body, crc]);
}

/** 16비트 RGB PNG(값을 바꾸지 않는다. avifenc가 --cicp로 「BT.2020 PQ」라고 표시만 한다) */
function png16rgb(w, h, rgb16) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 16;
  ihdr[9] = 2;
  const raw = Buffer.alloc(h * (1 + w * 6));
  for (let y = 0; y < h; y++) {
    const row = y * (1 + w * 6);
    raw[row] = 0;
    for (let x = 0; x < w * 3; x++)
      raw.writeUInt16BE(rgb16[y * w * 3 + x], row + 1 + x * 2);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** PNG data URL들을 RGBA 바이트로(브라우저 안에서) */
async function rgbaOf(page, urls) {
  const out = await page.evaluate(async (list) => {
    const res = [];
    for (const u of list) {
      const bmp = await createImageBitmap(await (await fetch(u)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const x = c.getContext("2d");
      x.drawImage(bmp, 0, 0);
      const d = x.getImageData(0, 0, bmp.width, bmp.height).data;
      let s = "";
      for (let i = 0; i < d.length; i += 8192)
        s += String.fromCharCode(...d.subarray(i, i + 8192));
      res.push({ w: bmp.width, h: bmp.height, b64: btoa(s) });
    }
    return res;
  }, urls);
  return out.map((o) => ({ ...o, data: Buffer.from(o.b64, "base64") }));
}

/**
 * HDR 대기 그림(docs/47 14-7 「HDR 길」). 보석 티어마다
 * 1) HDR 길을 키우기 1배(SDR 화면 값만)로 그린 정면 장이 SDR 길 대기 그림과 같은지 본다(평균 화소 차 `HDR_PARITY_MAX`
 *    넘으면 실패, 생김새를 옮기며 어긋난 것을 잡는다).
 * 2) HDR 길 정면 장을 그대로(흰색까지)와 1/`HDR_HEADROOM`로 줄여(흰색보다 밝은 곳까지) 두 번 찍어 합친 선형 값을
 *    BT.2020 PQ 10비트 AVIF로 남긴다(보통 흰색 203 nit). SDR 화면 값 범위는 첫 그림의 값을 그대로 쓴다.
 */
async function hdrPosters(page) {
  const room = await page.evaluate(() => window.__emblemCapture.hdrHeadroom);
  let ok = true;
  for (const tier of HDR_TIERS.filter((t) => TIERS.includes(t))) {
    const job = { tier, size: HERO_SIZE, yaws: [0], pageColor: PAGE.dark };
    const shot = async (extra) =>
      (
        await page.evaluate((j) => window.__emblemCapture.frames(j), {
          ...job,
          ...extra,
        })
      )[0];
    const [sdr, flat, full, third] = await rgbaOf(page, [
      await shot({}),
      await shot({ path: "hdr", headroom: 1 }),
      await shot({ path: "hdr" }),
      await shot({ path: "hdr", view: 1 / room }),
    ]);
    let sum = 0;
    let over = 0;
    const n = sdr.w * sdr.h;
    const out = new Uint16Array(n * 3);
    for (let i = 0; i < n; i++) {
      const lin = [0, 1, 2].map((k) => {
        sum += Math.abs(sdr.data[i * 4 + k] - flat.data[i * 4 + k]);
        const a = full.data[i * 4 + k];
        // 흰색 근처까지는 그대로 찍은 값, 그 위는 줄여 찍은 값을 되돌린 것
        return a < 250
          ? srgbToLinear(a / 255)
          : srgbToLinear(third.data[i * 4 + k] / 255) * room;
      });
      if (Math.max(...lin) > 1.05) over++;
      for (let r = 0; r < 3; r++) {
        const v =
          TO_2020[r][0] * lin[0] +
          TO_2020[r][1] * lin[1] +
          TO_2020[r][2] * lin[2];
        out[i * 3 + r] = Math.round(pq(v * SDR_WHITE_NITS) * 65535);
      }
    }
    const mean = sum / (n * 3);
    console.log(
      `HDR ${LABEL[tier]}: SDR 길과 평균 화소 차 ${mean.toFixed(2)} · 흰색(1.05)보다 밝은 화소 ${((over / n) * 100).toFixed(2)}%`,
    );
    if (mean > HDR_PARITY_MAX) {
      console.error(
        `  HDR 길 생김새가 SDR 길과 다르다(상한 ${HDR_PARITY_MAX})`,
      );
      ok = false;
      continue;
    }
    const dir = mkdtempSync(join(tmpdir(), "emblem-hdr-"));
    try {
      const png = join(dir, "poster.png");
      writeFileSync(png, png16rgb(sdr.w, sdr.h, out));
      const file = join(posterDir, `${tier}-dark-hdr.avif`);
      execFileSync(
        "avifenc",
        [
          "--cicp",
          "9/16/9", // BT.2020 · PQ · BT.2020 비상수 휘도
          "--range",
          "full",
          "--depth",
          "10",
          "--yuv",
          "444",
          "--qcolor",
          "80",
          "--speed",
          "4",
          "--jobs",
          "1",
          "--ignore-icc",
          png,
          file,
        ],
        { stdio: "ignore" },
      );
      console.log(
        `${file.slice(web.length + 1)} ${(readFileSync(file).length / 1024).toFixed(1)}KB`,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
  return ok;
}

/** 각도별 장을 가로로 이어 붙인 진열 칸 그림 */
async function sprites(page) {
  mkdirSync(spriteDir, { recursive: true });
  for (const tier of TIERS) {
    const b64 = await page.evaluate(
      async ([job, quality]) => {
        const urls = await window.__emblemCapture.frames(job);
        const imgs = await Promise.all(
          urls.map(async (u) =>
            createImageBitmap(await (await fetch(u)).blob()),
          ),
        );
        const w = imgs[0].width;
        const c = new OffscreenCanvas(w * imgs.length, w);
        const ctx = c.getContext("2d");
        for (const [i, im] of imgs.entries()) ctx.drawImage(im, i * w, 0);
        const blob = await c.convertToBlob({ type: "image/webp", quality });
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = "";
        for (const x of buf) s += String.fromCharCode(x);
        return btoa(s);
      },
      [
        { tier, size: LADDER_SIZE, yaws: SPRITE_YAWS, pageColor: PAGE.dark },
        0.82,
      ],
    );
    save(join(spriteDir, `${tier}.webp`), Buffer.from(b64, "base64"));
  }
}

/**
 * Cubie 그림의 무손실 원본을 이 크기로 찍어 둔다(`cubieSrc/<n>/<종류>/<티어>/NN.png`). 종류: 큰 칸 흔들기 `sway`(280pt·
 * 배율 2, 불투명 티어표 바탕), 메뉴 프로필 칸 `menu`(32pt, 투명, 정지 그림 작은 단계와 같은 맞춤), 사다리 칸 `ladder`
 * (사이트 진열 칸 그림과 같은 장), 보석 티어의 HDR 배율 지도 `hdr`·`hdrMenu`, 정지 그림 `still`(00 작은 단계, 01 큰 단계)
 */
async function cubieSources(page, n) {
  const put = (kind, tier, list) => {
    const dir = join(cubieSrc, String(n), kind, tier);
    mkdirSync(dir, { recursive: true });
    for (const [i, u] of list.entries())
      writeFileSync(
        join(dir, `${String(i).padStart(2, "0")}.png`),
        fromDataUrl(u),
      );
  };
  const frames = (j) =>
    page.evaluate((x) => window.__emblemCapture.frames(x), j);
  const room = await page.evaluate(() => window.__emblemCapture.hdrHeadroom);
  for (const tier of TIERS) {
    put(
      "sway",
      tier,
      await frames({
        tier,
        size: HERO_SIZE,
        yaws: CUBIE_SWAY_YAWS,
        pageColor: PAGE.dark,
      }),
    );
    const menu = [];
    for (const yaw of CUBIE_MENU_YAWS)
      menu.push(
        await stillPng(page, { ...CUBIE_SMALL, tier, yaws: [yaw], yaw }),
      );
    put("menu", tier, menu);
    put(
      "ladder",
      tier,
      await frames({
        tier,
        size: LADDER_SIZE,
        yaws: SPRITE_YAWS,
        pageColor: PAGE.dark,
      }),
    );
    put("still", tier, [
      await stillPng(page, { ...CUBIE_SMALL, tier }),
      await stillPng(page, { ...CUBIE_BIG, tier }),
    ]);
    if (!HDR_TIERS.includes(tier)) continue;
    const job = {
      tier,
      size: HERO_SIZE,
      yaws: CUBIE_SWAY_YAWS,
      pageColor: PAGE.dark,
      path: "hdr",
    };
    const flat = await frames({ ...job, headroom: 1 });
    const third = await frames({ ...job, view: 1 / room });
    put("hdr", tier, await gainUrls(page, flat, third, room));
    const boost = [];
    for (const yaw of CUBIE_MENU_YAWS)
      boost.push(
        await stillPng(page, {
          ...CUBIE_SMALL,
          tier,
          yaws: [yaw],
          yaw,
          boost: true,
        }),
      );
    put("hdrMenu", tier, boost);
  }
  console.log(`Cubie 원본 ${n}×${n} 찍음`);
}

/**
 * Cubie 그림 종류: 장 수, 투명한지, 띠(가로로 이어 붙임)인지, 묶는 자리(3×3 기준 `Emblems` 아래, 다른 크기는
 * `Emblems/<n>x<n>` 아래 같은 자리). 앱 `EmblemArt`·`EmblemPatch`와 같아야 한다(앱 시험 `TierShowcaseTests`가 본다)
 */
const CUBIE_KINDS = [
  {
    key: "sway",
    frames: CUBIE_SWAY_FRAMES,
    alpha: false,
    strip: false,
    gems: false,
    file: (t, i) => `sway/${t}/${String(i).padStart(2, "0")}.avif`,
  },
  {
    key: "menu",
    frames: CUBIE_MENU_FRAMES,
    alpha: true,
    strip: true,
    gems: false,
    file: (t) => `sway/${t}-menu.avif`,
  },
  {
    key: "ladder",
    frames: SPRITE_FRAMES,
    alpha: false,
    strip: true,
    gems: false,
    file: (t) => `ladder/${t}.avif`,
  },
  {
    key: "hdr",
    frames: CUBIE_SWAY_FRAMES,
    alpha: false,
    strip: false,
    gems: true,
    file: (t, i) => `hdr/${t}/${String(i).padStart(2, "0")}.avif`,
  },
  {
    key: "hdrMenu",
    frames: CUBIE_MENU_FRAMES,
    alpha: false,
    strip: true,
    gems: true,
    file: (t) => `hdr/${t}-menu.avif`,
  },
];

/** 일을 `limit`개씩 함께 돌린다 */
async function pool(jobs, limit) {
  const out = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < jobs.length) {
        const i = next++;
        out[i] = await jobs[i]();
      }
    }),
  );
  return out;
}

const run = (cmd, args) =>
  new Promise((resolve, reject) =>
    execFile(cmd, args, (e) => (e ? reject(e) : resolve())),
  );

/** 화소 → AVIF 파일, 다시 풀어 화소로(얹은 결과를 잴 때 쓰는 값은 앱이 받는 것과 같은 손실 뒤 값) */
async function avif(px, alpha, file, q) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), "cubie-avif-"));
  try {
    const src = join(tmp, "in.png");
    const back = join(tmp, "out.png");
    writeFileSync(src, pack.encodePng(px, alpha));
    await run("avifenc", [
      "-q",
      String(q),
      ...(alpha ? ["--qalpha", String(Math.min(100, q + 20))] : []),
      "--yuv",
      "444",
      "-s",
      "4",
      "-j",
      "1",
      "--ignore-icc",
      src,
      file,
    ]);
    await run("avifdec", ["--depth", "8", file, back]);
    return pack.decodePng(readFileSync(back));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

const readSrc = (n, kind, tier, count) =>
  Array.from({ length: count }, (_, i) =>
    pack.decodePng(
      readFileSync(
        join(
          cubieSrc,
          String(n),
          kind,
          tier,
          `${String(i).padStart(2, "0")}.png`,
        ),
      ),
    ),
  );

/**
 * 네모 고르기: 문턱(`pack.PATCH_THRESHOLDS`, 큰 것부터)마다 크기 다섯·모든 장에서 3×3 장과 문턱 넘게 다른 곳을 덮는 네모를
 * 잡고, 무손실 원본끼리 얹었을 때 네모 밖에 남는 차가 `pack.PATCH_LEFT`(평균·이음매 띠) 안인 가장 작은 네모. 금속은 큐브 둘레만
 * 달라 어느 문턱이든 같은 네모이고, 보석은 번짐이 큐브 밖으로 옅게 퍼져 문턱을 올리면 네모가 많이 줄어든다
 */
function pickBox(src, kind, w, h) {
  let last = null;
  for (const th of pack.PATCH_THRESHOLDS) {
    let box = null;
    for (const n of ALL_CUBES)
      if (n !== 3)
        for (let i = 0; i < kind.frames; i++)
          box = pack.unionBox(box, pack.diffBox(src[3][i], src[n][i], th));
    box = pack.padBox(box ?? { x: 0, y: 0, w: 1, h: 1 }, pack.PATCH_PAD, w, h);
    last = box;
    let mean = 0;
    let seam = 0;
    for (const n of ALL_CUBES)
      if (n !== 3)
        for (let i = 0; i < kind.frames; i++) {
          const made = pack.paste(
            src[3][i],
            pack.crop(src[n][i], box),
            box.x,
            box.y,
          );
          mean = Math.max(mean, pack.meanDiff(made, src[n][i], kind.alpha));
          seam = Math.max(
            seam,
            pack.meanDiff(made, src[n][i], kind.alpha, pack.inSeam(box)),
          );
        }
    if (mean <= pack.PATCH_LEFT.mean && seam <= pack.PATCH_LEFT.seam)
      return box;
  }
  return last;
}

/**
 * 짐 꾸리기(docs/47 16-63 「앱 용량」): 크기 여섯의 원본에서 3×3 장은 통째로, 다른 크기는 3×3 장과 다른 큐브 둘레 네모
 * (그 종류·티어의 모든 크기·모든 장에서 문턱 넘게 다른 곳을 덮는 하나)만 잘라 AVIF로 묶는다. 앱처럼 3×3 장 위에 얹은
 * 결과를 그 크기의 원래 장과 견줘 평균 화소 차·이음매 띠 차가 상한을 넘으면 실패한다
 */
async function cubiePack() {
  const rects = {};
  const check = {
    limit: pack.PATCH_MAX_DIFF,
    seamLimit: pack.PATCH_SEAM_MAX_DIFF,
    kinds: {},
  };
  const bad = [];
  rmSync(cubieOut, { recursive: true, force: true });
  const dirOf = (n) => join(cubieOut, cubeSub(n));
  for (const kind of CUBIE_KINDS) {
    rects[kind.key] = {};
    check.kinds[kind.key] = {};
    for (const tier of ALL_TIERS) {
      if (kind.gems && !HDR_TIERS.includes(tier)) continue;
      const src = Object.fromEntries(
        ALL_CUBES.map((n) => [n, readSrc(n, kind.key, tier, kind.frames)]),
      );
      const { w, h } = src[3][0];
      const box = pickBox(src, kind, w, h);
      rects[kind.key][tier] = [box.x, box.y, box.w, box.h];
      /**
       * 품질 `q`로 장 `idx`들을 묶고(3×3은 통째로, 다른 크기는 네모만) 크기마다 얹은 결과의 가장 큰 평균 화소 차·이음매 띠 차.
       * 띠는 한 파일이라 늘 모든 장
       */
      const tryQ = async (q, idx) => {
        let base;
        const patches = {};
        if (kind.strip) {
          base = pack.hsplit(
            await avif(
              pack.hstack(src[3]),
              kind.alpha,
              join(dirOf(3), kind.file(tier)),
              q,
            ),
            kind.frames,
          );
          for (const n of ALL_CUBES)
            if (n !== 3)
              patches[n] = pack.hsplit(
                await avif(
                  pack.hstack(src[n].map((f) => pack.crop(f, box))),
                  kind.alpha,
                  join(dirOf(n), kind.file(tier)),
                  q,
                ),
                kind.frames,
              );
        } else {
          const jobs = [];
          base = [];
          for (const i of idx) {
            jobs.push(async () => {
              base[i] = await avif(
                src[3][i],
                kind.alpha,
                join(dirOf(3), kind.file(tier, i)),
                q,
              );
            });
            for (const n of ALL_CUBES)
              if (n !== 3)
                jobs.push(async () => {
                  patches[n] ??= [];
                  patches[n][i] = await avif(
                    pack.crop(src[n][i], box),
                    kind.alpha,
                    join(dirOf(n), kind.file(tier, i)),
                    q,
                  );
                });
          }
          await pool(jobs, 6);
        }
        const row = {};
        for (const n of ALL_CUBES) {
          let mean = 0;
          let seam = 0;
          for (const i of kind.strip ? [...src[3].keys()] : idx) {
            const made =
              n === 3
                ? base[i]
                : pack.paste(base[i], patches[n][i], box.x, box.y);
            mean = Math.max(mean, pack.meanDiff(made, src[n][i], kind.alpha));
            if (n !== 3)
              seam = Math.max(
                seam,
                pack.meanDiff(made, src[n][i], kind.alpha, pack.inSeam(box)),
              );
          }
          row[n] = {
            mean: Number(mean.toFixed(3)),
            seam: Number(seam.toFixed(3)),
          };
        }
        return row;
      };
      const all = [...src[3].keys()];
      const sample = kind.strip
        ? all
        : [0, Math.floor(kind.frames / 2), kind.frames - 1];
      const worst = (row, k) => Math.max(...ALL_CUBES.map((n) => row[n][k]));
      let qi = 0;
      // 몇 장으로 겨냥하는 차 안의 가장 낮은 품질을 찾고, 모든 장으로 다시 재서 상한을 넘으면 한 단계씩 올린다
      while (qi < CUBIE_QS.length - 1) {
        const r = await tryQ(CUBIE_QS[qi], sample);
        if (worst(r, "mean") <= CUBIE_AIM && worst(r, "seam") <= CUBIE_AIM)
          break;
        qi++;
      }
      let row;
      for (;;) {
        row = await tryQ(CUBIE_QS[qi], all);
        const ok =
          worst(row, "mean") <= pack.PATCH_MAX_DIFF &&
          worst(row, "seam") <= pack.PATCH_SEAM_MAX_DIFF;
        if (ok || qi === CUBIE_QS.length - 1) break;
        qi++;
      }
      for (const n of ALL_CUBES)
        if (
          row[n].mean > pack.PATCH_MAX_DIFF ||
          row[n].seam > pack.PATCH_SEAM_MAX_DIFF
        )
          bad.push(
            `${kind.key} ${tier} ${n}×${n}: 평균 ${row[n].mean} 이음매 ${row[n].seam}`,
          );
      check.kinds[kind.key][tier] = { q: CUBIE_QS[qi], ...row };
      console.log(
        `${kind.key} ${LABEL[tier]} q${CUBIE_QS[qi]} 네모 ${box.w}×${box.h}/${w}×${h} ${ALL_CUBES.map((n) => `${n}:${row[n].mean}/${row[n].seam}`).join(" ")}`,
      );
    }
  }
  // 정지 그림: 작아서 크기마다 통째로(품질은 티어마다 같은 방식으로 고른다)
  check.kinds.still = {};
  for (const tier of ALL_TIERS) {
    const pics = Object.fromEntries(
      ALL_CUBES.map((n) => [n, readSrc(n, "still", tier, 2)]),
    );
    let qi = 0;
    let row;
    for (;;) {
      row = {};
      for (const n of ALL_CUBES) {
        const [small, big] = pics[n];
        const q = CUBIE_QS[qi];
        const a = await avif(small, true, join(dirOf(n), `${tier}.avif`), q);
        const b = await avif(
          big,
          true,
          join(dirOf(n), "big", `${tier}.avif`),
          q,
        );
        const mean = Math.max(
          pack.meanDiff(a, small, true),
          pack.meanDiff(b, big, true),
        );
        row[n] = { mean: Number(mean.toFixed(3)), seam: 0 };
      }
      if (
        ALL_CUBES.every((n) => row[n].mean <= CUBIE_AIM) ||
        qi === CUBIE_QS.length - 1
      )
        break;
      qi++;
    }
    for (const n of ALL_CUBES)
      if (row[n].mean > pack.PATCH_MAX_DIFF)
        bad.push(`still ${tier} ${n}×${n}: 평균 ${row[n].mean}`);
    check.kinds.still[tier] = { q: CUBIE_QS[qi], ...row };
    console.log(
      `still ${LABEL[tier]} q${CUBIE_QS[qi]} ${ALL_CUBES.map((n) => `${n}:${row[n].mean}`).join(" ")}`,
    );
  }
  // 네모 하나는 한 줄로(biome 꼴과 같게)
  const kindsJson = Object.entries(rects).map(
    ([k, tiers]) =>
      `  ${JSON.stringify(k)}: {\n${Object.entries(tiers)
        .map(([t, r]) => `    ${JSON.stringify(t)}: [${r.join(", ")}]`)
        .join(",\n")}\n  }`,
  );
  writeFileSync(
    join(cubieOut, "patches.json"),
    `{\n${kindsJson.join(",\n")}\n}\n`,
  );
  writeFileSync(cubieCheckFile, `${JSON.stringify(check, null, 2)}\n`);
  const total = execFileSync("du", ["-sk", cubieOut]).toString().split("\t")[0];
  console.log(`Cubie 엠블럼 합계 ${(Number(total) / 1024).toFixed(1)}MB`);
  if (bad.length) {
    console.error(`얹은 결과가 원래 장과 다르다:\n${bad.join("\n")}`);
    return false;
  }
  return true;
}

/**
 * 큰 칸 배율 지도: HDR 길을 키우기 1배(SDR 화면 값)로 찍은 장과 1/HDR_HEADROOM로 줄여 찍은 장에서 화소마다 배율을
 * 되돌린다(가장 큰 채널끼리 선형 값의 비 × HDR_HEADROOM, 1~HDR_HEADROOM). 회색 PNG data URL들
 */
async function gainUrls(page, flat, third, room) {
  return page.evaluate(
    async ([fs, ts, r, floor]) => {
      const lin = (v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      const read = async (u) => {
        const bmp = await createImageBitmap(await (await fetch(u)).blob());
        const c = new OffscreenCanvas(bmp.width, bmp.height);
        const x = c.getContext("2d");
        x.drawImage(bmp, 0, 0);
        return x.getImageData(0, 0, bmp.width, bmp.height);
      };
      const out = [];
      for (let k = 0; k < fs.length; k++) {
        const a = await read(fs[k]);
        const b = await read(ts[k]);
        const d = a.data;
        const e = b.data;
        const g = new ImageData(a.width, a.height);
        for (let i = 0; i < d.length; i += 4) {
          let ch = i;
          if (d[i + 1] > d[ch]) ch = i + 1;
          if (d[i + 2] > d[ch]) ch = i + 2;
          const s = lin(d[ch]);
          const boost =
            s < floor ? 1 : Math.min(r, Math.max(1, (lin(e[ch]) * r) / s));
          // 8비트 반올림 잡음(배율 1 근처)은 0으로
          let v = Math.round(((boost - 1) / (r - 1)) * 255);
          if (v < 3) v = 0;
          g.data[i] = v;
          g.data[i + 1] = v;
          g.data[i + 2] = v;
          g.data[i + 3] = 255;
        }
        const c = new OffscreenCanvas(a.width, a.height);
        c.getContext("2d").putImageData(g, 0, 0);
        const blob = await c.convertToBlob({ type: "image/png" });
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = "";
        for (const x of buf) s += String.fromCharCode(x);
        out.push(`data:image/png;base64,${btoa(s)}`);
      }
      return out;
    },
    [flat, third, room, BOOST_FLOOR],
  );
}

/** 정지 그림 한 장(투명 PNG data URL). 작은 단계는 티어 색을 살린다 */
async function stillPng(page, job) {
  return page.evaluate(
    async ([j, tint]) => {
      const [[url]] = await window.__emblemCapture.stills([
        {
          tier: j.tier,
          px: j.px,
          yaws: [j.yaw ?? 0],
          ...(j.fill ? { fill: j.fill } : {}),
          ...(j.halo !== undefined ? { halo: j.halo } : {}),
          ...(j.exposure ? { exposure: j.exposure } : {}),
          ...(j.outline ? { outline: j.outline } : {}),
          ...(j.boost ? { boost: true } : {}),
        },
      ]);
      if (!j.small || !tint || j.boost) return url;
      // 몸 색을 티어 색 쪽으로 물들인다: 「color」 섞기(밝기는 그대로, 색상·채도만 티어 색)를 몸 모양 안에서만
      const bmp = await createImageBitmap(await (await fetch(url)).blob());
      const w = bmp.width;
      const out = new OffscreenCanvas(w, w);
      const o = out.getContext("2d");
      o.drawImage(bmp, 0, 0);
      const tinted = new OffscreenCanvas(w, w);
      const t = tinted.getContext("2d");
      t.drawImage(bmp, 0, 0);
      t.globalCompositeOperation = "color";
      t.globalAlpha = tint.amount;
      t.fillStyle = tint.color;
      t.fillRect(0, 0, w, w);
      t.globalAlpha = 1;
      t.globalCompositeOperation = "destination-in";
      t.drawImage(bmp, 0, 0);
      o.globalCompositeOperation = "copy";
      o.drawImage(tinted, 0, 0);
      const blob = await out.convertToBlob({ type: "image/png" });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (const x of buf) s += String.fromCharCode(x);
      return `data:image/png;base64,${btoa(s)}`;
    },
    [job, job.small ? (SMALL_TINT[job.tier] ?? null) : null],
  );
}

async function stills(page, jobs) {
  for (const job of jobs) {
    const png = fromDataUrl(await stillPng(page, job));
    save(job.file, job.webp ? await toWebp(page, png) : png);
  }
}

/** README 사다리 그림: 열 티어를 왼쪽 아래에서 오른쪽 위로, 이름 아래에. 투명 바탕 */
async function readme(page) {
  const urls = [];
  for (const tier of ALL_TIERS)
    urls.push(await stillPng(page, { tier, px: 256 }));
  const b64 = await page.evaluate(
    async ([list, labels]) => {
      const imgs = await Promise.all(
        list.map(async (u) => createImageBitmap(await (await fetch(u)).blob())),
      );
      // 2배 화소: 칸 한 변 132 → 264, 위 티어일수록 조금 크고 높이 놓는다
      const S = 2;
      const W = 1120 * S;
      const H = 300 * S;
      const c = new OffscreenCanvas(W, H);
      const ctx = c.getContext("2d");
      const n = imgs.length;
      // 양옆 여백: 위 티어일수록 커져 마지막 칸 날개가 그림 밖으로 나가지 않게
      const side = 36 * S;
      const gap = (W - side * 2) / n;
      imgs.forEach((im, i) => {
        const size = (84 + i * 5) * S;
        const cx = side + gap * (i + 0.5);
        const bottom = H - 34 * S - i * 12 * S;
        ctx.drawImage(im, cx - size / 2, bottom - size, size, size);
        ctx.font = `600 ${15 * S}px -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#8b949e";
        ctx.fillText(labels[i], cx, bottom + 20 * S);
      });
      const blob = await c.convertToBlob({ type: "image/webp", quality: 0.9 });
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = "";
      for (const x of buf) s += String.fromCharCode(x);
      return btoa(s);
    },
    [urls, ALL_TIERS.map((t) => LABEL[t])],
  );
  save(readmeFile, Buffer.from(b64, "base64"));
}

if (ONLY === "cubie-pack") {
  // 남겨 둔 원본으로 짐만 다시 꾸린다(브라우저를 띄우지 않는다)
  if (!cubieReuse) {
    console.error("ONLY=cubie-pack은 CUBIE_SRC=<남겨 둔 원본 폴더>와 함께");
    process.exit(1);
  }
  process.exit((await cubiePack()) ? 0 : 1);
}

let browser;
let failed = false;
try {
  await waitServer();
  browser = await chromium.launch({
    channel: BROWSER.channel,
    ...BROWSER.launchOptions,
  });
  const { context, page } = await capturePage(browser);
  if (want("ladder") && !TIER) {
    const bad = [];
    for (const n of CUBES) {
      await pickCube(page, n);
      if (!(await ladder(page))) bad.push(`${n}×${n}`);
    }
    if (bad.length) {
      failed = true;
      throw new Error(
        `밝기 사다리 규칙을 어겨 그림을 찍지 않았다(${bad.join(", ")})`,
      );
    }
  }
  for (const n of CUBES) {
    await pickCube(page, n);
    await renderCube(page, n);
  }
  await context.close();
  if (cubieWanted && !(await cubiePack())) {
    failed = true;
    throw new Error(
      "Cubie 그림 짐을 꾸리지 못했다(얹은 결과가 원래 장과 다르다)",
    );
  }
} catch (e) {
  console.error(e.message);
  failed = true;
} finally {
  await browser?.close();
  server?.kill();
  // `CUBIE_KEEP_SRC=1`이면 무손실 원본을 남긴다(견줌 그림을 만들 때)
  if (process.env.CUBIE_KEEP_SRC === "1" || cubieReuse)
    console.log(`원본 남김: ${cubieSrc}`);
  else rmSync(cubieSrc, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/** 한 크기의 그림 전부(사다리 다음) */
async function renderCube(page, n) {
  if (want("posters")) await posters(page);
  if (want("hdr") && !(await hdrPosters(page))) {
    failed = true;
    throw new Error(
      "HDR 길 생김새가 SDR 길과 달라 HDR 대기 그림을 찍지 않았다",
    );
  }
  if (want("sprites")) await sprites(page);
  if (cubieWanted) await cubieSources(page, n);
  const jobs = [];
  if (want("stills")) {
    mkdirSync(stillDir, { recursive: true });
    for (const tier of TIERS)
      for (const s of STILLS)
        jobs.push({
          ...s,
          tier,
          webp: true,
          file: join(stillDir, `${tier}-${s.step}.webp`),
        });
  }
  if (jobs.length) await stills(page, jobs);
  // README 그림은 3×3 하나(사이트 첫 화면·README가 3×3을 보인다)
  if (want("readme") && !TIER && n === 3) await readme(page);
}
