"use client";

import { useEffect, useState } from "react";
import { CopyButton } from "@/components/ui/CopyButton";
import { ROLE_LABELS, type Certificate, type TrustedAppraiser, type VerifyResult } from "@/lib/appraisal-protocol";
import { tamperCertificate, verifyCertificateForToken, type CertificateTarget, type TamperKind } from "@/lib/appraisal/verify";
import { isSameAddress, shortenAddress } from "@/lib/domain/format";
import { AppraisalResultList } from "./AppraisalResultList";

const DATE_TIME = new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" });
const formatIso = (iso: string) => (Number.isNaN(Date.parse(iso)) ? iso : DATE_TIME.format(new Date(iso)));
const shortHex = (hex: string) => `${hex.slice(0, 10)}…${hex.slice(-6)}`;

const TAMPER_LABELS: Record<TamperKind, string> = {
  result: "감정 결과 변조 (초판 여부 뒤집기)",
  token: "다른 LP(NFT)에 재사용",
};

type Verification = { state: "checking" } | { state: "done"; result: VerifyResult; ms: number };

function runVerify(cert: Certificate, trusted: TrustedAppraiser[], target: CertificateTarget): Verification {
  const started = performance.now();
  const result = verifyCertificateForToken(cert, trusted, target);
  return { state: "done", result, ms: Math.round(performance.now() - started) };
}

/**
 * 공동 감정 인증서 1건 (proposal.md D18, docs/architecture.md 10.5)
 * 검증은 이 브라우저에서 한다: A에 고정된 신뢰 감정사 공개키로 BLS 집계 서명을 페어링 검증한다.
 * 변조 테스트는 화면 사본만 바꿔 다시 검증하며, 저장된 인증서는 바뀌지 않는다.
 */
