import Link from "next/link";
import { saleStockLabel } from "@/lib/domain/edition";
import { formatEth } from "@/lib/domain/format";
import type { PrimarySaleWithToken } from "@/lib/domain/types";

/** 내가 연 에디션 최초 판매글 (D16). 구매로 생긴 거래는 판매 거래 목록에도 나온다 */
export function MySalesList({ sales }: { sales: PrimarySaleWithToken[] }) {
  return (
    <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
      {sales.map(({ sale, token }) => (
        <li key={sale.saleId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
          <Link href={`/sales/${sale.saleId}`} className="font-medium underline underline-offset-2">
            판매글 #{sale.saleId}
          </Link>
          <span className="text-ink-soft">에디션 #{sale.editionId}</span>
          <span className="tabular-nums">{formatEth(sale.price)}</span>
          <span className="tabular-nums text-ink-soft">
            {sale.open ? saleStockLabel(sale.available, token.edition.size) : "닫힘"}
          </span>
        </li>
      ))}
    </ul>
  );
}
