import Link from "next/link";
import { AccountLabel } from "@/components/account/AccountLabel";
import { ListingStatusBadge } from "@/components/listing/ListingStatusBadge";
import { accountOf } from "@/lib/domain/account";
import { formatDate, formatEth } from "@/lib/domain/format";
import type { Track } from "@/lib/domain/tracklist";
import { tracklistSides } from "@/lib/domain/tracklist";
import type { AccountDirectory, Listing } from "@/lib/domain/types";

/**
 * 토큰의 플랫폼 거래를 음반 뒷면 트랙리스트처럼 보인다 (architecture.md 3.3).
 * A면은 최초 판매, B면은 재판매. 트랙 한 줄이 거래 하나이며 거래 상세로 이어진다.
 */
export function TokenTracklist({
  listings,
  accounts,
  royalty,
}: {
  listings: Listing[];
  accounts: AccountDirectory;
  /** 아티스트에게 지급된 로열티 합계. 창작자 상생형이 아니거나 알 수 없으면 null */
  royalty: bigint | null;
}) {
  if (listings.length === 0) {
    return <p className="text-sm text-ink-soft">플랫폼 거래 기록이 없습니다.</p>;
  }
  const { a, b } = tracklistSides(listings);

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-8 md:grid-cols-2 md:gap-10">
        <Side name="A면" description="아티스트가 처음 판 기록" tracks={a} accounts={accounts} empty="플랫폼 최초 판매 기록이 없습니다." />
        <Side name="B면" description="다시 팔린 기록" tracks={b} accounts={accounts} empty="아직 재판매 기록이 없습니다." />
      </div>
      {royalty !== null && royalty > BigInt(0) && (
        <p className="text-sm">
          <span className="text-ink-soft">재판매로 아티스트에게 돌아간 로열티</span>{" "}
          <span className="font-semibold tabular-nums">{formatEth(royalty)}</span>
        </p>
      )}
    </div>
  );
}

function Side({
  name,
  description,
  tracks,
  accounts,
  empty,
}: {
  name: string;
  description: string;
  tracks: Track[];
  accounts: AccountDirectory;
  empty: string;
}) {
  return (
    <section aria-label={`${name}: ${description}`} className="flex flex-col gap-2">
      <h3 className="flex items-baseline gap-3 border-b-2 border-ink pb-2">
        <span className="font-display text-2xl leading-none">{name}</span>
        <span className="text-sm text-ink-soft">{description}</span>
      </h3>
      {tracks.length === 0 ? (
        <p className="py-3 text-sm text-ink-soft">{empty}</p>
      ) : (
        <ol>
          {tracks.map((track) => (
            <TrackRow key={track.listing.listingId} track={track} accounts={accounts} />
          ))}
        </ol>
      )}
    </section>
  );
}

function TrackRow({ track: { code, listing }, accounts }: { track: Track; accounts: AccountDirectory }) {
  const muted = listing.status === "CANCELLED";
  return (
    <li className="border-b border-zinc-200 dark:border-zinc-800">
      <Link href={`/listings/${listing.listingId}`} className="group grid grid-cols-[2.75rem_1fr] gap-x-3 py-3">
        <span className={`font-display text-2xl leading-none ${muted ? "text-ink-soft" : ""}`}>{code}</span>
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 truncate group-hover:underline">
              <AccountLabel account={accountOf(accounts, listing.seller)} />
            </span>
            {/* 음반 뒷면의 점선 이음줄 */}
            <span aria-hidden className="min-w-4 flex-1 border-b-2 border-dotted border-zinc-300 dark:border-zinc-700" />
            <span className={`font-semibold tabular-nums ${muted ? "text-ink-soft" : ""}`}>{formatEth(listing.price)}</span>
          </span>
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
            <ListingStatusBadge status={listing.status} />
            <span>{formatDate(listing.listedAt)} 등록</span>
            <span>거래 #{listing.listingId}</span>
          </span>
        </span>
      </Link>
    </li>
  );
}