export function CertificateView({
  certificate,
  trusted,
  target,
  holder,
  appraisalOrigin,
}: {
  certificate: Certificate;
  trusted: TrustedAppraiser[];
  target: CertificateTarget;
  /** 지금 이 NFT를 가진 지갑 (판매 등록 중이면 판매자). 모르면 null */
  holder: string | null;
  appraisalOrigin: string;
}) {
  const [verification, setVerification] = useState<Verification>({ state: "checking" });
  const [tampered, setTampered] = useState<{ kind: TamperKind; result: VerifyResult } | null>(null);

  useEffect(() => {
    // 페어링 계산(수백 ms)이 첫 화면 그리기를 막지 않도록 다음 틱에 실행한다
    const id = setTimeout(() => setVerification(runVerify(certificate, trusted, target)), 0);
    return () => clearTimeout(id);
  }, [certificate, trusted, target]);

  function tamper(kind: TamperKind) {
    const copy = tamperCertificate(certificate, kind);
    const copyTarget = kind === "token" ? { ...target, tokenId: copy.tokenId } : target;
    setTampered({ kind, result: verifyCertificateForToken(copy, trusted, copyTarget) });
  }

  const ownerChanged = holder !== null && !isSameAddress(holder, certificate.requester.wallet);

  return (
    <article className="flex flex-col gap-4 rounded-md border-2 border-ink p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h3 className="font-display text-xl text-ink">공동 감정 인증서</h3>
          <p className="text-sm text-ink-soft">
            발급 {formatIso(certificate.issuedAt)} · 감정사 {certificate.appraisals.length}명 ·{" "}
            <a href={`${appraisalOrigin}/certificates/${certificate.certificateId}`} className="underline hover:text-ink">
              b-signed에서 보기
            </a>
          </p>
        </div>
        <VerifyBadge verification={verification} />
      </header>

      <VerifyDetail verification={verification} />

      <p className="notice-warn">
        이 인증서는 감정 결과의 출처(어느 감정사가 서명했는지)와 무결성(서명 후 바뀌지 않았는지)을 보장합니다. 실물 LP의 진품
        여부 자체를 암호학적으로 보장하지는 않습니다.
      </p>
      {ownerChanged && (
        <p className="notice-warn">
          감정 이후 소유자가 바뀌었습니다. 감정 신청 지갑 {shortenAddress(certificate.requester.wallet)}, 현재{" "}
          {shortenAddress(holder)}. 감정은 신청 시점의 상태입니다.
        </p>
      )}

      <ol className="flex flex-col gap-3">
        {certificate.appraisals.map((appraisal) => (
          <li key={appraisal.role} className="flex flex-col gap-2 border-t border-zinc-300 pt-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">
                {ROLE_LABELS[appraisal.role] ?? appraisal.role} <span className="text-ink-soft">— {appraisal.name}</span>
              </p>
              <p className="text-xs text-ink-soft">서명 {formatIso(appraisal.signedAt)}</p>
            </div>
            <AppraisalResultList appraisal={appraisal} />
            <p className="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
              BLS 공개키 <span className="font-mono">{shortHex(appraisal.publicKey)}</span>
              <CopyButton text={appraisal.publicKey} />
            </p>
          </li>
        ))}
      </ol>

      <div className="flex flex-col gap-1 border-t border-zinc-300 pt-3 text-xs text-ink-soft">
        <p className="flex flex-wrap items-center gap-2">
          BLS 집계 서명 (G2, 96바이트) <span className="font-mono">{shortHex(certificate.aggregateSignature)}</span>
          <CopyButton text={certificate.aggregateSignature} />
        </p>
        <p className="flex flex-wrap items-center gap-2">
          인증서 ID (SHA-256) <span className="font-mono">{shortHex(certificate.certificateId)}</span>
          <CopyButton text={certificate.certificateId} />
        </p>
      </div>

      <section className="flex flex-col gap-2 rounded-md bg-riso-yellow px-3 py-3 text-sm text-[#10142f]">
        <h4 className="font-semibold">변조 테스트</h4>
        <p>
          화면에 있는 사본만 바꿔 다시 검증합니다. 인증서 ID(해시)는 누구나 다시 계산할 수 있으므로 함께 다시 계산합니다. 그래도
          감정사 개인키 없이는 집계 서명을 다시 만들 수 없어 검증에 실패해야 합니다.
        </p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(TAMPER_LABELS) as TamperKind[]).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => tamper(kind)}
              className="rounded-full border border-[#10142f] px-4 py-1.5 text-sm font-medium hover:bg-[#10142f]/10"
            >
              {TAMPER_LABELS[kind]}
            </button>
          ))}
        </div>
        {tampered && (
          <p className="font-medium" role="status">
            {TAMPER_LABELS[tampered.kind]} →{" "}
            {tampered.result.ok ? "검증 통과 (예상과 다름: 확인 필요)" : `검증 실패: ${tampered.result.reason}`}
          </p>
        )}
      </section>
    </article>
  );
}

function VerifyBadge({ verification }: { verification: Verification }) {
  if (verification.state === "checking") {
    return <span className="rounded-full border border-ink-soft px-3 py-1 text-sm text-ink-soft">검증 중…</span>;
  }
  return verification.result.ok ? (
    <span className="rounded-full border-2 border-ok px-3 py-1 text-sm font-semibold text-ok">✓ 서명 검증 성공</span>
  ) : (
    <span className="rounded-full border-2 border-danger px-3 py-1 text-sm font-semibold text-danger">✕ 서명 검증 실패</span>
  );
}

function VerifyDetail({ verification }: { verification: Verification }) {
  if (verification.state === "checking") return null;
  if (!verification.result.ok) return <p className="text-sm text-danger">{verification.result.reason}</p>;
  return (
    <p className="text-sm text-ok">
      이 브라우저에서 확인했습니다 ({verification.ms}ms): 신뢰 감정사 3명의 공개키와 소유 증명(PoP), 이 NFT 정보, 페어링 등식{" "}
      <span className="font-mono">e(g₁, σ) = ∏ e(pkᵢ, H(mᵢ))</span>
    </p>
  );
}
