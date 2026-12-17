# Contexto Técnico y Reglas de Negocio - Peña Las Maulas

## 1. Introducción

Este documento sirve como "memoria de seguridad" centralizada para cualquier asistente de IA o desarrollador que retome el proyecto tras una pérdida de contexto. Contiene las **reglas de negocio complejas, excepciones y arquitectura principal** que serían muy lentas y difíciles de inferir únicamente leyendo el código fuente.

## 2. Arquitectura y Tecnologías

- **Frontend**: HTML5, CSS (Vanilla + Tailwind CSS v4 / CDN), JS (Vanilla ES6+). Sin frameworks pesados.
- **Backend/Base de Datos**: Firebase (`firebase-init.js`, `db-service.js`) con persistencia offline en IndexedDB (`db.enablePersistence({ synchronizeTabs: true })`).
- **PWA e Instalación**: Service Worker (`service-worker.js`), Web App Manifest (`manifest.json`) y suite de iconos estándar, maskables y Apple Touch Icons (Caché actual: `maulas-pwa-v2.50`).
- **Hojas de Estilo y Sistema de Diseño (`/css/`)**:
  - `styles.css`: Estilos base, tema oscuro original, utilidades y animaciones.
  - `resumen-styles.css`: Reglas específicas para gráficas y paneles del resumen de temporada.
  - `light-theme.css`: Sistema de diseño global para Modo Claro (Tendencias 2026: Frosted Porcelain Canvas, paneles cerámicos, tipografía Obsidian y preservación de alto contraste para tooltips).
- **Módulos JS (Carpeta `/js/`)**:
  - `auth.js`: Autenticación, control de accesos, inyección de iconos/metadatos PWA y registro del Service Worker en toda la aplicación.
  - `utils.js`: Utilidades centralizadas (`AppUtils`), normalización de nombres y escudos, parseo robusto de fechas, controlador global de versiones (`AppVersion` para alternar 1.0 Clásica <-> 2.0 Pro) y gestor universal de temas (`AppTheme` para alternar Modo Claro <-> Modo Oscuro).
  - `dashboard.js` / `dashboard_2.js`: Paneles de inicio y centros de mando (v1 clásica y v2.0 Bento Grid interactivo con cuenta atrás, participación en vivo, asignación de roles Sella/Rellena Dobles, premios y tarjeta híbrida PIG/Rana).
  - `socios_2.js`: Nueva arquitectura de gestión de socios 2.0, KPIs individuales, estadísticas de rendimiento e integración con el Dado de Quinielas.
  - `bote.js` / `bote_2.js` / `bote_2_data.js`: Interfaces de usuario del Bote (v1 clásica y v2.0 Tesorería & Auditoría Financiera), desglose visual de saldos, extractos, gráficos y simulación histórica de la peña.
  - `bote-engine.js`: Motor matemático desacoplado de finanzas (saldos individuales, costes variables de dobles, exenciones automáticas, timeline de transacciones, repartos y liquidaciones de temporada).
  - `jornadas.js` / `jornadas_2.js`: Módulos de gestión y visualización de partidos y resultados (v1 clásica y v2.0 Hub de Control interactivo con carrusel de jornadas, escrutinio visual 1X2, botoneras táctiles y premios oficiales).
  - `dice-service.js`: Servicio del "Dado de Quinielas" (🎲), automatización de sellado aleatorio para socios ausentes o de viaje dentro de rangos de fechas definidos (máximo 3 jornadas por temporada).
  - `text-importer.js`: Analizador inteligente de texto copiado de webs externas (Revista Quinielista y Loterías y Apuestas del Estado) para importar jornadas, partidos, resultados y desglose oficial de premios por categoría.
  - `pronosticos.js`: Gestión de las apuestas individuales y la columna combinada (MAULA). Incluye auto-guardado silencioso, lógica de desmarcado de signos, bloqueo de jornadas iniciadas, indicador visual del Dado y notificaciones.
  - `scoring.js`: Lógica de puntuación (bonificaciones, penalizaciones, lógica PIG/Pleno al 15).
  - `resumen-temporada.js`: Clasificación acumulada de la temporada y estadísticas detalladas por socio, incluyendo herramientas de **visualización avanzada (Zoom y Ventana Deslizante)** para las gráficas.
  - `resultados.js`: Generación de la tabla de resultados acumulada (Aciertos Base) y gestión de penalizaciones.
  - `rss-importer.js`: Motor histórico de extracción de datos, partidos y resultados desde fuentes de terceros (redirigido a `text-importer.js`).
  - `telegram-service.js`: Integración de notificaciones, informes de resultados y recordatorios automatizados.
  - `votaciones.js`: Módulo de propuestas, quórum y votaciones democráticas de la peña con edición de fechas límite e integración con Telegram.

## 3. Lógica Financiera y Gestión del Bote (Crítico)

### 3.1. Cálculo del Bote Individual

El bote de cada socio es dinámico y su saldo en cada jornada es el resultado de la siguiente ecuación:
`Saldo Anterior` + `Ingresos Manuales/Bizum` + `Premios Ganados` - `Coste Apuesta Individual` - `Coste Parte Proporcional de Dobles` - `Penalizaciones` - `Repartos Aprobados`

- **Ingresos y Premios**: Sumandos positivos. Los premios se contabilizan cruzando la base de premios reales con la puntuación de cada socio.
- **Coste Apuesta Individual**: Se resta automáticamente su importe por participar (generalmente 0.75€).
- **Repartos del Bote**: Se registran como un **evento de extracción única** en fechas concretas y bajo demanda (ej. fin de temporada o un bote muy abultado). *Regla clave:* Un reparto restado un día concreto NUNCA debe arrastrarse mes a mes en la gráfica de evolución del bote como si fuera un gasto recurrente.

### 3.2. Columnas de Dobles (Sello de la Peña)

El grupo juega una quiniela extra grupal combinada.

- **Coste Variable**: Ya no es un costo fijo (antes 26,25€). Se calcula dinámicamente en base al coste real de la combinación (dobles/triples) generada en esa jornada.
- **Participación**: El coste total de esta columna se "prorratea" entre todos los socios que participan.
- **Reducciones y Premios**: Cuando la peña sella una quiniela reducida o con condiciones complejas, el "Escrutinio Real" (que se puede visualizar en el simulador) detalla los premios en todas las combinaciones que arroja el desarrollo de la reducida (desglose mostrando de forma transparente cuántas apuestas han tenido 10, 11, 12, 13, 14, o el Pleno al 15). Existen listados de premios separados. Si la columna de Dobles es premiada, cuenta como un premio comunal que engrosa los saldos correspondientes (existen vistas específicas solo para estos premios).

### 3.3. Jugar Gratis y Penalizaciones

- **Jugar Gratis en la jornada**: Un socio no paga su cuota individual en una ronda *sólo si el grupo en su conjunto ganó algún premio económico en la jornada anterior*. Ser el ganador de aciertos de la semana no da la gratuidad por sí mismo, la condición es que se haya ingresado dinero.
- **Penalización por Perder la Jornada (Maula)**: El socio que queda último en la jornada (determinado mediante `wasLoserOfJornada`, priorizando infractores por retraso o no jugado y desempatando por menor puntuación e histórico) recibe la penalización monetaria de perdedor (`penalizacionMaula`, por defecto 1,00€ o el valor histórico configurado). Dicha penalización se añade a su aportación semanal en el Bote y, además, le asigna automáticamente la responsabilidad de sellar la quiniela de la peña en la jornada siguiente (`isSealer = true`).
- **Penalizaciones Semanales en Boleto**:
  - **Por "Unos"**: Multa monetaria progresiva si un socio envía su boleto con 10 o más signos '1' (desde 0,10€ hasta 1,00€).
  - **Por Bajos Aciertos**: Multa si el socio obtiene entre 0 y 3 aciertos en la jornada.
  - **Por Fallo en PIG**: Penalización monetaria por fallar el partido de interés general catalogado.
- **Penalizaciones por Clasificación (Cierre de Vuelta/Temporada)**: Al final de la primera vuelta y al final de la temporada, se cobran penalizaciones a los socios basándose en su clasificación. Los cobros escalan desde el 2º clasificado (0,50€) hasta el último (5,00€), estando el 1º exento. En caso de empates en puntos, se desempata por la diferencia entre ganancias y pérdidas de cada ronda, luego a favor del de mayores ganancias totales, y si persiste el empate absoluto se dividirá la suma de las penalizaciones de los puestos compartidos entre los empatados.

### 3.4. Vista Excel y Retrospectiva Histórica

Para facilitar la transición del antiguo sistema de hojas de cálculo al entorno web, la aplicación dispone de una **"Vista Excel (Histórico Detallado)"** ubicada en el Bote de la plataforma.

- **Cálculo Real, no Estático:** Esta vista **no** carga datos pasivos desde ningún archivo `.xlsx`. Toda la información (sellados, recaudación total, ingresos, gastos, premios, ganancias y pérdidas y cuotas de dobles variables) es fruto de la simulación iterativa en tiempo real de la base de datos de Firebase, pasando por el motor de transacciones hasta recrear los mismos resultados que emitiría una tabla tradicional.
- **Orden Heredado:** Mantiene intencionadamente la matriz de ordenamiento de filas caprichosa original o "rara" de la peña (orden alfabético estricto, excepto variaciones históricas toleradas como la de `Valdi` situado cerca de la `J` por José Antonio Valdivieso) para ayudar a la agilidad visual y memoria de los gestores clásicos de la Peña.

### 3.5. Desacoplamiento del Motor Financiero (`bote-engine.js`)

Para optimizar el rendimiento y la mantenibilidad, todo el núcleo matemático del Bote se ha desacoplado de la interfaz gráfica (`bote.js`) y reside en la clase `BoteEngine` (`js/bote-engine.js`):

- **Motor Puro e Independiente**: La clase `BoteEngine` no manipula el DOM; recibe los datos planos (`members`, `jornadas`, `pronosticos`, `pronosticosExtra`, `repartos`, `cierresVuelta`, `ingresos`, `cashPayments`) y calcula determinísticamente la cronología completa de movimientos (`calculateAllMovements`).
- **Línea de Tiempo Unificada**: Ordena cronológicamente jornadas, ingresos manuales libres (sin jornada asignada), cobros de cierres de vuelta y repartos extraordinarios.
- **Exenciones Automatizadas de Pago**: En cada jornada `j`, el motor determina automáticamente si el socio ganó algún premio económico en la jornada inmediata anterior `j-1` (`getPrizesForMemberJornada > 0`). Si ganó premio, queda exento de pagar su cuota semanal (0.75€).
- **Cómputo de Premios por Categoría (`jornada.prizes`)**: Los premios individuales se calculan cruzando los aciertos del socio con el objeto oficial de premios de la jornada (`'15'`, `'14'`, `'13'`, `'12'`, `'11'`, `'10'`). Este desglose se importa de forma exacta desde la web oficial de Loterías y Apuestas del Estado mediante el nuevo importador de resultados.
- **Columna de Dobles y Reducciones Comunitarias**: `getExtraPrizesForJornada` escruta las apuestas múltiples comunitarias cruzando combinaciones y premios para computar los ingresos comunales de la peña.

### 3.6. Extracto Individual y Detalle de Movimientos de Socio (`bote.js`, `bote-engine.js`, `utils.js`)

Para garantizar la máxima transparencia en la contabilidad comunal, el modal de detalle de socio (`#member-detail-modal`) ofrece una vista desglosada y auditable de cada movimiento:

- **Orden Cronológico Estricto**: Los movimientos se presentan en secuencia temporal natural con un selector que permite conmutar entre orden cronológico ascendente (`ASC`, por defecto para ver la evolución del saldo) y descendente (`DESC`).
- **Normalización y Parseo Robusto de Fechas (`utils.js`)**: Tratamiento exhaustivo en la función de parseo de fechas (`formatDateForInput` y parseo de cadenas ISO `YYYY-MM-DD`, `DD/MM/YYYY`, Firestore Timestamps y objetos Date nativos). Se elimina cualquier ambigüedad de zona horaria UTC vs. local que provocaba que fechas grabadas como `2026-09-20` se mostraran desfasadas un día antes o se ordenaran incorrectamente.
- **Estructura de Columnas del Extracto**:
  - `JORNADA`: Insignia identificativa (ej. `J8`, `J9`) o etiqueta informativa para movimientos extraordinarios (`Bizum`, `Cierre 1ª Vuelta`, `Reparto`).
  - `CONCEPTO / FECHA`: Detalle descriptivo de la operación (ej. "Apuesta J8 + Dobles", "Ingreso Bizum", "Premio 12 aciertos", "Penalización retraso") junto a la fecha exacta.
  - `APORTA / INGRESO (+€)`: Entradas dinerarias netas del socio al bote común.
  - `GASTA / CARGO (-€)`: Salidas y costes imputados al socio (coste de quiniela ordinaria 0,75€ + cuota proporcional comunal de dobles + multas).
  - `PREMIOS (+€)`: Ingresos procedentes de aciertos individuales o comunales.
  - `SALDO RESULTANTE (€)`: Balance acumulado y consolidado tras la ejecución de la fila.
- **Optimización de UI del Bote (`bote.html`)**:
  - Selector de socio con icono de flecha blanca vectorial adaptada para el tema oscuro.
  - Reubicación del selector directamente bajo la barra de botones principales para mejorar la ergonomía.
  - Contenedor con scroll horizontal (`.table-responsive`) en la tabla resumen para garantizar visualización íntegra en pantallas estrechas sin romper el maquetado.

## 4. Lógica de Puntuación — Reglas Críticas

### 4.1. Fórmula General (`scoring.js`)

`Puntos = Aciertos + Bonificación/Penalización`

Las bonificaciones (10–15 aciertos) y penalizaciones (0–3 aciertos) son configurables desde el panel de Administración y se almacenan con historial por fecha en `localStorage`.

### 4.2. Lógica del Pleno al 15 (PIG y Ordinarias)

Se ha establecido una regla global de exclusión para el partido número 15 (el Pleno al 15):

- **Exclusión Universal**: El partido 15 **NUNCA se computa en el recuento numérico de aciertos** (`hits`) utilizado para los puntos de la temporada. Los puntos se calculan exclusivamente sobre los 14 primeros partidos.
- **Sin descuentos manuales**: Se ha eliminado la antigua lógica de "descontar 1 acierto" si se acertaba el PIG, ya que ahora el sistema base (en `scoring.js`) directamente ignora el índice 14 para la suma de aciertos.
- **Jornadas PIG (Interés General)**: Cuando el pleno al 15 involucra a equipos grandes (Madrid, Barça, Atleti), la jornada se marca como PIG. En estos casos, aunque no sume puntos, el sistema realiza un **seguimiento detallado** de quién acierta y quién falla para su mención especial en informes y Telegram.

### 4.3. Consistencia entre Dashboard y Resumen Temporada

**⚠️ Regla clave:** `dashboard.js` y `resumen-temporada.js` deben usar **exactamente el mismo algoritmo** para calcular la puntuación de cada socio. Las tres diferencias que causaron inconsistencias en el pasado (y que ya están corregidas) fueron:

4. **Aciertos Base (Consistencia Estadística)**: El sistema utiliza `potentialHits` para asegurar que los aciertos reales de un socio que sella tarde se contabilicen en las estadísticas acumuladas (aunque sume 0 puntos). Esto garantiza que el total de "Aciertos Base" coincida con la suma visual de la tabla.
5. **Lógica PIG Independiente**: La validación de aciertos en el partido PIG se ha desacoplado de la penalización por retraso. Un socio que sella tarde puede fallar los puntos de la jornada pero seguir siendo un "Acertante PIG" si su pronóstico fue correcto, computando para el Bote de la peña.
6. **Roles de Jornada**: El dashboard muestra siempre quién tiene asignados los roles de "Sella la Quiniela" (✍️) y "Rellena de Dobles" (🍻) para la jornada en curso o la siguiente disponible, especificando siempre el número de jornada para evitar confusiones.

### 4.4. Cálculo Diferido de Penalizaciones y Bonus

Para evitar que la clasificación se desvirtúe durante el transcurso de una jornada (por ejemplo, mostrando -5 puntos a todos al empezar por tener 0 aciertos), se aplica un **Cálculo Diferido**:

- **Jornada en Curso:** Mientras la jornada esté activa y con partidos por jugar, solo se muestran los **aciertos reales**. Los totales de temporada solo suman esos aciertos, sin aplicar bonus (10-15) ni penalizaciones (0-3 o por retraso).
- **Jornada Finalizada:** Las bonificaciones y penalizaciones solo se consolidan cuando se considera que la jornada ha terminado. Los criterios para esto son:
    1. Que tenga los **15 resultados oficiales** grabados.
    2. Que el administrador la marque como **inactiva**.
    3. Que hayan pasado más de **2 días** desde el domingo de la jornada (margen de cierre automático).
- **Control Visual "Late":** La marca de `LATE` (fuera de plazo) es la única que aparece en tiempo real, aunque su efecto en puntos (bajar a 0 los aciertos) no se ejecute hasta el cierre de la jornada.

## 5. Obtención de Datos: Partidos, Resultados y Escrutinio

Históricamente el sistema ha consumido datos de diferentes administraciones de loterías y periódicos, enfrentando cortes y cambios de estructura (web scraping inestable).

- **RSS de Loterías y Apuestas del Estado**: Usado preferentemente para obtener la lista oficial de partidos (quién juega contra quién).
- **El País (RSS, Web Parse o PDF)**: Es la fuente principal o secundaria para extraer aciertos, resultados (M-1, 2-M) y recompensas monetarias.
- **Adaptaciones Parches**: El fichero `rss-importer.js` cuenta con múltiples parches en la función `parseElPaisHTML` para procesar tablas irregulares sin guiones separadores entre equipos o en columnas asimétricas. Si algo falla importando, el culpable suele ser un cambio en el DOM del periódico.
- **Conversión de Resultados**: Resultados de goleadas a veces salen como "M-0" o "2-M", el sistema debe normalizarlos a signos absolutos de quiniela (`1`, `X`, `2`) para poder baremar a los socios.
- **Rápida Introducción Manual**: Desde el panel de administración, los resultados se introducen cómodamente mediante botoneras interactivas (1, X, 2 para los 14 primeros partidos; y dos selectores independientes 0, 1, 2, M para el Pleno al 15 local y visitante). Toda esta ventana emergente es totalmente responsiva y escalable en dispositivos móviles.

### 5.4. Filtro de Relevancia por División

Para evitar la importación de jornadas que no corresponden a la competición principal de la Peña (como jornadas exclusivas de Segunda División o parones internacionales de selecciones), el sistema aplica un filtro estricto:

- **Regla Primera División**: Una jornada solo se importa si al menos **5 equipos** de sus 15 partidos pertenecen a la **Primera División española (LaLiga EA Sports)**. Este umbral evita que partidos aislados de otras competiciones disparen la importación.
- **Implementación**: El método `hasPrimeraTeams` en `rss-importer.js` realiza esta comprobación cruzando los equipos de la jornada con el listado de palabras clave definido en `AppUtils.isLaLigaTeam` (`js/utils.js`).
- **Mantenimiento Estacional**: Dado que hay ascensos y descensos, el listado de equipos en `js/utils.js` (y su fallback en `rss-importer.js`) **debe actualizarse manualmente al inicio de cada temporada** para reflejar los 20 equipos que componen la Primera División ese año. Si el sistema empieza a importar jornadas de Segunda por error (como ocurrió con la J51 de la temporada 25/26), es señal de que la lista contiene equipos descendidos como Valladolid, Leganés o Las Palmas.
- **Temporada 2026-2027 (ACTIVA)**: Bajan Real Oviedo, Girona y Mallorca. Suben Real Racing Club y RC Deportivo (un ascendido más pendiente de confirmar). La lista `isLaLigaTeam` ya está actualizada en `utils.js` y `rss-importer.js`.

### 5.5. Nuevo Sistema de Importación por Pegado de Texto (`text-importer.js`)

Debido a que las webs y servicios externos de scraping (RSS, PDF y páginas de periódicos) sufrieron cortes definitivos o alteraciones estructurales continuas, se implementó una solución robusta y autosuficiente basada en el **análisis inteligente de texto copiado y pegado** (`js/text-importer.js`):

#### A. Importar Partidos (Fuente: Revista Quinielista)
- **Método**: `TextImporterService.parseMatchesText(rawText)`.
- **Extracción Automática**:
  - **Número de Jornada**: Detecta patrones como `Jornada:\n8` o `Jornada 8`.
  - **Fecha**: Extrae fechas tipo `20/09/2026` y avisa si no cae en domingo (regla Maula).
  - **Entidades HTML**: Descodifica automáticamente entidades tanto numéricas como con nombre (`Alav&#233;s` -> `Alavés`, `Castell&#243;n` -> `Castellón`, `M&#225;laga` -> `Málaga`).
  - **Partidos 1 al 14**: Extrae local y visitante descartando ordinales (`1º`), columnas repetidas de porcentajes y signos.
  - **Pleno al 15 en 2 Líneas**: Resuelve el formato típico de Revista Quinielista donde el equipo local va en una línea (`15º At. Madrid`) y el visitante en la siguiente (`R. Madrid`).
  - **Detección PIG**: Reconoce alias abreviados (`R. Madrid`, `Rayo V.`, etc.) identificando inmediatamente si el partido 15 es PIG (`🐷 PIG`).

#### B. Importar Resultados y Premios (Fuente: Web Oficial Loterías y Apuestas del Estado)
- **Método**: `TextImporterService.parseResultsText(rawText)`.
- **Extracción Automática**:
  - **Jornada y Fecha Oficial**: Extrae el número de jornada (`Jornada 7ª` -> `7`) y fecha oficial del evento.
  - **Marcadores y Signos 1X2**: Extrae el marcador real de cada partido (ej: `2 - 1`) y el signo oficial de la quiniela correspondiente (`1`, `X`, `2`). Si faltase el signo, se deriva automáticamente del marcador.
  - **Pleno al 15 (`1-M`)**: Interpreta marcadores como `1 - 3` y los signos oficiales combinados (`1-M`, `M-1`, `0-0`, `M-M`, etc., donde 3 o más goles equivalen a `M`).
  - **Limpieza de Nombres**: Elimina sufijos masculinos como `(m)` (`Rayo Vallecano (m)` -> `Rayo Vallecano`) y normaliza identificadores femeninos como `(F)`.
  - **Desglose de Premios por Categoría**: Extrae para las 6 categorías (`Pleno al 15`, `14`, `13`, `12`, `11`, `10 aciertos`) el número de acertantes y el importe exacto en euros (ej: `211.710,36 €` -> `211710.36`). Se guarda en `jornada.prizes` para el reparto en el Bote.

#### C. Flujo de Usuario de Doble Paso (Preview & Confirm)
1. **Paso 1 (Pegado y Análisis)**: El usuario pega el texto sin formatear en el modal y pulsa `Analizar`. Si hay errores estructurales, se detallan con advertencias claras.
2. **Paso 2 (Resumen Interactivo)**: Muestra una ficha completa con:
   - Estado de la jornada (si actualizará una existente o creará una nueva).
   - Lista numerada de los 15 partidos con escudos, marcadores e insignias de colores para signos (`1`, `X`, `2`, `1-M`).
   - Tabla con desglose de premios (categoría, acertantes y euros).
   - Opciones: `Confirmar` (persiste en la base de datos), `Volver a Editar` o `Desechar`.
3. **Automatizaciones al Confirmar**:
   - Actualiza o crea la jornada en Firebase (`DataService`).
   - Ejecuta el **Dado de Quinielas** para socios ausentes si procede.
   - Si los 15 partidos tienen resultado grabado, envía de inmediato el **Informe Completo a Telegram**.
4. **Optimización de Pantalla**: La pantalla `jornadas.html` se ha ensanchado al 96% (máx. 2500px) con botonera flexible (`flex-wrap: wrap`) para mostrar todos los botones (`📋 Importar Partidos`, `📥 Importar Resultados`, `➕ Nueva Jornada`, `🗑️ Borrar TODO`) sin cortes ni barras de desplazamiento horizontal.

## 6. Tabla de Resultados y "Columna MAULA"

En la Vista Cuadrante / Panel de Partidos o de Resultados se enfrentan los boletos introducidos por cada jugador con los resultados oficiales.

### La Columna MAULA (Consenso de la Peña)

Se genera de forma sintética lo que sería el "voto popular" del grupo:

1. Para el Partido 1, se suma cuántos socios han votado '1', cuántos 'X', cuántos '2'.
2. El signo vencedor por **mayoría absoluta** pasa a ser el signo de la "Columna MAULA" para ese partido.
3. Esto se repite para los 15 plenarios. Este pronóstico estadístico se enfrenta a la realidad, demostrando con frecuencia si la sabiduría popular de la peña es mejor que el voto individual de sus integrantes.
4. **Desempates/Ganadores Semanales**: Cuando en la tabla de resultados varios miembros empatan a aciertos, se utilizan reglas algorítmicas (vía función `resolveTie`) para decidir quién recibe la corona o el farolillo rojo. El desempate se realiza mirando hacia atrás en las jornadas anteriores (**Puntos Históricos**) de forma recursiva hasta deshacer el empate. Si persiste, el ganador es el de menor ID (socio más antiguo) y el perdedor el de mayor ID.
5. **Ordenación de la Lista de Resultados (Informes)**: Para que el mensaje de resultados sea coherente con la elección del ganador y el perdedor, la lista se ordena siguiendo este orden estricto de prioridad:
    - **Estado de Penalización**: Los "Offenders" (no jugados o sellados tarde sin perdón) aparecen siempre al final de la lista, independientemente de sus puntos.
    - **Puntos de la Jornada**: Orden descendente.
    - **Aciertos de la Jornada**: Orden descendente.
    - **Desempate por Historial**: Si hay empate en puntos/aciertos, se comparan los puntos de jornadas anteriores (J-1, J-2...) una a una.
    - **Fallback ID**: Menor ID arriba, mayor ID abajo.
6. **Identificación de Penalizaciones en Tabla**:
    - **Cero Natural (0 aciertos)**: La casilla mantiene el color normal (blanco o el color de Maula/líder) y muestra el "0".
    - **Cero por Penalización (Retraso)**: La casilla se vuelve **negra con el número de aciertos potenciales tachado en gris** (ej: ~~12~~). Esto permite distinguir de un vistazo quién no acertó de quién fue sancionado.
    - El tachado se aplica con un estilo evidente (`line-through double`) para evitar confusiones.
    - **Cálculo de Totales**: Para el sumatorio de "Aciertos Base", el sistema prioriza los `potentialHits` sobre los `hits` penalizados (0) para reflejar el rendimiento real.

### 6.7. Visualización Avanzada en Gráficas

El Resumen de Temporada incluye herramientas para manejar la densidad de datos en temporadas largas:

- **Ventana Deslizante (Sliding Window)**: Permite seleccionar un número de jornadas (ej. 10) y desplazar esa ventana a lo largo de toda la temporada para analizar tramos específicos.
- **Zoom Vertical Automático**: El eje Y de la gráfica no empieza obligatoriamente en cero (`beginAtZero: false`), sino que se ajusta dinámicamente al rango de puntos de los socios visibles, maximizando la claridad de las diferencias de puntuación.
- **Barras de Rendimiento Adaptativas**: El ancho de las barras en el gráfico de rendimiento por jornada se reduce automáticamente (de 55px a 40px) conforme aumenta el número de jornadas jugadas para evitar desbordamientos visuales.

## 7. Sistema de Pronósticos y Experiencia de Usuario (UX)

El módulo `pronosticos.js` ha evolucionado para minimizar la pérdida de datos y mejorar la agilidad:

- **Auto-guardado Silencioso**: No es necesario pulsar "Guardar". Cualquier cambio se registra en Firebase tras 800ms de inactividad del usuario.
- **Control de Plazos Automático**: Si un socio modifica un signo después del `deadline` calculado (jueves 17:00), el registro se marca automáticamente como `late: true` para su posterior penalización.
- **Ayuda al Sellado de Dobles (Sello de la Peña)**:
  - Se ha implementado un sistema de **Marcado Dinámico** sobre imágenes reales (Boleto Físico e Interfaz Web de Loterías).
  - **Universalidad**: El botón está disponible para todos los socios. El sistema busca automáticamente el pronóstico de dobles guardado para la jornada activa (independientemente de quién lo haya rellenado) y genera una "plantilla visual".
  - **Marcas de Precisión**: Dibuja cruces rojas (`X`) sobre el boleto indicando los 14 signos, el Pleno al 15, el número de dobles en la columna de combinaciones y las casillas de reducción correspondientes.
  - **UX Adaptativa**: El modal de ayuda aprovecha el máximo de pantalla en PC (98% ancho) y permite alternar vistas en dispositivos móviles mediante pestañas.
- **Lógica de Desmarcado y Borrado Total**:
  - Pinchando de nuevo en un signo seleccionado, este se desmarca (queda vacío).
  - Se ha incorporado un botón de **"Borrar Todo el Pronóstico"** (`#btn-clear-forecast`) que permite vaciar todos los campos de una vez. La lógica de guardado permite persistir este estado vacío para facilitar el borrado manual de registros erróneos.
- **Tratamiento de Pronósticos Vacíos ("No Juzgados")**: Para evitar penalizaciones injustas (puntos negativos por tener 0 aciertos) y ruido visual, cualquier pronóstico que esté totalmente vacío o solo contenga guiones (`"-"`) se detecta automáticamente como **"No jugado"** en toda la aplicación (Resultados, Resumen de Temporada y Dashboard).
- **Notificación de Éxito**: Al completar los **14 primeros signos**, salta una alerta con una frase maulera aleatoria (50ms de retardo) confirmando el guardado. El Pleno al 15 no dispara la alerta para permitir que se decida al final.
- **Adaptación y UX en Móvil**:
  - **Sizing Dinámico**: En la vista colectiva de jornadas, el sistema detecta el ancho del dispositivo (`window.innerWidth <= 768`) y reduce proporcionalmente el tamaño de fuentes y celdas para optimizar la visibilidad.
  - **Scroll Horizontal Nativo**: El contenedor del modal utiliza `display: block` y `-webkit-overflow-scrolling: touch` para garantizar un desplazamiento fluido de la tabla en pantallas pequeñas.
  - **Botón de Cierre Flotante**: Se incluye un botón flotante (`Volver a Pronósticos`) en la parte inferior exclusivo para móviles, facilitando la navegación sin depender de la "X" superior de difícil alcance.
