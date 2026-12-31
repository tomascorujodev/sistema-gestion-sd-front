# Dependencias — sistema-gestion-sd-front (panel)

Toda dependencia directa de npm tiene que estar en esta tabla con versión exacta y aprobación. Si no está acá, no se instala.

## Reglas
- Versión **exacta** en `package.json` (sin `^`, `~` ni rangos).
- `package-lock.json` commiteado: fija también las transitivas. Instalar con `npm ci`.
- Agregar, quitar o actualizar un paquete = commit que modifica esta tabla.
- Candidatas: última versión estable con al menos 2 semanas de publicada.
- Chequeo de vulnerabilidades: `npm audit`.

## Estado
- **Aprobada**: confirmada por el responsable del proyecto.
- **Existente — revisar**: ya estaba en el proyecto antes de esta política, falta confirmarla.

## Runtime (llegan al navegador)

| Paquete | Versión | Licencia | Para qué | Alternativa descartada | Estado |
|---|---|---|---|---|---|
| axios | 1.23.0 | MIT | Llamadas a la API (componentes y páginas) | `fetch` nativo (implica tocar todas las llamadas) | **Actualizada** 2026-12-30 (1.20.0 → 1.23.0, vulnerabilidades altas) |
| lucide-react | 0.554.0 | ISC | Íconos | — | Existente — revisar |
| react | 19.2.0 | MIT | UI | — | Existente — revisar |
| react-dom | 19.2.0 | MIT | UI | — | Existente — revisar |
| react-router-dom | 7.18.7 | MIT | Rutas del panel | — | **Actualizada** 2026-12-02 (7.18.4 → 7.18.7, vulnerabilidades altas) |

## Desarrollo / build (no llegan al navegador)

| Paquete | Versión | Licencia | Para qué | Estado |
|---|---|---|---|---|
| vite | 7.3.8 | MIT | Dev server y build | **Actualizada** 2026-12-17 (7.3.7 → 7.3.8, GHSA-p4f5-76q4-ffq7 crítica: RCE en dev server expuesto; aprobada por el usuario). Antes: 2026-10-25 (7.2.4 → 7.3.7, vulnerabilidades altas; arrastra rollup 4.65.0 y postcss 8.5.31) |
| @vitejs/plugin-react | 5.1.1 | MIT | JSX / Fast Refresh en Vite | Existente — revisar |
| eslint | 9.39.1 | MIT | Lint | Existente — revisar |
| @eslint/js | 9.39.1 | MIT | Reglas base de eslint | Existente — revisar |
| eslint-plugin-react-hooks | 7.0.1 | MIT | Reglas de hooks | Existente — revisar |
| eslint-plugin-react-refresh | 0.4.24 | MIT | Reglas de Fast Refresh | Existente — revisar |
| globals | 16.5.0 | MIT | Globals del navegador para eslint | Existente — revisar |
| @types/react | 19.2.7 | MIT | Tipos (editor) | Existente — revisar |
| @types/react-dom | 19.2.3 | MIT | Tipos (editor) | Existente — revisar |

## GitHub Actions (`.github/workflows/vps.yml`)

Fijadas por SHA de commit. El workflow de Azure (`azure-static-web-apps-*.yml`) queda como estaba.

| Acción / binario | Versión | SHA / verificación | Licencia | Para qué | Estado |
|---|---|---|---|---|---|
| actions/checkout | v7.0.1 | 3d3c42e5aac5ba805825da76410c181273ba90b1 | MIT | Clonar el repo | **Aprobada** 2026-10-26 |
| actions/setup-node | v7.1.0 | 949feb2413d6458794dcd2491c4babbbce0c15c1 | MIT | Node 24.22.1 + caché de npm | **Aprobada** 2026-10-26 |
| cloudflared (runner) | 2026.10.0 | sha256 `d33ff2d14475178d2012c2c56beba87389ac5ded27649519f198a7d3134a99db` | Apache-2.0 | SSH al VPS por Cloudflare Access en el deploy | **Aprobada** 2026-10-26 |

## Historial

- **2026-10-25** — `npm audit fix` (sin saltos de versión mayor) + versiones exactas en `package.json`. Antes: 21 vulnerabilidades (16 altas); después: 0. Transitivas nuevas: `https-proxy-agent` 5.0.1 y `agent-base` (de axios, solo se usan en Node, no en el navegador), `@humanfs/types` (eslint) y binarios opcionales de rollup para otras plataformas (no se instalan en Windows).
- **2026-10-26** — CI de staging: actions/checkout v7.0.1, actions/setup-node v7.1.0 (por SHA), cloudflared 2026.10.0 en el runner.
- **2026-11-03** — `follow-redirects` (transitiva de axios) 1.16.1 → 1.16.2 solo en el lockfile (`npm update follow-redirects`), aprobada por el responsable. Vulnerabilidad alta GHSA-mrwp-f3q8-3g9p que frenaba el `npm audit` del CI. Excepción a las 2 semanas (publicada 2026-10-25): es el arreglo de seguridad. Quedan 6 moderadas de `minimatch` en eslint (solo desarrollo, sin arreglo publicado).
- **2026-12-02** — Aprobado por el responsable para destrabar el `npm audit` del CI. `react-router-dom` y `react-router` pasan de 7.18.4 a 7.18.7 (patch, versión exacta): corrige 2 vulnerabilidades altas, GHSA-2rq8-3rm6-2w8f y GHSA-qhgm-jj2j-75wj. `cross-spawn`, transitiva de eslint y solo de desarrollo, pasa de 7.0.6 a 7.1.2 en el lockfile (`npm audit fix`): corrige la crítica GHSA-ghv9-86vm-4v8m. Rige la excepción a las 2 semanas porque son arreglos de seguridad.
- **2026-12-30** — Aprobado por el responsable para destrabar el `npm audit` del CI. `axios` pasa de 1.20.0 a 1.23.0 (versión exacta): corrige las altas GHSA-6746-99mh-37fc y GHSA-26pv-57r2-4g6r; deja de usar `proxy-from-env`. En el lockfile, transitivas solo de desarrollo (`npm audit fix`): `js-yaml` (eslint) 4.3.2 → 4.3.3, alta GHSA-2xrw-5p2q-h55j, y `semver` (@babel/core) 6.3.1 → 6.3.2, moderada GHSA-rfgr-cjwv-66j6. Rige la excepción a las 2 semanas (axios 1.23.0 se publicó el 2026-12-22) porque son arreglos de seguridad. Después: 0 vulnerabilidades.
