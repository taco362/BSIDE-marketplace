import "server-only";

/**
 * b-signed에서 NFT의 공동 감정 인증서를 가져온다 (docs/architecture.md 10.5)
 * 여기서는 형식만 대략 확인하고, 서명 검증은 브라우저에서 한다(구매자가 직접 검증).
 * b-signed가 꺼져 있거나 느려도 토큰 페이지의 다른 내용은 그대로 보이도록, 실패하면 안내 상태를 돌려준다.
 */
import type { Certificate } from "@/lib/appraisal-protocol";
import { getAppraisalServerOrigin } from "@/lib/config/appraisal";
import { DEPLOYMENT } from "@/lib/contracts";

export type CertificateLookup =
  | { status: "ok"; certificates: Certificate[] }
  | { status: "unavailable"; message: string };

const TIMEOUT_MS = 4000;

export async function getCertificatesForToken(tokenId: number): Promise<CertificateLookup> {
  const query = new URLSearchParams({
    chainId: String(DEPLOYMENT.chainId),
    nftContract: DEPLOYMENT.contracts.BSideNFT.address.toLowerCase(),
    tokenId: String(tokenId),
  });
  try {
    const response = await fetch(`${getAppraisalServerOrigin()}/api/certificates?${query}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return { status: "unavailable", message: `b-signed가 인증서 조회에 실패했습니다 (HTTP ${response.status}).` };
    const body = (await response.json()) as { certificates?: unknown };
    if (!Array.isArray(body.certificates)) return { status: "unavailable", message: "b-signed 응답 형식이 올바르지 않습니다." };
    const certificates = body.certificates.filter(
      (c): c is Certificate => typeof c === "object" && c !== null && Array.isArray((c as Certificate).appraisals),
    );
    return { status: "ok", certificates };
  } catch (error) {
    console.error("[appraisal] 인증서 조회 실패", error);
    return { status: "unavailable", message: "b-signed에 연결할 수 없어 감정 인증서를 불러오지 못했습니다." };
  }
}
