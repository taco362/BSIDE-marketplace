/**
 * 조회 인터페이스 (docs/architecture.md 6.1)
 * 화면은 이 인터페이스와 lib/domain 타입에만 의존한다. 구현체: chain/chainReader.ts (MVP)
 * 메서드는 화면에서 실제로 쓰는 것만 둔다.
 */
import type {
  AccountDirectory,
  AccountProfile,
  Listing,
  ListingWithToken,
  PrimarySaleWithToken,
  Token,
  TokenHistory,
} from "@/lib/domain/types";

export interface MarketReader {
  /** 판매 중(LISTED)인 거래와 토큰 정보. 거래 ID 내림차순(최근 등록 순) */
  getActiveListings(): Promise<ListingWithToken[]>;
  /** 거래 1건과 토큰 정보. 없으면 null */
  getListing(listingId: number): Promise<ListingWithToken | null>;
  /** 토큰 1개. 없으면 null */
  getToken(tokenId: number): Promise<Token | null>;
  /** 해당 토큰의 모든 거래. 거래 ID 오름차순 */
  getListingsByToken(tokenId: number): Promise<Listing[]>;
  /** 해당 토큰의 거래 이력 타임라인. 시간 오름차순 */
  getTokenHistory(tokenId: number): Promise<TokenHistory>;
  /** 화면에 표시할 주소들의 활동명·인증 여부 (D7). 빈 값과 중복은 무시한다. 결과 키는 소문자 주소 */
  getAccounts(addresses: (string | null | undefined)[]): Promise<AccountDirectory>;

  // ── 6단계: 거래 화면 ──
  /** 해당 주소가 현재 소유한 NFT (에스크로에 예치된 NFT는 제외). 토큰 ID 오름차순 */
  getTokensByOwner(owner: string): Promise<Token[]>;
  /** 해당 주소가 판매자 또는 구매자인 거래. 거래 ID 내림차순 */
  getListingsByAccount(account: string): Promise<{ selling: ListingWithToken[]; buying: ListingWithToken[] }>;
  /** 출금 대기액 (wei) */
  getPendingWithdrawal(account: string): Promise<bigint>;
  /** 등록된 적이 있는 아티스트 (회수 포함, 처음 등록 순) */
  getArtists(): Promise<AccountProfile[]>;
  /** 관리자 주소 (MVP: 배포 계정 1개, architecture.md 8.3) */
  getAdmin(): Promise<string>;

  // ── Phase 2: 분쟁 중재 ──
  /** 분쟁 중(DISPUTED)인 거래와 토큰 정보. 거래 ID 오름차순(오래 기다린 거래부터) */
  getDisputedListings(): Promise<ListingWithToken[]>;

  // ── 에디션 최초 판매글 (D16, E2) ──
  /** 열려 있는 판매글. 판매글 ID 내림차순(최근 순) */
  getOpenPrimarySales(): Promise<PrimarySaleWithToken[]>;
  /** 판매글 1건. 없으면 null */
  getPrimarySale(saleId: number): Promise<PrimarySaleWithToken | null>;
  /** 해당 아티스트가 연 판매글 (닫힌 것 포함). 판매글 ID 내림차순 */
  getPrimarySalesByArtist(artist: string): Promise<PrimarySaleWithToken[]>;
  /** 판매글에서 생긴 거래. 거래 ID 내림차순 */
  getListingsBySale(saleId: number): Promise<ListingWithToken[]>;
}
