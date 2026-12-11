import { NextResponse } from "next/server";
import * as client from "openid-client";
import { getAuthEnv } from "@/lib/auth/env";
import { getOidcConfig } from "@/lib/auth/oidc";
import { clearSession, readStoredSession } from "@/lib/auth/session";

/**
 * 로그아웃 (RP-initiated logout, docs/architecture.md 10.3)
 * 1. 이 사이트의 로컬 세션 쿠키를 지운다.
 * 2. Keycloak end_session_endpoint로 보내 SSO 세션을 끝낸다 (id_token_hint로 어떤 세션인지 알린다).
 * 3. Keycloak은 같은 SSO 세션에 로그인한 다른 사이트(B)에 back-channel logout을 보낸다.
 * 다른 사이트가 사용자를 몰래 로그아웃시키지 못하도록 POST만 받는다 (SameSite=Lax 쿠키는 다른 사이트의 POST에 실리지 않는다).
 */
export async function POST() {
  const env = getAuthEnv();
  const stored = await readStoredSession();
  await clearSession();
  const home = new URL("/", env.appOrigin);
  if (!stored) return NextResponse.redirect(home, 303);

  try {
    const config = await getOidcConfig();
    const url = client.buildEndSessionUrl(config, {
      id_token_hint: stored.idToken,
      post_logout_redirect_uri: home.toString(),
      client_id: env.clientId,
    });
    return NextResponse.redirect(url, 303);
  } catch (error) {
    // Keycloak에 닿지 못해도 로컬 세션은 이미 지웠다
    console.error("[auth] Keycloak 로그아웃 주소 생성 실패", error);
    return NextResponse.redirect(home, 303);
  }
}
