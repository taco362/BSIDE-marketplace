// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {BSideNFT} from "./BSideNFT.sol";

/// @title B-SIDE 에스크로
/// @notice NFT와 거래 대금을 예치하고, 상태 전이 규칙에 따라 정산·환불한다. (docs/architecture.md 4.2 ~ 5.2)
/// @dev - 정산·환불 금액은 pendingWithdrawals에 적립하고 수령자가 withdraw()로 직접 출금한다 (pull payment).
///      - 모든 NFT 전송은 transferFrom을 사용한다 (수신 콜백으로 인한 DoS·재진입 방지).
///      - IERC721Receiver, receive, fallback을 구현하지 않는다.
contract BSideEscrow is ReentrancyGuard, AccessControl {
    /// @notice 분쟁 중재 권한 (D5)
    bytes32 public constant ARBITER_ROLE = keccak256("ARBITER_ROLE");

    uint256 private constant BPS_DENOMINATOR = 10_000;

    /// @notice claimAfterTimeoutBatch 한 번에 처리할 수 있는 최대 거래 수 (가스 한도 안에서 처리하기 위한 상한)
    uint256 public constant MAX_CLAIM_BATCH = 100;

    enum Status {
        LISTED,
        LOCKED,
        COMPLETED,
        CANCELLED,
        DISPUTED
    }

    enum CancelReason {
        SellerCancelled, // LISTED 상태에서 판매자 취소
        SellerRefunded, // LOCKED 상태에서 판매자 자발적 환불 (D4)
        DisputeRefunded // 분쟁 중재 결과 구매자 환불 (D5)
    }

    struct Listing {
        uint256 tokenId;
        address seller;
        address buyer;
        uint256 price;
        string conditionCID;
        Status status;
        bool isPrimary;
        uint64 listedAt;
        uint64 lockedAt;
        uint64 closedAt;
    }

    /// @notice 묶음 조회(getListings)용 반환 형식
    /// @dev saleId: 이 거래가 생긴 에디션 최초 판매글 ID (일반 판매 등록이면 0)
    struct ListingView {
        uint256 listingId;
        Listing listing;
        uint256 saleId;
    }

    /// @notice 에디션 최초 판매글 (D16). 판매글 하나에서 여러 구매자가 한 개씩 산다.
    /// @dev NFT는 판매글을 열 때 예치하지 않는다. 구매하는 순간 아티스트 지갑에서 에스크로로 옮긴다
    ///      (아티스트가 setApprovalForAll로 에스크로를 승인해 두어야 한다).
    struct PrimarySale {
        uint256 editionId;
        address artist;
        /// @dev 판매가 = 에디션 최초 판매가 (D1, 판매글을 열 때 고정)
        uint256 price;
        /// @dev 최초 판매 상태 기록 CID. 이 판매글에서 생기는 모든 거래가 같은 기록을 쓴다
        string conditionCID;
        bool open;
        uint64 openedAt;
        uint64 closedAt;
    }

    /// @notice 묶음 조회(getPrimarySales)용 반환 형식
    /// @dev available: 지금 살 수 있는 개수 (아티스트가 보유하고 최초 판매 자격이 남은 NFT). 닫힌 판매글이면 0
    struct PrimarySaleView {
        uint256 saleId;
        PrimarySale sale;
        uint256 available;
    }

    BSideNFT public immutable nft;

    /// @notice 구매(LOCKED) 후 수령 승인 기한 (초). deadline = lockedAt + confirmPeriod (D2)
    uint256 public immutable confirmPeriod;

    /// @notice 주소별 출금 대기액
    mapping(address account => uint256) public pendingWithdrawals;

    uint256 private _listingCount;
    mapping(uint256 listingId => Listing) private _listings;

    uint256 private _saleCount;
    mapping(uint256 saleId => PrimarySale) private _sales;

    /// @notice 에디션의 열린 최초 판매글 ID (없으면 0). 에디션마다 열린 판매글은 하나뿐이다.
    mapping(uint256 editionId => uint256 saleId) public openSaleOf;

    /// @notice 거래가 어느 에디션 최초 판매글에서 생겼는지 (일반 판매 등록이면 0)
    mapping(uint256 listingId => uint256 saleId) public saleOfListing;

    event Listed(
        uint256 indexed listingId,
        uint256 indexed tokenId,
        address indexed seller,
        uint256 price,
        string conditionCID,
        bool isPrimary
    );
    event Purchased(uint256 indexed listingId, uint256 indexed tokenId, address indexed buyer);
    event Completed(
        uint256 indexed listingId,
        uint256 indexed tokenId,
        address indexed seller,
        address buyer,
        uint256 price,
        uint256 royalty,
        string conditionCID
    );
    event Cancelled(uint256 indexed listingId, uint256 indexed tokenId, CancelReason reason);
    event Disputed(uint256 indexed listingId, uint256 indexed tokenId, address indexed buyer);
    event DisputeResolved(uint256 indexed listingId, bool refundBuyer);
    event Withdrawn(address indexed account, uint256 amount);
    event PrimarySaleOpened(
        uint256 indexed saleId,
        uint256 indexed editionId,
        address indexed artist,
        uint256 price,
        string conditionCID
    );
    event PrimarySaleClosed(uint256 indexed saleId);
    event PrimarySold(uint256 indexed saleId, uint256 indexed listingId, uint256 indexed tokenId, address buyer);

    error ZeroAddress();
    error ZeroConfirmPeriod();
    error EscrowNotRegistered();
    error ListingNotFound(uint256 listingId);
    error InvalidStatus(uint256 listingId, Status current);
    error NotTokenOwner();
    error NotSeller();
    error NotBuyer();
    error EmptyConditionCID();
    error ZeroPrice();
    error PrimaryPriceMismatch(uint256 initialPrice, uint256 price);
    error PriceExceedsCap(uint256 cap, uint256 price);
    error SelfPurchase();
    error IncorrectPayment(uint256 price, uint256 sent);
    error DeadlinePassed();
    error DeadlineNotReached();
    error NothingToWithdraw();
    error WithdrawFailed();
    error SaleNotFound(uint256 saleId);
    error SaleNotOpen(uint256 saleId);
    error SaleAlreadyOpen(uint256 editionId, uint256 saleId);
    error NotEditionArtist();
    error EscrowNotApproved();
    error NoAvailableToken(uint256 editionId);
    error SoldOut(uint256 saleId);
    error InvalidBatchSize(uint256 length);
    error NothingToClaim();

    /// @param admin 관리자 주소 (DEFAULT_ADMIN_ROLE, ARBITER_ROLE 부여)
    /// @param nft_ BSideNFT 주소
    /// @param confirmPeriod_ 수령 승인 기한 (초). 시연용으로 짧게 설정할 수 있다.
    constructor(address admin, BSideNFT nft_, uint256 confirmPeriod_) {
        if (admin == address(0) || address(nft_) == address(0)) revert ZeroAddress();
        if (confirmPeriod_ == 0) revert ZeroConfirmPeriod();
        nft = nft_;
        confirmPeriod = confirmPeriod_;
        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ARBITER_ROLE, admin);
    }

    // ───────────────────────── 판매 등록 / 취소 ─────────────────────────

    /// @notice NFT를 예치하고 판매를 등록한다. 사전에 이 컨트랙트에 대한 approve가 필요하다.
    /// @param conditionCID 상품 상태 기록의 IPFS CID (등록 시점에 고정된다)
    /// @return listingId 거래 ID (1부터 시작)
    function list(
        uint256 tokenId,
        uint256 price,
        string calldata conditionCID
    ) external nonReentrant returns (uint256 listingId) {
        // 최초 판매 자격 판정과 직접 전송 차단이 이 에스크로를 기준으로 동작해야 한다.
        if (nft.escrow() != address(this)) revert EscrowNotRegistered();
        if (nft.ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        if (bytes(conditionCID).length == 0) revert EmptyConditionCID();
        if (price == 0) revert ZeroPrice();

        BSideNFT.TokenInfo memory info = nft.getTokenInfo(tokenId);
        bool isPrimary = msg.sender == info.artist && nft.isPrimaryAvailable(tokenId);

        if (isPrimary) {
            // 최초 판매가는 발행 시 기록한 가격으로 고정 (D1)
            if (price != info.initialPrice) revert PrimaryPriceMismatch(info.initialPrice, price);
        } else if (info.policy == BSideNFT.Policy.PriceCap) {
            // 재판매(아티스트 본인의 재판매 포함, D10): 정가 보호형 상한
            uint256 cap = (info.initialPrice * info.policyBps) / BPS_DENOMINATOR;
            if (price > cap) revert PriceExceedsCap(cap, price);
        }

        listingId = ++_listingCount;
        _listings[listingId] = Listing({
            tokenId: tokenId,
            seller: msg.sender,
            buyer: address(0),
            price: price,
            conditionCID: conditionCID,
            status: Status.LISTED,
            isPrimary: isPrimary,
            listedAt: uint64(block.timestamp),
            lockedAt: 0,
            closedAt: 0
        });
        emit Listed(listingId, tokenId, msg.sender, price, conditionCID, isPrimary);

        nft.transferFrom(msg.sender, address(this), tokenId);
    }

    /// @notice 구매 전(LISTED) 판매 등록을 취소하고 NFT를 돌려받는다.
    function cancelListing(uint256 listingId) external nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.LISTED);
        if (msg.sender != l.seller) revert NotSeller();

        l.status = Status.CANCELLED;
        l.closedAt = uint64(block.timestamp);
        emit Cancelled(listingId, l.tokenId, CancelReason.SellerCancelled);

        nft.transferFrom(address(this), l.seller, l.tokenId);
    }

    // ───────────────────────── 에디션 최초 판매글 (D16) ─────────────────────────

    /// @notice 아티스트가 에디션 최초 판매글을 연다. 판매가는 에디션 최초 판매가로 고정된다 (D1).
    ///         에스크로에 대한 setApprovalForAll이 먼저 필요하다. NFT는 구매될 때 한 개씩 예치된다.
    /// @param conditionCID 최초 판매 상태 기록 CID (서버가 자동 작성, D11)
    /// @return saleId 판매글 ID (1부터 시작)
    function openPrimarySale(
        uint256 editionId,
        string calldata conditionCID
    ) external nonReentrant returns (uint256 saleId) {
        if (nft.escrow() != address(this)) revert EscrowNotRegistered();
        BSideNFT.Edition memory edition = nft.getEdition(editionId);
        if (msg.sender != edition.artist) revert NotEditionArtist();
        if (bytes(conditionCID).length == 0) revert EmptyConditionCID();
        uint256 current = openSaleOf[editionId];
        if (current != 0) revert SaleAlreadyOpen(editionId, current);
        // 구매 시점에 NFT를 옮기려면 전체 승인이 필요하다. 미리 확인해 구매자 거래가 실패하지 않게 한다.
        if (!nft.isApprovedForAll(msg.sender, address(this))) revert EscrowNotApproved();
        if (_nextAvailable(edition) == 0) revert NoAvailableToken(editionId);

        saleId = ++_saleCount;
        _sales[saleId] = PrimarySale({
            editionId: editionId,
            artist: msg.sender,
            price: edition.initialPrice,
            conditionCID: conditionCID,
            open: true,
            openedAt: uint64(block.timestamp),
            closedAt: 0
        });
        openSaleOf[editionId] = saleId;
        emit PrimarySaleOpened(saleId, editionId, msg.sender, edition.initialPrice, conditionCID);
    }

    /// @notice 아티스트가 판매글을 닫는다. 이미 생긴 거래는 그대로 진행된다.
    function closePrimarySale(uint256 saleId) external nonReentrant {
        PrimarySale storage sale = _getSale(saleId);
        if (!sale.open) revert SaleNotOpen(saleId);
        if (msg.sender != sale.artist) revert NotEditionArtist();

        sale.open = false;
        sale.closedAt = uint64(block.timestamp);
        openSaleOf[sale.editionId] = 0;
        emit PrimarySaleClosed(saleId);
    }

    /// @notice 판매글에서 한 개를 구매한다. 아티스트가 보유하고 최초 판매 자격이 남은 NFT 중 일련번호가 가장 앞인 것을 받는다.
    ///         환불로 아티스트에게 돌아온 번호도 다시 구매 대상이 된다. 생긴 거래는 바로 LOCKED이며,
    ///         이후 수령 승인·정산 청구·환불·분쟁은 일반 거래와 같다.
    /// @return listingId 새로 생긴 거래 ID
    function buyPrimary(uint256 saleId) external payable nonReentrant returns (uint256 listingId) {
        PrimarySale storage sale = _getSale(saleId);
        if (!sale.open) revert SaleNotOpen(saleId);
        if (msg.sender == sale.artist) revert SelfPurchase();
        if (msg.value != sale.price) revert IncorrectPayment(sale.price, msg.value);

        uint256 tokenId = _nextAvailable(nft.getEdition(sale.editionId));
        if (tokenId == 0) revert SoldOut(saleId);

        listingId = ++_listingCount;
        _listings[listingId] = Listing({
            tokenId: tokenId,
            seller: sale.artist,
            buyer: msg.sender,
            price: sale.price,
            conditionCID: sale.conditionCID,
            status: Status.LOCKED,
            isPrimary: true,
            listedAt: uint64(block.timestamp),
            lockedAt: uint64(block.timestamp),
            closedAt: 0
        });
        saleOfListing[listingId] = saleId;
        // 이력 화면이 일반 거래와 같은 이벤트(Listed → Purchased)로 읽도록 둘 다 남긴다
        emit Listed(listingId, tokenId, sale.artist, sale.price, sale.conditionCID, true);
        emit Purchased(listingId, tokenId, msg.sender);
        emit PrimarySold(saleId, listingId, tokenId, msg.sender);

        // 에스크로가 직접 가져온다 (BSideNFT의 에스크로 입고 규칙: auth == escrow). 최초 판매 자격은 유지된다 (D9)
        nft.transferFrom(sale.artist, address(this), tokenId);
    }

    // ───────────────────────── 구매 / 수령 ─────────────────────────

    /// @notice 판매 가격과 정확히 같은 ETH를 예치하고 구매한다.
    function buy(uint256 listingId) external payable nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.LISTED);
        if (msg.sender == l.seller) revert SelfPurchase();
        if (msg.value != l.price) revert IncorrectPayment(l.price, msg.value);

        l.status = Status.LOCKED;
        l.buyer = msg.sender;
        l.lockedAt = uint64(block.timestamp);
        emit Purchased(listingId, l.tokenId, msg.sender);
    }

    /// @notice 구매자가 실물 수령을 승인한다. 기한과 관계없이 LOCKED 상태이면 가능하다.
    function confirmReceipt(uint256 listingId) external nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.LOCKED);
        if (msg.sender != l.buyer) revert NotBuyer();
        _complete(listingId, l);
    }

    /// @notice 기한(deadline) 이후 승인·이의가 없으면 판매자가 정산을 청구한다. (D2)
    function claimAfterTimeout(uint256 listingId) external nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.LOCKED);
        if (msg.sender != l.seller) revert NotSeller();
        if (block.timestamp < _deadline(l)) revert DeadlineNotReached();
        _complete(listingId, l);
    }

    /// @notice 기한이 지난 여러 거래를 한 번에 정산 청구한다 (에디션 판매처럼 거래가 많은 판매자용, D2·D16).
    ///         호출자가 판매자이고 LOCKED이며 기한이 지난 거래만 정산하고, 그 밖의 거래는 건너뛴다
    ///         (화면을 연 뒤 구매자가 수령 승인·분쟁 제기를 해도 나머지는 처리되도록). 하나도 정산하지 못하면 revert한다.
    /// @param listingIds 거래 ID 목록 (1 ~ MAX_CLAIM_BATCH건)
    /// @return claimed 정산한 거래 수
    function claimAfterTimeoutBatch(uint256[] calldata listingIds) external nonReentrant returns (uint256 claimed) {
        uint256 length = listingIds.length;
        if (length == 0 || length > MAX_CLAIM_BATCH) revert InvalidBatchSize(length);
        for (uint256 i = 0; i < length; i++) {
            uint256 listingId = listingIds[i];
            if (listingId == 0 || listingId > _listingCount) continue;
            Listing storage l = _listings[listingId];
            // 같은 ID가 두 번 들어와도 첫 번째에서 COMPLETED가 되므로 두 번째는 건너뛴다
            if (l.status != Status.LOCKED || l.seller != msg.sender || block.timestamp < _deadline(l)) continue;
            _complete(listingId, l);
            claimed++;
        }
        if (claimed == 0) revert NothingToClaim();
    }

    /// @notice 판매자가 스스로 구매자에게 전액 환불하고 NFT를 돌려받는다. (D4)
    function refundBySeller(uint256 listingId) external nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.LOCKED);
        if (msg.sender != l.seller) revert NotSeller();
        _refund(listingId, l, CancelReason.SellerRefunded);
    }

    // ───────────────────────── 분쟁 ─────────────────────────

    /// @notice 구매자가 기한 안에 이의를 제기한다. 자동 정산이 보류된다. (D5)
    function openDispute(uint256 listingId) external nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.LOCKED);
        if (msg.sender != l.buyer) revert NotBuyer();
        if (block.timestamp >= _deadline(l)) revert DeadlinePassed();

        l.status = Status.DISPUTED;
        emit Disputed(listingId, l.tokenId, msg.sender);
    }

    /// @notice 중재자가 분쟁 결과를 결정한다. 두 결과 중 하나만 선택할 수 있다. (D5)
    /// @param refundBuyer true: 구매자 전액 환불 + NFT 판매자 반환, false: 판매자 정산 + NFT 구매자 이전
    function resolveDispute(uint256 listingId, bool refundBuyer) external onlyRole(ARBITER_ROLE) nonReentrant {
        Listing storage l = _getListing(listingId);
        _requireStatus(listingId, l, Status.DISPUTED);

        emit DisputeResolved(listingId, refundBuyer);
        if (refundBuyer) {
            _refund(listingId, l, CancelReason.DisputeRefunded);
        } else {
            _complete(listingId, l);
        }
    }

    // ───────────────────────── 출금 ─────────────────────────

    /// @notice 자신에게 적립된 금액을 출금한다.
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        // 실패하면 전체가 되돌려지므로 대기액은 그대로 남고, 다시 시도할 수 있다.
        if (!ok) revert WithdrawFailed();

        emit Withdrawn(msg.sender, amount);
    }

    // ───────────────────────── 조회 ─────────────────────────

    /// @notice 지금까지 생성된 거래 수. 거래 ID는 1 ~ listingCount 이다.
    function listingCount() external view returns (uint256) {
        return _listingCount;
    }

    /// @notice 거래 정보를 묶음으로 조회한다.
    /// @param offset 건너뛸 개수 (0이면 거래 ID 1부터)
    /// @param limit 최대 조회 개수
    function getListings(uint256 offset, uint256 limit) external view returns (ListingView[] memory views) {
        uint256 total = _listingCount;
        if (offset >= total || limit == 0) return new ListingView[](0);

        uint256 count = total - offset;
        if (count > limit) count = limit;

        views = new ListingView[](count);
        for (uint256 i = 0; i < count; i++) {
            uint256 listingId = offset + i + 1;
            views[i] = ListingView({listingId: listingId, listing: _listings[listingId], saleId: saleOfListing[listingId]});
        }
    }

    /// @notice 지금까지 열린 에디션 최초 판매글 수. 판매글 ID는 1 ~ saleCount 이다.
    function saleCount() external view returns (uint256) {
        return _saleCount;
    }

    /// @notice 에디션 최초 판매글을 묶음으로 조회한다. 남은 개수(available)를 함께 계산한다.
    /// @param offset 건너뛸 개수 (0이면 판매글 ID 1부터)
    /// @param limit 최대 조회 개수 (판매글마다 최대 100개 NFT를 확인하므로 작게 나눠 읽는다)
    function getPrimarySales(uint256 offset, uint256 limit) external view returns (PrimarySaleView[] memory views) {
        uint256 total = _saleCount;
        if (offset >= total || limit == 0) return new PrimarySaleView[](0);

        uint256 count = total - offset;
        if (count > limit) count = limit;

        views = new PrimarySaleView[](count);
        for (uint256 i = 0; i < count; i++) {
            uint256 saleId = offset + i + 1;
            PrimarySale storage sale = _sales[saleId];
            uint256 available = sale.open ? _countAvailable(nft.getEdition(sale.editionId)) : 0;
            views[i] = PrimarySaleView({saleId: saleId, sale: sale, available: available});
        }
    }

    // ───────────────────────── 내부 ─────────────────────────

    /// @dev 정산: 상태를 먼저 COMPLETED로 바꾼 뒤 금액을 적립하고 NFT를 구매자에게 이전한다.
    function _complete(uint256 listingId, Listing storage l) private {
        l.status = Status.COMPLETED;
        l.closedAt = uint64(block.timestamp);

        BSideNFT.TokenInfo memory info = nft.getTokenInfo(l.tokenId);
        uint256 royalty;
        // 최초 판매는 로열티 없음(D1). 판매자가 아티스트 본인이면 0으로 기록(D10).
        if (info.policy == BSideNFT.Policy.Royalty && !l.isPrimary && l.seller != info.artist) {
            royalty = (l.price * info.policyBps) / BPS_DENOMINATOR; // 소수점 이하 버림
        }

        pendingWithdrawals[l.seller] += l.price - royalty;
        if (royalty > 0) pendingWithdrawals[info.artist] += royalty;

        emit Completed(listingId, l.tokenId, l.seller, l.buyer, l.price, royalty, l.conditionCID);

        nft.transferFrom(address(this), l.buyer, l.tokenId);
    }

    /// @dev 환불: 상태를 먼저 CANCELLED로 바꾼 뒤 구매자 환불액을 적립하고 NFT를 판매자에게 반환한다.
    function _refund(uint256 listingId, Listing storage l, CancelReason reason) private {
        l.status = Status.CANCELLED;
        l.closedAt = uint64(block.timestamp);

        pendingWithdrawals[l.buyer] += l.price;
        emit Cancelled(listingId, l.tokenId, reason);

        nft.transferFrom(address(this), l.seller, l.tokenId);
    }

    /// @dev 판매글로 살 수 있는 NFT인지: 아티스트가 지금 보유(에스크로 예치·외부 이전 제외)하고 최초 판매 자격이 남았다 (D9)
    function _isAvailable(uint256 tokenId, address artist) private view returns (bool) {
        return nft.ownerOf(tokenId) == artist && nft.isPrimaryAvailable(tokenId);
    }

    /// @dev 살 수 있는 NFT 중 일련번호가 가장 앞인 토큰 ID. 없으면 0 (토큰 ID는 1부터)
    function _nextAvailable(BSideNFT.Edition memory edition) private view returns (uint256) {
        for (uint256 i = 0; i < edition.size; i++) {
            uint256 tokenId = edition.firstTokenId + i;
            if (_isAvailable(tokenId, edition.artist)) return tokenId;
        }
        return 0;
    }

    function _countAvailable(BSideNFT.Edition memory edition) private view returns (uint256 count) {
        for (uint256 i = 0; i < edition.size; i++) {
            if (_isAvailable(edition.firstTokenId + i, edition.artist)) count++;
        }
    }

    function _getSale(uint256 saleId) private view returns (PrimarySale storage sale) {
        if (saleId == 0 || saleId > _saleCount) revert SaleNotFound(saleId);
        sale = _sales[saleId];
    }

    function _getListing(uint256 listingId) private view returns (Listing storage l) {
        if (listingId == 0 || listingId > _listingCount) revert ListingNotFound(listingId);
        l = _listings[listingId];
    }

    function _requireStatus(uint256 listingId, Listing storage l, Status expected) private view {
        if (l.status != expected) revert InvalidStatus(listingId, l.status);
    }

    function _deadline(Listing storage l) private view returns (uint256) {
        return uint256(l.lockedAt) + confirmPeriod;
    }
}
