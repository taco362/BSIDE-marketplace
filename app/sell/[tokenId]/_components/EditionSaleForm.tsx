"use client";

import { useState } from "react";
import Link from "next/link";
import { TxStatus } from "@/components/tx/TxStatus";
import { NetworkGuard } from "@/components/wallet/NetworkGuard";
import { useTx } from "@/hooks/useTx";
import { signUploadAuth, uploadPrimaryCondition, type SignedUploadAuth } from "@/lib/api/upload";
import { formatEth, isSameAddress } from "@/lib/domain/format";
import type { Token } from "@/lib/domain/types";
import { openPrimarySale, openedSaleId } from "@/lib/tx/escrow";
import { approveEscrowForAllIfNeeded } from "@/lib/tx/nft";

/**
 * 에디션 최초 판매글 열기 (D16, architecture.md 6.2)
 * 업로드 확인 서명(이 NFT 소유 확인) → 서버가 최초 판매 상태 기록 작성(에디션 ID 포함, D11) → 에스크로 전체 승인(처음 한 번)
 * → openPrimarySale. NFT는 예치하지 않고 구매될 때 한 개씩 에스크로로 옮겨진다.
 */
export function EditionSaleForm({ token, openSaleId }: { token: Token; openSaleId: number | null }) {
  const [saleId, setSaleId] = useState<number | null>(null);
  const current = saleId ?? openSaleId;

  if (current !== null) {
    return (
      <p className="notice-info max-w-xl text-sm">
        이 에디션의 판매글이 열려 있습니다.{" "}
        <Link href={`/sales/${current}`} className="underline underline-offset-2">
          판매글 #{current} 보기
        </Link>
      </p>
    );
  }
  return (
    <NetworkGuard>
      {(account) =>
        isSameAddress(account, token.artist) && isSameAddress(account, token.owner) ? (
          <OpenSale token={token} onOpened={setSaleId} />
        ) : (
          <p className="text-sm text-ink-soft">에디션을 발행한 아티스트 계정으로 연결하면 판매글을 열 수 있습니다.</p>
        )
      }
    </NetworkGuard>
  );
}

function OpenSale({ token, onOpened }: { token: Token; onOpened: (saleId: number) => void }) {
  const tx = useTx();

  async function onClick() {
    const summary = `에디션 #${token.edition.id}(${token.edition.size}개)의 최초 판매글을 열까요?`;
    const notice =
      "판매가는 최초 판매가로 고정되고, 구매자마다 남은 가장 앞 번호를 받습니다. NFT는 구매될 때 한 개씩 에스크로로 옮겨집니다.";
    if (!window.confirm(`${summary}\n\n${notice}`)) return;

    let auth: SignedUploadAuth | null = null;
    let conditionCid = "";
    const receipts = await tx.run([
      {
        label: "업로드 확인 서명 (가스비 없음)",
        send: async (s) => {
          auth = await signUploadAuth(s, "condition", token.tokenId);
          return null;
        },
      },
      {
        label: "최초 판매 상태 기록 작성",
        kind: "work",
        send: async () => {
          conditionCid = await uploadPrimaryCondition(auth as SignedUploadAuth);
          return null;
        },
      },
      { label: "에스크로 사용 승인 (처음 한 번)", send: (s) => approveEscrowForAllIfNeeded(s) },
      { label: "판매글 열기", send: (s) => openPrimarySale(s, token.edition.id, conditionCid) },
    ]);
    const receipt = receipts?.at(-1);
    if (receipt) {
      const id = openedSaleId(receipt);
      if (id !== null) onOpened(id);
    }
  }

  return (
    <div className="flex max-w-xl flex-col gap-3">
      <p className="text-sm text-ink-soft">
        판매글 하나로 이 에디션의 남은 NFT를 여러 구매자에게 {formatEth(token.initialPrice)}에 판매합니다. 구매가 생길
        때마다 일반 거래가 하나씩 만들어지고, 수령 승인·환불·분쟁은 거래마다 따로 진행됩니다. MetaMask 요청은 최대
        3번입니다 (업로드 확인 서명, 에스크로 사용 승인(처음 한 번만), 판매글 열기).
      </p>
      <div>
        <button type="button" onClick={onClick} disabled={tx.busy} className="btn-primary">
          {tx.busy ? "처리 중…" : "에디션 판매글 열기"}
        </button>
      </div>
      <TxStatus state={tx} successMessage="판매글을 열었습니다." />
    </div>
  );
}
