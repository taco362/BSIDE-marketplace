/**
 * 기한 경과 정산 청구 대상 고르기 (D2, 에디션 판매글의 일괄 정산 D16)
 * 화면 안내용이다. 블록 시각 기준의 최종 판정은 컨트랙트(claimAfterTimeoutBatch)가 하며, 맞지 않는 거래는 건너뛴다.
 */
import { isSameAddress } from "./format";
import type { Listing } from "./types";

/** BSideEscrow.MAX_CLAIM_BATCH: 트랜잭션 한 번에 정산 청구할 수 있는 최대 거래 수 */
export const MAX_CLAIM_BATCH = 100;

/** 판매자가 지금 정산을 청구할 수 있는 거래 ID (LOCKED, 판매자 본인, 기한 경과). 거래 ID 오름차순 */
export function claimableListingIds(
  listings: readonly Pick<Listing, "listingId" | "seller" | "status" | "deadline">[],
  seller: string,
  nowSeconds: number,
): number[] {
  return listings
    .filter(
      (l) =>
        l.status === "LOCKED" && isSameAddress(l.seller, seller) && l.deadline !== null && nowSeconds >= l.deadline,
    )
    .map((l) => l.listingId)
    .sort((a, b) => a - b);
}

/** 목록을 size개씩 나눈다 (일괄 정산을 트랜잭션 여러 번으로 나눌 때) */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}
