/**
 * =========================================================================
 * Arito Icon Picker
 * Tác giả gốc (Author): PhuocTL (Trần Lai Phước)
 * Trân trọng đóng góp của tác giả cho cộng đồng phát triển Arito ERP!
 * Tích hợp & Hiện đại hóa giao diện bởi Lumi QuickLogin ERP Team
 * =========================================================================
 */

const defaultAllIcons = 'images/all_icon_1.png';
const defaultMenuIcons = 'images/icon_menu1.png';
const defaultCustomIcons = 'images/custom.png';

document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const iconGridImg = document.getElementById('iconGridImage');
    const inpIconSize = document.getElementById('inpIconSize');
    const iconWidthInp = document.getElementById('iconWidth');
    const iconHeightInp = document.getElementById('iconHeight');
    const btnUpdate = document.getElementById('btnUpdate');
    const fileInput = document.getElementById('fileInput');

    const iconTypesSelect = document.getElementById('iconTypesSelect');
    const tabAll = document.getElementById('tabAll');
    const tabMenu = document.getElementById('tabMenu');
    const tabCustom = document.getElementById('tabCustom');
    const typeButtons = [tabAll, tabMenu, tabCustom];

    const imgSelect = document.getElementById('imgSelect');
    const tblSelect = document.getElementById('tblSelect');
    const imgPreview = document.getElementById('imgPreview');
    const imgCord = document.getElementById('imgCord');
    const btnCopy = document.getElementById('btnCopy');
    const btnCopyCss = document.getElementById('btnCopyCss');

    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');
    const historyPills = document.getElementById('historyPills');

    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeMoonIcon = document.getElementById('themeMoonIcon');
    const themeSunIcon = document.getElementById('themeSunIcon');

    const zoomSlider = document.getElementById('zoomSlider');
    const zoomValueBadge = document.getElementById('zoomValueBadge');
    const btnZoomReset = document.getElementById('btnZoomReset');

    let currentZoom = 1.0;
    let lastIconCord = '0, 0';
    let recentHistory = [];
    let customImageSrc = defaultCustomIcons;

    // ==========================================
    // 1. Theme (Dark / Light) Management
    // ==========================================
    function applyTheme(isDark) {
        if (isDark) {
            document.documentElement.classList.add('dark');
            if (themeMoonIcon) themeMoonIcon.style.display = 'none';
            if (themeSunIcon) themeSunIcon.style.display = 'block';
        } else {
            document.documentElement.classList.remove('dark');
            if (themeMoonIcon) themeMoonIcon.style.display = 'block';
            if (themeSunIcon) themeSunIcon.style.display = 'none';
        }
    }

    // Check stored theme from Chrome storage or localStorage
    chrome.storage.sync.get(['darkMode'], (result) => {
        let isDark = result.darkMode;
        if (typeof isDark === 'undefined') {
            isDark = localStorage.getItem('lumi_theme') === 'dark';
        }
        applyTheme(isDark);
    });

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const isDark = document.documentElement.classList.toggle('dark');
            applyTheme(isDark);
            localStorage.setItem('lumi_theme', isDark ? 'dark' : 'light');
            chrome.storage.sync.set({ darkMode: isDark });
        });
    }

    // ==========================================
    // 2. Zoom Slider Control (Thanh kéo thu phóng mượt mà)
    // ==========================================
    function setZoom(zoomValue) {
        currentZoom = parseFloat(zoomValue) || 1.0;
        if (currentZoom < 0.5) currentZoom = 0.5;
        if (currentZoom > 3.0) currentZoom = 3.0;

        const pct = Math.round(currentZoom * 100);
        if (zoomSlider && parseInt(zoomSlider.value, 10) !== pct) {
            zoomSlider.value = pct;
        }
        if (zoomValueBadge) {
            zoomValueBadge.innerText = pct + '%';
        }

        // Apply scale to the grid element
        if (imgSelect) {
            imgSelect.style.transform = `scale(${currentZoom})`;
            imgSelect.style.transformOrigin = 'top left';

            // Adjust container margin/size for smooth scrolling
            const gw = iconGridImg.naturalWidth || iconGridImg.width || 480;
            const gh = iconGridImg.naturalHeight || iconGridImg.height || 480;
            const container = document.getElementById('gridContainer');
            if (container) {
                imgSelect.style.marginRight = (gw * (currentZoom - 1.0)) + 'px';
                imgSelect.style.marginBottom = (gh * (currentZoom - 1.0)) + 'px';
            }
        }
    }

    if (zoomSlider) {
        zoomSlider.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10) / 100;
            setZoom(val);
        });
    }

    if (btnZoomReset) {
        btnZoomReset.addEventListener('click', () => {
            setZoom(1.0);
        });
    }

    // ==========================================
    // 2b. Background Color Swatches, Color Picker & Caro Toggle
    // ==========================================
    const colorSwatchButtons = document.querySelectorAll('.color-swatch-btn');
    const customColorInput = document.getElementById('customColorInput');
    const colorPickerLabel = document.getElementById('colorPickerLabel');
    const caroToggleBtn = document.getElementById('caroToggleBtn');
    const caroStatusBadge = document.getElementById('caroStatusBadge');
    const gridContainer = document.getElementById('gridContainer');
    const previewChecker = document.querySelector('.preview-checker');

    let currentType = '1'; // '1': All, '2': Menu, '0': Custom
    let currentBgColor = '#475569';
    let isCaroActive = false;

    // Màu nền mặc định riêng biệt cho từng màn hình
    const defaultScreenColors = {
        '1': '#475569', // All: Xám trung tính
        '2': '#cee8e9', // Menu: Xanh ngọc nhạt (tối ưu nhất cho các icon trắng của menu)
        '0': '#5b84a8'  // Custom: Xanh dương nhạt
    };

    function getScreenBgColor(type) {
        return localStorage.getItem('lumi_bg_color_' + type) 
            || (type === '2' ? '#cee8e9' : (localStorage.getItem('lumi_icon_color_hex') || defaultScreenColors[type] || '#475569'));
    }

    function getScreenCaro(type) {
        const val = localStorage.getItem('lumi_caro_' + type);
        if (val !== null) return val === '1';
        return localStorage.getItem('lumi_icon_caro') === '1';
    }

    function isColorLight(hex) {
        if (!hex) return false;
        let c = hex.replace('#', '');
        if (c.length === 3) c = c.split('').map(x => x + x).join('');
        const r = parseInt(c.substr(0, 2), 16) || 0;
        const g = parseInt(c.substr(2, 2), 16) || 0;
        const b = parseInt(c.substr(4, 2), 16) || 0;
        return ((0.299 * r + 0.587 * g + 0.114 * b) / 255) > 0.6;
    }

    function updateCaroDisplay() {
        if (!gridContainer || !previewChecker) return;

        if (isCaroActive) {
            const isLight = isColorLight(currentBgColor);
            const gridPattern = isLight
                ? 'repeating-conic-gradient(rgba(0, 0, 0, 0.12) 0% 25%, transparent 0% 50%)'
                : 'repeating-conic-gradient(rgba(255, 255, 255, 0.2) 0% 25%, transparent 0% 50%)';

            gridContainer.classList.add('has-caro');
            previewChecker.classList.add('has-caro');
            gridContainer.style.setProperty('background-image', gridPattern, 'important');
            gridContainer.style.backgroundSize = '16px 16px';
            previewChecker.style.setProperty('background-image', gridPattern, 'important');
            previewChecker.style.backgroundSize = '10px 10px';
        } else {
            gridContainer.classList.remove('has-caro');
            previewChecker.classList.remove('has-caro');
            gridContainer.style.setProperty('background-image', 'none', 'important');
            previewChecker.style.setProperty('background-image', 'none', 'important');
        }
    }

    function setBgColor(hexColor, shouldSave = true) {
        if (!hexColor) hexColor = '#475569';
        currentBgColor = hexColor.toLowerCase();

        // Check if color matches one of the preset swatches
        let matched = false;
        colorSwatchButtons.forEach(btn => {
            if (btn.dataset.color && btn.dataset.color.toLowerCase() === currentBgColor) {
                btn.classList.add('active');
                matched = true;
            } else {
                btn.classList.remove('active');
            }
        });

        // If not matched, activate the custom color picker icon
        if (colorPickerLabel) {
            if (!matched) {
                colorPickerLabel.classList.add('active');
            } else {
                colorPickerLabel.classList.remove('active');
            }
        }

        if (customColorInput) {
            customColorInput.value = currentBgColor.startsWith('#') ? currentBgColor : '#475569';
        }

        if (gridContainer) gridContainer.style.backgroundColor = currentBgColor;
        if (previewChecker) previewChecker.style.backgroundColor = currentBgColor;

        updateCaroDisplay();

        // Lưu riêng màu nền cho màn hình icon picker hiện tại
        if (shouldSave) {
            localStorage.setItem('lumi_bg_color_' + currentType, currentBgColor);
            localStorage.setItem('lumi_icon_color_hex', currentBgColor);
        }
    }

    function setCaro(enabled, shouldSave = true) {
        isCaroActive = !!enabled;
        if (caroToggleBtn) {
            if (isCaroActive) {
                caroToggleBtn.classList.add('active');
                if (caroStatusBadge) caroStatusBadge.innerText = 'Bật';
            } else {
                caroToggleBtn.classList.remove('active');
                if (caroStatusBadge) caroStatusBadge.innerText = 'Tắt';
            }
        }

        updateCaroDisplay();

        // Lưu riêng trạng thái caro cho màn hình hiện tại
        if (shouldSave) {
            localStorage.setItem('lumi_caro_' + currentType, isCaroActive ? '1' : '0');
            localStorage.setItem('lumi_icon_caro', isCaroActive ? '1' : '0');
        }
    }

    // Swatch click handlers
    colorSwatchButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            setBgColor(btn.dataset.color, true);
        });
    });

    // Color picker input handlers
    if (customColorInput) {
        customColorInput.addEventListener('input', (e) => {
            setBgColor(e.target.value, true);
        });
        customColorInput.addEventListener('change', (e) => {
            setBgColor(e.target.value, true);
        });
    }

    // Caro toggle button handler
    if (caroToggleBtn) {
        caroToggleBtn.addEventListener('click', () => {
            setCaro(!isCaroActive, true);
        });
    }

    // ==========================================
    // 3. Grid Generation & Hover/Click Handling
    // ==========================================
    function calcIconCord(gw, gh, iw, ih) {
        const ix = Math.floor(gw / iw);
        const iy = Math.floor(gh / ih);
        let s = '';

        for (let i = 0; i < iy; i++) {
            s += '<tr>';
            for (let j = 0; j < ix; j++) {
                const posX = j === 0 ? '0' : '-' + (j * iw);
                const posY = i === 0 ? '0' : '-' + (i * ih);
                const loc = `${posX}, ${posY}`;
                s += `<td style="width: ${iw}px; height: ${ih}px;" loc="${loc}" title="Tọa độ: ${loc}"></td>`;
            }
            s += '</tr>';
        }
        return s;
    }

    function funcDisplayImg(imgPos, action) {
        if (!imgPos) return;
        if (action === 'click') {
            lastIconCord = imgPos;
        }
        imgCord.innerText = imgPos;

        // Convert "-X, -Y" to CSS background-position "-Xpx -Ypx"
        const parts = imgPos.split(',').map(p => p.trim());
        const cssPos = `${parts[0]}px ${parts[1]}px`;
        imgPreview.style.backgroundPosition = cssPos;
    }

    // When the image finishes loading, build the grid
    iconGridImg.addEventListener('load', () => {
        const iconWidth = parseInt(iconWidthInp.value, 10) || 16;
        const iconHeight = parseInt(iconHeightInp.value, 10) || 16;

        const gridWidth = iconGridImg.naturalWidth || iconGridImg.width;
        const gridHeight = iconGridImg.naturalHeight || iconGridImg.height;

        // Setup background on container
        imgSelect.style.backgroundImage = `url("${iconGridImg.src}")`;
        imgSelect.style.width = gridWidth + 'px';
        imgSelect.style.height = gridHeight + 'px';

        // Setup preview box
        imgPreview.style.backgroundImage = `url("${iconGridImg.src}")`;
        imgPreview.style.width = iconWidth + 'px';
        imgPreview.style.height = iconHeight + 'px';

        // Set high-DPI crisp preview scale if small
        if (iconWidth <= 24) {
            imgPreview.style.transform = 'scale(1.5)';
        } else {
            imgPreview.style.transform = 'scale(1.0)';
        }

        // Render table cells
        tblSelect.innerHTML = calcIconCord(gridWidth, gridHeight, iconWidth, iconHeight);

        // Attach hover & click listeners to every cell
        tblSelect.querySelectorAll('td').forEach((icon) => {
            icon.addEventListener('click', (e) => {
                const loc = e.target.getAttribute('loc');
                funcDisplayImg(loc, 'click');

                // Highlight selected cell
                tblSelect.querySelectorAll('td.active').forEach(i => i.classList.remove('active'));
                icon.classList.add('active');

                // Add to recent history
                addToHistory(loc, iconGridImg.src, iconWidth, iconHeight);
            });

            icon.addEventListener('mouseenter', (e) => {
                const loc = e.target.getAttribute('loc');
                funcDisplayImg(loc, 'hover');
            });
        });

        // Restore preview on mouse leave
        tblSelect.addEventListener('mouseleave', () => {
            funcDisplayImg(lastIconCord);
        });

        // Re-apply current zoom
        setZoom(currentZoom);

        // Re-highlight the last selected cell if applicable
        const matchingCell = tblSelect.querySelector(`td[loc="${lastIconCord}"]`);
        if (matchingCell) {
            matchingCell.classList.add('active');
        }
    });

    // ==========================================
    // 4. Type Selector Logic (All, Menu, Custom)
    // ==========================================
    function selectType(typeVal) {
        currentType = typeVal;
        localStorage.setItem('lumi_last_icon_type', currentType);

        // Sync native select value
        if (iconTypesSelect.value !== typeVal) {
            iconTypesSelect.value = typeVal;
        }

        // Update pills active state
        typeButtons.forEach(btn => {
            if (btn && btn.dataset.type === typeVal) {
                btn.classList.add('active');
            } else if (btn) {
                btn.classList.remove('active');
            }
        });

        lastIconCord = '0, 0';
        imgCord.innerText = '0, 0';
        imgPreview.style.backgroundPosition = '0px 0px';

        // Tự động áp dụng màu nền & trạng thái Caro đã lưu riêng biệt cho màn hình này
        const colorForScreen = getScreenBgColor(currentType);
        const caroForScreen = getScreenCaro(currentType);
        setBgColor(colorForScreen, false);
        setCaro(caroForScreen, false);

        switch (typeVal) {
            case '1': // All
                iconWidthInp.value = 16;
                iconHeightInp.value = 16;
                inpIconSize.style.display = 'none';
                setZoom(1.0);
                iconGridImg.src = defaultAllIcons;
                break;
            case '2': // Menu
                iconWidthInp.value = 16;
                iconHeightInp.value = 16;
                inpIconSize.style.display = 'none';
                setZoom(1.5); // Default 1.5x zoom for Menu icons as in original extension
                iconGridImg.src = defaultMenuIcons;
                break;
            case '0': // Custom
                inpIconSize.style.display = 'flex';
                setZoom(1.0);
                iconGridImg.src = customImageSrc;
                break;
            default:
                break;
        }
    }

    // Connect pill clicks
    if (tabAll) tabAll.addEventListener('click', () => selectType('1'));
    if (tabMenu) tabMenu.addEventListener('click', () => selectType('2'));
    if (tabCustom) tabCustom.addEventListener('click', () => selectType('0'));

    // Connect legacy select change
    if (iconTypesSelect) {
        iconTypesSelect.addEventListener('change', (e) => {
            selectType(e.target.value);
        });
    }

    // Custom Size Update button
    if (btnUpdate) {
        btnUpdate.addEventListener('click', () => {
            iconGridImg.src = customImageSrc;
        });
    }

    // Custom file upload handler
    if (fileInput) {
        fileInput.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (event) => {
                    customImageSrc = event.target.result;
                    selectType('0');
                    iconGridImg.src = customImageSrc;
                    showToast('Đã tải ảnh tùy chỉnh: ' + file.name);
                };
                reader.readAsDataURL(file);
            }
        });
    }

    // ==========================================
    // 5. Copy & Toast Notification
    // ==========================================
    function showToast(msg) {
        if (!toast) return;
        if (toastMessage) toastMessage.innerText = msg || 'Đã sao chép vào bộ nhớ tạm!';
        toast.classList.add('show');
        clearTimeout(toast._timer);
        toast._timer = setTimeout(() => {
            toast.classList.remove('show');
        }, 1800);
    }

    function funcCopyCord() {
        if (!lastIconCord) return;
        window.navigator.clipboard.writeText(lastIconCord).then(() => {
            showToast(`Đã sao chép tọa độ: ${lastIconCord}`);
        }).catch(() => {
            showToast(`Tọa độ: ${lastIconCord}`);
        });
    }

    function funcCopyCss() {
        if (!lastIconCord) return;
        const parts = lastIconCord.split(',').map(p => p.trim());
        const cssString = `background-position: ${parts[0]}px ${parts[1]}px;`;
        window.navigator.clipboard.writeText(cssString).then(() => {
            showToast(`Đã sao chép CSS: ${cssString}`);
        });
    }

    if (btnCopy) btnCopy.addEventListener('click', funcCopyCord);
    if (btnCopyCss) btnCopyCss.addEventListener('click', funcCopyCss);

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
        // Ctrl+C: Copy coordinate
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
            // Only trigger if not actively selecting text
            const selection = window.getSelection().toString();
            if (!selection) {
                e.preventDefault();
                funcCopyCord();
                return;
            }
        }

        // Alt + 1/2/3 shortcuts
        if (e.altKey) {
            if (e.key === '1') {
                e.preventDefault();
                selectType('1');
            } else if (e.key === '2') {
                e.preventDefault();
                selectType('2');
            } else if (e.key === '3') {
                e.preventDefault();
                selectType('0');
            }
        }
    });

    // ==========================================
    // 6. Recent History Management
    // ==========================================
    function addToHistory(loc, imgSrc, w, h) {
        if (!loc || loc === '0, 0') return;

        // Remove if exists
        recentHistory = recentHistory.filter(item => item.loc !== loc);
        // Prepend new item
        recentHistory.unshift({ loc, imgSrc, w, h });
        // Keep top 6
        if (recentHistory.length > 6) recentHistory.pop();

        renderHistory();
    }

    function renderHistory() {
        if (!historyPills) return;
        if (recentHistory.length === 0) {
            historyPills.innerHTML = '<span style="color:var(--text-sub); font-size:11.5px;">(Chưa có icon nào)</span>';
            return;
        }

        historyPills.innerHTML = '';
        recentHistory.forEach(item => {
            const pill = document.createElement('button');
            pill.className = 'history-pill';
            pill.title = `Bấm để chọn lại & sao chép tọa độ ${item.loc}`;

            const parts = item.loc.split(',').map(p => p.trim());
            const pos = `${parts[0]}px ${parts[1]}px`;

            pill.innerHTML = `
                <span style="display:inline-block; width:16px; height:16px; background-image:url('${item.imgSrc}'); background-position:${pos}; background-repeat:no-repeat; image-rendering:pixelated; border-radius:2px; vertical-align:middle;"></span>
                <span>${item.loc}</span>
            `;

            pill.addEventListener('click', () => {
                funcDisplayImg(item.loc, 'click');
                funcCopyCord();

                // Highlight cell in grid if currently visible
                tblSelect.querySelectorAll('td.active').forEach(i => i.classList.remove('active'));
                const cell = tblSelect.querySelector(`td[loc="${item.loc}"]`);
                if (cell) {
                    cell.classList.add('active');
                    cell.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
                }
            });

            historyPills.appendChild(pill);
        });
    }

    // ==========================================
    // Initial Load: Khôi phục màn hình & màu nền cuối cùng đã chọn
    // ==========================================
    const lastUsedType = localStorage.getItem('lumi_last_icon_type') || '1';
    selectType(lastUsedType);
});
