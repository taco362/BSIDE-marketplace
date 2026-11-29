/**
 * BSideNFT 쓰기 함수 (클라이언트 전용, docs/architecture.md 3장·6.2)
 * Signer는 hooks/useTx가 전달한다. 입력 형식은 화면에서 미리 확인하고, 최종 검증은 컨트랙트가 한다.
 */
import type { ContractTransactionResponse, Signer, TransactionReceipt } from "ethers";
import { ARTIST_ROLE, DEPLOYMENT, getNftContract } from "@/lib/contracts";
import { isSameAddress } from "@/lib/domain/format";
import { POLICIES, type Policy } from "@/lib/domain/types";

const ESCROW_ADDRESS = DEPLOYMENT.contracts.BSideEscrow.address;

export interface MintInput {
  /** ipfs://<메타데이터 CID> */
  metadataUri: string;
  /** 최초 판매가 (wei) */
  initialPrice: bigint;
  policy: Policy;
  /** PriceCap: 상한 bps, Royalty: 로열티 bps, Free: 0 */
  policyBps: number;
  /** 발행 수량 1 ~ 100 (에디션, D16). 단품은 1 */
  quantity: number;
}

/** 발행 (ARTIST_ROLE). 에디션 하나(NFT quantity개)가 연결된 계정에게 발행된다 (D16). */
export function mint(signer: Signer, input: MintInput): Promise<ContractTransactionResponse> {
  return getNftContract(signer).mint(
    input.metadataUri,
    input.initialPrice,
    POLICIES.indexOf(input.policy),
    input.policyBps,
    input.quantity,
  );
}

/** 발행 영수증의 Transfer(0 → 발행자) 이벤트에서 발행된 토큰 ID를 모두 찾는다 (오름차순). */
export function mintedTokenIds(receipt: TransactionReceipt): number[] {
  const iface = getNftContract(null).interface;
  const ids: number[] = [];
  for (const log of receipt.logs) {
    if (!isSameAddress(log.address, DEPLOYMENT.contracts.BSideNFT.address)) continue;
    const parsed = iface.parseLog({ topics: [...log.topics], data: log.data });
    if (parsed?.name === "Transfer" && BigInt(parsed.args.from) === BigInt(0)) ids.push(Number(parsed.args.tokenId));
  }
  return ids.sort((a, b) => a - b);
}

/**
 * 판매 등록 전 에스크로에 NFT 사용 승인. 지갑 단위로 한 번만 승인한다 (setApprovalForAll).
 * 에디션 여러 개를 팔 때 NFT마다 승인 서명을 받지 않기 위해서다. 에스크로는 list()에서 호출자가 소유자인 NFT만
 * 옮기므로(BSideEscrow.list), 이 승인으로 다른 사람이 내 NFT를 가져갈 수는 없다 (architecture.md 8장).
 * 이미 승인되어 있으면(전체 승인 또는 이 NFT만 승인) 트랜잭션을 보내지 않고 null을 반환한다.
 */
/**
 * 판매글 열기 전 에스크로 전체 승인 (setApprovalForAll). 판매글은 구매될 때 NFT를 옮기므로 NFT 한 개 승인으로는 안 된다.
 * 이미 전체 승인되어 있으면 null.
 */
export async function approveEscrowForAllIfNeeded(signer: Signer): Promise<ContractTransactionResponse | null> {
  const nft = getNftContract(signer);
  if ((await nft.isApprovedForAll(await signer.getAddress(), ESCROW_ADDRESS)) as boolean) return null;
  return nft.setApprovalForAll(ESCROW_ADDRESS, true);
}

export async function approveEscrowIfNeeded(
  signer: Signer,
  tokenId: number,
): Promise<ContractTransactionResponse | null> {
  const nft = getNftContract(signer);
  const owner = await signer.getAddress();
  if ((await nft.isApprovedForAll(owner, ESCROW_ADDRESS)) as boolean) return null;
  const approved = (await nft.getApproved(tokenId)) as string;
  if (isSameAddress(approved, ESCROW_ADDRESS)) return null;
  return nft.setApprovalForAll(ESCROW_ADDRESS, true);
}

/** 아티스트 승인 + 활동명 등록·변경 (관리자, D7) */
export function registerArtist(signer: Signer, address: string, name: string): Promise<ContractTransactionResponse> {
  return getNftContract(signer).registerArtist(address, name);
}

/** 아티스트 승인 회수 (관리자, D7). 활동명 기록은 남는다. */
export function revokeArtist(signer: Signer, address: string): Promise<ContractTransactionResponse> {
  return getNftContract(signer).revokeRole(ARTIST_ROLE, address);
}
