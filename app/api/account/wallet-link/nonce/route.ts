import { NextResponse, type NextRequest } from "next/server";
import { authErrorResponse, requireRole } from "@/lib/auth/guard";
import { issueWalletLinkNonce } from "@/lib/auth/walletLink";
import { buildWalletLinkMessage, isWalletAddress } from "@/lib/domain/walletLink";

/**
 * 계정-지갑 연동 1단계: 일회용 nonce 발급 (D17, docs/architecture.md 10.4)
 * 요청: { wallet } → 응답: { message, expiresAt } (사용자가 MetaMask로 서명할 문장)
 */
export async function POST(request: NextRequest) {
  try {
    const session = await requireRole("member");
    const body = (await request.json().catch(() => null)) as { wallet?: unknown } | null;
    if (!isWalletAddress(body?.wallet)) return NextResponse.json({ error: "지갑 주소 형식이 올바르지 않습니다." }, { status: 400 });
    const fields = await issueWalletLinkNonce(session, body.wallet);
    return NextResponse.json({ message: buildWalletLinkMessage(fields), expiresAt: fields.expiresAt });
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;
    console.error("[wallet-link] nonce 발급 실패", error);
    return NextResponse.json({ error: "연동 요청을 만들지 못했습니다." }, { status: 500 });
  }
}
