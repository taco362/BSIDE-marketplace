/**
 * Keycloak 계정-지갑 연동 서명 문장 (proposal.md D17, docs/architecture.md 10.4)
 * 서버와 브라우저가 같은 문장을 쓴다. 외부 의존 없음.
 */

/** 연동 서명 유효 시간 (초) */
export const WALLET_LINK_TTL_SECONDS = 300;

export interface WalletLinkFields {
  /** Keycloak 사용자 ID */
  sub: string;
  /** 연동할 지갑 주소 */
  wallet: string;
  chainId: number;
  /** 연동을 요청한 사이트 주소 */
  origin: string;
  /** 서버가 발급한 일회용 값 (16진수 32자) */
  nonce: string;
  /** 발급·만료 시각 (unix 초) */
  issuedAt: number;
  expiresAt: number;
}

export function isWalletAddress(value: unknown): value is string {
  return typeof value === "string" && /^0x[0-9a-fA-F]{40}$/.test(value);
}

/**
 * MetaMask에 표시되고 서명되는 문장 (EIP-191 personal_sign).
 * 목적·계정·지갑·체인·사이트·nonce·유효기간이 모두 들어가므로, 다른 계정·다른 용도·다른 시점의 서명으로 바꿔 쓸 수 없다.
 * 서버는 발급할 때 저장한 값으로 같은 문장을 다시 만들어 서명자를 확인한다.
 */
export function buildWalletLinkMessage(f: WalletLinkFields): string {
  return [
    "B-SIDE 계정-지갑 연동",
    "목적: Keycloak 계정과 지갑 주소 연동 (공동 감정 기능)",
    `계정: ${f.sub}`,
    `지갑: ${f.wallet.toLowerCase()}`,
    `체인: ${f.chainId}`,
    `사이트: ${f.origin}`,
    `nonce: ${f.nonce}`,
    `발급 시각: ${f.issuedAt}`,
    `만료 시각: ${f.expiresAt}`,
    "이 서명은 가스비가 들지 않으며 거래를 실행하지 않습니다.",
  ].join("\n");
}
