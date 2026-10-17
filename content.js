// File chạy ngầm trên tất cả các trang tải xong để kiểm tra cơ chế tự động Đăng nhập lại (Step 3)

function checkAndAutoLogin() {
    chrome.storage.local.get(['autoLogin'], (result) => {
        // Nếu không có yêu cầu đăng nhập tự động thì bỏ qua
        if (!result.autoLogin) return;

        const { username, password, timestamp } = result.autoLogin;
        const now = new Date().getTime();

        // Kiểm tra quá hạn: quá 2 phút (120000ms) tính từ lúc nhấn Nút Đăng xuất thì xóa bỏ cờ (tránh dính flag auto liên tục)
        if (now - timestamp > 120000) {
            chrome.storage.local.remove('autoLogin');
            return;
        }

        // Thực hiện Cố gắng tìm và điền form
        const isFilled = autoFillAndLogin(username, password);

        // Nếu điền và submit thành công, xóa cờ để kết thúc chu trình "Đăng xuất & Đăng nhập lại"
        if (isFilled) {
            chrome.storage.local.remove('autoLogin');
        }
    });
}

function autoFillAndLogin(username, password) {
    // 1. Tìm ô Username / Email 
    const userSelectors = [
        'input[type="text"][name*="user" i]', 'input[type="text"][name*="email" i]', 'input[type="text"][id*="user" i]',
        'input[type="email"]', 'input[id*="email" i]', 'input[formcontrolname*="user" i]', 'input[formcontrolname*="email" i]',
        'input[placeholder*="email" i]', 'input[placeholder*="user" i]', 'input[placeholder*="tài khoản" i]', 'input[type="text"]'
    ];
    let userField = null;
    for (let sel of userSelectors) {
        let field = document.querySelector(sel);
        if (field && field.offsetParent !== null) { // Chỉ lấy thẻ thấy được
            userField = field;
            break;
        }
    }

    // 2. Tìm ô Password
    const passSelectors = ['input[type="password"]'];
    let passField = null;
    for (let sel of passSelectors) {
        let field = document.querySelector(sel);
        if (field && field.offsetParent !== null) {
            passField = field;
            break;
        }
    }

    // ⛔ Nếu không thấy ô nào, trả về false để lần sau (những timeout sau) sẽ thử tìm lại
    if (!userField && !passField) return false;

    // Cùng chung mã gán Event giống popup.js
    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;

    if (userField && username) {
        nativeInputValueSetter.call(userField, username);
        userField.dispatchEvent(new Event('input', { bubbles: true }));
        userField.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (passField && password) {
        nativeInputValueSetter.call(passField, password);
        passField.dispatchEvent(new Event('input', { bubbles: true }));
        passField.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // 3. Tìm và click nút Submit
    setTimeout(() => {
        let submitBtn = null;
        const btnSelectors = ['button[type="submit"]', 'input[type="submit"]', '[id*="login" i]', '[class*="login" i]', 'button[id*="submit" i]'];

        for (let sel of btnSelectors) {
            let el = document.querySelector(sel);
            if (el && el.offsetParent !== null && (el.tagName === 'BUTTON' || el.tagName === 'INPUT')) {
                submitBtn = el;
                break;
            }
        }

        if (!submitBtn) {
            const allButtons = Array.from(document.querySelectorAll('button'));
            submitBtn = allButtons.find(b => {
                if (b.offsetParent === null) return false;
                const text = b.textContent.toLowerCase().trim();
                return text.includes('log in') || text.includes('login') || text.includes('đăng nhập') || text.includes('sign in');
            });
        }

        if (submitBtn) {
            submitBtn.click();
        } else if (passField && passField.form) {
            const event = new Event('submit', { cancelable: true, bubbles: true });
            passField.form.dispatchEvent(event);
        }
    }, 500);

    // Trả về true báo hiệu đã tìm được trang login và điền thông tin
    return true;
}

// ----------------------------------------------------
// Cơ chế Listener / Polling chờ load React/Angular DOM
// ----------------------------------------------------

// Lần 1: Chạy hàm ngay khi script được nhúng
checkAndAutoLogin();
setTimeout(checkAndAutoLogin, 2500);

const hideFabButton = () => {
  // Kiểm tra nếu style đã tồn tại thì không thêm nữa
  if (document.getElementById('hide-sh-fab-style')) return;

  const style = document.createElement('style');
  style.id = 'hide-sh-fab-style';
  style.textContent = '.sh-fab { display: none !important; }';
  
  // Đảm bảo document.head hoặc document.documentElement tồn tại
  (document.head || document.documentElement).appendChild(style);
};

// Chạy ngay lập tức
hideFabButton();

// Dự phòng nếu DOM chưa sẵn sàng
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', hideFabButton);
}

// =========================================================================
// TÍNH NĂNG: "ADD COMMENT" - DYNAMIC TEMPLATE INJECTION & SHADOW DOM MODAL
// =========================================================================

// 1. Cấu hình Templates mẫu
const COMMENT_TEMPLATES = {
    tpl_danh_muc: {
        title: "Danh mục",
        template: `1. Scripts
sysmenu where id = '[$menu_id]'
2. Tables
Thêm mới table: [$table]
3. Files
Filter: [$controller]
Dir: [$controller]
Grid: [$controller]
Lookup: [$controller]`
    },
    tpl_chung_tu: {
        title: "Chứng từ",
        template: `1: Scripts
sysmenu where id = '[$menu_id]'
dmct where ma_ct = '[$voucherCode]'
dmngv where ma_ct = '[$voucherCode]'
dmgd where ma_ct = '[$voucherCode]'
voucherpostinginfo where ma_ct = '[$voucherCode]'
2: Thêm mới table: [$table]
3: Files
Filter: [$controller]
Dir: [$controller]
Grid: [$controller]
Lookup: [$controller]`
    },
    tpl_report: {
        title: "Report",
        template: `1. Scripts:
sysmenu where id = '[$menu_id]'
sysreportmaubc where controller = '[$controller]'
sysreportpivot where controller = '[$controller]'

stored procedure: [$stored procedure]

2. Files
Filter: [$controller]
Grid: [$controller]
Report: [$controller]`
    }
};

// 2. Theo dõi element editable được tương tác gần nhất
let lastActiveEditableElement = null;

document.addEventListener('contextmenu', (event) => {
    lastActiveEditableElement = event.target;
}, true);

document.addEventListener('focusin', (event) => {
    if (isElementEditable(event.target)) {
        lastActiveEditableElement = event.target;
    }
}, true);

function isElementEditable(el) {
    if (!el) return false;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        const type = (el.type || 'text').toLowerCase();
        const nonTextTypes = ['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'];
        return !nonTextTypes.includes(type) && !el.disabled && !el.readOnly;
    }
    return el.isContentEditable || el.getAttribute('contenteditable') === 'true' || (el.closest && el.closest('[contenteditable="true"]') !== null);
}

