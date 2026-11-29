/**
 * 도메인 타입 (서버·클라이언트 공용, 외부 의존 없음)
 *
 * - 금액(wei)은 bigint, ID·시각(초)은 number로 표현한다.
 * - enum 배열의 순서는 컨트랙트 enum 순서와 같아야 한다 (BSideNFT.Policy, BSideEscrow.Status / CancelReason).
 */

export const POLICIES = ["PriceCap", "Royalty", "Free"] as const;
export type Policy = (typeof POLICIES)[number];

export const LISTING_STATUSES = ["LISTED", "LOCKED", "COMPLETED", "CANCELLED", "DISPUTED"] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const CANCEL_REASONS = ["SellerCancelled", "SellerRefunded", "DisputeRefunded"] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];

/** NFT 정보와 현재 소유자 (BSideNFT.getTokens) */
export interface Token {
  tokenId: number;
  owner: string;
  /** 현재 소유자가 에스크로 컨트랙트인지 (판매 등록~거래 종료 사이) */
  inEscrow: boolean;
  artist: string;
  initialPrice: bigint;
  policy: Policy;
  policyBps: number;
  /** 최초 판매 자격 종료 여부 (D9). 플랫폼 최초 판매 완료와 다른 개념이다. */
  primaryEnded: boolean;
  /** 메타데이터 주소. 같은 에디션의 NFT는 같은 값이다 */
  tokenURI: string;
  edition: TokenEdition;
}

/** NFT가 속한 에디션과 일련번호 (D16). 단품은 size = 1 */
export interface TokenEdition {
  /** 에디션 ID (1부터) */
  id: number;
  /** 일련번호 1 ~ size */
  serial: number;
  /** 에디션 발행 수량 (1 ~ 100) */
  size: number;
}

/** 에스크로 거래 (BSideEscrow.getListings). 현재 상태는 항상 이 값으로 판단한다. */
export interface Listing {
  listingId: number;
  tokenId: number;
  seller: string;
  /** 구매 전에는 null */
  buyer: string | null;
  price: bigint;
  conditionCID: string;
  status: ListingStatus;
  isPrimary: boolean;
  listedAt: number;
  /** 구매 전에는 null */
  lockedAt: number | null;
  /** 종료(COMPLETED, CANCELLED) 전에는 null */
  closedAt: number | null;
  /** 수령 승인 기한 = lockedAt + confirmPeriod. 구매 전에는 null */
  deadline: number | null;
  /** 이 거래가 생긴 에디션 최초 판매글 ID (D16). 일반 판매 등록이면 null */
  saleId: number | null;
}

/** 화면에 표시할 계정 정보 (D7: 관리자가 등록한 아티스트 활동명과 인증 여부) */
export interface AccountProfile {
  address: string;
  /** 관리자가 등록한 활동명. 등록 기록이 없으면 null (승인 회수 후에도 남는다) */
  artistName: string | null;
  /** 현재 아티스트 권한(ARTIST_ROLE)이 있는지 = 인증 표시 여부 */
  verifiedArtist: boolean;
}

/** 소문자 주소 → 계정 정보 */
export type AccountDirectory = Record<string, AccountProfile>;

export interface ListingWithToken {
  listing: Listing;
  token: Token;
}

/**
 * 에디션 최초 판매글 (BSideEscrow.getPrimarySales, D16).
 * 판매글 하나에서 여러 구매자가 한 개씩 사고, 구매마다 일반 거래(LOCKED)가 하나씩 생긴다.
 */
export interface PrimarySale {
  saleId: number;
  editionId: number;
  artist: string;
  /** 판매가 = 에디션 최초 판매가 (D1) */
  price: bigint;
  /** 최초 판매 상태 기록 CID. 이 판매글로 생긴 모든 거래가 같은 기록을 쓴다 */
  conditionCID: string;
  open: boolean;
  openedAt: number;
  /** 닫히기 전에는 null */
  closedAt: number | null;
  /** 지금 살 수 있는 개수 (아티스트 보유 + 최초 판매 자격). 닫힌 판매글이면 0 */
  available: number;
}

/** 판매글과 에디션 대표 토큰(일련번호 1번, 정책·메타데이터·에디션 크기 표시용) */
export interface PrimarySaleWithToken {
  sale: PrimarySale;
  token: Token;
}

/** 최초 판매 표시 상태 (architecture.md 4.1 "최초 판매 자격"과 "플랫폼 최초 판매 완료" 구분) */
export type PrimarySaleState = "available" | "soldOnPlatform" | "endedOffPlatform";

interface TradeEventBase {
  listingId: number;
  /** 블록 시각(초). 알 수 없으면 null */
  timestamp: number | null;
  /** 이벤트 로그에서 얻은 경우에만 존재 */
  txHash: string | null;
}

/** NFT별 거래 이력 항목 (에스크로 이벤트) */
export type TradeEvent = TradeEventBase &
  (
    | { kind: "Listed"; seller: string; price: bigint; conditionCID: string; isPrimary: boolean }
    | { kind: "Purchased"; buyer: string }
    | { kind: "Disputed"; buyer: string }
    | { kind: "DisputeResolved"; refundBuyer: boolean }
    | {
        kind: "Completed";
        seller: string;
        buyer: string;
        price: bigint;
        /** 거래 기록으로 대체 표시할 때는 알 수 없으므로 null */
        royalty: bigint | null;
        conditionCID: string;
      }
    | { kind: "Cancelled"; reason: CancelReason | null }
  );

export interface TokenHistory {
  /** events: 이벤트 로그 / listings: 로그 조회 실패 시 거래 기록의 시각으로 대체 (architecture.md 6.1) */
  source: "events" | "listings";
  events: TradeEvent[];
}
