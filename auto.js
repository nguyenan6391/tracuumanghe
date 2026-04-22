/**
 * auto.js — Engine Đánh Mã Tự Động
 * Chiến lược: Inverted Keyword Index từ Lịch sử + Fuzzy Search Danh mục Chuẩn + Context Boost
 */

(function () {
    'use strict';

    // =====================================================================================
    // 0. AUTH CHECK
    // =====================================================================================
    if (!localStorage.getItem('token')) {
        window.location.href = 'login.html';
    }

    // 0.1 ROLE-BASED UI
    const userData = JSON.parse(localStorage.getItem('user') || '{}');
    if (userData.role === 'admin') {
        document.getElementById('scope-global-wrapper').style.display = 'flex';
    }

    // =====================================================================================
    // 0. THEME
    // =====================================================================================
    const themeToggle = document.getElementById('theme-toggle');
    const sunIcon = document.querySelector('.sun-icon');
    const moonIcon = document.querySelector('.moon-icon');
    let currentTheme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', currentTheme);
    updateThemeIcon(currentTheme);
    themeToggle.addEventListener('click', () => {
        currentTheme = currentTheme === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', currentTheme);
        localStorage.setItem('theme', currentTheme);
        updateThemeIcon(currentTheme);
    });
    function updateThemeIcon(t) {
        if (!sunIcon || !moonIcon) return;
        sunIcon.style.display = t === 'dark' ? 'none' : 'block';
        moonIcon.style.display = t === 'dark' ? 'block' : 'none';
        const h = document.getElementById('training-help'); if (h) h.style.display = 'none';
    }

    // =====================================================================================
    // 1. GLOBAL STATE
    // =====================================================================================
    let historyJobIndex = {};      // token → { ma_nghe: count }
    let historyIndustryIndex = {}; // token → { ma_nganh: count }
    let historyRawFull = [];       // mảng full để fuzzy match mô tả gốc
    let catalogNghe = [];          // [{ code, name }] từ data-manghe.xlsx
    let catalogNganh = [];         // [{ code, name }] từ data-manganh.xlsx
    let historyLoaded = false;
    let batchResultData = [];      // kết quả batch để download
    let trainingQueue = [];        // danh sách các dòng vừa sửa/xác nhận để cộng dồn vào custom_data.js
    let confirmedNghe = null;      // { code, name } mà cán bộ đã xác nhận
    let confirmedNganh = null;
    let lastInput = {};            // lưu input để ghi lịch sử

    // =====================================================================================
    // 2. VIETNAMESE TEXT UTILITIES
    // =====================================================================================
    const VN_MAP = {
        'à': 'a', 'á': 'a', 'ả': 'a', 'ã': 'a', 'ạ': 'a',
        'ă': 'a', 'ắ': 'a', 'ằ': 'a', 'ẳ': 'a', 'ẵ': 'a', 'ặ': 'a',
        'â': 'a', 'ấ': 'a', 'ầ': 'a', 'ẩ': 'a', 'ẫ': 'a', 'ậ': 'a',
        'è': 'e', 'é': 'e', 'ẻ': 'e', 'ẽ': 'e', 'ẹ': 'e',
        'ê': 'e', 'ế': 'e', 'ề': 'e', 'ể': 'e', 'ễ': 'e', 'ệ': 'e',
        'ì': 'i', 'í': 'i', 'ỉ': 'i', 'ĩ': 'i', 'ị': 'i',
        'ò': 'o', 'ó': 'o', 'ỏ': 'o', 'õ': 'o', 'ọ': 'o',
        'ô': 'o', 'ố': 'o', 'ồ': 'o', 'ổ': 'o', 'ỗ': 'o', 'ộ': 'o',
        'ơ': 'o', 'ớ': 'o', 'ờ': 'o', 'ở': 'o', 'ỡ': 'o', 'ợ': 'o',
        'ù': 'u', 'ú': 'u', 'ủ': 'u', 'ũ': 'u', 'ụ': 'u',
        'ư': 'u', 'ứ': 'u', 'ừ': 'u', 'ử': 'u', 'ữ': 'u', 'ự': 'u',
        'ỳ': 'y', 'ý': 'y', 'ỷ': 'y', 'ỹ': 'y', 'ỵ': 'y',
        'đ': 'd',
        'À': 'a', 'Á': 'a', 'Ả': 'a', 'Ã': 'a', 'Ạ': 'a',
        'Ă': 'a', 'Ắ': 'a', 'Ằ': 'a', 'Ẳ': 'a', 'Ẵ': 'a', 'Ặ': 'a',
        'Â': 'a', 'Ấ': 'a', 'Ầ': 'a', 'Ẩ': 'a', 'Ẫ': 'a', 'Ậ': 'a',
        'È': 'e', 'É': 'e', 'Ẻ': 'e', 'Ẽ': 'e', 'Ẹ': 'e',
        'Ê': 'e', 'Ế': 'e', 'Ề': 'e', 'Ể': 'e', 'Ễ': 'e', 'Ệ': 'e',
        'Ì': 'i', 'Í': 'i', 'Ỉ': 'i', 'Ĩ': 'i', 'Ị': 'i',
        'Ò': 'o', 'Ó': 'o', 'Ỏ': 'o', 'Õ': 'o', 'Ọ': 'o',
        'Ô': 'o', 'Ố': 'o', 'Ồ': 'o', 'Ổ': 'o', 'Ỗ': 'o', 'Ộ': 'o',
        'Ơ': 'o', 'Ớ': 'o', 'Ờ': 'o', 'Ở': 'o', 'Ỡ': 'o', 'Ợ': 'o',
        'Ù': 'u', 'Ú': 'u', 'Ủ': 'u', 'Ũ': 'u', 'Ụ': 'u',
        'Ư': 'u', 'Ứ': 'u', 'Ừ': 'u', 'Ử': 'u', 'Ữ': 'u', 'Ự': 'u',
        'Ỳ': 'y', 'Ý': 'y', 'Ỷ': 'y', 'Ỹ': 'y', 'Ỵ': 'y',
        'Đ': 'd'
    };

    function normalizeVN(str) {
        if (!str) return '';
        let norm = str.toLowerCase().replace(/[^\u0000-\u007E]/g, c => VN_MAP[c] || c)
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ').trim();

        // Áp dụng từ điển viết tắt nếu có (từ tu_viet_tat.js)
        if (typeof DICTIONARY !== 'undefined') {
            const words = norm.split(' ');
            for (let i = 0; i < words.length; i++) {
                if (DICTIONARY[words[i]]) {
                    words[i] = DICTIONARY[words[i]];
                }
            }
            norm = words.join(' ');
        }
        return norm;
    }

    // Danh sách "Bẫy từ phổ biến" (Stop words) sẽ bị giảm trọng số
    const STOP_WORDS = ['lam', 'day', 'ban', 'cho', 'tho', 'nhan vien', 'nguoi', 'co so', 'cua hang', 'cong ty', 'doanh nghiep', 'vien chuc'];

    // Lấy các token từ 1-2 từ (unigrams + bigrams)
    function tokenize(str) {
        const norm = normalizeVN(str);
        const words = norm.split(' ').filter(w => w.length >= 2);
        const tokens = [...words];
        // Thêm bigrams
        for (let i = 0; i < words.length - 1; i++) {
            tokens.push(words[i] + ' ' + words[i + 1]);
        }
        // Thêm trigrams nếu từ quan trọng
        for (let i = 0; i < words.length - 2; i++) {
            tokens.push(words[i] + ' ' + words[i + 1] + ' ' + words[i + 2]);
        }
        return tokens;
    }

    // Bigram Dice Coefficient - so sánh độ tương đồng 2 chuỗi
    function bigramDice(a, b) {
        if (!a || !b) return 0;
        if (a === b) return 1;
        const bigrams = s => {
            const set = new Set();
            for (let i = 0; i < s.length - 1; i++) set.add(s.substring(i, i + 2));
            return set;
        };
        const ba = bigrams(a), bb = bigrams(b);
        let intersection = 0;
        ba.forEach(bg => { if (bb.has(bg)) intersection++; });
        return (2 * intersection) / (ba.size + bb.size) || 0;
    }

    // =====================================================================================
    // 3. XÂY DỰNG INVERTED INDEX TỪ LỊCH SỬ
    // =====================================================================================
    function buildHistoryIndex(rows) {
        historyJobIndex = {};
        historyIndustryIndex = {};
        historyRawFull = [];

        const processRowOriginal = (row, globalWeight) => {
            const p16 = getCol(row, ['P16', 'P16.']) || '';
            const p39 = getCol(row, ['P39', 'P39.']) || '';
            const p40 = getCol(row, ['P40', 'P40.']) || '';
            const p41 = getCol(row, ['P41', 'P41.']) || '';
            const p42 = getCol(row, ['P42', 'P42.']) || '';
            const p43 = getCol(row, ['P43', 'P43.']) || '';
            const p49 = getCol(row, ['P49', 'P49.']) || '';
            let maNghe = normCode(getCol(row, ['P40B', 'Mã nghề', 'Ma nghe', 'ma_nghe']));
            let maNganh = normCode(getCol(row, ['P42B', 'Mã ngành VSIC', 'Ma nganh', 'ma_nganh']));

            // Chuẩn hóa mã ngành VSIC: nếu là số 3 chữ số thì thêm số 0 ở đầu (VD: 111 -> 0111)
            if (maNganh && maNganh.length === 3 && !isNaN(maNganh)) {
                maNganh = maNganh.padStart(4, '0');
            }

            // CHỈ CHẤP NHẬN MÃ CẤP 4 (Đúng 4 chữ số)
            if (maNghe && !/^\d{4}$/.test(maNghe)) maNghe = '';
            if (maNganh && !/^\d{4}$/.test(maNganh)) maNganh = '';

            if (!maNghe && !maNganh) return;

            historyRawFull.push({
                p16: normalizeVN(p16), p39: normalizeVN(p39), p40: normalizeVN(p40),
                p41: normalizeVN(p41), p42: normalizeVN(p42),
                p43: normalizeVN(p43), p49: normalizeVN(p49),
                maNghe, maNganh,
                raw39: p39, raw40: p40, raw42: p42,
                weight: globalWeight
            });

            // Build JOB INDEX: P39 có trọng số 3x, P40 có trọng số 1x
            if (maNghe) {
                // P39 - nguồn chính (weight 3 * globalWeight)
                tokenize(p39).forEach(tk => {
                    if (!historyJobIndex[tk]) historyJobIndex[tk] = {};
                    historyJobIndex[tk][maNghe] = (historyJobIndex[tk][maNghe] || 0) + (3 * globalWeight);
                });
                // P40 - hỗ trợ thêm (weight 1 * globalWeight)
                tokenize(p40).forEach(tk => {
                    if (!historyJobIndex[tk]) historyJobIndex[tk] = {};
                    historyJobIndex[tk][maNghe] = (historyJobIndex[tk][maNghe] || 0) + (1 * globalWeight);
                });
            }

            // Build INDUSTRY INDEX: P42 là căn cứ chính (weight 5x * globalWeight)
            // P41 là tên riêng cơ sở → KHÔNG dùng full-text, chỉ trích từ khóa ngữ nghĩa (0.5x * globalWeight)
            if (maNganh) {
                // P42 - sản phẩm/hoạt động chính → rất khớp với VSIC (weight 5)
                tokenize(p42).forEach(tk => {
                    if (!historyIndustryIndex[tk]) historyIndustryIndex[tk] = {};
                    historyIndustryIndex[tk][maNganh] = (historyIndustryIndex[tk][maNganh] || 0) + (5 * globalWeight);
                });
                // P41 - chỉ lấy từ khóa ngữ nghĩa, bỏ tên riêng (weight 0.5)
                extractP41Keywords(p41).forEach(tk => {
                    if (!historyIndustryIndex[tk]) historyIndustryIndex[tk] = {};
                    historyIndustryIndex[tk][maNganh] = (historyIndustryIndex[tk][maNganh] || 0) + (0.5 * globalWeight);
                });
            }
        };

        // Xử lý dữ liệu lịch sử gốc (Trọng số cơ bản = 1)
        rows.forEach(row => processRowOriginal(row, 1));

        // CƠ CHẾ HỌC TỰ ĐỘNG: Xử lý file Dữ liệu Tùy chỉnh (Trọng số = 10)
        if (typeof CUSTOM_HISTORY !== 'undefined' && CUSTOM_HISTORY.length > 0) {
            console.log(`[TuHoc] Nạp ${CUSTOM_HISTORY.length} mẫu huấn luyện (Trọng số x10)`);
            CUSTOM_HISTORY.forEach(row => {
                // Chuyển key từ mảng custom (p39, p40...) thành key giả lập cột Excel (P39, P40)
                const mappedRow = {
                    'P16': row.p16 || '', 'P39': row.p39 || '', 'P40': row.p40 || '',
                    'P41': row.p41 || '', 'P42': row.p42 || '', 'P43': row.p43 || '', 'P49': row.p49 || '',
                    'P40B': row.maNghe || '', 'P42B': row.maNganh || ''
                };
                processRowOriginal(mappedRow, 10);
            });
        }

        console.log(`[Index] Job tokens: ${Object.keys(historyJobIndex).length}, Industry tokens: ${Object.keys(historyIndustryIndex).length}, Samples: ${historyRawFull.length}`);
    }


    // =====================================================================================
    // 3a. HELPERs CHUẨN HÓA MÃ
    // =====================================================================================
    /**
     * Chuẩn hóa mã để tra cứu:
     * - Loại bỏ khoảng trắng
     * - Đảm bảo string
     * - Mã ngành VSIC 4 chữ số cần giữ leading zero
     */
    function normCode(code) {
        if (!code && code !== 0) return '';
        return String(code).trim();
    }

    /**
     * Tra cứu linh hoạt trong catalog:
     * 1. Khớp chính xác
     * 2. Khớp có padding leading zero ("111" ↔ "0111")
     * 3. Khớp dạng số (cùng giá trị int)
     * 4. Tìm code cha gần nhất (TH mã không có trong catalog nhưng có cấp cao hơn)
     */
    function flexFindCatalog(catalog, ma) {
        if (!ma) return null;
        let maStr = String(ma).trim();
        // Nếu là mã ngành 3 chữ số, tự động pad thành 4
        if (maStr.length === 3 && !isNaN(maStr)) maStr = maStr.padStart(4, '0');

        // 1. Khớp chính xác hoàn toàn
        let item = catalog.find(c => c.code === maStr);
        if (item) return item;

        // 2. Dự phòng: so sánh giá trị số (cho TH 0111 vs 111)
        const maInt = parseInt(maStr, 10);
        item = catalog.find(c => parseInt(c.code, 10) === maInt);

        return item || null;
    }

    // =====================================================================================
    // 3b. HÀM TRICH TỪ KHÓA NGỮ NGHĨA TỪ P41 (TÊN CƠ SỞ)
    // =====================================================================================
    /**
     * Thay vì khớp toàn bộ tên cơ sở ("Trường Tiểu học Phước Hưng" - tên riêng),
     * chỉ trích từ khóa có nghĩa về lĩnh vực: "truong", "tieu hoc", "benh vien", ...
     */
    const P41_KEYWORD_SIGNALS = [
        // Giáo dục
        { pattern: /truong|hoc vien|dai hoc|cao dang|tieu hoc|trung hoc|mam non|kindergarten/i, keywords: ['giao duc', 'day hoc', 'truong hoc'] },
        // Y tế
        { pattern: /benh vien|phong kham|tram y te|nha thuoc|y te/i, keywords: ['y te', 'kham chua benh', 'benh vien'] },
        // Nông nghiệp
        { pattern: /nong truong|trang trai|hop tac xa nong|ho nlts|ho nong/i, keywords: ['trong trot', 'chan nuoi', 'nong nghiep'] },
        // Sản xuất / Công nghiệp
        { pattern: /xi nghiep|nha may|xuong|cong ty san xuat|co so san xuat/i, keywords: ['san xuat', 'che bien', 'cong nghiep'] },
        // Xây dựng
        { pattern: /xay dung|cong trinh|thi cong/i, keywords: ['xay dung', 'thi cong'] },
        // Vận tải
        { pattern: /taxi|van tai|xe tai|hang khong|duong sat|tau|thuyen/i, keywords: ['van tai', 'van chuyen'] },
        // Thương mại / bán lẻ
        { pattern: /sieu thi|cua hang|tiem|shop|chuoi|tap hoa/i, keywords: ['ban le', 'thuong mai', 'kinh doanh'] },
        // Nhà hàng / ăn uống
        { pattern: /nha hang|quan an|quan ca phe|khach san|resort|hotel/i, keywords: ['an uong', 'dich vu an uong', 'luu tru'] },
        // Ngân hàng / Tài chính
        { pattern: /ngan hang|bao hiem|chung khoan|tai chinh|tin dung/i, keywords: ['tai chinh', 'ngan hang', 'bao hiem'] },
        // Hành chính nhà nước
        { pattern: /ubnd|so |phong |cuc |tong cuc|bo |chinh phu|uy ban/i, keywords: ['hanh chinh', 'quan ly nha nuoc'] },
        // Hộ cá nhân
        { pattern: /ho |ca nhan|tu do|ho gia dinh/i, keywords: [] }, // không thêm từ khóa, để P42 quyết định
    ];

    function extractP41Keywords(p41) {
        if (!p41) return [];
        const norm = normalizeVN(p41);
        const keywords = [];
        P41_KEYWORD_SIGNALS.forEach(sig => {
            if (sig.pattern.test(norm)) {
                keywords.push(...sig.keywords);
            }
        });
        return keywords;
    }

    // =====================================================================================
    // 3c. P43 → VSIC RANGE HARD MAPPING
    // =====================================================================================
    /**
     * Một số giá trị P43 có thể ánh xạ TRỰC TIẾP sang nhóm VSIC rõ ràng.
     * Đây là bộ lọc cứng — giúp loại bỏ rất nhiều nhiễu.
     */
    const P43_VSIC_BOOST_MAP = {
        // Hộ NLTS → nhóm 01-03 (Nông Lâm Ngư) xác suất RẤT CAO
        'nlts': { boostPrefixes: ['01', '02', '03'], boostFactor: 3.0, penaltyPrefixes: ['85', '86', '84', '64', '65'], penaltyFactor: 0.1 },
        // Cá nhân làm tự do → thường vận tải hoặc bán lẻ
        'canhan': { boostPrefixes: ['47', '49', '56', '96'], boostFactor: 1.8, penaltyPrefixes: ['84', '85', '86'], penaltyFactor: 0.3 },
        // Đơn vị sự nghiệp công lập → giáo dục, y tế, văn hóa
        'sncl': { boostPrefixes: ['85', '86', '84', '90', '91', '92'], boostFactor: 2.5, penaltyPrefixes: ['01', '02', '47', '49'], penaltyFactor: 0.1 },
        // Đơn vị sự nghiệp ngoài CL (bệnh viện tư, trường tư)
        'snncl': { boostPrefixes: ['85', '86', '87', '88', '90', '96'], boostFactor: 2.0, penaltyPrefixes: ['01', '02', '47'], penaltyFactor: 0.2 },
        // Cơ quan Nhà nước
        'cqnn': { boostPrefixes: ['84'], boostFactor: 3.0, penaltyPrefixes: ['47', '49', '01', '02'], penaltyFactor: 0.05 },
        // Tổ chức CT-XH
        'ctxh': { boostPrefixes: ['94', '84'], boostFactor: 2.5, penaltyPrefixes: ['47', '49', '01'], penaltyFactor: 0.1 },
        // Doanh nghiệp tư nhân → phổ rộng, không lọc mạnh
        'dntn': { boostPrefixes: [], boostFactor: 1.0, penaltyPrefixes: ['84'], penaltyFactor: 0.5 },
        // Doanh nghiệp Nhà nước
        'dnnn': { boostPrefixes: [], boostFactor: 1.0, penaltyPrefixes: [], penaltyFactor: 1.0 },
        // DN nước ngoài
        'dnngoai': { boostPrefixes: [], boostFactor: 1.0, penaltyPrefixes: ['84'], penaltyFactor: 0.4 },
        // Hợp tác xã
        'htx': { boostPrefixes: ['01', '02', '10', '13', '46', '49'], boostFactor: 1.5, penaltyPrefixes: ['84', '85', '86'], penaltyFactor: 0.3 },
        // Cơ sở SXKD cá thể
        'cathi': { boostPrefixes: ['47', '56', '45', '49', '96', '10', '13'], boostFactor: 1.5, penaltyPrefixes: ['84', '85', '86'], penaltyFactor: 0.2 },
    };

    function applyP43VsicBoost(scores, p43val) {
        const p43key = (p43val || '').toLowerCase().trim();
        const mapping = P43_VSIC_BOOST_MAP[p43key];
        if (!mapping) return scores;

        const boosted = { ...scores };
        Object.keys(boosted).forEach(ma => {
            const ma4 = String(ma).padStart(4, '0');
            // Boost
            const isBoost = mapping.boostPrefixes.some(pfx => ma4.startsWith(pfx));
            if (isBoost) boosted[ma] *= mapping.boostFactor;
            // Penalty
            const isPenalty = mapping.penaltyPrefixes.some(pfx => ma4.startsWith(pfx));
            if (isPenalty) boosted[ma] *= mapping.penaltyFactor;
        });
        // Nếu không có kết quả nào trong nhóm boost mà có mapping, thêm điểm seed nhỏ để catalog search có cơ hội
        return boosted;
    }

    // Helper: lấy giá trị cột theo danh sách key prefix
    function getCol(row, prefixes) {
        for (const key of Object.keys(row)) {
            for (const p of prefixes) {
                if (key.startsWith(p)) return row[key];
            }
        }
        return null;
    }

    // =====================================================================================
    // 4. LOAD DỮ LIỆU DANH MỤC CHUẨN (MANGHE + MANGANH)
    // =====================================================================================
    function loadCatalogs() {
        // Load Danh mục nghề
        fetch('data-manghe.xlsx').then(r => r.arrayBuffer()).then(buf => {
            const wb = XLSX.read(buf, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
            catalogNghe = [];
            rows.forEach((row, i) => {
                if (i === 0) return;
                // Mã cấp 4 cố định ở Cột D (Index 3)
                let code = row[3] ? String(row[3]).trim() : '';
                const name = row[5] ? String(row[5]).trim() : '';

                if (code && name && /^\d{4}$/.test(code)) {
                    catalogNghe.push({ code, name, norm: normalizeVN(name) });
                }
            });
            updateStatus('status-nghe', true, `Danh mục Nghề: ${catalogNghe.length} mã cấp 4`);
        }).catch(() => updateStatus('status-nghe', false, 'Danh mục Nghề: Lỗi tải'));

        // Load Danh mục ngành
        fetch('data-manganh.xlsx').then(r => r.arrayBuffer()).then(buf => {
            const wb = XLSX.read(buf, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
            catalogNganh = [];
            rows.forEach((row, i) => {
                if (i === 0) return;
                // Mã ngành Cấp 4 cố định ở Cột D (Index 3)
                let codeRaw = row[3] ? String(row[3]).trim() : '';
                const name = row[5] ? String(row[5]).trim() : '';

                if (codeRaw && name) {
                    // Normalize VSIC 4 chữ số (thêm 0 nếu thiếu)
                    const code = (codeRaw.length === 3 && !isNaN(codeRaw)) ? codeRaw.padStart(4, '0') : codeRaw;
                    if (/^\d{4}$/.test(code)) {
                        catalogNganh.push({ code, name, norm: normalizeVN(name) });
                    }
                }
            });
            updateStatus('status-nganh', true, `Danh mục Ngành: ${catalogNganh.length} mã cấp 4`);
        }).catch(() => updateStatus('status-nganh', false, 'Danh mục Ngành: Lỗi tải'));
    }

    function updateStatus(id, ok, text) {
        const el = document.getElementById(id);
        if (!el) return;
        const dot = el.querySelector('.status-dot');
        dot.className = 'status-dot ' + (ok ? 'dot-ok' : 'dot-error');
        el.querySelector('span').textContent = text;
    }

    // Lịch sử không còn nạp qua file local mà lấy trực tiếp từ database

    // =====================================================================================
    // 5. THUẬT TOÁN DỰ ĐOÁN CHÍNH
    // =====================================================================================

    /**
     * Lookup trong inverted index → trả về { ma: rawScore }
     */
    function lookupInIndex(inputText, index) {
        const tokens = tokenize(inputText);
        const scores = {};

        tokens.forEach(tk => {
            if (index[tk]) {
                // Cải tiến độ nhiễu: Giảm 80% sức mạnh của từ phổ biến
                const isStopWord = STOP_WORDS.some(sw => tk === sw || tk.startsWith(sw + ' ') || tk.endsWith(' ' + sw));
                let tkWeight = isStopWord ? 0.2 : 1;

                // Trọng số n-gram (cụm từ càng dài, càng hiếm => điểm cao)
                const tokenLen = tk.split(' ').length;
                if (tokenLen === 2) tkWeight *= 2;
                else if (tokenLen === 3) tkWeight *= 3;

                Object.entries(index[tk]).forEach(([ma, cnt]) => {
                    // Cải tiến chống lệch dữ liệu (Data Skew) bằng Logarithmic Scaling
                    // Số lượng mẫu lớn tới mấy cũng bị nén xuống biên độ nhỏ để không lấn át.
                    // VD: 1 mẫu -> 1đ, 10 mẫu -> 4.3đ, 1000 mẫu -> 10.9đ
                    const normalizedCount = 1 + Math.log2(cnt);
                    scores[ma] = (scores[ma] || 0) + normalizedCount * tkWeight;
                });
            }
        });
        return scores;
    }

    /**
     * Fuzzy search trong lịch sử gốc — ưu tiên match P39 riêng (nặng hơn), sau đó kết hợp P40
     */
    function fuzzyHistorySearch(inputNorm) {
        const jobScores = {}, industryScores = {};
        historyRawFull.forEach(h => {
            // Mã nghề: so sánh P39 riêng (sim39), P40 riêng (sim40)
            if (h.maNghe) {
                const sim39 = bigramDice(inputNorm.p39, h.p39);        // P39 là chính
                const sim40 = bigramDice(inputNorm.p40, h.p40) * 0.4;  // P40 hỗ trợ, nhẹ hơn
                const simCombined = bigramDice(inputNorm.job, h.p39 + ' ' + h.p40) * 0.6;
                const totalSim = (sim39 * 0.6 + simCombined * 0.3 + sim40 * 0.1);
                if (totalSim > 0.25) {
                    const prev = jobScores[h.maNghe] || 0;
                    jobScores[h.maNghe] = Math.max(prev, totalSim * 100);
                }
            }
            // Mã ngành: P42 là căn cứ duy nhất để fuzzy (không dùng P41 tên cơ sở)
            if (h.maNganh) {
                const sim42 = bigramDice(inputNorm.p42, h.p42);
                if (sim42 > 0.25) {
                    const prev = industryScores[h.maNganh] || 0;
                    industryScores[h.maNganh] = Math.max(prev, sim42 * 100);
                }
            }
        });
        return { jobScores, industryScores };
    }

    /**
     * Fuzzy search catalog chính thức
     */
    function fuzzyCatalogSearch(inputNorm, catalog, top = 5) {
        return catalog
            .map(c => ({ code: c.code, name: c.name, score: bigramDice(inputNorm, c.norm) * 100 }))
            .filter(c => c.score > 15)
            .sort((a, b) => b.score - a.score)
            .slice(0, top);
    }

    /**
     * Phân tích P16 (trình độ học vấn) → trả về nhóm mã nghề ưu tiên
     * Dựa trên Danh mục nghề Quốc gia: nhóm 1-3 cần trình độ cao, 6-9 lao động phổ thông
     */
    function getP16Groups(p16val) {
        const p16 = normalizeVN(p16val || '');
        if (!p16) return null;
        // Tiến sĩ, Thạc sĩ
        if (p16.includes('tien si') || p16.includes('thac si')) return { high: ['1', '2'], low: ['6', '7', '8', '9'] };
        // Đại học, Cao đẳng
        if (p16.includes('dai hoc') || p16.includes('cao dang')) return { high: ['1', '2', '3'], low: ['8', '9'] };
        // Trung cấp
        if (p16.includes('trung cap')) return { high: ['3', '4', '5'], low: [] };
        // Sơ cấp / Giấy phép lái xe
        if (p16.includes('so cap') || p16.includes('lai xe') || p16.includes('gplx') || p16.includes('giay phep')) return { high: ['7', '8', '5'], low: ['1', '2'] };
        // Không có bằng cấp
        if (p16.includes('khong') || p16 === '' || p16 === 'chua tot nghiep') return { high: ['6', '7', '8', '9'], low: ['1', '2', '3'] };
        return null;
    }

    /**
     * Context Boost dựa vào P16, P43 và P49
     */
    function applyContextBoost(scores, p16val, p43val, p49val, type) {
        const boosted = { ...scores };
        const p43 = (p43val || '').toLowerCase();
        const p49 = (p49val || '').toLowerCase();

        if (type === 'nghe') {
            // --- Boost theo P16 (trình độ học vấn) ---
            const p16groups = getP16Groups(p16val);
            if (p16groups) {
                Object.keys(boosted).forEach(ma => {
                    const prefix = ma.charAt(0);
                    if (p16groups.high.includes(prefix)) boosted[ma] *= 1.6;  // Rất khớp với nhóm này
                    if (p16groups.low.includes(prefix)) boosted[ma] *= 0.4;  // Ít khả năng
                });
            }
            // --- Boost theo P43 (loại hình cơ sở) ---
            Object.keys(boosted).forEach(ma => {
                const maNum = parseInt(ma);
                if ((p43 === 'nlts' || p43.includes('nlts')) && (ma.startsWith('6') || ma === '9201')) boosted[ma] *= 1.5;
                if ((p43 === 'canhan' || p49 === 'tulam') && (ma.startsWith('8') || ma.startsWith('5'))) boosted[ma] *= 1.3;
                if ((p43 === 'sncl' || p43 === 'cqnn') && (maNum >= 1000 && maNum < 3500)) boosted[ma] *= 1.3;
                // --- Boost theo P49 (vai trò) ---
                if (p49 === 'chuco' && (maNum >= 1100 && maNum < 1500)) boosted[ma] *= 1.2;
                if (p49 === 'lamcong' && (ma.startsWith('7') || ma.startsWith('8'))) boosted[ma] *= 1.1;
                if (p49 === 'tulam' && (ma.startsWith('5') || ma.startsWith('6'))) boosted[ma] *= 1.2;
            });
        } else {
            Object.keys(boosted).forEach(ma => {
                if ((p43 === 'nlts' || p43.includes('nlts')) && parseInt(ma) < 400) boosted[ma] *= 2.0;
                if (p43 === 'canhan' && (ma.startsWith('49') || ma.startsWith('47'))) boosted[ma] *= 1.4;
                if ((p43 === 'sncl' || p43 === 'cqnn') && (ma.startsWith('85') || ma.startsWith('86'))) boosted[ma] *= 1.5;
            });
        }
        return boosted;
    }

    /**
     * Merge nhiều nguồn điểm → normalize → top N
     */
    function mergeAndRank(indexScores, historyFuzzyScores, catalogFuzzyResults, catalog, N = 3) {
        const all = {};

        // Nguồn 1: Index (ưu tiên nhất - 60%)
        const idxMax = Math.max(...Object.values(indexScores), 0) || 1;
        Object.entries(indexScores).forEach(([ma, sc]) => {
            all[ma] = (all[ma] || 0) + (sc / idxMax) * 60;
        });

        // Nguồn 2: Fuzzy lịch sử (30%)
        const hfMax = Math.max(...Object.values(historyFuzzyScores), 0) || 1;
        Object.entries(historyFuzzyScores).forEach(([ma, sc]) => {
            all[ma] = (all[ma] || 0) + (sc / hfMax) * 30;
        });

        // Nguồn 3: Catalog fuzzy (10%)
        const cfMax = Math.max(...catalogFuzzyResults.map(r => r.score), 0) || 1;
        catalogFuzzyResults.forEach((r, i) => {
            all[r.code] = (all[r.code] || 0) + (r.score / cfMax) * 10 * (1 - i * 0.1);
        });

        // Tìm Max của tổng để đưa về thang 95%
        const finalMax = Math.max(...Object.values(all), 0) || 1;

        const ranked = Object.entries(all)
            .map(([ma, sc]) => {
                const catItem = flexFindCatalog(catalog, ma);
                const displayCode = catItem ? catItem.code : ma;
                return {
                    code: displayCode,
                    name: catItem ? catItem.name : '',
                    score: Math.min(99, Math.round((sc / finalMax) * 95)),
                    found: !!catItem
                };
            })
            // Chỉ giữ mã 4 chữ số có trong danh mục chuẩn cấp 4
            .filter(r => r.found && /^\d{4}$/.test(r.code))
            .sort((a, b) => b.score - a.score)
            .slice(0, N);

        return ranked;
    }

    /**
     * HÀM DỰ ĐOÁN CHÍNH — Mã Nghề
     * Căn cứ chính: P39, P40 | Hỗ trợ: P16, P43, P49
     */
    function predictJobCode(p39, p40, p16, p43, p49) {
        const normP39 = normalizeVN(p39);
        const normP40 = normalizeVN(p40);
        const normCombined = normP39 + ' ' + normP40;

        const inputNormObj = { p39: normP39, p40: normP40, job: normCombined, p42: '', industry: '' };

        // Lấy điểm từ Index: P39 chính (weight 3), P40 hỗ trợ (weight 1)
        const idxP39 = lookupInIndex(p39, historyJobIndex);
        const idxP40 = lookupInIndex(p40, historyJobIndex);
        const idxScores = {};
        Object.entries(idxP39).forEach(([ma, sc]) => { idxScores[ma] = (idxScores[ma] || 0) + sc * 3; });
        Object.entries(idxP40).forEach(([ma, sc]) => { idxScores[ma] = (idxScores[ma] || 0) + sc * 1; });

        // Fuzzy history cho P39 riêng và combined
        const { jobScores: hfScores } = fuzzyHistorySearch(inputNormObj);

        // Fuzzy catalog: dùng P39 là chính
        const ctlgByP39 = fuzzyCatalogSearch(normP39, catalogNghe, 5);
        const ctlgByP40 = fuzzyCatalogSearch(normP40, catalogNghe, 3);
        // Gộp catalog (P39 có điểm full, P40 có điểm 40%)
        const ctlgMap = {};
        ctlgByP39.forEach(r => { ctlgMap[r.code] = { ...r }; });
        ctlgByP40.forEach(r => {
            if (!ctlgMap[r.code]) ctlgMap[r.code] = { ...r, score: r.score * 0.4 };
        });
        const ctlgResults = Object.values(ctlgMap).sort((a, b) => b.score - a.score).slice(0, 5);

        // Áp dụng context boost với P16, P43, P49
        const boosted = applyContextBoost(idxScores, p16, p43, p49, 'nghe');
        const boostedHF = applyContextBoost(hfScores, p16, p43, p49, 'nghe');

        return mergeAndRank(boosted, boostedHF, ctlgResults, catalogNghe);
    }

    /**
     * HÀM DỰ ĐOÁN CHÍNH — Mã Ngành
     * Căn cứ chính: P42 (sản phẩm/HĐ chính) + P43 (loại hình - bộ lọc cứng)
     * Hỗ trợ thêm: P41 (chỉ từ khóa ngữ nghĩa, không dùng tên riêng)
     */
    function predictIndustryCode(p41, p42, p43) {
        const normP42 = normalizeVN(p42);
        const inputNormObj = { p39: '', p40: '', job: '', p42: normP42, industry: normP42 };

        // Bước 1: Index lookup
        // P42 → weight 5x (căn cứ chính)
        const idxP42 = lookupInIndex(p42, historyIndustryIndex);
        const idxScores = {};
        Object.entries(idxP42).forEach(([ma, sc]) => { idxScores[ma] = (idxScores[ma] || 0) + sc * 5; });
        // P41 từ khóa ngữ nghĩa → weight 0.5x
        const p41Keywords = extractP41Keywords(p41);
        p41Keywords.forEach(kw => {
            const kwScores = lookupInIndex(kw, historyIndustryIndex);
            Object.entries(kwScores).forEach(([ma, sc]) => { idxScores[ma] = (idxScores[ma] || 0) + sc * 0.5; });
        });

        // Bước 2: Áp dụng P43 Hard Mapping TRƯỚC (bộ lọc mạnh nhất)
        const idxAfterP43 = applyP43VsicBoost(idxScores, p43);

        // Bước 3: Fuzzy history — chỉ dùng P42
        const { industryScores: hfRaw } = fuzzyHistorySearch(inputNormObj);
        const hfAfterP43 = applyP43VsicBoost(hfRaw, p43);

        // Bước 4: Fuzzy catalog — P42 là chính, sau đó lọc P43
        const ctlgRaw = fuzzyCatalogSearch(normP42, catalogNganh, 8);
        // Áp dụng P43 penalty/boost vào catalog results
        const ctlgFiltered = ctlgRaw.map(r => {
            const normCode = String(r.code).padStart(4, '0');
            const mapping = P43_VSIC_BOOST_MAP[(p43 || '').toLowerCase().trim()];
            if (!mapping) return r;
            const isBoost = mapping.boostPrefixes.some(pfx => normCode.startsWith(pfx));
            const isPenalty = mapping.penaltyPrefixes.some(pfx => normCode.startsWith(pfx));
            const factor = isBoost ? mapping.boostFactor : isPenalty ? mapping.penaltyFactor : 1;
            return { ...r, score: r.score * factor };
        }).sort((a, b) => b.score - a.score).slice(0, 5);

        // Bước 5: Context boost thêm (P43 đã được áp dụng ở trên, nhưng applyContextBoost có thêm rule phụ)
        const boosted = applyContextBoost(idxAfterP43, '', p43, '', 'nganh');
        const boostedHF = applyContextBoost(hfAfterP43, '', p43, '', 'nganh');

        return mergeAndRank(boosted, boostedHF, ctlgFiltered, catalogNganh);
    }

    // =====================================================================================
    // 6. UI HANDLERS
    // =====================================================================================

    window.switchMode = function (mode) {
        document.getElementById('mode-single').style.display = mode === 'single' ? '' : 'none';
        document.getElementById('mode-batch').style.display = mode === 'batch' ? '' : 'none';
        document.getElementById('tab-single').classList.toggle('active', mode === 'single');
        document.getElementById('tab-batch').classList.toggle('active', mode === 'batch');
    };

    window.onFormChange = function () {
        // Reset kết quả khi thay đổi form
        confirmedNghe = null;
        confirmedNganh = null;
        document.getElementById('save-confirm-bar').style.display = 'none';
    };

    window.predict = async function () {
        const p16 = document.getElementById('p16').value.trim();
        const p39 = document.getElementById('p39').value.trim();
        const p40 = document.getElementById('p40').value.trim();
        const p41 = document.getElementById('p41').value.trim();
        const p42 = document.getElementById('p42').value.trim();
        const p43 = document.getElementById('p43').value.trim();
        const p49 = document.getElementById('p49').value.trim();

        if (!p39 && !p40) { showToast('⚠️ Vui lòng nhập Mô tả công việc (C39)!', true); return; }
        if (!p42 && !p41) { showToast('⚠️ Vui lòng nhập Hoạt động chính của cơ sở (C42)!', true); return; }

        const token = localStorage.getItem('token');
        if (!token) {
            window.location.href = 'login.html';
            return;
        }

        const scopes = [];
        if (document.getElementById('scope-personal').checked) scopes.push('personal');
        if (document.getElementById('scope-province').checked) scopes.push('province');
        if (document.getElementById('scope-global').checked) scopes.push('global');

        if (scopes.length === 0) { showToast('⚠️ Vui lòng chọn ít nhất một phạm vi tìm kiếm!', true); return; }

        lastInput = { p16, p39, p40, p41, p42, p43, p49, scopes };
        confirmedNghe = null;
        confirmedNganh = null;

        try {
            const response = await fetch('/api/predict', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(lastInput)
            });

            const result = await response.json();
            if (result.success) {
                document.getElementById('result-placeholder').style.display = 'none';
                document.getElementById('result-content').style.display = 'block';
                document.getElementById('save-confirm-bar').style.display = 'none';
                document.getElementById('nghe-confirmed').style.display = 'none';
                document.getElementById('nganh-confirmed').style.display = 'none';

                renderSuggestions('nghe-suggestions', result.data.nghe, 'nghe');
                renderSuggestions('nganh-suggestions', result.data.nganh, 'nganh');
            } else {
                showToast('Lỗi: ' + result.message, true);
                if (response.status === 401) window.location.href = 'login.html';
            }
        } catch (err) {
            showToast('Lỗi kết nối máy chủ', true);
        }
    };

    function confClass(score) {
        if (score >= 80) return 'high';
        if (score >= 50) return 'mid';
        return 'low';
    }

    function renderSuggestions(containerId, suggestions, type) {
        const container = document.getElementById(containerId);
        if (!suggestions || suggestions.length === 0) {
            container.innerHTML = `<div class="result-placeholder" style="padding:20px"><p>Không tìm thấy gợi ý phù hợp.<br>Vui lòng tra cứu thủ công.</p></div>`;
            return;
        }
        container.innerHTML = suggestions.map((s, i) => {
            const cc = confClass(s.score);
            const isLow = s.score < 50;
            const rankLabel = ['#1 Tốt nhất', '#2 Phương án', '#3 Phương án'][i] || `#${i + 1}`;
            return `
            <div class="suggestion-card rank-${i + 1} ${isLow ? 'low-warning' : ''}"
                 onclick="selectSuggestion('${type}', '${escapeAttr(s.code)}', '${escapeAttr(s.name)}', this)">
                <span class="rank-label">${rankLabel}</span>
                <div class="suggestion-header">
                    <span class="suggestion-code">${escapeHTML(s.code)}</span>
                    <span class="confidence-badge conf-${cc}">${s.score}%
                        ${isLow ? '⚠️' : s.score >= 80 ? '✅' : ''}
                    </span>
                </div>
                <div class="suggestion-name">${escapeHTML(s.name)}</div>
                <div class="confidence-bar">
                    <div class="confidence-fill fill-${cc}" style="width:${s.score}%"></div>
                </div>
                <div class="suggestion-meta">Bấm để xác nhận mã này</div>
            </div>`;
        }).join('');
    }

    window.selectSuggestion = function (type, code, name, el) {
        // Bỏ chọn card cũ
        el.closest('.result-block').querySelectorAll('.suggestion-card').forEach(c => c.classList.remove('selected'));
        el.classList.add('selected');

        const confirmed = { code, name };
        if (type === 'nghe') {
            confirmedNghe = confirmed;
            const disp = document.getElementById('nghe-confirmed');
            disp.style.display = 'none'; // giữ card hiển thị
        } else {
            confirmedNganh = confirmed;
            const disp = document.getElementById('nganh-confirmed');
            disp.style.display = 'none';
        }

        // Hiện nút lưu nếu cả 2 đã chọn
        if (confirmedNghe || confirmedNganh) {
            document.getElementById('save-confirm-bar').style.display = 'flex';
        }
    };

    window.saveToHistory = async function () {
        if (!confirmedNghe && !confirmedNganh) return;
        const token = localStorage.getItem('token');
        if (!token) { window.location.href = 'login.html'; return; }

        const isPublic = confirm('Bạn có muốn chia sẻ mã này vào kho dùng chung của Tỉnh không?\n(Hủy = Chỉ lưu vào kho Cá nhân)');

        const entry = {
            p39: lastInput.p39, p40: lastInput.p40, p41: lastInput.p41,
            p42: lastInput.p42, p43: lastInput.p43, p49: lastInput.p49,
            maNghe: confirmedNghe ? confirmedNghe.code : '',
            maNganh: confirmedNganh ? confirmedNganh.code : '',
            isPublic: isPublic
        };

        try {
            const response = await fetch('/api/history', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(entry)
            });

            const result = await response.json();
            if (result.success) {
                showToast(`✅ Đã xác nhận và lưu vào ${isPublic ? 'kho Tỉnh' : 'kho Cá nhân'}!`);
                document.getElementById('save-confirm-bar').style.display = 'none';
            } else {
                showToast('Lỗi khi lưu: ' + result.message, true);
            }
        } catch (err) {
            showToast('Lỗi kết nối máy chủ', true);
        }
    };

    window.clearForm = function () {
        ['p39', 'p40', 'p41', 'p42'].forEach(id => document.getElementById(id).value = '');
        ['p16', 'p43', 'p49'].forEach(id => document.getElementById(id).value = '');
        document.getElementById('result-placeholder').style.display = 'flex';
        document.getElementById('result-content').style.display = 'none';
        confirmedNghe = null;
        confirmedNganh = null;
    };

    // =====================================================================================
    // 7. BATCH MODE
    // =====================================================================================
    let batchWorkbook = null;

    // Drag & Drop
    const uploadArea = document.getElementById('batch-upload-area');
    uploadArea.addEventListener('dragover', e => { e.preventDefault(); uploadArea.classList.add('dragover'); });
    uploadArea.addEventListener('dragleave', () => uploadArea.classList.remove('dragover'));
    uploadArea.addEventListener('drop', e => {
        e.preventDefault();
        uploadArea.classList.remove('dragover');
        const file = e.dataTransfer.files[0];
        if (file) processBatchFile(file);
    });

    window.loadBatchFile = function (input) {
        if (input.files[0]) processBatchFile(input.files[0]);
    };

    function processBatchFile(file) {
        const reader = new FileReader();
        reader.onload = ev => {
            const wb = XLSX.read(ev.target.result, { type: 'array' });
            batchWorkbook = wb;
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
            processBatchRows(rows);
        };
        reader.readAsArrayBuffer(file);
    }

    async function processBatchRows(rows) {
        const progressWrap = document.getElementById('batch-progress');
        const progressFill = document.getElementById('batch-progress-fill');
        const progressText = document.getElementById('batch-progress-text');
        const resultWrap = document.getElementById('batch-result-wrap');
        const tbody = document.getElementById('batch-tbody');
        const token = localStorage.getItem('token');

        progressWrap.style.display = 'block';
        resultWrap.style.display = 'none';
        tbody.innerHTML = '';
        batchResultData = [];

        // Scopes selection
        const scopes = [];
        if (document.getElementById('scope-personal').checked) scopes.push('personal');
        if (document.getElementById('scope-province').checked) scopes.push('province');
        if (document.getElementById('scope-global').checked) scopes.push('global');

        // Tìm key thực tế của P40B và P42B
        let ngheKey = '', nganhKey = '';
        if (rows.length > 0) {
            const firstRowKeys = Object.keys(rows[0]);
            ngheKey = firstRowKeys.find(k => k.toLowerCase().startsWith('p40b') || k === 'Mã nghề' || k === 'Ma nghe') || 'P40B';
            nganhKey = firstRowKeys.find(k => k.toLowerCase().startsWith('p42b') || k === 'Mã ngành' || k === 'Ma nganh') || 'P42B';
        }

        let countHigh = 0, countMid = 0, countLow = 0;
        const CHUNK_SIZE = 50;

        for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
            const chunk = rows.slice(i, i + CHUNK_SIZE).map(row => ({
                p16: getCol(row, ['P16', 'P16.']) || '',
                p39: getCol(row, ['P39', 'P39.']) || '',
                p40: getCol(row, ['P40', 'P40.']) || '',
                p41: getCol(row, ['P41', 'P41.']) || '',
                p42: getCol(row, ['P42', 'P42.']) || '',
                p43: getCol(row, ['P43', 'P43.']) || '',
                p49: getCol(row, ['P49', 'P49.']) || ''
            }));

            try {
                const response = await fetch('/api/predict-batch', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ rows: chunk, scopes })
                });
                const result = await response.json();

                if (!result.success) throw new Error(result.message);

                result.data.forEach((pred, idx) => {
                    const rowIdx = i + idx;
                    const row = rows[rowIdx];
                    const bestNghe = pred.nghe;
                    const bestNganh = pred.nganh;

                    const avgConf = Math.round(((bestNghe?.score || 0) + (bestNganh?.score || 0)) / 2);
                    const rowClass = avgConf >= 80 ? 'row-high' : avgConf >= 50 ? 'row-mid' : 'row-low';
                    if (avgConf >= 80) countHigh++;
                    else if (avgConf >= 50) countMid++;
                    else countLow++;

                    const secondNghe = pred.allNghe[1] || null;
                    const secondNganh = pred.allNganh[1] || null;

                    const newRow = {};
                    Object.keys(row).forEach(key => {
                        newRow[key] = row[key];
                        if (key === ngheKey) {
                            newRow[key] = bestNghe?.code || '';
                            newRow['_Ten_Nghe_1'] = bestNghe?.name || '';
                            newRow['_Ma_Nghe_2'] = secondNghe?.code || '';
                            newRow['_Ten_Nghe_2'] = secondNghe?.name || '';
                        }
                        if (key === nganhKey) {
                            newRow[key] = bestNganh?.code || '';
                            newRow['_Ten_Nganh_1'] = bestNganh?.name || '';
                            newRow['_Ma_Nganh_2'] = secondNganh?.code || '';
                            newRow['_Ten_Nganh_2'] = secondNganh?.name || '';
                        }
                    });
                    batchResultData.push(newRow);

                    const tr = document.createElement('tr');
                    tr.className = rowClass;
                    tr.innerHTML = `
                        <td>${rowIdx + 1}</td>
                        <td>${escapeHTML(chunk[idx].p39)}</td>
                        <td>${escapeHTML(chunk[idx].p40)}</td>
                        <td>${escapeHTML(chunk[idx].p42)}</td>
                        <td class="editable-code" contenteditable="true" data-idx="${rowIdx}" data-type="nghe">${bestNghe ? escapeHTML(bestNghe.code) : ''}</td>
                        <td class="name-cell">${escapeHTML(bestNghe?.name || '')}</td>
                        <td class="conf-cell ${confClass(bestNghe?.score || 0)}">${bestNghe ? bestNghe.score + '%' : '—'}</td>
                        <td class="name-cell secondary-suggestion">${secondNghe ? `[${secondNghe.code}] ${secondNghe.name}` : '—'}</td>
                        <td class="editable-code" contenteditable="true" data-idx="${rowIdx}" data-type="nganh">${bestNganh ? escapeHTML(bestNganh.code) : ''}</td>
                        <td class="name-cell">${escapeHTML(bestNganh?.name || '')}</td>
                        <td class="conf-cell ${confClass(bestNganh?.score || 0)}">${bestNganh ? bestNganh.score + '%' : '—'}</td>
                        <td class="name-cell secondary-suggestion">${secondNganh ? `[${secondNganh.code}] ${secondNganh.name}` : '—'}</td>
                    `;
                    tbody.appendChild(tr);
                });
            } catch (err) {
                showToast('Lỗi khi xử lý hàng loạt: ' + err.message, true);
                break;
            }

            const pct = Math.min(100, Math.round(((i + CHUNK_SIZE) / rows.length) * 100));
            progressFill.style.width = pct + '%';
            progressText.textContent = `Đang xử lý ${Math.min(i + CHUNK_SIZE, rows.length)}/${rows.length} phiếu...`;
        }

        progressWrap.style.display = 'none';
        resultWrap.style.display = 'block';

        const summaryEl = document.getElementById('batch-summary');
        summaryEl.innerHTML = `
            <div class="summary-stat"><div class="stat-num">${rows.length}</div><div class="stat-label">Tổng phiếu</div></div>
            <div class="summary-stat"><div class="stat-num" style="color:#16a34a">${countHigh}</div><div class="stat-label">Tin cậy cao ≥80%</div></div>
            <div class="summary-stat"><div class="stat-num" style="color:#d97706">${countMid}</div><div class="stat-label">Cần kiểm tra 50-79%</div></div>
            <div class="summary-stat"><div class="stat-num" style="color:#dc2626">${countLow}</div><div class="stat-label">Thủ công &lt;50%</div></div>
            <div class="summary-stat"><div class="stat-num">${Math.round(countHigh / rows.length * 100)}%</div><div class="stat-label">Tỷ lệ tin cậy cao</div></div>
        `;

        // Gắn sự kiện sửa trực tiếp cho các ô mã trên bảng
        tbody.querySelectorAll('.editable-code').forEach(td => {
            td.addEventListener('blur', function () {
                const rowIdx = parseInt(this.dataset.idx);
                const type = this.dataset.type; // 'nghe' hoặc 'nganh'
                const newCode = this.textContent.trim();
                syncBatchEdit(rowIdx, type, newCode);
            });
            // Ngăn phím Enter xuống dòng
            td.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); td.blur(); } });
        });
    }

    function syncBatchEdit(idx, type, newCode) {
        if (!/^\d{4}$/.test(newCode) && newCode !== '') {
            showToast('⚠️ Mã phải là 4 chữ số!', true);
            return;
        }
        const row = batchResultData[idx];
        const oldCode = (type === 'nghe') ? row['P40B'] : row['P42B'];

        if (oldCode !== newCode) {
            if (type === 'nghe') row['P40B'] = newCode; else row['P42B'] = newCode;
            showToast(`✅ Đã ghi nhận sửa đổi hàng ${idx + 1}. Bấm "Lưu Dữ Liệu Sửa Sai" để máy học tập.`);
        }
    }

    window.downloadBatchResult = function () {
        if (!batchResultData.length) return;
        const ws = XLSX.utils.json_to_sheet(batchResultData);

        // Tô màu vàng các ô có điểm tin cậy thấp
        // (SheetJS Community không hỗ trợ style - bỏ qua, chú thích đã đủ)

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Kết quả');
        XLSX.writeFile(wb, `KetQua_DanhMa_${new Date().toLocaleDateString('vi-VN').replace(/\//g, '-')}.xlsx`);
        showToast('✅ Đã tải xuống file kết quả!');
    };

    // =====================================================================================
    // 8. HELPERS
    // =====================================================================================
    function escapeHTML(str) {
        if (!str) return '';
        return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }
    function escapeAttr(str) {
        return String(str || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    }

    const toastEl = document.getElementById('toast');
    function showToast(msg, isError = false) {
        toastEl.textContent = msg;
        toastEl.style.background = isError ? '#ef4444' : 'var(--primary)';
        toastEl.classList.add('show');
        setTimeout(() => toastEl.classList.remove('show'), 3000);
    }

    // =====================================================================================
    // 9. KHỞI ĐỘNG
    // =====================================================================================
    loadCatalogs();

    // =====================================================================================
    // EXPORT DATA (HỌC TỰ ĐỘNG)
    // =====================================================================================
    window.toggleHelp = function () {
        const el = document.getElementById('training-help');
        el.style.display = el.style.display === 'none' ? 'block' : 'none';
    };

    // =====================================================================================
    // 9. CƠ CHẾ TỰ HỌC (CORRECTION LEARNING)
    // =====================================================================================
    window.loadTrainingFile = function (input) {
        if (!input.files[0]) return;
        const reader = new FileReader();
        reader.onload = ev => {
            const wb = XLSX.read(ev.target.result, { type: 'array' });
            processTrainingRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }));
            input.value = '';
        };
        reader.readAsArrayBuffer(input.files[0]);
    };

    async function processTrainingRows(rows) {
        showToast("⌛ Đang so khớp file để trích lọc lỗi sửa...");
        let correctCount = 0;
        const newCorrections = [];

        for (const row of rows) {
            const p16 = getCol(row, ['P16']) || '', p39 = getCol(row, ['P39']) || '', p40 = getCol(row, ['P40']) || '', p41 = getCol(row, ['P41']) || '', p42 = getCol(row, ['P42']) || '', p43 = getCol(row, ['P43']) || '', p49 = getCol(row, ['P49']) || '';
            const fileNghe = normCode(getCol(row, ['P40B', 'Mã nghề']));
            const fileNganh = normCode(getCol(row, ['P42B', 'Mã ngành']));

            if (!p39 && !p42) continue;

            const predNghe = predictJobCode(p39, p40, p16, p43, p49)[0]?.code || '';
            const predNganh = predictIndustryCode(p41, p42, p43)[0]?.code || '';

            // Nếu mã trong file khác mã máy đoán -> Đây là dòng đã được sửa
            if ((fileNghe && fileNghe !== predNghe) || (fileNganh && fileNganh !== predNganh)) {
                newCorrections.push({ p16, p39, p40, p41, p42, p43, p49, maNghe: fileNghe, maNganh: fileNganh });
                correctCount++;
            }
        }

        if (newCorrections.length > 0) {
            trainingQueue.push(...newCorrections);
            showToast(`✅ Đã trích lọc ${correctCount} dòng sửa sai. Bấm "Lưu Dữ Liệu Sửa Sai" để hoàn tất.`);
        } else {
            showToast("ℹ️ Không tìm thấy sự thay đổi nào so với máy đoán.");
        }
    }

    /**
     * LƯU TẤT CẢ VÀO CUSTOM_DATA (Cộng dồn)
     */
    window.exportCustomTrainingData = function () {
        // Gom dữ liệu từ 3 nguồn:
        // 1. CUSTOM_HISTORY (Dữ liệu cũ đã nạp)
        // 2. batchResultData (Những dòng đã sửa trực tiếp trên bảng)
        // 3. trainingQueue (Các mẫu đơn lẻ đã xác nhận hoặc từ file trích lọc)

        let fullList = [];
        // Lấy tất cả các dòng từ bảng kết quả đã được chỉnh sửa
        batchResultData.forEach(item => {
            if (item['P40B'] || item['P42B']) {
                fullList.push({
                    p16: item['P16'] || item['P16.'] || '',
                    p39: item['P39'] || item['P39.'] || '',
                    p40: item['P40'] || item['P40.'] || '',
                    p41: item['P41'] || item['P41.'] || '',
                    p42: item['P42'] || item['P42.'] || '',
                    p43: item['P43'] || item['P43.'] || '',
                    p49: item['P49'] || item['P49.'] || '',
                    maNghe: item['P40B'] || '',
                    maNganh: item['P42B'] || ''
                });
            }
        });

        if (fullList.length === 0) {
            showToast('⚠️ Không có dữ liệu mới để lưu.', true);
            return;
        }

        // Chống trùng lặp (nếu cùng nội dung mô tả và cùng mã thì chỉ giữ 1)
        const uniqueMap = {};
        const cleanedList = [];
        fullList.forEach(item => {
            const key = `${item.p39}|${item.p42}|${item.maNghe}|${item.maNganh}`;
            if (!uniqueMap[key]) {
                uniqueMap[key] = true;
                cleanedList.push(item);
            }
        });

        // Gửi lên server để ghi vào MongoDB
        fetch('/api/history/bulk', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ rows: cleanedList })
        })
            .then(r => r.json())
            .then(data => {
                if (data.success) {
                    showToast(`🚀 Đã lưu thành công ${cleanedList.length} mẫu vào kho lịch sử Database!`);
                    trainingQueue = [];
                } else {
                    showToast('❌ Lỗi khi lưu dữ liệu lên server: ' + data.message, true);
                }
            })
            .catch(() => {
                showToast('❌ Lỗi kết nối server khi lưu history.', true);
            });
    };

})();