- **Visualización Técnica**: La tabla resumen de la peña incluye un **doble scroll horizontal** (barra superior e inferior) para facilitar la consulta de columnas de socios sin desplazarse al final de la página.
- **Soporte Extendido de Escudos (`js/utils.js`)**: El sistema mapea y normaliza dinámicamente nombres de equipos hacia ficheros locales en múltiples directorios (`escudos/primera/`, `escudos/segunda/`, `escudos/OTROS/` y `escudos/Femeninos/` incluyendo equipos como Badalona, Logroño, Madrid CFF, Alcorcón, Ibiza, Marbella, Mérida, Ferrol, Pontevedra, etc.).
- **Auditoría de Correcciones**:
  - Al modificar una jornada cerrada (Modo Corrección), se activa un **Modal de Auditoría** obligatorio de alta visibilidad (`z-index: 9,000,000`).
  - La visibilidad de las ventanas se gestiona mediante la clase `.active`, asegurando que la opacidad pase a 1 y el sistema no quede bloqueado de forma invisible.
  - Se registra el motivo del cambio en el log de modificaciones de Firebase.

### 7.1. Bloqueo Inteligente de Jornadas Iniciadas y Relleno Fuera de Plazo
- **Protección de Integridad**: Si en la pantalla de Resultados Partidos (`jornadas.html` o base de datos) ya se ha informado el resultado/signo de **al menos un partido** para esa jornada, la jornada entra automáticamente en estado `hasStarted` y queda **completamente bloqueada**.
- **Regla Estricta para Rellenar Fuera de Plazo**:
  - **Antes del primer resultado**: Un socio que llegue tarde (después del cierre/deadline) **SÍ puede rellenar su quiniela** con retraso (`late: true`, penalización aplicable según el sistema de puntuación) siempre y cuando todavía **NO se haya registrado ningún signo ni resultado** en dicha jornada.
  - **En cuanto haya al menos un signo registrado**: La jornada se bloquea de forma total e irrevocable para los socios. **No se permite rellenar ni modificar ninguna quiniela**. Los selectores de signos quedan deshabilitados, el botón de guardar se oculta y el sistema muestra la advertencia `🔒 JORNADA EN JUEGO - NO SE ADMITEN PRONÓSTICOS`.
- **Modo Corrección Exclusivo para Administradores**: La única forma de introducir o alterar un pronóstico una vez que hay al menos un resultado registrado es mediante la activación manual del **Modo Corrección** por parte de un administrador (con motivo justificado en el modal de auditoría).

### 7.2. El Dado de Quinielas (🎲 `DiceService` - Propuesto por Buzón)
Ideado a propuesta del socio **Buzón** para situaciones en las que un socio se encuentra de viaje, en el extranjero o sin cobertura móvil/internet y no podrá rellenar manualmente la quiniela, se ha incorporado una alternativa automatizada lúdica y justa:

- **Configuración en Ficha de Socio (`socios.html`)**: El socio o el administrador puede definir un rango de fechas (`fechaInicio` a `fechaFin`, formato `YYYY-MM-DD`) y conmutar un interruptor para activar/desactivar el Dado.
- **Relleno Automático**: Durante ese rango de fechas, cualquier jornada que entre en juego se rellenará automáticamente al azar para ese socio:
  - **Partidos 1 al 14**: Se asignan signos `1`, `X` o `2` generados pseudoaleatoriamente.
  - **Pleno al 15 (PIG)**: Solo se rellena al azar (`1`, `X`, `2`) si la jornada está catalogada como de Interés General (PIG). Si es una jornada ordinaria, el Pleno al 15 se deja deshabilitado (`null`).
  - **Columna de Dobles**: Si al socio le correspondía esa jornada la responsabilidad de rellenar la combinación comunal de dobles, esta **se deja en blanco** para no comprometer el dinero grupal de la peña con selecciones aleatorias.
- **Límite Estricto por Temporada (Máximo 3 Jornadas)**: Para evitar el absentismo reiterado, el sistema impone un tope inquebrantable de **3 jornadas por temporada**. Aunque el rango de fechas siga activo o el socio lo reactive, una vez alcanzadas las 3 jornadas selladas por Dado, el sistema rechazará más rellenos automáticos.
- **Tratamiento del Pronóstico**:
  - Se marca internamente con la bandera `isDice: true`.
  - Muestra visualmente el icono de un dado (`🎲`) en su fila de pronóstico.
  - **Exención de Sanción**: Los pronósticos generados por el Dado **NUNCA se marcan como tarde (`late: false`)**, permitiendo al socio puntuar con normalidad.

### 7.3. Refinamientos de Usabilidad (UX)
- **Instalación como Web App y Acceso Directo Móvil (A2HS - Add to Home Screen)**:
  - Configuración completa para que al guardar la web en el escritorio del móvil aparezca el logotipo oficial de la Peña (`LOGO_MAULAS.png`).
  - **Soporte iOS (Safari)**: Generación de `apple-touch-icon.png` (180x180) y variantes para iPad/iPhone sobre fondo blanco sólido `#ffffff` con márgenes de seguridad proporcionales (85%), evitando que iOS rellene las transparencias con fondo negro.
  - **Soporte Android (Chrome / Chromium)**: Creación de `manifest.json` con iconos estándar (192x192, 512x512) e iconos adaptativos "maskable" (con escala de seguridad al 70% para no recortar la corona ni las estrellas en máscaras circulares o squircle).
  - **Favicon y Metadatos**: Generación de `favicon.ico` (32x32) y `favicon-16x16.png`, además de inyección dual: estática en el `<head>` de todas las páginas HTML y dinámica universal mediante `Auth.injectAppIconsAndMeta()` en `auth.js`.
- **Separadores de Bloques en Boleto (Idea de Juanjo)**: Inserción de líneas divisorias agrupando los partidos según la distribución tradicional del boleto físico (bloques de 4, 4, 3 y 3 partidos, más el bloque destacado para el Pleno al 15), aportando orden visual y haciendo mucho más cómoda y familiar la comprobación de pronósticos.
- **Ampliación de Pantalla en Resultados Partidos**: Contenedor ensanchado al 96% (máximo 2500px) con distribución flexible para evitar que los botones de acción se corten o requieran barras de desplazamiento horizontal.
- **Claridad en Pronósticos**: Al consultar un pronóstico ya completado, se sustituyó el confuso botón "Cambiar pronóstico" por un explícito botón **"Cerrar"** que cierra la ficha directamente.
- **Limpieza de Enlaces**: Se retiró el texto/enlace redundante "Ir a la tabla" en el encabezado de pronósticos.
- **Escudos Femeninos y Normalización**: Incorporación de escudos oficiales de la Liga Femenina en `escudos/Femeninos/` (`Badalona (f)`, `Logroño (f)`, `Madrid CFF (f)`) y enriquecimiento del mapa de alias en `utils.js` para admitir variantes abreviadas habituales de la prensa (`Rayo V.`, `R. Madrid`, `R. Sociedad`, `R. Valladolid`, etc.).

### 7.4. Optimizaciones Móviles y de Interfaz (Responsive UI)

A raíz de las pruebas de uso intensivo en smartphones y tablets, se implementaron adaptaciones críticas en componentes clave:

- **Columna Fija de Temporada en Clasificación (`resultados.html`, `js/resultados.js`)**:
  - En la tabla de clasificación por jornadas, la columna de cabecera "TEMPORADA" se amplió a un ancho mínimo de seguridad de 100px y su rótulo se estructuró en dos líneas (`TEMP.` / `25-26`). Esto previene el solapamiento visual con los números de las primeras jornadas en pantallas de smartphones con ancho reducido.
- **Botonera Adaptativa en Modal de Jornadas (`jornadas.html`)**:
  - Los botones de acción del modal de edición de jornadas y resultados partidos se configuraron con envoltorio flexible (`flex-wrap: wrap`), asegurando que en pantallas estrechas no desborden horizontalmente y manteniendo un área táctil mínima (touch target) de 44px de altura para máxima ergonomía.
- **Separadores de Bloque Corporativos (`css/styles.css`, `js/pronosticos.js`)**:
  - Estandarización de líneas divisorias finas en color rojo corporativo (`#ff3600`) entre bloques de información en pronósticos, resultados, bote y administración.
- **Identificador de Temporada en Cabecera**:
  - Incorporación de la etiqueta de temporada activa junto al logotipo de la Peña en la barra de navegación superior.

## 8. Comunicaciones y Notificaciones: Telegram

- Existe un servicio (`telegram-service.js`) que ejerce como "Bot", conectado a la API de Telegram.
- **Por Fin es Jueves**: Una rutina con días, hora, fechas límite de intervalo ("Date Range") definibles, que lanza recordatorios a los socios para que rellenen su pronóstico si no lo han sellado todavía.
- El administrador puede definir mediante el panel de control o por variables el mensaje customizado de ese aviso semanal.
- **Recordatorio Especial PIG**: Si la jornada activa es de tipo PIG (Pleno al 15 con Grandes Clubes), el mensaje de notificación incluirá automáticamente una coletilla extra recordando a los socios "sellar también el PIG".
- **Informe de Resultados**: Cuando finaliza una jornada, el bot envía el resumen detallado. La lista de socios sigue las reglas de ordenación y desempate históricas (punto 6.5) para que el podio (🥇, 🥈, 🥉) y el encargado de sellar (✍️) coincidan con el orden visual. Si hay PIG, se detalla la lista de socios bajo los epígrafes "✅ Acertantes" y "❌ Fallan". La sección de premio especial de dobles se identifica con una jarra de cerveza (`🍺`).
- **Disparo Automático tras Importar Resultados**: Al confirmar la importación de resultados desde texto oficial en `jornadas.html`, si todos los 15 partidos tienen resultado grabado, el sistema ejecuta de inmediato `TelegramService.sendJornadaReport(jornada.id)`, manteniendo el canal de Telegram puntualmente informado.
- **Notificación de Votaciones**: El bot avisa tanto de la apertura de una nueva votación como del cierre y escrutinio final. Si una votación se prorroga, el indicador `tgNotified` se resetea para enviar el resultado cuando expire el nuevo plazo.
- **Notificación de Perdón**: Cuando un administrador anula/perdona una sanción por retraso desde la tabla de resultados, el bot envía un mensaje indicando qué socio ha perdonado a quién y de qué jornada se trata. Este mensaje es de carácter informativo obligatorio y no se puede desactivar desde el panel de configuración (siempre que Telegram esté activo).

## 9. Identidad Visual y Estilo

- **Colores de Acción**: Los botones críticos de previsualización de cierres y cobros en el Bote utilizan un azul oscuro profundo (`#0d47a1`) para diferenciarse de acciones secundarias.
- **Separadores Corporativos**: Se utiliza una línea fina en color rojo corporativo (`#ff3600`) para delimitar bloques y secciones, reforzando la identidad gráfica de Las Maulas.
- **Tipografía**: Basada en 'Inter', 'Montserrat' y 'Outfit' para máxima legibilidad en tablas densas de datos y paneles de control.
- **Feedback Visual**: Las notificaciones de éxito y errores utilizan la paleta semántica estándar de la web (verde para éxitos, naranja para advertencias/retrasos, rojo para errores críticos).

## 10. Funcionalidades Descartadas / Para el Futuro

### Importación desde Google Sheets (Descartada temporalmente)

Se desarrolló y luego eliminó una funcionalidad completa para importar pronósticos directamente desde las hojas de cálculo de Google Drive (carpeta "CAMPEONATO 2025-2026"). La implementación fue:

- **Módulo**: `js/sheets-importer.js` (eliminado)
- **Mecanismo**: Lectura de hojas públicas via URL de exportación CSV (`/gviz/tq?tqx=out:csv&sheet=...`) — sin API key ni autenticación.
- **Flujo**: Selección de jornada → verificación de partidos (≥10/15 coincidencias) → modal de confirmación con tabla de pronósticos → guardado en Firestore con precedencia del Excel sobre la web.
- **Por qué se eliminó**: Era una solución temporal para el final de la temporada 2025-2026 y no merecía el mantenimiento a largo plazo.
- **Si se reactiva en el futuro**: La lógica completa está documentada aquí. El patrón de fetch es `https://docs.google.com/spreadsheets/d/{ID}/gviz/tq?tqx=out:csv&sheet={NombrePestaña}`. La estructura de la hoja "Pronósticos": fila 1 = nombres de socios (col B en adelante); filas 2-16 = signos (1/X/2). La hoja "Partidos": col A = equipo local, col B = equipo visitante, col C = resultado.

---

## 11. Rendimiento y Optimización (Arquitectura JS y Carga Rápida)

Conforme la base de datos de la peña ha ido creciendo a lo largo de las jornadas, se han implementado optimizaciones críticas en la capa de procesamiento (front-end JavaScript), red y almacenamiento local para asegurar una carga instantánea y fluida, especialmente en dispositivos móviles:

- **Indexación mediante HashMaps (O(1))**: Se ha erradicado la búsqueda lineal múltiple (`Array.find()` y `Array.filter()`) al cruzar jornadas, miembros y pronósticos en todos los módulos principales (`dashboard.js`, `pronosticos.js`, `resultados.js`, `resumen-temporada.js` y `bote-engine.js`). El sistema construye diccionarios (`Map`) en memoria tras la descarga inicial de Firebase. Para asegurar retrocompatibilidad con registros antiguos, asigna a cada pronóstico claves múltiples cruzando posibles campos (`jId` vs `jornadaId`, `mId` vs `memberId`). Esto reduce millones de iteraciones de cálculo en el hilo principal de JavaScript a búsquedas directas en O(1), previniendo bloqueos del navegador y la "congelación" inicial de la interfaz en smartphones.
- **Deduplicación de Inicialización y Guardias Migratorias (`db-service.js`)**:
  - `DataService.init()` ahora almacena su promesa en curso (`this._initPromise`) y una bandera (`this._initialized`), evitando que múltiples componentes lanzados a la vez ejecuten inicializaciones paralelas.
  - La verificación de migración histórica se guarda en `localStorage ('maulas_db_migrated')`, eliminando 7 consultas de red innecesarias a Firestore en cada navegación.
- **Caché en Memoria con Auto-Invalidación (`loadSeasonData`)**:
  - `DataService.loadSeasonData()` almacena en memoria la promesa resuelta durante el ciclo de vida de la página. Llamadas simultáneas o recurrentes desde distintos scripts reutilizan el mismo resultado sin re-descargar colecciones enteras.
  - Al realizar cualquier modificación en base de datos (`save`, `update`, `delete`), la caché se invalida automáticamente (`clearSeasonDataCache()`).
- **Descargas Específicas de Configuración (`auth.js`, `bote.js`)**:
  - Sustitución de `getAll('config')` (que descargaba decenas de KB de todas las configuraciones) por llamadas directas a documentos únicos: `getDoc('config', 'theme')`, `getDoc('config', 'bote_config')` y `getDoc('config', 'emilio_status')`.
  - Carga en paralelo de datos y configuración mediante `Promise.all([this.loadData(), this.loadConfig()])`.
- **Memoización Algorítmica en el Motor Financiero (`bote-engine.js`)**:
  - Creación de `getWinnerOfJornada` y `getLoserOfJornada` con memorización por clave de jornada (`_winnerCache`, `_loserCache`). Esto reduce de más de 28.000 evaluaciones O(N²) redundantes a exactamente 1 cálculo por jornada, acelerando la simulación completa del Bote a menos de 60ms.
  - Búsqueda en O(1) de pronósticos dentro del bucle de movimientos mediante mapa hash pre-construido.
- **Desacoplamiento Visual del Slider en Resumen de Temporada (`resumen-temporada.js`)**:
  - En la gráfica de evolución acumulada, el desplazamiento del slider de zoom y ventana deslizante ya no recalcula todas las estadísticas ni vuelve a llamar a `calculateData()`.
  - Los datos calculados se mantienen en memoria (`this.data`) y el slider únicamente aplica un rebanado (`slice`) ultrarrápido sobre los puntos a renderizar, garantizando 60 FPS al interactuar con el control.
- **Memoización de Fechas en `utils.js`**:
  - `AppUtils.parseDate` dispone de un diccionario de memoización (`_dateCache`). Las fechas consultadas repetidamente se resuelven en 0 ms sin re-evaluar expresiones regulares complejas.
- **Preconexión de Recursos (Resource Hints) y Fuentes Paralelas**:
  - Inserción de `<link rel="preconnect">` en todas las páginas HTML hacia `fonts.googleapis.com`, `fonts.gstatic.com`, `www.gstatic.com` y `cdn.jsdelivr.net`.
  - Enlace directo a la tipografía de Google Fonts en el `<head>`, permitiendo descargar CSS y fuentes en paralelo y eliminando el bloqueo que causaba `@import` en `styles.css`.
- **Caché Completa PWA (Service Worker v1.1)**:
  - Actualización a la versión `maulas-pwa-v1.1` en `service-worker.js`.
  - Inclusión en el App Shell de recursos que faltaban en precache (`resumen-styles.css`, `frases.js` y `chart.umd.min.js`), asegurando funcionamiento offline 100% resiliente y carga instantánea.
- **Tolerancia a Arrays Dispersos (NoSQL)**: Debido a que las estructuras de array en Firebase pueden contener "huecos" (slots `undefined` o `null`) originados por manipulaciones manuales del histórico, todos los bucles de renderizado principal integran salvaguardas preventivas. Si el mapa no encuentra un dato válido, los algoritmos de puntuación asumen "No jugado", manteniendo intacta la estabilidad visual del panel.

---

## 12. Votaciones y Gobernanza Democrática (`votaciones.js`)

Para dirimir decisiones comunitarias de la Peña (cambios de estatutos, fechas de eventos, reparto extraordinario del bote o nuevas reglas), la plataforma dispone de un módulo de votaciones democráticas (`votaciones.html` y `js/votaciones.js`):

- **Propuestas y Quórum**: Cualquier socio autenticado o administrador puede proponer una votación estableciendo título, descripción, opciones personalizadas (por defecto "Sí" / "No"), elección simple o múltiple (`allowMultiple`) y el umbral de aprobación requerido (`threshold` en %, por defecto 50%).
- **Gestión Dinámica de Plazos**:
  - El creador de la votación o un administrador pueden modificar y prorrogar la fecha y hora límite de una votación activa mediante el modal interactivo `#edit-deadline-modal`.
  - Las votaciones vencidas (`isFinished = true`) quedan irrevocablemente cerradas y su escrutinio se consolida.
  - **Sincronización con Telegram**: Al prorrogar el plazo de una votación activa, el indicador `tgNotified` se restablece a `false` para asegurar que el bot de Telegram emita el informe de resultados cuando se alcance el nuevo vencimiento.
- **Integración con Telegram WebApp**: Los socios pueden emitir sus votos directamente desde la aplicación de Telegram o a través de la interfaz web con sincronización en tiempo real en Firestore (`DataService.save('votaciones', ...)`).

---

## 13. Progressive Web App (PWA) e Instalación Móvil

Para ofrecer una experiencia nativa en teléfonos móviles (Android e iOS) e independizar la plataforma de pestañas de navegador convencionales, la web se ha convertido íntegramente en una PWA:

### 13.1. Manifiesto y Metadatos de Aplicación (`manifest.json`)
- **Modo de visualización**: `standalone`, ocultando barras de navegación del navegador para una experiencia 100% como app nativa.
- **Orientación preferida**: `portrait-primary`.
- **Tema y Fondo**: `theme_color: "#1976d2"`, `background_color: "#121212"`.
- **Identidad**: `name: "Peña Quinielista Las Maulas"`, `short_name: "Peña Maulas"`.

### 13.2. Iconografía Adaptativa y Apple Touch Icons
- **iOS Safari**: `apple-touch-icon.png` (180x180 px con esquinas redondeadas y fondo oscuro) y `apple-touch-icon-precomposed.png`. Al pulsar "Añadir a pantalla de inicio" en iPhone/iPad, se utiliza el logotipo oficial de Las Maulas sin bordes extraños.
- **Android**: Iconos de alta resolución `icons/icon-192x192.png` e `icons/icon-512x512.png`, acompañados de versiones "maskable" (`icons/icon-maskable-192x192.png` e `icons/icon-maskable-512x512.png`) con margen de seguridad del 10% para adaptarse a cualquier recorte circular, cuadrado o squircle del launcher del móvil.
- **Escritorio**: `favicon.ico`, `icons/favicon-32x32.png` y `icons/favicon-16x16.png`.

### 13.3. Service Worker (`service-worker.js`)
- **App Shell Pre-caching**: Al instalarse, el Service Worker descarga y almacena en caché todos los ficheros HTML, CSS, JavaScript propios, logotipos e iconos, además de las librerías CDN de Firebase (`firebase-app-compat.js` y `firebase-firestore-compat.js`).
- **Instalación Resiliente**: Emplea `Promise.allSettled` para que un fallo puntual de red en un recurso secundario no interrumpa la activación de la caché.
- **Estrategia de Navegación HTML**: `Network-First` con fallback a caché (`index.html`), garantizando que si hay conexión siempre se sirva la última versión, pero si el usuario no tiene cobertura, la app cargue de inmediato desde la caché local.
- **Estrategia de Archivos Estáticos**: `Stale-While-Revalidate` para CSS, JS, imágenes y fuentes, logrando aperturas instantáneas con actualización en segundo plano.
- **Exclusión de APIs en Tiempo Real**: No intercepta las conexiones de `firestore.googleapis.com` ni `api.telegram.org` para no interferir en la latencia de las lecturas y escrituras en vivo.
- **Limpieza de Versiones Antiguas**: El evento `activate` purga de forma automática cualquier versión anterior de la caché (`maulas-pwa-*`), manteniendo limpio el almacenamiento del dispositivo.

### 13.4. Persistencia Offline en Firestore (`js/firebase-init.js`)
- Se ha habilitado `db.enablePersistence({ synchronizeTabs: true })`.
- Cuando el usuario pierde conexión, las consultas a la base de datos se responden desde la base de datos local de IndexedDB del navegador.
- En cuanto la conexión a Internet se restablece, las operaciones pendientes se sincronizan de forma transparente con la nube.

### 13.5. Copias de Seguridad del Proyecto
- **Script de Respaldo de Firestore**: `scripts/backup_firestore.js`, que descarga todas las colecciones activas mediante la API REST de Firestore a archivos JSON individuales dentro de `BACKUP_DATOS_YYYY-MM-DD/`. (Último respaldo completo generado: `BACKUP_DATOS_2026-09-24/` con 2.411 documentos respaldados de todas las colecciones activas).
- **Copia Comprimida de Seguridad**: Archivo ZIP íntegro en `D:\PROYECTO_MAULAS_BACKUP_2026-09-24.zip` y archivo local actualizado en `D:\PROYECTO_MAULAS\proyecto maula web.zip`, conteniendo todo el código fuente optimizado, base de datos exportada, recursos multimedia e historial.
- **Control de Versiones Local**: Tags de Git `v1.0-pre-pwa` y `v1.1-pwa-optimized` (versión consolidada con Service Worker v1.1 y optimizaciones de cálculo y carga).

### 13.6. Automatización Externa con GitHub Actions y Sincronización
- **Actualización Desatendida de Datos Externos**: Las fuentes externas (`datos_auxiliares/rss_cache.xml` y `datos_auxiliares/external_data_metadata.json`) se sincronizan de manera autónoma mediante un workflow de GitHub Actions que realiza commits directos con el prefijo `Auto-update: Datos externos (RSS/PDF) [skip ci]`.
- **Protocolo de Sincronización en la Carpeta de Trabajo**: Al iniciar sesiones de trabajo o antes de desplegar cambios, se debe ejecutar `git pull` en la máquina local para incorporar sin conflictos las actualizaciones automáticas generadas por GitHub Actions.

---

## 14. Gestión de Resultados de Jornadas y Panel de Administración (v1.2)

### 14.1. Navegación Secuencial en Modal de Jornadas
- En el modal de visualización/edición de jornadas (`#jornada-modal` en `jornadas.html` y `js/jornadas.js`), se han incorporado botones de navegación rápida **◀ Anterior** y **Siguiente ▶** (`#btn-modal-prev-jornada`, `#btn-modal-next-jornada`).
- **Seguridad en Edición**: Durante la edición de resultados (`editMode === true`), los botones de navegación quedan automáticamente desactivados (`disabled = true`, opacidad reducida y cursor bloqueado) para evitar que el usuario cambie involuntariamente de jornada perdiendo los cambios no guardados.
- **Límites de Jornadas**: Los botones se deshabilitan adecuadamente al alcanzar la primera o la última jornada registrada.
- **Reinicio de Desplazamiento**: Al cambiar de jornada mediante estos botones, el cuerpo del modal restablece su desplazamiento (`scrollTop = 0`), posicionando al usuario al inicio de la jornada entrante.
- **Retorno Automático a Modo Vista al Guardar**: Al pulsar el botón **Guardar** (`btnSave`), tras persistir los datos en Firestore y gestionar el aviso opcional de Telegram, el modal regresa inmediatamente al estado de visualización (**"Vista"**), bloqueando los inputs contra modificaciones accidentales, reactivando los botones de navegación ◀ y ▶ y mostrando nuevamente el botón **✏️ Editar**.

### 14.2. Aviso y Confirmación de Envío a Telegram
- Al guardar los resultados de una jornada (`saveJornada`), si se detecta que los **15 partidos** (incluido el Pleno al 15) están completamente cumplimentados, el sistema muestra un cuadro de diálogo interactivo de confirmación (`confirm`):
  *"⚽ Se han completado todos los resultados de la jornada. ¿Deseas enviar el informe oficial de resultados al canal de Telegram ahora?"*
- El informe oficial a Telegram únicamente se despacha si el usuario pulsa **Aceptar**, evitando envíos automáticos no deseados mientras se realizan pruebas o correcciones.

### 14.3. Arquitectura del Modal y Corrección de Scroll (PC, Móviles y Tablets)
- **Aislamiento de Desplazamiento**: El contenedor modal (`#jornada-modal .modal`) se estructura como columna flex (`display: flex; flex-direction: column; max-height: 90vh; overflow: hidden;`) con esquinas redondeadas limpias.
- **Cabecera Fija y Sólida**: `#modal-header-row` posee fondo 100% opaco (`background: #1e1e1e !important;`) y separación por borde inferior, permaneciendo estática en la cúspide del modal.
- **Cuerpo con Scroll Independiente**: El contenido desplazable (temporada, fecha, estado, cuadrícula de partidos y premios) está confinado en `#modal-body-scrollable` con `overflow-y: auto` e inercia táctil (`-webkit-overflow-scrolling: touch;`). El contenido se recorta por debajo de la cabecera, haciendo físicamente imposible que los resultados o inputs se visualicen por detrás o asomen por encima de la barra de título en ordenadores, teléfonos o tabletas.

### 14.4. Contraste de Etiqueta Vista / Editando
- Para evitar la falta de visibilidad en temas claros y oscuros, la etiqueta de modo (`#modal-mode-badge`) cuenta con estilos de alto contraste diferenciados:
  - **Modo "Vista"**: Fondo claro/grisáceo (`#e2e8f0`) con texto en **gris oscuro** (`#333333`) y borde sutil.
  - **Modo "Editando"**: Fondo pastel rojizo (`#ffebee`) con texto en **rojo brillante** (`#d32f2f`) y borde contrastado.

### 14.5. Seguridad en Borrado de Datos y Zona de Administración
- **Eliminación del Botón Peligroso en Resultados**: El botón "Borrar TODO" ha sido eliminado de la barra superior de `jornadas.html`, mitigando el riesgo de borrados accidentales por parte de los usuarios o administradores en la vista pública.
- **Reubicación Protegida en Administración**: Se ha integrado una tarjeta específica de **"🗑️ Borrado de Jornadas"** en el panel de Administración (`admin.html`), restringida tras el inicio de sesión del Administrador.
- **Mecanismo de Doble Confirmación con Palabra Clave**: Para ejecutar el borrado masivo de jornadas, el administrador debe confirmar la advertencia inicial y teclear explícitamente la palabra **"BORRAR"**. Cualquier discrepancia cancela la operación. Además, la acción queda registrada en el historial de logs (`Auth.logAction`).

---

## 15. Notificación Automática «Habemus Quinielam» en Telegram (v1.3)

### 15.1. Diagnóstico y Causa Raíz
- **Fallo Histórico**: La notificación automática nunca se disparaba cuando los socios completaban sus pronósticos en la web de producción, a pesar de que el botón de prueba en Administración (`admin.html`) sí funcionaba.
- **Causa 1 (Script ausente)**: `pronosticos.html` carecía por completo de la inclusión del script `js/telegram-service.js` en su estructura HTML. En `js/pronosticos.js`, la condición `if (window.TelegramService)` siempre evaluaba a `false` en tiempo de ejecución.
- **Causa 2 (Interferencia de temporadas / Jornada 64)**: En Firestore coexisten jornadas de temporadas pasadas (ej. Temporada 2025-2026 finalizó en la Jornada 64). Tanto en `admin.html` como en los fallbacks de `TelegramService`, al buscar la "última jornada activa" mediante `sort((a,b) => b.number - a.number)[0]`, el sistema seleccionaba la **Jornada 64** de la temporada anterior en lugar de la jornada en curso de la temporada actual (`2026-2027`), debido a que 64 > 11/8. Como la Jornada 64 ya tenía `habemusSent = true`, el envío se abortaba de inmediato.
- **Causa 3 (Bloqueo en Modo Corrección)**: En `performFinalSave` de `js/pronosticos.js`, existía la condición `if (window.TelegramService && !isCorrection)`. Al rellenar o modificar pronósticos mediante el Modo Corrección (imprescindible cuando las jornadas ya han entrado en juego o han cerrado plazo), la función no se invocaba nunca.
- **Causa 4 (Colisión de identificadores)**: Las quinielas de la temporada actual almacenan `jId` como identificador de marca temporal (`j.id`), mientras que en temporadas anteriores se usaba el número ordinal (`11`, `8`, etc.). Al comparar por número ordinal en lugar de `currentJ.id`, se producían colisiones con pronósticos históricos de 2025-2026.

### 15.2. Corrección e Integraciones Implementadas
- **Carga de Script en `pronosticos.html`**: Se ha incluido `<script src="js/telegram-service.js"></script>` en el `<head>` de la página.
- **Aislamiento Estricto por Temporada (`activeSeason`)**:
  - Tanto `TelegramService.checkHabemusQuinielam` como `admin.html` filtran explícitamente las jornadas por la temporada activa (`(j.season || '2026-2027') === activeSeason`).
  - La resolución de la jornada prioriza el ID exacto y el número ordinal dentro de la temporada activa. Si no se especifica jornada, selecciona la jornada activa más reciente de la temporada actual (ej. J11 o J8), haciendo físicamente imposible que seleccione la Jornada 64 de la temporada anterior.
