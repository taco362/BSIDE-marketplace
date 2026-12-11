import { CertificateView } from "@/components/appraisal/CertificateView";
import { TRUSTED_APPRAISERS } from "@/lib/appraisal/trusted";
import { getAppraisalOrigin } from "@/lib/config/appraisal";
import { DEPLOYMENT } from "@/lib/contracts";
import { getCertificatesForToken } from "@/lib/data/appraisal/certificates";

/**
 * 토큰 페이지의 공동 감정 인증서 (proposal.md D18, docs/architecture.md 10.5)
 * 인증서는 b-signed에서 가져오고, 검증은 브라우저(CertificateView)에서 한다. 로그인 없이 누구나 볼 수 있다.
 */
export async function AppraisalSection({ tokenId, holder }: { tokenId: number; holder: string | null }) {
  const lookup = await getCertificatesForToken(tokenId);
  if (lookup.status === "unavailable") return <p className="notice-warn">{lookup.message}</p>;
  if (lookup.certificates.length === 0) {
    return <p className="text-sm text-ink-soft">이 NFT의 공동 감정 인증서가 없습니다.</p>;
  }
  const target = { chainId: DEPLOYMENT.chainId, nftContract: DEPLOYMENT.contracts.BSideNFT.address, tokenId };
  return (
    <div className="flex flex-col gap-4">
      {TRUSTED_APPRAISERS.appraisers.length === 0 && (
        <p className="notice-warn">신뢰 감정사 목록이 아직 비어 있어, 어떤 인증서도 검증을 통과하지 않습니다.</p>
      )}
      {lookup.certificates.map((certificate) => (
        <CertificateView
          key={certificate.certificateId}
          certificate={certificate}
          trusted={TRUSTED_APPRAISERS.appraisers}
          target={target}
          holder={holder}
          appraisalOrigin={getAppraisalOrigin()}
        />
      ))}
    </div>
  );
}
