/*
 * 켜고 끄는 설정은 모든 화면에서 공용 `components/ToggleSwitch`로 둔다(docs/standing-rules.md 3절).
 * 웹 소스에 체크 상자(`type="checkbox"`)가 다시 들어오면 실패한다.
 * 체크 상자가 켜고 끄기가 아니라 여러 개 고르기인 곳만 근거와 함께 아래 예외 목록에 둔다.
 */
import { describe, expect, it } from "vitest";

const FILES: Record<string, string> = import.meta.glob(
  ["./**/*.tsx", "!./**/*.test.tsx"],
  { query: "?raw", import: "default", eager: true },
);

/** 여러 개 고르기라 체크 상자로 남기는 곳: 파일 → 근거 */
const MULTI_PICK: Record<string, string> = {
  "./cube/components/TrainApp.tsx":
    "공식 연습 「고른 것만」에서 상황 목록의 여러 칸을 함께 고른다(칸마다 이름은 상황 이름). 켜고 끄는 설정 하나가 아니라 목록에서 여럿 고르기다.",
};

/** 체크 상자를 쓴 자리(파일:줄) */
export function checkboxPlaces(files: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [file, src] of Object.entries(files)) {
    const re = /\btype=(?:"checkbox"|'checkbox'|\{\s*["'`]checkbox["'`]\s*\})/g;
    for (let m = re.exec(src); m; m = re.exec(src)) {
      out.push(`${file}:${src.slice(0, m.index).split("\n").length}`);
    }
  }
  return out;
}

const fileOf = (place: string) => place.slice(0, place.lastIndexOf(":"));

describe("켜고 끄는 설정은 체크 상자 대신 공용 ToggleSwitch로", () => {
  it("웹 화면 전체에 예외 목록 밖의 체크 상자가 없다", () => {
    expect(Object.keys(FILES).length).toBeGreaterThan(300);
    const found = checkboxPlaces(FILES).filter(
      (p) => !(fileOf(p) in MULTI_PICK),
    );
    expect(found).toEqual([]);
  });

  it("예외 목록의 파일마다 근거가 있고, 그 파일에 아직 체크 상자가 있다(지운 뒤 남은 예외가 없다)", () => {
    const files = new Set(checkboxPlaces(FILES).map(fileOf));
    for (const [file, why] of Object.entries(MULTI_PICK)) {
      expect(why.length, file).toBeGreaterThan(20);
      expect(files.has(file), file).toBe(true);
    }
  });

  it("점검이 세 가지 표기를 모두 잡고 다른 입력 칸은 잡지 않는다", () => {
    const src = [
      '<input type="checkbox" checked={a} />',
      "<input type='checkbox' checked={b} />",
      '<input type={"checkbox"} checked={c} />',
      '<input type="radio" checked={d} />',
      '<input type="range" value={e} />',
      "<ToggleSwitch on={f} onChange={setF}>이름</ToggleSwitch>",
    ].join("\n");
    expect(checkboxPlaces({ "a.tsx": src })).toEqual([
      "a.tsx:1",
      "a.tsx:2",
      "a.tsx:3",
    ]);
  });
});
