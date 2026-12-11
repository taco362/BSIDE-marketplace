import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import * as client from "openid-client";
import { OIDC_COOKIE, OIDC_MAX_AGE_SECONDS, callbackUrl, getOidcConfig } from "@/lib/auth/oidc";
import { cookieOptions } from "@/lib/auth/session";
import { seal } from "@/lib/auth/seal";
import { safeReturnTo } from "@/lib/domain/auth";

/**
 * 로그인 시작 (OIDC Authorization Code + PKCE, docs/architecture.md 10.3)
 * PKCE verifier·state·nonce를 암호화 쿠키에 두고 Keycloak 로그인 화면으로 보낸다.
 * Keycloak SSO 세션이 이미 있으면(다른 사이트에서 로그인) Keycloak은 입력 없이 바로 콜백으로 돌려보낸다.
 */
export async function GET(request: NextRequest) {
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  let config: client.Configuration;
  try {
    config = await getOidcConfig();
  } catch (error) {
    console.error("[auth] Keycloak 설정 조회 실패", error);
    return NextResponse.redirect(new URL("/auth/error?reason=unavailable", request.nextUrl));
  }

  const codeVerifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();
  (await cookies()).set(
    OIDC_COOKIE,
    await seal("oidc", { codeVerifier, state, nonce, returnTo }, OIDC_MAX_AGE_SECONDS),
    cookieOptions(OIDC_MAX_AGE_SECONDS),
  );

  const url = client.buildAuthorizationUrl(config, {
    redirect_uri: callbackUrl(),
    scope: "openid profile email",
    code_challenge: await client.calculatePKCECodeChallenge(codeVerifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  return NextResponse.redirect(url);
}
