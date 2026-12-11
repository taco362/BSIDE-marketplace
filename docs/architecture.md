# B-SIDE — 시스템 아키텍처

> 이 문서는 B-SIDE를 **어떻게 구현하는가**를 정의한다.
> 서비스 요구사항과 정책 결정(D1~D13)은 [proposal.md](proposal.md)가 기준이며, 이 문서는 그 결정을 따른다.
> 정책과 이 문서가 충돌하면 proposal.md를 우선하고, 이 문서를 수정한다.
> 상태: 설계 확정, 구현 진행 중 (진행 상황은 [progress.md](progress.md))

## 1. 설계 원칙

- **핵심 정보는 온체인**: NFT 소유권, 재판매 정책, 거래 상태, 예치금, 정산 여부는 스마트 컨트랙트가 관리한다.
- **상세 정보는 IPFS**: 상품 설명, 상태 정보, 사진, NFT 메타데이터는 IPFS(Pinata)에 저장하고 CID를 온체인에 연결한다.
- **현재 상태는 컨트랙트 상태값, 이력은 이벤트**: 화면에 보이는 거래 상태는 항상 컨트랙트 상태값을 기준으로 판단한다.
- **DB 없음, 교체 가능한 조회 계층**: 화면은 조회 인터페이스(`MarketReader`)에만 의존하며, 나중에 PostgreSQL 구현체로 교체할 수 있다.
- **MVP 최소 구성**: 시연에 필요한 범위에서 컨트랙트 상태와 인덱스를 최소화한다.

## 2. 시스템 구성

```
┌───────────────────────── 브라우저 ─────────────────────────┐
│  Next.js 페이지 (Client Component)                          │
│   - 지갑 연결, 트랜잭션 서명 (MetaMask + ethers.js)          │
└──────┬──────────────────────────────┬──────────────────────┘
       │ 쓰기: 트랜잭션 전송           │ 읽기: 페이지 요청 / 업로드
       ▼                              ▼
┌──────────────┐         ┌──────────────────────────────────┐
│ Ethereum     │◀─조회───│ Next.js 서버                      │
│ Sepolia      │  (RPC)  │  - Server Component: MarketReader │
│ ├ BSideNFT   │         │  - Route Handler: /api/ipfs       │
│ └ BSideEscrow│         │    (PINATA_JWT 서버 전용)          │
└──────────────┘         └───────────────┬──────────────────┘
                                         │ 업로드
                                         ▼
                                  ┌──────────────┐
                                  │ Pinata (IPFS)│
                                  └──────────────┘
```

- 쓰기(발행, 판매 등록, 구매, 승인 등)는 브라우저에서 사용자가 MetaMask로 직접 서명한다. 서버는 개인키를 다루지 않는다.
- 읽기는 서버에서 RPC로 컨트랙트를 조회한다. RPC URL은 서버 전용 환경 변수로 관리한다.
- IPFS 업로드는 서버의 Route Handler를 거친다.

## 3. 디렉터리 구조

기존 Next.js 프로젝트 구조(`app/`)를 유지하고, 컨트랙트는 `contracts/`에 별도 Hardhat 프로젝트로 둔다.
프론트엔드는 유지보수를 위해 **라우트(app) / UI 컴포넌트(components) / 훅(hooks) / 로직(lib)** 으로 나눈다.

> 아래 트리는 **목표 구조**다. 폴더와 파일을 미리 만들지 않고, 해당 기능을 구현하는 단계에서 필요한 것만 만든다. 컴포넌트 이름은 예시이며 실제 구현 시 정한다.

```
b-side/
├─ app/                           # 라우트: 데이터를 불러와 컴포넌트를 조립만 한다
│  ├─ layout.tsx                  # 공통 헤더 (SiteNav, ConnectButton)
│  ├─ page.tsx                    # 판매 중 상품 목록: 에디션 최초 판매글 + 개별 판매 (+ _components/ListingCard, PrimarySaleCard, SiteNav)
│  ├─ error.tsx, not-found.tsx    # 조회 실패, 없는 거래·토큰
│  ├─ listings/[id]/
│  │  ├─ page.tsx                 # 거래 상세 (조회 + 조립)
│  │  └─ _components/             # 이 페이지 전용 (ListingInfo). 거래 버튼 ListingActions·DisputeForm은 판매글 화면과 함께 쓰므로 components/listing/
│  ├─ sales/[saleId]/             # 에디션 최초 판매글: 남은 수량, 구매·닫기, 판매글로 생긴 거래, 구매자 수령 승인·아티스트 일괄 정산 (+ _components/SaleActions, SaleTradePanel, D16)
│  ├─ tokens/[tokenId]/           # NFT 정보, 정책, 거래 이력 (page.tsx + _components/TokenHeader, TokenTracklist, TradeTimeline)
│  ├─ mint/                       # 아티스트 NFT 발행 (page.tsx + _components/MintForm)
│  ├─ sell/[tokenId]/             # 판매 등록 (page.tsx + _components/SellForm, ConditionFields, EditionSaleForm — 에디션 판매글 열기). NFT 선택은 my의 보유 NFT 목록에서
│  ├─ my/                         # 출금, 보유 NFT, 에디션 판매글, 판매·구매 거래 (?account=, 6.5) (+ _components/AccountSync, WithdrawPanel, MyTokenList, MySalesList, MyListingsTable)
│  ├─ admin/                      # 분쟁 중재, 아티스트 등록·활동명 변경·회수 (+ _components/DisputeTable, ResolveDisputeButtons, RegisterArtistForm, ArtistTable, RevokeArtistButton)
│  ├─ api/account/roles/          # 연결 지갑의 관리자·아티스트 여부 (메뉴 표시용, 6.5)
│  ├─ api/ipfs/                   # Pinata 업로드 (Phase 2, 6.3): images/route.ts(U1), condition/route.ts(U2), metadata/route.ts(U3), dispute/route.ts(분쟁 사유, 6.8)
│  └─ api/ai/                     # AI 보조 (D14, 6.7): condition-draft/route.ts(A2), token-summary/route.ts(A3)
├─ components/                    # 여러 페이지에서 재사용하는 UI
│  ├─ ui/                         # 도메인과 무관한 기본 요소 (DetailList, IpfsLink, CopyButton, FormField)
│  ├─ account/                    # AccountLabel (활동명·인증 표시·축약/전체 주소, D7)
│  ├─ wallet/                     # ConnectButton (연결·네트워크 전환), NetworkGuard (거래 기능에서만 연결·네트워크 요구), RoleGate (권한 화면 표시, 6.5)
│  ├─ listing/                    # ListingStatusBadge, ListingTitle (상품 이름 제목, 목록 카드·분쟁 목록)
│  ├─ token/                      # TokenSummary, PolicyBadge, PolicySticker (목록 카드 정책 스티커), TokenCover (대표 이미지), CoverHeader (토큰·거래 상세 머리)
│  ├─ tx/                         # TxStatus (서명 대기·처리 중·블록 포함 대기·성공·실패 표시), TxButton (입력 없는 단일 동작 버튼)
│  ├─ upload/                     # PhotoPicker (사진 선택·미리보기, 6.3)
│  ├─ dispute/                    # DisputeRecordView (분쟁 사유 기록 표시, 6.8)
│  └─ condition/                  # ConditionRecordView (거래별 상품 상태 기록 표시, 6.6), ConditionHistoryWarnings (모순 경고, 6.7)
├─ tests/domain/                  # 도메인 함수 단위 테스트 (node:test + tsx, `npm test`, 9장)
├─ scripts/check-secrets.ts       # 비밀값 노출 점검 (`npm run check:secrets`, 9장)
├─ tests/api/                     # 업로드·AI·권한 API 거부 테스트 (실행 중인 서버 대상, `npm run test:api`, 9장)
├─ tests/tx/                      # 트랜잭션 오류 문구: 오류 문구 누락 확인(`npm test`), 로컬 노드 실제 호출(`npm run test:tx`, 9장)
├─ hooks/                         # 클라이언트 상태 훅
│  ├─ useWallet.ts                # 연결 계정, 체인, 연결·네트워크 전환 (모듈 단위 저장소 + useSyncExternalStore, 6.5)
│  ├─ useAccountRoles.ts         # 연결 지갑의 권한 (메뉴 표시용, 6.5)
│  ├─ useTx.ts                    # 트랜잭션 단계 실행·진행 상태·오류 문구, 성공 시 router.refresh() (6.2)
│  └─ useNow.ts                   # 현재 시각(초). 정산 청구 버튼의 기한 경과 표시용
├─ lib/
│  ├─ contracts/                  # ★ 컨트랙트 주소·ABI의 단일 출처 (Provider/Signer는 만들지 않음)
│  │  ├─ abi/                     # 배포 스크립트가 생성
│  │  ├─ deployment.json          # chainId, 주소, 배포 블록 (배포 스크립트가 생성)
│  │  └─ index.ts                 # getNftContract(runner), getEscrowContract(runner), ARTIST_ROLE — runner는 호출하는 쪽이 전달
│  ├─ domain/                     # 순수 타입·함수 (서버·클라이언트 공용, 외부 호출 없음)
│  │  ├─ types.ts                 # Listing, TokenInfo, TradeEvent, Policy, Status
│  │  ├─ policy.ts                # 정책 표시 이름, 수치 범위, 가격 상한·판매 가격 규칙 미리 계산 (화면 안내용)
│  │  ├─ format.ts                # wei↔ETH 변환, 주소 축약
│  │  ├─ account.ts               # 계정 표시 정보 찾기, 표시 대상 주소 모으기
│  │  ├─ validation.ts            # 거래 화면 입력 형식 확인 (URI·CID·주소·활동명·정책 수치)
│  │  ├─ upload.ts                # 업로드 제한 값, 업로드 확인 서명 문장, 상태 기록 타입 (6.3)
│  │  ├─ conditionRecord.ts       # 상태 기록 형식 확인, 거래와 어긋남 경고 (6.6)
│  │  ├─ conditionHistory.ts      # 이전 완료 거래 기록과의 모순 경고 (6.7, A1)
│  │  ├─ ai.ts                    # AI 사진 크기·요청 크기 상한 (6.7, A2)
│  │  ├─ metadata.ts              # NFT 메타데이터에서 상품 이름·대표 이미지 CID 읽기 (6.1)
│  │  ├─ edition.ts               # 에디션 발행 수량 확인, 일련번호 표시 "100개 중 37번", 판매글 남은 수량 (4.1, D16)
│  │  ├─ claim.ts                 # 기한 지난 정산 청구 대상 고르기, 일괄 정산 나누기 (4.3, D16)
│  │  ├─ dispute.ts               # 분쟁 사유 목록·입력 확인·기록 형식 확인·Pinata 꼬리표 값 (6.8)
│  │  ├─ historyFacts.ts          # AI 이력 요약에 넘길 사실 목록 계산 (6.7, A3)
│  │  └─ tracklist.ts             # 토큰 페이지 트랙리스트: A면·B면 나누기, 로열티 합계 (3.3)
│  ├─ data/                       # 읽기 전용
│  │  ├─ reader.ts                # MarketReader 인터페이스
│  │  ├─ chain/provider.ts        # 서버 조회용 JsonRpcProvider (server-only, RPC_URL 사용)
│  │  ├─ chain/chainReader.ts     # 블록체인 조회 구현체: 현재 상태 조회 + MarketReader (server-only)
│  │  ├─ chain/events.ts          # 토큰별 이벤트 이력 조회, 로그 실패 시 대체 이력 (server-only)
│  │  ├─ chain/mappers.ts         # 컨트랙트 반환값 → 도메인 타입 변환 (server-only)
│  │  ├─ chain/errors.ts          # 조회 오류 → 민감 정보 없는 안내 문구 (server-only)
│  │  ├─ chain/accounts.ts        # 주소별 활동명·인증 여부 조회 (server-only)
│  │  ├─ chain/artists.ts         # ArtistRegistered 이벤트로 등록된 아티스트 목록 (server-only)
│  │  ├─ chain/logs.ts            # 이벤트 로그 구간 나누어 조회 (server-only)
│  │  ├─ ipfs/conditionRecords.ts # 상태 기록 조회 (server-only, 6.6)
│  │  ├─ ipfs/tokenMetadata.ts    # 상품 이름·대표 이미지 조회 (server-only, 6.1 판매 목록 카드)
│  │  ├─ ipfs/disputeRecords.ts   # 분쟁 사유 기록 조회: Pinata 꼬리표 검색 → 게이트웨이 (server-only, 6.8)
│  │  └─ index.ts                 # getMarketReader(): chainReader 반환 (구현체 선택 로직 없음)
│  ├─ tx/                         # 쓰기 전용 (client), 컨트랙트별로 분리
│  │  ├─ nft.ts                   # mint(수량 포함), 에스크로 전체 승인(필요할 때만), 아티스트 등록·회수, 발행 영수증에서 토큰 ID 목록 찾기
│  │  ├─ escrow.ts                # list, cancelListing, buy, confirmReceipt, claimAfterTimeout, withdraw, refundBySeller, openDispute, resolveDispute
│  │  └─ errors.ts                # 트랜잭션 오류·custom error → 한국어 안내 문구
│  ├─ wallet/signer.ts            # MetaMask(EIP-1193) 계정·네트워크 확인·전환, 트랜잭션 서명용 Signer (client)
│  ├─ api/upload.ts               # 업로드 확인 서명, /api/ipfs/* 호출 (client, 6.3)
│  ├─ api/account.ts              # 권한 조회 /api/account/roles 호출 (client, 6.5)
│  ├─ ipfs/pinata.ts              # Pinata 업로드(꼬리표 포함)·꼬리표 검색 (server-only, Phase 2)
│  ├─ ipfs/gateway.ts             # 게이트웨이에서 CID의 JSON 읽기 (server-only, 최초 판매 상태 기록·6.6 표시)
│  ├─ upload/                     # 업로드 요청 확인: auth.ts(서명·권한), image.ts(형식·크기), errors.ts, condition.ts·metadata.ts·dispute.ts(기록 작성) (server-only, 6.3)
│  ├─ ai/                         # AI 호출: gemini.ts, errors.ts, conditionDraft.ts(A2), tokenSummary.ts·summaryCache.ts·rateLimit.ts(A3) (server-only, 6.7)
│  ├─ media/downscale.ts          # 브라우저 사진 축소, AI 초안용 (client, 6.7)
│  ├─ api/ai.ts                   # 브라우저: AI 초안·요약 요청 (client, 6.7)
│  └─ config/ipfs.ts              # 공개 IPFS 게이트웨이 주소(Pinata 공개 게이트웨이), CID → URL 변환
├─ contracts/                   # Hardhat 3 프로젝트 (별도 package.json, ESM)
│  ├─ hardhat.config.ts         # solc 0.8.28, sepolia 네트워크 (configVariable)
│  ├─ contracts/BSideNFT.sol
│  ├─ contracts/BSideEscrow.sol
│  ├─ contracts/test/MockBuyer.sol # 테스트 전용 (재진입·ETH 수신 거부·NFT 수신 불가 구매자). 배포하지 않음
│  ├─ test/
│  ├─ scripts/deploy.ts         # 배포 + 초기 설정 + lib/contracts 내보내기 (4.5)
│  ├─ scripts/mint.ts           # NFT 1개 발행 (배포와 분리, 4.5)
│  ├─ scripts/seed.ts           # 로컬 전용: 발행 + 최초 판매 등록 (4.5)
│  └─ scripts/lib/              # 스크립트 공용: env.ts (입력 읽기·형식 확인), deployment.ts (deployment.json 읽기)
└─ docs/
```

> Next.js 16은 이전 버전과 API가 다를 수 있다. Next.js 코드를 작성하기 전에 `node_modules/next/dist/docs/`의 해당 문서를 확인한다(AGENTS.md).

### 3.1 모듈 규칙

의존 방향 (화살표 방향으로만 import한다):
```
app ──▶ components ──▶ hooks ──▶ lib/tx, lib/wallet ──▶ lib/contracts
 │            │  └ ─ ─ ─ ─ ─ ─ ─ ─▶ lib/tx (함수 참조만)  └──▶ lib/domain
 └──▶ lib/data (서버) ──▶ lib/contracts, lib/domain
```

- **페이지(app)는 조립만 한다**: 데이터를 불러오고 컴포넌트를 배치한다. 버튼 동작, 폼, 상태 표시는 컴포넌트로 분리한다.
- **컴포넌트 위치**: 한 페이지에서만 쓰면 그 라우트의 `_components/`에 두고, 두 곳 이상에서 쓰면 `components/`로 옮긴다. `_` 접두사 폴더는 Next.js 라우트에서 제외된다(private folder).
- **`"use client"`는 상호작용이 필요한 컴포넌트에만** 붙인다. 목록·상세 같은 조회 화면의 바깥 틀은 Server Component로 둔다.
- **컴포넌트는 컨트랙트를 직접 호출하지 않는다**: 쓰기는 `hooks/useTx` → `lib/tx/*`를 거치고, 읽기는 페이지가 `lib/data`로 받아 props로 넘긴다.
  - 컴포넌트는 `lib/tx` 함수를 `useTx`의 단계(`{ label, send: (signer) => lib/tx 함수(signer, …) }`)로 넘기기만 한다. Signer 생성, 서명·블록 포함 대기, 오류 변환, `router.refresh()`는 `useTx`만 한다. 컴포넌트가 Contract 객체나 Signer를 직접 만들지 않는다 (6단계 결정).
  - 라우트 페이지(app)도 `lib/tx`의 함수를 쓰는 클라이언트 컴포넌트(`_components/`)에서만 위 방식으로 참조한다.
