/* Utilidades generales y calculo del reporte mensual. */
const Core = (function () {
  'use strict';

  const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const STATUS = {
    presente: { label: 'Presente', short: 'P' },
    tarde: { label: 'Tarde', short: 'T' },
    ausente: { label: 'Ausente', short: 'A' },
    justificado: { label: 'Justificado', short: 'J' }
  };
  const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

  function pad(n) { return String(n).padStart(2, '0'); }

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function monthOf(date) {
    const d = date instanceof Date ? date : new Date(date);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1);
  }

  function monthLabel(ym) {
    if (!ym) return '';
    const parts = ym.split('-');
    return MONTHS[Number(parts[1]) - 1] + ' ' + parts[0];
  }

  function monthLabelCap(ym) {
    const label = monthLabel(ym);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const p = iso.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function dateLine(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'T12:00:00');
    return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()] + ' de ' + d.getFullYear();
  }

  function weekdayShort(iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    return WEEKDAYS_SHORT[d.getDay()];
  }

  function weekdayLong(iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    return WEEKDAYS[d.getDay()];
  }

  function isWeekend(iso) {
    const d = new Date(iso + 'T12:00:00');
    return d.getDay() === 0 || d.getDay() === 6;
  }

  function isoFromDate(d) {
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* Devuelve el dia habil mas cercano. Si la fecha ya es habil devuelve la misma;
     si es sabado o domingo se mueve hacia atras (dir -1) o adelante (dir 1). */
  function schoolDayFrom(iso, dir) {
    const d = new Date(iso + 'T12:00:00');
    const step = dir < 0 ? -1 : 1;
    while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + step);
    return isoFromDate(d);
  }

  function isSchoolDay(iso) { return !isWeekend(iso); }

  function dayNumber(iso) { return iso ? Number(iso.slice(8, 10)) : ''; }

  function nowLabel() {
    const d = new Date();
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function todayLong() {
    return dateLine(todayISO());
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pct(value) {
    const n = Number(value) || 0;
    return (n * 100).toFixed(1) + '%';
  }

  function pctNumber(value) { return Number(((Number(value) || 0) * 100).toFixed(1)); }

  function plural(n, one, many) { return Number(n) === 1 ? one : many; }

  function initials(name) {
    const parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function avatarClass(name) {
    const s = String(name || '');
    let hash = 0;
    for (let i = 0; i < s.length; i++) hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
    return 'av-' + (hash % 6);
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Buenos días';
    if (h < 19) return 'Buenas tardes';
    return 'Buenas noches';
  }

  function fileBase() {
    const name = (Store.db.settings.schoolName || 'Escuela').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return name.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Escuela';
  }

  function fullName(student) {
    if (!student) return '—';
    return student.name + (student.group ? ' · ' + student.grade + ' ' + student.group : ' · ' + student.grade);
  }

  function resolveStudentName(record) {
    if (!record) return '—';
    const s = record.studentId ? Store.getStudent(record.studentId) : null;
    if (s) return s.name;
    return record.studentName || 'Sin asignar';
  }

  function resolveStudent(record) {
    return record && record.studentId ? Store.getStudent(record.studentId) : null;
  }

  function sortStudents(list) {
    const order = Store.db.settings.grades;
    return list.slice().sort(function (a, b) {
      const ia = order.indexOf(a.grade), ib = order.indexOf(b.grade);
      const ga = ia === -1 ? 999 : ia, gb = ib === -1 ? 999 : ib;
      if (ga !== gb) return ga - gb;
      if (a.grade !== b.grade) return collator.compare(a.grade, b.grade);
      if ((a.group || '') !== (b.group || '')) return collator.compare(a.group || '', b.group || '');
      return collator.compare(a.name, b.name);
    });
  }

  function round(value, decimals) {
    const f = Math.pow(10, decimals || 0);
    return Math.round((Number(value) || 0) * f) / f;
  }

  /* ---------- Reporte mensual ---------- */
  function computeReport(month, grade) {
    const db = Store.db;
    const active = db.students.filter(s => s.status === 'activo');
    const scope = active.filter(s => !grade || s.grade === grade);
    const ids = new Set(scope.map(s => s.id));

    const att = db.attendance.filter(a => a.date.startsWith(month) && ids.has(a.studentId) && !isWeekend(a.date));
    const incs = db.incidents.filter(i => i.date.startsWith(month) && (!grade || (i.studentId && ids.has(i.studentId))));

    const totals = { present: 0, late: 0, absent: 0, justified: 0, total: 0 };
    const dayMap = new Map();
    const studentStats = new Map();
    const gradeOfStudent = new Map();

    function ensureDay(date) {
      if (!dayMap.has(date)) {
        dayMap.set(date, { date: date, present: 0, late: 0, absent: 0, justified: 0, total: 0, suspendedRecords: 0, incidents: 0 });
      }
      return dayMap.get(date);
    }

    scope.forEach(function (s) {
      gradeOfStudent.set(s.id, s.grade);
      studentStats.set(s.id, { student: s, present: 0, late: 0, absent: 0, justified: 0, total: 0, suspended: 0, effective: 0, pct: 0 });
    });

    att.forEach(function (a) {
      const day = ensureDay(a.date);
      const stat = studentStats.get(a.studentId);
      const key = a.status === 'presente' ? 'present' : a.status === 'tarde' ? 'late' : a.status === 'ausente' ? 'absent' : 'justified';
      if (day[key] !== undefined) day[key]++;
      day.total++;
      if (stat) {
        stat[key]++;
        stat.total++;
      }
      totals[key]++;
      totals.total++;
    });

    incs.forEach(function (i) { ensureDay(i.date).incidents++; });

    /* Dias suspendidos por grado: todos los registros de ese grado en esa fecha estan
       justificados (feriado o suspension de clases). Sus registros no se cuentan en el
       porcentaje de asistencia. Se evalua por grado para que el resultado sea el mismo
       en el reporte general, en el del grado y en el de cada estudiante. */
    const gradeDayAgg = new Map();
    att.forEach(function (a) {
      const g = gradeOfStudent.get(a.studentId);
      const gkey = a.date + '|' + g;
      if (!gradeDayAgg.has(gkey)) gradeDayAgg.set(gkey, { date: a.date, grade: g, total: 0, justified: 0 });
      const gd = gradeDayAgg.get(gkey);
      gd.total++;
      if (a.status === 'justificado') gd.justified++;
    });
    const suspendedByGrade = new Map();
    gradeDayAgg.forEach(function (gd) {
      if (gd.total > 0 && gd.justified === gd.total) {
        if (!suspendedByGrade.has(gd.grade)) suspendedByGrade.set(gd.grade, new Set());
        suspendedByGrade.get(gd.grade).add(gd.date);
      }
    });
    function isSuspendedRecord(a) {
      const set = suspendedByGrade.get(gradeOfStudent.get(a.studentId));
      return !!(set && set.has(a.date));
    }

    /* Justificados en dias suspendidos: se excluyen del % de asistencia. */
    let suspendedRecords = 0;
    att.forEach(function (a) {
      if (!isSuspendedRecord(a)) return;
      const day = dayMap.get(a.date);
      if (day) day.suspendedRecords++;
      const stat = studentStats.get(a.studentId);
      if (stat) stat.suspended++;
      suspendedRecords++;
    });

    const days = Array.from(dayMap.values()).filter(d => (d.total > 0 || d.incidents > 0) && !isWeekend(d.date))
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

    days.forEach(function (d) {
      d.attended = d.present + d.late;
      d.effective = d.total - d.suspendedRecords;
      /* El dia completo se muestra como Suspendido si todos sus registros pertenecen a
         dias suspendidos (todos los estudiantes justificados). */
      d.suspended = d.total > 0 && d.effective === 0;
      d.pct = d.suspended ? 0 : (d.effective ? d.attended / d.effective : 0);
    });

    const suspendedDates = new Set(days.filter(function (d) { return d.suspended; }).map(function (d) { return d.date; }));

    const byStudent = Array.from(studentStats.values());
    byStudent.forEach(function (s) {
      s.attended = s.present + s.late;
      s.effective = s.total - s.suspended;
      s.pct = s.effective ? s.attended / s.effective : 0;
    });
    byStudent.sort(function (a, b) {
      const sa = a.student, sb = b.student;
      const order = Store.db.settings.grades;
      const ga = order.indexOf(sa.grade), gb = order.indexOf(sb.grade);
      if (ga !== gb) return ga - gb;
      if (sa.grade !== sb.grade) return collator.compare(sa.grade, sb.grade);
      if ((sa.group || '') !== (sb.group || '')) return collator.compare(sa.group || '', sb.group || '');
      return collator.compare(sa.name, sb.name);
    });

    /* por grado */
    const gradeNames = [];
    const addGrade = function (g) { if (g && gradeNames.indexOf(g) === -1) gradeNames.push(g); };
    db.settings.grades.forEach(function (g) { if (scope.some(s => s.grade === g)) addGrade(g); });
    scope.forEach(function (s) { addGrade(s.grade); });

    const byGrade = gradeNames.map(function (g) {
      const list = scope.filter(s => s.grade === g);
      const gids = new Set(list.map(s => s.id));
      const gatt = att.filter(a => gids.has(a.studentId));
      const gsum = { present: 0, late: 0, absent: 0, justified: 0, total: 0, suspended: 0 };
      gatt.forEach(function (a) {
        const key = a.status === 'presente' ? 'present' : a.status === 'tarde' ? 'late' : a.status === 'ausente' ? 'absent' : 'justified';
        if (gsum[key] !== undefined) gsum[key]++;
        gsum.total++;
        if (isSuspendedRecord(a)) gsum.suspended++;
      });
      const gEffective = gsum.total - gsum.suspended;
      const gSuspDays = suspendedByGrade.get(g) ? suspendedByGrade.get(g).size : 0;
      return {
        grade: g, students: list.length, present: gsum.present, late: gsum.late,
        absent: gsum.absent, justified: gsum.justified, total: gsum.total,
        suspended: gsum.suspended, suspendedDays: gSuspDays,
        effective: gEffective,
        pct: gEffective ? (gsum.present + gsum.late) / gEffective : 0
      };
    });

    /* agrupaciones */
    function groupIncidents(key) {
      const map = new Map();
      incs.forEach(function (i) {
        const label = i[key] || 'Sin definir';
        if (!map.has(label)) map.set(label, { label: label, count: 0 });
        map.get(label).count++;
      });
      return Array.from(map.values()).sort(function (a, b) { return b.count - a.count; });
    }

    const daysRecorded = new Set(att.map(a => a.date)).size;
    const effectiveTotal = totals.total - suspendedRecords;

    return {
      month: month,
      grade: grade || '',
      students: scope,
      studentCount: scope.length,
      days: days,
      daysRecorded: daysRecorded,
      suspendedDays: suspendedDates.size,
      totals: {
        present: totals.present, late: totals.late, absent: totals.absent,
        justified: totals.justified, total: totals.total,
        suspended: suspendedRecords,
        effective: effectiveTotal,
        pct: effectiveTotal ? (totals.present + totals.late) / effectiveTotal : 0,
        attended: totals.present + totals.late
      },
      byStudent: byStudent,
      byGrade: byGrade,
      incidents: incs.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; }),
      incidentCount: incs.length,
      byIncidentType: groupIncidents('type'),
      bySeverity: groupIncidents('severity'),
      lowAttendance: byStudent.filter(s => s.effective >= 3 && s.pct < 0.8)
        .sort(function (a, b) { return a.pct - b.pct; })
        .slice(0, 6)
    };
  }

  /* Resumen historico por mes (para exportar todo) */
  function summarizeByMonth() {
    const db = Store.db;
    const map = new Map();
    function ensure(ym) {
      if (!map.has(ym)) map.set(ym, { month: ym, records: 0, attended: 0, suspended: 0, incidents: 0 });
      return map.get(ym);
    }
    /* Dias suspendidos por grado: todos los registros de ese grado en esa fecha estan
       justificados. No afectan el % de asistencia. */
    const gradeOfStudent = new Map();
    db.students.forEach(function (s) { gradeOfStudent.set(s.id, s.grade); });
    const dayAgg = new Map();
    db.attendance.forEach(function (a) {
      if (isWeekend(a.date)) return;
      const g = gradeOfStudent.get(a.studentId);
      if (g === undefined) return;
      const gkey = a.date + '|' + g;
      if (!dayAgg.has(gkey)) dayAgg.set(gkey, { date: a.date, grade: g, total: 0, justified: 0 });
      const d = dayAgg.get(gkey);
      d.total++;
      if (a.status === 'justificado') d.justified++;
    });
    const suspendedByGrade = new Map();
    dayAgg.forEach(function (d) {
      if (d.total > 0 && d.justified === d.total) {
        if (!suspendedByGrade.has(d.grade)) suspendedByGrade.set(d.grade, new Set());
        suspendedByGrade.get(d.grade).add(d.date);
      }
    });
    function isSuspendedRecord(a) {
      const set = suspendedByGrade.get(gradeOfStudent.get(a.studentId));
      return !!(set && set.has(a.date));
    }
    db.attendance.forEach(function (a) {
      if (isWeekend(a.date)) return;
      const m = ensure(a.date.slice(0, 7));
      m.records++;
      if (isSuspendedRecord(a)) m.suspended++;
      if (a.status === 'presente' || a.status === 'tarde') m.attended++;
    });
    db.incidents.forEach(function (i) { ensure(i.date.slice(0, 7)).incidents++; });
    return Array.from(map.values())
      .sort(function (a, b) { return a.month < b.month ? -1 : 1; })
      .map(function (m) {
        m.effective = m.records - m.suspended;
        m.pct = m.effective ? m.attended / m.effective : 0;
        return m;
      });
  }

  return {
    MONTHS: MONTHS,
    WEEKDAYS: WEEKDAYS,
    WEEKDAYS_SHORT: WEEKDAYS_SHORT,
    STATUS: STATUS,
    pad: pad,
    todayISO: todayISO,
    monthOf: monthOf,
    monthLabel: monthLabel,
    monthLabelCap: monthLabelCap,
    fmtDate: fmtDate,
    dateLine: dateLine,
    weekdayShort: weekdayShort,
    weekdayLong: weekdayLong,
    isWeekend: isWeekend,
    isSchoolDay: isSchoolDay,
    schoolDayFrom: schoolDayFrom,
    isoFromDate: isoFromDate,
    dayNumber: dayNumber,
    nowLabel: nowLabel,
    todayLong: todayLong,
    esc: esc,
    pct: pct,
    pctNumber: pctNumber,
    plural: plural,
    initials: initials,
    avatarClass: avatarClass,
    greeting: greeting,
    fileBase: fileBase,
    fullName: fullName,
    resolveStudentName: resolveStudentName,
    resolveStudent: resolveStudent,
    sortStudents: sortStudents,
    round: round,
    computeReport: computeReport,
    summarizeByMonth: summarizeByMonth
  };
})();
