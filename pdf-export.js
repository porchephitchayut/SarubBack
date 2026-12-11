"use strict";

(function () {
  const PDF_BTN_ID = "exportPdfBtn";

  function formatThaiDateTime(dateObj) {
    const months = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    const d = dateObj.getDate();
    const m = months[dateObj.getMonth()];
    const y = dateObj.getFullYear() + 543;
    const pad = (n) => String(n).padStart(2, "0");
    const time = `${pad(dateObj.getHours())}:${pad(dateObj.getMinutes())}:${pad(dateObj.getSeconds())}`;
    return `${d} ${m} ${y} เวลา ${time} น.`;
  }

  function escapeHtml(str) {
    return String(str ?? "").replace(/[&<>"']/g, (m) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function formatMoney(num) {
    return "฿" + Number(num || 0).toLocaleString("th-TH", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }

  async function resolveLogoDataUrl() {
    const candidates = [
      new URL("src/img/logo.jpg", window.location.href).href,
      new URL("scr/img/logo.jpg", window.location.href).href,
      "/src/img/logo.jpg",
      "/scr/img/logo.jpg"
    ];

    for (const url of candidates) {
      try {
        const dataUrl = await new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.onload = () => {
            try {
              const canvas = document.createElement("canvas");
              canvas.width = img.naturalWidth || 120;
              canvas.height = img.naturalHeight || 120;
              const ctx = canvas.getContext("2d");
              ctx.drawImage(img, 0, 0);
              resolve(canvas.toDataURL("image/jpeg", 0.92));
            } catch {
              resolve(url);
            }
          };
          img.onerror = reject;
          img.src = url;
        });
        if (dataUrl) return dataUrl;
      } catch {
        // ลอง path ถัดไป
      }
    }
    return "";
  }

  function readEntriesFromApp() {
    const roomInput = document.getElementById("roomCodeInput");
    const filterSelect = document.getElementById("filterType");
    const roomName = (roomInput?.value || "sarup-thuean-01").trim();
    const filterVal = filterSelect?.value || "all";

    let rawList = [];
    try {
      const saved = JSON.parse(localStorage.getItem(`sarup_thuean_shared_${roomName}`) || "[]");
      if (Array.isArray(saved)) rawList = saved;
    } catch {
      rawList = [];
    }

    const filtered = filterVal === "all"
      ? rawList
      : rawList.filter((item) => item.type === filterVal);

    return { roomName, filterVal, list: filtered };
  }

  async function exportLedgerToPdf() {
    const btn = document.getElementById(PDF_BTN_ID);
    const oldText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "กำลังสร้าง PDF...";
    }

    try {
      const { roomName, filterVal, list } = readEntriesFromApp();
      const logoSrc = await resolveLogoDataUrl();
      const now = new Date();
      const generatedAt = formatThaiDateTime(now);

      let totalIncome = 0;
      let totalExpense = 0;
      for (const item of list) {
        const amt = Number(item.amount || 0);
        if (item.type === "income") totalIncome += amt;
        else totalExpense += amt;
      }
      const netBalance = totalIncome - totalExpense;

      const filterLabel =
        filterVal === "income" ? "เฉพาะรายรับ" :
        filterVal === "expense" ? "เฉพาะรายจ่าย" : "ทั้งหมด (รายรับ + รายจ่าย)";

      const rowsHtml = list.length
        ? list.map((item, idx) => {
            const isIncome = item.type === "income";
            const badgeClass = isIncome ? "badge-income" : "badge-expense";
            const amountClass = isIncome ? "num-income" : "num-expense";
            const prefix = isIncome ? "+" : "-";
            const typeText = isIncome ? "รายรับ" : "รายจ่าย";
            const slipStatus = item.slipDataUrl ? "แนบสลิปแล้ว" : "-";

            return `
              <tr>
                <td class="col-idx">${idx + 1}</td>
                <td class="col-date">${escapeHtml(item.date || "-")}</td>
                <td class="col-cat">
                  <div class="cat-title">${escapeHtml(item.category || "รายการทั่วไป")}</div>
                  ${item.note ? `<div class="cat-note">${escapeHtml(item.note)}</div>` : ""}
                </td>
                <td class="col-type"><span class="badge ${badgeClass}">${typeText}</span></td>
                <td class="col-slip">${slipStatus}</td>
                <td class="col-num ${amountClass}">${prefix}${formatMoney(item.amount)}</td>
              </tr>
            `;
          }).join("")
        : `
          <tr>
            <td colspan="6" class="empty-cell">ไม่พบรายการข้อมูลในห้อง "${escapeHtml(roomName)}"</td>
          </tr>
        `;

      const logoHtml = logoSrc
        ? `<img src="${logoSrc}" alt="โลโก้ สรุปเถื่อน" class="report-logo">`
        : `<div class="report-logo-fallback">ส</div>`;

      const reportHtml = `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<title>รายงานบัญชี_${escapeHtml(roomName)}_${now.toISOString().slice(0, 10)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
  @page {
    size: A4 portrait;
    margin: 14mm 14mm 16mm 14mm;
  }
  * {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }
  body {
    font-family: "Sarabun", "Segoe UI", Tahoma, sans-serif;
    color: #111827;
    background: #ffffff;
    font-size: 13px;
    line-height: 1.45;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .report-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 14px;
    border-bottom: 2px solid #18181b;
    margin-bottom: 16px;
    gap: 16px;
  }
  .brand-wrap {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .report-logo {
    width: 54px;
    height: 54px;
    object-fit: cover;
    border-radius: 12px;
    border: 1px solid #d1d5db;
  }
  .report-logo-fallback {
    width: 54px;
    height: 54px;
    border-radius: 12px;
    background: #18181b;
    color: #ffffff;
    font-size: 24px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .brand-title h1 {
    font-size: 20px;
    font-weight: 700;
    color: #111827;
    margin-bottom: 2px;
  }
  .brand-title p {
    font-size: 12.5px;
    color: #4b5563;
  }
  .meta-box {
    text-align: right;
    font-size: 12px;
    color: #374151;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 10px;
    padding: 8px 12px;
  }
  .meta-box div {
    margin-bottom: 2px;
  }
  .meta-box div:last-child {
    margin-bottom: 0;
  }
  .summary-cards {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-bottom: 18px;
  }
  .card {
    border: 1px solid #e5e7eb;
    background: #f9fafb;
    border-radius: 10px;
    padding: 10px 14px;
  }
  .card-label {
    font-size: 11.5px;
    color: #6b7280;
    font-weight: 600;
    margin-bottom: 4px;
  }
  .card-val {
    font-size: 17px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  .card-val.inc { color: #059669; }
  .card-val.exp { color: #e11d48; }
  .card-val.bal { color: #111827; }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12.5px;
  }
  thead {
    display: table-header-group;
  }
  tr {
    page-break-inside: avoid;
  }
  th {
    background-color: #f3f4f6;
    color: #374151;
    font-weight: 700;
    text-align: left;
    padding: 8px 10px;
    border-top: 1px solid #d1d5db;
    border-bottom: 1px solid #d1d5db;
    font-size: 12px;
  }
  td {
    padding: 8px 10px;
    border-bottom: 1px solid #e5e7eb;
    vertical-align: top;
  }
  .col-idx { width: 36px; text-align: center; color: #6b7280; }
  th.col-idx { text-align: center; }
  .col-date { width: 88px; white-space: nowrap; }
  .col-type { width: 72px; text-align: center; }
  th.col-type { text-align: center; }
  .col-slip { width: 78px; text-align: center; color: #6b7280; font-size: 11.5px; }
  th.col-slip { text-align: center; }
  .col-num {
    width: 112px;
    text-align: right;
    white-space: nowrap;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }
  th.col-num { text-align: right; }
  .cat-title { font-weight: 600; color: #111827; }
  .cat-note { font-size: 11.5px; color: #6b7280; margin-top: 2px; }
  .badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 700;
  }
  .badge-income {
    background: #ecfdf5;
    color: #059669;
    border: 1px solid #a7f3d0;
  }
  .badge-expense {
    background: #fff1f2;
    color: #e11d48;
    border: 1px solid #fecdd3;
  }
  .num-income { color: #059669; }
  .num-expense { color: #e11d48; }
  .empty-cell {
    text-align: center;
    padding: 24px;
    color: #6b7280;
  }
  .report-footer {
    margin-top: 18px;
    padding-top: 10px;
    border-top: 1px solid #e5e7eb;
    display: flex;
    justify-content: space-between;
    font-size: 11.5px;
    color: #6b7280;
  }
</style>
</head>
<body>
  <div class="report-header">
    <div class="brand-wrap">
      ${logoHtml}
      <div class="brand-title">
        <h1>สรุปเถื่อน — รายงานสรุปรายรับ-รายจ่าย</h1>
        <p>ห้องบัญชีร่วม: <strong>${escapeHtml(roomName)}</strong> | ตัวกรอง: ${escapeHtml(filterLabel)}</p>
      </div>
    </div>
    <div class="meta-box">
      <div><strong>วันที่และเวลาออกรายงาน:</strong></div>
      <div>${escapeHtml(generatedAt)}</div>
      <div>จำนวนรายการทั้งหมด: <strong>${list.length}</strong> รายการ</div>
    </div>
  </div>

  <div class="summary-cards">
    <div class="card">
      <div class="card-label">รายรับรวม (Total Income)</div>
      <div class="card-val inc">${formatMoney(totalIncome)}</div>
    </div>
    <div class="card">
      <div class="card-label">รายจ่ายรวม (Total Expense)</div>
      <div class="card-val exp">${formatMoney(totalExpense)}</div>
    </div>
    <div class="card">
      <div class="card-label">ยอดคงเหลือสุทธิ (Net Balance)</div>
      <div class="card-val bal">${formatMoney(netBalance)}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="col-idx">#</th>
        <th class="col-date">วันที่</th>
        <th>หมวดหมู่ / รายละเอียด</th>
        <th class="col-type">ประเภท</th>
        <th class="col-slip">หลักฐาน</th>
        <th class="col-num">จำนวนเงิน</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="report-footer">
    <span>เอกสารสร้างอัตโนมัติจากระบบ <strong>สรุปเถื่อน</strong></span>
    <span>สร้างโดย <strong>สรุปเถื่อน Team</strong> • พิมพ์เมื่อ ${escapeHtml(generatedAt)}</span>
  </div>

  <script>
    window.onload = function () {
      setTimeout(function () {
        window.focus();
        window.print();
      }, 350);
    };
  </script>
</body>
</html>`;

      const printWin = window.open("", "_blank", "width=920,height=760");
      if (!printWin) {
        alert("เบราว์เซอร์บล็อกหน้าต่างป๊อปอัป กรุณาอนุญาต Pop-up เพื่อส่งออกไฟล์ PDF");
        return;
      }
      printWin.document.open();
      printWin.document.write(reportHtml);
      printWin.document.close();
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = oldText;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const pdfBtn = document.getElementById(PDF_BTN_ID);
    if (pdfBtn) {
      pdfBtn.addEventListener("click", exportLedgerToPdf);
    }
  });
})();