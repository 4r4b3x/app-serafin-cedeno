/* Componentes compartidos de interfaz. */
const UI = (function () {
  'use strict';

  const PATHS = {
    home: '<path d="m3 10 9-7 9 7"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    check: '<path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15v3"/><path d="M12 9v9"/><path d="M17 5v13"/>',
    settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1 14h6M9 8h6M17 16h6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M17 8l-5-5-5 5"/><path d="M12 3v12"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    school: '<path d="m4 6 8-4 8 4"/><path d="M4 6v14h16V6"/><path d="M9 20v-6h6v6"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
    database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.7-4 3-9 3s-9-1.3-9-3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
    clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>'
  };

  function icon(name, cls) {
    const path = PATHS[name] || PATHS.info;
    return '<svg class="' + (cls || 'icon') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + path + '</svg>';
  }

  function esc(value) { return Core.esc(value); }

  function kpi(opts) {
    return '<div class="kpi">' +
      '<div class="kpi-icon ' + (opts.tone || 'tone-teal') + '">' + icon(opts.icon || 'chart') + '</div>' +
      '<div>' +
      '<div class="kpi-label">' + esc(opts.label) + '</div>' +
      '<div class="kpi-value">' + (opts.value === undefined ? '' : opts.value) + '</div>' +
      (opts.hint ? '<div class="kpi-hint">' + esc(opts.hint) + '</div>' : '') +
      '</div></div>';
  }

  function avatar(name) {
    return '<span class="avatar ' + Core.avatarClass(name) + '">' + esc(Core.initials(name)) + '</span>';
  }

  function statusBadge(status) {
    const map = {
      presente: ['green', 'Presente'], tarde: ['amber', 'Tarde'],
      ausente: ['red', 'Ausente'], justificado: ['blue', 'Justificado']
    };
    const item = map[status] || ['gray', status || '—'];
    return '<span class="badge ' + item[0] + '"><span class="dot"></span>' + esc(item[1]) + '</span>';
  }

  function severityBadge(severity) {
    const map = { Alta: 'red', Media: 'amber', Baja: 'green' };
    return '<span class="badge ' + (map[severity] || 'gray') + '">' + esc(severity || '—') + '</span>';
  }

  function empty(opts) {
    return '<div class="card"><div class="empty">' +
      '<div class="empty-icon">' + icon(opts.icon || 'file') + '</div>' +
      '<h3>' + esc(opts.title) + '</h3>' +
      '<p>' + esc(opts.text) + '</p>' +
      (opts.actions ? '<div class="page-actions">' + opts.actions + '</div>' : '') +
      '</div></div>';
  }

  function tableEmpty(text) {
    return '<div class="table-empty">' + esc(text || 'Sin registros para mostrar.') + '</div>';
  }

  function chartDays(days) {
    const items = (days || []).filter(d => d.total > 0);
    if (!items.length) return '<div class="muted-empty">Aún no hay registros de asistencia en este período.</div>';
    let bars = '', labels = '';
    items.forEach(function (d) {
      labels += '<span>' + Core.dayNumber(d.date) + '</span>';
      if (d.suspended) {
        const sTitle = Core.fmtDate(d.date) + ' · Día suspendido (no afecta el % de asistencia)';
        bars += '<div class="chart-col" title="' + esc(sTitle) + '"><div class="fill susp" style="height:100%"></div></div>';
        return;
      }
      const ratio = Math.max(0, Math.min(1, d.pct || 0));
      const cls = ratio < 0.6 ? 'bad' : ratio < 0.8 ? 'warn' : '';
      const title = Core.fmtDate(d.date) + ' · ' + Core.pct(ratio) + ' (' + (d.present + d.late) + ' de ' + d.total + ')';
      bars += '<div class="chart-col" title="' + esc(title) + '"><div class="fill ' + cls + '" style="height:' + Math.max(4, ratio * 100).toFixed(1) + '%"></div></div>';
    });
    return '<div class="chart-wrap" style="--n:' + items.length + '">' +
      '<div class="chart-bars">' + bars + '</div>' +
      '<div class="chart-labels">' + labels + '</div>' +
      '</div>';
  }

  function barList(items, formatValue) {
    if (!items || !items.length) return '<div class="muted-empty">Sin datos para mostrar.</div>';
    const max = Math.max.apply(null, items.map(i => Number(i.value) || 0).concat([1]));
    return '<div class="bar-list">' + items.map(function (item) {
      const value = Number(item.value) || 0;
      const width = Math.max(2, (value / max) * 100);
      const label = formatValue ? formatValue(value, item) : value;
      return '<div class="bar-row">' +
        '<span class="bar-label" title="' + esc(item.label) + '">' + esc(item.label) + '</span>' +
        '<span class="bar-track"><span class="bar-fill" style="width:' + width.toFixed(1) + '%"></span></span>' +
        '<span class="bar-value">' + label + '</span>' +
        '</div>';
    }).join('') + '</div>';
  }

  function meter(pct) {
    const ratio = Math.max(0, Math.min(1, Number(pct) || 0));
    const cls = ratio < 0.6 ? 'bad' : ratio < 0.8 ? 'warn' : '';
    return '<div class="meter"><div class="meter-fill ' + cls + '" style="width:' + (ratio * 100).toFixed(1) + '%"></div></div>';
  }

  function toast(message, type) {
    const root = document.getElementById('toast-root');
    if (!root) return;
    const kind = type || 'success';
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.innerHTML = icon(kind === 'success' ? 'check' : kind === 'error' ? 'alert' : 'info') + '<span>' + esc(message) + '</span>';
    root.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { el.remove(); }, 260);
    }, 3600);
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
  }

  function openModal(opts) {
    const root = document.getElementById('modal-root');
    root.innerHTML =
      '<div class="modal-overlay" id="modal-overlay">' +
        '<div class="modal' + (opts.wide ? ' modal-wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title) + '">' +
          '<div class="modal-head">' +
            '<div><h2>' + esc(opts.title) + '</h2>' + (opts.subtitle ? '<p>' + esc(opts.subtitle) + '</p>' : '') + '</div>' +
            '<button type="button" class="icon-btn" data-close-modal aria-label="Cerrar">' + icon('x') + '</button>' +
          '</div>' +
          '<form id="modal-form">' +
            '<div class="modal-body">' + (opts.body || '') + '</div>' +
            '<div class="modal-foot">' +
              '<button type="button" class="btn ghost" data-close-modal>Cancelar</button>' +
              '<button type="submit" class="btn ' + (opts.danger ? 'danger' : 'primary') + '">' + esc(opts.submitLabel || 'Guardar') + '</button>' +
            '</div>' +
          '</form>' +
        '</div>' +
      '</div>';

    const overlay = document.getElementById('modal-overlay');
    const form = document.getElementById('modal-form');

    root.querySelectorAll('[data-close-modal]').forEach(function (btn) {
      btn.addEventListener('click', closeModal);
    });
    overlay.addEventListener('mousedown', function (e) {
      if (e.target === overlay) closeModal();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const result = opts.onSubmit ? opts.onSubmit(new FormData(form), form) : true;
      if (result !== false) closeModal();
    });

    document.body.classList.add('modal-open');
    setTimeout(function () {
      const first = form.querySelector('input:not([type="hidden"]), select, textarea');
      if (first) first.focus();
    }, 40);
  }

  function confirmar(message) {
    return window.confirm(message);
  }

  return {
    icon: icon,
    kpi: kpi,
    avatar: avatar,
    statusBadge: statusBadge,
    severityBadge: severityBadge,
    empty: empty,
    tableEmpty: tableEmpty,
    chartDays: chartDays,
    barList: barList,
    meter: meter,
    toast: toast,
    openModal: openModal,
    closeModal: closeModal,
    confirmar: confirmar
  };
})();