function resolveTargetElement(target) {
    let el = target || lastActiveEditableElement || document.activeElement;
    if (!el) return null;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return el;
    if (el.isContentEditable) return el;
    const editableClosest = el.closest ? el.closest('[contenteditable="true"]') : null;
    if (editableClosest) return editableClosest;
    if (isElementEditable(document.activeElement)) return document.activeElement;
    return el;
}

// 3. Phân tích biến động: Tìm danh sách các biến duy nhất [$tên_biến]
function extractUniquePlaceholders(templateText) {
    const regex = /\[\$([^\]]+)\]/g;
    const placeholders = [];
    let match;
    while ((match = regex.exec(templateText)) !== null) {
        const name = match[1].trim();
        if (name && !placeholders.includes(name)) {
            placeholders.push(name);
        }
    }
    return placeholders;
}

// 4. Thay thế placeholders bằng giá trị người dùng nhập
function replacePlaceholders(templateText, values) {
    return templateText.replace(/\[\$([^\]]+)\]/g, (match, p1) => {
        const key = p1.trim();
        return values[key] !== undefined ? values[key] : match;
    });
}

// 5. Chèn text vào ô nhập liệu (Tương thích React/Angular/Vue & ContentEditable)
function insertTextIntoElement(targetEl, text) {
    const el = resolveTargetElement(targetEl);
    if (!el) {
        console.warn("[QuickLogin] Không tìm thấy ô nhập liệu, thử copy vào Clipboard.");
        navigator.clipboard?.writeText(text).catch(() => {});
        return false;
    }

    el.focus();

    // Bước 1: Thử dùng document.execCommand('insertText') để tương thích Undo/Redo & Synthetic Events
    let executed = false;
    try {
        executed = document.execCommand('insertText', false, text);
    } catch (e) {
        executed = false;
    }

    if (executed) {
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }

    // Bước 2: Fallback cho <textarea> và <input>
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        const start = el.selectionStart ?? el.value.length;
        const end = el.selectionEnd ?? el.value.length;
        const currentVal = el.value || '';
        const newVal = currentVal.substring(0, start) + text + currentVal.substring(end);

        // Native value setter để kích hoạt event listener nội bộ của React 16+
        const proto = el.tagName === 'INPUT' ? window.HTMLInputElement.prototype : window.HTMLTextAreaElement.prototype;
        const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (nativeSetter) {
            nativeSetter.call(el, newVal);
        } else {
            el.value = newVal;
        }

        const newPos = start + text.length;
        if (typeof el.setSelectionRange === 'function') {
            el.setSelectionRange(newPos, newPos);
        }

        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }

    // Bước 3: Fallback cho element ContentEditable
    const contentEditableTarget = el.isContentEditable ? el : (el.closest ? el.closest('[contenteditable="true"]') : null);
    if (contentEditableTarget) {
        contentEditableTarget.focus();
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            const textNode = document.createTextNode(text);
            range.insertNode(textNode);
            range.setStartAfter(textNode);
            range.setEndAfter(textNode);
            sel.removeAllRanges();
            sel.addRange(range);
        } else {
            contentEditableTarget.innerText += text;
        }
        contentEditableTarget.dispatchEvent(new Event('input', { bubbles: true }));
        contentEditableTarget.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
    }

    return false;
}

