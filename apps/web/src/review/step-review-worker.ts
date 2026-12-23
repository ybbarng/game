/// <reference lib="webworker" />
import type { JobMessage, JobReply } from "@/lib/job-worker";

import type { AnyKit } from "./replay-table";
import { reviewStep, type StepReview, type StepReviewJob } from "./step-review";

/**
 * 다시 보기 해설을 화면 밖 스레드에서 셈한다(`use-step-review.ts`가 부른다). 컴퓨터 수를 세는 워커
 * (`game/bot-worker.ts`)와 따로 두어 대국 중 컴퓨터의 생각과 줄을 서지 않는다
 */
const as = (kit: unknown) => kit as AnyKit;

/** 게임별로 키트를 따로 불러온다. 새 게임은 여기에 한 줄을 더한다(`step-review.test.ts`가 빠진 게임을 본다) */
const kits: Record<string, () => Promise<AnyKit>> = {
  mighty: async () => as((await import("../game/mighty-kit")).mightyKit),
  hearts: async () => as((await import("../hearts/kit")).heartsKit),
  onecard: async () => as((await import("../onecard/kit")).onecardKit),
  chess: async () => as((await import("../chess/kit")).chessKit),
  janggi: async () => as((await import("../janggi/kit")).janggiKit),
  omok: async () => as((await import("../omok/kit")).omokKit),
  baduk: async () => as((await import("../baduk/kit")).badukKit),
  baseball: async () => as((await import("../baseball/kit")).baseballKit),
  gostop: async () => as((await import("../gostop/kit")).gostopKit),
  minhwatu: async () => as((await import("../minhwatu/kit")).minhwatuKit),
  nyrongppong: async () =>
    as((await import("../nyrongppong/kit")).nyrongppongKit),
  yut: async () => as((await import("../yut/kit")).yutKit),
};

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async (event: MessageEvent<JobMessage<StepReviewJob>>) => {
  const { id, ...job } = event.data;
  let reply: JobReply<StepReview>;
  try {
    const load = kits[job.game];
    if (!load) throw new Error(`모르는 게임: ${job.game}`);
    reply = { id, ...reviewStep(await load(), job) };
  } catch (err) {
    reply = { id, error: String(err) };
  }
  scope.postMessage(reply);
};
