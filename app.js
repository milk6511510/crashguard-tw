import { LIMITS, compulsoryMedical, depreciation, workLoss, claim } from './calculator.js';
import { insurers, docsByCoverage, faultPresets, triageGuides, legalNotes } from './law-data.js';
import { initPickers } from './pickers.js';
import { renderPrintout, exportPrintoutPdf } from './printout.js';

const $ = (id) => document.getElementById(id);
const fmt = (n) => `NT$${Math.round(n).toLocaleString('zh-TW')}`;
const CASE_KEY = 'crashguard_case_v2';
const FIELD_IDS = ['date', 'time', 'other', 'reportNo', 'summary', 'faultPreset', 'fault', 'room', 'days', 'food', 'care', 'careDays', 'transport', 'aids', 'copay', 'kind', 'months', 'parts', 'labor', 'salary', 'leaveDays', 'moral'];

// Theme Switcher
function applyTheme(theme) {
  document.body.dataset.theme = theme;
  document.querySelectorAll('.theme-dot').forEach((d) => d.classList.toggle('active', d.dataset.setTheme === theme));
  localStorage.setItem('cg_theme', theme);
}
document.querySelectorAll('.theme-dot').forEach((d) => (d.onclick = () => applyTheme(d.dataset.setTheme)));
applyTheme(localStorage.getItem('cg_theme') || 'aurora');

// Tab navigation
function switchTab(tabId) {
  document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId));
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === tabId));
  if (tabId === 'tab-negotiate') calculate();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
document.querySelectorAll('.tab-btn').forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => switchTab(b.dataset.go)));

// Triage toggle (Modern 3-Step Glass Cards)
function renderTriage(mode) {
  const g = triageGuides[mode] || triageGuides.property;
  $('triageInjured').className = mode === 'injured' ? 'active-choice' : 'secondary';
  $('triageProperty').className = mode === 'property' ? 'active-choice' : 'secondary';
  $('triageBox').innerHTML = `
    <div style="font-weight:700;font-size:.9rem;color:var(--primary);margin-bottom:4px;">${g.title}</div>
    <div class="stepper-grid">
      ${g.steps.map((s) => `
        <div class="step-card">
          <div class="step-head"><span class="step-num">${s.code}</span><span class="step-tag">${s.tag}</span></div>
          <div class="step-title">${s.title}</div>
          <div class="step-desc">${s.desc}</div>
        </div>
      `).join('')}
    </div>`;
}
$('triageInjured').onclick = () => renderTriage('injured');
$('triageProperty').onclick = () => renderTriage('property');
renderTriage('property');