// 6. Tạo Modal Dialog nhập liệu dùng Shadow DOM (cách ly CSS 100%)
function openTemplateInputDialog(templateConfig, targetElement) {
    // Xóa dialog cũ nếu còn tồn tại trên DOM
    const existingHost = document.getElementById('quick-comment-template-modal-host');
    if (existingHost) {
        existingHost.remove();
    }

    const placeholders = extractUniquePlaceholders(templateConfig.template);

    // Nếu template không có biến nào, chèn trực tiếp không cần mở modal
    if (placeholders.length === 0) {
        insertTextIntoElement(targetElement, templateConfig.template);
        return;
    }

    const host = document.createElement('div');
    host.id = 'quick-comment-template-modal-host';
    document.body.appendChild(host);

    const shadowRoot = host.attachShadow({ mode: 'open' });

    shadowRoot.innerHTML = `
        <style>
            :host {
                all: initial;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            }
            .qc-overlay {
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                background: rgba(15, 23, 42, 0.55);
                backdrop-filter: blur(4px);
                z-index: 2147483647;
                display: flex;
                align-items: center;
                justify-content: center;
                animation: qc-fade-in 0.18s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes qc-fade-in {
                from { opacity: 0; }
                to { opacity: 1; }
            }
            @keyframes qc-scale-up {
                from { opacity: 0; transform: scale(0.94) translateY(6px); }
                to { opacity: 1; transform: scale(1) translateY(0); }
            }
            .qc-modal {
                background: #ffffff;
                border-radius: 12px;
                box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.18), 0 10px 10px -5px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.06);
                width: 450px;
                max-width: 90vw;
                max-height: 85vh;
                display: flex;
                flex-direction: column;
                overflow: hidden;
                animation: qc-scale-up 0.22s cubic-bezier(0.16, 1, 0.3, 1);
            }
            .qc-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 16px 20px;
                border-bottom: 1px solid #e2e8f0;
                background: #f8fafc;
            }
            .qc-title-box {
                display: flex;
                align-items: center;
                gap: 8px;
            }
            .qc-icon {
                font-size: 18px;
            }
            .qc-title {
                font-size: 15px;
                font-weight: 600;
                color: #0f172a;
                margin: 0;
            }
            .qc-close-btn {
                background: none;
                border: none;
                cursor: pointer;
                color: #94a3b8;
                font-size: 18px;
                padding: 4px 6px;
                border-radius: 6px;
                line-height: 1;
                transition: all 0.15s;
            }
            .qc-close-btn:hover {
                color: #1e293b;
                background: #e2e8f0;
            }
            .qc-body {
                padding: 20px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 14px;
            }
            .qc-field {
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .qc-label {
                font-size: 13px;
                font-weight: 600;
                color: #334155;
            }
            .qc-label code {
                font-size: 11px;
                background: #f1f5f9;
                color: #2563eb;
                padding: 2px 6px;
                border-radius: 4px;
                margin-left: 4px;
                font-family: Consolas, monospace;
            }
            .qc-input {
                width: 100%;
                box-sizing: border-box;
                padding: 9px 12px;
                font-size: 14px;
                border: 1px solid #cbd5e1;
                border-radius: 8px;
                outline: none;
                transition: border-color 0.15s, box-shadow 0.15s;
                background: #ffffff;
                color: #0f172a;
            }
            .qc-input:focus {
                border-color: #3b82f6;
                box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.2);
            }
            .qc-footer {
                padding: 14px 20px;
                border-top: 1px solid #e2e8f0;
                background: #f8fafc;
                display: flex;
                justify-content: flex-end;
                gap: 10px;
            }
            .qc-btn {
                padding: 9px 16px;
                font-size: 13px;
                font-weight: 600;
                border-radius: 8px;
                cursor: pointer;
                border: none;
                transition: all 0.15s;
                display: inline-flex;
                align-items: center;
                gap: 6px;
            }
            .qc-btn-cancel {
                background: #ffffff;
                color: #475569;
                border: 1px solid #cbd5e1;
            }
            .qc-btn-cancel:hover {
                background: #f1f5f9;
                color: #1e293b;
            }
            .qc-btn-submit {
                background: #2563eb;
                color: #ffffff;
            }
            .qc-btn-submit:hover {
                background: #1d4ed8;
                box-shadow: 0 2px 4px rgba(37, 99, 235, 0.3);
            }
        </style>
        <div class="qc-overlay" id="qcOverlay">
            <div class="qc-modal" role="dialog" aria-modal="true">
                <div class="qc-header">
                    <div class="qc-title-box">
                        <span class="qc-icon">📝</span>
                        <h4 class="qc-title">Nhập thông tin [${templateConfig.title}]</h4>
                    </div>
                    <button type="button" class="qc-close-btn" id="qcCloseBtn" title="Đóng (Esc)">✕</button>
                </div>
                <form id="qcForm">
                    <div class="qc-body">
                        ${placeholders.map((name, idx) => `
                            <div class="qc-field">
                                <label class="qc-label" for="qc_input_${idx}">
                                    ${name} <code>[$${name}]</code>
                                </label>
                                <input 
                                    type="text" 
                                    class="qc-input" 
                                    id="qc_input_${idx}" 
                                    data-key="${name}" 
                                    placeholder="Nhập ${name}..." 
                                    autocomplete="off"
                                />
                            </div>
                        `).join('')}
                    </div>
                    <div class="qc-footer">
                        <button type="button" class="qc-btn qc-btn-cancel" id="qcCancelBtn">Hủy</button>
                        <button type="submit" class="qc-btn qc-btn-submit" id="qcSubmitBtn">Xác nhận</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    const overlay = shadowRoot.getElementById('qcOverlay');
    const form = shadowRoot.getElementById('qcForm');
    const closeBtn = shadowRoot.getElementById('qcCloseBtn');
    const cancelBtn = shadowRoot.getElementById('qcCancelBtn');
    const inputs = shadowRoot.querySelectorAll('.qc-input');

    const closeModal = () => {
        document.removeEventListener('keydown', handleKeyDown);
        host.remove();
    };

    // Đóng khi click ngoài backdrop
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            closeModal();
        }
    });

    closeBtn.addEventListener('click', closeModal);
    cancelBtn.addEventListener('click', closeModal);

    // Xử lý phím Esc để đóng modal
    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            closeModal();
        }
    };
    document.addEventListener('keydown', handleKeyDown);

    // Xử lý Submit
    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const values = {};
        inputs.forEach(input => {
            const key = input.getAttribute('data-key');
            values[key] = input.value.trim();
        });

        const finalContent = replacePlaceholders(templateConfig.template, values);
        closeModal();

        // Chèn nội dung kết quả vào ô nhập liệu
        insertTextIntoElement(targetElement, finalContent);
    });

    // Tự động focus vào ô input đầu tiên
    setTimeout(() => {
        const firstInput = shadowRoot.querySelector('.qc-input');
        if (firstInput) firstInput.focus();
    }, 60);
}

// 7. Nhận thông điệp từ background script khi click Context Menu
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'OPEN_COMMENT_TEMPLATE_MODAL') {
        const templateConfig = COMMENT_TEMPLATES[request.templateId];
        if (templateConfig) {
            const targetEl = resolveTargetElement(lastActiveEditableElement);
            openTemplateInputDialog(templateConfig, targetEl);
            sendResponse({ success: true });
        } else {
            sendResponse({ success: false, error: 'Template not found' });
        }
    }
    return true;
});