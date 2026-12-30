/* Formularios HTML usados en los modales. */
const Forms = (function () {
  'use strict';

  function esc(v) { return Core.esc(v); }

  function gradeOptions(selected) {
    const grades = Store.db.settings.grades.slice();
    if (selected && grades.indexOf(selected) === -1) grades.push(selected);
    return grades.map(function (g) {
      return '<option value="' + esc(g) + '"' + (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>';
    }).join('');
  }

  function visibleStudents() {
    const teacher = typeof Cloud !== 'undefined' && Cloud.isTeacher && Cloud.isTeacher();
    const grade = teacher ? Cloud.grade() : '';
    return Store.db.students.filter(function (s) {
      return s.status === 'activo' && (!teacher || s.grade === grade);
    });
  }

  function studentSelect(selectedId) {
    const list = Core.sortStudents(visibleStudents());
    const selected = selectedId ? Store.getStudent(selectedId) : null;
    if (selected && !list.some(s => s.id === selected.id)) list.unshift(selected);
    return '<option value="">— Sin asignar —</option>' + list.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === selectedId ? ' selected' : '') + '>' +
        esc(s.name) + ' · ' + esc(s.grade) + (s.group ? ' ' + esc(s.group) : '') + '</option>';
    }).join('');
  }

  function student(s) {
    const data = s || {};
    return '<div class="form-grid">' +
      '<label class="field span-2"><span>Nombre completo *</span>' +
        '<input class="input" name="name" required maxlength="90" value="' + esc(data.name || '') + '" placeholder="Ej. Ana María López">' +
      '</label>' +
      '<label class="field"><span>Grado *</span>' +
        '<select class="select" name="grade" required>' +
          '<option value="">Selecciona un grado</option>' + gradeOptions(data.grade || '') +
        '</select>' +
      '</label>' +
      '<label class="field"><span>Grupo</span>' +
        '<input class="input" name="group" maxlength="12" value="' + esc(data.group || '') + '" placeholder="Ej. A">' +
      '</label>' +
      '<label class="field"><span>Sexo *</span>' +
        '<select class="select" name="sex" required>' +
          '<option value="">Selecciona</option>' +
          '<option value="F"' + (CBIT.sexKey(data.sex) === 'F' ? ' selected' : '') + '>Femenino</option>' +
          '<option value="M"' + (CBIT.sexKey(data.sex) === 'M' ? ' selected' : '') + '>Masculino</option>' +
        '</select>' +
      '</label>' +
      '<label class="field"><span>Acudiente</span>' +
        '<input class="input" name="guardian" maxlength="90" value="' + esc(data.guardian || '') + '" placeholder="Nombre del acudiente">' +
      '</label>' +
      '<label class="field"><span>Teléfono</span>' +
        '<input class="input" name="phone" maxlength="30" value="' + esc(data.phone || '') + '" placeholder="Ej. 6000-0000">' +
      '</label>' +
      '<label class="field"><span>Estado</span>' +
        '<select class="select" name="status">' +
          '<option value="activo"' + (data.status !== 'inactivo' ? ' selected' : '') + '>Activo</option>' +
          '<option value="inactivo"' + (data.status === 'inactivo' ? ' selected' : '') + '>Inactivo</option>' +
        '</select>' +
      '</label>' +
      '<label class="field span-2"><span>Notas</span>' +
        '<textarea class="textarea" name="notes" maxlength="300" placeholder="Observaciones opcionales">' + esc(data.notes || '') + '</textarea>' +
      '</label>' +
      '</div>';
  }

  function incident(i) {
    const data = i || {};
    const today = Core.todayISO();
    return '<div class="form-grid">' +
      '<label class="field"><span>Fecha *</span>' +
        '<input class="input" type="date" name="date" required value="' + esc(data.date || today) + '">' +
      '</label>' +
      '<label class="field"><span>Estudiante</span>' +
        '<select class="select" name="studentId">' + studentSelect(data.studentId || '') + '</select>' +
      '</label>' +
      '<label class="field"><span>Tipo *</span>' +
        '<select class="select" name="type" required>' +
          ['Conducta', 'Académica', 'Salud', 'Asistencia', 'Otro'].map(function (t) {
            return '<option value="' + t + '"' + (data.type === t ? ' selected' : '') + '>' + t + '</option>';
          }).join('') +
        '</select>' +
      '</label>' +
      '<label class="field"><span>Gravedad</span>' +
        '<select class="select" name="severity">' +
          ['Baja', 'Media', 'Alta'].map(function (g) {
            return '<option value="' + g + '"' + ((data.severity || 'Media') === g ? ' selected' : '') + '>' + g + '</option>';
          }).join('') +
        '</select>' +
      '</label>' +
      '<label class="field span-2"><span>Descripción *</span>' +
        '<textarea class="textarea" name="description" required maxlength="500" placeholder="Describe lo ocurrido">' + esc(data.description || '') + '</textarea>' +
      '</label>' +
      '<label class="field span-2"><span>Seguimiento</span>' +
        '<textarea class="textarea" name="followUp" maxlength="300" placeholder="Acciones tomadas o pendientes (opcional)">' + esc(data.followUp || '') + '</textarea>' +
      '</label>' +
      '</div>';
  }

  function studentChecklist(selectedIds) {
    const selected = selectedIds instanceof Set ? selectedIds : new Set(selectedIds || []);
    const students = Core.sortStudents(visibleStudents());
    if (!students.length) {
      return '<p class="hint">No hay estudiantes activos. Registra estudiantes para poder marcarlos en la actividad.</p>';
    }
    const groups = [];
    const grades = Store.db.settings.grades.slice();
    students.forEach(function (s) { if (grades.indexOf(s.grade) === -1) grades.push(s.grade); });
    grades.forEach(function (grade) {
      const list = students.filter(function (s) { return s.grade === grade; });
      if (list.length) groups.push({ grade: grade, list: list });
    });
    return groups.map(function (group) {
      const items = group.list.map(function (s) {
        const sex = CBIT.sexKey(s.sex);
        return '<label class="check-item" data-name="' + esc(s.name.toLowerCase()) + '">' +
          '<input type="checkbox" name="student" value="' + esc(s.id) + '" data-cat="' + esc(CBIT.studentCategory(s)) + '"' + (selected.has(s.id) ? ' checked' : '') + '>' +
          '<span class="check-name">' + esc(s.name) + '</span>' +
          '<span class="check-sex">' + (sex || '—') + '</span>' +
          '</label>';
      }).join('');
      return '<div class="check-group"><div class="check-group-title">' + esc(group.grade) + '<span>' + group.list.length + '</span></div>' +
        '<div class="check-items">' + items + '</div></div>';
    }).join('');
  }

  function countRow(label, keys, counts) {
    return '<div class="count-row">' +
      '<span>' + esc(label) + '</span>' +
      '<input class="input count-input" type="number" min="0" step="1" name="count_' + keys[0] + '" value="' + (counts[keys[0]] || 0) + '" aria-label="' + esc(label) + ' femenino">' +
      '<input class="input count-input" type="number" min="0" step="1" name="count_' + keys[1] + '" value="' + (counts[keys[1]] || 0) + '" aria-label="' + esc(label) + ' masculino">' +
      '</div>';
  }

  function activity(a) {
    const data = a || {};
    const counts = CBIT.normalizeCounts(data.counts);
    const selected = new Set(Array.isArray(data.studentIds) ? data.studentIds : []);
    const mode = data.mode === 'manual' ? 'manual' : 'students';
    const start = data.startDate || Core.todayISO();
    const end = data.endDate || start;
    const reportMonth = data.reportMonth || String(start).slice(0, 7);

    const modalityOptions = '<option value="">Sin definir</option>' + CBIT.MODALITIES.map(function (m) {
      return '<option value="' + m.key + '"' + (data.modality === m.key ? ' selected' : '') + '>' + m.label + '</option>';
    }).join('');
    const accreditationOptions = '<option value="">Sin definir</option>' + CBIT.ACCREDITATIONS.map(function (m) {
      return '<option value="' + m.key + '"' + (data.accreditation === m.key ? ' selected' : '') + '>' + m.label + '</option>';
    }).join('');
    const typeOptions = '<option value="">Sin definir</option>' + CBIT.TYPES.map(function (m) {
      return '<option value="' + m.key + '"' + (data.type === m.key ? ' selected' : '') + '>' + m.label + '</option>';
    }).join('');

    const manualRows = CBIT.STUDENT_GRADES.map(function (g) {
      return countRow(g.label, [g.key + 'F', g.key + 'M'], counts);
    }).join('');

    const externalRows = CBIT.EXTERNAL_ROWS.map(function (row) {
      return countRow(row.label, row.keys, counts);
    }).join('');

    return '<div class="form-grid">' +
        '<label class="field span-2"><span>Nombre de la actividad *</span>' +
          '<input class="input" name="name" required maxlength="140" value="' + esc(data.name || '') + '" placeholder="Ej. Taller de lectura con Jclic">' +
        '</label>' +
        '<label class="field"><span>Fecha de inicio *</span>' +
          '<input class="input" type="date" name="startDate" required value="' + esc(start) + '">' +
        '</label>' +
        '<label class="field"><span>Fecha de cierre</span>' +
          '<input class="input" type="date" name="endDate" value="' + esc(end) + '">' +
        '</label>' +
        '<label class="field span-2"><span>Mes del reporte *</span>' +
          '<input class="input" type="month" name="reportMonth" required value="' + esc(reportMonth) + '">' +
          '<small>Mes al que se suma la actividad en el Reporte CBIT. Puede ser distinto del mes de inicio (por ejemplo, actividades de octubre incluidas en el reporte de noviembre).</small>' +
        '</label>' +
        '<label class="field"><span>Modalidad</span><select class="select" name="modality">' + modalityOptions + '</select></label>' +
        '<label class="field"><span>Tipo de acreditación</span><select class="select" name="accreditation">' + accreditationOptions + '</select></label>' +
        '<label class="field"><span>Tipo de actividad</span><select class="select" name="type">' + typeOptions + '</select></label>' +
        '<label class="field"><span>Tutores</span>' +
          '<input class="input" name="tutors" maxlength="90" value="' + esc(data.tutors || '') + '" placeholder="Ej. Elsi / Iris">' +
        '</label>' +
        '<label class="field span-2"><span>Participantes</span>' +
          '<select class="select" name="mode" id="activity-mode">' +
            '<option value="students"' + (mode === 'students' ? ' selected' : '') + '>Calcular desde estudiantes</option>' +
            '<option value="manual"' + (mode === 'manual' ? ' selected' : '') + '>Ingresar totales manualmente</option>' +
          '</select>' +
          '<small>Desde estudiantes: marca a los asistentes y los totales F/M se calculan solos. Manual: escribe los totales de cada grado.</small>' +
        '</label>' +
      '</div>' +
      '<section class="activity-panel" data-mode-panel="students">' +
        '<div class="mini-head"><strong>Participantes estudiantes</strong>' +
          '<div class="mini-actions">' +
            '<input class="input input-sm" id="activity-student-filter" placeholder="Filtrar por nombre">' +
            '<button type="button" class="btn ghost sm" data-action="prefill-activity">' + UI.icon('refresh') + ' Cargar asistencia del día</button>' +
          '</div>' +
        '</div>' +
        '<p class="hint">Se precargan los estudiantes con estado Presente o Tarde de la fecha de inicio. Puedes ajustar la selección.</p>' +
        '<div class="check-grid" id="activity-student-list">' + studentChecklist(selected) + '</div>' +
      '</section>' +
      '<section class="activity-panel" data-mode-panel="manual">' +
        '<div class="mini-head"><strong>Totales de estudiantes por grado</strong></div>' +
        '<div class="count-table"><div class="count-row count-head"><span>Grado</span><span>F</span><span>M</span></div>' + manualRows + '</div>' +
      '</section>' +
      '<section class="activity-panel">' +
        '<div class="mini-head"><strong>Otros participantes</strong></div>' +
        '<div class="count-table"><div class="count-row count-head"><span>Categoría</span><span>F</span><span>M</span></div>' + externalRows + '</div>' +
      '</section>' +
      '<div class="activity-total" id="activity-total-preview">Total: 0 participantes</div>';
  }

  return { student: student, incident: incident, activity: activity };
})();
