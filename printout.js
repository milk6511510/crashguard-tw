export function renderPrintout({ $, fmt, ins, medical, car, vehicleName, wage, moralAmt, civil, uploadedPhotos, red, legalNotes }) {
  const photoAppendix = uploadedPhotos.length
    ? `<div class="form-sec-title">附錄：現場蒐證照片（${uploadedPhotos.length} 張）</div><div class="print-photos">${uploadedPhotos.map((p) => `<div class="print-photo-item"><img src="${p.data}" alt="${p.label}"><div>${p.label}</div></div>`).join('')}</div>`
    : `<div class="form-sec-title">附錄：現場蒐證照片</div><div style="border:1px solid #94a3b8;padding:12px;color:#64748b;font-size:.8rem;">（尚未於「1. 現場急救」上傳照片；上傳後將自動附錄於此欄位）</div>`;

  const blank = (v, placeholder = '＿＿＿＿＿＿＿＿') => (v && String(v).trim() ? String(v).trim() : `<span class="blank-line">${placeholder}</span>`);
  const hasCalc = medical.raw > 0 || car.partsOriginal > 0 || car.laborUndepreciated > 0 || wage > 0 || moralAmt > 0;
  const valOrBlank = (n) => (hasCalc || n > 0 ? fmt(n) : '<span class="blank-line">NT$ ＿＿＿＿＿＿</span>');
  const redChecks = [...document.querySelectorAll('#redlines input[type="checkbox"]')];
  const redHtml = red.map((txt, idx) => `${redChecks[idx]?.checked ? '☑' : '☐'} ${txt}`).join('<br>');

  $('printout').innerHTML = `
    <div class="form-sheet">
      <div class="pdf-header" style="border-bottom:2px solid #0f4c5c;padding-bottom:10px;margin-bottom:10px;">
        <div class="pdf-header-left">
          <svg viewBox="0 0 64 64" width="34" height="34"><rect width="64" height="64" rx="16" fill="#0f4c5c"/><path d="M32 12L16 19v13c0 10.5 6.8 19.8 16 22.5 9.2-2.7 16-12 16-22.5V19L32 12z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><path d="M24.5 32.5l5 5 10-10.5" fill="none" stroke="#fbbf24" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <div>
            <div class="pdf-title" style="color:#0f4c5c;">事故有據 CrashGuard TW｜交通事故理賠協商明細表</div>
            <div class="pdf-sub">類報案三聯單格式（有填寫自動帶入，未填寫保留空白手寫／補登）</div>
          </div>
        </div>
        <div class="pdf-sub">製表日期：${new Date().toLocaleDateString('zh-TW')}</div>
      </div>

      <div class="form-sec-title">第一聯：事故基本資料與警方／產險備案紀錄</div>
      <table class="form-grid-table">
        <tr><th>事故日期</th><td>${blank($('date').value)}</td><th>事故時間</th><td>${blank($('time').value)}</td></tr>
        <tr><th>登記聯單編號</th><td>${blank($('reportNo').value)}</td><th>產險公司／專線</th><td>${ins.name}（${ins.hotline}）</td></tr>
        <tr><th>對方當事人／車號</th><td colspan="3">${blank($('other').value, '姓名＿＿＿＿＿＿　電話＿＿＿＿＿＿＿＿　車號＿＿＿＿＿＿')}</td></tr>
        <tr><th>現場經過摘要</th><td colspan="3" style="min-height:42px;">${blank($('summary').value, '事故地點、行向、碰撞點、目擊者及警方處理情形＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿＿')}</td></tr>
      </table>

      <div class="form-sec-title">第二聯：肇責假設與理賠項目明細（強制險 vs 第三人／民事）</div>
      <table class="form-grid-table">
        <tr><th>對方肇責假設</th><td>${$('fault').value ? `${$('fault').value}%（自行輸入參考）` : '<span class="blank-line">＿＿＿%</span>'}</td><th>車種／車齡</th><td>${vehicleName} ／ ${$('months').value > 0 ? `${$('months').value} 個月` : '<span class="blank-line">＿＿ 個月</span>'}</td></tr>
        <tr><th>強制險醫療明細</th><td colspan="3">病房差額 ${valOrBlank(medical.items.room)} ｜ 膳食 ${valOrBlank(medical.items.food)} ｜ 看護 ${valOrBlank(medical.items.care)} ｜ 交通 ${valOrBlank(medical.items.transport)} ｜ 輔具 ${valOrBlank(medical.items.aids)} ｜ 健保自付 ${valOrBlank(medical.items.copay)}<br><strong>強制險可申請合計：${valOrBlank(medical.total)}</strong>（醫療上限 NT$200,000；超額轉民事：${valOrBlank(medical.overCap)}）</td></tr>
        <tr><th>車損修復明細</th><td colspan="3">零件原價 ${valOrBlank(car.partsOriginal)} ➔ 折舊後現值 ${valOrBlank(car.partsValue)} ＋ 不折舊工資／烤漆 ${valOrBlank(car.laborUndepreciated)} ＝ <strong>車損小計 ${valOrBlank(car.amount)}</strong></td></tr>
        <tr><th>工作與慰撫金</th><td colspan="3">工作損失 ${valOrBlank(wage)}（月薪 ${blank($('salary').value)} × 請假 ${blank($('leaveDays').value, '＿')} 天） ＋ 精神慰撫金 ${valOrBlank(moralAmt)}</td></tr>
        <tr><th>民事過失相抵合計</th><td colspan="3"><strong>基準估算：${valOrBlank(civil.net)}</strong>（談判參考區間：${hasCalc ? `${fmt(civil.rangeLow)} ～ ${fmt(civil.rangeHigh)}` : '<span class="blank-line">NT$ ＿＿＿＿ ～ NT$ ＿＿＿＿</span>'}；不含強制險給付）</td></tr>
      </table>

      <div class="form-sec-title">第三聯：和解紅線檢核與雙方確認欄</div>
      <table class="form-grid-table">
        <tr><th>和解前必查</th><td colspan="3" style="font-size:.78rem;line-height:1.55;">${redHtml}</td></tr>
      </table>
      <div class="sign-box">
        <div class="sign-cell"><strong>我方當事人確認簽章：</strong><br><br><span class="blank-line">日期：　　年　　月　　日</span></div>
        <div class="sign-cell"><strong>對方／保險理賠窗口確認：</strong><br><br><span class="blank-line">日期：　　年　　月　　日</span></div>
      </div>

      ${photoAppendix}
      <p class="legal" style="margin-top:10px;font-size:.72rem;">${legalNotes.statute}<br>${legalNotes.disclaimer}</p>
    </div>
  `;
}

