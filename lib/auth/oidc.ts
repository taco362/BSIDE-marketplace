import "server-only";

/**
 * Keycloak OIDC 설정 (docs/architecture.md 10.3)
 * discovery 결과(엔드포인트, JWKS 주소)는 서버 프로세스에서 한 번만 받아 재사용한다. 실패하면 다음 요청에서 다시 시도한다.
 */
import * as client from "openid-client";
import { getAuthEnv } from "./env";

/** 로그인 진행 중 값(PKCE verifier·state·nonce·돌아갈 경로)을 담는 암호화 쿠키 */
export const OIDC_COOKIE = "bside_market_oidc";
export const OIDC_MAX_AGE_SECONDS = 10 * 60;

export interface PendingLogin {
  codeVerifier: string;
  state: string;
  nonce: string;
  returnTo: string;
}

let configPromise: Promise<client.Configuration> | null = null;

export function getOidcConfig(): Promise<client.Configuration> {
  if (!configPromise) {
    const env = getAuthEnv();
    configPromise = client
      .discovery(
        new URL(env.issuer),
        env.clientId,
        undefined,
        client.ClientSecretPost(env.clientSecret),
        // 시연 환경의 Keycloak은 http(localhost)로 실행한다
        env.issuer.startsWith("http://") ? { execute: [client.allowInsecureRequests] } : undefined,
      )
      .catch((error) => {
        configPromise = null;
        throw error;
      });
  }
  return configPromise;
}

/** 로그인 콜백 주소. Keycloak client의 redirect URI와 정확히 같아야 한다 */
export function callbackUrl(): string {
  return `${getAuthEnv().appOrigin}/api/auth/callback`;
}
