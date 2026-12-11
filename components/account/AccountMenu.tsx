import Link from "next/link";
import { getSession } from "@/lib/auth/guard";
import { LogoutButton } from "./LogoutButton";

/**
 * 헤더의 계정 로그인 상태 (D17). 세션 쿠키를 읽으므로 레이아웃에서 <Suspense> 안에 둔다.
 * 로그인은 감정 기능에만 필요하다. 거래 기능은 오른쪽의 지갑 연결만으로 쓴다.
 */
export async function AccountMenu() {
  const session = await getSession();
  if (!session) {
    return (
      <a href="/api/auth/login?returnTo=%2Fappraisal" className="btn-small">
        로그인
      </a>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <Link href="/appraisal" className="max-w-[10rem] truncate text-ink hover:underline" title={session.username}>
        {session.name}
      </Link>
      <LogoutButton />
    </div>
  );
}
