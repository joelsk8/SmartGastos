# SmartGastos

Centro financiero personal: **gastos, ingresos, saldo, tarjetas y dinero por cobrar**. Funciona en la web (PWA instalable), **Android** e **iOS** con el mismo código, **sin conexión**, y guarda todo **solo en el dispositivo**: sin cuentas, sin nube, sin APIs externas, sin analítica ni rastreo.

## Funcionalidades

- **Gastos**: crear, consultar, editar, duplicar y eliminar (con opción de deshacer). Cada gasto tiene valor (COP), descripción, fecha, hora, categoría, subcategoría opcional, cuenta, método de pago y nota opcional. El botón *Guardar y otro* permite cargar varios seguidos.
- **Registro rápido inteligente**: escribe `18000 almuerzo nequi` o `25000 gasolina bancolombia ayer`.
  - Detecta valor (`18k`, `18 mil`, `$18.000`), categoría y subcategoría, cuenta, método y fechas relativas.
  - Tolera mayúsculas, tildes, plurales y errores de tipeo, y usa el método por defecto de cada cuenta.
  - Si el texto está completo y seguro, guarda directo; si algo es dudoso, abre el formulario y pregunta.
- **Vocabulario personal**: enseña tus palabras, por ejemplo `onces` → Alimentación › Merienda, y después `12000 onces nequi` se reconoce solo.
  - Tus palabras tienen prioridad sobre el vocabulario incluido.
  - No se permiten términos que choquen con cuentas, métodos, fechas relativas o palabras ya registradas.
  - Si corriges la categoría en el formulario, la app ofrece **recordar** la palabra. Todo funciona localmente, sin IA externa.
- **Gastos recurrentes**: arriendo, servicios o suscripciones con frecuencia semanal, mensual o anual.
  - Cuando llega la fecha aparecen en Inicio, donde puedes **registrarlos** con un toque u **omitirlos**.
  - Nunca se registran solos ni dos veces: la fecha avanza en la misma transacción que crea el gasto. Los meses cortos respetan el día original (31 ene → 28 feb → 31 mar).
  - Los gastos generados muestran un ícono y su origen.
- **Ingresos**: valor, fecha, descripción, cuenta de destino y tipo opcional. Suman al saldo de la cuenta y no cambian los presupuestos.
- **Saldo y disponible**: en *Más → Cuentas* indicas cuánto tienes hoy y se actualiza con cada movimiento. Una cuenta sin saldo indicado empieza a contar desde su primer ingreso; sin ninguno de los dos se muestra *Sin saldo*, no una cifra inventada.
- **Transferencias**: dinero entre cuentas propias (origen, destino, valor, fecha y nota). Baja una y sube la otra; no es ingreso ni gasto. Pagar una tarjeta se hace en *Tarjetas y deudas*.
- **Tarjetas y deudas**: la cuenta de tipo *Tarjeta de crédito* **es** la tarjeta y lleva su propia deuda; no hay otra tarjeta genérica aparte. Un gasto con tarjeta cuenta en las estadísticas y aumenta su deuda, sin tocar el disponible. El pago (parcial o total) baja la deuda y el saldo de la cuenta usada, y **no** es otro gasto. Incluye día de pago opcional, historial y tarjetas inactivas (archivadas). Si una tarjeta quedó registrada dos veces, **Unir** pasa sus compras, pagos y deuda a la otra.
- **Por cobrar**: persona, valor, motivo, fecha y cuenta esperada, con cobros parciales e historial. Si prestaste el dinero, puedes indicar de qué cuenta salió.
- **SmartResumen**: avisos y frases calculados en el dispositivo con reglas fijas (`domain/insights.ts`), sin IA ni red.
- **Inicio**: dinero disponible, deudas, por cobrar, ingresos y diferencia, SmartResumen, total, promedios, máximo, categoría principal, comparación con el período anterior, proyección, pagos recurrentes pendientes, presupuestos, distribución, evolución y gastos recientes.
- **Historial**: búsqueda sin importar tildes, filtros por período, categoría, cuenta y método, orden y agrupación por día. Los filtros también van en la URL (`#/gastos?categoria=…`).
- **Análisis**: ranking de categorías y subcategorías, evolución, calendario de días de mayor gasto, día de la semana, cuentas, métodos, gastos más altos y más frecuentes.
- **Presupuestos**: semanales, mensuales o anuales, en total o por categoría. Avisan al 80 % y al superar el límite.
- **Administración**: categorías (con ícono, color y subcategorías), cuentas (incluida Nu) y métodos. Los íconos son de Lucide; los emojis guardados por versiones anteriores se muestran como su ícono equivalente. Lo que está en uso (por gastos o recurrentes) se **archiva** en lugar de eliminarse.
- **Respaldo JSON y exportación CSV**: ver más abajo.
- **Accesibilidad**: se verifica automáticamente con axe (WCAG 2.1 AA) en modo claro y oscuro.
  - Formularios con etiquetas y errores asociados; foco visible y atrapado dentro de los diálogos.
  - Áreas táctiles de al menos 40 px y tablas alternativas para los gráficos.

