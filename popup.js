document.addEventListener('DOMContentLoaded', () => {
    // Các phần tử DOM
    const accountListContainer = document.getElementById('accountListContainer');
    const emptyState = document.getElementById('emptyState');
    const searchInput = document.getElementById('searchInput');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    const sessionBar = document.getElementById('sessionBar');
    const mainTitle = document.getElementById('mainTitle');
    const statusDiv = document.getElementById('status');
    const accountCountLabel = document.getElementById('accountCountLabel');

    // Nút chức năng thanh công cụ & Header
    const switchUserBtn = document.getElementById('switchUserBtn');
    const clearCacheBtn = document.getElementById('clearCacheBtn');
    const openIconPickerBtn = document.getElementById('openIconPickerBtn');
    const openTextUtilityBtn = document.getElementById('openTextUtilityBtn');
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeMoonIcon = document.getElementById('themeMoonIcon');
    const themeSunIcon = document.getElementById('themeSunIcon');
    const openAddAccountBtn = document.getElementById('openAddAccountBtn');
    const toggleAddBtn = document.getElementById('toggleAddBtn');

    // Modal Sheet Thêm / Sửa
    const accountModalOverlay = document.getElementById('accountModalOverlay');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const cancelModalBtn = document.getElementById('cancelModalBtn');
    const modalTitle = document.getElementById('modalTitle');
    const saveAccountBtn = document.getElementById('saveAccountBtn');
    const resetConfigBtn = document.getElementById('resetConfigBtn');
    const exportConfigBtn = document.getElementById('exportConfigBtn');

    // Avatar upload elements
    const avatarPreviewWrap = document.getElementById('avatarPreviewWrap');
    const modalAvatarPreview = document.getElementById('modalAvatarPreview');
    const modalAvatarChar = document.getElementById('modalAvatarChar');
    const modalAvatarImg = document.getElementById('modalAvatarImg');
    const btnChooseImage = document.getElementById('btnChooseImage');
    const btnRemoveAvatar = document.getElementById('btnRemoveAvatar');
    const avatarFileInput = document.getElementById('avatarFileInput');

    // Form inputs
    const newName = document.getElementById('newName');
    const newUsername = document.getElementById('newUsername');
    const newPassword = document.getElementById('newPassword');
    const togglePasswordBtn = document.getElementById('togglePasswordBtn');
    const envOptions = document.querySelectorAll('.env-option');

    // Biến trạng thái
    let accounts = [];
    let editingIndex = -1;
    let selectedAccountIndex = 0;
    let currentSelectedEnv = 'Dev';
    let currentAvatarData = '';
    const ENCRYPTION_SECRET = 'QL_SWITCHER_SECURE_KEY_2026';

    const isEmbeddedIframe = window.parent && window.parent !== window;
    if (isEmbeddedIframe) {
        document.documentElement.style.height = '100%';
        document.body.style.height = '100%';
        document.body.style.width = '100%';
        document.body.classList.add('is-bubble-mode');
    }

    function closeBubblePopover() {
        if (isEmbeddedIframe) {
            setTimeout(() => {
                window.parent.postMessage('CLOSE_QL_BUBBLE', '*');
            }, 200);
        }
    }

    // ----------------------------------------------------
    // 1. Chế độ Giao diện (Dark Mode)
    // ----------------------------------------------------
    function initTheme() {
        const savedTheme = localStorage.getItem('ql_theme');
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (savedTheme === 'dark' || (!savedTheme && prefersDark)) {
            document.documentElement.classList.add('dark');
            if (themeMoonIcon) themeMoonIcon.style.display = 'none';
            if (themeSunIcon) themeSunIcon.style.display = 'block';
        } else {
            document.documentElement.classList.remove('dark');
            if (themeMoonIcon) themeMoonIcon.style.display = 'block';
            if (themeSunIcon) themeSunIcon.style.display = 'none';
        }
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const isDark = document.documentElement.classList.toggle('dark');
            localStorage.setItem('ql_theme', isDark ? 'dark' : 'light');
            if (themeMoonIcon) themeMoonIcon.style.display = isDark ? 'none' : 'block';
            if (themeSunIcon) themeSunIcon.style.display = isDark ? 'block' : 'none';
        });
    }
    initTheme();

    // ----------------------------------------------------
    // 1b. Chế độ Hiển thị (Standard / Compact / Grid 3 cột)
    // ----------------------------------------------------
    const VIEW_MODE_STORAGE_KEY = isEmbeddedIframe ? 'ql_bubble_view_mode' : 'ql_view_mode';
    const DEFAULT_VIEW_MODE = isEmbeddedIframe ? 'compact' : 'standard';
    const VALID_VIEW_MODES = ['standard', 'compact', 'grid'];
    const viewModeButtons = document.querySelectorAll('.view-mode-btn');

    function applyViewMode(mode, shouldPersist = false) {
        const targetMode = VALID_VIEW_MODES.includes(mode) ? mode : DEFAULT_VIEW_MODE;
        document.body.classList.remove('view-standard', 'view-compact', 'view-grid');
        document.body.classList.add(`view-${targetMode}`);

        viewModeButtons.forEach((btn) => {
            const isMatch = btn.dataset.viewMode === targetMode;
            btn.classList.toggle('active', isMatch);
            btn.setAttribute('aria-pressed', isMatch ? 'true' : 'false');
        });

        if (isEmbeddedIframe) {
            window.parent.postMessage(
                {
                    type: 'RESIZE_QL_BUBBLE',
                    width: targetMode === 'grid' ? 720 : 392,
                    height: targetMode === 'grid' ? 520 : 440
                },
                '*'
            );
        }

        if (shouldPersist) {
            localStorage.setItem(VIEW_MODE_STORAGE_KEY, targetMode);
        }
    }

    viewModeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            applyViewMode(btn.dataset.viewMode, true);
        });
    });

    applyViewMode(localStorage.getItem(VIEW_MODE_STORAGE_KEY) || DEFAULT_VIEW_MODE, false);

    // ----------------------------------------------------
    // 2. Bảo mật & Mã hóa Mật khẩu (AES)
    // ----------------------------------------------------
    function encryptPassword(password) {
        if (!password) return '';
        try {
            return CryptoJS.AES.encrypt(password, ENCRYPTION_SECRET).toString();
        } catch (e) {
            console.error('Lỗi mã hóa:', e);
            return password;
        }
    }

    function decryptPassword(encryptedPassword) {
        if (!encryptedPassword) return '';
        try {
            if (encryptedPassword.startsWith('U2Fsd')) {
                const bytes = CryptoJS.AES.decrypt(encryptedPassword, ENCRYPTION_SECRET);
                return bytes.toString(CryptoJS.enc.Utf8);
            }
            return encryptedPassword;
        } catch (e) {
            console.error('Lỗi giải mã:', e);
            return encryptedPassword;
        }
    }

    // ----------------------------------------------------
    // 3. Quản lý Dữ liệu Tài khoản (Storage & Config)
    // ----------------------------------------------------
    function loadAccounts(forceLoadFromJson = false) {
        if (forceLoadFromJson) {
            loadFromJSONFile();
        } else {
            chrome.storage.local.get(['savedAccounts'], (result) => {
                if (result.savedAccounts && result.savedAccounts.length > 0) {
                    accounts = result.savedAccounts;
                    renderAccountCards();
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
                accounts = data && data.length > 0 ? data : [];
                saveAccountsToStorage();
            })
            .catch(err => {
                console.error(err);
                accounts = [];
                renderAccountCards();
            });
    }

    function saveAccountsToStorage() {
        const safeAccounts = accounts.map(acc => ({
            name: acc.name,
            user: acc.user,
            pass: acc.pass.startsWith('U2Fsd') ? acc.pass : encryptPassword(acc.pass),
            env: acc.env || getAccountEnv(acc),
            avatar: acc.avatar || ''
        }));

        chrome.storage.local.set({ savedAccounts: safeAccounts }, () => {
            renderAccountCards(searchInput ? searchInput.value : '');
        });
    }

    function showStatus(msg, isError = false) {
        if (!statusDiv) return;
        statusDiv.textContent = msg;
        if (isError) {
            statusDiv.classList.add('error');
        } else {
            statusDiv.classList.remove('error');
        }
        statusDiv.classList.add('show');
        setTimeout(() => {
            statusDiv.classList.remove('show');
        }, 3200);
    }

    // ----------------------------------------------------
    // 4. Phân tích & Nhận diện Môi trường (Dev / Stag / Prod)
    // ----------------------------------------------------
    function getAccountEnv(acc) {
        if (acc.env) {
            const e = acc.env.toLowerCase();
            if (e.includes('prod') || e.includes('live')) return 'Prod';
            if (e.includes('stag') || e.includes('test') || e.includes('qc') || e.includes('uat')) return 'Staging';
            return 'Dev';
        }
        const str = ((acc.name || '') + ' ' + (acc.user || '')).toLowerCase();
        if (str.includes('prod') || str.includes('live') || str.includes('khách') || str.includes('customer')) return 'Prod';
        if (str.includes('stag') || str.includes('test') || str.includes('qc') || str.includes('uat')) return 'Staging';
        return 'Dev';
    }

    const AVATAR_GRADIENTS = [
        'linear-gradient(135deg, #3b82f6, #6366f1)',
        'linear-gradient(135deg, #10b981, #059669)',
        'linear-gradient(135deg, #f59e0b, #d97706)',
        'linear-gradient(135deg, #8b5cf6, #7c3aed)',
        'linear-gradient(135deg, #ec4899, #db2777)',
        'linear-gradient(135deg, #06b6d4, #0891b2)'
    ];

    function getAvatarGradient(letter) {
        const code = letter ? letter.charCodeAt(0) : 0;
        return AVATAR_GRADIENTS[code % AVATAR_GRADIENTS.length];
    }

    // ----------------------------------------------------
    // 5. Render Danh sách Card Tài khoản
    // ----------------------------------------------------
    function renderAccountCards(searchTerm = '') {
        if (!accountListContainer) return;
        accountListContainer.innerHTML = '';
        const keyword = searchTerm.trim().toLowerCase();

        // Cập nhật nhãn footer
        if (accountCountLabel) {
            accountCountLabel.textContent = accounts.length > 0 
                ? `${accounts.length} tài khoản` 
                : 'Chưa có tài khoản';
        }

        const filteredAccounts = accounts.map((acc, origIndex) => ({ ...acc, origIndex }))
            .filter(acc => {
                if (!keyword) return true;
                const env = getAccountEnv(acc).toLowerCase();
                const name = (acc.name || '').toLowerCase();
                const user = (acc.user || '').toLowerCase();
                return name.includes(keyword) || user.includes(keyword) || env.includes(keyword);
            });

        if (filteredAccounts.length === 0) {
            if (emptyState) emptyState.style.display = 'flex';
            return;
        } else {
            if (emptyState) emptyState.style.display = 'none';
        }

        filteredAccounts.forEach((acc) => {
            const index = acc.origIndex;
            const env = getAccountEnv(acc);
            const envClass = env.toLowerCase();
            const avatarChar = (acc.name || acc.user || '?').trim().charAt(0).toUpperCase();
            const avatarBg = getAvatarGradient(avatarChar);

            const card = document.createElement('div');
            card.className = `account-card ${index === selectedAccountIndex ? 'active' : ''}`;
            card.dataset.index = index;

            const avatarContent = acc.avatar 
                ? `<img src="${acc.avatar}" alt="${acc.name || acc.user}">` 
                : avatarChar;
            const avatarStyle = acc.avatar ? '' : `style="background: ${avatarBg};"`;

            card.innerHTML = `
                <div class="card-avatar" ${avatarStyle}>
                    ${avatarContent}
                </div>
                <div class="card-info">
                    <span class="card-name" title="${acc.name}">${acc.name}</span>
                    <span class="card-user" title="${acc.user}">${acc.user}</span>
                </div>
                <div class="card-right">
                    <div class="card-badge-row">
                        <span class="env-badge ${envClass}">${env}</span>
                    </div>
                    <div class="card-actions">
                        <button class="btn-card-edit" title="Sửa tài khoản" aria-label="Sửa tài khoản ${acc.name || acc.user}" data-action="edit">
                            <img class="ui-icon" src="images/ui/edit.png" alt="Sửa">
                        </button>
                        <button class="btn-card-delete" title="Xóa tài khoản" aria-label="Xóa tài khoản ${acc.name || acc.user}" data-action="delete">
                            <img class="ui-icon" src="images/ui/delete.png" alt="Xóa">
                        </button>
                        <button class="btn-card-login" title="Đăng nhập ngay (tự động relogin nếu đang có phiên)" aria-label="Đăng nhập tài khoản ${acc.name || acc.user}" data-action="login">
                            <img class="ui-icon" src="images/ui/login.png" alt="Đăng nhập">
                        </button>
                    </div>
                </div>
            `;

            // Click vào toàn card để chọn và đăng nhập ngay (trừ nút Sửa / Xóa)
            card.addEventListener('click', (e) => {
                const btn = e.target.closest('button');
                const action = btn ? btn.dataset.action : null;

                selectedAccountIndex = index;
                document.querySelectorAll('.account-card').forEach(c => c.classList.remove('active'));
                card.classList.add('active');

                if (action === 'edit') {
                    openEditModal(index);
                } else if (action === 'delete') {
                    handleDeleteAccount(index);
                } else {
                    handleSmartLogin(acc);
                }
            });

            accountListContainer.appendChild(card);
        });
    }

    // ----------------------------------------------------
    // 6. Tìm kiếm thời gian thực (Real-time Search)
    // ----------------------------------------------------
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const val = e.target.value;
            if (clearSearchBtn) clearSearchBtn.style.display = val ? 'block' : 'none';
            renderAccountCards(val);
        });
    }

    if (clearSearchBtn) {
        clearSearchBtn.addEventListener('click', () => {
            if (searchInput) {
                searchInput.value = '';
                searchInput.focus();
            }
            clearSearchBtn.style.display = 'none';
            renderAccountCards('');
        });
    }

    // Phím tắt toàn cục: Ctrl/Cmd + K để focus tìm kiếm, Esc để hủy/đóng
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (searchInput) {
                searchInput.focus();
                searchInput.select();
            }
        } else if (e.key === 'Escape') {
            if (accountModalOverlay && accountModalOverlay.classList.contains('open')) {
                accountModalOverlay.classList.remove('open');
            } else if (searchInput && searchInput.value) {
                searchInput.value = '';
                if (clearSearchBtn) clearSearchBtn.style.display = 'none';
                renderAccountCards('');
            }
        }
    });

    // ----------------------------------------------------
    // 7. Thao tác Đăng nhập Thông minh (Smart Login / Auto-Relogin)
    // ----------------------------------------------------
    async function handleSmartLogin(acc) {
        if (!acc) return;
        const realPassword = decryptPassword(acc.pass);

        let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('edge://')) {
            showStatus('Vui lòng mở trang web hệ thống trước!', true);
            return;
        }

        showStatus('Đang kiểm tra trạng thái trang web...');

        // 1. Kiểm tra xem tab hiện tại có đang trong phiên đăng nhập không (quét cả các iframe nếu có modal hết session)
        let frameResults = [];
        try {
            frameResults = await chrome.scripting.executeScript({
                target: { tabId: tab.id, allFrames: true },
                world: "MAIN",
                func: checkLoginStatus
            }) || [];
        } catch (e) {
            console.warn('Lỗi kiểm tra login state:', e);
        }

        const loginFrameIds = frameResults
            .filter(r => r && r.result && r.result.hasLoginForm && typeof r.frameId === 'number')
            .map(r => r.frameId);
        const hasLoginForm = loginFrameIds.length > 0;
        const isAlreadyLoggedIn = !hasLoginForm && frameResults.some(r => r && r.result && r.result.isLoggedIn);

        if (isAlreadyLoggedIn) {
            // ĐANG ĐĂNG NHẬP -> Tự động kích hoạt cơ chế Re-login (lưu cờ autoLogin rồi đăng xuất)
            await chrome.storage.local.set({
                autoLogin: {
                    username: acc.user,
                    password: realPassword,
                    timestamp: new Date().getTime()
                }
            });

            showStatus(`Đang đổi sang tài khoản: ${acc.user}...`);
            try {
                const logoutResults = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    world: "MAIN",
                    func: triggerLogout
                });
                const logoutSuccess = logoutResults && logoutResults[0] && logoutResults[0].result;
                if (logoutSuccess) {
                    showStatus(`Đang đăng xuất, hệ thống sẽ tự đăng nhập: ${acc.user}`);
                } else {
                    showStatus(`Đã lưu phiên, sẽ tự động đăng nhập: ${acc.user}`);
                }
                closeBubblePopover();
            } catch (err) {
                showStatus('Lỗi khi đăng xuất: ' + err.message, true);
            }
        } else {
            // HẾT SESSION / ĐANG Ở TRANG ĐĂNG NHẬP -> Điền trực tiếp & bấm đăng nhập, KHÔNG refresh URL
            chrome.storage.local.remove('autoLogin');
            showStatus(`Đang điền thông tin đăng nhập: ${acc.user}...`);
            try {
                const target = loginFrameIds.length > 0
                    ? { tabId: tab.id, frameIds: loginFrameIds }
                    : { tabId: tab.id, allFrames: true };
                await chrome.scripting.executeScript({
                    target,
                    func: fillAndLogin,
                    args: [acc.user, realPassword]
                });
                showStatus(`Đã điền mật khẩu & gửi đăng nhập: ${acc.user}!`);
                closeBubblePopover();
            } catch (err) {
                showStatus('Lỗi: ' + err.message, true);
            }
        }
    }

    // ----------------------------------------------------
    // 8. Nút Switch User (Arito Support)
    // ----------------------------------------------------
    if (switchUserBtn) {
        switchUserBtn.addEventListener('click', async () => {
            let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

            if (!tab || !tab.url || tab.url.startsWith('chrome://') || tab.url.startsWith('edge://')) {
                showStatus('Vui lòng mở trang web trước khi thao tác!', true);
                return;
            }

            if (!tab.url.includes('arito.net') && !tab.url.includes('arito.vn')) {
                showStatus('Vui lòng mở trang Arito (id.arito.net) để dùng tính năng này!', true);
                return;
            }

            showStatus('Đang gửi lệnh chuyển đổi user...');

            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                world: "MAIN",
                func: triggerSwitchUser
            }).then((results) => {
                const res = results && results[0] && results[0].result;
                if (res && res.success) {
                    showStatus(res.message);
                } else if (res && res.error) {
                    showStatus(res.error, true);
                } else {
                    showStatus('Đã kích hoạt chuyển đổi user!');
                }
            }).catch(err => {
                showStatus('Lỗi: ' + err.message, true);
            });
        });
    }

    // ----------------------------------------------------
    // 9. Nút Xóa Cache & Tải lại trang (Alt + R)
    // ----------------------------------------------------
    if (clearCacheBtn) {
        clearCacheBtn.addEventListener('click', () => {
            chrome.runtime.sendMessage({ action: 'clear_cache' }, (response) => {
                if (chrome.runtime.lastError) {
                    showStatus('Lỗi: ' + chrome.runtime.lastError.message, true);
                } else if (!response || !response.success) {
                    showStatus('Lỗi: ' + (response ? response.error : 'Không thể xóa cache'), true);
                } else {
                    showStatus('Đã xóa Cache & Tải lại trang!');
                }
            });
        });
    }

    // ----------------------------------------------------
    // 9b. Nút Mở Arito Icon Picker
    // ----------------------------------------------------
    if (openIconPickerBtn) {
        openIconPickerBtn.addEventListener('click', () => {
            chrome.tabs.create({ url: chrome.runtime.getURL('icon_picker.html') });
        });
    }

    // ----------------------------------------------------
    // 9c. Nút Mở Text Utility
    // ----------------------------------------------------
    if (openTextUtilityBtn) {
        openTextUtilityBtn.addEventListener('click', () => {
            chrome.tabs.create({ url: chrome.runtime.getURL('text_utility.html') });
        });
    }

    // ----------------------------------------------------
    // 10. Modal Quản lý Tài khoản (Thêm / Sửa & Avatar Picker)
    // ----------------------------------------------------
    function updateModalAvatarUI(name, avatarData) {
        if (avatarData) {
            if (modalAvatarImg) {
                modalAvatarImg.src = avatarData;
                modalAvatarImg.style.display = 'block';
            }
            if (modalAvatarChar) modalAvatarChar.style.display = 'none';
            if (btnRemoveAvatar) btnRemoveAvatar.style.display = 'inline-block';
            if (btnChooseImage) btnChooseImage.textContent = 'Đổi ảnh khác';
        } else {
            if (modalAvatarImg) {
                modalAvatarImg.src = '';
                modalAvatarImg.style.display = 'none';
            }
            const fallbackChar = (name || (newUsername ? newUsername.value : '') || '?').trim().charAt(0).toUpperCase() || 'A';
            if (modalAvatarChar) {
                modalAvatarChar.textContent = fallbackChar;
                modalAvatarChar.style.display = 'block';
            }
            if (modalAvatarPreview) {
                modalAvatarPreview.style.background = getAvatarGradient(fallbackChar);
            }
            if (btnRemoveAvatar) btnRemoveAvatar.style.display = 'none';
            if (btnChooseImage) btnChooseImage.textContent = 'Tải ảnh lên';
        }
    }

    function processImageFile(file) {
        if (!file || !file.type.startsWith('image/')) {
            showStatus('Vui lòng chọn một file ảnh hợp lệ!', true);
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_SIZE = 96; // Giới hạn kích thước 96x96px cho avatar cực nét mà chỉ nặng ~3KB
                let width = img.width;
                let height = img.height;

                if (width > height) {
                    if (width > MAX_SIZE) {
                        height = Math.round((height * MAX_SIZE) / width);
                        width = MAX_SIZE;
                    }
                } else {
                    if (height > MAX_SIZE) {
                        width = Math.round((width * MAX_SIZE) / height);
                        height = MAX_SIZE;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);

                currentAvatarData = canvas.toDataURL('image/png', 0.9);
                updateModalAvatarUI(newName.value, currentAvatarData);
                showStatus('Đã nạp ảnh đại diện!');
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    if (avatarPreviewWrap) {
        avatarPreviewWrap.addEventListener('click', () => {
            if (avatarFileInput) avatarFileInput.click();
        });
    }

    if (btnChooseImage) {
        btnChooseImage.addEventListener('click', () => {
            if (avatarFileInput) avatarFileInput.click();
        });
    }

    if (avatarFileInput) {
        avatarFileInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) {
                processImageFile(file);
            }
        });
    }

    if (btnRemoveAvatar) {
        btnRemoveAvatar.addEventListener('click', () => {
            currentAvatarData = '';
            if (avatarFileInput) avatarFileInput.value = '';
            updateModalAvatarUI(newName.value, '');
        });
    }

    if (newName) {
        newName.addEventListener('input', () => {
            if (!currentAvatarData) {
                updateModalAvatarUI(newName.value, '');
            }
        });
    }

    function openAddModal() {
        editingIndex = -1;
        modalTitle.textContent = 'Thêm tài khoản mới';
        newName.value = '';
        newUsername.value = '';
        newPassword.value = '';
        newPassword.type = 'password';
        const toggleIcon = document.getElementById('togglePasswordIcon');
        if (toggleIcon) toggleIcon.src = 'images/ui/eye.png';
        togglePasswordBtn.title = 'Hiện mật khẩu';
        currentSelectedEnv = 'Dev';
        currentAvatarData = '';
        if (avatarFileInput) avatarFileInput.value = '';
        updateModalAvatarUI('', '');
        updateEnvSelectorUI();
        accountModalOverlay.classList.add('open');
        setTimeout(() => newName.focus(), 150);
    }

    function openEditModal(index) {
        editingIndex = index;
        const acc = accounts[index];
        modalTitle.textContent = 'Sửa tài khoản';
        newName.value = acc.name;
        newUsername.value = acc.user;
        newPassword.value = decryptPassword(acc.pass);
        newPassword.type = 'password';
        const toggleIcon = document.getElementById('togglePasswordIcon');
        if (toggleIcon) toggleIcon.src = 'images/ui/eye.png';
        togglePasswordBtn.title = 'Hiện mật khẩu';
        currentSelectedEnv = acc.env || getAccountEnv(acc);
        currentAvatarData = acc.avatar || '';
        if (avatarFileInput) avatarFileInput.value = '';
        updateModalAvatarUI(acc.name, currentAvatarData);
        updateEnvSelectorUI();
        accountModalOverlay.classList.add('open');
        setTimeout(() => newName.focus(), 150);
    }

    function closeModal() {
        accountModalOverlay.classList.remove('open');
        editingIndex = -1;
        currentAvatarData = '';
    }

    function updateEnvSelectorUI() {
        envOptions.forEach(opt => {
            if (opt.dataset.env === currentSelectedEnv) {
                opt.classList.add('selected');
            } else {
                opt.classList.remove('selected');
            }
        });
    }

    envOptions.forEach(opt => {
        opt.addEventListener('click', () => {
            currentSelectedEnv = opt.dataset.env;
            updateEnvSelectorUI();
        });
    });

    if (openAddAccountBtn) openAddAccountBtn.addEventListener('click', openAddModal);
    if (toggleAddBtn) toggleAddBtn.addEventListener('click', openAddModal);
    if (closeModalBtn) closeModalBtn.addEventListener('click', closeModal);
    if (cancelModalBtn) cancelModalBtn.addEventListener('click', closeModal);

    accountModalOverlay.addEventListener('click', (e) => {
        if (e.target === accountModalOverlay) closeModal();
    });

    if (togglePasswordBtn) {
        togglePasswordBtn.addEventListener('click', () => {
            const toggleIcon = document.getElementById('togglePasswordIcon');
            if (newPassword.type === 'password') {
                newPassword.type = 'text';
                if (toggleIcon) toggleIcon.src = 'images/ui/eye-off.png';
                togglePasswordBtn.title = 'Ẩn mật khẩu';
            } else {
                newPassword.type = 'password';
                if (toggleIcon) toggleIcon.src = 'images/ui/eye.png';
                togglePasswordBtn.title = 'Hiện mật khẩu';
            }
        });
    }

    if (saveAccountBtn) {
        saveAccountBtn.addEventListener('click', () => {
            const name = newName.value.trim();
            const user = newUsername.value.trim();
            const pass = newPassword.value;
            const env = currentSelectedEnv;
            const avatar = currentAvatarData || '';

            if (!name || !user || !pass) {
                showStatus('Vui lòng điền đủ thông tin!', true);
                return;
            }

            if (editingIndex > -1) {
                accounts[editingIndex] = { name, user, pass: encryptPassword(pass), env, avatar };
                showStatus('Đã cập nhật tài khoản!');
            } else {
                accounts.push({ name, user, pass: encryptPassword(pass), env, avatar });
                showStatus('Đã thêm tài khoản mới!');
                selectedAccountIndex = accounts.length - 1;
            }

            saveAccountsToStorage();
            closeModal();
        });
    }

    function handleDeleteAccount(index) {
        const acc = accounts[index];
        if (confirm(`Bạn có chắc muốn xóa tài khoản: ${acc.user}?`)) {
            accounts.splice(index, 1);
            if (selectedAccountIndex >= accounts.length) {
                selectedAccountIndex = Math.max(0, accounts.length - 1);
            }
            saveAccountsToStorage();
            showStatus('Đã xóa thành công!');
        }
    }

    // Tải lại cấu hình từ file JSON
    if (resetConfigBtn) {
        resetConfigBtn.addEventListener('click', () => {
            if (confirm("Thao tác này sẽ đặt lại danh sách về file config.json gốc. Bạn có chắc không?")) {
                loadAccounts(true);
                showStatus('Đã tải lại từ config.json!');
                closeModal();
            }
        });
    }

    // Xuất file config.json
    if (exportConfigBtn) {
        exportConfigBtn.addEventListener('click', () => {
            if (accounts.length === 0) {
                showStatus('Không có tài khoản nào để xuất!', true);
                return;
            }
            const jsonString = JSON.stringify(accounts, null, 2);
            const blob = new Blob([jsonString], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "config.json";
            document.body.appendChild(a);
            a.click();
            setTimeout(() => {
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            }, 0);
            showStatus('Đã xuất file config.json!');
        });
    }

    // ----------------------------------------------------
    // 11. Kiểm tra & Hiển thị Session Người dùng Hiện tại
    // ----------------------------------------------------
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        if (tab && tab.url && !tab.url.startsWith('chrome://') && !tab.url.startsWith('edge://')) {
            chrome.scripting.executeScript({
                target: { tabId: tab.id, allFrames: true },
                world: "MAIN",
                func: checkLoginStatus
            }).then((results) => {
                const allRes = (results || []).map(r => r && r.result).filter(Boolean);
                const hasLoginForm = allRes.some(r => r.hasLoginForm);
                const loggedRes = allRes.find(r => r.isLoggedIn);
                if (hasLoginForm && mainTitle) {
                    mainTitle.textContent = 'Trang đăng nhập hoặc phiên đã hết hạn';
                } else if (loggedRes && loggedRes.sessionName && mainTitle) {
                    mainTitle.innerHTML = `Đang đăng nhập: <strong>${loggedRes.sessionName}</strong>`;
                } else if (loggedRes && loggedRes.isLoggedIn && mainTitle) {
                    mainTitle.innerHTML = `Đang trong phiên đăng nhập hệ thống`;
                } else if (mainTitle) {
                    mainTitle.textContent = 'Trang đăng nhập hoặc chưa đăng nhập';
                }
            }).catch(() => {
                if (mainTitle) mainTitle.textContent = 'Không có phiên web hoạt động';
            });
        } else if (mainTitle) {
            mainTitle.textContent = 'Trang hệ thống trình duyệt';
        }
    });

    // Bắt đầu nạp danh sách
    loadAccounts();
});

