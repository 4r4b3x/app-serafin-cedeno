/* Conexión con Supabase: configuración, sesión (login/registro/recuperación) y
   peticiones REST. Sin dependencias externas: usa fetch contra la API de Supabase.
   En modo local (sin URL/clave) todo devuelve un usuario "Director local". */
const Cloud = (function () {
  'use strict';

  const CFG_KEY = 'escuela_serafin_cedeno_cloud_config';
  const SESSION_KEY = 'escuela_serafin_cedeno_cloud_session';
  const PROFILES_CACHE_KEY = 'escuela_serafin_cedeno_cloud_profiles';
  const TIMEOUT_MS = 20000;
  const DEFAULT_OFFLINE_MSG = 'Sin conexión con la nube. Los cambios se guardarán en este equipo.';

  let cfg = null;
  let session = null;
  let recovery = null;
  const listeners = { login: [], logout: [], expired: [], profile: [], profiles: [] };

  /* ---------- Configuración ---------- */
  function readConfig() {
    let base = {};
    try { base = (typeof window !== 'undefined' && window.APP_CONFIG) || {}; } catch (e) { base = {}; }
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { saved = null; }
    const url = String((saved && saved.url) || base.supabaseUrl || '').trim().replace(/\/+$/, '');
    const key = String((saved && saved.key) || base.supabaseAnonKey || '').trim();
    if (!/^https?:\/\/[^\s]+$/i.test(url) || !key) return null;
    return { url: url, key: key, source: saved && saved.url ? 'local' : 'config' };
  }

  function reloadConfig() { cfg = readConfig(); return cfg; }

  function config() { return cfg; }
  function enabled() { return !!cfg; }
  function mode() { return cfg ? 'cloud' : 'local'; }
  function localOverride() {
    try { return !!JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { return false; }
  }

  function configure(url, key) {
    const cleanUrl = String(url || '').trim().replace(/\/+$/, '');
    const cleanKey = String(key || '').trim();
    if (!/^https?:\/\/[^\s]+$/i.test(cleanUrl)) throw new Error('La URL debe empezar por https:// (o http:// para pruebas).');
    if (!cleanKey) throw new Error('Falta la clave anon (anon public key) del proyecto.');
    try { localStorage.setItem(CFG_KEY, JSON.stringify({ url: cleanUrl, key: cleanKey })); } catch (e) { throw new Error('No se pudo guardar la configuración en este navegador.'); }
    reloadConfig();
    return cfg;
  }

  function clearConfig() {
    try { localStorage.removeItem(CFG_KEY); } catch (e) { /* nada */ }
    reloadConfig();
  }

  /* ---------- Utilidades HTTP ---------- */
  function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

  function networkError(cause) {
    const err = new Error(DEFAULT_OFFLINE_MSG);
    err.network = true;
    err.cause = cause;
    return err;
  }

  async function rawFetch(url, options, timeoutMs) {
    const opts = Object.assign({}, options || {});
    let timer = null;
    if (typeof AbortController !== 'undefined') {
      const controller = new AbortController();
      opts.signal = controller.signal;
      timer = setTimeout(function () { controller.abort(); }, timeoutMs || TIMEOUT_MS);
    }
    try {
      return await fetch(url, opts);
    } catch (e) {
      throw networkError(e);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function parseResponse(res) {
    let text = '';
    try { text = await res.text(); } catch (e) { text = ''; }
    if (!text) return null;
    try { return JSON.parse(text); } catch (e) { return text; }
  }

  function errorMessage(data, fallback) {
    if (!data) return fallback || 'Error de conexión con el servidor.';
    if (typeof data === 'string') return data;
    return data.error_description || data.msg || data.message || data.error || data.hint || fallback || 'Error del servidor.';
  }

  function humanAuthError(data) {
    const raw = errorMessage(data, 'No se pudo completar la operación.');
    const msg = String(raw).toLowerCase();
    if (msg.indexOf('invalid login') !== -1 || msg.indexOf('invalid credentials') !== -1) return 'Correo o contraseña incorrectos.';
    if (msg.indexOf('email_provider_disabled') !== -1 || msg.indexOf('email logins are disabled') !== -1 || msg.indexOf('email signups are disabled') !== -1 || (msg.indexOf('email provider') !== -1 && msg.indexOf('disabled') !== -1)) {
      return 'El acceso con correo está desactivado en Supabase. Actívalo en Authentication → Providers → Email (deja “Confirm email” desactivado y “Allow new users to sign up” activado) y guarda los cambios.';
    }
    if (msg.indexOf('email not confirmed') !== -1) return 'Debes confirmar tu correo antes de iniciar sesión.';
    if (msg.indexOf('already registered') !== -1 || msg.indexOf('already been registered') !== -1 || msg.indexOf('user already exists') !== -1) return 'Ya existe una cuenta con ese correo.';
    if (msg.indexOf('password') !== -1 && (msg.indexOf('least') !== -1 || msg.indexOf('short') !== -1 || msg.indexOf('weak') !== -1)) return 'La contraseña es demasiado corta (mínimo 6 caracteres).';
    if (msg.indexOf('rate') !== -1 || msg.indexOf('too many') !== -1) return 'Demasiados intentos. Espera unos minutos e intenta de nuevo.';
    if (msg.indexOf('unable to validate email') !== -1) return 'El correo no tiene un formato válido.';
    if (msg.indexOf('signups not allowed') !== -1 || msg.indexOf('signup') !== -1 && msg.indexOf('disabled') !== -1) return 'El registro de cuentas está desactivado en Supabase. Crea el usuario en Authentication → Users.';
    return raw;
  }

  function authHeaders(extra) {
    return Object.assign({ apikey: cfg.key, 'Content-Type': 'application/json' }, extra || {});
  }

  /* ---------- Sesión ---------- */
  function persistSession() {
    try {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    } catch (e) { /* almacenamiento lleno o bloqueado */ }
  }

  function restoreSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      session = raw ? JSON.parse(raw) : null;
    } catch (e) { session = null; }
    if (session && !(session.access_token && session.user && session.user.id && session.profile)) session = null;
    return session;
  }

  function uid() { return session && session.user ? session.user.id : null; }
  function currentSession() { return session; }
  function user() {
    if (!enabled()) return { id: null, email: '', full_name: 'Dirección', role: 'director', grade: '', active: true, local: true };
    return session && session.profile ? session.profile : null;
  }
  function profile() { return session ? session.profile : null; }
  function role() { const u = user(); return u ? u.role : ''; }
  function isDirector() { return role() === 'director'; }
  function isTeacher() { return role() === 'docente'; }
  function grade() { const u = user(); return u && u.role === 'docente' ? (u.grade || '') : ''; }
  function scopeGrade(value) { return isTeacher() ? grade() : (value || ''); }
  function canEditActivity(a) { return isDirector() || !!(a && a.createdBy && a.createdBy === uid()); }

  function validateProfile(p) {
    if (!p) return 'No se encontró tu perfil de usuario. Contacta al director.';
    if (!p.active) return 'Tu cuenta está pendiente de activación o fue desactivada. Contacta al director.';
    if (p.role !== 'director' && p.role !== 'docente') return 'Tu cuenta no tiene un rol válido. Contacta al director.';
    if (p.role === 'docente' && !p.grade) return 'Tu cuenta aún no tiene un grado asignado. Pide al director que te asigne tu grado.';
    return '';
  }

  function decodeJwt(token) {
    try {
      let part = String(token).split('.')[1] || '';
      part = part.replace(/-/g, '+').replace(/_/g, '/');
      while (part.length % 4) part += '=';
      let json = '';
      if (typeof atob === 'function') json = atob(part);
      else if (typeof Buffer !== 'undefined') json = Buffer.from(part, 'base64').toString('utf8');
      return json ? JSON.parse(json) : {};
    } catch (e) { return {}; }
  }

  function readRecoveryFromUrl() {
    if (typeof location === 'undefined') return null;
    const raw = String(location.hash || '').replace(/^#/, '');
    if (raw.indexOf('access_token=') === -1 || raw.indexOf('type=recovery') === -1) return null;
    const params = new URLSearchParams(raw);
    const token = params.get('access_token');
    if (!token) return null;
    const payload = decodeJwt(token);
    return {
      access_token: token,
      refresh_token: params.get('refresh_token') || '',
      expires_at: Date.now() + (Number(params.get('expires_in')) || 3600) * 1000,
      user: { id: payload.sub || '', email: payload.email || '' }
    };
  }

  function recoveryActive() { return !!recovery; }

  async function fetchProfile() {
    const rows = await rest('profiles?id=eq.' + encodeURIComponent(uid()) + '&select=*');
    if (!Array.isArray(rows) || !rows.length) return null;
    return rows[0];
  }

  async function refreshSession() {
    if (!session || !session.refresh_token) {
      const err = new Error('Tu sesión venció. Inicia sesión nuevamente.');
      err.auth = true;
      throw err;
    }
    const res = await rawFetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    const data = await parseResponse(res);
    if (!res.ok) {
      if (res.status >= 500) {
        const e5 = new Error(errorMessage(data, 'El servidor no está disponible.'));
        e5.network = true;
        throw e5;
      }
      const err = new Error(humanAuthError(data));
      err.auth = true;
      err.status = res.status;
      throw err;
    }
    if (!data || !data.access_token) {
      const err = new Error('No se pudo renovar la sesión.');
      err.auth = true;
      throw err;
    }
    session.access_token = data.access_token;
    if (data.refresh_token) session.refresh_token = data.refresh_token;
    session.expires_at = Date.now() + (Number(data.expires_in) || 3600) * 1000;
    session.offline = false;
    persistSession();
    return session;
  }

  async function ensureSession() {
    if (!cfg) return null;
    if (!session) restoreSession();
    if (!session) return null;
    if (Date.now() < session.expires_at - 60000) return session;
    try {
      return await refreshSession();
    } catch (err) {
      /* Sin internet: seguimos con la sesión guardada; las peticiones fallarán
         como "sin conexión" y se reintentarán al reconectar. */
      if (err && err.network) { session.offline = true; return session; }
      session = null;
      persistSession();
      emit('expired');
      return null;
    }
  }

  /* Petición REST a PostgREST: ruta relativa a /rest/v1/ (ej. "students?select=*"). */
  async function rest(path, opts) {
    opts = opts || {};
    if (!cfg) throw new Error('Supabase no está configurado.');
    for (let attempt = 0; attempt < 2; attempt++) {
      const s = await ensureSession();
      if (!s) {
        const err = new Error('Tu sesión venció. Inicia sesión nuevamente.');
        err.auth = true;
        throw err;
      }
      const headers = { apikey: cfg.key, Authorization: 'Bearer ' + s.access_token };
      if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
      if (opts.prefer) headers.Prefer = opts.prefer;
      const res = await rawFetch(cfg.url + '/rest/v1/' + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
      if (res.status === 401 && attempt === 0) {
        try { await refreshSession(); continue; }
        catch (err) {
          if (err && err.network) throw err;
          session = null;
          persistSession();
          emit('expired');
          throw err;
        }
      }
      const data = await parseResponse(res);
      if (!res.ok) {
        const err = new Error(errorMessage(data, 'Error del servidor (' + res.status + ').'));
        err.status = res.status;
        err.data = data;
        if (res.status === 401) err.auth = true;
        throw err;
      }
      return data;
    }
    return null;
  }

  /* ---------- Arranque, login y recuperación ---------- */
  async function boot() {
    reloadConfig();
    restoreSession();
    recovery = cfg ? readRecoveryFromUrl() : null;
    if (recovery) return { status: 'recovery' };
    if (!cfg) return { status: 'local' };
    if (!session) return { status: 'login', message: '' };
    try {
      const fresh = await fetchProfile();
      const problem = validateProfile(fresh);
      if (problem) {
        session = null;
        persistSession();
        return { status: 'login', message: problem };
      }
      session.profile = fresh;
      session.offline = false;
      persistSession();
      return { status: 'ready', offline: false };
    } catch (err) {
      if (err && err.auth) {
        session = null;
        persistSession();
        return { status: 'login', message: 'Tu sesión expiró. Inicia sesión nuevamente.' };
      }
      /* Sin conexión (o servidor caído): entrar con el perfil guardado. */
      const problem = validateProfile(session.profile);
      if (!problem) {
        session.offline = true;
        return { status: 'ready', offline: true };
      }
      session = null;
      persistSession();
      return { status: 'login', message: problem };
    }
  }

  async function signIn(email, password) {
    if (!cfg) throw new Error('La conexión con Supabase no está configurada.');
    email = String(email || '').trim().toLowerCase();
    if (!email || !password) throw new Error('Escribe tu correo y contraseña.');
    const res = await rawFetch(cfg.url + '/auth/v1/token?grant_type=password', {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ email: email, password: String(password) })
    });
    const data = await parseResponse(res);
    if (!res.ok) throw new Error(humanAuthError(data));
    if (!data || !data.access_token || !data.user) throw new Error('Respuesta inesperada del servidor de acceso.');
    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || '',
      expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      user: { id: data.user.id, email: data.user.email || email },
      profile: null,
      savedAt: Date.now()
    };
    try {
      const fresh = await fetchProfile();
      const problem = validateProfile(fresh);
      if (problem) {
        session = null;
        persistSession();
        throw new Error(problem);
      }
      session.profile = fresh;
    } catch (err) {
      if (!err.network) { session = null; persistSession(); }
      throw err;
    }
    persistSession();
    emit('login', session.profile);
    return session.profile;
  }

  async function completeRecovery(password) {
    if (!recovery) throw new Error('El enlace de recuperación no es válido o ya se usó. Solicita uno nuevo.');
    if (String(password || '').length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
    const res = await rawFetch(cfg.url + '/auth/v1/user', {
      method: 'PUT',
      headers: authHeaders({ Authorization: 'Bearer ' + recovery.access_token }),
      body: JSON.stringify({ password: String(password) })
    });
    const data = await parseResponse(res);
    if (!res.ok) throw new Error(humanAuthError(data));
    session = {
      access_token: recovery.access_token,
      refresh_token: recovery.refresh_token || '',
      expires_at: recovery.expires_at,
      user: recovery.user,
      profile: null,
      savedAt: Date.now()
    };
    const fresh = await fetchProfile();
    const problem = validateProfile(fresh);
    if (problem) {
      session = null;
      persistSession();
      throw new Error(problem);
    }
    session.profile = fresh;
    persistSession();
    recovery = null;
    emit('login', fresh);
    return fresh;
  }

  async function signOut() {
    const token = session && session.access_token;
    const online = typeof navigator === 'undefined' || navigator.onLine !== false;
    if (cfg && token && online) {
      try {
        await rawFetch(cfg.url + '/auth/v1/logout', {
          method: 'POST', headers: authHeaders({ Authorization: 'Bearer ' + token })
        }, 8000);
      } catch (e) { /* cerramos la sesión local igualmente */ }
    }
    session = null;
    recovery = null;
    persistSession();
    try { localStorage.removeItem(PROFILES_CACHE_KEY); } catch (e) { /* nada */ }
    emit('logout');
  }

  async function recover(email) {
    if (!cfg) throw new Error('La conexión con Supabase no está configurada.');
    email = String(email || '').trim().toLowerCase();
    if (!email) throw new Error('Escribe tu correo primero.');
    const body = { email: email };
    if (typeof location !== 'undefined' && location.origin && location.origin !== 'null') {
      body.redirect_to = location.origin + location.pathname;
    }
    const res = await rawFetch(cfg.url + '/auth/v1/recover', {
      method: 'POST', headers: authHeaders(), body: JSON.stringify(body)
    }, 15000);
    const data = await parseResponse(res);
    if (!res.ok) throw new Error(humanAuthError(data));
    return true;
  }

  /* ---------- Administración de usuarios (director) ---------- */
  async function refreshProfiles() {
    const rows = await rest('profiles?select=*&order=created_at.asc');
    const list = Array.isArray(rows) ? rows : [];
    try { localStorage.setItem(PROFILES_CACHE_KEY, JSON.stringify(list)); } catch (e) { /* nada */ }
    emit('profiles', list);
    return list;
  }

  function cachedProfiles() {
    try {
      const raw = localStorage.getItem(PROFILES_CACHE_KEY);
      const list = raw ? JSON.parse(raw) : null;
      return Array.isArray(list) ? list : null;
    } catch (e) { return null; }
  }

  async function updateProfile(id, patch) {
    if (!isDirector()) throw new Error('Solo el director puede administrar usuarios.');
    const rows = await rest('profiles?id=eq.' + encodeURIComponent(id), {
      method: 'PATCH', body: patch, prefer: 'return=representation'
    });
    const updated = Array.isArray(rows) ? rows[0] : null;
    if (id === uid() && session) {
      session.profile = Object.assign({}, session.profile, updated || patch);
      persistSession();
      emit('profile', session.profile);
      emit('login', session.profile);
    }
    emit('profiles', null);
    return updated;
  }

  /* Crea una cuenta de docente/director desde el panel del director.
     El registro se hace sin guardar la sesión devuelta (el director sigue
     conectado) y luego se activa el perfil creado por el trigger. */
  async function createAccount(info) {
    if (!isDirector()) throw new Error('Solo el director puede crear usuarios.');
    if (!cfg) throw new Error('Supabase no está configurado.');
    const email = String(info.email || '').trim().toLowerCase();
    const password = String(info.password || '');
    const fullName = String(info.fullName || '').trim();
    const role = info.role === 'director' ? 'director' : 'docente';
    const gradeValue = role === 'docente' ? String(info.grade || '').trim() : null;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Escribe un correo válido.');
    if (password.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
    if (!fullName) throw new Error('Escribe el nombre completo.');
    if (role === 'docente' && !gradeValue) throw new Error('Selecciona el grado que tendrá el docente.');

    const res = await rawFetch(cfg.url + '/auth/v1/signup', {
      method: 'POST', headers: authHeaders(),
      body: JSON.stringify({ email: email, password: password, data: { full_name: fullName } })
    });
    const data = await parseResponse(res);
    if (!res.ok) throw new Error(humanAuthError(data));
    const created = data && (data.user || data);
    if (!created || !created.id) throw new Error('No se pudo crear la cuenta. Revisa que el registro esté permitido en Supabase.');
    if (Array.isArray(created.identities) && created.identities.length === 0) {
      throw new Error('Ya existe una cuenta con ese correo. Si está pendiente, actívala desde la lista de usuarios.');
    }

    const patch = { full_name: fullName, role: role, grade: gradeValue, active: true };
    let activated = null;
    let lastError = null;
    for (let i = 0; i < 5 && !activated; i++) {
      try {
        const rows = await rest('profiles?id=eq.' + encodeURIComponent(created.id), {
          method: 'PATCH', body: patch, prefer: 'return=representation'
        });
        if (Array.isArray(rows) && rows.length) activated = rows[0];
      } catch (e) { lastError = e; }
      if (!activated && i < 4) await delay(400);
    }
    if (!activated) {
      /* La cuenta existe; el perfil quedó pendiente. El director puede activarlo
         desde la lista de usuarios o volver a intentarlo. */
      if (lastError) throw lastError;
      throw new Error('La cuenta se creó, pero su perfil aún no está activo. Actualiza la lista de usuarios y edítala para activarla.');
    }
    emit('profiles', null);
    return activated;
  }

  /* ---------- Eventos ---------- */
  function onChange(event, fn) {
    if (!listeners[event]) listeners[event] = [];
    listeners[event].push(fn);
    return function () { listeners[event] = listeners[event].filter(function (f) { return f !== fn; }); };
  }

  function emit(event, payload) {
    (listeners[event] || []).forEach(function (fn) {
      try { fn(payload); } catch (e) { console.error(e); }
    });
  }

  reloadConfig();
  restoreSession();

  return {
    reloadConfig: reloadConfig,
    config: config,
    enabled: enabled,
    mode: mode,
    localOverride: localOverride,
    configure: configure,
    clearConfig: clearConfig,
    boot: boot,
    signIn: signIn,
    signOut: signOut,
    recover: recover,
    completeRecovery: completeRecovery,
    recoveryActive: recoveryActive,
    ensureSession: ensureSession,
    rest: rest,
    uid: uid,
    session: currentSession,
    user: user,
    profile: profile,
    role: role,
    isDirector: isDirector,
    isTeacher: isTeacher,
    grade: grade,
    scopeGrade: scopeGrade,
    canEditActivity: canEditActivity,
    validateProfile: validateProfile,
    refreshProfiles: refreshProfiles,
    cachedProfiles: cachedProfiles,
    updateProfile: updateProfile,
    createAccount: createAccount,
    onChange: onChange,
    getUser: user
  };
})();
