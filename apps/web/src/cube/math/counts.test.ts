import { cubeTopology, piecesOfKind } from "@game/cube-engine";
import { describe, expect, it } from "vitest";

import {
  COUNT_PLANS,
  factorial,
  groupDigits,
  koreanApprox,
  reassemblyCount,
  runningTotals,
  UNIVERSE_YEARS,
  yearsToSee,
} from "./counts";

const KNOWN: Record<2 | 3 | 4 | 5, string> = {
  2: "3674160",
  3: "43252003274489856000",
  4: "7401196841564901869874093974498574336000000000",
  5: "282870942277741856536180333107150328293127731985672134721536000000000000000",
};

const POWERS = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** 「24! ÷ (4!)⁶」 같은 셈의 값(맨 앞 ÷는 나눌 수만 읽는다) */
function calculate(text: string): bigint {
  const tokens = text.match(/[\d,]+|[!×÷()]|[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g) ?? [];
  let i = 0;
  const factor = (): bigint => {
    let v: bigint;
    if (tokens[i] === "(") {
      i++;
      v = product();
      i++;
    } else v = BigInt((tokens[i++] as string).replaceAll(",", ""));
    if (tokens[i] === "!") {
      v = factorial(Number(v));
      i++;
    }
    const power = tokens[i];
    if (power && POWERS.includes(power[0] as string)) {
      v **= BigInt([...power].map((c) => POWERS.indexOf(c)).join(""));
      i++;
    }
    return v;
  };
  const product = (): bigint => {
    if (tokens[i] === "÷") i++;
    let v = factor();
    while (tokens[i] === "×" || tokens[i] === "÷")
      v = tokens[i++] === "×" ? v * factor() : v / factor();
    return v;
  };
  return product();
}

/** 보기 글에 든 셈의 값(「=」·「:」로 이은 것마다). 줄이지 않는다는 말은 1 */
function valuesIn(choice: string): bigint[] {
  if (/그대로|여전히/.test(choice)) return [1n];
  const math = choice.match(/\((÷\d+)\)/)?.[1] ?? choice.split("→").at(-1);
  return (math as string)
    .split(/[=:]/)
    .filter((part) => /\d/.test(part) && !part.includes("…"))
    .map(calculate);
}

describe("경우의 수", () => {
  it.each([2, 3, 4, 5] as const)("%d×%d는 알려진 값과 같다", (n) => {
    expect(COUNT_PLANS[n].total.toString()).toBe(KNOWN[n]);
    expect(runningTotals(COUNT_PLANS[n].steps).at(-1)).toBe(
      COUNT_PLANS[n].total,
    );
  });

  it("줄인 식과 같다", () => {
    const f = factorial;
    expect(COUNT_PLANS[2].total).toBe(f(7) * 3n ** 6n);
    expect(COUNT_PLANS[3].total).toBe(
      (f(8) * 3n ** 7n * f(12) * 2n ** 11n) / 2n,
    );
    expect(COUNT_PLANS[4].total).toBe(
      (f(7) * 3n ** 6n * f(24) * f(24)) / f(4) ** 6n,
    );
    expect(COUNT_PLANS[4].total).toBe(
      (f(8) * 3n ** 7n * f(24) * f(24)) / f(4) ** 6n / 24n,
    );
    expect(COUNT_PLANS[5].total).toBe(
      f(8) * 3n ** 7n * f(12) * 2n ** 10n * f(24) * (f(24) / f(4) ** 6n) ** 2n,
    );
  });

  it("단계마다 나눗셈이 나누어떨어진다", () => {
    for (const plan of Object.values(COUNT_PLANS)) {
      let v = 1n;
      for (const s of plan.steps) {
        if (s.op === "div") expect(v % s.value).toBe(0n);
        v = s.op === "mul" ? v * s.value : v / s.value;
      }
    }
  });

  it("보기의 셈을 계산하면 정답만 그 단계의 값과 같다", () => {
    for (const plan of Object.values(COUNT_PLANS))
      for (const s of plan.steps) {
        expect(valuesIn(s.expr), s.question).toEqual([s.value]);
        const right = s.choices.filter((c) =>
          valuesIn(c).every((v) => v === s.value),
        );
        expect(right, s.question).toEqual([s.choices[s.answer]]);
      }
  });

  it("보기의 셈 읽기: 등호로 이은 셈, 괄호 속 나눗셈, 말로 쓴 1", () => {
    expect(valuesIn("8! = 8×7×…×1 = 40,320")).toEqual([40320n, 40320n]);
    expect(valuesIn("÷(4!)⁶ = ÷24⁶")).toEqual([24n ** 6n, 24n ** 6n]);
    expect(valuesIn("24가지: 윗면 6 × 앞면 4")).toEqual([24n, 24n]);
    expect(valuesIn("2가지만 된다(÷2)")).toEqual([2n]);
    expect(valuesIn("그대로")).toEqual([1n]);
  });

  it("조각 수가 엔진과 같다", () => {
    expect(piecesOfKind(3, "corner")).toHaveLength(8);
    expect(piecesOfKind(3, "edge")).toHaveLength(12);
    expect(piecesOfKind(4, "wing")).toHaveLength(24);
    expect(piecesOfKind(4, "innerCenter")).toHaveLength(24);
    expect(piecesOfKind(5, "wing")).toHaveLength(24);
    expect(piecesOfKind(5, "innerCenter")).toHaveLength(48);
    expect(cubeTopology(2).pieces).toHaveLength(8);
  });

  it("뽑아서 다시 끼우면 12배", () => {
    const steps = COUNT_PLANS[3].steps;
    const all = reassemblyCount(steps);
    const f = factorial;
    expect(all).toBe(f(8) * 3n ** 8n * f(12) * 2n ** 12n);
    expect(all / COUNT_PLANS[3].total).toBe(12n);
    expect(all % COUNT_PLANS[3].total).toBe(0n);
  });

  it("그림 큐브는 3×3 × 4⁶ ÷ 2", () => {
    expect(((COUNT_PLANS[3].total * 4n ** 6n) / 2n).toString()).toBe(
      "88580102706155225088000",
    );
  });

  it("크기 비교", () => {
    const years = yearsToSee(COUNT_PLANS[3].total, 1n);
    expect(years).toBe(1_370_573_277_894n);
    expect(years / UNIVERSE_YEARS).toBe(99n);
    expect(koreanApprox(COUNT_PLANS[3].total)).toBe("약 4,325경");
    expect(koreanApprox(COUNT_PLANS[2].total)).toBe("약 367만");
    expect(koreanApprox(years)).toBe("약 1조 3,705억");
    expect(groupDigits(COUNT_PLANS[2].total)).toBe("3,674,160");
  });
});
