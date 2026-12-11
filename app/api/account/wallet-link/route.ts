import { NextResponse, type NextRequest } from "next/server";
import { authErrorResponse, requireRole } from "@/lib/auth/guard";
import { WalletLinkError, verifyWalletLink } from "@/lib/auth/walletLink";
import { findUserIdsByWallet, setUserWallet } from "@/lib/keycloak/admin";

/**
 * 계정-지갑 연동 2단계: 서명 확인 후 Keycloak 사용자 속성 wallet_address 기록 (D17, docs/architecture.md 10.4)
 * 요청: { signature } → 응답: { wallet }
 * 기록 후 토큰에 새 지갑 주소가 들어가도록 브라우저가 다시 로그인한다 (SSO 세션이 있어 입력 없음).
 */
export async function POST(request: NextRequest) {
  try {
    const session = await requireRole("member");
    const body = (await request.json().catch(() => null)) as { signature?: unknown } | null;
    const wallet = await verifyWalletLink(session, body?.signature);

    const owners = await findUserIdsByWallet(wallet);
    if (owners.some((id) => id !== session.sub)) {
      return NextResponse.json({ error: "이 지갑은 이미 다른 계정에 연동되어 있습니다." }, { status: 409 });
    }
    await setUserWallet(session.sub, wallet);
    return NextResponse.json({ wallet });
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;
    if (error instanceof WalletLinkError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[wallet-link] 연동 실패", error);
    return NextResponse.json({ error: "Keycloak에 연동 정보를 기록하지 못했습니다. 잠시 후 다시 시도하세요." }, { status: 502 });
  }
}
