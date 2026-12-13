/*
 * 비숍과 나이트 연습이 쓰는 메이트 거리 표를 한 번만 만든다. 만드는 데 몇 초 걸려 일꾼(Worker)에서 만들고, 일꾼을 쓸 수
 * 없으면 화면 스레드에서 만든다. 단원 글을 읽는 동안 미리 시작해 둔다(ChessEndgameScreen).
 */
import {
  type KbnkTable,
  kbnkReady,
  kbnkTable,
  setKbnkTable,
} from "@game/chess-ai/kbnk";
import { useEffect, useState } from "react";

let pending: Promise<void> | null = null;

/** 번들러가 알아보는 모양 그대로 둔다(`new Worker(new URL(…, import.meta.url))`) */
function spawn(): Worker {
  return new Worker(new URL("./kbnk-worker", import.meta.url));
}

/** 표를 만든다(이미 있거나 만드는 중이면 그것을 기다린다) */
export function loadKbnkTable(): Promise<void> {
  if (kbnkReady()) return Promise.resolve();
  if (pending) return pending;
  pending = new Promise<void>((resolve) => {
    const inline = () =>
      setTimeout(() => {
        kbnkTable();
        resolve();
      }, 0);
    let worker: Worker;
    try {
      worker = spawn();
    } catch {
      inline();
      return;
    }
    worker.onmessage = (event: MessageEvent<KbnkTable>) => {
      setKbnkTable(event.data);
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
export function useKbnkReady(enabled: boolean): boolean {
  const [ready, setReady] = useState(() => kbnkReady());
  useEffect(() => {
    if (!enabled || ready) return;
    let alive = true;
    loadKbnkTable().then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [enabled, ready]);
  return ready;
}
