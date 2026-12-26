import type { AnchorMatch } from "./anchor";
import { breather } from "./breathe";
import {
  ByteWriter,
  compareBytes,
  equalBytes,
  taggedHash,
  toHex,
} from "./bytes";
import {
  type BeaconVerifier,
  drandRandomness,
  drandRoundForClose,
  verifyQuicknetBeacon,
} from "./drand";
import { drawNumbers, drawSeed, RANKS, rankOf } from "./draw";
import { entrantId } from "./keys";
import { inclusionProof, merkleRoot, verifyInclusion } from "./merkle";
import {
  checkNickname,
  type Nickname,
  verifyNicknameSignature,
} from "./nickname";
import {
  applyRecordOps,
  everDirector,
  newOpsState,
  type OpsState,
} from "./operations";
import { checkPow, POW_PARAMS, type PowParams } from "./pow";
import { countUsed, judgeRound, type QualRoundResult } from "./prize";
import {
  checkRegistrationProof,
  checkTicketProof,
  type RegistrationProof,
  type TicketProof,
} from "./proof";
import {
  genesisHash,
  type RoundRecord,
  recordHash,
  recordVersionFor,
} from "./record";
import {
  checkRegistration,
  type KeyRegistration,
  registrationContent,
  registrationId,
} from "./registration";
import { isVoidRound } from "./round";
import { checkSchedule, roundTimes, type Schedule } from "./schedule";
import type { WebAuthnPolicy } from "./signature";
import {
  TICKET_VERSION,
  TICKET_VERSION_QUAL,
  type Ticket,
  ticketContent,
  ticketId,
  verifyTicketSignature,
} from "./ticket";

/**
 * 장부 검사(docs/36 7절). 누구든 처음 일정표와 회차 기록, 회차별 응모권 목록만으로
 * 처음부터 다시 계산한다. 서버를 믿지 않는다.
 *
 * 작업 증명은 Argon2라 비싸서, 내 응모권과 당첨 응모권은 전부, 나머지는 회차마다
 * 공개 seed로 고른 몇 장만 검사한다(8-1 P2). 전부 검사하려면 powSample을 Infinity로.
 */

export interface VerifyOptions {
  beaconVerifier?: BeaconVerifier;
  powParams?: PowParams;
  /** 회차마다 작업 증명을 검사할 표본 수(내 것·당첨 제외). 기본 8 */
  powSample?: number;
  /** 늘 전부 검사할 내 응모권 id */
  mine?: readonly Uint8Array[];
  /**
   * 봉인 값(round.ts `sealDigest`)이 그 시각(rootLoggedAt) 전에 있었다는 증거(TSA 토큰)를 확인.
   * TSA는 tsa.ts `tsaRootLogVerifier`, 꺼 둔 Rekor는 rekor.ts `rekorRootLogVerifier`. 없으면 확인하지 않고 skipped에 남긴다.
   */
  rootLogVerifier?: (record: RoundRecord) => Promise<boolean>;
  /**
   * 회차 기록 해시가 바깥 앵커와 같은지(선택). anchor.ts `githubAnchorVerifier`.
   * 다르면 문제, 없거나 받지 못하면 skipped
   */
  anchorVerifier?: (
    record: RoundRecord,
    schedule: Schedule,
  ) => Promise<AnchorMatch>;
  /**
   * 처음 일정표가 바깥 앵커(main 브랜치의 genesis 파일)와 같은지(선택). anchor.ts `githubGenesisVerifier`.
   * 장부는 다시 시작하지 않는다는 규칙의 확인이다. 다르면 문제, 없거나 받지 못하면 skipped
   */
  genesisAnchorVerifier?: (genesis: Schedule) => Promise<AnchorMatch>;
  /** 패스키 서명을 받을 사이트·주소. 기본은 game.byb.kr */
  webauthnPolicy?: WebAuthnPolicy;
  /**
   * 지운 회차(회차 → 남긴 것의 포함 증명). 기기 안 연습 장부는 오래된 회차의 남(연습 참가자) 응모권·등록을 지운다.
   * 그 회차 목록에는 남긴 것만 넘기고, 응모 수·머클 루트·당첨 목록 전체 대신 남긴 것마다 기록의 루트로 포함 증명을,
   * 남긴 응모권마다 등수가 기록의 당첨 목록과 맞는지를 본다
   */
  partialRounds?: ReadonlyMap<number, PartialRound>;
  /** 한 회차를 다 볼 때마다 부른다(진행 표시) */
  onRound?: (done: number, total: number) => void;
}

