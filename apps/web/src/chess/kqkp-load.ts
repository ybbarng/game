/*
 * 퀸 대 폰 연습이 쓰는 표(킹+퀸 대 킹+폰, 폰이 2번째 가로줄)를 한 번만 만든다. 몇 초 걸려 일꾼(Worker)에서 만들고, 일꾼을
 * 쓸 수 없으면 화면 스레드에서 만든다. 폰을 잡은 뒤 쓰는 킹+퀸 대 킹 표도 일꾼이 함께 만들어 넘긴다.
 * 단원 글을 읽는 동안 미리 시작해 둔다(ChessEndgameScreen).
 */
import { kqkpReady, kqkpTable, setKqkpTable } from "@game/chess-ai/kqkp";
import { setTbTable, tbTable } from "@game/chess-ai/tablebase";
import { useEffect, useState } from "react";

let pending: Promise<void> | null = null;

/** 번들러가 알아보는 모양 그대로 둔다(`new Worker(new URL(…, import.meta.url))`) */
function spawn(): Worker {
  return new Worker(new URL("./kqkp-worker", import.meta.url));
}

/** 표를 만든다(이미 있거나 만드는 중이면 그것을 기다린다) */
export function loadKqkpTable(): Promise<void> {
  if (kqkpReady()) return Promise.resolve();
  if (pending) return pending;
  pending = new Promise<void>((resolve) => {
    const inline = () =>
      setTimeout(() => {
        kqkpTable();
        tbTable({ white: "Q", black: null }, "w");
        resolve();
      }, 0);
    let worker: Worker;
    try {
      worker = spawn();
    } catch {
      inline();
      return;
    }
    worker.onmessage = (
      event: MessageEvent<{ slice: Uint8Array; kqk: Uint8Array }>,
    ) => {
      setTbTable({
        material: { white: "Q", black: null },
        winner: "w",
        value: event.data.kqk,
      });
      setKqkpTable(event.data.slice);
      worker.terminate();
      resolve();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      inline();
    };
    worker.postMessage(null);
  });
  return pending;
}

/** 표가 준비됐나. `enabled`면 만들기를 시작한다 */
export function useKqkpReady(enabled: boolean): boolean {
  const [ready, setReady] = useState(() => kqkpReady());
  useEffect(() => {
    if (!enabled || ready) return;
    let alive = true;
    loadKqkpTable().then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [enabled, ready]);
  return ready;
}
