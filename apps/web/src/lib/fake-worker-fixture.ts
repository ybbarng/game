/** 시험 도우미: 맡은 일을 받아 두기만 하는 가짜 워커. 답과 오류는 시험이 정한 때에 보낸다 */
export class FakeWorker<Payload extends object = object> {
  /** 지금까지 만든 워커(시험마다 비운다) */
  static all: FakeWorker[] = [];
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { preventDefault: () => void }) => void) | null = null;
  jobs: (Payload & { id: number })[] = [];
  ended = false;
  constructor() {
    FakeWorker.all.push(this as unknown as FakeWorker);
  }
  postMessage(job: Payload & { id: number }) {
    this.jobs.push(job);
  }
  terminate() {
    this.ended = true;
  }
  /** `at`번째로 받은 일에 답한다 */
  reply(at: number, data: object) {
    this.onmessage?.({ data: { ...data, id: this.jobs[at]?.id } });
  }
  /** 워커 파일을 받지 못했거나 워커가 죽었다 */
  crash() {
    this.onerror?.({ preventDefault: () => {} });
  }
}
