/**
 * 수 배우기 목록의 단원(docs/23): 묶음 여럿을 한 주제로 모은 것(예: 체스 「오프닝」·「중반」·「종반」).
 * 목록 화면(`StudyHome`)이 단원마다 이름과 무엇을 배우는지 한두 문장을 보이고, 그 묶음들을 늘어놓는다.
 * 단원 사이에 잠금은 없다(docs/standing-rules.md 1절).
 */
export interface StudyUnit {
  id: string;
  /** 단원 이름(탭 글자) */
  title: string;
  /** 이 단원에서 무엇을 배우는지 한두 문장 */
  summary: string;
  /** 단원에 든 묶음 id(배우는 차례) */
  setIds: readonly string[];
}
