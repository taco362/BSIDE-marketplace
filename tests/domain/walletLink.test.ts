import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Wallet, verifyMessage } from "ethers";
import { buildWalletLinkMessage, isWalletAddress, type WalletLinkFields } from "../../lib/domain/walletLink";

const BASE: WalletLinkFields = {
  sub: "11111111-2222-3333-4444-555555555555",
  wallet: "0xAbCdEf0123456789aBCDef0123456789abcdef01",
  chainId: 11155111,
  origin: "http://market.localhost:3000",
  nonce: "0123456789abcdef0123456789abcdef",
  issuedAt: 1_800_000_000,
  expiresAt: 1_800_000_300,
};

describe("buildWalletLinkMessage", () => {
  it("목적·계정·지갑(소문자)·체인·사이트·nonce·유효기간을 모두 담는다", () => {
    const message = buildWalletLinkMessage(BASE);
    assert.match(message, /^B-SIDE 계정-지갑 연동\n목적: /);
    for (const part of [
      `계정: ${BASE.sub}`,
      `지갑: ${BASE.wallet.toLowerCase()}`,
      "체인: 11155111",
      "사이트: http://market.localhost:3000",
      `nonce: ${BASE.nonce}`,
      "발급 시각: 1800000000",
      "만료 시각: 1800000300",
    ]) {
      assert.ok(message.includes(part), part);
    }
  });

  it("값이 하나라도 다르면 문장이 달라진다 (다른 계정·nonce·사이트로 서명 재사용 불가)", () => {
    const base = buildWalletLinkMessage(BASE);
    const variants: Partial<WalletLinkFields>[] = [
      { sub: "other" },
      { wallet: "0x0000000000000000000000000000000000000001" },
      { chainId: 1 },
      { origin: "http://evil.localhost:3000" },
      { nonce: "ffffffffffffffffffffffffffffffff" },
      { issuedAt: BASE.issuedAt + 1 },
      { expiresAt: BASE.expiresAt + 1 },
    ];
    for (const variant of variants) {
      assert.notEqual(buildWalletLinkMessage({ ...BASE, ...variant }), base, JSON.stringify(variant));
    }
  });

  it("지갑 주소 대소문자와 관계없이 같은 문장", () => {
    assert.equal(buildWalletLinkMessage(BASE), buildWalletLinkMessage({ ...BASE, wallet: BASE.wallet.toLowerCase() }));
  });

  it("서명자 복원: 같은 문장이면 서명한 지갑, 다른 nonce 문장이면 다른 주소", async () => {
    const wallet = Wallet.createRandom();
    const fields = { ...BASE, wallet: wallet.address };
    const signature = await wallet.signMessage(buildWalletLinkMessage(fields));
    assert.equal(verifyMessage(buildWalletLinkMessage(fields), signature), wallet.address);
    const replayed = verifyMessage(buildWalletLinkMessage({ ...fields, nonce: "ffffffffffffffffffffffffffffffff" }), signature);
    assert.notEqual(replayed, wallet.address);
  });
});

describe("isWalletAddress", () => {
  it("0x + 16진수 40자만", () => {
    assert.equal(isWalletAddress(BASE.wallet), true);
    assert.equal(isWalletAddress("0x123"), false);
    assert.equal(isWalletAddress(42), false);
  });
});
