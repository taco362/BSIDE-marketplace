import "server-only";

/**
 * 사이트 B(b-signed) 공개 주소 (docs/architecture.md 10.1). 비밀값은 아니지만 실행 환경마다 다르므로 환경 변수로 둔다.
 */
export function getAppraisalOrigin(): string {
  return new URL(process.env.APPRAISAL_ORIGIN || "http://appraisal.localhost:3001").origin;
}
