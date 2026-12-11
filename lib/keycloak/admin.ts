import "server-only";

/**
 * Keycloak Admin REST API (docs/architecture.md 10.2·10.4)
 * 사이트 A client의 service account(realm-management: view-users, manage-users)로 wallet_address 속성만 다룬다.
 * 이 속성은 User Profile 설정상 사용자가 직접 수정할 수 없고, 이 모듈만 기록한다.
 */
import * as client from "openid-client";
import { getAuthEnv } from "@/lib/auth/env";
import { getOidcConfig } from "@/lib/auth/oidc";

export class KeycloakAdminError extends Error {}

interface UserRepresentation {
  id: string;
  attributes?: Record<string, string[]>;
  [key: string]: unknown;
}

let cached: { token: string; expiresAt: number } | null = null;

async function serviceToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.expiresAt - 30 > now) return cached.token;
  const tokens = await client.clientCredentialsGrant(await getOidcConfig());
  cached = { token: tokens.access_token, expiresAt: now + (tokens.expires_in ?? 60) };
  return tokens.access_token;
}

/** 예: http://localhost:8080/realms/bside → http://localhost:8080/admin/realms/bside */
function adminBase(): string {
  const issuer = getAuthEnv().issuer.replace(/\/$/, "");
  return issuer.replace("/realms/", "/admin/realms/");
}

async function adminFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${adminBase()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await serviceToken()}`, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new KeycloakAdminError(`Keycloak Admin API ${init.method ?? "GET"} ${path} 실패 (HTTP ${response.status})`);
  return response;
}

/** 이 지갑이 연동된 사용자 ID 목록 */
export async function findUserIdsByWallet(wallet: string): Promise<string[]> {
  const query = new URLSearchParams({ q: `wallet_address:${wallet}`, exact: "true", briefRepresentation: "false" });
  const users = (await (await adminFetch(`/users?${query}`)).json()) as UserRepresentation[];
  // 검색 결과를 속성 값으로 한 번 더 확인한다
  return users.filter((user) => user.attributes?.wallet_address?.includes(wallet)).map((user) => user.id);
}

/** 사용자의 wallet_address 속성을 기록한다 (다른 속성은 그대로 둔다) */
export async function setUserWallet(userId: string, wallet: string): Promise<void> {
  const path = `/users/${encodeURIComponent(userId)}`;
  const user = (await (await adminFetch(path)).json()) as UserRepresentation;
  await adminFetch(path, {
    method: "PUT",
    body: JSON.stringify({ ...user, attributes: { ...user.attributes, wallet_address: [wallet] } }),
  });
}
