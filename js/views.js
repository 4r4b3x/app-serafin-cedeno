/* Vistas principales de la aplicacion. */
const Views = (function () {
  'use strict';

  const esc = Core.esc;

  function page(title, subtitle, actions, html) {
    return { title: title, subtitle: subtitle || '', actions: actions || '', html: html };
  }

  function isTeacher() {
    return typeof Cloud !== 'undefined' && Cloud.isTeacher && Cloud.isTeacher();
  }

  function scopeGrade(value) {
    return isTeacher() ? (Cloud.grade() || '') : (value || '');
  }

  function canEditActivity(a) {
    return typeof Cloud === 'undefined' || !Cloud.canEditActivity || Cloud.canEditActivity(a);
  }

  function gradeSelectOptions(selected) {
    if (isTeacher()) {
      const own = Cloud.grade() || '';
      return '<option value="' + esc(own) + '" selected>' + esc(own) + '</option>';
    }
    return '<option value="">Todos los grados</option>' + Store.db.settings.grades.map(function (g) {
      return '<option value="' + esc(g) + '"' + (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>';
    }).join('');
  }

  function activeStudents(grade) {
    return Core.sortStudents(Store.db.students.filter(function (s) {
      return s.status === 'activo' && (!grade || s.grade === grade);
    }));
  }

  function matchesQuery(text, query) {
    return String(text || '').toLowerCase().indexOf(String(query || '').toLowerCase()) !== -1;
  }

  function attendanceSummaryHTML(students, draft) {
    const counts = { presente: 0, tarde: 0, ausente: 0, justificado: 0 };
    students.forEach(function (s) { counts[draft[s.id] || 'presente']++; });
    const attended = counts.presente + counts.tarde;
    const ratio = students.length ? attended / students.length : 0;
    const allJustified = students.length > 0 && counts.justificado === students.length;
    const pctChip = allJustified
      ? '<span class="chip"><strong>—</strong><span>asistencia · día suspendido</span></span>'
      : '<span class="chip"><strong>' + Core.pct(ratio) + '</strong><span>asistencia</span></span>';
    return '<span class="chip"><strong>' + students.length + '</strong><span>estudiantes</span></span>' +
      '<span class="chip"><strong style="color:#15803d">' + counts.presente + '</strong><span>presentes</span></span>' +
      '<span class="chip"><strong style="color:#b45309">' + counts.tarde + '</strong><span>tardanzas</span></span>' +
      '<span class="chip"><strong style="color:#b91c1c">' + counts.ausente + '</strong><span>ausentes</span></span>' +
      '<span class="chip"><strong style="color:#1d4ed8">' + counts.justificado + '</strong><span>justificados</span></span>' +
      pctChip;
  }

  function attendanceHintHTML(students, draft) {
    const allJustified = students.length > 0 && students.every(function (s) {
      return (draft[s.id] || 'presente') === 'justificado';
    });
    return allJustified
      ? UI.icon('shield') + ' Día suspendido: todos justificados, no afectará el % de asistencia'
      : UI.icon('info') + ' Por defecto todos están presentes';
  }

  function suspendedNote(report) {
    return report.suspendedDays
      ? ' · ' + report.suspendedDays + ' ' + Core.plural(report.suspendedDays, 'suspendido', 'suspendidos')
      : '';
  }

  /* ---------- Inicio ---------- */
  function inicio(state) {
    const db = Store.db;
    const active = db.students.filter(function (s) { return s.status === 'activo'; });
    const month = Core.monthOf(new Date());
    const grade = scopeGrade('');
    const report = Core.computeReport(month, grade);
    const title = Core.greeting();
    const gradeNote = isTeacher() ? ' · Grado ' + (Cloud.grade() || '') : '';

    if (!active.length) {
      if (isTeacher()) {
        const tHtml = UI.empty({
          icon: 'school',
          title: 'Aún no hay estudiantes en tu grado',
          text: 'No hay estudiantes activos en ' + (Cloud.grade() || 'tu grado') + ' por ahora. Cuando la dirección los registre o sincronice, aparecerán aquí para tomar asistencia.'
        });
        return page(title, 'Resumen de ' + Core.monthLabel(month) + ' · ' + db.settings.schoolName + gradeNote, '', tHtml);
      }
      const html = UI.empty({
        icon: 'school',
        title: 'Bienvenido a Reportes Escolares',
        text: 'Registra a los estudiantes para comenzar a tomar asistencia diaria y generar reportes mensuales exportables a Excel.',
        actions: '<button class="btn primary" data-action="new-student">' + UI.icon('plus') + ' Registrar primer estudiante</button>' +
          '<button class="btn ghost" data-action="demo-data">' + UI.icon('database') + ' Cargar datos de ejemplo</button>'
      });
      return page(title, 'Empieza configurando la información básica de tu escuela.', '', html);
    }

    const today = Core.todayISO();
    const todayRecords = db.attendance.filter(function (a) {
      if (a.date !== today) return false;
      if (!isTeacher()) return true;
      return active.some(function (s) { return s.id === a.studentId; });
    }).length;

    let todayAlert = '';
    if (Core.isWeekend(today)) {
      todayAlert = '<div class="alert info">' + UI.icon('calendar') + '<div><strong>Fin de semana</strong>Hoy no se espera registro de asistencia. Puedes adelantar reportes del mes.</div></div>';
    } else if (todayRecords > 0) {
      todayAlert = '<div class="alert ok">' + UI.icon('check') + '<div><strong>Asistencia de hoy registrada</strong>' + todayRecords + ' registros guardados para ' + Core.fmtDate(today) + '.</div></div>';
    } else {
      todayAlert = '<div class="alert warn">' + UI.icon('alert') + '<div><strong>Asistencia de hoy pendiente</strong>Aún no se ha registrado la asistencia de ' + Core.fmtDate(today) + '.</div></div>';
    }

    let lowList = report.lowAttendance.map(function (item) {
      return '<div class="activity-item">' + UI.avatar(item.student.name) +
        '<div class="activity-main"><strong>' + esc(item.student.name) + '</strong><span>' + esc(item.student.grade) + (item.student.group ? ' ' + esc(item.student.group) : '') + ' · ' + item.total + ' ' + Core.plural(item.total, 'registro', 'registros') + '</span></div>' +
        '<div class="activity-side"><strong style="color:' + (item.pct < 0.6 ? '#b91c1c' : '#b45309') + '">' + Core.pct(item.pct) + '</strong><span>asistencia</span></div>' +
        '</div>';
    }).join('');

    const alerts = todayAlert + (lowList
      ? '<div style="margin-top:4px"><div class="kpi-label" style="margin-bottom:6px">Estudiantes con baja asistencia</div>' + lowList + '</div>'
      : '<div class="alert ok" style="margin-top:4px">' + UI.icon('check') + '<div><strong>Sin alertas de asistencia</strong>No hay estudiantes por debajo del 80% este mes.</div></div>');

    const byGradeHTML = report.byGrade.length
      ? UI.barList(report.byGrade.map(function (g) { return { label: g.grade, value: g.pct }; }), function (v) { return Core.pct(v); })
      : '<div class="muted-empty">Aún no hay grados con asistencia registrada este mes.</div>';

    const incidentTypeHTML = report.byIncidentType.length
      ? UI.barList(report.byIncidentType.map(function (t) { return { label: t.label, value: t.count }; }), function (v) { return v + ' ' + Core.plural(v, 'caso', 'casos'); })
      : '<div class="muted-empty">Aún no hay incidencias registradas este mes.</div>';

    const html =
      '<div class="kpi-grid">' +
        UI.kpi({ label: 'Estudiantes activos', value: active.length, hint: report.byGrade.length + ' ' + Core.plural(report.byGrade.length, 'grado con matrícula', 'grados con matrícula'), icon: 'users', tone: 'tone-blue' }) +
        UI.kpi({ label: 'Asistencia del mes', value: Core.pct(report.totals.pct), hint: report.daysRecorded + ' ' + Core.plural(report.daysRecorded, 'día con registro', 'días con registro') + suspendedNote(report), icon: 'check', tone: 'tone-teal' }) +
        UI.kpi({ label: 'Días registrados', value: report.daysRecorded, hint: Core.monthLabelCap(month), icon: 'calendar', tone: 'tone-amber' }) +
        UI.kpi({ label: 'Incidencias del mes', value: report.incidentCount, hint: report.byIncidentType.length + ' ' + Core.plural(report.byIncidentType.length, 'tipo registrado', 'tipos registrados'), icon: 'alert', tone: 'tone-violet' }) +
      '</div>' +
      '<div class="grid-main">' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>Asistencia por día</h2><p>' + Core.monthLabelCap(month) + '</p></div><span class="badge teal">' + Core.pct(report.totals.pct) + ' promedio</span></div>' +
          '<div class="chart">' + UI.chartDays(report.days) + '</div>' +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>Asistencia por grado</h2><p>' + Core.monthLabelCap(month) + '</p></div></div>' +
          byGradeHTML +
        '</section>' +
      '</div>' +
      '<div class="grid-main mt-18">' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>Incidencias por tipo</h2><p>' + Core.monthLabelCap(month) + '</p></div></div>' +
          incidentTypeHTML +
        '</section>' +
        '<section class="card">' +
          '<div class="card-head"><div><h2>Alertas y seguimiento</h2><p>Situaciones que requieren atención</p></div></div>' +
          '<div class="card-body" style="padding-top:14px">' + alerts + '</div>' +
        '</section>' +
      '</div>';

    return page(title, 'Resumen de ' + Core.monthLabel(month) + ' · ' + db.settings.schoolName + gradeNote,
      '<a class="btn ghost" href="#/reportes">' + UI.icon('chart') + ' Ver reportes</a>' +
      '<a class="btn primary" href="#/asistencia">' + UI.icon('check') + ' Tomar asistencia</a>',
      html);
  }

  /* ---------- Estudiantes ---------- */
  function estudiantes(state) {
    const all = Store.db.students;
    const filtered = Core.sortStudents(all.filter(function (s) {
      if (state.studentGrade && s.grade !== state.studentGrade) return false;
      if (state.studentStatus !== 'todos' && s.status !== state.studentStatus) return false;
      if (!state.studentSearch) return true;
      return matchesQuery(s.name, state.studentSearch) || matchesQuery(s.guardian, state.studentSearch) ||
        matchesQuery(s.phone, state.studentSearch) || matchesQuery(s.grade, state.studentSearch);
    }));

    const actions = '<button class="btn ghost" data-action="export-students">' + UI.icon('download') + ' Exportar Excel</button>' +
      '<button class="btn primary" data-action="new-student">' + UI.icon('plus') + ' Nuevo estudiante</button>';

    if (!all.length) {
      return page('Estudiantes', 'Registra a los estudiantes de la escuela.', actions,
        UI.empty({
          icon: 'users', title: 'Aún no hay estudiantes',
          text: 'Agrega el primer estudiante para poder tomar asistencia diaria y generar reportes mensuales.',
          actions: '<button class="btn primary" data-action="new-student">' + UI.icon('plus') + ' Registrar estudiante</button>' +
            '<button class="btn ghost" data-action="demo-data">' + UI.icon('database') + ' Cargar datos de ejemplo</button>'
        }));
    }

    const rows = filtered.map(function (s) {
      const sex = CBIT.sexKey(s.sex);
      return '<tr>' +
        '<td><div class="name-cell">' + UI.avatar(s.name) + '<div><div class="cell-main">' + esc(s.name) + '</div>' + (s.notes ? '<div class="cell-sub">' + esc(s.notes) + '</div>' : '') + '</div></div></td>' +
        '<td>' + esc(s.grade) + '</td>' +
        '<td><span class="badge ' + (sex === 'F' ? 'blue' : sex === 'M' ? 'gray' : 'amber') + '">' + (sex || '—') + '</span></td>' +
        '<td>' + esc(s.group || '—') + '</td>' +
        '<td>' + esc(s.guardian || '—') + '</td>' +
        '<td class="nowrap">' + esc(s.phone || '—') + '</td>' +
        '<td><span class="badge ' + (s.status === 'activo' ? 'green' : 'gray') + '"><span class="dot"></span>' + (s.status === 'activo' ? 'Activo' : 'Inactivo') + '</span></td>' +
        '<td><div class="row-actions">' +
          '<button class="icon-btn" title="Editar" data-action="edit-student" data-id="' + esc(s.id) + '">' + UI.icon('edit') + '</button>' +
          '<button class="icon-btn danger" title="Eliminar" data-action="delete-student" data-id="' + esc(s.id) + '">' + UI.icon('trash') + '</button>' +
        '</div></td>' +
        '</tr>';
    }).join('');

    const table = '<div class="table-wrap"><table>' +
      '<thead><tr><th>Estudiante</th><th>Grado</th><th>Sexo</th><th>Grupo</th><th>Acudiente</th><th>Teléfono</th><th>Estado</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody>' +
      '</table>' + (filtered.length ? '' : UI.tableEmpty('No hay estudiantes que coincidan con los filtros.')) + '</div>';

    const activeCount = all.filter(function (s) { return s.status === 'activo'; }).length;

    return page('Estudiantes', all.length + ' registrados · ' + activeCount + ' activos', actions,
      '<div class="filters">' +
        '<label class="field grow"><span>Buscar</span><span class="search-wrap">' + UI.icon('search') + '<input class="input" id="student-search" placeholder="Nombre, acudiente, teléfono o grado" value="' + esc(state.studentSearch) + '"></span></label>' +
        '<label class="field"><span>Grado</span><select class="select" id="student-grade">' + gradeSelectOptions(state.studentGrade) + '</select></label>' +
        '<label class="field"><span>Estado</span><select class="select" id="student-status">' +
          '<option value="activo"' + (state.studentStatus === 'activo' ? ' selected' : '') + '>Activos</option>' +
          '<option value="inactivo"' + (state.studentStatus === 'inactivo' ? ' selected' : '') + '>Inactivos</option>' +
          '<option value="todos"' + (state.studentStatus === 'todos' ? ' selected' : '') + '>Todos</option>' +
        '</select></label>' +
      '</div>' + table);
  }

  /* ---------- Asistencia ---------- */
  function asistencia(state) {
    if (!state.attendanceDate) state.attendanceDate = Core.schoolDayFrom(Core.todayISO(), -1);
    const students = activeStudents(state.attendanceGrade);
    const saved = Store.getAttendanceMap(state.attendanceDate);
    const draft = {};
    students.forEach(function (s) { draft[s.id] = saved.get(s.id) || 'presente'; });
    state.attendanceDraft = draft;

    const weekend = Core.isWeekend(state.attendanceDate);
    const actions = '<button class="btn ghost" data-action="export-attendance">' + UI.icon('download') + ' Exportar mes</button>' +
      '<button class="btn primary" data-action="save-attendance"' + (weekend ? ' disabled title="Los fines de semana no se registra asistencia"' : '') + '>' + UI.icon('check') + ' Guardar asistencia</button>';

    const filters = '<div class="filters">' +
      '<label class="field"><span>Fecha</span><input class="input" type="date" id="attendance-date" value="' + esc(state.attendanceDate) + '"></label>' +
      '<label class="field"><span>Grado</span><select class="select" id="attendance-grade">' + gradeSelectOptions(state.attendanceGrade) + '</select></label>' +
      '</div>';

    if (!Store.db.students.length) {
      if (isTeacher()) {
        return page('Asistencia', Core.dateLine(state.attendanceDate), '',
          UI.empty({
            icon: 'users', title: 'Aún no hay estudiantes en tu grado',
            text: 'No hay estudiantes activos en ' + (Cloud.grade() || 'tu grado') + ' por ahora. Cuando la dirección los registre o se sincronicen, aparecerán aquí para tomar asistencia.'
          }));
      }
      return page('Asistencia', Core.dateLine(state.attendanceDate), actions,
        UI.empty({
          icon: 'clipboard', title: 'Primero registra estudiantes',
          text: 'La asistencia diaria se toma sobre los estudiantes activos. Agrega estudiantes para comenzar.',
          actions: '<button class="btn primary" data-action="new-student">' + UI.icon('plus') + ' Registrar estudiante</button>'
        }));
    }

    /* Fin de semana: no se toma asistencia (los sábados y domingos no cuentan). */
    if (weekend) {
      const prev = Core.schoolDayFrom(state.attendanceDate, -1);
      const next = Core.schoolDayFrom(state.attendanceDate, 1);
      const goBtn = function (date, label) {
        return '<button class="btn ghost" data-action="attendance-goto" data-date="' + date + '">' +
          UI.icon('calendar') + ' ' + label + '</button>';
      };
      return page('Asistencia', 'Fin de semana · ' + Core.dateLine(state.attendanceDate), actions,
        filters +
        UI.empty({
          icon: 'calendar',
          title: 'Los fines de semana no se toma asistencia',
          text: 'Selecciona un día hábil (lunes a viernes). Los sábados y domingos no se cuentan en los reportes ni en las exportaciones.',
          actions: goBtn(prev, 'Ir al ' + Core.weekdayLong(prev) + ' ' + Core.fmtDate(prev)) +
            goBtn(next, 'Ir al ' + Core.weekdayLong(next) + ' ' + Core.fmtDate(next))
        }));
    }

    if (!students.length) {
      return page('Asistencia', Core.dateLine(state.attendanceDate), actions,
        filters + UI.empty({ icon: 'users', title: 'Sin estudiantes activos', text: 'No hay estudiantes activos para el grado seleccionado.' }));
    }

    const rows = students.map(function (s) {
      const current = draft[s.id] || 'presente';
      return '<tr>' +
        '<td><div class="name-cell">' + UI.avatar(s.name) + '<div><div class="cell-main">' + esc(s.name) + '</div><div class="cell-sub">' + esc(s.grade) + (s.group ? ' ' + esc(s.group) : '') + '</div></div></div></td>' +
        '<td><div class="segmented" role="group" aria-label="Asistencia de ' + esc(s.name) + '">' +
          ['presente', 'tarde', 'ausente', 'justificado'].map(function (status) {
            return '<button type="button" data-action="att-status" data-student="' + esc(s.id) + '" data-status="' + status + '"' + (current === status ? ' class="active"' : '') + '>' + Core.STATUS[status].label + '</button>';
          }).join('') +
        '</div></td>' +
        '</tr>';
    }).join('');

    return page('Asistencia', Core.dateLine(state.attendanceDate) + ' · ' + students.length + ' estudiantes activos', actions,
      filters +
      '<div class="card">' +
        '<div class="attendance-bar">' +
          '<div class="chip-row" id="att-summary">' + attendanceSummaryHTML(students, draft) + '</div>' +
          '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
            '<span class="save-hint" id="att-hint">' + attendanceHintHTML(students, draft) + '</span>' +
            '<button class="btn ghost sm" data-action="all-present">' + UI.icon('check') + ' Marcar todos presentes</button>' +
            '<button class="btn ghost sm" data-action="all-justified" title="Para feriados o días de clases suspendidas">' + UI.icon('shield') + ' Todos justificados</button>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap" style="border:0;border-radius:0">' +
          '<table><thead><tr><th>Estudiante</th><th>Estado</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '</div>' +
      '</div>');
  }

  /* ---------- Actividades CBIT ---------- */
  function actividades(state) {
    const all = (Store.db.activities || []).slice();
    function reportMonthOf(a) { return a.reportMonth || (a.startDate || '').slice(0, 7); }
    if (!state.activityMonth) {
      const months = Array.from(new Set(all.map(reportMonthOf).filter(Boolean))).sort();
      state.activityMonth = months.length ? months[months.length - 1] : Core.monthOf(new Date());
    }
    const month = state.activityMonth;
    const query = state.activitySearch || '';
    const filtered = all.filter(function (a) {
      if (month && reportMonthOf(a) !== month) return false;
      if (!query) return true;
      return matchesQuery(a.name, query) || matchesQuery(a.tutors, query);
    }).sort(function (a, b) {
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });

    const actions = '<button class="btn ghost" data-action="export-cbit">' + UI.icon('download') + ' Reporte CBIT</button>' +
      '<button class="btn primary" data-action="new-activity">' + UI.icon('plus') + ' Nueva actividad</button>';

    if (!all.length) {
      return page('Actividades CBIT', 'Registra las actividades y genera el reporte oficial en Excel.', actions,
        UI.empty({
          icon: 'clipboard',
          title: 'Aún no hay actividades',
          text: 'Registra cada actividad con su fecha y participantes. El reporte oficial se llena automáticamente con los totales por grado y sexo.',
          actions: '<button class="btn primary" data-action="new-activity">' + UI.icon('plus') + ' Registrar primera actividad</button>' +
            (isTeacher() ? '' : '<button class="btn ghost" data-action="seed-activities">' + UI.icon('database') + ' Cargar actividades de ejemplo (nov-2026)</button>')
        }));
    }

    const totalParticipants = filtered.reduce(function (sum, a) { return sum + CBIT.activityTotal(a); }, 0);
    const average = filtered.length ? Math.round(totalParticipants / filtered.length) : 0;
    const missingSex = Store.db.students.filter(function (s) {
      return s.status === 'activo' && !CBIT.sexKey(s.sex);
    });
    const activeDays = new Set(filtered.map(function (a) { return a.startDate; }).filter(Boolean));

    const rows = filtered.map(function (a, index) {
      const total = CBIT.activityTotal(a);
      const split = CBIT.sexTotals(a.counts);
      const modality = CBIT.modalityLabel(a.modality);
      const type = CBIT.typeLabel(a.type);
      const dates = a.endDate && a.endDate !== a.startDate
        ? Core.fmtDate(a.startDate) + ' → ' + Core.fmtDate(a.endDate)
        : Core.fmtDate(a.startDate);
      const reportMonth = reportMonthOf(a);
      const reportNote = reportMonth && reportMonth !== (a.startDate || '').slice(0, 7)
        ? '<div class="cell-sub">Reporte: ' + Core.monthLabelCap(reportMonth) + '</div>'
        : '';
      const editable = canEditActivity(a);
      const actionsCell = editable
        ? '<div class="row-actions">' +
            '<button class="icon-btn" title="Editar" data-action="edit-activity" data-id="' + esc(a.id) + '">' + UI.icon('edit') + '</button>' +
            '<button class="icon-btn danger" title="Eliminar" data-action="delete-activity" data-id="' + esc(a.id) + '">' + UI.icon('trash') + '</button>' +
          '</div>'
        : '<span class="badge gray" title="Solo el director o quien la creó puede modificarla">Solo lectura</span>';
      return '<tr>' +
        '<td class="num">' + (index + 1) + '</td>' +
        '<td class="nowrap">' + dates + reportNote + '</td>' +
        '<td><div class="cell-main">' + esc(a.name) + '</div>' +
          (a.tutors ? '<div class="cell-sub">Tutores: ' + esc(a.tutors) + '</div>' : '') + '</td>' +
        '<td>' + (modality ? '<span class="badge gray">' + esc(modality) + '</span>' : '—') + '</td>' +
        '<td>' + esc(type || '—') + '</td>' +
        '<td class="num"><strong>' + total + '</strong><div class="cell-sub">' + split.F + ' F · ' + split.M + ' M</div></td>' +
        '<td>' + actionsCell + '</td>' +
        '</tr>';
    }).join('');

    const table = '<div class="table-wrap"><table>' +
      '<thead><tr><th class="num">N°</th><th>Fecha</th><th>Actividad</th><th>Modalidad</th><th>Tipo</th><th class="num">Participantes</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>' +
      (filtered.length ? '' : UI.tableEmpty('No hay actividades en el mes seleccionado.')) + '</div>';

    const warning = missingSex.length
      ? '<div class="alert warn" style="margin-bottom:16px">' + UI.icon('alert') + '<div><strong>' + missingSex.length + ' estudiantes sin sexo definido</strong>' +
        'No se contarán en las columnas F/M del reporte. ' +
        (isTeacher() ? 'Pide a la dirección que complete el dato.' : 'Edítalos en <a href="#/estudiantes">Estudiantes</a> para completar el dato.') + '</div></div>'
      : '';

    return page('Actividades CBIT', Core.monthLabelCap(month) + ' · ' + filtered.length + ' ' + Core.plural(filtered.length, 'actividad', 'actividades'),
      actions,
      warning +
      '<div class="kpi-grid">' +
        UI.kpi({ label: 'Actividades', value: filtered.length, hint: Core.monthLabelCap(month), icon: 'clipboard', tone: 'tone-blue' }) +
        UI.kpi({ label: 'Participantes', value: totalParticipants, hint: totalParticipants === 1 ? 'asistencia registrada' : 'asistencias registradas', icon: 'users', tone: 'tone-teal' }) +
        UI.kpi({ label: 'Promedio por actividad', value: average, hint: 'participantes por actividad', icon: 'chart', tone: 'tone-amber' }) +
        UI.kpi({ label: 'Días con actividad', value: activeDays.size, hint: 'fechas con actividades', icon: 'calendar', tone: 'tone-violet' }) +
      '</div>' +
      '<div class="filters">' +
        '<label class="field"><span>Mes</span><input class="input" type="month" id="activity-month" value="' + esc(month) + '"></label>' +
        '<label class="field grow"><span>Buscar</span><span class="search-wrap">' + UI.icon('search') + '<input class="input" id="activity-search" placeholder="Actividad o tutor" value="' + esc(query) + '"></span></label>' +
      '</div>' +
      table);
  }

  /* ---------- Incidencias ---------- */
  function incidencias(state) {
    if (!state.incidentMonth) state.incidentMonth = Core.monthOf(new Date());
    const all = Store.db.incidents;
    const filtered = all.filter(function (i) {
      if (state.incidentMonth && i.date.slice(0, 7) !== state.incidentMonth) return false;
      if (state.incidentType && i.type !== state.incidentType) return false;
      if (!state.incidentSearch) return true;
      return matchesQuery(i.description, state.incidentSearch) || matchesQuery(i.followUp, state.incidentSearch) ||
        matchesQuery(Core.resolveStudentName(i), state.incidentSearch) || matchesQuery(i.type, state.incidentSearch);
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });

    const actions = '<button class="btn ghost" data-action="export-incidents">' + UI.icon('download') + ' Exportar Excel</button>' +
      '<button class="btn primary" data-action="new-incident">' + UI.icon('plus') + ' Registrar incidencia</button>';

    if (!all.length) {
      return page('Incidencias', 'Registra novedades de conducta, salud o académicas.', actions,
        UI.empty({
          icon: 'alert', title: 'Aún no hay incidencias',
          text: 'Registra las novedades diarias para darles seguimiento y reflejarlas en el reporte mensual.',
          actions: '<button class="btn primary" data-action="new-incident">' + UI.icon('plus') + ' Registrar primera incidencia</button>'
        }));
    }

    const rows = filtered.map(function (i) {
      const name = Core.resolveStudentName(i);
      return '<tr>' +
        '<td class="nowrap">' + Core.fmtDate(i.date) + '</td>' +
        '<td><div class="name-cell">' + UI.avatar(name) + '<div class="cell-main">' + esc(name) + '</div></div></td>' +
        '<td>' + esc(i.type || '—') + '</td>' +
        '<td>' + UI.severityBadge(i.severity) + '</td>' +
        '<td><div class="cell-main" style="font-weight:500;max-width:340px">' + esc(i.description || '—') + '</div>' + (i.followUp ? '<div class="cell-sub">Seguimiento: ' + esc(i.followUp) + '</div>' : '') + '</td>' +
        '<td><div class="row-actions">' +
          '<button class="icon-btn" title="Editar" data-action="edit-incident" data-id="' + esc(i.id) + '">' + UI.icon('edit') + '</button>' +
          '<button class="icon-btn danger" title="Eliminar" data-action="delete-incident" data-id="' + esc(i.id) + '">' + UI.icon('trash') + '</button>' +
        '</div></td>' +
        '</tr>';
    }).join('');

    const types = ['Conducta', 'Académica', 'Salud', 'Asistencia', 'Otro'];

    return page('Incidencias', 'Novedades registradas · ' + Core.monthLabelCap(state.incidentMonth), actions,
      '<div class="filters">' +
        '<label class="field"><span>Mes</span><input class="input" type="month" id="incident-month" value="' + esc(state.incidentMonth) + '"></label>' +
        '<label class="field"><span>Tipo</span><select class="select" id="incident-type"><option value="">Todos</option>' +
          types.map(function (t) { return '<option value="' + t + '"' + (state.incidentType === t ? ' selected' : '') + '>' + t + '</option>'; }).join('') +
        '</select></label>' +
        '<label class="field grow"><span>Buscar</span><span class="search-wrap">' + UI.icon('search') + '<input class="input" id="incident-search" placeholder="Estudiante, descripción o seguimiento" value="' + esc(state.incidentSearch) + '"></span></label>' +
      '</div>' +
      '<div class="table-wrap"><table>' +
        '<thead><tr><th>Fecha</th><th>Estudiante</th><th>Tipo</th><th>Gravedad</th><th>Descripción</th><th></th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table>' +
        (filtered.length ? '' : UI.tableEmpty('No hay incidencias que coincidan con los filtros.')) +
      '</div>');
  }

  /* ---------- Configuracion ---------- */
  function configuracion(state) {
    const settings = Store.db.settings;
    const kb = (Store.storageBytes() / 1024).toFixed(1).replace('.', ',');
    const section = state.settingsTab || 'escuela';
    const cloudOn = typeof Cloud !== 'undefined' && Cloud.enabled();

    const tabs = [
      { key: 'escuela', label: 'Datos de la escuela', icon: 'school' },
      { key: 'cbit', label: 'Datos del CBIT', icon: 'clipboard' },
      { key: 'respaldos', label: 'Datos y respaldos', icon: 'database' },
      { key: 'nube', label: 'Nube y usuarios', icon: 'shield' }
    ];

    const tabsHTML = '<div class="tabs settings-tabs" role="tablist">' +
      tabs.map(function (t) {
        return '<button type="button" class="tab' + (section === t.key ? ' active' : '') + '" role="tab"' +
          ' aria-selected="' + (section === t.key) + '" data-action="settings-tab" data-tab="' + t.key + '">' +
          UI.icon(t.icon) + ' ' + t.label + '</button>';
      }).join('') +
    '</div>';

    const saveFoot = '<div class="card-foot"><button class="btn primary" type="submit">' + UI.icon('check') + ' Guardar cambios</button></div>';

    const schoolPane = '<section class="card">' +
      '<div class="card-head"><div><h2>Datos de la escuela</h2><p>Se usan en los encabezados de los reportes exportados.</p></div></div>' +
      '<div class="card-body">' +
        '<div class="form-grid">' +
          '<label class="field span-2"><span>Nombre de la escuela</span><input class="input" name="schoolName" required maxlength="80" value="' + esc(settings.schoolName) + '"></label>' +
          '<label class="field"><span>Año lectivo</span><input class="input" type="number" name="year" min="2000" max="2100" required value="' + esc(settings.year) + '"></label>' +
          '<label class="field span-2"><span>Grados</span><textarea class="textarea" name="grades" required>' + esc(settings.grades.join(', ')) + '</textarea>' +
            '<small>Separados por coma (por defecto Preescolar y 1° a 6°). Se usan en los filtros y en el formulario de estudiantes.</small></label>' +
        '</div>' +
      '</div>' +
      saveFoot +
    '</section>';

    const cbitPane = '<section class="card">' +
      '<div class="card-head"><div><h2>Datos del CBIT</h2><p>Aparecen en el encabezado del Reporte de Actividades.</p></div></div>' +
      '<div class="card-body">' +
        '<div class="form-grid">' +
          '<label class="field span-2"><span>Nombre del centro (CBIT)</span><input class="input" name="cbitName" maxlength="90" value="' + esc(settings.cbitName || '') + '"></label>' +
          '<label class="field"><span>Estado</span><input class="input" name="state" maxlength="60" value="' + esc(settings.state || '') + '"></label>' +
          '<label class="field"><span>Municipio</span><input class="input" name="municipality" maxlength="60" value="' + esc(settings.municipality || '') + '"></label>' +
          '<label class="field"><span>Parroquia</span><input class="input" name="parish" maxlength="60" value="' + esc(settings.parish || '') + '"></label>' +
          '<label class="field"><span>Tipo de centro</span><input class="input" name="centerType" maxlength="30" value="' + esc(settings.centerType || '') + '"></label>' +
          '<label class="field span-2"><span>Tutores CBIT</span><input class="input" name="tutors" maxlength="140" value="' + esc(settings.tutors || '') + '" placeholder="Nombres separados por /"></label>' +
          '<label class="field span-2"><span>Cédulas de identidad</span><input class="input" name="tutorIds" maxlength="140" value="' + esc(settings.tutorIds || '') + '" placeholder="Separadas por ;"></label>' +
          '<label class="field"><span>Teléfono</span><input class="input" name="phone" maxlength="40" value="' + esc(settings.phone || '') + '"></label>' +
          '<label class="field"><span>Director (opcional)</span><input class="input" name="director" maxlength="90" value="' + esc(settings.director || '') + '"></label>' +
          '<small class="span-2">El tipo de centro marca la casilla correspondiente (CBIT, CPSET, Supervisión o Móvil) en el reporte.</small>' +
        '</div>' +
      '</div>' +
      saveFoot +
    '</section>';

    const settingForm = '<form id="settings-form">' + (section === 'cbit' ? cbitPane : schoolPane) + '</form>';

    const backup = '<section class="card">' +
      '<div class="card-head"><div><h2>Datos y respaldos</h2><p>Exporta, restaura o reinicia la información.</p></div></div>' +
      '<div class="backup-actions">' +
        '<div class="backup-row"><div><strong>Exportar todo a Excel</strong><p>Genera un libro con el resumen histórico y todos los módulos de la app.</p></div>' +
          '<button class="btn soft" data-action="export-all">' + UI.icon('download') + ' Exportar</button></div>' +
        '<div class="backup-row"><div><strong>Descargar respaldo (JSON)</strong><p>Copia completa de los datos para restaurarla en otro equipo o navegador.</p></div>' +
          '<button class="btn ghost" data-action="backup-json">' + UI.icon('file') + ' Descargar</button></div>' +
        '<div class="backup-row"><div><strong>Restaurar respaldo</strong><p>Importa un archivo JSON generado por esta aplicación. Reemplaza los datos actuales' + (cloudOn ? ' y, con el modo nube, también los de la nube al sincronizar' : '') + '.</p></div>' +
          '<button class="btn ghost" data-action="import-json">' + UI.icon('upload') + ' Restaurar</button>' +
          '<input type="file" id="import-file" accept=".json,application/json" hidden></div>' +
        '<div class="backup-row"><div><strong>Datos de ejemplo</strong><p>Carga estudiantes, asistencia, actividades CBIT e incidencias de prueba.</p></div>' +
          '<button class="btn ghost" data-action="demo-data">' + UI.icon('database') + ' Cargar</button></div>' +
        '<div class="backup-row"><div><strong>Borrar todos los datos</strong><p>Elimina estudiantes, asistencia, actividades e incidencias ' + (cloudOn ? 'en este equipo y en la nube (todos los equipos)' : 'de este equipo') + '.</p></div>' +
          '<button class="btn danger" data-action="reset-data">' + UI.icon('trash') + ' Borrar</button></div>' +
      '</div>' +
    '</section>';

    const info = '<section class="card mt-18"><div class="card-body" style="display:flex;gap:14px;align-items:flex-start">' +
      '<div class="kpi-icon tone-teal" style="width:38px;height:38px">' + UI.icon('shield') + '</div>' +
      '<div><div class="section-title">Tus datos son privados</div>' +
      '<p class="section-desc" style="margin-bottom:0">La aplicación funciona sin internet y guarda una copia en el almacenamiento local de este navegador (' + kb + ' KB usados). ' +
      (cloudOn
        ? 'Con el modo nube activo, los cambios se suben a Supabase al recuperar la conexión y se comparten solo con los usuarios autorizados del plantel. '
        : 'El Reporte de Actividades CBIT se genera desde el módulo <strong>Actividades</strong> con los datos de este encabezado. Si borras los datos del navegador o cambias de equipo, necesitarás un respaldo. ') +
      '</p></div>' +
    '</div></section>';

    let content;
    if (section === 'respaldos') content = backup + info;
    else if (section === 'nube') content = (typeof CloudUI !== 'undefined' ? CloudUI.configPane() : '');
    else content = settingForm + info;

    return page('Configuración', 'Personaliza la escuela, el CBIT y administra tus datos.', '',
      tabsHTML + '<div class="settings-wrap">' + content + '</div>');
  }

  return {
    inicio: inicio,
    estudiantes: estudiantes,
    asistencia: asistencia,
    actividades: actividades,
    incidencias: incidencias,
    configuracion: configuracion,
    attendanceSummary: attendanceSummaryHTML,
    attendanceHint: attendanceHintHTML,
    suspendedNote: suspendedNote
  };
})();
