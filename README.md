# Barajas Tycoon · Torre Barajas

Juego personal de control aéreo y gestión del aeropuerto de Madrid-Barajas para Android, inspirado en
*Unmatched Air Traffic Control* y *Airlines Manager*. Vista cenital 2D, todo táctil y en horizontal.

## Cómo se instala

Cada push a `main` compila el APK con GitHub Actions y lo publica en **Releases**
(`BarajasTycoon-0.3.N.apk`). Desde el móvil: abre la última release, descarga el APK e instálalo.

Para que cada versión se instale **encima** de la anterior (y no se pierda la carrera guardada), todas
tienen que ir firmadas con la misma llave. Guárdala como secreto del repositorio:

1. *Settings → Secrets and variables → Actions → New repository secret*
2. Nombre `ANDROID_KEYSTORE_B64`, valor: el texto en base64 del keystore.
3. Opcional: `ANDROID_KEYSTORE_PASSWORD` si la llave no usa la contraseña por defecto.

Sin ese secreto el APK se firma con una llave temporal: se instala, pero la siguiente versión obligará a
desinstalar la anterior.

## Desarrollo

```bash
npm install
npm run typecheck   # comprobación de tipos
npm run build       # www/  -> lo que empaqueta la app (fuentes incluidas, sin conexión)
npm run build:web   # dist/ -> página única para probar en el navegador
```

Para compilar en local hace falta Node 24+, JDK 21 y el SDK de Android:

```bash
npx cap add android && node scripts/patch-android.mjs && npx cap sync android
cd android && ./gradlew assembleRelease
```

## Estructura

| Ruta | Qué es |
| --- | --- |
| `src/data.ts` | Tipos de avión, aerolíneas, trazado del aeropuerto por módulos y ampliaciones |
| `src/sim.ts` | Simulación: ciclo de vuelo, pistas, separación en tierra, obras, carrera |
| `src/render.ts` | Dibujo del mapa y de los aviones (canvas 2D) |
| `src/main.ts` | Interfaz táctil, fichas, órdenes, pantalla *Mi aeropuerto*, guardado |
| `src/index.html` | Página y estilos |
| `native/android/` | Actividad nativa (pantalla completa, pantalla encendida), icono y splash |
| `scripts/patch-android.mjs` | Ajusta el proyecto que genera Capacitor (horizontal, firma, versión, icono) |
| `scripts/make_icons.py` | Regenera icono y splash |

## Fases

- [x] Fase 1 · Control aéreo en Barajas con una pista
- [x] Fase 2a · Carrera, reputación, obras con pases y segunda pista
- [x] Fase 3 · Repositorio y APK automático
- [x] Contratos de aerolíneas y objetivos
- [ ] Zona T1-T2-T3 con pistas 18/36
- [ ] T4 Satélite, meteorología, noche, emergencias
