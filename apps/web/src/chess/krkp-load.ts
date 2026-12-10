/*
 * 룩 대 폰 연습이 쓰는 표(킹+룩 대 킹+폰, 연습 판의 폰 세로줄마다 하나)를 한 번만 만든다. 세로줄 하나에 1초 남짓이라
 * 일꾼(Worker)에서 만들고, 일꾼을 쓸 수 없으면 화면 스레드에서 만든다. 폰을 잡은 뒤 쓰는 킹+룩 대 킹 표도 일꾼이 함께 만들어
 * 넘긴다. 단원 글을 읽는 동안 미리 시작해 둔다(ChessEndgameScreen).
 */
import {
  krkpFileReady,
  krkpFileTable,
  setKrkpFileTable,
} from "@game/chess-ai/krkp";
import { setTbTable, tbTable } from "@game/chess-ai/tablebase";
import { useEffect, useState } from "react";

import { RP_DRILL_TEXTS } from "./krkp-drills";

/** 연습 판의 폰 세로줄(0=a … 7=h) */
export const RP_DRILL_FILES: readonly number[] = [
  ...new Set(RP_DRILL_TEXTS.map((d) => d.start[3].charCodeAt(0) - 97)),
].sort((a, b) => a - b);

const ready = () => RP_DRILL_FILES.every(krkpFileReady);

let pending: Promise<void> | null = null;

/** 번들러가 알아보는 모양 그대로 둔다(`new Worker(new URL(…, import.meta.url))`) */
function spawn(): Worker {
  return new Worker(new URL("./krkp-worker", import.meta.url));
}

/** 표를 만든다(이미 있거나 만드는 중이면 그것을 기다린다) */
export function loadKrkpTables(): Promise<void> {
  if (ready()) return Promise.resolve();
  if (pending) return pending;
  pending = new Promise<void>((resolve) => {
    const inline = () =>
      setTimeout(() => {
        tbTable({ white: "R", black: null }, "w");
        for (const f of RP_DRILL_FILES) krkpFileTable(f);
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
      event: MessageEvent<{
        files: number[];
        tables: Uint8Array[];
        krk: Uint8Array;
      }>,
    ) => {
      setTbTable({
        material: { white: "R", black: null },
        winner: "w",
        value: event.data.krk,
      });
      event.data.files.forEach((f, i) => {
        setKrkpFileTable(f, event.data.tables[i] as Uint8Array);
      });
      worker.terminate();
      resolve();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      inline();
    };
    worker.postMessage([...RP_DRILL_FILES]);
  });
  return pending;
}

/** 표가 준비됐나. `enabled`면 만들기를 시작한다 */
export function useKrkpReady(enabled: boolean): boolean {
  const [done, setDone] = useState(() => ready());
  useEffect(() => {
    if (!enabled || done) return;
    let alive = true;
    loadKrkpTables().then(() => {
      if (alive) setDone(true);
    });
    return () => {
      alive = false;
    };
  }, [enabled, done]);
  return done;
}
