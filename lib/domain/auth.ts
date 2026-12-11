/**
 * 계정 로그인(Keycloak SSO) 공용 타입과 순수 함수 (docs/architecture.md 10.3, proposal.md D17)
 * 서버·클라이언트 공용. 외부 의존 없음.
 */

/** Keycloak realm role (D17). 이 목록에 없는 역할은 무시한다 */
export const ACCOUNT_ROLES = ["member", "appraiser", "appraisal-admin"] as const;
export type AccountRole = (typeof ACCOUNT_ROLES)[number];

export const ROLE_LABELS: Record<AccountRole, string> = {
  member: "회원",
  appraiser: "감정사",
  "appraisal-admin": "감정 관리자",
};

/** 화면과 서버 권한 확인에 쓰는 로그인 정보. 토큰 원문은 들어가지 않는다 */
export interface AccountSession {
  /** Keycloak 사용자 ID */
  sub: string;
  /** Keycloak SSO 세션 ID. 두 사이트가 같은 값을 보면 같은 SSO 세션이다 */
  sid: string;
  /** 아이디 (preferred_username) */
  username: string;
  /** 표시 이름 */
  name: string;
  roles: AccountRole[];
  /** 연동된 지갑 주소 (소문자). 연동 전이면 null */
  wallet: string | null;
  /** 로컬 세션 만료 시각 (unix 초) */
  expiresAt: number;
}

/** Access 토큰의 realm_access.roles에서 알려진 역할만 골라낸다 */
export function readRealmRoles(claims: unknown): AccountRole[] {
  if (typeof claims !== "object" || claims === null) return [];
  const access = (claims as { realm_access?: unknown }).realm_access;
  if (typeof access !== "object" || access === null) return [];
  const roles = (access as { roles?: unknown }).roles;
  if (!Array.isArray(roles)) return [];
  return ACCOUNT_ROLES.filter((role) => roles.includes(role));
}

export function hasRole(session: Pick<AccountSession, "roles">, role: AccountRole): boolean {
  return session.roles.includes(role);
}

/** 지갑 주소 claim 정규화: 형식이 맞으면 소문자, 아니면 null */
export function readWalletClaim(value: unknown): string | null {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value) ? value.toLowerCase() : null;
}

/**
 * 로그인 후 돌아갈 경로. 같은 사이트의 상대 경로만 허용한다 (오픈 리다이렉트 방지).
 * "//evil.com", "/\evil.com", "https://…" 같은 값은 기본 경로로 바꾼다.
 */
export function safeReturnTo(value: unknown, fallback = "/appraisal"): string {
  if (typeof value !== "string" || value.length > 512) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  return value;
}
