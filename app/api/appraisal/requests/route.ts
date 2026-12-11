import { NextResponse, type NextRequest } from "next/server";
import { AppraisalRequestError, createAppraisalRequest } from "@/lib/appraisal/requests";
import { authErrorResponse, requireRole } from "@/lib/auth/guard";
import { readAccessToken } from "@/lib/auth/session";
import { getMarketReader } from "@/lib/data";
import { isSameAddress } from "@/lib/domain/format";

/**
 * 공동 감정 신청 (proposal.md D18, docs/architecture.md 10.5)
 * 요청: { tokenId } → b-signed POST /api/requests 결과 { requestId, status, url }
 * 조건: member 역할, 연동된 지갑, 그 지갑이 NFT의 현재 소유자(판매 등록 중이 아님). 최종 확인은 b-signed가 체인을 다시 조회해 한다.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await requireRole("member");
    const body = (await request.json().catch(() => null)) as { tokenId?: unknown } | null;
    const tokenId = Number(body?.tokenId);
    if (!Number.isSafeInteger(tokenId) || tokenId <= 0) return NextResponse.json({ error: "NFT 번호가 올바르지 않습니다." }, { status: 400 });
    if (!session.wallet) return NextResponse.json({ error: "먼저 지갑을 연동하세요." }, { status: 403 });

    const token = await getMarketReader().getToken(tokenId);
    if (!token) return NextResponse.json({ error: `NFT #${tokenId}이(가) 없습니다.` }, { status: 400 });
    if (token.inEscrow) return NextResponse.json({ error: "판매 등록 중인 NFT는 감정을 신청할 수 없습니다. 등록을 취소한 뒤 신청하세요." }, { status: 403 });
    if (!isSameAddress(token.owner, session.wallet)) {
      return NextResponse.json({ error: "연동된 지갑이 가진 NFT만 감정을 신청할 수 있습니다." }, { status: 403 });
    }

    const accessToken = await readAccessToken(session.sid);
    if (!accessToken) return NextResponse.json({ error: "로그인이 만료되었습니다. 다시 로그인하세요." }, { status: 401 });
    return NextResponse.json(await createAppraisalRequest(accessToken, tokenId), { status: 201 });
  } catch (error) {
    const response = authErrorResponse(error);
    if (response) return response;
    if (error instanceof AppraisalRequestError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[appraisal] 감정 신청 처리 실패", error);
    return NextResponse.json({ error: "감정 신청을 처리하지 못했습니다." }, { status: 500 });
  }
}
