"use client";

import { useState } from "react";
import { NetworkGuard } from "@/components/wallet/NetworkGuard";
import { linkWallet } from "@/lib/api/walletLink";
import { UserFacingError } from "@/lib/domain/errors";
import { isSameAddress, shortenAddress } from "@/lib/domain/format";
import { getSigner, toWalletError } from "@/lib/wallet/signer";

type Step = "idle" | "signing" | "done";

/**
 * 계정-지갑 연동 (D17, docs/architecture.md 10.4)
 * MetaMask에 연결된 지갑으로 연동 문장에 서명한다. 연동이 끝나면 새 지갑 주소가 토큰에 들어가도록 다시 로그인한다
 * (Keycloak SSO 세션이 있으므로 입력 없이 돌아온다).
 */
export function WalletLinkPanel({ linkedWallet }: { linkedWallet: string | null }) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);

  async function link() {
    setStep("signing");
    setError(null);
    try {
      await linkWallet(await getSigner());
      setStep("done");
      // 로그인 API가 Keycloak으로 리다이렉트하므로 클라이언트 라우터 이동이 아니라 문서 전체 이동이어야 한다
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/api/auth/login?returnTo=%2Fappraisal");
    } catch (e) {
      setStep("idle");
      setError(e instanceof UserFacingError ? e.message : toWalletError(e).message);
    }
  }

  return (
    <NetworkGuard>
      {(account) => {
        const same = isSameAddress(account, linkedWallet);
        return (
          <div className="flex flex-col gap-3 text-sm">
            {linkedWallet && same && <p className="text-ok">MetaMask 현재 계정이 연동된 지갑입니다.</p>}
            {linkedWallet && !same && (
              <p className="notice-warn">
                MetaMask 현재 계정({shortenAddress(account)})이 연동된 지갑({shortenAddress(linkedWallet)})과 다릅니다.
                감정 신청은 연동된 지갑이 가진 NFT만 할 수 있습니다. 현재 계정으로 바꾸려면 다시 연동하세요.
              </p>
            )}
            {!linkedWallet && (
              <p className="text-ink-soft">
                MetaMask 현재 계정({shortenAddress(account)})을 이 계정에 연동합니다. 연동 문장에 서명하면 서버가 지갑 소유를
                확인합니다. 가스비는 들지 않습니다.
              </p>
            )}
            {!same && (
              <div>
                <button type="button" className="btn-primary" onClick={link} disabled={step !== "idle"}>
                  {step === "signing" ? "서명·확인 중…" : step === "done" ? "연동 완료, 다시 로그인 중…" : linkedWallet ? "현재 지갑으로 다시 연동" : "지갑 연동"}
                </button>
              </div>
            )}
            {error && <p className="text-danger">{error}</p>}
          </div>
        );
      }}
    </NetworkGuard>
  );
}
