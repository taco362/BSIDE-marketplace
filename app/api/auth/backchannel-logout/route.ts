import { NextResponse, type NextRequest } from "next/server";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { getAuthEnv } from "@/lib/auth/env";
import { getOidcConfig } from "@/lib/auth/oidc";
import { revokeSid } from "@/lib/auth/revoked";
import { SESSION_MAX_AGE_SECONDS } from "@/lib/auth/session";

const BACKCHANNEL_EVENT = "http://schemas.openid.net/event/backchannel-logout";
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

/**
 * Back-Channel Logout 수신 (OpenID Connect Back-Channel Logout 1.0, docs/architecture.md 10.3)
 * 다른 사이트에서 로그아웃하면 Keycloak이 이 주소로 logout_token(서명된 JWT)을 보낸다.
 * 서명·발급자·대상·이벤트를 확인한 뒤 그 sid의 로컬 세션을 무효로 표시한다.
 * 이 요청에는 사용자 쿠키가 없으므로 쿠키를 지우지 않고, 다음 요청에서 세션을 거부한다.
 */
export async function POST(request: NextRequest) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const form = await request.formData();
    const logoutToken = form.get("logout_token");
    if (typeof logoutToken !== "string") return NextResponse.json({ error: "logout_token이 없습니다." }, { status: 400, headers });

    const meta = (await getOidcConfig()).serverMetadata();
    if (!meta.jwks_uri) throw new Error("JWKS 주소가 없습니다.");
    jwks ??= createRemoteJWKSet(new URL(meta.jwks_uri));
    const { payload } = await jwtVerify(logoutToken, jwks, {
      issuer: meta.issuer,
      audience: getAuthEnv().clientId,
      maxTokenAge: "5m",
    });
    const events = payload.events as Record<string, unknown> | undefined;
    if (typeof events?.[BACKCHANNEL_EVENT] !== "object") throw new Error("logout 이벤트가 아닙니다.");
    if ("nonce" in payload) throw new Error("logout_token에 nonce가 있으면 안 됩니다.");
    if (typeof payload.sid !== "string") throw new Error("sid가 없습니다.");

    revokeSid(payload.sid, Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS);
    console.info(`[auth] back-channel logout: sid ${payload.sid.slice(0, 8)}… 세션 종료`);
    return new NextResponse(null, { status: 200, headers });
  } catch (error) {
    console.error("[auth] back-channel logout 거부", error);
    return NextResponse.json({ error: "logout_token을 확인할 수 없습니다." }, { status: 400, headers });
  }
}
