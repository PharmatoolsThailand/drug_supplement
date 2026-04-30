// ==========================================
// 1. ตั้งค่า URL ของ Google Sheets (แบบ TSV)
// ==========================================
const TSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSNQdTlsjDuKPwdXzfYfGnRhp7W44yZjcY5XxtO1HHFtEvDYg_6KffUkq9WfkiT82rl02gaI-xDFU6Q/pub?output=tsv';

let supplementDB = [];
let selectedProducts = [];
let inStockList = [];

const catalogGrid = document.getElementById('catalogGrid');
const selectedCountText = document.getElementById('selectedCountText');
const compareBtn = document.getElementById('compareBtn');
const backBtn = document.getElementById('backBtn');
const catalogSection = document.getElementById('catalogSection');
const resultSection = document.getElementById('resultSection');
const tableHeadRow = document.getElementById('tableHeadRow');
const tableBody = document.getElementById('tableBody');

const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const settingsBtn = document.getElementById('settingsBtn');
const settingsModal = document.getElementById('settingsModal');
const closeSettingsBtn = document.querySelector('.close-settings');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const stockListContainer = document.getElementById('stockListContainer');
const detailModal = document.getElementById('detailModal');
const modalBody = document.getElementById('modalBody');

// ==========================================
// 2. ฟังก์ชันดึงข้อมูลแบบฉลาด (Stale-while-revalidate)
// ==========================================
async function fetchSupplementData() {
    const cachedData = localStorage.getItem('cachedSupplementDB');

    if (cachedData) {
        supplementDB = JSON.parse(cachedData);
        const savedStock = localStorage.getItem('pharmacyStock');
        inStockList = savedStock ? JSON.parse(savedStock) : supplementDB.map(p => p.id);
        handleSearch();
    } else {
        catalogGrid.innerHTML = '<div class="empty-state" style="border: none;">กำลังโหลดฐานข้อมูลผลิตภัณฑ์... ⏳</div>';
    }

    try {
        const response = await fetch(TSV_URL);
        const tsvText = await response.text();
        const rows = tsvText.split('\n').filter(row => row.trim() !== '');

        if (rows.length < 2) return;

        const headers = rows[0].split('\t').map(header => header.trim());
        const parsedData = [];

        for (let i = 1; i < rows.length; i++) {
            const values = rows[i].split('\t');
            let obj = {};
            headers.forEach((header, index) => {
                let val = values[index] ? values[index].trim() : '';
                if (header === 'indications') {
                    obj[header] = val ? val.split(',').map(item => item.trim()) : [];
                } else {
                    obj[header] = val;
                }
            });
            parsedData.push(obj);
        }

        const isDataChanged = JSON.stringify(supplementDB) !== JSON.stringify(parsedData);

        if (isDataChanged || !cachedData) {
            supplementDB = parsedData;
            localStorage.setItem('cachedSupplementDB', JSON.stringify(supplementDB));

            const savedStock = localStorage.getItem('pharmacyStock');
            inStockList = savedStock ? JSON.parse(savedStock) : supplementDB.map(p => p.id);

            handleSearch();
        }
    } catch (error) {
        console.error('Background fetch error:', error);
        if (!cachedData) {
            catalogGrid.innerHTML = '<div class="empty-state">❌ ไม่สามารถดึงข้อมูลจาก Google Sheets ได้ กรุณาตรวจสอบลิงก์ หรืออินเทอร์เน็ต</div>';
        }
    }
}

// ==========================================
// 3. ระบบแสดงผลและค้นหา
// ==========================================

function createTagsHTML(indicationsArray) {
    if (!Array.isArray(indicationsArray) || indicationsArray.length === 0) return '-';
    let html = '<div class="tag-container">';
    indicationsArray.forEach((text, index) => {
        const colorClass = `tag-color-${index % 5}`;
        html += `<span class="tag ${colorClass}" onclick="searchByTag('${text}')">${text}</span>`;
    });
    html += '</div>';
    return html;
}

function searchByTag(tagText) {
    searchInput.value = tagText;
    handleSearch();
    catalogSection.scrollIntoView({ behavior: 'smooth' });
    closeDetailModal();
}

