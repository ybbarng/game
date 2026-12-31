import { defineProject } from "vitest/config";

/*
 * 웹 bench: 단위 시험으로 돌리기엔 무거운 확인(`src/**\/*.strength.ts`).
 * `pnpm --filter @game/web exec vitest run --config vitest.config.strength.ts --silent=false <파일>`로 하나씩 돈다.
 * 메모리를 많이 쓰는 바둑 `four-reverse`는 앞에 `NODE_OPTIONS=--max-old-space-size=5500`을 붙인다.
 * 파일 이름이 `.strength.ts`로 끝나 화면 시험 고르기(scripts/affected-e2e.mjs)가 화면에 닿지 않는 파일로 본다.
 * 같은 까닭으로 apps/web package.json에 스크립트를 두지 않는다(그 파일이 바뀌면 화면 시험이 전부 돈다)
 */
export default defineProject({
  resolve: {
    alias: [
      { find: "@", replacement: new URL("./src", import.meta.url).pathname },
    ],
  },
  test: {
    name: "web-strength",
    environment: "node",
    // 결과·시간을 console로 찍는다. vitest 5는 통과한 시험의 출력을 기본으로 가려서 `--silent=false`로 켠다
    include: ["src/**/*.strength.ts"],
    testTimeout: 3_600_000,
  },
});
