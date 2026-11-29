import { POLICY_LABELS, formatBps } from "@/lib/domain/policy";
import type { Policy } from "@/lib/domain/types";

/** 스티커 두 줄: 정책 이름(짧게)과 수치 */
const STICKER_LINES: Record<Policy, (bps: number) => [string, string]> = {
  PriceCap: (bps) => ["정가 보호", `상한 ${formatBps(bps)}`],
  Royalty: (bps) => ["창작자 상생", `로열티 ${formatBps(bps)}`],
  Free: () => ["자유 거래", "제한 없음"],
};

/** 정책마다 잉크 색을 나눈다. 핑크 면 위 글자는 어두운 잉크로 대비를 지킨다 */
const STICKER_STYLES: Record<Policy, string> = {
  PriceCap: "bg-ink text-paper",
  Royalty: "bg-pink text-[#10142f]",
  Free: "border-2 border-ink bg-paper text-ink",
};

/**
 * 재판매 정책 스티커 (판매 목록 카드의 이미지 모서리). 중고 음반 가게의 가격 스티커 모양.
 * 다른 화면의 정책 표시는 PolicyBadge를 쓴다.
 */
export function PolicySticker({ policy, policyBps }: { policy: Policy; policyBps: number }) {
  const [title, value] = STICKER_LINES[policy](policyBps);
  return (
    <span
      title={`${POLICY_LABELS[policy]} 재판매 정책`}
      className={`flex size-[4.75rem] -rotate-6 flex-col items-center justify-center rounded-full text-center leading-tight ${STICKER_STYLES[policy]}`}
    >
      <span className="text-[0.8125rem] font-bold">{title}</span>
      <span className="text-[0.6875rem] font-medium">{value}</span>
    </span>
  );
}
