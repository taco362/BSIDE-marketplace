/**
 * 계정-지갑 연동 API 호출 (클라이언트 전용, docs/architecture.md 10.4)
 * 서버가 만든 문장에 MetaMask로 서명하고(가스비 없음), 서버가 서명을 확인해 Keycloak에 기록한다.
 */
import type { Signer } from "ethers";
import { UserFacingError } from "@/lib/domain/errors";

export class WalletLinkRequestError extends UserFacingError {}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new WalletLinkRequestError("서버에 연결할 수 없습니다.");
  }
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new WalletLinkRequestError(data?.error ?? `요청에 실패했습니다 (HTTP ${response.status}).`);
  return data;
}

/** nonce 발급 → 서명 → 확인·기록. 연동된 지갑 주소를 돌려준다 */
export async function linkWallet(signer: Signer): Promise<string> {
  const wallet = await signer.getAddress();
  const { message } = await postJson<{ message: string }>("/api/account/wallet-link/nonce", { wallet });
  const signature = await signer.signMessage(message);
  const result = await postJson<{ wallet: string }>("/api/account/wallet-link", { signature });
  return result.wallet;
}
