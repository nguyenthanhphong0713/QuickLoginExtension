document.addEventListener('DOMContentLoaded', () => {
    const loginBtn = document.getElementById('loginBtn');
    const logoutBtn = document.getElementById('logoutBtn');
    const accountSelect = document.getElementById('accountSelect');
    const statusDiv = document.getElementById('status');
    const clearCacheBtn = document.getElementById('clearCacheBtn');

    const toggleAddBtn = document.getElementById('toggleAddBtn');
    const addAccountSection = document.getElementById('addAccountSection');
    const saveAccountBtn = document.getElementById('saveAccountBtn');
    const deleteAccountBtn = document.getElementById('deleteAccountBtn');
    const editAccountBtn = document.getElementById('editAccountBtn');
    const resetConfigBtn = document.getElementById('resetConfigBtn');
    const exportConfigBtn = document.getElementById('exportConfigBtn');

    // Các field thêm mới
    const newName = document.getElementById('newName');
    const newUsername = document.getElementById('newUsername');
    const newPassword = document.getElementById('newPassword');
    const togglePasswordBtn = document.getElementById('togglePasswordBtn');

    let accounts = [];
    let editingIndex = -1;
    const ENCRYPTION_SECRET = 'QL_SWITCHER_SECURE_KEY_2026'; // Khóa bí mật (bạn có thể thay đổi)

    // Hàm mã hóa
    function encryptPassword(password) {
        if (!password) return '';
        try {
            return CryptoJS.AES.encrypt(password, ENCRYPTION_SECRET).toString();
        } catch (e) {
            console.error('Lỗi mã hóa:', e);
            return password; // Fallback nếu thư viện lỗi
        }
    }

    // Hàm giải mã
    function decryptPassword(encryptedPassword) {
        if (!encryptedPassword) return '';
        try {
            // Kiểm tra xem chuỗi có phải là chuỗi đã mã hóa hay không (thường bắt đầu bằng U2Fsd)
            if (encryptedPassword.startsWith('U2Fsd')) {
                const bytes = CryptoJS.AES.decrypt(encryptedPassword, ENCRYPTION_SECRET);
                return bytes.toString(CryptoJS.enc.Utf8);
            }
            return encryptedPassword; // Trả về nguyên gốc nếu là password cũ (chưa mã hóa)
        } catch (e) {
            console.error('Lỗi giải mã:', e);
            return encryptedPassword;
        }
    }

    // Load danh sách: Ưu tiên bộ nhớ Storage của Chrome. Nếu trống, tải từ config.json.
    function loadAccounts(forceLoadFromJson = false) {
        if (forceLoadFromJson) {
            loadFromJSONFile();
        } else {
            chrome.storage.local.get(['savedAccounts'], (result) => {
                if (result.savedAccounts && result.savedAccounts.length > 0) {
                    accounts = result.savedAccounts;
                    renderSelect();
                } else {
                    loadFromJSONFile();
                }
            });
        }
    }

    function loadFromJSONFile() {
        fetch(chrome.runtime.getURL('config.json') + '?t=' + new Date().getTime())
            .then(res => res.json())
            .then(data => {
                if (data && data.length > 0) {
                    accounts = data;
                } else {
                    accounts = [];
                }
                saveAccountsToStorage(); // Cập nhật JSON gốc vào Storage
            })
            .catch(err => {
                console.error(err);
                accounts = [];
                renderSelect();
            });
    }

    function renderSelect() {
        accountSelect.innerHTML = '';
        if (accounts.length === 0) {
            accountSelect.innerHTML = '<option value="">-- Chưa có tài khoản --</option>';
            return;
        }

        accounts.forEach((acc, index) => {
            const option = document.createElement('option');
            option.value = index;
            option.textContent = `${acc.user} - ${acc.name}`;
            accountSelect.appendChild(option);
        });
    }

    function saveAccountsToStorage() {
        // Tạo một bản sao chép array và mã hóa mật khẩu trước khi lưu
        const safeAccounts = accounts.map(acc => {
            return {
                name: acc.name,
                user: acc.user,
                // Chỉ mã hóa nếu chưa được mã hóa
                pass: acc.pass.startsWith('U2Fsd') ? acc.pass : encryptPassword(acc.pass)
            };
        });

        chrome.storage.local.set({ savedAccounts: safeAccounts }, () => {
            renderSelect();
        });
    }

    function showStatus(msg, isError = false) {
        statusDiv.textContent = msg;
        if (isError) {
            statusDiv.classList.add('error');
        } else {
            statusDiv.classList.remove('error');
        }
        setTimeout(() => { statusDiv.textContent = ''; }, 3000);
    }

    function getSelectedAccount() {
        const selectedIndex = accountSelect.value;
        if (selectedIndex === "") return null;
        return accounts[selectedIndex];
    }

    // Khởi tạo
    loadAccounts();

    // Tự động kiểm tra và hiển thị User đang đăng nhập trên trang hiện tại
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                world: "MAIN",
                func: () => {
                    try {
                        if (window.$ && window.$.userinfo && typeof window.$.userinfo.val === 'function') {
                            return window.$.userinfo.val("user_id") + " - " + window.$.userinfo.val("username") + " - " + window.$.userinfo.val("nickname");
                        }
                    } catch (e) { }
                    return null;
                }
            }).then((results) => {
                const userId = results && results[0] && results[0].result;
                const titleEl = document.getElementById('mainTitle');
                if (userId && titleEl) {
                    titleEl.innerHTML = `Logged in: <strong style="color: #03045e; background: #e3f2fd; padding: 2px 6px; border-radius: 4px; margin-left: 2px;">${userId}</strong>`;
                }
            }).catch(e => console.error("Không thể lấy user hiện tại: ", e));
        }
    });

    // Sự kiện Ẩn/Hiện form thêm mới
    toggleAddBtn.addEventListener('click', () => {
        if (addAccountSection.style.display === 'flex') {
            addAccountSection.style.display = 'none';
        } else {
            editingIndex = -1;
            newName.value = '';
            newUsername.value = '';
            newPassword.value = '';
            newPassword.type = 'password';
            togglePasswordBtn.textContent = '👁️';
            saveAccountBtn.textContent = 'Lưu tài khoản';
            addAccountSection.querySelector('h4').textContent = 'Thêm tài khoản mới';
            addAccountSection.style.display = 'flex';
        }
    });

    // Sự kiện Cập nhật tài khoản
    editAccountBtn.addEventListener('click', () => {
        const selectedIndex = accountSelect.value;
        if (selectedIndex === "") return;

        const acc = accounts[selectedIndex];
        newName.value = acc.name;
        newUsername.value = acc.user;
        newPassword.value = decryptPassword(acc.pass); // Giải mã để hiển thị
        newPassword.type = 'password';
        togglePasswordBtn.textContent = '👁️';

        editingIndex = selectedIndex;
        addAccountSection.style.display = 'flex';
        saveAccountBtn.textContent = 'Cập nhật tài khoản';
        addAccountSection.querySelector('h4').textContent = 'Sửa thông tin tài khoản';
    });

    // Sự kiện Ẩn/hiện mật khẩu
    togglePasswordBtn.addEventListener('click', () => {
        if (newPassword.type === 'password') {
            newPassword.type = 'text';
            togglePasswordBtn.textContent = '👓';
            togglePasswordBtn.title = 'Ẩn mật khẩu';
        } else {
            newPassword.type = 'password';
            togglePasswordBtn.textContent = '👁️';
            togglePasswordBtn.title = 'Hiện mật khẩu';
        }
    });

    // Sự kiện Thêm/Sửa tài khoản
    saveAccountBtn.addEventListener('click', () => {
        const name = newName.value.trim();
        const user = newUsername.value.trim();
        const pass = newPassword.value;

        if (!name || !user || !pass) {
            showStatus('Vui lòng nhập đủ thông tin!', true);
            return;
        }

        let targetIndex;
        if (editingIndex > -1) {
            accounts[editingIndex] = { name, user, pass: encryptPassword(pass) };
            showStatus('Đã cập nhật!');
            targetIndex = editingIndex;

            editingIndex = -1;
            saveAccountBtn.textContent = 'Lưu tài khoản';
            addAccountSection.querySelector('h4').textContent = 'Thêm tài khoản mới';
        } else {
            accounts.push({ name, user, pass: encryptPassword(pass) });
            showStatus('Đã thêm thành công!');
            targetIndex = accounts.length - 1;
        }

        saveAccountsToStorage();

        newName.value = '';
        newUsername.value = '';
        newPassword.value = '';
        addAccountSection.style.display = 'none';

        setTimeout(() => {
            accountSelect.value = targetIndex;
        }, 100);
    });

    // Reset lại cấu hình từ file
    resetConfigBtn.addEventListener('click', () => {
        if (confirm("Thao tác này sẽ xóa các tài khoản bạn đã thêm trên giao diện, và quay về sử dụng danh sách mẫu trong file config.json. Bạn có chắc không?")) {
            loadAccounts(true);
            showStatus('Đã nạp lại từ config.json!');
            addAccountSection.style.display = 'none';
        }
    });

    // Sự kiện Xuất dữ liệu ra file config.json
    exportConfigBtn.addEventListener('click', () => {
        if (accounts.length === 0) {
            showStatus('Không có tài khoản nào để xuất!', true);
            return;
        }

        // Convert danh sách (mảng dictionary) sang chuỗi JSON đẹp (có indent 2 space)
        const jsonString = JSON.stringify(accounts, null, 2);

        // Tạo một blob ảo trong RAM trình duyệt để cho phép Download mà không chạm vào ổ cứng người dùng (Bảo mật Chrome Policy)
        const blob = new Blob([jsonString], { type: "application/json" });
        const url = URL.createObjectURL(blob);

        // Tạo một thẻ link (a) ảo và trigger hành động click Tải xuống
        const a = document.createElement("a");
        a.href = url;
        a.download = "config.json"; // Tên file mặc định
        document.body.appendChild(a);
        a.click();

        // Xóa dấu vết bộ nhớ
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 0);

        showStatus('Đã xuất file config.json thành công!');
    });

    // Sự kiện Xóa tài khoản
    deleteAccountBtn.addEventListener('click', () => {
        const selectedIndex = accountSelect.value;
        if (selectedIndex === "") return;

        const acc = accounts[selectedIndex];
        if (confirm(`Bạn có chắc muốn xóa: ${acc.user}?`)) {
            accounts.splice(selectedIndex, 1);
            saveAccountsToStorage();
            showStatus('Đã xóa!');
        }
    });

    // Hàm Điền & Đăng nhập
    loginBtn.addEventListener('click', async () => {
        const acc = getSelectedAccount();
        if (!acc) {
            showStatus('Vui lòng chọn tài khoản!', true);
            return;
        }

        const realPassword = decryptPassword(acc.pass);

        let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: fillAndLogin,
                args: [acc.user, realPassword]
            }).then(() => {
                showStatus('Đã điền thông tin form!');
            }).catch(err => {
                showStatus('Lỗi: ' + err.message, true);
            });
        }
    });

    // Hàm Đăng xuất và Đăng nhập lại
    logoutBtn.addEventListener('click', async () => {
        const acc = getSelectedAccount();
        if (!acc) {
            showStatus('Vui lòng chọn tài khoản!', true);
            return;
        }

        const realPassword = decryptPassword(acc.pass);

        await chrome.storage.local.set({
            autoLogin: {
                username: acc.user,
                password: realPassword, // Truyền nguyên mật khẩu đã giải mã để auto-login (cái này bị clear sau khi dùng)
                timestamp: new Date().getTime()
            }
        });

        let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                world: "MAIN",
                func: triggerLogout
            }).then((results) => {
                const isSuccess = results && results[0] && results[0].result;
                if (isSuccess) {
                    showStatus('Đang đăng xuất...');
                } else {
                    showStatus('Sẽ tự động đăng nhập khi phát hiện form!', false);
                }
            });
        }
    });

    // 3. Hàm xóa Cache (Tích hợp từ AritoRefreshCache)
    if (clearCacheBtn) {
        clearCacheBtn.addEventListener('click', () => {
            chrome.runtime.sendMessage({ action: 'clear_cache' }, (response) => {
                if (chrome.runtime.lastError) {
                    showStatus('Lỗi: ' + chrome.runtime.lastError.message, true);
                } else if (!response || !response.success) {
                    showStatus('Lỗi: ' + (response ? response.error : 'Không thể xóa cache'), true);
                } else {
                    showStatus('Đã kích hoạt xóa Cache & Reload!');
                }
            });
        });
    }

});

