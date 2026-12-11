"use client";

import { useState } from "react";

type State = { step: "idle" } | { step: "sending" } | { step: "done"; url: string } | { step: "error"; message: string };

/** 공동 감정 신청 버튼 (D18). 신청이 만들어지면 b-signed의 신청 화면 링크를 보인다 */
export function RequestAppraisalButton({ tokenId }: { tokenId: number }) {
  const [state, setState] = useState<State>({ step: "idle" });

  async function send() {
    setState({ step: "sending" });
    try {
      const response = await fetch("/api/appraisal/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenId }),
      });
      const body = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
      if (response.status === 201 && body?.url) setState({ step: "done", url: body.url });
      else setState({ step: "error", message: body?.error ?? `신청에 실패했습니다 (HTTP ${response.status}).` });
    } catch {
      setState({ step: "error", message: "서버에 연결할 수 없습니다." });
    }
  }

  if (state.step === "done") {
    return (
      <span className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-ok">신청 완료</span>
        <a href={state.url} className="btn-primary">
          b-signed에서 보기
        </a>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end gap-1">
      <button type="button" className="btn-secondary" onClick={send} disabled={state.step === "sending"}>
        {state.step === "sending" ? "신청 중…" : "감정 신청"}
      </button>
      {state.step === "error" && <span className="max-w-xs text-right text-sm text-danger">{state.message}</span>}
    </span>
  );
}
