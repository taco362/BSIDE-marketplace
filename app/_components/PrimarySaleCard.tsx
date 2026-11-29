import { Suspense } from "react";
import Link from "next/link";
import { AccountLabel } from "@/components/account/AccountLabel";
import { ListingTitle, ListingTitleText, fallbackTitle } from "@/components/listing/ListingTitle";
import { PolicySticker } from "@/components/token/PolicySticker";
import { TokenCover, TokenCoverEmpty } from "@/components/token/TokenCover";
import { accountOf } from "@/lib/domain/account";
import { saleStockLabel } from "@/lib/domain/edition";
import { formatEth } from "@/lib/domain/format";
import type { AccountDirectory, PrimarySaleWithToken } from "@/lib/domain/types";

/**
 * 에디션 최초 판매글 카드 (D16): 판매 목록 카드(ListingCard)와 같은 모양에 남은 수량을 더한다.
 * 판매글 하나에서 여러 구매자가 한 개씩 산다.
 */
export function PrimarySaleCard({
  item: { sale, token },
  name,
  image,
  accounts,
}: {
  item: PrimarySaleWithToken;
  /** 메타데이터의 상품 이름 (페이지가 기다리지 않고 넘긴다) */
  name: Promise<string | null>;
  /** 메타데이터의 대표 이미지 CID (페이지가 기다리지 않고 넘긴다) */
  image: Promise<string | null>;
  accounts: AccountDirectory;
}) {
  const fallbackName = fallbackTitle(token.tokenId);

  return (
    <Link href={`/sales/${sale.saleId}`} className="group flex h-full flex-col gap-3">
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
        <p className="text-xs tabular-nums text-ink-soft">{saleStockLabel(sale.available, token.edition.size)}</p>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <p className="text-xl font-semibold tabular-nums">{formatEth(sale.price)}</p>
          <span className="rounded-sm border border-overprint px-1.5 text-xs font-medium text-overprint">
            에디션 최초 판매
          </span>
        </div>
        <dl className="mt-auto grid grid-cols-[3.5rem_1fr] gap-x-2 gap-y-1 text-sm">
          <dt className="text-ink-soft">아티스트</dt>
          <dd className="min-w-0">
            <AccountLabel account={accountOf(accounts, sale.artist)} />
          </dd>
        </dl>
      </div>
    </Link>
  );
}
