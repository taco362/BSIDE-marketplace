import { Suspense } from "react";
import { notFound } from "next/navigation";
import { TokenSummary } from "@/components/token/TokenSummary";
import { getMarketReader } from "@/lib/data";
import { getConditionRecord, getPriorConditions } from "@/lib/data/ipfs/conditionRecords";
import { getTokenImage, getTokenName } from "@/lib/data/ipfs/tokenMetadata";
import { tradeEventAddresses } from "@/lib/domain/account";
import { primarySaleState } from "@/lib/domain/policy";
import { totalRoyalty } from "@/lib/domain/tracklist";
import { AppraisalSection } from "./_components/AppraisalSection";
import { TokenAiSummary } from "./_components/TokenAiSummary";
import { TokenHeader } from "./_components/TokenHeader";
import { TokenTracklist } from "./_components/TokenTracklist";
import { TradeTimeline, type ConditionRecordMap, type PriorConditionMap } from "./_components/TradeTimeline";

/**
 * NFT 정보, 재판매 정책, 플랫폼 거래 이력 (판매 등록마다 그때의 상품 상태 기록 표시, U4)
 * 머리는 대표 이미지와 상품 이름, 거래 목록은 A면·B면 트랙리스트 (architecture.md 3.3)
 */
export default function TokenPage({ params }: PageProps<"/tokens/[tokenId]">) {
  return (
    <main>
      <Suspense fallback={<p className="text-sm text-ink-soft">불러오는 중…</p>}>
        <TokenDetail params={params} />
      </Suspense>
    </main>
  );
}

async function TokenDetail({ params }: Pick<PageProps<"/tokens/[tokenId]">, "params">) {
  const { tokenId: raw } = await params;
  if (!/^[1-9][0-9]*$/.test(raw)) notFound();
  const tokenId = Number(raw);

  const reader = getMarketReader();
  const [token, listings, history] = await Promise.all([
    reader.getToken(tokenId),
    reader.getListingsByToken(tokenId),
    reader.getTokenHistory(tokenId),
  ]);
  if (!token) notFound();
  // 판매 등록마다 상태 기록을 읽기 시작만 한다. 기록마다 <Suspense>로 따로 표시되어 게이트웨이가 느려도 이력은 먼저 보인다
  // 모순 경고(6.7 A1)의 비교 대상도 거래마다 기다리지 않고 넘긴다. 같은 CID는 React.cache로 한 번만 읽는다
  const conditionRecords: ConditionRecordMap = {};
  const priorConditions: PriorConditionMap = {};
  for (const event of history.events) {
    if (event.kind !== "Listed") continue;
    conditionRecords[event.conditionCID] ??= getConditionRecord(event.conditionCID);
    priorConditions[event.listingId] ??= getPriorConditions(listings, event.listingId);
  }
  const accounts = await reader.getAccounts([
    token.artist,
    token.inEscrow ? null : token.owner,
    ...listings.map((l) => l.seller),
    ...tradeEventAddresses(history.events),
  ]);
  // 감정 인증서의 소유자 변경 안내용: 판매 등록 중(에스크로 보관)이면 진행 중인 거래의 판매자를 보유자로 본다
  const holder = token.inEscrow
    ? (listings.find((l) => l.status === "LISTED" || l.status === "LOCKED" || l.status === "DISPUTED")?.seller ?? null)
    : token.owner;
  // 로열티 합계는 창작자 상생형일 때만 보인다
  const royalty = token.policy === "Royalty" ? totalRoyalty(history.events) : null;

  return (
    <div className="flex flex-col gap-12">
      <TokenHeader
        token={token}
        accounts={accounts}
        name={getTokenName(token.tokenURI)}
        image={getTokenImage(token.tokenURI)}
      />

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">플랫폼 거래</h2>
        <TokenTracklist listings={listings} accounts={accounts} royalty={royalty} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">NFT 정보</h2>
        <TokenSummary token={token} accounts={accounts} primarySale={primarySaleState(token, listings)} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">공동 감정</h2>
        {/* b-signed 조회가 느려도 나머지 내용은 먼저 보이도록 따로 기다린다 (D18) */}
        <Suspense fallback={<p className="text-sm text-ink-soft">감정 인증서 불러오는 중…</p>}>
          <AppraisalSection tokenId={token.tokenId} holder={holder} />
        </Suspense>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">거래 이력 요약</h2>
        <TokenAiSummary tokenId={token.tokenId} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">거래 이력</h2>
        <TradeTimeline
          tokenId={token.tokenId}
          editionId={token.edition.id}
          history={history}
          accounts={accounts}
          conditionRecords={conditionRecords}
          priorConditions={priorConditions}
        />
      </section>
    </div>
  );
}
