/* Vista de reportes mensuales. */
(function () {
  'use strict';

  const esc = Core.esc;

  function isTeacher() {
    return typeof Cloud !== 'undefined' && Cloud.isTeacher && Cloud.isTeacher();
  }

  function scopeGrade(value) {
    return isTeacher() ? (Cloud.grade() || '') : (value || '');
  }

  function gradeOptions(selected) {
    if (isTeacher()) {
      const own = Cloud.grade() || '';
      return '<option value="' + esc(own) + '" selected>' + esc(own) + '</option>';
    }
    return '<option value="">Todos los grados</option>' + Store.db.settings.grades.map(function (g) {
      return '<option value="' + esc(g) + '"' + (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>';
    }).join('');
  }

  function periodChips(report) {
    return '<span class="chip"><strong>' + report.studentCount + '</strong><span>estudiantes</span></span>' +
      '<span class="chip"><strong style="color:#15803d">' + report.totals.present + '</strong><span>presentes</span></span>' +
      '<span class="chip"><strong style="color:#b45309">' + report.totals.late + '</strong><span>tardanzas</span></span>' +
      '<span class="chip"><strong style="color:#b91c1c">' + report.totals.absent + '</strong><span>ausencias</span></span>' +
      '<span class="chip"><strong style="color:#1d4ed8">' + report.totals.justified + '</strong><span>justificados</span></span>' +
      (report.suspendedDays ? '<span class="chip"><strong style="color:#475467">' + report.suspendedDays + '</strong><span>' + Core.plural(report.suspendedDays, 'día suspendido', 'días suspendidos') + '</span></span>' : '') +
      '<span class="chip"><strong>' + Core.pct(report.totals.pct) + '</strong><span>asistencia</span></span>';
  }

  function resumen(report) {
    const gradeRows = report.byGrade.map(function (g) {
      return '<tr>' +
        '<td><strong>' + esc(g.grade) + '</strong></td>' +
        '<td class="num">' + g.students + '</td>' +
        '<td class="num">' + g.present + '</td>' +
        '<td class="num">' + g.absent + '</td>' +
        '<td class="num">' + g.late + '</td>' +
        '<td class="num">' + g.justified + '</td>' +
        '<td class="num"><strong>' + Core.pct(g.pct) + '</strong></td>' +
        '</tr>';
    }).join('');

    const gradeTable = '<div class="table-wrap"><table>' +
      '<thead><tr><th>Grado</th><th class="num">Estudiantes</th><th class="num">Presentes</th><th class="num">Ausentes</th><th class="num">Tardanzas</th><th class="num">Justificados</th><th class="num">% Asistencia</th></tr></thead>' +
      '<tbody>' + gradeRows + '</tbody>' +
      (report.byGrade.length ? '<tfoot><tr><td>Total</td><td class="num">' + report.studentCount + '</td><td class="num">' + report.totals.present + '</td><td class="num">' + report.totals.absent + '</td><td class="num">' + report.totals.late + '</td><td class="num">' + report.totals.justified + '</td><td class="num">' + Core.pct(report.totals.pct) + '</td></tr></tfoot>' : '') +
      '</table>' + (report.byGrade.length ? '' : UI.tableEmpty('No hay estudiantes activos para el filtro seleccionado.')) + '</div>';

    const lowRows = report.lowAttendance.length
      ? report.lowAttendance.map(function (s) {
          return '<div class="activity-item">' + UI.avatar(s.student.name) +
            '<div class="activity-main"><strong>' + esc(s.student.name) + '</strong><span>' + esc(s.student.grade) + (s.student.group ? ' ' + esc(s.student.group) : '') + ' · ' + s.total + ' ' + Core.plural(s.total, 'registro', 'registros') + '</span></div>' +
            '<div class="activity-side"><strong style="color:' + (s.pct < 0.6 ? '#b91c1c' : '#b45309') + '">' + Core.pct(s.pct) + '</strong><span>asistencia</span></div>' +
            '</div>';
        }).join('')
      : '<div class="muted-empty">Todos los estudiantes superan el 80% de asistencia.</div>';

    return '<div class="kpi-grid">' +
        UI.kpi({ label: 'Matrícula', value: report.studentCount, hint: report.byGrade.length + ' ' + Core.plural(report.byGrade.length, 'grado', 'grados'), icon: 'users', tone: 'tone-blue' }) +
        UI.kpi({ label: 'Asistencia promedio', value: Core.pct(report.totals.pct), hint: report.daysRecorded + ' ' + Core.plural(report.daysRecorded, 'día registrado', 'días registrados') + Views.suspendedNote(report), icon: 'check', tone: 'tone-teal' }) +
        UI.kpi({ label: 'Días registrados', value: report.daysRecorded, hint: Core.monthLabelCap(report.month), icon: 'calendar', tone: 'tone-amber' }) +
        UI.kpi({ label: 'Incidencias', value: report.incidentCount, hint: report.byIncidentType.length + ' ' + Core.plural(report.byIncidentType.length, 'tipo', 'tipos'), icon: 'alert', tone: 'tone-violet' }) +
      '</div>' +
      '<div class="grid-main">' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>Asistencia por día</h2><p>' + Core.monthLabelCap(report.month) + '</p></div><span class="badge teal">' + Core.pct(report.totals.pct) + '</span></div>' +
          '<div class="chart">' + UI.chartDays(report.days) + '</div>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>Incidencias por tipo</h2><p>' + report.incidentCount + ' en el período</p></div></div>' +
          (report.byIncidentType.length ? UI.barList(report.byIncidentType.map(function (t) { return { label: t.label, value: t.count }; }), function (v) { return String(v); }) : '<div class="muted-empty">Sin incidencias registradas.</div>') +
        '</section>' +
      '</div>' +
      '<section class="card mt-18">' +
        '<div class="card-head"><div><h2>Asistencia por grado</h2><p>Comparativo del período · ' + (report.grade ? 'Grado ' + esc(report.grade) : 'Todos los grados') + '</p></div></div>' +
        '<div style="padding:14px 0 0">' + gradeTable + '</div>' +
      '</section>' +
      '<div class="grid-2 mt-18">' +
        '<section class="card"><div class="card-head"><div><h2>Incidencias por gravedad</h2><p>Nivel de atención requerido</p></div></div>' +
          (report.bySeverity.length ? UI.barList(report.bySeverity.map(function (s) { return { label: s.label, value: s.count }; }), function (v) { return String(v); }) : '<div class="muted-empty">Sin incidencias registradas.</div>') +
        '</section>' +
        '<section class="card"><div class="card-head"><div><h2>Estudiantes con baja asistencia</h2><p>Menos del 80% en el período</p></div></div>' +
          lowRows +
        '</section>' +
      '</div>';
  }

  function asistencia(report) {
    const dailyRows = report.days.map(function (d) {
      return '<tr>' +
        '<td class="nowrap">' + Core.fmtDate(d.date) + '</td>' +
        '<td class="muted">' + Core.weekdayLong(d.date) + '</td>' +
        '<td class="num">' + d.present + '</td>' +
        '<td class="num">' + d.absent + '</td>' +
        '<td class="num">' + d.late + '</td>' +
        '<td class="num">' + d.justified + '</td>' +
        '<td class="num">' + (d.suspended ? '<span class="badge gray">Suspendido</span>' : '<strong>' + Core.pct(d.pct) + '</strong>') + '</td>' +
        '</tr>';
    }).join('');

    const dailyTable = '<div class="table-wrap"><table>' +
      '<thead><tr><th>Fecha</th><th>Día</th><th class="num">Presentes</th><th class="num">Ausentes</th><th class="num">Tardanzas</th><th class="num">Justificados</th><th class="num">% Asistencia</th></tr></thead>' +
      '<tbody>' + dailyRows + '</tbody>' +
      (report.days.length ? '<tfoot><tr><td colspan="2">Total</td><td class="num">' + report.totals.present + '</td><td class="num">' + report.totals.absent + '</td><td class="num">' + report.totals.late + '</td><td class="num">' + report.totals.justified + '</td><td class="num">' + Core.pct(report.totals.pct) + '</td></tr></tfoot>' : '') +
      '</table>' + (report.days.length ? '' : UI.tableEmpty('Sin registros de asistencia en el período.')) + '</div>';

    const studentRows = report.byStudent.map(function (s) {
      return '<tr>' +
        '<td><div class="name-cell">' + UI.avatar(s.student.name) + '<div><div class="cell-main">' + esc(s.student.name) + '</div><div class="cell-sub">' + esc(s.student.grade) + (s.student.group ? ' ' + esc(s.student.group) : '') + '</div></div></div></td>' +
        '<td class="num">' + s.present + '</td>' +
        '<td class="num">' + s.absent + '</td>' +
        '<td class="num">' + s.late + '</td>' +
        '<td class="num">' + s.justified + '</td>' +
        '<td class="num">' + s.total + '</td>' +
        '<td class="num"><div style="display:flex;align-items:center;gap:8px;justify-content:flex-end">' + UI.meter(s.pct) + '<span style="min-width:44px;text-align:right">' + (s.effective ? Core.pct(s.pct) : '—') + '</span></div></td>' +
        '</tr>';
    }).join('');

    const studentTable = '<div class="table-wrap"><table>' +
      '<thead><tr><th>Estudiante</th><th class="num">Presentes</th><th class="num">Ausentes</th><th class="num">Tardanzas</th><th class="num">Justificados</th><th class="num">Registros</th><th class="num">% Asistencia</th></tr></thead>' +
      '<tbody>' + studentRows + '</tbody>' +
      (report.byStudent.length ? '<tfoot><tr><td>Total</td><td class="num">' + report.totals.present + '</td><td class="num">' + report.totals.absent + '</td><td class="num">' + report.totals.late + '</td><td class="num">' + report.totals.justified + '</td><td class="num">' + report.totals.total + '</td><td class="num">' + Core.pct(report.totals.pct) + '</td></tr></tfoot>' : '') +
      '</table>' + (report.byStudent.length ? '' : UI.tableEmpty('No hay estudiantes activos para el filtro seleccionado.')) + '</div>';

    return '<div class="chip-row" style="margin-bottom:16px">' + periodChips(report) + '</div>' +
      '<section class="card mt-18" style="margin-top:0">' +
        '<div class="card-head"><div><h2>Resumen diario</h2><p>La asistencia se calcula como presentes + tardanzas sobre el total registrado. Los días con todos los estudiantes justificados se marcan como suspendidos y no afectan el porcentaje.</p></div></div>' +
        '<div style="padding:14px 0 0">' + dailyTable + '</div>' +
      '</section>' +
      '<section class="card mt-18">' +
        '<div class="card-head"><div><h2>Asistencia por estudiante</h2><p>' + report.studentCount + ' estudiantes activos</p></div></div>' +
        '<div style="padding:14px 0 0">' + studentTable + '</div>' +
      '</section>';
  }

  function incidencias(report) {
    const rows = report.incidents.map(function (i) {
      const name = Core.resolveStudentName(i);
      return '<tr>' +
        '<td class="nowrap">' + Core.fmtDate(i.date) + '</td>' +
        '<td><div class="name-cell">' + UI.avatar(name) + '<div class="cell-main">' + esc(name) + '</div></div></td>' +
        '<td>' + esc(i.type || '—') + '</td>' +
        '<td>' + UI.severityBadge(i.severity) + '</td>' +
        '<td><div class="cell-main" style="font-weight:500;max-width:380px">' + esc(i.description || '—') + '</div>' + (i.followUp ? '<div class="cell-sub">Seguimiento: ' + esc(i.followUp) + '</div>' : '') + '</td>' +
        '</tr>';
    }).join('');

    const table = '<div class="table-wrap"><table>' +
      '<thead><tr><th>Fecha</th><th>Estudiante</th><th>Tipo</th><th>Gravedad</th><th>Descripción</th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table>' + (report.incidents.length ? '' : UI.tableEmpty('No hay incidencias en el período.')) + '</div>';

    return '<div class="chip-row" style="margin-bottom:16px">' +
        '<span class="chip"><strong>' + report.incidentCount + '</strong><span>incidencias</span></span>' +
        '<span class="chip"><strong>' + report.byIncidentType.length + '</strong><span>tipos</span></span>' +
        '<span class="chip"><strong>' + report.bySeverity.length + '</strong><span>niveles de gravedad</span></span>' +
      '</div>' +
      '<div class="grid-2">' +
        '<section class="card"><div class="card-head"><div><h2>Por tipo</h2><p>Novedades del período</p></div></div>' +
          UI.barList(report.byIncidentType.map(function (t) { return { label: t.label, value: t.count }; }), function (v) { return String(v); }) +
        '</section>' +
        '<section class="card"><div class="card-head"><div><h2>Por gravedad</h2><p>Nivel de atención requerido</p></div></div>' +
          UI.barList(report.bySeverity.map(function (s) { return { label: s.label, value: s.count }; }), function (v) { return String(v); }) +
        '</section>' +
      '</div>' +
      '<section class="card mt-18">' +
        '<div class="card-head"><div><h2>Detalle de incidencias</h2><p>' + Core.monthLabelCap(report.month) + '</p></div></div>' +
        '<div style="padding:14px 0 0">' + table + '</div>' +
      '</section>';
  }

  function reportes(state) {
    if (!state.reportMonth) state.reportMonth = Core.monthOf(new Date());
    const report = Core.computeReport(state.reportMonth, scopeGrade(state.reportGrade));

    const tabs = [
      { key: 'resumen', label: 'Resumen', count: '' },
      { key: 'asistencia', label: 'Asistencia', count: report.totals.total },
      { key: 'incidencias', label: 'Incidencias', count: report.incidentCount }
    ];

    const tabsHTML = '<div class="tabs" role="tablist">' + tabs.map(function (t) {
      return '<button class="tab' + (state.reportTab === t.key ? ' active' : '') + '" role="tab" data-action="report-tab" data-tab="' + t.key + '">' +
        t.label + (t.count !== '' ? '<span class="count">' + t.count + '</span>' : '') + '</button>';
    }).join('') + '</div>';

    let content = '';
    if (state.reportTab === 'asistencia') content = asistencia(report);
    else if (state.reportTab === 'incidencias') content = incidencias(report);
    else content = resumen(report);

    const filters = '<div class="filters">' +
      '<label class="field"><span>Mes del reporte</span><input class="input" type="month" id="report-month" value="' + esc(state.reportMonth) + '"></label>' +
      '<label class="field"><span>Grado</span><select class="select" id="report-grade">' + gradeOptions(state.reportGrade) + '</select></label>' +
      '<div class="spacer"></div>' +
      '<div class="alert info" style="flex:0 1 auto;padding:9px 12px">' + UI.icon('calendar') + '<div><strong>' + Core.monthLabelCap(state.reportMonth) + '</strong>' + report.daysRecorded + ' ' + Core.plural(report.daysRecorded, 'día con asistencia registrada', 'días con asistencia registrada') + '</div></div>' +
      '</div>';

    const actions = '<button class="btn ghost" data-action="print-report">' + UI.icon('printer') + ' Imprimir</button>' +
      '<button class="btn primary" data-action="export-report">' + UI.icon('download') + ' Reporte en Excel</button>';

    const scope = report.grade ? 'Grado ' + report.grade : 'Todos los grados';
    return {
      title: 'Reportes mensuales',
      subtitle: Core.monthLabelCap(state.reportMonth) + ' · ' + scope + ' · ' + Store.db.settings.schoolName,
      actions: actions,
      html: filters + tabsHTML + content
    };
  }

  Views.reportes = reportes;
})();
