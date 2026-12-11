import "server-only";

/**
 * 계정-지갑 연동 확인 (proposal.md D17, docs/architecture.md 10.4)
 * 1. 발급: 128비트 nonce를 만들어 계정·지갑·유효기간과 함께 암호화 쿠키에 둔다.
 * 2. 확인: 쿠키 값으로 문장을 다시 만들어 서명자를 복원하고, 계정·유효기간·1회 사용을 확인한다.
 * 사용한 nonce는 만료 시각까지 서버 메모리에 기록해, 쿠키를 복사해 다시 보내도 쓰이지 않게 한다.
 */
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { verifyMessage } from "ethers";
import { DEPLOYMENT } from "@/lib/contracts";
import { type AccountSession } from "@/lib/domain/auth";
import { isSameAddress } from "@/lib/domain/format";
import { WALLET_LINK_TTL_SECONDS, buildWalletLinkMessage, type WalletLinkFields } from "@/lib/domain/walletLink";
import { getAuthEnv } from "./env";
import { cookieOptions } from "./session";
import { seal, unseal } from "./seal";

const NONCE_COOKIE = "bside_market_wallet_nonce";

export class WalletLinkError extends Error {
  constructor(
    readonly status: 400 | 401 | 409,
    message: string,
  ) {
    super(message);
  }
}

const store = globalThis as typeof globalThis & { __bsideUsedWalletNonces?: Map<string, number> };
const usedNonces = (store.__bsideUsedWalletNonces ??= new Map<string, number>());

function markNonceUsed(nonce: string, until: number, now: number): boolean {
  for (const [value, expiry] of usedNonces) if (expiry <= now) usedNonces.delete(value);
  if (usedNonces.has(nonce)) return false;
  usedNonces.set(nonce, until);
  return true;
}

/** nonce를 발급하고, 사용자가 서명할 문장을 돌려준다 (Route Handler에서 호출) */
export async function issueWalletLinkNonce(session: AccountSession, wallet: string): Promise<WalletLinkFields> {
  const now = Math.floor(Date.now() / 1000);
  const fields: WalletLinkFields = {
    sub: session.sub,
    wallet: wallet.toLowerCase(),
    chainId: DEPLOYMENT.chainId,
    origin: getAuthEnv().appOrigin,
    nonce: randomBytes(16).toString("hex"),
    issuedAt: now,
    expiresAt: now + WALLET_LINK_TTL_SECONDS,
  };
  (await cookies()).set(
    NONCE_COOKIE,
    await seal("wallet-nonce", { ...fields }, WALLET_LINK_TTL_SECONDS),
    cookieOptions(WALLET_LINK_TTL_SECONDS),
  );
  return fields;
}

/** 서명을 확인하고 연동할 지갑 주소(소문자)를 돌려준다. 실패하면 WalletLinkError */
export async function verifyWalletLink(session: AccountSession, signature: unknown): Promise<string> {
  const jar = await cookies();
  const fields = await unseal<WalletLinkFields>("wallet-nonce", jar.get(NONCE_COOKIE)?.value);
  jar.delete(NONCE_COOKIE);
  const now = Math.floor(Date.now() / 1000);

  if (!fields) throw new WalletLinkError(400, "연동 요청이 없거나 만료되었습니다. 처음부터 다시 시도하세요.");
  if (fields.sub !== session.sub) throw new WalletLinkError(401, "연동 요청을 만든 계정과 로그인 계정이 다릅니다.");
  if (fields.expiresAt <= now) throw new WalletLinkError(400, "연동 서명 유효 시간(5분)이 지났습니다. 다시 시도하세요.");
  if (!markNonceUsed(fields.nonce, fields.expiresAt, now)) throw new WalletLinkError(400, "이미 사용한 연동 요청입니다. 다시 시도하세요.");
  if (typeof signature !== "string" || !/^0x[0-9a-fA-F]+$/.test(signature)) throw new WalletLinkError(400, "서명이 없습니다.");

  let signer: string;
  try {
    signer = verifyMessage(buildWalletLinkMessage(fields), signature);
  } catch {
    throw new WalletLinkError(400, "서명을 해석할 수 없습니다. 다시 시도하세요.");
  }
  if (!isSameAddress(signer, fields.wallet)) {
    throw new WalletLinkError(400, "서명한 지갑이 연동하려는 지갑과 다릅니다. MetaMask 계정을 확인하세요.");
  }
  return fields.wallet;
}
