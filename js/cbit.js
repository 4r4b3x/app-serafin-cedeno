/* Constantes y calculos del Reporte de Actividades CBIT. */
const CBIT = (function () {
  'use strict';

  const STUDENT_GRADES = [
    { key: 'pre', label: 'Inicial (Preescolar)', test: /^(pre|ini)/i },
    { key: 'p1', label: '1°', test: /^1\b/ },
    { key: 'p2', label: '2°', test: /^2\b/ },
    { key: 'p3', label: '3°', test: /^3\b/ },
    { key: 'p4', label: '4°', test: /^4\b/ },
    { key: 'p5', label: '5°', test: /^5\b/ },
    { key: 'p6', label: '6°', test: /^6\b/ }
  ];

  const EXTERNAL_ROWS = [
    { label: 'Técnicos', keys: ['tecF', 'tecM'] },
    { label: 'Docentes', keys: ['docF', 'docM'] },
    { label: 'Misiones · Sociales', keys: ['comSocialF', 'comSocialM'] },
    { label: 'Misiones · Económicas', keys: ['comEconF', 'comEconM'] },
    { label: 'Misiones · Educativas', keys: ['comEduF', 'comEduM'] },
    { label: 'Organizaciones · Cooperativas', keys: ['comCoopF', 'comCoopM'] },
    { label: 'Organizaciones · Consejo Comunal', keys: ['comConsejoF', 'comConsejoM'] },
    { label: 'Organizaciones · Otros', keys: ['comOtrosF', 'comOtrosM'] },
    { label: 'Ninguna de las anteriores', keys: ['comNingunaF', 'comNingunaM'] }
  ];

  const STUDENT_KEYS = [];
  STUDENT_GRADES.forEach(function (g) { STUDENT_KEYS.push(g.key + 'F', g.key + 'M'); });

  const EXTERNAL_KEYS = [];
  EXTERNAL_ROWS.forEach(function (row) { EXTERNAL_KEYS.push(row.keys[0], row.keys[1]); });

  const ALL_KEYS = STUDENT_KEYS.concat(EXTERNAL_KEYS);

  const MODALITIES = [
    { key: 'presencial', label: 'Presencial' },
    { key: 'distancia', label: 'A distancia' }
  ];

  const ACCREDITATIONS = [
    { key: 'ninguna', label: 'Ninguna' },
    { key: 'certificada', label: 'Certificada' },
    { key: 'constancia', label: 'Constancia' }
  ];

  const TYPES = [
    { key: 'taller', label: 'Taller' },
    { key: 'curso', label: 'Curso' },
    { key: 'atencion', label: 'Atención' },
    { key: 'otros', label: 'Otros' }
  ];

  const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  function sexKey(value) {
    const text = String(value || '').trim().toLowerCase();
    if (text === 'f' || text === 'femenino' || text === 'mujer') return 'F';
    if (text === 'm' || text === 'masculino' || text === 'hombre') return 'M';
    return '';
  }

  function sexLabel(value) {
    const key = sexKey(value);
    return key === 'F' ? 'Femenino' : key === 'M' ? 'Masculino' : 'Sin definir';
  }

  function gradeKey(grade) {
    const text = String(grade || '').trim();
    for (let i = 0; i < STUDENT_GRADES.length; i++) {
      if (STUDENT_GRADES[i].test.test(text)) return STUDENT_GRADES[i].key;
    }
    return '';
  }

  function studentCategory(student) {
    if (!student) return '';
    const g = gradeKey(student.grade);
    const s = sexKey(student.sex);
    return g && s ? g + s : '';
  }

  function emptyCounts() {
    const counts = {};
    ALL_KEYS.forEach(function (key) { counts[key] = 0; });
    return counts;
  }

  function normalizeCounts(raw) {
    const counts = emptyCounts();
    if (raw && typeof raw === 'object') {
      ALL_KEYS.forEach(function (key) {
        const n = Math.max(0, Math.round(Number(raw[key]) || 0));
        counts[key] = n;
      });
    }
    return counts;
  }

  function countsFromStudents(students) {
    const counts = emptyCounts();
    (students || []).forEach(function (student) {
      const key = studentCategory(student);
      if (key) counts[key] += 1;
    });
    return counts;
  }

  function total(counts) {
    const data = normalizeCounts(counts);
    return ALL_KEYS.reduce(function (sum, key) { return sum + data[key]; }, 0);
  }

  function activityTotal(activity) {
    return activity ? total(activity.counts) : 0;
  }

  function sexTotals(counts) {
    const data = normalizeCounts(counts);
    const result = { F: 0, M: 0 };
    ALL_KEYS.forEach(function (key) {
      result[key.slice(-1)] += data[key];
    });
    return result;
  }

  function monthSheetName(ym) {
    if (!ym || ym.length < 7) return 'reporte';
    const year = ym.slice(0, 4);
    const month = Number(ym.slice(5, 7));
    return MONTHS_SHORT[month - 1] + '-' + year;
  }

  function labelOf(list, key) {
    const item = list.find(function (x) { return x.key === key; });
    return item ? item.label : '';
  }

  return {
    STUDENT_GRADES: STUDENT_GRADES,
    EXTERNAL_ROWS: EXTERNAL_ROWS,
    STUDENT_KEYS: STUDENT_KEYS,
    EXTERNAL_KEYS: EXTERNAL_KEYS,
    ALL_KEYS: ALL_KEYS,
    MODALITIES: MODALITIES,
    ACCREDITATIONS: ACCREDITATIONS,
    TYPES: TYPES,
    sexKey: sexKey,
    sexLabel: sexLabel,
    gradeKey: gradeKey,
    studentCategory: studentCategory,
    emptyCounts: emptyCounts,
    normalizeCounts: normalizeCounts,
    countsFromStudents: countsFromStudents,
    total: total,
    activityTotal: activityTotal,
    sexTotals: sexTotals,
    monthSheetName: monthSheetName,
    modalityLabel: function (key) { return labelOf(MODALITIES, key); },
    accreditationLabel: function (key) { return labelOf(ACCREDITATIONS, key); },
    typeLabel: function (key) { return labelOf(TYPES, key); }
  };
})();
