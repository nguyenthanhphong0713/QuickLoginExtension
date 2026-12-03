(() => {
    'use strict';

    // Không chạy bên trong chính trang của extension (ví dụ iframe popup.html)
    if (window.location.protocol === 'chrome-extension:') return;
    if (window.__QL_BUBBLE_INITIALIZED__) return;
    window.__QL_BUBBLE_INITIALIZED__ = true;

    const BUBBLE_SIZE = 28;
    const BUBBLE_INSET_RIGHT = 6;
    const MIN_INPUT_PADDING_RIGHT = BUBBLE_SIZE + BUBBLE_INSET_RIGHT + 6; // 40px
    const POPOVER_WIDTH = 392;
    const POPOVER_MAX_HEIGHT = 440;
    const VIEWPORT_MARGIN = 8;
    const POPOVER_GAP = 8;

    const EXTENSION_ORIGIN = chrome.runtime.getURL('').replace(/\/$/, '');
    const POPUP_URL = chrome.runtime.getURL('popup.html');

    // Quản lý các input đã gắn bubble: targetInput -> entry
    const attachedTargets = new Map();
    let activeEntry = null;
    let currentPopoverWidth = POPOVER_WIDTH;
    let currentPopoverHeight = POPOVER_MAX_HEIGHT;
    let rafId = null;
    let scanTimer = null;

    // ---------------------------------------------------------
    // 1. Tiện ích kiểm tra phần tử hiển thị & tìm ô Username
    // ---------------------------------------------------------
    function isElementVisible(el) {
        if (!el || !el.isConnected) return false;
        if (el.disabled) return false;

        const style = window.getComputedStyle(el);
        if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            parseFloat(style.opacity) === 0
        ) {
            return false;
        }

        const rect = el.getBoundingClientRect();
        if (rect.width < 40 || rect.height < 20) return false;

        // Kiểm tra offsetParent (trừ trường hợp position: fixed)
        if (el.offsetParent === null && style.position !== 'fixed') {
            return false;
        }

        return true;
    }

    function isTextOrEmailInput(el) {
        if (!el || el.tagName !== 'INPUT') return false;
        const type = (el.getAttribute('type') || 'text').toLowerCase().trim();
        return type === 'text' || type === 'email' || type === 'tel';
    }

    function scoreUsernameCandidate(el) {
        const attrs = [
            el.name,
            el.id,
            el.placeholder,
            el.getAttribute('autocomplete'),
            el.getAttribute('formcontrolname'),
            el.getAttribute('aria-label')
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

        let score = 0;
        if ((el.getAttribute('type') || '').toLowerCase() === 'email') score += 5;
        if (/user|email|account|login|username|taikhoan|tài khoản|ten_dang_nhap/.test(attrs)) {
            score += 10;
        }
        return score;
    }

    function findTargetInputForPassword(passInput) {
        const container =
            passInput.form ||
            passInput.closest(
                'form, .login-form, .login-box, .auth-form, .signin-form, [class*="login" i], [class*="auth" i], [role="dialog"], main'
            ) ||
            document.body;

        if (!container) return passInput;

        const allInputs = Array.from(container.querySelectorAll('input'));
        const candidates = allInputs.filter((input) => {
            if (input === passInput) return false;
            if (!isTextOrEmailInput(input) || !isElementVisible(input)) return false;
            // Ưu tiên các ô nằm trước ô password theo thứ tự DOM
            const pos = input.compareDocumentPosition(passInput);
            return Boolean(pos & Node.DOCUMENT_POSITION_FOLLOWING);
        });

        if (candidates.length === 0) {
            return passInput;
        }

        // Chọn ứng viên có điểm cao nhất; nếu bằng nhau, ưu tiên ô gần passInput nhất (cuối danh sách)
        let best = candidates[candidates.length - 1];
        let bestScore = scoreUsernameCandidate(best);

        for (let i = candidates.length - 2; i >= 0; i--) {
            const candidate = candidates[i];
            const score = scoreUsernameCandidate(candidate);
            if (score > bestScore) {
                bestScore = score;
                best = candidate;
            }
        }

        return best;
    }

    // ---------------------------------------------------------
    // 2. Tạo Shadow DOM (Closed) cho Bubble & Popover Iframe
    // ---------------------------------------------------------
    function createShadowUI(targetInput) {
        const host = document.createElement('div');
        host.setAttribute('data-ql-bubble-host', 'true');
        host.style.cssText = [
            'position: fixed',
            'top: 0',
            'left: 0',
            'width: 0',
            'height: 0',
            'z-index: 2147483647',
            'pointer-events: none',
            'margin: 0',
            'padding: 0',
            'border: none'
        ].join(';') + ';';

        const shadow = host.attachShadow({ mode: 'closed' });

        const style = document.createElement('style');
        style.textContent = `
            *, *::before, *::after {
                box-sizing: border-box;
            }

            .ql-bubble-btn {
                position: fixed;
                top: 0;
                left: 0;
                width: ${BUBBLE_SIZE}px;
                height: ${BUBBLE_SIZE}px;
                border-radius: 9999px;
                border: 1.5px solid rgba(255, 255, 255, 0.9);
                background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
                color: #ffffff;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                padding: 0;
                margin: 0;
                cursor: pointer;
                pointer-events: auto;
                box-shadow: 0 2px 6px rgba(37, 99, 235, 0.34), 0 1px 2px rgba(15, 23, 42, 0.14);
                transition: transform 150ms cubic-bezier(0.16, 1, 0.3, 1),
                            box-shadow 150ms cubic-bezier(0.16, 1, 0.3, 1),
                            background 150ms ease,
                            opacity 120ms ease;
                outline: none;
                user-select: none;
                -webkit-tap-highlight-color: transparent;
            }

            .ql-bubble-btn:hover {
                transform: scale(1.08);
                background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%);
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.45), 0 0 0 3px rgba(59, 130, 246, 0.22);
            }

            .ql-bubble-btn:active {
                transform: scale(0.95);
            }

            .ql-bubble-btn:focus-visible {
                box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.4), 0 2px 8px rgba(37, 99, 235, 0.35);
            }

            .ql-bubble-btn.ql-active {
                background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%);
                box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.28), 0 4px 12px rgba(37, 99, 235, 0.42);
            }

            .ql-bubble-btn svg {
                width: 15px;
                height: 15px;
                display: block;
                filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.15));
                transition: transform 150ms ease;
            }

            .ql-bubble-btn:hover svg {
                transform: scale(1.06);
            }

            .ql-popover {
                position: fixed;
                top: 0;
                left: 0;
                width: ${POPOVER_WIDTH}px;
                height: ${POPOVER_MAX_HEIGHT}px;
                max-width: calc(100vw - ${VIEWPORT_MARGIN * 2}px);
                max-height: calc(100vh - ${VIEWPORT_MARGIN * 2}px);
                border-radius: 14px;
                background: #f8fafc;
                border: 1px solid rgba(148, 163, 184, 0.32);
                box-shadow: 0 22px 44px -8px rgba(15, 23, 42, 0.26),
                            0 8px 18px -4px rgba(15, 23, 42, 0.12),
                            0 0 0 1px rgba(255, 255, 255, 0.08);
                overflow: hidden;
                pointer-events: none;
                opacity: 0;
                transform: translateY(6px) scale(0.97);
                transform-origin: top right;
                transition: opacity 160ms cubic-bezier(0.16, 1, 0.3, 1),
                            transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
                display: none;
            }

            .ql-popover.ql-open {
                display: block;
                pointer-events: auto;
                opacity: 1;
                transform: translateY(0) scale(1);
            }

            .ql-popover.ql-open-above {
                transform-origin: bottom right;
            }

            .ql-popover-loader {
                position: absolute;
                inset: 0;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                gap: 10px;
                background: #f8fafc;
                color: #64748b;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                font-size: 12.5px;
                font-weight: 500;
                z-index: 1;
                transition: opacity 150ms ease;
            }

            .ql-popover-loader.ql-hidden {
                opacity: 0;
                pointer-events: none;
            }

            .ql-spinner {
                width: 22px;
                height: 22px;
                border: 2.5px solid rgba(37, 99, 235, 0.18);
                border-top-color: #2563eb;
                border-radius: 50%;
                animation: ql-spin 0.7s linear infinite;
            }

            @keyframes ql-spin {
                to { transform: rotate(360deg); }
            }

            .ql-iframe {
                position: relative;
                z-index: 2;
                width: 100%;
                height: 100%;
                border: none;
                display: block;
                background: transparent;
            }

            @media (prefers-reduced-motion: reduce) {
                .ql-bubble-btn,
                .ql-bubble-btn svg,
                .ql-popover,
                .ql-popover-loader {
                    transition: none !important;
                }
                .ql-spinner {
                    animation: none !important;
                }
            }
        `;

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ql-bubble-btn';
        button.setAttribute('aria-label', 'Mở Lumi QuickLogin ERP');
        button.setAttribute('aria-expanded', 'false');
        button.title = 'Lumi QuickLogin ERP — Chọn tài khoản nhanh';
        button.innerHTML = `
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M13 2L4.09 12.69A1 1 0 0 0 4.86 14.3H11l-1 7.7 8.91-10.69A1 1 0 0 0 18.14 9.7H12L13 2z"/>
            </svg>
        `;

        const popover = document.createElement('div');
        popover.className = 'ql-popover';
        popover.setAttribute('role', 'dialog');
        popover.setAttribute('aria-label', 'Lumi QuickLogin ERP');

        const loader = document.createElement('div');
        loader.className = 'ql-popover-loader';
        loader.innerHTML = '<div class="ql-spinner"></div><span>Đang tải tài khoản...</span>';

        const iframe = document.createElement('iframe');
        iframe.className = 'ql-iframe';
        iframe.title = 'Lumi QuickLogin ERP';
        iframe.addEventListener('load', () => {
            loader.classList.add('ql-hidden');
        });

        popover.appendChild(loader);
        popover.appendChild(iframe);
        shadow.appendChild(style);
        shadow.appendChild(button);
        shadow.appendChild(popover);

        (document.body || document.documentElement).appendChild(host);

        // Ngăn mất focus đột ngột khi nhấn chuột vào bubble
        button.addEventListener('mousedown', (e) => {
            e.preventDefault();
        });

        const entry = {
            targetInput,
            host,
            button,
            popover,
            loader,
            iframe,
            isOpen: false,
            iframeLoaded: false,
            originalPaddingRight: targetInput.style.paddingRight,
            resizeObserver: null
        };

        button.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (entry.isOpen) {
                closeEntry(entry);
            } else {
                openEntry(entry);
            }
        });

        // Bù padding-right để chữ không đè lên bubble
        applyInputPadding(entry);

        // Theo dõi kích thước ô input thay đổi
        if (typeof ResizeObserver !== 'undefined') {
            entry.resizeObserver = new ResizeObserver(() => {
                scheduleReposition();
            });
            entry.resizeObserver.observe(targetInput);
        }

        return entry;
    }

    function applyInputPadding(entry) {
        const el = entry.targetInput;
        const computed = window.getComputedStyle(el);
        const currentPadding = parseFloat(computed.paddingRight) || 0;
        if (currentPadding < MIN_INPUT_PADDING_RIGHT) {
            el.style.paddingRight = `${MIN_INPUT_PADDING_RIGHT}px`;
        }
    }

    // ---------------------------------------------------------
    // 3. Đóng / Mở Popover & Căn chỉnh tọa độ bám sát Viewport
    // ---------------------------------------------------------
    function openEntry(entry) {
        if (activeEntry && activeEntry !== entry) {
            closeEntry(activeEntry);
        }

        activeEntry = entry;
        entry.isOpen = true;
        entry.button.classList.add('ql-active');
        entry.button.setAttribute('aria-expanded', 'true');

        if (!entry.iframeLoaded) {
            entry.loader.classList.remove('ql-hidden');
            entry.iframe.src = POPUP_URL;
            entry.iframeLoaded = true;
        }

        entry.popover.classList.add('ql-open');
        positionEntry(entry);
    }

    function closeEntry(entry) {
        if (!entry || !entry.isOpen) return;
        entry.isOpen = false;
        entry.button.classList.remove('ql-active');
        entry.button.setAttribute('aria-expanded', 'false');
        entry.popover.classList.remove('ql-open');
        entry.popover.classList.remove('ql-open-above');
        if (activeEntry === entry) {
            activeEntry = null;
        }
    }

    function positionEntry(entry) {
        const el = entry.targetInput;
        if (!isElementVisible(el)) {
            entry.button.style.display = 'none';
            if (entry.isOpen) closeEntry(entry);
            return;
        }

        const rect = el.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        // Ẩn bubble nếu ô input bị cuộn ra ngoài viewport
        if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) {
            entry.button.style.display = 'none';
            if (entry.isOpen) closeEntry(entry);
            return;
        }

        entry.button.style.display = 'inline-flex';

        const bubbleTop = Math.round(rect.top + (rect.height - BUBBLE_SIZE) / 2);
        const bubbleLeft = Math.round(rect.right - BUBBLE_SIZE - BUBBLE_INSET_RIGHT);

        entry.button.style.top = `${bubbleTop}px`;
        entry.button.style.left = `${bubbleLeft}px`;

        if (!entry.isOpen) return;

        // Tính toán kích thước thực tế của popover trong viewport hiện tại
        const popW = Math.min(currentPopoverWidth, vw - VIEWPORT_MARGIN * 2);
        const popH = Math.min(currentPopoverHeight, vh - VIEWPORT_MARGIN * 2);
        entry.popover.style.width = `${popW}px`;
        entry.popover.style.height = `${popH}px`;

        const bubbleBottom = bubbleTop + BUBBLE_SIZE;
        const spaceBelow = vh - bubbleBottom - VIEWPORT_MARGIN - POPOVER_GAP;
        const spaceAbove = bubbleTop - VIEWPORT_MARGIN - POPOVER_GAP;

        let popTop;
        let openAbove = false;

        if (spaceBelow >= popH || spaceBelow >= spaceAbove) {
            // Mở xuống dưới
            popTop = Math.min(bubbleBottom + POPOVER_GAP, vh - popH - VIEWPORT_MARGIN);
            popTop = Math.max(VIEWPORT_MARGIN, popTop);
        } else {
            // Mở lên trên vì sát mép dưới
            openAbove = true;
            popTop = Math.max(VIEWPORT_MARGIN, bubbleTop - popH - POPOVER_GAP);
        }

        // Căn phải theo mép phải của bubble, tự kẹp để không tràn trái/phải
        const bubbleRight = bubbleLeft + BUBBLE_SIZE;
        let popLeft = bubbleRight - popW;
        if (popLeft < VIEWPORT_MARGIN) {
            popLeft = Math.min(bubbleLeft, vw - popW - VIEWPORT_MARGIN);
        }
        popLeft = Math.max(VIEWPORT_MARGIN, Math.min(popLeft, vw - popW - VIEWPORT_MARGIN));

        entry.popover.classList.toggle('ql-open-above', openAbove);
        entry.popover.style.top = `${Math.round(popTop)}px`;
        entry.popover.style.left = `${Math.round(popLeft)}px`;
    }

    function repositionAll() {
        rafId = null;
        for (const [targetInput, entry] of attachedTargets.entries()) {
            if (!targetInput.isConnected) {
                destroyEntry(targetInput, entry);
                continue;
            }
            positionEntry(entry);
        }
    }

    function scheduleReposition() {
        if (rafId !== null) return;
        rafId = window.requestAnimationFrame(repositionAll);
    }

    function destroyEntry(targetInput, entry) {
        if (entry.isOpen) closeEntry(entry);
        if (entry.resizeObserver) {
            entry.resizeObserver.disconnect();
        }
        if (entry.host && entry.host.isConnected) {
            entry.host.remove();
        }
        attachedTargets.delete(targetInput);
    }

    // ---------------------------------------------------------
    // 4. Quét Form Đăng nhập & MutationObserver cho SPA/ERP
    // ---------------------------------------------------------
    function scanLoginForms() {
        const passwordInputs = document.querySelectorAll('input[type="password"]');
        const activeTargetSet = new Set();

        passwordInputs.forEach((passInput) => {
            if (!isElementVisible(passInput)) return;
            const targetInput = findTargetInputForPassword(passInput);
            if (!targetInput || !isElementVisible(targetInput)) return;

            activeTargetSet.add(targetInput);

            if (!attachedTargets.has(targetInput)) {
                const entry = createShadowUI(targetInput);
                attachedTargets.set(targetInput, entry);
            }
        });

        // Dọn dẹp những bubble của input đã biến mất hoặc bị ẩn
        for (const [targetInput, entry] of attachedTargets.entries()) {
            if (!activeTargetSet.has(targetInput) || !targetInput.isConnected) {
                destroyEntry(targetInput, entry);
            }
        }

        scheduleReposition();
    }

    function scheduleScan() {
        if (scanTimer !== null) {
            clearTimeout(scanTimer);
        }
        scanTimer = setTimeout(() => {
            scanTimer = null;
            scanLoginForms();
        }, 180);
    }

    // ---------------------------------------------------------
    // 5. Lắng nghe sự kiện toàn cục
    // ---------------------------------------------------------
    // Đóng popover khi click ra ngoài vùng host bubble
    document.addEventListener(
        'pointerdown',
        (e) => {
            if (!activeEntry) return;
            const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
            if (e.target === activeEntry.host || path.includes(activeEntry.host)) {
                return;
            }
            closeEntry(activeEntry);
        },
        true
    );

    // Đóng popover khi nhấn Escape
    document.addEventListener(
        'keydown',
        (e) => {
            if (e.key === 'Escape' && activeEntry) {
                closeEntry(activeEntry);
            }
        },
        true
    );

    // Đóng hoặc thay đổi kích thước popover khi iframe popup.js gửi postMessage
    window.addEventListener('message', (event) => {
        if (event.origin !== EXTENSION_ORIGIN) return;
        if (event.data === 'CLOSE_QL_BUBBLE') {
            if (activeEntry) {
                closeEntry(activeEntry);
            }
            return;
        }
        if (event.data && typeof event.data === 'object' && event.data.type === 'RESIZE_QL_BUBBLE') {
            const nextWidth = Number(event.data.width);
            const nextHeight = Number(event.data.height);
            if (Number.isFinite(nextWidth) && nextWidth >= 320) {
                currentPopoverWidth = nextWidth;
            }
            if (Number.isFinite(nextHeight) && nextHeight >= 320) {
                currentPopoverHeight = nextHeight;
            }
            if (activeEntry && activeEntry.isOpen) {
                positionEntry(activeEntry);
            }
        }
    });

    // Cập nhật tọa độ khi cuộn trang (kể cả container cuộn bên trong) hoặc đổi kích thước cửa sổ
    window.addEventListener('scroll', scheduleReposition, { capture: true, passive: true });
    window.addEventListener('resize', scheduleReposition, { passive: true });

    // Theo dõi DOM thay đổi cho các trang SPA / ERP render động
    const observer = new MutationObserver((mutations) => {
        let shouldScan = false;
        for (const mutation of mutations) {
            // Bỏ qua mutation do chính host của chúng ta gây ra
            if (
                mutation.target instanceof Element &&
                mutation.target.hasAttribute('data-ql-bubble-host')
            ) {
                continue;
            }
            if (mutation.type === 'childList' || mutation.type === 'attributes') {
                shouldScan = true;
                break;
            }
        }
        if (shouldScan) {
            scheduleScan();
        }
    });

    const observeRoot = document.body || document.documentElement;
    if (observeRoot) {
        observer.observe(observeRoot, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['style', 'class', 'hidden', 'type', 'disabled']
        });
    }

    // Quét lần đầu
    scanLoginForms();
})();
