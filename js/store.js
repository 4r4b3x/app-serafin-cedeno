/* Capa de datos: persistencia en localStorage, CRUD y datos de ejemplo. */
const Store = (function () {
  'use strict';

  const KEY = 'escuela_serafin_cedeno_v1';
  /* Educación Preescolar (Inicial) y primaria de primero a sexto grado. */
  const DEFAULT_GRADES = ['Preescolar', '1°', '2°', '3°', '4°', '5°', '6°'];
  const LEGACY_GRADES = ['Preescolar', '1°', '2°', '3°', '4°', '5°', '6°', '7°', '8°', '9°', '10°', '11°', '12°'];
  const LEGACY_PRIMARY_GRADES = ['1°', '2°', '3°', '4°', '5°', '6°'];
  const RENAMED_GRADES = { 'Inicial': 'Preescolar' };

  const DEFAULT_SETTINGS = {
    schoolName: 'Escuela Serafín Cedeño',
    year: new Date().getFullYear(),
    grades: DEFAULT_GRADES.slice(),
    cbitName: 'Cbit Serafín Cedeño',
    state: 'Apure',
    municipality: 'San Fernando',
    parish: 'San Fernando',
    centerType: 'CBIT',
    tutors: 'Junior Gudiño / Iris Carreño / Elsi Lugo / Ricardo García / Wilmer Tenepe',
    tutorIds: '20612042; 14811415; 18993567; 27231435; 26433112',
    phone: '0414-4760555',
    director: ''
  };

  function uid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function toISO(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function todayISO() { return toISO(new Date()); }

  function defaultDB() {
    return {
      version: 4,
      settings: {
        schoolName: DEFAULT_SETTINGS.schoolName,
        year: DEFAULT_SETTINGS.year,
        grades: DEFAULT_SETTINGS.grades.slice(),
        cbitName: DEFAULT_SETTINGS.cbitName,
        state: DEFAULT_SETTINGS.state,
        municipality: DEFAULT_SETTINGS.municipality,
        parish: DEFAULT_SETTINGS.parish,
        centerType: DEFAULT_SETTINGS.centerType,
        tutors: DEFAULT_SETTINGS.tutors,
        tutorIds: DEFAULT_SETTINGS.tutorIds,
        phone: DEFAULT_SETTINGS.phone,
        director: DEFAULT_SETTINGS.director
      },
      students: [],
      attendance: [],
      incidents: [],
      activities: []
    };
  }

  function normalize(raw) {
    const base = defaultDB();
    if (!raw || typeof raw !== 'object') return base;
    const settings = Object.assign({}, base.settings, raw.settings || {});
    delete settings.currency;
    function sameGrades(list, ref) {
      return list.length === ref.length && list.every(function (g, i) { return g === ref[i]; });
    }
    let grades = Array.isArray(settings.grades) ? settings.grades.slice() : [];
    grades = grades.map(function (g) { return RENAMED_GRADES[g] || g; });
    if (!grades.length || sameGrades(grades, LEGACY_GRADES) || sameGrades(grades, LEGACY_PRIMARY_GRADES)) {
      grades = DEFAULT_GRADES.slice();
    }
    settings.grades = grades;
    const students = Array.isArray(raw.students) ? raw.students.map(function (s) {
      return s && RENAMED_GRADES[s.grade] ? Object.assign({}, s, { grade: RENAMED_GRADES[s.grade] }) : s;
    }) : [];
    const activities = (Array.isArray(raw.activities) ? raw.activities : []).map(function (a) {
      const source = a || {};
      return Object.assign({
        id: uid(), name: '', startDate: '', endDate: '',
        reportMonth: String(source.startDate || '').slice(0, 7),
        modality: '', accreditation: '', type: '', tutors: '',
        mode: 'students', studentIds: [], counts: {}
      }, source, {
        reportMonth: source.reportMonth || String(source.startDate || '').slice(0, 7),
        studentIds: Array.isArray(source.studentIds) ? source.studentIds : [],
        counts: source.counts && typeof source.counts === 'object' ? source.counts : {}
      });
    });
    return {
      version: 4,
      settings: settings,
      students: students,
      attendance: Array.isArray(raw.attendance) ? raw.attendance : [],
      incidents: Array.isArray(raw.incidents) ? raw.incidents : [],
      activities: activities
    };
  }

  /* En modo local se usa la clave de siempre (KEY). En modo nube cada usuario
     tiene su propia caché local (KEY + '__' + uid) para que varios docentes
     puedan usar el mismo navegador sin mezclar datos. */
  let storageKey = KEY;
  let currentNs = null;
  let applyingRemote = false;
  let lastSnapshot = null;

  function readKey(key) {
    try {
      const saved = localStorage.getItem(key);
      return saved ? normalize(JSON.parse(saved)) : null;
    } catch (e) {
      console.warn('No se pudo leer el almacenamiento local:', e);
      return null;
    }
  }

  function hasData(dbObj) {
    if (!dbObj) return false;
    return !!(dbObj.students.length || dbObj.attendance.length || dbObj.incidents.length || (dbObj.activities || []).length);
  }

  let db = readKey(KEY) || defaultDB();
  lastSnapshot = JSON.stringify(db);

  function cloudActive() {
    return typeof Sync !== 'undefined' && Sync.active && Sync.active();
  }

  function cloudUid() {
    try { return (typeof Cloud !== 'undefined' && Cloud.uid) ? Cloud.uid() : null; } catch (e) { return null; }
  }

  function cloudIsTeacher() {
    try { return !!(typeof Cloud !== 'undefined' && Cloud.isTeacher && Cloud.isTeacher()); } catch (e) { return false; }
  }

  function withRemote(fn) {
    const prev = applyingRemote;
    applyingRemote = true;
    try { return fn(); } finally { applyingRemote = prev; }
  }

  function save() {
    const nextRaw = JSON.stringify(db);
    try {
      localStorage.setItem(storageKey, nextRaw);
    } catch (e) {
      alert('No se pudo guardar en este navegador. Descarga un respaldo desde Configuración.');
    }
    const prevRaw = lastSnapshot;
    lastSnapshot = nextRaw;
    /* Cualquier cambio local se encola para subirlo a la nube al reconectar. */
    if (!applyingRemote && prevRaw && cloudActive()) {
      try {
        const prev = JSON.parse(prevRaw);
        if (prev) Sync.diffAndEnqueue(prev, db);
      } catch (e) {
        console.error('No se pudo encolar el cambio para sincronizar:', e);
      }
    }
  }

  /* Cambia la caché local activa. ns = null vuelve al modo local.
     opts.adoptLegacy: si este usuario aún no tiene caché en el equipo y existe
     información del modo local anterior, se hereda una copia (solo director).
     Devuelve true si se heredaron datos locales. */
  function switchNamespace(ns, opts) {
    const key = ns ? KEY + '__' + ns : KEY;
    if (key === storageKey) return false;
    storageKey = key;
    currentNs = ns || null;
    let next = readKey(key);
    let adopted = false;
    if (!next && ns && opts && opts.adoptLegacy) {
      const legacy = readKey(KEY);
      if (hasData(legacy)) { next = legacy; adopted = true; }
    }
    db = next || defaultDB();
    lastSnapshot = JSON.stringify(db);
    if (adopted) {
      try { localStorage.setItem(storageKey, lastSnapshot); } catch (e) { /* nada */ }
    }
    return adopted;
  }

  function namespace() { return currentNs; }
  function storageKeyName() { return storageKey; }

  function dataCounts() {
    return {
      students: db.students.length,
      attendance: db.attendance.length,
      incidents: db.incidents.length,
      activities: (db.activities || []).length
    };
  }

  /* ---------- Aplicación de cambios remotos (sincronización) ---------- */
  function sameJSON(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  function applyRemoteUpsert(entity, row) {
    if (!row) return false;
    let changed = false;
    withRemote(function () {
      if (entity === 'settings') {
        const before = db.settings;
        const nextSettings = normalize({ settings: row }).settings;
        if (!sameJSON(before, nextSettings)) { db.settings = nextSettings; changed = true; }
      } else {
        const list = db[entity] || (db[entity] = []);
        const id = entity === 'settings' ? 1 : row.id;
        const index = list.findIndex(function (r) { return String(r.id) === String(id); });
        if (index === -1) { list.push(row); changed = true; }
        else if (!sameJSON(list[index], row)) { list[index] = row; changed = true; }
      }
      if (changed) save();
    });
    return changed;
  }

  function applyRemoteDelete(entity, id) {
    if (!entity || entity === 'settings') return false;
    let changed = false;
    withRemote(function () {
      const list = db[entity] || [];
      const next = list.filter(function (r) { return String(r.id) !== String(id); });
      if (next.length !== list.length) { db[entity] = next; changed = true; save(); }
    });
    return changed;
  }

  /* Reconciliación completa (una vez al día): reemplaza la lista local por la
     remota, conservando los cambios locales pendientes de subir. */
  function reconcileEntity(entity, rows, keepRow) {
    if (entity === 'settings') return false;
    let changed = false;
    withRemote(function () {
      const remote = (rows || []).filter(function (r) { return r && !r.deleted; }).map(function (r) { return r.row; });
      const map = new Map();
      remote.forEach(function (r) { map.set(String(r.id), r); });
      (db[entity] || []).forEach(function (r) {
        const info = keepRow ? keepRow(r.id) : null;
        if (!info) return;
        if (info.kind === 'delete') map.delete(String(r.id));
        else map.set(String(r.id), r);
      });
      const next = Array.from(map.values());
      if (!sameJSON(db[entity] || [], next)) { db[entity] = next; changed = true; }
      if (changed) save();
    });
    return changed;
  }

  function clearSyncData() {
    withRemote(function () {
      db = defaultDB();
      save();
    });
  }

  function persistenceOK() {
    try {
      localStorage.setItem('__test_sc__', '1');
      localStorage.removeItem('__test_sc__');
      return true;
    } catch (e) { return false; }
  }

  /* ---------- Estudiantes ---------- */
  function saveStudent(data, id) {
    if (!data.grade || db.settings.grades.indexOf(data.grade) === -1) {
      if (data.grade) db.settings.grades.push(data.grade);
    }
    if (id) {
      const student = db.students.find(s => s.id === id);
      if (student) Object.assign(student, data);
      save();
      return student;
    }
    const student = Object.assign({ id: uid() }, data);
    db.students.push(student);
    save();
    return student;
  }

  function deleteStudent(id) {
    db.students = db.students.filter(s => s.id !== id);
    db.attendance = db.attendance.filter(a => a.studentId !== id);
    db.incidents.forEach(i => { if (i.studentId === id) i.studentId = null; });
    (db.activities || []).forEach(a => {
      if (Array.isArray(a.studentIds) && a.studentIds.indexOf(id) !== -1) {
        a.studentIds = a.studentIds.filter(sid => sid !== id);
      }
    });
    save();
  }

  function getStudent(id) {
    return db.students.find(s => s.id === id) || null;
  }

  /* ---------- Asistencia ---------- */
  function getAttendanceMap(date) {
    const map = new Map();
    db.attendance.forEach(a => { if (a.date === date) map.set(a.studentId, a.status); });
    return map;
  }

  function saveAttendance(date, entries) {
    const existing = new Map();
    db.attendance.forEach(a => { if (a.date === date) existing.set(a.studentId, a); });
    entries.forEach(entry => {
      const record = existing.get(entry.studentId);
      if (record) record.status = entry.status;
      /* Id determinista por fecha y estudiante: si dos equipos registran la
         misma asistencia sin conexión, al sincronizar se fusionan en una sola. */
      else db.attendance.push({ id: 'att-' + date + '-' + entry.studentId, date: date, studentId: entry.studentId, status: entry.status });
    });
    save();
  }

  /* ---------- Incidencias ---------- */
  function snapshotName(studentId) {
    const s = getStudent(studentId);
    return s ? s.name : '';
  }

  function saveIncident(data, id) {
    const student = data.studentId ? getStudent(data.studentId) : null;
    if (!data.studentId) data.studentName = '';
    else data.studentName = snapshotName(data.studentId);
    /* El grado permite aplicar los permisos por grado en la nube (RLS). */
    if (student) data.grade = student.grade;
    else if (data.grade === undefined) data.grade = cloudIsTeacher() ? (Cloud.grade() || null) : null;
    if (id) {
      const item = db.incidents.find(i => i.id === id);
      if (item) {
        const patch = Object.assign({}, data);
        if (!('grade' in patch) || patch.grade === undefined) delete patch.grade;
        Object.assign(item, patch);
      }
      save();
      return item;
    }
    const item = Object.assign({ id: uid() }, data);
    const owner = cloudUid();
    if (owner && !item.createdBy) item.createdBy = owner;
    db.incidents.push(item);
    save();
    return item;
  }

  function deleteIncident(id) {
    db.incidents = db.incidents.filter(i => i.id !== id);
    save();
  }

  /* ---------- Actividades CBIT ---------- */
  function saveActivity(data, id) {
    if (id) {
      const item = db.activities.find(a => a.id === id);
      if (item) Object.assign(item, data);
      save();
      return item;
    }
    const item = Object.assign({ id: uid() }, data);
    const owner = cloudUid();
    if (owner && !item.createdBy) item.createdBy = owner;
    db.activities.push(item);
    save();
    return item;
  }

  function deleteActivity(id) {
    db.activities = db.activities.filter(a => a.id !== id);
    save();
  }

  function getActivity(id) {
    return db.activities.find(a => a.id === id) || null;
  }

  function demoActivities() {
    if (typeof CBIT_DEMO_ACTIVITIES === 'undefined') return [];
    return CBIT_DEMO_ACTIVITIES.map(function (a) {
      return {
        id: uid(),
        name: a.name,
        startDate: a.startDate,
        endDate: a.endDate || a.startDate,
        reportMonth: a.reportMonth || (a.startDate || '').slice(0, 7),
        modality: a.modality || '',
        accreditation: a.accreditation || '',
        type: a.type || '',
        tutors: a.tutors || '',
        mode: 'manual',
        studentIds: [],
        counts: a.counts || {}
      };
    });
  }

  function loadDemoActivities() {
    db.activities = demoActivities();
    save();
  }

  /* ---------- Configuracion y respaldos ---------- */
  function setSettings(patch) {
    Object.assign(db.settings, patch);
    save();
  }

  function reset() {
    db = defaultDB();
    save();
  }

  function backupJSON() {
    return JSON.stringify(db, null, 2);
  }

  function importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.students)) {
      throw new Error('El archivo no tiene el formato de respaldo esperado.');
    }
    db = normalize(parsed);
    db.students.forEach(s => { if (s.id) return; s.id = uid(); });
    save();
  }

  function storageBytes() {
    try { return new Blob([localStorage.getItem(storageKey) || '']).size; } catch (e) { return 0; }
  }

  /* ---------- Datos de ejemplo ---------- */
  function loadDemo() {
    const demo = defaultDB();
    demo.settings.schoolName = db.settings.schoolName || DEFAULT_SETTINGS.schoolName;

    const names = [
      ['Emilia Rodríguez', 'Preescolar', 'A', 'Ana Rodríguez', '6123-4567'],
      ['Tomás Fernández', 'Preescolar', 'A', 'Luis Fernández', '6987-1234'],
      ['Sara Martínez', 'Preescolar', 'B', 'Carla Martínez', '6555-8899'],
      ['Lucas Pérez', 'Preescolar', 'B', 'José Pérez', '6111-2233'],
      ['Valentina González', '1°', 'A', 'Marta González', '6777-4411'],
      ['Sebastián Díaz', '1°', 'A', 'Raúl Díaz', '6222-3344'],
      ['Daniela Torres', '1°', 'B', 'Elena Torres', '6333-5566'],
      ['Nicolás Ramírez', '1°', 'B', 'Pedro Ramírez', '6444-7788'],
      ['Sofía Herrera', '2°', 'A', 'Lucía Herrera', '6999-1122'],
      ['Alejandro Castro', '2°', 'A', 'Miguel Castro', '6155-9988'],
      ['Mariana Vargas', '2°', 'B', 'Rosa Vargas', '6677-3322'],
      ['Diego Morales', '2°', 'B', 'Jorge Morales', '6888-4455'],
      ['Gabriela Ortiz', '3°', 'A', 'Paola Ortiz', '6112-8899'],
      ['Andrés Rojas', '3°', 'A', 'Óscar Rojas', '6223-7766'],
      ['Lucía Medina', '3°', 'B', 'Carmen Medina', '6334-5544'],
      ['Emmanuel Sánchez', '3°', 'B', 'Rafael Sánchez', '6445-3322'],
      ['Valentina Cruz', '4°', 'A', 'Sonia Cruz', '6556-1100'],
      ['Samuel Jiménez', '4°', 'A', 'Alberto Jiménez', '6667-9900'],
      ['Isabella Navarro', '4°', 'B', 'Patricia Navarro', '6778-8811'],
      ['Adrián Domínguez', '4°', 'B', 'Fernando Domínguez', '6889-7722'],
      ['Camila Suárez', '5°', 'A', 'Beatriz Suárez', '6990-6633'],
      ['Thiago Blanco', '5°', 'A', 'Ricardo Blanco', '6101-5544'],
      ['Daniela Aguilar', '5°', 'B', 'Verónica Aguilar', '6212-4455'],
      ['Mateo Salazar', '5°', 'B', 'Gustavo Salazar', '6323-3366'],
      ['Paula Castillo', '6°', 'A', 'Mónica Castillo', '6434-2277'],
      ['Rodrigo Vega', '6°', 'A', 'Alberto Vega', '6545-1188'],
      ['Valentina Pineda', '6°', 'B', 'Gloria Pineda', '6656-0099'],
      ['Samuel Quintero', '6°', 'B', 'Héctor Quintero', '6767-9900']
    ];

    demo.students = names.map(function (n, index) {
      return {
        id: uid(), name: n[0], grade: n[1], group: n[2], guardian: n[3], phone: n[4],
        sex: index % 2 === 0 ? 'F' : 'M', status: 'activo', notes: ''
      };
    });

    const today = new Date();
    const start = new Date(today.getFullYear(), today.getMonth() - 2, 1);
    const statuses = [
      { key: 'presente', weight: 0.88, label: 'presente' },
      { key: 'tarde', weight: 0.05, label: 'tarde' },
      { key: 'ausente', weight: 0.045, label: 'ausente' },
      { key: 'justificado', weight: 0.025, label: 'justificado' }
    ];

    function pickStatus() {
      const r = Math.random();
      let acc = 0;
      for (const s of statuses) {
        acc += s.weight;
        if (r <= acc) return s.key;
      }
      return 'presente';
    }

    const cursor = new Date(start);
    while (cursor <= today) {
      const day = cursor.getDay();
      if (day !== 0 && day !== 6) {
        const date = toISO(cursor);
        demo.students.forEach(function (student) {
          demo.attendance.push({ id: uid(), date: date, studentId: student.id, status: pickStatus() });
        });
      }
      cursor.setDate(cursor.getDate() + 1);
    }

    const incidentTypes = [
      ['Conducta', 'Alta', 'Se presentó una situación de indisciplina durante el recreo.'],
      ['Académica', 'Media', 'El estudiante no entregó la tarea asignada.'],
      ['Salud', 'Alta', 'El estudiante presentó fiebre y fue retirado por su acudiente.'],
      ['Asistencia', 'Baja', 'Llegó tarde por tercera vez en la semana.'],
      ['Conducta', 'Baja', 'Uso inadecuado del teléfono en clase.'],
      ['Académica', 'Alta', 'Bajo rendimiento en la evaluación de matemáticas.'],
      ['Salud', 'Media', 'Molestia estomacal durante la jornada.'],
      ['Otro', 'Baja', 'Se comunicó a la familia por una situación particular.']
    ];

    for (let i = 0; i < 14; i++) {
      const student = demo.students[Math.floor(Math.random() * demo.students.length)];
      const t = incidentTypes[i % incidentTypes.length];
      const d = new Date(today.getFullYear(), today.getMonth() - (i < 8 ? 0 : 1), 1 + Math.floor(Math.random() * 27));
      if (d > today) continue;
      demo.incidents.push({
        id: uid(),
        date: toISO(d),
        studentId: student.id,
        studentName: student.name,
        type: t[0],
        severity: t[1],
        description: t[2],
        followUp: i % 3 === 0 ? 'Se informó al acudiente.' : ''
      });
    }

    demo.activities = demoActivities();

    db = demo;
    save();
  }

  return {
    get db() { return db; },
    uid: uid,
    save: save,
    persistenceOK: persistenceOK,
    switchNamespace: switchNamespace,
    namespace: namespace,
    storageKeyName: storageKeyName,
    hasData: hasData,
    dataCounts: dataCounts,
    applyRemoteUpsert: applyRemoteUpsert,
    applyRemoteDelete: applyRemoteDelete,
    reconcileEntity: reconcileEntity,
    clearSyncData: clearSyncData,
    saveStudent: saveStudent,
    deleteStudent: deleteStudent,
    getStudent: getStudent,
    getAttendanceMap: getAttendanceMap,
    saveAttendance: saveAttendance,
    saveIncident: saveIncident,
    deleteIncident: deleteIncident,
    saveActivity: saveActivity,
    deleteActivity: deleteActivity,
    getActivity: getActivity,
    loadDemoActivities: loadDemoActivities,
    setSettings: setSettings,
    reset: reset,
    loadDemo: loadDemo,
    backupJSON: backupJSON,
    importJSON: importJSON,
    storageBytes: storageBytes
  };
})();
