import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

/**
 * 워크플로의 작업마다 시간 상한이 있다(docs/38 25절).
 *
 * 상한이 없으면 GitHub 기본값이 여섯 시간이라, 멈춘 작업 하나가 머지나 배포를 그만큼 막는다.
 */

const DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.github/workflows",
);

/** 작업 이름 → 시간 상한(분). 없으면 null */
function jobLimits(yaml) {
  const jobs = yaml.slice(yaml.search(/^jobs:/m)).split(/^ {2}(?=[\w-]+:)/m);
  return Object.fromEntries(
    jobs.slice(1).map((job) => {
      const limit = job.match(/^ {4}timeout-minutes: (\d+)/m);
      return [job.slice(0, job.indexOf(":")), limit ? Number(limit[1]) : null];
    }),
  );
}

it("상한이 없는 작업을 찾아낸다. 단계에 둔 상한은 작업의 상한이 아니다", () => {
  const yaml = [
    "on: push",
    "jobs:",
    "  quick:",
    "    runs-on: ubuntu-latest",
    "    timeout-minutes: 5",
    "  stuck-one:",
    "    runs-on: ubuntu-latest",
    "    steps:",
    "      - run: pnpm test",
    "        timeout-minutes: 3",
  ].join("\n");
  expect(jobLimits(yaml)).toEqual({ quick: 5, "stuck-one": null });
});

it.each(readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)))(
  "%s: 작업마다 시간 상한이 있다",
  (file) => {
    const limits = jobLimits(readFileSync(path.join(DIR, file), "utf8"));
    expect(Object.keys(limits)).not.toEqual([]);
    expect(Object.keys(limits).filter((job) => limits[job] === null)).toEqual(
      [],
    );
  },
);
