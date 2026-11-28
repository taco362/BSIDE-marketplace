import { Suspense } from "react";
import { getMarketReader } from "@/lib/data";
import { getTokenImage, getTokenName } from "@/lib/data/ipfs/tokenMetadata";
import { ListingCard } from "./_components/ListingCard";

/** 판매 중 상품 목록 */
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
        <ActiveListings />
      </Suspense>
    </main>
  );
}

async function ActiveListings() {
  const reader = getMarketReader();
  const items = await reader.getActiveListings();

  if (items.length === 0) {
    return <p className="text-sm text-ink-soft">판매 중인 상품이 없습니다.</p>;
  }
  const accounts = await reader.getAccounts(items.flatMap((i) => [i.token.artist, i.listing.seller]));

  return (
    <ul className="grid grid-cols-1 gap-x-6 gap-y-10 min-[440px]:grid-cols-2 md:grid-cols-3">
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
  );
}
