// ts-hook.mjs가 거는 이름 풀이: `@/…` → apps/web/src/…, 확장자 없는 상대 경로 → .ts·.tsx·/index.ts
import { existsSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const SRC = fileURLToPath(new URL("../src/", import.meta.url));
const isFile = (p) => existsSync(p) && statSync(p).isFile();

/** 사이트 코드는 JSON을 표시 없이 불러온다(번들러 꼴). 노드에서도 그렇게 읽히게 JSON 표시를 붙인다 */
export async function load(url, ctx, next) {
  if (url.endsWith(".json"))
    return next(url, { ...ctx, importAttributes: { type: "json" } });
  return next(url, ctx);
}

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
