/** 한정판 에디션 (D16): 발행 수량과 일련번호 표시 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_EDITION_SIZE,
  checkEditionQuantity,
  editionLabel,
  parseEditionQuantity,
  tokenRangeLabel,
} from "@/lib/domain/edition";

describe("발행 수량 parseEditionQuantity", () => {
  it("1~100 정수만 통과 (컨트랙트 상한과 같은 값)", () => {
    assert.equal(MAX_EDITION_SIZE, 100);
    assert.equal(parseEditionQuantity("1"), 1);
    assert.equal(parseEditionQuantity(" 100 "), 100);
    for (const text of ["", "0", "101", "1.5", "-1", "1e2", "abc"]) assert.equal(parseEditionQuantity(text), null, text);
  });
  it("잘못된 입력에는 안내 문구", () => {
    assert.equal(checkEditionQuantity("10"), null);
    assert.match(checkEditionQuantity("0") ?? "", /1~100/);
  });
});

describe("일련번호 표시 editionLabel", () => {
  it("여러 개 에디션은 'N개 중 n번'", () => {
    assert.equal(editionLabel({ id: 3, serial: 37, size: 100 }), "100개 중 37번");
  });
  it("단품은 표시하지 않는다", () => {
    assert.equal(editionLabel({ id: 1, serial: 1, size: 1 }), null);
  });
});

describe("발행 결과 토큰 범위 tokenRangeLabel", () => {
  it("한 개·여러 개·빈 목록", () => {
    assert.equal(tokenRangeLabel([7]), "#7");
    assert.equal(tokenRangeLabel([203, 201, 202]), "#201~#203");
    assert.equal(tokenRangeLabel([]), "");
  });
});
