import { Suspense } from "react";
import { requirePageSession } from "@/lib/auth/guard";
import { getAppraisalOrigin } from "@/lib/config/appraisal";
import { getMarketReader } from "@/lib/data";
import { getTokenName } from "@/lib/data/ipfs/tokenMetadata";
import { hasRole } from "@/lib/domain/auth";
import { AccountPanel } from "./_components/AccountPanel";
import { AppraisalTokenList } from "./_components/AppraisalTokenList";
import { WalletLinkPanel } from "./_components/WalletLinkPanel";

/**
 * 공동 감정 (proposal.md D17·D18, docs/architecture.md 10장)
 * Keycloak 로그인이 필요한 화면이다. 로그인하지 않았으면 로그인으로 보내고, SSO 세션이 있으면 입력 없이 돌아온다.
 */
export default function AppraisalPage() {
  return (
    <main className="flex flex-col gap-8">
      <h1 className="text-3xl sm:text-4xl">공동 감정</h1>
      <Suspense fallback={<p className="text-sm text-ink-soft">불러오는 중…</p>}>
        <AppraisalContent />
      </Suspense>
    </main>
  );
}

async function AppraisalContent() {
  const session = await requirePageSession("/appraisal");
  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">내 계정</h2>
        <AccountPanel session={session} appraisalOrigin={getAppraisalOrigin()} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">지갑 연동</h2>
        {hasRole(session, "member") ? (
          <WalletLinkPanel linkedWallet={session.wallet} />
        ) : (
          <p className="notice-warn">회원 권한이 있는 계정만 지갑을 연동할 수 있습니다.</p>
        )}
      </section>
      {hasRole(session, "member") && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">감정 신청</h2>
          {session.wallet ? (
            <Suspense fallback={<p className="text-sm text-ink-soft">보유 NFT 불러오는 중…</p>}>
              <OwnedTokens wallet={session.wallet} />
            </Suspense>
          ) : (
            <p className="text-sm text-ink-soft">지갑을 연동하면 그 지갑이 가진 NFT의 공동 감정을 신청할 수 있습니다.</p>
          )}
        </section>
      )}
    </>
  );
}

async function OwnedTokens({ wallet }: { wallet: string }) {
  const tokens = await getMarketReader().getTokensByOwner(wallet);
  const names = Object.fromEntries(await Promise.all(tokens.map(async (t) => [t.tokenId, await getTokenName(t.tokenURI)] as const)));
  return <AppraisalTokenList tokens={tokens} names={names} />;
}
