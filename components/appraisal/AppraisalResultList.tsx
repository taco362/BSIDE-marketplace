import type { CertificateAppraisal } from "@/lib/appraisal-protocol";

const FIELD_LABELS: Record<string, string> = {
  firstPress: "초판 여부",
  releaseYear: "발매 연도",
  label: "레이블",
  catalogNumber: "카탈로그 번호",
  matrix: "매트릭스(런아웃) 번호",
  pressingPlant: "프레싱 공장",
  vinylGrade: "음반 등급",
  coverGrade: "커버 등급",
  inserts: "구성품",
  opinion: "감정 의견",
};

function formatValue(key: string, value: unknown): string {
  if (key === "firstPress") return value === true ? "초판" : value === false ? "초판 아님" : String(value);
  return String(value);
}

/** 감정사 한 명의 감정 결과 (항목 이름은 한국어, 값은 서명된 원문 그대로) */
export function AppraisalResultList({ appraisal }: { appraisal: CertificateAppraisal }) {
  const entries = Object.entries(appraisal.result as Record<string, unknown>);
  return (
    <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-1 text-sm">
      {entries.map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-ink-soft">{FIELD_LABELS[key] ?? key}</dt>
          <dd className="min-w-0 break-words">{formatValue(key, value)}</dd>
        </div>
      ))}
    </dl>
  );
}
