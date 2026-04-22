document.addEventListener("DOMContentLoaded", () => {
    const userData = JSON.parse(localStorage.getItem('user') || '{}');
    if (userData.role === 'admin') {
        const navU = document.getElementById('nav-users');
        if (navU) navU.style.display = 'inline-block';
    }

    // 1. Theme Configuration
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

    // 2. Trợ giúp Toast (Thông báo nổi)
    const toast = document.getElementById("toast");
    function showToast(message, isError = false) {
        toast.textContent = message;
        toast.style.background = isError ? "#ef4444" : "var(--primary)";
        toast.style.color = "#fff";
        toast.classList.add("show");
        setTimeout(() => {
            toast.classList.remove("show");
        }, 3000);
    }

    // --- LOGIC HỆ THỐNG ĐA DANH MỤC ---
    const urlParams = new URLSearchParams(window.location.search);
    const datasetType = urlParams.get('type') || 'nghe';
    const dataFileName = datasetType === 'nganh' ? 'data-manganh.xlsx' : 'data-manghe.xlsx';

    const appTitleEl = document.getElementById("app-title");
    const tabNghe = document.getElementById("tab-nghe");
    const tabNganh = document.getElementById("tab-nganh");
    const homeLink = document.getElementById("home-link");

    if (datasetType === 'nganh') {
        document.title = "Quản Lý Mô Tả Ngành VSIC";
        if (appTitleEl) appTitleEl.innerHTML = `<svg class="header-icon" xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20"></path><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg> Quản Lý Mô Tả Ngành`;
        if (tabNganh) tabNganh.classList.add("active");
        if (tabNghe) tabNghe.classList.remove("active");
        if (homeLink) homeLink.href = "index.html?type=nganh";

        // Update form labels
        const labelCode = document.querySelector('label[for="input-code"]');
        if (labelCode) labelCode.textContent = "Mã Ngành Cần Thêm/Sửa";
        const inputCode = document.getElementById("input-code");
        if (inputCode) inputCode.placeholder = "VD: C hoặc 1011";

        const thCode = document.querySelector('th:first-child');
        if (thCode) thCode.textContent = "Mã Ngành";
    } else {
        document.title = "Quản Lý Mô Tả Nghề";
        if (homeLink) homeLink.href = "index.html?type=nghe";
    }

    // 3. Quản lý Dữ liệu qua API Node.js + MongoDB
    let localDescriptions = {};
    const jobMap = new Map();
    const token = localStorage.getItem('token');
    if (!token) window.location.href = '../login.html';

    const dataCountEl = document.getElementById("data-count");
    dataCountEl.textContent = "... Đang tải dữ liệu từ máy chủ ...";

    async function loadData() {
        try {
            const response = await fetch(`/api/catalog?type=${datasetType}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const result = await response.json();
            if (result.success) {
                localDescriptions = {};
                jobMap.clear();
                result.data.forEach(item => {
                    // Mapping current backend schema to frontend expectations
                    const key = item.code;
                    jobMap.set(key, {
                        job_code: item.code,
                        job_name: item.name,
                        _id: item._id
                    });
                    localDescriptions[key] = item.name;
                });
                renderTable();
            } else {
                showToast("Lỗi nạp dữ liệu: " + result.message, true);
            }
        } catch (e) {
            showToast("Lỗi kết nối máy chủ", true);
            console.error(e);
        }
    }

    loadData();

    async function saveData(code, name) {
        try {
            const response = await fetch('/api/catalog', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ type: datasetType, code, name })
            });

            const data = await response.json();
            if (!data.success) {
                showToast(data.message || "Lỗi lưu dữ liệu", true);
            } else {
                showToast("Đã lưu thành công vào cơ sở dữ liệu!");
                loadData();
            }
        } catch (err) {
            console.error(err);
            showToast("Lỗi mạng khi gọi tới máy chủ", true);
        }
    }

    // 4. Các Elements DOM
    const form = document.getElementById("admin-form");
    const inputCode = document.getElementById("input-code");
    const inputDesc = document.getElementById("input-desc");
    const btnClear = document.getElementById("btn-clear");
    const jobPreview = document.getElementById("job-preview");
    const submitBtn = form.querySelector("button[type='submit']");

    const tableBody = document.getElementById("table-body");
    const emptyStateEl = document.getElementById("empty-table-state");
    const dataTable = document.getElementById("data-table");

    let isEditingKey = null;

    function resetForm() {
        isEditingKey = null;
        inputCode.value = "";
        inputDesc.value = "";
        jobPreview.textContent = "";
        submitBtn.textContent = "Lưu Cập Nhật";
    }

    // Lắng nghe khi gõ Mã Nghề (Preview)
    inputCode.addEventListener("input", (e) => {
        const code = e.target.value.trim();

        // Hủy chế độ Edit nếu người dùng tự sửa đổi mã khác với lúc bâm nút Edit
        if (isEditingKey && isEditingKey !== code) {
            isEditingKey = null;
            submitBtn.textContent = "Lưu Cập Nhật";
        }

        if (!code) {
            jobPreview.textContent = "";
            return;
        }

        const job = jobMap.get(code);
        if (job) {
            let html = `Tên gốc: <strong>${escapeHTML(job.job_name)}</strong>`;

            // Cảnh báo tính năng Cộng dồn nếu mã đã có mô tả mà không cọn Edit trực tiếp
            if (localDescriptions[code] && isEditingKey !== code) {
                html += `<div style="background:#fef3c7; color:#b45309; padding:8px 12px; border-radius:6px; margin-top:8px; font-size:0.85rem; border-left:4px solid #f59e0b;">
                    <strong>ℹ Đã có mô tả:</strong> "${escapeHTML(localDescriptions[code])}"<br>
                    => Giải pháp của bạn: Chữ mới bạn nhập dưới đây sẽ KHÔNG XÓA cái cũ mà được tự động <b>NỐI TIẾP VÀO THÊM</b>!
                </div>`;
            }
            jobPreview.innerHTML = html;
            jobPreview.style.color = "var(--primary)";
        } else {
            jobPreview.textContent = "Không tìm thấy mã nghề chuẩn trong hệ thống hiện tại.";
            jobPreview.style.color = "#ef4444";
        }
    });

    // Handle Submit thêm/sửa
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const code = inputCode.value.trim();
        const desc = inputDesc.value.trim();

        if (!code) return;

        await saveData(code, desc);

        // Reset and render
        resetForm();
        inputCode.focus();
    });

    btnClear.addEventListener("click", () => {
        resetForm();
        inputCode.focus();
    });

    // 5. Render Bảng (Table)
    function escapeHTML(str) {
        if (!str) return "";
        return str.replace(/[&<>'"]/g,
            tag => ({
                '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
            }[tag] || tag)
        );
    }

    // Convert newlines to <br> for table display highlight
    function formatTableDesc(str) {
        return escapeHTML(str).replace(/\n/g, '<br>');
    }

    function renderTable() {
        tableBody.innerHTML = "";
        const keys = Object.keys(localDescriptions);
        dataCountEl.textContent = `(${keys.length} bản ghi chép)`;

        if (keys.length === 0) {
            dataTable.style.display = "none";
            emptyStateEl.style.display = "block";
            return;
        }

        dataTable.style.display = "table";
        emptyStateEl.style.display = "none";

        keys.reverse().forEach(key => {
            const tr = document.createElement("tr");

            // Xây dựng chuỗi để hiện phần Tên gốc nhỏ hơn cho dễ nhìn
            const job = jobMap.get(key);
            let nameHTML = job ? `<br><small style="color:var(--text-muted)">${escapeHTML(job.job_name)}</small>` : "";

            const tdCode = document.createElement("td");
            tdCode.innerHTML = `<strong>${escapeHTML(key)}</strong>${nameHTML}`;

            const tdDesc = document.createElement("td");
            // Use formatted to show linebreaks
            tdDesc.innerHTML = `<span class="local-desc" style="display:inline-block; margin-top:0;">${formatTableDesc(localDescriptions[key])}</span>`;

            const tdAction = document.createElement("td");
            tdAction.className = "action-cell";
            tdAction.innerHTML = `
                <button class="btn-icon-small edit" aria-label="Sửa đè" title="Sửa toàn bộ nội dung">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                </button>
                <button class="btn-icon-small delete" aria-label="Xóa form" title="Xóa vĩnh viễn">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
            `;

            const editBtn = tdAction.querySelector(".edit");
            editBtn.addEventListener("click", () => {
                isEditingKey = key;
                submitBtn.textContent = "Chép Đè (Edit)";
                inputCode.value = key;
                inputDesc.value = localDescriptions[key];
                inputCode.dispatchEvent(new Event("input"));
                inputDesc.focus();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });

            const delBtn = tdAction.querySelector(".delete");
            delBtn.addEventListener("click", async () => {
                const jobNode = jobMap.get(key);
                if (confirm(`Bạn có chắc muốn XÓA VĨNH VIỄN ${key}?`)) {
                    try {
                        const response = await fetch(`/api/catalog/${jobNode._id}`, {
                            method: 'DELETE',
                            headers: { 'Authorization': `Bearer ${token}` }
                        });
                        const result = await response.json();
                        if (result.success) {
                            showToast("Đã xóa thành công!");
                            loadData();
                        } else {
                            showToast("Lỗi: " + result.message, true);
                        }
                    } catch (e) {
                        showToast("Lỗi kết nối", true);
                    }
                }
            });

            tr.appendChild(tdCode);
            tr.appendChild(tdDesc);
            tr.appendChild(tdAction);
            tableBody.appendChild(tr);
        });
    }

    // 6. Tính năng Backup và Restore không còn cần thiết cho Excel nữa vì file Excel là gốc duy nhất.
    // Tuy nhiên giữ lại nút nhưng nhắc người dùng.
    const btnExport = document.getElementById("btn-export");
    const fileImport = document.getElementById("file-import");

    btnExport.addEventListener("click", () => {
        showToast("Dữ liệu tự động lưu thẳng vào file Excel rồi, không cần tải tải Backup ngoài đâu bạn nhé!", false);
    });

    fileImport.addEventListener("change", (e) => {
        showToast("Để khôi phục, bạn copy paste tay trực tiếp vào file Excel mới nhanh hơn đó!", true);
    });
});
