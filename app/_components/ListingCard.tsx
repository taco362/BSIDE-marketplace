import { Suspense } from "react";
import Link from "next/link";
import { AccountLabel } from "@/components/account/AccountLabel";
import { PolicySticker } from "@/components/token/PolicySticker";
import { TokenCover, TokenCoverEmpty } from "@/components/token/TokenCover";
import { accountOf } from "@/lib/domain/account";
import { editionLabel } from "@/lib/domain/edition";
import { formatEth, isSameAddress } from "@/lib/domain/format";
import type { AccountDirectory, ListingWithToken } from "@/lib/domain/types";
import { ListingTitle, ListingTitleText, fallbackTitle } from "@/components/listing/ListingTitle";

/**
 * 판매 목록 카드: 대표 이미지(음반 재킷 모양)와 정책 스티커, 상품 이름, 가격, 아티스트(발행자)와 판매자(현재 등록자)
 * 토큰·거래 번호는 거래 상세·토큰 페이지에서 보인다.
 */
export function ListingCard({
  item: { listing, token },
  name,
  image,
  accounts,
}: {
  item: ListingWithToken;
  /** 메타데이터의 상품 이름 (페이지가 기다리지 않고 넘긴다) */
  name: Promise<string | null>;
  /** 메타데이터의 대표 이미지 CID (페이지가 기다리지 않고 넘긴다) */
  image: Promise<string | null>;
  accounts: AccountDirectory;
}) {
  const sellerIsArtist = isSameAddress(listing.seller, token.artist);
  const fallbackName = fallbackTitle(token.tokenId);
  const serial = editionLabel(token.edition);

  return (
    <Link href={`/listings/${listing.listingId}`} className="group flex h-full flex-col gap-3">
      <div className="relative">
        <div className="aspect-square overflow-hidden border border-zinc-300 bg-zinc-100 transition-colors group-hover:border-ink dark:border-zinc-700 dark:bg-zinc-900">
          <Suspense fallback={<TokenCoverEmpty text="이미지 불러오는 중…" />}>
            <TokenCover image={image} name={name} fallbackName={fallbackName} />
          </Suspense>
        </div>
        <div className="absolute -right-2 -top-2">
          <PolicySticker policy={token.policy} policyBps={token.policyBps} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5">
        <div className="group-hover:underline">
          <Suspense fallback={<ListingTitleText text={fallbackName} />}>
            <ListingTitle tokenId={token.tokenId} name={name} />
          </Suspense>
        </div>
        {serial && <p className="text-xs tabular-nums text-ink-soft">{serial}</p>}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p className="text-xl font-semibold tabular-nums">{formatEth(listing.price)}</p>
          {listing.isPrimary && (
            <span className="rounded-sm border border-overprint px-1.5 text-xs font-medium text-overprint">
              최초 판매
            </span>
          )}
        </div>
        <dl className="mt-auto grid grid-cols-[3.5rem_1fr] gap-x-2 gap-y-1 text-sm">
          <dt className="text-ink-soft">아티스트</dt>
          <dd className="min-w-0">
            <AccountLabel account={accountOf(accounts, token.artist)} />
          </dd>
          <dt className="text-ink-soft">판매자</dt>
          <dd className="min-w-0">
            {sellerIsArtist ? "아티스트 본인" : <AccountLabel account={accountOf(accounts, listing.seller)} />}
          </dd>
        </dl>
      </div>
    </Link>
  );
}
