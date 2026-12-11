import { LogoutButton } from "@/components/account/LogoutButton";
import { CopyButton } from "@/components/ui/CopyButton";
import { DetailItem, DetailList } from "@/components/ui/DetailList";
import { ROLE_LABELS, type AccountSession } from "@/lib/domain/auth";
import { formatTimestamp, shortenAddress } from "@/lib/domain/format";

/**
 * 로그인 계정 정보 (D17)
 * SSO 세션 ID를 보여 주어, 사이트 B에서도 같은 값이 보이면 같은 Keycloak 세션으로 로그인한 것임을 확인할 수 있게 한다.
 */
export function AccountPanel({ session, appraisalOrigin }: { session: AccountSession; appraisalOrigin: string }) {
  return (
    <div className="flex flex-col gap-4">
      <DetailList>
        <DetailItem label="이름">
          {session.name} <span className="text-ink-soft">({session.username})</span>
        </DetailItem>
        <DetailItem label="역할">
          <span className="flex flex-wrap gap-1.5">
            {session.roles.length === 0 && <span className="text-ink-soft">없음</span>}
            {session.roles.map((role) => (
              <span key={role} className="rounded-full border border-ink px-2 py-0.5 text-xs">
                {ROLE_LABELS[role]}
              </span>
            ))}
          </span>
        </DetailItem>
        <DetailItem label="연동 지갑">
          {session.wallet ? (
            <span className="inline-flex items-center gap-2">
              <span className="font-mono" title={session.wallet}>
                {shortenAddress(session.wallet)}
              </span>
              <CopyButton text={session.wallet} />
            </span>
          ) : (
            <span className="text-ink-soft">연동 전</span>
          )}
        </DetailItem>
        <DetailItem label="SSO 세션">
          <span className="font-mono" title={session.sid}>
            {session.sid.slice(0, 8)}…
          </span>
        </DetailItem>
        <DetailItem label="로컬 세션 만료">{formatTimestamp(session.expiresAt)}</DetailItem>
      </DetailList>
      <div className="flex flex-wrap items-center gap-3">
        <a href={`${appraisalOrigin}/`} className="btn-primary">
          b-signed(공동 감정)로 이동
        </a>
        <LogoutButton className="btn-secondary" />
      </div>
    </div>
  );
}
