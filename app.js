import { LIMITS, compulsoryMedical, depreciation, workLoss, claim } from './calculator.js';
import { insurers, docsByCoverage, faultPresets, triageGuides, legalNotes } from './law-data.js';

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
const angles = ['1. é“è·¯å…¨æ™¯èˆ‡è¡Œå‘', '2. å…©è»Šç›¸å°ä½ç½®', '3. è»Šç‰Œèˆ‡è»Šèº«å¤–è§€', '4. ç¢°æ’é»è¿‘ç…§', '5. è·¯é¢ç—•è·¡ï¼æ¨™ç·š', '6. å°æ–¹è­‰ä»¶èˆ‡ä¿å–®'];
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
  $('photoCount').textContent = `å·²å®Œæˆ ${count} / 6`;
}
$('photos').innerHTML = angles
  .map((s, i) => `<label class="photo-card"><div class="photo-actions"><span>${s}</span><button type="button" class="photo-remove" data-rm="${i}" hidden>ç§»é™¤</button></div><input type="file" accept="image/*" data-photo="${i}"><img alt="${s}"></label>`)
  .join('');

function refreshPhotoUI() {
  document.querySelectorAll('[data-photo]').forEach((input) => {
    const idx = input.dataset.photo;
    const saved = localStorage.getItem('cg_photo_' + idx);
    const img = input.nextElementSibling;
    const rm = input.parentElement.querySelector('[data-rm]');
    if (saved) {
      img.src = saved;
      rm.hidden = false;
    } else {
      img.removeAttribute('src');
      rm.hidden = true;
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
      alert('è£ç½®å„²å­˜ç©ºé–“ä¸è¶³ï¼Œè«‹å…ˆåŒ¯å‡ºæ¡ˆä»¶å­˜æª”æˆ–æ¸›å°‘ç…§ç‰‡æ•¸é‡ã€‚');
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
    $('saveStatus').textContent = `å·²è‡ªå‹•å­˜æª”ï¼ˆ${new Date().toLocaleTimeString('zh-TW')}ï¼‰`;
  } catch {
    $('saveStatus').textContent = 'æœ¬æ©Ÿç©ºé–“å·²æ»¿ï¼Œå»ºè­°ç«‹å³ã€ŒåŒ¯å‡ºæ¡ˆä»¶å­˜æª”ã€';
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
      alert('å·²æˆåŠŸåŒ¯å…¥æ¡ˆä»¶å­˜æª”ï¼');
    } catch {
      alert('å­˜æª”æ ¼å¼ä¸æ­£ç¢ºï¼Œè«‹é¸æ“‡ç”±æœ¬å·¥å…·åŒ¯å‡ºçš„ .json æª”æ¡ˆã€‚');
    }
  };
  rd.readAsText(f);
};

$('resetCase').onclick = () => {
  if (!confirm('ç¢ºå®šè¦æ¸…é™¤ç›®å‰æœ¬æ©Ÿæ¡ˆä»¶ç´€éŒ„èˆ‡ç…§ç‰‡å—ï¼Ÿï¼ˆå»ºè­°å…ˆåŒ¯å‡ºå­˜æª”ï¼‰')) return;
  localStorage.removeItem(CASE_KEY);
  angles.forEach((_, i) => localStorage.removeItem('cg_photo_' + i));
  location.reload();
};

function closeAllPopovers(exceptId = '') {
  document.querySelectorAll('.glass-popover').forEach((p) => {
    if (p.id !== exceptId) p.hidden = true;
  });
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('.picker-wrap')) closeAllPopovers();
});

// Custom Liquid Glass Calendar Date Picker
let calYear = new Date().getFullYear();
let calMonth = new Date().getMonth();
function syncDateBtn() {
  $('dateBtn').textContent = $('date').value ? $('date').value.replace(/-/g, ' / ') : 'è«‹é¸æ“‡äº‹æ•…æ—¥æœŸ';
}
function renderCalendar() {
  const firstDay = new Date(calYear, calMonth, 1).getDay();
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const todayStr = new Date().toISOString().slice(0, 10);
  const pad = (n) => String(n).padStart(2, '0');
  let cells = '';
  for (let i = 0; i < firstDay; i++) cells += '<span></span>';
  for (let d = 1; d <= daysInMonth; d++) {
    const val = `${calYear}-${pad(calMonth + 1)}-${pad(d)}`;
    const cls = ['cal-day', val === todayStr ? 'today' : '', val === $('date').value ? 'selected' : ''].filter(Boolean).join(' ');
    cells += `<button type="button" class="${cls}" data-pick-date="${val}">${d}</button>`;
  }
  $('datePop').innerHTML = `
    <div class="cal-head">
      <button type="button" class="secondary cal-nav" id="calPrev">â€¹</button>
      <span>${calYear} å¹´ ${calMonth + 1} æœˆ</span>
      <button type="button" class="secondary cal-nav" id="calNext">â€º</button>
    </div>
    <div class="cal-weekdays"><span>æ—¥</span><span>ä¸€</span><span>äºŒ</span><span>ä¸‰</span><span>å››</span><span>äº”</span><span>å…­</span></div>
    <div class="cal-days">${cells}</div>
    <div style="display:flex;justify-content:flex-end;margin-top:8px;">
      <button type="button" class="secondary sm" id="calToday">ä»Šå¤©</button>
    </div>`;
  $('calPrev').onclick = (e) => { e.stopPropagation(); if (--calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); };
  $('calNext').onclick = (e) => { e.stopPropagation(); if (++calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); };
  $('calToday').onclick = () => {
    const n = new Date();
    $('date').value = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
    syncDateBtn(); $('datePop').hidden = true; updateDateReminders(); saveCase();
  };
  $('datePop').querySelectorAll('[data-pick-date]').forEach((b) => {
    b.onclick = () => {
      $('date').value = b.dataset.pickDate;
      syncDateBtn(); $('datePop').hidden = true; updateDateReminders(); saveCase();
    };
  });
}
$('dateBtn').onclick = (e) => {
  e.stopPropagation();
  const willOpen = $('datePop').hidden;
  closeAllPopovers('datePop');
  if (willOpen) { renderCalendar(); $('datePop').hidden = false; } else $('datePop').hidden = true;
};

