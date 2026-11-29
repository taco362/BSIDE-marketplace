"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { TxButton } from "@/components/tx/TxButton";
import { NetworkGuard } from "@/components/wallet/NetworkGuard";
import { formatEth, isSameAddress } from "@/lib/domain/format";
import type { PrimarySale } from "@/lib/domain/types";
import { buyPrimary, closePrimarySale, listedListingId } from "@/lib/tx/escrow";

/**
 * 에디션 최초 판매글의 버튼 (D16, architecture.md 4.3)
 * - 아티스트: 판매글 닫기 (이미 생긴 거래는 그대로 진행)
 * - 그 외: 한 개 구매 → 남은 가장 앞 번호로 LOCKED 거래가 생기고, 그 거래 화면에서 수령 승인·분쟁을 한다
 * 버튼 노출은 안내용이며 최종 검증은 컨트랙트가 한다.
 */
export function SaleActions({ sale }: { sale: PrimarySale }) {
  if (!sale.open) {
    return <Note>닫힌 판매글입니다. 이 판매글로 생긴 거래는 아래 목록에서 계속 확인할 수 있습니다.</Note>;
  }
  return (
    <NetworkGuard>
      {(account) =>
        isSameAddress(account, sale.artist) ? (
          <ArtistActions key={account.toLowerCase()} sale={sale} />
        ) : (
          <BuyAction key={account.toLowerCase()} sale={sale} />
        )
      }
    </NetworkGuard>
  );
}

function BuyAction({ sale }: { sale: PrimarySale }) {
  // 구매로 생긴 거래로 바로 이동할 수 있게 영수증에서 거래 번호를 꺼낸다 (Listed 이벤트)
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
            "구매했습니다."
          ) : (
            <span>
              구매했습니다.{" "}
              <Link href={`/listings/${listingId}`} className="underline underline-offset-2">
                거래 #{listingId}에서 받은 번호 확인·수령 승인하기
              </Link>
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

function ArtistActions({ sale }: { sale: PrimarySale }) {
  return (
    <div className="flex flex-col gap-2">
      <TxButton
        label="판매글 닫기"
        variant="secondary"
        confirmMessage={"판매글을 닫을까요?\n더 이상 구매할 수 없게 됩니다. 이미 생긴 거래는 그대로 진행됩니다."}
        steps={[{ label: "판매글 닫기", send: (s) => closePrimarySale(s, sale.saleId) }]}
      />
      <p className="text-xs text-ink-soft">
        내가 연 판매글입니다. 구매가 생기면 아래 목록과 내 거래에 나오며, 실물에 받은 번호를 표시해 보내 주세요 (D16).
      </p>
    </div>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="notice-info max-w-xl text-sm">{children}</p>;
}
