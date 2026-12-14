/*
 * 끝내기 연습(「남은 기물로 외통할 수 있나」)이 쓰는 승패표를 조합·규칙마다 한 번만 만든다. 몇 초 걸려 일꾼(Worker)에서
 * 만들고, 일꾼을 쓸 수 없으면 화면 스레드에서 만든다. 바뀐 조합의 표(기물이 잡힌 뒤)도 일꾼이 함께 넘긴다.
 */
import {
  type EndgameMaterial,
  type EndgameTable,
  endgameTable,
  hasEndgameTable,
  materialKey,
  setEndgameTable,
  type TableRule,
} from "@game/janggi-ai/endgame-table";
import { useEffect, useState } from "react";

const pending = new Map<string, Promise<void>>();

/** 번들러가 알아보는 모양 그대로 둔다(`new Worker(new URL(…, import.meta.url))`) */
function spawn(): Worker {
  return new Worker(new URL("./endgame-worker", import.meta.url));
}

/** 표를 만든다(이미 있거나 만드는 중이면 그것을 기다린다) */
export function loadEndgameTable(
  material: EndgameMaterial,
  rule: TableRule,
): Promise<void> {
  if (hasEndgameTable(material, rule)) return Promise.resolve();
  const key = `${materialKey(material)}|${rule}`;
  const running = pending.get(key);
  if (running) return running;
  const job = new Promise<void>((resolve) => {
    const inline = () =>
      setTimeout(() => {
        endgameTable(material, rule);
        resolve();
      }, 0);
    let worker: Worker;
    try {
      worker = spawn();
    } catch {
      inline();
      return;
    }
    worker.onmessage = (event: MessageEvent<EndgameTable[]>) => {
      for (const table of event.data) setEndgameTable(table);
      worker.terminate();
      resolve();
    };
    worker.onerror = (event) => {
      event.preventDefault();
      worker.terminate();
      inline();
    };
    worker.postMessage({ material, rule });
  });
  pending.set(key, job);
  return job;
}

/** 표가 준비됐나. `material`이 있으면 만들기를 시작한다 */
export function useEndgameReady(
  material: EndgameMaterial | null,
  rule: TableRule,
): boolean {
  const [ready, setReady] = useState(
    () => material === null || hasEndgameTable(material, rule),
  );
  useEffect(() => {
    if (!material) return;
    let live = true;
    loadEndgameTable(material, rule).then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [material, rule]);
  return ready;
}