// =========================================================================
// CÁC HÀM RUNTIME INJECT VÀO TAB TRÌNH DUYỆT
// =========================================================================

/**
 * Kiểm tra trạng thái đăng nhập trên tab hiện tại
 */
function checkLoginStatus() {
    try {
        let sessionName = '';
        let isLoggedIn = false;

        // 1. Kiểm tra session Arito qua jQuery
        if (window.$ && window.$.userinfo && typeof window.$.userinfo.val === 'function') {
            const uid = window.$.userinfo.val("user_id") || '';
            const uname = window.$.userinfo.val("username") || '';
            const nick = window.$.userinfo.val("nickname") || '';
            if (uid || uname) {
                isLoggedIn = true;
                sessionName = `${uid} • ${uname} ${nick ? '(' + nick + ')' : ''}`;
            }
        }

        // 2. Kiểm tra các phần tử chỉ có khi đã đăng nhập
        const sysUserBox = document.getElementById('SysUserBox');
        if (sysUserBox && sysUserBox.innerText.trim()) {
            isLoggedIn = true;
            if (!sessionName) sessionName = sysUserBox.innerText.trim();
        }

        const navbarLogin = document.querySelector('.navbar-login');
        if (navbarLogin && navbarLogin.offsetParent !== null) {
            isLoggedIn = true;
        }

        const logoutBtn = document.querySelector('.logout-text') || 
                          document.querySelector('[id*="logout" i]') || 
                          document.querySelector('[class*="logout" i]');
        if (logoutBtn && logoutBtn.offsetParent !== null) {
            isLoggedIn = true;
        }

        // 3. Nếu đang có ô mật khẩu hiển thị rõ ràng trên màn hình (kể cả modal position: fixed) -> Đang ở trang/form đăng nhập
        const isVisible = (el) => {
            if (!el) return false;
            try {
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
                const rect = el.getBoundingClientRect();
                return rect.width > 0 && rect.height > 0;
            } catch (e) {
                return el.offsetParent !== null;
            }
        };
        const passInputs = Array.from(document.querySelectorAll('input[type="password"]'));
        const hasLoginForm = passInputs.some(p => isVisible(p));
        if (hasLoginForm) {
            isLoggedIn = false;
        }

        return { isLoggedIn, sessionName, hasLoginForm };
    } catch (e) {
        return { isLoggedIn: false, sessionName: '', hasLoginForm: false };
    }
}

