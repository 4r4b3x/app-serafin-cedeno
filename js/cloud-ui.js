/* Interfaz de la nube: pantalla de acceso, estado de sincronización,
   panel "Nube y usuarios" y administración de cuentas (solo director). */
const CloudUI = (function () {
  'use strict';

  let authHandlers = null;
  const LOGO_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5"/></svg>';

  function esc(v) { return Core.esc(v); }
  function byId(id) { return document.getElementById(id); }

  function fmtDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const now = new Date();
    const time = d.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'hoy ' + time;
    return d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short' }) + ' ' + time;
  }

  /* ========================================================================
     Pantalla de acceso
     ======================================================================== */
  function setAuthError(message) {
    const box = byId('auth-error');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  function setAuthBusy(busy) {
    const form = byId('auth-form');
    if (!form) return;
    form.querySelectorAll('button, input').forEach(function (el) { el.disabled = !!busy; });
    const btn = form.querySelector('button[type="submit"]');
    if (btn) btn.classList.toggle('loading', !!busy);
  }

  function showAuth(opts) {
    opts = opts || {};
    authHandlers = { onLoggedIn: opts.onLoggedIn || function () {} };
    const mode = opts.mode || 'login';
    const root = byId('auth-root');
    if (!root) return;
    const schoolName = (typeof Store !== 'undefined' && Store.db && Store.db.settings.schoolName) || 'Escuela Serafín Cedeño';
    let body = '';
    let title = '';
    let subtitle = '';

    if (mode === 'recovery') {
      title = 'Nueva contraseña';
      subtitle = 'Escribe la nueva contraseña para tu cuenta.';
      body =
        '<form id="auth-form" novalidate>' +
          '<label class="field"><span>Nueva contraseña</span><input class="input" type="password" name="password" autocomplete="new-password" minlength="6" required placeholder="Mínimo 6 caracteres"></label>' +
          '<label class="field"><span>Repetir contraseña</span><input class="input" type="password" name="password2" autocomplete="new-password" minlength="6" required></label>' +
          '<div class="auth-error" id="auth-error" hidden></div>' +
          '<button class="btn primary auth-submit" type="submit">' + UI.icon('check') + ' Guardar contraseña e ingresar</button>' +
        '</form>';
    } else if (mode === 'forgot') {
      title = 'Recuperar contraseña';
      subtitle = 'Te enviaremos un enlace para crear una contraseña nueva.';
      body =
        '<form id="auth-form" novalidate>' +
          '<label class="field"><span>Correo electrónico</span><input class="input" type="email" name="email" autocomplete="username" required placeholder="correo@ejemplo.com"></label>' +
          '<div class="auth-error" id="auth-error" hidden></div>' +
          '<button class="btn primary auth-submit" type="submit">' + UI.icon('upload') + ' Enviar enlace</button>' +
        '</form>' +
        '<button class="auth-link" type="button" data-auth="login">Volver a iniciar sesión</button>';
    } else {
      title = 'Iniciar sesión';
      subtitle = 'Accede con la cuenta que te asignó la dirección del plantel.';
      body =
        '<form id="auth-form" novalidate>' +
          '<label class="field"><span>Correo electrónico</span><input class="input" type="email" name="email" autocomplete="username" required placeholder="correo@ejemplo.com"></label>' +
          '<label class="field"><span>Contraseña</span><input class="input" type="password" name="password" autocomplete="current-password" required></label>' +
          '<div class="auth-error" id="auth-error" hidden></div>' +
          '<button class="btn primary auth-submit" type="submit">' + UI.icon('arrowRight') + ' Entrar</button>' +
        '</form>' +
        '<button class="auth-link" type="button" data-auth="forgot">¿Olvidaste tu contraseña?</button>';
    }

    root.innerHTML =
      '<div class="auth-screen">' +
        '<div class="auth-card">' +
          '<div class="auth-brand">' +
            '<div class="brand-mark" aria-hidden="true">' + LOGO_SVG + '</div>' +
            '<div><strong>' + esc(schoolName) + '</strong><span>Reportes escolares</span></div>' +
          '</div>' +
          '<h1>' + esc(title) + '</h1>' +
          '<p class="auth-sub">' + esc(subtitle) + '</p>' +
          (opts.message ? '<div class="alert warn auth-alert">' + UI.icon('info') + '<div>' + esc(opts.message) + '</div></div>' : '') +
          body +
          '<p class="auth-foot">' + UI.icon('shield') + '<span>Funciona sin internet. Si ya ingresaste en este equipo, tus datos siguen disponibles aunque se caiga la conexión y se sincronizan al volver.</span></p>' +
        '</div>' +
        '<p class="auth-credit">Escuela Serafín Cedeño · Reportes escolares</p>' +
      '</div>';

    document.body.classList.add('auth-mode');
    bindAuth(root, mode);
    const first = root.querySelector('input');
    if (first) setTimeout(function () { try { first.focus(); } catch (e) { /* nada */ } }, 60);
  }

  function bindAuth(root, mode) {
    root.querySelectorAll('[data-auth]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        showAuth({ mode: btn.getAttribute('data-auth'), onLoggedIn: authHandlers ? authHandlers.onLoggedIn : null });
      });
    });
    const form = byId('auth-form');
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      setAuthError('');
      const fd = new FormData(form);
      const email = String(fd.get('email') || '').trim();
      const password = String(fd.get('password') || '');
      try {
        if (mode === 'recovery') {
          const password2 = String(fd.get('password2') || '');
          if (password.length < 6) { setAuthError('La contraseña debe tener al menos 6 caracteres.'); return; }
          if (password !== password2) { setAuthError('Las contraseñas no coinciden.'); return; }
          setAuthBusy(true);
          const profile = await Cloud.completeRecovery(password);
          hideAuth();
          if (authHandlers && authHandlers.onLoggedIn) authHandlers.onLoggedIn(profile);
        } else if (mode === 'forgot') {
          if (!email) { setAuthError('Escribe tu correo electrónico.'); return; }
          setAuthBusy(true);
          await Cloud.recover(email);
          showAuth({
            mode: 'login',
            message: 'Si el correo está registrado, recibirás un enlace para restablecer tu contraseña. Revisa también la carpeta de spam.',
            onLoggedIn: authHandlers ? authHandlers.onLoggedIn : null
          });
        } else {
          if (!email || !password) { setAuthError('Escribe tu correo y contraseña.'); return; }
          setAuthBusy(true);
          const profile = await Cloud.signIn(email, password);
          hideAuth();
          if (authHandlers && authHandlers.onLoggedIn) authHandlers.onLoggedIn(profile);
        }
      } catch (err) {
        setAuthBusy(false);
        setAuthError((err && err.message) || 'No se pudo completar la operación.');
      }
    });
  }

  function hideAuth() {
    document.body.classList.remove('auth-mode');
    const root = byId('auth-root');
    if (root) root.innerHTML = '';
  }

  /* ========================================================================
     Barra superior y estado de sincronización
     ======================================================================== */
  function syncInfo() {
    if (typeof Cloud === 'undefined' || !Cloud.enabled()) {
      return { label: 'Modo local', tone: 'local', title: 'Modo local: los datos se guardan solo en este equipo.' };
    }
    const st = Sync.state();
    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const pend = st.pending || 0;
    const fail = st.failed || 0;
    const last = st.lastSync ? 'Última sincronización: ' + fmtDateTime(st.lastSync) + '.' : 'Aún no se ha sincronizado.';
    let label = 'Sincronizado';
    let tone = 'ok';
    if (st.syncing) { label = 'Sincronizando…'; tone = 'syncing'; }
    else if (st.status === 'auth') { label = 'Sesión vencida'; tone = 'error'; }
    else if (!online || st.status === 'offline') {
      label = 'Sin conexión' + (fail ? ' · ' + fail + ' con error' : pend ? ' · ' + pend + ' pendiente' + (pend === 1 ? '' : 's') : '');
      tone = 'offline';
    } else if (fail) { label = fail + ' con error'; tone = 'error'; }
    else if (pend) { label = pend + ' pendiente' + (pend === 1 ? '' : 's'); tone = 'pending'; }
    else if (st.status === 'error') { label = 'Error al sincronizar'; tone = 'error'; }
    else if (!st.lastSync) { label = 'Conectado'; tone = 'ok'; }
    return {
      label: label, tone: tone,
      title: 'Nube: ' + last + (st.error ? ' ' + st.error : '') + ' Pulsa para sincronizar ahora.',
      syncing: !!st.syncing, error: st.error || ''
    };
  }

  const SYNC_ICONS = {
    ok: '<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10Z"/><path d="m9 13 2 2 4-4"/>',
    offline: '<path d="M2 2l20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/><path d="M16.85 11.25a10 10 0 0 1 2.22 1.68"/><path d="M5 13a10 10 0 0 1 5.24-2.76"/><path d="M19.99 16.5a4.96 4.96 0 0 1-1 1.5"/><path d="M12 20h.01"/>',
    pending: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    error: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    syncing: '<path d="M21 12a9 9 0 1 1-6.2-8.56"/><path d="M21 3v6h-6"/>'
  };

  function iconSvg(name) {
    return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (SYNC_ICONS[name] || SYNC_ICONS.ok) + '</svg>';
  }

  function updateChrome() {
    const cloudOn = typeof Cloud !== 'undefined' && Cloud.enabled();
    const teacher = cloudOn && Cloud.isTeacher();
    const info = syncInfo();

    /* Barra lateral: nota y enlaces visibles según el rol */
    const note = document.querySelector('.local-note span');
    if (note) {
      if (!cloudOn) note.textContent = 'Los datos se guardan en este equipo.';
      else if (info.tone === 'offline') note.textContent = 'Sin conexión: tus cambios se subirán al reconectar.';
      else note.textContent = 'Tus cambios se sincronizan entre los equipos del plantel.';
    }
    document.querySelectorAll('.nav-link').forEach(function (link) {
      const route = link.getAttribute('data-route');
      link.hidden = teacher && (route === 'estudiantes' || route === 'configuracion');
    });
    const menu = byId('settings-menu');
    if (menu) menu.hidden = teacher;

    /* Chip de sincronización */
    const chip = byId('sync-chip');
    if (chip) {
      chip.hidden = !cloudOn;
      if (cloudOn) {
        chip.className = 'sync-chip tone-' + info.tone;
        chip.innerHTML = iconSvg(info.tone) + '<span class="sync-label">' + esc(info.label) + '</span>';
        chip.title = info.title;
        chip.setAttribute('aria-label', info.title);
      }
    }

    /* Usuario conectado */
    const userBox = byId('user-chip');
    if (userBox) {
      userBox.hidden = !cloudOn;
      if (cloudOn) {
        const u = Cloud.user();
        if (u) {
          const roleText = u.role === 'director' ? 'Director' : 'Docente' + (u.grade ? ' · ' + u.grade : '');
          const name = u.full_name || u.email || 'Usuario';
          userBox.innerHTML =
            UI.avatar(name) +
            '<span class="user-meta"><strong>' + esc(name) + '</strong><span>' + esc(roleText) + '</span></span>' +
            '<button type="button" class="icon-btn" data-action="cloud-signout" title="Cerrar sesión" aria-label="Cerrar sesión">' +
              '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>' +
            '</button>';
        }
      }
    }
  }

  /* ========================================================================
     Panel "Nube y usuarios" (Configuración)
     ======================================================================== */
  function setupHTML() {
    return '<section class="card">' +
      '<div class="card-head"><div><h2>Activar modo nube (varios docentes)</h2>' +
      '<p>Comparte estudiantes, asistencia, incidencias y actividades entre varios equipos, con o sin internet.</p></div></div>' +
      '<div class="card-body">' +
        '<div class="alert info" style="margin-bottom:18px">' + UI.icon('info') + '<div><strong>Funciona primero sin internet</strong>' +
        'Cada equipo guarda su copia local y sube los cambios automáticamente cuando recupera la conexión. ' +
        'El director tiene acceso total; cada docente solo ve su grado (asistencia, incidencias, actividades y reportes).</div></div>' +
        '<ol class="cloud-steps">' +
          '<li><strong>Crea un proyecto gratuito en Supabase</strong> (supabase.com) y abre <em>SQL Editor → New query</em>. Pega y ejecuta el archivo <code>supabase/schema.sql</code> incluido con la aplicación.</li>' +
          '<li>En <em>Authentication → Providers → Email</em>, desactiva <strong>Confirm email</strong> para que el director pueda crear las cuentas de los docentes desde esta aplicación.</li>' +
          '<li>En <em>Authentication → Users → Add user</em>, crea tu cuenta de director (con Auto Confirm) y ejecuta en el SQL Editor el <code>update public.profiles …</code> que está al final de <code>schema.sql</code> con tu correo.</li>' +
          '<li>En <em>Project Settings → API</em>, copia la <strong>Project URL</strong> y la clave <strong>anon public</strong> y pégalas aquí.</li>' +
        '</ol>' +
        '<form id="cloud-config-form" class="form-grid" autocomplete="off">' +
          '<label class="field span-2"><span>Project URL</span><input class="input" name="cloudUrl" id="cloud-url" placeholder="https://tu-proyecto.supabase.co" required></label>' +
          '<label class="field span-2"><span>Clave anon (public)</span><textarea class="textarea" name="cloudKey" id="cloud-key" rows="2" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…" required></textarea>' +
            '<small>La clave anon es pública por diseño; los permisos se aplican en el servidor con las políticas RLS del esquema.</small></label>' +
          '<div class="span-2"><button class="btn primary" type="submit">' + UI.icon('upload') + ' Activar modo nube</button></div>' +
        '</form>' +
        '<p class="hint" style="margin-top:14px">Al activarlo se recargará la página y se pedirá iniciar sesión. Tus datos locales actuales no se borran: al entrar como director se cargan en la nube automáticamente.</p>' +
      '</div>' +
    '</section>';
  }

  function statusChipHTML(info) {
    return '<span class="sync-status tone-' + info.tone + '">' + iconSvg(info.tone) + esc(info.label) + '</span>';
  }

  function cloudPaneHTML() {
    const u = Cloud.user() || {};
    const st = Sync.state();
    const info = syncInfo();
    const mig = Sync.migrationState();
    const c = mig.counts;
    const isDirector = Cloud.isDirector();
    const failed = Sync.failedList();
    const kb = (Store.storageBytes() / 1024).toFixed(1).replace('.', ',');

    let html = '';

    if (isDirector && mig.pending) {
      html += '<div class="alert warn cloud-migration">' + UI.icon('upload') +
        '<div><strong>Este equipo tiene datos del modo local que aún no están en la nube</strong>' +
        c.students + ' estudiantes, ' + c.attendance + ' asistencias, ' + c.incidents + ' incidencias y ' + c.activities + ' actividades. ' +
        'Puedes subirlos para compartirlos con los demás equipos. Si la nube ya tiene los datos de la escuela, descarta esta copia local (no se borra nada en la nube).' +
        '<div class="cloud-migration-actions">' +
          '<button class="btn primary sm" data-action="cloud-upload-local">' + UI.icon('upload') + ' Subir estos datos a la nube</button>' +
          '<button class="btn ghost sm" data-action="cloud-discard-local">' + UI.icon('refresh') + ' Descartar copia local y usar la nube</button>' +
        '</div></div></div>';
    }

    const syncCard = '<section class="card">' +
      '<div class="card-head"><div><h2>Conexión y sincronización</h2><p>Estado de este equipo frente a la nube.</p></div>' + statusChipHTML(info) + '</div>' +
      '<div class="card-body">' +
        '<div class="sync-facts">' +
          '<div><span>Última sincronización</span><strong>' + esc(st.lastSync ? fmtDateTime(st.lastSync) : 'Aún no sincronizado') + '</strong></div>' +
          '<div><span>Cambios pendientes</span><strong>' + st.pending + '</strong></div>' +
          '<div><span>Cambios con error</span><strong>' + st.failed + '</strong></div>' +
          '<div><span>Uso local</span><strong>' + kb + ' KB</strong></div>' +
        '</div>' +
        (st.error ? '<div class="alert warn" style="margin-top:14px">' + UI.icon('alert') + '<div><strong>Último error</strong>' + esc(st.error) + '</div></div>' : '') +
        (failed.length
          ? '<div class="failed-box"><div class="section-title">Cambios que el servidor rechazó</div>' +
            '<p class="section-desc">Revisa el motivo; si ya corregiste el dato (por ejemplo, un estudiante que ya no existe en la nube), puedes reintentarlos u omitirlos. Omitir no borra los datos locales, solo deja de intentar subir ese cambio.</p>' +
            '<ul class="failed-list">' + failed.slice(0, 10).map(function (f) {
              return '<li><strong>' + esc(Sync.entityLabel(f.entity)) + '</strong> · ' + esc(String(f.error || '').slice(0, 160)) + '</li>';
            }).join('') + (failed.length > 10 ? '<li>… y ' + (failed.length - 10) + ' más</li>' : '') + '</ul>' +
            '<div class="cloud-actions"><button class="btn ghost sm" data-action="cloud-retry-failed">' + UI.icon('refresh') + ' Reintentar fallidos</button>' +
            '<button class="btn ghost sm" data-action="cloud-discard-failed">' + UI.icon('x') + ' Omitir fallidos</button></div></div>'
          : '') +
        '<div class="cloud-actions" style="margin-top:16px">' +
          '<button class="btn primary" data-action="cloud-sync">' + UI.icon('refresh') + ' Sincronizar ahora</button>' +
        '</div>' +
      '</div>' +
    '</section>';

    const localCard = isDirector
      ? '<section class="card mt-18">' +
          '<div class="card-head"><div><h2>Datos de este equipo</h2><p>Los cambios nuevos se suben solos. Usa esta opción para forzar la subida de todo lo que hay en este equipo.</p></div></div>' +
          '<div class="card-body">' +
            '<div class="sync-facts">' +
              '<div><span>Estudiantes</span><strong>' + c.students + '</strong></div>' +
              '<div><span>Asistencias</span><strong>' + c.attendance + '</strong></div>' +
              '<div><span>Incidencias</span><strong>' + c.incidents + '</strong></div>' +
              '<div><span>Actividades</span><strong>' + c.activities + '</strong></div>' +
            '</div>' +
            '<div class="cloud-actions" style="margin-top:16px">' +
              '<button class="btn ghost" data-action="cloud-upload-local">' + UI.icon('upload') + ' Subir todos los datos locales a la nube</button>' +
            '</div>' +
            '<p class="hint" style="margin-top:10px">Se agregan o actualizan por identificador. Si la nube ya tiene datos creados en otros equipos, se conservan.</p>' +
          '</div>' +
        '</section>'
      : '';

    const usersCard = isDirector
      ? '<section class="card mt-18">' +
          '<div class="card-head"><div><h2>Usuarios</h2><p>Cada docente solo accede a su grado y no puede ver estudiantes de otros grados ni la configuración.</p></div>' +
          '<button class="btn primary sm" data-action="cloud-new-user">' + UI.icon('plus') + ' Crear cuenta</button></div>' +
          '<div id="cloud-users">' + usersTableHTML(Cloud.cachedProfiles()) + '</div>' +
        '</section>'
      : '';

    const account = '<section class="card mt-18">' +
      '<div class="card-head"><div><h2>Cuenta y equipo</h2><p>Sesión iniciada en este navegador.</p></div></div>' +
      '<div class="card-body">' +
        '<div class="sync-facts">' +
          '<div><span>Nombre</span><strong>' + esc(u.full_name || '—') + '</strong></div>' +
          '<div><span>Correo</span><strong>' + esc(u.email || '—') + '</strong></div>' +
          '<div><span>Rol</span><strong>' + (u.role === 'director' ? 'Director' : 'Docente') + (u.role === 'docente' && u.grade ? ' · ' + esc(u.grade) : '') + '</strong></div>' +
        '</div>' +
        '<div class="cloud-actions" style="margin-top:16px">' +
          '<button class="btn ghost" data-action="cloud-signout">' + UI.icon('arrowRight') + ' Cerrar sesión</button>' +
          (isDirector ? '<button class="btn danger" data-action="cloud-clear-config">' + UI.icon('x') + ' Desconectar este equipo de Supabase</button>' : '') +
        '</div>' +
        '<p class="hint" style="margin-top:10px">' + (isDirector
          ? 'Desconectar vuelve al modo local en este navegador. La información de la nube y los datos locales no se borran.'
          : 'Al cerrar sesión, los cambios pendientes de este equipo quedan guardados y se subirán cuando vuelvas a entrar con conexión.') + '</p>' +
      '</div>' +
    '</section>';

    return syncCard + localCard + usersCard + account;
  }

  function configPane() {
    return typeof Cloud !== 'undefined' && Cloud.enabled() ? cloudPaneHTML() : setupHTML();
  }

  /* ---------- Tabla de usuarios ---------- */
  const ROLE_LABEL = { director: 'Director', docente: 'Docente' };

  function usersTableHTML(list) {
    if (list === null || typeof list === 'undefined') {
      return '<div class="table-empty">Inicia conexión con la nube y pulsa de nuevo esta pestaña para ver los usuarios.</div>';
    }
    if (!list.length) return '<div class="table-empty">Aún no hay usuarios registrados.</div>';
    const me = Cloud.uid();
    const rows = list.slice().sort(function (a, b) {
      if (a.role !== b.role) return a.role === 'director' ? -1 : 1;
      return String(a.full_name || a.email || '').localeCompare(String(b.full_name || b.email || ''), 'es');
    }).map(function (p) {
      const name = p.full_name || p.email || 'Sin nombre';
      return '<tr>' +
        '<td><div class="name-cell">' + UI.avatar(name) + '<div><div class="cell-main">' + esc(name) + (p.id === me ? ' <span class="badge teal">Tú</span>' : '') + '</div><div class="cell-sub">' + esc(p.email || '') + '</div></div></div></td>' +
        '<td><span class="badge ' + (p.role === 'director' ? 'violet' : 'blue') + '">' + esc(ROLE_LABEL[p.role] || p.role) + '</span></td>' +
        '<td>' + (p.role === 'docente' ? esc(p.grade || 'Sin grado') : '—') + '</td>' +
        '<td><span class="badge ' + (p.active ? 'green' : 'gray') + '"><span class="dot"></span>' + (p.active ? 'Activo' : 'Pendiente') + '</span></td>' +
        '<td><div class="row-actions"><button class="icon-btn" title="Editar usuario" data-action="cloud-edit-user" data-id="' + esc(p.id) + '">' + UI.icon('edit') + '</button></div></td>' +
        '</tr>';
    }).join('');
    return '<div class="table-wrap" style="border:0;border-radius:0"><table>' +
      '<thead><tr><th>Usuario</th><th>Rol</th><th>Grado</th><th>Estado</th><th></th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table></div>';
  }

  function renderUsers(list) {
    const box = byId('cloud-users');
    if (box) box.innerHTML = usersTableHTML(list);
  }

  async function refreshUsers() {
    if (typeof Cloud === 'undefined' || !Cloud.enabled() || !Cloud.isDirector()) return;
    const cached = Cloud.cachedProfiles();
    if (cached) renderUsers(cached);
    try {
      const list = await Cloud.refreshProfiles();
      renderUsers(list);
    } catch (err) {
      if (!cached) renderUsers([]);
      const box = byId('cloud-users');
      if (box) box.insertAdjacentHTML('afterbegin', '<div class="alert warn" style="margin:12px 16px">' + UI.icon('alert') + '<div><strong>No se pudo actualizar la lista</strong>' + esc((err && err.message) || 'Sin conexión.') + '</div></div>');
    }
  }

  /* ---------- Modales de usuarios ---------- */
  function gradeOptions(selected) {
    return '<option value="">Sin grado</option>' + Store.db.settings.grades.map(function (g) {
      return '<option value="' + esc(g) + '"' + (g === selected ? ' selected' : '') + '>' + esc(g) + '</option>';
    }).join('');
  }

  function openUserModal(id) {
    const list = Cloud.cachedProfiles() || [];
    const p = list.find(function (x) { return x.id === id; });
    if (!p) { UI.toast('Usuario no encontrado. Actualiza la lista.', 'error'); return; }
    const isSelf = p.id === Cloud.uid();
    UI.openModal({
      title: 'Editar usuario',
      subtitle: p.email || '',
      submitLabel: 'Guardar cambios',
      body:
        '<div class="form-grid">' +
          '<label class="field span-2"><span>Nombre completo</span><input class="input" name="fullName" maxlength="90" required value="' + esc(p.full_name || '') + '"></label>' +
          '<label class="field"><span>Rol</span><select class="select" name="role" id="user-role">' +
            '<option value="docente"' + (p.role !== 'director' ? ' selected' : '') + '>Docente</option>' +
            '<option value="director"' + (p.role === 'director' ? ' selected' : '') + '>Director</option>' +
          '</select></label>' +
          '<label class="field" id="user-grade-field"><span>Grado asignado</span><select class="select" name="grade">' + gradeOptions(p.grade || '') + '</select></label>' +
          '<label class="field span-2 check-line"><input type="checkbox" name="active"' + (p.active ? ' checked' : '') + '><span>Cuenta activa (puede iniciar sesión)</span></label>' +
          (isSelf ? '<p class="hint span-2">Estás editando tu propia cuenta. Para dejar de ser director debe existir otro director activo.</p>' : '') +
        '</div>',
      onSubmit: function (fd) {
        const fullName = String(fd.get('fullName') || '').trim();
        const role = fd.get('role') === 'director' ? 'director' : 'docente';
        const grade = role === 'docente' ? String(fd.get('grade') || '').trim() : null;
        const active = fd.get('active') === 'on';
        if (!fullName) { UI.toast('Escribe el nombre completo.', 'error'); return false; }
        if (role === 'docente' && !grade) { UI.toast('Selecciona el grado del docente.', 'error'); return false; }
        if (!active && isSelf) { UI.toast('No puedes desactivar tu propia cuenta.', 'error'); return false; }
        Cloud.updateProfile(p.id, { full_name: fullName, role: role, grade: grade, active: active })
          .then(function () { UI.toast('Usuario actualizado.'); return refreshUsers(); })
          .catch(function (err) { UI.toast('No se pudo guardar: ' + ((err && err.message) || 'error'), 'error'); });
      }
    });
    const form = byId('modal-form');
    const roleSel = byId('user-role');
    if (form && roleSel) {
      const sync = function () {
        const field = form.querySelector('#user-grade-field');
        if (field) field.style.display = roleSel.value === 'docente' ? '' : 'none';
      };
      roleSel.addEventListener('change', sync);
      sync();
    }
  }

  function openNewUserModal() {
    UI.openModal({
      title: 'Crear cuenta',
      subtitle: 'El usuario podrá iniciar sesión de inmediato con el correo y la contraseña que indiques.',
      submitLabel: 'Crear cuenta',
      body:
        '<div class="form-grid">' +
          '<label class="field span-2"><span>Nombre completo</span><input class="input" name="fullName" maxlength="90" required></label>' +
          '<label class="field"><span>Correo electrónico</span><input class="input" type="email" name="email" required autocomplete="off" placeholder="docente@ejemplo.com"></label>' +
          '<label class="field"><span>Contraseña temporal</span><input class="input" name="password" required minlength="6" autocomplete="new-password" placeholder="Mínimo 6 caracteres"></label>' +
          '<label class="field"><span>Rol</span><select class="select" name="role" id="new-user-role">' +
            '<option value="docente" selected>Docente</option>' +
            '<option value="director">Director</option>' +
          '</select></label>' +
          '<label class="field" id="new-user-grade-field"><span>Grado asignado</span><select class="select" name="grade">' + gradeOptions('') + '</select></label>' +
          '<p class="hint span-2">Comparte el correo y la contraseña con el docente. Podrá cambiar la contraseña desde “¿Olvidaste tu contraseña?”. La cuenta queda activa al crearla.</p>' +
        '</div>',
      onSubmit: function (fd) {
        const info = {
          fullName: String(fd.get('fullName') || '').trim(),
          email: String(fd.get('email') || '').trim(),
          password: String(fd.get('password') || ''),
          role: fd.get('role') === 'director' ? 'director' : 'docente',
          grade: String(fd.get('grade') || '').trim()
        };
        if (!info.fullName) { UI.toast('Escribe el nombre completo.', 'error'); return false; }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info.email)) { UI.toast('Escribe un correo válido.', 'error'); return false; }
        if (info.password.length < 6) { UI.toast('La contraseña debe tener al menos 6 caracteres.', 'error'); return false; }
        if (info.role === 'docente' && !info.grade) { UI.toast('Selecciona el grado del docente.', 'error'); return false; }
        Cloud.createAccount(info)
          .then(function () {
            UI.toast('Cuenta creada. Comparte las credenciales con ' + info.fullName + '.');
            return refreshUsers();
          })
          .catch(function (err) {
            UI.toast('No se pudo crear la cuenta: ' + ((err && err.message) || 'error'), 'error');
            refreshUsers();
          });
      }
    });
    const form = byId('modal-form');
    const roleSel = byId('new-user-role');
    if (form && roleSel) {
      const sync = function () {
        const field = form.querySelector('#new-user-grade-field');
        if (field) field.style.display = roleSel.value === 'docente' ? '' : 'none';
      };
      roleSel.addEventListener('change', sync);
      sync();
    }
  }

  /* ---------- Formulario de configuración local (activar nube) ---------- */
  function bindPane() {
    const form = byId('cloud-config-form');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const fd = new FormData(form);
        try {
          Cloud.configure(fd.get('cloudUrl'), fd.get('cloudKey'));
        } catch (err) {
          UI.toast((err && err.message) || 'Revisa la URL y la clave.', 'error');
          return;
        }
        UI.toast('Modo nube activado. Recargando…');
        setTimeout(function () { location.reload(); }, 500);
      });
    }
    if (typeof Cloud !== 'undefined' && Cloud.enabled() && Cloud.isDirector()) refreshUsers();
  }

  if (typeof Cloud !== 'undefined' && Cloud.onChange) {
    Cloud.onChange('profiles', function (list) {
      renderUsers(list || Cloud.cachedProfiles() || []);
    });
  }

  return {
    showAuth: showAuth,
    hideAuth: hideAuth,
    syncInfo: syncInfo,
    updateChrome: updateChrome,
    configPane: configPane,
    bindPane: bindPane,
    refreshUsers: refreshUsers,
    renderUsers: renderUsers,
    openUserModal: openUserModal,
    openNewUserModal: openNewUserModal
  };
})();