- **Selector y Estado en Vivo en el Panel de Administración (`admin.html`)**:
  - La tarjeta de **Habemus Quinielam** incluye ahora un desplegable interactivo (`#habemus-jornada-select`) que muestra todas las jornadas de la temporada en curso con su fecha y estado de envío.
  - Indicador dinámico (`#habemus-jornada-status`) que detalla en tiempo real cuántos socios han completado su pronóstico (ej. `19/19 (Completo)` o `0/19`) y si el aviso de Telegram figura como `✅ Enviado` o `⏳ No enviado`.
  - Los botones **📤 Probar Envío** y **🔄 Reset** operan directamente sobre la jornada seleccionada en el desplegable, impidiendo cualquier operación sobre jornadas de temporadas previas.
- **Habilitación en Modo Corrección**:
  - En `performFinalSave` de [pronosticos.js](file:///d:/PROYECTO_MAULAS/js/pronosticos.js) se eliminó la restricción `&& !isCorrection`, de modo que si el último socio cumplimenta su quiniela bajo corrección, se verifica y despacha el aviso inmediatamente.
- **Detección Instantánea con Pronósticos en Memoria**:
  - Se pasa `this.pronosticos` directamente a `checkHabemusQuinielam`, eliminando esperas y dependencias de la latencia de red de Firestore.
- **Filtro de Socios Activos y Coincidencia de IDs**:
  - Comprobación estricta de socios activos (`m.active !== false`) y validación de pronósticos por `pJId === String(currentJ.id) && pMId === String(m.id)`.
- **Integración con «El Dado de Quinielas» (`DiceService`)**:
  - Al iniciar `pronosticos.html`, si el Dado cumplimenta automáticamente los pronósticos de socios ausentes para la jornada activa, se dispara la comprobación automática de Habemus Quinielam.
- **Prevención de Duplicados**:
  - Tras el envío a Telegram, se persiste `habemusSent = true` en la jornada de Firestore, pudiendo ser reseteado en cualquier momento desde la tarjeta de administración.

---

## 16. Reglas de Partido de Interés General (PIG) y Equipos Femeninos (v1.4)

### 16.1. Definición y Reglas de Activación de PIG
- **Equipos que activan PIG**: Únicamente los tres grandes clubes masculinos de fútbol profesional español:
  1. **Real Madrid** (variantes aceptadas: `Real Madrid`, `R. Madrid`, `R.Madrid`, `RMadrid`).
  2. **Atlético de Madrid** (variantes aceptadas: `Atlético de Madrid`, `Atletico de Madrid`, `Atlético Madrid`, `At. Madrid`, `At.Madrid`, `AtMadrid`, `Atlético`).
  3. **Barcelona** (variantes aceptadas: `Barcelona`, `FC Barcelona`, `F.C. Barcelona`, `Barça`, `Barca`, `Futbol Club Barcelona`).
- **Condición de Partido PIG (`AppUtils.isPigMatch`)**: El partido (típicamente evaluado para el Pleno al 15) es PIG **si y solo si** ambos contrincantes pertenecen a dos de estos tres clubes masculinos distintos entre sí (ej. Real Madrid vs Barcelona, Atlético vs Real Madrid, Barcelona vs Atlético).
- **Exclusión de Filiales**: Los equipos filiales o de categorías inferiores (`Castilla`, `Celta B`, `R.Sociedad B`, etc.) no activan el PIG (`AppUtils.isReserveTeam`).

### 16.2. Exclusión y Normalización de Equipos Femeninos
- **Regla Estricta**: Los partidos de fútbol femenino **NUNCA activan el PIG**, con independencia de que los clubes enfrentados sean Real Madrid, Barcelona o Atlético de Madrid.
- **Detección Exhaustiva de Variantes Femeninas (`AppUtils.isFemaleTeam`)**:
  - Reconoce etiquetas entre paréntesis o corchetes: `(F)`, `(f)`, `( F )`, `(Fem)`, `(fem.)`, `[F]`, etc.
  - Reconoce palabras clave en castellano y catalán con o sin tilde: `femenino`, `femenina`, `femení`, `feminas`, `féminas`, `fem`.
  - Reconoce sufijos abreviados al final del nombre: ` F`, ` f`, ` - F`, ` / F`, ` F.` (ej. `R.Madrid F`, `R.Madrid f`, `At.Madrid F`, `Deportivo F`, `Madrid CCF F`).
- **Estandarización y Unificación de Nombres (`AppUtils.normalizeTeamName`)**:
  - Al importar jornadas desde fuentes externas (`rss-importer.js`) o al guardarlas manualmente en el modal de administración de jornadas (`jornadas.js`), los nombres de los equipos femeninos se limpian eliminando duplicidades y se unifican bajo el formato oficial estándar con sufijo ` (F)`:
    - `R.Madrid F` / `R.Madrid f` / `R.Madrid (f)` $\rightarrow$ `Real Madrid (F)`
    - `At.Madrid F` / `At. Madrid (F)` $\rightarrow$ `Atlético (F)`
    - `Barcelona (f)` / `Barcelona F` $\rightarrow$ `Barcelona (F)`
    - `Deportivo F` $\rightarrow$ `Deportivo (F)`
    - `Madrid CCF F` $\rightarrow$ `Madrid CCF (F)`
- **Impacto Sistémico**: Toda la aplicación (cálculo de botes, pantalla de pronósticos, resultados, resumen de temporada, dado de quinielas y notificaciones automáticas de Telegram) utiliza de forma homogénea las funciones centralizadas de `window.AppUtils`.

---

## 17. Indicadores Luminosos LED de Estado de Pronósticos y Dobles (v1.5)

### 17.1. Finalidad y Comportamiento Visual
En la vista de pronósticos ([pronosticos.html](file:///d:/PROYECTO_MAULAS/pronosticos.html)) se incorporan indicadores luminosos tipo LED con brillo y sombra radial (`box-shadow`), diseñados para ofrecer retroalimentación visual inmediata sobre el estado de cumplimentación de las quinielas sin recargar ni descolocar la maquetación.

### 17.2. Estados del LED y Reglas de Negocio
- 🟢 **Verde (`.led-green`)**:
  - Indica que el pronóstico normal del socio está **completo al 100%**:
    - Los 14 partidos principales cuentan con un signo válido (1, X o 2).
    - El Pleno al 15 está relleno obligatoriamente si el partido está catalogado como PIG (`AppUtils.isPigMatch`). Si no es PIG, no se exige.
    - Si el socio es el responsable/elegible para la **Quiniela de Dobles** en dicha jornada, también se exige que los dobles estén ya guardados.
- 🟡 **Amarillo (`.led-yellow`) con pulsación suave (`led-pulse-yellow`)**:
  - Indica que el socio **ha completado su pronóstico individual**, pero **es el socio responsable de la Quiniela de Dobles** de esa jornada (por haber ganado o sido elegible en la jornada anterior vía `checkEligibility(jNum, mId, true)`) y **aún no ha rellenado la Quiniela de Dobles**.
  - Este estado es exclusivo del socio encargado de los dobles, permitiéndole identificar de inmediato que le falta esa tarea grupal.
- 🔴 **Rojo (`.led-red`)**:
  - Indica que el socio aún no ha rellenado su pronóstico en esa jornada o le falta algún signo por marcar.

### 17.3. Integración en la Interfaz
1. **Tabla Resumen de Pronósticos (`#forecast-summary-table`)**:
   - **Cabeceras (`<th>`)**: Cada socio muestra el LED de su estado (verde, amarillo o rojo) correspondiente a la jornada activa o seleccionada (`updateSummaryHeaderLeds()`), con tooltip descriptivo.
   - **Celdas (`<td>`)**: Para evitar saturación visual, las quinielas completas **no** muestran el LED verde dentro de cada celda; sin embargo, los avisos en **rojo** (incompletos/pendientes) y en **amarillo** (falta rellenar dobles) sí se muestran en cada pronóstico además de junto al nombre.
   - **Leyenda**: Situada encima de la tabla con los 3 colores y sus significados.
2. **Modal de Pronósticos Colectivos (`#view-jornada-modal`)**:
   - Cabeceras de columnas de socios con el LED orientado correctamente junto a su nombre.
   - Mini-leyenda responsive en la barra superior del modal.
3. **Barra de Selección Activa (`#active-selection-info`)**:
   - La pastilla del socio seleccionado muestra su LED correspondiente a la jornada en curso.

---

## 18. Nueva Sección: Bote 2 (Tesorería & Auditoría Financiera)

### 18.1. Propósito y Convivencia
- Se crea la nueva sección **Bote_2** (`bote_2.html`, `js/bote_2.js`, `js/bote_2_data.js`) como una evolución moderna, ultra-rápida y detallada de la gestión del Bote y Tesorería.
- **Convivencia activa**: El Bote original (`bote.html`) se mantiene 100% operativo e intacto mientras se completan las pruebas de esta nueva versión.

### 18.2. Control de Acceso Exclusivo (Gatekeeper)
- **Acceso Autorizado**: Reservado exclusivamente para los socios evaluadores:
  - **Fernando Lozano** (ID: 6, `lozano@maulas.com`, alias `Lozano`)
  - **Marcelo Pérez** (ID: 14, `marcelo@maulas.com`, alias `Marcelo`)
- **Resto de Socios y Visitantes**: Si un usuario no autorizado o no identificado intenta acceder a `bote_2.html`, el sistema oculta el contenido principal y despliega un panel estilizado de **"En obras (Fase de Pruebas Exclusiva)"** con accesos directos al Bote actual y al Inicio.
- **Acceso Rápido para Evaluadores**: Incluye modal de identificación rápida (`modal-auth-evaluador`) y soporte para parámetro URL (`?evaluador=6` o `?evaluador=14`) para facilitar la auditoría en navegación privada.

### 18.3. Arquitectura y Rendimiento
- **Desacoplamiento Ligero**: Los datos históricos y snapshots locales se extrajeron a `js/bote_2_data.js`, reduciendo el HTML principal de más de 50.000 líneas a solo 888 líneas limpias, garantizando carga instantánea tanto en redes móviles como en escritorio.
- **Adaptabilidad al Viewport**: Contenedor optimizado (`max-width: 1380px`, sin desbordamientos innecesarios ni barras de scroll vertical redundantes en escritorio), con sticky-headers en tablas y columna fija lateral en pantallas pequeñas.
- **Orden de Socios**: En todas las vistas (Cuentas de Socios, Matriz Cuadrante, Auditor de Jornadas y Desplegable de Ingresos) se aplica estrictamente el orden numérico oficial por ID (1 al 19), idéntico al resto de la aplicación.
- **Tooltips y Explicaciones**: Todos los elementos estáticos y no desplegables (tarjetas Bento, métricas de recaudación, badges de multas y conceptos) incorporan tooltips explicativos (`title` y chips con `ℹ️`) para clarificar su cálculo contable.

### 18.4. Reembolso de Sellado: Bote vs Bizum
- En la quiniela de cada jornada, el socio perdedor o sellador adelanta el coste del boleto físico.
- Se implementó la posibilidad de elegir de forma individual para cada jornada si el importe del sellado:
  - **Va al Bote del socio (`isSelladoInCash: false`)**: Se acredita en su saldo virtual acumulado.
  - **Se paga por Bizum / Efectivo (`isSelladoInCash: true`)**: El dinero se reembolsa externamente y no incrementa su hucha del bote.
- Se gestiona interactivamente desde la tabla de detalle de la jornada y desde el modal de Tesorería (`modal-gestion-jornada`), persistiendo en la colección Firestore `reembolsos_efectivo` (`${memberId}_${jornadaId}`).

---

## 19. Nueva Sección: Socios 2.0 (`socios_2.html`, `js/socios_2.js`)

### 19.1. Propósito y Acceso Restringido (Gatekeeper)
- Modernización integral del panel de miembros de la peña, adoptando una arquitectura modular basada en **Bento Grid** y métricas individuales avanzadas.
- **Acceso Autorizado**: Reservado en fase de pruebas exclusivamente para **Fernando Lozano** (ID: 6). Para cualquier otro usuario o sesión no identificada, se muestra la pantalla de acceso restringido con aviso "Sección en Obras" y enlaces de retorno seguro.

### 19.2. Bento Grid y Rendimiento de Socios
- Selector interactivo de socios con avatar, alias, antigüedad y estado en la temporada.
- **Métricas Clave de Temporada**:
  - Puntos acumulados en la clasificación general.
  - Total de aciertos base acumulados.
  - Posición actual en el ranking.
  - Jornadas ganadas (trofeos de la semana).
  - Veces Maula / farolillo rojo.
  - Porcentaje de efectividad y acierto en pronósticos.
  - Balance consolidado en el Bote de la Peña.
- **Historial Detallado de Jornadas**: Cuadrícula de rendimiento jornada a jornada con indicación visual de puntos, aciertos, condición de ganador, maula o sellado por el Dado.

### 19.3. Integración del Dado de Quinielas (`DiceService`) con Flatpickr
- Configuración interactiva de ausencias y viajes del socio directamente desde su ficha.
- Selector de rangos de fechas (`fechaInicio` a `fechaFin`) mediante la librería **Flatpickr**, adaptada visualmente con tema dark y resaltes dorados corporativos.
- Regla inquebrantable: máximo **3 jornadas por temporada** selladas por el Dado para evitar el absentismo injustificado.

### 19.4. Tarjetas Explicativas (`ℹ️`)
- Incorporación de cuadros azules explicativos con icono `ℹ️` en hover instantáneo (`group-hover/tip`).
- Posicionamiento en primer plano absoluto (`z-[100060]`), fondo oscuro sólido `#0b0f19`, texto blanco nítido y borde dorado.
- Se configuraron con `pointer-events-none` en el tooltip flotante para no interferir con los clics sobre botones y selectores subyacentes.

---

## 20. Nueva Sección: Dashboard 2.0 (`dashboard_2.html`, `js/dashboard_2.js`)

### 20.1. Filosofía de Centro de Mando Operativo
- Rediseño conceptual de la página de inicio como un centro de control dinámico e interactivo, exclusivo en pruebas para Fernando Lozano.
- Sincronización en tiempo real con Firestore y coherencia con la identidad corporativa de la **Temporada 2026-2027**.

### 20.2. Bento KPI 1: Cuenta Atrás y Horario Límite de Relleno
- Indicador visual dinámico con cuenta regresiva en días, horas, minutos y segundos hacia el cierre semanal.
- **Aclaración de Regla Maula**: La fecha límite fijada (**Jueves a las 17:00h**) es el plazo improrrogable para que **todas las quinielas individuales estén rellenas en la plataforma web**. No exige que el sellado físico en la administración de loterías se realice a esa hora exacta.

### 20.3. Bento KPI 2: Participación de la Peña y Modal Interactivo
- Monitorización en vivo del número de socios que han enviado su quiniela ($N$ de 19) con porcentaje y barra de progreso animada.
- Botón interactivo **"¿Quién falta por enviar?"**: Despliega un modal que discrimina claramente en dos bloques a los socios que ya han completado su pronóstico y a los que aún tienen su quiniela pendiente.

### 20.4. Bento KPI 3: Roles Dinámicos de Jornada (Sella / Rellena Dobles)
- **Sella**: Asignado al socio que quedó último / Maula en la jornada inmediata anterior.
- **Rellena Dobles**: *"El socio que consiguió la mayor puntuación en la última jornada, tiene el privilegio de rellenar la columna de dobles."*
- **Terminología Universal**: Se eliminó cualquier referencia estática a "7 dobles", unificando todos los textos bajo el término **"signos dobles"**, adaptándose con flexibilidad a jornadas en las que se juegan 4 o 7 dobles según la combinación aprobada.

### 20.5. Bento KPI 4: Premios Comunitarios e Individuales
- Monitorización financiera semanal que totaliza los premios conseguidos por la peña, desglosando tanto los premios de boletos individuales como los **premios obtenidos mediante la columna comunitaria de dobles**.

### 20.6. Bento KPI 5: Líder de la Clasificación General
- Muestra el socio en primera posición del campeonato, sus puntos acumulados y la distancia sobre el segundo.
- **Cómputo Real de Jornadas**: El indicador de jornadas disputadas calcula estrictamente las jornadas jugadas en tiempo real en la temporada activa (ej. 6 jornadas reales en 2026-2027), erradicando cifras estáticas erróneas (como 38 jornadas).

### 20.7. Bento KPI 6: Tarjeta Híbrida Rotativa PIG / Farolillo Rojo (Rana 🐸)
- Ubicada estratégicamente a la derecha de la tarjeta del Líder.
- **Semanas con Partido de Interés General (PIG)**: Muestra los resultados obtenidos por los tres equipos de interés general (Real Madrid, Barcelona, Atlético de Madrid en cualquier partido del boleto, no limitado al Pleno al 15), detallando los socios acertantes y los **perdedores penalizados** según los parámetros del Bote.
- **Semanas sin PIG**: La tarjeta conmuta automáticamente a la tarjeta de **"Último Clasificado" / Farolillo Rojo**, luciendo el símbolo distintivo de una **Rana 🐸**.

### 20.8. Ergonomía en Tarjetas Explicativas (`ℹ️`)
- Activación al situar el ratón sobre el cuadro azul explicativo.
- Eliminación de etiquetas nativas duplicadas del navegador (`title="Ver información"`), garantizando que solo emerja la tarjeta oficial de alta definición.

---

## 21. Nueva Sección: Resultados Partidos 2.0 (`jornadas_2.html`, `js/jornadas_2.js`)

### 21.1. Propósito y Modernización de Escrutinio
- Renovación exhaustiva de la vista de partidos, resultados y administración de jornadas oficiales.
- **Regla Maula Oficial**: Todas las jornadas de la peña se computan en domingo.

### 21.2. Hub de Control y Navegación 2.0
- Barra superior con navegación secuencial rápida mediante botones **◀ Anterior** y **Siguiente ▶**.
- Selector desplegable estilizado de jornadas (`#jornada-select-dropdown`) con badge de estado dinámico (Finalizada, En Juego, Pendiente).
- **Carrusel Táctil de Píldoras de Jornada (`#jornadas-pills-carousel`)**: Barra deslizable horizontal con acceso directo a cada jornada de la temporada y contador en tiempo real.
- Botones de acción rápida para administradores: `📋 Importar Partidos`, `📥 Importar Resultados`, `✏️ Editar Jornada` y `➕ Nueva`.

### 21.3. Bento KPIs de la Jornada
- **KPI 1: Calendario y Fecha Oficial**: Fecha de disputa y recuento de partidos registrados (15 / 15).
- **KPI 2: Distribución de Signos 1-X-2**: Recuento y barras porcentuales de victorias locales (1), empates (X) y victorias visitantes (2) en los primeros 14 partidos.
- **KPI 3: Partido PIG**: Identificador visual del partido de Interés General con escudos o indicativo de "Sin partido PIG".
- **KPI 4: Premios Oficiales Loterías y Apuestas del Estado**: Desglose de las 6 categorías oficiales (Pleno al 15, 14, 13, 12, 11 y 10 aciertos) con número de acertantes e importe en euros por acertante.

### 21.4. Cuadrícula de 15 Partidos y Botoneras Táctiles
- Tarjetas individuales para cada partido con escudos oficiales normalizados, marcador, fecha y hora de juego.
- Signos destacados con colores semánticos: verde para el `1`, azul cielo para la `X` y ámbar cálido para el `2`.
- Pleno al 15 con desglose de goles locales y visitantes (`0`, `1`, `2`, `M`).
- Botonera táctil interactiva para edición ágil de signos durante la captura de resultados.

---

## 22. Sistema Universal de Versiones (1.0 Clásica <-> 2.0 Pro) y Navegación Dock

### 22.1. Arquitectura de `window.AppVersion` (`js/utils.js`)
- Controlador centralizado que gestiona el modo activo de la plataforma: `'v1'` (Versión Clásica) o `'v2'` (Versión 2.0 Pro).
- Persistencia automática de la preferencia en `localStorage ('maulas_app_version')`.
- Conmutador universal en la cabecera superior:
  - `[ 1.0 Clásica | ⚡ 2.0 Pro ]`
- Mapeo bidireccional automático de rutas al alternar versión:
  - Inicio: `index.html` $\leftrightarrow$ `dashboard_2.html`
  - Socios: `socios.html` $\leftrightarrow$ `socios_2.html`
  - Bote: `bote.html` $\leftrightarrow$ `bote_2.html`
  - Resultados: `jornadas.html` $\leftrightarrow$ `jornadas_2.html`
- Adaptación dinámica de todos los enlaces con atributo `data-version-link` en el DOM.

### 22.2. Menú Dock Superior con 9 Selectores Siempre Visibles
- Se estandarizó la barra de navegación superior en todas las páginas 2.0 con los 9 selectores oficiales:
  1. 🏠 **Inicio** (`dashboard_2.html` / `index.html`)
  2. 👥 **Socios** (`socios_2.html` / `socios.html`)
  3. 💰 **Bote** (`bote_2.html` / `bote.html`)
  4. ⚽ **Resultados** (`jornadas_2.html` / `jornadas.html`)
  5. 📝 **Quiniela** (`pronosticos.html`)
  6. 🏆 **Clasificación** (`resultados.html`)
  7. 📊 **Resumen** (`resumen-temporada.html`)
  8. 🗳️ **Votaciones** (`votaciones.html`)
  9. ⚙️ **Admin** (`admin.html`)
- **Adaptabilidad y Responsividad Móvil**:
  - Se eliminó la restricción rígida `hidden xl:flex` que ocultaba los selectores en portátiles con escalado de pantalla al 125% o ventanas no maximizadas (<1280px).
  - **Arquitectura de Barra Adaptativa**:
    - **En Móviles (< 1024px)**: La barra superior se organiza en dos filas perfectamente optimizadas. La fila 1 alberga la marca oficial (`PEÑA MAULAS` / `Temporada 2026-2027`) y los controles compactos (`1.0/2.0`, `☀️/🌙`, `🔄`, `🚪`), evitando cualquier desborde horizontal. La fila 2 despliega los **9 selectores oficiales** en un dock táctil deslizable (`overflow-x-auto no-scrollbar scroll-smooth`) con objetivos de pulsación confortables para el pulgar.
    - **En Escritorio (>= 1024px)**: Se fusiona de manera fluida en una única fila horizontal con marca a la izquierda, los 9 selectores centrados y controles a la derecha.
  - El ancho del contenedor principal se amplió a `max-w-[1500px]` - `max-w-[1600px]`, asegurando que todos los botones respiren con comodidad y nunca se colapsen.
- **Identidad de Marca**: Rótulo unificado con `PEÑA MAULAS` en una sola línea y `Temporada 2026-2027` en la línea inferior.

---

## 23. Sistema Global de Modo Claro y Modo Oscuro (Design System 2026)

### 23.1. Arquitectura de `window.AppTheme` (`js/utils.js`) y `css/light-theme.css`
- Sistema universal de conmutación de color con interruptor en la cabecera:
  `[ ☀️ Claro | 🌙 Oscuro ]`
- Persistencia en `localStorage ('maulas_theme_mode')`.
- Inicialización inmediata antes de pintar el DOM para eliminar cualquier efecto de parpadeo (FOUC).

### 23.2. Modo Oscuro (100% Intacto)
- El modo oscuro por defecto de la aplicación se mantiene **completamente intacto, sin modificar ninguno de sus valores ni estilos originales**.

### 23.3. Modo Claro de Alta Gama (Canvas Cáscara de Huevo & Tarjetas Blanco Puro)
- **Lienzo Cáscara de Huevo (`#f8f5ed`)**: Fondo suave, cálido y mate con gradientes radiales fijos en tonos sutiles de ámbar y esmeralda. Reduce la fatiga visual y elimina el resplandor frío de los blancos artificiales.
- **Paneles y Tarjetas Blanco Puro (`#ffffff`)**: Las tarjetas `.glass-panel`, `.bote2-card`, `.member-card`, `.match-card-row` y modales se diseñan en blanco puro con ribete cálido lino/arena (`#e8dfcf`) y sombra difusa suave (`box-shadow: 0 6px 24px -4px rgba(120, 90, 40, 0.05)`). Sobre el fondo cáscara de huevo, las tarjetas destacan y flotan con nitidez natural sin requerir bloques oscuros.
- **Eliminación Total de "Tarjetas Oscuras" y Sub-bloques Negros**:
  - **Bloques de Cuenta Atrás (DÍAS, HORAS, MIN, SEG)**: En `dashboard_2.html`, los 4 cuadros de cuenta atrás pasan de rectángulos oscuros (`bg-slate-950/80`) a tarjetas blanco puro luminosas con borde lino (`#e8dfcf`), números de alto contraste (horas/minutos en obsidiana `#0f172a`, días en ámbar `#d97706`, segundos en esmeralda `#059669`) y etiquetas limpias en gris pizarra.
  - **Sub-cajas y Contenedores Internos**: Toda clase `bg-slate-950*`, `bg-slate-900*`, `bg-slate-800*`, `bg-[#0b0f19]`, etc. se transforma en blanco puro (`#ffffff`) o arena suave (`#f5efe4`), impidiendo la aparición de recuadros negros dentro de las tarjetas claras.
  - **Pistas de Progreso**: La barra de progreso de quinielas se adapta a un carril arena suave (`#eae2d3`), manteniendo su relleno en degradado ámbar-esmeralda.
- **Jerarquía Tipográfica Obsidian**: Textos principales en negro grafito (`#0f172a`), secundarios en gris pizarra (`#1e293b`) y de lectura en pizarra suave (`#334155`), asegurando un contraste óptimo bajo luz natural.
- **Acentos Cromáticos Cálidos**: Tonos ámbar dorado (`#d97706`/`#b45309`) y verde esmeralda (`#059669`).
- **Tarjetas Explicativas (`ℹ️`)**: En Modo Claro se transforman en **tarjetas flotantes luminosas en blanco puro** con ribete fino en oro cálido (`1.5px solid #d97706`), sombra profunda difuminada y tipografía en negro obsidiana (`#1e293b`) y ámbar tostado (`#92400e`). Se erradicaron completamente los bloques negros sobre fondo claro, manteniendo una legibilidad y contraste insuperables. El botón informativo `ℹ️` luce en amarillo ámbar dorado (`#fef3c7`, borde `#f59e0b`, icono `#b45309`).
- **Elementos Flotantes Inferiores y Protección Móvil**:
  - **Reloj Global (`#maulas-global-clock`)**: En modo claro luce fondo blanco translúcido (`rgba(255, 255, 255, 0.95)`), borde `#e8dfcf` e icono de usuario en ámbar. En móviles (`<= 768px`) se oculta automáticamente para evitar solapamientos con el botón de notificaciones Push.
  - **Botón Notificaciones Push (`.push-float-btn`)**: Pasa de negro a un degradado blanco-ámbar luminoso con borde dorado (`#d97706`) y textos en bronce cálido (`#92400e`).
- **Soporte Pleno en Socios 2 (`socios_2.html`)**:
  - Integración de `js/utils.js` para gestión activa del tema y sincronización de botones.
  - Desacoplamiento de reglas inline `#0b0f19` mediante ámbito estricto `html.dark`.
  - Estilizado de fichas deportivas (`.member-card`), caja de contacto (`#fbf8f2`), barra de búsqueda (`#search-input`), píldoras de filtrado (`.cat-pill`), tabla compacta y selector de fechas Flatpickr en modo claro.

### 23.4. Integración en Service Worker y Caché
- Archivo `css/light-theme.css` incorporado a los recursos críticos (`CORE_ASSETS`) de `service-worker.js`.
- Versión de caché de la PWA actualizada a `maulas-pwa-v1.23`.

---

## 24. Sistema Universal de Notificaciones Push (iOS 16.4+ APNs y Android FCM)

### 24.1. Diagnóstico del Ciclo de Vida del Sistema Operativo (App Abierta vs. App Cerrada)
- **App Abierta (Pantalla encendida)**: El motor JavaScript corre en la memoria RAM del teléfono. Temporizadores (`setTimeout`) y sockets en tiempo real de Firestore (`onSnapshot`) funcionan con normalidad.
- **App Abierta (Pantalla apagada)**: Al pulsar el botón físico de bloqueo sin cerrar la app, tanto iOS como Android conceden una ventana de gracia de ejecución en segundo plano (entre 10 y 30 segundos). Un temporizador local de 5 o 10 segundos disparado justo antes de bloquearse consigue ejecutarse, llamar a `showNotification()` y despertar la pantalla.
- **App Cerrada (Eliminada de la multitarea)**: Al deslizar la app hacia arriba para cerrarla, el sistema operativo (iOS WebKit y Android) envía una señal de terminación forzada (`SIGKILL`) que **destruye de inmediato todos los procesos y temporizadores JavaScript en memoria**.
- **Regla Crítica de Arquitectura**: **Ningún temporizador local puede ejecutar código en un terminal móvil si la app ha sido cerrada**. La **única vía técnica** para despertar un teléfono móvil (iOS o Android) con la app cerrada y la pantalla apagada es un **Paquete Push Remoto enviado a través de la Red** desde la nube hacia Apple (**APNs**) o Google (**FCM**).

### 24.2. Requisitos Estrictos de Apple para iPhone (iOS 16.4+)
1. **Obligatoriedad de PWA en Pantalla de Inicio**: En iOS (WebKit), Web Push **únicamente funciona** si la web se ejecuta en modo PWA autónoma (`display: standalone`). En pestañas normales de Safari, iOS no permite recibir notificaciones remotas con la app cerrada. El usuario debe pulsar **Compartir (⬆️) > Añadir a pantalla de inicio 📲** y abrir siempre la aplicación desde dicho icono.
2. **Modo de Concentración / No Molestar (🌙)**: Si el iPhone tiene activado el modo "No Molestar" (icono de la luna en la barra superior), iOS silencia las notificaciones y no enciende la pantalla de bloqueo salvo que la PWA "Peña Maulas" esté expresamente permitida en *Ajustes de iOS > Modos de concentración > Permitir notificaciones*.
3. **Suscripción W3C PushManager**: Requiere la conversión de la clave pública VAPID mediante `urlB64ToUint8Array` para obtener el endpoint nativo de Apple (`https://web.push.apple.com/...`).

### 24.3. Arquitectura Unificada de Service Worker (`service-worker.js` & `firebase-messaging-sw.js`)
- **Un solo Service Worker registrado**: Toda la plataforma registra exclusivamente `./service-worker.js` (eliminando sobreescrituras de caché o pérdidas de suscripción al alternar scripts).
- `firebase-messaging-sw.js` delega mediante `importScripts('./service-worker.js')` para compatibilidad retroactiva.
- **Doble Escucha en Segundo Plano**:
  1. `fcmMessaging.onBackgroundMessage`: Para mensajes directos de Firebase Cloud Messaging.
  2. `self.addEventListener('push', ...)`: Para paquetes estándar W3C Web Push (Apple APNs y Google FCM) con extracción robusta de campos (`notification` y `data`) y fallback resistente a excepciones en WebKit.
- `notificationclick`: Cierra el aviso y enfoca o abre la ventana de Peña Maulas.

### 24.4. Panel de Notificaciones y Utilidad de Envío (`js/push-service.js` y `scripts/send_push.js`)
- **Persistencia en Firestore (`push_subscriptions/member_{id}`)**: Almacena `fcmToken`, `subscription` (JSON W3C completo con endpoint y claves `p256dh`/`auth`), `platform`, `isStandalone`, `permission` y `userAgent`.
- **Panel de Fernando Lozano (ID: 6)**:
  - Muestra su Token FCM propio con botón de copiado en 1 clic (`📋 Copiar Token`).
  - Detecta si está en modo PWA o navegador web y muestra advertencias específicas de Apple si detecta iPhone.
  - Distingue claramente entre la "Prueba Local (Pantalla bloqueada con app abierta en segundo plano)" y la "Prueba Oficial Cloud (App 100% cerrada)".
- **Herramienta de Terminal (`scripts/send_push.js`)**:
  - Script Node.js que consulta en tiempo real las suscripciones de Firestore.
  - Permite consultar tokens de Fernando (`--to 6`) o Heradio (`--to 8`) y ofrece pautas para envío de pruebas oficiales con app cerrada vía Firebase Console o Web Push.

---

## 25. Censo Activo, Estado en el Bote, Deudores y Conectividad (Socios 2.0)

### 25.1. Regla Oficial de Socios Deudores y Exclusión del Bote
- **Derecho Deportivo Preservado**: Los socios con saldo negativo (`saldo < 0.00€`) conservan intacto su derecho a rellenar y enviar su pronóstico semanal de quinielas, así como a sumar puntos para la clasificación general de la temporada.
- **Exclusión del Bote Comunal**: Mientras mantengan saldo deudor, quedan excluidos de participar en el bote de la Peña Maulas y no pueden solicitar retiros de beneficios ni percibir dividendos en efectivo.
- **Visualización en UI**: Se marcan de manera inequívoca en color **ROJO** (`#ef4444` / `text-rose-400` / `bg-rose-500/20`), con la etiqueta `🔴 Deudor (-X.XX€) · No activo en Bote`.
- **Amortización Forzosa en Repartos**: En el motor de cálculo (`js/bote-engine.js`), si se ejecuta un reparto de beneficios a lo largo de la temporada, la cuota correspondiente a un socio deudor se aplica de forma imperativa y forzosa a amortizar su deuda con la Peña hasta regularizar su situación.

### 25.2. Régimen Especial del Tesorero (Marcelo Pérez, ID: 14)
- **Motivación y Gestión Contable**: Como Tesorero de la Peña, Marcelo Pérez custodia la caja física y los movimientos bancarios ordinarios. No realiza aportaciones iniciales por adelantado en la base de datos de ingresos, por lo que su balance inicial o acumulado puede mostrar temporalmente saldo pendiente.
- **Regularización Programada**: Marcelo regulariza reglamentariamente su balance al ejecutar los repartos oficiales de beneficios a lo largo de la temporada (el importe `splitAmount` se computa a su favor en el Bote).
- **Visualización en UI**: Se marca exclusivamente en color **AMARILLO / ÁMBAR** (`#f59e0b` / `text-amber-400` / `bg-amber-500/20`), con la etiqueta `🟡 Tesorero (-X.XX€) · Regulariza en repartos`, diferenciándolo explícitamente de cualquier socio deudor ordinario.

### 25.3. Tarjeta CONECTIVIDAD y Sincronización Digital
- La Tarjeta 4 de Socios 2.0 pasa a denominarse **CONECTIVIDAD** (`📡`), unificando los dos canales de comunicación de la Peña:
  1. **Comunidad Telegram**: Socios con alias `@usuario` registrado en Firestore para recibir resúmenes y notificaciones del bot oficial.
  2. **Notificaciones Push PWA**: Socios con permiso concedido (`permission: 'granted'`) y/o token FCM registrado en la colección `push_subscriptions` para avisos directos en su teléfono móvil con pantalla apagada.
- Incluye tooltip explicativo en primer plano con z-index absoluto y píldora de filtro `🔔 Con Push (N)` para auditar rápidamente qué socios tienen el canal nativo activo.

### 25.4. Motor de Bote Centralizado (`js/bote-engine.js`)
- `BoteEngine.isTesorero(memberOrId)`: Método canónico estático y de instancia para identificar a Marcelo Pérez (ID 14 o coincidencia de nombre).
- `BoteEngine.prototype.calculateMemberBalances()`: Método unificado que evalúa todos los movimientos (`calculateAllMovements`), calcula el saldo acumulado real y clasifica a cada socio en:
  - `status: 'deudor'` (rojo) si `saldo < -0.009` y no es Tesorero.
  - `status: 'tesorero'` (amarillo) si es Marcelo Pérez.
  - `status: 'activo'` (verde) si `saldo >= -0.009`.

### 25.5. Fuente de Saldos en Socios 2.0: Consolidado de Bote 2 sin Recalcular
- **Problema de Recálculo Parcial en Firestore**: Las colecciones atómicas en Firestore (`ingresos`, `repartos`) pueden no contener la totalidad de transferencias bancarias o depósitos iniciales que sí están consolidados en la tesorería histórica de Bote 2. Recalcular desde cero en Socios 2 provocaba que 7 socios con saldo bajo pero positivo (JA Valdivieso: +1.59€, Heradio: +9.19€, Martín: +10.20€, Carlos: +16.79€, Ramón: +21.69€, Raúl Romera: +22.46€, Alvaro: +25.84€) aparecieran erróneamente con saldo negativo/deudor.
- **Solución Arquitectónica Definitiva**: Socios 2 (`js/socios_2.js`) **NO recalcula** de colecciones atómicas; consume de forma directa y sincronizada los balances oficiales consolidados de Bote 2 (`window.BoteApp.getSeasonData().memberSummaries` o `window.BOTE_FALLBACK_DATA['2026-2027'].memberSummaries`).
- **Estado Oficial del Censo**:
  - **18 Socios Solventes (100% de socios ordinarios)**: Todos con saldo positivo (> 0.00€) y derecho pleno al Bote.
  - **1 Socio en Regularización (Tesorero, Marcelo Pérez)**: Único miembro con saldo pendiente temporal (-10.40€), regularizado de forma planificada en los repartos de temporada (distintivo amarillo).
  - **0 Socios Deudores Ordinarios**.

---

## 26. Consistencia Financiera Universal y Menú Superior Unificado (V2.0 Pro)

### 26.1. Regla Inquebrantable: Origen Financiero Único (Bote 2)
- **Principio Fundamental**: **Ningún módulo de la web puede recalcular o estimar datos financieros de forma aislada**. Se prohíbe taxativamente calcular las cosas dos veces. Cualquier cifra monetaria expuesta públicamente (Caja Real, saldos individuales, ingresos, gastos o superávit) debe originarse en el motor y resumen consolidado de **Bote 2** (`window.BoteApp.getSeasonData()`, `maulas_bote2_summary` en `localStorage` o `window.BOTE_FALLBACK_DATA['2026-2027']`).
- **Tarjeta "Caja Real de la Peña" en Dashboard 2.0**:
  - **Saldo Total Disponible (Caja Real)**: **829.48 €** (Cálculo oficial consolidado de Bote 2).
  - **Suma de Saldos de Socios**: **767.70 €** (Recuperada directamente del cálculo de Bote 2).
  - **Superávit de la Peña**: **+61.78 €** (Margen contable a favor del fondo común: `cajaReal - totalSaldosVirtuales` = `829.48 € - 767.70 €`).
  - Se eliminó cualquier discrepancia con versiones previas (antiguos 808.18 € / 703.46 € erradicados por completo).

### 26.2. Menú Superior Universal y Homogéneo
- **Estructura Calibrada según Resultados 2 (`jornadas_2.html`)**:
  - **Bloque Izquierdo**: Escudo oficial + "PEÑA MAULAS" (línea 1) + "Temporada 2026-2027" (línea 2).
  - **Bloque Central**: 9 accesos directos de sección (Inicio, Socios, Bote, Resultados, Quiniela, Clasificación, Resumen, Votaciones, Admin), con resaltado activo dorado para la página en curso.
  - **Bloque Derecho**: Selector de versión (`1.0 Clásica` / `⚡ 2.0 Pro`), Selector de tema (`☀️ Claro` / `🌙 Oscuro`), Botón `🔄 Actualizar` y Botón `🚪 Salir`.
  - **Protección Antidesbordamiento**: Contenedor central con `min-w-0 flex-shrink overflow-x-auto xl:overflow-visible` y contenedor derecho con `flex-shrink-0 ml-auto lg:ml-0`. Esta regla impide que los 9 selectores centrales empujen los controles de la derecha fuera del viewport en pantallas de 1024px a 1280px o equipos portátiles con escalado de pantalla.
  - **Responsive Design**: Reglas `hidden xl:inline` en los textos secundarios ("Claro", "Oscuro", "Actualizar", "Salir") para preservar el área táctil en pantallas medianas sin comprimir ni desplazar los selectores fuera de la vista.

---

## 27. Calibración y Perfeccionamiento del Modo Claro de Alta Gama (V2.0 Pro)

### 27.1. Invariabilidad Absoluta del Modo Oscuro
- El Modo Oscuro de la aplicación se mantiene al **100% inalterado** en todas las hojas.
- Todas las correcciones visuales de contraste y jerarquía cromática se circunscriben estricta y exclusivamente a la clase de ámbito `.light-theme` dentro de `css/light-theme.css`.

### 27.2. Dashboard 2.0: Tarjeta ALERTA PIG y Botón de Expulsión
- **Tarjeta ALERTA PIG**:
  - Textos en rosa (badge, descripción de partidos y etiquetas): oscurecidos de su tono pálido original a un **frambuesa profundo** (`#9d174d`, contraste 8.2:1), preservando el fondo suave.
  - Texto "Penalización Bote 2:": oscurecido de amarillo pálido a un **ámbar tostado de alta gama** (`#92400e`, contraste 7.5:1).
- **Botón "ECHAR A EMILIO"**:
  - Corrección de cascada CSS: la regla genérica `.light-theme .text-white` transformaba el texto del botón en oscuro sobre fondo rojo. Se implementó una regla de máxima especificidad (`.light-theme #btn-expulsar-emilio, .light-theme #btn-expulsar-emilio * { color: #ffffff !important; }`), garantizando texto en blanco puro impecable sobre el degradado `from-rose-600 to-red-700`.

### 27.3. Bote 2.0: Identidad de Socios y Extractos
- **Iniciales de Socios en la Lista**: Los avatares con las iniciales de cada socio a la izquierda del nombre se calibraron con texto **naranja tostado / terracota** (`#c2410c`) y fondo degradado crema-ámbar suave (`linear-gradient(135deg, #fef3c7, #fee2e2)`), logrando una lectura instantánea.
- **Número de Socio (`Socio #X`)**: El subtítulo gris se oscureció a pizarra oscuro carbón (`#334155`), mejorando su contraste frente al fondo de fila.
- **Modal Extracto Bancario de Socio**:
  - La cabecera del modal sustituyó el fondo oscuro remanente por un degradado porcelana luminoso (`linear-gradient(135deg, #ffffff 0%, #fffcf5 50%, #fef3c7 100%)`).
  - El texto explicativo *"Historial de movimientos y saldo reconstruido jornada a jornada"* se realzó en **ámbar tostado en negrita** (`#92400e`, font-weight 700), resolviendo la falta de contraste señalada por el usuario.

### 27.4. Bote 2.0: Vista Jornadas y Deslizador
- **Deslizador de Jornada**: Texto "🧭 Deslizador de Jornada:" y badge interactivo de jornada `#slider-jornada-badge` configurados en naranja cálido de alta saturación (`#c2410c`) sobre fondo crema dorado (`#fef3c7`).
- **Penalización Maula de la Jornada**: Chip de sanción (`💀 1.00€`) oscurecido a púrpura regio (`#6b21a8`) con fondo lavanda claro (`#f3e8ff`).
- **Importe del Reembolso Sellado**: La cifra de sellado adelantado (`+24.75 €`) pasa a púrpura saturado de máxima nitidez (`#581c87`, font-mono bold).
- **Premio Individual Oficial**: Chip de premio individual (`🔵 Individual ℹ️`) calibrado a azul cobalto intenso (`#1d4ed8`) sobre cápsula pastel (`#eff6ff`).

### 27.5. Bote 2.0: Matriz Cuadrante (Socios Penalizados)
- **Transformación de Celda de Aciertos**: En cumplimiento estricto del requerimiento visual del usuario, el cuadro de estado de aciertos para socios que incurrieron en penalizaciones (exceso de unos, bajos aciertos, PIG o maula) se transformó a:
  - **Fondo del cuadro**: **Rojo oscuro** (`#881337` / `border: #be123c`).
  - **Texto numérico de aciertos**: **Rosa claro pastel** (`#fecdd3`), garantizando contraste WCAG AAA superlativo.

### 27.6. Bote 2.0: Flujo de Caja (Bote Acumulado de la Peña)
- **Eliminación del Bloque Gris**: La celda de la columna "BOTE ACUMULADO PEÑA" tenía un fondo gris opaco que dificultaba la lectura del crecimiento neto.
- **Nuevo Tratamiento Visual**:
  - Fondo de celda en **tono muy claro y cálido** (`#fef8ee`, hover `#fef3c7`).
  - Cifra de crecimiento semanal (`(Crec: +X.XX €)`): oscurecida a **verde esmeralda bosque** (`#047857`, font-weight 600).
  - Cifra del Bote Acumulado: preservada en su ámbar cálido corporativo (`#b45309`), según la directriz del usuario.

### 27.7. Bote 2.0: Dobles y Premios
- Los textos de la vista de Dobles & Premios que antes se percibían pálidos en modo claro se reforzaron:
  - Textos violetas de Quinielas de Dobles: oscurecidos a púrpura profundo (`#6b21a8`).
  - Textos azules de Pronósticos Individuales: oscurecidos a azul zafiro (`#1d4ed8`).
  - Paneles superiores y desgloses de reducción autorizada R2: dotados de fondos porcelana luminosos (`#faf5ff` y `#f0f7ff`) con ribetes finos acordes al Design System Maulas.

---

## 28. Sincronización Contable Absoluta (Bote 2) y Protección Universal de Navegación

### 28.1. Arquitectura de Fuente Única para Bote 2 (Sin Recálculos)
- **Principio Fundamental de Auditoría**: Todo dato financiero en la web procede en exclusiva del cómputo consolidado de **Bote 2**:
  - **Caja Real de la Peña**: **829.48 €**.
  - **Suma de Saldos de los Socios**: **767.70 €**.
  - **Superávit Acumulado de la Peña**: **+61.78 €**.
- **Mecanismo de Persistencia y Puente (`localStorage`)**:
  - `bote_2.js` almacena automáticamente el objeto de resumen consolidado bajo la clave `maulas_bote2_summary` y el listado de miembros bajo `maulas_bote2_members` cada vez que computa datos reales o locales.
  - `dashboard_2.js` (`renderBoteWidget`) recupera prioritariamente los valores de `window.BoteApp.getSeasonData().summary` o de `localStorage.getItem('maulas_bote2_summary')`, empleando como respaldo estático `829.48 €` y `767.70 €`.
  - `socios_2.js` (`loadMemberBalancesFromBote2`) lee directamente `maulas_bote2_members` de `localStorage` para garantizar coherencia sin recálculos atómicos.
  - `bote_2_data.js` actualiza su estructura canónica de temporada 2026-2027 a los valores exactos oficiales.

### 28.2. Blindaje Antidesbordamiento del Menú Superior en Todas las Hojas
- **Problema de Ocultamiento en Pantallas Medianas**: Cuando el ancho del viewport oscila entre 1024px y 1280px, los 9 elementos de navegación horizontal impedían la compresión del navbar, forzando los controles de la derecha (Versión 1.0/2.0, Modo Claro/Oscuro, Actualizar y Salir) fuera de la pantalla debido a `overflow-x: hidden` en el `body`.
- **Solución Implementada**:
  - Contenedor del menú de navegación central configurado con `overflow-x-auto xl:overflow-visible no-scrollbar min-w-0 flex-shrink`.
  - Contenedor de controles de la derecha dotado de `flex-shrink-0 ml-auto lg:ml-0`.
  - Garantiza que en cualquier resolución (desde portátiles de 1024px hasta monitores 4K) los controles de la derecha permanezcan anclados, visibles y operativos.

### 28.3. Invalidación Inmediata de Caché PWA
- Versión de caché de Service Worker incrementada a **`maulas-pwa-v1.27`** en `service-worker.js`.
- Registro proactivo con `reg.update()` en `js/auth.js` para forzar la actualización del Service Worker en cuanto se abre la web, impidiendo la visualización de versiones cacheadas obsoletas.

---

## 29. MEJORAS DE CONTRASTE, DESPLEGABLES DE AUDITORÍA Y HOMOGENEIZACIÓN VISUAL (v1.27)

### 29.1. Contraste en Modo Claro: Matriz Cuadrante y Resultados 2
- **Matriz Cuadrante (Bote 2 - Vista 3 & 4)**:
  - Fila de pie de tabla `Totales Jornada` (`#matriz-tfoot`): fondo crema suave `#fef8ee`, bordes `#e2d9cc`, etiqueta "Totales Jornada" en ámbar tostado `#9a3412` y cifras de totales por jornada oscurecidas a `#b45309` (fuente bold 800) para máxima legibilidad.
  - Columna de Saldo Actual en `#matriz-tbody`: cifras en ámbar oscuro `#9a3412`.
- **Resultados 2 (Jornadas 2)**:
  - Botón **Importar Partidos**: texto oscurecido a `#9a3412` con borde `#ea580c` sobre fondo ámbar translúcido para alto contraste en modo claro.
  - Signos de los partidos (`1`, `X`, `2`): oscurecimiento aplicado **exclusivamente al texto** sin alterar los fondos (.sign-pill-1: `#047857`, .sign-pill-X: `#0369a1`, .sign-pill-2: `#b45309`).
  - Cifras de recuento en KPI 2: adaptadas a la misma paleta oscura de alto contraste.

### 29.2. Unificación Exacta de Iniciales de Socios (Bote 2 vs Socios 2)
- Se unificó el algoritmo de generación de iniciales/monogramas en `js/bote_2.js` (`renderMembers` y modal de extracto `openMemberExtract`) para que sea idéntico al de `js/socios_2.js`:
  - Nombre compuesto o con apellido: primera letra del primer elemento + primera letra del segundo (ej: "Fernando Lozano" -> "FL", "JA Valdivieso" -> "JV").
  - Nombre simple de una palabra: dos primeras letras en mayúsculas (ej: "Alvaro" -> "AL", "Dani" -> "DA", "Emilio" -> "EM", "Edu" -> "ED", "Jorge" -> "JO").

### 29.3. Desplegable Interactivo de Conectividad (Socios 2)
- En KPI 4 (**Conectividad**) se incorporó un desplegable interactivo `<details id="details-conectividad-desglose">` que muestra la relación nominal completa de los socios:
  - **Comunidad Telegram**: desglose de socios con su número `#ID`, nombre y `@alias` registrado.
  - **Notificaciones Push PWA**: desglose de socios con suscripción activa de avisos nativos en su terminal móvil.

### 29.4. Desplegable Interactivo de Aciertos y Fallos PIG (Resultados 2)
- En la tarjeta **Partido PIG (KPI 3)** de `jornadas_2.html`, cuando la jornada ha finalizado o el partido PIG se ha disputado, se muestra un desplegable interactivo `<details id="details-pig-desglose">`:
  - **Acertaron el PIG**: socios que acertaron el pronóstico (exentos de penalización).
  - **Fallaron / Penalizados (-1,00 €)**: relación nominal de socios que fallaron su pronóstico o no enviaron la quiniela, con indicación de la penalización de 1,00 € imputada al bote.

### 29.5. Geometría Cuadrada del Icono de Socios 2 en Móviles
- En `socios_2.html` (cabecera principal), se aplicaron las clases `shrink-0 flex-shrink-0 aspect-square min-w-[3rem] min-h-[3rem] sm:min-w-[3.5rem] sm:min-h-[3.5rem]` al contenedor del icono `👥` para evitar que el comportamiento flex en terminales móviles estrechos deforme o aplaste el contenedor, garantizando que se muestre siempre como un cuadrado perfecto.

## 30. SISTEMA DE RECORDATORIOS PUSH Y CRON AUTOMATIZADO (v1.28)

### 30.1. Notificación Push Semanal de Saldo Bajo en Bote (< 5,00 €)
- **Script Cron**: `monday_bote_reminder_cron.js` ejecutado mediante GitHub Actions (`.github/workflows/monday_bote_reminder.yml`) todos los lunes a las 09:00 AM (hora peninsular española / 07:00 UTC).
- **Destinatarios**: Socios activos con saldo en hucha virtual inferior a 5,00 € (`saldo < 5.00`) y con suscripción push Web/PWA activa registrada en Firebase Firestore (`push_subscriptions`).
- **Mensaje**:
  > *"Te queda poco saldo en el bote de los Maulas (X,XX €). Recuerda hacer un Bizum a Marcelo."*
- **Compatibilidad Headless / CI**:
  - En `js/bote-engine.js` se implementó soporte polyfill condicional (`window = global`, `AppUtils` con parseo e inversión monetaria `formatEuro`) para permitir instanciación limpia de `BoteEngine` en entornos puros de Node.js sin navegador.

---

## 31. TRAMOS FIJOS DE SOLVENCIA, MODO TÍO GILITO Y OPTIMIZACIONES DE UI (v1.29)

### 31.1. Tramos Fijos Universales de Saldo del Bote (Socios 2 y Bote 2)
Se eliminaron los umbrales variables y se homogeneizó en toda la plataforma la escala de solvencia y semáforos:
- 🔴 **Rojo (< 5,00 €)**: Saldo bajo o deudor. Requiere Bizum de recarga inmediata a Marcelo para cubrir las cuotas de quiniela.
- 🟡 **Amarillo (5,00 € a 15,00 €)**: Saldo regular / aviso.
- 🟢 **Verde (15,00 € a 50,00 €)**: Saldo adecuado / al corriente.
- 💰 **Modo Tío Gilito (> 50,00 €)**: Saldo excelente.
  - **Identificador**: `💰 Tío Gilito`.
  - **Chapa Metálica (`.badge-gold-ingot`)**: Gradiente reflectante multicapa (`linear-gradient(135deg, #bf953f 0%, #fcf6ba 28%, #b38728 55%, #fbf5b7 78%, #aa771c 100%)`), borde dorado `#ffd700` y animación de destello móvil diagonal (*shimmer*).
  - **Texto Metálico (`.text-gold-ingot`)**: Recorte de degradado áureo de alto contraste en modo oscuro y tono bronce/ámbar enriquecido en modo claro.
  - **Barras del Gráfico de Bote (`renderSociosChart`)**: Acabado lingote de oro metalizado 3D adaptativo por longitud individual de barra (`barLeft` a `barRight`), con bisel superior especular (`rgba(255, 255, 255, 0.85)`), sombra profunda inferior (`rgba(61, 35, 0, 0.6)`), contorno `#ffd700` de 1.5px y haz animado continuo para saldos `> 50 €`.

### 31.2. Edición y Gestión de Ingresos Manuales
- En `js/bote_2.js` y `bote_2.html` se añadió la capacidad de **modificar aportaciones manuales ya registradas** (`openEditIngreso(id)`):
  - El modal de nuevo ingreso se reutiliza dinámicamente como editor cargando fecha, socio, importe, método y concepto.
  - Al guardar en modo edición, se actualiza el documento en Firestore (`bote_movimientos`) recalculando el motor de saldos en tiempo real sin duplicar registros.
  - El subtítulo *"Aportaciones registradas en la temporada activa"* se fijó en blanco negrita para contraste óptimo.

### 31.3. Optimización de Ventanas Modales en PC (Eliminación de Scroll Horizontal)
- En **Registro Histórico de Ingresos Manuales** y **Gestión de Sellado y Reembolsos**:
  - Se amplió el ancho del contenedor modal a `max-w-5xl lg:max-w-6xl`.
  - Se retiró la restricción `whitespace-nowrap` rígida en la tabla para permitir ancho fluido de columnas de texto (Socio y Concepto), eliminando las barras de desplazamiento horizontales en ordenadores y monitores de sobremesa.

### 31.4. Sellado de Jornadas: Limpieza de Nombres
- En el desplegable de asignación de sellador (`js/bote_2.js`), se eliminó el sufijo descriptivo `(Maula oficial)`, mostrando limpiamente el nombre del socio sellador con su icono correspondiente.

### 31.5. Visualización de Rachas en Clasificación 2
- En las cápsulas de racha de las últimas 5 jornadas de la tabla de clasificación (`clasificacion_2.html` y `css/light-theme.css`), las casillas **azules** (`bg-blue-500`, 9-10 aciertos) y **rojas** (`bg-rose-500`, < 6 aciertos) muestran sus números forzados en **blanco puro (`#ffffff`)**, evitando sobreescrituras en modo claro y garantizando legibilidad total.

---

## 32. ENLACES INTERNOS DE DASHBOARD V2 Y NAVEGACIÓN PRO
- **Ver Dobles**: Al pulsar la etiqueta "Ver Dobles" en el Dashboard v2, el sistema busca automáticamente la quiniela de dobles de la jornada activa (o la más reciente) y la despliega directamente en modal/pantalla sin desviar innecesariamente a la vista general de pronósticos.
- **Ver Tabla Completa**: Redirigido a la versión 2.0 de Clasificación (`clasificacion_2.html`).
- **Ver Reembolso**: Redirigido de forma directa al modal de Reembolso Sellado dentro de Bote 2 (`bote_2.html`).
- **Ver Histórico**: Redirigido a la versión 2.0 de Resumen (`resumen_2.html`).
- **Eliminación del Selector de Versión para Fernando Lozano**: 
  - En `js/utils.js`, se configuró la aplicación para que por defecto arranque contra la versión Pro (2.0) sin mostrar el selector clásico 1.0 / Pro 2.0 en el menú.

---

## 33. SELECTORES UNIVERSALES DE ORDENACIÓN EN TABLAS Y MODALES
- Se implementó ordenación interactiva ascendente/descendente en las cabeceras de todas las tablas de la aplicación y modales emergentes (excepto la Matriz Histórica por su naturaleza matricial fija de doble eje):
  - Indicadores visuales de ordenación `↕`, `▲` y `▼`.
  - Ordenación inteligente adaptativa: numérica, alfabética y por jornada (parseando textos compuestos como *"Jornada 12"* o fechas con emojis sin romper el orden numérico).
  - Corregida la ordenación por jornada en las tablas de *Rendimiento por jornada* y *Quiniela de dobles* de la hoja Resumen (`js/resumen_2.js`).

---

## 34. EFECTO LINGOTE DE ORO METALIZADO 3D ADAPTATIVO EN GRÁFICO DE BOTE
- **Problema previo**: El gradiente en canvas era global de 0 a canvas.width, provocando que las barras cortas de >30€/50€ se vieran amarillas planas sin brillo metálico.
- **Solución implementada (`js/bote_2.js`)**:
  - El plugin `goldShimmerPlugin` calcula dinámicamente las coordenadas individuales de cada barra (`barLeft`, `barRight`, `barTop`, `barHeight`).
  - Proyecta un gradiente diagonal (135°) idéntico a la chapa `.badge-gold-ingot` (`#9c6f21` -> `#bf953f` -> `#fcf6ba` -> `#b38728` -> `#fbf5b7` -> `#aa771c` -> `#784e0e`).
  - Aplica un bisel 3D de relieve de lingote (resplandor superior `rgba(255, 255, 255, 0.85)` y sombra inferior de volumen `rgba(61, 35, 0, 0.6)`).
  - Contorno dorado pulido `#ffd700` (1.5px) y haz de destello animado (*shimmer*) sincronizado mediante `requestAnimationFrame`.

---

## 35. SISTEMA DE TAMAÑO DE TEXTO ADAPTABLE (ACCESIBILIDAD 4 NIVELES)
- **Objetivo**: Facilitar la lectura a socios con dificultades visuales sin alterar la maquetación ni desbordar elementos en PC, tablets o móviles.
- **Selector accesible (`AppTextScale` en `js/utils.js`)**:
  - Botón integrado en cabecera junto al selector de tema con icono `🔤` y nivel actual (`A`, `A+`, etc.).
  - En móviles: anclado con `position: fixed`, máxima z-index, soporte táctil (`touch-manipulation`, `touchend`) y desacoplado directamente a `document.body` para no ser ocultado por media queries de cabecera.
  - Estilizado con reborde azul `border-blue` tanto en modo oscuro como en modo claro.
- **Escala de 4 niveles con límite máximo estricto de +10%**:
  - **Normal (A)**: 100% (tamaño original de diseño).
  - **Ligero (A+)**: +4% en textos pequeños/etiquetas (`1.04em`), +2% en tablas/medianos.
  - **Medio (A++)**: +7% en textos pequeños/etiquetas (`1.07em`), +4% en tablas/medianos.
  - **Grande (A+++)**: +10% tope máximo (`1.10em`), +6% en tablas/medianos (`1.06em`).
  - **Protección de títulos y encabezados**: `h1`, `h2`, `text-lg`, `text-xl`, `text-2xl`, marcadores y KPIs conservan su tamaño base (`1em`) para impedir que se vuelvan gigantescos.
  - **Modo Oscuro y Claro**: Reglas integradas universalmente en `css/styles.css` y `css/light-theme.css`, con persistencia en `localStorage` (`maulas_text_scale`).

---

## 36. REFINAMIENTOS DE NAVEGACIÓN Y MENÚ SUPERIOR
- **Icono de Votaciones (`🗳️`)**: Homogeneizado en modo oscuro retirando clases residuales `bg-white/10`, integrándose limpiamente con el fondo como el resto de accesos de la barra de navegación.

---

## 37. PROTECCIÓN Y OPACIDAD TOTAL DE COLUMNA STICKY EN PANEL DE PRONÓSTICOS
- **Problema previo**: Al realizar desplazamiento o gesto táctil horizontal (*swipe*) sobre la tabla resumen de pronósticos (`#forecast-summary-table`) en dispositivos móviles, la primera columna fija ("Jornada # Partidos", `.summary-sticky-col`) se volvía translúcida (35%-50% de opacidad). Esto provocaba que los pronósticos de los socios que pasaban por debajo durante el desplazamiento se vieran a través de dicha columna, además de activarse un borde de foco naranja.
- **Causas identificadas**:
  1. En `pronosticos_2.html`, la celda fija `<td>` de la jornada incluía erróneamente la clase `.summary-cell`, heredando fondo transparente y `:hover` con translucidez (`rgba(30, 41, 59, 0.5)`).
  2. La regla `#forecast-summary-table tbody tr:hover td` aplicaba fondo translúcido a todas las celdas de la fila (`rgba(30, 41, 59, 0.35) !important`), ganando por especificidad CSS sobre `.summary-sticky-col`.
- **Solución implementada**:
  - Reemplazo de la clase `.summary-cell` por `.summary-jornada-info` en la celda fija de la jornada (`pronosticos_2.html`).
  - Exclusión explícita de la columna sticky en los hovers de fila: `tbody tr:hover td:not(.summary-sticky-col)`.
  - Blindaje CSS de alta especificidad con opacidad 100% y fondo sólido tanto en Modo Oscuro (`#090d16 !important`) como en Modo Claro (`#ffffff !important`) para todos los estados (`:hover`, `:active`, `tr:hover`, `tr:active`).
  - Sombra lateral pulida (`box-shadow: 4px 0 16px rgba(0, 0, 0, 0.6)`) y `z-index: 30` (y `40` en la cabecera `th`) para garantizar que las columnas deslizantes queden siempre ocultas por debajo.
  - Actualización de versión de Service Worker a `maulas-pwa-v1.68` para forzar invalidación de caché en navegadores móviles.

---

## 38. ROBUSTEZ Y DISPARO AUTOMÁTICO DE «HABEMUS QUINIELAM» (JORNADA 12 Y FUTURAS)
- **Problema previo**: A pesar de que el 100% de los socios (19/19) completaron sus pronósticos para la Jornada 12, el aviso de Telegram nunca se envió al canal oficial, quedando la jornada en estado "⏳ No enviado".
- **Causas identificadas**:
  1. **Memoria local obsoleta (*stale in-memory array*)**: Al guardar el último socio en `performFinalSave`, se pasaba `this.pronosticos` a `checkHabemusQuinielam`. Si el usuario había abierto la pestaña antes de que otros socios guardaran, su array en memoria no incluía esos pronósticos recientes. Al verificar con ese array desactualizado y no consultar Firestore, la función abortaba reportando falsos socios pendientes.
  2. **Ausencia de recuperación en carga o renderizado**: `checkHabemusQuinielam` solo se ejecutaba en el momento exacto del clic en "Guardar". Si ese disparo fallaba (por la memoria obsoleta, cierre del navegador o alertas modales bloqueantes), ninguna recarga posterior comprobaba si la jornada estaba al 100%.
  3. **Bloqueo de temporizadores por alerta**: La llamada se ejecutaba en un `setTimeout(..., 500)` tras el `alert()` de confirmación, el cual congela los hilos de ejecución en navegadores móviles.
- **Solución implementada**:
  - **Consulta de rescate a Firestore en tiempo real**: En `TelegramService.checkHabemusQuinielam`, si el array en memoria local indica que faltan socios, el sistema consulta **automáticamente Firestore en vivo** antes de abortar, descartando datos locales desfasados.
  - **Auto-disparo en inicio y KPIs**: Al cargar `pronosticos.js` (`init()`) o actualizar los KPIs de `pronosticos_2.html` (`updateKPIsCustom`), si la jornada en curso tiene al 100% de los socios completados y `habemusSent` es falso, se dispara el aviso de inmediato.
  - **Candado de concurrencia (`_isCheckingHabemus`)**: Previene envíos duplicados ante llamadas simultáneas.
  - **Fallback robusto de configuración**: Si `getDoc('config', 'telegram')` no responde, recupera la configuración mediante `getAll('config')`.
  - **Resolución Jornada 12**: El mensaje oficial `🐸 ¡¡HABEMUS QUINIELAM!! 🍻` fue despachado con éxito al grupo de Telegram (ID de mensaje 352) y la Jornada 12 quedó marcada con `habemusSent: true` en Firestore.
  - **Caché actualizada**: Incremento a `maulas-pwa-v1.69` en `service-worker.js`.

---

## 39. ROBUSTEZ EN RECORDATORIOS AUTOMÁTICOS DE GITHUB ACTIONS (JUEVES Y LUNES)
- **Problema previo**: El recordatorio de los jueves ("aún no has rellenado tu quiniela. ¡Te queda poco tiempo!") no se ejecutaba automáticamente a las 16:30h, teniendo que ser lanzado a mano desde GitHub Actions vía `workflow_dispatch`. Además, al ejecutarse a mano, enviaba notificación a los 19 socios en bloque sin discriminar a los que ya habían rellenado.
- **Causas identificadas**:
  1. **Cuello de botella en colas de GitHub Actions y cerrojo estricto de hora**: Las tareas cron en GitHub Actions (`schedule`) sufren retrasos habituales de entre 20 minutos y varias horas debido a congestión de runners compartidos, especialmente a las horas en punto (`:00`) y medias (`:30`). El script `thursday_reminder_cron.js` contenía una condición rígida: `if (madridHour !== 16) return;`. Si GitHub Actions demoraba la ejecución tan solo 31 minutos (iniciando a las 17:01h), el script abortaba de inmediato sin enviar nada.
  2. **Consulta errónea de pronósticos en Firestore**: El script buscaba pronósticos con `.where('jornada', '==', jornadaNum)` y leía `doc.data().memberId`. Sin embargo, en Firestore los pronósticos se almacenan con `jId` (ID alfanumérico único de la jornada) y `mId`. Como la consulta devolvía 0 registros, el script asumía que ningún socio había rellenado su quiniela (`pendingMembers = 19`) y enviaba notificaciones a todos indiscriminadamente.
  3. **Comportamiento idéntico en recordatorio del bote de los lunes**: `monday_bote_reminder_cron.js` abortaba si `madridHour !== 9`, fallando cada vez que la cola de runners de GitHub se dilataba más de 59 minutos.
- **Solución implementada**:
  - **Ventana de ejecución tolerante a colas**: Se amplió la ventana horaria en `scripts/thursday_reminder_cron.js` a 16:00 - 17:15 de Madrid (y de 09:00 a 11:30 en `scripts/monday_bote_reminder_cron.js`), permitiendo absorber demoras de cola sin abortar.
  - **Programación en minutos no saturados con reintentos automáticos**: Se cambiaron los crons en `.github/workflows/thursday_reminder.yml` a los minutos `:15` y `:35` (tanto para horario de verano como de invierno), evitando los picos mundiales de `:00` y `:30`.
  - **Prevención de envíos duplicados (Deduplicación diaria)**: Antes de enviar, el script comprueba en Firestore (`push_log`) si ya se envió el recordatorio de esa jornada en el día de hoy (`dateStr`). Si el reintento corre minutos después, detecta que ya se envió y omite el duplicado.
  - **Corrección de la consulta de pronósticos en Firestore**: Se corrigió el mapeo para comprobar `jId === targetJornada.id || jId === targetJornada.number` y `mId`, validando además que la quiniela contenga signos rellenos (`selection.length >= 14`). Ahora solo se notifica a los socios que verdaderamente no han enviado su pronóstico.

---

## 40. SISTEMA DE SELLADO AUTOMÁTICO DE QUINIELAS (SOPORTE DIGITAL SELAE Y GOOGLE APPS SCRIPT)
- **Objetivo**: Permitir que el sellado de las 35 apuestas semanales de la peña (19 columnas simples individuales + 16 columnas desarrolladas de la quiniela de dobles) se realice en **1 solo clic** desde la aplicación web, de forma 100% desatendida, sin costes de servidores y sin fricción para el perdedor de la jornada.
- **Canal Oficial de Validación (Soporte Digital SELAE / ASD / ASM)**:
  - SELAE no dispone de una API pública de sellado directo para terceros, pero su Red Oficial de Puntos de Venta dispone de la operativa estándar de **Soporte Digital de Apuestas (ASD / ASM)**.
  - Los terminales oficiales de venta de SELAE están conectados al sistema central del Estado. En las administraciones colaboradoras, el software de gestión de ventanilla (como **LotoGestión de ASG Loterías** u homólogos) permite importar ficheros en formato texto plano (`.txt` o `.ad243`) y validarlos masivamente contra un saldo en depósito de la peña, emitiendo el resguardo oficial en segundos.
- **Formato Oficial del Fichero de Apuestas (`.txt`)**:
  - Exactamente 35 líneas simples de 16 caracteres de longitud cada una:
    - Primeros 14 caracteres: Signos del pronóstico (`1`, `X`, `2`).
    - Caracteres 15 y 16: Pleno al 15 en formato de 2 caracteres (`10`, `00`, `21`, `M1`, `1M`, etc.).
- **Regla Crítica de Unificación del Pleno al 15**:
  - Para que un boleto múltiple o bloque de apuestas sea admitido por el terminal oficial de SELAE, **las 35 columnas deben compartir obligatoriamente el mismo Pleno al 15**.
  - **Prioridad de la Quiniela de Dobles**: El Pleno al 15 canónico del fichero oficial a sellar se extrae de la **Quiniela de Dobles** (`pronosticosExtra`).
  - **Preservación del PIG (Partido de Interés General)**: Si en la jornada el partido 15 es un PIG y los socios han introducido pronósticos dispares en la web para disputar sus puntos de liga y penalizaciones internas, dichos pronósticos personales se mantienen intactos en la base de datos para la clasificación interna. Únicamente al compilar el fichero oficial `.txt`, las 19 columnas de los socios y las 16 de dobles se ensamblan con el Pleno al 15 de los dobles.
- **Identificador Único y Formato Oficial de Sellado (`ticketId`)**:
  - Para garantizar trazabilidad absoluta, rápida identificación y ordenación cronológica natural sin ambigüedades entre temporadas, cada envío genera un identificador estandarizado:
    - **Patrón oficial**: `MAULAS-[TEMPORADA]-[YYYYMMDD_HHMM]-J[XX]`
    - **Ejemplo**: `MAULAS-2627-20261009_1840-J03`
    - **Fichero adjunto**: `MAULAS-2627-20261009_1840-J03.txt`
    - **Asunto del correo**: `[MAULAS-2627-20261009_1840-J03] Sellado Jornada 3 - 35 Apuestas (P15: 10)`
    - **Razón del orden**: Al comenzar con `MAULAS-2627` seguido de la fecha ISO `YYYYMMDD_HHMM`, los archivos y correos se ordenan cronológicamente en Windows y Google Drive sin mezclar jornadas de distintas temporadas jugadas en el mismo año natural (ene-jun).
- **Arquitectura Bidireccional de Envío y Recepción (Google Apps Script Webhook)**:
  - Al ser la web de Los Maulas una aplicación estática alojada en GitHub Pages, los navegadores no pueden enviar correos SMTP directamente ni leer bandejas IMAP sin un backend.
  - **Solución implementada**: Un microservicio en la nube 100% gratuito utilizando **Google Apps Script** vinculado a la cuenta oficial **`Penalosmaulas@gmail.com`**, que realiza tanto el **envío** como la **consulta de respuestas del lotero**.
  - **Mecanismo de Recepción de la Administración**:
    1. La administración de lotería valida el `.txt` en su terminal SELAE y responde al correo de `Penalosmaulas@gmail.com` adjuntando el resguardo oficial (PDF o fotografía/escaneo del ticket físico).
    2. Google Apps Script busca en Gmail el hilo correspondiente al identificador `[MAULAS-...-JXX]`.
    3. Si detecta la respuesta, extrae el remitente, fecha, mensaje del lotero y procesa los archivos adjuntos. Si el resguardo es una imagen o PDF menor a 3.5 MB, genera una URI `base64` para renderizar el resguardo directamente en el navegador con zoom a pantalla completa.
  - **Código Completo del Webhook (`doPost` y `doGet`)**:
    ```javascript
    function doPost(e) {
      try {
        var data = JSON.parse(e.postData.contents);
        
        // CASO 1: CONSULTAR RESPUESTA DE LA ADMINISTRACIÓN EN GMAIL
        if (data.action === 'check_reply' || !data.fileContent) {
          return procesarConsultaRespuesta(data.ticketId, data.jornada);
        }
        
        // CASO 2: ENVIAR FICHERO .TXT DE 35 APUESTAS POR CORREO REAL
        var blob = Utilities.newBlob(data.fileContent, 'text/plain', data.fileName || 'apuestas.txt');
        GmailApp.sendEmail(data.to, data.subject, data.body, {
          name: 'Peña Los Maulas',
          attachments: [blob]
        });
        
        return ContentService.createTextOutput(JSON.stringify({ 
          ok: true, 
          sentAt: new Date().toISOString(),
          to: data.to,
          fileName: data.fileName,
          ticketId: data.ticketId || null
        })).setMimeType(ContentService.MimeType.JSON);

      } catch (err) {
        return ContentService.createTextOutput(JSON.stringify({ 
          ok: false, 
          error: err.toString() 
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    function doGet(e) {
      try {
        var action = e && e.parameter && e.parameter.action;
        var ticketId = e && e.parameter && e.parameter.ticketId;
        var jornada = e && e.parameter && e.parameter.jornada;
        
        if (action === 'check_reply' || ticketId || jornada) {
          return procesarConsultaRespuesta(ticketId, jornada);
        }
        
        return ContentService.createTextOutput(JSON.stringify({ 
          status: 'online', 
          service: 'Peña Los Maulas - Pasarela de Sellado y Recepción Digital',
          account: 'Penalosmaulas@gmail.com'
        })).setMimeType(ContentService.MimeType.JSON);
      } catch (err) {
        return ContentService.createTextOutput(JSON.stringify({ 
          ok: false, 
          error: err.toString() 
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }

    function procesarConsultaRespuesta(ticketId, jornada) {
      try {
        var threads = [];

        // 1. Búsqueda por ticketId exacto si viene indicado
        if (ticketId) {
          threads = GmailApp.search('"' + ticketId + '"', 0, 5);
          if (!threads || threads.length === 0) {
            threads = GmailApp.search('subject:"' + ticketId + '"', 0, 5);
          }
        }

        // 2. Si no se encontró por ID exacto, buscar por el número de Jornada (J12 o Jornada 12)
        if (!threads || threads.length === 0) {
          var jNum = jornada;
          if (!jNum && ticketId) {
            var mJ = ticketId.match(/-J(\d+)/i);
            if (mJ) jNum = mJ[1];
          }
          if (jNum) {
            var jPad = ('0' + jNum).slice(-2);
            var qJornada = 'subject:"[MAULAS-" (subject:"-J' + jPad + '" OR subject:"Jornada ' + parseInt(jNum, 10) + '") newer_than:7d';
            threads = GmailApp.search(qJornada, 0, 5);
          }
        }

        // 3. Fallback: El último correo de sellado de Los Maulas de los últimos 7 días
        if (!threads || threads.length === 0) {
          threads = GmailApp.search('subject:"[MAULAS-" newer_than:7d', 0, 5);
        }

        if (!threads || threads.length === 0) {
          return ContentService.createTextOutput(JSON.stringify({
            ok: true,
            hasReply: false,
            foundThread: false,
            ticketId: ticketId,
            message: 'No se encontró ningún correo con asunto [MAULAS- en Gmail en los últimos 7 días.'
          })).setMimeType(ContentService.MimeType.JSON);
        }

        var thread = threads[0];
        var messages = thread.getMessages();
        var firstSubject = thread.getFirstMessageSubject();

        // Intentar extraer el ticketId real del asunto del hilo encontrado
        var foundTicketId = ticketId;
        var matchRealId = firstSubject.match(/\[(MAULAS-[^\]]+)\]/);
        if (matchRealId) {
          foundTicketId = matchRealId[1];
        }

        // Comprobar si hay respuesta en el hilo de alguien que no sea penalosmaulas
        var replyMsg = null;
        for (var m = messages.length - 1; m >= 0; m--) {
          var sender = messages[m].getFrom().toLowerCase();
          if (sender.indexOf('penalosmaulas@gmail.com') === -1) {
            replyMsg = messages[m];
            break;
          }
        }

        if (!replyMsg && messages.length > 1) {
          replyMsg = messages[messages.length - 1];
        }

        if (!replyMsg) {
          return ContentService.createTextOutput(JSON.stringify({
            ok: true,
            hasReply: false,
            foundThread: true,
            ticketId: foundTicketId,
            subject: firstSubject,
            messagesCount: messages.length,
            sentDate: messages[0].getDate().toISOString(),
            message: 'El correo de sellado fue enviado, pero la administración aún no ha respondido.'
          })).setMimeType(ContentService.MimeType.JSON);
        }

        var attachments = replyMsg.getAttachments();
        var attList = [];
        var folderDestino = null;

        // Guardado en jerarquía inteligente en Google Drive:
        // RESGUARDOS QUINIELAS MAULAS / TEMPORADA 2026-2027 / [RESGUARDOS DE PRUEBA]
        try {
          var folderRaiz = obtenerOCrearCarpeta("RESGUARDOS QUINIELAS MAULAS", null);
          var nombreTemporada = deducirTemporada(foundTicketId);
          var folderTemporada = obtenerOCrearCarpeta(nombreTemporada, folderRaiz);
          if (isTest) {
            folderDestino = obtenerOCrearCarpeta("RESGUARDOS DE PRUEBA", folderTemporada);
          } else {
            folderDestino = folderTemporada;
          }
        } catch (fErr) {
          folderDestino = null;
        }

        for (var i = 0; i < attachments.length; i++) {
          try {
            var att = attachments[i];
            var cType = att.getContentType() || 'application/octet-stream';
            var bytes = att.getBytes();
            var size = bytes ? bytes.length : 0;
            var dataUri = null;
            var driveFileUrl = null;
            var driveFileId = null;
            var originalName = att.getName() || ('adjunto_' + (i + 1));
            var ext = originalName.lastIndexOf('.') !== -1 ? originalName.substring(originalName.lastIndexOf('.')) : '';

            if (folderDestino) {
              try {
                var driveFileName = 'RESGUARDO_' + foundTicketId + (attachments.length > 1 ? ('_part' + (i + 1)) : '') + ext;
                var existingFiles = folderDestino.getFilesByName(driveFileName);
                var driveFile = null;
                if (existingFiles.hasNext()) {
                  driveFile = existingFiles.next();
                } else {
                  driveFile = folderDestino.createFile(att.copyBlob().setName(driveFileName));
                  driveFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
                }
                driveFileId = driveFile.getId();
                driveFileUrl = 'https://drive.google.com/file/d/' + driveFileId + '/view';
              } catch (dErr) {}
            }

            if (bytes && size < 4 * 1024 * 1024) {
              dataUri = 'data:' + cType + ';base64,' + Utilities.base64Encode(bytes);
            }
            attList.push({
              name: originalName,
              contentType: cType,
              size: size,
              dataUri: dataUri,
              driveUrl: driveFileUrl,
              driveId: driveFileId
            });
          } catch(attErr) {
            attList.push({
              name: 'Adjunto ' + (i + 1),
              contentType: 'application/octet-stream',
              size: 0,
              dataUri: null,
              driveUrl: null,
              driveId: null
            });
          }
        }

        return ContentService.createTextOutput(JSON.stringify({
          ok: true,
          hasReply: true,
          foundThread: true,
          ticketId: foundTicketId,
          subject: replyMsg.getSubject(),
          from: replyMsg.getFrom(),
          date: replyMsg.getDate().toISOString(),
          body: replyMsg.getPlainBody().substring(0, 1500),
          attachmentsCount: attachments.length,
          attachments: attList
        })).setMimeType(ContentService.MimeType.JSON);

      } catch (err) {
        return ContentService.createTextOutput(JSON.stringify({
          ok: false,
          error: 'Error consultando respuesta: ' + err.toString()
        })).setMimeType(ContentService.MimeType.JSON);
      }
    }
    ```
  - **Estrategia de Almacenamiento Multinivel de Resguardos Oficiales**:
    1. **Nivel Legal (Gmail)**: Se conserva indefinidamente en `penalosmaulas@gmail.com` con cabeceras completas y firma criptográfica.
    2. **Nivel Archivo Digital (Google Drive)**: Se organiza automáticamente en:
       `RESGUARDOS QUINIELAS MAULAS \ TEMPORADA 2026-2027 \ [RESGUARDOS DE PRUEBA]`
       - Clasificación inteligente: Extrae la temporada automáticamente de la clave del ticket (ej. `MAULAS-2627-...` -> `TEMPORADA 2026-2027`).
       - Fase de pruebas: Durante las pruebas desde el sandbox, los resguardos se depositan en la subcarpeta `RESGUARDOS DE PRUEBA`. En producción pasarán directamente a la carpeta de la temporada.
    3. **Nivel Comunitario (Web / Firestore)**: Metadatos del sellado (`ticketId`, `resguardoUrl`, fecha y terminal) para que los 19 socios puedan consultar el resguardo oficial desde su móvil.
  - **Técnica de evasión de CORS preflight**: La llamada desde el navegador se realiza mediante `fetch` con `Content-Type: text/plain;charset=utf-8`. Esto evita la petición `OPTIONS` (preflight CORS) que Google Apps Script rechaza, garantizando la entrega inmediata y la consulta fluida.
  - **Sincronización Estricta de Identificador (`ticketId`)**:
    - Cada acción de envío genera de forma atómica un nuevo `ticketId` en el instante del clic (`new Date()`).
    - Las etiquetas DOM (`#label-ticket-id`, `#label-attachment-name`), el nombre del adjunto `.txt`, el asunto del correo (`[MAULAS-...]`), el cuerpo del correo, el payload del Webhook, el modal de confirmación y el `localStorage` quedan sincronizados al 100% de manera determinista, evitando desajustes entre la vista previa y el boleto expedido.
  - **Actualización de Despliegues en Google Apps Script**:
    - Las Web Apps de Google Apps Script no recargan código modificado en tiempo real; requieren expresamente publicar una **"Nueva versión"** desde *Implementar > Administrar implementaciones > Editar > Versión: Nueva versión > Implementar*.
- **Módulo de Sellado Autónomo e Historial (`js/sellado-service.js`)**:
  - **Auto-Envío Condicional**: Escucha cada guardado en `pronosticos.js` (tanto pronósticos individuales como Quiniela de Dobles). Si y solo si los 19 socios están completos y los dobles guardados, compila automáticamente las 35 apuestas, genera el `ticketId` oficial y despacha el correo vía Webhook sin esperar intervención manual.
  - **Protección Antiduplicados**: Comprueba en Firestore la colección `sellados` y el flag `selladoEnviado` de la jornada antes de emitir cualquier petición.
  - **Mecanismo de Rectificación y Sustitución Asistida**:
    - **Re-consulta de Rectificaciones en Gmail (`reconsultarRectificacion`)**: Si la administración envía un correo posterior corrigiendo un resguardo anterior erróneo, Fernando puede pulsar **"🔄 Re-consultar Gmail"** en esa jornada. El sistema abre un **modal comparativo en dos columnas** (Resguardo Anterior vs Nuevo Recibido) con el mensaje explicativo del lotero y un botón explícito de confirmación: `✅ Confirmar y Sustituir por el Nuevo Resguardo`.
    - **Sustitución Manual Asistida (`abrirModalSubidaManual`)**: Botón **"📤 Sustituir"** que permite cargar directamente un archivo (imagen o PDF) recibido por canales alternativos (ej. WhatsApp).
    - **Auditoría y Preservación**: El resguardo previo no se pierde; se conserva en el campo `resguardoAnteriorUrl` de Firestore, marcando la jornada con la etiqueta `✏️ Rectificado` y la fecha y hora exacta de la subsanación.
- **Entorno de Pruebas (Sandbox)**:
  - Ubicación: `sandbox_sellado.html`.
  - Acceso restringido exclusivamente al socio Fernando Lozano (`id === '6'`).
  - Dispone de selector de jornada en tiempo real (datos de Firestore), desglose visual con badges de color para los 19 socios y las 16 apuestas de dobles, persistencia en `localStorage` del webhook, destino de correo e historial de sellado por jornada, botón de comprobación en tiempo real, modo de sondeo automático (cada 30s) y visor interactivo de resguardos oficiales con modal de pantalla completa.

---

---

## 41. IMPORTACIÓN OFICIAL DE RESULTADOS VINCULADA A FECHA Y ASIGNACIÓN AUTOMÁTICA
- **Problema previo**: Al importar resultados oficiales desde Loterías y Apuestas del Estado o portales de escrutinio (El País, RTVE), el sistema aplicaba los resultados a la jornada actualmente abierta o seleccionada en la vista, sin verificar si la fecha del escrutinio correspondía a esa jornada o a una anterior.
- **Solución implementada (`js/quiniela-service.js`, `js/jornadas_2.js`, `js/jornadas.js`)**:
  - **Detección y emparejamiento por fecha exacta**: `findTargetJornadaForResults(res)` analiza la fecha del escrutinio importado y localiza automáticamente la jornada del sistema cuya fecha oficial coincide.
  - **Selector dinámico en Vista Previa (Paso 2)**: La cabecera del modal de importación muestra a qué jornada corresponden los resultados e incluye un desplegable para reasignar la jornada de destino manualmente si el administrador lo requiere.
  - **Aviso visual de discrepancia**: Si la jornada visualizada difiere de la detectada, el sistema emite una alerta destacada (⚠️ *"Estabas viendo la Jornada X, pero los resultados coinciden con la fecha de la Jornada Y"*).

---

## 42. VISUALIZACIÓN EN VIVO DE PUNTUACIONES PARCIALES Y EFECTOS EN EL RANKING EN JORNADAS EN JUEGO
- **Regla de Negocio**: Durante el fin de semana, mientras una jornada está "En Juego" (partidos disputándose), la matriz histórica y la clasificación deben reflejar los **aciertos parciales** y el **impacto provisional** en el ranking general en tiempo real.
- **Indicadores de tendencia en celdas de socios**:
  - Se retiró el símbolo del rayo (⚡) por indicación del usuario.
  - En la celda de cada socio se muestran de forma nítida los aciertos parciales junto al indicador de posición provisional:
    - 🟢 **Flecha verde hacia arriba (▲)**: Si el socio sube puestos en la clasificación provisional.
    - 🔴 **Flecha roja hacia abajo (▼)**: Si el socio desciende puestos en la clasificación provisional.
    - 🔵 **Signo igual azul (=)**: Si el socio mantiene su posición en el ranking.
  - Mismo criterio aplicado tanto en la tarjeta desplegable detallada como en la celda individual de la tabla general.

---

## 43. BLOQUEO INQUEBRANTABLE DE MODIFICACIÓN DE PRONÓSTICOS TRAS INICIO DE JORNADA
- **Problema previo**: En una jornada en juego o una vez cerrada la recepción, era posible alterar signos de las quinielas desde el interfaz.
- **Regla oficial y candado (`js/pronosticos.js`)**:
  - Una vez que el último socio (19/19) ha rellenado su pronóstico, o la jornada pasa a estado "En Juego" / sellada, se activan los candados de edición:
    - Las botoneras 1-X-2 quedan bloqueadas (`disabled = true`, cursor bloqueado).
    - Los eventos táctiles y de clic quedan inhabilitados.
    - Se muestra la insignia oficial de **"🔒 Pronósticos Bloqueados - Jornada Iniciada"**, impidiendo cualquier alteración extemporánea de signos.

---

## 44. DESCARGA AUTOMÁTICA DE PRÓXIMAS JORNADAS OFICIALES Y FILTRO DE CALENDARIO REAL
- **Restricciones Oficiales de Calendario**:
  - **Regla Maula**: Todas las jornadas oficiales se disputan y computan en **domingo**.
  - **Estricto filtro de fechas futuras**: Solo se ofrecen jornadas cuya fecha oficial sea igual o posterior a la fecha actual (`candDate >= todayMidnight`). Se eliminaron completamente datos de jornadas pasadas (como la Jornada 9 del 27-09).
  - **Exclusividad de Boletos Oficiales Publicados por SELAE**:
    - Se prohíbe taxativamente inventar boletos o proyectar jornadas futuras basándose únicamente en el calendario de LaLiga, ya que Loterías y Apuestas del Estado es quien decide qué partidos entran en el boleto oficial y su orden exacto de casillas (1 al 15).
    - Las próximas jornadas solo se descargan e incorporan a medida que SELAE publica las convocatorias oficiales del boleto.
- **Automatización de Lunes por la Mañana**:
  - El sistema incorpora la comprobación programada matinal (mediante cron / GitHub Actions) para chequear la publicación de nuevos boletos oficiales por SELAE e incorporarlos a la plataforma sin necesidad de mantener la web abierta.

---

## 45. REGLA ESTRICTA DE NORMALIZACIÓN DE EQUIPOS FEMENINOS `(f)`
- **Problema previo**: Ciertos scrapers externos eliminaban la marca o letra "f" de equipos femeninos (ej. `Valencia F`, `Barcelona Fem`), convirtiéndolos erróneamente en masculinos y generando confusiones con las normas del PIG y la clasificación.
- **Solución y unificación (`functions/quinielaScraper.js`, `js/quiniela-service.js`, `js/utils.js`)**:
  - La importación aplica rigurosamente la regla oficial de la peña: **todo equipo femenino mantiene obligatoriamente el sufijo ` (f)`** (ej: `Valencia (f)`, `Real Madrid (f)`, `Barcelona (f)`, `Madrid CFF (f)`).
  - No se descartan partidos de fútbol femenino si están presentes en el boleto oficial de SELAE, integrándolos de forma fidedigna.

---

## 46. RETIRADA DEL BOTÓN FLOTANTE PUSH HERADIO Y OPACIDAD DE MODALES
- **Retirada de botón flotante**: A requerimiento del usuario, se eliminó el botón visual flotante `🔔 Push | Enviar a Heradio` (`.push-float-btn`) inyectado en `js/push-service.js`, preservando toda la infraestructura subyacente de Firebase Messaging y sincronización push en segundo plano.
- **Opacidad absoluta en modales de importación**:
  - Se eliminaron las clases translúcidas (`.glass-panel`) de `#modal-import-matches` y `#modal-import-results`.
  - Se fijó fondo 100% opaco y sólido (`#0b0f19` en Modo Oscuro, `#ffffff` en Modo Claro) con prioridad `z-index: 100080`, garantizando lectura limpia sin transparencias ni interferencias del fondo.

---

## 47. ARQUITECTURA MULTIFUENTE RESILIENTE DE CONSULTA Y RESPALDO (SCRAPING EN CASCADA)
- **Motivación y Principio de Resiliencia**:
  - Ninguna fuente en Internet es 100% infalible en todo momento (posibles caídas de servidor, cambios de maquetación HTML, retrasos de actualización o bloqueos de red).
  - Para garantizar máxima fiabilidad sin intervención manual, el sistema implementa un **mecanismo de iteración en cascada (fallback chain)**:
    - Se consulta la fuente de mayor rango (Rango 1).
    - Si falla (error HTTP, timeout, o datos incompletos con menos de 14-15 partidos), el error se captura limpiamente y se pasa de inmediato a la siguiente fuente (Rango 2), continuando hasta agotar la lista jerárquica.
    - Se registra en consola y en el objeto retornado la fuente exacta (`source`) que proveyó con éxito la información.

- **Jerarquía Oficial para RESULTADOS Y ESCRUTINIO (Ordenada de Mejor a Peor)**:
  1. 🥇 **El País Sorteos** (`https://servicios.elpais.com/sorteos/quiniela/`):
     - *Razón de rango 1*: Publica de forma casi instantánea al cierre de la jornada dominical los 15 signos oficiales y el desglose de premios con céntimos exactos (`€`), garantizando el escrutinio idéntico al oficial.
  2. 🥈 **RTVE Loterías** (`https://www.rtve.es/loterias/quiniela/`):
     - *Razón de rango 2*: Ente público estatal con alta disponibilidad, estructura HTML semántica limpia y nula presencia de bloqueos anti-scraping.
  3. 🥉 **SELAE API Oficial** (`https://www.loteriasyapuestas.es/servicios/buscadorSorteos?game_id=LAQU&celebrados=true`):
     - *Razón de rango 3*: API oficial directa en formato JSON de Loterías y Apuestas del Estado. Ofrece los datos auditados definitivos con desglose de categorías de 15 a 10 aciertos.
  4. 🎗️ **Eduardo Losilla / Quinielista** (`https://www.quinielista.es/`):
     - *Razón de rango 4*: Referencia histórica especializada de La Quiniela para cotejo y validaciones adicionales.

- **Jerarquía Oficial para PRÓXIMAS JORNADAS Y BOLETOS**:
  1. 🥇 **SELAE API Oficial** (`https://www.loteriasyapuestas.es/servicios/buscadorSorteos?game_id=LAQU&celebrados=false`):
     - *Razón de rango 1*: Convocatorias oficiales directas del Estado. Garantiza al 100% los partidos que integran el boleto y su posición exacta del 1 al 15 sin suposiciones.
  2. 🥈 **Eduardo Losilla / Quinielista** (`https://www.quinielista.es/`):
     - *Razón de rango 2*: Portal de referencia que publica convocatorias oficiales verificadas.

- **Descarte de CombinacionGanadora.com**:
  - Se descartó totalmente por no ser fiable: publica plantillas provisionales ficticias de filiales y categorías no oficiales para fechas futuras, lo que generaba errores deportivos graves.

- **Diseño de Interfaz: Disposición Vertical de Partidos**:
  - En las tarjetas y modales de importación (tanto de partidos como de resultados), los 15 partidos se visualizan estrictamente en **secuencia vertical continua (1 al 15 / P15)**, en una sola columna con desplazamiento vertical natural, facilitando la lectura secuencial del boleto.

- **Reglas Inmutables y Candados de Integridad de Datos**:
  1. ⛔ **CERO ESTIMACIONES O DATOS FICTICIOS**: Está tajantemente prohibido proyectar partidos o pronósticos basados en conjeturas o calendarios genéricos. Solo se aceptan boletos formalmente publicados por las fuentes oficiales.
  2. 📅 **REGLA DEL DOMINGO**: La Peña Maulas solo disputa jornadas de domingo (excluyendo sorteos exclusivamente intersemanales de Champions/Copa).
  3. ♀️ **REGLA DE EQUIPOS FEMENINOS `(f)`**: Todo equipo femenino mantiene obligatoriamente el sufijo ` (f)` tanto en la importación de partidos como en los resultados oficiales.

---

## 48. SIMPLIFICACIÓN MÓVIL, TELETIPO EN VIVO, MODO CLARO Y RADIOGRAFÍA (CASILLAS ORO/TRAMPA)

### A. Simplificación Integral en Móviles y Recuperación de Espacio Vertical
- **Menú y Teletipo Siempre Visibles**: El menú superior (`nav`) y el teletipo informativo permanecen anclados y visibles en todas las hojas tanto en PC como en móvil, permitiendo navegación inmediata en cualquier punto del scroll.
- **Tarjetas Resumen Compactas en Móvil**: En Clasificación, Pronósticos y Resumen, los 4 indicadores KPI superiores se unifican en móvil en una única tarjeta de 1 fila (`#kpi-mobile-summary`), liberando hasta un 40% de pantalla para el contenido principal.
- **Botonera de Vistas y Acciones**: Los controles secundarios de las pantallas se agrupan en un botón desplegable elegante («Vistas y Acciones») para maximizar la interactividad sin saturar visualmente.
- **Ajustes en Clasificación**:
  - Cambio de denominación: de *"Matriz Histórica"* a **"Desglose de Puntuaciones"**.
  - Subida de nivel del indicador ("8 jornadas jugadas") y abreviación a "TEMP. 2026-2027", eliminando chapas redundantes.
  - Podio en PC ordenado estrictamente de 1º a 3º con datos (aciertos, bonus y premios) un 100% más grandes.
- **Scroll Horizontal/Apaisado en Dashboard**: Corregido el bloqueo de desplazamiento vertical cuando el dispositivo móvil se orienta en horizontal (`overflow-y: auto`, eliminación de cerrojos rígidos de altura).

### B. Corrección de Tesorería y Resultados en Vivo en Teletipo
- **Caja Real Oficial Unificada**: Establecida por regla oficial como la suma exacta de las tarjetas del balance y desglose contable: `Saldos de socios (+694,71 €) + Premios temporada (+263,76 €) + Cuotas semanales (+212,10 €) + Penalizaciones (+29,90 €) − Sellados (183,75 €) = 1.016,72 €` con superávit de `+322,01 €` en todos los módulos, fallbacks, widgets y teletipo de noticias.
- **Eliminación del Parpadeo en Bote**: Se actualizaron los valores estáticos iniciales de `bote_2.html` a `1.016,72 €` / `+322,01 €`, sincronizando la carga instantánea sin saltos numéricos.
- **Partidos y Resultados Reales**: El teletipo detecta con precisión la jornada en curso/reciente mostrando marcadores y signos en bloques limpios de 5 partidos (ej. partidos 1-5, 6-10, 11-15).
- **Limpieza de Contenido**: Se suprimieron avisos de bromas ("echar a Emilio") o reglas teóricas, dando prioridad al podio general, líder, farolillo rojo y sellador de la semana.

### C. Adaptación de Botones e Indicadores en Modo Claro (`.light-theme`)
- **Dashboard**: Grandes botones Hero de acción (`Rellenar Quiniela`, `Ver Jornada Actual`, `Clasificación Actual`) con gradientes vibrantes y texto blanco protegido. Countdown con fondo crema suave y cifras legibles.
- **Socios**: Contenedor del selector de vista `[ Tabla | Fichas ]` adaptado a fondo claro cálido con contraste nítido en el botón inactivo; botones `Alta Socio` y `Modo Bajas` destacados con ribetes cromáticos nítidos.
- **Resultados**: Carrusel de jornadas (`#jornadas-pills-carousel`) y chips de estado convertidos a suaves píldoras pastel con tipografía de alto contraste (azul eléctrico para finalizadas, oro para en juego, esmeralda para pendientes).
- **Iconos de Información (`ℹ️`)**: Normalizados a botones sutiles azul cielo, retirando artefactos amarillos y deformaciones de relleno.
- **Quiniela de Dobles**: Botón de rellenar dobles con contraste contrastado y sub-botones individuales (`Dobles: Socio`) en suaves tarjetas violeta.

### D. Radiografía de Casillas: Efecto Oro Metálico y Glow Neón
- **Pastillas en Móvil**: Las pastillas `Casilla Oro` y `Casilla Trampa` se apilan verticalmente en móviles (`flex-col gap-2 w-full`) para evitar apelotonamiento, expandiendo su ancho para facilitar su lectura.
- **Chapa Metálica Lingote de Oro**: La pastilla `Casilla Oro` adopta la clase `.badge-gold-ingot`, con gradiente multicapa metálico idéntico al Tío Gilito y destello móvil reflectante (*shimmer*).
- **Glow en Casillas Estadísticas**: Las tarjetas de información de la parrilla (1 a 14) reciben resplandor luminoso (*Glow*):
  - `.casilla-card-gold`: Resplandor dorado cálido (`box-shadow: 0 0 20px rgba(245, 158, 11, 0.45)...`).
  - `.casilla-card-trap`: Resplandor carmesí de peligro (`box-shadow: 0 0 20px rgba(244, 63, 94, 0.45)...`).

---

---

## 49. AISLAMIENTO HISTÓRICO Y CONGELACIÓN INMUTABLE DE LA COLUMNA MAULA
- **Reactivación Oficial de la Columna Maula**:
  - Tras resolver discrepancias de sincronización en temporadas pasadas, se reactivó la Columna Maula como referencia comparativa para toda la peña.
- **Mecanismo de Congelación Inmutable**:
  - Los 15 signos de la Columna Maula para cada jornada quedan sellados y blindados en el histórico una vez que la jornada se da por disputada.
  - Esto garantiza que ningún recálculo en caliente, importación retroactiva o actualización de pesos estadísticos pueda alterar las predicciones históricas que la Columna Maula emitió en su momento.
- **Aislamiento por Jornada**:
  - Cada jornada almacena su snapshot propio de signos y aciertos dentro de `pronosticosExtra` en Firestore y en el archivo estático consolidado, asegurando perfecta trazabilidad en clasificaciones y estadísticas históricas.

---

## 50. HOJA DE CONTROL OFICIAL DEL TESORERO (RÉPLICA DIGITAL DE MARCELO)
- **Motivación y Arquitectura**:
  - El tesorero de la Peña (Marcelo Pérez) mantiene históricamente un libro de cálculo oficial en Excel con una estructura muy querida y comprensible para todos los socios: filas por socio con Bote Inicial, Sumas (cuotas semanales + penalizaciones), Restas (premios personales cobrados) y saldo neto, expandido por columnas semanales con los importes netos de cada jornada.
  - En la parte inferior, una sección de Liquidación detalla las vueltas acumuladas de la peña (*Bote Maula*), los premios oficiales cobrados por la peña (*Bote Premios*), el fondo común (*Superávit / Bote Común*) y la *Caja Real* total.
  - Se desarrolló la réplica web idéntica interactiva en `bote_2.html` (`#view-marcelo`) y `js/bote_2.js` (`renderHojaMarcelo`), calculada al vuelo en vivo con el motor oficial `BoteEngine`.
- **Estructura de Tabla Unificada**:
  - Para evitar desfases de scroll o descuadres de alineación entre la tabla de socios y la sección inferior de liquidación, ambas zonas se fusionaron en un único `<table>` con cabecera fija y múltiples bloques `<tbody>`. De este modo, cada columna de liquidación de jornada (J.1, J.2, etc.) coincide con precisión micrométrica vertical con las columnas de los socios superiores.
- **Columna BOTE Congelada y 100% Opaca (Sticky Column)**:
  - La columna fija `BOTE` (`.marcelo-totales-bote`) cuenta con posicionamiento adhesivo (`sticky left-[200px] z-20`) y fondos 100% sólidos opacos (`bg-slate-900` en socios y `bg-emerald-900` en totales en modo oscuro; `bg-slate-200` y `bg-emerald-800` en modo claro). Esto erradica por completo cualquier efecto de transparencia o solapamiento numérico al desplazarse horizontalmente por las jornadas.
- **Soporte Dual Riguroso (Modo Oscuro & Modo Claro)**:
  - En Modo Claro (`.light-theme`), se aplicaron reglas específicas en `css/light-theme.css`:
    - Fila de Totales Generales (Fila 22): fondo verde oscuro legible (`#064e3b`), texto en blanco nítido (`#ffffff`) y borde contrastado.
    - Celdas de Premios, Vueltas y Liquidación: fondos pastel contrastados (`#ecfdf5`, `#fffbeb`, `#eff6ff`) con texto tipográfico oscuro de alta legibilidad (`#0f172a`).
    - Tarjeta inferior *Total Caja Real*: degradado esmeralda suave, texto en verde oscuro institucional y badges perfectamente contrastados.
- **Selector de Jornada de Corte Histórico (`sel-marcelo-cutoff`)**:
  - Permite a cualquier socio o auditor seleccionar hasta qué jornada auditar (ej. «Hasta Jornada 5», «Hasta Jornada 10», etc.).
  - El motor recalcula instantáneamente todas las fórmulas, sumas, restas, botes, vueltas, premios cobrados y la Caja Real acumulada exactamente a como estaba al finalizar dicha jornada, mostrando un indicador de auditoría histórica.
- **Publicación Oficial y Desacople del Sandbox**:
  - Tras la validación exhaustiva, la Hoja de Marcelo se retiró de `sandbox_sellado.html` y se publicó de forma oficial en `bote_2.html` como una pestaña visible para todos los socios de la Peña Maulas (`#nav-tab-marcelo`).

---

## 51. SISTEMA DE AVISOS EMERGENTES IN-APP CONFIGURABLES EN ADMINISTRACIÓN
- **Módulo Controlador (`js/in-app-alerts.js`)**:
  - Sistema de modales emergentes no invasivos que se disparan de forma inteligente al iniciar sesión un socio o acceder al dashboard principal.
- **Mensajes Preconfigurados (Nivel A)**:
  1. ⚠️ **Aviso de Saldo Deudor / Bote Bajo**: Detecta si el saldo del socio es negativo o inferior a 5,00 € y le recuerda regularizar su aportación por Bizum.
  2. 📝 **Recordatorio de Quiniela Pendiente**: Notifica al socio si aún no ha enviado su pronóstico para la jornada próxima dentro del plazo límite.
  3. 👑 / ✍️ **Responsabilidad Semanal**: Avisa al socio si le corresponde la quiniela de dobles (ganador previo) o el sellado oficial en loterías.
- **Panel de Configuración en Administración (`administracion.html`)**:
  - Permite al administrador activar/desactivar individualmente cada aviso, editar el texto del mensaje dinámicamente y elegir su frecuencia de repetición (`siempre`, `una vez por sesión`, `una vez por semana`, `una sola vez`), persistiendo los ajustes en Firestore / localStorage.

---

## 52. FORMATEO NUMÉRICO UNIVERSAL EN ESPAÑOL (SEPARADOR DE MILES CON PUNTO)
- **Extensión de Prototipos Nativos (`js/utils.js`)**:
  - Implementación de `Number.prototype.toSpanishFormat(decimals = 2)` y `String.prototype.toSpanishFormat(decimals = 2)`:
    - Inserta puntos (`.`) como separadores de miles y coma (`,`) como separador decimal (ej. `1028.3` $\rightarrow$ `1.028,30 €`, `1235.55` $\rightarrow$ `1.235,55 €`, `-1250.5` $\rightarrow$ `-1.250,50 €`).
    - Manejo robusto de números negativos, números menores a 1.000 (sin puntos superfluos) y cantidades de precisión configurable (1 decimal para medias, 0 para enteros/porcentajes).
- **Actualización de Helpers Globales**:
  - `AppUtils.formatEuro(val)` y `AppUtils.formatNumberEs(val, decimals)` migrados al motor `toSpanishFormat`, expuestos en `window.formatEuro` y `window.formatNumberEs`.
- **Refactorización Masiva**:
  - Se sustituyeron más de 340 expresiones dispersas (`.toFixed(2).replace('.', ',')`) en todos los controladores: `bote_2.js`, `bote.js`, `dashboard_2.js`, `dashboard.js`, `socios_2.js`, `in-app-alerts.js`, `teletipo.js`, `telegram-service.js`, `sellado-service.js`, `resultados.js`, `resumen-temporada.js`, `pronosticos.js`, `pronosticos_2.html` y `sandbox_sellado.html`.
- **Inmunidad en Formularios**:
  - Los campos editables numéricos (`<input type="number">`) y las operaciones aritméticas de cálculo conservan el tipo `float`/número puro, aplicándose el formato español exclusivamente en capas de presentación visual e interfaces.

---

## 53. VELOCIDAD PAUSADA DEL TELETIPO Y CICLO DE SERVICE WORKER (v2.33)
- **Velocidad del Teletipo**:
  - Se incrementó la duración de la animación en `js/teletipo.js` para reducir la velocidad del ticker, permitiendo una lectura sosegada de los resultados, clasificaciones y noticias en dispositivos móviles y de escritorio.
- **Ciclo PWA de Caché**:
  - El Service Worker avanzó escalonadamente de `maulas-pwa-v2.27` a `maulas-pwa-v2.33`, forzando la renovación instantánea del App Shell en navegadores móviles (iOS Safari, Android Chrome).

---

## 54. SELECTOR DE MODO FÁCIL (ESENCIAL) VS MODO PRO (COMPLETO) [FASE BETA EVALUADOR]
- **Filosofía y Objetivo**:
  - Distinción entre dos perfiles de uso: el *Modo Pro* (experiencia 100% completa con todas las herramientas de auditoría, balances, matrices, exportaciones y administración) y el *Modo Fácil* (experiencia minimalista ultrarrápida para responder en 10 segundos a: *¿he rellenado?*, *¿debo dinero?* y *¿cómo voy en la clasificación?*).
- **Acceso Exclusivo en Fase Beta**:
  - El selector visual `[ ⚡ Fácil | 🚀 Pro ]` se inyecta en el menú superior (tanto en PC como en móvil) **únicamente** para el usuario evaluador (Fernando Lozano, ID 6) o mediante parámetros URL (`?eval=1`, `?modo=facil`). Para el resto de los socios, la interfaz permanece al 100% en Modo Pro sin alteraciones.
- **Controlador Global `AppUIMode` (`js/utils.js`)**:
  - Persiste la preferencia en `localStorage.getItem('maulas_ui_mode')` (`easy` vs `pro`).
  - Aplica o retira la clase global `.mode-easy` en `document.documentElement` y `document.body`.
  - Dispara el evento `maulas-ui-mode-changed` y gestiona la guarda de navegación para redirigir suavemente al dashboard si se intentan abrir páginas restringidas en Modo Fácil.
- **Reglas de Ocultación y Simplificación (`css/mode-easy.css`)**:
  - **Menú**: Se ocultan por completo los accesos a *Admin*, *Socios*, *Votaciones* y *Resumen*. El menú queda reducido a 4 accesos directos esenciales (*Inicio*, *Quiniela*, *Clasificación*, *Bote*).
  - **Dashboard**: Se oculta la sección secundaria `#details-extra-section` (cenas, radiografías, Maula Hero), los 3 pilares secundarios y el teletipo inferior. La tarjeta personal `#user-summary-card` y los botones de acción directa cobran protagonismo estelar.
  - **Bote**: Se ocultan las 5 pestañas de auditoría avanzada (*Matriz Cuadrante*, *Flujo de Caja*, *Dobles & Premios*, *Hoja Marcelo*, *Jornadas*), dejando la vista limpia de saldos y extractos de socios.
  - **Clasificación**: Se oculta la matriz histórica de 38 jornadas y gráficos de bump chart, mostrando únicamente el podio y la tabla general limpia de puntuaciones.
  - **Quiniela**: Se ocultan herramientas complejas de exportación SELAE y análisis laterales, permitiendo rellenar el boleto de 14 partidos + Pleno al 15 con máxima rapidez.
- **Soporte Dual en Modo Claro y Oscuro**:
  - Integrado en `css/light-theme.css` para garantizar armonía estética y contraste óptimo en ambos temas.

---

## 55. CONTROL DE VELOCIDAD Y TABLÓN DE ANUNCIOS DE SOCIOS EN EL TELETIPO (ADMINISTRACIÓN)
- **Velocidad Configurable de la Cinta (`admin_2.html`, `js/teletipo.js`, `js/dashboard_2.js`)**:
  - Selector de velocidad con 3 niveles: *Rápida* (duración 80s), *Normal* (120s) y *Pausada* (160s).
  - La velocidad se persiste en Firestore (`config/ticker_config.speed`) y en `localStorage` con sincronización en tiempo real a través de variables CSS (`--ticker-duration`).
- **Tablón de Anuncios de Socios en la Cinta de Noticias**:
  - Módulo en Administración que permite a cualquier socio conectado publicar anuncios o mensajes comunales en el teletipo general.
  - **Reglas de Negocio Estrictas**:
    * **Límite de Frecuencia**: Máximo **1 anuncio por socio y por semana** (verificado en base al histórico de publicaciones del socio en los últimos 7 días).
    * **Caducidad Automática**: Los anuncios tienen una vigencia máxima de **3 días (72 horas)** tras su publicación, desactivándose automáticamente una vez expirado el plazo.
    * **Ubicación en Primeras Posiciones**: Los anuncios de los socios se renderizan en las **primeras posiciones del teletipo** (posiciones preferentes #1, #2...) con badge identificativo `AVISO SOCIO` e iluminación ámbar, asegurando visibilidad inmediata al entrar a la web.
    * **Prioridad y Retención**: Si se añaden noticias del sistema o el carrusel supera las 35 noticias, los anuncios de socios se conservan en cabeza y son **los últimos en eliminarse**.
  - **Sincronización Bidireccional Total (`db-service.js`, `dashboard_2.js`, `teletipo.js`, `admin_2.html`)**:
    * Persistencia en Firestore (`anuncios_teletipo`) fusionada con `localStorage` (`maulas_anuncios_teletipo`) para evitar pérdidas ante latencias de red o modos sin conexión.
    * Los clics sobre los anuncios en la cinta redirigen directamente a la pestaña de administración (`admin_2.html?tab=teletipo`) para consultar y gestionar el tablón.

---

## 56. MATRIZ PANORÁMICA DE RESULTADOS DE TEMPORADA EN PANTALLA ÚNICA (RESULTADOS 2.0)
- **Visualización Global en PC (`jornadas_2.html`, `js/jornadas_2.js`)**:
  - Nueva vista de **Matriz Panorámica de Resultados** disponible en escritorio para el Modo Pro.
  - Muestra en una sola pantalla todos los partidos (P.01 al P.14) más el Pleno al 15 y el recuento de signos 1X2 por columna de jornada.
- **Enfoque Exclusivo en Jornadas Disputadas**:
  - Siguiendo los criterios de usabilidad de la peña, se eliminó el selector superfluo de *Jugadas vs Temporada Completa*, fijando la matriz para renderizar exclusivamente las jornadas oficiales que cuentan con al menos un resultado disputado.
- **Sistema de Tooltips Visuales Flotantes Dinámicos (`#matrix-panoramic-tooltip`)**:
  - Reemplazo absoluto de los tooltips nativos del navegador (`title`) por tarjetas flotantes emergentes estilizadas con la identidad visual corporativa de Las Maulas (`bg-slate-950/95`, `border-amber-500/80`, efecto glassmorphism y sombra 2xl).
  - Incluye badges cromáticos oficiales: **1 (Azul Cielo)**, **X (Ámbar)**, **2 (Rosa Rojizo)**, **Pleno al 15 (Púrpura)** y **Partido PIG (🐷)**, junto con los equipos contendientes y la llamada a la acción interactiva (*Haz clic para ver el boleto*).
  - Algoritmo de posicionamiento con *boundary checking* de los bordes del viewport y auto-ocultación en eventos de scroll o cambio de pestaña.
  - **Soporte Dual en Modo Claro (`css/light-theme.css`)**: Adaptación con fondo blanco cerámico, borde ámbar cálido (`#d97706`) y tipografías obsidian de alto contraste.

---

## 57. OPTIMIZACIÓN ERGONÓMICA DEL DASHBOARD 2.0 Y APERTURA GLOBAL DEL MODO FÁCIL PARA TODOS LOS USUARIOS
- **Apertura Universal del Modo Fácil**:
  - Se eliminó la restricción que limitaba el Modo Fácil a una cuenta de pruebas o parámetros URL.
  - El selector **⚡ Fácil / 🚀 Pro** se inyecta y está activo en la cabecera (escritorio y móvil) para **todos los socios y visitantes**.
  - **Modo Fácil por Defecto**: Si el usuario no ha seleccionado previamente una preferencia en `localStorage`, la aplicación arranca de forma nativa en **Modo Fácil** (`easy`), permitiendo conmutar a **Modo Pro** (`pro`) en cualquier momento con persistencia inmediata.
- **Ajuste Integral de Pantalla Única en Móvil (Cero Scroll Absoluto)**:
  - Configuración estricta de `100dvh` con `overflow-y: hidden` en `body.mode-easy` y contenedor flexible `#main-content` con distribución vertical `justify-between`, erradicando cualquier scroll y aprovechando el 100% del alto de la pantalla sin huecos vacíos.
- **Visibilidad Total de Caja Real y Bote Personal (`user-summary-card`)**:
  - Se desacopló la fila de tesorería (`#user-card-treasury-row`) eliminando la clase `truncate` que ocultaba la cifra de Caja Real.
  - Ahora se muestran de forma limpia, destacada e independiente: **💰 Caja: 1.037,17 €**, **👤 Mi Bote: [saldo] €** y el botón de acción táctil **[💰 Ver bote →]** sin solapamiento ni recorte en ningún dispositivo.
- **Corrección de Truncado en Estado de Quiniela ("Tu quiniela: Aún sin enviar")**:
  - Sustitución de concatenaciones redundantes por textos directos y concisos: *Tu quiniela: Aún sin enviar* y botón *Sellar →* (o *Tu quiniela: Enviada* y *Modificar →*), con padding optimizado y `white-space: nowrap`, eliminando los puntos suspensivos (`...`).
- **Ajuste de Cuenta Atrás y Fecha Límite sin Desbordamiento**:
  - En móviles, el reloj digital adapta el padding y tamaño de sus dígitos (`0.82rem`) y la fecha límite se compacta (`Jue 29/10 · 17h`), garantizando que la cuenta atrás y el límite queden perfectamente encuadrados dentro de los márgenes de la pantalla sin salirse por la derecha.
  - Se reubicó la chapa de `⚡ Modo Fácil` en la segunda fila móvil junto al reloj, permitiendo que el título de la jornada y las insignias de estado (*Próxima Jornada*, *Plazo Abierto*) convivan en una sola línea superior.
- **Eliminación de Textos Grises Diminutos**:
  - Todos los textos secundarios (subtítulos de dobles, sella, límites, envíos) se escalaron a `0.78rem - 0.82rem` (12-13px) en negrita (`font-bold`) con colores de alto contraste (`text-slate-200` / `text-slate-300` en modo oscuro y `text-slate-700` en modo claro).
- **Botones de Acción Inferiores**:
  - Los 3 botones (*Quiniela*, *Jornada*, *Clasificación*) se dimensionaron con mayor altura e iconos destacados (`1.25rem`), anclados en la base del viewport.

---

## 58. AUDITORÍA DEL BOTE: DINAMIZACIÓN DEL CÁLCULO OFICIAL DE CAJA REAL Y SEMÁFORO DE PARTIDAS
- **Sincronización Dinámica de la Línea de Cálculo (`bote_2.html`, `js/bote_2.js`)**:
  - Se asignaron identificadores individuales (`#calc-caja-saldos`, `#calc-caja-premios`, `#calc-caja-cuotas`, `#calc-caja-penalizaciones`, `#calc-caja-sellados`) a cada sumando de la fórmula de *Cálculo oficial de Caja Real*.
  - El método `renderSummaryCards()` enlaza en tiempo real los valores de la fórmula con los importes exactos calculados en las 5 tarjetas de desglose contable:
    * **Suma total saldos de socios**: `+689,11 €`
    * **Suma total premios temporada**: `+284,21 €`
    * **Suma total cuotas semanales**: `+269,60 €`
    * **Suma total de penalizaciones**: `+42,50 €`
    * **Suma total de sellados**: `− 248,25 €`
    * **Caja Real de la Peña**: `1.037,17 €` *(689,11 + 284,21 + 269,60 + 42,50 − 248,25 = 1.037,17 €)*.
- **Semáforo Cromático de Partidas**:
  - Todas las partidas que suman al fondo común se destacan en **verde esmeralda** (`text-emerald-400 font-mono font-bold` en modo oscuro y `#047857` en modo claro), mientras que el gasto real de sellado se mantiene en rojo (`text-rose-400` / `#be123c`).

---

## 59. CICLO DE CACHÉ PWA Y CONTROL DE INTEGRIDAD (v2.52)
- **Incremento Progresivo de Versiones**:
  - La versión de caché de la PWA avanzó escalonadamente desde `maulas-pwa-v2.34` hasta `maulas-pwa-v2.53` en `service-worker.js`.
  - Fuerza la invalidación inmediata de recursos obsoletos en los clientes PWA instalados en iOS y Android, asegurando la entrega instantánea de los nuevos estilos ergonómicos y controladores de datos.

---

## 60. REGLAMENTO DE QUINIELA DE DOBLES: RESTRICCIÓN ESTRICTA A LA PRÓXIMA JORNADA INMEDIATA
- **Problema detectado**:
  - Cuando se publicaban de forma anticipada dos o más jornadas futuras no disputadas (por ejemplo, J17 y J18), el motor de elegibilidad `checkEligibility()` evaluaba los resultados de la última jornada completada (J16) para todas las jornadas futuras.
  - Esto provocaba que los ganadores y premiados en dobles de J16 (Samu y Rafa) apareciesen erróneamente marcados con estrella (★) y con permisos para cumplimentar la Quiniela de Dobles en ambas jornadas venideras simultáneamente.
- **Principio Reglamentario Aplicado**:
  - La Quiniela de Dobles es un privilegio y responsabilidad semanal que **únicamente se puede cumplimentar y asignar para la próxima jornada inmediata a disputarse** (`getNextJornadaToPlay()`).
  - Para cualquier jornada futura posterior a la próxima inmediata, la asignación de dobles permanece en estado pendiente (`future_not_immediate`), dado que dependerá inexorablemente de los resultados y desempates de la jornada intermedia previa una vez se dispute.
- **Implementación Técnica**:
  - `js/pronosticos.js` (`checkEligibility`): Si la jornada no está finalizada y no coincide con la próxima inmediata (`!isImmediateNext`), retorna inmediatamente `{ eligible: false, reason: 'future_not_immediate' }` (salvo en Modo Corrección para administradores).
  - `pronosticos_2.html` (`window.getEligibleDoublesMembers`): Retorna lista vacía `[]` para cualquier jornada no disputada posterior a la próxima inmediata, eliminando la estrella (★), ocultando los avisos amarillos y bloqueando la pestaña de dobles en el modal de edición.
  - `pronosticos_2.html` (`window.openEditorForDoubles` y `saveDoubles`): Protección perimetral con alerta informativa al usuario si intenta acceder o guardar dobles para jornadas futuras más allá de la próxima inmediata.
  - `updateKPIsCustom()`: En jornadas futuras posteriores, el KPI de dobles muestra *"Responsable: Se asignará tras disputarse la J(N-1)"* y deshabilita el botón de rellenado con aviso informativo.

---

## 61. REDISTRIBUCIÓN VERTICAL Y ERGONOMÍA DEL MODO FÁCIL MÓVIL EN DASHBOARD
- **Unificación y Fijación en 1 Línea del Indicador de Modo Fácil**:
  - Se eliminó la etiqueta duplicada oculta en la fila del temporizador y se reubicó la pastilla `⚡ MODO FÁCIL` alineada a la derecha en la fila superior (`Jornada 18`), aplicando `white-space: nowrap !important` y `line-height: 1` para impedir que el texto salte de línea o se deforme como un círculo aplastado.
- **Corrección del Botón 'Ver Bote'**:
  - Se suprimió el emoji redundante `💰` del botón (`Ver bote →`) y se calibraron las dimensiones tipográficas y espaciados flex (`gap: 0.25rem`, padding `0.25rem 0.5rem`, `font-size: 0.75rem`), garantizando que `💰 Caja`, `👤 Mi Bote` y el botón se muestren íntegros sin ningún recorte tipográfico (`Ver b`).
- **Aprovechamiento Integral y Redistribución del Espacio Vertical**:
  - Se retiró el `margin-top: auto` que aislaba la botonera inferior y empujaba el contenido hacia arriba dejando un hueco negro de más de 150px.
  - Se configuró `#live-jornada-banner` y sus tarjetas internas (`#hero-pillars-grid`, `#user-summary-card`) con `flex: 1 1 auto` y distribución equilibrada (`justify-content: space-between`), dotando a las tarjetas y filas de holgura visual y confort de lectura en una única pantalla (`100dvh`) con cero scroll.

---


## 62. PERFECCIONAMIENTO INTEGRAL DEL MODO FÁCIL MÓVIL EN PANTALLA ÚNICA (v2.53)
- **Reorganización Anti-Solape de la Cabecera de Jornada (`dashboard_2.html`)**:
  - En resoluciones móviles estrechas (<400px), convivir `⚽ Jornada 18`, `[PRÓXIMA JORNADA]`, `[🟢 Plazo Abierto]` y `[⚡ MODO FÁCIL]` en la primera fila horizontal provocaba colisión y solapamiento entre insignias.
  - Se estructuró la cabecera en dos filas funcionales y limpias:
    * **Fila 1**: Identificación de Jornada (`⚽ Jornada 18`), etiqueta de estado (`PRÓXIMA JORNADA`) a la izquierda y selector/píldora (`⚡ Modo Fácil`) anclado a la derecha con margen suficiente.
    * **Fila 2**: Temporizador de cuenta atrás digital (`dd:hh:mm:ss`) a la izquierda, acompañado del semáforo de plazo (`[🟢 Plazo Abierto]`) y fecha/hora límite (`Límite: Jueves 17:00h`) a la derecha, agrupando cronología y plazos de forma natural y sin colisiones.
- **Barra de Navegación Inferior Simétrica de 5 Accesos Esenciales (`css/mode-easy.css`)**:
  - El script `initFernandoSandbox` inyectaba botones suplementarios (`Sandbox`, `Maula Hero`) en la barra inferior para ciertos roles, provocando desbordamiento horizontal y recorte tipográfico (`[M...`) en el extremo derecho.
  - En Modo Fácil móvil, se aplican reglas estrictas de visibilidad (`display: none !important` para accesos avanzados) y distribución flexible equilibrada (`flex: 1 1 0` con `justify-content: space-between`), presentando con holgura los 5 accesos esenciales de la Peña: *Inicio, Bote, Resultados, Quiniela y Clasificación*.
- **Cohesión Vertical Uniforme de Tarjetas sin Huecos Vaciados (`css/mode-easy.css`)**:
  - Se calibraron los contenedores flexibles `#hero-pillars-grid` y `#user-summary-card` con `justify-content: space-evenly !important` y `gap: 0.35rem`, evitando separaciones desproporcionadas entre filas de datos del socio y garantizando un layout armónico en pantalla única sin ningún tipo de scroll (`100dvh`).

---

## 63. REUBICACIÓN DEL BOTÓN 'VER BOTE' EN LÍNEA PROPIA EN MODO FÁCIL MÓVIL (v2.54)
- **Bajada a segunda línea independiente (css/mode-easy.css)**:
  - En la tarjeta del socio (user-summary-card) dentro de Modo Fácil en móvil (max-width: 767px), la fila de tesorería (#user-card-treasury-row) contenía en una sola línea 💰 Caja, 👤 Mi Bote y el botón destacado Ver bote →, provocando compresión horizontal.
  - Se aplicó lex-wrap: wrap !important a #user-card-treasury-row y se expandió el botón .btn-destacado-bote / #user-card-bote-link a width: 100% !important con justify-content: center !important, de modo que:
    * **Línea superior**: Muestra 💰 Caja: [cantidad] a la izquierda y 👤 Mi Bote: [cantidad] a la derecha con holgura y separación óptima.
    * **Línea inferior**: Muestra el botón destacado Ver bote → en su propia fila completa, centrado y con ergonomía táctil idónea sin provocar desbordamientos ni scroll vertical.

---

## 64. CORRECCIÓN Y ACTUALIZACIÓN INTELIGENTE DEL BOT DE ANÁLISIS DE MUNDO DEPORTIVO (v2.55)
- **Diagnóstico del bloqueo de caché en el bot (`scripts/fetch_md_analysis.js`)**:
  - El bot de Mundo Deportivo comprobaba si el fichero `analisis_mundodeportivo.json` existía con `available: true` sin comparar la jornada ni la fecha de actualización, lo que causaba que las llamadas periódicas de GitHub Actions omitieran indefinidamente la descarga pensando que la tarea estaba completada para siempre (quedando congelado en la Jornada 16).
- **Lógica de caché dinámica y expiración inteligente**:
  - Se reestructuró `scripts/fetch_md_analysis.js` para precargar primero el catálogo de próximas jornadas de la Peña Maulas y determinar la próxima jornada oficial dominical vigente.
  - La caché sólo se preserva si:
    1. Coincide exactamente con el número de jornada objetivo vigente.
    2. Tiene una antigüedad menor a 12 horas (permitiendo refrescar cambios de cuotas/porcentajes durante la semana).
  - Si la jornada en caché es anterior a la que toca disputar, o si supera las 12 horas, el bot fuerza la descarga automáticamente sin necesidad de intervención manual.
- **Sincronización de la Jornada 18**:
  - Se ejecutó el scraper importando con éxito los 15 partidos coincidentes de la Jornada 18, sus recomendaciones, porcentajes y clasificaciones de 1ª (20 equipos) y 2ª División (22 equipos).
- **Clarificación de la interfaz y feedback (`jornadas_2.html`, `js/jornadas_2.js`)**:
  - En el modal de importación, el botón de refresco ahora reporta explícitamente el número de jornada sincronizada (`✅ Datos de la Jornada [N] sincronizados con éxito`), aportando transparencia al usuario sobre la versión cargada.

---

## 65. ARQUITECTURA DEL RECORDATORIO SEMANAL DE TELEGRAM Y ERRADICACIÓN DE ENVÍOS MASIVOS DESDE CLIENTE (v2.57)
- **Problema de Envíos Masivos (Spam de más de 25 mensajes)**:
  - En versiones previas, `js/utils.js` ejecutaba un `setTimeout` de 3 segundos que invocaba `window.TelegramService.checkThursdayReminder()` cada vez que cualquier visitante o socio entraba a la web.
  - Al ingresar un socio ordinario un jueves por la tarde, el bot de Telegram despachaba el mensaje correctamente usando la API HTTP pública.
  - Sin embargo, la persistencia de la marca `thursdayReminderSent: true` en Firestore fallaba silenciosamente debido a que los socios normales carecen de permisos de escritura en la colección `jornadas`.
  - En consecuencia, en la base de datos la jornada permanecía con `thursdayReminderSent: false`, provocando que cada nueva visita o recarga disparase otro mensaje a Telegram.
  - Adicionalmente, el selector de jornada buscaba en el array de jornadas devuelto por Firestore sin ordenar y con un margen amplio de 6 días, lo que provocaba que se seleccionara erróneamente la Jornada 21 (miércoles siguiente) antes que la Jornada 20 (domingo inmediato).
- **Solución y Reestructuración Integral**:
  - **Desacoplamiento y Neutralización en el Cliente (`js/telegram-service.js`, `js/utils.js`)**:
    * Se eliminó el `setTimeout` de invocación en `js/utils.js`.
    * La función `checkThursdayReminder()` en `js/telegram-service.js` quedó neutralizada permanentemente (`return;` inmediato). Los clientes web tienen terminantemente prohibido disparar recordatorios grupales programados.
  - **Centralización en Cron Servidor Oficial (`scripts/thursday_reminder_cron.js`, `.github/workflows/thursday_reminder.yml`)**:
    * El recordatorio de Telegram de los jueves a las 16:30 se despacha de forma exclusiva y centralizada desde GitHub Actions mediante Node.js con Service Account de Firebase (`FIREBASE_SERVICE_ACCOUNT`).
    * Comprobación estricta de deduplicación en `push_log` (`type: 'telegram_thursday_reminder'`) y actualización atómica de `thursdayReminderSent: true` y `thursdayReminderDate: todayMadridStr` en el documento oficial de la jornada en Firestore.
    * Algoritmo de selección cronológica exacta: ordena las jornadas activas de la temporada ascendentemente y selecciona la **primera jornada pendiente de disputarse** (`isFinished(j) === false`, es decir, con menos de 14 resultados oficiales disputados).
    * Detección automática de PIG (`hasPigMatch`): si la jornada objetivo cuenta con partido PIG, añade la advertencia específica correspondiente.
  - **Ciclo de Caché PWA y Cache-Busting Universal (`service-worker.js`)**:
    * Salto de versión de Service Worker a `maulas-pwa-v2.57` para forzar la purga de cachés antiguas.
    * Estrategia de recarga directa desde red (`cache: 'reload'`) para scripts críticos (`utils.js`, `telegram-service.js`).
    * Incorporación de parámetros de versión (`?v=20261105c`) en los archivos HTML del proyecto para evitar lecturas de copias locales obsoletas.
    * Ejecución preventiva en Firestore marcando `thursdayReminderSent: true` en todas las jornadas activas para bloquear clientes antiguos con caché persistente.

---

## 66. CONTROL OBLIGATORIO Y ADVERTENCIAS AL SALIR O GRABAR EL PARTIDO DE INTERÉS GENERAL (PIG)
- **Principio Reglamentario**:
  - En cualquier jornada que cuente con un Partido de Interés General (PIG 🐷: enfrentamiento directo entre Real Madrid, FC Barcelona o Atlético de Madrid), el pronóstico para dicho partido es de **cumplimentación obligatoria** para todos los socios de la peña antes del cierre del plazo.
- **Implementación Técnica (`js/pronosticos.js`, `pronosticos_2.html`, `css/light-theme.css`)**:
  - **Detección Centralizada (`getPigMatchInfo` e `isPigFilledForCurrentBoleto`)**:
    * `getPigMatchInfo(jornada)`: examina la jornada e identifica el partido PIG ordinal o de Pleno al 15 (`idx === 14`).
    * `isPigFilledForCurrentBoleto(jornada)`: evalúa en tiempo real si el socio actual tiene marcado un signo válido para el PIG, contrastando tanto el DOM del formulario activo como los pronósticos guardados en Firestore.
  - **Bloqueo y Advertencia al Grabar (`saveForecast` y `saveDoubles`)**:
    * Si la jornada tiene PIG y el socio intenta pulsar *Guardar Pronóstico Base* o *Guardar Quiniela de Dobles* sin haber rellenado el PIG, la acción se detiene y se muestra un mensaje bloqueante:
      `⚠️ ¡ATENCIÓN! Esta jornada incluye Partido de Interés General (PIG 🐷: [Equipo Local] vs [Equipo Visitante]) y no lo has rellenado. Recuerda que tienes que rellenar el PIG antes de grabar tu quiniela.`
  - **Control al Salir del Boleto (`window.closeEditorModal`, `selJornada`, `selMember`, enlaces salientes)**:
    * En el modal de edición de boleto (`pronosticos_2.html`), al pulsar el botón *Cerrar*, el aspa `✕` o el fondo si el PIG no está relleno, `window.closeEditorModal` intercepta la salida y advierte con confirmación interactiva:
      `⚠️ ¡ATENCIÓN! Esta jornada incluye Partido de Interés General (PIG 🐷: [Equipos]) y aún NO lo has rellenado. Recuerda que tienes que rellenar el PIG. ¿Deseas salir del boleto de todos modos sin rellenar el PIG?`
    * Si el socio cancela, permanece en el boleto para completarlo. Si confirma su salida, se emite un aviso toast de advertencia.
    * Igualmente, si el socio cambia de jornada o de socio en los desplegables o pulsa un enlace de navegación del menú teniendo el boleto abierto con PIG incompleto, se dispara el recordatorio preventivo.
  - **Banner Visual en el Editor y Soporte Dual (`#modal-editor-pig-banner`)**:
    * En la cabecera del editor de quiniela se despliega una barra identificativa animada (`🐷 Partido de Interés General... ¡Es obligatorio rellenarlo!`).
    * Diseñada y adaptada con soporte dual idóneo: frambuesa y rosa pastel en Modo Claro (`css/light-theme.css`) y fucsia translúcido en Modo Oscuro.

---

## 67. CALIBRACIÓN MILIMÉTRICA DE MARCAS 'X' EN AYUDA AL SELLADO DE REDUCIDAS
- **Regla y Diagnóstico**:
  - En la vista de Ayuda de Sellado (`pronosticos_2.html` / `pronosticos.html`), sobre las imágenes oficiales del boleto físico (`IMAGENES/reducidas.png`) y de la interfaz web oficial de SELAE (`IMAGENES/imagenes_reducidas_interfaz_1416b371.jpg`), se superponen marcas 'X' cian para indicar al socio sellador exactamente qué casillas marcar.
  - Las marcas previas se encontraban desalineadas tanto por coordenadas como por el tamaño fijo en píxeles (`15px × 15px`) que desbordaba las casillas reales (~7px de ancho en vista de doble columna en PC).
- **Implementación Técnica (`js/pronosticos.js`, `pronosticos_2.html`, `pronosticos.html`, `css/light-theme.css`)**:
  - **Dimensionamiento Proporcional Exacto (`.help-mark-x`)**:
    * Cada marca se dimensiona en porcentaje relativo al contenedor de la imagen (`width: 1.65%; height: 3.15%; font-size: clamp(6px, 0.7vw, 10px)`), coincidiendo exactamente con el ancho y alto de los recuadros rojos impresos en ambas imágenes en cualquier resolución (PC, tablet o móvil) sin solaparse con las casillas vecinas.
  - **Boleto Físico de Reducidas (`IMAGENES/reducidas.png` · 1930 × 1236 px)**:
    * Columnas de pronósticos medidas sobre los bordes rojos reales: `c1: 31.31%`, `cX: 33.59%`, `c2: 35.88%`.
    * Matriz de alturas por partido (1 a 14): `physRowsY = [26.05, 30.83, 35.64, 40.39, 45.19, 49.94, 54.75, 59.53, 64.32, 69.09, 73.87, 78.64, 83.43, 88.23]`.
    * Columna `COMBINACIONES -> DOBLES`: `cD = 42.75%` (marca casilla 7 en `physRowsY[6] = 54.75%`).
    * Columna `REDUCCIONES` (casillas 1 a 14 de partidos con doble): `cRed = 51.89%`, alineada fila a fila con `physRowsY`.
    * Pleno al 15: Equipo 1 (`y = 88.35%`) y Equipo 2 (`y = 93.12%`) con columnas 0, 1, 2, M (`17.67%, 19.97%, 22.27%, 24.56%`).
  - **Interfaz Digital Web (`IMAGENES/imagenes_reducidas_interfaz_1416b371.jpg` · 806 × 573 px)**:
    * Columnas de pronósticos: `c1: 30.15%`, `cX: 32.13%`, `c2: 34.12%`.
    * Alturas exactas por partido (1 a 14): `digRowsY = [18.24, 21.90, 25.57, 29.23, 32.90, 36.56, 40.23, 43.89, 47.56, 51.22, 54.89, 58.55, 62.22, 65.88]`.
    * Columna `COMBINACIONES -> DOBLES`: `cD = 40.32%` (marca casilla 7 en `digRowsY[6] = 40.23%`).
    * Columna `PART. EN SISTEMA` (partidos con doble): `sX = 56.45%`.
    * Pleno al 15 digital: `p15Y = 74.96%` (Equipo 1: `31.02%, 33.13%, 35.24%, 37.34%`; Equipo 2: `54.47%, 56.58%, 58.68%, 60.79%`).
  - **Soporte Dual Modo Claro / Modo Oscuro**:
    * Clase `.help-mark-x` adaptada en `css/light-theme.css` con contraste azul cielo sobre fondo claro (`#0369a1`, borde `#0284c7`, fondo `rgba(224, 242, 254, 0.9)`), manteniendo cyan vibrante con fondo azul marino en Modo Oscuro.

---

## 68. POLÍTICA DE EXPIRACIÓN Y CADUCIDAD DE ANUNCIOS EN EL TELETIPO (MÁXIMO 5 DÍAS)
- **Regla de Negocio**:
  - Ningún anuncio, aviso o noticia del teletipo (`news-ticker-bar`) puede permanecer visible más de cinco (5) días.
  - Al cumplirse 5 días desde su creación (`createdAt`), el anuncio debe ser sustituido por otro nuevo o retirarse automáticamente si no hay noticias vigentes.
  - **Protocolo de Anuncios por Cambios**: NO anunciar modificaciones técnicas o mejoras en el teletipo de forma automática. Para cada cambio o novedad realizada en la web, el asistente preguntará al usuario si desea anunciarlo en el teletipo. Si el usuario no responde a la pregunta, se asume que NO se debe anunciar. Las noticias de resultados oficiales, marcadores en vivo, aciertos, líderes, podio, farolillo, botes y datos derivados de la web se publican de forma automática.
- **Implementación Técnica (`js/teletipo.js`, `js/dashboard_2.js`)**:
  - **Filtro de Antigüedad Estricto (`MAX_ANUNCIO_AGE_MS = 5 * 24 * 60 * 60 * 1000`)**:
    * En `js/teletipo.js` y `js/dashboard_2.js`, la lista de anuncios activos de socios (`activeSocioAnnouncements`) evalúa en tiempo real:
      `if (a.createdAt && (now - a.createdAt) > MAX_ANUNCIO_AGE_MS) return false;`
      `if (a.expiresAt && a.expiresAt <= now) return false;`
    * Si el anuncio supera los 5 días de antigüedad, queda excluido de la visualización y no se renderiza en la cinta.
  - **Purga de Anuncios Estáticos Obsoletos**:
    * Se eliminaron todos los avisos hardcodeados antiguos de semanas y meses anteriores (anuncios de versiones v2.54, resultados de jornadas 16 y 18, estrenos de juegos y balances antiguos).
    * El teletipo queda reservado a:
      1. Avisos de socios vigentes (<= 5 días de antigüedad).
      2. Avisos de novedades de la web expresamente autorizados por el administrador en el array `webNews` (como el aviso `ayuda-sellado-marcas-20261105` de las marcas X sobre los boletos de ayuda de sellado), los cuales se filtran automáticamente por antigüedad máxima de 5 días tanto desde `createdAt` como desde su primera visualización en `localStorage` (`maulas_news_first_seen`).
      3. Datos y métricas en tiempo real de la competición (jornada en juego/próxima, marcadores en directo, podio general, líder, sellador, caja real, alerta PIG, límite de sellado, envíos y premios acumulados).

---

## 69. ELIMINACIÓN DE JORNADAS NO DISPUTADAS Y LIMPIEZA DE PRONÓSTICOS ASOCIADOS (JORNADA 21)
- **Regla de Negocio**:
  - La Peña Maulas compite únicamente en las jornadas oficiales de fin de semana estipuladas por el calendario de la peña. Las jornadas intersemanales o extraordinarias (como la Jornada 21 del 11/11/2026 de Segunda División / Liga F) que puedan ser autogeneradas por scrapers o APIs externas no forman parte de la competición oficial de la peña y deben ser eliminadas del sistema.
  - Al suprimir una jornada no disputada, deben eliminarse atómicamente todos los pronósticos base (`pronosticos`) y quinielas de dobles (`pronosticos_extra`) que algún socio haya podido rellenar anticipadamente para dicha jornada, evitando distorsiones en balances, sellados, clasificaciones o recordatorios automáticos.
- **Implementación Técnica**:
  - **Eliminación en Firestore**:
    * Jornada suprimida: documento `jornadas/Qupnz0oxG4D5UAQCfbBN` (Jornada 21, temporada 2026-2027, fecha 11/11/2026).
    * Pronósticos suprimidos: documentos `pronosticos/1794187516651_2` (Socio 2) y `pronosticos/1794187516651_3` (Socio 3).
  - **Sincronización de Caché Local**:
    * Depurado el archivo `datos_auxiliares/proximas_jornadas_cache.json` para retirar la entrada de la Jornada 21 y evitar que procesos auxiliares vuelvan a cargarla como jornada próxima activa.

---

## 70. BLINDAJE DE IMPORTACIÓN DE JORNADAS: REGLA DEL DOMINGO Y REGLA DE PRIMERA DIVISIÓN
- **Regla de Negocio**:
  - La Peña Maulas compite **exclusivamente** en jornadas de La Quiniela que cumplan dos condiciones obligatorias e irrenunciables:
    1. **Regla del Domingo**: La jornada debe disputarse en fin de semana con fecha oficial de cierre en **Domingo** (`getDay() === 0`). Se descartan expresamente todas las jornadas intersemanales (martes, miércoles, jueves) de Copa del Rey, Champions League, Europa League, etc.
    2. **Regla de Primera División**: La jornada debe pertenecer a la competición principal española (**LaLiga EA Sports 2026-2027**). Debe contener al menos **5 equipos** oficiales de 1ª División en los 15 partidos del boleto. Se descartan automáticamente jornadas compuestas exclusivamente por Segunda División, Liga Femenina (Liga F), filiales/reservas (B) o parones internacionales de selecciones (Nations League/clasificatorios) sin Primera División.
- **Causa Raíz Diagnosticada**:
  - El auto-importador desatendido (`scripts/auto_import_quiniela.js` en GitHub Actions) y el scraper (`functions/quinielaScraper.js`) consultaban fuentes oficiales (SELAE / Eduardo Losilla) incorporando a Firestore cualquier sorteo venidero sin validar si era domingo ni verificar la presencia de Primera División.
  - La función `AppUtils.isLaLigaTeam(name)` realizaba una coincidencia laxa por subcadenas (`includes`), provocando falsos positivos con equipos de Liga Femenina (ej: "Sevilla (f)", "Levante (f)", "Athletic Club (f)") y filiales ("Real Sociedad B"), permitiendo que jornadas como la J.21 (11/11/2026, Segunda + Liga F) o J.22 (15/11/2026, Nations League) fueran clasificadas erróneamente como válidas.
  - La tabla `KNOWN_DATES` en `js/quiniela-service.js` contenía fechas de miércoles (15, 17, 19, 21) y asignaba la Jornada 23 al miércoles 18/11/2026 en lugar del domingo 22/11/2026.
- **Implementación y Blindaje Técnico**:
  - **Limpieza de Base de Datos (Firestore)**:
    * Se eliminaron los 4 documentos erróneos generados por importaciones desatendidas: J.17 (Copa del Rey, 28/10), J.19 (Champions League, 04/11), J.21 (Segunda/Liga F, 11/11) y J.22 (Nations League, 15/11).
    * Se auditó que 0 socios habían enviado pronósticos en dichos documentos.
  - **Actualización de `js/utils.js`**:
    * `isLaLigaTeam(name)`: Excluye de inmediato cualquier equipo con marcadores femeninos (`(f)`, `(fem)`, `femenin`, `women`) o filiales (`(b)`, `filial`, `promesas`, `fortuna`, `\b[b]\b`). Valida con límites de palabra (`\b` / regex) los 20 clubes de Primera División 2026-2027 (incluidos los ascendidos Racing Santander, RC Deportivo y Málaga CF; y excluyendo los descendidos Girona, Mallorca, Oviedo, etc.).
    * `hasPrimeraTeams(matches, minCount = 5)`: Helper centralizado que cuenta y valida presencia mínima de 1ª División.
    * `isSundayDate(dateInput)`: Parseo flexible y verificación estricta de `getDay() === 0`.
    * Soporte universal: exportado tanto para cliente web (`window.AppUtils`) como para entornos Node.js (`module.exports = { AppUtils }`).
  - **Blindaje en Scrapers y Servicios (`functions/quinielaScraper.js`, `js/quiniela-service.js`, `scripts/auto_import_quiniela.js`)**:
    * En `quinielaScraper.js` (`fetchUpcomingQuinielaJornadas`), cualquier jornada de SELAE o Losilla que no sea domingo o no sume >= 5 equipos de 1ª División queda descartada con log explicativo antes de entrar en la lista candidata.
    * En `quiniela-service.js` (`fetchUpcomingFromEduardoLosilla`), se corrigió la fecha oficial de la J.23 al domingo **22/11/2026**, se eliminaron fechas intersemanales y se añadió el doble filtro dominical y de 1ª División.
    * En `auto_import_quiniela.js`, se añadió una barrera defensiva adicional previa a `newDocRef.set(...)` en Firestore que aborta cualquier inserción de jornadas no dominicales o sin 1ª División.
  - **Sincronización de Caché (`datos_auxiliares/proximas_jornadas_cache.json`)**:
    * Actualizado el archivo local con las únicas 4 jornadas oficiales válidas: J.16 (25/10/2026), J.18 (01/11/2026), J.20 (08/11/2026) y J.23 (22/11/2026).

---

## 71. RESOLUCIÓN DE HORARIO DE CIERRE Y DETECCIÓN DE JORNADAS EN SCRAPER DE MUNDO DEPORTIVO (JORNADA 25)
- **Regla de Negocio**:
  - Los análisis tácticos, porcentajes 1X2 y recomendaciones de partidos extraídos de Mundo Deportivo deben corresponder estrictamente a la jornada oficial de fin de semana (LaLiga EA Sports) de la Peña Maulas.
  - El sistema no debe confundir los horarios de cierre de otros juegos (como El Quinigol o La Primitiva) con los de La Quiniela.
  - Cuando el usuario acceda al modal o pulse el botón de sincronización/importación de datos de Mundo Deportivo en la web, el sistema debe refrescar la información inmediatamente mostrando los 15 partidos coincidentes y las recomendaciones actualizadas.
- **Causa Raíz Diagnosticada**:
  1. En `scripts/fetch_md_analysis.js`, la expresión regular `/Horario CIERRE\s*>\s*([^<]+)/i` capturaba el cierre de la sección de **El Quinigol** (`Martes 01 (01:00)`) en lugar del cierre de **La Quiniela** (`Sábado 28 (12:30)-DNP1X2 / (13:00)-Particulares`). Al encontrar la palabra "Martes", marcaba erróneamente `isMidweek: true` y `available: false`, bloqueando la visualización de la Jornada 25.
  2. El catálogo local `datos_auxiliares/proximas_jornadas_cache.json` contenía jornadas hasta la J.23 (22/11/2026), ya vencidas en la fecha actual (25/11/2026). Al no encontrar jornadas futuras en la caché local, el validador no encontraba la Jornada 25 (29/11/2026) y reportaba 0/15 partidos coincidentes.
- **Implementación y Correcciones Técnicas**:
  - **Ajuste del Selector de Cierre (`scripts/fetch_md_analysis.js`)**:
    * Se implementó un selector específico para la cabecera de La Quiniela (`LA QUINIELA COMBINACIONES DESTACADAS`), aislando su horario de cierre oficial (`Sábado 28 12:30/13:00`) y descartando secciones de otros sorteos.
    * Se incorporó una comprobación defensiva analizando los días de juego de los 15 partidos analizados: si los partidos se juegan en sábado y domingo, se garantiza que `isMidweek` sea `false`.
  - **Resolución Dinámica de Próximas Jornadas (`scripts/fetch_md_analysis.js`, `js/quiniela-service.js`)**:
    * Si la caché local no cuenta con jornadas futuras vigentes, el bot consulta automáticamente a Eduardo Losilla en vivo para regenerar la lista de próximas jornadas dominicales válidas (incluyendo J.25 y J.27).
    * Incorporada la Jornada 25 en `QuinielaService.BUILTIN_UPCOMING_JORNADAS`.
  - **Sincronización Multicapa y Raspado en Vivo al Pulsar el Botón (`js/utils.js`, `js/jornadas_2.js`, `js/pronosticos.js`, `sandbox_sellado.html`)**:
    * Se implementó en `AppUtils` el motor universal `fetchMDAnalysis({ forceLive, jornadas })` y `scrapeMDLiveFromBrowser()`:
      1. **Raspado en Vivo desde el Navegador (`forceLive = true`)**: Al pulsar *"Actualizar / Sincronizar Ahora"* (`btn-sync-md-data`), el navegador raspa directamente en tiempo real el HTML actual de Mundo Deportivo vía pasarela CORS (`r.jina.ai` con `X-Return-Format: html`), enriquece porcentajes desde la API oficial de Eduardo Losilla (`api.eduardolosilla.es`), descarta bloques promocionales vacíos (filtrando estrictamente `P1..P15`), extrae los puestos clasificatorios (`homeRank`/`awayRank`) y persiste el resultado inmediatamente en **Firestore (`config/md_analysis`)** para que todos los socios y dispositivos lo reciban al instante.
      2. **Resiliencia ante Caídas de GitHub Pages e Invalidación de Jornadas Pasadas (`getMinTargetJornadaNum`)**: En la carga normal (`forceLive = false`), consulta en paralelo Firestore (`config/md_analysis`), el repositorio directo de GitHub (`raw.githubusercontent.com/.../main/...`) y el archivo local `datos_auxiliares/analisis_mundodeportivo.json`. Determina la próxima jornada abierta de la Peña (`minValidJornada`) y penaliza cualquier análisis de jornadas anteriores ya disputadas (ej. `J.25 < J.27`), disparando automáticamente el raspado en vivo en cuanto Mundo Deportivo publica la nueva jornada dominical.
      3. **Sincronización Directa a Firestore desde el Bot (`scripts/fetch_md_analysis.js`), Service Worker (`service-worker.js` v2.62) y Cron (`update_data.yml`)**: `fetch_md_analysis.js` sincroniza automáticamente `config/md_analysis` vía API REST de Firestore en cada ejecución; se ajustó el cron de `update_data.yml` a minuto no congestionado (`23 */2 * * 1-5`) de lunes a viernes y se mantiene estrategia *Network-First* para scripts y datos dinámicos.

---

## 72. DETECCIÓN DE COLUMNAS DUPLICADAS Y OPTIMIZACIÓN VOLUNTARIA DE JUGADAS (P1–P14)
- **Regla de Negocio**:
  - Para maximizar la cobertura de combinaciones jugadas por la Peña Maulas cada jornada, cuando un socio guarda su **pronóstico individual** o la **Quiniela de Dobles**, el sistema comprueba si existe solapamiento exacto en los **14 primeros signos (`P1` al `P14`)**.
  - **Exclusión del Pleno al 15**: El partido 15 (`Pleno al 15`) **no** interviene en la comparación de duplicidad; solo se comparan los 14 signos que conforman cada columna real de apuesta.
  - **Alcance en Quiniela de Dobles (solo las 16 columnas selladas)**:
    * Si es **7 Dobles Reducida al 13 (`R2`)**: se compara únicamente contra las **16 columnas oficiales** de la Reducción Segunda de SELAE (`ScoringSystem.reducciones.R2`), nunca contra las 128 directas no selladas.
    * Si es **4 Dobles al Directo**: se compara contra sus **16 columnas directas ($2^4$)**.
  - **Prioridad Cronológica del Primer Pronóstico y Libertad de Elección**:
    * El primer pronóstico introducido en la jornada ostenta la prioridad (`columnTimestamp`); si un socio reedita únicamente su Pleno al 15 sin alterar sus 14 signos originales, conserva su marca temporal original y no pierde prioridad frente a pronósticos posteriores.
    * El aviso es 100% informativo y no bloqueante: explica qué implica sellar una columna repetida y ofrece al socio la decisión libre entre **volver para cambiar algún signo** o **mantener la duplicidad y guardar**.
- **Implementación Técnica (`js/pronosticos.js`, `css/styles.css`, `css/light-theme.css`)**:
  - `expandSelectionTo14Columns(selection, isReduced)`: Desarrolla cualquier boleto individual o múltiple en sus columnas efectivas de 14 signos (`key14`).
  - `refreshJornadaForecastsFromCloud(jornadaId)`: Sincroniza en tiempo real desde Firestore (`pronosticos` y `pronosticos_extra` filtrados por `jId`) justo antes de validar para evitar condiciones de carrera entre dispositivos.
  - `findDuplicateColumnConflicts(params)`: Detecta colisiones en `saveForecast()` (frente a otros socios y a las 16 columnas de dobles si ya están hechas) y en `saveDoubles()` (comparando sus 16 columnas frente a todos los pronósticos individuales ya registrados, incluido el boleto individual del propio autor de dobles si ya lo rellenó).
  - `confirmDuplicateColumnModal(conflicts, mode, jornada)`: Renderiza el modal interactivo `#maulas-duplicate-warning-modal` con desglose visual de los 14 signos coincidentes (`1`/`X`/`2`) y soporte completo para **Modo Oscuro** (`css/styles.css`) y **Modo Claro** (`css/light-theme.css`).
  - **Anuncio en Teletipo (`js/teletipo.js`, `js/dashboard_2.js`)**: Publicado aviso autorizado `aviso-columnas-duplicadas-20261130` con caducidad automática estricta a los 5 días (`MAX_ANUNCIO_AGE_MS`).

---

## 73. CÁLCULO DEL SELLADOR EN EL PANEL GENERAL DE SELLADO CON JORNADAS NO CONSECUTIVAS
- **Causa Raíz Diagnosticada**:
  - En el Panel General de Sellado (`pronosticos_2.html` / `pronosticos.html`), el indicador `✍️ [Socio]` que informa de quién sella cada jornada delegaba en `BoteEngine.getSealerForJornada()` (`js/bote-engine.js`).
  - Dicha función buscaba la jornada previa mediante `sortedJornadas.find(x => x.number === (jornada.number - 1))`.
  - Como las cuatro primeras jornadas de la temporada 2026-2027 fueron consecutivas (`J.1`, `J.2`, `J.3`, `J.4`), el sellador aparecía hasta la Jornada 4; pero a partir de la `J.6` (al saltarse las jornadas intersemanales/selecciones `J.5`, `J.7`, `J.9`, `J.10`, `J.11`, `J.13`, `J.15`, `J.17`, `J.19`, `J.21`, `J.22`, `J.24`, `J.26`), `jornada.number - 1` nunca existía y devolvía `null`.
- **Solución Implementada (`js/bote-engine.js`, `pronosticos_2.html`, `pronosticos.html`, `css/styles.css`, `css/light-theme.css`)**:
  - Se alineó `BoteEngine.getSealerForJornada()` con la contabilidad oficial de `calculateJornadaCosts()`: ordena cronológicamente las jornadas disputadas/activas por la Peña y toma `sortedJornadas[currIdx - 1]` (la jornada real inmediatamente anterior del calendario de la Peña, p. ej. `J.4 -> J.6`, `J.6 -> J.8`, `J.8 -> J.12`, ..., `J.25 -> J.27`), respetando prioridades de `sustitutoSellado` y `sealerId` si existen.
  - Se incorporó indexación perezosa `O(1)` (`_pMap` y `_loserCache`) dentro de `getSealerForJornada` y soporte dual Modo Oscuro / Modo Claro para `.summary-sealer-badge`.
  - En la cabecera de la primera columna fija del Panel General de Sellado (`pronosticos_2.html`), se eliminó el subtítulo redundante `LEDs: JXX`, dejando limpiamente el título `Jornada`.

---

## 74. AJUSTE RESPONSIVO DEL TEXTO DE HORA LÍMITE EN MÓVIL VERTICAL (DASHBOARD 2.0)
- **Diagnóstico**:
  - En pantallas móviles en orientación vertical (`< 640px`), el bloque `#live-banner-time-block` de `dashboard_2.html` forzaba en una única fila horizontal no plegable los tres elementos: el reloj digital de cuenta atrás (`01d 06h 59m 35s`), la píldora de estado (`Plazo Abierto`) y el indicador `Límite: Jue 03/12 · 17h`, provocando que el texto del límite se cortara por el margen derecho.
- **Solución Implementada (`dashboard_2.html`, `js/dashboard_2.js`, `css/light-theme.css`)**:
  - En móvil vertical (`< 640px`), `#live-banner-time-block` distribuye el reloj digital a la izquierda y la píldora `Plazo Abierto` a la derecha en la primera línea (`justify-between`), situando `Límite: Jue 03/12 · 17:00h` alineado a la derecha justo debajo con el 100% de ancho libre sin recortes ni desbordamientos (tanto en Modo Pro como en Modo Fácil, y en Modo Oscuro y Modo Claro).
  - A partir de `sm:` (`>= 640px`, apaisado, tablet y PC), los tres elementos se mantienen alineados en una sola fila horizontal.

---

## 75. DESACOPLAMIENTO Y BLINDAJE FRENTE A COLAS EN RECORDATORIOS DE JUEVES (TELEGRAM Y PUSH) Y LUNES (BOTE)
- **Diagnóstico**:
  1. **Pérdida del aviso matinal de Telegram (`config/reminder`)**: El aviso semanal (`"¡¡Por fin es jueves!! 🐸..."`) estaba configurado en Firestore con `day: 4` y `hour: 0` (`00:00h`), pero al desactivar el disparo desde navegador (`c8ee190`) quedó acoplado únicamente al cron vespertino (`16:15–16:35`), ignorando `rem.day`, `rem.hour`, `rem.startDate` y `rem.endDate`.
  2. **Retrasos de 7 a 13 horas en `schedule` de GitHub Actions**: Los runners gratuitos de GitHub Actions acumulaban entre 7 y 9 horas de demora los jueves (ejecutándose entre las `22:12` y las `00:57` hora Madrid) y hasta 13 horas los lunes (`20:10–21:40` UTC). Al entrar fuera de las ventanas cerradas (`16:00–17:15` jueves y `09:00–11:30` lunes), los scripts abortaban sin enviar nada desde mediados de octubre. Además, GitHub fusiona ejecuciones pendientes de una misma expresión `*/N`, mientras que conserva turnos independientes para cada entrada `- cron:` distinta.
  3. **Sobreescritura accidental en cada despliegue (`fix_reminder_flags.yml`)**: El workflow temporal de emergencia seguía activo en `on: push: branches: [main]`, marcando `thursdayReminderSent: true` y `thursdayReminderDate: <hoy>` en todas las jornadas activas tras cada commit, bloqueando los envíos si se hacía un `push` en jueves.
- **Solución Implementada (`.github/workflows/thursday_reminder.yml`, `scripts/thursday_reminder_cron.js`, `.github/workflows/monday_bote_reminder.yml`, `scripts/monday_bote_reminder_cron.js`, `.github/workflows/fix_reminder_flags.yml`, `scripts/fix_firestore_reminder_flags.js`)**:
  - **Retirada del trigger `push` en `fix_reminder_flags.yml`**: Queda restringido exclusivamente a `workflow_dispatch` manual y sin inserciones ficticias en `push_log`.
  - **Separación de canales del jueves en `scripts/thursday_reminder_cron.js`**:
    * **Canal 1 (Telegram grupal)**: Se evalúa de forma independiente respetando `day`, `hour`, `startDate` y `endDate` de `config/reminder` (desde primera hora del jueves hasta las `16:59h`), con fallback automático a texto plano si algún carácter rompe el parseador Markdown de Telegram y deduplicación diaria estricta en `jornadas/{id}.thursdayReminderDate` y `push_log` (`telegram_thursday_reminder`).
    * **Canal 2 (Push móvil FCM/APNs a pendientes)**: Se evalúa de forma independiente en la franja previa al cierre (`14:45 – 16:58` hora Madrid, estrictamente antes de las `17:00h`), con acotación por temporada activa (`temporadaActual`) y deduplicación diaria en `push_log` (`thursday_reminder_cron`).
    * Soporta modos explícitos por `workflow_dispatch` (`auto`, `send_telegram`, `send_push`, `force_telegram`, `force_push`).
  - **Cobertura escalonada anti-retrasos y filtro ligero de 1 segundo**: Múltiples entradas `- cron:` independientes desde el día previo (`miércoles 12:17 UTC` a `jueves 15:35 UTC` para jueves; `domingo 17:27 UTC` a `lunes 12:27 UTC` para lunes) combinadas con un paso inicial ligero en Bash (`TZ=Europe/Madrid`) que descarta en 1 segundo las ejecuciones fuera de día/ventana sin clonar el repositorio ni consumir lecturas de Firestore, y deduplicación diaria también añadida a `monday_bote_reminder_cron.js`.

---

## 76. SINCRONIZACIÓN AL CÉNTIMO DE SALDOS INDIVIDUALES EN NOTIFICACIONES DE DEUDA (IN-APP Y CRON PUSH DE LUNES)
- **Diagnóstico**:
  1. **Alertas emergentes de deuda en el Dashboard (`js/in-app-alerts.js`, `js/dashboard_2.js`, `js/bote_2.js`)**:
     - `bote_2.js` guardaba los saldos individuales (`maulas_bote2_members`) únicamente en el `localStorage` local del navegador donde se abría `bote_2.html`, omitiendo `memberSummaries` al persistir `config/bote_official_summary` en Firestore.
     - En `dashboard_2.js`, `syncOfficialBoteSummary()` leía `config/bote_official_summary` y ejecutaba `return;` prematuro antes de calcular con `BoteEngine`. Al faltar `memberSummaries`, el Dashboard (y `socios_2.js`) caían a cachés antiguas de `localStorage` o al snapshot estático `BOTE_FALLBACK_DATA` de la Jornada 8 (mostrando p. ej. `-0,01 €` o un saldo previo a un Bizum recién registrado en lugar del saldo real en vivo).
  2. **Notificaciones Push de saldo bajo de los lunes (`scripts/monday_bote_reminder_cron.js` y `js/bote-engine.js`)**:
     - `monday_bote_reminder_cron.js` pasaba a `BoteEngine` las colecciones `pronosticos` y `pronosticos_extra` completas sin filtrar por los `id` de jornada de la temporada activa (`2026-2027`), provocando que documentos históricos de `2025-2026` con `jId` cortos (`"1"`, `"2"`, `"16"`, ...) colisionaran con `jornada.number` de `2026-2027`.
     - Adicionalmente, en entorno Node.js sin `localStorage` global definido, `require('./scoring.js')` fallaba silenciosamente al inicializarse dentro de `bote-engine.js`, provocando diferencias de desempate en un sellado (`12,00 €`).
- **Solución Implementada (`js/bote-engine.js`, `js/bote_2.js`, `js/dashboard_2.js`, `js/in-app-alerts.js`, `js/socios_2.js`, `scripts/monday_bote_reminder_cron.js`)**:
  - **Cálculo en vivo prioritario en Dashboard y Socios**: `dashboard_2.js` y `socios_2.js` ejecutan de forma prioritaria `BoteEngine.calculateOfficialSummary(...)` contra las colecciones contables reales de Firestore (`jornadas`, `pronosticos`, `pronosticos_extra`, `ingresos`, `repartos`, `cierres_vuelta`, `reembolsos_efectivo`), actualizando `maulas_bote2_summary` y `maulas_bote2_members` al instante (incluidos Bizums recién grabados sin necesidad de abrir antes `bote_2.html`).
  - **Persistencia de `memberSummaries` en Firestore y bloqueo de falsas alertas offline**: `bote_2.js` incluye `memberSummaries` compactos dentro de `config/bote_official_summary` como respaldo sincronizado, e `InAppAlerts.evaluateAndShow()` exige `isBalanceVerified !== false` (impidiendo que un fallback estático offline dispare un aviso de deuda falso) además de esperar la carga de `config/in_app_alerts`.
  - **Blindaje multi-temporada y polyfill Node.js en `BoteEngine` y `monday_bote_reminder_cron.js`**: Se añadió polyfill seguro de `localStorage` en `bote-engine.js` para que `ScoringSystem` cargue íntegramente en Node.js/GitHub Actions, ordenación determinista de socios por ID y filtrado estricto por `validJornadaIds` y `activeSeason`, logrando paridad `100%` (`0,00 €` de diferencia) en los 19 socios entre `Bote 2.0`, `Dashboard`, `Socios` y el Push de los lunes.

---

## 77. PENALIZACIÓN ECONÓMICA POR CERO FUERA DE PLAZO (`2,50 €` → TOTAL `5,00 €` / `5,20 €`) Y MULTA A TODOS LOS EMPATADOS EN LA PEOR PUNTUACIÓN (`1,00 €`)
- **Reglas Reglamentarias y Contables Oficiales (`ESTATUTOS.pdf` y Hoja Excel de Marcelo)**:
  1. **Cero por entrega fuera de plazo o no presentación (Estatutos pto. 5 y Hoja Marcelo)**:
     - Todo pronóstico no presentado (sin Dado) o entregado fuera de plazo (`late: true`) sin perdón (`!pardoned`) y sin premio económico oficial LAE (`prizes === 0`) tiene consideración oficial de **`0 aciertos`** a todos los efectos: puntuación (`-5 pts`), designación de sellador y penalización económica en el Bote.
     - En la contabilidad oficial de la Hoja de Marcelo con cuota semanal de `1,50 €`, el recargo adicional por `0 aciertos` es de **`2,50 €`** (`bajos_aciertos[0] = 2.50`), de modo que el cargo total de una jornada con `0 aciertos` suma **`5,00 €`** en semanas sin exentos (`1,50 € cuota + 1,00 € peor + 2,50 € por 0 aciertos`, ej. Raúl Romera en J.25) y **`5,20 €`** en semanas con 1 socio exento (`1,70 € cuota + 1,00 € peor + 2,50 € por 0 aciertos`, ej. Juanjo en J.27).
  2. **Multa de `1,00 €` a TODOS los empatados en la peor puntuación (Estatutos pto. 8 y 10.a, y Hoja Marcelo)**:
     - Cuando varios socios empatan en la peor condición o puntuación mínima de la jornada (ej. Emilio, Javier Mora y Raúl Romera con `6 pts` en J.23), **todos los empatados abonan `+1,00 €` de `penalizacionMaula`** al Bote (art. 10.a: *"Todos los jugadores que tengan la puntuación más baja abonarán 1 € al Bote"*).
     - El desempate recursivo hacia jornadas anteriores (`resolveTie`) se aplica **exclusivamente** para designar al **único responsable de sellar** la jornada siguiente (art. 8, ej. Emilio sella J.25 tras desempatar en J.20).
- **Diagnóstico Previo**:
  - `BoteEngine.calculateJornadaCosts()` calculaba `costs.aciertos` contando signos brutos con `calculateAciertos()` sin comprobar `pronostico.late`, por lo que omitía la multa de `0 aciertos` en pronósticos fuera de plazo (J.25 Romera y J.27 Juanjo).
  - Asimismo, usaba `wasLoserOfJornada()` (perdedor único ya desempatado) para aplicar `penalizacionMaula`, dejando sin cobrar el `1,00 €` a los co-empatados en última posición (Javier Mora y Raúl Romera en J.23).
- **Solución Implementada (`js/bote-engine.js`, `js/bote_2.js`, `config/bote_config` y `config/bote_official_summary` en Firestore)**:
  - En `BoteEngine.calculateJornadaCosts()`: si `!hasValidPronostico` (en jornada iniciada/completada) o `pronostico.late && !pronostico.pardoned && !hadCurrentOfficialPrize`, fuerza `costs.aciertos = 0` y aplica `bajos_aciertos[0] = 2,50 €` al completarse la jornada.
  - En `BoteEngine`: se incorporaron `getAllLowestScorersOfJornada()` y `wasAmongLowestScorersOfJornada()` (sin desempatar, con caché `_allLosersCache`) para imputar `penalizacionMaula` (`1,00 €`) e `isLoser = true` a todos los empatados en última posición, reservando `getLoserOfJornada()` (con `resolveTie` integrado con `ScoringSystem.evaluateMember`) únicamente para asignar el sellador de la jornada siguiente.
  - Se actualizó `bajos_aciertos[0]` a **`2,50 €`** tanto en `config/bote_config` y `config/bote_official_summary` de Firestore como en los valores por defecto de `js/bote-engine.js` y `js/bote_2.js`.

---

## 78. FILTRADO ESTRICTO DE SOLO PRÓXIMAS JORNADAS AL IMPORTAR PARTIDOS (`QuinielaService`, `jornadas_2.js` y `jornadas.js`)
- **Regla de Negocio**:
  - Al utilizar la función **"Importar Partidos"** (tanto en descarga oficial en 1 clic como en pegado manual de texto), el sistema debe ofrecer y permitir **exclusivamente próximas jornadas futuras** (`fecha > hoy_medianoche` y `number > última_jornada_disputada_o_pasada`), sin signos ni resultados históricos (`result: ''`), y cumpliendo siempre la regla oficial de la Peña (domingo oficial con al menos 5 equipos de Primera División).
  - Como todas las jornadas de la Peña Maulas tienen fecha oficial en domingo, la condición `candDate > todayMidnight` incluye la próxima jornada dominical de lunes a sábado inclusive y excluye automáticamente tanto la jornada del propio domingo ya en juego/disputada como cualquier jornada pasada.
- **Diagnóstico Previo**:
  1. `QuinielaService.fetchUpcomingJornadas()` leía `datos_auxiliares/proximas_jornadas_cache.json` comprobando solo `isSunday && hasPrimera` sin verificar si las fechas seguían siendo futuras. Al contener jornadas ya pasadas (`J.23`, `J.25`, `J.27`), devolvía inmediatamente ese listado caducado sin llegar a consultar la API en vivo de Eduardo Losilla (`api.eduardolosilla.es`).
  2. En `js/jornadas_2.js` (`handleAutoImportMatches`) y `js/jornadas.js` (`handleV1AutoImportMatches`), cuando `futureOnly` y `uncreatedList` quedaban vacíos, la expresión `futureOnly.length > 0 ? futureOnly : (uncreatedList.length > 0 ? uncreatedList : this.availableUpcomingJornadas)` hacía fallback a `this.availableUpcomingJornadas`, ofreciendo en pantalla jornadas pasadas ya jugadas.
  3. Además, `d.getTime() >= today.getTime()` incluía el mismo domingo por la noche la jornada recién disputada de ese día; en `fetchUpcomingFromEduardoLosilla()`, las jornadas de fin de semana sin Primera División (p. ej. `J.32` de Premier League navideña) se descartaban antes de avanzar `+7 días` el cursor dominical `lastAssignedSunday`, y en entorno Node.js sin `window` el escaneo arrancaba en `J.16` (`16..24`).
- **Solución Implementada (`js/quiniela-service.js`, `js/jornadas_2.js`, `js/jornadas.js`, `functions/quinielaScraper.js`, `scripts/auto_import_quiniela.js`, `datos_auxiliares/proximas_jornadas_cache.json`, `css/light-theme.css`)**:
  - **`QuinielaService.parseJornadaDate()` y `QuinielaService.isStrictlyUpcomingJornada(cand, existingJornadas)`**: Validan que `candDate > todayMidnight`, que la jornada no tenga resultados ni esté cerrada (`finalizada`/`closed`/`completed`) y que `cand.number > maxPlayedOrPastNum`. `sanitizeUpcomingJornada()` fuerza `result: ''` en los 15 partidos.
  - **Fusión en vivo + purga de pasadas en `fetchUpcomingJornadas()` y `fetchUpcomingFromEduardoLosilla()`**: Se fusionan las entradas futuras válidas del caché con la consulta en vivo a Eduardo Losilla (arrancando desde el máximo entre las jornadas registradas y el calendario conocido, avanzando `lastAssignedSunday` en fines de semana sin Primera División y normalizando nombres con `cleanTeamName` + `AppUtils.normalizeTeamName`), sin devolver jamás jornadas pasadas ni en el respaldo `BUILTIN_UPCOMING_JORNADAS`.
  - **Eliminación del fallback a jornadas pasadas en `jornadas_2.js` y `jornadas.js`**: Tanto la descarga automática como el análisis de texto manual rechazan jornadas pasadas o con resultados ya cargados, mostrando un aviso claro si aún no hay una próxima jornada dominical de Primera División publicada.
  - **Endurecimiento de `quinielaScraper.js` y `auto_import_quiniela.js` + Modo Claro**: `fechaInicioInclusiva` arranca en mañana con `fechaFinInclusiva` dinámico por temporada (`${endYear}0630`) y `result: ''`, actualizando `proximas_jornadas_cache.json` con la próxima **Jornada 31 (`20/12/2026`)** y añadiendo reglas específicas `.light-theme #modal-import-matches` en `css/light-theme.css`.

---

## 79. RECONOCIMIENTO DE ABREVIATURA `J.` Y FORMATOS COMPACTOS EN EL ANALIZADOR DE TEXTO (`TextImporterService`)
- **Diagnóstico Previo (`js/text-importer.js`)**:
  - Tanto `TextImporterService.parseResultsText()` como `TextImporterService.parseMatchesText()` exigían literalmente la palabra completa `jornada` (`/jornada(?:\s*n[º°ª])?\s*:?\s*(\d+)/i`).
  - Cuando el texto copiado desde Loterías y Apuestas del Estado (cabecera móvil/compacta), Eduardo Losilla, Quinielista u otros portales indicaba la jornada abreviada con **`J.`** (`"J. 29"`, `"J.29"`, `"J. 29ª"`, `"J.: 29"`, `"J. - 29"`, `"J.\n29"`, `"La QuinielaJ. 29domingo"`, etc.) o formas compactas (`"J29"`, `"Jor. 29"`, `"Jorn. 29"`, `"Jda. 29"`), el analizador devolvía `result.jNum = null` y bloqueaba la importación con error.
  - Adicionalmente, en `parseResultsText()` la búsqueda de encabezados de partidos `1..15` arrancaba siempre desde la línea `0` (pudiendo colisionar con una cabecera `"J. 5."`) y omitía equipos/signos situados en la misma línea del ordinal (`"1. Local - Visitante 2"` o `"P.15 Local - Visitante 1-1"`), además de añadir un mensaje erróneo secundario cuando los 15 signos sí eran válidos pero faltaba `jNum`.
- **Solución Implementada (`js/text-importer.js`, `css/light-theme.css`, `jornadas_2.html`, `jornadas.html`)**:
  - **`TextImporterService.extractJornadaNumber(text)`**: Nuevo extractor unificado utilizado tanto en `parseResultsText()` como en `parseMatchesText()` con prioridad jerárquica (palabra completa `Jornada` → cabecera antes del partido 1 → resto del texto) que reconoce `Jornada`, `Jorn.`, `Jor.`, `Jda.`, `J.` / `J .` (en la misma línea, pegado a texto `QuinielaJ. 29domingo` o con salto de línea `J.\n29`) y `J29` / `J-29`.
  - **Protección frente a falsos positivos**: Excluye horas (`"J. 21:00"`), fechas (`"J. 13/12"`), años de 4 dígitos (`"2026"`), abreviaturas de días/meses (`"Jue. 13"`, `"Jun. 13"`, `"Jul. 13"`) e iniciales compuestas de clubes (`"S.J. 10"`, `"A.J. 19"`).
  - **Búsqueda secuencial de partidos y soporte monolineal en `parseResultsText()`**: Los partidos `1..15` (incluidos `P.15`, `P 15`, `P-15`, `Pleno al 15`, `15.` y `1º..15º`) se localizan secuencialmente ignorando líneas puras de cabecera de jornada y soportando tanto el formato multilínea de Loterías como líneas compactas o tabuladas. Se añadieron también estilos `.light-theme #modal-import-results` en `css/light-theme.css`.

---

## 80. EXTRACCIÓN DE ANÁLISIS DE MUNDO DEPORTIVO OCULTOS EN DESPLEGABLES Y CANAL EN VIVO MULTICAPA (`AppUtils`, `fetch_md_analysis.js` y `jornadas_2.js`)
- **Diagnóstico Previo**:
  1. **Ocultación cliente en desplegables en Mundo Deportivo**: En `https://www.mundodeportivo.com/servicios/quiniela`, los 15 textos de análisis vienen en el HTML del servidor dentro de `<article class="comment-block js-comment-block">` → `<div class="body js-comment-all" id="js-comment-1..15">`, pero su script cliente (`index_new2_unmin.js`) ejecuta `$(".js-comment-all").hide()` (`display: none`) y añade `.closed`, ocultándolos en desplegables.
  2. **Fallo de proxies intermedios desde el navegador (`scrapeMDLiveFromBrowser` en `js/utils.js`)**: `r.jina.ai` recibía fragmentos `<esi:include>` sin expandir y descartaba nodos ocultos con `display: none` / `.closed` (`0` partidos), mientras que `api.codetabs.com` devolvía HTTP 521.
  3. **Expresiones regulares rígidas y cron limitado**: `parseMDAnalysisHTML()` y `scrapeMDAnalysis()` exigían etiquetas literales sin atributos ni clases extra (p. ej. `<p class="comment-element">` exacto), no cubrían estructuras `<details><summary>` ni acordeones de artículos editoriales, `scripts/fetch_md_analysis.js` conservaba un respaldo fijo `[23, 24, 25, 26, 27]` y `.github/workflows/update_data.yml` corría únicamente cada 2 horas de lunes a viernes (`1-5`).
- **Solución Implementada (`js/utils.js`, `scripts/fetch_md_analysis.js`, `functions/index.js`, `.github/workflows/update_data.yml`, `jornadas_2.html`, `js/jornadas_2.js`, `css/light-theme.css`)**:
  - **Extractor HTML multi-estrategia inmune a desplegables cerrados (`AppUtils.parseMDAnalysisHTML`, `extractMDBlockDetails`, `decodeMDHtmlText`)**: Captura bloques `.comment-block` / `.js-comment-block` con cualquier orden de clases (`.closed`, `.hidden`) o `style="display:none"`, incluye anclaje secundario directo por `data-comment="1..15"` / `#js-comment-1..15`, soporte para etiquetas `<details><summary>` y acordeones basados en encabezados numerados `1..15`, extracción de múltiples párrafos y decodificación completa de entidades HTML. Unificado entre cliente y servidor (`scripts/fetch_md_analysis.js`).
  - **Canal directo en vivo sin bloqueo CORS (`AppUtils.fetchMDFromLosillaDirectAPI` + Cloud Function `exports.getMDAnalysis`)**: Se añadió `getMDAnalysis` en `functions/index.js` y conexión directa en vivo contra las APIs oficiales con CORS abierto (`Access-Control-Allow-Origin: *`) de Eduardo Losilla (`jornada_quiniela.json`, `v1/xml2/porcentajes`, `porcentajes_lae`, `analisis`, `horarios` y `comentarios`), fusionando porcentajes y signos recomendados en tiempo real sin perder jamás los textos narrativos sincronizados en Firestore (`config/md_analysis`) y GitHub Raw.
  - **Contingencia manual instantánea y herramientas 100% Móviles para desplegables (`handleManualImportMD`, `triggerMobileCloudMDBot`, `pasteAndExtractMDFromClipboard`)**:
    - **Disparo móvil del bot en la nube + auto-escucha (`triggerMobileCloudMDBot` / `watchMDCloudUpdate`)**: Botón **"🚀 Ejecutar Bot Ahora (Móvil)"** en `#modal-import-md` que lanza `update_data.yml` (con `--force` automático en `workflow_dispatch`) —ya sea en 1 toque vía API REST si el administrador guarda opcionalmente un token local en `localStorage` (`maulas_gh_workflow_pat`), o abriendo el disparador móvil de GitHub— y monitoriza automáticamente `config/md_analysis` en Firestore cada 5 s hasta recibir los 15 desplegables recién extraídos.
    - **Atajos móviles sin `Ctrl+U`**: Botón **"📋 Pegar del Portapapeles y Extraer 15 Desplegables"** que lee `navigator.clipboard.readText()` directamente en memoria RAM (evitando bloquear el navegador móvil al volcar ~520 KB en un `<textarea>`), botón **"🤖 Copiar `view-source:` (Android)"** y **"🍏 Marcador 1-Toque (iPhone/Safari)"** (*Bookmarklet* que copia `document.documentElement.outerHTML` con los 15 desplegables cerrados al portapapeles), con soporte visual completo en Modo Oscuro y Modo Claro (`css/light-theme.css`).
  - **Automatización horaria 24/7**: Eliminado el array fijo `[23..27]` en `scripts/fetch_md_analysis.js` (exigiendo además `>= 12` comentarios narrativos válidos para considerar fresca la caché) y ampliado `update_data.yml` a ejecución horaria de lunes a domingo (`23 * * * *`).

---

## Recomendación de Flujo para la IA

Cuando le pidas a una IA que retome el proyecto, la mejor instrucción es:

1. **"Lee el fichero `CONTEXTO_TECNICO_MAULAS.md` para entender las reglas."**
2. Dale permisos para explorar tu carpeta de proyecto.
3. Indícale en qué vista de la web o qué archivo quieres que se enfoque y qué error concreto ocurre.

*(Nota: Este archivo debe editarse y actualizarse cada vez que implementemos una regla de negocio nueva que sea compleja de entender para alguien externo).*


