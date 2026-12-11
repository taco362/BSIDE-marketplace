import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasRole, readRealmRoles, readWalletClaim, safeReturnTo } from "../../lib/domain/auth";

describe("readRealmRoles", () => {
  it("알려진 역할만 고른다", () => {
    const roles = readRealmRoles({ realm_access: { roles: ["offline_access", "appraiser", "member", "default-roles-bside"] } });
    assert.deepEqual(roles, ["member", "appraiser"]);
  });

  it("형식이 다르면 빈 목록", () => {
    assert.deepEqual(readRealmRoles(null), []);
    assert.deepEqual(readRealmRoles({}), []);
    assert.deepEqual(readRealmRoles({ realm_access: { roles: "member" } }), []);
  });
});

describe("hasRole", () => {
  it("가진 역할만 true", () => {
    assert.equal(hasRole({ roles: ["member"] }, "member"), true);
    assert.equal(hasRole({ roles: ["member"] }, "appraisal-admin"), false);
  });
});

describe("readWalletClaim", () => {
  it("형식이 맞으면 소문자로 바꾼다", () => {
    assert.equal(readWalletClaim("0xAbCdEf0123456789aBCDef0123456789abcdef01"), "0xabcdef0123456789abcdef0123456789abcdef01");
  });

  it("형식이 다르면 null", () => {
    assert.equal(readWalletClaim(undefined), null);
    assert.equal(readWalletClaim("0x123"), null);
    assert.equal(readWalletClaim(["0xabcdef0123456789abcdef0123456789abcdef01"]), null);
  });
});

describe("safeReturnTo", () => {
  it("같은 사이트 상대 경로는 그대로", () => {
    assert.equal(safeReturnTo("/tokens/3?x=1"), "/tokens/3?x=1");
  });

  it("다른 사이트로 가는 값은 기본 경로", () => {
    for (const value of ["https://evil.com", "//evil.com", "/\\evil.com", "evil", "", "/a\nb", 3, null]) {
      assert.equal(safeReturnTo(value), "/appraisal", String(value));
    }
  });
});
