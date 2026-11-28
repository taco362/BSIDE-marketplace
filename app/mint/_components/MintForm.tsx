"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { TxStatus } from "@/components/tx/TxStatus";
import { FormField, INPUT_CLASS, SubmitButton } from "@/components/ui/FormField";
import { PhotoPicker, type SelectedPhoto } from "@/components/upload/PhotoPicker";
import { useTx, type TxStep } from "@/hooks/useTx";
import { signUploadAuth, uploadImage, uploadMetadata, type SignedUploadAuth } from "@/lib/api/upload";
import { MAX_EDITION_SIZE, checkEditionQuantity, parseEditionQuantity, tokenRangeLabel } from "@/lib/domain/edition";
import { formatEth, parseEth } from "@/lib/domain/format";
import { POLICY_BPS_RANGE, POLICY_LABELS, describePolicy, formatBps, percentToBps } from "@/lib/domain/policy";
import { POLICIES, type Policy } from "@/lib/domain/types";
import {
  MAX_METADATA_DESCRIPTION,
  MAX_METADATA_NAME,
  checkMetadataInput,
  type MetadataInput,
} from "@/lib/domain/upload";
import { checkPolicyBps } from "@/lib/domain/validation";
import { mint, mintedTokenIds } from "@/lib/tx/nft";

const POLICY_HINTS: Record<Policy, string> = {
  PriceCap: "재판매 가격 상한을 최초 판매가의 일정 비율로 제한합니다.",
  Royalty: "재판매 가격 제한 없이, 거래 완료 시 판매 금액의 일정 비율을 아티스트에게 지급합니다.",
  Free: "재판매 가격 제한과 의무 로열티가 없습니다.",
};

/**
 * 발행 폼 (D13). 연결된 계정에게 발행된다. 승인된 아티스트만 보이도록 페이지가 RoleGate로 감싼다 (architecture.md 6.5).
 * 업로드 확인 서명 → 대표 이미지 업로드 → 메타데이터 업로드(서버가 Pinata에 올림) → mint(ipfs://<메타데이터 CID>, 수량)
 * 수량이 2개 이상이면 같은 에디션의 NFT가 한 번에 발행된다 (D16). 메타데이터는 에디션당 1번만 올린다.
 */
export function MintForm() {
  return <Form />;
}