- **lib/contracts가 주소·ABI의 단일 출처다**: `lib/data`와 `lib/tx`는 주소나 ABI를 직접 갖지 않고 `lib/contracts`의 함수로 컨트랙트 객체를 얻는다.
- **lib/domain은 외부에 의존하지 않는다**: 타입과 순수 함수만 두며, 서버·클라이언트 양쪽에서 쓴다. `policy.ts`의 가격 상한 계산은 화면 안내용이고, 최종 검증은 항상 컨트랙트가 한다. 계산 규칙은 4.2와 같아야 한다.
- **server-only 모듈**(`lib/data/chain`, `lib/ipfs`, `lib/upload`)은 클라이언트 컴포넌트에서 import하지 않는다.
- **필요할 때 만든다**: 폴더, 컴포넌트, 추상화는 실제로 쓰는 기능을 구현할 때 추가한다. 아직 쓰지 않는 선택 로직이나 빈 파일은 만들지 않는다.

### 3.2 Provider와 Signer 분리

| 용도 | 객체 | 위치 | 실행 환경 | 연결 대상 |
|---|---|---|---|---|
| 서버 조회 | `JsonRpcProvider` | `lib/data/chain/provider.ts` | 서버 (`server-only`) | 서버 전용 환경 변수 `RPC_URL` |
| 트랜잭션 서명 | `BrowserProvider` + `Signer` | `lib/wallet/signer.ts` | 브라우저 (`"use client"`) | 사용자 MetaMask (`window.ethereum`) |

- `lib/contracts`는 ABI·주소와 `getXxxContract(runner)` 함수만 제공하고, Provider나 Signer를 직접 만들지 않는다. 서버는 Provider를, 클라이언트는 Signer를 전달해 같은 ABI·주소로 컨트랙트 객체를 얻는다.
- 브라우저의 트랜잭션 전송과 영수증 대기는 MetaMask가 연결한 노드를 사용하므로, 클라이언트는 RPC 주소를 알 필요가 없다. 따라서 `RPC_URL`은 브라우저로 전달하지 않는다.
- 컨트랙트 주소와 chainId는 비밀값이 아니므로 환경 변수 대신 `lib/contracts/deployment.json`에서 읽는다. 클라이언트용 `NEXT_PUBLIC_` 변수는 현재 필요하지 않다.

### 3.3 UI 디자인 토큰 ("B면 크레딧")

방향: 인디 음반 뒷면의 트랙리스트·크레딧과 중고 음반 가게 가격 스티커, 리소 인쇄 잉크색. 토큰은 `app/globals.css` 한 곳에서 정의하고, 글꼴은 `app/layout.tsx`에서 `next/font/google`으로 불러온다.

| 토큰 (Tailwind) | 밝은 화면 | 어두운 화면 | 쓰임 |
|---|---|---|---|
| `paper` | `#F5F6F8` | `#10142F` | 배경 |
| `ink` | `#2B3A8C` | `#C5CDFF` | 본문 글자, 주요 버튼, 머리글 선 |
| `ink-soft` | `#5B6075` | `#9BA2C0` | 보조 글자 |
| `pink` | `#FF48B0` | 같음 | 스티커·강조 면 전용 (흰 배경 위 글자 금지) |
| `overprint` | `#6C3A9E` | `#C39AF5` | 선택·눌림·키보드 초점 |
| `riso-yellow` | `#FFE800` | 같음 | 분쟁·모순 경고 면 (글자는 `ink`) |
| `danger` | `#B4233C` | `#FF8FA3` | 오류 글자·테두리 |
| `ok` | `#1D6B45` | `#7FD8A9` | 성공 안내 글자 |

| 글꼴 | 토큰 | 쓰임 |
|---|---|---|
| Black Han Sans | `font-display` | 로고, 페이지 제목(h1), 트랙리스트의 면 이름·트랙 번호만 |
| IBM Plex Sans KR | `font-sans` (기본) | 본문, 가격, 날짜 |
| IBM Plex Mono | `font-mono` | 지갑 주소, CID (문자열 비교용) |

규칙:
- 상품 사진과 상태 사진에는 필터·듀오톤 등 색 효과를 넣지 않는다. 구매자가 실제 상태를 판단하는 근거이기 때문이다.
- 거래 상태는 색만으로 구분하지 않고 글자를 함께 표시한다.
- 기존 화면이 쓰는 `zinc-*` 단계는 `globals.css`에서 잉크빛 중성색으로 바꿔 두었다(밝기 순서 유지). 글자색은 의미 토큰(`ink-soft` 등)으로 옮겼고, 구분선·이미지 자리 같은 바탕에는 `zinc-*`를 계속 쓴다.
- 키보드 초점 표시(`:focus-visible`)와 동작 줄이기 설정(`prefers-reduced-motion`)은 전역에서 처리한다. 한글은 단어 중간에서 줄바꿈하지 않는다(`word-break: keep-all`).
- 판 어긋남 효과(`misregister`, 잉크 글자 뒤 핑크 그림자)는 홈 제목 한 곳에만 쓴다.
- 토큰 페이지: 머리에 대표 이미지와 상품 이름(h1, 없으면 "NFT #n"), 발행 아티스트. 플랫폼 거래는 음반 뒷면 트랙리스트로 보인다.
  - 최초 판매 거래는 A면, 재판매(아티스트 재판매 D10 포함)는 B면. 면마다 거래 ID 순서로 A1, A2… / B1, B2… 번호를 붙이며, 취소된 거래도 기록이므로 흐리게 포함한다 (`lib/domain/tracklist.ts`).
  - 트랙 한 줄 = 거래 하나: 판매자, 점선 이음줄, 가격 / 상태 배지, 등록 날짜, 거래 번호. 줄 전체가 거래 상세 링크다.
  - 창작자 상생형이면 완료 거래의 로열티 합계를 보인다. 이벤트 로그 대신 거래 기록으로 조회해 로열티를 알 수 없는 경우(6.1)와 합계가 0인 경우는 보이지 않는다.
  - 다음 순서: 트랙리스트 → NFT 정보 → AI 거래 이력 요약 → 거래 이력(상태 기록 포함 타임라인). 내용은 그대로이고 순서와 표현만 바꿨다.
- 공통 조작 요소는 `globals.css`의 이름 붙은 유틸리티로 쓴다. 화면에서 긴 클래스를 반복하지 않는다.
  | 이름 | 쓰임 |
  |---|---|
  | `btn-primary` | 주요 동작 (잉크 면, 둥근 버튼, 마우스를 올리면 겹침 보라) |
  | `btn-secondary` | 보조 동작 (잉크 테두리) |
  | `btn-small` | 작은 보조 동작 (주소 복사 등) |
  | `field` | 입력칸 (`FormField`의 `INPUT_CLASS`) |
  | `notice-warn` / `notice-alert` | 확인이 필요한 안내 / 강한 경고(상태 기록 불일치) |
  | `notice-info` | 지갑 연결·네트워크 전환 안내 |
  | `notice-ai` | AI가 만든 내용 (겹침 보라) |
- 버튼과 배지만 둥글게(`rounded-full`), 상자는 작은 모서리(`rounded-md`)로 위계를 나눈다.
- AI 관련 표시(AI 요약 상자, "AI 초안 활용" 표시)는 겹침 보라, 인증된 아티스트 표시는 잉크 면, 정책 배지(`PolicyBadge`)는 정책 스티커와 같은 색(정가 보호 = 잉크 면, 창작자 상생 = 핑크 면, 자유 거래 = 잉크 테두리).
- 거래 상세 머리도 토큰 페이지와 같은 재킷 머리(`components/token/CoverHeader`)를 쓴다: 대표 이미지, 상품 이름(h1), 가격·상태, 정책·구분·거래 번호.
- 거래 상태 배지(`ListingStatusBadge`, 전 화면 공통): 판매 중 = 잉크 테두리, 구매 완료·수령 대기 = 겹침 보라 테두리, 거래 완료 = 잉크 면, 분쟁 중 = 리소 옐로 면, 취소됨 = 흐린 테두리.
- 판매 목록 카드: 대표 이미지를 음반 재킷처럼 정사각형으로 두고, 오른쪽 위에 정책 스티커(정가 보호 = 잉크 면, 창작자 상생 = 핑크 면, 자유 거래 = 잉크 테두리)를 붙인다. 카드 상자·그림자 없이 이미지 테두리만 둔다. 다른 화면의 정책 표시는 기존 `PolicyBadge`를 쓴다.

## 4. 스마트 컨트랙트 설계

### 4.1 BSideNFT

상속: ERC721, AccessControl (OpenZeppelin 5.x). 에디션 도입(D16) 때 ERC721URIStorage를 뺐다. 메타데이터 주소는 에디션에 한 번만 저장하고 `tokenURI`가 에디션 값을 돌려준다.

| 항목 | 내용 |
|---|---|
| Role | `DEFAULT_ADMIN_ROLE`(관리자), `ARTIST_ROLE`(승인된 아티스트) |
| 정책 타입 | `enum Policy { PriceCap, Royalty, Free }` |
| 에디션 (D16) | `Edition { address artist; uint16 size; Policy policy; uint16 policyBps; uint256 initialPrice; uint256 firstTokenId; string uri; }`. 1회 발행 = 에디션 1개. 앞의 4개 값은 한 슬롯에 들어간다 |
| 토큰별 에디션 | `TokenEdition { uint64 editionId; uint16 serial; }` (한 슬롯). 일련번호는 1 ~ size |
| 토큰 정보 | `TokenInfo { address artist; uint256 initialPrice; Policy policy; uint16 policyBps; }`. 따로 저장하지 않고 에디션에서 조립한다 (에스크로가 `getTokenInfo`로 읽는 형식은 그대로) |
| 최초 판매 상태 | `mapping(uint256 => bool) primaryEnded` |

함수:

| 함수 | 호출자 | 설명 |
|---|---|---|
| `registerArtist(addr, name)` | 관리자 | 아티스트 승인 + 활동명 등록 (D7). 이미 승인된 주소면 활동명만 갱신 |
| `revokeRole(ARTIST_ROLE, addr)` | 관리자 | 아티스트 승인 회수 (D7). 활동명 기록은 남는다 |
| `artistName(addr)` | 누구나 | 등록된 활동명 (없으면 빈 문자열) |
| `mint(uri, initialPrice, policy, policyBps, quantity)` | `ARTIST_ROLE` | msg.sender에게 에디션 하나(NFT `quantity`개, 1 ~ `MAX_EDITION_SIZE` 100)를 발행. 토큰 ID는 연속, 일련번호 1 ~ quantity. 반환값 `(editionId, firstTokenId)`. 단품은 quantity = 1. 같은 에디션에 추가 발행하는 함수는 없다 (D16) |
| `setEscrow(addr)` | 관리자 | 에스크로 주소 등록. **1회만 호출 가능** |
| `getTokenInfo(id)` | 누구나 | 토큰 정보 조회 (에디션 값) |
| `getTokenEdition(id)` | 누구나 | 토큰의 에디션 ID·일련번호 |
| `getEdition(editionId)` / `totalEditions()` | 누구나 | 에디션 정보 / 만들어진 에디션 수. 없는 에디션은 `EditionNotFound` |
| `tokenURI(id)` | 누구나 | 에디션의 메타데이터 주소. 같은 에디션의 NFT는 같은 값 |
| `isPrimaryAvailable(id)` | 누구나 | 최초 판매 자격 여부 `!primaryEnded[id]` (플랫폼 최초 판매 완료 여부와 다름, 아래 참고) |
| `totalMinted()` | 누구나 | 발행된 토큰 수 |
| `getTokens(offset, limit)` | 누구나 | `TokenView { tokenId, owner, info, primaryEnded, tokenURI, editionId, serial, editionSize }` 배열을 묶음으로 조회. offset은 0부터(토큰 ID = offset + 1) |
| `escrow()` | 누구나 | 등록된 에스크로 주소 (미등록 시 0) |

구현 세부:
- 이름·심볼: `B-SIDE Goods` / `BSIDE`. 토큰 ID는 1부터 순서대로 붙는다.
- `constructor(admin)`: 관리자 주소를 받아 `DEFAULT_ADMIN_ROLE`을 부여한다. 관리자도 `ARTIST_ROLE`이 없으면 발행할 수 없다.
- 발행은 `_mint`를 사용한다. 받는 주소가 발행자 본인이므로 수신 콜백(`_safeMint`)이 필요 없다.
- 정책 범위는 상수로 공개한다: `PRICE_CAP_MIN_BPS`(10000), `PRICE_CAP_MAX_BPS`(15000), `ROYALTY_MIN_BPS`(100), `ROYALTY_MAX_BPS`(1000).
- 오류는 custom error로 반환한다: `EmptyTokenURI`, `ZeroInitialPrice`, `InvalidEditionSize(quantity)`, `EditionNotFound(editionId)`, `InvalidPolicyBps(policy, bps)`, `EscrowAlreadySet`, `ZeroAddress`, `DirectTransferToEscrow`, `EmptyArtistName`, `ArtistNameTooLong(length)`. 권한 오류는 OpenZeppelin의 `AccessControlUnauthorizedAccount`, 존재하지 않는 토큰은 `ERC721NonexistentToken`이다.
- 이벤트: ERC721 표준 `Transfer`(발행·전송, 에디션 발행은 장 수만큼), `EditionCreated(editionId, artist, firstTokenId, size)`, `EscrowSet`, `ArtistRegistered(artist, name)`. 메타데이터는 바뀌지 않으므로 ERC4906 `MetadataUpdate`는 없다.
- 가스: 100개 에디션 발행은 약 530만 gas다 (컨트랙트 테스트에서 측정). 트랜잭션당 가스 상한(2^24 ≈ 1,677만) 안에 넉넉히 들어가도록 최대 수량을 100으로 정했다.
- 일련번호와 실물의 연결은 아티스트가 최초 판매 배송 때 실물에 표시하고, 컨트랙트와 서버는 확인하지 않는다 (D16, 8.2). 같은 에디션의 메타데이터에는 일련번호가 없으므로 외부 NFT 화면에서는 같은 이름으로 보인다.

아티스트 활동명 (D7):
- `mapping(address => string) public artistName`. 길이는 1 ~ `MAX_ARTIST_NAME_BYTES`(64바이트, 한글 약 21자).
- 화면의 인증 표시는 활동명 유무가 아니라 현재 `hasRole(ARTIST_ROLE, addr)`로 판단한다. 회수 후에는 활동명만 표시되고 인증 표시는 사라진다.
- 아티스트 승인은 `registerArtist`로만 한다(배포 스크립트, 6단계 관리자 화면). OpenZeppelin 기본 `grantRole(ARTIST_ROLE, …)`도 호출은 가능하지만 사용하지 않으며, 이 경로로 승인된 주소는 활동명이 비어 있어 화면에 축약 주소 + 인증 표시로 나온다. 컨트랙트에서 막지 않는 것은 단순함을 위한 결정이다.
- 활동명은 발행된 NFT의 TokenInfo와 무관하다. 정책 불변(4.1)에 영향이 없다.
- 아티스트 신원 확인·신청 접수는 플랫폼 밖에서 한다 (DB 없음).

발행 검증:
- `uri`는 비어 있으면 안 된다.
- `initialPrice > 0`
- `1 <= quantity <= MAX_EDITION_SIZE(100)`
- `policyBps` 범위 (D3): PriceCap은 10000~15000, Royalty는 100~1000, Free는 0. 범위를 벗어나면 revert한다.
- **에디션·TokenInfo를 수정하는 함수는 없다.** 관리자도 정책·수량을 변경할 수 없다.

최초 판매 자격 판정 (D9):
- `_update`를 override해서, 전송받는 주소 `to`가 `0`(소각), 해당 토큰(에디션)의 `artist`, `escrow` 중 어느 것도 아니면 `primaryEnded[tokenId] = true`로 기록한다. 직접 전송, `safeTransferFrom`, 승인받은 대리인(operator)의 전송 모두 같은 경로를 거친다.
- 결과적으로 다음 경우에 최초 판매 자격이 종료된다.
  - 플랫폼 밖에서 아티스트(또는 대리인)가 다른 주소로 전송한 경우
  - 에스크로 거래가 완료되어 NFT가 구매자에게 이전된 경우
- 다음 경우에는 최초 판매 자격이 유지된다.
  - 발행 직후 (아티스트 소유)
  - 에스크로에 예치된 경우
  - 거래가 취소되어 에스크로에서 아티스트에게 반환된 경우
