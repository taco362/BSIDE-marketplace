/**
 * 로그아웃 버튼 (docs/architecture.md 10.3). POST로 보내며 자바스크립트 없이 동작한다.
 * 서버가 로컬 세션을 지우고 Keycloak 로그아웃(SSO 세션 종료)으로 보낸다.
 */
export function LogoutButton({ className = "btn-small" }: { className?: string }) {
  return (
    <form action="/api/auth/logout" method="post">
      <button type="submit" className={className}>
        로그아웃
      </button>
    </form>
  );
}
