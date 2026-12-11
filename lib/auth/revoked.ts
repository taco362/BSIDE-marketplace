import "server-only";

/**
 * back-channel logout으로 종료된 Keycloak 세션(sid) 목록 (docs/architecture.md 10.3)
 * 사이트 A는 DB가 없으므로 서버 메모리에 둔다. 서버를 재시작하면 지워지며, 그 피해는 로컬 세션 수명으로 제한한다.
 * 개발 서버가 모듈을 다시 불러와도 목록이 유지되도록 globalThis에 둔다.
 */
const store = globalThis as typeof globalThis & { __bsideRevokedSids?: Map<string, number> };
const revoked = (store.__bsideRevokedSids ??= new Map<string, number>());

function prune(nowSeconds: number): void {
  for (const [sid, until] of revoked) if (until <= nowSeconds) revoked.delete(sid);
}

/** until(unix 초)까지 이 sid의 로컬 세션을 무효로 본다 */
export function revokeSid(sid: string, until: number): void {
  prune(Math.floor(Date.now() / 1000));
  revoked.set(sid, Math.max(until, revoked.get(sid) ?? 0));
}

export function isSidRevoked(sid: string): boolean {
  const until = revoked.get(sid);
  return until !== undefined && until > Math.floor(Date.now() / 1000);
}
