async function executeClearCache() {
    let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
        return chrome.scripting.executeScript({
            target: { tabId: tab.id },
            world: "MAIN",
            func: () => {
                try {
                    if (window.$ && typeof window.$.clearClientCache === 'function') {
                        window.$.clearClientCache();
                        if (typeof window.$.sessionVal0 === 'function') window.$.sessionVal0("$USERCONFIGDATA", null);
                        if (typeof window.$.invoke === 'function') {
                            window.$.invoke('ClearCacheServer', {}, null, 30000, function (v) {
                                window.location.reload(true);
                            });
                        } else {
                            window.location.reload(true);
                        }
                    } else {
                        const btn = document.getElementById("ClearCache");
                        if (btn) {
                            btn.click();
                            setTimeout(() => { window.location.reload(); }, 300);
                        } else {
                            window.location.reload();
                        }
                    }
                } catch (ex) {
                    console.error('Lỗi khi xóa Cache:', ex);
                }
            }
        });
    } else {
        throw new Error('Không thể chạy script trên trang này!');
    }
}

chrome.commands.onCommand.addListener(async (command) => {
    if (command === 'clear_cache') {
        try {
            await executeClearCache();
        } catch (err) {
            console.error("Lỗi script:", err);
        }
    } else if (command === 'open_icon_picker') {
        chrome.tabs.create({ url: chrome.runtime.getURL('icon_picker.html') });
    } else if (command === 'open_text_utility') {
        chrome.tabs.create({ url: chrome.runtime.getURL('text_utility.html') });
    }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'clear_cache') {
        executeClearCache()
            .then(() => sendResponse({ success: true }))
            .catch(err => sendResponse({ success: false, error: err.message }));
        return true; // Request async response
    }
    if (request.action === 'open_icon_picker') {
        chrome.tabs.create({ url: chrome.runtime.getURL('icon_picker.html') });
        sendResponse({ success: true });
        return true;
    }
    if (request.action === 'open_text_utility') {
        chrome.tabs.create({ url: chrome.runtime.getURL('text_utility.html') });
        sendResponse({ success: true });
        return true;
    }
});

// ==========================================
// Context Menu: "Add comment" & Templates
// ==========================================
function setupContextMenus() {
    chrome.contextMenus.removeAll(() => {
        // Menu cha
        chrome.contextMenus.create({
            id: "add_comment_root",
            title: "Add comment",
            contexts: ["editable"]
        });

        // 1. Danh mục
        chrome.contextMenus.create({
            id: "tpl_danh_muc",
            parentId: "add_comment_root",
            title: "Danh mục",
            contexts: ["editable"]
        });

        // 2. Chứng từ
        chrome.contextMenus.create({
            id: "tpl_chung_tu",
            parentId: "add_comment_root",
            title: "Chứng từ",
            contexts: ["editable"]
        });

        // 3. Report
        chrome.contextMenus.create({
            id: "tpl_report",
            parentId: "add_comment_root",
            title: "Report",
            contexts: ["editable"]
        });

        // 4. Arito Icon Picker
        chrome.contextMenus.create({
            id: "open_arito_icon_picker",
            title: "🎨 Arito Icon Picker",
            contexts: ["all"]
        });

        // 5. Text Utility
        chrome.contextMenus.create({
            id: "open_text_utility_tool",
            title: "🔧 Text Utility (Xử lý chuỗi)",
            contexts: ["all"]
        });
    });
}

// Khởi tạo menu khi cài đặt/cập nhật hoặc khởi động trình duyệt
chrome.runtime.onInstalled.addListener(() => {
    setupContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
    setupContextMenus();
});

// Xử lý khi người dùng chọn template hoặc công cụ từ context menu
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'open_arito_icon_picker') {
        chrome.tabs.create({ url: chrome.runtime.getURL('icon_picker.html') });
        return;
    }
    if (info.menuItemId === 'open_text_utility_tool') {
        chrome.tabs.create({ url: chrome.runtime.getURL('text_utility.html') });
        return;
    }

    const validTemplates = ['tpl_danh_muc', 'tpl_chung_tu', 'tpl_report'];
    if (validTemplates.includes(info.menuItemId) && tab && tab.id) {
        chrome.tabs.sendMessage(tab.id, {
            action: "OPEN_COMMENT_TEMPLATE_MODAL",
            templateId: info.menuItemId
        }).catch(err => {
            console.warn("Không thể gửi thông điệp tới content script (trang có thể cần F5 tải lại):", err);
        });
    }
});