function renderCatalog(dataToRender = supplementDB) {
    catalogGrid.innerHTML = '';

    if (dataToRender.length === 0) {
        catalogGrid.innerHTML = '<div class="empty-state">❌ ไม่พบผลิตภัณฑ์ หรือ ยาถูกซ่อนไว้ในการตั้งค่า</div>';
        return;
    }

    dataToRender.forEach(product => {
        const isChecked = selectedProducts.includes(product.id) ? 'checked' : '';
        const selectedClass = selectedProducts.includes(product.id) ? 'selected' : '';

        const card = document.createElement('div');
        card.className = `product-card ${selectedClass}`;
        card.id = `card-${product.id}`;

        const imgSrc = product.image ? product.image : 'https://placehold.co/300x200?text=No+Image';
        const formattedName = product.name ? product.name.replace(/\((.*?)\)/g, '<span class="sub-title">($1)</span>') : 'ไม่ระบุชื่อยา';

        card.innerHTML = `
            <div class="card-header">
                <input type="checkbox" class="card-checkbox" value="${product.id}" id="chk-${product.id}" ${isChecked}>
                <label class="card-title" for="chk-${product.id}">${formattedName}</label>
            </div>
            <img src="${imgSrc}" alt="${product.name}" class="product-img" onerror="this.src='https://placehold.co/300x200?text=No+Image'">
            <div class="card-desc"><strong>ข้อบ่งชี้:</strong> ${createTagsHTML(product.indications)}</div>
            <div class="card-desc" style="margin-top: 10px;"><strong>รูปแบบ:</strong> <span class="preserve-format">${product.dosageForm || '-'}</span></div>

            <div class="card-actions">
                <button class="btn-outline" onclick="openDetailModal('${product.id}')">🔍 ดูข้อมูล</button>
            </div>
        `;

        catalogGrid.appendChild(card);
        const checkbox = card.querySelector('input[type="checkbox"]');
        checkbox.addEventListener('change', (e) => handleSelection(e, product.id, card));
    });
}

function handleSearch() {
    const searchTerm = searchInput.value.toLowerCase().trim();

    if (searchTerm.length > 0) {
        clearSearchBtn.classList.remove('hidden');
    } else {
        clearSearchBtn.classList.add('hidden');
    }

    const filteredData = supplementDB.filter(product => {
        if (!inStockList.includes(product.id)) return false;
        if (selectedProducts.includes(product.id)) return true;

        const matchName = product.name ? product.name.toLowerCase().includes(searchTerm) : false;
        const matchPrecautions = product.precautions ? product.precautions.toLowerCase().includes(searchTerm) : false;
        const matchIndications = Array.isArray(product.indications) ? product.indications.join(' ').toLowerCase().includes(searchTerm) : false;

        return matchName || matchIndications || matchPrecautions;
    });

    // 🟢 คำสั่งเรียงลำดับข้อมูล A-Z และ ก-ฮ (อ้างอิงจากฟิลด์ name)
    filteredData.sort((a, b) => {
        const nameA = a.name || '';
        const nameB = b.name || '';
        return nameA.localeCompare(nameB, 'th');
    });

    renderCatalog(filteredData);
}

if(clearSearchBtn) {
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        handleSearch();
        searchInput.focus();
    });
}

// ==========================================
// 4. ระบบจัดการสต๊อก (ตั้งค่าขั้นสูง)
// ==========================================
if(settingsBtn) {
    settingsBtn.addEventListener('click', () => {
        stockListContainer.innerHTML = '';

        supplementDB.forEach(product => {
            const isChecked = inStockList.includes(product.id) ? 'checked' : '';
            const formattedName = product.name ? product.name.replace(/\((.*?)\)/g, '<span style="font-size: 0.85em; color: gray;">($1)</span>') : 'ไม่ระบุชื่อ';

            stockListContainer.innerHTML += `
                <label class="stock-item">
                    <input type="checkbox" value="${product.id}" class="stock-checkbox" ${isChecked}>
                    <span class="stock-name">${formattedName}</span>
                </label>
            `;
        });
        settingsModal.classList.remove('hidden');
    });
}

if(closeSettingsBtn) {
    closeSettingsBtn.addEventListener('click', () => settingsModal.classList.add('hidden'));
}

if(saveSettingsBtn) {
    saveSettingsBtn.addEventListener('click', () => {
        const checkboxes = document.querySelectorAll('.stock-checkbox');
        inStockList = Array.from(checkboxes).filter(chk => chk.checked).map(chk => chk.value);

        localStorage.setItem('pharmacyStock', JSON.stringify(inStockList));
        selectedProducts = selectedProducts.filter(id => inStockList.includes(id));
        updateCompareButton();

        settingsModal.classList.add('hidden');
        handleSearch();
    });
}

// ==========================================
// 5. ระบบเปรียบเทียบสินค้า
// ==========================================

function handleSelection(event, productId, cardElement) {
    if (event.target.checked) {
        selectedProducts.push(productId);
        cardElement.classList.add('selected');
    } else {
        selectedProducts = selectedProducts.filter(id => id !== productId);
        cardElement.classList.remove('selected');
    }
    updateCompareButton();
}

function updateCompareButton() {
    const count = selectedProducts.length;
    selectedCountText.innerText = `เลือกแล้ว: ${count} รายการ`;
    compareBtn.disabled = count < 2;
}

