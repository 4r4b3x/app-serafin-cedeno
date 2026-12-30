# Reportes Escolares · Escuela Serafín Cedeño

Aplicación web local para registrar la información diaria de una escuela de educación
preescolar e inicial y primaria (Preescolar y 1° a 6° grado), generar reportes mensuales
y llenar el **Reporte de Actividades CBIT** oficial, con **exportación real a Excel** en
todos los módulos.

La app funciona **sin internet, sin instalación y sin servidor**: los datos se guardan
en el navegador del propio equipo (`localStorage`) y cada reporte se descarga como un
archivo `.xlsx` que abre en Excel, LibreOffice o Google Sheets.

Desde la **versión 2.0** también puede funcionar en **modo nube** para un grupo de
docentes con equipos distintos: cada quien trabaja sin conexión y, cuando vuelve el
internet, todo se sube y se comparte automáticamente (ver
[Modo nube: varios docentes](#modo-nube-varios-docentes)). Sin configurar Supabase, la
app sigue siendo 100 % local, igual que antes.

---

## Cómo abrir la aplicación

1. Abre la carpeta del proyecto.
2. Haz doble clic en **`index.html`**.
3. Se abrirá en tu navegador (Chrome, Edge, Firefox o Safari).

> No necesitas Node, Python ni ninguna herramienta adicional.
> Si quieres servirla desde un servidor local, también funciona:
> `python -m http.server` dentro de la carpeta y visitar `http://localhost:8000`.
> Para el modo nube y para instalar la app en el celular o la computadora (PWA) se
> recomienda publicarla en un hosting con **HTTPS** (ver más abajo).

Al abrir por primera vez verás la pantalla **Inicio** vacía con dos opciones:

- **Registrar primer estudiante** → empezar con datos reales.
- **Cargar datos de ejemplo** → 28 estudiantes de Preescolar a 6°, 3 meses de asistencia,
  51 actividades CBIT de ejemplo e incidencias para probar.

---

## Módulos

| Módulo | Para qué sirve | Exportación |
| --- | --- | --- |
| **Inicio** | Resumen del día: matrícula, asistencia, días registrados y alertas. | — |
| **Estudiantes** | Alta, edición y baja de estudiantes (grado, sexo, grupo, acudiente, teléfono). | Excel |
| **Asistencia** | Toma diaria por estudiante: Presente, Tarde, Ausente o Justificado. | Excel del mes |
| **Actividades** | Registro de actividades CBIT con participantes por grado y sexo. | Reporte CBIT |
| **Incidencias** | Registro de conducta, académicas, salud, asistencia, etc. | Excel |
| **Reportes** | Reporte mensual filtrable por mes y grado, con pestañas. | Excel + impresión |
| **Configuración** | Cuatro pestañas (escuela, CBIT, respaldos y **Nube y usuarios**) con acceso directo desde el menú ⚙ de la barra superior. Solo visible para el director en modo nube. | Excel / JSON |

---

## Flujo diario recomendado

1. **Estudiantes** → registra la matrícula una sola vez (incluye el sexo, necesario para el CBIT).
2. **Asistencia** → elige la fecha, marca a cada estudiante y pulsa
   **Guardar asistencia**. Puedes usar **Marcar todos presentes** y luego corregir, o
   **Todos justificados** cuando un feriado o una incidencia nacional suspenda las clases.
   Los días con **todos los estudiantes justificados** se consideran **días suspendidos**:
   se registran y aparecen como «Suspendido», pero **no afectan el porcentaje de asistencia**
   (ni el total del mes, ni el de cada estudiante o grado). Un justificado individual en un
   día normal sigue contando como justificado.
   Los **sábados y domingos no se toma asistencia**: la vista se bloquea y ofrece ir al
   día hábil más cercano; esos días tampoco se cuentan en reportes ni exportaciones.
3. **Actividades** → registra cada actividad y marca a los participantes. El botón
   **Cargar asistencia del día** precarga a los estudiantes Presentes o Tarde de la fecha.
4. **Incidencias** → regístralas cuando ocurran.
5. **Reportes** → selecciona el mes y el grado, revisa las pestañas y exporta.

La asistencia se puede volver a editar el mismo día: al guardar se reemplazan los
registros de esa fecha.

---

## Reportes mensuales

En **Reportes** puedes filtrar por **mes** y por **grado** (o todos los grados).
El reporte tiene tres pestañas:

- **Resumen** — indicadores, asistencia por día, asistencia por grado, incidencias por
  tipo y gravedad, y estudiantes con baja asistencia.
- **Asistencia** — resumen diario y asistencia por estudiante.
- **Incidencias** — detalle por tipo y gravedad.

El botón **Imprimir** usa los estilos de impresión del navegador (sin la barra lateral).

### Fórmulas usadas

- **Asistencia (%)** = `(presente + tarde) / registros efectivos`. Los **días suspendidos**
  (todos los estudiantes de un grado justificados ese día) no cuentan como registros
  efectivos, aunque sí se conservan y se muestran como «Suspendido».
- **Inasistencia** = `ausente + justificado` (sin contar los días suspendidos).
- **Matrícula** = estudiantes con estado *Activo*.
- Los estudiantes **inactivos** no se incluyen en la asistencia del reporte.
- Las incidencias de estudiantes inactivos o sin grado se agrupan como
  *Sin asignar / otros* cuando no hay filtro de grado.

---

## Actividades CBIT

El módulo **Actividades** registra las actividades realizadas en el CBIT y genera el
**Reporte de Actividades** con el mismo formato del archivo oficial:

- Encabezado con estado, parroquia, municipio, mes, tipo de centro, tutores, cédulas,
  teléfono y nombre del centro (se configuran en **Configuración → Datos del CBIT**).
- Tabla de 46 columnas: fechas de inicio/cierre, modalidad, acreditación, tipo de
  actividad, participantes estudiantes por grado y sexo (F/M), tutor CBIT (técnico y
  docente), comunidad (misiones u organizaciones) y tutores.
- Fila de totales con **fórmulas `SUM` reales** (mismos rangos que el oficial) y hoja
  configurada en horizontal, ajustada al ancho de una página, con los **mismos anchos de
  columna, altos de fila y estilos de texto del archivo oficial**: fuente Arial en todos
  los tamaños (6–26), negritas, alineación, rotación de 90° en los subencabezados,
  bordes finos/hair/medium y relleno magenta de la fila de totales. La comparación celda
  por celda contra `estadisticasnov2026.xls` da **0 diferencias**.

Cada actividad tiene un **mes del reporte** que puede ser distinto del mes de inicio: así
puedes incluir en el reporte de noviembre actividades ejecutadas a finales de octubre,
tal como ocurre en el archivo oficial.

Cada actividad se puede registrar de dos formas:

1. **Calcular desde estudiantes** — marca a los participantes agrupados por grado.
   Los totales F/M salen automáticamente del sexo y grado de cada estudiante.
   **Cargar asistencia del día** marca a quienes estuvieron Presentes o Tarde en la
   fecha de inicio.
2. **Ingresar totales manualmente** — escribe los totales F/M de cada grado y de los
   participantes externos (técnicos, docentes, misiones, organizaciones, etc.).

Los estudiantes sin sexo definido no se cuentan en las columnas F/M; la vista muestra
una alerta con el enlace para completarlos.

---

## Exportaciones a Excel

Todos los archivos son `.xlsx` reales (ZIP + OOXML), con encabezados, estilos,
formatos de porcentaje, paneles congelados, autofiltros y celdas combinadas.

| Acción | Archivo generado | Hojas |
| --- | --- | --- |
| Exportar estudiantes | `…_Estudiantes_AAAA-MM-DD.xlsx` | Estudiantes |
| Exportar incidencias | `…_Incidencias_AAAA-MM.xlsx` | Incidencias |
| Exportar mes (asistencia) | `…_Asistencia_AAAA-MM.xlsx` | Asistencia diaria · Por estudiante · Detalle |
| Exportar reporte mensual | `…_Reporte_AAAA-MM.xlsx` | Resumen · Asistencia diaria · Asistencia estudiantes · Detalle asistencia · Incidencias · Estudiantes |
| Exportar Reporte CBIT | `…_Actividades_CBIT_AAAA-MM.xlsx` | Hoja del mes (ej. `nov-2026`) |
| Exportar todo | `…_Respaldo_AAAA-MM-DD.xlsx` | Resumen histórico · Estudiantes · Asistencia · Actividades · Incidencias |

El prefijo del archivo se toma del nombre de la escuela configurado
(por defecto `Escuela_Serafin_Cedeno`).

---

## Respaldos

La configuración está separada en cuatro pestañas: **Datos de la escuela**, **Datos del
CBIT**, **Datos y respaldos** y **Nube y usuarios**. El botón de engranaje (⚙) de la
barra superior abre un menú con acceso directo a cada una (en modo nube el módulo de
configuración solo está disponible para el director).

En **Configuración → Datos y respaldos**:

- **Exportar todo a Excel** — libro histórico con todos los módulos.
- **Descargar respaldo (JSON)** — copia exacta de los datos para moverlos a otro
  equipo o navegador.
- **Restaurar respaldo** — importa un JSON generado por la app. *Reemplaza* los datos
  actuales (en modo nube, también los de la nube al sincronizar).
- **Cargar datos de ejemplo** — genera información de prueba (28 estudiantes,
  asistencia de 3 meses, 51 actividades CBIT e incidencias).
- **Borrar todos los datos** — reinicia la app (pide confirmación). En modo nube, el
  borrado también se aplica en la nube y en los demás equipos al sincronizar.

> **Importante (modo local):** los datos viven solo en este navegador y equipo. Si
> borras los datos del navegador, usas modo incógnito o cambias de equipo, la
> información no estará disponible. Descarga un respaldo JSON con frecuencia y guárdalo
> en un lugar seguro (USB, Drive, correo, etc.). En modo nube, los datos se comparten y
> respaldan en Supabase, pero un respaldo JSON periódico sigue siendo recomendable.

---

## Modo nube: varios docentes

> Esta sección es opcional. Si no configuras Supabase, la app funciona en **modo local**
> exactamente como se describe en el resto del documento.

### Qué resuelve

- Varios docentes usan la app en **equipos distintos** y comparten la misma información.
- Cada equipo **sigue funcionando sin internet**. Los cambios se guardan en el equipo y
  se suben solos cuando vuelve la conexión.
- El **director** tiene acceso completo: estudiantes, asistencia, actividades,
  incidencias, reportes, configuración, respaldos y usuarios.
- Cada **docente** solo tiene **asistencia, incidencias, actividades y reportes de su
  grado**; no ve estudiantes de otros grados ni la configuración, y sus permisos se
  aplican también en el servidor (Row Level Security).

### Roles y permisos

| Acción | Director | Docente (grado asignado) |
| --- | --- | --- |
| Inicio, asistencia, incidencias, actividades y reportes | Todos los grados | Solo su grado |
| Crear / editar / eliminar estudiantes | Sí | No (no ve el módulo) |
| Configuración, respaldos, datos de ejemplo, borrar todo | Sí | No (no ve el módulo) |
| Registrar asistencia de su grado | Sí | Sí |
| Incidencias | Todas | Las de su grado (y las generales que él creó) |
| Actividades CBIT | Todas (crea, edita y elimina cualquiera) | Ve todas; crea, edita y elimina **solo las suyas** (las demás aparecen como «Solo lectura») |
| Administrar usuarios y roles | Sí | No |

Un docente con el **grado cambiado** por el director limpia su caché local y vuelve a
descargar solo la información de su nuevo grado.

### Activación paso a paso (una sola vez)

1. Crea un proyecto gratuito en [supabase.com](https://supabase.com).
2. En **SQL Editor → New query**, pega y ejecuta el archivo **`supabase/schema.sql`**
   incluido en el proyecto. Es idempotente (se puede volver a ejecutar sin borrar
   datos). Crea las tablas, los triggers de revisión, las políticas RLS y las funciones
   auxiliares.
3. En **Authentication → Providers → Email**, desactiva **Confirm email** para que el
   director pueda crear las cuentas de los docentes desde la app y puedan entrar de
   inmediato. Deja activado *Allow new users to sign up*: las cuentas nuevas quedan
   **inactivas** y bloqueadas por RLS hasta que el director las active y les asigne
   grado. En **Authentication → URL Configuration**, añade la dirección donde publiques
   la app (por ejemplo `https://tu-escuela.github.io/mi-app/`) en *Site URL* y
   *Redirect URLs*: es necesaria para que funcione el enlace de «¿Olvidaste tu
   contraseña?».
4. En **Authentication → Users → Add user**, crea tu cuenta de director (con
   *Auto Confirm*). Luego, en **SQL Editor**, ejecuta:

   ```sql
   update public.profiles
   set role = 'director', grade = null, active = true
   where email = 'correo-del-director@ejemplo.com';
   ```

5. Copia la **Project URL** y la **anon public key** desde **Project Settings → API**.
   Puedes pegarlas de dos formas:
   - En la app: **Configuración → Nube y usuarios** (modo local) → pega ambos datos y
     pulsa **Activar modo nube**. Se guardan en ese navegador.
   - O en **`js/config.js`** (`supabaseUrl` y `supabaseAnonKey`), para que todos los
     equipos que abran la app publicada ya queden en modo nube.
6. Al activarlo, la página se recarga y muestra la pantalla de **inicio de sesión**.
   Entra con tu cuenta de director.
7. Si ese equipo ya tenía datos del modo local, la app los **hereda** en tu cuenta y
   muestra un aviso (en cualquier pantalla y en **Nube y usuarios**) para:
   - **Subir estos datos a la nube** — los comparte con los demás equipos.
   - **Descartar copia local y usar la nube** — si la nube ya tiene la información de la
     escuela (no borra nada en la nube).
8. Desde **Configuración → Nube y usuarios → Usuarios → Crear cuenta**, crea las
   cuentas de los docentes con su nombre, correo, contraseña temporal, rol y **grado**.
   Comparte las credenciales; el docente puede cambiar su contraseña con
   **¿Olvidaste tu contraseña?** en la pantalla de acceso.
9. En cada equipo, activa el modo nube igual que en el paso 5 (o publica `js/config.js`)
   e inicia sesión con la cuenta correspondiente.

### Cómo funciona sin conexión

- Cada equipo guarda una **caché local por usuario** (`escuela_serafin_cedeno_v1__<id>`).
  Los datos del modo local (`escuela_serafin_cedeno_v1`) no se tocan.
- Cada cambio (alta, edición, baja) se compara con el estado anterior y se encola en la
  **bandeja de salida** del usuario. Si un mismo registro cambia varias veces antes de
  sincronizar, solo se sube el último estado.
- La sincronización se intenta **automáticamente** al iniciar sesión, cada 30 segundos,
  al recuperar la conexión (`online`), al volver a la pestaña y ~1,2 s después de cada
  cambio. El botón/indicador de la barra superior muestra el estado y permite
  **Sincronizar ahora**.
- Orden de subida: configuración → estudiantes → actividades → incidencias →
  asistencia (para que las referencias existan). Se sube en lotes; las bajas son
  **lógicas** (`deleted_at`) para propagarse a todos los equipos.
- Los conflictos se resuelven por **última escritura gana**: lo que se sube al final
  prevalece. La asistencia nueva usa un identificador determinista
  (`att-AAAA-MM-DD-<estudiante>`), de modo que si dos equipos registran la misma
  asistencia sin conexión se fusionan en un solo registro.
- **Reconciliación diaria:** la primera sincronización del día (o tras un cambio de rol
  o grado) descarga todo lo permitido y reemplaza la caché, eliminando registros que ya
  no existen en la nube o que salieron del ámbito del usuario (por ejemplo, un
  estudiante que cambió de grado), sin tocar los cambios locales aún pendientes.
- **Sesión vencida:** si el servidor rechaza la sesión y no se puede renovar, la app
  pide iniciar sesión de nuevo. Si no hay internet, se puede seguir usando con la
  sesión y el perfil guardados; los cambios quedan en la cola.
- **Cambios rechazados:** si el servidor rechaza un cambio (por ejemplo, un docente
  intenta crear un estudiante), se muestra en **Nube y usuarios → Cambios que el
  servidor rechazó**, con el motivo, y se puede **Reintentar** u **Omitir** sin borrar
  los datos locales.
- **Cerrar sesión:** si hay cambios pendientes, se avisa y se intenta subirlos antes de
  cerrar; la cola queda guardada por usuario en el equipo.

### Publicar la app (hosting + PWA)

- La app es estática: puedes publicar la carpeta completa en **GitHub Pages, Netlify,
  Cloudflare Pages, Vercel** o cualquier hosting con **HTTPS**.
- Incluye `manifest.webmanifest`, iconos y un **service worker** (`sw.js`) que guarda
  en caché todos los archivos de la aplicación: una vez cargada, abre y funciona sin
  internet, y se puede **instalar** como aplicación desde el navegador (Chrome/Edge:
  icono de instalar en la barra de direcciones; Android/iOS: «Agregar a la pantalla de
  inicio»).
- El service worker solo se registra cuando la app se sirve por `http(s)` (no con
  `file://`).
- Al publicar una versión nueva, actualiza `?v=` en `index.html` y `VERSION` en
  `sw.js` para renovar la caché.

### Seguridad

- La **anon key** de Supabase es pública por diseño (va en el navegador); la seguridad
  real está en las **políticas RLS** de `supabase/schema.sql`: todas las tablas exigen
  un usuario autenticado y activo, y limitan cada fila por rol y grado. Los permisos no
  dependen solo de la interfaz.
- Las cuentas nuevas quedan **inactivas** hasta que un director las active. La función
  `protect_last_director` impide dejar la escuela sin ningún director activo.
- No uses la clave `service_role` en la app: solo la **anon public**.
- Recomendaciones: usa contraseñas de al menos 8 caracteres para el director, no
  compartas la cuenta de director y descarga respaldos JSON con frecuencia.

---

## Datos que se guardan

En modo local la información se almacena en `localStorage` bajo la clave
`escuela_serafin_cedeno_v1`. En modo nube cada usuario tiene su propia caché local
(`escuela_serafin_cedeno_v1__<uid>`) y su bandeja de salida/meta de sincronización
(`escuela_serafin_cedeno_sync_outbox_<uid>`, `escuela_serafin_cedeno_sync_meta_<uid>`):

- **settings** — nombre de la escuela, año, grados y datos del CBIT (nombre, estado,
  municipio, parroquia, tipo de centro, tutores, cédulas, teléfono y director).
- **students** — `id, name, grade, sex, group, guardian, phone, status, notes`.
- **attendance** — `id, date, studentId, status`.
- **activities** — `id, name, startDate, endDate, reportMonth, modality, accreditation,
  type, tutors, mode, studentIds, counts` (+ `createdBy` en modo nube, para saber quién
  puede editarla).
- **incidents** — `id, date, studentId, studentName, type, severity, description, followUp`
  (+ `grade` y `createdBy` en modo nube, usados por los permisos por grado).

Las fechas se guardan como `AAAA-MM-DD` y los meses como `AAAA-MM`. El campo `counts`
guarda los totales por grado, sexo y tipo de participante que se escriben en el reporte
CBIT.

### Catálogos por defecto

- **Grados:** Preescolar (Inicial), 1°, 2°, 3°, 4°, 5° y 6° (se pueden ajustar en Configuración).
- **Estados de asistencia:** Presente, Tarde, Ausente, Justificado.
- **Sexo:** Femenino (F), Masculino (M).
- **Modalidad CBIT:** Presencial, A distancia.
- **Acreditación CBIT:** Certificada, Constancia, Ninguna.
- **Tipo de actividad CBIT:** Taller, Curso, Atención, Otros.
- **Tipos de incidencia:** Conducta, Académica, Salud, Asistencia, Otro.
- **Gravedad:** Baja, Media, Alta.

---

## Estructura del proyecto

```
index.html            Estructura de la app y carga de scripts
manifest.webmanifest  Manifiesto PWA (nombre, iconos, colores)
sw.js                 Service worker: caché de la app para abrir sin internet
icons/                Iconos de la PWA (192, 512, maskable, apple-touch)
css/styles.css        Diseño responsive, estilos de impresión y de la nube
supabase/schema.sql   Esquema de Supabase: tablas, triggers, RLS y permisos
js/config.js          Configuración opcional de Supabase (URL y anon key)
js/cloud.js           Supabase Auth + REST (fetch), sesión y administración de usuarios
js/sync.js            Motor offline-first: bandeja de salida, subida, descarga y reconciliación
js/xlsx.js            Generador de archivos .xlsx (ZIP + OOXML, sin dependencias)
js/store.js           Persistencia en localStorage, CRUD, respaldos, caché por usuario y datos demo
js/core.js            Fechas, formatos y cálculo del reporte mensual
js/cbit.js            Constantes y cálculos del Reporte de Actividades CBIT
js/cbit-demo.js       Actividades de ejemplo de noviembre 2026
js/exports.js         Construcción de todos los libros de Excel (incluye el reporte CBIT)
js/ui.js              Componentes de interfaz (modales, toasts, tarjetas, iconos)
js/forms.js           Formularios de estudiante, incidencia y actividad CBIT
js/cloud-ui.js        Pantalla de acceso, estado de sincronización y panel «Nube y usuarios»
js/views.js           Vistas de Inicio, Estudiantes, Asistencia, Actividades, Incidencias, Configuración
js/report-view.js     Vista de Reportes mensuales con pestañas
js/app.js             Rutas, eventos, filtros, sesión y arranque de la app
```

---

## Notas técnicas

- Sin dependencias externas ni paso de compilación (Supabase se consume por REST con
  `fetch`; no se carga ningún SDK).
- Compatible con navegadores modernos de escritorio y móviles.
- El generador de Excel es propio: no requiere librerías en línea.
- Los porcentajes se exportan como valores con formato `0.00%`, para que puedas
  seguir calculando en Excel.
- La sincronización usa una secuencia global `rev` en Supabase: cada equipo descarga
  solo lo nuevo (`rev > cursor`) y hace una descarga completa de reconciliación una vez
  al día.

---

## Preguntas frecuentes

**¿Se pierde la información si cierro el navegador?**
No. Se guarda en el almacenamiento local del navegador. Solo se pierde si borras los
datos del sitio, usas modo incógnito o cambias de equipo sin restaurar un respaldo (o
sin volver a sincronizar en modo nube).

**¿Puedo usarla en varios equipos?**
Sí, de dos formas:
- **Modo nube (recomendado):** varios docentes en equipos distintos comparten los datos
  automáticamente y pueden trabajar sin conexión. Ver
  [Modo nube: varios docentes](#modo-nube-varios-docentes).
- **Modo local:** cada navegador tiene sus propios datos. Para pasarlos usa
  **Descargar respaldo (JSON)** en un equipo y **Restaurar respaldo** en el otro.

**¿Necesito internet para usar la app en modo nube?**
No para trabajar. Solo se necesita conexión para iniciar sesión la primera vez en un
equipo, para descargar los datos por primera vez y para subir los cambios. Si se cae la
conexión, la app sigue funcionando con la copia local y sincroniza al volver.

**¿Los Excel se pueden editar?**
Sí, son archivos `.xlsx` normales. Puedes abrirlos en Excel, LibreOffice o Google
Sheets y seguir trabajando con ellos.

**¿Cómo cambio el nombre de la escuela o los grados?**
En **Configuración → Datos de la escuela**. El nombre aparece en los encabezados de
todos los reportes y en los nombres de archivo.
