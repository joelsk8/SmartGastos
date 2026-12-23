# SmartGastos

Aplicación personal para **registrar y analizar gastos**. Es una PWA instalable, pensada primero para el celular, que funciona **sin conexión** y guarda todo **solo en el dispositivo** (sin cuentas, sin nube, sin APIs externas).

## Funcionalidades

- **Gastos**: crear, consultar, editar, duplicar y eliminar (con opción de deshacer). Cada gasto tiene valor (COP), descripción, fecha, hora, categoría, subcategoría opcional, cuenta/billetera, método de pago y nota opcional. El formulario incluye *Guardar y otro* para cargar varios seguidos.
- **Registro rápido inteligente**: escribe `18000 almuerzo nequi`, `25000 gasolina bancolombia` o `12000 comida efectivo`. El intérprete detecta valor (`18k`, `18 mil`, `$18.000`), categoría y subcategoría, cuenta, método y fechas relativas (`ayer`, `anteayer`). Tolera mayúsculas, tildes, plurales y errores de tipeo, y usa el **método por defecto** de cada cuenta.
  - Si el texto está completo y seguro, se guarda directo desde Inicio, con opción de deshacer.
  - Si algo es dudoso (por ejemplo `tarjeta` sin decir cuál, o dos valores), abre el formulario, muestra lo interpretado y pregunta con opciones; nunca inventa.
- **Inicio (dashboard)**: total, cantidad, promedio diario y por gasto, gasto máximo y categoría principal. Compara con el período anterior a la misma altura y proyecta el cierre. También muestra los presupuestos más comprometidos, la distribución por categoría (con enlace al historial filtrado), la evolución y los gastos recientes.
- **Gastos (historial)**: búsqueda (sin importar tildes), filtros por período (incluido rango personalizado), categoría, cuenta y método, ordenamiento por fecha o valor, agrupación por día. Acepta filtros en la URL (`#/gastos?categoria=…&desde=…&hasta=…`).
- **Análisis**: resumen con variación, ranking de categorías desplegable (subcategorías, período anterior, enlace a sus gastos), evolución con línea de promedio, gasto por día de la semana, por cuenta, por método, gastos más altos y más frecuentes. Todos los cálculos viven en `src/domain/stats.ts`.
- **Presupuestos**: límites semanales, mensuales o anuales, en total o por categoría. Muestran lo gastado contra el límite, el % usado, lo que queda, los días restantes y la proyección. Alertan al llegar al 80 % y al superar el límite, también al guardar un gasto. Se pueden crear, editar, activar/desactivar y eliminar.
- **Administración**: categorías (con ícono, color y subcategorías), cuentas y métodos de pago. Un elemento con gastos asociados se **archiva** en lugar de eliminarse, para no romper el historial.
- **Respaldo**: exportar e importar todos los datos en JSON, incluidos los presupuestos (formato v2). La importación se valida completa y reemplaza los datos en una sola transacción. Los respaldos v1 siguen siendo válidos.
- **PWA**: manifest, service worker con precache de toda la app, acceso directo "Nuevo gasto", modo claro u oscuro automático.

## Requisitos

- Node.js 20 o superior (desarrollado con Node 24) y npm.
- Google Chrome instalado, solo para las pruebas E2E y para regenerar los íconos.

## Instalación y ejecución

```bash
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173
npm run build      # verificación de tipos + build de producción en dist/
npm run preview    # sirve el build en http://localhost:4173 (con service worker)
```

Para instalarla en el celular, sirve `dist/` por HTTPS (o `localhost`) con cualquier hosting estático, ábrela en Chrome o Safari y elige "Instalar app" o "Agregar a pantalla de inicio". En escritorio también aparece el botón **Más → Instalar SmartGastos** cuando el navegador lo permite.

## Pruebas

```bash
npm test           # unitarias (Vitest + fake-indexeddb)
npm run test:e2e   # E2E (Playwright con el Chrome instalado; compila y levanta el preview)
npm run typecheck  # TypeScript estricto
npm run icons      # regenera los PNG de public/icons a partir de icon.svg
```

