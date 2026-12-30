/* Logica principal: navegacion, eventos, formularios y exportaciones. */
(function () {
  'use strict';

  const ROUTES = ['inicio', 'estudiantes', 'asistencia', 'actividades', 'incidencias', 'reportes', 'configuracion'];
  const state = {
    studentSearch: '',
    studentGrade: '',
    studentStatus: 'activo',
    attendanceDate: Core.schoolDayFrom(Core.todayISO(), -1),
    attendanceGrade: '',
    attendanceDraft: {},
    activityMonth: '',
    activitySearch: '',
    incidentMonth: Core.monthOf(new Date()),
    incidentType: '',
    incidentSearch: '',
    reportMonth: Core.monthOf(new Date()),
    reportGrade: '',
    reportTab: 'resumen',
    settingsTab: 'escuela',
    attendanceDirty: false
  };

  const TEACHER_ROUTES = ['inicio', 'asistencia', 'actividades', 'incidencias', 'reportes'];
  const DIRECTOR_ONLY_ACTIONS = [
    'new-student', 'edit-student', 'delete-student', 'export-students', 'export-all',
    'backup-json', 'import-json', 'demo-data', 'reset-data', 'seed-activities',
    'open-settings', 'cloud-clear-config', 'cloud-new-user', 'cloud-edit-user'
  ];

  let lastRoute = null;
  let appActive = false;
  let currentUid = null;
  let handlersBound = false;

  /* ---------- Utilidades ---------- */
  function isTeacher() {
    return !!(typeof Cloud !== 'undefined' && Cloud.enabled() && Cloud.isTeacher());
  }

  function requireDirector() {
    if (isTeacher()) {
      UI.toast('Solo el director puede realizar esta acción.', 'error');
      return false;
    }
    return true;
  }

  function scopeGrade(value) {
    return isTeacher() ? (Cloud.grade() || '') : (value || '');
  }

  function getRoute() {
    const hash = String(location.hash || '').replace(/^#\/?/, '');
    return ROUTES.indexOf(hash) !== -1 ? hash : 'inicio';
  }

  function matches(text, query) {
    return String(text || '').toLowerCase().indexOf(String(query || '').toLowerCase()) !== -1;
  }

  function activeStudents() {
    const own = isTeacher() ? (Cloud.grade() || '') : '';
    return Core.sortStudents(Store.db.students.filter(function (s) {
      if (own && s.grade !== own) return false;
      return s.status === 'activo' && (!state.attendanceGrade || s.grade === state.attendanceGrade);
    }));
  }

  function filteredStudents() {
    return Core.sortStudents(Store.db.students.filter(function (s) {
      if (state.studentGrade && s.grade !== state.studentGrade) return false;
      if (state.studentStatus !== 'todos' && s.status !== state.studentStatus) return false;
      if (!state.studentSearch) return true;
      return matches(s.name, state.studentSearch) || matches(s.guardian, state.studentSearch) ||
        matches(s.phone, state.studentSearch) || matches(s.grade, state.studentSearch);
    }));
  }

  function incidentVisible(i) {
    if (!isTeacher()) return true;
    if (i.grade) return i.grade === Cloud.grade();
    return !!(i.createdBy && i.createdBy === Cloud.uid());
  }

  function filteredIncidents() {
    return Store.db.incidents.filter(function (i) {
      if (!incidentVisible(i)) return false;
      if (state.incidentMonth && i.date.slice(0, 7) !== state.incidentMonth) return false;
      if (state.incidentType && i.type !== state.incidentType) return false;
      if (!state.incidentSearch) return true;
      return matches(i.description, state.incidentSearch) || matches(i.followUp, state.incidentSearch) ||
        matches(Core.resolveStudentName(i), state.incidentSearch) || matches(i.type, state.incidentSearch);
    }).sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  function activitiesOfMonth(month) {
    return (Store.db.activities || []).filter(function (a) {
      const reportMonth = a.reportMonth || (a.startDate || '').slice(0, 7);
      return !month || reportMonth === month;
    }).sort(function (a, b) {
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });
  }

  function downloadText(filename, text, mime) {
    const blob = new Blob([text], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function updateBrand() {
    const name = Store.db.settings.schoolName;
    const brand = document.getElementById('brand-school');
    const top = document.getElementById('topbar-school');
    if (brand) brand.textContent = name;
    if (top) top.textContent = name;
  }

  /* ---------- Render ---------- */
  function render() {
    if (!appActive) return;
    let route = getRoute();
    if (isTeacher() && TEACHER_ROUTES.indexOf(route) === -1) {
      route = 'inicio';
      try { history.replaceState(null, '', '#/inicio'); } catch (e) { location.hash = '#/inicio'; }
    }
    if (isTeacher()) {
      const own = Cloud.grade() || '';
      state.attendanceGrade = own;
      state.reportGrade = own;
      state.studentGrade = own;
    }
    document.body.classList.remove('nav-open');
    document.querySelectorAll('.nav-link').forEach(function (link) {
      link.classList.toggle('active', link.dataset.route === route);
    });
    updateBrand();

    if (route === 'asistencia') state.attendanceDirty = false;
    const view = Views[route](state);
    const main = document.getElementById('main');
    main.innerHTML =
      '<div class="page-head">' +
        '<div><h1>' + Core.esc(view.title) + '</h1>' + (view.subtitle ? '<p>' + Core.esc(view.subtitle) + '</p>' : '') + '</div>' +
        (view.actions ? '<div class="page-actions">' + view.actions + '</div>' : '') +
      '</div>' + migrationBanner() + view.html;

    document.title = view.title + ' · Reportes Escolares';
    bindView(route);
    if (typeof CloudUI !== 'undefined') CloudUI.updateChrome();

    if (lastRoute !== route) window.scrollTo(0, 0);
    lastRoute = route;
  }

  /* Aviso visible en cualquier pantalla mientras el director no decida qué
     hacer con los datos del modo local que se heredaron en este equipo. */
  function migrationBanner() {
    if (typeof Sync === 'undefined' || !Sync.active() || !Sync.migrationState) return '';
    /* En la pestaña Nube y usuarios el aviso ya aparece dentro del panel. */
    if (getRoute() === 'configuracion' && state.settingsTab === 'nube') return '';
    const mig = Sync.migrationState();
    if (!mig.pending || !Cloud.isDirector()) return '';
    const c = mig.counts;
    return '<div class="alert warn cloud-migration">' + UI.icon('upload') +
      '<div><strong>Este equipo tiene datos del modo local que aún no están en la nube</strong>' +
      c.students + ' estudiantes, ' + c.attendance + ' asistencias, ' + c.incidents + ' incidencias y ' + c.activities + ' actividades. ' +
      'Súbelos para compartirlos con los demás equipos, o descarta esta copia local si la nube ya tiene los datos de la escuela.' +
      '<div class="cloud-migration-actions">' +
        '<button class="btn primary sm" data-action="cloud-upload-local">' + UI.icon('upload') + ' Subir estos datos a la nube</button>' +
        '<button class="btn ghost sm" data-action="cloud-discard-local">' + UI.icon('refresh') + ' Descartar copia local y usar la nube</button>' +
      '</div></div></div>';
  }

  function safeAutoRender() {
    if (!appActive) return;
    if (document.body.classList.contains('modal-open')) return;
    const route = getRoute();
    if (route === 'asistencia' && state.attendanceDirty) return;
    const ae = document.activeElement;
    if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && ae.closest && ae.closest('#main')) return;
    render();
  }

  function refreshCloudPane() {
    if (!appActive) return;
    if (getRoute() === 'configuracion' && state.settingsTab === 'nube' &&
        !document.body.classList.contains('modal-open')) render();
  }

  /* ---------- Enlaces de filtros ---------- */
  function bindSearch(id, key) {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener('input', function () {
      state[key] = input.value;
      const start = input.selectionStart, end = input.selectionEnd;
      render();
      const next = document.getElementById(id);
      if (next) {
        next.focus();
        try { next.setSelectionRange(start, end); } catch (e) { /* campos de mes no soportan selección */ }
      }
    });
  }

  function bindChange(id, key) {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener('change', function () {
      state[key] = input.value;
      render();
    });
  }

  function bindView(route) {
    if (route === 'estudiantes') {
      bindSearch('student-search', 'studentSearch');
      bindChange('student-grade', 'studentGrade');
      bindChange('student-status', 'studentStatus');
    } else if (route === 'asistencia') {
      bindChange('attendance-date', 'attendanceDate');
      bindChange('attendance-grade', 'attendanceGrade');
    } else if (route === 'actividades') {
      bindChange('activity-month', 'activityMonth');
      bindSearch('activity-search', 'activitySearch');
    } else if (route === 'incidencias') {
      bindSearch('incident-search', 'incidentSearch');
      bindChange('incident-month', 'incidentMonth');
      bindChange('incident-type', 'incidentType');
    } else if (route === 'reportes') {
      bindChange('report-month', 'reportMonth');
      bindChange('report-grade', 'reportGrade');
    } else if (route === 'configuracion') {
      bindSettings();
      if (state.settingsTab === 'nube' && typeof CloudUI !== 'undefined') CloudUI.bindPane();
    }
  }

  function bindSettings() {
    const form = document.getElementById('settings-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      const fd = new FormData(form);
      const patch = {};

      /* Cada pestaña muestra solo una parte del formulario: actualizamos únicamente
         los campos presentes para no borrar los de la otra sección. */
      if (fd.has('schoolName')) {
        const schoolName = String(fd.get('schoolName') || '').trim();
        const year = parseInt(fd.get('year'), 10) || new Date().getFullYear();
        const grades = String(fd.get('grades') || '').split(/[,;\n]+/).map(function (g) { return g.trim(); }).filter(Boolean);
        const unique = Array.from(new Set(grades));
        if (!schoolName) { UI.toast('El nombre de la escuela es obligatorio.', 'error'); return; }
        if (!unique.length) { UI.toast('Registra al menos un grado.', 'error'); return; }
        patch.schoolName = schoolName;
        patch.year = year;
        patch.grades = unique;
      }

      ['cbitName', 'state', 'municipality', 'parish', 'centerType', 'tutors', 'tutorIds', 'phone', 'director']
        .forEach(function (key) {
          if (fd.has(key)) patch[key] = String(fd.get(key) || '').trim();
        });

      Store.setSettings(patch);
      UI.toast('Configuración guardada.');
      render();
    });
  }

  /* ---------- Asistencia ---------- */
  function refreshAttendanceDraftUI(students) {
    const list = students || activeStudents();
    const summary = document.getElementById('att-summary');
    if (summary) summary.innerHTML = Views.attendanceSummary(list, state.attendanceDraft);
    const hint = document.getElementById('att-hint');
    if (hint) hint.innerHTML = Views.attendanceHint(list, state.attendanceDraft);
  }

  function setAttendanceStatus(studentId, status) {
    state.attendanceDraft[studentId] = status;
    state.attendanceDirty = true;
    document.querySelectorAll('[data-action="att-status"]').forEach(function (btn) {
      if (btn.dataset.student === studentId) btn.classList.toggle('active', btn.dataset.status === status);
    });
    refreshAttendanceDraftUI();
  }

  function markAllPresent() {
    const students = activeStudents();
    students.forEach(function (s) { state.attendanceDraft[s.id] = 'presente'; });
    state.attendanceDirty = true;
    document.querySelectorAll('[data-action="att-status"]').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.status === 'presente');
    });
    refreshAttendanceDraftUI(students);
    UI.toast('Todos marcados como presentes. Recuerda guardar.');
  }

  /* Para feriados o dias de clases suspendidas: marca a todo el grupo como justificado.
     Al guardar, el dia queda como suspendido y no afecta el % de asistencia. */
  function markAllJustified() {
    const students = activeStudents();
    students.forEach(function (s) { state.attendanceDraft[s.id] = 'justificado'; });
    state.attendanceDirty = true;
    document.querySelectorAll('[data-action="att-status"]').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.status === 'justificado');
    });
    refreshAttendanceDraftUI(students);
    UI.toast('Todos marcados como justificados (día suspendido: no afectará el % de asistencia). Recuerda guardar.');
  }

  function saveAttendance() {
    if (Core.isWeekend(state.attendanceDate)) {
      UI.toast('Los fines de semana no se registra asistencia.', 'error');
      return;
    }
    const students = activeStudents();
    if (!students.length) { UI.toast('No hay estudiantes activos para guardar.', 'error'); return; }
    const entries = students.map(function (s) {
      return { studentId: s.id, status: state.attendanceDraft[s.id] || 'presente' };
    });
    Store.saveAttendance(state.attendanceDate, entries);
    state.attendanceDirty = false;
    UI.toast('Asistencia del ' + Core.fmtDate(state.attendanceDate) + ' guardada (' + entries.length + ' estudiantes).');
    render();
  }

  /* ---------- Modales ---------- */
  function openStudentModal(id) {
    const student = id ? Store.getStudent(id) : null;
    if (id && !student) return;
    UI.openModal({
      title: id ? 'Editar estudiante' : 'Nuevo estudiante',
      subtitle: id ? 'Actualiza la información del estudiante.' : 'Registra un estudiante para tomarle asistencia y generar reportes.',
      body: Forms.student(student || {}),
      submitLabel: id ? 'Guardar cambios' : 'Registrar estudiante',
      onSubmit: function (fd) {
        const data = {
          name: String(fd.get('name') || '').trim(),
          grade: String(fd.get('grade') || '').trim(),
          group: String(fd.get('group') || '').trim(),
          sex: CBIT.sexKey(fd.get('sex')),
          guardian: String(fd.get('guardian') || '').trim(),
          phone: String(fd.get('phone') || '').trim(),
          status: String(fd.get('status') || 'activo'),
          notes: String(fd.get('notes') || '').trim()
        };
        if (!data.name) { UI.toast('El nombre es obligatorio.', 'error'); return false; }
        if (!data.grade) { UI.toast('El grado es obligatorio.', 'error'); return false; }
        if (!data.sex) { UI.toast('Selecciona el sexo del estudiante.', 'error'); return false; }
        Store.saveStudent(data, id);
        UI.toast(id ? 'Estudiante actualizado.' : 'Estudiante registrado.');
        render();
      }
    });
  }

  function openIncidentModal(id) {
    const incident = id ? Store.db.incidents.find(function (i) { return i.id === id; }) : null;
    if (id && !incident) return;
    UI.openModal({
      title: id ? 'Editar incidencia' : 'Registrar incidencia',
      subtitle: 'Deja constancia de las novedades y su seguimiento.',
      body: Forms.incident(incident || {}),
      submitLabel: id ? 'Guardar cambios' : 'Registrar incidencia',
      onSubmit: function (fd) {
        const data = {
          date: String(fd.get('date') || ''),
          studentId: String(fd.get('studentId') || '') || null,
          type: String(fd.get('type') || 'Otro'),
          severity: String(fd.get('severity') || 'Media'),
          description: String(fd.get('description') || '').trim(),
          followUp: String(fd.get('followUp') || '').trim()
        };
        if (!data.date) { UI.toast('La fecha es obligatoria.', 'error'); return false; }
        if (!data.description) { UI.toast('La descripción es obligatoria.', 'error'); return false; }
        Store.saveIncident(data, id);
        UI.toast(id ? 'Incidencia actualizada.' : 'Incidencia registrada.');
        render();
      }
    });
  }

  function openActivityModal(id) {
    const activity = id ? Store.getActivity(id) : null;
    if (id && !activity) return;
    if (id && typeof Cloud !== 'undefined' && Cloud.canEditActivity && !Cloud.canEditActivity(activity)) {
      UI.toast('Solo el director o quien creó la actividad puede modificarla.', 'error');
      return;
    }
    UI.openModal({
      wide: true,
      title: id ? 'Editar actividad' : 'Nueva actividad CBIT',
      subtitle: 'Registra la actividad y sus participantes para el Reporte de Actividades.',
      body: Forms.activity(activity || { mode: 'students' }),
      submitLabel: id ? 'Guardar cambios' : 'Registrar actividad',
      onSubmit: function (fd) {
        const name = String(fd.get('name') || '').trim();
        const startDate = String(fd.get('startDate') || '');
        let endDate = String(fd.get('endDate') || '') || startDate;
        const reportMonth = String(fd.get('reportMonth') || '') || startDate.slice(0, 7);
        if (!name) { UI.toast('El nombre de la actividad es obligatorio.', 'error'); return false; }
        if (!startDate) { UI.toast('La fecha de inicio es obligatoria.', 'error'); return false; }
        if (!reportMonth) { UI.toast('Indica el mes del reporte.', 'error'); return false; }
        if (endDate < startDate) { UI.toast('La fecha de cierre no puede ser anterior al inicio.', 'error'); return false; }

        const mode = String(fd.get('mode') || 'students');
        let counts = CBIT.emptyCounts();
        let studentIds = [];
        if (mode === 'students') {
          studentIds = fd.getAll('student').map(String);
          const students = studentIds.map(function (sid) { return Store.getStudent(sid); }).filter(Boolean);
          counts = CBIT.countsFromStudents(students);
        } else {
          CBIT.STUDENT_KEYS.forEach(function (key) {
            counts[key] = Math.max(0, parseInt(fd.get('count_' + key), 10) || 0);
          });
        }
        CBIT.EXTERNAL_KEYS.forEach(function (key) {
          counts[key] = Math.max(0, parseInt(fd.get('count_' + key), 10) || 0);
        });

        Store.saveActivity({
          name: name,
          startDate: startDate,
          endDate: endDate,
          reportMonth: reportMonth,
          modality: String(fd.get('modality') || ''),
          accreditation: String(fd.get('accreditation') || ''),
          type: String(fd.get('type') || ''),
          tutors: String(fd.get('tutors') || '').trim(),
          mode: mode,
          studentIds: studentIds,
          counts: counts
        }, id);

        state.activityMonth = reportMonth;
        UI.toast(id ? 'Actividad actualizada.' : 'Actividad registrada.');
        render();
      }
    });

    const form = document.getElementById('modal-form');
    if (form) bindActivityForm(form);
  }

  function bindActivityForm(form) {
    const modeSelect = form.querySelector('[name="mode"]');
    const syncPanels = function () {
      const mode = modeSelect ? modeSelect.value : 'students';
      form.querySelectorAll('[data-mode-panel]').forEach(function (panel) {
        panel.style.display = panel.getAttribute('data-mode-panel') === mode ? '' : 'none';
      });
      updateActivityPreview(form);
    };
    form.addEventListener('input', function (e) {
      const target = e.target;
      if (!target || !target.name) return;
      if (target.name === 'student' || target.name.indexOf('count_') === 0) updateActivityPreview(form);
    });
    form.addEventListener('change', function (e) {
      const target = e.target;
      if (!target) return;
      if (target.name === 'mode') syncPanels();
      else if (target.name === 'student' || target.name.indexOf('count_') === 0) updateActivityPreview(form);
    });
    const filter = form.querySelector('#activity-student-filter');
    if (filter) {
      filter.addEventListener('input', function () {
        const query = filter.value.trim().toLowerCase();
        form.querySelectorAll('.check-item').forEach(function (item) {
          const name = item.getAttribute('data-name') || '';
          item.style.display = !query || name.indexOf(query) !== -1 ? '' : 'none';
        });
      });
    }
    syncPanels();
  }

  function activityCountsFromForm(form) {
    const mode = form.querySelector('[name="mode"]') ? form.querySelector('[name="mode"]').value : 'students';
    const counts = CBIT.emptyCounts();
    if (mode === 'students') {
      form.querySelectorAll('input[name="student"]:checked').forEach(function (cb) {
        const student = Store.getStudent(cb.value);
        const category = CBIT.studentCategory(student);
        if (category) counts[category] += 1;
      });
    } else {
      CBIT.STUDENT_KEYS.forEach(function (key) {
        const input = form.querySelector('[name="count_' + key + '"]');
        counts[key] = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
      });
    }
    CBIT.EXTERNAL_KEYS.forEach(function (key) {
      const input = form.querySelector('[name="count_' + key + '"]');
      counts[key] = input ? Math.max(0, parseInt(input.value, 10) || 0) : 0;
    });
    return counts;
  }

  function updateActivityPreview(form) {
    const target = form.querySelector('#activity-total-preview');
    if (!target) return;
    const counts = activityCountsFromForm(form);
    const split = CBIT.sexTotals(counts);
    target.textContent = 'Total: ' + CBIT.total(counts) + ' participantes · ' + split.F + ' F · ' + split.M + ' M';
  }

  function prefillActivity() {
    const form = document.getElementById('modal-form');
    if (!form) return;
    const dateInput = form.querySelector('[name="startDate"]');
    const date = dateInput ? dateInput.value : '';
    if (!date) { UI.toast('Indica la fecha de inicio para cargar la asistencia.', 'error'); return; }
    const present = new Set();
    Store.db.attendance.forEach(function (a) {
      if (a.date === date && (a.status === 'presente' || a.status === 'tarde')) present.add(a.studentId);
    });
    if (!present.size) {
      UI.toast('No hay asistencia registrada para el ' + Core.fmtDate(date) + '.', 'error');
      return;
    }
    form.querySelectorAll('input[name="student"]').forEach(function (cb) {
      cb.checked = present.has(cb.value);
    });
    const mode = form.querySelector('[name="mode"]');
    if (mode && mode.value !== 'students') {
      mode.value = 'students';
      mode.dispatchEvent(new Event('change', { bubbles: true }));
    }
    updateActivityPreview(form);
    UI.toast('Asistencia del ' + Core.fmtDate(date) + ' cargada (' + present.size + ' estudiantes).');
  }

  function deleteActivity(id) {
    const activity = Store.getActivity(id);
    if (!activity) return;
    if (!UI.confirmar('¿Eliminar la actividad "' + activity.name + '"?\n\nDejará de aparecer en el Reporte de Actividades.')) return;
    Store.deleteActivity(id);
    UI.toast('Actividad eliminada.');
    render();
  }

  function deleteStudent(id) {
    const student = Store.getStudent(id);
    if (!student) return;
    if (!UI.confirmar('¿Eliminar a ' + student.name + '?\n\nSe eliminará también su asistencia registrada. Las incidencias se conservarán sin estudiante asignado.')) return;
    Store.deleteStudent(id);
    UI.toast('Estudiante eliminado.');
    render();
  }

  function deleteIncident(id) {
    if (!UI.confirmar('¿Eliminar esta incidencia? Esta acción no se puede deshacer.')) return;
    Store.deleteIncident(id);
    UI.toast('Incidencia eliminada.');
    render();
  }

  /* ---------- Acciones globales ---------- */
  function handleAction(action, el) {
    if (DIRECTOR_ONLY_ACTIONS.indexOf(action) !== -1 && !requireDirector()) {
      const menu = document.getElementById('settings-menu');
      if (menu) menu.open = false;
      return;
    }
    switch (action) {
      case 'menu':
        document.body.classList.toggle('nav-open');
        return;
      case 'new-student': openStudentModal(); return;
      case 'edit-student': openStudentModal(el.dataset.id); return;
      case 'delete-student': deleteStudent(el.dataset.id); return;
      case 'new-incident': openIncidentModal(); return;
      case 'edit-incident': openIncidentModal(el.dataset.id); return;
      case 'delete-incident': deleteIncident(el.dataset.id); return;
      case 'new-activity': openActivityModal(); return;
      case 'edit-activity': openActivityModal(el.dataset.id); return;
      case 'delete-activity': {
        const act = Store.getActivity(el.dataset.id);
        if (act && typeof Cloud !== 'undefined' && Cloud.canEditActivity && !Cloud.canEditActivity(act)) {
          UI.toast('Solo el director o quien creó la actividad puede eliminarla.', 'error');
          return;
        }
        deleteActivity(el.dataset.id);
        return;
      }
      case 'prefill-activity': prefillActivity(); return;
      case 'att-status': setAttendanceStatus(el.dataset.student, el.dataset.status); return;
      case 'all-present': markAllPresent(); return;
      case 'all-justified': markAllJustified(); return;
      case 'attendance-goto': state.attendanceDate = el.dataset.date || state.attendanceDate; render(); return;
      case 'save-attendance': saveAttendance(); return;
      case 'report-tab': state.reportTab = el.dataset.tab || 'resumen'; render(); return;
      case 'print-report': window.print(); return;
      case 'open-settings': {
        const menu = document.getElementById('settings-menu');
        if (menu) menu.open = false;
        state.settingsTab = el.dataset.tab || 'escuela';
        if (getRoute() === 'configuracion') render();
        else location.hash = '#/configuracion';
        return;
      }
      case 'settings-tab':
        state.settingsTab = el.dataset.tab || 'escuela';
        render();
        return;

      case 'export-students':
        Exports.exportStudents(filteredStudents());
        UI.toast('Excel de estudiantes generado.');
        return;
      case 'export-incidents':
        Exports.exportIncidents(filteredIncidents(), state.incidentMonth);
        UI.toast('Excel de incidencias generado.');
        return;
      case 'export-cbit': {
        const activities = activitiesOfMonth(state.activityMonth);
        if (!activities.length) { UI.toast('No hay actividades en el mes seleccionado.', 'error'); return; }
        Exports.exportCbitReport(activities, state.activityMonth);
        UI.toast('Reporte de Actividades CBIT generado.');
        return;
      }
      case 'seed-activities':
        Store.loadDemoActivities();
        state.activityMonth = '';
        UI.toast('Actividades de ejemplo de noviembre 2026 cargadas.');
        render();
        return;
      case 'export-attendance': {
        const report = Core.computeReport(state.attendanceDate.slice(0, 7), scopeGrade(state.attendanceGrade));
        Exports.exportAttendance(report);
        UI.toast('Excel de asistencia generado.');
        return;
      }
      case 'export-report': {
        const report = Core.computeReport(state.reportMonth, scopeGrade(state.reportGrade));
        Exports.exportReport(report);
        UI.toast('Reporte mensual generado en Excel.');
        return;
      }
      case 'export-all':
        Exports.exportAll();
        UI.toast('Respaldo completo exportado a Excel.');
        return;
      case 'backup-json':
        downloadText('respaldo_' + Core.fileBase() + '_' + Core.todayISO() + '.json', Store.backupJSON(), 'application/json;charset=utf-8');
        UI.toast('Respaldo descargado.');
        return;
      case 'import-json': {
        const input = document.getElementById('import-file');
        if (input) input.click();
        return;
      }
      case 'demo-data': loadDemo(); return;
      case 'reset-data': resetData(); return;

      /* ---------- Nube ---------- */
      case 'cloud-sync': syncNowManual(); return;
      case 'cloud-retry-failed': retryFailedManual(); return;
      case 'cloud-discard-failed':
        if (!UI.confirmar('¿Omitir los cambios que el servidor rechazó?\n\nLos datos locales no se borran; solo se dejan de intentar subir esos cambios.')) return;
        Sync.discardFailed();
        UI.toast('Cambios rechazados omitidos.');
        refreshCloudPane();
        return;
      case 'cloud-upload-local':
        if (!requireDirector()) return;
        uploadLocalData();
        return;
      case 'cloud-discard-local':
        if (!requireDirector()) return;
        discardLocalCopy();
        return;
      case 'cloud-signout': logout(); return;
      case 'cloud-clear-config': disconnectCloud(); return;
      case 'cloud-new-user': CloudUI.openNewUserModal(); return;
      case 'cloud-edit-user': CloudUI.openUserModal(el.dataset.id); return;
      default: return;
    }
  }

  /* ---------- Nube: acciones ---------- */
  function syncResultMessage(res) {
    if (!res) return 'No se pudo sincronizar.';
    if (res.ok) {
      const parts = [];
      if (res.pushed) parts.push(res.pushed + ' ' + Core.plural(res.pushed, 'cambio subido', 'cambios subidos'));
      if (res.applied) parts.push('datos nuevos recibidos');
      if (res.failed) parts.push(res.failed + ' con error');
      if (!parts.length) return res.pending ? 'Sincronización parcial: quedan cambios pendientes.' : 'Todo está sincronizado.';
      return 'Sincronizado: ' + parts.join(', ') + '.';
    }
    if (res.offline) return 'Sin conexión. Los cambios quedan guardados y se subirán al reconectar.';
    if (res.auth) return 'Tu sesión venció. Inicia sesión nuevamente.';
    return 'No se pudo sincronizar: ' + (res.error || 'error de conexión');
  }

  function handleSyncResult(res, silent) {
    if (!res) return;
    if (!silent) {
      UI.toast(syncResultMessage(res), res.ok ? 'success' : 'error');
    }
    if (getRoute() === 'configuracion' && state.settingsTab === 'nube') refreshCloudPane();
    else if (!silent) safeAutoRender();
  }

  function syncNowManual() {
    if (typeof Sync === 'undefined' || !Sync.active()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      UI.toast('Sin conexión. Los cambios quedan guardados y se subirán al reconectar.', 'error');
      return;
    }
    UI.toast('Sincronizando…', 'info');
    Sync.syncNow('manual').then(function (res) { handleSyncResult(res, false); });
  }

  function retryFailedManual() {
    if (!Sync.active()) return;
    UI.toast('Reintentando cambios fallidos…', 'info');
    Sync.retryFailed().then(function (res) { handleSyncResult(res, false); });
  }

  function uploadLocalData() {
    if (!Sync.active()) return;
    const c = Store.dataCounts();
    if (!c.students && !c.attendance && !c.incidents && !c.activities) {
      UI.toast('No hay datos locales para subir.', 'error');
      return;
    }
    const msg = '¿Subir los datos de este equipo a la nube?\n\n' +
      c.students + ' estudiantes, ' + c.attendance + ' asistencias, ' + c.incidents + ' incidencias y ' + c.activities + ' actividades.\n\n' +
      'Se agregan o actualizan por identificador; la información que ya exista en la nube con otros identificadores se conserva.';
    if (!UI.confirmar(msg)) return;
    UI.toast('Subiendo datos locales…', 'info');
    Sync.uploadLocalAll().then(function (res) { handleSyncResult(res, false); });
  }

  function discardLocalCopy() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      UI.toast('Necesitas conexión a internet para descargar los datos de la nube. Inténtalo cuando vuelva la conexión.', 'error');
      return;
    }
    const c = Store.dataCounts();
    const msg = '¿Descartar la copia local de ' + c.students + ' estudiantes, ' + c.attendance + ' asistencias, ' + c.incidents + ' incidencias y ' + c.activities + ' actividades de este equipo y usar solo los datos de la nube?\n\n' +
      'No se borra nada en la nube. Esta acción no se puede deshacer en este equipo.';
    if (!UI.confirmar(msg)) return;
    UI.toast('Descargando los datos de la nube…', 'info');
    Sync.discardLocalCopy().then(function (res) { handleSyncResult(res, false); });
  }

  function loadDemo() {
    const extra = Sync.active() ? '\n\nCon el modo nube activo, el cambio también se aplicará en los demás equipos al sincronizar.' : '';
    if (!UI.confirmar('Se reemplazarán los datos actuales por datos de ejemplo (estudiantes, asistencia, actividades CBIT e incidencias). ¿Deseas continuar?' + extra)) return;
    Store.loadDemo();
    const now = new Date();
    if (now.getDate() < 10) {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 15);
      state.reportMonth = Core.monthOf(prev);
      state.incidentMonth = Core.monthOf(prev);
    }
    state.activityMonth = '';
    UI.toast('Datos de ejemplo cargados. Explora Inicio, Actividades y Reportes.');
    render();
  }

  function resetData() {
    const extra = Sync.active() ? ' También se borrarán en la nube y en los demás equipos al sincronizar.' : '';
    if (!UI.confirmar('¿Borrar TODOS los datos de la aplicación?\n\nSe eliminarán estudiantes, asistencia, actividades e incidencias.' + extra + ' Esta acción no se puede deshacer.')) return;
    if (!UI.confirmar('Confirma nuevamente: se perderá toda la información registrada. ¿Continuar?')) return;
    Store.reset();
    UI.toast('Todos los datos fueron eliminados.');
    render();
  }

  /* ---------- Sesión (modo nube) ---------- */
  function ensureHash() {
    const raw = String(location.hash || '').replace(/^#\/?/, '');
    if (!location.hash || ROUTES.indexOf(raw) === -1) {
      try { history.replaceState(null, '', '#/inicio'); } catch (e) { location.hash = '#/inicio'; }
    }
  }

  function startLocalApp() {
    appActive = true;
    currentUid = null;
    Store.switchNamespace(null);
    ensureHash();
    render();
  }

  function startCloudSession() {
    const uid = Cloud.uid();
    if (!uid) { showAuthFor({ status: 'login' }); return; }
    /* Solo el director hereda los datos del modo local anterior de este equipo. */
    const adopted = Store.switchNamespace(uid, { adoptLegacy: Cloud.isDirector() });
    currentUid = uid;
    appActive = true;
    lastRoute = null;
    CloudUI.hideAuth();
    ensureHash();
    if (typeof Sync !== 'undefined' && Sync.active()) {
      Sync.init();
      if (adopted) Sync.markMigrationPending();
      render();
      Sync.start().then(function (res) { handleSyncResult(res, true); });
    } else {
      render();
    }
    if (adopted) {
      UI.toast('Se cargaron los datos locales de este equipo. Revísalos en Configuración → Nube y usuarios.', 'info');
    }
  }

  function showAuthFor(result) {
    appActive = false;
    lastRoute = null;
    CloudUI.showAuth({
      mode: result && result.status === 'recovery' ? 'recovery' : 'login',
      message: (result && result.message) || '',
      onLoggedIn: function () { startCloudSession(); }
    });
  }

  function enterFromBoot(result) {
    if (!result || result.status === 'local') { startLocalApp(); return; }
    if (result.status === 'ready') { startCloudSession(); return; }
    showAuthFor(result);
  }

  async function logout() {
    if (typeof Cloud === 'undefined' || !Cloud.enabled()) return;
    const pend = Sync.active() ? Sync.pendingCount() : 0;
    const msg = pend > 0
      ? 'Tienes ' + pend + ' cambio' + (pend === 1 ? '' : 's') + ' sin sincronizar. Se conservarán en este equipo y se subirán cuando vuelvas a iniciar sesión con conexión.\n\n¿Cerrar sesión de todas formas?'
      : '¿Cerrar sesión?';
    if (!UI.confirmar(msg)) return;
    if (pend > 0 && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      try { await Sync.syncNow('logout'); } catch (e) { /* seguimos cerrando */ }
    }
    appActive = false;
    currentUid = null;
    lastRoute = null;
    UI.closeModal();
    Sync.stop();
    Sync.reset();
    try { await Cloud.signOut(); } catch (e) { /* nada */ }
    Store.switchNamespace(null);
    Cloud.boot().then(showAuthFor).catch(function () { showAuthFor({ status: 'login' }); });
  }

  async function disconnectCloud() {
    if (typeof Cloud === 'undefined' || !Cloud.enabled()) return;
    if (!UI.confirmar('¿Desconectar este equipo de Supabase?\n\nSe cerrará la sesión y la aplicación volverá al modo local (solo este equipo). La información de la nube no se borra; los datos locales de este navegador tampoco.')) return;
    const pend = Sync.active() ? Sync.pendingCount() : 0;
    if (pend > 0 && !UI.confirmar('Hay ' + pend + ' cambio(s) sin sincronizar. Si desconectas ahora no se subirán a la nube. ¿Continuar?')) return;
    appActive = false;
    currentUid = null;
    UI.closeModal();
    try { await Cloud.signOut(); } catch (e) { /* nada */ }
    Sync.stop();
    Sync.reset();
    Store.switchNamespace(null);
    Cloud.clearConfig();
    location.reload();
  }

  function handleExpired() {
    if (!appActive) return;
    appActive = false;
    currentUid = null;
    lastRoute = null;
    UI.closeModal();
    Sync.stop();
    Sync.reset();
    Store.switchNamespace(null);
    Cloud.boot().then(function (result) {
      showAuthFor({ status: 'login', message: (result && result.message) || 'Tu sesión venció. Inicia sesión nuevamente.' });
    }).catch(function () {
      showAuthFor({ status: 'login', message: 'Tu sesión venció. Inicia sesión nuevamente.' });
    });
  }

  function handleProfileChanged() {
    if (!appActive || !Cloud.enabled()) return;
    const uid = Cloud.uid();
    if (!uid) return;
    if (currentUid !== uid) { startCloudSession(); return; }
    /* Al director le pudieron cambiar el rol o el grado: reajustamos el ámbito. */
    Sync.init();
    render();
    Sync.schedule(200);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    const register = function () {
      navigator.serviceWorker.register('sw.js').catch(function (err) {
        console.warn('No se pudo registrar el service worker:', err);
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register);
  }

  /* ---------- Eventos ---------- */
  document.addEventListener('click', function (e) {
    const menu = document.getElementById('settings-menu');
    if (menu && menu.open && !menu.contains(e.target)) menu.open = false;

    const navLink = e.target.closest('.nav-link');
    if (navLink) document.body.classList.remove('nav-open');

    const el = e.target.closest('[data-action]');
    if (!el) return;
    e.preventDefault();
    handleAction(el.dataset.action, el);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      const menu = document.getElementById('settings-menu');
      if (menu) menu.open = false;
      UI.closeModal();
    }
  });

  document.addEventListener('change', function (e) {
    if (!e.target || e.target.id !== 'import-file') return;
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        Store.importJSON(String(reader.result));
        state.activityMonth = '';
        UI.toast(Sync.active() ? 'Respaldo restaurado. Se sincronizará con la nube.' : 'Respaldo restaurado correctamente.');
        render();
      } catch (err) {
        UI.toast('No se pudo restaurar el respaldo: ' + err.message, 'error');
      }
    };
    reader.onerror = function () { UI.toast('No se pudo leer el archivo.', 'error'); };
    reader.readAsText(file);
    e.target.value = '';
  });

  window.addEventListener('hashchange', render);

  /* ---------- Inicio ---------- */
  function init() {
    updateBrand();
    const dateChip = document.getElementById('topbar-date');
    if (dateChip) dateChip.textContent = Core.todayLong();
    if (!Store.persistenceOK()) {
      UI.toast('Este navegador bloquea el almacenamiento local. Los cambios podrían no guardarse.', 'error');
    }
    if (!handlersBound) {
      handlersBound = true;
      registerServiceWorker();
      if (typeof Cloud !== 'undefined' && Cloud.onChange) {
        Cloud.onChange('expired', handleExpired);
        Cloud.onChange('profile', handleProfileChanged);
      }
      if (typeof Sync !== 'undefined') {
        Sync.on('status', function () { CloudUI.updateChrome(); });
        Sync.on('failed', function () { CloudUI.updateChrome(); });
        Sync.on('data', safeAutoRender);
      }
    }
    Cloud.boot().then(enterFromBoot).catch(function (err) {
      showAuthFor({ status: 'login', message: (err && err.message) || 'No se pudo iniciar la aplicación.' });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
