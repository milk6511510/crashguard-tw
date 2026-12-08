export function initPickers({ $, onDateChange, onSave }) {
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
    $('dateBtn').textContent = $('date').value ? $('date').value.replace(/-/g, ' / ') : '請選擇事故日期';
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
        <button type="button" class="secondary cal-nav" id="calPrev">‹</button>
        <span>${calYear} 年 ${calMonth + 1} 月</span>
        <button type="button" class="secondary cal-nav" id="calNext">›</button>
      </div>
      <div class="cal-weekdays"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
      <div class="cal-days">${cells}</div>
      <div style="display:flex;justify-content:flex-end;margin-top:8px;">
        <button type="button" class="secondary sm" id="calToday">今天</button>
      </div>`;
    $('calPrev').onclick = (e) => { e.stopPropagation(); if (--calMonth < 0) { calMonth = 11; calYear--; } renderCalendar(); };
    $('calNext').onclick = (e) => { e.stopPropagation(); if (++calMonth > 11) { calMonth = 0; calYear++; } renderCalendar(); };
    $('calToday').onclick = () => {
      const n = new Date();
      $('date').value = `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
      syncDateBtn(); $('datePop').hidden = true; onDateChange(); onSave();
    };
    $('datePop').querySelectorAll('[data-pick-date]').forEach((b) => {
      b.onclick = () => {
        $('date').value = b.dataset.pickDate;
        syncDateBtn(); $('datePop').hidden = true; onDateChange(); onSave();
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
    $('timeBtn').textContent = $('time').value || '請選擇事故時間';
  }
  function renderTimePicker() {
    if ($('time').value && $('time').value.includes(':')) [selHour, selMin] = $('time').value.split(':');
    const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
    const mins = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, '0'));
    $('timePop').innerHTML = `
      <div class="time-cols">
        <div><div class="time-col-title">時 (00-23)</div><div class="time-grid">${hours.map((h) => `<button type="button" class="time-pill ${h === selHour ? 'selected' : ''}" data-h="${h}">${h}</button>`).join('')}</div></div>
        <div><div class="time-col-title">分 (每5分)</div><div class="time-grid">${mins.map((m) => `<button type="button" class="time-pill ${m === selMin ? 'selected' : ''}" data-m="${m}">${m}</button>`).join('')}</div></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:8px;">
        <button type="button" class="secondary sm" id="timeNow">現在時間</button>
        <button type="button" class="sm" id="timeDone">確定</button>
      </div>`;
    $('timePop').querySelectorAll('[data-h]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); selHour = b.dataset.h; $('time').value = `${selHour}:${selMin}`; syncTimeBtn(); renderTimePicker(); onDateChange(); onSave(); };
    });
    $('timePop').querySelectorAll('[data-m]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); selMin = b.dataset.m; $('time').value = `${selHour}:${selMin}`; syncTimeBtn(); renderTimePicker(); onDateChange(); onSave(); };
    });
    $('timeNow').onclick = () => {
      const n = new Date();
      selHour = String(n.getHours()).padStart(2, '0');
      selMin = String(n.getMinutes()).padStart(2, '0');
      $('time').value = `${selHour}:${selMin}`;
      syncTimeBtn(); $('timePop').hidden = true; onDateChange(); onSave();
    };
    $('timeDone').onclick = () => {
      $('time').value = `${selHour}:${selMin}`;
      syncTimeBtn(); $('timePop').hidden = true; onDateChange(); onSave();
    };
  }
  $('timeBtn').onclick = (e) => {
    e.stopPropagation();
    const willOpen = $('timePop').hidden;
    closeAllPopovers('timePop');
    if (willOpen) { renderTimePicker(); $('timePop').hidden = false; } else $('timePop').hidden = true;
  };

  // Custom Liquid Glass Select Dropdowns
  function initGlassSelect(inputId, btnId, popId, options, onSelect) {
    function sync() {
      const cur = options.find((o) => o.value === $(inputId).value) || options[0];
      $(btnId).textContent = cur.label;
      $(popId).innerHTML = `<div class="glass-menu">${options.map((o) => `<button type="button" class="glass-option ${o.value === cur.value ? 'selected' : ''}" data-val="${o.value}"><span>${o.label}</span><span>${o.value === cur.value ? '✓' : ''}</span></button>`).join('')}</div>`;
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

  return { syncDateBtn, syncTimeBtn, initGlassSelect };
}
