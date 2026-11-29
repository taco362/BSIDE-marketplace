/**
 * 한정판 에디션 (D16): 발행 수량 확인과 일련번호 표시
 * 컨트랙트 BSideNFT.MAX_EDITION_SIZE와 같은 값을 쓴다. 최종 검증은 컨트랙트가 한다.
 */
import type { TokenEdition } from "./types";

/** 한 에디션(1회 발행)의 최대 수량 (BSideNFT.MAX_EDITION_SIZE) */
export const MAX_EDITION_SIZE = 100;

/** 발행 수량 입력 → 1 ~ MAX_EDITION_SIZE 정수. 형식이 틀리면 null */
export function parseEditionQuantity(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[0-9]+$/.test(trimmed)) return null;
  const quantity = Number(trimmed);
  return quantity >= 1 && quantity <= MAX_EDITION_SIZE ? quantity : null;
}

/** 발행 수량 입력 확인. 문제가 없으면 null */
export function checkEditionQuantity(text: string): string | null {
  return parseEditionQuantity(text) === null ? `발행 수량은 1~${MAX_EDITION_SIZE} 사이의 정수로 입력하세요.` : null;
}

/** "100개 중 37번". 단품(수량 1)은 번호를 표시하지 않으므로 null */
export function editionLabel(edition: TokenEdition): string | null {
  return edition.size > 1 ? `${edition.size}개 중 ${edition.serial}번` : null;
}

/**
 * 에디션 최초 판매글의 남은 수량 표시 (D16).
 * 0개는 품절이 아닐 수 있다: 구매 후 수령 대기 중인 거래가 환불되면 그 번호가 다시 판매된다.
 */
export function saleStockLabel(available: number, size: number): string {
  return available > 0 ? `남은 ${available}개 / 전체 ${size}개` : `지금 구매 가능한 NFT 없음 / 전체 ${size}개`;
}

/** 발행 결과의 토큰 범위 표시: "#201" 또는 "#201~#300" */
export function tokenRangeLabel(tokenIds: readonly number[]): string {
  if (tokenIds.length === 0) return "";
  const first = Math.min(...tokenIds);
  const last = Math.max(...tokenIds);
  return first === last ? `#${first}` : `#${first}~#${last}`;
}