## Requisitos e instalación

Requiere Node.js 24 y npm. Las pruebas E2E usan el Google Chrome instalado.

```bash
npm install
npm run dev        # desarrollo en http://localhost:5173
npm run build      # verificación de tipos + build de producción en dist/
npm run preview    # sirve el build en http://localhost:4173 (con service worker)
```

## Apps de Android e iOS

Son el mismo proyecto empaquetado con [Capacitor](https://capacitorjs.com): `android/` y `ios/` solo contienen la configuración nativa. Id de la aplicación: `io.github.joelsk8.smartgastos` (no se puede cambiar después de publicarla en una tienda).

```bash
npm run android    # compila, sincroniza y abre Android Studio
npm run ios        # lo mismo con Xcode (solo en macOS)
```

- **Android**: requiere JDK 21 y el SDK de Android (`ANDROID_HOME`, o `sdk.dir` en `android/local.properties`). APK de prueba sin abrir Android Studio: `npm run build:native && npx cap sync android`, y en `android/`, `./gradlew assembleDebug` → `app/build/outputs/apk/debug/app-debug.apk`. Para publicar, genera un paquete firmado con tu llave en Android Studio (*Build → Generate Signed App Bundle*); la llave nunca va en el repositorio.
- **iOS**: requiere macOS con Xcode. En *Signing & Capabilities* elige tu equipo de Apple para instalarla en un iPhone o publicarla. El workflow `ios.yml` la compila y la abre en un simulador en cada cambio.
  - En Windows, `cap sync ios` necesita permiso para crear enlaces simbólicos (modo de desarrollador); si no, sincroniza desde el Mac.
- **Versión**: Android usa la de `package.json`; en iOS se cambia `MARKETING_VERSION` en Xcode.
- **Íconos**: `npm run icons` genera los de la PWA y iOS desde `public/icons/icon.svg`; el de Android es un vector en `res/drawable`.

### Pasar los datos de la web al celular

1. En la web: *Más → Respaldo de datos → Exportar JSON*.
2. Lleva el archivo al celular (Drive, correo, cable).
3. En la app: *Más → Respaldo de datos → Importar JSON*. Llega todo: movimientos, cuentas, tarjetas, por cobrar, presupuestos y configuración.

Sirve igual en sentido contrario y entre Android e iOS. Importar **reemplaza** los datos que haya en ese dispositivo.

## Publicación (GitHub Pages)

La app se publica en **https://joelsk8.github.io/SmartGastos/** con el workflow `.github/workflows/deploy.yml`.

- Cada push a `main` instala dependencias, ejecuta las pruebas unitarias, compila con `BASE_PATH=/<repositorio>/` y publica `dist/`.
- Configuración única: **Settings → Pages → Source: GitHub Actions**. Para volver a publicar a mano: *Actions → Desplegar en GitHub Pages → Run workflow*.
- `BASE_PATH` define la ruta pública (por defecto `/`). Para probar localmente como en Pages: `BASE_PATH=/SmartGastos/ npm run build && npx vite preview`.
- La navegación usa hash (`#/gastos`), así que recargar cualquier pantalla funciona sin configurar el servidor.

Para instalarla en el celular, abre la URL en Chrome (Android) o Safari (iOS) y elige **Instalar app** o **Agregar a pantalla de inicio**. Los datos son de cada dispositivo y navegador: los que tengas en `localhost` no pasan solos a la versión publicada. Para llevarlos, usa el respaldo JSON (exportar en uno, importar en el otro).

## Pruebas

```bash
npm test           # unitarias e integración (Vitest + fake-indexeddb)
npm run test:e2e   # E2E con Playwright (compila y levanta el preview)
npm run test:android  # E2E sobre la app de Android en un emulador
npm run typecheck  # TypeScript estricto
```

- **SQLite**: las pruebas de repositorios corren completas dos veces, sobre IndexedDB y sobre SQLite (el incluido en Node). Además se prueban sus migraciones, transacciones y el paso de respaldos entre ambos.
- **Android**: con un emulador encendido y `./gradlew installDebug`, ejecuta las pruebas de la web que no dependen del navegador, más las propias (persistencia al forzar el cierre, botón Atrás, pantallas y permisos). Borran los datos de la app, por eso solo aceptan emuladores.
- **Unitarias**: dominio, intérprete, vocabulario, recurrentes, CSV, respaldos y repositorios. Incluyen las migraciones desde v1 hasta v5 con datos reales.
- **E2E**: corren contra el build de producción servido en `/SmartGastos/`, igual que en Pages, en móvil (Pixel 7) y escritorio. Cubren CRUD, registro rápido, vocabulario, recurrentes (sin duplicados), CSV, respaldo, persistencia tras recargar, funcionamiento offline, teclado y accesibilidad con axe.

## Arquitectura

```
src/
├── domain/        Lógica pura, sin React ni IndexedDB
│   ├── quickEntry/  Intérprete del registro rápido y vocabulario incluido
│   ├── vocabulary.ts  Validación, conflictos y aprendizaje de palabras propias
│   ├── recurring.ts   Próximas fechas, estados y validación de recurrentes
│   ├── ledger.ts      Balance: saldo, deuda, por cobrar y su evolución
│   ├── moneyRecords.ts  Reglas de ingresos, pagos de tarjeta y cobros
│   ├── insights.ts    SmartResumen y avisos
│   ├── csv.ts         Generación de CSV
│   ├── backup.ts      Formato y validación de respaldos
│   └── stats, budgets, filters, validation, money, dates, seed
├── data/          Repositorios, iguales en todas las plataformas
│   ├── storage.ts   Contrato de almacenamiento que usan
│   ├── db.ts        Motor IndexedDB (web): esquema y migraciones
│   └── sqlite/      Motor SQLite (Android e iOS): esquema, migraciones y conexión
├── platform/      Lo único distinto por plataforma: web.ts y native.ts
├── app/           Estado global, router por hash y hooks de acciones
└── ui/            Componentes y pantallas
e2e/               Pruebas Playwright (web y, en android/, la app)
android/, ios/     Proyectos nativos de Capacitor
```

```
Pantallas → repositorios + domain/ → contrato storage.ts ─┬─ IndexedDB   (web / PWA)
                                                          └─ SQLite      (Android / iOS)
```

El build elige la plataforma (`vite build` o `vite build --mode native`), así que la web no incluye SQLite y la app no incluye IndexedDB ni service worker. Cualquier entrada futura de datos debe pasar por los repositorios, que ya validan y no dependen de la interfaz.

La UI nunca toca la base directamente: los repositorios validan con las reglas del dominio y verifican el uso dentro de la misma transacción. Las dependencias de ejecución son `react`, `react-dom`, `idb`, `lucide-react` (íconos SVG), `@fontsource-variable/onest` (tipografía) y, en las apps, Capacitor con `@capacitor-community/sqlite`, todas empaquetadas en el build, sin servicios externos. Los gráficos son SVG o CSS propios.

### Balance

El saldo, la deuda y lo pendiente por cobrar **no se guardan**: `domain/ledger.ts` los calcula a partir de los registros, así que editar, eliminar o deshacer un movimiento no puede dejarlos desincronizados.

| Registro | Disponible | Deuda | ¿Es gasto? |
| --- | --- | --- | --- |
| Gasto con dinero propio | baja | — | sí |
| Gasto con tarjeta de crédito | — | sube | sí |
| Ingreso | sube | — | no |
| Pago de tarjeta | baja | baja | no |
| Préstamo que sale de una cuenta | baja | — | no |
| Cobro | sube | — | no |
| Transferencia entre cuentas | igual | — | no |

El presupuesto es solo un límite de gasto: no interviene en el balance. Lo que decide si un gasto es deuda es el **tipo de la cuenta** (efectivo, banco, billetera digital o tarjeta de crédito), no el método de pago.

## Sistema visual

Todo parte de los tokens al inicio de `src/styles.css`; las pantallas no definen colores propios.

- **Color**: tinta verde-negra y menta como identidad; lima, coral, ámbar, cielo y lila para bloques de datos, siempre con texto tinta. El tema claro y el oscuro (según el sistema) tienen valores propios para fondos, superficies, gráficos y estados.
- **Tipografía**: Onest variable, empaquetada en el build y en la caché offline. `BigNumber` ajusta cada cifra al ancho disponible.
- **Piezas**: bloque principal con muesca (`.hero` y `.notch`), bloques de métricas (`.stat-card`), discos de ícono (`IconDisc`), tarjetas de billetera (`WalletCard`) y medidor segmentado (`ProgressBar`).
- **Cuentas y métodos**: no guardan color; `accent.ts` les asigna uno estable según su id.
- **Navegación**: píldora inferior en celular y tableta; barra lateral desde 1024 px.

## Almacenamiento local y migraciones

### Web: IndexedDB

Los datos viven en IndexedDB (`smartgastos`). Al iniciar, la app solicita `navigator.storage.persist()` para que el navegador no los borre.

| Versión | Cambios |
| --- | --- |
| v1 | Gastos, categorías, cuentas, métodos y configuración |
| v2 | Presupuestos y método por defecto de cada cuenta |
| v3 | Vocabulario (índice único por término), gastos recurrentes e índice de origen en los gastos |
| v4 | Agrega la cuenta **Nu** (si no existe una equivalente), sin tocar otros registros |
| v5 | Ingresos, pagos de tarjeta, por cobrar y cobros; tipo, saldo inicial y día de pago en las cuentas |
| v6 | Transferencias; el dinero propio se distingue en efectivo, banco y billetera; se quita la tarjeta genérica si sobra |

En v5, Nu, Tarjeta crédito y las cuentas cuyo método por defecto es la tarjeta de crédito pasan a ser tarjetas; los gastos que ya tenían forman su deuda. Si ya habías pagado una parte, corrige la *Deuda actual* en Cuentas.

En v6, la cuenta genérica *Tarjeta crédito* se elimina solo si está vacía (sin gastos, recurrentes, pagos, deuda ni día de pago) y ya hay otra tarjeta activa con nombre propio. Si tiene algún dato se conserva y la app ofrece unirla.

Las migraciones nunca modifican ni eliminan gastos. IndexedDB no permite volver a una versión anterior, así que la forma de revertir es el respaldo JSON. Si la app está abierta en otra pestaña con una versión antigua, esa pestaña se recarga sola.

### Android e iOS: SQLite

Una tabla por tipo de registro en `smartgastosSQLite.db`, dentro del almacenamiento privado de la app. La versión se guarda en la tabla `schema_migrations`; la v1 equivale a la v6 de IndexedDB. Al abrir, las migraciones pendientes se aplican en una sola transacción: si una falla, la base queda como estaba. Una base creada por una versión más nueva no se abre, para no dañarla.

Para cambiar el esquema:

1. Agrega una entrada con la versión siguiente al final de `MIGRATIONS` en `src/data/sqlite/migrations.ts`, sin editar las publicadas ni borrar datos (`ALTER TABLE … ADD COLUMN`, `CREATE TABLE`, `UPDATE`).
2. Actualiza `TABLES` en `src/data/sqlite/schema.ts`; TypeScript y una prueba avisan si no coincide con el modelo o con la base.
3. Haz el cambio equivalente para la web en `src/data/db.ts` y, si afecta al respaldo, en `src/domain/backup.ts`.

## Respaldo y exportación

En el celular, exportar abre el menú para guardar o compartir el archivo. Android deja además una copia en `Documentos/SmartGastos`, con la hora en el nombre para no reemplazar la anterior.

- **Respaldo JSON** (Más → Respaldo de datos): exporta e importa todo (gastos, catálogos, ingresos, transferencias, pagos de tarjeta, por cobrar, presupuestos, vocabulario y recurrentes).
  - La importación se valida por completo y reemplaza los datos en una sola transacción: si algo falla, no cambia nada.
  - Los respaldos v1 a v4 siguen funcionando.
- **CSV**: disponible en *Gastos* (exporta exactamente lo filtrado) y en *Respaldo* (gastos, ingresos, movimientos, cuentas, tarjetas, pagos, transferencias, por cobrar, cobros o presupuestos).
  - Columnas de gastos: fecha, hora, valor, descripción, categoría, subcategoría, cuenta, método de pago, nota y recurrente.
  - Incluye BOM UTF-8 y se puede elegir el separador: `;` para Excel en español o `,` para Excel en inglés y Google Sheets.
  - Los valores que empiezan por `=`, `+`, `-` o `@` se neutralizan para evitar la inyección de fórmulas.

## Seguridad y dependencias

`npm audit` reporta 0 vulnerabilidades. En `package.json`, un `overrides` actualiza `glob` dentro de `workbox-build` (dependencia de compilación del service worker) sin cambiar la versión de `vite-plugin-pwa`. La app no usa credenciales, llaves ni servicios externos.

## Privacidad

Todo permanece en el dispositivo. La app de Android ni siquiera pide permiso de internet, y en Android e iOS los datos quedan fuera de las copias en la nube del sistema. Por eso, **haz respaldos periódicos**: si borras los datos del sitio, desinstalas la app o cambias de teléfono sin exportar, se pierden.
