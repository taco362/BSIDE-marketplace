"use client";

import { ListingActionsFor } from "@/components/listing/ListingActions";
import { TxButton } from "@/components/tx/TxButton";
import { useNow } from "@/hooks/useNow";
import { MAX_CLAIM_BATCH, chunk, claimableListingIds } from "@/lib/domain/claim";
import { formatTimestamp, isSameAddress, shortenAddress } from "@/lib/domain/format";
import type { Listing } from "@/lib/domain/types";
import { claimAfterTimeoutBatch } from "@/lib/tx/escrow";

/** 판매글로 생긴 거래 한 건 + 화면 표시용 이름 ("NFT #3 · 5개 중 3번") */
export interface SaleTrade {
  listing: Listing;
  label: string;
}

/**
 * 판매글 화면에서 바로 하는 거래 처리 (D16). 거래 상세와 같은 버튼(ListingActionsFor)을 쓴다.
 * - 구매자: 내 구매 중 수령 대기 거래 → 수령 승인, 분쟁 제기
 * - 아티스트: 기한 지난 거래 한 번에 정산 청구(claimAfterTimeoutBatch), 거래별 정산 청구·전액 환불
 */
export function BuyerTradePanel({ trades, account }: { trades: SaleTrade[]; account: string }) {
  const mine = trades.filter((t) => t.listing.status === "LOCKED" && isSameAddress(t.listing.buyer, account));
  if (mine.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-semibold">내 구매 · 수령 대기 {mine.length}건</h3>
      <p className="text-sm text-ink-soft">실물을 받고 상태를 확인했으면 수령 승인하세요. 문제가 있으면 기한 안에 분쟁을 제기할 수 있습니다.</p>
      <TradeList trades={mine} account={account} />
    </div>
  );
}

export function SellerTradePanel({ trades, account }: { trades: SaleTrade[]; account: string }) {
  const now = useNow();
  const locked = trades.filter((t) => t.listing.status === "LOCKED" && isSameAddress(t.listing.seller, account));
  const claimable = now === null ? [] : claimableListingIds(locked.map((t) => t.listing), account, now);
  const batches = chunk(claimable, MAX_CLAIM_BATCH);

  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-semibold">판매자 처리 · 수령 대기 {locked.length}건</h3>
      <div className="flex flex-col gap-2">
        <TxButton
          label={claimable.length > 0 ? `기한 지난 ${claimable.length}건 한 번에 정산 청구` : "한 번에 정산 청구"}
          disabled={claimable.length === 0}
          confirmMessage={`수령 승인 기한이 지난 거래 ${claimable.length}건을 정산 청구할까요?\n그사이 구매자가 수령 승인·분쟁 제기를 한 거래는 건너뜁니다.${batches.length > 1 ? `\n거래가 많아 ${batches.length}번에 나눠 서명합니다.` : ""}`}
          steps={batches.map((ids, i) => ({
            label: batches.length > 1 ? `일괄 정산 청구 ${i + 1}/${batches.length}` : "일괄 정산 청구",
            send: (s) => claimAfterTimeoutBatch(s, ids),
          }))}
          successMessage="정산 청구했습니다. 금액은 내 거래에서 출금할 수 있습니다."
        />
        <p className="text-xs text-ink-soft">
          {claimable.length > 0
            ? `서명 ${batches.length}번으로 처리합니다 (한 번에 최대 ${MAX_CLAIM_BATCH}건).`
            : "구매자가 수령 승인 기한 안에 승인하지 않은 거래가 생기면 한 번에 정산 청구할 수 있습니다."}
        </p>
      </div>
      {locked.length > 0 && (
        <>
          <p className="text-sm text-ink-soft">거래별 처리: 보내지 못한 상품은 전액 환불하면 그 번호가 이 판매글에서 다시 판매됩니다.</p>
          <TradeList trades={locked} account={account} />
        </>
      )}
    </div>
  );
}

/** 거래마다 펼쳐서 버튼을 보인다 (수가 많아도 목록이 길어지지 않게) */
function TradeList({ trades, account }: { trades: SaleTrade[]; account: string }) {
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 border-y border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
      {trades.map(({ listing, label }) => (
        <li key={listing.listingId}>
          <details className="group py-2.5">
            <summary className="cursor-pointer text-sm">
              <span className="font-medium">거래 #{listing.listingId}</span> · {label}
              {listing.buyer && <span className="text-ink-soft"> · 구매자 {shortenAddress(listing.buyer)}</span>}
              {listing.deadline !== null && (
                <span className="text-ink-soft"> · 기한 {formatTimestamp(listing.deadline)}</span>
              )}
            </summary>
            <div className="pt-3 pl-4">
              <ListingActionsFor
                key={`${listing.listingId}:${listing.status}:${account.toLowerCase()}`}
                listing={listing}
                account={account}
              />
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}
