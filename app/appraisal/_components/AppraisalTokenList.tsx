import Link from "next/link";
import { editionLabel } from "@/lib/domain/edition";
import type { Token } from "@/lib/domain/types";
import { RequestAppraisalButton } from "./RequestAppraisalButton";

/**
 * 연동 지갑이 가진 NFT와 감정 신청 버튼 (D18)
 * 판매 등록 중(에스크로 보관)인 NFT는 목록에 나오지 않는다. 신청 자격은 서버와 b-signed가 다시 확인한다.
 */
export function AppraisalTokenList({ tokens, names }: { tokens: Token[]; names: Record<number, string | null> }) {
  if (tokens.length === 0) {
    return <p className="text-sm text-ink-soft">연동된 지갑이 가진 NFT가 없습니다. 판매 등록 중인 NFT는 등록을 취소해야 신청할 수 있습니다.</p>;
  }
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
      {tokens.map((token) => (
        <li key={token.tokenId} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link href={`/tokens/${token.tokenId}`} className="font-medium underline underline-offset-2">
              {names[token.tokenId] ?? `NFT #${token.tokenId}`}
            </Link>
            <span className="text-ink-soft">#{token.tokenId}</span>
            {editionLabel(token.edition) && <span className="text-ink-soft">{editionLabel(token.edition)}</span>}
          </div>
          <RequestAppraisalButton tokenId={token.tokenId} />
        </li>
      ))}
    </ul>
  );
}
