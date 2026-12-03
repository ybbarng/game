// 1LLL 고른 공식 묶음(`ll1-picks/<묶음>.json`)을 불러오는 길만 떼어 둔 작은 모듈(docs/47 16-73). 열람 표 장치(`ll-sheets.ts`)가
// 처음부터 부르는데, 덩어리 나누기·근거 이름(`ll1-picks.ts`가 부르는 zbll-chunks·zbll-known)까지 처음 불러오기에 들지 않게 나눴다.
import type { Ll1BundleKey } from "./ll1-cases";
import { LL1_DATA_SYNC } from "./ll1-data-sync";
import type { Ll1Pick } from "./ll1-picks";

interface BundleFile {
  cases: Record<string, Ll1Pick>;
}

const LOADERS: Record<Ll1BundleKey, () => Promise<{ default: unknown }>> = {
  "oll-dot": () => import("./ll1-picks/dot.json"),
  "oll-tscw": () => import("./ll1-picks/tscw.json"),
  "oll-ccp": () => import("./ll1-picks/ccp.json"),
  "oll-ifish": () => import("./ll1-picks/ifish.json"),
  "oll-knight": () => import("./ll1-picks/knight.json"),
  "oll-l": () => import("./ll1-picks/l.json"),
  "oll-bolt": () => import("./ll1-picks/bolt.json"),
};

const loaded = new Map<Ll1BundleKey, Record<string, Ll1Pick>>();

/** 묶음 하나의 고른 공식(경우 id → 공식) */
export async function loadLl1Picks(
  bundle: Ll1BundleKey,
): Promise<Record<string, Ll1Pick>> {
  const hit = ll1PicksNow(bundle);
  if (hit) return hit;
  const m = await LOADERS[bundle]();
  const cases = (m.default as BundleFile).cases;
  loaded.set(bundle, cases);
  return cases;
}

/** 이미 불러온 묶음의 고른 공식(단위 시험은 늘 있다, `ll1-data-sync.ts`) */
export function ll1PicksNow(
  bundle: Ll1BundleKey,
): Record<string, Ll1Pick> | undefined {
  return loaded.get(bundle) ?? LL1_DATA_SYNC?.picks[bundle];
}

/** 불러온 묶음에서 경우 하나의 고른 공식 */
export function ll1Pick(bundle: Ll1BundleKey, id: string): Ll1Pick {
  const p = ll1PicksNow(bundle)?.[id];
  if (!p) throw new Error(`고른 공식 없음(불러오기 전이거나 모르는 id): ${id}`);
  return p;
}