- 한 번 종료된 자격은 되돌아오지 않는다 (외부로 보냈다가 돌려받은 경우, 재판매자가 예치 후 반환받은 경우 포함).

**"최초 판매 자격 종료"와 "플랫폼 최초 판매 완료"는 다른 개념이다.**

| 구분 | 의미 | 사용처 | 판단 근거 |
|---|---|---|---|
| 최초 판매 자격 | 최초 판매가 고정 규칙을 적용할 수 있는가 | 에스크로 `list()`의 가격 규칙 선택 | `nft.isPrimaryAvailable(tokenId)` |
| 플랫폼 최초 판매 완료 | B-SIDE에서 아티스트의 첫 판매가 실제로 성사되었는가 | 화면 표시, 거래 이력 | 에스크로 거래 기록 중 `isPrimary == true && status == COMPLETED`인 거래 존재 여부 |

- 컨트랙트는 자격만 저장한다. 완료 여부는 거래 기록에서 계산할 수 있으므로 따로 저장하지 않는다.
- 화면에서는 두 경우를 구분해 표시한다 (예: "플랫폼 최초 판매 완료" / "외부 이전으로 최초 판매 자격 종료").

에스크로 직접 전송 차단:
- `_update`에서 `to == escrow`인데 전송을 실행한 주체(`auth`)가 에스크로가 아니면 `DirectTransferToEscrow`로 거부한다.
- 에스크로로 들어가는 유일한 경로는 에스크로의 `list()`(사전 `approve` 후 에스크로가 `transferFrom` 호출)다. 소유자나 대리인이 `transferFrom`으로 에스크로에 바로 보내면 판매 등록 기록이 없어 NFT가 영구히 묶이므로 이를 막는다.
- 에스크로가 등록되기 전(`escrow == 0`)에는 적용되지 않는다.
- 자격은 에디션이 아니라 토큰(실물 한 개)마다 따로 판정한다. 같은 에디션의 한 장을 외부로 보내도 다른 장의 자격은 그대로다.
- 구현 주의: `mint`에서 에디션(`artist`)과 토큰의 에디션 연결을 `_mint` 호출 **이전에** 기록해야 한다. 순서가 바뀌면 발행 시점에 `artist`가 0으로 읽혀 `primaryEnded`가 잘못 true가 된다. 테스트로 확인한다.
- 이전 설계(에스크로의 첫 거래 완료 여부로 판정)는 외부에서 팔았다가 돌려받은 NFT를 최초 판매로 잘못 판정하는 문제가 있어 이 방식으로 변경했다.

### 4.2 BSideEscrow

상속: ReentrancyGuard, AccessControl. **IERC721Receiver는 구현하지 않는다** (5.2 참고).

| 항목 | 내용 |
|---|---|
| Role | `DEFAULT_ADMIN_ROLE`, `ARBITER_ROLE`(분쟁 중재) |
| 불변값 | `nft`(BSideNFT 주소), `confirmPeriod`(초) — constructor에서 설정, `immutable` |
| 거래 상태 | `enum Status { LISTED, LOCKED, COMPLETED, CANCELLED, DISPUTED }` |
| 거래 정보 | `Listing { tokenId, seller, buyer, price, conditionCID, status, isPrimary, listedAt, lockedAt, closedAt }` |
| 거래 저장 | `mapping(uint256 => Listing) listings`, `listingCount` |
| 출금 대기액 | `mapping(address => uint256) pendingWithdrawals` |
| 에디션 최초 판매글 (D16) | `PrimarySale { editionId, artist, price, conditionCID, open, openedAt, closedAt }`, `saleCount`, `openSaleOf[editionId]`(열린 판매글, 없으면 0), `saleOfListing[listingId]`(판매글로 생긴 거래, 일반 등록이면 0) |

판매 등록 시 가격 규칙:

| 구분 | 판정 | 가격 조건 |
|---|---|---|
| 최초 판매 (D1, D9) | `seller == artist && nft.isPrimaryAvailable(tokenId)` | `price == initialPrice` |
| 재판매 — 정가 보호형 | 그 외 | `price ≤ initialPrice × policyBps / 10000` |
| 재판매 — 창작자 상생형, 자유 거래형 | 그 외 | `price > 0` |

- 최초 판매 여부는 판매 등록 시점에 판정해 `isPrimary`로 저장한다.
- 아티스트가 최초 판매 이후 다시 판매하는 경우 일반 재판매와 같은 규칙을 적용한다 (D10).

로열티 계산 (거래 완료 시):
- `policy == Royalty && !isPrimary && seller != artist`이면 `royalty = price × policyBps / 10000` (소수점 이하 버림)
- 그 외에는 `royalty = 0`. 판매자가 아티스트인 경우 로열티 수령자가 판매자 본인이므로 0으로 기록하며, 실제 수령액은 같다 (D10).
- `sellerAmount = price − royalty`. 나머지가 남지 않는다.

구현 세부:
- `constructor(admin, nft, confirmPeriod)`: 관리자에게 `DEFAULT_ADMIN_ROLE`과 `ARBITER_ROLE`을 함께 부여한다 (MVP는 관리자 1명, 8.3). 0 주소와 `confirmPeriod == 0`은 거부한다.
- 거래 ID는 1부터 순서대로 붙는다. 시각 필드(`listedAt`, `lockedAt`, `closedAt`)는 `uint64` 초 단위이며, 해당 시점 전에는 0이다.
- `list()` 검사 순서: ① NFT의 `escrow()`가 이 컨트랙트인지 (`EscrowNotRegistered`) ② 호출자가 소유자인지 (`NotTokenOwner`) ③ CID가 비어 있지 않은지 ④ 가격 > 0 ⑤ 가격 규칙. ①은 NFT에 등록되지 않은 에스크로로 거래하면 최초 판매 자격 판정과 직접 전송 차단이 어긋나기 때문에 둔다.
- 이벤트를 먼저 기록하고 NFT 전송(외부 호출)은 함수 마지막에 둔다 (Checks-Effects-Interactions).
- 취소 사유는 `enum CancelReason { SellerCancelled, SellerRefunded, DisputeRefunded }`로 `Cancelled` 이벤트에 기록한다.
- 오류(custom error): `SaleNotFound(saleId)`, `SaleNotOpen(saleId)`, `SaleAlreadyOpen(editionId, saleId)`, `NotEditionArtist`, `EscrowNotApproved`, `NoAvailableToken(editionId)`, `SoldOut(saleId)`(에디션 판매글), `InvalidBatchSize(length)`, `NothingToClaim`(일괄 정산), `ZeroAddress`, `ZeroConfirmPeriod`, `EscrowNotRegistered`, `ListingNotFound(id)`, `InvalidStatus(id, current)`, `NotTokenOwner`, `NotSeller`, `NotBuyer`, `EmptyConditionCID`, `ZeroPrice`, `PrimaryPriceMismatch(initialPrice, price)`, `PriceExceedsCap(cap, price)`, `SelfPurchase`, `IncorrectPayment(price, sent)`, `DeadlinePassed`, `DeadlineNotReached`, `NothingToWithdraw`, `WithdrawFailed`
- 상태를 바꾸는 함수는 `openPrimarySale`, `closePrimarySale`, `buyPrimary`(에디션 판매글), `claimAfterTimeoutBatch`(일괄 정산), `list`, `cancelListing`, `buy`, `confirmReceipt`, `claimAfterTimeout`, `refundBySeller`, `openDispute`, `resolveDispute`, `withdraw`와 AccessControl 기본 함수뿐이다. 관리자용 자금 이동 함수는 없다 (테스트로 확인).

에디션 최초 판매글 (D16, E2):
- 아티스트가 판매글 하나를 열면 여러 구매자가 한 개씩 산다. 구매마다 일반 거래(`Listing`)가 하나씩 **바로 LOCKED로** 생기고, 이후 수령 승인·정산 청구·판매자 환불·분쟁·중재는 일반 거래와 같다 (4.3 상태 머신을 그대로 쓴다). 거래 하나 = 구매자 한 명 = NFT 한 개 구조는 바뀌지 않는다.
- NFT는 판매글을 열 때 예치하지 않는다. 구매하는 순간 에스크로가 아티스트 지갑에서 `transferFrom`으로 가져온다. 그래서 `openPrimarySale`은 아티스트가 에스크로를 `setApprovalForAll`로 승인했는지 확인한다 (`EscrowNotApproved`). BSideNFT의 에스크로 입고 규칙(`auth == escrow`, 4.1)과 최초 판매 자격 유지(에스크로 예치)는 `list`와 같다.
- 번호 배정(사용자 결정 2026-11-29): 구매자가 고르지 않는다. 에디션의 일련번호 1부터 확인해 **아티스트가 지금 보유하고 최초 판매 자격이 남은** 첫 NFT를 준다(`_nextAvailable`). 판매자 환불·분쟁 환불로 아티스트에게 돌아온 번호는 자격이 유지되므로 다시 가장 앞 번호로 팔린다. 외부로 보낸 번호(자격 종료)와 따로 판매 등록해 에스크로에 있는 번호는 건너뛴다.
- 1회 구매 = 1개 (사용자 결정). 가격은 판매글을 열 때 에디션 최초 판매가로 고정한다 (D1). 로열티 없음 (`isPrimary = true`).
- 에디션마다 열린 판매글은 하나뿐이다 (`SaleAlreadyOpen`). 닫으면(`closePrimarySale`, 아티스트) 더 살 수 없고 이미 생긴 거래는 계속된다. 닫은 뒤 다시 열 수 있다 (새 판매글 ID).
- 상태 기록: 판매글을 열 때 서버가 작성한 최초 판매 상태 기록 CID 하나를 그 판매글의 모든 거래가 쓴다 (6.3, `editionId` 포함).
- 가스: 판매글 구매는 앞 번호부터 확인하므로 100개 에디션의 마지막 번호를 살 때 가장 크다 (약 70만 gas, 컨트랙트 테스트에서 측정). 판매글 열기도 살 수 있는 NFT가 있는지 확인한다 (`NoAvailableToken`).
- 한계: 판매글이 열려 있는 동안 NFT는 아티스트 지갑에 있으므로 아티스트가 외부로 보낼 수 있다 (그 번호는 건너뛴다). 아티스트가 승인을 끄면 구매가 실패한다 (`ERC721InsufficientApproval`, 거래는 생기지 않음).

### 4.3 상태 전이

```
             list()
 (NFT 보유) ─────────▶ LISTED ───cancelListing()──▶ CANCELLED
                         │
                         │ buy() + ETH
                         ▼
                       LOCKED ───refundBySeller()──▶ CANCELLED
                       │    │
   confirmReceipt()    │    │ openDispute()  (now < deadline)
   claimAfterTimeout() │    ▼
   (now ≥ deadline)    │  DISPUTED ──resolveDispute(true)──▶ CANCELLED
                       ▼    │
                  COMPLETED ◀──resolveDispute(false)──┘
```

`deadline = lockedAt + confirmPeriod`

| 함수 | 호출자 | 이전 상태 → 다음 상태 | 조건 | 결과 |
|---|---|---|---|---|
| `list(tokenId, price, cid)` | NFT 소유자 | – → LISTED | 사전 `approve` 필요, `cid` 비어 있지 않음, 가격 규칙(4.2) 충족 | 에스크로가 `transferFrom`으로 NFT를 가져온다 (에스크로로 들어가는 유일한 경로, 4.1) |
| `cancelListing(id)` | 판매자 | LISTED → CANCELLED | – | NFT 판매자 반환 |
| `buy(id)` | 판매자가 아닌 사용자 | LISTED → LOCKED | `msg.value == price` | `buyer`, `lockedAt` 기록 |
| `buyPrimary(saleId)` | 아티스트가 아닌 사용자 | – → LOCKED (새 거래) | 판매글이 열림, `msg.value == price`, 살 수 있는 NFT 있음 | 가장 앞 번호를 에스크로가 가져오고 `seller = artist`, `isPrimary = true`, `listedAt = lockedAt = now`인 거래 생성 (D16) |
| `openPrimarySale(editionId, cid)` / `closePrimarySale(saleId)` | 에디션 아티스트 | 거래 상태 변화 없음 | 열기: 전체 승인, 열린 판매글 없음, 살 수 있는 NFT 있음 | 판매글 열기·닫기 (4.2) |
| `confirmReceipt(id)` | 구매자 | LOCKED → COMPLETED | 기한과 무관 | 정산 (5.1) |
| `claimAfterTimeout(id)` | 판매자 | LOCKED → COMPLETED | `block.timestamp ≥ deadline` | 정산 (5.1) |
| `claimAfterTimeoutBatch(ids)` | 판매자 | 각 거래 LOCKED → COMPLETED | 1 ~ `MAX_CLAIM_BATCH`(100)건. 거래마다 `claimAfterTimeout`과 같은 조건 | 조건이 맞는 거래만 정산하고 나머지(남의 거래, 수령 승인·분쟁 등으로 상태가 바뀐 거래, 기한 전, 없는 ID, 중복)는 건너뛴다. 하나도 없으면 `NothingToClaim`. 에디션 판매처럼 거래가 많은 판매자의 서명 횟수를 줄인다 (100건 약 667만 gas) |
| `refundBySeller(id)` | 판매자 | LOCKED → CANCELLED | 기한과 무관 | 구매자 환불액 적립, NFT 판매자 반환 (D4) |
| `openDispute(id)` | 구매자 | LOCKED → DISPUTED | `block.timestamp < deadline` | 자동 정산 보류 (D5) |
| `resolveDispute(id, true)` | `ARBITER_ROLE` | DISPUTED → CANCELLED | – | 구매자 환불액 적립, NFT 판매자 반환 (D5) |
| `resolveDispute(id, false)` | `ARBITER_ROLE` | DISPUTED → COMPLETED | – | 정산 (5.1) (D5) |
| `withdraw()` | 누구나 | 상태 변화 없음 | `pendingWithdrawals[msg.sender] > 0` | 출금 (5.1) |

기한 경계 규칙:
- 분쟁 제기는 `now < deadline`, 자동 정산 청구는 `now ≥ deadline`에서만 가능하다. 두 동작이 동시에 가능한 시점은 없다.
- DISPUTED 상태에서는 기한이 지나도 `claimAfterTimeout`을 호출할 수 없다 (상태 조건 불일치).
- 구매자는 기한이 지난 후에도 판매자가 정산을 청구하기 전이라면 `confirmReceipt`를 호출할 수 있다. 결과는 자동 정산과 같다.
- 판매자는 LOCKED 상태라면 기한과 관계없이 `refundBySeller`를 호출할 수 있다.
- 블록 타임스탬프는 수 초 단위로 오차가 있을 수 있으나, 기한(시연 시 수 분, 실제 수 일)에 비해 무시할 수 있는 수준이다.

중복 방지:
- NFT가 판매 등록 중에는 에스크로가 소유하므로 같은 NFT를 여러 거래에 동시에 등록할 수 없다.
- 모든 정산·환불은 상태를 먼저 변경한 뒤 수행하므로 같은 거래를 두 번 정산할 수 없다.
- 상태를 변경하는 모든 함수에 `nonReentrant`를 적용한다.

이벤트 (주요 식별자는 `indexed`):

| 이벤트 | 주요 필드 |
|---|---|
| `Listed` | listingId, tokenId, seller, price, conditionCID, isPrimary |
| `Purchased` | listingId, tokenId, buyer |
| `Completed` | listingId, tokenId, seller, buyer, price, royalty, conditionCID |
| `Cancelled` | listingId, tokenId, 사유(판매자 취소 / 판매자 환불 / 중재 환불) |
| `Disputed` | listingId, tokenId, buyer |
| `DisputeResolved` | listingId, refundBuyer |
| `Withdrawn` | account, amount |
| `PrimarySaleOpened` | saleId, editionId, artist, price, conditionCID |
| `PrimarySaleClosed` | saleId |
| `PrimarySold` | saleId, listingId, tokenId, buyer (같은 트랜잭션에 `Listed`·`Purchased`도 남겨 이력 화면이 일반 거래와 같이 읽는다) |

### 4.4 조회용 함수 (최소 구성)

| 컨트랙트 | 함수 | 용도 |
|---|---|---|
| BSideEscrow | `listingCount()` | 전체 거래 수 |
| BSideEscrow | `getListings(offset, limit)` | `ListingView { listingId, listing, saleId }` 배열을 묶음으로 조회. offset은 0부터(거래 ID = offset + 1). 단건 조회도 `getListings(id − 1, 1)`로 한다 |
| BSideEscrow | `saleCount()`, `getPrimarySales(offset, limit)` | 에디션 판매글을 `PrimarySaleView { saleId, sale, available }`로 묶음 조회. `available`은 지금 살 수 있는 개수(닫힌 판매글은 0). 판매글마다 최대 100개 NFT를 확인하므로 서버는 10건씩 읽는다 |
| BSideEscrow | `pendingWithdrawals(addr)`, `confirmPeriod()` | 출금 대기액, 수령 승인 기한 (deadline은 `lockedAt + confirmPeriod`로 계산) |
| BSideNFT | `totalMinted()` | 전체 토큰 수 |
| BSideNFT | `getTokens(offset, limit)` | 토큰 정보 + 소유자를 묶음으로 조회 |

