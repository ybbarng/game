import { useSyncExternalStore } from "react";

import { DEFAULT_SIZE } from "../current-size";

/**
 * 큐브 「종류」(docs/55 3절 4번, docs/47 16-50): 일반 큐브와 그림 큐브(센터 방향까지 맞춰야 다 맞은 큐브).
 * 「지금 크기」(`current-size.ts`)와 함께 사이트가 기억하는 값 하나다. 그림은 3×3에서만 고를 수 있다.
 *
 * - 하는 화면(첫 화면 위·혼자 맞추기·해법 배우기)은 이 종류로 열고, 화면 안에서 바꾸면 이 값도 바꾼다(`setCurrentKind`).
 * - 기억한 종류가 그림이어도 지금 크기가 3×3이 아니면 그 화면은 일반으로 연다(`kindFor`). 기억한 값은 그대로 두어,
 *   4×4에 갔다가 3×3으로 돌아오면 다시 그림이다.
 *
 * 이 기기 localStorage(`cube.kind.v1`)에 둔다. Cubie 앱(미니 화면 `cube.mini.v1`)은 이 값을 읽지 않는다.
 */

export type CubeKind = "normal" | "picture";

export const KINDS: readonly CubeKind[] = ["normal", "picture"];

/** 종류 단추 이름 */
export const KIND_LABELS: Record<CubeKind, string> = {
  normal: "일반",
  picture: "그림",
};

export const CURRENT_KIND_KEY = "cube.kind.v1";
export const DEFAULT_KIND: CubeKind = "normal";

/** 그림 큐브를 고를 수 있는 크기 */
export const PICTURE_SIZES: readonly number[] = [3];

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const isCubeKind = (v: unknown): v is CubeKind =>
  v === "normal" || v === "picture";

/** 크기 n에서 고를 수 있는 종류 */
export function kindsFor(n: number): CubeKind[] {
  return PICTURE_SIZES.includes(n) ? [...KINDS] : ["normal"];
}

/** 크기 n의 화면이 열 종류: 기억한 종류가 그 크기에 있으면 그것, 없으면 일반. 기억한 값은 바꾸지 않는다 */
export function kindFor(n: number, kind: CubeKind): CubeKind {
  return kindsFor(n).includes(kind) ? kind : "normal";
}

/** 저장된 글 → 종류. 없거나 틀렸으면 null */
export function parseCurrentKind(
  text: string | null | undefined,
): CubeKind | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text) as { kind?: unknown } | null;
    return d && typeof d === "object" && isCubeKind(d.kind) ? d.kind : null;
  } catch {
    return null;
  }
}

export function loadCurrentKind(
  storage: StorageLike | null = defaultStorage(),
): CubeKind {
  try {
    return parseCurrentKind(storage?.getItem(CURRENT_KIND_KEY)) ?? DEFAULT_KIND;
  } catch {
    return DEFAULT_KIND;
  }
}

export function saveCurrentKind(
  kind: CubeKind,
  storage: StorageLike | null = defaultStorage(),
): boolean {
  if (!isCubeKind(kind)) return false;
  try {
    if (!storage) return false;
    storage.setItem(CURRENT_KIND_KEY, JSON.stringify({ v: 1, kind }));
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- 화면에서 함께 쓰는 저장소

let current: CubeKind | null = null;
const listeners = new Set<() => void>();

function snapshot(): CubeKind {
  current ??= loadCurrentKind();
  return current;
}

/** 종류를 바꿔 저장하고 큐브 화면들에 알린다(하는 화면만 부른다) */
export function setCurrentKind(kind: CubeKind): void {
  if (!isCubeKind(kind)) return;
  current = kind;
  saveCurrentKind(kind);
  for (const l of listeners) l();
}

function onStorage(e: StorageEvent) {
  if (e.key !== CURRENT_KIND_KEY && e.key !== null) return;
  const next = loadCurrentKind();
  if (next === current) return;
  current = next;
  for (const l of listeners) l();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  if (listeners.size === 1 && typeof window !== "undefined")
    window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0 && typeof window !== "undefined")
      window.removeEventListener("storage", onStorage);
  };
}

/** 시험만: 기억해 둔 값을 버린다 */
export function resetCurrentKindForTest(): void {
  current = null;
}

/** 기억한 종류(정적 빌드의 첫 그리기에서는 일반, 그 뒤 이 기기 값) */
export function useCurrentKind(): CubeKind {
  return useSyncExternalStore(subscribe, snapshot, () => DEFAULT_KIND);
}

/** 이 크기에서 지금 열 종류(기억한 종류를 크기로 거른 것) */
export function useKindFor(n: number = DEFAULT_SIZE): CubeKind {
  return kindFor(n, useCurrentKind());
}
