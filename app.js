document.addEventListener("DOMContentLoaded", () => {
    // 1. Cấu hình Theme Tối/Sáng
    const themeToggle = document.getElementById("theme-toggle");
    const sunIcon = document.querySelector(".sun-icon");
    const moonIcon = document.querySelector(".moon-icon");

    let currentTheme = localStorage.getItem("theme") || "light";
    document.documentElement.setAttribute("data-theme", currentTheme);
    updateThemeIcon(currentTheme);

    themeToggle.addEventListener("click", () => {
        currentTheme = currentTheme === "light" ? "dark" : "light";
        document.documentElement.setAttribute("data-theme", currentTheme);
        localStorage.setItem("theme", currentTheme);
        updateThemeIcon(currentTheme);
    });

    function updateThemeIcon(theme) {
        if (theme === "dark") {
            sunIcon.style.display = "none";
            moonIcon.style.display = "block";
        } else {
            sunIcon.style.display = "block";
            moonIcon.style.display = "none";
        }
    }

    // 2. Hệ Thống Đa Danh Mục (Mã Nghề & Mã Ngành)
    const urlParams = new URLSearchParams(window.location.search);
    const datasetType = urlParams.get('type') || 'nghe'; // mặc định là nghe
    const dataFileName = datasetType === 'nganh' ? 'data-manganh.xlsx' : 'data-manghe.xlsx';
    
    // Cập nhật giao diện theo Loại CSDL
    const appTitleEl = document.getElementById("app-title");
    const tabNghe = document.getElementById("tab-nghe");
    const tabNganh = document.getElementById("tab-nganh");
    const adminLink = document.getElementById("admin-link");
    const searchInput = document.getElementById("search-input");
    
    if (datasetType === 'nganh') {
        document.title = "Tra Cứu Mã Ngành VSIC";
        if(appTitleEl) appTitleEl.innerHTML = `<svg class="header-icon" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"></path><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg> Tra Cứu Mã Ngành VSIC 2018`;
        tabNganh.classList.add("active");
        tabNghe.classList.remove("active");
        if(adminLink) adminLink.href = "admin.html?type=nganh";
        searchInput.placeholder = "Tìm kiếm theo mã ngành (VD: C) hoặc tên ngành...";
    } else {
        document.title = "Tra Cứu Mã Nghề";
        if(adminLink) adminLink.href = "admin.html?type=nghe";
        searchInput.placeholder = "Tìm kiếm theo mã nghề (VD: 111) hoặc tên nghề...";
        // active state defaults are fine
    }

    // Khai báo biến toàn cục
    window.jobData = [];
    window.jobMap = new Map();
    window.localDescriptions = {}; 
    let treeData = [];

    const treeViewEl = document.getElementById("tree-view");
    const searchViewEl = document.getElementById("search-view");
    const emptyStateEl = document.getElementById("empty-state");
    const clearSearchBtn = document.getElementById("clear-search");
    const searchStatsEl = document.getElementById("search-stats");

    treeViewEl.innerHTML = `<div class="empty-state"><p>Đang nạp dữ liệu từ file Excel gốc...</p></div>`;

    // 3. Tải và Xử lý Dữ liệu Excel Siêu tốc (SheetJS)
    fetch(dataFileName)
        .then(res => res.arrayBuffer())
        .then(buffer => {
            const wb = XLSX.read(buffer, { type: 'array' });
            window.excelWorkbook = wb; 
            const ws = wb.Sheets[wb.SheetNames[0]];
            // raw: false ensures values like "0210" are kept as strings and leading zeros are not stripped
            const dataRaw = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false });
            
            let lastSeen = {}; // { level: jobObj }
            
            dataRaw.forEach((row, index) => {
                if (index === 0) return; // Bỏ qua tiêu đề
                if (!row || row.length === 0) return;
                
                let c = [
                    row[0] ? String(row[0]).trim() : "",
                    row[1] ? String(row[1]).trim() : "",
                    row[2] ? String(row[2]).trim() : "",
                    row[3] ? String(row[3]).trim() : "",
                    row[4] ? String(row[4]).trim() : ""
                ];
                
                let job_code = "";
                let level = 0;
                
                // Thuật toán quét cấp bậc lấy Mã hiển thị (Right-most)
                for(let i = 4; i >= 0; i--) {
                    if (c[i]) {
                        level = i + 1;
                        job_code = c[i];
                        break;
                    }
                }
                
                if (!job_code) return; 
                
                // Xác định Parent thực sự bằng cách tra ngược dòng các Level trước đó
                let parentObj = null;
                for(let i = level - 1; i >= 1; i--) {
                    if (lastSeen[i]) {
                        parentObj = lastSeen[i];
                        break;
                    }
                }
                
                let job_name = row[5] ? String(row[5]).trim() : "";
                let local_desc = row[6] ? String(row[6]).trim() : "";

                const jobObj = {
                    job_code: job_code,
                    job_name: job_name,
                    parent_code: parentObj ? parentObj.job_code : "",
                    level: level,
                    local_description: local_desc,
                    rowIndex: index, 
                    children: [],
                    cap4_code: c[3] // Lưu cả Cấp 4 để search
                };

                // Cập nhật phả hệ để các con bên dưới nối vào
                lastSeen[level] = jobObj;
                for(let i = level + 1; i <= 5; i++) { lastSeen[i] = null; }

                window.jobData.push(jobObj);
                window.jobMap.set(job_code, jobObj);
                
                // Map thêm Cấp 4 để người dùng dễ tra (VD: gõ 0210 thay vì 02100)
                if (c[3] && c[3] !== job_code) {
                    window.jobMap.set(c[3], jobObj);
                }
                
                if (local_desc) {
                    // Ưu tiên lưu dict bằng cap4 nếu KH muốn
                    window.localDescriptions[c[3] || job_code] = local_desc;
                }
            });

            // Parse nhánh cha con
            window.jobData.forEach(job => {
                if (job.parent_code && window.jobMap.has(job.parent_code)) {
                    window.jobMap.get(job.parent_code).children.push(job);
                } else {
                    treeData.push(job);
                }
            });

            treeViewEl.innerHTML = "";
            renderTree(treeData, treeViewEl);
        })
        .catch(err => {
            console.error(err);
            treeViewEl.innerHTML = `<div class="empty-state"><p>Lỗi đọc file Excel.</p><span>Vui lòng kiểm tra file data-manghe.xlsx</span></div>`;
        });

    function renderTree(nodeList, parentElement) {
        const wrapper = document.createElement("div");
        wrapper.className = "tree-children-container"; 
        
        nodeList.forEach(node => {
            const levelClass = `level-${node.level}`;
            const hasChildren = node.children && node.children.length > 0;
            
            const nodeEl = document.createElement("div");
            nodeEl.className = `tree-node ${levelClass}`;
            
            // Nội dung hiển thị của mục hiện tại
            const contentEl = document.createElement("div");
            contentEl.className = "tree-node-content";
            
            // Mũi tên thu gọn / mở rộng dạng Cây
            const toggleEl = document.createElement("div");
            toggleEl.className = hasChildren ? "tree-toggle" : "tree-toggle empty";
            if (hasChildren) {
                toggleEl.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;
            }
            contentEl.appendChild(toggleEl);
            
            // Text thông tin (Mã code + Tên)
            const infoEl = document.createElement("div");
            infoEl.className = "job-info";
            let descHtml = "";
            if (node.local_description) {
                descHtml = `<span class="local-desc">${escapeHTML(node.local_description)}</span>`;
            }
            infoEl.innerHTML = `
                <div class="job-code-badge">${escapeHTML(node.job_code)}</div>
                <div class="job-name">
                    ${escapeHTML(node.job_name)}
                    ${descHtml}
                </div>
            `;
            contentEl.appendChild(infoEl);
            nodeEl.appendChild(contentEl);
            
            // Render tiếp các nhánh con đệ quy nếu có
            if (hasChildren) {
                const childrenContainer = document.createElement("div");
                childrenContainer.className = "tree-children";
                renderTree(node.children, childrenContainer);
                nodeEl.appendChild(childrenContainer);
                
                contentEl.addEventListener("click", () => {
                    nodeEl.classList.toggle("expanded");
                });
            } else {
                contentEl.addEventListener("click", () => {
                    // Click vào nhánh cụt -> Nháy Highlight chơi
                    contentEl.style.backgroundColor = "var(--match-highlight)";
                    setTimeout(() => contentEl.style.backgroundColor = "", 200);
                });
            }
            
            wrapper.appendChild(nodeEl);
        });
        
        parentElement.appendChild(wrapper);
    }

    // 4. Các Hàm Trợ Giúp Tính năng Tìm Kiếm
    function escapeHTML(str) {
        if (!str) return "";
        return str.replace(/[&<>'"]/g, 
            tag => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
            }[tag] || tag)
        );
    }

    // Bỏ dấu Tiếng Việt (Tiện tìm kiếm)
    function removeAccents(str) {
        return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    // Trích xuất đưởng dẫn phân cấp của Element (vd: Cấp 1 > Cấp 2 > Hiện tại)
    function getBreadcrumb(job) {
        let path = [];
        let current = job;
        while (current.parent_code && jobMap.has(current.parent_code)) {
            current = jobMap.get(current.parent_code);
            path.unshift(current.job_name);
        }
        return path;
    }

    // Highlight (Tô màu) đoạn chữ trùng với Key search
    function highlightText(text, term) {
        if (!term) return escapeHTML(text);
        const normalizedText = removeAccents(text);
        const normalizedTerm = removeAccents(term);
        const index = normalizedText.indexOf(normalizedTerm);
        if (index === -1) return escapeHTML(text);
        
        const before = text.substring(0, index);
        const match = text.substring(index, index + term.length);
        const after = text.substring(index + term.length);
        return `${escapeHTML(before)}<mark>${escapeHTML(match)}</mark>${escapeHTML(after)}`;
    }

    // 5. Logic Tìm Kiếm Chính
    function doSearch(keyword) {
        if (!keyword.trim()) {
            treeViewEl.style.display = "block";
            searchViewEl.style.display = "none";
            emptyStateEl.style.display = "none";
            clearSearchBtn.style.display = "none";
            searchStatsEl.textContent = "";
            return;
        }

        const term = keyword.trim();
        const normTerm = removeAccents(term);
        clearSearchBtn.style.display = "block";
        treeViewEl.style.display = "none";

        const results = jobData.filter(job => 
            removeAccents(job.job_code).includes(normTerm) || 
            removeAccents(job.job_name).includes(normTerm) ||
            removeAccents(job.local_description || "").includes(normTerm)
        );

        if (results.length === 0) {
            searchViewEl.style.display = "none";
            emptyStateEl.style.display = "flex";
            searchStatsEl.textContent = "0 kết quả";
            return;
        }

        emptyStateEl.style.display = "none";
        searchViewEl.style.display = "block";
        searchViewEl.innerHTML = "";

        // Tối ưu render DOM cho list quá dài
        const visibleResults = results.slice(0, 150);
        const fragment = document.createDocumentFragment();
        
        visibleResults.forEach(result => {
            const itemEl = document.createElement("div");
            itemEl.className = "search-result-item";
            
            const breadcrumbs = getBreadcrumb(result);
            let breadcrumbHtml = "";
            if (breadcrumbs.length > 0) {
                breadcrumbHtml = `<div class="breadcrumb">
                    ${breadcrumbs.map(b => `<span>${escapeHTML(b)}</span>`).join('<span class="breadcrumb-separator"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m9 18 6-6-6-6"/></svg></span>')}
                </div>`;
            }

            let descHtml = "";
            if (result.local_description) {
                descHtml = `<span class="local-desc">${highlightText(result.local_description, term)}</span>`;
            }

            itemEl.innerHTML = `
                ${breadcrumbHtml}
                <div class="job-info" style="align-items: center;">
                    <div class="job-code-badge">${highlightText(result.job_code, term)}</div>
                    <div class="job-name" style="font-weight:500;">
                        ${highlightText(result.job_name, term)}
                        ${descHtml}
                    </div>
                </div>
            `;
            fragment.appendChild(itemEl);
        });

        searchViewEl.appendChild(fragment);
        searchStatsEl.textContent = `Tìm thấy ${results.length} kết quả${results.length > 150 ? ' (Đang hiển thị 150 để tối ưu)' : ''}`;
    }

    // Lắng nghe sự kiện Search Input (Debounce để tối ưu Tốc Độ)
    let searchTimeout;
    searchInput.addEventListener("input", (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            doSearch(e.target.value);
        }, 300);
    });

    clearSearchBtn.addEventListener("click", () => {
        searchInput.value = "";
        doSearch("");
        searchInput.focus();
    });
});
