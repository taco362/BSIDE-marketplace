import "server-only";

/**
 * b-signed에 공동 감정을 신청한다 (proposal.md D18, docs/architecture.md 10.5, site-b-brief.md 4장 B3)
 * 로그인한 사용자의 Access 토큰(aud에 bside-appraisal 포함)을 Bearer로 보낸다.
 * b-signed는 토큰과 체인 소유자를 직접 다시 확인한다(A를 믿지 않음).
 */
import { getAppraisalOrigin, getAppraisalServerOrigin } from "@/lib/config/appraisal";
import { DEPLOYMENT } from "@/lib/contracts";

export class AppraisalRequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface CreatedAppraisalRequest {
  requestId: string;
  status: string;
  /** b-signed의 신청 화면 주소 */
  url: string;
}

export async function createAppraisalRequest(accessToken: string, tokenId: number): Promise<CreatedAppraisalRequest> {
  let response: Response;
  try {
    response = await fetch(`${getAppraisalServerOrigin()}/api/requests`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        chainId: DEPLOYMENT.chainId,
        nftContract: DEPLOYMENT.contracts.BSideNFT.address.toLowerCase(),
        tokenId,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("[appraisal] b-signed 감정 신청 요청 실패", error);
    throw new AppraisalRequestError(502, "b-signed에 연결할 수 없습니다. b-signed가 실행 중인지 확인하세요.");
  }
  const body = (await response.json().catch(() => null)) as (Partial<CreatedAppraisalRequest> & { error?: string }) | null;
  if (response.status !== 201 || !body?.requestId) {
    throw new AppraisalRequestError(response.status === 201 ? 502 : response.status, body?.error ?? `b-signed가 신청을 거부했습니다 (HTTP ${response.status}).`);
  }
  return { requestId: body.requestId, status: body.status ?? "open", url: body.url ?? `${getAppraisalOrigin()}/requests/${body.requestId}` };
}
