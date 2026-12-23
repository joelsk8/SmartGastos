# SmartGastos

Aplicación personal para **registrar y analizar gastos**. Es una PWA instalable, pensada primero para el celular, que funciona **sin conexión** y guarda todo **solo en el dispositivo** (sin cuentas, sin nube, sin APIs externas).

## Funcionalidades (Fase 1)

- **Gastos**: crear, consultar, editar y eliminar. Cada gasto tiene valor (COP), descripción, fecha, hora, categoría, subcategoría opcional, cuenta/billetera, método de pago y nota opcional.
- **Registro rápido**: botón `+` siempre visible y campo de entrada rápida (`18000 almuerzo nequi`) que precarga el formulario. Recuerda la última cuenta y método usados.
- **Inicio (dashboard)**: total del período, cantidad de gastos, promedio diario, gasto máximo, categoría con mayor gasto, distribución por categoría, evolución y gastos recientes. Períodos: hoy, semana, mes, mes anterior, año o personalizado.
- **Gastos (historial)**: búsqueda (sin importar tildes), filtros por período, categoría, cuenta y método, ordenamiento por fecha o valor, agrupación por día.
- **Análisis**: gráfico de dona por categoría, evolución diaria o mensual, totales por cuenta y por método de pago.
- **Administración**: categorías (con ícono, color y subcategorías), cuentas y métodos de pago. Un elemento con gastos asociados se **archiva** en lugar de eliminarse, para no romper el historial.
- **Respaldo**: exportar e importar todos los datos en JSON (la importación se valida completa y reemplaza los datos en una sola transacción).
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

Las pruebas E2E se ejecutan en dos perfiles: móvil (Pixel 7) y escritorio. Cubren CRUD, validaciones, registro rápido, persistencia, filtros, catálogos, respaldo, funcionamiento offline con el service worker, manifest y diseño responsive.

## Arquitectura

```
src/
├── domain/            Lógica pura, sin React ni IndexedDB (100 % probada)
│   ├── types.ts         Modelo: Expense, Category, Subcategory, Account, PaymentMethod
│   ├── validation.ts    Reglas de negocio de gastos y nombres de catálogo
│   ├── money.ts         Formato COP e interpretación de valores ("18k", "18.000")
│   ├── dates.ts         Fechas locales, períodos y formatos
│   ├── stats.ts         Indicadores del dashboard y series de evolución
│   ├── filters.ts       Búsqueda, filtros, orden y agrupación por día
│   ├── backup.ts        Formato y validación de respaldos JSON
│   ├── seed.ts          Categorías, cuentas y métodos iniciales
│   └── quickEntry/      Contrato QuickEntryParser + intérprete básico
├── data/              Persistencia (IndexedDB mediante `idb`)
│   ├── db.ts            Esquema, índices y migraciones versionadas
│   └── *Repository.ts   Expense, Category, Catalog (cuentas/métodos), Settings, Backup
├── app/               Estado global (AppContext), router por hash, utilidades de búsqueda por id
└── ui/                Componentes, formulario de gasto y pantallas
e2e/                   Pruebas Playwright
```

**Decisiones principales**

- **Stack**: Vite + React 18 + TypeScript estricto. Las únicas dependencias de ejecución son `react`, `react-dom` e `idb`. Los estilos son CSS propio con variables y los gráficos son SVG o CSS, sin librerías.
- **Datos**: IndexedDB con *stores* `expenses` (índices por fecha, categoría, subcategoría, cuenta y método), `categories` (subcategorías embebidas), `accounts`, `paymentMethods` y `meta`. Los datos iniciales se crean en la migración v1. Las nuevas versiones agregan bloques `if (oldVersion < N)` en `db.ts`.
- **Capa de repositorios**: la UI nunca toca IndexedDB. Los repositorios validan con las reglas del dominio antes de escribir, así que la integridad no depende del formulario. Las eliminaciones verifican el uso dentro de la misma transacción.
- **Modelo**:
  - Los valores se guardan en pesos colombianos como enteros.
  - La fecha (`YYYY-MM-DD`) y la hora (`HH:mm`) se guardan en hora local.
  - Los ids son estables (slugs para los datos iniciales y UUID para los nuevos).
- **Registro rápido extensible**: `QuickEntryParser` (`src/domain/quickEntry/types.ts`) define el contrato `parse(text, context) → QuickEntryResult`. El intérprete activo se declara en `src/domain/quickEntry/index.ts`. Para la siguiente fase basta con reemplazar esa instancia por el motor inteligente, sin tocar la UI.
- **PWA**: `vite-plugin-pwa` (Workbox `generateSW`, `autoUpdate`) precachea HTML, JS, CSS e íconos. Con la navegación por hash, cualquier ruta funciona offline y en hosting estático. Al iniciar se solicita `navigator.storage.persist()` para que el navegador no borre los datos.

## Privacidad

Todos los datos permanecen en el almacenamiento local del navegador del dispositivo. Haz respaldos periódicos desde **Más → Respaldo de datos**: si borras los datos del sitio o desinstalas el navegador, los gastos se pierden.
