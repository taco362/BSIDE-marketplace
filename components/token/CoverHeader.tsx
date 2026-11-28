import { Suspense, type ReactNode } from "react";
import { TokenCover, TokenCoverEmpty } from "./TokenCover";

/**
 * 페이지 머리: 대표 이미지(재킷)와 상품 이름(h1). 토큰 페이지·거래 상세가 같이 쓴다 (architecture.md 3.3).
 * 이름·이미지는 페이지가 기다리지 않고 넘긴다. 읽기 전·실패 시 fallbackName("NFT #n")으로 표시한다.
 * children은 이름 아래 줄 (발행 아티스트, 가격·상태 등).
 */
export function CoverHeader({
  name,
  image,
  fallbackName,
  children,
}: {
  name: Promise<string | null>;
  image: Promise<string | null>;
  fallbackName: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-8">
      <div className="aspect-square w-48 shrink-0 overflow-hidden border border-zinc-300 bg-zinc-100 sm:w-56 dark:border-zinc-700 dark:bg-zinc-900">
        <Suspense fallback={<TokenCoverEmpty text="이미지 불러오는 중…" />}>
          <TokenCover image={image} name={name} fallbackName={fallbackName} />
        </Suspense>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <Suspense fallback={<Title text={fallbackName} />}>
          <CoverTitle name={name} fallbackName={fallbackName} />
        </Suspense>
        {children}
      </div>
    </div>
  );
}

async function CoverTitle({ name, fallbackName }: { name: Promise<string | null>; fallbackName: string }) {
  return <Title text={(await name) ?? fallbackName} />;
}

function Title({ text }: { text: string }) {
  return <h1 className="break-words text-3xl sm:text-4xl">{text}</h1>;
}
