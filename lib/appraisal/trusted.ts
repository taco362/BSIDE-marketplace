/**
 * 사이트 A가 믿는 감정사 공개키 목록 (proposal.md D18, docs/architecture.md 10.5)
 * 인증서 안에 들어 있는 공개키는 믿지 않는다. b-signed에서 승인된 감정사 목록을 내보내 이 저장소에 고정한다
 * (`npm run appraisers:export`). 폐기된 키도 빼지 않고 revokedAt과 함께 둔다(발급 전 폐기된 키면 검증 실패).
 */
import type { TrustedAppraiser } from "@/lib/appraisal-protocol";
import data from "./trustedAppraisers.json";

export interface TrustedAppraiserEntry extends TrustedAppraiser {
  name: string;
}

export interface TrustedAppraiserFile {
  /** 내보낸 시각 (ISO 8601). 아직 내보내지 않았으면 null */
  exportedAt: string | null;
  source: string;
  appraisers: TrustedAppraiserEntry[];
}

export const TRUSTED_APPRAISERS: TrustedAppraiserFile = data as TrustedAppraiserFile;