- 판매 중 목록, 내 거래, 분쟁 목록, 토큰별 이력 같은 필터링은 컨트랙트가 아니라 서버의 `MarketReader`에서 수행한다 (6.1).
- 이전 설계의 EnumerableSet, 주소별·토큰별 배열, ERC721Enumerable은 MVP 데이터 규모에서는 불필요하다고 판단해 제외했다. 쓰기 가스와 컨트랙트 복잡도를 줄이기 위함이다.

### 4.5 배포와 발행 스크립트

배포와 NFT 발행은 분리한다. 배포 스크립트는 NFT를 발행하지 않는다.

| 스크립트 | 명령 (`contracts/`에서) | 하는 일 |
|---|---|---|
| 로컬 노드 | `npm run node` | Hardhat 로컬 노드 실행 (`http://127.0.0.1:8545`, chainId 31337) |
| `scripts/deploy.ts` | `npm run deploy:local` / `npm run deploy:sepolia` | BSideNFT 배포 → BSideEscrow 배포 → `setEscrow` → 아티스트 등록 → `lib/contracts/`로 ABI·배포 정보 내보내기 |
| `scripts/mint.ts` | `npm run mint:local` | `deployment.json`의 NFT 주소로 아티스트 계정이 에디션 하나 발행 (`QUANTITY`, 기본 1개) |
| `scripts/seed.ts` | `npm run seed:local` | 로컬(31337) 전용 테스트 데이터: 아티스트(계정 #1)가 NFT 1개 발행 → 최초 판매가로 판매 등록 |
| (조합) | `npm run setup:local` | `deploy:local` + `seed:local`. 로컬 노드를 켤 때마다 1회 실행 (실행 순서는 README) |

seed 인자 (환경 변수): `METADATA_URI`(필수, `ipfs://<CID>`), `CONDITION_CID`(필수, `ipfs://` 없이 CID만). 발행 인자는 생략 시 로컬 기본값(PriceCap 12000bps, 0.05 ETH)을 쓴다. CID 값은 파일에 기록하지 않고 실행할 때 지정한다(6.4).

배포 인자 (환경 변수):
- `CONFIRM_PERIOD_SECONDS`: 수령 승인 기한(초). 로컬 기본값은 300초(5분)다. 로컬이 아닌 네트워크에서는 기본값이 없어 반드시 지정해야 한다. Sepolia 시연 값은 300초다 (proposal.md FR-05). 기한은 `lockedAt`(구매 시점)부터 계산하며, 이것은 MVP의 단순화다 (배송 완료 시점 기반 기한은 향후 개선 사항, proposal.md 6장).
- `ARTIST_ADDRESSES`: 아티스트로 등록할 주소(쉼표 구분). 로컬 기본값은 계정 #1이고, 로컬이 아니면 기본값이 없다.
- `ARTIST_NAMES`: 활동명(쉼표 구분, `ARTIST_ADDRESSES`와 같은 순서·개수, 필수). 로컬 기본값은 "로컬 테스트 아티스트". 배포 스크립트는 `registerArtist`로 등록한다.
- 배포 계정(계정 #0)이 두 컨트랙트의 관리자가 된다.

발행 인자 (환경 변수, 모두 필수): `METADATA_URI`(`ipfs://<CID>` 형식), `INITIAL_PRICE_ETH`, `POLICY`(`PriceCap`|`Royalty`|`Free`), `POLICY_BPS`(Free는 생략 가능). 선택: `ARTIST_SIGNER_INDEX`(로컬 기본 1, 그 외 0). 스크립트는 형식만 미리 확인하고, 최종 검증은 컨트랙트가 한다.

내보내기 결과 (`lib/contracts/`, 주소·ABI의 단일 출처):
```json
// deployment.json
{
  "network": "localhost",
  "chainId": 31337,
  "deployedAt": "ISO 8601",
  "admin": "0x...",
  "confirmPeriod": 300,
  "contracts": {
    "BSideNFT":    { "address": "0x...", "deployBlock": 1 },
    "BSideEscrow": { "address": "0x...", "deployBlock": 2 }
  }
}
```
- `abi/BSideNFT.json`, `abi/BSideEscrow.json`: 컴파일 결과의 ABI만 저장한다.
- `deployment.json`은 마지막으로 배포한 네트워크 하나만 기록한다. 배포할 때마다 덮어쓴다.
- 로컬 노드는 다시 켜면 초기화되므로, 노드를 재시작한 뒤에는 다시 배포해야 한다. 새 노드에 처음 배포하면 주소가 항상 같다 (NFT `0x5FbDB2...0aa3`, Escrow `0xe7f172...0512`).

## 5. 정산과 NFT 전송

### 5.1 Pull payment (출금 방식)

정산·환불 금액은 수령자에게 바로 송금하지 않고 `pendingWithdrawals`에 적립한다. 수령자는 `withdraw()`로 직접 출금한다.

| 거래 결과 | 적립 |
|---|---|
| COMPLETED | 판매자 `sellerAmount`, 아티스트 `royalty` (0이면 생략) |
| CANCELLED (LOCKED·DISPUTED에서) | 구매자 `price` 전액 |
| CANCELLED (LISTED에서) | 없음 (NFT만 반환) |

검증 조건:
- **중복 출금 방지**: 출금할 때 대기액을 먼저 0으로 바꾼 뒤 송금한다. 대기액이 0이면 revert한다.
- **재진입 방지**: `nonReentrant`를 적용하고 Checks-Effects-Interactions 순서를 지킨다.
- **출금 실패 처리**: 송금(`call`)이 실패하면 전체를 revert하므로 대기액이 그대로 남는다. 다시 시도할 수 있으며, 실패한 주소 외의 사용자에게는 영향이 없다. 출금은 `msg.sender` 본인에게만 가능하다.
- **자금 보존 불변식**: 항상 `address(this).balance ≥ Σ pendingWithdrawals + Σ(LOCKED·DISPUTED 거래의 price)`가 성립한다. 강제 송금(selfdestruct 등)으로 잔액이 늘어날 수 있어 등호가 아닌 `≥`로 정의한다.
- **관리자 출금 불가**: 관리자용 출금 함수를 두지 않는다. `receive`/`fallback`도 두지 않아 잘못 보낸 ETH는 거부된다.

### 5.2 NFT 전송 방식

| 방식 | 장점 | 위험 |
|---|---|---|
| `safeTransferFrom` | NFT를 처리할 수 없는 컨트랙트로 보내는 실수를 막음 | ① 구매자 컨트랙트가 수신을 거부하면 `confirmReceipt`·`claimAfterTimeout`·중재 정산이 모두 실패해 **판매자 대금이 영구히 묶임**(DoS) ② 외부 코드 호출로 재진입 통로가 생김 |
| `transferFrom` | 외부 코드를 호출하지 않음 | 구매자가 NFT를 처리할 수 없는 컨트랙트이면 NFT가 그 컨트랙트에 묶임. 피해는 구매자 본인에게 한정 |

결정: **모든 NFT 전송에 `transferFrom`을 사용한다.**
- 예치(판매자 → 에스크로), 이전(에스크로 → 구매자), 반환(에스크로 → 판매자) 모두 적용한다.
- 판매 등록 없이 에스크로에 NFT가 들어오면 꺼낼 방법이 없어 영구히 묶인다. 이를 두 겹으로 막는다.
  - `safeTransferFrom`으로 직접 보내는 경우: 에스크로가 IERC721Receiver를 구현하지 않으므로 거부된다.
  - `transferFrom`으로 직접 보내는 경우: 받는 쪽 확인이 없어 위 방법으로는 막을 수 없다. BSideNFT의 `_update`가 에스크로 자신이 실행하지 않은 전송을 `DirectTransferToEscrow`로 거부한다 (4.1).

## 6. 데이터 조회와 흐름

### 6.1 조회 계층 (MarketReader)

```
페이지(Server Component) ──▶ getMarketReader() ──▶ MarketReader 인터페이스
                                                      ├─ chainReader   (MVP)
                                                      └─ postgresReader (향후)
```

- 화면 코드는 `MarketReader` 인터페이스와 `lib/domain/types.ts`의 도메인 타입에만 의존한다.
- MVP에서 `getMarketReader()`는 `chainReader`를 바로 반환한다. 구현체가 하나뿐이므로 선택 로직(환경 변수 등)은 만들지 않는다.
- PostgreSQL 도입 시 이벤트를 DB에 적재하는 인덱서와 `postgresReader`를 추가하고, 그때 `getMarketReader()`에 선택 로직을 넣는다. 화면 코드는 수정하지 않아도 된다.

`chainReader` 조회 방식:

| 화면 | 방법 |
|---|---|
| 판매 중 목록 | `getListings`를 50건씩 읽고 `status == LISTED`로 필터. 카드 제목은 상품 이름(아래) |
| 거래 상세 | `getListings`로 해당 거래 조회 + 토큰 정보 |
| 내 NFT | `getTokens`를 50건씩 읽고 `owner == 내 주소`로 필터 |
| 내 판매·구매 거래 | `getListings`에서 `seller` 또는 `buyer`로 필터 |
| 분쟁 목록 (관리자) | `getListings`에서 `status == DISPUTED`로 필터 |
| NFT별 거래 이력 | 해당 `tokenId` 이벤트 로그로 타임라인 구성 (블록 시각, 트랜잭션 해시) |

- 판매 목록 카드의 제목은 NFT 메타데이터의 상품 이름(`name`)이다 (2026-11-28 사용자 결정. 토큰·거래 번호는 카드에서 빼고 거래 상세·토큰 페이지에만 표시한다). `lib/data/ipfs/tokenMetadata.ts`의 `getTokenName(tokenURI)`가 `ipfs://<CID>`일 때만 게이트웨이에서 읽고(6.6과 같은 원칙), `parseTokenName`(`lib/domain/metadata.ts`)이 공백을 정리하고 100자로 제한한다. 페이지는 기다리지 않고 Promise를 넘기고, 카드마다 `<Suspense>`로 따로 표시한다. 이름이 없거나 읽지 못하면 "NFT #n"으로 표시한다. 아티스트·판매자 표시는 그대로 둔다(재판매 카드에서도 창작자를 보여 주기 위함).
- 카드에는 메타데이터의 대표 이미지(`image`)도 정사각형으로 보인다 (2026-11-28 사용자 결정). `getTokenImage(tokenURI)`가 이름과 같은 메타데이터 읽기 결과(`cache`)를 쓰고, `parseTokenImage`가 `ipfs://<CID>` 형식일 때만 CID를 돌려준다(http 주소 등은 표시하지 않음). 이미지가 없거나 읽지 못하면 "대표 이미지 없음"을 표시한다. 최초 판매 상태 기록 작성(`lib/upload/condition.ts`)도 같은 함수로 대표 이미지를 찾는다.
- 현재 상태는 항상 `getListings`의 `status`로 판단한다. 이벤트는 이력 표시에만 사용한다.
- 무료 RPC는 `eth_getLogs`로 한 번에 조회할 수 있는 블록 범위가 제한된다. 이벤트는 배포 블록부터 구간을 나누어 조회한다. 조회에 실패하면 Listing에 저장된 `listedAt`, `lockedAt`, `closedAt`으로 이력을 대신 표시한다.
- 전체를 훑는 방식은 거래 수에 비례해 느려진다. MVP 규모(수십~수백 건)에서는 충분하며, 규모가 커지면 PostgreSQL로 전환한다.

구현 세부 (5단계):
- `MarketReader` 메서드는 화면에서 쓰는 것만 둔다: `getActiveListings`, `getListing`, `getToken`, `getListingsByToken`, `getTokenHistory`, `getAccounts`. 6단계에서 `getTokensByOwner`(내 NFT, 에스크로 예치분 제외), `getListingsByAccount`(판매·구매 거래), `getPendingWithdrawal`(출금 대기액), `getArtists`(등록된 아티스트), `getAdmin`(관리자 주소 = `deployment.json`의 `admin`)을 추가했다. Phase 2 중재 화면에서 `getDisputedListings`(DISPUTED 거래, 거래 ID 오름차순)를 추가했다. 에디션 판매글(D16)에서 `getOpenPrimarySales`(홈), `getPrimarySale`(판매글 화면), `getPrimarySalesByArtist`(판매 등록·내 거래), `getListingsBySale`(판매글로 생긴 거래)를 추가했다. 판매글에는 에디션의 일련번호 1번 토큰을 붙여 이름·이미지·정책 표시에 쓴다.
- 아티스트 목록(`chain/artists.ts`): `ArtistRegistered` 이벤트로 등록된 적이 있는 주소를 모으고 현재 활동명·승인 여부를 조회한다. 회수된 아티스트도 포함한다. `grantRole`로만 승인된 주소는 나오지 않는다(4.1, 사용하지 않는 경로). 이벤트 구간 조회는 `chain/logs.ts`를 토큰 이력과 함께 쓴다.
- Next.js 설정의 Cache Components(`cacheComponents: true`)에서 조회는 **요청 시점에 실행**한다. `chainReader`의 조회 함수는 `connection()`을 먼저 호출하고, 페이지는 조회 컴포넌트를 `<Suspense>`로 감싼다. 따라서 빌드에는 RPC가 필요 없고, 거래 후 `router.refresh()`로 항상 최신 상태를 받는다. `use cache`는 쓰지 않는다.
- 같은 요청 안의 중복 조회(예: 전체 거래 목록, `confirmPeriod`)는 `React.cache`로 한 번만 실행한다.
- `JsonRpcProvider`는 `deployment.json`의 chainId로 네트워크를 고정한다(`staticNetwork`). 연결 시 네트워크 감지 요청과 재시도를 생략한다.
- 이벤트 조회 구간(`LOG_BLOCK_RANGE`)은 10,000블록이다. 무료 RPC의 `eth_getLogs` 범위 제한은 제공자마다 다르다 (2026-11-27 확인: publicnode 10,000블록 응답, Alchemy 무료 10블록, 1rpc 50블록). 그래서 Sepolia 시연은 배포에 Alchemy(keystore), 서버 조회에 publicnode를 쓴다.
- 토큰별 이력: `Listed`·`Purchased`·`Completed`·`Cancelled`·`Disputed`는 indexed `tokenId`로, `DisputeResolved`는 tokenId가 없으므로 그 토큰의 거래 ID 목록으로 조회한다. 거래가 없는 토큰은 로그를 조회하지 않는다.
- 대체 이력(로그 조회 실패 시)에서 분쟁 제기 시각, 취소 사유, 로열티는 Listing에 저장되지 않으므로 "알 수 없음"으로 표시한다.
- 조회 실패(RPC 연결 불가 등)는 `app/error.tsx`, 없는 거래·토큰은 `notFound()`로 처리한다. 스트리밍 중 처리되므로 HTTP 상태 코드는 200이다.
- 조회 오류 표시: `MarketReader`의 모든 메서드는 오류를 `ChainReadError`로 바꿔 던진다(`chain/errors.ts`). 원본 오류 메시지(ethers 오류에는 요청 URL·응답 본문이 들어갈 수 있음)는 화면으로 보내지 않고, 오류 종류(네트워크 연결 실패, 배포 주소에 컨트랙트 없음, CALL_EXCEPTION, TIMEOUT, SERVER_ERROR, RPC_URL 미설정)에 따라 미리 정한 안내 문구만 쓴다. 원본은 서버 로그에만 남긴다. Next.js 내부 제어 오류는 `unstable_rethrow`로 다시 던진다.
- `error.tsx`는 개발 모드에서만 이 안내 문구를 보여주고, 프로덕션에서는 서버 로그 확인용 `digest`만 보여준다 (프로덕션에서는 Next.js가 서버 오류 메시지를 숨긴다).
- `RPC_URL`은 Provider를 처음 만들 때 한 번 읽는다. `.env.local`을 바꾸면 웹 서버를 재시작한다.
- 토큰의 현재 소유자가 에스크로 주소이면 `Token.inEscrow`로 표시하고 화면에는 "에스크로 보관 중"으로 보여준다.
- 계정 표시 (D7): `getAccounts(addresses)`가 화면에 나오는 주소(아티스트, 판매자, 구매자, 소유자, 이력의 당사자)만 중복 없이 모아 `artistName`·`hasRole`을 조회하고 `AccountDirectory`(소문자 주소 → `AccountProfile`)로 돌려준다 (`chain/accounts.ts`). 페이지는 이를 props로 넘기고, `components/account/AccountLabel`이 같은 규칙으로 표시한다.
  - 활동명 있음 → 활동명 (+ 승인 중이면 ✓ 인증 표시), 없음 → 축약 주소. 전체 주소는 항상 title로 볼 수 있고, 상세 화면에서는 아래 줄에 전체 주소와 복사 버튼을 둔다(목록 카드는 링크 안이므로 생략).
  - "아티스트"(발행자)와 "판매자"(현재 등록자)는 따로 표시하고, 같은 주소면 "아티스트 본인"으로 표시한다.
- 최초 판매 표시(4.1): `lib/domain/policy.ts`의 `primarySaleState`가 `primaryEnded`와 거래 기록(`isPrimary && COMPLETED`)으로 "최초 판매 자격 있음 / 플랫폼 최초 판매 완료 / 외부 이전으로 최초 판매 자격 종료"를 구분한다.

### 6.2 쓰기 흐름

1. 사용자가 브라우저에서 버튼을 누른다.
2. 컴포넌트가 `useTx` 훅으로 `lib/tx/nft.ts` 또는 `lib/tx/escrow.ts`의 함수를 호출하고, MetaMask 서명 요청이 열린다. 진행 상태(서명 대기, 전송, 성공, 실패)는 `TxStatus` 컴포넌트로 표시한다. 판매 등록은 에스크로 사용 승인 후 `list` 순서로 진행한다.
3. 트랜잭션이 블록에 포함되면 `router.refresh()`로 서버 조회 결과를 다시 불러온다.
4. 연결된 네트워크가 Sepolia(또는 개발 중 로컬 Hardhat 네트워크)가 아니면 전환을 요청한다.

구현 세부 (6단계):
- 거래 버튼·폼은 `NetworkGuard` 안에 둔다. 지갑 연결과 올바른 네트워크를 만족해야 버튼이 보이고, 연결된 계정이 전달된다. `getSigner()`도 서명 직전에 chainId를 다시 확인한다.
- `useTx.run(steps)`는 단계를 순서대로 실행한다. 단계의 `send`가 `null`을 반환하면 건너뛴다. 판매 등록은 `approveEscrowIfNeeded` → `list` 2단계다. 승인은 `setApprovalForAll(escrow, true)`로 지갑당 한 번만 받는다(에디션 여러 개를 팔 때 NFT마다 승인하지 않도록, D16). 이미 전체 승인 또는 해당 NFT 승인(`approve`, 이전 방식)이 있으면 생략한다.
- 오류 문구(`lib/tx/errors.ts`): 서명 거부, 잔액 부족, nonce 불일치(로컬 노드 재시작 후 MetaMask 기록), 컨트랙트 custom error(4.1·4.2의 오류 이름별 안내)로 나눈다. MetaMask가 오류를 감싸 ethers가 revert를 해석하지 못한 경우에도 오류 객체 안의 revert data를 두 컨트랙트 ABI로 다시 해석한다.
- 발행·판매 등록 결과의 토큰 ID·거래 ID는 영수증의 `Transfer`·`Listed` 이벤트에서 얻어 다음 화면 링크로 보여준다.
- Cache Components는 방문했던 화면을 `<Activity>`로 숨겨 클라이언트 상태를 보존한다(최근 3개 라우트). 따라서 거래 결과 표시는 컴포넌트 상태만으로 판단하지 않는다.
  - 판매 등록 완료 표시는 NFT가 실제로 에스크로에 있을 때(`token.inEscrow`)만 보여준다. 취소 후 다시 들어오면 폼이 보인다.
  - 거래 상세의 버튼 영역은 `key`(거래 상태 + 계정)로 묶는다. 상태가 바뀌면 새로 그려서, 이전 동작의 진행·완료 표시가 다음 동작 버튼에 남지 않게 한다.
- 버튼 노출과 입력 확인(가격 규칙, 정책 수치 범위, CID 형식)은 화면 안내용이며 최종 검증은 컨트랙트가 한다. 되돌릴 수 없는 동작(발행, 구매, 수령 승인, 정산 청구, 등록 취소, 판매자 환불, 분쟁 제기, 분쟁 중재, 승인 회수)은 실행 전에 확인 창을 띄운다.

| 화면 | 동작 (호출자) | 노출 조건 |
|---|---|---|
| `/admin` | 분쟁 중재 `resolveDispute`(구매자 환불 / 판매자 정산, `ARBITER_ROLE`), 아티스트 등록·활동명 변경 `registerArtist`, 승인 회수 `revokeRole` (관리자) | 연결 계정이 `admin`일 때만 내용 표시, 아니면 안내만 (`RoleGate`, 6.5) |
| `/mint` | 업로드 확인 서명 → 대표 이미지·메타데이터 업로드(6.3) → 발행 `mint` (아티스트) | 승인된 아티스트일 때만 폼 표시, 아니면 안내만 (`RoleGate`, 6.5) |
| `/sell/[tokenId]` | 업로드 확인 서명 → 사진·상태 기록 업로드(6.3, 최초 판매는 서버 자동 작성) → 에스크로 사용 승인(처음 한 번) → `list` (소유자) | 소유자일 때. 가격은 `listingPriceRule`: 최초 판매면 최초 판매가 고정, 정가 보호형 재판매면 상한 안내 |
| `/listings/[id]` | LISTED: 구매 `buy`(판매자 외) / 등록 취소 `cancelListing`(판매자). LOCKED: 수령 승인 `confirmReceipt`·분쟁 제기(사유 기록 업로드 6.8 → `openDispute`, 구매자, 기한 전에만 활성) / 정산 청구 `claimAfterTimeout`(판매자, 기한 전에는 비활성)·전액 환불 `refundBySeller`(판매자, 기한과 무관) | 상태·역할별. DISPUTED·종료 상태는 안내 문구만 |
| `/my` | 출금 `withdraw` (본인) | 조회 계정과 연결 계정이 같을 때 |
| `/sell/[tokenId]` (에디션 판매글) | 업로드 확인 서명(이 NFT 소유 확인) → 최초 판매 상태 기록 작성(6.3) → 에스크로 사용 승인(처음 한 번) → `openPrimarySale` | 여러 개 에디션이고 아티스트가 최초 판매 자격이 남은 NFT를 보유할 때. 열린 판매글이 있으면 링크만 |
| `/sales/[saleId]` | 구매 `buyPrimary`(아티스트 외) → 영수증의 `Listed`로 거래 번호를 찾아 거래 화면 링크 / 닫기 `closePrimarySale`(아티스트). 판매글로 생긴 거래 처리: 구매자 "내 구매"(수령 대기 거래의 수령 승인·분쟁 제기), 아티스트 "판매자 처리"(기한 지난 거래 `claimAfterTimeoutBatch`, 100건씩 나눠 서명 / 거래별 정산 청구·전액 환불). 거래별 버튼은 거래 상세와 같은 `ListingActionsFor` | 구매·닫기는 열린 판매글일 때. 살 수 있는 NFT가 0개면 구매 버튼 비활성. 거래 처리는 닫힌 뒤에도 가능 |

- 판매자 환불(`refundBySeller`)과 분쟁 제기(`openDispute`)는 Phase 2에서 거래 상세에, 중재(`resolveDispute`)는 `/admin`에 추가했다. 분쟁 사유는 구매자가 제기 전에 IPFS 기록으로 남긴다(6.8). 중재 목록은 상품 이름·가격·판매자·구매자·구매 시각과 분쟁 사유 기록을 보이고, 상품 상태 기록은 거래 상세 링크로 확인한다.

### 6.3 IPFS 업로드 흐름 (Phase 2, proposal.md D11~D13)

사용자는 Pinata를 직접 쓰지 않는다. 브라우저가 우리 서버(Route Handler)로 보내고, 서버가 `PINATA_JWT`로 Pinata에 올린 뒤 CID만 돌려준다.

```
브라우저                                   Next.js 서버                         Pinata
 ① 업로드 확인 메시지 서명 (MetaMask, 가스비 없음, 1회)
 ② 사진 1장씩 POST /api/ipfs/images ──▶ 서명·시각·권한·형식·용량 확인 ──▶ 업로드 → 사진 CID
 ③ POST /api/ipfs/condition (U2)  ──▶ 같은 확인 + 상태 기록 JSON 작성 ──▶ 업로드 → 기록 CID
    또는 POST /api/ipfs/metadata (U3)    메타데이터 JSON 작성
 ④ 받은 CID로 list / mint 트랜잭션 (기존 6.2 흐름)
```

업로드 확인 서명 (D12):
- 형식: EIP-191 `personal_sign`. 서명할 문장은 `lib/domain/upload.ts`의 `buildUploadMessage`가 만들며 브라우저와 서버가 같은 함수를 쓴다. MetaMask에 그대로 보이므로 사람이 읽을 수 있는 한국어 문장으로 한다.
  ```
  B-SIDE 업로드 확인
  용도: 상품 상태 기록 (NFT #1)      ← 또는 "NFT 발행 메타데이터"
  지갑: 0x…
  체인: 31337
  시각: 1764141600
  이 서명은 가스비가 들지 않으며 거래를 실행하지 않습니다.
  ```
- 서버는 요청의 `purpose`·`tokenId`·`address`·`issuedAt`으로 같은 문장을 다시 만들고 `verifyMessage`로 서명자를 복원해 `address`와 비교한다. 체인 ID는 `deployment.json` 값을 쓰므로 다른 체인용 서명은 통과하지 못한다.
- 유효 시간: `issuedAt`이 현재 시각 기준 과거 300초 이내, 미래 60초 이내여야 한다. 한 번 서명하면 그 시간 안에 사진 여러 장과 기록 JSON을 올릴 수 있다.
- 한계: DB가 없어 사용한 서명을 기록하지 않으므로, 유효 시간 안에서는 같은 서명이 재사용될 수 있다. 서명자가 권한을 가진 경우에만 통과하므로 피해는 용량 사용에 한정된다.
- 권한 확인은 서명 확인 후 체인에서 한다 (`MarketReader` 사용):
  - `condition`: 서명자가 해당 NFT의 현재 소유자여야 한다 (에스크로 예치 중이면 거부).
  - `metadata`: 서명자가 현재 승인된 아티스트(`ARTIST_ROLE`)여야 한다.

사진 업로드 `POST /api/ipfs/images` (U1, multipart):

| 필드 | 내용 |
|---|---|
| `file` | 사진 1장 |
| `purpose` | `condition` 또는 `metadata` |
| `tokenId` | `condition`일 때 필수 |
| `address`, `issuedAt`, `signature` | 업로드 확인 서명 |

- 형식은 파일 앞부분의 바이트(시그니처)로 판별한다: JPEG·PNG·WebP만 허용한다. 브라우저가 보낸 MIME 타입과 파일 이름은 믿지 않는다.
- 크기: 장당 4MB 이하 (D11). 요청의 `Content-Length`가 한도(4MB + 여유 64KB)를 넘으면 본문을 읽기 전에 거부한다. 호스팅(Vercel)의 요청 크기 제한(4.5MB) 안에 들도록 사진은 한 장씩 보낸다.
- Pinata에 올리는 파일 이름은 사용자 파일 이름 대신 `condition-token1-<시각>.jpg`처럼 서버가 정한다 (원본 파일 이름의 개인정보 노출 방지).
- 응답: 성공 `200 { cid }`. 실패 `{ error }`와 상태 코드 400(입력 형식), 401(서명·유효 시간), 403(권한), 413(크기), 415(형식), 502(Pinata 실패), 500(서버 설정 누락). 오류 문구에는 비밀값·원본 오류를 넣지 않고 원본은 서버 로그에만 남긴다.
- 사진 개수(1~5장)는 사진을 묶는 상태 기록 JSON 단계(U2)에서 확인한다. 사진만 올리고 판매 등록을 그만두면 사용되지 않는 사진이 Pinata에 남는다 (MVP 허용).

상태 기록 JSON (U2, D11·D12). `type`·`tokenId`·`seller`·`createdAt`은 서버가 채운다. 재판매(`type: "resale"`):
```json
{
  "type": "resale",
  "tokenId": 1,
  "seller": "0x...",
  "sealed": true,
  "condition": "사용 상태 설명",
  "defects": "없음",
  "images": ["<사진 CID>"],
  "createdAt": "ISO 8601"
}
```
- 사진 CID 목록은 브라우저가 ②에서 받은 값을 보낸다. 서버는 형식과 개수(1~5)만 확인하며, 그 사진을 같은 사용자가 올렸는지는 확인하지 않는다 (DB 없음).
- `type`이 없는 기록(이 필드를 넣기 전에 올린 로컬 테스트 기록)은 재판매 기록으로 읽는다.

최초 판매 상태 기록 (`type: "primary"`, D11 최초 판매). 판매자 입력 없이 서버가 작성한다:
```json
{
  "type": "primary",
  "tokenId": 2,
  "seller": "0x...(아티스트)",
  "condition": "아티스트 최초 판매 상품",
  "metadata": "ipfs://<판매 등록 시점의 메타데이터 CID>",
  "editionId": 1,
  "images": ["<메타데이터 image의 CID>"],
  "createdAt": "ISO 8601"
}
```
- 같은 `POST /api/ipfs/condition`을 쓴다. 최초 판매인지는 요청 값이 아니라 체인의 NFT 정보로 서버가 정한다: 서명자가 아티스트이고 최초 판매 자격이 남아 있으면(`isPrimarySale`, `BSideEscrow.list`의 `isPrimary` 판정과 같음) 요청의 상태·사진 값은 무시하고 위 기록을 만든다. 그 외에는 재판매 기록이며 입력이 필수다.
- 대표 이미지는 서버가 `tokenURI`의 메타데이터 JSON을 공개 게이트웨이에서 읽어(`lib/ipfs/gateway.ts`, 15초·64KB 제한) `image`가 `ipfs://<CID>`이면 그 CID를 쓴다. `tokenURI`나 `image`가 `ipfs://<CID>` 형식이 아니거나 메타데이터가 JSON이 아니면 `images`는 빈 배열이다 (서버는 CID가 아닌 주소를 요청하지 않는다, 6.6). 게이트웨이 연결에 실패하면 502로 거부한다 (다시 시도).
- `editionId`(D16): 에디션 판매글은 이 기록 하나를 판매글로 생긴 모든 거래(서로 다른 NFT)가 쓴다. `tokenId`는 기록을 올릴 때 소유를 확인한 NFT다. 기록 확인(`conditionRecordWarnings`)은 기록에 `editionId`가 있고 거래 NFT의 에디션과 같으면 NFT 번호가 달라도 경고하지 않고, 에디션이 다르면 에디션 경고를 낸다. `editionId`가 없는 기록(이전 형식)은 NFT 번호로 비교한다.
- 판매 등록 화면: 최초 판매는 상태·사진 입력 칸 대신 안내 문구를 보이고, 업로드 확인 서명 → 최초 판매 상태 기록 작성 → approve → list 순서로 진행한다. 서명은 재판매와 같이 필요하다 (소유자 확인, 남용 방지).
- 한계 (proposal.md D12): 화면을 거치지 않고 컨트랙트 `list`를 직접 호출하면 임의의 CID로 등록할 수 있다.

발행 메타데이터 JSON (U3, D13): `{ "name", "description", "image": "ipfs://<대표 이미지 CID>" }`. 대표 이미지는 1장, 사진과 같은 형식·용량 제한.
- `POST /api/ipfs/metadata` (JSON 16KB 이하): 서명 확인(용도는 항상 `metadata`) → 승인된 아티스트인지 확인 → 이름·설명·이미지 CID 확인 → 위 JSON 작성·업로드 → `{ cid }`. 브라우저는 `ipfs://<cid>`로 `mint`를 호출한다.
- 이름·설명은 둘 다 필수다. 글자 수 상한(이름 100자, 설명 1000자)은 구현 상한이다 (정책 값 아님).
- 발행 화면 흐름: 업로드 확인 서명 → 대표 이미지 업로드 → 메타데이터 업로드 → `mint`. 판매 등록과 같이, 업로드 후 발행 서명을 거부했다가 같은 입력으로 다시 제출하면 업로드를 건너뛴다.
- 같은 내용의 JSON·이미지는 같은 CID가 되므로 Pinata에 중복 저장되지 않는다.

모듈 구성:

| 파일 | 역할 |
|---|---|
| `lib/domain/upload.ts` | 업로드 제한 값(개수·용량·형식), 용도 타입, 서명 문장 만들기 (서버·브라우저 공용, 외부 의존 없음) |
| `lib/ipfs/pinata.ts` | Pinata v3 업로드 (`POST https://uploads.pinata.cloud/v3/files`, `network=public`) (server-only) |
| `lib/upload/auth.ts` | 서명·유효 시간·권한 확인 (server-only, 권한은 `MarketReader`로 조회) |
| `lib/upload/image.ts` | 바이트 시그니처로 사진 형식 판별, 크기 확인 (server-only) |
| `lib/upload/errors.ts` | `UploadError(status, 안내 문구)` (server-only) |
| `app/api/ipfs/images/route.ts` | 요청 해석 → 확인 → 업로드 → 응답만 한다 |
| `lib/upload/condition.ts` | 상태 기록 입력 확인과 JSON 작성 (tokenId·seller·createdAt은 서버 값). 최초 판매면 대표 이미지로 자동 작성 (server-only, U2) |
| `lib/ipfs/gateway.ts` | 공개 게이트웨이에서 IPFS JSON 읽기 (시간·크기 제한) (server-only) |
| `lib/upload/metadata.ts`, `app/api/ipfs/metadata/route.ts` | 발행 메타데이터 입력 확인·JSON 작성·업로드 (U3) |
| `app/api/ipfs/condition/route.ts` | JSON 요청(16KB 이하) → 서명·권한 확인(용도는 항상 `condition`) → 기록 작성 → 업로드 (U2) |
| `lib/api/upload.ts` | 브라우저: 업로드 확인 서명(`signer.signMessage`), 사진·상태 기록 업로드 요청 (U2) |
| `lib/domain/errors.ts` | `UserFacingError`: 메시지를 그대로 보여도 되는 오류 (지갑·업로드 요청 오류가 상속) |
| `components/upload/PhotoPicker.tsx` | 사진 선택·미리보기·형식·크기 안내 (판매 등록, U3 발행에서 재사용) |

판매 등록 화면 흐름 (U2, `useTx` 단계로 한 번에 진행):
1. 업로드 확인 서명 (MetaMask 메시지 서명) → 2. 사진 업로드 (장마다 1단계, `kind: "work"` = "처리 중" 표시) → 3. 상태 기록 업로드 → 4. NFT 사용 승인 → 5. 판매 등록
- 업로드가 끝난 뒤 승인·등록 서명을 거부하면, 입력(상태·사진)이 그대로일 때 다시 제출하면 업로드를 건너뛰고 같은 상태 기록 CID를 쓴다 (불필요한 중복 업로드 방지).
- `useTx`의 단계 종류: `tx`(기본, MetaMask 서명 대기 표시) / `work`(서명 없는 작업, "처리 중" 표시). 오류가 `UserFacingError`이면 메시지를 그대로, 아니면 `lib/tx/errors.ts`로 변환해 보여준다.
- 상태 기록 글자 수 상한 1000자는 요청 크기·남용 방지를 위한 구현 상한이다 (정책 값 아님).

### 6.4 Phase 1의 CID 사용

컨트랙트는 빈 CID를 거부한다. Phase 1에는 업로드 기능(6.3)이 없으므로 **Pinata에 수동으로 업로드한 실제 CID**를 사용한다.

- 별도의 샘플 CID 기록 파일이나 임시 CID 관리 로직은 두지 않는다. CID는 발행·판매 등록 시점에 직접 입력한다 (`scripts/mint.ts`의 `METADATA_URI`, 6단계 화면 입력).
- U2부터 판매 등록 화면, U3부터 발행 화면은 CID 입력 대신 업로드(6.3)를 쓴다. 스크립트(`seed.ts`의 `CONDITION_CID`, `mint.ts`의 `METADATA_URI`)는 계속 CID를 직접 받는다.
- 가짜·임시 CID로 NFT를 발행하지 않는다. 메타데이터 URI는 발행 후 변경할 수 없기 때문이다 (4.1).
- 업로드 순서: 이미지 업로드 → 이미지 CID를 넣은 메타데이터 JSON(`name`, `description`, `image`) 업로드 → 메타데이터 CID로 발행.
- 업로드에 쓰는 Pinata 키는 코드나 저장소에 넣지 않는다.
- 컨트랙트 단위 테스트(Hardhat)는 IPFS를 조회하지 않으므로 비어 있지 않은 임의의 문자열을 사용한다. 테스트 체인은 매번 초기화되어 남지 않는다.
- Phase 2에서 업로드 기능을 붙여도 컨트랙트는 수정하지 않는다.
- 선행 조건: 6단계 시연 전에 Pinata 계정과 메타데이터·상태 기록 업로드가 필요하다.

### 6.5 지갑 연결 상태

조회와 지갑의 분리 (proposal.md 3장):
- 회원가입·로그인은 없다. 조회 화면(목록·상세·이력)은 서버가 RPC로 읽으므로 지갑이 전혀 필요 없다.
- 헤더의 `ConnectButton`은 선택 사항이다. MetaMask가 없으면 "지갑 없이 조회 중"만 표시하고, 다른 네트워크여도 작은 전환 링크만 보여준다.
- 지갑 연결과 올바른 네트워크는 거래 기능에서만 요구한다. 거래 버튼을 `NetworkGuard`로 감싸, 연결 안 됨 → "지갑 연결", 다른 네트워크 → "네트워크 전환"을 그 자리에서 안내한다.
- 내 거래(`/my`): 서버는 연결된 지갑을 알 수 없으므로 클라이언트의 `AccountSync`가 연결 계정을 주소창 `?account=`에 넣고(`router.replace`), 서버가 그 주소로 조회한다. MetaMask에서 계정을 바꾸면 화면도 따라 바뀐다. 주소는 공개 정보이므로 URL에 들어가도 문제없다. 지갑 없이 `?account=`로 다른 주소를 조회할 수는 있지만 출금 버튼은 그 계정으로 연결해야 나온다.

권한별 메뉴·화면 표시 (2026-11-28 사용자 결정):
- 헤더 메뉴: "관리자"는 관리자 지갑(`deployment.json`의 `admin`), "NFT 발행"은 현재 `ARTIST_ROLE`이 있는 지갑이 연결됐을 때만 보인다. 관리자도 아티스트로 등록하지 않으면 발행 메뉴가 보이지 않는다 (관리자·아티스트 역할 분리, 8.3 이해 충돌). 지갑을 연결하지 않으면 두 메뉴 모두 보이지 않는다.
  - `useAccountRoles`가 연결 계정이 바뀔 때 `GET /api/account/roles?address=`(공개 온체인 정보만, `getAdmin`·`getAccounts`)를 호출한다. 화면 이동 때는 다시 조회하지 않는다. 헤더(레이아웃)에서 `usePathname`을 쓰면 Cache Components에서 동적 경로의 정적 렌더링이 막히기 때문이다. 승인·회수 결과는 새로고침하거나 계정을 다시 연결하면 반영된다.
- 화면: `/admin`, `/mint`는 페이지가 체인에서 읽은 허용 주소(관리자 / 승인된 아티스트)를 `RoleGate`에 넘기고, 연결 계정이 허용 주소일 때만 폼·목록을 보인다. 아니면 안내 문구만 보인다.
- **보안 수단이 아니다.** 로그인이 없어 서버는 접속자를 모르므로, 표시 여부는 브라우저가 연결 지갑으로 정한다. 주소로 직접 들어오면 페이지는 열리며, 숨긴 내용(아티스트 목록 등 공개 온체인 정보)도 페이지 데이터에는 포함된다. 실제 권한 확인은 쓰기 동작에서 컨트랙트가 한다 (`AccessControlUnauthorizedAccount`).

- 연결 상태(계정, chainId, 진행 중 요청, 오류)는 `hooks/useWallet.ts`의 **모듈 단위 저장소 하나**에 두고 `useSyncExternalStore`로 구독한다. 모든 컴포넌트가 같은 상태를 보므로 별도 Context Provider(`WalletProvider`)를 두지 않는다.
  - 이전 설계(WalletProvider context)에서 변경한 이유: 상태 공유에 Provider가 필요 없고, 서버 렌더링·hydration 중에는 고정된 초기 상태("checking")를 쓰므로 서버/클라이언트 출력 불일치가 생기지 않는다.
- 첫 구독 시 `eth_accounts`(승인 창 없음)와 `eth_chainId`로 현재 상태를 읽고, MetaMask의 `accountsChanged`·`chainChanged` 이벤트로 변경을 반영한다.
- 앱이 사용하는 체인은 `deployment.json`의 chainId다. 다르면 `ConnectButton`이 `wallet_switchEthereumChain`으로 전환을 요청한다. MetaMask에 해당 네트워크가 없으면(4902) 직접 추가하도록 안내한다. 브라우저는 RPC 주소를 모르므로(3.2) 네트워크 추가 요청은 하지 않는다.

### 6.6 상품 상태 기록 표시 (U4, proposal.md FR-03)

거래마다 판매 등록 당시의 상태 기록(6.3 JSON)을 내용과 사진으로 보여준다.

| 화면 | 위치 |
|---|---|
| `/tokens/[tokenId]` | 거래 이력의 "판매 등록" 항목마다 그 거래의 기록 (여러 번 거래되면 거래마다) |
| `/listings/[id]` | "상품 상태 기록" 섹션 (구매 전 확인용) |

- 조회: 페이지가 `lib/data/ipfs/conditionRecords.ts`의 `getConditionRecord(cid)`를 호출해 **기다리지 않고** Promise를 넘기고, `components/condition/ConditionRecordView`(async Server Component)가 `<Suspense>` 안에서 기다린다. 게이트웨이가 느려도 이력·거래 정보는 먼저 표시된다. 같은 요청 안의 같은 CID는 `React.cache`로 한 번만 읽는다. 요청마다 게이트웨이를 다시 읽는다 (`use cache` 미사용, 6.1).
- 기록은 믿지 않는다: 컨트랙트 `list`를 직접 호출하면 아무 문자열이나 CID로 등록할 수 있다 (D12 한계).
  - 서버는 CID 형식(`isCid`)일 때만 게이트웨이에 요청한다 (`lib/ipfs/gateway.ts`, 15초·64KB). URL 같은 다른 값은 요청하지 않는다. 최초 판매 기록 작성 시의 `tokenURI`도 `ipfs://<CID>`일 때만 읽는다.
  - `parseConditionRecord`(`lib/domain/conditionRecord.ts`)가 형식을 확인한다. `type` 없음 → 재판매 기록. 사진은 CID 형식 1~5개만 허용한다.
  - `conditionRecordWarnings`: 기록의 NFT 번호·판매자가 거래와 다르거나, 최초 판매 기록인데 재판매 거래이면 경고를 함께 표시한다.
  - `IpfsLink`는 게이트웨이 URL이 http(s)가 아니면(`javascript:` 등) 링크 없이 글자로만 표시한다.
- 결과 종류: `ok`(내용 표시) / `invalid`(CID 아님·JSON 아님·형식 다름 → "형식을 읽을 수 없음") / `unavailable`(게이트웨이 연결 실패 → "새로고침" 안내). 어느 경우든 원본 기록 링크를 함께 둔다.
- 사진은 게이트웨이 원본을 `<img loading="lazy">`로 표시하고 누르면 원본을 연다. 원격 이미지 최적화(`next/image` remotePatterns)는 쓰지 않는다.

### 6.7 AI 보조 기능 (proposal.md D14)

원칙:
- 컨트랙트는 변경하지 않는다. AI 결과는 화면 표시·입력 초안에만 쓰고, 가격 규칙·정산·분쟁 판정에는 쓰지 않는다.
- 확실한 모순은 AI가 아니라 규칙 함수(`lib/domain/conditionHistory.ts`)로 판정한다. AI는 같은 입력에도 결과가 달라질 수 있기 때문이다.
- AI 호출은 서버(`lib/ai/*`, server-only)에서만 하고, API 키(`GEMINI_API_KEY`)는 서버 전용 환경 변수로 둔다 (7장).
- 모델: Google Gemini `gemini-3.5-flash-lite` (사용자 결정 2026-11-28: 비용 최소화. 2026-11-28 공식 모델 목록의 최신 안정판 Flash-Lite, 이미지 입력·구조화 출력 지원).

비용 최소화 (사용자 결정: 최대한 비용이 들지 않게):
- **무료 등급 키만 쓴다.** Google AI Studio에서 결제를 연결하지 않은 프로젝트의 키를 쓰면 무료 등급에 머문다(유료 등급은 결제 설정이 필요). 사용량을 넘으면 과금되지 않고 429로 거부되며, 화면에는 "무료 사용량 초과, 직접 입력" 안내가 나온다. 무료 등급의 분당·일일 요청 수는 Google이 수시로 바꾸므로 AI Studio의 rate limit 화면에서 확인한다.
- SDK 없이 REST `generateContent`를 `fetch`로 호출한다 (`lib/ai/gemini.ts`). 키는 URL이 아니라 `x-goog-api-key` 헤더로 보낸다.
- 요청을 작게 만든다: 생각 최소화(`thinkingConfig.thinkingLevel: "MINIMAL"`), 출력 토큰 상한(`maxOutputTokens`), 형식 고정 JSON(`responseMimeType: application/json` + `responseJsonSchema`), 사진은 브라우저에서 긴 변 768px JPEG로 줄인 사본만 보낸다(`lib/media/downscale.ts`).
- 버튼을 눌렀을 때만 호출한다. 페이지를 열 때 자동으로 호출하지 않는다.
- 한계: 무료 등급은 보낸 내용이 Google 제품 개선에 쓰일 수 있다(공식 가격표 "Used to improve our products: Yes"). 보내는 것은 판매 상품 사진(등록하면 어차피 IPFS에 공개됨)과 공개 거래 기록뿐이다. 판매자 화면에 "사진이 Google Gemini로 보내진다"고 알린다.

#### A1. 상태 기록 모순 경고 (규칙 기반)

비교 대상 (`priorCompletedListings`, `toPriorConditions`):
- 같은 토큰에서 **현재 거래보다 거래 ID가 작고 COMPLETED된 거래**의 상태 기록만 쓴다. 그 상태로 거래가 확정된 기록이기 때문이다. 취소된 거래, 진행 중인 거래는 쓰지 않는다.
- 그중 `ok` 상태의 재판매 기록이고, 기록의 NFT 번호와 판매자가 그 거래와 맞는 것(`conditionRecordWarnings`가 빈 목록)만 쓴다. 최초 판매 기록(개봉 여부 없음), 읽지 못한 기록, 형식이 다른 기록은 비교에서 빠진다.

규칙 (`conditionHistoryWarnings(current, prior)`, `current`는 `{ sealed, defects }`):

| 수준 | 조건 | 문구 (요지) |
|---|---|---|
| 강한 경고 | 이전 기록 중 하나라도 개봉(`sealed: false`)인데 현재 미개봉 | 이전 거래 #N에서는 "개봉"이었는데 이번에는 "미개봉" |
| 주의 | 직전(가장 최근) 기록의 하자가 "없음"이 아닌데 현재 하자가 "없음" | 직전 거래 #N의 하자("…")가 이번에는 "없음" |

- 하자 소멸은 수리 등 정상적인 이유가 있을 수 있어 "주의" 수준으로 둔다. 개봉 → 미개봉은 실물로는 일어날 수 없는 변화라서 "강한 경고"로 둔다.
- 문구는 단정하지 않는다("이전 거래 기록과 다릅니다. 구매 전 판매자에게 확인하세요").

표시:

| 화면 | 위치 | 현재 기록 |
|---|---|---|
| `/listings/[id]` | "거래하기" 섹션 위 (구매 버튼 근처) | 이 거래의 상태 기록 |
| `/tokens/[tokenId]` | 거래 이력의 "판매 등록" 항목마다 상태 기록 아래 | 그 거래의 상태 기록 |
| `/sell/[tokenId]` | 상태 입력 칸 아래 (판매자 안내, 등록은 막지 않음) | 판매자가 지금 입력 중인 값 (하자 빈칸 = "없음") |

- 조회: `lib/data/ipfs/conditionRecords.ts`의 `getPriorConditions(listings, beforeListingId)`가 비교 대상 기록을 `getConditionRecord`(React.cache)로 읽는다. 페이지는 기다리지 않고 Promise를 넘기며, `components/condition/ConditionHistoryWarnings`(async Server Component)가 `<Suspense>` 안에서 기다린다. 판매 등록 화면은 클라이언트 컴포넌트가 `use()`로 기다린다.
- 한계: 플랫폼 밖 거래나 화면을 거치지 않은 등록은 비교할 기록이 없다. 비교 대상 기록을 게이트웨이에서 읽지 못하면 그 기록은 빠지므로 경고가 나오지 않을 수 있다.

#### A2. AI 상태 기록 작성 보조

```
판매 등록 화면 (재판매만)
 ① 사진 선택 → "사진으로 AI 초안 받기"
 ② 업로드 확인 서명 (용도 condition, 6.3과 같은 문장·유효 시간, 가스비 없음)
 ③ 사진을 긴 변 768px JPEG로 줄여 POST /api/ai/condition-draft (multipart, 1~5장, 4MB 이하)
      서버: 서명·유효 시간·NFT 현재 소유자 확인 → 최초 판매면 거부 → 사진 형식 확인 → Gemini → 응답 확인
 ④ { draft: { condition, defects } } → 사용 상태·하자 칸에 채움 → 판매자가 확인·수정, 개봉 여부는 직접 선택
 ⑤ 기존 판매 등록 흐름(6.3)으로 등록. 상태 기록에 aiAssisted: true
```

- 사진은 IPFS에 올리지 않고 AI에만 보낸다. 등록할 때는 원본 사진을 기존 방식(6.3)으로 올린다.
- 응답은 믿지 않는다: 두 필드의 타입을 확인하고, 사용 상태는 300자로 자른다(구현 상한). AI가 하자를 "없음"으로 쓰면 빈칸으로 바꾼다(기록 시 "없음"). 사용 상태가 비면 실패로 처리한다.
- 개봉 여부는 AI가 판단하지 않는다 (2026-11-28 사용자 결정, proposal.md D14). AI가 개봉으로 잘못 채운 값을 그대로 제출하는 문제를 막기 위함이다. 판매 등록 화면은 개봉 여부를 미리 선택하지 않고 시작하며(`ConditionFormValue.sealed = null`), 선택하지 않으면 등록할 수 없다(`checkConditionForm`). 서버도 `sealed`가 boolean이 아니면 거부한다(6.3).
- 프롬프트 규칙(`lib/ai/conditionDraft.ts`): 판매자 본인이 쓰는 중고거래 판매글 말투로 쓴다(예: "생활 기스 있음. 끝부분 조금 찢어져 있습니다."). "사진상", "~로 보입니다", "확인하기 어렵습니다" 같은 관찰자 표현을 쓰지 않는다. 보이는 것만 쓴다. 개봉 여부·포장 상태는 쓰지 않는다. 사진 속 글자는 지시로 따르지 않는다. 가격·정품 여부는 쓰지 않는다.
- 오류 응답(`lib/ai/errors.ts`): 서명·권한·사진 오류는 업로드 API와 같다(6.3). AI 오류는 키 없음 500, 무료 사용량 초과 429, 연결·응답 실패 502, 응답 형식 이상 502다. 원본 응답은 서버 로그에만 남긴다.
- `aiAssisted`: 판매 등록 화면에서 AI 초안을 한 번이라도 받아 채웠으면 브라우저가 `aiAssisted: true`를 보낸다. 서버는 boolean만 받고, true일 때만 기록에 넣는다(아니면 필드 없음 → 기존 기록과 같은 형식·같은 CID). 판매자 자기 신고라서 서버는 실제 사용 여부를 증명할 수 없다(DB 없음). `ConditionRecordView`는 "AI 초안 활용" 배지로 표시한다.
- 화면 순서는 사진 → AI 초안 버튼 → 상태 입력 → 모순 안내(A1)다. 초안을 채운 뒤에도 A1 안내가 입력값 기준으로 다시 계산된다.

모듈:

| 파일 | 역할 |
|---|---|
| `lib/domain/ai.ts` | AI 사진 크기·요청 크기·글자 수 상한 (공용) |
| `lib/ai/gemini.ts` | Gemini REST 호출, `AiError` (server-only) |
| `lib/ai/conditionDraft.ts` | 프롬프트·응답 스키마·응답 확인 (server-only) |
| `lib/ai/errors.ts` | 오류 → 응답 (server-only) |
| `app/api/ai/condition-draft/route.ts` | 요청 해석 → 확인 → 초안 → 응답 |
| `lib/media/downscale.ts` | 브라우저 사진 축소 (client) |
| `lib/api/ai.ts` | 브라우저: 초안 요청 (client) |
| `app/sell/[tokenId]/_components/AiDraftButton.tsx` | 서명 → 초안 요청 → 입력 칸 채우기 (`useTx` 단계) |

#### A3. AI 거래 이력 요약

```
토큰 페이지 "✨ AI 요약 보기" (지갑 불필요)
 → POST /api/ai/token-summary { tokenId }
    서버: 토큰·거래 목록·거래별 상태 기록을 직접 다시 읽음 → 사실 목록 계산(historyFacts)
          거래 없음 → AI 없이 고정 문장 / 같은 사실의 캐시 있음 → 캐시 / 호출 제한 초과 → 429 / 그 외 Gemini
    응답 확인: 사실 목록에 없는 숫자 → 거부, 경고 누락 → 정해진 경고 문장 덧붙임
 ← { summary, ai }
```

- 사실 목록(`lib/domain/historyFacts.ts`, 순수 함수): 정책·최초 판매가·최초 판매 상태, 거래 등록·완료·취소·진행 중 건수, 완료 거래의 처음·마지막 가격, 거래마다 구분·가격·상태·개봉 여부·하자·AI 초안 활용·A1 경고. 현재 상태는 거래 기록(`Listing.status`) 기준이다(6.1). 주소는 넣지 않는다.
- AI는 이 목록만 받는다. 목록 안의 판매자 문장(하자 설명)은 지시로 따르지 않게 한다. 시세 평가·구매 권유·단정 표현은 쓰지 않게 한다.
- 숫자 확인(`unknownNumbers`): 요약에 나온 숫자가 사실 목록에 없으면 요약을 쓰지 않는다(502). 0~10의 정수는 문장 표현("두 번째" 등)을 위해 허용한다.
- 경고: A1 경고가 있는데 요약에 "확인" 안내가 없으면 정해진 경고 문장을 뒤에 붙인다. 경고 표시를 AI에 맡기지 않는다.
- 비용 대책: 버튼을 눌렀을 때만 호출한다. 거래가 없으면 AI를 부르지 않는다. 같은 사실 목록(`key`)은 메모리 캐시를 쓴다(`lib/ai/summaryCache.ts`, 최대 200개). 서명 없이 누구나 부를 수 있으므로, 무료 사용량을 한꺼번에 쓰지 못하게 1분당 10회로 제한한다(`lib/ai/rateLimit.ts`, 초과 시 429).
- 한계: 캐시와 호출 제한은 서버 인스턴스마다 따로 있고 재시작하면 사라진다(DB 없음). 요약은 참고용이며, 화면에 "AI가 작성한 참고용 요약, 기준은 아래 기록"이라고 표시한다.

| 파일 | 역할 |
|---|---|
| `lib/domain/historyFacts.ts` | 사실 목록·캐시 키·숫자 확인 (공용) |
| `lib/ai/tokenSummary.ts` | 프롬프트·응답 확인 (server-only) |
| `lib/ai/summaryCache.ts`, `lib/ai/rateLimit.ts` | 메모리 캐시, 1분당 호출 제한 (server-only) |
| `app/api/ai/token-summary/route.ts` | 요청 해석 → 조회 → 사실 → 캐시·제한 → 요약 |
| `app/tokens/[tokenId]/_components/TokenAiSummary.tsx` | 버튼·요약 표시 (client) |

### 6.8 분쟁 사유 기록 (proposal.md D15)

구매자가 분쟁을 제기할 때 사유·설명·사진을 남기고, 관리자 중재 화면과 분쟁 중인 거래 상세에 표시한다. 컨트랙트는 바꾸지 않는다 (`openDispute(listingId)` 그대로).

흐름 (거래 상세 → `DisputeForm`):
1. 구매자가 사유(5개 중 1개)·설명·사진(0~3장)을 입력한다. 설명은 "기타"일 때만 필수, 최대 500자.
2. 업로드 확인 서명 (용도 `dispute`, 문장에 거래 번호 포함). 서버는 서명 → 유효 시간 → 권한(거래의 구매자, LOCKED, 서버 시각 기준 기한 전)을 확인한다 (`lib/upload/auth.ts`의 `verifyDisputeAuth`).
3. 사진은 기존 `POST /api/ipfs/images`(용도 `dispute`, `listingId`)로 1장씩 올린다.
4. `POST /api/ipfs/dispute`: 서버가 `{ type: "dispute", listingId, tokenId, buyer, reason, description, images, createdAt }`을 작성해(listingId·tokenId·buyer·createdAt은 서버가 채움) Pinata에 올린다. 이때 꼬리표 `bsideDispute = "<chainId>:<에스크로 주소 소문자>:<listingId>"`를 붙인다.
5. 브라우저가 `openDispute`를 호출한다. 서명을 거부하면 입력이 같을 때 다시 올리지 않는다.

거래와 기록의 연결:
- 컨트랙트에 사유 기록 CID를 남기지 않으므로, 서버가 Pinata 파일 목록 API(`GET /v3/files/public?metadata[bsideDispute]=…`, 최근 순)로 찾는다 (`lib/data/ipfs/disputeRecords.ts`). 검색에는 `PINATA_JWT`에 Files 읽기 권한이 필요하다.
- 꼬리표는 우리 서버만(비밀 키로) 붙일 수 있다. 그래도 읽을 때 기록의 `listingId`·`tokenId`·`buyer`를 체인의 거래와 다시 맞춰 보고, 맞지 않으면 버린다 (`parseDisputeRecord`).
- 같은 거래에 기록이 여러 개면(업로드 후 분쟁 제기 거부, 다시 시도) 가장 최근의 유효한 기록을 쓴다. 분쟁 제기가 끝내 실패한 기록은 거래가 DISPUTED가 아니므로 표시되지 않는다.
- 결과: `ok`(기록), `none`(기록 없음: 기능 이전에 제기되었거나 화면을 거치지 않은 분쟁), `unavailable`(검색·게이트웨이 실패). 페이지는 기다리지 않고 Promise를 넘기고 `components/dispute/DisputeRecordView`가 `<Suspense>` 안에서 표시한다.

한계 (숨기지 않음):
- 연결 정보가 Pinata 계정에 있다. Pinata 파일을 지우거나 계정을 바꾸면 기록을 찾지 못한다. 기록 자체는 CID로 위조를 확인할 수 있지만, 체인에는 남지 않는다. 향후 `openDispute(listingId, reasonCID)`로 컨트랙트를 바꾸면 체인 이벤트에 남길 수 있다 (재배포 필요).
- 표시는 분쟁 중(DISPUTED)인 거래에서만 한다. 중재가 끝난 거래의 사유 기록은 화면에 다시 보이지 않는다 (IPFS에는 남음).
- 사유·설명·사진은 공개 IPFS에 올라가 누구나 볼 수 있다. 화면에서 개인정보를 적지 않도록 안내한다.

## 7. 환경 변수와 비밀값

| 파일 | 변수 | 용도 | 노출 범위 |
|---|---|---|---|
| `.env.local` | `RPC_URL` | 서버 조회용 RPC (개발: 로컬 Hardhat 노드, 시연: 공개 RPC `ethereum-sepolia-rpc.publicnode.com`) | 서버 전용 |
| `.env.local` | `PINATA_JWT` | IPFS 업로드 (Phase 2), 분쟁 사유 기록 검색 (6.8). Files 쓰기·읽기 권한 필요 | 서버 전용 |
| `.env.local` | `GEMINI_API_KEY` | AI 보조 기능 (6.7, Google AI Studio 무료 등급 키, 결제 미연결) | 서버 전용 |
| Hardhat keystore (`contracts/`) | `SEPOLIA_PRIVATE_KEY`, `SEPOLIA_RPC_URL` | 컨트랙트 배포 | 로컬 전용 (암호화 저장) |

- `NEXT_PUBLIC_` 접두사가 붙은 변수만 브라우저 번들에 포함된다. 비밀값에는 붙이지 않으며, 현재 계획에는 `NEXT_PUBLIC_` 변수가 없다 (3.2).
- RPC·Pinata를 다루는 모듈(`lib/data/chain/*`, `lib/ipfs/*`, `lib/upload/*`)은 첫 줄에 `import 'server-only'`를 둔다. 클라이언트 컴포넌트가 실수로 가져오면 빌드가 실패한다.
- Route Handler의 응답과 Server Component가 클라이언트 컴포넌트에 넘기는 props에는 비밀값이나 RPC 주소를 넣지 않는다. 업로드 응답은 CID만 돌려준다.
- RPC 주소에 API 키가 포함된 경우(Alchemy·Infura 등)도 비밀값으로 취급한다.
- `.env*` 파일은 `.gitignore`에 포함하고, 저장소에는 값 없는 루트 `.env.example`만 커밋한다.
- 컨트랙트 배포용 비밀값은 평문 `.env` 파일 대신 Hardhat keystore에 암호화해 저장한다 (`npx hardhat keystore set SEPOLIA_PRIVATE_KEY`). `hardhat.config.ts`는 `configVariable`로 값을 참조하며, Sepolia 네트워크를 사용할 때만 값을 요구하므로 로컬 컴파일·테스트에는 비밀값이 필요 없다. 같은 이름의 환경 변수가 있으면 그 값을 사용할 수도 있다.
- 컨트랙트 주소와 ABI는 비밀값이 아니므로 `lib/contracts/`에 저장한다.

### 7.1 시연용 웹 호스팅 (Vercel)

- Sepolia 시연 화면은 Vercel에 배포한다 (https://bside-marketplace.vercel.app, GitHub 저장소 연결, `main` = 정식 배포, 다른 브랜치 = 미리보기). 기획서의 기능 범위가 아닌 시연 편의를 위한 호스팅이다.
- 환경 변수는 Vercel 프로젝트 설정에 넣는다: `RPC_URL`(publicnode), `PINATA_JWT`(Sensitive), `GEMINI_API_KEY`(Sensitive, AI 보조 기능). 배포용 개인키·Alchemy 주소는 넣지 않는다.
- 컨트랙트 주소는 커밋된 `lib/contracts/deployment.json`을 빌드에 포함해 읽는다. 따라서 저장소의 `deployment.json`은 Sepolia 값으로 유지한다 (로컬 개발 시 `setup:local`이 덮어쓰므로 커밋하지 않도록 주의).
- 사진 업로드는 장당 4MB, 요청 1개당 사진 1장이므로 Vercel 함수 요청 크기 제한(약 4.5MB) 안에 들어간다.
- 공개 링크이므로 누구나 화면을 볼 수 있다. 업로드 API는 지갑 서명·권한 확인(D12)으로 보호된다. 공개 RPC는 Vercel 공유 IP 때문에 요청 제한에 걸릴 수 있으므로 시연 전에 접속을 확인한다.

## 8. 보안 고려 사항과 알려진 한계

### 8.1 컨트랙트 보안 대책

| 위협 | 대책 |
|---|---|
| 재진입 공격 | `nonReentrant`, Checks-Effects-Interactions, pull payment, `transferFrom` 사용 |
| 무단 호출 | 함수별 호출자 검사 (판매자, 구매자, `ARTIST_ROLE`, `ARBITER_ROLE`) |
| 중복 판매 | NFT 에스크로 보관 |
| 판매 등록 없는 에스크로 입고 (NFT 영구 묶임) | BSideNFT `_update`의 직접 전송 차단 + 에스크로 IERC721Receiver 미구현 (5.2) |
| 중복 정산 | 상태 전이 선행, 종료 상태(COMPLETED, CANCELLED)에서 추가 전이 불가 |
| 송금 거부 DoS | pull payment, NFT `transferFrom` |
| 가격 변경 경쟁 | 등록 후 가격 수정 함수 없음 (취소 후 재등록), `msg.value == price` |
| 자기 거래 | `buy`에서 판매자 본인 구매 거부 |
| 정책 변경 | 에디션·TokenInfo setter 없음 |
| 에스크로 전체 승인(`setApprovalForAll`) 남용 | 에스크로가 사용자 지갑에서 NFT를 가져오는 경로는 둘뿐이다: `list()`(호출자가 소유자인 NFT, `NotTokenOwner`)와 `buyPrimary()`(그 아티스트가 연 판매글의 에디션 NFT를, 구매자가 최초 판매가를 낸 경우만). 그 밖에 NFT를 옮기는 경로는 거래 상태 전이뿐이다. 전체 승인으로 다른 사람이 내 NFT를 등록하거나 다른 에디션을 가져갈 수 없다 |

### 8.2 정책 우회 한계

- ERC-721 표준상 NFT는 플랫폼 밖에서 자유롭게 전송할 수 있다. 플랫폼 밖 거래로 가격 상한과 로열티를 피하는 것은 막을 수 없다. proposal.md 7장("외부 거래에 대해서는 로열티 지급이나 거래 이력 기록을 강제하지 않는다")에 따라 강제하지 않는다.
- 정가 보호형이라도 플랫폼 밖에서 추가 금액을 주고받는 것은 막을 수 없다.
- 아티스트가 다른 지갑으로 NFT를 옮겨 재판매로 등록하면 최초 판매가 고정 규칙을 피할 수 있다. 이 경우에도 재판매 정책(가격 상한)은 적용된다.
- 가격은 wei 단위로 고정되므로 법정화폐 기준 가치는 ETH 시세에 따라 변한다.
- 에디션 일련번호와 실물의 연결은 아티스트의 표시(스티커·인쇄)에 맡긴다. 플랫폼은 실물 번호가 토큰 번호와 같은지 확인할 수 없다 (D16, NFC 식별은 Phase 3 검토).
- NFT는 실물 상품의 정품 여부나 실제 상태를 보장하지 않는다. 상태 기록은 판매자가 등록한 내용이 등록 후 바뀌지 않았음만 보장한다.

### 8.3 관리자와 분쟁 중재의 한계

- 관리자는 배포자 지갑(EOA) 1개이므로 단일 장애점이다. 키가 유출되면 공격자가 임의로 아티스트 권한을 부여해 NFT를 발행할 수 있고, 진행 중인 분쟁 결과를 마음대로 정할 수 있다.
- 다만 관리자는 다음을 할 수 없다.
  - LISTED·LOCKED 상태의 자금이나 NFT 이동
  - 재판매 정책 변경
  - 임의 주소로 송금하거나 컨트랙트 잔액 출금
  - 분쟁에서 두 가지 결과 외의 처리
- 관리자가 분쟁을 처리하지 않으면 DISPUTED 상태가 무기한 유지되고 자금과 NFT가 묶인다. MVP에는 중재 기한이 없다.
- 중재 판단의 근거는 판매자의 상품 상태 기록과 구매자의 분쟁 사유 기록(6.8, IPFS)이다. 그 밖의 근거(대화 등)는 오프체인에 있으며 판단은 관리자 신뢰에 기반한다. 이의 신청 절차는 없다.
- 관리자가 다른 지갑으로 거래 당사자가 되는 이해 충돌은 기술적으로 막을 수 없다.
- 아티스트 권한을 회수해도 이미 발행된 NFT와 정책은 유지된다.
- 향후 개선 후보(미확정): 멀티시그 관리자, 타임락, 중재 기한.

## 9. 테스트 전략

컨트랙트 테스트 (`cd contracts && npx hardhat test`):
- **BSideNFT**: 에디션 발행(연속 ID·일련번호·공통 정책·URI, 수량 경계 0·1·100·101, 100개 발행 가스 측정, 토큰별 최초 판매 자격, getTokens의 에디션 값), 아티스트 권한 검사, 활동명 등록(권한 부여·갱신·관리자 전용·0 주소·빈 이름·64바이트 경계·회수 후 기록 유지), 정책별 bps 범위 검증, 빈 URI·0 가격 거부, 정책 불변, `setEscrow` 1회 제한, 에스크로 직접 전송 차단(소유자·대리인, `transferFrom`·`safeTransferFrom`), 최초 판매 자격 판정(외부 전송, 대리인 전송, 에스크로 예치·반환, 거래 완료, 재판매자 예치·반환)
- **BSideNFT + BSideEscrow 통합**: 실제 에스크로의 `list`·취소·완료를 거칠 때 최초 판매 자격이 4.1의 표대로 바뀌는지
- **BSideEscrow 상태 전이**: 표 4.3의 모든 전이에 대해 허용 케이스와 거부 케이스(잘못된 호출자, 잘못된 상태)
- **에디션 판매글 (D16)**: 열기(아티스트·CID·없는 에디션·승인 없음·중복·살 수 있는 NFT 없음), 구매(가장 앞 번호, LOCKED 거래·이벤트·saleId, 금액·본인·없는 판매글, 외부 이전·낱개 등록 번호 건너뛰기, 품절, 승인 끈 뒤 실패), 이후 흐름(수령 승인 정산·로열티 없음, 판매자 환불·분쟁 환불 번호 재판매, 기한 정산), 닫기(아티스트만, 닫힌 뒤 구매 불가, 다시 열기), 일괄 정산(조건 맞는 거래만 정산·나머지 건너뛰기, NothingToClaim, 0·101건 거부, 100건 가스), 마지막 번호 구매 가스, 자금 보존
- **기한 경계**: Hardhat 시간 조작으로 `deadline − 1`, `deadline`, `deadline + 1` 시점의 분쟁 제기와 자동 정산 검증
- **가격 규칙**: 최초 판매가 일치, 상한 경계값(정확히 상한, 상한 + 1 wei), 아티스트 재판매
- **정산**: 로열티 계산(소수점 버림), 판매자가 아티스트인 경우 로열티 0, 금액 합계 일치
- **Pull payment**: 중복 출금 거부, 재진입 공격 컨트랙트로 공격 시 실패, ETH 수신 거부 컨트랙트 출금 실패 시 대기액 유지, 각 시나리오 후 자금 보존 불변식
- **NFT 전송**: 수신 기능 없는 컨트랙트 구매자에게도 정산이 완료되는지, 에스크로로 `safeTransferFrom` 직접 전송 시 거부되는지

프론트엔드:
- `npm test`: `lib/domain` 순수 함수 단위 테스트 (`tests/domain/*.test.ts`, Node 내장 `node:test` + `tsx`, 블록체인·네트워크 불필요). 가격 규칙·정책 수치 경계, 에디션 발행 수량·일련번호 표시, ETH 변환, 활동명 바이트 길이, 업로드 입력 확인, 서명 문장(용도·번호·체인·시각별로 달라짐), 상태 기록 해석, 모순 경고, 분쟁 사유 입력·기록 해석, AI 요약 사실 목록·숫자 확인
- `npm test`의 `tests/tx/txErrorCoverage.test.ts`: 두 컨트랙트 ABI의 모든 custom error에 한국어 문구가 있는지 (MetaMask가 감싼 오류 모양으로 확인)
- `npm run test:tx`: 포트 8546에 Hardhat 노드를 띄우고 `contracts/artifacts` 바이트코드로 새로 배포해, 일부러 실패하는 호출의 오류를 `toTxErrorMessage`에 넣어 문구를 확인한다 (권한·입력·가격 규칙·상태별 거부·기한 경계·중복 중재·잔액 부족·MetaMask가 감싼 오류). `deployment.json`은 건드리지 않는다. ethers의 같은 요청 결과 재사용(`cacheTimeout`)을 끈다
- `npm run test:api`: 실행 중인 서버(기본 `localhost:3000`, `API_BASE_URL`)의 업로드·AI·권한 API에 임의 지갑으로 서명해 요청하고, Pinata 업로드·Gemini 호출 전에 거부되는지 확인한다 (서명 없음·주소 불일치·번호 불일치·다른 체인·다른 용도 서명 재사용·만료·미래 시각, 권한 없음, 없는 NFT·거래, 요청 크기). 권한이 있는 지갑이 필요한 형식 검사(사진 바이트 판별 등)는 다루지 않는다. 대상이 체인에 없으면 403 대신 400으로 확인한다
- `npm run lint`, `npm run build`
- 비밀값 노출 점검 `npm run check:secrets` (`scripts/check-secrets.ts`, 빌드 후): 브라우저 파일(`.next/static`)에 키 형식(JWT·Google API 키·키가 들어간 RPC 주소)·서버 전용 환경 변수 이름·서버 조회 RPC 주소·Pinata/Gemini API 주소(서버 전용 모듈의 흔적)가 없는지, 서버 빌드에 키 값이 박혀 있지 않은지, 저장소에 `.env` 파일·키 형식 문자열이 없는지, 소스에 `NEXT_PUBLIC_` 변수가 없는지. 기본 실행은 `.env.local`을 읽지 않고 형식으로만 찾는다. 실제 값 비교는 실행하는 사람이 `node --env-file=.env.local --import tsx scripts/check-secrets.ts`로 할 수 있다 (값은 출력하지 않음)
- CID 점검: 시연에 사용하는 메타데이터·상태 기록 CID가 공개 게이트웨이에서 조회되는지 발행·등록 전에 확인
- 로컬 Hardhat 노드와 MetaMask 계정 3개(관리자·아티스트 / 판매자 / 구매자)로 흐름 A·B 수동 시연
- Sepolia 배포 후 같은 시나리오 반복

## 10. SSO와 공동 감정 연동 (proposal.md D17·D18)

사이트 B(b-signed)는 별도 저장소 `../b-signed`의 독립 서비스다. B 내부 구현과 A·B 공유 규약(서명 메시지 형식, 인증서 형식, 발급 조건, API)은 [site-b-brief.md](site-b-brief.md)를 기준으로 한다. 이 장은 사이트 A 쪽 구현과 Keycloak 구성을 다룬다.

### 10.1 구성

```
                 ┌──────────── Keycloak (Docker, localhost:8080, realm bside) ────────────┐
                 │  client bside-market (A)        client bside-appraisal (B)              │
                 │  realm role: member / appraiser / appraisal-admin                       │
                 │  user attribute wallet_address (사용자 수정 불가, A service account만 기록)│
                 └───────▲───────────────┬─────────────────────▲───────────────┬──────────┘
          OIDC code+PKCE │  back-channel │ logout     OIDC code+PKCE │  back-channel │ logout
                         │               ▼                             │               ▼
┌──────── 사이트 A market.localhost:3000 ───────┐   Bearer 토큰   ┌──── 사이트 B appraisal.localhost:3001 ────┐
│ 기존 거래 화면 (지갑만, 로그인 불필요)          │ ─────────────▶ │ 감정 신청·감정사 서명·집계·인증서 발급     │
│ 감정 화면: 로그인 + 지갑 연동 + 감정 신청       │  POST /api/requests │ SQLite                                   │
│ 토큰 페이지: 인증서 조회 + 브라우저 BLS 검증     │ ◀───────────── │ 공개 API: 인증서·감정사 목록              │
└──────────────────────────────────────────────┘  GET 인증서     └───────────────────────────────────────────┘
```

- 두 사이트는 호스트 이름을 나눈다(`market.localhost`, `appraisal.localhost`). 쿠키는 포트를 구분하지 않으므로, 같은 `localhost`면 로그인 쿠키가 섞여 SSO가 Keycloak 세션 덕분인지 보여줄 수 없다.
- 역할 분리: Keycloak = 웹 로그인과 SSO, 지갑 = NFT 소유권과 트랜잭션 승인, BLS 키 = 감정사의 감정 결과 서명.
- SSO와 감정은 로컬 시연 환경(Docker Keycloak)에서 동작한다. Vercel 시연 사이트(7.1)에는 적용하지 않는다.

### 10.2 Keycloak 설정 (`keycloak/`)

- `keycloak/docker-compose.yml`(Keycloak `start-dev`, realm 가져오기)과 `keycloak/realm-bside.json`을 커밋한다. client secret과 시연 계정 비밀번호는 시연용 값이며 운영에 쓰지 않는다.
- Client `bside-market`, `bside-appraisal`: confidential, Standard Flow + PKCE(S256), redirect URI는 정확한 값만 등록, Back-Channel Logout URL(`http://host.docker.internal:<포트>/api/auth/backchannel-logout`, 세션 필수).
- `bside-market`에 service account를 켜고 `realm-management`의 `view-users`, `manage-users`만 준다(지갑 연동 기록용).
- User Profile: `wallet_address` 속성은 보기 `admin, user`, 수정 `admin`. unmanaged attribute는 끈다.
- mapper:
  - `wallet_address` → ID·Access 토큰 claim
  - realm role → `realm_access.roles`(기본)
  - A의 Access 토큰 `aud`에 `bside-appraisal`을 추가하는 audience mapper(B API 호출용)

### 10.3 사이트 A 로그인과 세션

| 파일 | 역할 |
|---|---|
| `lib/auth/config.ts` | OIDC 설정과 discovery (server-only) |
| `lib/auth/session.ts` | 세션 쿠키 암호화·복호화 (`jose` JWE), 쿠키 이름 `bside_market_session`, 수명 30분 |
| `lib/auth/guard.ts` | `getSession()`, `requireSession()`, `requireRole()`. 폐기된 `sid`면 세션 없음으로 처리 |
| `lib/auth/revoked.ts` | back-channel로 받은 `sid` 폐기 목록 (서버 메모리) |
| `app/api/auth/{login,callback,logout,backchannel-logout}/route.ts` | OIDC Authorization Code + PKCE, RP-initiated logout, back-channel logout |

- 로그인: state·nonce·PKCE verifier를 단기 암호화 쿠키(10분)에 두고 콜백에서 확인한다. `returnTo`는 같은 사이트 상대 경로만 허용한다.
- 로그아웃: 로컬 쿠키를 지우고 `end_session_endpoint`(`id_token_hint`, `post_logout_redirect_uri`)로 보낸다. Keycloak은 다른 client(B)에 back-channel logout을 보낸다.
- back-channel logout: `logout_token`을 Keycloak JWKS로 검증하고(iss, aud, events, sid, nonce 없음), `sid`를 폐기 목록에 넣는다.
- 한계: A는 DB가 없으므로 폐기 목록이 서버 메모리에 있다. 서버를 재시작하면 지워지므로 세션 수명(30분)으로 피해를 제한한다.
- 권한 확인은 Route Handler와 보호 페이지에서 서버가 한다. 메뉴 표시는 편의 기능이다.

### 10.4 지갑 연동 (D17)

| 파일 | 역할 |
|---|---|
| `lib/domain/walletLink.ts` | 연동 서명 문장(결정적), nonce·유효기간 상수 |
| `lib/auth/walletLink.ts` | nonce 발급·1회 사용 기록, 서명 확인 (server-only) |
| `lib/keycloak/admin.ts` | service account 토큰, 속성 검색·기록 (server-only) |
| `app/api/account/wallet-link/nonce/route.ts`, `app/api/account/wallet-link/route.ts` | nonce 발급, 연동 확인·기록 (`member` 필요) |

- nonce: 128비트 난수를 만들어 sub·만료(5분)와 함께 암호화 쿠키에 둔다. 사용하면 쿠키를 지우고, 사용한 nonce는 만료 시각까지 서버 메모리에 기록해 재사용을 막는다.
- 확인 순서:
  1. 세션 sub = nonce 쿠키 sub
  2. nonce가 일치하고 만료 전
  3. 미사용 nonce
  4. `verifyMessage` 결과가 요청한 지갑과 같음
  5. 다른 계정에 같은 지갑이 연동되어 있지 않음
  6. 통과하면 Admin API로 `wallet_address`를 기록하고, 세션을 다시 받도록 재로그인으로 보낸다(SSO라 화면 입력 없음)
- 기존 거래 기능은 연동과 관계없다. 감정 화면에서 MetaMask 현재 계정이 연동 지갑과 다르면 안내만 한다.

### 10.5 감정 신청과 인증서 검증

| 파일 | 역할 |
|---|---|
| `lib/appraisal-protocol/` | B와 공유하는 BLS 프로토콜 (B 저장소에서 그대로 복사, 수정 금지). `@noble/curves`·`@noble/hashes` 2.4.0 고정 |
| `tests/appraisal/vectors/appraisal-v1.json` | B가 만든 테스트 벡터 사본. `tests/appraisal/vectors.test.ts`가 A에서 같은 값이 나오는지 확인 |
| `lib/appraisal/verify.ts` | A의 추가 확인(이 페이지의 NFT인지) + `verifyCertificate`, 변조 시연용 사본 만들기 (서버·브라우저 공용) |
| `lib/appraisal/trusted.ts`, `trustedAppraisers.json` | A가 고정한 신뢰 감정사 목록 |
| `scripts/export-trusted-appraisers.ts` | `npm run appraisers:export`: B `GET /api/appraisers`에서 승인·폐기 키를 가져와 PoP를 다시 검증한 뒤 목록 파일을 쓴다 (승인 대기 키 제외, 하나라도 검증 실패면 쓰지 않음) |
| `lib/data/appraisal/certificates.ts` | B `GET /api/certificates` 조회 (server-only, 4초 제한) |
| `lib/appraisal/requests.ts`, `app/api/appraisal/requests/route.ts` | 감정 신청 (`member`, 연동 지갑, 소유 확인 후 B `POST /api/requests`) |
| `components/appraisal/CertificateView.tsx` | 인증서 표시, 브라우저 검증, 변조 테스트 버튼 |

- 감정 신청: `/appraisal` 화면에서 연동 지갑이 가진 NFT(판매 등록 중 제외)마다 신청 버튼을 둔다. A 서버는 역할·연동 지갑·현재 소유자를 확인한 뒤 세션의 사용자 Access 토큰(azp `bside-market`, aud `bside-appraisal`)으로 B `POST /api/requests`를 호출한다. 소유 확인은 B가 체인을 직접 조회해 다시 한다.
- 인증서 조회: 토큰 페이지의 "공동 감정" 영역(Suspense)에서 서버가 B `GET /api/certificates`로 가져와 클라이언트 컴포넌트에 넘긴다. B가 응답하지 않으면 그 영역에만 안내를 표시한다(토큰 페이지의 다른 내용은 그대로). 로그인 없이 누구나 볼 수 있다.
- 검증: 브라우저에서 `verifyCertificateForToken`을 실행한다. 인증서의 chainId·컨트랙트가 `DEPLOYMENT`와 같은지, tokenId가 지금 페이지의 토큰인지 확인한 뒤 B와 같은 `verifyCertificate`(신뢰 목록·PoP·폐기 시각·3항목 3명·certificateId·집계 서명 페어링 `e(g₁, σ) = ∏ e(pkᵢ, H(mᵢ))`, min-pk)를 실행한다. 인증서 안의 공개키는 신뢰하지 않는다.
- 변조 테스트: 화면 사본만 바꿔 다시 검증한다(저장된 데이터는 바꾸지 않음). ① 초판 여부 뒤집기 ② 다른 NFT 번호로 재사용. certificateId는 누구나 다시 계산할 수 있는 해시이므로 함께 다시 계산한다. 그래서 실패는 해시 비교가 아니라 집계 서명 페어링 검증에서 일어난다.
- 보유자: 소유자 변경 안내에 쓰는 현재 보유자는 NFT 소유자, 판매 등록 중이면 진행 중인 거래(LISTED·LOCKED·DISPUTED)의 판매자다.
- 고지: 인증서는 감정 결과의 출처와 무결성만 보장하며 실물의 진품 여부를 보장하지 않는다. 감정 이후 소유자가 바뀌었으면 함께 안내한다.
- B의 프로토콜이 바뀌면: B에서 벡터를 다시 만든 뒤 `lib/appraisal-protocol/`과 벡터 파일을 다시 복사하고 `npm test`로 일치를 확인한다.