export async function exportPrintoutPdf({ $, calculate }) {
  calculate();
  const src = $('printout');
  const btn = $('downloadPdf');
  if (typeof window.html2pdf !== 'function') {
    window.print();
    return;
  }
  const orig = btn.textContent;
  btn.textContent = '正在生成 A4 PDF 檔案...';
  btn.disabled = true;
  const overlay = document.createElement('div');
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(255,255,255,0.96);z-index:99999;overflow:auto;display:flex;justify-content:center;padding:16px;';
  const host = document.createElement('div');
  host.style.cssText = 'width:740px;background:#ffffff;padding:18px;color:#111827;';
  host.innerHTML = src.innerHTML;
  overlay.appendChild(host);
  document.body.appendChild(overlay);
  try {
    await new Promise((r) => setTimeout(r, 150));
    const filename = `事故有據_理賠協商明細_${$('date').value || new Date().toISOString().slice(0, 10)}.pdf`;
    await window.html2pdf()
      .set({
        margin: [8, 8, 8, 8],
        filename,
        image: { type: 'jpeg', quality: 0.94 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollX: 0, scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      })
      .from(host)
      .save();
  } catch {
    alert('PDF 直接生成失敗，改為開啟系統列印（可另存 PDF）。');
    window.print();
  } finally {
    overlay.remove();
    btn.textContent = orig;
    btn.disabled = false;
  }
}
