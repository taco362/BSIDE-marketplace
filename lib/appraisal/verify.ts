/**
 * 사이트 A의 감정 인증서 검증 (proposal.md D18, docs/architecture.md 10.5)
 * 서버·브라우저 공용 순수 함수. 암호 검증은 사이트 B와 같은 lib/appraisal-protocol을 쓰고,
 * A는 "이 페이지의 NFT에 대한 인증서인가"를 추가로 확인한다.
 */
import {
  ROLES,
  computeCertificateId,
  verifyCertificate,
  type Certificate,
  type TrustedAppraiser,
  type VerifyResult,
} from "@/lib/appraisal-protocol";

export interface CertificateTarget {
  chainId: number;
  /** 대소문자 무관 (비교할 때 소문자로 바꾼다) */
  nftContract: string;
  tokenId: number;
}

/** 대상 NFT 확인 → B와 같은 서명·신뢰 목록·집계 서명 검증 */
export function verifyCertificateForToken(cert: Certificate, trusted: TrustedAppraiser[], target: CertificateTarget): VerifyResult {
  if (cert.chainId !== target.chainId || cert.nftContract !== target.nftContract.toLowerCase()) {
    return { ok: false, reason: "이 사이트의 NFT 컨트랙트에 대한 인증서가 아닙니다" };
  }
  if (cert.tokenId !== target.tokenId) {
    return { ok: false, reason: `다른 NFT(#${cert.tokenId})의 인증서입니다` };
  }
  return verifyCertificate(cert, trusted);
}

/**
 * 변조 시연 (화면 사본만 바꾼다. 저장된 인증서는 그대로다)
 * - result: 초판 여부를 뒤집는다 (재판을 초판으로 속이는 상황)
 * - token: 다른 NFT 번호로 바꾼다 (이 인증서를 다른 LP에 재사용하는 상황)
 * 공격자는 해시인 certificateId를 얼마든지 다시 계산할 수 있으므로 ID도 다시 계산한다.
 * 따라서 실패는 해시 비교가 아니라 BLS 집계 서명(페어링) 검증에서 일어난다.
 */
export type TamperKind = "result" | "token";

export function tamperCertificate(cert: Certificate, kind: TamperKind): Certificate {
  const copy = JSON.parse(JSON.stringify(cert)) as Certificate;
  if (kind === "result") {
    const release = copy.appraisals.find((a) => a.role === ROLES[0]);
    const result = release?.result as { firstPress?: boolean } | undefined;
    if (result && typeof result.firstPress === "boolean") result.firstPress = !result.firstPress;
  } else {
    copy.tokenId = cert.tokenId + 1;
  }
  const { certificateId: _ignored, ...body } = copy;
  void _ignored;
  return { ...copy, certificateId: computeCertificateId(body) };
}
