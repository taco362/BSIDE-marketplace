/**
 * 토큰 페이지 트랙리스트 (docs/architecture.md 3.3). 외부 의존 없음.
 * 음반 뒷면처럼 최초 판매는 A면, 재판매(아티스트 재판매 D10 포함)는 B면으로 나누고, 면마다 거래 순서대로 번호를 붙인다.
 */
import type { Listing, TradeEvent } from "./types";

export interface Track {
  /** "A1", "B2" … */
  code: string;
  listing: Listing;
}

export interface TracklistSides {
  a: Track[];
  b: Track[];
}

/** 거래 ID 오름차순(등록 순서)으로 면을 나눠 번호를 붙인다. 취소된 거래도 기록이므로 포함한다 */
export function tracklistSides(listings: Listing[]): TracklistSides {
  const sorted = [...listings].sort((x, y) => x.listingId - y.listingId);
  const number = (side: "A" | "B", items: Listing[]) => items.map((listing, i) => ({ code: `${side}${i + 1}`, listing }));
  return {
    a: number("A", sorted.filter((l) => l.isPrimary)),
    b: number("B", sorted.filter((l) => !l.isPrimary)),
  };
}

/**
 * 완료 거래에서 아티스트에게 지급된 로열티 합계 (wei).
 * 완료 거래의 로열티를 하나라도 알 수 없으면(이벤트 로그 대신 거래 기록으로 조회한 경우) 합계를 내지 않고 null.
 */
export function totalRoyalty(events: TradeEvent[]): bigint | null {
  let total = BigInt(0);
  for (const event of events) {
    if (event.kind !== "Completed") continue;
    if (event.royalty === null) return null;
    total += event.royalty;
  }
  return total;
}
