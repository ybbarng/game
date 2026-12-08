import { describe, expect, it } from "vitest";

// import로 읽어 docs/map.json이 바뀌면 `vitest --changed`가 이 시험을 고른다(docs/38 16절).
import map from "../docs/map.json" with { type: "json" };

/**
 * 프로젝트 지도(starship-map/1)의 갈림길 추천은 선택지 가운데 하나와 글자가 똑같아야 한다.
 * starship 지도 화면은 `option === sign.recommend`인 선택지에만 ★을 단다. 추천 글에 근거를 덧붙이면
 * 어느 선택지에도 ★이 붙지 않는다(2026-12-08 갈림길 57개 가운데 39개가 그랬다). 근거는
 * docs/map-recommend-notes.md나 관련 docs에 둔다.
 */
function offRecommends(projectMap) {
  return projectMap.regions.flatMap((region) =>
    (region.signs ?? [])
      .filter((sign) => sign.type === "fork" && sign.recommend !== undefined)
      .filter((sign) => !(sign.options ?? []).includes(sign.recommend))
      .map((sign) => `${region.id}/${sign.id}`),
  );
}

describe("지도 갈림길 추천", () => {
  it("추천이 있으면 선택지 가운데 하나와 글자가 똑같다", () => {
    expect(offRecommends(map)).toEqual([]);
  });

  it("근거를 덧붙인 추천과 선택지가 없는 추천은 어긋난 것으로 잡고, 추천이 없는 갈림길은 넘어간다", () => {
    const fork = (id, recommend, options) => ({
      id,
      type: "fork",
      title: id,
      owner: "me",
      status: "open",
      ...(options ? { options } : {}),
      ...(recommend === undefined ? {} : { recommend }),
    });
    const sample = {
      regions: [
        {
          id: "r",
          signs: [
            fork("same", "지운다", ["지운다", "남겨 둔다"]),
            fork("reason", "지운다(이미 404)", ["지운다", "남겨 둔다"]),
            fork("no-options", "지운다"),
            fork("no-recommend", undefined, ["지운다"]),
            { id: "talk", type: "talk", title: "t", with: "x", status: "done" },
          ],
        },
      ],
    };
    expect(offRecommends(sample)).toEqual(["r/reason", "r/no-options"]);
  });
});
