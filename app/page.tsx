import { Suspense } from "react";
import { getMarketReader } from "@/lib/data";
import { getTokenImage, getTokenName } from "@/lib/data/ipfs/tokenMetadata";
import { ListingCard } from "./_components/ListingCard";
import { PrimarySaleCard } from "./_components/PrimarySaleCard";

const GRID_CLASS = "grid grid-cols-1 gap-x-6 gap-y-10 min-[440px]:grid-cols-2 md:grid-cols-3";

/** 판매 중 상품 목록: 에디션 최초 판매글(D16) + 낱개 판매 등록 */
export default function Home() {
  return (
    <main className="flex flex-col gap-10">
      <div className="flex max-w-2xl flex-col gap-3">
        {/* 리소 인쇄의 판 어긋남: 이 제목 한 곳에만 쓴다 (architecture.md 3.3) */}
        <h1 className="misregister text-4xl sm:text-5xl">판매 중인 상품</h1>
        <p className="text-ink-soft">
          인디 음악가의 굿즈를 거래 이력과 상태 기록을 보고 살 수 있습니다. 창작자 상생형 굿즈는 다시 팔릴 때마다
          아티스트에게 로열티가 돌아갑니다.
        </p>
      </div>
      <Suspense fallback={<p className="text-sm text-ink-soft">불러오는 중…</p>}>
        <OnSale />
      </Suspense>
    </main>
  );
}

async function OnSale() {
  const reader = getMarketReader();
  const [sales, items] = await Promise.all([reader.getOpenPrimarySales(), reader.getActiveListings()]);

  if (sales.length === 0 && items.length === 0) {
    return <p className="text-sm text-ink-soft">판매 중인 상품이 없습니다.</p>;
  }
  const accounts = await reader.getAccounts([
    ...sales.map((s) => s.sale.artist),
    ...items.flatMap((i) => [i.token.artist, i.listing.seller]),
  ]);

  return (
    <div className="flex flex-col gap-12">
      {sales.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold">한정판 최초 판매</h2>
            <p className="text-sm text-ink-soft">
              아티스트가 직접 파는 한정판입니다. 구매하면 남은 번호 중 가장 앞 번호를 받습니다.
            </p>
          </div>
          <ul className={GRID_CLASS}>
            {sales.map((item) => (
              <li key={`sale-${item.sale.saleId}`}>
                <PrimarySaleCard
                  item={item}
                  name={getTokenName(item.token.tokenURI)}
                  image={getTokenImage(item.token.tokenURI)}
                  accounts={accounts}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {items.length > 0 && (
        <section className="flex flex-col gap-4">
          {sales.length > 0 && <h2 className="text-lg font-semibold">개별 판매</h2>}
          <ul className={GRID_CLASS}>
            {items.map((item) => (
              <li key={item.listing.listingId}>
                {/* 이름·이미지는 기다리지 않고 넘긴다. 카드마다 따로 표시되어 게이트웨이가 느려도 목록은 먼저 보인다 */}
                <ListingCard
                  item={item}
                  name={getTokenName(item.token.tokenURI)}
                  image={getTokenImage(item.token.tokenURI)}
                  accounts={accounts}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
