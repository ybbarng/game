// 붕어빵 톡톡 웹판 결과물을 사이트 빌드에 넣는 일(add-bungeo.mjs 가 부른다)과, 결과물 폴더의 약속(필수 파일·빌드 정보).
// 결과물은 그 저장소를 받을 권한이 있는 기기에서 vendor-bungeo.mjs 로 빌드해 apps/web/vendor/bungeo/ 에 커밋해 둔다(deploy/README.md 「붕어빵 톡톡 웹판」).
// 그 저장소가 비공개라(2026-12-16) 이미지 빌드·재현 확인·CI는 받지도 빌드하지도 않고 커밋된 결과물만 복사한다.
// 약속은 시험(scripts/add-bungeo.test.mjs)이 본다.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** 결과물 폴더. `site/` 가 사이트 `/bungeo/` 에 그대로 들어가고, `build.json` 에 빌드한 커밋·날짜가 있다 */
export const VENDOR_DIR = fileURLToPath(
  new URL("../vendor/bungeo", import.meta.url),
);
/** 사이트 안 자리. nginx.conf 의 /bungeo/ 규칙과 같다 */
export const BUNGEO_DIR = "bungeo";
/** 결과물에 늘 있어야 하는 파일(자산 이름은 해시가 붙어 아래 검사가 따로 본다) */
export const REQUIRED_FILES = ["index.html", "sw.js", "manifest.webmanifest"];

/** 커밋이 40자 소문자 hex 가 아니면 실패한다 */
export function checkCommit(commit) {
  if (typeof commit !== "string" || !/^[0-9a-f]{40}$/.test(commit))
    throw new Error("붕어빵 커밋은 40자 소문자 hex 여야 한다");
}

/** `build.json` 을 읽어 커밋을 확인하고 돌려준다 */
export function readBuildInfo(vendor = VENDOR_DIR) {
  const file = join(vendor, "build.json");
  if (!existsSync(file))
    throw new Error(`${file} 이 없다. vendor-bungeo.mjs 로 결과물을 만든다`);
  const info = JSON.parse(readFileSync(file, "utf8"));
  checkCommit(info.commit);
  return info;
}

/** 폴더 안 모든 파일의 상대 경로(빗금 구분) */
function listFiles(dir, prefix = "") {
  const files = [];
  for (const e of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory()) files.push(...listFiles(dir, rel));
    else files.push(rel);
  }
  return files;
}

/**
 * 웹판 결과물 폴더에서 어긋난 것을 글로 돌려준다(없으면 빈 목록).
 * 필수 파일, 첫 화면 코드 `assets/index-*.js`, index.html 이 부르는 `assets/` 파일, 코드가 `new URL` 로 부르는
 * `assets/` 파일(소리·그림), 서비스 워커가 미리 받는 목록(`PRECACHE`)의 파일이 모두 있는지 보고,
 * 소스 지도(`.map`·`sourceMappingURL`)가 없는지 본다: 소스 지도에는 붕어빵 소스가 통째로 들어갈 수 있다
 */
export function siteProblems(site) {
  if (!existsSync(site)) return [`${site} 이 없다`];
  const files = listFiles(site);
  const have = new Set(files);
  const problems = [];
  for (const f of REQUIRED_FILES)
    if (!have.has(f)) problems.push(`${f} 가 없다`);
  if (!files.some((f) => /^assets\/index-[^/]+\.js$/.test(f)))
    problems.push("assets/index-*.js 가 없다");
  if (have.has("index.html")) {
    const html = readFileSync(join(site, "index.html"), "utf8");
    for (const [, ref] of html.matchAll(
      /["'(](?:\.\/)?(assets\/[^"'()\s?#]+)/g,
    ))
      if (!have.has(ref)) problems.push(`index.html 이 부르는 ${ref} 가 없다`);
  }
  // 소리·그림은 index.html 이 아니라 코드가 `new URL("이름-해시.확장자", 스크립트 주소)` 로 불러, 빠져도 화면은 뜨고 소리만 조용히 안 난다
  for (const f of files.filter((f) => /^assets\/[^/]+\.js$/.test(f))) {
    const code = readFileSync(join(site, f), "utf8");
    for (const [, name] of code.matchAll(
      /new URL\(\s*[`"']([\w.-]+\.[a-z0-9]+)[`"']/g,
    ))
      if (!have.has(`assets/${name}`))
        problems.push(`${f} 가 부르는 assets/${name} 가 없다`);
  }
  // 서비스 워커는 설치할 때 이 목록을 한꺼번에 받아(cache.addAll), 하나라도 없으면 설치가 조용히 실패한다
  if (have.has("sw.js")) {
    const list = readFileSync(join(site, "sw.js"), "utf8").match(
      /PRECACHE\s*=\s*(\[[^\]]*\])/,
    );
    for (const url of list ? JSON.parse(list[1]) : []) {
      const file = url.replace(/^\.\//, "");
      if (!have.has(file)) problems.push(`sw.js 가 미리 받는 ${file} 가 없다`);
    }
  }
  for (const f of files) {
    if (f.endsWith(".map")) problems.push(`소스 지도 ${f} 가 있다`);
    else if (
      /\.(js|css|html)$/.test(f) &&
      readFileSync(join(site, f), "utf8").includes("sourceMappingURL")
    )
      problems.push(`${f} 가 소스 지도를 가리킨다`);
  }
  return problems;
}

/** 어긋난 것이 있으면 모두 적어 실패한다 */
export function checkSite(site) {
  const problems = siteProblems(site);
  if (problems.length > 0)
    throw new Error(`붕어빵 결과물이 어긋났다:\n- ${problems.join("\n- ")}`);
}

/** 커밋된 결과물(`<vendor>/site/`)을 `<out>/bungeo/` 로 복사한다 */
export function addBungeo({ out, vendor = VENDOR_DIR, log = console.log }) {
  if (!existsSync(join(out, "index.html")))
    throw new Error(`${out} 에 사이트 빌드가 없다. 먼저 @game/web 을 빌드한다`);
  const { commit } = readBuildInfo(vendor);
  const site = join(vendor, "site");
  checkSite(site);
  const target = join(out, BUNGEO_DIR);
  rmSync(target, { recursive: true, force: true });
  cpSync(site, target, { recursive: true });
  log(`붕어빵 톡톡 ${commit.slice(0, 7)} → ${target}`);
}