Las pruebas E2E se ejecutan en dos perfiles: móvil (Pixel 7) y escritorio. Cubren CRUD, validaciones, registro rápido (guardado directo, ambigüedades, deshacer), presupuestos con alertas y persistencia, comparación de períodos, análisis con navegación al historial, catálogos, respaldo, funcionamiento offline con el service worker, manifest y diseño responsive.

## Arquitectura

```
src/
├── domain/            Lógica pura, sin React ni IndexedDB (100 % probada)
│   ├── types.ts         Modelo: Expense, Category, Subcategory, Account, PaymentMethod, Budget
│   ├── validation.ts    Reglas de negocio de gastos y nombres de catálogo
│   ├── money.ts         Formato COP e interpretación de valores ("18k", "18.000")
│   ├── dates.ts         Fechas locales, períodos y formatos
│   ├── stats.ts         Indicadores, comparación de períodos, rankings y análisis
│   ├── budgets.ts       Estado, alertas y validación de presupuestos
│   ├── filters.ts       Búsqueda, filtros, orden y agrupación por día
│   ├── backup.ts        Formato y validación de respaldos JSON
│   ├── seed.ts          Categorías, cuentas y métodos iniciales
│   └── quickEntry/      Contrato QuickEntryParser, intérprete inteligente y vocabulario (keywords.ts)
├── data/              Persistencia (IndexedDB mediante `idb`)
│   ├── db.ts            Esquema, índices y migraciones versionadas
│   └── *Repository.ts   Expense, Category, Catalog (cuentas/métodos), Budget, Settings, Backup
├── app/               Estado global (AppContext), router por hash con parámetros, hooks de análisis y acciones
└── ui/                Componentes, formulario de gasto y pantallas
e2e/                   Pruebas Playwright
```

**Decisiones principales**

- **Stack**: Vite + React 18 + TypeScript estricto. Las únicas dependencias de ejecución son `react`, `react-dom` e `idb`. Los estilos son CSS propio con variables y los gráficos son SVG o CSS, sin librerías.
- **Datos**: IndexedDB con *stores* `expenses` (índices por fecha, categoría, subcategoría, cuenta y método), `categories` (subcategorías embebidas), `accounts`, `paymentMethods` y `meta`. Los datos iniciales se crean en la migración v1. La **v2** agrega el store `budgets` (índice por categoría) y el método por defecto de las cuentas existentes, sin tocar los gastos. Las nuevas versiones agregan bloques `if (oldVersion < N)` en `db.ts`.
- **Capa de repositorios**: la UI nunca toca IndexedDB. Los repositorios validan con las reglas del dominio antes de escribir, así que la integridad no depende del formulario. Las eliminaciones verifican el uso dentro de la misma transacción.
- **Modelo**:
  - Los valores se guardan en pesos colombianos como enteros.
  - La fecha (`YYYY-MM-DD`) y la hora (`HH:mm`) se guardan en hora local.
  - Los ids son estables (slugs para los datos iniciales y UUID para los nuevos).
- **Registro rápido**: `SmartQuickEntryParser` puntúa coincidencias (alias exacto > nombre exacto > plural > aproximado por distancia de edición) contra los catálogos del usuario y un vocabulario colombiano (`keywords.ts`). Devuelve cada coincidencia con su grado de certeza y las ambigüedades como opciones. `isCompleteQuickEntry` decide si se puede guardar sin abrir el formulario.
- **Integridad**: al eliminar una categoría se eliminan sus presupuestos. Al eliminar un método de pago, las cuentas que lo tenían por defecto quedan sin él. Solo puede haber un presupuesto por categoría y período.
- **PWA**: `vite-plugin-pwa` (Workbox `generateSW`, `autoUpdate`) precachea HTML, JS, CSS e íconos. Con la navegación por hash, cualquier ruta funciona offline y en hosting estático. Al iniciar se solicita `navigator.storage.persist()` para que el navegador no borre los datos.

## Privacidad

Todos los datos permanecen en el almacenamiento local del navegador del dispositivo. Haz respaldos periódicos desde **Más → Respaldo de datos**: si borras los datos del sitio o desinstalas el navegador, los gastos se pierden.