function generateComparisonTable() {
    catalogSection.classList.add('hidden');
    resultSection.classList.remove('hidden');

    const selectedData = selectedProducts.map(id => supplementDB.find(p => p.id === id));

    tableHeadRow.innerHTML = '<th>หัวข้อการเปรียบเทียบ</th>';
    selectedData.forEach(product => {
        const th = document.createElement('th');
        th.innerText = product.name ? product.name.split(' (')[0] : 'ไม่ระบุชื่อ';
        tableHeadRow.appendChild(th);
    });

    const compareFeatures = [
        { key: 'image', label: 'รูปภาพ' },
        { key: 'name', label: 'ชื่อยาและส่วนประกอบ' },
        { key: 'indications', label: 'ข้อบ่งชี้' },
        { key: 'indicationDesc', label: 'คำอธิบายข้อบ่งชี้' },
        { key: 'dosageForm', label: 'รูปแบบของยา' },
        { key: 'howToUse', label: 'วิธีการรับประทาน' },
        { key: 'sideEffects', label: 'ผลข้างเคียง' },
        { key: 'precautions', label: 'ข้อควรระวัง' },
        { key: 'others', label: 'อื่น ๆ' }
    ];

    tableBody.innerHTML = '';
    compareFeatures.forEach(feature => {
        const tr = document.createElement('tr');
        let rowHTML = `<td class="feature-title">${feature.label}</td>`;

        selectedData.forEach(product => {
            if (feature.key === 'image') {
                const imgSrc = product.image ? product.image : 'https://placehold.co/300x200?text=No+Image';
                rowHTML += `<td style="text-align:center;"><img src="${imgSrc}" class="table-img" onerror="this.src='https://placehold.co/300x200?text=No+Image'"></td>`;
            } else if (feature.key === 'indications') {
                rowHTML += `<td>${createTagsHTML(product[feature.key])}</td>`;
            } else {
                // 🟢 เพิ่มคลาส preserve-format ให้คอลัมน์ทั่วไปในตาราง
                rowHTML += `<td><div class="preserve-format">${product[feature.key] || '-'}</div></td>`;
            }
        });

        tr.innerHTML = rowHTML;
        tableBody.appendChild(tr);
    });
}

function backToCatalog() {
    resultSection.classList.add('hidden');
    catalogSection.classList.remove('hidden');
}

// ==========================================
// 6. ระบบ Popup ข้อมูลเดี่ยว (Modal)
// ==========================================

function openDetailModal(productId) {
    const product = supplementDB.find(p => p.id === productId);
    if (!product) return;

    const imgSrc = product.image ? product.image : 'https://placehold.co/300x200?text=No+Image';
    const formattedName = product.name ? product.name.replace(/\((.*?)\)/g, '<span class="sub-title" style="font-size: 0.9rem; margin-top: 5px;">($1)</span>') : 'ไม่ระบุชื่อ';

    // 🟢 เพิ่มคลาส preserve-format ให้เนื้อหาภายใน Popup
    modalBody.innerHTML = `
        <div style="text-align: center;">
            <img src="${imgSrc}" class="modal-img" onerror="this.src='https://placehold.co/300x200?text=No+Image'">
            <div class="modal-drug-name">${formattedName}</div>
        </div>

        <table class="detail-table">
            <tbody>
                <tr><th>🎯 ข้อบ่งชี้</th><td>${createTagsHTML(product.indications)}</td></tr>
                <tr><th>📝 คำอธิบายข้อบ่งชี้</th><td><div class="preserve-format">${product.indicationDesc || '-'}</div></td></tr>
                <tr><th>💊 รูปแบบของยา</th><td><div class="preserve-format">${product.dosageForm || '-'}</div></td></tr>
                <tr><th>⏱️ วิธีรับประทาน</th><td><div class="preserve-format">${product.howToUse || '-'}</div></td></tr>
                <tr><th>⚠️ ผลข้างเคียง</th><td><div class="preserve-format">${product.sideEffects || '-'}</div></td></tr>
                <tr><th>🛑 ข้อควรระวัง</th><td><div class="preserve-format" style="color: #ef4444; font-weight: 500;">${product.precautions || '-'}</div></td></tr>
                <tr><th>📝 อื่น ๆ</th><td><div class="preserve-format">${product.others || '-'}</div></td></tr>
            </tbody>
        </table>
    `;

    detailModal.classList.remove('hidden');
}

function closeDetailModal() {
    detailModal.classList.add('hidden');
}

window.addEventListener('click', (e) => {
    if (e.target === detailModal) closeDetailModal();
    if (e.target === settingsModal) settingsModal.classList.add('hidden');
});

const closeDetailBtn = detailModal.querySelector('.close-modal');
if(closeDetailBtn) closeDetailBtn.addEventListener('click', closeDetailModal);

// ==========================================
// 7. เริ่มทำงานเมื่อเว็บโหลดเสร็จ
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    fetchSupplementData();
    compareBtn.addEventListener('click', generateComparisonTable);
    backBtn.addEventListener('click', backToCatalog);
    if(searchInput) {
        searchInput.addEventListener('input', handleSearch);
    }
});