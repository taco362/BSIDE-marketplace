import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccountLabel } from "@/components/account/AccountLabel";
import { ConditionRecordFallback, ConditionRecordView } from "@/components/condition/ConditionRecordView";
import { ListingStatusBadge } from "@/components/listing/ListingStatusBadge";
import { fallbackTitle } from "@/components/listing/ListingTitle";
import { CoverHeader } from "@/components/token/CoverHeader";
import { PolicyBadge } from "@/components/token/PolicyBadge";
import { DetailItem, DetailList } from "@/components/ui/DetailList";
import { getMarketReader } from "@/lib/data";
import { getConditionRecord } from "@/lib/data/ipfs/conditionRecords";
import { getTokenImage, getTokenName } from "@/lib/data/ipfs/tokenMetadata";
import { accountOf } from "@/lib/domain/account";
import { editionLabel, saleStockLabel } from "@/lib/domain/edition";
import { formatEth, formatTimestamp } from "@/lib/domain/format";
import { describePolicy } from "@/lib/domain/policy";
import { SaleActions } from "./_components/SaleActions";

/**
 * 에디션 최초 판매글 (D16, architecture.md 6.2): 남은 수량, 구매·닫기 버튼, 이 판매글로 생긴 거래 목록.
 * 구매하면 일반 거래(LOCKED)가 생긴다. 수령 승인·분쟁 제기(구매자)와 정산 청구·환불(아티스트)은 이 화면에서도 할 수 있고,
 * 기한 지난 거래는 한 번에 정산 청구한다. 자세한 기록은 거래 상세에서 본다.
 */
export default function SalePage({ params }: PageProps<"/sales/[saleId]">) {
  return (
    <main>
      <Suspense fallback={<p className="text-sm text-ink-soft">불러오는 중…</p>}>
        <SaleDetail params={params} />
      </Suspense>
    </main>
  );
}

async function SaleDetail({ params }: Pick<PageProps<"/sales/[saleId]">, "params">) {
  const { saleId } = await params;
  const reader = getMarketReader();
  const item = /^[1-9][0-9]*$/.test(saleId) ? await reader.getPrimarySale(Number(saleId)) : null;
  if (!item) notFound();
  const { sale, token } = item;
  const [listings, accounts] = await Promise.all([
    reader.getListingsBySale(sale.saleId),
    reader.getAccounts([sale.artist]),
  ]);
  const buyerAccounts = await reader.getAccounts(listings.map((l) => l.listing.buyer));
  // 구매자·아티스트가 이 화면에서 바로 수령 승인·정산 청구·환불할 수 있게 넘긴다 (거래 처리는 거래 상세와 같은 버튼)
  const trades = listings.map(({ listing, token: t }) => ({
    listing,
    label: `NFT #${t.tokenId}${editionLabel(t.edition) ? ` · ${editionLabel(t.edition)}` : ""}`,
  }));

  return (
    <div className="flex flex-col gap-12">
      <CoverHeader
        name={getTokenName(token.tokenURI)}
        image={getTokenImage(token.tokenURI)}
        fallbackName={fallbackTitle(token.tokenId)}
      >
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-2xl font-semibold tabular-nums">{formatEth(sale.price)}</p>
          <span className="rounded-sm border border-overprint px-1.5 text-xs font-medium text-overprint">
            {sale.open ? "에디션 최초 판매 중" : "닫힌 판매글"}
          </span>
        </div>
        <p className="text-sm tabular-nums text-ink-soft">
          {sale.open ? saleStockLabel(sale.available, token.edition.size) : `전체 ${token.edition.size}개`} · 판매글 #
          {sale.saleId}
        </p>
      </CoverHeader>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">구매·거래 처리</h2>
        <SaleActions sale={sale} trades={trades} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">판매 정보</h2>
        <DetailList>
          <DetailItem label="아티스트">
            <AccountLabel account={accountOf(accounts, sale.artist)} full />
          </DetailItem>
          <DetailItem label="에디션">
            #{sale.editionId} · {token.edition.size}개 발행 (NFT #{token.tokenId}~#{token.tokenId + token.edition.size - 1})
          </DetailItem>
          <DetailItem label="판매가">
            {formatEth(sale.price)} <span className="text-ink-soft">(최초 판매가 고정, 로열티 없음)</span>
          </DetailItem>
          <DetailItem label="재판매 정책">
            <span className="flex flex-wrap items-center gap-2">
              <PolicyBadge policy={token.policy} policyBps={token.policyBps} />
              <span className="text-ink-soft">{describePolicy(token.policy, token.policyBps)}</span>
            </span>
          </DetailItem>
          <DetailItem label="번호 배정">
            남은 번호 중 가장 앞 번호. 환불로 돌아온 번호도 다시 판매됩니다. 실물의 번호 표시는 아티스트가 하며
            플랫폼은 확인하지 않습니다.
          </DetailItem>
          <DetailItem label="연 시각">{formatTimestamp(sale.openedAt)}</DetailItem>
          {sale.closedAt !== null && <DetailItem label="닫은 시각">{formatTimestamp(sale.closedAt)}</DetailItem>}
        </DetailList>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">상품 상태 기록</h2>
        <p className="text-sm text-ink-soft">
          아티스트 최초 판매 기록이며, 이 판매글로 생기는 모든 거래가 같은 기록을 씁니다.
        </p>
        <div className="max-w-xl">
          <Suspense fallback={<ConditionRecordFallback />}>
            <ConditionRecordView
              cid={sale.conditionCID}
              result={getConditionRecord(sale.conditionCID)}
              listing={{ tokenId: token.tokenId, seller: sale.artist, isPrimary: true }}
              editionId={sale.editionId}
            />
          </Suspense>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">이 판매글로 생긴 거래 ({listings.length}건)</h2>
        {listings.length === 0 ? (
          <p className="text-sm text-ink-soft">아직 구매가 없습니다.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {listings.map(({ listing, token: t }) => (
              <li key={listing.listingId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                <Link href={`/listings/${listing.listingId}`} className="font-medium underline underline-offset-2">
                  거래 #{listing.listingId}
                </Link>
                <span className="tabular-nums">
                  NFT #{t.tokenId}
                  {editionLabel(t.edition) && ` · ${editionLabel(t.edition)}`}
                </span>
                <ListingStatusBadge status={listing.status} />
                {listing.buyer && (
                  <span className="text-ink-soft">
                    구매자 <AccountLabel account={accountOf(buyerAccounts, listing.buyer)} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
