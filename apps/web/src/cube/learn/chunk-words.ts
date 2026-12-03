// 공식 덩어리(zbll-chunks.ts `chunkAlg`)를 강 시연 말풍선으로 옮기는 말(ZBLL 강 docs/47 16-68·16-70, 1LLL 강 16-73이 함께 쓴다).
// ZBLL 강 모듈에서 떼어 냈다: 1LLL 강이 ZBLL 고른 공식 자료(447KB)를 함께 받지 않게.
import { copula, wa } from "@/lib/josa";
import type { AlgChunk } from "./types";
import type { AlgChunk as PickChunk } from "./zbll-chunks";
import { refName } from "./zbll-known";

/**
 * 덩어리 하나의 글(시연 덩어리 말풍선). 앞에서 배운 공식의 일부는 짧고 잘 아는 2단계 공식의 앞부분·뒷부분만 이름을 대고,
 * 다른 공식의 가운데 몇 수에 맞춘 것은 떠올릴 수 없어 이름을 대지 않는다(새로 외우는 덩어리로 묶는다)
 */
export function chunkSays(c: PickChunk): string | null {
  switch (c.kind) {
    case "known":
      return `앞에서 배운 ${copula(refName(c.ref as string))}.`;
    case "part": {
      const name = refName(c.ref as string);
      if (!name.startsWith("2단계") || c.say.includes("가운데")) return null;
      const where = c.say.includes("앞부분") ? "앞부분" : "뒷부분";
      return `${name}의 ${wa(where)} 같은 수예요.`;
    }
    case "setup":
      return "먼저 이 수로 블럭을 옮겨 둬요. 공식 끝에서 이 수를 거꾸로 쳐 되돌려요.";
    case "undo":
      return "처음에 옮겨 둔 수를 거꾸로 쳐 되돌려요.";
    case "repeat":
      return "같은 덩어리를 한 번 더 쳐요.";
    default:
      return null;
  }
}

export const NEW_CHUNK = "새로 외우는 덩어리예요.";
export const NEXT_CHUNK = "이어서 외우는 덩어리예요.";
const MAX_NEW = 5;

/** 새 덩어리를 나눈다: 세 수 넘게 모였고 바로 앞이 윗면 돌리기인 옆면 수에서 끊고(「R U R' U2 | R …」), 다섯 수를 넘기지 않는다 */
export function splitNew(moves: string): string[] {
  const t = moves.split(" ");
  const out: string[][] = [[]];
  t.forEach((m, i) => {
    const cur = out[out.length - 1] as string[];
    const prev = t[i - 1] ?? "";
    const cut =
      cur.length >= MAX_NEW ||
      (cur.length >= 3 && !m.startsWith("U") && prev.startsWith("U"));
    if (cut) out.push([m]);
    else cur.push(m);
  });
  return out.map((x) => x.join(" "));
}

/**
 * 고른 공식의 덩어리(가운데는 펼침)를 시연 덩어리로. 이름 댈 것이 없는 수(나머지 수·윗면 돌리기·이름 대지 않는 일부)는 이어서
 * 한 덩어리로 묶고, 길게 묶인 새 덩어리는 손 움직임 단위로 다시 나누며, 한 덩어리로 남은 윗면 돌리기 한 수는 윗면 돌리기로 부른다
 */
export function teachChunks(chunks: PickChunk[]): AlgChunk[] {
  const out: AlgChunk[] = [];
  for (const c of chunks.flatMap((x) => x.inner ?? [x])) {
    const says = chunkSays(c);
    const last = out[out.length - 1];
    if (says === null && last?.says === NEW_CHUNK)
      out[out.length - 1] = {
        moves: `${last.moves} ${c.moves}`,
        says: NEW_CHUNK,
      };
    else out.push({ moves: c.moves, says: says ?? NEW_CHUNK });
  }
  return out
    .flatMap((c) =>
      c.says === NEW_CHUNK
        ? splitNew(c.moves).map((moves, i) => ({
            moves,
            says: i === 0 ? NEW_CHUNK : NEXT_CHUNK,
          }))
        : [c],
    )
    .map((c) =>
      c.says !== NEW_CHUNK && c.says !== NEXT_CHUNK
        ? c
        : ["U", "U'", "U2"].includes(c.moves)
          ? { ...c, says: "윗면을 돌려요." }
          : c,
    );
}
