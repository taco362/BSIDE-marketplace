/**
 * 사이트 B(b-signed)와 공유하는 BLS 감정 프로토콜 테스트 벡터 확인 (docs/architecture.md 10.5)
 * lib/appraisal-protocol/은 B에서 그대로 복사한 코드다. B가 만든 벡터 파일만으로 A에서도 같은 값이 나와야 한다.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { hexToBytes } from "@noble/hashes/utils.js";
import {
  aggregateSignatures,
  buildAppraisalMessage,
  computeCertificateId,
  getPublicKey,
  popProve,
  sign,
  verifyCertificate,
  type Certificate,
  type Role,
} from "../../lib/appraisal-protocol";

interface VectorFile {
  appraisers: { appraiserId: string; secretKey: string; publicKey: string; pop: string }[];
  request: { chainId: number; nftContract: string; tokenId: number; requestId: string };
  appraisals: { role: Role; appraiserId: string; publicKey: string; signedAt: string; result: object; message: string; signature: string }[];
  aggregateSignature: string;
  certificateId: string;
  certificate: Certificate;
}

const file = JSON.parse(readFileSync(path.join(__dirname, "vectors", "appraisal-v1.json"), "utf8")) as VectorFile;
const trusted = file.appraisers.map(({ appraiserId, publicKey, pop }) => ({ appraiserId, publicKey, pop }));

describe("감정 프로토콜 벡터 appraisal-v1 (B와 같은 값)", () => {
  it("고정 개인키 3개 → 공개키·PoP", () => {
    for (const a of file.appraisers) {
      const sk = hexToBytes(a.secretKey);
      assert.equal(getPublicKey(sk), a.publicKey, a.appraiserId);
      assert.equal(popProve(sk), a.pop, a.appraiserId);
    }
  });

  it("메시지 문자열과 개별 서명", () => {
    for (const a of file.appraisals) {
      const message = buildAppraisalMessage({ ...file.request, role: a.role, appraiserId: a.appraiserId, publicKey: a.publicKey, signedAt: a.signedAt, result: a.result });
      assert.equal(message, a.message, a.role);
      const signer = file.appraisers.find((p) => p.appraiserId === a.appraiserId);
      assert.ok(signer);
      assert.equal(sign(message, hexToBytes(signer.secretKey)), a.signature, a.role);
    }
  });

  it("집계 서명과 certificateId", () => {
    assert.equal(aggregateSignatures(file.appraisals.map((a) => a.signature)), file.aggregateSignature);
    const { certificateId, ...body } = file.certificate;
    assert.equal(computeCertificateId(body), certificateId);
    assert.equal(certificateId, file.certificateId);
  });

  it("벡터 인증서 verifyCertificate → { ok: true }", () => {
    assert.deepEqual(verifyCertificate(file.certificate, trusted), { ok: true });
  });
});