// 6-angle photos (compressed & linked to Tab 4 PDF printout + Case Save)
const angles = ['1. 道路全景與行向', '2. 兩車相對位置', '3. 車牌與車身外觀', '4. 碰撞點近照', '5. 路面痕跡／標線', '6. 對方證件與保單'];
function compressImage(file) {
  return new Promise((resolve) => {
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 900;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
}

function getPhotos() {
  return angles.map((label, i) => ({ label, data: localStorage.getItem('cg_photo_' + i) || '' }));
}
function updatePhotoCount() {
  const count = getPhotos().filter((p) => p.data).length;
  $('photoCount').textContent = `已完成 ${count} / 6`;
}
const cameraSvg = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
$('photos').innerHTML = angles
  .map((s, i) => `<label class="photo-card"><div class="photo-actions"><span class="photo-title">${s}</span><button type="button" class="photo-remove" data-rm="${i}" hidden>移除</button></div><div class="photo-dropzone">${cameraSvg}<span>點擊上傳或拍照</span></div><input type="file" accept="image/*" data-photo="${i}"><img alt="${s}"></label>`)
  .join('');

function refreshPhotoUI() {
  document.querySelectorAll('[data-photo]').forEach((input) => {
    const idx = input.dataset.photo;
    const saved = localStorage.getItem('cg_photo_' + idx);
    const card = input.closest('.photo-card');
    const img = input.nextElementSibling;
    const rm = card.querySelector('[data-rm]');
    if (saved) {
      img.src = saved;
      rm.hidden = false;
      card.classList.add('has-photo');
    } else {
      img.removeAttribute('src');
      rm.hidden = true;
      card.classList.remove('has-photo');
    }
  });
  updatePhotoCount();
}

document.querySelectorAll('[data-photo]').forEach((input) => {
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    const compressed = await compressImage(f);
    try {
      localStorage.setItem('cg_photo_' + input.dataset.photo, compressed);
    } catch {
      alert('裝置儲存空間不足，請先匯出案件存檔或減少照片數量。');
    }
    refreshPhotoUI();
    saveCase();
  };
});
document.querySelectorAll('[data-rm]').forEach((btn) => {
  btn.onclick = (e) => {
    e.preventDefault();
    localStorage.removeItem('cg_photo_' + btn.dataset.rm);
    refreshPhotoUI();
    saveCase();
  };
});
refreshPhotoUI();

// Case Auto-Save, Export (.json) & Import
function saveCase() {
  const fields = {};
  FIELD_IDS.forEach((id) => {
    if ($(id)) fields[id] = $(id).value;
  });
  const payload = {
    version: 2,
    savedAt: new Date().toISOString(),
    theme: document.body.dataset.theme,
    selectedInsurerId,
    fields,
    photos: getPhotos(),
  };
  try {
    localStorage.setItem(CASE_KEY, JSON.stringify(payload));
    $('saveStatus').textContent = `已自動存檔（${new Date().toLocaleTimeString('zh-TW')}）`;
  } catch {
    $('saveStatus').textContent = '本機空間已滿，建議立即「匯出案件存檔」';
  }
}

function loadCaseFromObject(obj) {
  if (!obj || !obj.fields) return;
  FIELD_IDS.forEach((id) => {
    if ($(id) && obj.fields[id] !== undefined) $(id).value = obj.fields[id];
  });
  if (obj.theme) applyTheme(obj.theme);
  if (obj.selectedInsurerId) {
    selectedInsurerId = obj.selectedInsurerId;
    renderInsurerChips($('insurerSearch').value);
    renderInsurerDetail();
  }
  if (Array.isArray(obj.photos)) {
    obj.photos.forEach((p, i) => {
      if (p?.data) localStorage.setItem('cg_photo_' + i, p.data);
      else localStorage.removeItem('cg_photo_' + i);
    });
    refreshPhotoUI();
  }
  updateDateReminders();
  if (typeof syncFaultSelect === 'function') syncFaultSelect();
  if (typeof syncKindSelect === 'function') syncKindSelect();
  calculate();
}

FIELD_IDS.forEach((id) => {
  if ($(id)) $(id).addEventListener('input', saveCase);
});

$('exportCase').onclick = () => {
  saveCase();
  const data = localStorage.getItem(CASE_KEY) || '{}';
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `crashguard-case-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
};

$('importCase').onchange = () => {
  const f = $('importCase').files?.[0];
  if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const obj = JSON.parse(rd.result);
      loadCaseFromObject(obj);
      saveCase();
      alert('已成功匯入案件存檔！');
    } catch {
      alert('存檔格式不正確，請選擇由本工具匯出的 .json 檔案。');
    }
  };
  rd.readAsText(f);
};

$('resetCase').onclick = () => {
  if (!confirm('確定要清除目前本機案件紀錄與照片嗎？（建議先匯出存檔）')) return;
  localStorage.removeItem(CASE_KEY);
  angles.forEach((_, i) => localStorage.removeItem('cg_photo_' + i));
  location.reload();
};

const { syncDateBtn, syncTimeBtn, initGlassSelect } = initPickers({
  $,
  onDateChange: () => updateDateReminders(),
  onSave: () => saveCase(),
});

// Accident dates & time reminder (Modern 3-Column Milestone Cards)
function updateDateReminders() {
  syncDateBtn();
  syncTimeBtn();
  const val = $('date').value;
  if (!val) {
    $('applyDates').hidden = true;
    return;
  }
  const timeVal = $('time').value || '12:00';
  const d = new Date(`${val}T${timeVal}:00`);
  if (isNaN(+d)) return;
  const d7 = new Date(d), d30 = new Date(d), m6 = new Date(d);
  d7.setDate(d7.getDate() + 7);
  d30.setDate(d30.getDate() + 30);
  m6.setMonth(m6.getMonth() + 6);
  const timeNote = $('time').value ? ` ${$('time').value}` : '';
  $('applyDates').hidden = false;
  $('applyDates').innerHTML = `
    <div class="milestone-grid">
      <div class="milestone-card">
        <span class="milestone-badge">滿 7 日起</span>
        <div class="milestone-date">${d7.toLocaleDateString('zh-TW')}${timeNote}</div>
        <div class="milestone-desc">可向處理警方申請道路交通事故現場圖與現場照片（亦提醒盡快備份周邊監視器）。</div>
      </div>
      <div class="milestone-card">
        <span class="milestone-badge">滿 30 日起</span>
        <div class="milestone-date">${d30.toLocaleDateString('zh-TW')}${timeNote}</div>
        <div class="milestone-desc">可線上或臨櫃申請《初步分析研判表》，作為保險理賠與調解參考。</div>
      </div>
      <div class="milestone-card">
        <span class="milestone-badge">6 個月內截止</span>
        <div class="milestone-date">${m6.toLocaleDateString('zh-TW')}${timeNote}</div>
        <div class="milestone-desc">若對初判表有異議或需提過失傷害告訴，須於法定 6 個月期限內辦理鑑定／提告。</div>
      </div>
    </div>`;
}
$('nowBtn').onclick = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  $('date').value = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  $('time').value = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  updateDateReminders();
  saveCase();
};

$('copy').onclick = () => {
  navigator.clipboard.writeText(`事故時間：${$('date').value || '未填'} ${$('time').value || ''}\n${$('summary').value}\n登記聯單：${$('reportNo').value}\n對方資訊：${$('other').value}\n（提醒：分享前請遮蔽個資）`);
  alert('已複製事故摘要！');
};

// Tab 2: 11 Taiwan Insurers & Coverage Checklists
let selectedInsurerId = insurers[0].id;
function renderInsurerChips(filter = '') {
  const q = filter.trim();
  const list = q ? insurers.filter((x) => x.name.includes(q)) : insurers;
  $('insurerChips').innerHTML = list
    .map((x) => `<button type="button" class="insurer-chip ${x.id === selectedInsurerId ? 'selected' : ''}" data-ins="${x.id}">${x.name}</button>`)
    .join('');
  document.querySelectorAll('[data-ins]').forEach((btn) => {
    btn.onclick = () => {
      selectedInsurerId = btn.dataset.ins;
      renderInsurerChips($('insurerSearch').value);
      renderInsurerDetail();
      saveCase();
    };
  });
}
function renderInsurerDetail() {
  const ins = insurers.find((x) => x.id === selectedInsurerId) || insurers[0];
  const telHref = ins.hotline.startsWith('0800') ? `<a class="btn" href="tel:${ins.hotline.replace(/-/g, '')}">撥打 ${ins.hotline}</a>` : '';
  const plansHtml = (ins.plans || []).map((p) => `
    <div class="insight-card" style="margin:0;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:4px;flex-wrap:wrap;">
        <strong style="margin:0;">${p.title}</strong>
        <span class="step-tag">${p.tag}</span>
      </div>
      <div class="step-desc">${p.desc}</div>
    </div>
  `).join('');
  $('insurerDetail').innerHTML = `
    <div class="insurer-modern">
      <div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <strong style="font-size:1.05rem;color:var(--primary);">${ins.name}</strong>
          <span class="pill">24H 理賠與報案</span>
        </div>
        <p style="margin:8px 0 4px;font-size:.88rem;"><strong>報案客服：</strong>${ins.hotline} ｜ <strong>道路救援：</strong>${ins.rescue}</p>
        <p style="margin:4px 0;font-size:.84rem;color:var(--muted);">${ins.windowNote}</p>
        <p style="margin:4px 0 10px;font-size:.84rem;color:var(--muted);">${ins.note}</p>
        <div class="btn-row" style="margin:0;">
          ${telHref}
          <a class="btn secondary" href="${ins.portal}" target="_blank" rel="noopener">前往官方理賠專區 ↗</a>
        </div>
      </div>
      <svg width="84" height="84" viewBox="0 0 100 100" aria-hidden="true" style="filter:drop-shadow(0 8px 14px rgba(15,23,42,.12));">
        <rect x="18" y="14" width="54" height="70" rx="10" fill="#fff" stroke="rgba(15,23,42,0.12)"/>
        <rect x="28" y="26" width="34" height="6" rx="3" fill="var(--primary)" opacity=".75"/>
        <rect x="28" y="38" width="26" height="5" rx="2.5" fill="#cbd5e1"/>
        <rect x="28" y="48" width="30" height="5" rx="2.5" fill="#cbd5e1"/>
        <circle cx="70" cy="68" r="18" fill="var(--primary)"/>
        <path d="M62 68l5 5 11-11" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </div>
    <h3 style="margin-top:16px;">${ins.name}｜現有主力車險專案與理賠重點（免跳轉直接看）</h3>
    <div class="insight-grid" style="margin-bottom:0;">${plansHtml}</div>
    <p class="legal" style="margin-top:8px;">理賠順序提醒：強制險（人傷 20 萬內）➔ 第三人責任險 ➔ 超額責任險（體傷／財損共用）。實際承保與額度以保單記載為準。</p>`;
}
$('insurerSearch').oninput = (e) => renderInsurerChips(e.target.value);
renderInsurerChips();
renderInsurerDetail();

function renderCoverageDocs(cov) {
  document.querySelectorAll('.cov-btn').forEach((b) => {
    b.className = `cov-btn ${b.dataset.cov === cov ? 'active-choice' : 'secondary'}`;
  });
  const group = docsByCoverage[cov];
  $('documents').innerHTML = group.items
    .map((item, idx) => `<label class="check-item"><input type="checkbox" class="doc-chk" data-doc="${cov}_${idx}"><span>${item}</span></label>`)
    .join('');
  document.querySelectorAll('.doc-chk').forEach((chk) => {
    chk.checked = localStorage.getItem('cg_doc_' + chk.dataset.doc) === '1';
    chk.onchange = () => {
      localStorage.setItem('cg_doc_' + chk.dataset.doc, chk.checked ? '1' : '0');
      updateDocProgress();
    };
  });
  updateDocProgress();
}
function updateDocProgress() {
  const all = [...document.querySelectorAll('.doc-chk')];
  const done = all.filter((c) => c.checked).length;
  $('docProgress').textContent = `${done} / ${all.length}`;
  $('docBar').style.width = all.length ? `${Math.round((done / all.length) * 100)}%` : '0%';
}
document.querySelectorAll('.cov-btn').forEach((b) => (b.onclick = () => renderCoverageDocs(b.dataset.cov)));
renderCoverageDocs('compulsory');

// Custom Liquid Glass Select Dropdowns (Fault Preset & Vehicle Kind)
const syncFaultSelect = initGlassSelect(
  'faultPreset',
  'faultPresetBtn',
  'faultPresetPop',
  faultPresets.map((p) => ({ value: p.id, label: p.label })),
  (val) => {
    const p = faultPresets.find((x) => x.id === val) || faultPresets[0];
    $('fault').value = p.fault;
    $('faultPresetDesc').textContent = p.desc;
    saveCase();
  }
);
$('faultPresetDesc').textContent = faultPresets[0].desc;

const syncKindSelect = initGlassSelect(
  'kind',
  'kindBtn',
  'kindPop',
  [
    { value: 'car', label: '自用小客車（5年／年率0.369）' },
    { value: 'bike', label: '機車（3年／年率0.536）' },
  ],
  () => saveCase()
);

function calculate() {
  const medical = compulsoryMedical({
    room: +$('room').value, food: +$('food').value, days: +$('days').value,
    care: +$('care').value, careDays: +$('careDays').value,
    transport: +$('transport').value, aids: +$('aids').value, copay: +$('copay').value,
  });
  const car = depreciation({
    kind: $('kind').value, months: +$('months').value, parts: +$('parts').value, labor: +$('labor').value,
  });
  const wage = workLoss({ monthlySalary: +$('salary').value, leaveDays: +$('leaveDays').value });
  const moralAmt = Math.max(0, +$('moral').value || 0);
  const civilGross = medical.overCap + car.amount + wage + moralAmt;
  const civil = claim({ amount: civilGross, opponentFault: +$('fault').value });
  const partsDep = car.partsOriginal - car.partsValue;
  const vehicleName = car.kind === 'bike' ? '機車' : '自用小客車';
  const ins = insurers.find((x) => x.id === selectedInsurerId) || insurers[0];

  $('result').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi">
        <span>強制險醫療給付概算（無肇責比例扣減）</span>
        <strong>${fmt(medical.total)}</strong>
        <small>總額上限 ${fmt(LIMITS.medicalMax)}｜超額轉民事：${fmt(medical.overCap)}</small>
      </div>
      <div class="kpi">
        <span>車損合理求償（未折前 ${fmt(car.partsOriginal + car.laborUndepreciated)}）</span>
        <strong>${fmt(car.amount)}</strong>
        <small>折舊後零件 ${fmt(car.partsValue)} ＋ 不折舊工資 ${fmt(car.laborUndepreciated)}</small>
      </div>
      <div class="kpi">
        <span>民事／第三人責任險估算區間（對方肇責 ${civil.faultPct}%）</span>
        <strong>${fmt(civil.rangeLow)} ～ ${fmt(civil.rangeHigh)}</strong>
        <small>含車損＋工作損失(${fmt(wage)})＋慰撫金(${fmt(moralAmt)})＋超額醫療，基準 ${fmt(civil.net)}</small>
      </div>
    </div>
    <table class="calc-table">
      <thead><tr><th>項目</th><th>認列／試算金額</th><th>法規與實務依據</th></tr></thead>
      <tbody>
        <tr><td>病房差額／膳食費</td><td>${fmt(medical.items.room)} / ${fmt(medical.items.food)}</td><td>《強制險給付標準》第2條：病房 $1,500/日、膳食 $180/日</td></tr>
        <tr><td>看護費</td><td>${fmt(medical.items.care)}</td><td>每日上限 $1,200、最多 30 日（居家須診斷書註明必要）</td></tr>
        <tr><td>接送交通／輔具／健保自付</td><td>${fmt(medical.items.transport)} / ${fmt(medical.items.aids)} / ${fmt(medical.items.copay)}</td><td>接送與必要輔具各上限 $20,000</td></tr>
        <tr><td>${vehicleName}零件折舊（${car.ageMonths} 個月）</td><td>${fmt(car.partsValue)}（折舊 ${fmt(partsDep)}）</td><td>耐用 ${car.maxYears} 年、年率 ${car.rate}、殘值最低 10%</td></tr>
        <tr><td>拆裝工資／烤漆／鈑金</td><td>${fmt(car.laborUndepreciated)}</td><td>《民法》第196條實務：勞務支出 100% 不折舊</td></tr>
        <tr><td>工作損失／精神慰撫金</td><td>${fmt(wage)} / ${fmt(moralAmt)}</td><td>薪資損失須附薪資證明及醫囑休養天數</td></tr>
      </tbody>
    </table>
    <p class="legal">${civil.note}</p>
  `;

  $('counterList').innerHTML = [
    partsDep > 0
      ? `<div class="insight-card"><strong>反駁整張修車單折舊（省下折舊爭議）</strong>工資與烤漆（${fmt(car.laborUndepreciated)}）依實務不折舊，僅零件（${fmt(car.partsOriginal)}）按年率 ${car.rate} 折舊至 ${fmt(car.partsValue)}。</div>`
      : '<div class="insight-card"><strong>估價單拆項提醒</strong>請修車廠將「零件」與「工資／烤漆」分列，避免整張估價單被要求折舊。</div>',
    medical.items.care > 0
      ? `<div class="insight-card"><strong>反駁拒賠居家看護（${fmt(medical.items.care)}）</strong>診斷書不可只寫「宜休養」，須請醫師加註「確有專人看護之必要及天數」。</div>`
      : '<div class="insight-card"><strong>看護與休養證明</strong>若請假休養求償工作損失，診斷書須明確記載建議休養天數。</div>',
    `<div class="insight-card"><strong>和解金切勿含強制險</strong>與對方保險公司談妥民事賠償（基準 ${fmt(civil.net)}）時，務必載明「不含強制汽車責任保險給付」，避免喪失另向強制險請領 ${fmt(medical.total)} 的權利。</div>`,
  ].join('');

  renderPrintout({
    $,
    fmt,
    ins,
    medical,
    car,
    vehicleName,
    wage,
    moralAmt,
    civil,
    uploadedPhotos: getPhotos().filter((p) => p.data),
    red,
    legalNotes,
  });
}

$('run').onclick = () => { calculate(); saveCase(); };
$('sample').onclick = () => {
  $('faultPreset').value = 'turnVsStraight';
  $('fault').value = 70;
  $('faultPresetDesc').textContent = faultPresets[2].desc;
  Object.entries({
    room: 4500, days: 3, food: 540, care: 6000, careDays: 5,
    transport: 1800, aids: 3500, copay: 8500,
    kind: 'car', months: 36, parts: 90000, labor: 28000,
    salary: 45000, leaveDays: 10, moral: 30000,
  }).forEach(([k, v]) => ($(k).value = v));
  syncFaultSelect();
  syncKindSelect();
  calculate();
  saveCase();
};

// Tab 4: Redlines & Paywall
const red = [
  '賠償項目與金額是否逐項寫明（含車損、醫療、工作損失）',
  '和解書是否明確註明「不含強制汽車責任保險給付」',
  '未確定傷勢或後續治療（如拔鋼釘）是否保留求償權',
  '是否拋棄刑事告訴權（過失傷害 6 個月告訴期）及其範圍',
  '付款日期、匯款帳號與收款人是否明確約定',
  '逾期未付款之違約責任或加速條款是否載明',
  '簽署人是否為車主／法定代理人並附上身分證件核對',
];
$('redlines').innerHTML = red.map((x) => `<label class="check-item"><input type="checkbox"><span>${x}</span></label>`).join('');
$('redlines').querySelectorAll('input').forEach((chk) => (chk.onchange = calculate));
$('disclaimer').textContent = legalNotes.disclaimer;

$('unlock').onclick = () => {
  $('toolkit').hidden = false;
  $('paywallBox').hidden = true;
  localStorage.setItem('cg_unlocked', '1');
  calculate();
};
$('print').onclick = () => window.print();
$('downloadPdf').onclick = () => exportPrintoutPdf({ $, calculate });
if (localStorage.getItem('cg_unlocked') === '1') {
  $('toolkit').hidden = false;
  $('paywallBox').hidden = true;
}

// Restore saved case on startup
try {
  const saved = localStorage.getItem(CASE_KEY);
  if (saved) loadCaseFromObject(JSON.parse(saved));
} catch {}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');