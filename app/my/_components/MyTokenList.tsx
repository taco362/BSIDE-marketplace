import Link from "next/link";
import { PolicyBadge } from "@/components/token/PolicyBadge";
import { formatEth, isSameAddress } from "@/lib/domain/format";
import { editionLabel } from "@/lib/domain/edition";
import type { Token } from "@/lib/domain/types";

/** 보유 NFT 목록 (에스크로에 예치된 NFT는 판매 거래에 나온다). 판매 등록 화면으로 들어가는 곳 */
export function MyTokenList({ tokens, account }: { tokens: Token[]; account: string }) {
  if (tokens.length === 0) {
    return <p className="text-sm text-ink-soft">보유한 NFT가 없습니다.</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
      {tokens.map((token) => {
        const primary = isSameAddress(token.artist, account) && !token.primaryEnded;
        return (
          <li key={token.tokenId} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Link href={`/tokens/${token.tokenId}`} className="font-medium underline underline-offset-2">
                NFT #{token.tokenId}
              </Link>
              {editionLabel(token.edition) && <span className="text-ink-soft">{editionLabel(token.edition)}</span>}
              <PolicyBadge policy={token.policy} policyBps={token.policyBps} />
              <span className="text-ink-soft">최초 판매가 {formatEth(token.initialPrice)}</span>
              {primary && <span className="text-ink-soft">· 최초 판매 가능</span>}
            </div>
            <Link
              href={`/sell/${token.tokenId}`}
              className="btn-secondary"
            >
              {primary ? "최초 판매 등록" : "판매 등록"}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
