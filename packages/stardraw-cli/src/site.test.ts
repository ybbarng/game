import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { USAGE } from "./args";
import { main } from "./main";
import {
  type BuildHashes,
  checkSiteFiles,
  diffTrees,
  hashTree,
  parseBuildHashes,
  sha256Hex,
  siteScope,
  treeDigest,
} from "./site";

/** out/ 을 닮은 작은 폴더 */
function fakeOut(): string {
  const dir = mkdtempSync(join(tmpdir(), "stardraw-out-"));
  mkdirSync(join(dir, "stardraw"), { recursive: true });
  mkdirSync(join(dir, "_next/static/chunks"), { recursive: true });
  writeFileSync(join(dir, "stardraw.html"), "<html>별</html>");
  writeFileSync(join(dir, "stardraw/verify.html"), "<html>검증</html>");
  writeFileSync(join(dir, "_next/static/chunks/a.js"), "console.log(1)");
  writeFileSync(join(dir, "sw.js"), "self");
  writeFileSync(join(dir, "omok.html"), "<html>오목</html>");
  return dir;
}

const SCRIPT = fileURLToPath(
  new URL("../../../apps/web/scripts/build-hashes.mjs", import.meta.url),
);

describe("해시 목록 계산", () => {
  it("파일마다 SHA-256, 경로는 / 로 잇고 바이트 순서", () => {
    const files = hashTree(fakeOut());
    expect(Object.keys(files)).toEqual([
      "_next/static/chunks/a.js",
      "omok.html",
      "stardraw.html",
      "stardraw/verify.html",
      "sw.js",
    ]);
    expect(files["sw.js"]).toBe(sha256Hex("self"));
  });

  it("digest는 sha256sum 형식 글의 SHA-256이다(다른 도구로 다시 계산할 수 있다)", () => {
    const files = { "b.js": "11".repeat(32), "a.html": "22".repeat(32) };
    expect(treeDigest(files)).toBe(
      sha256Hex(`${"22".repeat(32)}  a.html\n${"11".repeat(32)}  b.js\n`),
    );
  });

  it("사이트 빌드 스크립트(apps/web/scripts/build-hashes.mjs)가 만든 목록과 검사기 계산이 같다", async () => {
    const dir = fakeOut();
    execFileSync(process.execPath, [SCRIPT, dir], {
      env: {
        ...process.env,
        SOURCE_COMMIT: "abc123",
        NEXT_PUBLIC_SITE_URL: "https://game.byb.kr",
      },
      stdio: "ignore",
    });
    const file = join(dir, "build-hashes.json");
    const hashes = parseBuildHashes(readFileSync(file, "utf8"));
    expect(hashes.commit).toBe("abc123");
    expect(hashes.env.NEXT_PUBLIC_SITE_URL).toBe("https://game.byb.kr");
    expect(hashes.files).toEqual(hashTree(dir));
    expect(hashes.digest).toBe(treeDigest(hashTree(dir)));

    // 같은 폴더를 내 빌드로 비교하면 통과, 한 파일을 고치면 실패
    const quiet = { print: () => {}, error: () => {}, progress: null };
    const argv = ["site", "--hashes", file, "--build", dir, "--no-download"];
    expect(await main(argv, quiet)).toBe(0);
    // 범위 밖 파일(다른 게임)은 기본 비교에서 빠지고 --all에서 드러난다
    writeFileSync(join(dir, "omok.html"), "<html>바뀜</html>");
    expect(await main(argv, quiet)).toBe(0);
    expect(await main([...argv, "--all"], quiet)).toBe(1);
    writeFileSync(join(dir, "stardraw.html"), "<html>바뀜</html>");
    expect(await main(argv, quiet)).toBe(1);
  });

  it("결과 글과 도움말은 기본 범위에 무량 붕어빵 웹판까지 든다고 말한다", async () => {
    const dir = fakeOut();
    mkdirSync(join(dir, "bungeo/assets"), { recursive: true });
    writeFileSync(join(dir, "bungeo/index.html"), "<html>붕어빵</html>");
    writeFileSync(join(dir, "bungeo/assets/index-a1.js"), "tap()");
    execFileSync(process.execPath, [SCRIPT, dir], { stdio: "ignore" });
    const lines: string[] = [];
    const io = {
      print: (s: string) => lines.push(s),
      error: () => {},
      progress: null,
    };
    const file = join(dir, "build-hashes.json");
    await main(["site", "--hashes", file, "--build", dir, "--no-download"], io);
    expect(lines.join("\n")).toContain(
      "같은 파일 6개(하늘의 별 따기 페이지·화면 코드·서비스 워커·무량 붕어빵 웹판)",
    );
    expect(USAGE).toContain(
      "기본 범위(하늘의 별 따기 페이지·화면 코드·서비스 워커·무량 붕어빵 웹판)뿐 아니라",
    );
  });
});