// Custom Liquid Glass Time Picker
let selHour = '12', selMin = '00';
function syncTimeBtn() {
  $('timeBtn').textContent = $('time').value || 'è«‹é¸æ“‡äº‹æ•…æ™‚é–“';
}
function renderTimePicker() {
  if ($('time').value && $('time').value.includes(':')) [selHour, selMin] = $('time').value.split(':');
  const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  const mins = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
  $('timePop').innerHTML = `
    <div class="time-cols">
      <div><div class="time-col-title">æ™‚ (00-23)</div><div class="time-grid">${hours.map((h) => `<button type="button" class="time-pill ${h === selHour ? 'selected' : ''}" data-h="${h}">${h}</button>`).join('')}</div></div>
      <div><div class="time-col-title">åˆ† (æ¯5åˆ†)</div><div class="time-grid">${mins.map((m) => `<button type="button" class="time-pill ${m === selMin ? 'selected' : ''}" data-m="${m}">${m}</button>`).join('')}</div></div>
    </div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;">
      <button type="button" class="secondary sm" id="timeNow">ç¾åœ¨æ™‚é–“</button>
      <button type="button" class="sm" id="timeDone">ç¢ºå®š</button>
    </div>`;
  $('timePop').querySelectorAll('[data-h]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); selHour = b.dataset.h; $('time').value = `${selHour}:${selMin}`; syncTimeBtn(); renderTimePicker(); updateDateReminders(); saveCase(); };
  });
  $('timePop').querySelectorAll('[data-m]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); selMin = b.dataset.m; $('time').value = `${selHour}:${selMin}`; syncTimeBtn(); renderTimePicker(); updateDateReminders(); saveCase(); };
  });
  $('timeNow').onclick = () => {
    const n = new Date();
    selHour = String(n.getHours()).padStart(2, '0');
    selMin = String(n.getMinutes()).padStart(2, '0');
    $('time').value = `${selHour}:${selMin}`;
    syncTimeBtn(); $('timePop').hidden = true; updateDateReminders(); saveCase();
  };
  $('timeDone').onclick = () => {
    $('time').value = `${selHour}:${selMin}`;
    syncTimeBtn(); $('timePop').hidden = true; updateDateReminders(); saveCase();
  };
}
$('timeBtn').onclick = (e) => {
  e.stopPropagation();
  const willOpen = $('timePop').hidden;
  closeAllPopovers('timePop');
  if (willOpen) { renderTimePicker(); $('timePop').hidden = false; } else $('timePop').hidden = true;
};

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
        <span class="milestone-badge">æ»¿ 7 æ—¥èµ·</span>
        <div class="milestone-date">${d7.toLocaleDateString('zh-TW')}${timeNote}</div>
        <div class="milestone-desc">å¯å‘è™•ç†è­¦æ–¹ç”³è«‹é“è·¯äº¤é€šäº‹æ•…ç¾å ´åœ–èˆ‡ç¾å ´ç…§ç‰‡ï¼ˆäº¦æé†’ç›¡å¿«å‚™ä»½å‘¨é‚Šç›£è¦–å™¨ï¼‰ã€‚</div>
      </div>
      <div class="milestone-card">
        <span class="milestone-badge">æ»¿ 30 æ—¥èµ·</span>
        <div class="milestone-date">${d30.toLocaleDateString('zh-TW')}${timeNote}</div>
        <div class="milestone-desc">å¯ç·šä¸Šæˆ–è‡¨æ«ƒç”³è«‹ã€Šåˆæ­¥åˆ†æç ”åˆ¤è¡¨ã€‹ï¼Œä½œç‚ºä¿éšªç†è³ èˆ‡èª¿è§£åƒè€ƒã€‚</div>
      </div>
      <div class="milestone-card">
        <span class="milestone-badge">6 å€‹æœˆå…§æˆªæ­¢</span>
        <div class="milestone-date">${m6.toLocaleDateString('zh-TW')}${timeNote}</div>
        <div class="milestone-desc">è‹¥å°åˆåˆ¤è¡¨æœ‰ç•°è­°æˆ–éœ€æéå¤±å‚·å®³å‘Šè¨´ï¼Œé ˆæ–¼æ³•å®š 6 å€‹æœˆæœŸé™å…§è¾¦ç†é‘‘å®šï¼æå‘Šã€‚</div>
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
  navigator.clipboard.writeText(`äº‹æ•…æ™‚é–“ï¼š${$('date').value || 'æœªå¡«'} ${$('time').value || ''}\n${$('summary').value}\nç™»è¨˜è¯å–®ï¼š${$('reportNo').value}\nå°æ–¹è³‡è¨Šï¼š${$('other').value}\nï¼ˆæé†’ï¼šåˆ†äº«å‰è«‹é®è”½å€‹è³‡ï¼‰`);
  alert('å·²è¤‡è£½äº‹æ•…æ‘˜è¦ï¼');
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
  const telHref = ins.hotline.startsWith('0800') ? `<a class="btn" href="tel:${ins.hotline.replace(/-/g, '')}">æ’¥æ‰“ ${ins.hotline}</a>` : '';
  const plansHtml = (ins.plans || []).map((p) => `
    <div class="insight-card" style="margin:0;">
      <div style="display:flex;align-items:center;justify-conter:nev;space-between;gap:6px;margin-bottom:4px;flex-wrap:wrap;">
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
          <span class="pill">24H ç†è³ èˆ‡å ±æ¡ˆ</span>
        </div>
        <p style="margin:8px 0 4px;font-size:.88rem;"><strong>å ±æ¡ˆå®¢æœï¼š</strong>${ins.hotline} ï½œ <strong>é“è·¯æ•‘æ´ï¼š</strong>${ins.rescue}</p>
        <p style="margin:4px 0;font-size:.84rem;color:var(--muted);">${ins.windowNote}</p>
        <p style="margin:4px 0 10px;font-size:.84rem;color:var(--muted);">${ins.note}</p>
        <div class="btn-row" style="margin:0;">
          ${telHref}
          <a class="btn secondary" href="${ins.portal}" target="_blank" rel="noopener">å‰å¾€å®˜æ–¹ç†è³ å°ˆå€ â†—</a>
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
    <h3 style="margin-top:16px;">${ins.name}ï½œç¾æœ‰ä¸»åŠ›è»Šéšªå°ˆæ¡ˆèˆ‡ç†è³ é‡é»ï¼ˆå…è·³è½‰ç›´æ¥çœ‹ï¼‰</h3>
    <div class="insight-grid" style="margin-bottom:0;">${plansHtml}</div>
    <p class="legal" style="margin-top:8px;">ç†è³ é †åºæé†’ï¼šå¼·åˆ¶éšªï¼ˆäººå‚· 20 è¬å…§ï¼‰â” ç¬¬ä¸‰äººè²¬ä»»éšª â” è¶…é¡è²¬ä»»éšªï¼ˆé«”å‚·ï¼è²¡æå…±ç”¨ï¼‰ã€‚å¯¦éš›æ‰¿ä¿èˆ‡é¡åº¦ä»¥ä¿å–®è¨˜è¼‰ç‚ºæº–ã€‚</p>`;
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
function initGlassSelect(inputId, btnId, popId, options, onSelect) {
  function sync() {
    const cur = options.find((o) => o.value === $(inputId).value) || options[0];
    $(btnId).textContent = cur.label;
    $(popId).innerHTML = `<div class="glass-menu">${options.map((o) => `<button type="button" class="glass-option ${o.value === cur.value ? 'selected' : ''}" data-val="${o.value}"><span>${o.label}</span><span>${o.value === cur.value ? 'âœ“' : ''}</span></button>`).join('')}</div>`;
    $(popId).querySelectorAll('[data-val]').forEach((b) => {
      b.onclick = () => {
        $(inputId).value = b.dataset.val;
        $(popId).hidden = true;
        sync();
        if (onSelect) onSelect(b.dataset.val);
      };
    });
  }
  $(btnId).onclick = (e) => {
    e.stopPropagation();
    const willOpen = $(popId).hidden;
    closeAllPopovers(popId);
    if (willOpen) { sync(); $(popId).hidden = false; } else $(popId).hidden = true;
  };
  sync();
  return sync;
}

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
    { value: 'car', label: 'è‡ªç”¨å°å®¢è»Šï¼ˆ5å¹´ï¼å¹´ç‡0.369ï¼‰' },
    { value: 'bike', label: 'æ©Ÿè»Šï¼ˆ3å¹´ï¼å¹´ç‡0.536ï¼‰' },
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
  const vehicleName = car.kind === 'bike' ? 'æ©Ÿè»Š' : 'è‡ªç”¨å°å®¢è»Š';
  const ins = insurers.find((x) => x.id === selectedInsurerId) || insurers[0];

  $('result').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi">
        <span>å¼·åˆ¶éšªé†«ç™‚çµ¦ä»˜æ¦‚ç®—ï¼ˆç„¡è‚‡è²¬æ¯”ä¾‹æ‰£æ¸›ï¼‰</span>
        <strong>${fmt(medical.total)}</strong>
        <small>ç¸½é¡ä¸Šé™ ${fmt(LIMITS.medicalMax)}ï½œè¶…é¡è½‰æ°‘äº‹ï¼š${fmt(medical.overCap)}</small>
      </div>
      <div class="kpi">
        <span>è»Šæåˆç†æ±‚å„Ÿï¼ˆæœªæŠ˜å‰ ${fmt(car.partsOriginal + car.laborUndepreciated)}ï¼‰</span>
        <strong>${fmt(car.amount)}</strong>
        <small>æŠ˜èˆŠå¾Œé›¶ä»¶ ${fmt(car.partsValue)} ï¼‹ ä¸æŠ˜èˆŠå·¥è³‡ ${fmt(car.laborUndepreciated)}</small>
      </div>
      <div class="kpi">
        <span>æ°‘äº‹ï¼ç¬¬ä¸‰äººè²¬ä»»éšªä¼°ç®—å€é–“ï¼ˆå°æ–¹è‚‡è²¬ ${civil.faultPct}%ï¼‰</span>
        <strong>${fmt(civil.rangeLow)} ï½ ${fmt(civil.rangeHigh)}</strong>
        <small>å«è»Šæï¼‹å·¥ä½œæå¤±(${fmt(wage)})ï¼‹æ…°æ’«é‡‘(${fmt(moralAmt)})ï¼‹è¶…é¡é†«ç™‚ï¼ŒåŸºæº– ${fmt(civil.net)}</small>
      </div>
    </div>
    <table class="calc-table">
      <thead><tr><th>é …ç›®</th><th>èªåˆ—ï¼è©¦ç®—é‡‘é¡</th><th>æ³•è¦èˆ‡å¯¦å‹™ä¾æ“š</th></tr></thead>
      <tbody>
        <tr><td>ç—…æˆ¿å·®é¡ï¼è†³é£Ÿè²»</td><td>${fmt(medical.items.room)} / ${fmt(medical.items.food)}</td><td>ã€Šå¼·åˆ¶éšªçµ¦ä»˜æ¨™æº–ã€‹ç¬¬2æ¢ï¼šç—…æˆ¿ $1,500/æ—¥ã€è†³é£Ÿ $180/æ—¥</td></tr>
        <tr><td>çœ‹è­·è²»</td><td>${fmt(medical.items.care)}</td><td>æ¯æ—¥ä¸Šé™ $1,200ã€æœ€å¤š 30 æ—¥ï¼ˆå±…å®¶é ˆè¨ºæ–·æ›¸è¨»æ˜å¿…è¦ï¼‰</td></tr>
        <tr><td>æ¥é€äº¤é€šï¼è¼”å…·ï¼å¥ä¿è‡ªä»˜</td><td>${fmt(medical.items.transport)} / ${fmt(medical.items.aids)} / ${fmt(medical.items.copay)}</td><td>æ¥é€èˆ‡å¿…è¦è¼”å…·å„ä¸Šé™ $20,000</td></tr>
        <tr><td>${vehicleName}é›¶ä»¶æŠ˜èˆŠï¼ˆ${car.ageMonths} å€‹æœˆï¼‰</td><td>${fmt(car.partsValue)}ï¼ˆæŠ˜èˆŠ ${fmt(partsDep)}ï¼‰</td><td>è€ç”¨ ${car.maxYears} å¹´ã€å¹´ç‡ ${car.rate}ã€æ®˜å€¼æœ€ä½ 10%</td></tr>
        <tr><td>æ‹†è£å·¥è³‡ï¼çƒ¤æ¼†ï¼éˆ‘é‡‘</td><td>${fmt(car.laborUndepreciated)}</td><td>ã€Šæ°‘æ³•ã€‹ç¬¬196æ¢å¯¦å‹™ï¼šå‹å‹™æ”¯å‡º 100% ä¸æŠ˜èˆŠ</td></tr>
        <tr><td>å·¥ä½œæå¤±ï¼ç²¾ç¥æ…°æ’«é‡‘</td><td>${fmt(wage)} / ${fmt(moralAmt)}</td><td>è–ªè³‡æå¤±é ˆé™„è–ªè³‡è­‰æ˜åŠé†«å›‘ä¼‘é¤Šå¤©æ•¸</td></tr>
      </tbody>
    </table>
    <p class="legal">${civil.note}</p>
  `;

  $('counterList').innerHTML = [
    partsDep > 0
      ? `<div class="insight-card"><strong>åé§æ•´å¼µä¿®è»Šå–®æŠ˜èˆŠï¼ˆçœä¸‹æŠ˜èˆŠçˆ­è­°ï¼‰</strong>å·¥è³‡èˆ‡çƒ¤æ¼†ï¼ˆ${fmt(car.laborUndepreciated)}ï¼‰ä¾å¯¦å‹™ä¸æŠ˜èˆŠï¼Œåƒ…é›¶ä»¶ï¼ˆ${fmt(car.partsOriginal)}ï¼‰æŒ‰å¹´ç‡ ${car.rate} æŠ˜èˆŠè‡³ ${fmt(car.partsValue)}ã€‚</div>`
      : '<div class="insight-card"><strong>ä¼°åƒ¹å–®æ‹†é …æé†’</strong>è«‹ä¿®è»Šå» å°‡ã€Œé›¶ä»¶ã€èˆ‡ã€Œå·¥è³‡ï¼çƒ¤æ¼†ã€åˆ†åˆ—ï¼Œé¿å…æ•´å¼µä¼°åƒ¹å–®è¢«è¦æ±‚æŠ˜èˆŠã€‚</div>',
    medical.items.care > 0
      ? `<div class="insight-card"><strong>åé§æ‹’è³ å±…å®¶çœ‹è­·ï¼ˆ${fmt(medical.items.care)}ï¼‰</strong>è¨ºæ–·æ›¸ä¸å¯åªå¯«ã€Œå®œä¼‘é¤Šã€ï¼Œé ˆè«‹é†«å¸«åŠ è¨»ã€Œç¢ºæœ‰å°ˆäººçœ‹è­·ä¹‹å¿…è¦åŠå¤©æ•¸ã€ã€‚</div>`
      : '<div class="insight-card"><strong>çœ‹è­·èˆ‡ä¼‘é¤Šè­‰æ˜</strong>è‹¥è«‹å‡ä¼‘é¤Šæ±‚å„Ÿå·¥ä½œæå¤±ï¼Œè¨ºæ–·æ›¸é ˆæ˜ç¢ºè¨˜è¼‰å»ºè­°ä¼‘é¤Šå¤©æ•¸ã€‚</div>',
    `<div class="insight-card"><strong>å’Œè§£é‡‘åˆ‡å‹¿å«å¼·åˆ¶éšª</strong>èˆ‡å°æ–¹ä¿éšªå…¬å¸è«‡å¦¥æ°‘äº‹è³ å„Ÿï¼ˆåŸºæº– ${fmt(civil.net)}ï¼‰æ™‚ï¼Œå‹™å¿…è¼‰æ˜ã€Œä¸å«å¼·åˆ¶æ±½è»Šè²¬ä»»ä¿éšªçµ¦ä»˜ã€ï¼Œé¿å…å–ªå¤±å¦å‘å¼·åˆ¶éšªè«‹é ˜ ${fmt(medical.total)} çš„æ¬Šåˆ©ã€‚</div>`,
  ].join('');

  const uploadedPhotos = getPhotos().filter((p) => p.data);
  const photoAppendix = uploadedPhotos.length
    ? `<div class="form-sec-title">é™„éŒ„ï¼šç¾å ´è’è­‰ç…§ç‰‡ï¼ˆ${uploadedPhotos.length} å¼µï¼‰</div><div class="print-photos">${uploadedPhotos.map((p) => `<div class="print-photo-item"><img src="${p.data}" alt="${p.label}"><div>${p.label}</div></div>`).join('')}</div>`
    : `<div class="form-sec-title">é™„éŒ„ï¼šç¾å ´è’è­‰ç…§ç‰‡</div><div style="border:1px solid #94a3b8;padding:12px;color:#64748b;font-size:.8rem;">ï¼ˆå°šæœªæ–¼ã€Œ1. ç¾å ´æ€¥æ•‘ã€ä¸Šå‚³ç…§ç‰‡ï¼›ä¸Šå‚³å¾Œå°‡è‡ªå‹•é™„éŒ„æ–¼æ­¤æ¬„ä½ï¼‰</div>`;

  const blank = (v, placeholder = 'ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿') => (v && String(v).trim() ? String(v).trim() : `<span class="blank-line">${placeholder}</span>`);
  const hasCalc = medical.raw > 0 || car.partsOriginal > 0 || car.laborUndepreciated > 0 || wage > 0 || moralAmt > 0;
  const valOrBlank = (n) => (hasCalc || n > 0 ? fmt(n) : '<span class="blank-line">NT$ ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿</span>');
  const redChecks = [...document.querySelectorAll('#redlines input[type="checkbox"]')];
  const redHtml = red.map((txt, idx) => `${redChecks[idx]?.checked ? 'â˜‘' : 'â˜'} ${txt}`).join('<br>');

  $('printout').innerHTML = `
    <div class="form-sheet">
      <div class="pdf-header" style="border-bottom:2px solid #0f4c5c;padding-bottom:10px;margin-bottom:10px;">
        <div class="pdf-header-left">
          <svg viewBox="0 0 64 64" width="34" height="34"><rect width="64" height="64" rx="16" fill="#0f4c5c"/><path d="M32 12L16 19v13c0 10.5 6.8 19.8 16 22.5 9.2-2.7 16-12 16-22.5V19L32 12z" fill="none" stroke="#fff" stroke-width="3.2" stroke-linejoin="round"/><path d="M24.5 32.5l5 5 10-10.5" fill="none" stroke="#fbbf24" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <div>
            <div class="pdf-title" style="color:#0f4c5c;">äº‹æ•…æœ‰æ“š CrashGuard TWï½œäº¤é€šäº‹æ•…ç†è³ å”å•†æ˜ç´°è¡¨</div>
            <div class="pdf-sub">é¡å ±æ¡ˆä¸‰è¯å–®æ ¼å¼ï¼ˆæœ‰å¡«å¯«è‡ªå‹•å¸¶å…¥ï¼Œæœªå¡«å¯«ä¿ç•™ç©ºç™½æ‰‹å¯«ï¼è£œç™»ï¼‰</div>
          </div>
        </div>
        <div class="pdf-sub">è£½è¡¨æ—¥æœŸï¼š${new Date().toLocaleDateString('zh-TW')}</div>
      </div>

      <div class="form-sec-title">ç¬¬ä¸€è¯ï¼šäº‹æ•…åŸºæœ¬è³‡æ–™èˆ‡è­¦æ–¹ï¼ç”¢éšªå‚™æ¡ˆç´€éŒ„</div>
      <table class="form-grid-table">
        <tr><th>äº‹æ•…æ—¥æœŸ</th><td>${blank($('date').value)}</td><th>äº‹æ•…æ™‚é–“</th><td>${blank($('time').value)}</td></tr>
        <tr><th>ç™»è¨˜è¯å–®ç·¨è™Ÿ</th><td>${blank($('reportNo').value)}</td><th>ç”¢éšªå…¬å¸ï¼å°ˆç·š</th><td>${ins.name}ï¼ˆ${ins.hotline}ï¼‰</td></tr>
        <tr><th>å°æ–¹ç•¶äº‹äººï¼è»Šè™Ÿ</th><td colspan="3">${blank($('other').value, 'å§“åï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ã€€é›»è©±ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ã€€è»Šè™Ÿï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿')}</td></tr>
        <tr><th>ç¾å ´ç¶“éæ‘˜è¦</th><td colspan="3" style="min-height:42px;">${blank($('summary').value, 'äº‹æ•…åœ°é»ã€è¡Œå‘ã€ç¢°æ’é»ã€ç›®æ“Šè€…åŠè­¦æ–¹è™•ç†æƒ…å½¢ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿ï¼¿')}</td></tr>
      </table>

      <div class="form-sec-title">ç¬¬äºŒè¯ï¼šè‚‡è²¬å‡è¨­èˆ‡ç†è³ é …ç›®æ˜ç´°ï¼ˆå¼·åˆ¶éšª vs ç¬¬ä¸‰äººï¼æ°‘äº‹ï¼‰</div>
      <table class="form-grid-table">
        <tr><th>å°æ–¹è‚‡è²¬å‡è¨­</th><td>${$('fault').value ? `${$('fault').value}%ï¼ˆè‡ªè¡Œè¼¸å…¥åƒè€ƒï¼‰` : '<span class="blank-line">ï¼¿ï¼¿ï¼¿%</span>'}</td><th>è»Šç¨®ï¼è»Šé½¡</th><td>${vehicleName} ï¼ ${$('months').value > 0 ? `${$('months').value} å€‹æœˆ` : '<span class="blank-line">ï¼¿ï¼¿ å€‹æœˆ</span>'}</td></tr>
        <tr><th>å¼·åˆ¶éšªé†«ç™‚æ˜ç´°</th><td colspan="3">ç—…æˆ¿å·®é¡ ${valOrBlank(medical.items.room)} ï½œ è†³é£Ÿ ${valOrBlank(medical.items.food)} ï½œ çœ‹è­· ${valOrBlank(medical.items.care)} ï½œ äº¤é€š ${valOrBlank(medical.items.transport)} ï½œ è¼”å…· ${valOrBlank(medical.items.aids)} ï½œ å¥ä¿è‡ªä»˜ ${valOrBlank(medical.items.copay)}<br><strong>å¼·åˆ¶éšªå¯ç”³è«‹åˆè¨ˆï¼š${valOrBlank(medical.total)}</strong>ï¼ˆé†«ç™‚ä¸Šé™ NT$200,000ï¼›è¶…é¡è½‰æ°‘äº‹ï¼š${valOrBlank(medical.overCap)}ï¼‰</td></tr>
        <tr><th>è»Šæä¿®å¾©æ˜ç´°</th><td colspan="3">é›¶ä»¶åŸåƒ¹ ${valOrBlank(car.partsOriginal)} â” æŠ˜èˆŠå¾Œç¾å€¼ ${valOrBlank(car.partsValue)} ï¼‹ ä¸æŠ˜èˆŠå·¥è³‡ï¼çƒ¤æ¼† ${valOrBlank(car.laborUndepreciated)} ï¼ <strong>è»Šæå°è¨ˆ ${valOrBlank(car.amount)}</strong></td></tr>
        <tr><th>å·¥ä½œèˆ‡æ…°æ’«é‡‘</th><td colspan="3">å·¥ä½œæå¤± ${valOrBlank(wage)}ï¼ˆæœˆè–ª ${blank($('salary').value)} Ã— è«‹å‡ ${blank($('leaveDays').value, 'ï¼¿')} å¤©ï¼‰ ï¼‹ ç²¾ç¥æ…°æ’«é‡‘ ${valOrBlank,¡µ½É…±µĞ¥ôğ½Ñøğ½ÑÈø(€€€€€€€€ñÑÈøñÑ ûšÂG’ê/¦;–’Çnãš*×–B#¢¢ ğ½Ñ øñÑ½±ÍÁ…¸ôˆÌˆøñÍÑÉ½¹œû–~ëšê[’òÃº_¾òh‘íÙ…±=É	±…¹¬¡¥Ù¥°¹¹•Ğ¥ôğ½ÍÑÉ½¹œû¾ò#¢®–"“–>¢–6¦ZO¾òh‘í¡…Í…±Œ€ü€‘í™µĞ¡¥Ù¥°¹É…¹•1½Ü¥ôƒ¾öx€‘í™µĞ¡¥Ù¥°¹É…¹•!¥ ¥õ€€è€œñÍÁ…¸±…ÍÌô‰‰±…¹¬µ±¥¹”ˆù9Pƒ¾òÿ¾òÿ¾òÿ¾òüƒ¾öx9Pƒ¾òÿ¾òÿ¾òÿ¾òüğ½ÍÁ…¸ø÷¾òo’â7–B¯–òß–"Û¦j«Ö›’îc¾ò$ğ½Ñøğ½ÑÈø(€€€€€€ğ½Ñ…‰±”ø((€€€€€€ñ‘¥Ø±…ÍÌô‰™½É´µÍ•ŒµÑ¥Ñ±”ˆû²³’â'¢¿¾òk–J3¢ÒŞkšª‹š‚ã¢"¦ngšZçŠë¢ª7š²ğ½‘¥Øø(€€€€€€ñÑ…‰±”±…ÍÌô‰™½É´µÉ¥µÑ…‰±”ˆø(€€€€€€€€ñÑÈøñÑ û–J3¢–&7–şš~”ğ½Ñ øñÑ½±ÍÁ…¸ôˆÌˆÍÑå±”ô‰™½¹ĞµÍ¥é”è¸ÜáÉ•´í±¥¹”µ¡•¥¡ĞèÄ¸ÔÔìˆø‘íÉ•‘!Ñµ±ôğ½Ñøğ½ÑÈø(€€€€€€ğ½Ñ…‰±”ø(€€€€€€ñ‘¥Ø±…ÍÌô‰Í¥¸µ‰½àˆø(€€€€€€€€ñ‘¥Ø±…ÍÌô‰Í¥¸µ•±°ˆøñÍÑÉ½¹œûš"GšZçVÛ’ê/’êëŠë¢ª7Â÷®ƒ¾òhğ½ÍÑÉ½¹œøñ‰Èøñ‰ÈøñÍÁ…¸±…ÍÌô‰‰±…¹¬µ±¥¹”ˆûš^—šr¾òk–æÓšr#š^”ğ½ÍÁ…¸øğ½‘¥Øø(€€€€€€€€ñ‘¥Ø±…ÍÌô‰Í¥¸µ•±°ˆøñÍÑÉ½¹œû–Â7šZç¾ò?’şw¦j«B¢Îƒª_–>Šë¢ª7¾òhğ½ÍÑÉ½¹œøñ‰Èøñ‰ÈøñÍÁ…¸±…ÍÌô‰‰±…¹¬µ±¥¹”ˆûš^—šr¾òk–æÓšr#š^”ğ½ÍÁ…¸øğ½‘¥Øø(€€€€€€ğ½‘¥Øø((€€€€€€‘íÁ¡½Ñ½ÁÁ•¹‘¥áô(€€€€€€ñÀ±…ÍÌô‰±•…°ˆÍÑå±”ô‰µ…É¥¸µÑ½ÀèÄÁÁàí™½¹ĞµÍ¥é”è¸ÜÉÉ•´ìˆø‘í±•…±9½Ñ•Ì¹ÍÑ…ÑÕÑ•ôñ‰Èø‘í±•…±9½Ñ•Ì¹‘¥Í±…¥µ•Éôğ½Àø(€€€€ğ½‘¥Øø(€€ì)ô(( ÉÕ¸œ¤¹½¹±¥¬€ô€ ¤€ôøì…±Õ±…Ñ” ¤ìÍ…Ù•…Í” ¤ìôì( Í…µÁ±”œ¤¹½¹±¥¬€ô€ ¤€ôøì(€€ ™…Õ±ÑAÉ•Í•Ğœ¤¹Ù…±Õ”€ô€ÑÕÉ¹YÍMÑÉ…¥¡Ğœì(€€ ™…Õ±Ğœ¤¹Ù…±Õ”€ô€ÜÀì(€€ ™…Õ±ÑAÉ•Í•Ñ•ÍŒœ¤¹Ñ•áÑ½¹Ñ•¹Ğ€ô™…Õ±ÑAÉ•Í•ÑÍlÉt¹‘•ÍŒì(€=‰©•Ğ¹•¹ÑÉ¥•Ì¡ì(€€€É½½´è€ĞÔÀÀ°‘…åÌè€Ì°™½½è€ÔĞÀ°…É”è€ØÀÀÀ°…É•…åÌè€Ô°(€€€ÑÉ…¹ÍÁ½ÉĞè€ÄàÀÀ°…¥‘Ìè€ÌÔÀÀ°½Á…äè€àÔÀÀ°(€€€­¥¹è€…Èœ°µ½¹Ñ¡Ìè€ÌØ°Á…ÉÑÌè€äÀÀÀÀ°±…‰½Èè€ÈàÀÀÀ°(€€€Í…±…Éäè€ĞÔÀÀÀ°±•…Ù•…åÌè€ÄÀ°µ½É…°è€ÌÀÀÀÀ°(€ô¤¹™½É…  ¡m¬°Ùt¤€ôø€ ¡¬¤¹Ù…±Õ”€ôØ¤¤ì(€Íå¹…Õ±ÑM•±•Ğ ¤ì(€Íå¹-¥¹‘M•±•Ğ ¤ì(€…±Õ±…Ñ” ¤ì(€Í…Ù•…Í” ¤ì)ôì((¼¼Q…ˆ€ĞèI•‘±¥¹•Ì€˜A…åİ…±°)½¹ÍĞÉ•€ôl(€€Ÿ¢Îƒ–¦‚n»¢"¦G¦†7šb¿–B›¦C¦‚–¾¯šb;¾ò#–B¯¢î+šB7¦¯f–Ş—’ösšB7–’Ç¾ò$œ°(€€Ÿ–J3¢šnãšb¿–B›šb;Šë¢¢ïšb;3’â7–B¯–òß–"ÛšÆ÷¢î+¢Ê³’îï’şw¦j«Ö›’îc4œ°(€€Ÿšr«Šë–ºk–
ß–.‹š"[–ú3ê3šÊïf¾ò#–šš.S¦.ó¦c¾ò'šb¿–B›’şwVgšÆ–š²(œ°(€€Ÿšb¿–B›š./š–"G’ê/–F+¢¢Óš²+¾ò#¦;–’Ç–
ß–ºÌ€Øƒ–/šr#–F+¢¢Óšr¾ò'–>+–Û¾–r4œ°(€€Ÿ’îcš²ûš^—šr–2¿š²û–âÏ¢f¢"šRÛš²û’êëšb¿–B›šb;ŠëÒ–ºhœ°(€€Ÿ¦ûšršr«’îcš²û’æ/¦WÒ¢Ê³’îïš"[–*ƒ¦šŠwš²ûšb¿–B›¢ò'šb8œ°(€€ŸÂ÷öË’êëšb¿–B›
ë¢î+’âï¾ò?šÎW–ºk’îB’êë’â›¦f’â+¢ê¯–"¢¶'’îÛš‚ã–Â4œ°)tì( É•‘±¥¹•Ìœ¤¹¥¹¹•É!Q50€ôÉ•¹µ…À ¡à¤€ôø€ñ±…‰•°±…ÍÌô‰¡•¬µ¥Ñ•´ˆøñ¥¹ÁÕĞÑåÁ”ô‰¡•­‰½àˆøñÍÁ…¸ø‘íáôğ½ÍÁ…¸øğ½±…‰•°ù€¤¹©½¥¸ œœ¤ì( É•‘±¥¹•Ìœ¤¹ÅÕ•ÉåM•±•Ñ½É±° ¥¹ÁÕĞœ¤¹™½É…  ¡¡¬¤€ôø€¡¡¬¹½¹¡…¹”€ô…±Õ±…Ñ”¤¤ì( ‘¥Í±…¥µ•Èœ¤¹Ñ•áÑ½¹Ñ•¹Ğ€ô±•…±9½Ñ•Ì¹‘¥Í±…¥µ•Èì(( Õ¹±½¬œ¤¹½¹±¥¬€ô€ ¤€ôøì(€€ Ñ½½±­¥Ğœ¤¹¡¥‘‘•¸€ô™…±Í”ì(€€ Á…åİ…±±	½àœ¤¹¡¥‘‘•¸€ôÑÉÕ”ì(€±½…±MÑ½É…”¹Í•Ñ%Ñ•´ }Õ¹±½­•œ°€œÄœ¤ì(€…±Õ±…Ñ” ¤ì)ôì( ÁÉ¥¹Ğœ¤¹½¹±¥¬€ô€ ¤€ôøİ¥¹‘½Ü¹ÁÉ¥¹Ğ ¤ì( ‘½İ¹±½…‘A‘˜œ¤¹½¹±¥¬€ô…Íå¹Œ€ ¤€ôøì(€…±Õ±…Ñ” ¤ì(€½¹ÍĞÍÉŒ€ô€ ÁÉ¥¹Ñ½ÕĞœ¤ì(€½¹ÍĞ‰Ñ¸€ô€ ‘½İ¹±½…‘A‘˜œ¤ì(€¥˜€¡ÑåÁ•½˜İ¥¹‘½Ü¹¡Ñµ°ÉÁ‘˜€„ôô€™Õ¹Ñ¥½¸œ¤ì(€€€İ¥¹‘½Ü¹ÁÉ¥¹Ğ ¤ì(€€€É•ÑÕÉ¸ì(€ô(€½¹ÍĞ½É¥œ€ô‰Ñ¸¹Ñ•áÑ½¹Ñ•¹Ğì(€‰Ñ¸¹Ñ•áÑ½¹Ñ•¹Ğ€ô€Ÿš¶–r£Rš"@ĞAƒšªSš† ¸¸¸œì(€‰Ñ¸¹‘¥Í…‰±•€ôÑÉÕ”ì(€½¹ÍĞ½Ù•É±…ä€ô‘½Õµ•¹Ğ¹É•…Ñ•±•µ•¹Ğ ‘¥Øœ¤ì(€½Ù•É±…ä¹ÍÑå±”¹ÍÍQ•áĞ€ô€Á½Í¥Ñ¥½¸é™¥á•í¥¹Í•ĞèÀí‰…­É½Õ¹éÉ‰„ ÈÔÔ°ÈÔÔ°ÈÔÔ°À¸äØ¤íèµ¥¹‘•àèäääääí½Ù•É™±½Üé…ÕÑ¼í‘¥ÍÁ±…äé™±•àí©ÕÍÑ¥™äµ½¹Ñ•¹Ğé•¹Ñ•ÈíÁ…‘‘¥¹œèÄÙÁàìœì(€½¹ÍĞ¡½ÍĞ€ô‘½Õµ•¹Ğ¹É•…Ñ•±•µ•¹Ğ ‘¥Øœ¤ì(€¡½ÍĞ¹ÍÑå±”¹ÍÍQ•áĞ€ô€İ¥‘Ñ èÜĞÁÁàí‰…­É½Õ¹è™™™™™˜íÁ…‘‘¥¹œèÄáÁàí½±½ÈèŒÄÄÄàÈÜìœì(€¡½ÍĞ¹¥¹¹•É!Q50€ôÍÉŒ¹¥¹¹•É!Q50ì(€½Ù•É±…ä¹…ÁÁ•¹‘¡¥±¡¡½ÍĞ¤ì(€‘½Õµ•¹Ğ¹‰½‘ä¹…ÁÁ•¹‘¡¥±¡½Ù•É±…ä¤ì(€ÑÉäì(€€€…İ…¥Ğ¹•ÜAÉ½µ¥Í” ¡È¤€ôøÍ•ÑQ¥µ•½ÕĞ¡È°€ÄÔÀ¤¤ì(€€€½¹ÍĞ™¥±•¹…µ”€ôƒ’ê/šVšr'šNiB¢Îƒ–6S–Všb;ÒÁ|‘ì ‘…Ñ”œ¤¹Ù…±Õ”ñğ¹•Ü…Ñ” ¤¹Ñ½%M=MÑÉ¥¹œ ¤¹Í±¥” À°€ÄÀ¥ô¹Á‘™€ì(€€€…İ…¥Ğİ¥¹‘½Ü¹¡Ñµ°ÉÁ‘˜ ¤(€€€€€€¹Í•Ğ¡ì(€€€€€€€µ…É¥¸èlà°€à°€à°€át°(€€€€€€€™¥±•¹…µ”°(€€€€€€€¥µ…”èìÑåÁ”è€©Á•œœ°ÅÕ…±¥Ñäè€À¸äĞô°(€€€€€€€¡Ñµ°É…¹Ù…ÌèìÍ…±”è€È°ÕÍ•=ILèÑÉÕ”°‰…­É½Õ¹‘½±½Èè€œ™™™™™˜œ°ÍÉ½±±`è€À°ÍÉ½±±dè€Àô°(€€€€€€€©ÍAèìÕ¹¥Ğè€µ´œ°™½Éµ…Ğè€„Ğœ°½É¥•¹Ñ…Ñ¥½¸è€Á½ÉÑÉ…¥Ğœô°(€€€€€ô¤(€€€€€€¹™É½´¡¡½ÍĞ¤(€€€€€€¹Í…Ù” ¤ì(€ô…Ñ ì(€€€…±•ÉĞ AƒnÓš:—Rš"C–’ÇšV_¾ò3šRç
ë¦Z/–VÎïÖÇ–"_–6Ã¾ò#–>¿–>›–¶`A¾ò'œ¤ì(€€€İ¥¹‘½Ü¹ÁÉ¥¹Ğ ¤ì(€ô™¥¹…±±äì(€€€½Ù•É±…ä¹É•µ½Ù” ¤ì(€€€‰Ñ¸¹Ñ•áÑ½¹Ñ•¹Ğ€ô½É¥œì(€€€‰Ñ¸¹‘¥Í…‰±•€ô™…±Í”ì(€ô)ôì)¥˜€¡±½…±MÑ½É…”¹•Ñ%Ñ•´ }Õ¹±½­•œ¤€ôôô€œÄœ¤ì(€€ Ñ½½±­¥Ğœ¤¹¡¥‘‘•¸€ô™…±Í”ì(€€ Á…åİ…±±	½àœ¤¹¡¥‘‘•¸€ôÑÉÕ”ì)ô((¼¼I•ÍÑ½É”Í…Ù•…Í”½¸ÍÑ…ÉÑÕÀ)ÑÉäì(€½¹ÍĞÍ…Ù•€ô±½…±MÑ½É…”¹•Ñ%Ñ•´¡M}-d¤ì(€¥˜€¡Í…Ù•¤±½…‘…Í•É½µ=‰©•Ğ¡)M=8¹Á…ÉÍ”¡Í…Ù•¤¤ì)ô…Ñ íô()¥˜€ Í•ÉÙ¥•]½É­•Èœ¥¸¹…Ù¥…Ñ½È¤¹…Ù¥…Ñ½È¹Í•ÉÙ¥•]½É­•È¹É•¥ÍÑ•È œ¸½ÍÜ¹©Ìœ¤ì(