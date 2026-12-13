import "server-only";

/**
 * 사이트 B(b-signed) 공개 주소 (docs/architecture.md 10.1). 비밀값은 아니지만 실행 환경마다 다르므로 환경 변수로 둔다.
 */
export function getAppraisalOrigin(): string {
  return new URL(process.env.APPRAISAL_ORIGIN || "http://appraisal.localhost:3001").origin;
}

/**
 * A 서버가 B API를 직접 호출할 때 쓰는 주소.
 * 브라우저는 *.localhost를 루프백으로 해석하지만, Windows의 Node DNS 조회는 ENOTFOUND로 실패한다.
 * 그래서 서버 간 호출에서만 *.localhost 호스트를 127.0.0.1로 바꾼다(브라우저용 링크는 getAppraisalOrigin 그대로).
 */
export function getAppraisalServerOrigin(): string {
  const url = new URL(getAppraisalOrigin());
  if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) url.hostname = "127.0.0.1";
  return url.origin;
}
