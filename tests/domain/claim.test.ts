/** 기한 경과 일괄 정산 대상 (D2·D16) */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_CLAIM_BATCH, chunk, claimableListingIds } from "@/lib/domain/claim";
import { SELLER, listing } from "./fixtures";

describe("정산 청구 대상 claimableListingIds", () => {
  const now = 10_000;
  const rows = [
    listing({ listingId: 3, status: "LOCKED", deadline: now }), // 기한 = 지금 → 가능 (컨트랙트도 now ≥ deadline)
    listing({ listingId: 1, status: "LOCKED", deadline: now - 1 }),
    listing({ listingId: 2, status: "LOCKED", deadline: now + 1 }), // 기한 전
    listing({ listingId: 4, status: "DISPUTED", deadline: now - 1 }),
    listing({ listingId: 5, status: "COMPLETED", deadline: now - 1 }),
    listing({ listingId: 6, status: "LOCKED", deadline: now - 1, seller: "0x" + "5".repeat(40) }), // 남의 거래
  ];
  it("LOCKED·본인·기한 경과만, 거래 ID 오름차순 (주소 대소문자 무시)", () => {
    assert.deepEqual(claimableListingIds(rows, SELLER.toUpperCase().replace("0X", "0x"), now), [1, 3]);
  });
});

describe("나누기 chunk", () => {
  it("컨트랙트 상한(100건)씩 나눈다", () => {
    assert.equal(MAX_CLAIM_BATCH, 100);
    const ids = Array.from({ length: 205 }, (_, i) => i + 1);
    assert.deepEqual(chunk(ids, MAX_CLAIM_BATCH).map((c) => c.length), [100, 100, 5]);
    assert.deepEqual(chunk([], 100), []);
  });
});
