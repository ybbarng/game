import { defineProject } from "vitest/config";

/*
 * 웹 bench: 단위 시험으로 돌리기엔 무거운 확인(`src/**\/*.strength.ts`). `pnpm --filter @game/web bench`로 돈다.
 * 지금은 수상전 응용의 넓혀 읽기 확인 하나다(baduk/race-apply.strength.ts)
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
    // 결과·시간을 console로 찍는다. vitest 5는 통과한 시험의 출력을 기본으로 가려서, 스크립트(`bench`)가 `--silent=false`로 켠다
    include: ["src/**/*.strength.ts"],
    testTimeout: 3_600_000,
  },
});
