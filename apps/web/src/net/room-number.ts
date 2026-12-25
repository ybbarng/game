/**
 * 방마다 마지막으로 남긴 진행의 번호. 진행은 탭(sessionStorage)에 남고, 번호는 이 브라우저의 모든 탭이 함께
 * 본다(localStorage). 탭을 복제해도 마지막 진행을 남긴 탭만 방을 이어 간다. 이 기능을 되돌렸다가 다시 올릴 때는 앞머리를
 * 바꾼다. 되돌린 동안 올리지 않은 옛 번호가 남아 있으면 방을 연 탭과 견줄 수 없다
 */
const NUMBER_PREFIX = "mighty-hosted-";
/** 나가지 않고 닫은 방의 번호를 두는 시간 */
const NUMBER_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** 탭에 남긴 진행의 번호 */
export interface TabNumber {
  no?: number | undefined;
  /** 모든 탭이 보는 번호도 적었다. 그런데도 없으면 끝난 방이다 */
  shared?: true | undefined;
}

/** 모든 탭이 보는 번호. 적은 적이 없거나 지웠으면 null, 저장소를 읽을 수 없으면 undefined */
function latestNumber(room: string): number | null | undefined {
  try {
    const raw = localStorage.getItem(NUMBER_PREFIX + room);
    return raw === null ? null : (JSON.parse(raw) as { no: number }).no;
  } catch {
    return undefined;
  }
}

/** 모든 탭이 보는 번호를 올린다. 탭에 진행을 남긴 뒤에 부른다 */
export function writeNumber(room: string, no: number): boolean {
  try {
    localStorage.setItem(
      NUMBER_PREFIX + room,
      JSON.stringify({ no, at: Date.now() }),
    );
    return true;
  } catch {
    return false;
  }
}

export function dropNumber(room: string): void {
  try {
    localStorage.removeItem(NUMBER_PREFIX + room);
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다.
  }
}

/** 나가지 않고 닫아 남은 오래된 방의 번호를 지운다 */
function dropOldNumbers(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(NUMBER_PREFIX)) continue;
      const { at } = JSON.parse(localStorage.getItem(key) ?? "{}") as {
        at?: number;
      };
      if (Date.now() - (at ?? 0) > NUMBER_KEEP_MS) localStorage.removeItem(key);
    }
  } catch {
    // 지우지 못해도 방은 연다.
  }
}

/** 이 탭에 남긴 것이 이 방의 마지막 진행이 아니다(다른 탭이 더 나아갔거나 방을 끝냈다) */
export function behind(room: string, { no = 0, shared }: TabNumber): boolean {
  const latest = latestNumber(room);
  if (latest === undefined) return false;
  return latest === null ? shared === true : no < latest;
}

/**
 * 진행을 남길 때마다 다음 번호를 내는 함수. `kept`는 앞서 탭에 남긴 번호다. 탭에 먼저 쓰고 나서 `writeNumber`로 모든 탭이
 * 보는 번호를 올린다. 거꾸로면 그 사이에 꺼졌을 때 제 방을 못 연다
 */
export function numbering(
  room: string,
  kept: () => TabNumber,
): () => TabNumber & { no: number } {
  /** 마지막으로 매긴 번호. 이 페이지에서 아직 매기지 않았으면 null */
  let no: number | null = null;
  return () => {
    if (no === null) dropOldNumbers();
    const latest = latestNumber(room);
    no ??= Math.max(kept().no ?? 0, latest ?? 0);
    // 처음 적는 번호는 지금까지의 것이라 앞서지 않는다.
    const shared = typeof latest === "number" || writeNumber(room, no);
    no += 1;
    return { no, ...(shared ? { shared: true } : {}) };
  };
}
