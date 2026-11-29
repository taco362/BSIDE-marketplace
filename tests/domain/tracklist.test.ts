/** 토큰 페이지 트랙리스트: 면 나누기와 로열티 합계 (architecture.md 3.3) */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDate } from "@/lib/domain/format";
import { totalRoyalty, tracklistSides } from "@/lib/domain/tracklist";
import type { TradeEvent } from "@/lib/domain/types";
import { ARTIST, BUYER, CID_A, ETH, SELLER, listing } from "./fixtures";

function completed(listingId: number, royalty: bigint | null): TradeEvent {
  return {
    kind: "Completed",
    listingId,
    timestamp: 3_000,
    txHash: null,
    seller: SELLER,
    buyer: BUYER,
    price: ETH,
    royalty,
    conditionCID: CID_A,
  };
}

describe("트랙리스트 면 나누기", () => {
  it("최초 판매는 A면, 재판매는 B면, 면마다 등록 순서로 번호를 붙인다 (취소 포함)", () => {
    const sides = tracklistSides([
      listing({ listingId: 4, isPrimary: false }),
      listing({ listingId: 1, isPrimary: true, seller: ARTIST, status: "CANCELLED" }),
      listing({ listingId: 2, isPrimary: true, seller: ARTIST }),
      listing({ listingId: 3, isPrimary: false, seller: ARTIST }), // 아티스트 재판매(D10)도 B면
    ]);
    assert.deepEqual(sides.a.map((t) => [t.code, t.listing.listingId]), [["A1", 1], ["A2", 2]]);
    assert.deepEqual(sides.b.map((t) => [t.code, t.listing.listingId]), [["B1", 3], ["B2", 4]]);
  });
  it("거래가 없으면 두 면 모두 비어 있다", () => {
    assert.deepEqual(tracklistSides([]), { a: [], b: [] });
  });
});

describe("로열티 합계", () => {
  it("완료 거래의 로열티를 더한다", () => {
    assert.equal(totalRoyalty([completed(1, BigInt(0)), completed(2, BigInt(5)), completed(3, BigInt(7))]), BigInt(12));
  });
  it("완료 거래가 없으면 0", () => {
    assert.equal(totalRoyalty([]), BigInt(0));
  });
  it("로열티를 알 수 없는 완료 거래가 있으면 null", () => {
    assert.equal(totalRoyalty([completed(1, BigInt(5)), completed(2, null)]), null);
  });
});

describe("날짜 표시", () => {
  it("한국 시간 날짜만 표시한다", () => {
    // 2026-11-27 15:00 UTC = 2026-11-28 00:00 KST
    assert.equal(formatDate(Date.UTC(2026, 10, 27, 15, 0, 0) / 1000), "2026. 11. 28.");
  });
});
