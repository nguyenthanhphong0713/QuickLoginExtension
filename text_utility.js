(() => {
    'use strict';

    const THEME_STORAGE_KEY = 'ql_theme';
    const MODE_STORAGE_KEY = 'ql_text_utility_mode';
    const REALTIME_STORAGE_KEY = 'ql_text_utility_realtime';
    const AUTOCOPY_STORAGE_KEY = 'ql_text_utility_autocopy';

    // ---------------------------------------------------------
    // 1. SQL REPLACE / CASE Formatter (Ported from TextUtility)
    // ---------------------------------------------------------
    const sqlReplaceFormatter = (() => {
        const INDENT_UNIT = '    ';

        function stripPrefix(text) {
            if (!text || !text.trim()) return { cleaned: '', detectedMode: '' };
            const trimmed = text.trimStart();
            if (/^beautify:/i.test(trimmed)) {
                return { cleaned: trimmed.slice('Beautify:'.length).trimStart(), detectedMode: 'BEAUTIFY' };
            }
            if (/^unbeautify:/i.test(trimmed)) {
                return { cleaned: trimmed.slice('Unbeautify:'.length).trimStart(), detectedMode: 'UNBEAUTIFY' };
            }
            return { cleaned: text, detectedMode: '' };
        }

        function isWordChar(ch) {
            return /[a-zA-Z0-9_]/.test(ch);
        }

        function skipWhitespace(text, state) {
            while (state.index < text.length && /\s/.test(text[state.index])) {
                state.index++;
            }
        }

        function isKeywordAt(text, index, keyword) {
            const len = keyword.length;
            if (index + len > text.length) return false;
            if (index > 0 && isWordChar(text[index - 1])) return false;
            const slice = text.slice(index, index + len);
            if (slice.toUpperCase() !== keyword.toUpperCase()) return false;
            if (index + len < text.length && isWordChar(text[index + len])) return false;
            return true;
        }

        function isNextReplace(text, index) {
            if (!isKeywordAt(text, index, 'REPLACE')) return false;
            let lookAhead = index + 'REPLACE'.length;
            while (lookAhead < text.length && /\s/.test(text[lookAhead])) {
                lookAhead++;
            }
            return lookAhead < text.length && text[lookAhead] === '(';
        }

        function readStringLiteral(text, state) {
            const start = state.index;
            state.index++;
            while (state.index < text.length) {
                if (text[state.index] === "'") {
                    if (state.index + 1 < text.length && text[state.index + 1] === "'") {
                        state.index += 2;
                    } else {
                        state.index++;
                        break;
                    }
                } else {
                    state.index++;
                }
            }
            return text.slice(start, state.index);
        }

        function readLineComment(text, state) {
            const start = state.index;
            state.index += 2;
            while (state.index < text.length && text[state.index] !== '\r' && text[state.index] !== '\n') {
                state.index++;
            }
            return text.slice(start, state.index);
        }

        function readBlockComment(text, state) {
            const start = state.index;
            state.index += 2;
            while (state.index < text.length) {
                if (text[state.index] === '*' && state.index + 1 < text.length && text[state.index + 1] === '/') {
                    state.index += 2;
                    break;
                }
                state.index++;
            }
            return text.slice(start, state.index);
        }

        function readRawUntil(text, state, stopKeywords) {
            const start = state.index;
            let parenDepth = 0;

            while (state.index < text.length) {
                const ch = text[state.index];
                if (ch === "'") {
                    readStringLiteral(text, state);
                    continue;
                }
                if (ch === '-' && text[state.index + 1] === '-') {
                    readLineComment(text, state);
                    continue;
                }
                if (ch === '/' && text[state.index + 1] === '*') {
                    readBlockComment(text, state);
                    continue;
                }
                if (ch === '(') {
                    parenDepth++;
                    state.index++;
                    continue;
                }
                if (ch === ')') {
                    if (parenDepth === 0) break;
                    parenDepth--;
                    state.index++;
                    continue;
                }
                if (parenDepth === 0) {
                    if (stopKeywords.includes(',') && ch === ',') {
                        break;
                    }
                    const matchedKeyword = stopKeywords.find(
                        (kw) => kw !== ',' && isKeywordAt(text, state.index, kw)
                    );
                    if (matchedKeyword) break;
                }
                state.index++;
            }

            return text.slice(start, state.index).replace(/\s+/g, ' ').trim();
        }

        function parseExpression(text, state, stopKeywords) {
            skipWhitespace(text, state);
            if (isNextReplace(text, state.index)) {
                return parseFunction(text, state);
            }
            if (isKeywordAt(text, state.index, 'CASE')) {
                return parseCase(text, state);
            }
            return { type: 'text', text: readRawUntil(text, state, stopKeywords) };
        }

        function parseFunction(text, state) {
            const start = state.index;
            while (state.index < text.length && isWordChar(text[state.index])) {
                state.index++;
            }
            const functionName = text.slice(start, state.index);
            skipWhitespace(text, state);
            if (text[state.index] !== '(') return null;
            state.index++;

            const args = [];
            while (state.index < text.length) {
                skipWhitespace(text, state);
                if (state.index >= text.length) break;
                if (text[state.index] === ')') {
                    state.index++;
                    return { type: 'func', functionName, args };
                }

                const argNode = parseExpression(text, state, [',']);
                if (argNode && (argNode.type !== 'text' || argNode.text.length > 0)) {
                    args.push(argNode);
                }

                skipWhitespace(text, state);
                if (text[state.index] === ',') {
                    state.index++;
                }
            }

            return { type: 'func', functionName, args };
        }

        function parseCase(text, state) {
            if (!isKeywordAt(text, state.index, 'CASE')) return null;
            state.index += 'CASE'.length;

            const branches = [];
            let elseBranch = null;

            skipWhitespace(text, state);
            let switchExpr = null;
            if (!isKeywordAt(text, state.index, 'WHEN') && !isKeywordAt(text, state.index, 'ELSE') && !isKeywordAt(text, state.index, 'END')) {
                switchExpr = parseExpression(text, state, ['WHEN', 'ELSE', 'END']);
            }

            while (state.index < text.length) {
                skipWhitespace(text, state);
                if (isKeywordAt(text, state.index, 'WHEN')) {
                    state.index += 'WHEN'.length;
                    const cond = parseExpression(text, state, ['THEN']);
                    skipWhitespace(text, state);
                    if (isKeywordAt(text, state.index, 'THEN')) {
                        state.index += 'THEN'.length;
                    }
                    const result = parseExpression(text, state, ['WHEN', 'ELSE', 'END']);
                    branches.push({ cond, result });
                } else if (isKeywordAt(text, state.index, 'ELSE')) {
                    state.index += 'ELSE'.length;
                    elseBranch = parseExpression(text, state, ['END']);
                } else if (isKeywordAt(text, state.index, 'END')) {
                    state.index += 'END'.length;
                    break;
                } else {
                    state.index++;
                }
            }

            return { type: 'case', switchExpr, branches, elseBranch };
        }

        function formatNode(node, baseIndent, depth) {
            if (!node) return '';
            if (node.type === 'text') return node.text;

            const currentIndent = baseIndent + INDENT_UNIT.repeat(depth);
            const childIndent = baseIndent + INDENT_UNIT.repeat(depth + 1);

            if (node.type === 'func') {
                if (node.args.length === 0) return `${node.functionName}()`;
                const formattedArgs = node.args.map((arg) => {
                    const rendered = formatNode(arg, baseIndent, depth + 1);
                    return `${childIndent}${rendered}`;
                });
                return `${node.functionName}(\n${formattedArgs.join(',\n')}\n${currentIndent})`;
            }

            if (node.type === 'case') {
                const lines = [];
                const switchPart = node.switchExpr ? ` ${formatNode(node.switchExpr, baseIndent, depth)}` : '';
                lines.push(`CASE${switchPart}`);
                for (const branch of node.branches) {
                    const condStr = formatNode(branch.cond, baseIndent, depth + 1);
                    const resStr = formatNode(branch.result, baseIndent, depth + 1);
                    lines.push(`${childIndent}WHEN ${condStr} THEN ${resStr}`);
                }
                if (node.elseBranch) {
                    const elseStr = formatNode(node.elseBranch, baseIndent, depth + 1);
                    lines.push(`${childIndent}ELSE ${elseStr}`);
                }
                lines.push(`${currentIndent}END`);
                return lines.join('\n');
            }

            return '';
        }

        function beautify(input) {
            if (!input || !input.trim()) return '';
            const { cleaned } = stripPrefix(input.trimEnd());
            if (!cleaned.trim()) return '';

            let output = '';
            const state = { index: 0 };
            const len = cleaned.length;

            while (state.index < len) {
                const ch = cleaned[state.index];
                if (ch === "'") {
                    output += readStringLiteral(cleaned, state);
                    continue;
                }
                if (ch === '-' && cleaned[state.index + 1] === '-') {
                    output += readLineComment(cleaned, state);
                    continue;
                }
                if (ch === '/' && cleaned[state.index + 1] === '*') {
                    output += readBlockComment(cleaned, state);
                    continue;
                }

                if (isNextReplace(cleaned, state.index) || isKeywordAt(cleaned, state.index, 'CASE')) {
                    const lastNewline = output.lastIndexOf('\n');
                    const currentLine = lastNewline >= 0 ? output.slice(lastNewline + 1) : output;
                    const indentMatch = currentLine.match(/^([ \t]*)/);
                    const baseIndent = indentMatch ? indentMatch[1] : '';

                    const root = isNextReplace(cleaned, state.index)
                        ? parseFunction(cleaned, state)
                        : parseCase(cleaned, state);

                    if (root) {
                        output += formatNode(root, baseIndent, 0);
                        continue;
                    }
                }

                output += ch;
                state.index++;
            }

            return output.trimEnd();
        }

        function unbeautify(input) {
            if (!input || !input.trim()) return '';
            const { cleaned } = stripPrefix(input.trim());
            if (!cleaned.trim()) return '';

            let output = '';
            const state = { index: 0 };
            const len = cleaned.length;

            while (state.index < len) {
                const ch = cleaned[state.index];

                if (ch === "'") {
                    output += readStringLiteral(cleaned, state);
                } else if (ch === '-' && cleaned[state.index + 1] === '-') {
                    const commentText = readLineComment(cleaned, state).trimEnd();
                    if (output.length > 0 && !output.endsWith('\n')) {
                        output += '\n';
                    }
                    output += `${commentText}\n`;
                    while (state.index < len && (cleaned[state.index] === ' ' || cleaned[state.index] === '\t')) {
                        state.index++;
                    }
                } else if (ch === '/' && cleaned[state.index + 1] === '*') {
                    const blockComment = readBlockComment(cleaned, state);
                    if (output.length > 0 && !output.endsWith(' ') && !output.endsWith('\n')) {
                        output += ' ';
                    }
                    output += blockComment;
                    if (state.index < len && !/\s/.test(cleaned[state.index])) {
                        output += ' ';
                    }
                } else if (/\s/.test(ch)) {
                    while (state.index < len && /\s/.test(cleaned[state.index])) {
                        state.index++;
                    }
                    if (output.length > 0) {
                        const prev = output[output.length - 1];
                        if (prev !== '(' && prev !== ' ' && prev !== ',' && prev !== '\n' && prev !== '\r') {
                            if (state.index < len && cleaned[state.index] !== ')' && cleaned[state.index] !== ',') {
                                output += ' ';
                            }
                        }
                    }
                } else if (ch === ',') {
                    output = output.replace(/ +$/, '') + ', ';
                    state.index++;
                } else if (ch === '(') {
                    output = output.replace(/ +$/, '') + '(';
                    state.index++;
                } else if (ch === ')') {
                    output = output.replace(/ +$/, '') + ')';
                    state.index++;
                } else {
                    output += ch;
                    state.index++;
                }
            }

            return output.trim();
        }

        return { beautify, unbeautify };
    })();

    // ---------------------------------------------------------
    // 2. DOM Elements & State
    // ---------------------------------------------------------
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeMoonIcon = document.getElementById('themeMoonIcon');
    const themeSunIcon = document.getElementById('themeSunIcon');

    const conversionType = document.getElementById('conversionType');
    const separatorGroup = document.getElementById('separatorGroup');
    const separatorLabel = document.getElementById('separatorLabel');
    const separatorInput = document.getElementById('separatorInput');
    const presetPills = document.getElementById('presetPills');
    const wrapGroup = document.getElementById('wrapGroup');
    const wrapLabel = document.getElementById('wrapLabel');
    const wrapInput = document.getElementById('wrapInput');
    const wrapExpandBtn = document.getElementById('wrapExpandBtn');
    const wrapTypeGroup = document.getElementById('wrapTypeGroup');
    const wrapTypeSelect = document.getElementById('wrapTypeSelect');

    const realTimeToggle = document.getElementById('realTimeToggle');
    const autoCopyToggle = document.getElementById('autoCopyToggle');
    const swapBtn = document.getElementById('swapBtn');
    const convertBtn = document.getElementById('convertBtn');

    const sourceText = document.getElementById('sourceText');
    const resultText = document.getElementById('resultText');
    const sourceMeta = document.getElementById('sourceMeta');
    const resultMeta = document.getElementById('resultMeta');
    const pasteBtn = document.getElementById('pasteBtn');
    const clearSourceBtn = document.getElementById('clearSourceBtn');
    const copyResultBtn = document.getElementById('copyResultBtn');
    const copyResultLabel = document.getElementById('copyResultLabel');
    const statusMessage = document.getElementById('statusMessage');

    let autoConvertTimer = null;
    let copiedTimer = null;

    // ---------------------------------------------------------
    // 3. Theme Sync (Shared ql_theme)
    // ---------------------------------------------------------
    function applyTheme(isDark) {
        document.documentElement.classList.toggle('dark', isDark);
        if (themeMoonIcon) themeMoonIcon.style.display = isDark ? 'none' : 'block';
        if (themeSunIcon) themeSunIcon.style.display = isDark ? 'block' : 'none';
    }

    function initTheme() {
        const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        applyTheme(savedTheme === 'dark' || (!savedTheme && prefersDark));
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', () => {
            const isDark = !document.documentElement.classList.contains('dark');
            localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
            applyTheme(isDark);
        });
    }
    initTheme();

    // ---------------------------------------------------------
    // 4. Helpers
    // ---------------------------------------------------------
    function unescapeControlChars(value) {
        if (!value) return '';
        return value
            .replace(/\\n/g, '\n')
            .replace(/\\r/g, '\r')
            .replace(/\\t/g, '\t')
            .replace(/\\\\/g, '\\');
    }

    function splitToLines(text) {
        return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    }

    function applyWrap(item) {
        const wrapVal = wrapInput.value;
        if (!wrapVal) return item;
        if (wrapVal.includes('%s')) {
            return wrapVal.replace(/%s/g, item);
        }
        const mode = wrapTypeSelect.value || 'BOTH';
        const left = mode === 'BOTH' || mode === 'LEFT' ? wrapVal : '';
        const right = mode === 'BOTH' || mode === 'RIGHT' ? wrapVal : '';
        return `${left}${item}${right}`;
    }

    function updateMetaBadges() {
        const srcVal = sourceText.value;
        const resVal = resultText.value;
        const srcLines = srcVal ? splitToLines(srcVal).length : 0;
        const resLines = resVal ? splitToLines(resVal).length : 0;
        sourceMeta.textContent = `${srcLines} dòng • ${srcVal.length} ký tự`;
        resultMeta.textContent = `${resLines} dòng • ${resVal.length} ký tự`;
    }

    function setStatus(message, statusType = 'normal') {
        statusMessage.textContent = message;
        statusMessage.classList.remove('error', 'success');
        if (statusType === 'error') statusMessage.classList.add('error');
        if (statusType === 'success') statusMessage.classList.add('success');
    }

    async function copyResultToClipboard() {
        const text = resultText.value;
        if (!text) return;
        try {
            await navigator.clipboard.writeText(text);
            copyResultBtn.classList.add('copied');
            copyResultLabel.textContent = 'Copied!';
            if (copiedTimer) clearTimeout(copiedTimer);
            copiedTimer = setTimeout(() => {
                copyResultBtn.classList.remove('copied');
                copyResultLabel.textContent = 'Copy';
            }, 1500);
        } catch (err) {
            resultText.select();
            document.execCommand('copy');
        }
    }

    // ---------------------------------------------------------
    // 5. Dynamic Controls Visibility per Mode
    // ---------------------------------------------------------
    function updateControlsForMode() {
        const mode = conversionType.value;

        let showSeparator = true;
        let showPresets = true;
        let showWrap = true;
        let showWrapType = true;

        separatorLabel.textContent = 'Ký tự tách / gộp (Separator)';
        separatorInput.placeholder = 'VD: , hoặc ;';
        wrapLabel.textContent = 'Bọc chuỗi (Wrap / %s)';
        wrapInput.placeholder = "VD: ' hoặc N'%s'";

        if (mode === 'REGEX') {
            separatorLabel.textContent = 'Regex Pattern';
            separatorInput.placeholder = 'VD: \\d+ hoặc [A-Z0-9]+';
            wrapLabel.textContent = 'Join Matches bằng';
            wrapInput.placeholder = 'VD: \\n hoặc , ';
            showPresets = false;
            showWrapType = false;
        } else if (mode === 'SQL_IN') {
            wrapLabel.textContent = 'Quote tùy chọn (Mặc định tự động)';
            wrapInput.placeholder = "VD: ' hoặc bỏ trống";
            showSeparator = false;
            showWrapType = false;
        } else if (
            mode === 'DEDUP' ||
            mode === 'SORT_ASC' ||
            mode === 'SORT_DESC' ||
            mode === 'RM_EMPTY' ||
            mode === 'CLEAN_DB' ||
            mode === 'SQL_REPLACE_BEAUTIFY' ||
            mode === 'SQL_REPLACE_UNBEAUTIFY'
        ) {
            showSeparator = false;
            showWrap = false;
            showWrapType = false;
        }

        separatorGroup.classList.toggle('hidden', !showSeparator);
        presetPills.style.display = showPresets ? 'flex' : 'none';
        wrapGroup.classList.toggle('hidden', !showWrap);
        wrapTypeGroup.classList.toggle('hidden', !showWrapType);
    }

    // ---------------------------------------------------------
    // 6. Conversion Engine (All 11 Modes)
    // ---------------------------------------------------------
    function performConversion(forceCopy) {
        const rawSource = sourceText.value;
        if (!forceCopy && !rawSource) {
            resultText.value = '';
            updateMetaBadges();
            setStatus('Sẵn sàng xử lý chuỗi.');
            return;
        }

        if (!rawSource) {
            setStatus('Vui lòng nhập nội dung vào ô Source Input!', 'error');
            return;
        }

        const trimmed = rawSource.trim();
        if (/^beautify:/i.test(trimmed)) {
            resultText.value = sqlReplaceFormatter.beautify(rawSource);
            updateMetaBadges();
            setStatus('SQL Beautified successfully.', 'success');
            if (forceCopy || autoCopyToggle.checked) copyResultToClipboard();
            return;
        }
        if (/^unbeautify:/i.test(trimmed)) {
            resultText.value = sqlReplaceFormatter.unbeautify(rawSource);
            updateMetaBadges();
            setStatus('SQL Unbeautified successfully.', 'success');
            if (forceCopy || autoCopyToggle.checked) copyResultToClipboard();
            return;
        }

        const mode = conversionType.value;

        switch (mode) {
            case 'SPLIT': {
                const sep = unescapeControlChars(separatorInput.value);
                const normalized = sep ? trimmed.split(sep).join('\n') : trimmed;
                const parts = splitToLines(normalized);
                const formatted = parts.map((item) => applyWrap(item.trim()));
                resultText.value = formatted.join('\n');
                setStatus(`Split into ${formatted.length} line(s).`, 'success');
                break;
            }
            case 'JOIN': {
                const sep = unescapeControlChars(separatorInput.value);
                const lines = splitToLines(trimmed).map((line) => applyWrap(line).trim());
                resultText.value = lines.join(sep);
                setStatus(`Joined ${lines.length} line(s) into a single string.`, 'success');
                break;
            }
            case 'CLEAN_DB': {
                const lines = splitToLines(trimmed);
                const filtered = lines.filter((val) => !val.toLowerCase().includes('changed database context'));
                resultText.value = filtered.join('\n');
                setStatus(`Removed ${lines.length - filtered.length} 'Changed Database context' line(s).`, 'success');
                break;
            }
            case 'DEDUP': {
                const lines = splitToLines(trimmed);
                const seen = new Set();
                const uniqueLines = [];
                let duplicateCount = 0;
                for (const line of lines) {
                    const cleanLine = line.trim();
                    const key = cleanLine.toLowerCase();
                    if (!seen.has(key)) {
                        seen.add(key);
                        uniqueLines.push(cleanLine);
                    } else {
                        duplicateCount++;
                    }
                }
                resultText.value = uniqueLines.join('\n');
                setStatus(`Removed ${duplicateCount} duplicate(s). ${uniqueLines.length} unique line(s) remaining.`, 'success');
                break;
            }
            case 'SORT_ASC':
            case 'SORT_DESC': {
                const ascending = mode === 'SORT_ASC';
                const lines = splitToLines(trimmed)
                    .filter((line) => line.length > 0)
                    .map((line) => line.trim());
                lines.sort((a, b) => {
                    const cmp = a.localeCompare(b, undefined, { sensitivity: 'base' });
                    return ascending ? cmp : -cmp;
                });
                resultText.value = lines.join('\n');
                setStatus(`Sorted ${lines.length} line(s) ${ascending ? 'A → Z' : 'Z → A'}.`, 'success');
                break;
            }
            case 'RM_EMPTY': {
                const lines = splitToLines(trimmed);
                const nonEmpty = lines.filter((line) => line.trim().length > 0).map((line) => line.trim());
                resultText.value = nonEmpty.join('\n');
                setStatus(`Removed ${lines.length - nonEmpty.length} empty line(s). ${nonEmpty.length} line(s) remaining.`, 'success');
                break;
            }
            case 'SQL_IN': {
                const lines = splitToLines(trimmed)
                    .filter((line) => line.trim().length > 0)
                    .map((line) => line.trim());
                const allNumbers = lines.length > 0 && lines.every((line) => /^-?\d+(\.\d+)?$/.test(line));
                const quote = wrapInput.value ? wrapInput.value : (allNumbers ? '' : "'");
                const joined = lines.map((line) => `${quote}${line}${quote}`).join(', ');
                resultText.value = `IN (${joined})`;
                setStatus(`Generated SQL IN clause with ${lines.length} value(s). Type: ${allNumbers ? 'Numeric' : 'String'}`, 'success');
                break;
            }
            case 'REGEX': {
                const pattern = separatorInput.value;
                if (!pattern) {
                    resultText.value = '';
                    setStatus('Vui lòng nhập Regex Pattern!', 'error');
                    updateMetaBadges();
                    return;
                }
                try {
                    const regex = new RegExp(pattern, 'gm');
                    const matches = [];
                    let match;
                    while ((match = regex.exec(rawSource)) !== null) {
                        matches.push(match[0]);
                        if (match[0] === '') regex.lastIndex++;
                    }
                    const joinSep = unescapeControlChars(wrapInput.value);
                    resultText.value = matches.join(joinSep);
                    setStatus(`Found ${matches.length} match(es).`, 'success');
                } catch (err) {
                    resultText.value = `Invalid Regex Pattern: ${err.message}`;
                    setStatus(`Invalid Regex Pattern: ${err.message}`, 'error');
                }
                break;
            }
            case 'SQL_REPLACE_BEAUTIFY': {
                resultText.value = sqlReplaceFormatter.beautify(rawSource);
                setStatus('SQL Beautified successfully.', 'success');
                break;
            }
            case 'SQL_REPLACE_UNBEAUTIFY': {
                resultText.value = sqlReplaceFormatter.unbeautify(rawSource);
                setStatus('SQL Unbeautified successfully.', 'success');
                break;
            }
            default:
                break;
        }

        updateMetaBadges();
        if (forceCopy || autoCopyToggle.checked) {
            copyResultToClipboard();
        }
    }

    function scheduleAutoConvert() {
        updateMetaBadges();
        if (!realTimeToggle.checked) return;
        if (autoConvertTimer) clearTimeout(autoConvertTimer);
        autoConvertTimer = setTimeout(() => {
            performConversion(false);
        }, 200);
    }

    // ---------------------------------------------------------
    // 7. Event Listeners & Persistence
    // ---------------------------------------------------------
    const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
    if (savedMode && Array.from(conversionType.options).some((opt) => opt.value === savedMode)) {
        conversionType.value = savedMode;
    }

    const savedRealtime = localStorage.getItem(REALTIME_STORAGE_KEY);
    if (savedRealtime !== null) realTimeToggle.checked = savedRealtime === 'true';

    const savedAutocopy = localStorage.getItem(AUTOCOPY_STORAGE_KEY);
    if (savedAutocopy !== null) autoCopyToggle.checked = savedAutocopy === 'true';

    updateControlsForMode();
    updateMetaBadges();

    conversionType.addEventListener('change', () => {
        localStorage.setItem(MODE_STORAGE_KEY, conversionType.value);
        updateControlsForMode();
        scheduleAutoConvert();
    });

    realTimeToggle.addEventListener('change', () => {
        localStorage.setItem(REALTIME_STORAGE_KEY, String(realTimeToggle.checked));
        if (realTimeToggle.checked) scheduleAutoConvert();
    });

    autoCopyToggle.addEventListener('change', () => {
        localStorage.setItem(AUTOCOPY_STORAGE_KEY, String(autoCopyToggle.checked));
    });

    sourceText.addEventListener('input', scheduleAutoConvert);
    separatorInput.addEventListener('input', scheduleAutoConvert);
    wrapInput.addEventListener('input', scheduleAutoConvert);
    wrapTypeSelect.addEventListener('change', scheduleAutoConvert);
    resultText.addEventListener('input', updateMetaBadges);

    function setWrapExpanded(expanded) {
        wrapInput.classList.toggle('expanded', expanded);
        if (wrapExpandBtn) {
            wrapExpandBtn.classList.toggle('expanded', expanded);
        }
    }

    if (wrapExpandBtn) {
        wrapExpandBtn.addEventListener('click', () => {
            setWrapExpanded(!wrapInput.classList.contains('expanded'));
            wrapInput.focus();
        });
    }

    wrapInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !wrapInput.classList.contains('expanded')) {
            setWrapExpanded(true);
        }
    });

    wrapInput.addEventListener('paste', (e) => {
        const pasted = e.clipboardData ? e.clipboardData.getData('text') : '';
        if (pasted.includes('\n')) {
            setWrapExpanded(true);
        }
    });

    presetPills.addEventListener('click', (e) => {
        const pill = e.target.closest('.preset-pill');
        if (!pill) return;
        separatorInput.value = pill.dataset.sep || '';
        separatorInput.focus();
        scheduleAutoConvert();
    });

    convertBtn.addEventListener('click', () => performConversion(true));

    function swapSourceAndResult() {
        const temp = sourceText.value;
        sourceText.value = resultText.value;
        resultText.value = temp;
        setStatus('Swapped source ⇄ result.');
        scheduleAutoConvert();
    }

    swapBtn.addEventListener('click', swapSourceAndResult);

    copyResultBtn.addEventListener('click', copyResultToClipboard);

    clearSourceBtn.addEventListener('click', () => {
        sourceText.value = '';
        resultText.value = '';
        updateMetaBadges();
        setStatus('Đã xóa nội dung.');
        sourceText.focus();
    });

    pasteBtn.addEventListener('click', async () => {
        try {
            const clip = await navigator.clipboard.readText();
            sourceText.value = clip;
            scheduleAutoConvert();
            sourceText.focus();
        } catch (err) {
            setStatus('Không thể đọc Clipboard từ trình duyệt.', 'error');
        }
    });

    // ---------------------------------------------------------
    // 8. Find & Replace (Ctrl + H / Ctrl + F)
    // ---------------------------------------------------------
    const openFindReplaceBtn = document.getElementById('openFindReplaceBtn');
    const findReplaceBar = document.getElementById('findReplaceBar');
    const frTargetBadge = document.getElementById('frTargetBadge');
    const frFindInput = document.getElementById('frFindInput');
    const frReplaceInput = document.getElementById('frReplaceInput');
    const frMatchCaseBtn = document.getElementById('frMatchCaseBtn');
    const frFindNextBtn = document.getElementById('frFindNextBtn');
    const frFindAllBtn = document.getElementById('frFindAllBtn');
    const frReplaceBtn = document.getElementById('frReplaceBtn');
    const frReplaceAllBtn = document.getElementById('frReplaceAllBtn');
    const frCloseBtn = document.getElementById('frCloseBtn');
    const frInfo = document.getElementById('frInfo');

    const sourceOverlay = document.getElementById('sourceOverlay');
    const resultOverlay = document.getElementById('resultOverlay');

    let activeEditor = sourceText;
    let isMatchCase = false;
    let lastFindIndex = -1;
    let lastFindLength = 0;

    function setActiveEditor(editor) {
        activeEditor = editor;
        if (frTargetBadge) {
            frTargetBadge.textContent = editor === resultText ? 'Result' : 'Source';
        }
    }

    sourceText.addEventListener('focus', () => setActiveEditor(sourceText));
    resultText.addEventListener('focus', () => setActiveEditor(resultText));

    function openFindReplace() {
        findReplaceBar.classList.add('open');
        const selected = activeEditor.value.slice(activeEditor.selectionStart, activeEditor.selectionEnd);
        if (selected && !selected.includes('\n')) {
            frFindInput.value = selected;
        }
        frFindInput.focus();
        frFindInput.select();
    }

    function closeFindReplace() {
        findReplaceBar.classList.remove('open');
        frInfo.textContent = '';
        activeEditor.focus();
    }

    function findNextInEditor() {
        const query = frFindInput.value;
        if (!query || !activeEditor) return;

        const text = activeEditor.value;
        const haystack = isMatchCase ? text : text.toLowerCase();
        const needle = isMatchCase ? query : query.toLowerCase();

        let startPos = activeEditor.selectionEnd;
        if (startPos > haystack.length) startPos = haystack.length;

        let idx = haystack.indexOf(needle, startPos);
        if (idx === -1) {
            idx = haystack.indexOf(needle, 0);
        }

        if (idx !== -1) {
            activeEditor.focus();
            activeEditor.setSelectionRange(idx, idx + query.length);
            scrollTextareaToIndex(activeEditor, idx);
            lastFindIndex = idx;
            lastFindLength = query.length;
            frInfo.textContent = '';
        } else {
            frInfo.textContent = 'Không tìm thấy.';
        }
    }

    function findAllInEditor() {
        const query = frFindInput.value;
        if (!query || !activeEditor) return;

        const text = activeEditor.value;
        const haystack = isMatchCase ? text : text.toLowerCase();
        const needle = isMatchCase ? query : query.toLowerCase();

        let count = 0;
        let idx = 0;
        let firstIdx = -1;

        while ((idx = haystack.indexOf(needle, idx)) !== -1) {
            if (firstIdx === -1) firstIdx = idx;
            count++;
            idx += needle.length;
        }

        if (count > 0) {
            activeEditor.focus();
            activeEditor.setSelectionRange(firstIdx, firstIdx + query.length);
            scrollTextareaToIndex(activeEditor, firstIdx);
            frInfo.textContent = `Tìm thấy ${count} kết quả.`;
        } else {
            frInfo.textContent = 'Không tìm thấy.';
        }
    }

    function replaceOneInEditor() {
        const query = frFindInput.value;
        if (!query || !activeEditor) return;

        if (activeEditor.selectionStart === activeEditor.selectionEnd && lastFindIndex !== -1 && lastFindLength > 0) {
            if (activeEditor.selectionStart === lastFindIndex + lastFindLength) {
                activeEditor.setSelectionRange(lastFindIndex, lastFindIndex + lastFindLength);
            }
        }

        const selText = activeEditor.value.slice(activeEditor.selectionStart, activeEditor.selectionEnd);
        const isMatched = isMatchCase ? selText === query : selText.toLowerCase() === query.toLowerCase();

        if (isMatched) {
            const rep = frReplaceInput.value;
            const start = activeEditor.selectionStart;
            const end = activeEditor.selectionEnd;
            activeEditor.setRangeText(rep, start, end, 'end');
            lastFindIndex = -1;
            if (activeEditor === sourceText) {
                scheduleAutoConvert();
            } else {
                updateMetaBadges();
            }
            findNextInEditor();
        } else {
            findNextInEditor();
        }
    }

    function replaceAllInEditor() {
        const query = frFindInput.value;
        if (!query || !activeEditor) return;

        const text = activeEditor.value;
        const rep = frReplaceInput.value;
        const haystack = isMatchCase ? text : text.toLowerCase();
        const needle = isMatchCase ? query : query.toLowerCase();

        let count = 0;
        let idx = 0;
        let lastEnd = 0;
        let result = '';

        while ((idx = haystack.indexOf(needle, idx)) !== -1) {
            result += text.slice(lastEnd, idx) + rep;
            idx += needle.length;
            lastEnd = idx;
            count++;
        }

        if (count > 0) {
            result += text.slice(lastEnd);
            activeEditor.value = result;
            if (activeEditor === sourceText) {
                scheduleAutoConvert();
            } else {
                updateMetaBadges();
            }
            frInfo.textContent = `Đã thay thế ${count} vị trí.`;
            setStatus(`Replaced ${count} occurrence(s).`, 'success');
        } else {
            frInfo.textContent = 'Không tìm thấy.';
        }
    }

    function scrollTextareaToIndex(textarea, charIndex) {
        const linesBefore = textarea.value.slice(0, charIndex).split('\n').length - 1;
        const style = window.getComputedStyle(textarea);
        const lineHeight = parseFloat(style.lineHeight) || 20;
        const targetTop = linesBefore * lineHeight;
        if (targetTop < textarea.scrollTop || targetTop > textarea.scrollTop + textarea.clientHeight - lineHeight * 2) {
            textarea.scrollTop = Math.max(0, targetTop - textarea.clientHeight / 3);
        }
    }

    if (openFindReplaceBtn) openFindReplaceBtn.addEventListener('click', openFindReplace);
    if (frCloseBtn) frCloseBtn.addEventListener('click', closeFindReplace);
    if (frMatchCaseBtn) {
        frMatchCaseBtn.addEventListener('click', () => {
            isMatchCase = !isMatchCase;
            frMatchCaseBtn.classList.toggle('active', isMatchCase);
        });
    }
    if (frFindNextBtn) frFindNextBtn.addEventListener('click', findNextInEditor);
    if (frFindAllBtn) frFindAllBtn.addEventListener('click', findAllInEditor);
    if (frReplaceBtn) frReplaceBtn.addEventListener('click', replaceOneInEditor);
    if (frReplaceAllBtn) frReplaceAllBtn.addEventListener('click', replaceAllInEditor);
    if (frFindInput) {
        frFindInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                findNextInEditor();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeFindReplace();
            }
        });
    }
    if (frReplaceInput) {
        frReplaceInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                replaceOneInEditor();
            } else if (e.key === 'Escape') {
                e.preventDefault();
                closeFindReplace();
            }
        });
    }

    // ---------------------------------------------------------
    // 9. VSCode Multi-Cursor / Column Selection & Editor Shortcuts
    // ---------------------------------------------------------
    function measureCharMetrics(textarea) {
        const style = window.getComputedStyle(textarea);
        const probe = document.createElement('span');
        probe.textContent = 'MMMMMMMMMM';
        probe.style.fontFamily = style.fontFamily;
        probe.style.fontSize = style.fontSize;
        probe.style.letterSpacing = style.letterSpacing;
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.whiteSpace = 'pre';
        document.body.appendChild(probe);
        const charWidth = probe.getBoundingClientRect().width / 10;
        document.body.removeChild(probe);

        const fontSize = parseFloat(style.fontSize) || 13;
        const rawLineHeight = parseFloat(style.lineHeight);
        const lineHeight = Number.isFinite(rawLineHeight) ? rawLineHeight : fontSize * 1.55;

        return {
            charWidth: charWidth || 7.8,
            lineHeight,
            paddingLeft: parseFloat(style.paddingLeft) || 14,
            paddingTop: parseFloat(style.paddingTop) || 14
        };
    }

    function getLineInfos(text) {
        const lines = [];
        let start = 0;
        for (let i = 0; i <= text.length; i++) {
            if (i === text.length || text[i] === '\n') {
                const rawEnd = i > start && text[i - 1] === '\r' ? i - 1 : i;
                lines.push({
                    start,
                    contentLength: rawEnd - start
                });
                start = i + 1;
            }
        }
        return lines;
    }

    function getLineColFromIndex(lines, index) {
        for (let i = 0; i < lines.length; i++) {
            const lineEnd = lines[i].start + lines[i].contentLength;
            if (index <= lineEnd || i === lines.length - 1) {
                return { line: i, col: Math.max(0, Math.min(index - lines[i].start, lines[i].contentLength)) };
            }
        }
        return { line: 0, col: 0 };
    }

    function findNextWordBoundary(lineText, col, moveRight) {
        if (moveRight) {
            let i = col;
            while (i < lineText.length && /\s/.test(lineText[i])) i++;
            while (i < lineText.length && /\w/.test(lineText[i])) i++;
            if (i === col && i < lineText.length) i++;
            return i;
        }
        let i = col;
        while (i > 0 && /\s/.test(lineText[i - 1])) i--;
        while (i > 0 && /\w/.test(lineText[i - 1])) i--;
        if (i === col && i > 0) i--;
        return i;
    }

    function attachEditorShortcuts(textarea, overlayEl) {
        const colState = {
            active: false,
            anchorLine: 0,
            anchorCol: 0,
            activeLine: 0,
            activeCol: 0
        };

        function clearColumnSelection() {
            if (!colState.active) return;
            colState.active = false;
            if (overlayEl) overlayEl.innerHTML = '';
        }

        function renderColumnOverlay() {
            if (!overlayEl) return;
            if (!colState.active) {
                overlayEl.innerHTML = '';
                return;
            }

            const metrics = measureCharMetrics(textarea);
            const lines = getLineInfos(textarea.value);
            const minLine = Math.max(0, Math.min(colState.anchorLine, colState.activeLine));
            const maxLine = Math.min(lines.length - 1, Math.max(colState.anchorLine, colState.activeLine));
            const minCol = Math.min(colState.anchorCol, colState.activeCol);
            const maxCol = Math.max(colState.anchorCol, colState.activeCol);

            const fragment = document.createDocumentFragment();
            const scrollLeft = textarea.scrollLeft;
            const scrollTop = textarea.scrollTop;

            for (let lineIdx = minLine; lineIdx <= maxLine; lineIdx++) {
                const top = metrics.paddingTop + lineIdx * metrics.lineHeight - scrollTop;
                const left = metrics.paddingLeft + minCol * metrics.charWidth - scrollLeft;
                const width = (maxCol - minCol) * metrics.charWidth;

                const el = document.createElement('div');
                if (width <= 1) {
                    el.className = 'col-caret';
                    el.style.left = `${left}px`;
                    el.style.top = `${top + 1}px`;
                    el.style.height = `${Math.max(12, metrics.lineHeight - 2)}px`;
                } else {
                    el.className = 'col-rect';
                    el.style.left = `${left}px`;
                    el.style.top = `${top + 1}px`;
                    el.style.width = `${width}px`;
                    el.style.height = `${Math.max(12, metrics.lineHeight - 2)}px`;
                }
                fragment.appendChild(el);
            }

            overlayEl.innerHTML = '';
            overlayEl.appendChild(fragment);
        }

        function ensureColumnInitialized() {
            if (colState.active) return;
            const lines = getLineInfos(textarea.value);
            const pos = getLineColFromIndex(lines, textarea.selectionStart);
            colState.active = true;
            colState.anchorLine = pos.line;
            colState.anchorCol = pos.col;
            colState.activeLine = pos.line;
            colState.activeCol = pos.col;
        }

        function syncTextareaCursorToActive() {
            const lines = getLineInfos(textarea.value);
            const clampedLine = Math.max(0, Math.min(colState.activeLine, lines.length - 1));
            const targetCol = Math.min(colState.activeCol, lines[clampedLine].contentLength);
            const idx = lines[clampedLine].start + targetCol;
            textarea.setSelectionRange(idx, idx);
        }

        function applyColumnEdit(insertText, deleteDirection) {
            const text = textarea.value;
            const rawLines = text.split('\n');
            const minLine = Math.max(0, Math.min(colState.anchorLine, colState.activeLine));
            const maxLine = Math.min(rawLines.length - 1, Math.max(colState.anchorLine, colState.activeLine));
            const minCol = Math.min(colState.anchorCol, colState.activeCol);
            const maxCol = Math.max(colState.anchorCol, colState.activeCol);

            const insertedLines = insertText !== null ? insertText.replace(/\r\n/g, '\n').split('\n') : null;
            const isMultiLinePaste = insertedLines && insertedLines.length === (maxLine - minLine + 1);

            for (let i = minLine; i <= maxLine; i++) {
                let line = rawLines[i];
                const padNeeded = Math.max(0, minCol - line.length);
                if (padNeeded > 0 && insertText !== null) {
                    line = line + ' '.repeat(padNeeded);
                }

                const startCol = Math.min(minCol, line.length);
                const endCol = Math.min(maxCol, line.length);

                if (insertText !== null) {
                    const chunk = isMultiLinePaste ? insertedLines[i - minLine] : insertText;
                    rawLines[i] = line.slice(0, startCol) + chunk + line.slice(endCol);
                } else if (endCol > startCol) {
                    rawLines[i] = line.slice(0, startCol) + line.slice(endCol);
                } else if (deleteDirection === 'backward' && startCol > 0) {
                    rawLines[i] = line.slice(0, startCol - 1) + line.slice(startCol);
                } else if (deleteDirection === 'forward' && startCol < line.length) {
                    rawLines[i] = line.slice(0, startCol) + line.slice(startCol + 1);
                }
            }

            textarea.value = rawLines.join('\n');

            if (insertText !== null) {
                const delta = isMultiLinePaste ? insertedLines[0].length : insertText.length;
                colState.anchorCol = minCol + delta;
                colState.activeCol = minCol + delta;
            } else if (maxCol > minCol) {
                colState.anchorCol = minCol;
                colState.activeCol = minCol;
            } else if (deleteDirection === 'backward' && minCol > 0) {
                colState.anchorCol = minCol - 1;
                colState.activeCol = minCol - 1;
            }

            syncTextareaCursorToActive();
            renderColumnOverlay();

            if (textarea === sourceText) {
                scheduleAutoConvert();
            } else {
                updateMetaBadges();
            }
        }

        function moveLines(moveUp) {
            const lines = textarea.value.split('\n');
            const infoLines = getLineInfos(textarea.value);
            const startInfo = getLineColFromIndex(infoLines, textarea.selectionStart);
            const endInfo = getLineColFromIndex(infoLines, textarea.selectionEnd);

            const fromLine = startInfo.line;
            const toLine = endInfo.line;

            if (moveUp && fromLine === 0) return;
            if (!moveUp && toLine >= lines.length - 1) return;

            if (moveUp) {
                const moved = lines.splice(fromLine - 1, 1)[0];
                lines.splice(toLine, 0, moved);
                textarea.value = lines.join('\n');
                const newInfos = getLineInfos(textarea.value);
                const newStart = newInfos[fromLine - 1].start + Math.min(startInfo.col, newInfos[fromLine - 1].contentLength);
                const newEnd = newInfos[toLine - 1].start + Math.min(endInfo.col, newInfos[toLine - 1].contentLength);
                textarea.setSelectionRange(newStart, newEnd);
            } else {
                const moved = lines.splice(toLine + 1, 1)[0];
                lines.splice(fromLine, 0, moved);
                textarea.value = lines.join('\n');
                const newInfos = getLineInfos(textarea.value);
                const newStart = newInfos[fromLine + 1].start + Math.min(startInfo.col, newInfos[fromLine + 1].contentLength);
                const newEnd = newInfos[toLine + 1].start + Math.min(endInfo.col, newInfos[toLine + 1].contentLength);
                textarea.setSelectionRange(newStart, newEnd);
            }

            if (textarea === sourceText) {
                scheduleAutoConvert();
            } else {
                updateMetaBadges();
            }
        }

        function indentSelectedLines(outdent) {
            const lines = textarea.value.split('\n');
            const infoLines = getLineInfos(textarea.value);
            const startInfo = getLineColFromIndex(infoLines, textarea.selectionStart);
            const endInfo = getLineColFromIndex(infoLines, textarea.selectionEnd);

            for (let i = startInfo.line; i <= endInfo.line; i++) {
                if (outdent) {
                    lines[i] = lines[i].replace(/^( {1,4}|\t)/, '');
                } else {
                    lines[i] = '    ' + lines[i];
                }
            }

            textarea.value = lines.join('\n');
            const newInfos = getLineInfos(textarea.value);
            const newStart = newInfos[startInfo.line].start;
            const newEnd = newInfos[endInfo.line].start + newInfos[endInfo.line].contentLength;
            textarea.setSelectionRange(newStart, newEnd);

            if (textarea === sourceText) {
                scheduleAutoConvert();
            } else {
                updateMetaBadges();
            }
        }

        textarea.addEventListener('scroll', renderColumnOverlay, { passive: true });
        textarea.addEventListener('mousedown', clearColumnSelection);
        textarea.addEventListener('blur', clearColumnSelection);

        textarea.addEventListener('keydown', async (e) => {
            const key = e.key;
            const isCtrl = e.ctrlKey || e.metaKey;
            const isShift = e.shiftKey;
            const isAlt = e.altKey;

            // Alt + Up / Down: Move lines
            if (isAlt && !isShift && !isCtrl && (key === 'ArrowUp' || key === 'ArrowDown')) {
                e.preventDefault();
                clearColumnSelection();
                moveLines(key === 'ArrowUp');
                return;
            }

            // Tab / Shift+Tab: Indent / Outdent when text is selected
            if (!isAlt && !isCtrl && key === 'Tab' && (isShift || textarea.selectionStart !== textarea.selectionEnd)) {
                e.preventDefault();
                clearColumnSelection();
                indentSelectedLines(isShift);
                return;
            }

            // Column Selection Vertical: Ctrl+Shift+Up/Down OR Shift+Alt+Up/Down
            const isVerticalColShortcut =
                ((isCtrl && isShift && !isAlt) || (isAlt && isShift && !isCtrl)) &&
                (key === 'ArrowUp' || key === 'ArrowDown');

            if (isVerticalColShortcut) {
                e.preventDefault();
                ensureColumnInitialized();
                const lines = getLineInfos(textarea.value);
                if (key === 'ArrowUp' && colState.activeLine > 0) {
                    colState.activeLine--;
                } else if (key === 'ArrowDown' && colState.activeLine < lines.length - 1) {
                    colState.activeLine++;
                }
                syncTextareaCursorToActive();
                renderColumnOverlay();
                return;
            }

            // Column Selection Horizontal: Shift+Alt+Left/Right OR (when active) Ctrl+Shift/Shift+Left/Right
            const isHorizontalColShortcut =
                (isAlt && isShift && (key === 'ArrowLeft' || key === 'ArrowRight')) ||
                (colState.active && isShift && (key === 'ArrowLeft' || key === 'ArrowRight'));

            if (isHorizontalColShortcut) {
                e.preventDefault();
                ensureColumnInitialized();
                const lines = textarea.value.split('\n');
                const currentLineText = lines[colState.activeLine] || '';
                if (isCtrl) {
                    colState.activeCol = findNextWordBoundary(currentLineText, colState.activeCol, key === 'ArrowRight');
                } else {
                    colState.activeCol = Math.max(0, colState.activeCol + (key === 'ArrowRight' ? 1 : -1));
                }
                syncTextareaCursorToActive();
                renderColumnOverlay();
                return;
            }

            if (!colState.active) return;

            if (key === 'Escape') {
                e.preventDefault();
                clearColumnSelection();
                return;
            }

            if (!isAlt && !isShift && isCtrl && key.toLowerCase() === 'c') {
                e.preventDefault();
                const rawLines = textarea.value.split('\n');
                const minLine = Math.max(0, Math.min(colState.anchorLine, colState.activeLine));
                const maxLine = Math.min(rawLines.length - 1, Math.max(colState.anchorLine, colState.activeLine));
                const minCol = Math.min(colState.anchorCol, colState.activeCol);
                const maxCol = Math.max(colState.anchorCol, colState.activeCol);
                const copied = [];
                for (let i = minLine; i <= maxLine; i++) {
                    copied.push(rawLines[i].slice(minCol, maxCol));
                }
                await navigator.clipboard.writeText(copied.join('\n')).catch(() => {});
                return;
            }

            if (!isAlt && !isShift && isCtrl && key.toLowerCase() === 'x') {
                e.preventDefault();
                const rawLines = textarea.value.split('\n');
                const minLine = Math.max(0, Math.min(colState.anchorLine, colState.activeLine));
                const maxLine = Math.min(rawLines.length - 1, Math.max(colState.anchorLine, colState.activeLine));
                const minCol = Math.min(colState.anchorCol, colState.activeCol);
                const maxCol = Math.max(colState.anchorCol, colState.activeCol);
                const copied = [];
                for (let i = minLine; i <= maxLine; i++) {
                    copied.push(rawLines[i].slice(minCol, maxCol));
                }
                await navigator.clipboard.writeText(copied.join('\n')).catch(() => {});
                applyColumnEdit(null, 'backward');
                return;
            }

            if (!isAlt && !isShift && isCtrl && key.toLowerCase() === 'v') {
                e.preventDefault();
                try {
                    const clip = await navigator.clipboard.readText();
                    applyColumnEdit(clip, null);
                } catch (err) {
                    // Clipboard blocked
                }
                return;
            }

            if (!isAlt && !isCtrl && (key === 'Backspace' || key === 'Delete')) {
                e.preventDefault();
                applyColumnEdit(null, key === 'Backspace' ? 'backward' : 'forward');
                return;
            }

            if (!isAlt && !isCtrl && !isShift && (key === 'ArrowLeft' || key === 'ArrowRight')) {
                e.preventDefault();
                const nextCol = Math.max(0, colState.activeCol + (key === 'ArrowRight' ? 1 : -1));
                colState.anchorCol = nextCol;
                colState.activeCol = nextCol;
                syncTextareaCursorToActive();
                renderColumnOverlay();
                return;
            }

            if (!isAlt && !isCtrl && !isShift && (key === 'ArrowUp' || key === 'ArrowDown')) {
                clearColumnSelection();
                return;
            }

            if (!isAlt && !isCtrl && key.length === 1) {
                e.preventDefault();
                applyColumnEdit(key, null);
            }
        });
    }

    attachEditorShortcuts(sourceText, sourceOverlay);
    attachEditorShortcuts(resultText, resultOverlay);

    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
            e.preventDefault();
            performConversion(true);
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
            e.preventDefault();
            swapSourceAndResult();
        } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
            e.preventDefault();
            copyResultToClipboard();
        } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key.toLowerCase() === 'h' || e.key.toLowerCase() === 'f')) {
            e.preventDefault();
            openFindReplace();
        }
    });
})();