/** 지운 회차에 남긴 응모권·등록의 포함 증명(목록과 같은 것을 담는다) */
export interface PartialRound {
  tickets: readonly TicketProof[];
  registrations: readonly RegistrationProof[];
}

export interface Problem {
  round: number;
  message: string;
}

/**
 * 장부 검사의 항목. 문제를 내는 자리가 어느 항목인지 함께 적는다(문장으로 나누면 문장을 고칠 때 조용히 어긋난다).
 * 이름과 보이는 차례는 public-ledger.ts `LEDGER_ITEMS`
 */
export type LedgerItem =
  /** 처음 일정표를 앵커 저장소와 견준 것 */
  | "anchor-genesis"
  /** 회차마다 기록 해시를 앵커 저장소와 견준 것 */
  | "anchor"
  | "genesis"
  | "chain"
  | "registration"
  | "pow"
  | "nickname"
  | "qualification"
  | "ticket"
  | "merkle"
  | "drand"
  | "void"
  | "draw"
  | "schedule"
  | "operations"
  /** 봉인 시각 증거. 공개 장부 검사는 봉인 파일의 토큰을 따로 보므로(`timestampItem`) 이 항목이 나오지 않는다 */
  | "seal-time";

export interface LedgerProblem extends Problem {
  item: LedgerItem;
}

/** 봉인 시각 증거를 확인할 수단(`rootLogVerifier`)이 없어 건너뛴 줄의 글 */
export const ROOT_LOG_SKIPPED = "머클 루트 로그 시각(확인 수단 없음)";

/** 앵커 저장소와 견준 회차 */
export interface AnchorRounds {
  /** 견준 회차(같거나 다르거나) */
  compared: number[];
  /** 앵커 저장소에 기록이 없는 회차 */
  missing: number[];
  /** 앵커 저장소에서 받지 못한 회차 */
  unreachable: number[];
}

export interface VerifyReport {
  problems: LedgerProblem[];
  /** 확인하지 않은 항목(확인 수단이 없거나 표본 밖) */
  skipped: string[];
  /**
   * 처음 일정표가 규칙에 맞지 않아 거기서 끝났다. 회차를 따라가지 않았으므로
   * 아래 값(끝 해시·일정표·운영 상태 등)은 구한 것이 아니라 빈 값이다
   */
  stopped: boolean;
  /** 앵커 저장소와 견준 것. 확인 수단이 없으면 null */
  anchors: {
    genesis: { match: AnchorMatch } | null;
    rounds: AnchorRounds | null;
  };
  /** 응모권·등록을 지워 남긴 것만 본 회차(`partialRounds`) */
  pruned: { rounds: number; tickets: number; registrations: number };
  /** 작업 증명을 검사하지 않은(표본 밖) 응모권 수 */
  powUnchecked: number;
  /** 마지막 기록 해시(다음 회차의 문제 값) */
  head: Uint8Array;
  /** 모든 변경을 반영한 일정표 */
  schedule: Schedule;
  /** 작업 증명을 실제로 검사한 응모권 수 */
  powChecked: number;
  /** 규칙을 지킨 열쇠 등록(장부 순서). 패스키 번호로 공개 열쇠를 찾을 때 쓴다 */
  keys: KeyRegistration[];
  /** 규칙을 지킨 별명 */
  nicknames: Nickname[];
  /** 운영 기록(국장·관인)을 모두 반영한 상태(docs/36 11-12). operationsView·directorHistory로 읽는다 */
  operations: OpsState;
  /** 상품 자격(docs/36 11-13): 회차·기간마다 상품 대상, 기간마다 응모권에 쓰인 서로 다른 자격 수 */
  qualification: {
    rounds: QualRoundResult[];
    used: Record<string, number>;
  };
}

