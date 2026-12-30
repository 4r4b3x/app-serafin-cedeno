/* Sincronización offline-first contra Supabase.
   - Store sigue siendo la fuente local (localStorage): la app funciona sin internet.
   - Cada cambio local se encola en una "bandeja de salida" (outbox) por usuario.
   - Al reconectar se sube la bandeja (upserts por lote y bajas lógicas) y luego se
     descarga lo nuevo de otras personas usando el cursor `rev` de cada tabla.
   - Los conflictos se resuelven por "última escritura gana" (lo que se sube al
     final prevalece). Cada registro tiene un solo cambio pendiente (se fusionan). */
const Sync = (function () {
  'use strict';

  const PRIORITY = ['settings', 'students', 'activities', 'incidents', 'attendance'];
  const TABLE = {
    settings: 'school_settings',
    students: 'students',
    activities: 'activities',
    incidents: 'incidents',
    attendance: 'attendance'
  };
  const ENTITY_LABEL = {
    settings: 'Configuración',
    students: 'Estudiante',
    activities: 'Actividad',
    incidents: 'Incidencia',
    attendance: 'Asistencia'
  };
  const PAGE = 500;
  const FULL_PAGE = 1000;
  const PUSH_CHUNK = 200;
  const DELETE_CHUNK = 20;
  const INTERVAL_MS = 30000;
  const OUTBOX_PREFIX = 'escuela_serafin_cedeno_sync_outbox_';
  const META_PREFIX = 'escuela_serafin_cedeno_sync_meta_';

  let ns = null;
  let initialized = false;
  let outbox = [];
  let meta = defaultMeta();
  let syncing = false;
  let again = false;
  let lastRun = null;
  let interval = null;
  let scheduled = null;
  let attached = false;
  const stateCache = { status: 'idle', error: null };
  const listeners = { status: [], data: [], failed: [] };

  function defaultMeta() { return { cursors: {}, lastSync: null, lastError: null, scope: null, lastFullPull: null, migrationPending: false }; }
  function active() { return typeof Cloud !== 'undefined' && Cloud.mode() === 'cloud' && !!Cloud.uid(); }
  function outboxKey() { return OUTBOX_PREFIX + ns; }
  function metaKey() { return META_PREFIX + ns; }

  /* ---------- Persistencia local de la cola ---------- */
  function load() {
    outbox = [];
    meta = defaultMeta();
    if (!ns) return;
    try {
      const raw = JSON.parse(localStorage.getItem(outboxKey()) || '[]');
      outbox = Array.isArray(raw) ? raw.filter(function (o) { return o && o.entity && o.table && o.opId; }) : [];
    } catch (e) { outbox = []; }
    try {
      const saved = JSON.parse(localStorage.getItem(metaKey()) || 'null');
      if (saved && typeof saved === 'object') {
        meta = Object.assign(defaultMeta(), saved);
        meta.cursors = meta.cursors && typeof meta.cursors === 'object' ? meta.cursors : {};
      }
    } catch (e) { meta = defaultMeta(); }
  }

  function persistOutbox() {
    if (!ns) return;
    try { localStorage.setItem(outboxKey(), JSON.stringify(outbox)); } catch (e) { /* almacenamiento lleno */ }
  }

  function saveMeta() {
    if (!ns) return;
    try { localStorage.setItem(metaKey(), JSON.stringify(meta)); } catch (e) { /* nada */ }
  }

  function init() {
    if (!active()) { ns = null; initialized = false; outbox = []; meta = defaultMeta(); return; }
    const current = Cloud.uid();
    /* El ámbito (rol + grado) puede cambiar sin cambiar de usuario: hay que
       revisarlo también cuando la sesión ya estaba inicializada. */
    const scope = (Cloud.role() || '') + '|' + (Cloud.grade() || '');
    if (initialized && ns === current && meta.scope === scope) return;
    if (!initialized || ns !== current) {
      ns = current;
      initialized = true;
      load();
    }
    /* Si al usuario le cambiaron el rol o el grado, su caché local puede tener
       datos de otro ámbito: se vacía la caché (no la cola de salida) y se vuelve
       a descargar desde cero lo que ahora tiene permitido ver. */
    if (meta.scope && meta.scope !== scope) {
      if (typeof Store !== 'undefined' && Store.clearSyncData) Store.clearSyncData();
      meta.cursors = {};
      meta.lastSync = null;
      meta.lastError = null;
      meta.lastFullPull = null;
      meta.migrationPending = false;
    }
    meta.scope = scope;
    saveMeta();
  }

  /* Fecha local (AAAA-MM-DD) para la reconciliación diaria. */
  function todayStr() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------- Conversión entre el modelo local y las columnas de Supabase ---------- */
  function toRemote(entity, o) {
    o = o || {};
    if (entity === 'settings') return { id: 1, data: o };
    if (entity === 'students') {
      return {
        id: o.id, name: o.name || '', grade: o.grade || '', group_name: o.group || '',
        sex: o.sex || '', guardian: o.guardian || '', phone: o.phone || '',
        status: o.status === 'inactivo' ? 'inactivo' : 'activo', notes: o.notes || ''
      };
    }
    if (entity === 'attendance') {
      return { id: o.id, date: o.date, student_id: o.studentId, status: o.status };
    }
    if (entity === 'incidents') {
      return {
        id: o.id, date: o.date, student_id: o.studentId || null, grade: o.grade || null,
        student_name: o.studentName || '', type: o.type || 'Otro',
        severity: o.severity || 'Media', description: o.description || '', follow_up: o.followUp || ''
      };
    }
    if (entity === 'activities') {
      return {
        id: o.id, name: o.name || '', start_date: o.startDate || null,
        end_date: o.endDate || o.startDate || null,
        report_month: o.reportMonth || String(o.startDate || '').slice(0, 7),
        modality: o.modality || '', accreditation: o.accreditation || '', type: o.type || '',
        tutors: o.tutors || '', mode: o.mode === 'manual' ? 'manual' : 'students',
        student_ids: Array.isArray(o.studentIds) ? o.studentIds : [],
        counts: (o.counts && typeof o.counts === 'object') ? o.counts : {}
      };
    }
    return o;
  }

  function fromRemote(entity, row) {
    if (entity === 'settings') return row.data || {};
    if (entity === 'students') {
      return {
        id: row.id, name: row.name || '', grade: row.grade || '', group: row.group_name || '',
        sex: row.sex || '', guardian: row.guardian || '', phone: row.phone || '',
        status: row.status === 'inactivo' ? 'inactivo' : 'activo', notes: row.notes || ''
      };
    }
    if (entity === 'attendance') {
      return { id: row.id, date: row.date, studentId: row.student_id, status: row.status };
    }
    if (entity === 'incidents') {
      return {
        id: row.id, date: row.date, studentId: row.student_id || null, grade: row.grade || null,
        studentName: row.student_name || '', type: row.type || 'Otro',
        severity: row.severity || 'Media', description: row.description || '',
        followUp: row.follow_up || '', createdBy: row.created_by || null
      };
    }
    if (entity === 'activities') {
      return {
        id: row.id, name: row.name || '', startDate: row.start_date || '',
        endDate: row.end_date || row.start_date || '',
        reportMonth: row.report_month || String(row.start_date || '').slice(0, 7),
        modality: row.modality || '', accreditation: row.accreditation || '', type: row.type || '',
        tutors: row.tutors || '', mode: row.mode === 'manual' ? 'manual' : 'students',
        studentIds: Array.isArray(row.student_ids) ? row.student_ids : [],
        counts: (row.counts && typeof row.counts === 'object') ? row.counts : {},
        createdBy: row.created_by || null
      };
    }
    return row;
  }

  /* ---------- Cola de salida ---------- */
  function ensureInit() {
    if (!ns && active()) init();
    if (!ns) init();
  }

  /* Varios cambios seguidos (carga de demo, importar respaldo, subir todo)
     se encolan en lote para guardar la bandeja una sola vez. */
  let batchDepth = 0;
  let batchDirty = false;
  function flushBatch() {
    persistOutbox();
    emit('status');
    schedule(1200);
  }
  function inBatch(fn) {
    batchDepth++;
    try { fn(); } finally {
      batchDepth--;
      if (batchDepth === 0 && batchDirty) { batchDirty = false; flushBatch(); }
    }
  }

  function enqueue(entity, id, kind, local) {
    if (!active()) return null;
    ensureInit();
    if (!TABLE[entity] || !ns) return null;
    const entityId = entity === 'settings' ? 1 : id;
    const op = {
      opId: Store.uid(), entity: entity, table: TABLE[entity], id: entityId,
      kind: kind === 'delete' ? 'delete' : 'upsert', ts: Date.now()
    };
    if (op.kind === 'upsert') {
      op.data = toRemote(entity, local);
      if (entity !== 'settings') op.data.deleted_at = null;
    }
    /* Un solo cambio pendiente por registro: el más reciente reemplaza al anterior
       (también a uno que haya fallado). */
    outbox = outbox.filter(function (o) { return !(o.entity === entity && String(o.id) === String(entityId)); });
    outbox.push(op);
    if (batchDepth > 0) batchDirty = true;
    else flushBatch();
    return op;
  }

  function sortKeys(value) {
    if (Array.isArray(value)) return value.map(sortKeys);
    if (value && typeof value === 'object') {
      const out = {};
      Object.keys(value).sort().forEach(function (k) { out[k] = sortKeys(value[k]); });
      return out;
    }
    return value;
  }

  function sig(entity, row) {
    const copy = Object.assign({}, row);
    if (entity === 'activities' || entity === 'incidents') delete copy.createdBy;
    return JSON.stringify(sortKeys(copy));
  }

  function diffEntity(entity, prevRows, nextRows) {
    if (!active()) return;
    ensureInit();
    const prev = new Map();
    (prevRows || []).forEach(function (r) { if (r && r.id) prev.set(String(r.id), r); });
    const next = new Map();
    (nextRows || []).forEach(function (r) { if (r && r.id) next.set(String(r.id), r); });
    prev.forEach(function (row, id) { if (!next.has(id)) enqueue(entity, row.id, 'delete'); });
    next.forEach(function (row, id) {
      const old = prev.get(id);
      if (!old || sig(entity, old) !== sig(entity, row)) enqueue(entity, row.id, 'upsert', row);
    });
  }

  function diffAndEnqueue(prevDb, nextDb) {
    if (!active() || !prevDb || !nextDb) return;
    ensureInit();
    inBatch(function () {
      ['students', 'attendance', 'incidents', 'activities'].forEach(function (entity) {
        diffEntity(entity, prevDb[entity], nextDb[entity]);
      });
      if (JSON.stringify(sortKeys(prevDb.settings)) !== JSON.stringify(sortKeys(nextDb.settings))) {
        enqueue('settings', 1, 'upsert', nextDb.settings);
      }
    });
  }

  function enqueueAll(db) {
    if (!active() || !db) return;
    ensureInit();
    inBatch(function () {
      ['students', 'attendance', 'incidents', 'activities'].forEach(function (entity) {
        (db[entity] || []).forEach(function (row) { if (row && row.id) enqueue(entity, row.id, 'upsert', row); });
      });
      enqueue('settings', 1, 'upsert', db.settings);
    });
  }

  /* Hay un cambio local (pendiente o fallido) que aún no debe pisarse con lo
     que llegue de la nube. */
  function hasPending(entity, id) {
    return outbox.some(function (o) {
      return o.entity === entity && String(o.id) === String(id);
    });
  }

  function pendingCount() { return outbox.filter(function (o) { return !o.failed; }).length; }
  function failedCount() { return outbox.filter(function (o) { return !!o.failed; }).length; }

  function failedList() {
    return outbox.filter(function (o) { return !!o.failed; }).map(function (o) {
      return { opId: o.opId, entity: o.entity, id: o.id, kind: o.kind, error: o.error || 'Error desconocido', ts: o.failedAt || o.ts };
    });
  }

  function removeOps(ops) {
    const ids = new Set(ops.map(function (o) { return o.opId; }));
    outbox = outbox.filter(function (o) { return !ids.has(o.opId); });
    persistOutbox();
  }

  function markFailed(op, message) {
    const target = outbox.find(function (o) { return o.opId === op.opId; });
    if (!target) return;
    target.failed = true;
    target.error = String(message || 'Error desconocido').slice(0, 400);
    target.failedAt = Date.now();
    persistOutbox();
    emit('failed');
    emit('status');
  }

  function isTransient(err) {
    return !!(err && (err.network || err.auth || !err.status || err.status >= 500 || err.status === 429));
  }

  /* ---------- Subida y descarga ---------- */
  async function sendBatch(entity, ops) {
    const table = TABLE[entity];
    if (ops[0].kind === 'delete') {
      if (entity === 'settings') return;
      const list = ops.map(function (o) { return '"' + String(o.id).replace(/"/g, '') + '"'; }).join(',');
      await Cloud.rest(table + '?id=in.(' + encodeURIComponent(list) + ')', {
        method: 'PATCH',
        body: { deleted_at: new Date().toISOString() },
        prefer: 'return=minimal'
      });
      return;
    }
    await Cloud.rest(table + '?on_conflict=id', {
      method: 'POST',
      body: ops.map(function (o) { return o.data; }),
      prefer: 'resolution=merge-duplicates,return=minimal'
    });
  }

  async function pushAll() {
    let pushed = 0;
    for (let guard = 0; guard < 3000; guard++) {
      const pending = outbox.filter(function (o) { return !o.failed; });
      if (!pending.length) break;
      let entity = null;
      for (let i = 0; i < PRIORITY.length; i++) {
        if (pending.some(function (o) { return o.entity === PRIORITY[i]; })) { entity = PRIORITY[i]; break; }
      }
      if (!entity) break;
      const mine = pending.filter(function (o) { return o.entity === entity; });
      const upserts = mine.filter(function (o) { return o.kind === 'upsert'; });
      const deletes = mine.filter(function (o) { return o.kind === 'delete'; });
      const batch = upserts.length ? upserts.slice(0, PUSH_CHUNK) : deletes.slice(0, DELETE_CHUNK);
      try {
        await sendBatch(entity, batch);
        removeOps(batch);
        pushed += batch.length;
      } catch (err) {
        if (isTransient(err)) throw err;
        if (batch.length === 1) {
          markFailed(batch[0], err.message || String(err));
          continue;
        }
        /* Fallo permanente en un lote: reintentar uno por uno para aislar el registro. */
        for (let i = 0; i < batch.length; i++) {
          const op = batch[i];
          if (!outbox.some(function (o) { return o.opId === op.opId; })) continue;
          try {
            await sendBatch(entity, [op]);
            removeOps([op]);
            pushed++;
          } catch (e2) {
            if (isTransient(e2)) throw e2;
            markFailed(op, e2.message || String(e2));
          }
        }
      }
    }
    return pushed;
  }

  async function pullAll() {
    let seen = 0;
    let applied = 0;
    for (let e = 0; e < PRIORITY.length; e++) {
      const entity = PRIORITY[e];
      let cursor = Number(meta.cursors[entity] || 0);
      for (let page = 0; page < 500; page++) {
        const rows = await Cloud.rest(TABLE[entity] + '?rev=gt.' + cursor + '&order=rev.asc&limit=' + PAGE);
        if (!Array.isArray(rows) || !rows.length) break;
        let batchApplied = 0;
        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          const rev = Number(row.rev) || cursor;
          if (rev > cursor) cursor = rev;
          seen++;
          if (entity === 'settings') {
            if (!hasPending('settings', 1) && row.data && typeof row.data === 'object') {
              Store.applyRemoteUpsert('settings', row.data);
              batchApplied++;
            }
            continue;
          }
          const id = row.id;
          if (hasPending(entity, id)) continue;
          if (row.deleted_at) {
            if (Store.applyRemoteDelete(entity, id)) batchApplied++;
          } else {
            Store.applyRemoteUpsert(entity, fromRemote(entity, row));
            batchApplied++;
          }
        }
        meta.cursors[entity] = cursor;
        saveMeta();
        if (batchApplied > 0) {
          Store.save();
          applied += batchApplied;
        }
        if (rows.length < PAGE) break;
      }
    }
    return { seen: seen, applied: applied };
  }

  function pendingInfo(entity) {
    const map = new Map();
    outbox.forEach(function (o) {
      if (!o.failed && o.entity === entity) map.set(String(o.id), { kind: o.kind });
    });
    return function (id) { return map.get(String(id)) || null; };
  }

  /* Descarga completa (una vez al día o tras cambios de rol/grado). Sirve para
     reconciliar la caché: elimina registros que ya no están en la nube o que
     salieron de nuestro ámbito (por ejemplo, un estudiante que cambió de grado),
     sin tocar los cambios locales aún pendientes de subir. */
  async function pullFull() {
    let seen = 0;
    let applied = 0;
    for (let e = 0; e < PRIORITY.length; e++) {
      const entity = PRIORITY[e];
      if (entity === 'settings') {
        const rowsS = await Cloud.rest(TABLE[entity] + '?rev=gt.0&order=rev.asc&limit=10');
        let maxRev = 0;
        (Array.isArray(rowsS) ? rowsS : []).forEach(function (row) {
          const rev = Number(row.rev) || 0;
          if (rev > maxRev) maxRev = rev;
          seen++;
          if (!hasPending('settings', 1) && row.data && typeof row.data === 'object') {
            if (Store.applyRemoteUpsert('settings', row.data)) applied++;
          }
        });
        meta.cursors[entity] = Math.max(Number(meta.cursors[entity] || 0), maxRev);
        saveMeta();
        continue;
      }
      const keep = pendingInfo(entity);
      let maxRev = 0;
      for (let page = 0; page < 2000; page++) {
        const rows = await Cloud.rest(TABLE[entity] + '?select=*&order=rev.asc&limit=' + FULL_PAGE + '&offset=' + (page * FULL_PAGE));
        if (!Array.isArray(rows) || !rows.length) break;
        rows.forEach(function (row) {
          const rev = Number(row.rev) || 0;
          if (rev > maxRev) maxRev = rev;
        });
        const mapped = rows.map(function (row) {
          return { deleted: !!row.deleted_at, row: fromRemote(entity, row) };
        });
        seen += rows.length;
        if (Store.reconcileEntity(entity, mapped, keep)) applied++;
        /* Seguimos hasta recibir una página vacía: si el servidor limita el
           número de filas por página (max-rows) no perdemos registros. */
      }
      meta.cursors[entity] = Math.max(Number(meta.cursors[entity] || 0), maxRev);
      saveMeta();
    }
    return { seen: seen, applied: applied };
  }

  /* ---------- Migración de datos locales a la nube ---------- */
  function markMigrationPending() {
    if (!active()) return;
    ensureInit();
    meta.migrationPending = true;
    saveMeta();
    emit('status');
  }

  function migrationState() {
    const counts = (typeof Store !== 'undefined' && Store.dataCounts) ? Store.dataCounts() : { students: 0, attendance: 0, incidents: 0, activities: 0 };
    return { pending: !!meta.migrationPending, counts: counts };
  }

  async function uploadLocalAll() {
    if (!active()) return { ok: false, status: 'local' };
    ensureInit();
    enqueueAll(Store.db);
    meta.migrationPending = false;
    meta.lastFullPull = null;
    saveMeta();
    emit('status');
    return syncNow('upload-local');
  }

  async function discardLocalCopy() {
    if (!active()) return { ok: false, status: 'local' };
    ensureInit();
    if (typeof Store !== 'undefined' && Store.clearSyncData) Store.clearSyncData();
    meta.migrationPending = false;
    meta.cursors = {};
    meta.lastFullPull = null;
    saveMeta();
    emit('status');
    return syncNow('discard-local');
  }

  async function syncNow(reason) {
    if (!active()) return { ok: false, status: 'local' };
    if (syncing) { again = true; return lastRun || { ok: true, status: stateCache.status }; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      stateCache.status = 'offline';
      emit('status');
      return { ok: false, status: 'offline', offline: true, pending: pendingCount() };
    }
    ensureInit();
    syncing = true;
    let result = null;
    try {
      stateCache.status = 'syncing';
      emit('status');
      const s = await Cloud.ensureSession();
      if (!s) {
        result = { ok: false, auth: true, status: 'auth', error: 'Tu sesión venció. Inicia sesión nuevamente.', pending: pendingCount() };
        stateCache.status = 'auth';
        return result;
      }
      const pushed = await pushAll();
      let pull;
      if (!meta.migrationPending && meta.lastFullPull !== todayStr()) {
        pull = await pullFull();
        meta.lastFullPull = todayStr();
      } else {
        pull = await pullAll();
      }
      if (pull.applied > 0) emit('data');
      meta.lastSync = new Date().toISOString();
      meta.lastError = null;
      saveMeta();
      const pending = pendingCount();
      stateCache.status = pending ? 'pending' : 'online';
      stateCache.error = null;
      result = {
        ok: true, pushed: pushed, seen: pull.seen, applied: pull.applied, changed: pull.applied > 0,
        pending: pending, failed: failedCount(), status: stateCache.status, at: meta.lastSync, reason: reason || 'auto'
      };
      return result;
    } catch (err) {
      const auth = !!(err && (err.auth || err.status === 401));
      const offline = !!(err && err.network);
      stateCache.status = auth ? 'auth' : offline ? 'offline' : 'error';
      stateCache.error = (err && err.message) || String(err);
      meta.lastError = stateCache.error;
      saveMeta();
      result = {
        ok: false, auth: auth, status: stateCache.status, error: stateCache.error,
        pending: pendingCount(), failed: failedCount()
      };
      return result;
    } finally {
      if (result) lastRun = result;
      syncing = false;
      emit('status');
      if (result && result.ok && (pendingCount() > 0 || again)) {
        again = false;
        schedule(1500);
      } else {
        again = false;
      }
    }
  }

  /* ---------- Temporizadores y eventos del navegador ---------- */
  function schedule(ms) {
    if (!active()) return;
    if (typeof setTimeout !== 'function') return;
    if (scheduled) clearTimeout(scheduled);
    scheduled = setTimeout(function () { scheduled = null; syncNow('auto'); }, ms);
    if (scheduled && typeof scheduled.unref === 'function') scheduled.unref();
  }

  function onOnline() { if (active()) syncNow('online'); }
  function onOffline() {
    if (!active()) return;
    if (!syncing) stateCache.status = 'offline';
    emit('status');
  }
  function onVisibility() {
    if (typeof document !== 'undefined' && !document.hidden && active()) syncNow('visible');
  }

  function attach() {
    if (attached || typeof window === 'undefined' || !window.addEventListener) return;
    attached = true;
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);
  }

  async function start() {
    if (!active()) return { ok: false, status: 'local' };
    init();
    attach();
    if (interval) clearInterval(interval);
    interval = setInterval(function () {
      if (typeof document !== 'undefined' && document.hidden) return;
      syncNow('interval');
    }, INTERVAL_MS);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) stateCache.status = 'offline';
    return syncNow('start');
  }

  function stop() {
    if (interval) { clearInterval(interval); interval = null; }
    if (scheduled) { clearTimeout(scheduled); scheduled = null; }
  }

  /* Al cerrar sesión: detiene temporizadores y olvida el estado en memoria.
     La bandeja de salida y el cursor quedan guardados por usuario. */
  function reset() {
    stop();
    ns = null;
    initialized = false;
    outbox = [];
    meta = defaultMeta();
    lastRun = null;
    syncing = false;
    again = false;
    stateCache.status = 'idle';
    stateCache.error = null;
  }

  async function retryFailed() {
    outbox.forEach(function (o) {
      if (o.failed) { o.failed = false; delete o.error; delete o.failedAt; }
    });
    persistOutbox();
    emit('status');
    return syncNow('retry-failed');
  }

  function discardFailed() {
    outbox = outbox.filter(function (o) { return !o.failed; });
    persistOutbox();
    emit('failed');
    emit('status');
  }

  function state() {
    return {
      status: stateCache.status,
      pending: pendingCount(),
      failed: failedCount(),
      lastSync: meta.lastSync,
      error: stateCache.error || meta.lastError || '',
      syncing: syncing,
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
      mode: active() ? 'cloud' : 'local'
    };
  }

  function emit(event, payload) {
    (listeners[event] || []).forEach(function (fn) {
      try { fn(payload); } catch (e) { console.error(e); }
    });
  }

  function on(event, fn) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
    return function () { listeners[event] = listeners[event].filter(function (f) { return f !== fn; }); };
  }

  return {
    init: init,
    start: start,
    stop: stop,
    reset: reset,
    syncNow: syncNow,
    schedule: schedule,
    active: active,
    enqueue: enqueue,
    diffEntity: diffEntity,
    diffAndEnqueue: diffAndEnqueue,
    enqueueAll: enqueueAll,
    markMigrationPending: markMigrationPending,
    migrationState: migrationState,
    uploadLocalAll: uploadLocalAll,
    discardLocalCopy: discardLocalCopy,
    pendingCount: pendingCount,
    failedCount: failedCount,
    failedList: failedList,
    retryFailed: retryFailed,
    discardFailed: discardFailed,
    state: state,
    on: on,
    entityLabel: function (entity) { return ENTITY_LABEL[entity] || entity; },
    toRemote: toRemote,
    fromRemote: fromRemote
  };
})();