function Form() {
  const tx = useTx();
  const [metadata, setMetadata] = useState<MetadataInput>({ name: "", description: "" });
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [priceText, setPriceText] = useState("");
  const [policy, setPolicy] = useState<Policy>("PriceCap");
  const [percentText, setPercentText] = useState("");
  const [quantityText, setQuantityText] = useState("1");
  const [submitted, setSubmitted] = useState(false);
  const [tokenIds, setTokenIds] = useState<number[] | null>(null);
  // 업로드 후 발행 서명을 거부한 경우, 입력이 같으면 다시 올리지 않고 같은 메타데이터 CID를 쓴다
  const uploaded = useRef<{ key: string; cid: string } | null>(null);

  const price = parseEth(priceText);
  const bps = policy === "Free" ? 0 : percentToBps(percentText);
  const quantity = parseEditionQuantity(quantityText);
  const errors = {
    metadata: checkMetadataInput(metadata),
    image: photos.length === 1 ? null : "대표 이미지를 1장 올리세요.",
    price: price === null || price <= BigInt(0) ? "0보다 큰 ETH 금액을 입력하세요 (예: 0.05)." : null,
    bps: checkPolicyBps(policy, bps),
    quantity: checkEditionQuantity(quantityText),
  };
  const range = POLICY_BPS_RANGE[policy];

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (errors.metadata || errors.image || errors.price || errors.bps || errors.quantity) return;
    if (price === null || bps === null || quantity === null) return;
    const summary = `"${metadata.name.trim()}" ${quantity}개 · 최초 판매가 ${formatEth(price)}, ${POLICY_LABELS[policy]} (${describePolicy(policy, bps)})`;
    const notice =
      "발행 후에는 이름·설명·이미지, 최초 판매가·정책, 수량을 바꿀 수 없고 같은 에디션에 추가 발행할 수 없습니다.";
    if (!window.confirm(`${summary}\n\n${notice} 발행할까요?`)) return;

    setTokenIds(null);
    const photo = photos[0];
    const inputKey = JSON.stringify([metadata, photo.id]);
    let metadataCid = uploaded.current?.key === inputKey ? uploaded.current.cid : null;
    let auth: SignedUploadAuth | null = null;
    let imageCid = "";

    const uploadSteps: TxStep[] = metadataCid
      ? []
      : [
          {
            label: "업로드 확인 서명 (가스비 없음)",
            send: async (s) => {
              auth = await signUploadAuth(s, "metadata", null);
              return null;
            },
          },
          {
            label: "대표 이미지 업로드",
            kind: "work",
            send: async () => {
              imageCid = await uploadImage(photo.file, auth as SignedUploadAuth);
              return null;
            },
          },
          {
            label: "메타데이터 업로드",
            kind: "work",
            send: async () => {
              metadataCid = await uploadMetadata(metadata, imageCid, auth as SignedUploadAuth);
              uploaded.current = { key: inputKey, cid: metadataCid };
              return null;
            },
          },
        ];

    const receipts = await tx.run([
      ...uploadSteps,
      {
        label: "NFT 발행",
        send: (s) =>
          mint(s, { metadataUri: `ipfs://${metadataCid}`, initialPrice: price, policy, policyBps: bps, quantity }),
      },
    ]);
    const mintReceipt = receipts?.at(-1);
    if (mintReceipt) {
      uploaded.current = null; // 다음 발행은 새로 올린다
      setTokenIds(mintedTokenIds(mintReceipt));
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-xl flex-col gap-5">
      <FormField label="굿즈 이름" htmlFor="metadata-name" error={submitted ? errors.metadata : null}>
        <input
          id="metadata-name"
          value={metadata.name}
          onChange={(e) => setMetadata({ ...metadata, name: e.target.value })}
          maxLength={MAX_METADATA_NAME}
          placeholder="예: ballad of you LP"
          autoComplete="off"
          disabled={tx.busy}
          className={INPUT_CLASS}
        />
      </FormField>

      <FormField label="설명" htmlFor="metadata-description">
        <textarea
          id="metadata-description"
          value={metadata.description}
          onChange={(e) => setMetadata({ ...metadata, description: e.target.value })}
          maxLength={MAX_METADATA_DESCRIPTION}
          rows={3}
          disabled={tx.busy}
          className={INPUT_CLASS}
        />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">대표 이미지</span>
        <PhotoPicker id="metadata-image" value={photos} onChange={setPhotos} max={1} disabled={tx.busy} />
        {submitted && errors.image && <p className="text-xs text-danger">{errors.image}</p>}
      </div>

      <FormField
        label="최초 판매가 (ETH)"
        htmlFor="initial-price"
        hint="최초 판매는 이 가격으로 고정됩니다 (D1)."
        error={submitted ? errors.price : null}
      >
        <input
          id="initial-price"
          value={priceText}
          onChange={(e) => setPriceText(e.target.value)}
          inputMode="decimal"
          placeholder="0.05"
          autoComplete="off"
          className={INPUT_CLASS}
        />
      </FormField>

      <FormField
        label="발행 수량"
        htmlFor="edition-quantity"
        hint={`1~${MAX_EDITION_SIZE}개. 같은 굿즈 여러 개(예: 한정 LP 100장)를 한 번에 발행하면 같은 에디션으로 묶이고 NFT마다 일련번호가 붙습니다. 최초 판매로 보낼 때 실물에 일련번호를 표시해 주세요 (D16).`}
        error={submitted ? errors.quantity : null}
      >
        <input
          id="edition-quantity"
          value={quantityText}
          onChange={(e) => setQuantityText(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          disabled={tx.busy}
          className={INPUT_CLASS}
        />
      </FormField>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">재판매 정책</legend>
        {POLICIES.map((p) => (
          <label key={p} className="flex cursor-pointer items-start gap-2 text-sm">
            <input
              type="radio"
              name="policy"
              value={p}
              checked={policy === p}
              onChange={() => setPolicy(p)}
              className="mt-1"
            />
            <span>
              <span className="font-medium">{POLICY_LABELS[p]}</span>
              <span className="block text-xs text-ink-soft">{POLICY_HINTS[p]}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {policy !== "Free" && (
        <FormField
          label={policy === "PriceCap" ? "재판매 상한 (최초 판매가 대비 %)" : "로열티 (재판매 금액 대비 %)"}
          htmlFor="policy-percent"
          hint={`${formatBps(range.min)} ~ ${formatBps(range.max)}, 소수 둘째 자리까지`}
          error={submitted ? errors.bps : null}
        >
          <input
            id="policy-percent"
            value={percentText}
            onChange={(e) => setPercentText(e.target.value)}
            inputMode="decimal"
            placeholder={policy === "PriceCap" ? "120" : "5"}
            autoComplete="off"
            className={INPUT_CLASS}
          />
        </FormField>
      )}

      <p className="text-xs text-ink-soft">
        이름·설명·이미지는 NFT 메타데이터로 IPFS에 올라가며 발행 후 바꿀 수 없습니다. MetaMask 요청은 2번입니다 (업로드 확인
        서명, NFT 발행).
      </p>
      <SubmitButton disabled={tx.busy}>{tx.busy ? "처리 중…" : "발행"}</SubmitButton>
      <TxStatus
        state={tx}
        successMessage={
          tokenIds === null || tokenIds.length === 0 ? (
            "발행했습니다."
          ) : (
            <span className="flex flex-wrap gap-x-3">
              <span>
                NFT {tokenRangeLabel(tokenIds)}
                {tokenIds.length > 1 && ` (${tokenIds.length}개)`}을(를) 발행했습니다.
              </span>
              <Link href={`/sell/${tokenIds[0]}`} className="underline underline-offset-2">
                {tokenIds.length > 1 ? "첫 번째 NFT 최초 판매 등록하기" : "최초 판매 등록하기"}
              </Link>
              <Link
                href={tokenIds.length > 1 ? "/my" : `/tokens/${tokenIds[0]}`}
                className="underline underline-offset-2"
              >
                {tokenIds.length > 1 ? "내 NFT 목록 보기" : "NFT 정보 보기"}
              </Link>
            </span>
          )
        }
      />
    </form>
  );
}