export async function verifyLedger(
  genesis: Schedule,
  records: readonly RoundRecord[],
  ticketsByRound: readonly (readonly Ticket[])[],
  registrationsByRound: readonly (readonly KeyRegistration[])[],
  options: VerifyOptions = {},
): Promise<VerifyReport> {
  const problems: LedgerProblem[] = [];
  const skipped: string[] = [];
  const anchorRounds: AnchorRounds = {
    compared: [],
    missing: [],
    unreachable: [],
  };
  const anchors: VerifyReport["anchors"] = {
    genesis: null,
    rounds: options.anchorVerifier ? anchorRounds : null,
  };
  const pruned = { rounds: 0, tickets: 0, registrations: 0 };
  const scheduleProblem = checkSchedule(genesis);
  if (scheduleProblem) {
    return {
      problems: [
        {
          round: 0,
          item: "genesis",
          message: `처음 일정표: ${scheduleProblem}`,
        },
      ],
      skipped,
      stopped: true,
      anchors,
      pruned,
      powUnchecked: 0,
      head: new Uint8Array(32),
      schedule: genesis,
      powChecked: 0,
      keys: [],
      nicknames: [],
      operations: newOpsState(genesis),
      qualification: { rounds: [], used: {} },
    };
  }
  const beaconVerifier = options.beaconVerifier ?? verifyQuicknetBeacon;
  const mine = new Set((options.mine ?? []).map(toHex));
  const ops = newOpsState(genesis);
  let schedule = genesis;
  let head = genesisHash(genesis);
  let powChecked = 0;
  let powUnchecked = 0;
  const keys: KeyRegistration[] = [];
  const keyByEntrant = new Set<string>();
  const keyByCredential = new Set<string>();
  /** 당첨 응모권 id → 그 회차와 공개 열쇠(별명 확인용) */
  const winnerKeys = new Map<string, { round: number; pub: Uint8Array }>();
  const accepted: Nickname[] = [];
  const qualRounds: QualRoundResult[] = [];
  /** 기간 id(hex) → 응모권에 쓰인 자격 번호(hex) */
  const used = new Map<string, Set<string>>();
  const overIssued = new Set<string>();

  /** 앵커와 견주지 못했으면 skipped에 까닭을 남긴다 */
  const noteAnchor = (what: string, match: AnchorMatch) => {
    if (match === null) skipped.push(`${what}(기록 없음)`);
    else if (match === "unreachable") skipped.push(`${what}(받지 못함)`);
  };

  // 바깥 앵커의 처음 일정표(선택): 장부를 다시 시작하지 않았는지
  if (options.genesisAnchorVerifier) {
    const match = await options.genesisAnchorVerifier(genesis);
    anchors.genesis = { match };
    noteAnchor("앵커의 처음 일정표", match);
    if (match === false)
      problems.push({
        round: 0,
        item: "anchor-genesis",
        message:
          "처음 일정표: 앵커 저장소의 장부와 다릅니다(장부를 다시 시작했습니다).",
      });
  }

  const breathe = breather();
  for (let i = 0; i < records.length; i++) {
    const record = records[i] as RoundRecord;
    const tickets = ticketsByRound[i] ?? [];
    const registrations = registrationsByRound[i] ?? [];
    const round = i + 1;
    const fail = (item: LedgerItem, message: string) =>
      problems.push({ round, item, message });
    const { closesAt, entry } = roundTimes(schedule, round);
    const partial = options.partialRounds?.get(round);
    if (partial) {
      pruned.rounds++;
      pruned.tickets += tickets.length;
      pruned.registrations += registrations.length;
      skipped.push(
        `${round}회차: 지운 회차라 남긴 예측서 ${tickets.length}장·등록 ${registrations.length}개만 포함 증명으로 확인`,
      );
    }

    if (record.v !== recordVersionFor(record.operations))
      fail(
        "chain",
        `모르는 기록 형식 ${record.v}입니다(운영 기록이 있으면 2, 없으면 1).`,
      );
    if (record.round !== round)
      fail(
        "chain",
        `회차 번호가 ${round}번이어야 하는데 ${record.round}번입니다.`,
      );
    if (!equalBytes(record.prev, head))
      fail("chain", "앞 기록 해시와 이어지지 않습니다(장부가 바뀌었습니다).");

    // 0. 열쇠 등록: 정렬, 형식, 처음 보는 열쇠·패스키 번호, 작업 증명(모두 검사, 드물다)
    const regIds = registrations.map(registrationId);
    for (let k = 0; k < registrations.length; k++) {
      const reg = registrations[k] as KeyRegistration;
      const id = regIds[k] as Uint8Array;
      if (k > 0 && compareBytes(regIds[k - 1] as Uint8Array, id) >= 0)
        fail(
          "registration",
          "등록 목록이 id 순서가 아니거나 같은 등록이 두 번 있습니다.",
        );
      const problem = checkRegistration(reg);
      if (problem) {
        fail("registration", `등록 ${short(id)}: ${problem}`);
        continue;
      }
      const who = toHex(entrantId(reg.pub));
      const credential = toHex(reg.credentialId);
      if (keyByEntrant.has(who)) {
        fail("registration", `등록 ${short(id)}: 이미 등록된 열쇠입니다.`);
        continue;
      }
      if (keyByCredential.has(credential)) {
        fail(
          "registration",
          `등록 ${short(id)}: 이미 등록된 패스키 번호입니다.`,
        );
        continue;
      }
      // 국장 열쇠와 우주인 열쇠는 섞지 않는다(docs/36 11-12)
      if (everDirector(ops, reg.pub, reg.credentialId)) {
        fail(
          "registration",
          `등록 ${short(id)}: 국장으로 지정된 열쇠·패스키는 우주인으로 등록할 수 없습니다.`,
        );
        continue;
      }
      const ok = await checkPow(
        record.prev,
        registrationContent(reg),
        reg.nonce,
        entry.registerPowTarget,
        options.powParams ?? POW_PARAMS,
      );
      await breathe();
      if (!ok) {
        // 「작업 증명」 항목은 예측서만 센다. 등록의 작업 증명은 「열쇠 등록」에
        fail("registration", `등록 ${short(id)}: 작업 증명이 맞지 않습니다.`);
        continue;
      }
      keyByEntrant.add(who);
      keyByCredential.add(credential);
      keys.push(reg);
    }
    if (partial) {
      const proven = new Set(
        partial.registrations.flatMap((p) => {
          const reg = checkRegistrationProof(p, record);
          return reg ? [toHex(registrationId(reg))] : [];
        }),
      );
      for (const id of regIds)
        if (!proven.has(toHex(id)))
          fail(
            "registration",
            `등록 ${short(id)}: 기록의 등록 루트에 들어 있다는 증명이 없습니다.`,
          );
    } else {
      if (record.registrationCount !== registrations.length)
        fail(
          "registration",
          `등록 수가 ${registrations.length}인데 기록은 ${record.registrationCount}입니다.`,
        );
      if (!equalBytes(record.registrationRoot, merkleRoot(regIds)))
        fail("registration", "등록 목록으로 만든 머클 루트가 기록과 다릅니다.");
    }

    // 1. 응모권: 판, 회차, 정렬, 등록된 열쇠, 서명, 1인 1장
    const ids = tickets.map(ticketId);
    const entrants = new Set<string>();
    for (let k = 0; k < tickets.length; k++) {
      const t = tickets[k] as Ticket;
      const id = ids[k] as Uint8Array;
      if (t.v !== TICKET_VERSION && t.v !== TICKET_VERSION_QUAL)
        fail("ticket", `예측서 ${short(id)}: 모르는 형식입니다.`);
      if (t.round !== round)
        fail(
          "ticket",
          `예측서 ${short(id)}: 다른 회차(${t.round})의 예측서입니다.`,
        );
      if (k > 0 && compareBytes(ids[k - 1] as Uint8Array, id) >= 0) {
        fail(
          "ticket",
          "예측서 목록이 id 순서가 아니거나 같은 예측서가 두 번 있습니다.",
        );
      }
      const who = toHex(entrantId(t.pub));
      if (entrants.has(who))
        fail(
          "ticket",
          `예측서 ${short(id)}: 같은 열쇠로 이 회차에 두 장을 냈습니다.`,
        );
      entrants.add(who);
      if (!keyByEntrant.has(who))
        fail("ticket", `예측서 ${short(id)}: 등록되지 않은 열쇠입니다.`);
      if (!(await verifyTicketSignature(t, options.webauthnPolicy)))
        fail("ticket", `예측서 ${short(id)}: 서명이 맞지 않습니다.`);
      await breathe();
    }

    // 2. 응모 수와 머클 루트(지운 회차는 남긴 응모권마다 포함 증명)
    if (partial) {
      const proven = new Set(
        partial.tickets.flatMap((p) => {
          const t = checkTicketProof(p, record);
          return t ? [toHex(ticketId(t))] : [];
        }),
      );
      for (const id of ids)
        if (!proven.has(toHex(id)))
          fail(
            "merkle",
            `예측서 ${short(id)}: 기록의 머클 루트에 들어 있다는 증명이 없습니다.`,
          );
    } else {
      if (record.count !== tickets.length)
        fail(
          "merkle",
          `예측 수가 ${tickets.length}인데 기록은 ${record.count}입니다.`,
        );
      if (!equalBytes(record.merkleRoot, merkleRoot(ids)))
        fail("merkle", "예측서 목록으로 만든 머클 루트가 기록과 다릅니다.");
    }

    // 3. drand 회차, 무효 규칙, 서명, 당첨 번호, 등수
    if (record.drandRound !== drandRoundForClose(closesAt))
      fail("drand", "정해진 drand 순번이 아닙니다.");
    const shouldBeVoid = isVoidRound(closesAt, record.rootLoggedAt);
    if (record.void !== shouldBeVoid) {
      fail(
        "void",
        shouldBeVoid
          ? "루트 기록 시각으로는 무효 회차인데 결과를 정했습니다."
          : "무효가 아닌데 무효로 처리했습니다.",
      );
    }
    if (options.rootLogVerifier) {
      if (!(await options.rootLogVerifier(record)))
        fail(
          "seal-time",
          "봉인 시각 증거(기관 토큰)가 이 봉인 값을 담고 있지 않습니다.",
        );
    } else {
      skipped.push(`${round}회차: ${ROOT_LOG_SKIPPED}`);
    }

    let sampleSeed = taggedHash("stardraw/sample/v1", record.merkleRoot, head);
    if (!record.void) {
      const beacon = {
        round: record.drandRound,
        signature: record.drandSignature,
      };
      if (!beaconVerifier(beacon)) fail("drand", "drand 서명이 맞지 않습니다.");
      const randomness = drandRandomness(beacon);
      sampleSeed = taggedHash("stardraw/sample/v1", randomness);
      const draw = drawNumbers(drawSeed(round, randomness));
      if (
        draw.numbers.join() !== record.numbers.join() ||
        draw.bonus !== record.bonus
      ) {
        fail(
          "draw",
          `빛난 별이 규칙대로가 아닙니다(규칙: ${draw.numbers.join(",")} + ${draw.bonus}).`,
        );
      }
      if (partial) {
        // 남긴 응모권만 있으니, 그 응모권마다 등수가 당첨 목록에 실린 자리와 같은지
        for (let k = 0; k < tickets.length; k++) {
          const id = ids[k] as Uint8Array;
          const rank = rankOf(draw, (tickets[k] as Ticket).numbers);
          const listed =
            RANKS.find((r) =>
              record.winners[r].some((w) => equalBytes(w, id)),
            ) ?? null;
          if (rank !== listed)
            fail(
              "draw",
              `${rank ?? listed}등 입상자 목록이 규칙대로가 아닙니다.`,
            );
        }
      } else
        for (const rank of RANKS) {
          const expected = tickets.flatMap((t, k) =>
            rankOf(draw, t.numbers) === rank ? [ids[k] as Uint8Array] : [],
          );
          if (!sameIds(expected, record.winners[rank]))
            fail("draw", `${rank}등 입상자 목록이 규칙대로가 아닙니다.`);
        }
    } else if (RANKS.some((rank) => record.winners[rank].length > 0)) {
      fail("void", "무효 회차에 입상자가 있습니다.");
    }

    // 4. 작업 증명: 내 것·당첨은 전부, 나머지는 표본
    const always = new Set(mine);
    for (const rank of RANKS)
      for (const id of record.winners[rank]) always.add(toHex(id));
    const sample = pickSample(
      sampleSeed,
      tickets.length,
      options.powSample ?? 8,
    );
    for (let k = 0; k < tickets.length; k++) {
      const id = ids[k] as Uint8Array;
      if (!always.has(toHex(id)) && !sample.has(k)) continue;
      const t = tickets[k] as Ticket;
      powChecked++;
      const ok = await checkPow(
        record.prev,
        ticketContent(t),
        t.nonce,
        entry.powTarget,
        options.powParams ?? POW_PARAMS,
      );
      if (!ok) fail("pow", `예측서 ${short(id)}: 작업 증명이 맞지 않습니다.`);
      await breathe();
    }
    const unchecked =
      tickets.length -
      ids.filter((id, k) => always.has(toHex(id)) || sample.has(k)).length;
    powUnchecked += unchecked;
    if (unchecked > 0)
      skipped.push(`${round}회차: 작업 증명 ${unchecked}장(표본 밖)`);

    // 5. 별명: 지난 회차 당첨 응모권, 응모권마다 한 번, 그 열쇠의 서명
    for (let k = 0; k < record.nicknames.length; k++) {
      const n = record.nicknames[k] as Nickname;
      const key = toHex(n.ticketId);
      const label = `별명 ${short(n.ticketId)}`;
      if (
        k > 0 &&
        compareBytes(
          (record.nicknames[k - 1] as Nickname).ticketId,
          n.ticketId,
        ) >= 0
      ) {
        fail(
          "nickname",
          "별명 목록이 예측서 id 순서가 아니거나 한 예측서에 두 번 있습니다.",
        );
      }
      const winner = winnerKeys.get(key);
      if (!winner || winner.round !== n.round || n.round >= round) {
        fail("nickname", `${label}: 지난 회차 입상 예측서가 아닙니다.`);
        continue;
      }
      if (accepted.some((a) => equalBytes(a.ticketId, n.ticketId))) {
        fail("nickname", `${label}: 이미 별명을 남긴 예측서입니다.`);
        continue;
      }
      const problem = checkNickname(n.nickname);
      if (problem) {
        fail("nickname", `${label}: ${problem}`);
        continue;
      }
      if (
        !(await verifyNicknameSignature(n, winner.pub, options.webauthnPolicy))
      ) {
        fail("nickname", `${label}: 서명이 맞지 않습니다.`);
        continue;
      }
      accepted.push(n);
    }
    for (const rank of RANKS) {
      for (const id of record.winners[rank]) {
        const t = tickets[ids.findIndex((x) => equalBytes(x, id))];
        if (t) winnerKeys.set(toHex(id), { round, pub: t.pub });
      }
    }

    const roundSchedule = schedule;
    // 6. 일정 변경(옛 칸)과 운영 기록(국장·관인 서명, 3회차 예고, 취소)
    const opProblems = await applyRecordOps(ops, record, {
      ...(options.webauthnPolicy ? { policy: options.webauthnPolicy } : {}),
      isEntrant: (pub, credentialId) =>
        keyByEntrant.has(toHex(entrantId(pub))) ||
        (credentialId !== null && keyByCredential.has(toHex(credentialId))),
    });
    for (const p of opProblems) fail(p.item, p.message);
    schedule = ops.schedule;

    // 8. 상품 자격: 증서, 같은 회차 같은 자격 두 장 이상 제외, 쓰인 자격 수 ≤ 발급 수(이 기록까지 실린 발급 수)
    const judged = judgeRound(
      ops,
      round,
      closesAt,
      tickets,
      ids,
      record.winners,
    );
    for (const p of judged.problems) fail("qualification", p);
    qualRounds.push(...judged.results);
    countUsed(used, tickets);
    for (const period of ops.periods) {
      const key = toHex(period.id);
      const n = used.get(key)?.size ?? 0;
      // 다시 발급(kind 11)으로 나간 증서도 쓰일 수 있다(옛 증서는 블라인드라 무효로 못 한다, docs/36 11-27)
      const supply = period.issued + period.reissued;
      if (n > supply && !overIssued.has(key)) {
        overIssued.add(key);
        fail(
          "qualification",
          `소속 증서: 기간 ${key.slice(0, 12)}: 예측서에 쓰인 증서 ${n}개가 발급 수 ${period.issued}개와 다시 발급 수 ${period.reissued}개를 더한 것보다 많습니다.`,
        );
      }
    }

    head = recordHash(record);

    // 7. 바깥 앵커(선택)
    if (options.anchorVerifier) {
      const match = await options.anchorVerifier(record, roundSchedule);
      noteAnchor(`${round}회차: 앵커`, match);
      if (match === null) anchorRounds.missing.push(round);
      else if (match === "unreachable") anchorRounds.unreachable.push(round);
      else anchorRounds.compared.push(round);
      if (match === false)
        fail("anchor", "기록 해시가 앵커 저장소의 기록과 다릅니다.");
    }
    options.onRound?.(round, records.length);
    await breathe();
  }

  return {
    problems,
    skipped,
    stopped: false,
    anchors,
    pruned,
    powUnchecked,
    head,
    schedule,
    powChecked,
    keys,
    nicknames: accepted,
    operations: ops,
    qualification: {
      rounds: qualRounds,
      used: Object.fromEntries([...used].map(([key, set]) => [key, set.size])),
    },
  };
}

