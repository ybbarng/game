// ts-hook.mjs가 거는 이름 풀이·JSON 불러오기: `@/…` → apps/web/src/…, 확장자 없는 상대 경로 → .ts·.tsx·/index.ts
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const isFile = (p) => existsSync(p) && statSync(p).isFile();

export async function resolve(spec, ctx, next) {
  let s = spec;
  if (s.startsWith("@/")) s = pathToFileURL(SRC + s.slice(2)).href;
  if ((s.startsWith(".") || s.startsWith("file:")) && ctx.parentURL) {
    const p = fileURLToPath(new URL(s, ctx.parentURL));
    for (const ext of ["", ".ts", ".tsx", "/index.ts"])
      if (isFile(p + ext)) return next(pathToFileURL(p + ext).href, ctx);
  }
  return next(s, ctx);
}

/** 사이트 TS가 번들러처럼 속성 없이 불러오는 JSON 자료(`import data from "./x.json"`)에 json 속성을 붙여 준다 */
export async function load(url, ctx, next) {
  if (url.startsWith("file:") && url.endsWith(".json"))
    return next(url, {
      ...ctx,
      importAttributes: { ...ctx.importAttributes, type: "json" },
    });
  return next(url, ctx);
}
