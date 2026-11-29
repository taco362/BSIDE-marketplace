import { STATUS_LABELS } from "@/lib/domain/format";
import type { ListingStatus } from "@/lib/domain/types";

/**
 * 거래 상태 배지. 색만으로 구분하지 않고 항상 글자를 함께 보인다 (architecture.md 3.3).
 * 진행 중은 테두리, 완료는 잉크 면, 분쟁은 리소 옐로 면, 취소는 흐리게.
 */
const STATUS_STYLES: Record<ListingStatus, string> = {
  LISTED: "border border-ink text-ink",
  LOCKED: "border border-overprint text-overprint",
  COMPLETED: "bg-ink text-paper",
  CANCELLED: "border border-zinc-300 text-ink-soft dark:border-zinc-700",
  DISPUTED: "bg-riso-yellow text-[#10142f]",
};

export function ListingStatusBadge({ status }: { status: ListingStatus }) {
  return (
    <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}>
      {STATUS_LABELS[status]}
    </span>
  );
}
