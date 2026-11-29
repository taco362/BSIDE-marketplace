import { ipfsToUrl } from "@/lib/config/ipfs";

/**
 * 상품 대표 이미지 (발행 메타데이터의 image, 정사각형 재킷 모양). 부모가 <Suspense fallback={<TokenCoverEmpty …/>}>로 감싼다.
 * 상품 사진은 구매 판단 근거이므로 색 효과를 넣지 않는다 (architecture.md 3.3).
 */
export async function TokenCover({
  image,
  name,
  fallbackName,
}: {
  image: Promise<string | null>;
  /** 대체 텍스트용 상품 이름. 없으면 fallbackName */
  name: Promise<string | null>;
  fallbackName: string;
}) {
  const [cid, title] = await Promise.all([image, name]);
  if (!cid) return <TokenCoverEmpty text="대표 이미지 없음" />;
  return (
    // IPFS 게이트웨이 이미지: 원격 이미지 최적화 설정 없이 원본을 그대로 표시한다
    // eslint-disable-next-line @next/next/no-img-element
    <img src={ipfsToUrl(cid)} alt={`${title ?? fallbackName} 대표 이미지`} loading="lazy" className="size-full object-cover" />
  );
}

export function TokenCoverEmpty({ text }: { text: string }) {
  return (
    <span className="flex size-full items-center justify-center bg-zinc-100 text-sm text-ink-soft dark:bg-zinc-900">
      {text}
    </span>
  );
}