/**
 * Điền thông tin và submit form đăng nhập
 */
function fillAndLogin(username, password) {
    const isVisible = (el) => {
        if (!el) return false;
        try {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        } catch (e) {
            return el.offsetParent !== null;
        }
    };

    const userSelectors = [
        'input[type="text"][name*="user" i]', 'input[type="text"][name*="email" i]', 'input[type="text"][id*="user" i]',
        'input[type="email"]', 'input[id*="email" i]', 'input[formcontrolname*="user" i]', 'input[formcontrolname*="email" i]',
        'input[placeholder*="email" i]', 'input[placeholder*="user" i]', 'input[placeholder*="tài khoản" i]', 'input[type="text"]'
    ];
    let userField = null;
    for (let sel of userSelectors) {
        let fields = document.querySelectorAll(sel);
        for (let field of fields) {
            if (isVisible(field)) {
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
            if (isVisible(field)) {
                passField = field; break;
            }
        }
        if (passField) break;
    }

    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;

    if (userField && username && !userField.readOnly && !userField.disabled) {
        userField.focus();
        if (nativeInputValueSetter) {
            nativeInputValueSetter.call(userField, username);
        } else {
            userField.value = username;
        }
        userField.value = username;
        userField.dispatchEvent(new Event('input', { bubbles: true }));
        userField.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (passField && password) {
        passField.focus();
        if (nativeInputValueSetter) {
            nativeInputValueSetter.call(passField, password);
        } else {
            passField.value = password;
        }
        passField.value = password;
        passField.dispatchEvent(new Event('input', { bubbles: true }));
        passField.dispatchEvent(new Event('change', { bubbles: true }));
    }

    if (userField || passField) {
        // Tìm và click nút Submit (Được tối ưu cho nhiều case, loại trừ triệt để thẻ LABEL)
        setTimeout(() => {
            function findSubmitButton(pField, uField) {
                const form = pField?.form || uField?.form || pField?.closest('form') || uField?.closest('form');
                const authContainer = pField?.parentElement?.closest('.login-form, .login-box, .auth-form, .signin-form, [class*="login" i], [class*="auth" i], [id*="login" i]');
                const authScope = form || (authContainer && authContainer.tagName !== 'INPUT' ? authContainer : document);

                // Kiểm tra phần tử không hợp lệ (Bắt buộc loại trừ thẻ LABEL và các thẻ không phải nút)
                const isInvalid = (el) => {
                    if (!el) return true;

                    // ❌ Loại trừ triệt để thẻ LABEL và các phần tử nằm trong thẻ LABEL
                    if (el.tagName === 'LABEL' || el.closest('label')) return true;

                    // ❌ Loại trừ các ô input nhập liệu (text, password, email, checkbox, radio...)
                    if (el.tagName === 'INPUT') {
                        const type = (el.type || '').toLowerCase();
                        if (!['submit', 'button', 'image'].includes(type)) return true;
                    }

                    // ❌ Loại trừ các thẻ văn bản/cấu trúc không có vai trò nút bấm
                    const nonButtonTags = ['SPAN', 'DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'LI', 'FORM', 'BODY', 'HTML', 'SECTION'];
                    if (nonButtonTags.includes(el.tagName)) {
                        const role = (el.getAttribute('role') || '').toLowerCase();
                        const hasTabindex = el.hasAttribute('tabindex') && el.getAttribute('tabindex') !== '-1';
                        const isBtnClass = (el.className || '').toString().toLowerCase().includes('btn');
                        if (role !== 'button' && !hasTabindex && !isBtnClass) {
                            return true;
                        }
                    }

                    // ❌ Bỏ qua phần tử bị ẩn hoặc disabled
                    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return true;
                    if (el.offsetParent === null && el.offsetWidth === 0 && el.offsetHeight === 0) return true;

                    try {
                        const style = window.getComputedStyle(el);
                        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0' || style.pointerEvents === 'none') {
                            return true;
                        }
                    } catch (e) {}

                    // ❌ Loại trừ các nút thao tác khác (Quên mật khẩu, Đăng ký, Hủy, Thoát...)
                    const text = (el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').toLowerCase().trim();
                    const negativeKeywords = [
                        'quên mật khẩu', 'forgot', 'reset password', 'khôi phục', 
                        'đăng ký', 'register', 'sign up', 'signup', 'tạo tài khoản', 'create account',
                        'hủy', 'cancel', 'bỏ qua', 'skip', 'close', 'đóng', 'back', 'quay lại',
                        'trợ giúp', 'help', 'support'
                    ];
                    if (negativeKeywords.some(kw => text.includes(kw))) {
                        const positiveKeywords = ['đăng nhập', 'dang nhap', 'login', 'log in', 'sign in', 'signin'];
                        if (!positiveKeywords.some(kw => text.includes(kw))) {
                            return true;
                        }
                    }

                    return false;
                };

                const isPositiveButtonText = (el) => {
                    const text = (el.innerText || el.textContent || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').toLowerCase().trim();
                    const positiveKeywords = [
                        'đăng nhập', 'dang nhap', 'log in', 'login', 'sign in', 'signin', 
                        'tiếp tục', 'continue', 'xác nhận', 'submit', 'hoàn tất'
                    ];
                    return positiveKeywords.some(kw => text.includes(kw));
                };

                // Ưu tiên 1: Các nút submit chuẩn trong form hoặc khối đăng nhập
                const primarySelectors = [
                    'button[type="submit"]',
                    'input[type="submit"]',
                    'button[id*="login" i]',
                    'button[id*="submit" i]',
                    'button[id*="signin" i]',
                    'button[name*="login" i]',
                    'button[name*="submit" i]',
                    'button[class*="login" i]',
                    'button[class*="submit" i]',
                    'button[class*="btn-primary" i]',
                    'input[type="button"][value*="đăng nhập" i]',
                    'input[type="button"][value*="login" i]',
                    'input[type="button"][value*="sign in" i]',
                    'input[type="button"][id*="login" i]',
                    'input[type="button"][id*="submit" i]',
                    'a[role="button"][id*="login" i]',
                    'a.btn-login',
                    'a[class*="login" i]'
                ];

                // 1.1 Quét trong authScope trước
                for (const sel of primarySelectors) {
                    const elements = authScope.querySelectorAll(sel);
                    for (const el of elements) {
                        if (!isInvalid(el)) return el;
                    }
                }

                // 1.2 Button bất kỳ trong form (theo chuẩn HTML, button trong form mặc định là submit)
                if (form) {
                    const formButtons = form.querySelectorAll('button:not([type="button"]):not([type="reset"])');
                    for (const btn of formButtons) {
                        if (!isInvalid(btn)) return btn;
                    }
                }

                // Ưu tiên 2: Quét toàn trang theo các selector chuẩn
                for (const sel of primarySelectors) {
                    const elements = document.querySelectorAll(sel);
                    for (const el of elements) {
                        if (!isInvalid(el)) return el;
                    }
                }

                // Ưu tiên 3: Quét theo nội dung văn bản (Button / Link / Role=button)
                const candidates = Array.from(document.querySelectorAll('button, input[type="button"], input[type="submit"], a[role="button"], a.btn, [role="button"]'));
                for (const el of candidates) {
                    if (!isInvalid(el) && isPositiveButtonText(el)) {
                        return el;
                    }
                }

                // Ưu tiên 4: Nút bấm đầu tiên trong form nếu có
                if (form) {
                    const anyBtn = form.querySelector('button, input[type="button"]');
                    if (anyBtn && !isInvalid(anyBtn)) {
                        return anyBtn;
                    }
                }

                return null;
            }

            const submitBtn = findSubmitButton(passField, userField);

            if (submitBtn) {
                submitBtn.focus();
                submitBtn.click();
            } else {
                // Fallback 1: Gửi phím Enter trên ô Password (cực nhạy trên các SPA React, Vue, Angular, Keycloak)
                if (passField) {
                    passField.focus();
                    const enterOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
                    passField.dispatchEvent(new KeyboardEvent('keydown', enterOpts));
                    passField.dispatchEvent(new KeyboardEvent('keypress', enterOpts));
                    passField.dispatchEvent(new KeyboardEvent('keyup', enterOpts));
                }

                // Fallback 2: Kích hoạt submit form trực tiếp
                const form = passField?.form || userField?.form || passField?.closest('form') || userField?.closest('form');
                if (form) {
                    if (typeof form.requestSubmit === 'function') {
                        form.requestSubmit();
                    } else {
                        form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                    }
                }
            }
        }, 350);
    }
}

/**
 * Đăng xuất khỏi hệ thống
 */
async function triggerLogout() {
    try {
        if (window.$ && typeof window.$.invoke === 'function') {
            window.$.invoke('Logout', {}, window, 30000, function () {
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

/**
 * Chuyển đổi giữa User gốc và User hỗ trợ
 */
async function triggerSwitchUser() {
    try {
        if (!window.$) {
            return { success: false, error: 'Không tìm thấy jQuery của trang web! Hãy đảm bảo bạn đang ở trang id.arito.net' };
        }

        let currentType = null;
        const sysUserBox = document.getElementById('SysUserBox');
        const userText = ((sysUserBox ? sysUserBox.innerText : '') + 
                          (window.$.userinfo && typeof window.$.userinfo.val === 'function' ? ' ' + window.$.userinfo.val('username') : '')).toUpperCase();
        
        if (userText.includes('SUPPORT') || (window.$.userinfo && window.$.userinfo.val('user_id') == 100)) {
            currentType = '2';
        } else {
            currentType = '1';
        }

        const targetType = currentType === '2' ? '1' : '2';
        const targetLabel = targetType === '2' ? 'User Hỗ trợ (hotro@arito.vn)' : 'User Gốc';

        if (typeof window.$.invoke === 'function') {
            return new Promise((resolve) => {
                window.$.invoke('RequestDir', {
                    cController: 'sysappregistersupport',
                    cFolder: 'Filter',
                    cCode: 'SwitchUser',
                    cMethod: '',
                    oMemvars: [{ Name: 'user_type', DataType: 'C', Value: targetType, Extend: null }]
                }, null, 30000, function (d) {
                    if (d === 1 || d === '1') {
                        setTimeout(() => {
                            window.location.href = "redirect";
                        }, 200);
                        resolve({ success: true, message: `Thành công! Đang chuyển sang ${targetLabel}...` });
                    } else {
                        resolve({ success: false, error: 'Hệ thống phản hồi không thành công: ' + JSON.stringify(d) });
                    }
                }, null, function (err) {
                    resolve({ success: false, error: 'Lỗi khi gọi API SwitchUser: ' + (err?.statusText || JSON.stringify(err)) });
                });
            });
        }

        const changeUserBtn = document.querySelector('.changeUser') || document.querySelector('[tooltip*="Chuyển đổi user"]');
        if (changeUserBtn) {
            changeUserBtn.click();
            await new Promise(r => setTimeout(r, 600));

            const filter = document.getElementById('DIR_sysappregistersupport_Filter');
            if (filter) {
                const opt = filter.querySelector(`.comboex-options li[rel="${targetType}"]`);
                if (opt) opt.click();
                await new Promise(r => setTimeout(r, 300));
                const okBtn = filter.querySelector('.btn-filterOk');
                if (okBtn) {
                    okBtn.click();
                    return { success: true, message: `Đang chuyển sang ${targetLabel}...` };
                }
            }
        }

        return { success: false, error: 'Không thể kích hoạt API hoặc nút Chuyển đổi user trên trang hiện tại!' };
    } catch (e) {
        return { success: false, error: e.message || String(e) };
    }
}
