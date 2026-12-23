/**
 * 무거운 계산을 웹 워커에 맡기는 틀(컴퓨터 수 `game/bot-runner.ts`, 다시 보기 해설 `review/use-step-review.ts`).
 *
 * 워커에는 `{ id, ...일 }`을 보내고 `{ id, ...답 }`이나 `{ id, error }`를 받는다. 워커는 받은 차례로 하나씩 셈한다.
 * 워커를 만들 수 없거나 죽으면 남은 일을 `inline`으로 화면 스레드에서 셈한다. 그 뒤의 일은 `retryMs`를 주었으면 쉬는
 * 동안만, 주지 않았으면 모두 그렇게 셈한다. 넘길 수 없는 모양의 일(복사할 수 없는 값)도 화면 스레드에서 셈한다.
 * 답은 늘 비동기로 온다
 */
export interface JobWorker<Payload extends object, Result extends object> {
  /** `signal`이 끊기면 계산을 버리고 이름이 AbortError인 오류로 거절한다 */
  run(
    payload: Payload,
    inline: () => Promise<Result>,
    signal?: AbortSignal,
  ): Promise<Result>;
  /** 쓰지 않는 워커를 끝낸다(답을 기다리는 일이 있으면 그대로 둔다). 다음 일이 오면 새로 만든다 */
  close(): void;
}

export interface JobWorkerOptions {
  /**
   * 워커가 실패하면 이만큼 쉬었다가 다시 써 본다(ms). 이어서 실패할 때마다 두 배로 쉰다. 이때는 워커가 답한 오류
   * (`{ id, error }`)도 실패로 보고 그 일을 화면 스레드에서 셈한다. 없으면 한 번 실패한 워커를 다시 쓰지 않고,
   * 워커가 답한 오류는 부른 쪽에 그대로 준다
   */
  retryMs?: number;
}

type JobMessage<Payload extends object> = Payload & { id: number };
export type JobReply<Result extends object> =
  | (Result & { id: number })
  | { id: number; error: string };

interface Job<Payload, Result> {
  payload: Payload;
  inline: () => Promise<Result>;
  resolve: (result: Result) => void;
  reject: (err: unknown) => void;
}

/** `spawn`에는 번들러가 알아보는 모양(`new Worker(new URL(…, import.meta.url))`)을 그대로 적는다 */
export function createJobWorker<Payload extends object, Result extends object>(
  spawn: () => Worker,
  { retryMs }: JobWorkerOptions = {},
): JobWorker<Payload, Result> {
  let worker: Worker | null = null;
  /** 이때까지는 워커를 쓰지 않고 화면 스레드에서 셈한다 */
  let restUntil = Number.NEGATIVE_INFINITY;
  let failures = 0;
  let nextId = 1;
  /** 워커에 보내 답을 기다리는 일 */
  const jobs = new Map<number, Job<Payload, Result>>();

  const runInline = (id: number, job: Job<Payload, Result>) => {
    jobs.delete(id);
    job.inline().then(job.resolve, job.reject);
  };

  /** 워커를 버리고 쉰다. 남은 일은 화면 스레드에서 셈한다 */
  const giveUp = () => {
    restUntil =
      retryMs === undefined
        ? Number.POSITIVE_INFINITY
        : performance.now() + retryMs * 2 ** failures;
    failures += 1;
    worker?.terminate();
    worker = null;
    for (const [id, job] of [...jobs]) runInline(id, job);
  };

  const ensureWorker = (): Worker | null => {
    if (worker || performance.now() < restUntil) return worker;
    try {
      const created = spawn();
      created.onmessage = (event: MessageEvent<JobReply<Result>>) => {
        const reply = event.data;
        const job = jobs.get(reply.id);
        if (worker !== created || !job) return;
        if (!("error" in reply)) {
          failures = 0;
          jobs.delete(reply.id);
          const { id: _id, ...result } = reply;
          job.resolve(result as unknown as Result);
        } else if (retryMs === undefined) {
          jobs.delete(reply.id);
          job.reject(new Error(reply.error));
        } else {
          console.error("워커 계산 실패, 화면에서 이어서 셈한다", reply.error);
          giveUp();
        }
      };
      created.onerror = (event) => {
        event.preventDefault();
        // 불러오는 중에 버린 워커의 오류는 늦게 오기도 한다. 지금 쓰는 워커의 오류만 본다
        if (worker === created) giveUp();
      };
      worker = created;
    } catch {
      giveUp();
    }
    return worker;
  };

  const post = (id: number, job: Job<Payload, Result>) => {
    const target = ensureWorker();
    // 워커를 만들지 못했으면 `giveUp`이 이미 화면 스레드로 넘겼다
    if (!jobs.has(id)) return;
    if (target)
      try {
        target.postMessage({
          ...job.payload,
          id,
        } satisfies JobMessage<Payload>);
        return;
      } catch {
        // 넘길 수 없는 모양이면(복사할 수 없는 값) 여기서 셈한다.
      }
    runInline(id, job);
  };

  /** 계산을 버린다. 워커가 그 일을 셈하는 중일 수 있으니 워커를 끝내고, 남은 일은 새 워커에 다시 보낸다 */
  const cancel = (id: number) => {
    jobs.delete(id);
    if (!worker) return;
    worker.terminate();
    worker = null;
    for (const [rest, job] of [...jobs]) post(rest, job);
  };

  return {
    run(payload, inline, signal) {
      if (signal?.aborted) return Promise.reject(abortError());
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const job: Job<Payload, Result> = { payload, inline, resolve, reject };
        jobs.set(id, job);
        signal?.addEventListener(
          "abort",
          () => {
            if (!jobs.has(id)) return;
            cancel(id);
            reject(abortError());
          },
          { once: true },
        );
        post(id, job);
      });
    },
    close() {
      if (jobs.size > 0) return;
      worker?.terminate();
      worker = null;
    },
  };
}

/** 워커 파일이 부른다: 일이 올 때마다 `handle`로 셈해 답한다. 셈하지 못했거나 답을 보낼 수 없으면 오류로 답한다 */
export function serveJobs<Payload extends object, Result extends object>(
  handle: (payload: Payload) => Promise<Result>,
): void {
  const scope = self as unknown as {
    onmessage: (event: MessageEvent<JobMessage<Payload>>) => Promise<void>;
    postMessage: (reply: JobReply<Result>) => void;
  };
  scope.onmessage = async (event) => {
    const { id, ...payload } = event.data;
    try {
      const result = await handle(payload as unknown as Payload);
      scope.postMessage({ ...result, id });
    } catch (err) {
      scope.postMessage({ id, error: String(err) });
    }
  };
}

function abortError(): Error {
  const err = new Error("계산을 버렸다");
  err.name = "AbortError";
  return err;
}

export const isAbort = (err: unknown): boolean =>
  err instanceof Error && err.name === "AbortError";
