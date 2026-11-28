import "server-only";

/**
 * NFT 메타데이터 조회: 상품 이름과 대표 이미지 (docs/architecture.md 6.1, 6.6)
 * 페이지가 카드마다 호출해 결과 Promise를 넘기고, 이름·이미지는 <Suspense> 안에서 따로 표시한다.
 * tokenURI가 "ipfs://<CID>"일 때만 게이트웨이에 요청한다 (임의 URL 요청 금지).
 * 오류를 던지지 않는다. 값이 없거나 읽지 못하면 null (화면은 "NFT #n", 이미지 자리 안내로 대신 표시).
 */
import { cache } from "react";
import { cidFromIpfsUri } from "@/lib/domain/conditionRecord";
import { parseTokenImage, parseTokenName } from "@/lib/domain/metadata";
import { GatewayError, fetchIpfsJson } from "@/lib/ipfs/gateway";

/** 같은 요청 안에서 같은 tokenURI는 한 번만 읽는다. 이름과 이미지가 이 결과를 함께 쓴다 */
const getTokenMetadata = cache(async (tokenURI: string): Promise<unknown> => {
  const cid = cidFromIpfsUri(tokenURI);
  if (!cid) return null;
  try {
    return await fetchIpfsJson(cid);
  } catch (error) {
    if (!(error instanceof GatewayError)) console.error("[tokenMetadata] 예상하지 못한 오류", cid, error);
    return null;
  }
});

export async function getTokenName(tokenURI: string): Promise<string | null> {
  return parseTokenName(await getTokenMetadata(tokenURI));
}

/** 대표 이미지 CID */
export async function getTokenImage(tokenURI: string): Promise<string | null> {
  return parseTokenImage(await getTokenMetadata(tokenURI));
}
