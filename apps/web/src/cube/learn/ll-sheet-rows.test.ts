// 열람 표 줄 글(docs/47 16-82): 쥐는 법·코너 꼴 글·기준 스티커 이름처럼 묶음의 모든 줄에 같은 글은 묶음(1LLL은 코너 꼴 칸)
// 머리에 한 번만 두고, 줄에는 다른 점만 남긴다. 머리와 줄을 합치면 경우 자료의 글을 하나도 잃지 않는다.
import { describe, expect, it } from "vitest";

import { LL_GROUPS } from "./ll-groups";
import { llCase, llSheetBlock, llSheetText } from "./ll-sheets";

const sentences = (t: string) =>
  t
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter((s) => s !== "");

/** 묶음 표 하나의 줄 묶음(1LLL은 코너 꼴 칸마다)과 그 위 머리 글 */
function blocksOf(key: string) {
  const g = LL_GROUPS.find((x) => x.key === key);
  if (!g) throw new Error(key);
  const b = llSheetBlock(g);
  return b.forms
    ? b.forms.map((f) => ({ heads: [b.head, f.head], rows: f.rows }))
    : [{ heads: [b.head], rows: b.rows }];
}

describe("열람 표 줄 글", () => {
  it("묶음(1LLL은 코너 꼴 칸) 안 모든 줄에 같은 문장이 줄마다 되풀이되지 않는다", () => {
    const repeated = LL_GROUPS.flatMap((g) =>
      blocksOf(g.key).flatMap(({ rows }) => {
        if (rows.length < 2) return [];
        const per = rows.map((r) => sentences(`${r.look} ${r.grip}`));
        return [...new Set(per[0])]
          .filter((s) => per.every((ss) => ss.includes(s)))
          .map((s) => `${g.key}: ${s}`);
      }),
    );
    expect(repeated).toEqual([]);
  });

  it("머리와 줄을 합치면 그 경우의 알아보는 법·쥐는 법 문장이 모두 남는다(한 줄만 봐도 머리와 함께 뜻을 안다)", () => {
    const lost = LL_GROUPS.flatMap((g) =>
      blocksOf(g.key).flatMap(({ heads, rows }) =>
        rows.flatMap((r) => {
          const c = llCase(r.id);
          const shown = new Set(
            sentences([...heads, r.look, r.grip].join(" ")),
          );
          const want = [
            ...sentences(c.rowLook ?? c.look),
            ...sentences(c.grip),
            ...(c.head ? [c.head] : []),
          ];
          // 1LLL 꼴 이름 문장은 칸 제목(「꼴 이름 · 12가지」)이 대신한다
          return want
            .filter((s) => !s.startsWith("코너 꼴은 「") && !shown.has(s))
            .map((s) => `${r.id}: ${s}`);
        }),
      ),
    );
    expect(lost).toEqual([]);
  });

  it("1LLL OLL 33: 쥐는 법은 묶음 머리, 코너 꼴 글은 꼴 칸 머리에 한 번, 줄에는 엣지 블럭 자리와 공식 앞 윗면 돌리기만", () => {
    const g = LL_GROUPS.find((x) => x.key === "1lll-o33");
    const b = llSheetBlock(g as (typeof LL_GROUPS)[number]);
    expect(b.head).toBe("위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.");
    // 기준 스티커 문장은 꼴 칸 머리(표를 내려도 위에 붙어 있는 칸)에: 줄의 「기준」을 한 줄만 봐도 읽게
    const front = b.forms?.find((f) => f.name === "앞 코너 블럭 둘이 바뀜");
    expect(front?.head).toBe(
      "엣지 블럭 색을 견주는 기준 스티커는 앞면 오른쪽 끝이에요. 윗면 뒤-왼쪽 스티커가 기준과 같은 색이고, 오른쪽 면 뒤쪽 끝이 맞은편 색이에요.",
    );
    const skip = front?.rows.find((r) => r.id === "ll1-o33-skip");
    expect(skip?.look).toMatch(
      /^기준과 같은 색인 엣지 블럭은 [앞오른쪽뒤왼]+, 맞은편 색인 엣지 블럭은 [앞오른쪽뒤왼]+에 있어요\.$/,
    );
    expect(skip?.grip).toMatch(
      /^알아본 (뒤 U.? ?로 윗면을 돌리고 공식을|그대로 공식을) 쳐요\.$/,
    );
  });

  it("ZBLL 묶음 표: 기준 스티커 이름은 머리에 한 번, 줄은 「기준과 같은 색인 엣지 블럭이 …」", () => {
    const [block] = blocksOf("zbll-t2");
    expect(block?.heads).toEqual([
      "엣지 블럭 색을 견주는 기준 스티커는 앞면 오른쪽 끝이에요.",
    ]);
    for (const r of block?.rows ?? [])
      expect(r.look, r.id).toMatch(/^기준과 같은 색인 엣지 블럭이 /);
  });

  it("COLL·G퍼뮤 넷 표: 모든 줄에 같던 쥐는 법이 머리로 올라간다", () => {
    expect(blocksOf("coll-t")[0]?.heads).toEqual([
      "위를 보는 노란 코너 블럭 둘을 오른쪽에 두고 쥐어요.",
    ]);
    expect(blocksOf("pll-g")[0]?.heads).toEqual([
      "헤드라이트를 왼쪽에 두고 쥐어요.",
    ]);
  });

  it("줄마다 다른 글만 있는 표(전체 OLL 점 묶음)는 머리가 없고 줄 글이 경우 자료 그대로다", () => {
    const [block] = blocksOf("oll-dot");
    expect(block?.heads).toEqual([""]);
    for (const r of block?.rows ?? []) {
      expect(r.look).toBe(llCase(r.id).look);
      expect(r.grip).toBe(llCase(r.id).grip);
    }
  });

  it("용어 순서 시험이 읽는 표 글은 화면 차례대로 머리를 줄보다 먼저 둔다", () => {
    const text = llSheetText("ll-zbll-t2");
    expect(text.indexOf("기준 스티커는 앞면 오른쪽 끝이에요.")).toBeLessThan(
      text.indexOf("기준과 같은 색인 엣지 블럭이"),
    );
  });
});
