import { AccountLabel } from "@/components/account/AccountLabel";
import { fallbackTitle } from "@/components/listing/ListingTitle";
import { CoverHeader } from "@/components/token/CoverHeader";
import { accountOf } from "@/lib/domain/account";
import { editionLabel } from "@/lib/domain/edition";
import type { AccountDirectory, Token } from "@/lib/domain/types";

/** 토큰 페이지 머리: 대표 이미지와 상품 이름, 발행 아티스트 */
export function TokenHeader({
  token,
  accounts,
  name,
  image,
}: {
  token: Token;
  accounts: AccountDirectory;
  name: Promise<string | null>;
  image: Promise<string | null>;
}) {
  return (
    <CoverHeader name={name} image={image} fallbackName={fallbackTitle(token.tokenId)}>
      <p className="flex flex-wrap items-center gap-x-2 text-ink-soft">
        <AccountLabel account={accountOf(accounts, token.artist)} />
        <span>발행</span>
      </p>
      <p className="text-sm text-ink-soft">
        NFT #{token.tokenId}
        {editionLabel(token.edition) && ` · ${editionLabel(token.edition)}`}
      </p>
    </CoverHeader>
  );
}
