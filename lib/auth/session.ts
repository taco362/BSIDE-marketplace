import "server-only";

/**
 * 사이트 A 로컬 세션 (docs/architecture.md 10.3)
 * - 세션 쿠키: 로그인 정보 + ID 토큰(로그아웃 때 id_token_hint로 사용)
 * - 토큰 쿠키: 사용자 Access 토큰(사이트 B API 호출용). 쿠키 하나의 크기 제한(4KB) 때문에 나눈다.
 * 두 쿠키 모두 암호화한 HttpOnly 쿠키이며, 수명은 30분이다.
 * 쿠키를 쓰고 지우는 함수는 Route Handler에서만 호출한다 (Server Component 렌더링 중에는 쿠키를 바꿀 수 없다).
 */
import { cookies } from "next/headers";
import { decodeJwt } from "jose";
import { readRealmRoles, readWalletClaim, type AccountSession } from "@/lib/domain/auth";
import { getAuthEnv } from "./env";
import { isSidRevoked } from "./revoked";
import { seal, unseal } from "./seal";

export const SESSION_MAX_AGE_SECONDS = 30 * 60;
export const SESSION_COOKIE = "bside_market_session";
export const TOKEN_COOKIE = "bside_market_token";

interface StoredSession extends AccountSession {
  idToken: string;
}

export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: getAuthEnv().appOrigin.startsWith("https://"),
    maxAge,
  };
}

/** 토큰 응답에서 세션을 만들어 쿠키에 저장한다 (로그인 콜백) */
export async function createSession(tokens: {
  id_token?: string;
  access_token: string;
  claims(): Record<string, unknown> | undefined;
}): Promise<AccountSession> {
  const idClaims = tokens.claims();
  if (!idClaims || !tokens.id_token) throw new Error("ID 토큰이 없습니다.");
  const sub = idClaims.sub;
  const sid = idClaims.sid;
  if (typeof sub !== "string" || typeof sid !== "string") throw new Error("ID 토큰에 sub 또는 sid가 없습니다.");

  // 역할은 Access 토큰(realm_access)에 들어 있다. 토큰 엔드포인트에서 직접 받은 값이다
  const accessClaims = decodeJwt(tokens.access_token);
  const username = typeof idClaims.preferred_username === "string" ? idClaims.preferred_username : sub;
  const session: AccountSession = {
    sub,
    sid,
    username,
    name: typeof idClaims.name === "string" && idClaims.name ? idClaims.name : username,
    roles: readRealmRoles(accessClaims),
    wallet: readWalletClaim(idClaims.wallet_address),
    expiresAt: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const stored: StoredSession = { ...session, idToken: tokens.id_token };

  const store = await cookies();
  store.set(SESSION_COOKIE, await seal("session", { ...stored }, SESSION_MAX_AGE_SECONDS), cookieOptions(SESSION_MAX_AGE_SECONDS));
  store.set(
    TOKEN_COOKIE,
    await seal("token", { accessToken: tokens.access_token, sid }, SESSION_MAX_AGE_SECONDS),
    cookieOptions(SESSION_MAX_AGE_SECONDS),
  );
  return session;
}

/** 쿠키의 세션. 없거나, 만료됐거나, back-channel logout으로 종료된 세션이면 null */
export async function readStoredSession(): Promise<StoredSession | null> {
  const stored = await unseal<StoredSession>("session", (await cookies()).get(SESSION_COOKIE)?.value);
  if (!stored || isSidRevoked(stored.sid)) return null;
  return stored;
}

/** 사이트 B API 호출에 쓸 사용자 Access 토큰 (세션과 같은 sid일 때만) */
export async function readAccessToken(sid: string): Promise<string | null> {
  const token = await unseal<{ accessToken: string; sid: string }>("token", (await cookies()).get(TOKEN_COOKIE)?.value);
  if (!token || token.sid !== sid || isSidRevoked(sid)) return null;
  return token.accessToken;
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(TOKEN_COOKIE);
}

/** 화면과 권한 확인용: 토큰 원문을 뺀 로그인 정보 */
export function toAccountSession(stored: StoredSession): AccountSession {
  const { sub, sid, username, name, roles, wallet, expiresAt } = stored;
  return { sub, sid, username, name, roles, wallet, expiresAt };
}
