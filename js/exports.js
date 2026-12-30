/* Construccion de libros de Excel para cada modulo y para el reporte mensual. */
const Exports = (function () {
  'use strict';

  const T = v => ({ v: v, s: 'title' });
  const SUB = v => ({ v: v, s: 'subtitle' });
  const SEC = v => ({ v: v, s: 'section' });
  const H = v => ({ v: v, s: 'header' });
  const B = v => ({ v: v, s: 'bold' });
  const N = v => ({ v: Number(v) || 0, s: 'number' });
  const P = v => ({ v: Number(v) || 0, s: 'percent' });
  const WR = v => ({ v: v, s: 'wrap' });
  const C = v => ({ v: v, s: 'center' });
  const TOT = v => ({ v: v, s: 'total' });
  const TOTP = v => ({ v: Number(v) || 0, s: 'totalPercent' });

  function school() { return Store.db.settings.schoolName; }
  function scopeLabel(report) {
    return report.grade ? 'Grado ' + report.grade : 'Todos los grados';
  }
  function stamp() { return 'Generado el ' + Core.nowLabel(); }

  function baseRows(cols) {
    return [];
  }

  function noteRow(text, colCount) {
    return [{ v: text, s: 'subtitle' }];
  }

  function studentNameOf(record) {
    return Core.resolveStudentName(record);
  }

  function gradeOf(record) {
    const s = Core.resolveStudent(record);
    return s ? s.grade : '';
  }

  function groupOf(record) {
    const s = Core.resolveStudent(record);
    return s ? (s.group || '') : '';
  }

  function emptySheet(titleText, subtitleText, headers, cols, colCount) {
    const rows = [[T(school())], [SUB(subtitleText)], [], headers.map(H), [WR('Sin registros en el período seleccionado.')]];
    return { rows: rows, cols: cols, merges: ['A1:' + colCount + '1', 'A2:' + colCount + '2'] };
  }

  function colLetter(n) {
    let s = '';
    while (n > 0) {
      const m = (n - 1) % 26;
      s = String.fromCharCode(65 + m) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  /* ---------- Hojas por modulo ---------- */
  function studentsSheet(list, subtitle) {
    const students = Core.sortStudents(list);
    const headers = ['Nombre', 'Grado', 'Sexo', 'Grupo', 'Acudiente', 'Teléfono', 'Estado', 'Notas'];
    const rows = [[T(school())], [SUB(subtitle || 'Listado de estudiantes · ' + stamp())], [], headers.map(H)];

    if (!students.length) {
      rows.push([WR('No hay estudiantes registrados con los filtros actuales.')]);
      return { name: 'Estudiantes', rows: rows, cols: [32, 10, 7, 8, 26, 16, 11, 34], merges: ['A1:H1', 'A2:H2'] };
    }

    students.forEach(function (s) {
      rows.push([
        s.name, s.grade, CBIT.sexKey(s.sex) || '', s.group || '', s.guardian || '', s.phone || '',
        s.status === 'activo' ? 'Activo' : 'Inactivo', s.notes || ''
      ]);
    });
    rows.push([]);
    rows.push([B('Total de estudiantes: ' + students.length)]);

    const sheet = {
      name: 'Estudiantes', rows: rows, cols: [32, 10, 7, 8, 26, 16, 11, 34],
      merges: ['A1:H1', 'A2:H2'], freeze: 4,
      autoFilter: 'A4:H' + (4 + students.length)
    };
    return sheet;
  }

  function incidentsSheet(list, subtitle) {
    const incidents = list.slice().sort(function (a, b) {
      return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
    });
    const headers = ['Fecha', 'Estudiante', 'Grado', 'Tipo', 'Gravedad', 'Descripción', 'Seguimiento'];
    const rows = [[T(school())], [SUB(subtitle || 'Registro de incidencias · ' + stamp())], [], headers.map(H)];
    const heights = {};

    if (!incidents.length) {
      rows.push([WR('No hay incidencias registradas con los filtros actuales.')]);
      return { name: 'Incidencias', rows: rows, cols: [12, 26, 10, 14, 12, 52, 34], merges: ['A1:G1', 'A2:G2'] };
    }

    incidents.forEach(function (i) {
      rows.push([
        Core.fmtDate(i.date), studentNameOf(i), gradeOf(i), i.type || '',
        i.severity || '', WR(i.description || ''), WR(i.followUp || '')
      ]);
      if ((i.description || '').length > 70) heights[rows.length] = 42;
    });

    return {
      name: 'Incidencias', rows: rows, cols: [12, 26, 10, 14, 12, 52, 34],
      merges: ['A1:G1', 'A2:G2'], freeze: 4, rowHeights: heights,
      autoFilter: 'A4:G' + (4 + incidents.length)
    };
  }

  /* ---------- Hojas de asistencia ---------- */
  function dailySheet(report, subtitle) {
    const headers = ['Fecha', 'Día', 'Presentes', 'Ausentes', 'Tardanzas', 'Justificados', 'Registros', '% Asistencia'];
    const rows = [[T(school())], [SUB(subtitle || ('Asistencia diaria · ' + Core.monthLabelCap(report.month)))], [], headers.map(H)];

    if (!report.days.length) {
      rows.push([WR('Sin registros de asistencia en el período.')]);
      return { name: 'Asistencia diaria', rows: rows, cols: [12, 12, 11, 11, 11, 12, 11, 14], merges: ['A1:H1', 'A2:H2'] };
    }

    report.days.forEach(function (d) {
      rows.push([
        Core.fmtDate(d.date), Core.weekdayLong(d.date), N(d.present), N(d.absent), N(d.late),
        N(d.justified), N(d.total), d.suspended ? C('Suspendido') : P(d.pct)
      ]);
    });
    rows.push([]);
    rows.push(['', TOT('Total'), TOT(report.totals.present), TOT(report.totals.absent), TOT(report.totals.late),
      TOT(report.totals.justified), TOT(report.totals.total), TOTP(report.totals.pct)]);
    rows.push([]);
    rows.push([WR('Los días marcados como Suspendido tienen a todos los estudiantes justificados (feriado o suspensión de clases) y no se cuentan en el % de asistencia.')]);

    return {
      name: 'Asistencia diaria', rows: rows, cols: [12, 12, 11, 11, 11, 12, 11, 14],
      merges: ['A1:H1', 'A2:H2'], freeze: 4,
      autoFilter: 'A4:H' + (4 + report.days.length)
    };
  }

  function byStudentSheet(report, subtitle) {
    const headers = ['Estudiante', 'Grado', 'Grupo', 'Presentes', 'Ausentes', 'Tardanzas', 'Justificados', 'Registros', '% Asistencia'];
    const rows = [[T(school())], [SUB(subtitle || ('Asistencia por estudiante · ' + Core.monthLabelCap(report.month)))], [], headers.map(H)];

    if (!report.byStudent.length) {
      rows.push([WR('No hay estudiantes activos para el filtro seleccionado.')]);
      return { name: 'Asistencia estudiantes', rows: rows, cols: [30, 10, 8, 11, 11, 11, 12, 11, 14], merges: ['A1:I1', 'A2:I2'] };
    }

    report.byStudent.forEach(function (s) {
      rows.push([
        s.student.name, s.student.grade, s.student.group || '',
        N(s.present), N(s.absent), N(s.late), N(s.justified), N(s.total),
        s.effective ? P(s.pct) : ''
      ]);
    });
    rows.push([]);
    rows.push([TOT('Total'), '', '', TOT(report.totals.present), TOT(report.totals.absent), TOT(report.totals.late),
      TOT(report.totals.justified), TOT(report.totals.total), TOTP(report.totals.pct)]);
    rows.push([]);
    rows.push([WR('El % de asistencia no incluye los días suspendidos (todos los estudiantes justificados).')]);

    return {
      name: 'Asistencia estudiantes', rows: rows, cols: [30, 10, 8, 11, 11, 11, 12, 11, 14],
      merges: ['A1:I1', 'A2:I2'], freeze: 4,
      autoFilter: 'A4:I' + (4 + report.byStudent.length)
    };
  }

  function detailSheet(report) {
    const ids = new Set(report.students.map(s => s.id));
    const records = Store.db.attendance.filter(a => a.date.startsWith(report.month) && ids.has(a.studentId) && !Core.isWeekend(a.date));
    records.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return Core.resolveStudentName(a) < Core.resolveStudentName(b) ? -1 : 1;
    });

    const headers = ['Fecha', 'Día', 'Estudiante', 'Grado', 'Grupo', 'Estado'];
    const rows = [[T(school())], [SUB('Detalle de asistencia · ' + Core.monthLabelCap(report.month) + ' · ' + scopeLabel(report))], [], headers.map(H)];

    if (!records.length) {
      rows.push([WR('Sin registros en el período.')]);
      return { name: 'Detalle asistencia', rows: rows, cols: [12, 12, 30, 10, 8, 14], merges: ['A1:F1', 'A2:F2'] };
    }

    records.forEach(function (a) {
      const student = Core.resolveStudent(a);
      rows.push([
        Core.fmtDate(a.date), Core.weekdayLong(a.date), student ? student.name : (a.studentName || '—'),
        student ? student.grade : '', student ? (student.group || '') : '',
        (Core.STATUS[a.status] || {}).label || a.status
      ]);
    });

    return {
      name: 'Detalle asistencia', rows: rows, cols: [12, 12, 30, 10, 8, 14],
      merges: ['A1:F1', 'A2:F2'], freeze: 4,
      autoFilter: 'A4:F' + (4 + records.length)
    };
  }

  /* ---------- Resumen del reporte ---------- */
  function summarySheet(report) {
    const rows = [
      [T(school())],
      [SUB('Reporte mensual · ' + Core.monthLabelCap(report.month) + ' · ' + scopeLabel(report) + ' · ' + stamp())],
      [],
      [SEC('Indicadores del período')],
      [H('Indicador'), H('Valor')],
      ['Estudiantes activos', N(report.studentCount)],
      ['Días con asistencia registrada', N(report.daysRecorded)],
      ['Días suspendidos (no afectan el %)', N(report.suspendedDays)],
      ['Registros de asistencia', N(report.totals.total)],
      ['Asistencia promedio', P(report.totals.pct)],
      ['Ausencias', N(report.totals.absent)],
      ['Tardanzas', N(report.totals.late)],
      ['Incidencias', N(report.incidentCount)],
      [],
      [SEC('Asistencia por grado')],
      [H('Grado'), H('Estudiantes'), H('Presentes'), H('Ausentes'), H('Tardanzas'), H('Justificados'), H('Registros'), H('% Asistencia')]
    ];

    report.byGrade.forEach(function (g) {
      rows.push([g.grade, N(g.students), N(g.present), N(g.absent), N(g.late), N(g.justified), N(g.total), P(g.pct)]);
    });
    rows.push([TOT('Total'), TOT(report.studentCount), TOT(report.totals.present), TOT(report.totals.absent),
      TOT(report.totals.late), TOT(report.totals.justified), TOT(report.totals.total),
      TOTP(report.totals.pct)]);

    rows.push([]);
    rows.push([WR('Los días con todos los estudiantes justificados se consideran suspendidos y no se cuentan en el % de asistencia.')]);
    rows.push([]);
    rows.push([SEC('Incidencias por tipo')]);
    rows.push([H('Tipo'), H('Cantidad')]);
    if (report.byIncidentType.length) {
      report.byIncidentType.forEach(function (t) { rows.push([t.label, N(t.count)]); });
    } else {
      rows.push(['Sin incidencias registradas', N(0)]);
    }

    return {
      name: 'Resumen', rows: rows,
      cols: [30, 13, 12, 12, 12, 13, 12, 14],
      merges: ['A1:H1', 'A2:H2']
    };
  }

  function incidenciasListSheet(report) {
    const headers = ['Fecha', 'Estudiante', 'Grado', 'Tipo', 'Gravedad', 'Descripción', 'Seguimiento'];
    const rows = [[T(school())], [SUB('Incidencias del mes · ' + Core.monthLabelCap(report.month) + ' · ' + scopeLabel(report))], [], headers.map(H)];
    const heights = {};
    if (!report.incidents.length) {
      rows.push([WR('Sin incidencias en el período.')]);
    } else {
      report.incidents.forEach(function (i) {
        rows.push([
          Core.fmtDate(i.date), studentNameOf(i), gradeOf(i), i.type || '', i.severity || '',
          WR(i.description || ''), WR(i.followUp || '')
        ]);
        if ((i.description || '').length > 70) heights[rows.length] = 42;
      });
    }
    return {
      name: 'Incidencias', rows: rows, cols: [12, 26, 10, 14, 12, 52, 34],
      merges: ['A1:G1', 'A2:G2'], freeze: 4, rowHeights: heights,
      autoFilter: report.incidents.length ? 'A4:G' + (4 + report.incidents.length) : null
    };
  }

  /* ---------- Reporte de Actividades CBIT ---------- */
  const CBIT_COLS = 46;

  function cbitRow(style) {
    const row = [];
    for (let i = 0; i < CBIT_COLS; i++) row.push({ v: '', s: style });
    return row;
  }

  function cbitPut(row, col, value, style) {
    const prev = row[col - 1];
    row[col - 1] = { v: value, s: style || (prev && prev.s) || 'cbitData' };
  }

  /* Fila con rangos de estilo por columna (formato oficial CBIT). */
  function cbitStyledRow(ranges, fill) {
    const row = [];
    for (let c = 1; c <= CBIT_COLS; c++) row.push({ v: '', s: fill });
    (ranges || []).forEach(function (r) {
      for (let c = r[0]; c <= r[1]; c++) row[c - 1] = { v: '', s: r[2] };
    });
    return row;
  }

  function dashDate(iso) {
    if (!iso) return '';
    const p = String(iso).split('-');
    return p.length === 3 ? p[2] + '-' + p[1] + '-' + p[0] : iso;
  }

  function cbitActivitySheet(activities, month) {
    const list = activities.slice().sort(function (a, b) {
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });
    const settings = Store.db.settings;
    const first = 16;
    const count = Math.max(list.length, 1);
    const last = first + count - 1;
    const totalRow = last + 1;
    const coordRow = totalRow + 2;
    const signRow = totalRow + 3;

    const rows = [];

    /* Fila 1-2: titulo oficial (Arial 20 negrita, borde hair). */
    rows[0] = cbitStyledRow([[3, 42, 'cbitTitle']], 'cbitPlain10G');
    rows[1] = cbitStyledRow([[2, 2, 'cbitTitleWhite'], [3, 42, 'cbitTitle']], 'cbitPlain10G');
    cbitPut(rows[0], 3, 'REPORTE DE ACTIVIDADES', 'cbitTitle');

    /* Fila 3 en blanco con el estilo base (Arial 10); B3:Z3 repite el titulo. */
    rows[2] = cbitStyledRow([[2, 26, 'cbitTitleWhite']], 'cbitPlain10G');

    /* Filas 4-8: datos generales (Arial 10 negrita). */
    rows[3] = cbitStyledRow([
      [2, 2, 'cbitInfoWhite'], [4, 5, 'cbitInfoWhite'], [6, 6, 'cbitInfoBlackB'],
      [7, 7, 'cbitInfoWhite'], [9, 9, 'cbitInfoWhite'], [11, 11, 'cbitInfoWhite'],
      [13, 15, 'cbitInfoWhite'], [19, 26, 'cbitBoxHdr']
    ], 'cbitPlain10G');
    cbitPut(rows[3], 1, 'Estado: ' + (settings.state || ''), 'cbitInfo');
    cbitPut(rows[3], 3, 'Parroquia: ' + (settings.parish || ''), 'cbitInfo');
    cbitPut(rows[3], 12, 'Municipio: ' + (settings.municipality || ''), 'cbitInfoCenter');
    cbitPut(rows[3], 19, 'Tipo de centro', 'cbitBoxHdr');

    rows[4] = cbitStyledRow([[19, 26, 'cbitBoxRot']], 'cbitPlain10G');
    cbitPut(rows[4], 1, 'Mes: ' + Core.monthLabelCap(month), 'cbitInfo');
    cbitPut(rows[4], 19, 'CBIT', 'cbitBoxRot');
    cbitPut(rows[4], 21, 'CPSET', 'cbitBoxRot');
    cbitPut(rows[4], 23, 'SUPERAULA', 'cbitBoxRot');
    cbitPut(rows[4], 25, 'MOVÍL CBIT', 'cbitBoxRot');
    rows[5] = cbitStyledRow([[19, 26, 'cbitBoxRot']], 'cbitPlain10G');
    cbitPut(rows[5], 1, 'Nombre del Tutor (a) CBIT: ' + (settings.tutors || ''), 'cbitInfo');
    rows[6] = cbitStyledRow([[19, 26, 'cbitBoxRot']], 'cbitPlain10G');
    cbitPut(rows[6], 1, 'Cédula de Identidad: ' + (settings.tutorIds || '') + '   -   Teléfono: ' + (settings.phone || ''), 'cbitInfo');
    rows[7] = cbitStyledRow([[19, 26, 'cbitBoxRot']], 'cbitPlain10G');
    cbitPut(rows[7], 1, 'Nombre del Centro: ' + (settings.cbitName || settings.schoolName || ''), 'cbitInfo');

    /* Fila 9: marca de seleccion del tipo de centro. */
    rows[8] = cbitStyledRow([[19, 26, 'cbitBox']], 'cbitPlain10G');

    const center = String(settings.centerType || 'CBIT').toUpperCase();
    let centerCol = 19;
    if (center.indexOf('CPSET') !== -1) centerCol = 21;
    else if (center.indexOf('SUPER') !== -1) centerCol = 23;
    else if (center.indexOf('MOVIL') !== -1 || center.indexOf('MÓVIL') !== -1) centerCol = 25;
    cbitPut(rows[8], centerCol, 'X', 'cbitBox');

    /* Encabezado de la tabla (filas 10 a 15) con los estilos exactos del oficial. */
    const headerRows = [
      cbitStyledRow([[1, 1, 'cbitHdr10'], [2, 13, 'cbitHdr10Wrap'], [14, 45, 'cbitHdr11'], [46, 46, 'cbitHdrTut']], 'cbitHdr10Wrap'),
      cbitStyledRow([[1, 1, 'cbitHdr10'], [2, 9, 'cbitHdr10Wrap'], [10, 13, 'cbitHdr9Rot'], [14, 27, 'cbitHdr10Wrap'], [28, 31, 'cbitHdr9Justify'], [32, 45, 'cbitHdr10Wrap'], [46, 46, 'cbitHdrTut']], 'cbitHdr10Wrap'),
      cbitStyledRow([[1, 1, 'cbitHdr10'], [2, 13, 'cbitHdr10Wrap'], [14, 15, 'cbitHdr8Wrap'], [16, 27, 'cbitHdr11Wrap'], [28, 31, 'cbitHdr9RotB'], [32, 37, 'cbitHdr9'], [38, 43, 'cbitHdr10Wrap'], [44, 45, 'cbitHdr9Wrap'], [46, 46, 'cbitHdrTut']], 'cbitHdr10Wrap'),
      cbitStyledRow([[1, 1, 'cbitHdr10'], [2, 4, 'cbitHdr10Wrap'], [5, 9, 'cbitHdr10Rot'], [10, 13, 'cbitHdr9Rot'], [14, 15, 'cbitHdr8Wrap'], [16, 16, 'cbitHdr8Wrap'], [17, 27, 'cbitHdr8'], [28, 31, 'cbitHdr9RotB'], [32, 37, 'cbitHdr9'], [38, 43, 'cbitHdr8Wrap'], [44, 45, 'cbitHdr9Wrap'], [46, 46, 'cbitHdrTut']], 'cbitHdr10Wrap'),
      cbitStyledRow([[1, 1, 'cbitHdr10'], [2, 4, 'cbitHdr10Wrap'], [5, 9, 'cbitHdr10Rot'], [10, 13, 'cbitHdr9Rot'], [14, 14, 'cbitHdr8'], [15, 15, 'cbitHdr8Wrap'], [16, 16, 'cbitHdr8'], [17, 18, 'cbitHdr8Wrap'], [19, 27, 'cbitHdr8'], [28, 31, 'cbitHdr9RotB'], [32, 39, 'cbitHdr7'], [40, 43, 'cbitHdr6Wrap'], [44, 45, 'cbitHdr9Wrap'], [46, 46, 'cbitHdrTut']], 'cbitHdr10Wrap'),
      cbitStyledRow([[1, 1, 'cbitHdr10'], [2, 2, 'cbitHdr10Wrap'], [3, 4, 'cbitHdr10'], [5, 9, 'cbitHdr10Rot'], [10, 13, 'cbitHdr9Rot'], [14, 27, 'cbitHdr8Wrap'], [28, 45, 'cbitHdr9'], [46, 46, 'cbitHdrTut']], 'cbitHdr10Wrap')
    ];

    cbitPut(headerRows[0], 1, 'N°');
    cbitPut(headerRows[0], 2, 'Nombre de la actividad');
    cbitPut(headerRows[0], 3, 'Fecha de ejecución');
    cbitPut(headerRows[0], 5, 'Modalidad');
    cbitPut(headerRows[0], 7, 'Tipo de acreditación');
    cbitPut(headerRows[0], 10, 'Tipo de actividad');
    cbitPut(headerRows[0], 14, 'TOTAL DE PARTICIPANTES');
    cbitPut(headerRows[0], 46, 'TUTORES');

    cbitPut(headerRows[1], 10, 'Taller');
    cbitPut(headerRows[1], 11, 'Curso');
    cbitPut(headerRows[1], 12, 'Atención');
    cbitPut(headerRows[1], 13, 'Otros');
    cbitPut(headerRows[1], 14, 'ESTUDIANTES');
    cbitPut(headerRows[1], 28, 'TUTOR CBIT');
    cbitPut(headerRows[1], 32, 'COMUNIDAD');

    cbitPut(headerRows[2], 14, 'Inicial (Preescolar)');
    cbitPut(headerRows[2], 16, 'Primaria');
    cbitPut(headerRows[2], 28, 'Técnico');
    cbitPut(headerRows[2], 30, 'Docente');
    cbitPut(headerRows[2], 32, 'Misiones');
    cbitPut(headerRows[2], 38, 'Organizaciones Comunitarias');
    cbitPut(headerRows[2], 44, 'Ninguna de las anteriores');

    cbitPut(headerRows[3], 5, 'Presencial');
    cbitPut(headerRows[3], 6, 'A distancia');
    cbitPut(headerRows[3], 7, 'Certificada');
    cbitPut(headerRows[3], 8, 'Constancia');
    cbitPut(headerRows[3], 9, 'Ninguna');
    cbitPut(headerRows[3], 16, '1°');
    cbitPut(headerRows[3], 18, '2°');
    cbitPut(headerRows[3], 20, '3°');
    cbitPut(headerRows[3], 22, '4°');
    cbitPut(headerRows[3], 24, '5°');
    cbitPut(headerRows[3], 26, '6°');

    for (let col = 14; col <= 27; col += 2) {
      cbitPut(headerRows[4], col, 'F');
      cbitPut(headerRows[4], col + 1, 'M');
    }
    cbitPut(headerRows[4], 32, 'Sociales');
    cbitPut(headerRows[4], 34, 'Económicas');
    cbitPut(headerRows[4], 36, 'Educativas');
    cbitPut(headerRows[4], 38, 'Cooperativas');
    cbitPut(headerRows[4], 40, 'Consejo Comunal');
    cbitPut(headerRows[4], 42, 'Otros');

    cbitPut(headerRows[5], 3, 'Inicio');
    cbitPut(headerRows[5], 4, 'Cierre');
    for (let col = 28; col <= 45; col += 2) {
      cbitPut(headerRows[5], col, 'F');
      cbitPut(headerRows[5], col + 1, 'M');
    }

    for (let i = 0; i < 6; i++) rows[9 + i] = headerRows[i];

    /* Filas de actividades. A partir de la fila 48 el oficial usa bordes hair
       y alineacion general (celdas 2-4 y 46 conservan su alineacion). */
    const dataRow = function (excelRow) {
      if (excelRow >= 48) {
        const ranges = [[46, 46, 'cbitDataHCenter']];
        if (excelRow === 48) ranges.push([2, 4, 'cbitDataHLeftC']);
        else ranges.push([3, 4, 'cbitDataHLeft']);
        return cbitStyledRow(ranges, 'cbitDataH');
      }
      return cbitStyledRow([[2, 4, 'cbitDataLeft'], [46, 46, 'cbitDataTut']], 'cbitData');
    };
    if (!list.length) {
      const empty = dataRow(first);
      cbitPut(empty, 2, 'Sin actividades registradas en el mes seleccionado.', 'cbitDataLeft');
      rows[first - 1] = empty;
    } else {
      list.forEach(function (a, index) {
        const excelRow = first + index;
        const row = dataRow(excelRow);
        if (excelRow === 45) row[9].s = 'cbitDataGen';  /* J45 usa alineacion general en el oficial. */
        const counts = CBIT.normalizeCounts(a.counts);
        cbitPut(row, 1, index + 1);
        cbitPut(row, 2, a.name || '');
        cbitPut(row, 3, dashDate(a.startDate));
        cbitPut(row, 4, dashDate(a.endDate || a.startDate));
        if (a.modality === 'presencial') cbitPut(row, 5, 'x');
        if (a.modality === 'distancia') cbitPut(row, 6, 'x');
        if (a.accreditation === 'certificada') cbitPut(row, 7, 'x');
        if (a.accreditation === 'constancia') cbitPut(row, 8, 'x');
        if (a.accreditation === 'ninguna') cbitPut(row, 9, 'x');
        if (a.type === 'taller') cbitPut(row, 10, 'x');
        if (a.type === 'curso') cbitPut(row, 11, 'x');
        if (a.type === 'atencion') cbitPut(row, 12, 'x');
        if (a.type === 'otros') cbitPut(row, 13, 'x');
        CBIT.ALL_KEYS.forEach(function (key, i) {
          const value = counts[key];
          cbitPut(row, 14 + i, value ? value : '');
        });
        cbitPut(row, 46, a.tutors || '');
        rows[first - 1 + index] = row;
      });
    }

    /* Totales con formulas reales (etiqueta Arial 11, cifras Arial 12 negrita). */
    const totals = cbitStyledRow(
      [[1, 3, 'cbitTotalLabel'], [4, 8, 'cbitTotalBig'], [9, 13, 'cbitPlain10'], [46, 46, 'cbitPlain10']],
      'cbitTotalNum'
    );
    cbitPut(totals, 1, 'TOTAL DE PERSONAS ATENDIDAS', 'cbitTotalLabel');
    let grand = 0;
    const keyTotals = {};
    CBIT.ALL_KEYS.forEach(function (key) { keyTotals[key] = 0; });
    list.forEach(function (a) {
      const counts = CBIT.normalizeCounts(a.counts);
      CBIT.ALL_KEYS.forEach(function (key) { keyTotals[key] += counts[key]; });
    });
    CBIT.ALL_KEYS.forEach(function (key, i) {
      const col = 14 + i;
      const letter = colLetter(col);
      const value = keyTotals[key];
      grand += value;
      totals[col - 1] = { f: 'SUM(' + letter + (first - 1) + ':' + letter + last + ')', v: value, s: 'cbitTotalNum' };
    });
    const sumRange = 'N' + totalRow + ':AS' + totalRow;
    totals[3] = { f: 'SUM(' + sumRange + ')', v: grand, s: 'cbitTotalBig' };
    rows[totalRow - 1] = totals;

    /* Filas 68 y 69: resto del bloque combinado de totales. */
    rows[totalRow] = cbitStyledRow(
      [[1, 3, 'cbitTotalLabel'], [4, 8, 'cbitTotalBig']],
      'cbitPlain10'
    );
    rows[totalRow + 1] = cbitStyledRow(
      [[1, 3, 'cbitTotalLabel'], [4, 8, 'cbitTotalBig'], [13, 20, 'cbitSign'], [34, 41, 'cbitSignLeft'], [42, 42, 'cbitPlain10G']],
      'cbitPlain10'
    );

    /* Firmas: Arial 10 con linea hair superior. */
    cbitPut(rows[coordRow - 1], 13, 'COORDINACIÓN ZONAL DE INFORMÁTICA EDUCATIVA', 'cbitSign');

    rows[signRow - 1] = cbitStyledRow(
      [[13, 20, 'cbitSign'], [26, 27, 'cbitSignLeft'], [35, 35, 'cbitSignBold'], [36, 41, 'cbitSignLine']],
      'cbitPlain10G'
    );
    cbitPut(rows[signRow - 1], 27, 'DIRECTOR', 'cbitSignLeft');
    cbitPut(rows[signRow - 1], 35, 'TUTOR(ES)', 'cbitSignBold');

    /* Anchos y altos exactos del formato oficial (estadisticasnov2026.xls). */
    const widths = [
      4.5546875, 44.33203125, 11, 10.109375, 3.33203125, 2.6640625,
      2.77734375, 2.77734375, 2.88671875, 3.33203125, 3.33203125, 3.33203125, 3.33203125
    ];
    for (let i = 14; i <= 27; i++) widths.push(3.6640625);
    widths.push(2.5546875, 2.5546875);   /* AB, AC */
    widths.push(4.21875);                /* AD */
    widths.push(2.88671875);             /* AE */
    for (let i = 32; i <= 37; i++) widths.push(2.5546875);
    for (let i = 38; i <= 42; i++) widths.push(2.6640625);
    widths.push(4.0);                    /* AQ */
    widths.push(3.6640625, 3.6640625);   /* AR, AS */
    widths.push(17.21875);               /* AT */

    const heights = {
      1: 21.9, 2: 21.9, 3: 21.9,
      4: 16.95, 5: 16.95, 6: 16.95, 7: 16.95, 8: 15, 9: 14.1,
      10: 17.55, 11: 17.55, 12: 17.55, 13: 19.35, 14: 15.9, 15: 22.95
    };
    for (let r = first; r <= last; r++) heights[r] = 28.35;
    for (let r = totalRow; r <= signRow + 1; r++) heights[r] = 21.9;

    const merges = [
      'C1:AP2',
      'S4:Z4',
      'S5:T8', 'U5:V8', 'W5:X8', 'Y5:Z8',
      'S9:T9', 'U9:V9', 'W9:X9', 'Y9:Z9',
      'A10:A15', 'B10:B15', 'C10:D14', 'E10:F12', 'G10:I12', 'J10:M10', 'N10:AS10', 'AT10:AT15',
      'J11:J15', 'K11:K15', 'L11:L15', 'M11:M15', 'N11:AA11', 'AB11:AE11', 'AF11:AS11',
      'N12:O13', 'P12:AA12', 'AB12:AC14', 'AD12:AE14', 'AF12:AK13', 'AL12:AQ13', 'AR12:AS14',
      'E13:E15', 'F13:F15', 'G13:G15', 'H13:H15', 'I13:I15',
      'P13:Q13', 'R13:S13', 'T13:U13', 'V13:W13', 'X13:Y13', 'Z13:AA13',
      'N14:N15', 'O14:O15', 'P14:P15', 'Q14:Q15', 'R14:R15', 'S14:S15', 'T14:T15', 'U14:U15',
      'V14:V15', 'W14:W15', 'X14:X15', 'Y14:Y15', 'Z14:Z15', 'AA14:AA15',
      'AF14:AG14', 'AH14:AI14', 'AJ14:AK14', 'AL14:AM14', 'AN14:AO14', 'AP14:AQ14',
      'A' + totalRow + ':C' + (totalRow + 2),
      'D' + totalRow + ':H' + (totalRow + 2),
      'M' + coordRow + ':T' + signRow
    ];

    return {
      name: CBIT.monthSheetName(month),
      rows: rows,
      cols: widths,
      merges: merges,
      rowHeights: heights,
      showGridLines: false,
      defaultRowHeight: 21.9,
      defaultColWidth: 12.44140625,
      printArea: '$A$4:$AT$' + (signRow + 1),
      pageSetup: {
        orientation: 'landscape',
        fitToWidth: 1,
        fitToHeight: 0,
        paperSize: 9,
        margins: { left: 0.315, right: 0.315, top: 0.315, bottom: 0.315, header: 0.512, footer: 0.512 }
      }
    };
  }

  function exportCbitReport(activities, month) {
    const sheet = cbitActivitySheet(activities || [], month);
    XLSX.download(Core.fileBase() + '_Actividades_CBIT_' + (month || Core.todayISO()) + '.xlsx', [sheet]);
  }

  function activitiesBackupSheet(list) {
    const activities = list.slice().sort(function (a, b) {
      if (a.startDate !== b.startDate) return a.startDate < b.startDate ? 1 : -1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'es');
    });
    const headers = ['N°', 'Inicio', 'Cierre', 'Actividad', 'Modalidad', 'Tipo', 'Tutores', 'F', 'M', 'Total'];
    const rows = [[T(school())], [SUB('Actividades CBIT · ' + stamp())], [], headers.map(H)];

    if (!activities.length) {
      rows.push([WR('No hay actividades registradas.')]);
      return { name: 'Actividades', rows: rows, cols: [5, 12, 12, 46, 13, 13, 24, 7, 7, 8], merges: ['A1:J1', 'A2:J2'] };
    }

    activities.forEach(function (a, index) {
      const split = CBIT.sexTotals(a.counts);
      rows.push([
        N(index + 1), Core.fmtDate(a.startDate), Core.fmtDate(a.endDate || a.startDate), a.name || '',
        CBIT.modalityLabel(a.modality), CBIT.typeLabel(a.type), a.tutors || '',
        N(split.F), N(split.M), N(CBIT.activityTotal(a))
      ]);
    });

    return {
      name: 'Actividades', rows: rows, cols: [5, 12, 12, 46, 13, 13, 24, 7, 7, 8],
      merges: ['A1:J1', 'A2:J2'], freeze: 4,
      autoFilter: 'A4:J' + (4 + activities.length)
    };
  }

  /* ---------- Exportaciones publicas ---------- */
  function exportStudents(list) {
    const sheets = [studentsSheet(list, 'Listado de estudiantes · ' + stamp())];
    XLSX.download(Core.fileBase() + '_Estudiantes_' + Core.todayISO() + '.xlsx', sheets);
  }

  function exportIncidents(list, month) {
    const sheets = [incidentsSheet(list, 'Incidencias · ' + (month ? Core.monthLabelCap(month) : 'Todos los meses') + ' · ' + stamp())];
    XLSX.download(Core.fileBase() + '_Incidencias_' + (month || Core.todayISO()) + '.xlsx', sheets);
  }

  function exportReport(report) {
    const sheets = [
      summarySheet(report),
      dailySheet(report),
      byStudentSheet(report),
      detailSheet(report),
      incidenciasListSheet(report),
      studentsSheet(report.students, 'Estudiantes incluidos en el reporte · ' + stamp())
    ];
    const prefix = report.grade ? '_' + report.grade.replace(/[^a-zA-Z0-9]/g, '') : '';
    XLSX.download(Core.fileBase() + '_Reporte_' + report.month + prefix + '.xlsx', sheets);
  }

  function exportAttendance(report) {
    const sheets = [
      dailySheet(report),
      byStudentSheet(report),
      detailSheet(report)
    ];
    XLSX.download(Core.fileBase() + '_Asistencia_' + report.month + '.xlsx', sheets);
  }

  function exportAll() {
    const db = Store.db;
    const months = Core.summarizeByMonth();
    /* Los fines de semana no se cuentan en el respaldo de asistencia. */
    const attendanceRecords = db.attendance.filter(function (a) { return !Core.isWeekend(a.date); });

    const summaryRows = [
      [T(school())],
      [SUB('Respaldo completo · ' + stamp())],
      [],
      [H('Mes'), H('Registros'), H('% Asistencia'), H('Incidencias')]
    ];
    months.forEach(function (m) {
      summaryRows.push([Core.monthLabelCap(m.month), N(m.records), P(m.pct), N(m.incidents)]);
    });
    summaryRows.push([]);
    summaryRows.push([TOT('Total histórico'), TOT(attendanceRecords.length), '', TOT(db.incidents.length)]);
    summaryRows.push([]);
    summaryRows.push([SEC('Composición de los datos')]);
    summaryRows.push([H('Módulo'), H('Registros')]);
    summaryRows.push(['Estudiantes', N(db.students.length)]);
    summaryRows.push(['Asistencia', N(attendanceRecords.length)]);
    summaryRows.push(['Actividades CBIT', N((db.activities || []).length)]);
    summaryRows.push(['Incidencias', N(db.incidents.length)]);
    summaryRows.push([]);
    summaryRows.push([WR('Los días con todos los estudiantes justificados se consideran suspendidos y no se cuentan en el % de asistencia.')]);

    const summary = {
      name: 'Resumen', rows: summaryRows,
      cols: [24, 14, 14, 14],
      merges: ['A1:D1', 'A2:D2']
    };

    const detailRows = [
      [T(school())],
      [SUB('Histórico de asistencia · ' + stamp())],
      [],
      [H('Fecha'), H('Mes'), H('Estudiante'), H('Grado'), H('Grupo'), H('Estado')]
    ];
    const records = attendanceRecords.slice().sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
    records.forEach(function (a) {
      const s = Core.resolveStudent(a);
      detailRows.push([
        Core.fmtDate(a.date), Core.monthLabelCap(a.date.slice(0, 7)), s ? s.name : (a.studentName || '—'),
        s ? s.grade : '', s ? (s.group || '') : '', (Core.STATUS[a.status] || {}).label || a.status
      ]);
    });

    const attendance = {
      name: 'Asistencia', rows: detailRows, cols: [12, 16, 30, 10, 8, 14],
      merges: ['A1:F1', 'A2:F2'], freeze: 4,
      autoFilter: records.length ? 'A4:F' + (4 + records.length) : null
    };

    XLSX.download(Core.fileBase() + '_Respaldo_' + Core.todayISO() + '.xlsx', [
      summary,
      studentsSheet(db.students, 'Todos los estudiantes · ' + stamp()),
      attendance,
      activitiesBackupSheet(db.activities || []),
      incidentsSheet(db.incidents, 'Todas las incidencias · ' + stamp())
    ]);
  }

  return {
    exportStudents: exportStudents,
    exportIncidents: exportIncidents,
    exportReport: exportReport,
    exportAttendance: exportAttendance,
    exportCbitReport: exportCbitReport,
    exportAll: exportAll
  };
})();
