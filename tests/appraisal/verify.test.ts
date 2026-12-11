import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import type { Certificate, TrustedAppraiser } from "../../lib/appraisal-protocol";
import { tamperCertificate, verifyCertificateForToken } from "../../lib/appraisal/verify";

const file = JSON.parse(readFileSync(path.join(__dirname, "vectors", "appraisal-v1.json"), "utf8")) as {
  appraisers: { appraiserId: string; publicKey: string; pop: string }[];
  certificate: Certificate;
};
const cert = file.certificate;
const trusted: TrustedAppraiser[] = file.appraisers.map(({ appraiserId, publicKey, pop }) => ({ appraiserId, publicKey, pop }));
const target = { chainId: cert.chainId, nftContract: "0xA0e39Cf8fc00b4Bd7C383a38d90801a41f936348", tokenId: cert.tokenId };

describe("verifyCertificateForToken", () => {
  it("이 페이지 NFT의 인증서면 통과 (컨트랙트 주소 대소문자 무관)", () => {
    assert.deepEqual(verifyCertificateForToken(cert, trusted, target), { ok: true });
  });

  it("다른 NFT 페이지에서는 거부", () => {
    const result = verifyCertificateForToken(cert, trusted, { ...target, tokenId: cert.tokenId + 1 });
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.reason, /다른 NFT/);
  });

  it("다른 체인·컨트랙트면 거부", () => {
    assert.equal(verifyCertificateForToken(cert, trusted, { ...target, chainId: 1 }).ok, false);
    assert.equal(verifyCertificateForToken(cert, trusted, { ...target, nftContract: "0x0000000000000000000000000000000000000001" }).ok, false);
  });

  it("신뢰 목록에 없는 감정사면 거부 (인증서 안의 공개키는 믿지 않음)", () => {
    const result = verifyCertificateForToken(cert, trusted.slice(1), target);
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.reason, /신뢰 목록/);
  });

  it("인증서 발급 전에 폐기된 키면 거부, 발급 후 폐기면 통과", () => {
    const issued = Date.parse(cert.issuedAt);
    const before = trusted.map((t, i) => (i === 0 ? { ...t, revokedAt: new Date(issued - 1000).toISOString() } : t));
    const after = trusted.map((t, i) => (i === 0 ? { ...t, revokedAt: new Date(issued + 1000).toISOString() } : t));
    assert.equal(verifyCertificateForToken(cert, before, target).ok, false);
    assert.equal(verifyCertificateForToken(cert, after, target).ok, true);
  });
});

describe("tamperCertificate (변조 시연)", () => {
  it("결과 변조(초판 여부 뒤집기) + ID 재계산 → 집계 서명(페어링) 검증에서 실패", () => {
    const tampered = tamperCertificate(cert, "result");
    assert.notEqual(tampered.certificateId, cert.certificateId);
    const result = verifyCertificateForToken(tampered, trusted, target);
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.reason, /집계 서명 검증에 실패/);
  });

  it("다른 NFT로 재사용 + ID 재계산 → 그 NFT 페이지에서도 페어링 검증 실패", () => {
    const tampered = tamperCertificate(cert, "token");
    const result = verifyCertificateForToken(tampered, trusted, { ...target, tokenId: cert.tokenId + 1 });
    assert.equal(result.ok, false);
    assert.match(result.ok ? "" : result.reason, /집계 서명 검증에 실패/);
  });

  it("원본 인증서는 바뀌지 않는다", () => {
    const before = JSON.stringify(cert);
    tamperCertificate(cert, "result");
    tamperCertificate(cert, "token");
    assert.equal(JSON.stringify(cert), before);
  });
});
