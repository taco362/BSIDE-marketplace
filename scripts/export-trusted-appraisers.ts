/**
 * b-signed의 감정사 목록을 사이트 A의 신뢰 목록으로 고정한다 (proposal.md D18, docs/architecture.md 10.5)
 * 실행: `npm run appraisers:export` (b-signed 실행 중). 주소는 APPRAISAL_ORIGIN, 없으면 http://appraisal.localhost:3001
 *
 * - 승인된 키(approved)와 폐기된 키(revoked, revokedAt 포함)를 넣는다. 승인 대기(pending) 키는 넣지 않는다.
 * - 공개키 형식과 소유 증명(PoP)을 여기서 다시 검증한다. 통과하지 못한 키가 있으면 파일을 쓰지 않는다.
 * - 결과 파일(lib/appraisal/trustedAppraisers.json)은 커밋해 두며, 이후 인증서 검증은 b-signed를 실시간으로 믿지 않고 이 파일만 쓴다.
 */
import { writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { checkPublicKey, popVerify } from "../lib/appraisal-protocol";

interface RemoteAppraiser {
  appraiserId: string;
  name: string;
  publicKey: string;
  pop: string;
  status: "pending" | "approved" | "revoked";
  approvedAt?: string | null;
  revokedAt?: string | null;
}

const origin = new URL(process.env.APPRAISAL_ORIGIN || "http://appraisal.localhost:3001").origin;
const OUT = path.resolve(__dirname, "..", "lib", "appraisal", "trustedAppraisers.json");

/** *.localhost는 브라우저처럼 127.0.0.1로 보낸다 (Windows의 Node는 이름을 직접 풀지 못한다) */
function getJson(url: string): Promise<unknown> {
  const u = new URL(url);
  return new Promise((resolve, reject) => {
    http
      .get(
        {
          host: u.hostname,
          port: u.port,
          path: u.pathname + u.search,
          lookup: u.hostname.endsWith(".localhost")
            ? (_h, opts, cb) => (opts?.all ? cb(null, [{ address: "127.0.0.1", family: 4 }]) : cb(null, "127.0.0.1", 4))
            : undefined,
        },
        (res) => {
          let body = "";
          res.setEncoding("utf8");
          res.on("data", (c) => (body += c));
          res.on("end", () => (res.statusCode === 200 ? resolve(JSON.parse(body)) : reject(new Error(`HTTP ${res.statusCode}: ${body.slice(0, 200)}`))));
        },
      )
      .on("error", reject);
  });
}

async function main() {
  const body = (await getJson(`${origin}/api/appraisers`)) as { appraisers?: RemoteAppraiser[] };
  if (!Array.isArray(body.appraisers)) throw new Error("응답에 appraisers 배열이 없습니다.");

  const problems: string[] = [];
  const appraisers = body.appraisers
    .filter((a) => a.status === "approved" || a.status === "revoked")
    .map((a) => {
      const key = checkPublicKey(a.publicKey);
      if (!key.ok) problems.push(`${a.name}(${a.appraiserId}): 공개키 오류 — ${key.reason}`);
      else if (!popVerify(a.publicKey, a.pop)) problems.push(`${a.name}(${a.appraiserId}): PoP 검증 실패`);
      if (a.status === "revoked" && !a.revokedAt) problems.push(`${a.name}(${a.appraiserId}): 폐기 키에 revokedAt이 없음`);
      return { appraiserId: a.appraiserId, name: a.name, publicKey: a.publicKey, pop: a.pop, revokedAt: a.revokedAt ?? null };
    });

  if (problems.length > 0) {
    console.error("신뢰 목록을 쓰지 않았습니다:");
    for (const p of problems) console.error(`  ✖ ${p}`);
    process.exit(1);
  }

  const file = { exportedAt: new Date().toISOString(), source: `${origin}/api/appraisers`, appraisers };
  writeFileSync(OUT, JSON.stringify(file, null, 2) + "\n");
  const skipped = body.appraisers.length - appraisers.length;
  console.log(`✔ 신뢰 감정사 ${appraisers.length}명 저장 (승인 대기 ${skipped}명 제외) → ${path.relative(process.cwd(), OUT)}`);
  for (const a of appraisers) console.log(`  - ${a.name} ${a.publicKey.slice(0, 12)}…${a.revokedAt ? ` (폐기 ${a.revokedAt})` : ""}`);
}

main().catch((error) => {
  console.error(`b-signed 감정사 목록을 가져오지 못했습니다: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