describe("비교", () => {
  it("다름·없음·더 있음을 나눈다", () => {
    expect(
      diffTrees({ a: "1", b: "2", c: "3" }, { a: "1", b: "9", d: "4" }),
    ).toEqual({ same: 1, changed: ["b"], missing: ["c"], extra: ["d"] });
  });

  it("사이트에서 받을 범위: 별 따기 페이지·화면 코드·서비스 워커", () => {
    expect(siteScope("stardraw.html")).toBe(true);
    expect(siteScope("stardraw/verify.txt")).toBe(true);
    expect(siteScope("_next/static/chunks/a.js")).toBe(true);
    expect(siteScope("sw.js")).toBe(true);
    expect(siteScope("omok.html")).toBe(false);
    expect(siteScope("stardrawish.html")).toBe(false);
    expect(siteScope("omok.html", true)).toBe(true);
  });

  it("무량 붕어빵 웹판의 HTML·JS도 기본 범위다(같은 출처라 별 따기 자격에 닿는다), 그림은 아니다", () => {
    expect(siteScope("bungeo/index.html")).toBe(true);
    expect(siteScope("bungeo/assets/index-O1fdggw6.js")).toBe(true);
    expect(siteScope("bungeo/assets/glint-DaAoa-qR.png")).toBe(false);
    expect(siteScope("bungeoish/index.html")).toBe(false);
  });

  it("사이트에서 받은 파일이 목록과 다르거나 받지 못하면 드러난다", async () => {
    const dir = fakeOut();
    const files = hashTree(dir);
    const hashes: BuildHashes = {
      v: 1,
      commit: "abc",
      dirty: false,
      env: {},
      node: "v24",
      files,
      digest: treeDigest(files),
    };
    const served: Record<string, string> = {
      "https://game.byb.kr/stardraw.html": "<html>별</html>",
      "https://game.byb.kr/stardraw/verify.html": "<html>몰래 바꿈</html>",
      "https://game.byb.kr/sw.js": "self",
    };
    const fetch = (async (input: string | URL | Request) => {
      const body = served[String(input)];
      return body === undefined
        ? new Response("없음", { status: 404 })
        : new Response(body);
    }) as typeof globalThis.fetch;
    const result = await checkSiteFiles("https://game.byb.kr", hashes, {
      fetch,
    });
    expect(result).toEqual({
      checked: 3,
      changed: ["stardraw/verify.html"],
      missing: ["_next/static/chunks/a.js"],
      failed: [],
    });
  });

  it("받지 못한 파일만 있으면 끝 상태 2, 다르거나 없는 파일이 하나라도 있으면 1이다", async () => {
    const dir = fakeOut();
    execFileSync(process.execPath, [SCRIPT, dir], { stdio: "ignore" });
    const argv = ["site", "--hashes", join(dir, "build-hashes.json")];
    /** `change`의 null은 사이트가 없다고 답하는 파일 */
    const site = async (change: Record<string, string | null>) => {
      const lines: string[] = [];
      const code = await main(argv, {
        fetch: (async (input) => {
          const path = new URL(String(input)).pathname.slice(1);
          // 화면 코드 하나는 늘 받지 못한다
          if (path === "_next/static/chunks/a.js")
            throw new TypeError("fetch failed");
          if (change[path] === null) return new Response("", { status: 404 });
          return new Response(change[path] ?? readFileSync(join(dir, path)));
        }) as typeof globalThis.fetch,
        print: (s) => lines.push(s),
        error: () => {},
        progress: null,
      });
      return { code, out: lines.join("\n") };
    };
    const unread = await site({});
    expect(unread.out).toContain("못 함   사이트(");
    expect(unread.out).toContain("받지 못한 파일이 있어 모두 비교하지 못했");
    expect(unread.code).toBe(2);
    const differs = await site({ "sw.js": "몰래 바꿈" });
    expect(differs.out).toContain("결과: 어긋나는 파일이 있습니다");
    expect(differs.code).toBe(1);
    const missing = await site({ "sw.js": null });
    expect(missing.out).toContain("사이트에 없음: sw.js");
    expect(missing.code).toBe(1);
  });

  it("목록에 비교할 파일이 하나도 없으면, 사이트든 내 빌드든 통과가 아니다", async () => {
    const dir = mkdtempSync(join(tmpdir(), "stardraw-out-"));
    writeFileSync(join(dir, "omok.html"), "<html>오목</html>");
    execFileSync(process.execPath, [SCRIPT, dir], { stdio: "ignore" });
    const site = async (...argv: string[]) => {
      const lines: string[] = [];
      const code = await main(
        ["site", "--hashes", join(dir, "build-hashes.json"), ...argv],
        { print: (s) => lines.push(s), error: () => {}, progress: null },
      );
      return { code, out: lines.join("\n") };
    };
    const build = ["--build", dir, "--no-download"];
    for (const argv of [[], build]) {
      const { code, out } = await site(...argv);
      expect(out).toContain("비교할 파일이 하나도 없습니다");
      expect(code).toBe(1);
    }
    const json = await site(...build, "--json");
    expect(JSON.parse(json.out)).toMatchObject({ comparable: 0, ok: false });
    expect(json.code).toBe(1);
  });

  it("모양이 틀린 목록은 거절한다", () => {
    expect(() => parseBuildHashes('{"v":2}')).toThrow("판");
    expect(() =>
      parseBuildHashes(
        JSON.stringify({ v: 1, commit: "a", digest: "b", files: { x: "zz" } }),
      ),
    ).toThrow("x의 해시");
  });
});
