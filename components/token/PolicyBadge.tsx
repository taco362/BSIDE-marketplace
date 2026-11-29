import { POLICY_LABELS, formatBps } from "@/lib/domain/policy";
import type { Policy } from "@/lib/domain/types";

const POLICY_STYLES: Record<Policy, string> = {
  PriceCap: "border-ink bg-ink text-paper",
  Royalty: "border-pink bg-pink text-[#10142f]",
  Free: "border-ink text-ink",
};

/** 재판매 정책 배지 (예: "정가 보호형 120%", "창작자 상생형 5%") */
export function PolicyBadge({ policy, policyBps }: { policy: Policy; policyBps: number }) {
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${POLICY_STYLES[policy]}`}>
      {POLICY_LABELS[policy]}
      {policy !== "Free" && ` ${formatBps(policyBps)}`}
    </span>
  );
}
