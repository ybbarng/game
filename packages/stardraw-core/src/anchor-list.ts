import {
  type AnchorMatch,
  anchorBranch,
  anchorFile,
  anchorPath,
  githubAnchorVerifier,
  ledgerId,
  sealLogId,
} from "./anchor";
import { toHex } from "./bytes";
import type { PublicSealFile } from "./public-ledger";
import { type RoundRecord, recordHash } from "./record";
import type { Schedule } from "./schedule";
import { gitBlobHash, UNKNOWN, type Unknown } from "./seal-copy";

/** 앵커 폴더의 파일 이름(`000001.txt`) → git 해시 */
export type AnchorList = ReadonlyMap<string, string>;

/**
 * 파일을 하나씩 받아야 할 때 미리 받아 두는 회차 수. 한꺼번에 나가는 요청 수는 `politeFetch`가 묶으므로,
 * 그 수(4)보다 넉넉해 앞 회차를 계산하는 동안에도 빈자리가 없으면 된다
 */
const AHEAD = 8;

/**
 * 회차 기록을 앵커 저장소와 견준다(docs/36 11-87). 결과의 뜻은 `githubAnchorVerifier`와 같다.
 *
 * 검사하는 장부로 앵커 파일 전체를 다시 만들어, 그 git 해시가 폴더 목록의 해시와 같으면 파일을 받지 않는다.
 * 다르거나, 목록에 없거나, 목록을 받지 못했으면 파일을 받아 판정한다. 목록이 다르다는 것만으로는 아무 결론도 내지 않는다.
 */
export function listedAnchorVerifier(opts: {
  repo: string;
  genesis: Schedule;
  records: readonly RoundRecord[];
  seals: readonly PublicSealFile[];
  /** 브랜치의 앵커 폴더 목록. 브랜치마다 한 번만 부른다 */
  list: (branch: string) => Promise<AnchorList | Unknown>;
  fetchFn: typeof fetch;
}): (record: RoundRecord, schedule: Schedule) => Promise<AnchorMatch> {
  const { records, seals } = opts;
  const ledger = ledgerId(opts.genesis);
  const fromFile = githubAnchorVerifier(opts);
  const indexOf = new Map(records.map((record, i) => [record, i]));

  // 받지 못한 목록도 기억한다. 회차마다 다시 물으면 요청 상한을 혼자 다 쓴다
  const lists = new Map<string, Promise<AnchorList | Unknown>>();
  const listOf = (branch: string) => {
    const known = lists.get(branch) ?? opts.list(branch);
    lists.set(branch, known);
    return known;
  };

  /** 이 장부대로라면 앵커 파일이 가질 git 해시. 봉인 파일의 모양이 틀려 만들 수 없으면 null */
  const expected = async (record: RoundRecord, i: number) => {
    let text: string;
    try {
      text = anchorFile({
        ledger,
        round: record.round,
        record: toHex(recordHash(record)),
        seal: sealLogId(seals[i]?.log),
      });
    } catch {
      return null;
    }
    return gitBlobHash(text);
  };

  const look = async (
    i: number,
    branch: string,
    schedule: Schedule,
  ): Promise<AnchorMatch> => {
    const record = records[i] as RoundRecord;
    const listed = await listOf(branch);
    if (listed !== UNKNOWN) {
      const name = anchorPath(ledger, record.round).replace(/^.*\//, "");
      const blob = listed.get(name);
      if (blob !== undefined && blob === (await expected(record, i)))
        return true;
    }
    return fromFile(record, schedule);
  };

  const started = new Map<string, Promise<AnchorMatch>>();
  /** 뒤 회차의 브랜치는 지금 일정표로 짐작한다. 일정이 바뀌어 틀렸으면 제 차례에 맞는 브랜치를 다시 본다 */
  const start = (i: number, schedule: Schedule) => {
    const branch = anchorBranch(schedule, (records[i] as RoundRecord).round);
    const key = `${branch}/${i}`;
    const known = started.get(key) ?? look(i, branch, schedule);
    started.set(key, known);
    return { key, match: known };
  };

  return async (record, schedule) => {
    const i = indexOf.get(record);
    if (i === undefined) return fromFile(record, schedule);
    const { key, match } = start(i, schedule);
    for (let k = i + 1; k < Math.min(i + AHEAD, records.length); k++)
      start(k, schedule);
    const result = await match;
    started.delete(key);
    return result;
  };
}
