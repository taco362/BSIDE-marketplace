import { Suspense } from "react";
import { AccountLabel } from "@/components/account/AccountLabel";
import { fallbackTitle } from "@/components/listing/ListingTitle";
import { TokenCover, TokenCoverEmpty } from "@/components/token/TokenCover";
import { accountOf } from "@/lib/domain/account";
import type { AccountDirectory, Token } from "@/lib/domain/types";

/**
 * 토큰 페이지 머리: 대표 이미지(재킷)와 상품 이름, 발행 아티스트.
 * 이름·이미지는 페이지가 기다리지 않고 넘긴다. 읽기 전·실패 시 "NFT #n"으로 표시한다.
 */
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
  const fallbackName = fallbackTitle(token.tokenId);
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-8">
      <div className="aspect-square w-48 shrink-0 overflow-hidden border border-zinc-300 bg-zinc-100 sm:w-56 dark:border-zinc-700 dark:bg-zinc-900">
        <Suspense fallback={<TokenCoverEmpty text="이미지 불러오는 중…" />}>
          <TokenCover image={image} name={name} fallbackName={fallbackName} />
        </Suspense>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Suspense fallback={<Title text={fallbackName} />}>
          <TokenTitle name={name} fallbackName={fallbackName} />
        </Suspense>
        <p className="flex flex-wrap items-center gap-x-2 text-ink-soft">
          <AccountLabel account={accountOf(accounts, token.artist)} />
          <span>발행</span>
        </p>
        <p className="text-sm text-ink-soft">NFT #{token.tokenId}</p>
      </div>
    </div>
  );
}

async function TokenTitle({ name, fallbackName }: { name: Promise<string | null>; fallbackName: string }) {
  return <Title text={(await name) ?? fallbackName} />;
}

function Title({ text }: { text: string }) {
  return <h1 className="break-words text-3xl sm:text-4xl">{text}</h1>;
}