function fillAndLogin(username, password) {
    const userSelectors = [
        'input[type="text"][name*="user" i]', 'input[type="text"][name*="email" i]', 'input[type="text"][id*="user" i]',
        'input[type="email"]', 'input[id*="email" i]', 'input[formcontrolname*="user" i]', 'input[formcontrolname*="email" i]',
        'input[placeholder*="email" i]', 'input[placeholder*="user" i]', 'input[placeholder*="tài khoản" i]', 'input[type="text"]'
    ];
    let userField = null;
    for (let sel of userSelectors) {
        let fields = document.querySelectorAll(sel);
        for (let field of fields) {
            if (field && field.offsetParent !== null) {
                userField = field; break;
            }
        }
        if (userField) break;
    }

    const passSelectors = ['input[type="password"]'];
    let passField = null;
    for (let sel of passSelectors) {
        let fields = document.querySelectorAll(sel);
        for (let field of fields) {
            if (field && field.offsetParent !== null) {
                passField = field; break;
            }
        }
        if (passField) break;
    }

    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;

    if (userField && username) {
        if (nativeInputValueSetter) {
            nativeInputValueSetter.call(userField, username);
        } else {
            userField.value = username;
        }
        userField.dispatchEvent(new Event('input', { bubbles: true }));
        userField.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (passField && password) {
        if (nativeInputValueSetter) {
            nativeInputValueSetter.call(passField, password);
        } else {
            passField.value = password;
        }
        passField.dispatchEvent(new Event('input', { bubbles: true }));
        passField.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (userField || passField) {
        setTimeout(() => {
            let submitBtn = null;
            const btnSelectors = ['button[type="submit"]', 'input[type="submit"]', '[id*="login" i]:not(input[type="text"])', '[class*="login" i]', 'button[id*="submit" i]'];

            for (let sel of btnSelectors) {
                let fields = document.querySelectorAll(sel);
                for (let el of fields) {
                    if (el && el.offsetParent !== null && (el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.tagName === 'A')) {
                        submitBtn = el; break;
                    }
                }
                if (submitBtn) break;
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
        }, 300);
    }
}

async function triggerLogout() {
    try {
        if (window.$ && typeof window.$.invoke === 'function') {
            window.$.invoke('Logout', {}, window, 30000, function (v) {
                if (typeof window.$.clearClientCache === 'function') window.$.clearClientCache();
                if (typeof window.$.clearUserinfo === 'function') window.$.clearUserinfo();
                if (window.$.defaultLogoutPage) window.location = window.$.defaultLogoutPage();
                else window.location = "login";
            });
            return true;
        }
    } catch (e) {
        console.error('Logout error:', e);
    }

    const dropdownBtn = document.querySelector('.navbar-login');
    if (dropdownBtn) {
        dropdownBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
        dropdownBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
        dropdownBtn.click();

        await new Promise(resolve => setTimeout(resolve, 800));
    }

    let logoutBtn = null;
    const selectors = ['.logout-text', 'a[href*="logout" i]', 'a[href*="log-out" i]', 'a[href*="signout" i]', 'a[href*="sign-out" i]', '[id*="logout" i]', '[class*="logout" i]'];

    for (let sel of selectors) {
        let fields = document.querySelectorAll(sel);
        for (let el of fields) {
            if (el && (el.offsetParent !== null || sel === '.logout-text')) {
                logoutBtn = el; break;
            }
        }
        if (logoutBtn) break;
    }

    if (!logoutBtn) {
        const elements = Array.from(document.querySelectorAll('a, button, div, span, li'));
        logoutBtn = elements.find(el => {
            if (el.offsetParent === null) return false;
            const text = el.textContent.toLowerCase().trim();
            return (text === 'logout' || text === 'đăng xuất' || text === 'sign out' || text === 'thoát') && el.children.length === 0;
        });
    }

    if (logoutBtn) {
        logoutBtn.click();
        return true;
    }
    return false;
}