/** 공개 seed로 n장 중 k장을 고른다(검사기마다 같은 표본) */
export function pickSample(
  seed: Uint8Array,
  n: number,
  k: number,
): Set<number> {
  const picked = new Set<number>();
  if (k >= n) {
    for (let i = 0; i < n; i++) picked.add(i);
    return picked;
  }
  for (let j = 0; picked.size < k; j++) {
    const h = taggedHash(
      "stardraw/sample-pick/v1",
      seed,
      new ByteWriter().u32(j).done(),
    );
    picked.add(new DataView(h.buffer, h.byteOffset, 4).getUint32(0) % n);
  }
  return picked;
}

/** 내 응모권이 그 회차 목록(머클 루트)에 들어 있는지 증명 만들기 */
export function proveMembership(
  tickets: readonly Ticket[],
  mineId: Uint8Array,
) {
  const ids = tickets.map(ticketId);
  const index = ids.findIndex((id) => equalBytes(id, mineId));
  if (index < 0) return null;
  return { index, size: ids.length, proof: inclusionProof(ids, index) };
}

export function verifyMembership(
  mineId: Uint8Array,
  membership: { index: number; size: number; proof: Uint8Array[] },
  root: Uint8Array,
): boolean {
  return verifyInclusion(
    mineId,
    membership.index,
    membership.size,
    membership.proof,
    root,
  );
}

function sameIds(a: readonly Uint8Array[], b: readonly Uint8Array[]): boolean {
  return (
    a.length === b.length &&
    a.every((id, i) => equalBytes(id, b[i] as Uint8Array))
  );
}

function short(id: Uint8Array): string {
  return toHex(id).slice(0, 12);
}
