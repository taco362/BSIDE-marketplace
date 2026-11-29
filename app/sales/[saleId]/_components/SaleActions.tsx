"use client";

import { useState } from "react";
import Link from "next/link";
import { TxButton } from "@/components/tx/TxButton";
import { NetworkGuard } from "@/components/wallet/NetworkGuard";
import { formatEth, isSameAddress } from "@/lib/domain/format";
import type { PrimarySale } from "@/lib/domain/types";
import { buyPrimary, closePrimarySale, listedListingId } from "@/lib/tx/escrow";
import { BuyerTradePanel, SellerTradePanel, type SaleTrade } from "./SaleTradePanel";

/**
 * 에디션 최초 판매글의 버튼 (D16, architecture.md 4.3)
 * - 아티스트: 판매글 닫기, 기한 지난 거래 일괄 정산 청구, 거래별 정산 청구·전액 환불
 * - 그 외: 한 개 구매(남은 가장 앞 번호로 LOCKED 거래 생성), 내 구매의 수령 승인·분쟁 제기
 * 지갑 확인(NetworkGuard)은 한 번만 한다. 버튼 노출은 안내용이며 최종 검증은 컨트랙트가 한다.
 */
export function SaleActions({ sale, trades }: { sale: PrimarySale; trades: SaleTrade[] }) {
  return (
    <div className="flex flex-col gap-8">
      {!sale.open && (
        <p className="notice-info max-w-xl text-sm">
          닫힌 판매글입니다. 이 판매글로 생긴 거래의 수령 승인·정산은 계속 할 수 있습니다.
        </p>
      )}
      <NetworkGuard>
        {(account) =>
          isSameAddress(account, sale.artist) ? (
            <div key={account.toLowerCase()} className="flex flex-col gap-8">
              {sale.open && <CloseAction sale={sale} />}
              <SellerTradePanel trades={trades} account={account} />
            </div>
          ) : (
            <div key={account.toLowerCase()} className="flex flex-col gap-8">
              {sale.open && <BuyAction sale={sale} />}
              <BuyerTradePanel trades={trades} account={account} />
            </div>
          )
        }
      </NetworkGuard>
    </div>
  );
}

function BuyAction({ sale }: { sale: PrimarySale }) {
  // 구매로 생긴 거래 번호를 영수증에서 꺼내 안내한다 (Listed 이벤트). 처리는 아래 "내 구매"에서도 할 수 있다
  const [listingId, setListingId] = useState<number | null>(null);

  return (
    <div className="flex flex-col gap-2">
      <TxButton
        label={`${formatEth(sale.price)}로 1개 구매`}
        disabled={sale.available === 0}
        confirmMessage={`${formatEth(sale.price)}를 에스크로에 예치하고 1개 구매할까요?\n남은 번호 중 가장 앞 번호를 받습니다. 대금은 수령 승인(또는 기한 경과 후 아티스트 정산 청구) 시 아티스트에게 정산됩니다.`}
        steps={[
          {
            label: "구매 (대금 예치)",
            send: async (s) => {
              const tx = await buyPrimary(s, sale.saleId, sale.price);
              void tx.wait().then((receipt) => receipt && setListingId(listedListingId(receipt)));
              return tx;
            },
          },
        ]}
        successMessage={
          listingId === null ? (
            "구매했습니다. 아래 내 구매에서 수령 승인할 수 있습니다."
          ) : (
            <span>
              구매했습니다 (거래 #{listingId}). 아래 내 구매에서 수령 승인할 수 있고,{" "}
              <Link href={`/listings/${listingId}`} className="underline underline-offset-2">
                거래 상세
              </Link>
              에서 받은 번호와 기록을 볼 수 있습니다.
            </span>
          )
        }
      />
      <p className="text-xs text-ink-soft">
        {sale.available === 0
          ? "지금 구매할 수 있는 NFT가 없습니다. 진행 중인 거래가 환불되면 그 번호가 다시 판매됩니다."
          : "1회에 1개씩 구매합니다. 가스비가 별도로 필요합니다."}
      </p>
    </div>
  );
}

function CloseAction({ sale }: { sale: PrimarySale }) {
  return (
    <div className="flex flex-col gap-2">
      <TxButton
        label="판매글 닫기"
        variant="secondary"
        confirmMessage={"판매글을 닫을까요?\n더 이상 구매할 수 없게 됩니다. 이미 생긴 거래는 그대로 진행됩니다."}
        steps={[{ label: "판매글 닫기", send: (s) => closePrimarySale(s, sale.saleId) }]}
      />
      <p className="text-xs text-ink-soft">
        내가 연 판매글입니다. 구매가 생기면 실물에 받은 번호를 표시해 보내 주세요 (D16).
      </p>
    </div>
  );
}
