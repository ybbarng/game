// 앞 돌리기와 공식을 잇는다(코어 `drill.rs` `join_aligned`). 공식 연습(`drill.ts` `drillAlign`)과 사이트 공식 연습
// (`problem.ts` `joinAlg`)이 함께 쓴다.
import { algTokens } from "../learn/notation";

/** 낱말 하나 → 면·돌리기 이름과 시계 방향 쿼터 수(「U」 1, 「U2」·「U2'」 2, 「U'」 3) */
export function turnOf(token: string): [string, number] {
  if (token.endsWith("2'")) return [token.slice(0, -2), 2];
  if (token.endsWith("2")) return [token.slice(0, -1), 2];
  if (token.endsWith("'")) return [token.slice(0, -1), 3];
  return [token, 1];
}

/**
 * 앞 돌리기(`pre`, U·y)와 공식(`alg`)을 잇는다. 이음매에서 같은 면 수가 이어지면 하나로 합친다(U2 + U → U', U + U' →
 * 없앰, y + y' → 없앰). 서로 지워지면 그 앞 낱말과 공식의 다음 낱말을 다시 견준다. 합쳐지는 것은 앞 돌리기 낱말과 공식
 * 낱말 사이뿐이다(공식 안의 낱말끼리는 합치지 않는다)
 */
export function joinAligned(pre: string, alg: string): string[] {
  const out = algTokens(pre);
  const rest = algTokens(alg);
  let i = 0;
  while (i < rest.length && out.length > 0) {
    const [fa, ka] = turnOf(out.at(-1) as string);
    const [fb, kb] = turnOf(rest[i] as string);
    if (fa !== fb) break;
    const k = (ka + kb) % 4;
    i += 1;
    if (k === 0) {
      out.pop();
      continue;
    }
    out[out.length - 1] = k === 1 ? fa : k === 2 ? `${fa}2` : `${fa}'`;
    break;
  }
  return [...out, ...rest.slice(i)];
}
