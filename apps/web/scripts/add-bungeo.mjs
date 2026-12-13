// 붕어빵 톡톡 웹판(https://github.com/ybbarng/bungeo-toktok, MIT)을 정해 둔 커밋으로 받아 빌드하고 out/bungeo/ 에 넣는다.
// 빌드한 JS를 이 저장소에 커밋하지 않으려고, 이미지를 만들 때(Dockerfile)와 재현 확인(image.yml reproduce)에서만 돈다.
// 넣은 뒤에는 build-hashes.mjs 를 다시 돌려 화면 코드 해시 목록에도 싣는다(같은 출처에서 도는 코드라 함께 확인할 수 있게, docs/36 11-8).
//
//   node apps/web/scripts/add-bungeo.mjs [out 폴더]   (기본 apps/web/out)
//
// 커밋을 올리는 법은 deploy/README.md 「붕어빵 톡톡 웹판」.
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const BUNGEO_REPO = "ybbarng/bungeo-toktok";
/** 넣을 커밋(40자). 브랜치 이름이 아니라 커밋으로 고정해, 같은 game 커밋이면 언제 빌드해도 같은 파일이 나온다 */
export const BUNGEO_COMMIT = "b49fbbf515c68e662a959d5fad249ed90941d7fd";
/** 사이트 안 자리. nginx.conf 의 /bungeo/ 규칙과 같다 */
export const BUNGEO_DIR = "bungeo";

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));

function run(cmd, args, options = {}) {
  execFileSync(cmd, args, { stdio: "inherit", ...options });
}

async function main() {
  if (!/^[0-9a-f]{40}$/.test(BUNGEO_COMMIT))
    throw new Error("BUNGEO_COMMIT 은 커밋 40자여야 한다");
  const out =
    process.argv[2] ?? fileURLToPath(new URL("../out", import.meta.url));
  if (!existsSync(join(out, "index.html")))
    throw new Error(`${out} 에 사이트 빌드가 없다. 먼저 @game/web 을 빌드한다`);

  const work = mkdtempSync(join(tmpdir(), "bungeo-"));
  try {
    const url = `https://codeload.github.com/${BUNGEO_REPO}/tar.gz/${BUNGEO_COMMIT}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} 받기 실패: ${res.status}`);
    const tarball = join(work, "src.tar.gz");
    writeFileSync(tarball, Buffer.from(await res.arrayBuffer()));
    const src = join(work, "src");
    mkdirSync(src);
    run("tar", ["-xzf", tarball, "-C", src, "--strip-components=1"]);
    const web = join(src, "web");

    // pnpm 은 이 저장소 맨 위에서 부른다: corepack 이 package.json 의 packageManager 판을 고른다.
    // 설치 스크립트는 돌리지 않는다. VITE_GAME_SERVER 는 비운다: 웹판은 광고 보상 서버를 읽지 않는다
    const env = { ...process.env, VITE_GAME_SERVER: "" };
    run(
      "pnpm",
      ["--dir", web, "install", "--frozen-lockfile", "--ignore-scripts"],
      { cwd: repoRoot, env },
    );
    run("pnpm", ["--dir", web, "build"], { cwd: repoRoot, env });

    const target = join(out, BUNGEO_DIR);
    rmSync(target, { recursive: true, force: true });
    cpSync(join(web, "dist"), target, { recursive: true });
    console.log(`붕어빵 톡톡 ${BUNGEO_COMMIT.slice(0, 7)} → ${target}`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
