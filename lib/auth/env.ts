import "server-only";

/**
 * 로그인(Keycloak) 서버 환경 변수 (docs/architecture.md 7장·10.3). 값은 .env.local에만 둔다.
 */
export interface AuthEnv {
  /** 예: http://localhost:8080/realms/bside */
  issuer: string;
  clientId: string;
  clientSecret: string;
  /** 이 사이트의 공개 주소. redirect URI의 기준. 예: http://market.localhost:3000 */
  appOrigin: string;
  /** 세션 쿠키 암호화용 비밀값 (32자 이상) */
  sessionSecret: string;
}

export class AuthConfigError extends Error {}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new AuthConfigError(`${name} 환경 변수가 없습니다. .env.example을 참고해 .env.local에 넣으세요.`);
  return value;
}

export function getAuthEnv(): AuthEnv {
  const sessionSecret = required("SESSION_SECRET");
  if (sessionSecret.length < 32) throw new AuthConfigError("SESSION_SECRET은 32자 이상이어야 합니다.");
  return {
    issuer: required("KEYCLOAK_ISSUER"),
    clientId: required("KEYCLOAK_CLIENT_ID"),
    clientSecret: required("KEYCLOAK_CLIENT_SECRET"),
    appOrigin: new URL(required("APP_ORIGIN")).origin,
    sessionSecret,
  };
}
