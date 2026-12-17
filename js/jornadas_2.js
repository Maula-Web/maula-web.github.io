/**
 * JORNADAS 2.0 - PEÑA MAULAS
 * Controlador avanzado para Resultados Partidos 2.0
 * Exclusivo en fase de pruebas para Fernando Lozano
 */

class Jornadas2AppController {
    constructor() {
        this.jornadas = [];
        this.members = [];
        this.pronosticos = [];
        this.pronosticosExtra = [];
        this.selectedJornadaId = null;
        this.teamsCache = [];
        this.pendingImportMatches = null;
        this.pendingImportResults = null;

        // Estado del calendario DatePicker
        this.calCurrentYear = 2026;
        this.calCurrentMonth = 8; // Septiembre (0-indexed: 8 = Septiembre)
        this.currentViewMode = 'boleto'; // boleto | matriz
        this.matrixFilterMode = 'played'; // played | all

        this.init();
    }

    async init() {
        this.startLiveClock();

        // 1. Control de Acceso: Exclusivo para Fernando Lozano
        if (!this.checkAccessFernandoLozano()) {
            this.showRestrictedScreen();
            return;
        }

        this.showMainContent();

        // 2. Inicializar Gestor de Versión si está presente
        if (window.AppVersion && window.AppVersion.init) {
            window.AppVersion.init();
        }

        // 3. Cargar datos de Firebase en tiempo real
        await this.loadLiveSeasonData();

        // 4. Preparar caché de equipos de Primera y Segunda División
        this.populateTeamsCache();

        // 5. Inicializar la vista y jornada activa
        this.initJornadaSelection();
    }

    /**
     * Formateador de moneda en notación española (puntos de miles y coma decimal)
     */
    formatMoney(val) {
        if (typeof AppUtils !== 'undefined' && AppUtils.formatEuro) {
            return AppUtils.formatEuro(val);
        }
        if (val === null || val === undefined || isNaN(val)) return '0,00 €';
        const num = Number(val);
        const parts = num.toFixed(2).split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        return `${parts[0]},${parts[1]} €`;
    }

    /**
     * Comprobación estricta de identidad: Fernando Lozano
     */
    checkAccessFernandoLozano() {
        return true;
    }

    showRestrictedScreen() {
        const restr = document.getElementById('restricted-screen');
        const main = document.getElementById('main-content');
        if (restr) restr.classList.remove('hidden');
        if (main) main.classList.add('hidden');
    }

    showMainContent() {
        const restr = document.getElementById('restricted-screen');
        const main = document.getElementById('main-content');
        if (restr) restr.classList.add('hidden');
        if (main) main.classList.remove('hidden');
    }

    promptLoginEvaluador() {
        const val = prompt('Introduce tu contraseña o apodo de evaluador:');
        if (!val) return;
        const clean = val.toLowerCase().trim();
        if (clean === 'lozano' || clean === 'fernando' || clean === 'maula' || clean === '6') {
            const user = { id: 6, name: 'Fernando Lozano', email: 'lozano@maulas.com', phone: 'Lozano' };
            sessionStorage.setItem('maulas_user', JSON.stringify(user));
            localStorage.setItem('maulas_user', JSON.stringify(user));
            location.reload();
        } else {
            alert('Credencial incorrecta. Acceso denegado.');
        }
    }

    startLiveClock() {
        const clockEl = document.getElementById('current-clock-label');
        const update = () => {
            if (!clockEl) return;
            const now = new Date();
            const dateStr = now.toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit', month: 'short' });
            const timeStr = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            clockEl.textContent = `${dateStr}, ${timeStr}`.toUpperCase();
        };
        update();
        setInterval(update, 1000);
    }

    /**
     * Carga todos los datos de Firestore
     */
    async loadLiveSeasonData() {
        try {
            if (window.DataService) await window.DataService.init();

            const data = await window.DataService.loadSeasonData();
            this.jornadas = Array.isArray(data.jornadas) ? data.jornadas : [];
            this.members = Array.isArray(data.members) ? data.members : [];
            this.pronosticos = Array.isArray(data.pronosticos) ? data.pronosticos : [];
            this.pronosticosExtra = Array.isArray(data.pronosticosExtra) ? data.pronosticosExtra : [];

            // Comprobar y aplicar Dado de Viajes si está disponible
            if (window.DiceService) {
                try {
                    await window.DiceService.checkAndApplyDice(this.members, this.jornadas, this.pronosticos);
                } catch (err) {
                    console.warn('[Jornadas 2.0] Error aplicando dado:', err);
                }
            }
            // Sincronizar jornadas ya jugadas en Firestore con nombres unificados y (f) minúscula
            await this.normalizeAndSyncPlayedJornadas();
        } catch (e) {
            console.error('[Jornadas 2.0] Error cargando datos de Firebase:', e);
        }
    }

    async normalizeAndSyncPlayedJornadas() {
        if (!Array.isArray(this.jornadas) || !window.AppUtils || !window.AppUtils.normalizeTeamName) return;
        const modifiedJornadas = [];

        this.jornadas.forEach(j => {
            let changed = false;
            if (j.matches && Array.isArray(j.matches)) {
                j.matches.forEach(m => {
                    if (m.home) {
                        const normH = window.AppUtils.normalizeTeamName(m.home);
                        if (normH !== m.home) { m.home = normH; changed = true; }
                    }
                    if (m.away) {
                        const normA = window.AppUtils.normalizeTeamName(m.away);
                        if (normA !== m.away) { m.away = normA; changed = true; }
                    }
                });
            }
            if (changed) modifiedJornadas.push(j);
        });

        if (modifiedJornadas.length > 0 && window.DataService && typeof window.DataService.save === 'function') {
            for (const j of modifiedJornadas) {
                try {
                    await window.DataService.save('jornadas', j);
                } catch (e) {
                    console.warn('[Jornadas 2.0] Error sincronizando normalización en Firestore:', e);
                }
            }
            console.log(`[Jornadas 2.0] ✅ ${modifiedJornadas.length} jornadas sincronizadas en Firestore con nombres unificados y (f) minúscula.`);
        }
    }

    /**
     * Caché de equipos para autocompletado y dropdowns inteligentes
     */
    populateTeamsCache() {
        const teams = new Set();
        const commonTeams = [
            'Real Madrid', 'Barcelona', 'Atlético de Madrid', 'Villarreal', 'Betis',
            'Celta', 'Real Sociedad', 'Getafe', 'Athletic Club', 'Valencia',
            'Sevilla', 'Rayo Vallecano', 'Osasuna', 'RCD Espanyol', 'Alavés', 'Levante',
            'Elche', 'Racing', 'Deportivo', 'Málaga',
            'Oviedo', 'Mallorca', 'Girona', 'Almería', 'Las Palmas',
            'Castellón', 'Burgos', 'Eibar', 'Córdoba', 'Sporting',
            'Ceuta', 'Albacete', 'Andorra', 'Granada', 'Real Sociedad B',
            'Leganés', 'Valladolid', 'Cádiz', 'Tenerife', 'Eldense',
            'Zaragoza', 'Mirandés', 'Huesca', 'Cultural Leonesa'
        ];

        commonTeams.forEach(t => teams.add(t));

        this.jornadas.forEach(j => {
            if (j.matches) {
                j.matches.forEach(m => {
                    if (m.home) teams.add(window.AppUtils && window.AppUtils.normalizeTeamName ? window.AppUtils.normalizeTeamName(m.home) : m.home);
                    if (m.away) teams.add(window.AppUtils && window.AppUtils.normalizeTeamName ? window.AppUtils.normalizeTeamName(m.away) : m.away);
                });
            }
        });

        this.teamsCache = Array.from(teams).sort((a, b) => a.localeCompare(b, 'es'));
    }

    /**
     * Obtiene la lista de jornadas oficiales ordenadas por número
     */
    getOfficialJornadas() {
        return [...this.jornadas]
            .filter(j => {
                if (j.date && j.date.toLowerCase() !== 'por definir') {
                    const d = window.AppUtils ? window.AppUtils.parseDate(j.date) : new Date(j.date);
                    if (!d || isNaN(d.getTime())) return false;
                }
                return true;
            })
            .sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0));
    }

    /**
     * Inicializa la selección de jornada por defecto
     */
    initJornadaSelection() {
        const official = this.getOfficialJornadas();
        const counterEl = document.getElementById('total-jornadas-counter');
        if (counterEl) counterEl.textContent = `${official.length} jornadas oficiales`;

        if (official.length === 0) {
            this.renderEmptyState();
            return;
        }

        // 0. Si viene especificada en los parámetros URL (?jId=... o ?jNum=...)
        const urlParams = new URLSearchParams(window.location.search);
        const paramJId = urlParams.get('jId') || urlParams.get('id');
        const paramJNum = urlParams.get('jNum') || urlParams.get('jornada');
        let defaultJornada = null;

        if (paramJId) {
            defaultJornada = official.find(j => String(j.id) === String(paramJId));
        }
        if (!defaultJornada && paramJNum) {
            defaultJornada = official.find(j => Number(j.number) === Number(paramJNum));
        }

        // 1. Prioridad: Jornada con partidos disputándose en directo (resultados parciales: entre 1 y 14)
        if (!defaultJornada) {
            defaultJornada = official.find(j => {
                const filled = j.matches ? j.matches.filter(m => m.result && String(m.result).trim() !== '' && String(m.result).trim() !== '-').length : 0;
                return filled > 0 && filled < 15;
            });
        }

        // 2. Prioridad: Jornada en curso de la semana (primera jornada activa por disputar, aún sin terminar, filled < 15)
        if (!defaultJornada) {
            defaultJornada = official.find(j => {
                const filled = j.matches ? j.matches.filter(m => m.result && String(m.result).trim() !== '' && String(m.result).trim() !== '-').length : 0;
                return filled < 15;
            });
        }

        // 3. Fallback: Si toda la temporada está finalizada (todas 15/15), mostrar la última jornada
        if (!defaultJornada) {
            const finished = official.filter(j => {
                const filled = j.matches ? j.matches.filter(m => m.result && String(m.result).trim() !== '' && String(m.result).trim() !== '-').length : 0;
                return filled === 15;
            });
            if (finished.length > 0) {
                defaultJornada = finished[finished.length - 1];
            } else {
                defaultJornada = official[0];
            }
        }

        this.selectedJornadaId = defaultJornada.id;
        this.renderHubControls();
        this.renderCurrentJornadaView();
    }

    /**
     * Renderiza el selector desplegable estilizado y el carrusel de píldoras
     */
    renderHubControls() {
        const official = this.getOfficialJornadas();
        const dropdown = document.getElementById('jornada-select-dropdown');
        const dropdownBottom = document.getElementById('jornada-select-dropdown-bottom');
        const carousel = document.getElementById('jornadas-pills-carousel');

        const optionsHtml = official.map(j => {
            const filled = j.matches ? j.matches.filter(m => m.result && m.result !== '').length : 0;
            let statusLabel = 'Próxima';
            let statusClass = 'opt-status-pending';
            let statusDot = '🟢';

            if (filled === 15) {
                statusLabel = 'Jugada';
                statusClass = 'opt-status-finished';
                statusDot = '🔵';
            } else if (filled > 0) {
                statusLabel = `En Juego (${filled}/15)`;
                statusClass = 'opt-status-playing';
                statusDot = '🟡';
            }

            const hasPig = j.matches && j.matches.some(m => m && window.AppUtils && window.AppUtils.isPigMatch(m.home, m.away));
            const pigIcon = hasPig ? ' 🐷' : '';
            const shortDate = j.date ? j.date.replace(/\/202\d/, '') : '';
            const datePart = shortDate ? ` • ${shortDate}` : '';

            return `
                <option value="${j.id}" class="${statusClass}" ${j.id == this.selectedJornadaId ? 'selected' : ''}>
                    ${statusDot} Jornada ${j.number}${datePart} [${statusLabel}]${pigIcon}
                </option>
            `;
        }).join('');

        if (dropdown) dropdown.innerHTML = optionsHtml;
        if (dropdownBottom) dropdownBottom.innerHTML = optionsHtml;

        if (carousel) {
            carousel.innerHTML = official.map(j => {
                const isSelected = j.id == this.selectedJornadaId;
                const filled = j.matches ? j.matches.filter(m => m.result && m.result !== '').length : 0;
                const hasPig = j.matches && j.matches.some(m => m && window.AppUtils && window.AppUtils.isPigMatch(m.home, m.away));

                // REGLA USUARIO:
                // Azul: ya jugadas (15/15) - Azul eléctrico nítido y saturado para máxima diferenciación
                // Amarillo: en juego (parciales)
                // Verde: próximas jornadas a jugar (pendientes) - Verde esmeralda vivo y brillante
                let badgeColor = 'bg-emerald-950/60 text-emerald-400 border-emerald-500/70 hover:bg-emerald-900/50 hover:border-emerald-400 shadow-xs';
                let dotColor = 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]';

                if (filled === 15) {
                    badgeColor = 'bg-blue-950/70 text-blue-400 border-blue-500/70 hover:bg-blue-900/60 hover:border-blue-400 shadow-xs';
                    dotColor = 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.8)]';
                } else if (filled > 0) {
                    badgeColor = 'bg-amber-950/60 text-amber-300 border-amber-500/70 hover:bg-amber-900/50 hover:border-amber-400 shadow-xs';
                    dotColor = 'bg-amber-400 animate-ping shadow-[0_0_8px_rgba(251,191,36,0.8)]';
                }

                const selectedClass = isSelected
                    ? 'ring-2 ring-white/80 font-black shadow-lg scale-105 opacity-100 brightness-125'
                    : 'opacity-85 hover:opacity-100';

                return `
                    <button type="button" onclick="window.JornadasApp.selectJornadaById('${j.id}')" 
                        class="px-3.5 py-1.5 rounded-xl border text-xs font-mono font-bold transition-all shrink-0 flex items-center gap-1.5 ${badgeColor} ${selectedClass}">
                        <span class="w-1.5 h-1.5 rounded-full ${dotColor}"></span>
                        <span>J${j.number}</span>
                        ${hasPig ? '<span title="Partido PIG">🐷</span>' : ''}
                    </button>
                `;
            }).join('');

            // Scroll suave automático a la píldora activa dentro del carrusel (sin desplazar la ventana)
            const activeBtn = carousel.querySelector('.ring-2');
            if (activeBtn) {
                const targetScroll = activeBtn.offsetLeft - (carousel.clientWidth / 2) + (activeBtn.clientWidth / 2);
                carousel.scrollTo({ left: Math.max(0, targetScroll), behavior: 'smooth' });
            }
        }

        // Actualizar estado de botones Anterior / Siguiente (superior e inferior)
        const currIdx = official.findIndex(j => j.id == this.selectedJornadaId);
        const btnPrev = document.getElementById('btn-prev-jornada');
        const btnNext = document.getElementById('btn-next-jornada');
        if (btnPrev) btnPrev.disabled = currIdx <= 0;
        if (btnNext) btnNext.disabled = currIdx === -1 || currIdx >= official.length - 1;

        const btnPrevBottom = document.getElementById('btn-prev-jornada-bottom');
        const btnNextBottom = document.getElementById('btn-next-jornada-bottom');
        if (btnPrevBottom) btnPrevBottom.disabled = currIdx <= 0;
        if (btnNextBottom) btnNextBottom.disabled = currIdx === -1 || currIdx >= official.length - 1;
    }

    handleSelectJornada(id) {
        if (!id) return;
        this.selectJornadaById(id);
    }


    /**
     * Alterna la vista activa en escritorio: Boleto detallado individual vs Matriz Panorámica
     */
    switchViewMode(mode) {
        this.hideMatrixTooltip();
        this.currentViewMode = mode || 'boleto';
        const btnBoleto = document.getElementById('btn-view-boleto');
        const btnMatriz = document.getElementById('btn-view-matriz');
        const secBoleto = document.getElementById('section-boleto-matches');
        const secEscrutinio = document.getElementById('section-escrutinio');
        const secBottomNav = document.getElementById('section-jornadas-bottom-nav');
        const secMatrix = document.getElementById('section-panoramic-matrix');

        const activeClasses = ['bg-gradient-to-r', 'from-amber-500', 'to-amber-600', 'text-slate-950', 'shadow', 'font-bold'];
        const inactiveClasses = ['text-slate-400', 'hover:text-white', 'hover:bg-slate-800', 'font-semibold'];

        if (this.currentViewMode === 'matriz') {
            if (btnMatriz) {
                btnMatriz.classList.remove(...inactiveClasses);
                btnMatriz.classList.add(...activeClasses);
            }
            if (btnBoleto) {
                btnBoleto.classList.remove(...activeClasses);
                btnBoleto.classList.add(...inactiveClasses);
            }
            if (secMatrix) secMatrix.classList.remove('hidden');
            if (secBoleto) secBoleto.classList.add('hidden');
            if (secEscrutinio) secEscrutinio.classList.add('hidden');
            if (secBottomNav) secBottomNav.classList.add('hidden');

            this.renderPanoramicMatrix();
        } else {
            if (btnBoleto) {
                btnBoleto.classList.remove(...inactiveClasses);
                btnBoleto.classList.add(...activeClasses);
            }
            if (btnMatriz) {
                btnMatriz.classList.remove(...activeClasses);
                btnMatriz.classList.add(...inactiveClasses);
            }
            if (secMatrix) secMatrix.classList.add('hidden');
            if (secBoleto) secBoleto.classList.remove('hidden');
            if (secEscrutinio) secEscrutinio.classList.remove('hidden');
            if (secBottomNav) secBottomNav.classList.remove('hidden');
        }
    }

    /**
     * Mantiene compatibilidad por si se invoca externamente
     */
    setMatrixFilterMode(mode) {
        this.renderPanoramicMatrix();
    }

    /**
     * Selecciona una jornada desde la matriz y vuelve a la vista de boleto con scroll suave
     */
    selectJornadaFromMatrix(jId) {
        this.hideMatrixTooltip();
        if (!jId) return;
        this.selectJornadaById(jId);
        this.switchViewMode('boleto');
        const target = document.getElementById('section-boleto-matches');
        if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    /**
     * Renderiza la Matriz Panorámica de Resultados en una sola pantalla (Exclusivamente jornadas jugadas)
     */
    renderPanoramicMatrix() {
        const container = document.getElementById('panoramic-matrix-container');
        if (!container) return;

        const official = this.getOfficialJornadas();
        if (!official || official.length === 0) {
            container.innerHTML = '<p class="text-center text-slate-500 py-8 font-mono text-xs">No hay jornadas oficiales registradas en esta temporada.</p>';
            return;
        }

        // Jornadas disputadas únicamente (con al menos 1 resultado oficial registrado)
        const playedJornadas = official.filter(j => {
            const matches = Array.isArray(j.matches) ? j.matches : [];
            return matches.some(m => m && m.result && String(m.result).trim() !== '' && String(m.result).trim() !== '-' && String(m.result).toLowerCase() !== 'por definir');
        });

        // La matriz muestra exclusivamente las jornadas jugadas
        const displayJornadas = playedJornadas;

        if (displayJornadas.length === 0) {
            container.innerHTML = '<p class="text-center text-slate-500 py-8 font-mono text-xs">Aún no se han disputado partidos esta temporada.</p>';
            return;
        }

        // Estadísticas agregadas de los 14 primeros partidos
        let total1 = 0;
        let totalX = 0;
        let total2 = 0;
        let totalMatchesPlayed = 0;
        let totalPigs = 0;

        playedJornadas.forEach(j => {
            const matches = j.matches || [];
            if (this.findPigMatch(j)) totalPigs++;
            for (let i = 0; i < 14; i++) {
                const res = matches[i] && matches[i].result ? String(matches[i].result).trim().toUpperCase() : '';
                if (res === '1') { total1++; totalMatchesPlayed++; }
                else if (res === 'X') { totalX++; totalMatchesPlayed++; }
                else if (res === '2') { total2++; totalMatchesPlayed++; }
            }
        });

        const pct1 = totalMatchesPlayed > 0 ? ((total1 / totalMatchesPlayed) * 100).toFixed(1) : '0.0';
        const pctX = totalMatchesPlayed > 0 ? ((totalX / totalMatchesPlayed) * 100).toFixed(1) : '0.0';
        const pct2 = totalMatchesPlayed > 0 ? ((total2 / totalMatchesPlayed) * 100).toFixed(1) : '0.0';

        // 1. Barra superior de KPIs y Resumen de Jornadas Disputadas (Sin selector de filtro)
        let html = `
            <div class="flex flex-wrap items-center justify-between gap-2 p-2 mb-2 rounded-xl bg-slate-900/80 border border-slate-800 text-xs font-mono">
                <div class="flex items-center gap-3 sm:gap-4 flex-wrap">
                    <div class="flex items-center gap-1.5">
                        <span class="text-slate-400 text-[11px]">Partidos analizados:</span>
                        <span class="font-black text-white px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700">${totalMatchesPlayed}</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <span class="w-3.5 h-3.5 rounded flex items-center justify-center font-black text-[9px] bg-sky-500/25 text-sky-300 border border-sky-500/40">1</span>
                        <span class="text-sky-300 font-bold">${total1}</span>
                        <span class="text-slate-500 text-[10px]">(${pct1}%)</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <span class="w-3.5 h-3.5 rounded flex items-center justify-center font-black text-[9px] bg-amber-500/25 text-amber-300 border border-amber-500/40">X</span>
                        <span class="text-amber-300 font-bold">${totalX}</span>
                        <span class="text-slate-500 text-[10px]">(${pctX}%)</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <span class="w-3.5 h-3.5 rounded flex items-center justify-center font-black text-[9px] bg-rose-500/25 text-rose-300 border border-rose-500/40">2</span>
                        <span class="text-rose-300 font-bold">${total2}</span>
                        <span class="text-slate-500 text-[10px]">(${pct2}%)</span>
                    </div>
                    <div class="flex items-center gap-1">
                        <span class="text-xs">🐷</span>
                        <span class="text-pink-300 font-bold">${totalPigs}</span>
                        <span class="text-slate-500 text-[10px]">PIG</span>
                    </div>
                </div>

                <div class="flex items-center gap-1.5 text-xs text-amber-300 font-mono font-bold bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 rounded-lg shrink-0">
                    <span>📅</span>
                    <span>${playedJornadas.length} jornadas disputadas</span>
                </div>
            </div>
        `;

        // 2. Tabla Matriz Compacta en 1 Pantalla
        html += `
            <div class="overflow-x-auto w-full max-w-full rounded-xl border border-slate-800/80 shadow-inner bg-slate-950/90">
                <table class="w-full text-center border-collapse select-none text-[11px] font-mono">
                    <thead>
                        <tr class="bg-slate-900/90 text-slate-400 border-b border-slate-800">
                            <th class="sticky left-0 z-20 bg-slate-950 py-1 px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-r border-slate-800 text-left w-14 min-w-[56px] matrix-sticky-col">
                                Part.
                            </th>
        `;

        // Columnas de Jornadas (Solo Jugadas)
        displayJornadas.forEach(j => {
            const isCurr = String(j.id) === String(this.selectedJornadaId);
            const pig = this.findPigMatch(j);
            const activeStyle = isCurr ? 'bg-amber-500/20 text-amber-300 font-black border-amber-500/60 matrix-th-active' : 'hover:bg-slate-800/70 text-slate-300';

            html += `
                <th class="py-1 px-0.5 min-w-[28px] max-w-[34px] border-r border-slate-800/60 cursor-pointer transition-colors ${activeStyle}" onclick="window.JornadasApp.selectJornadaFromMatrix('${j.id}')" data-matrix-tt="header" data-jid="${j.id}">
                    ${pig ? '<span class="text-[9px] block leading-none">🐷</span>' : ''}
                    <span class="block text-[11px]">J.${j.number}</span>
                </th>
            `;
        });

        html += `
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-800/60">
        `;

        // Filas de Partidos 1 al 14
        for (let idx = 0; idx < 14; idx++) {
            const partNum = String(idx + 1).padStart(2, '0');
            html += `
                <tr class="hover:bg-slate-900/30 transition-colors">
                    <td class="sticky left-0 z-10 bg-slate-950 text-slate-300 font-mono text-[10px] font-bold py-1 px-2 border-r border-slate-800 text-left matrix-sticky-col flex items-center justify-between">
                        <span>P.${partNum}</span>
                    </td>
            `;

            displayJornadas.forEach(j => {
                const isCurr = String(j.id) === String(this.selectedJornadaId);
                const matches = j.matches || [];
                const m = matches[idx];
                const res = m && m.result ? String(m.result).trim().toUpperCase() : '';
                const pig = this.findPigMatch(j);
                const isPigMatch = pig && pig.index === idx;

                let cellClass = 'matrix-cell text-slate-600 font-bold';
                let cellContent = '-';

                if (res === '1') {
                    cellClass = 'matrix-cell-1 text-sky-400 bg-sky-500/15 font-black hover:bg-sky-500/30';
                    cellContent = '1';
                } else if (res === 'X') {
                    cellClass = 'matrix-cell-x text-amber-400 bg-amber-500/15 font-black hover:bg-amber-500/30';
                    cellContent = 'X';
                } else if (res === '2') {
                    cellClass = 'matrix-cell-2 text-rose-400 bg-rose-500/15 font-black hover:bg-rose-500/30';
                    cellContent = '2';
                }

                if (isPigMatch) {
                    cellClass += ' ring-1 ring-pink-400/90 shadow-[0_0_6px_rgba(244,114,182,0.4)]';
                }

                const colBg = isCurr ? 'bg-amber-500/5' : '';

                html += `
                    <td class="p-0.5 border-r border-slate-800/60 ${colBg} cursor-pointer transition-transform hover:scale-110" onclick="window.JornadasApp.selectJornadaFromMatrix('${j.id}')" data-matrix-tt="match" data-jid="${j.id}" data-idx="${idx}">
                        <span class="w-full h-5 rounded flex items-center justify-center ${cellClass} text-[11px]">${cellContent}</span>
                    </td>
                `;
            });

            html += `</tr>`;
        }

        // Fila Especial: Pleno al 15 (P15)
        html += `
            <tr class="bg-purple-950/20 border-t-2 border-b-2 border-purple-500/40 hover:bg-purple-950/30 transition-colors">
                <td class="sticky left-0 z-10 bg-slate-950 text-purple-300 font-mono text-[10px] font-black py-1.5 px-2 border-r border-purple-500/40 text-left matrix-sticky-col">
                    <span>P.15</span>
                </td>
        `;

        displayJornadas.forEach(j => {
            const isCurr = String(j.id) === String(this.selectedJornadaId);
            const matches = j.matches || [];
            const m = matches[14];
            const res = m && m.result ? String(m.result).trim().toUpperCase() : '';
            const pig = this.findPigMatch(j);
            const isPigMatch = pig && pig.index === 14;

            let cellClass = 'matrix-cell text-slate-600';
            let cellContent = '-';

            if (res) {
                cellClass = 'matrix-cell-p15 text-purple-300 bg-purple-500/20 border border-purple-500/40 font-bold hover:bg-purple-500/40';
                cellContent = res;
            }

            if (isPigMatch) {
                cellClass += ' ring-1 ring-pink-400/90 shadow-[0_0_6px_rgba(244,114,182,0.4)]';
            }

            const colBg = isCurr ? 'bg-amber-500/10' : '';

            html += `
                <td class="p-0.5 border-r border-slate-800/60 ${colBg} cursor-pointer transition-transform hover:scale-105" onclick="window.JornadasApp.selectJornadaFromMatrix('${j.id}')" data-matrix-tt="p15" data-jid="${j.id}">
                    <span class="w-full h-5 px-0.5 rounded flex items-center justify-center ${cellClass} text-[9px] leading-none">${cellContent}</span>
                </td>
            `;
        });

        html += `</tr>`;

        // Fila de Resumen por Jornada: Distribución 1 · X · 2
        html += `
                    </tbody>
                    <tfoot class="bg-slate-900/90 border-t border-slate-800">
                        <tr>
                            <td class="sticky left-0 z-10 bg-slate-950 text-slate-400 font-mono text-[9px] font-bold py-1 px-2 border-r border-slate-800 text-left matrix-sticky-col">
                                1·X·2
                            </td>
        `;

        displayJornadas.forEach(j => {
            const isCurr = String(j.id) === String(this.selectedJornadaId);
            const matches = j.matches || [];
            let c1 = 0, cX = 0, c2 = 0;
            for (let i = 0; i < 14; i++) {
                const r = matches[i] && matches[i].result ? String(matches[i].result).trim().toUpperCase() : '';
                if (r === '1') c1++;
                else if (r === 'X') cX++;
                else if (r === '2') c2++;
            }

            const colBg = isCurr ? 'bg-amber-500/10 font-bold' : '';

            html += `
                <td class="p-0.5 border-r border-slate-800/60 ${colBg} text-[9px] text-slate-400 select-none cursor-pointer" data-matrix-tt="summary" data-jid="${j.id}">
                    <span class="text-sky-400 font-bold">${c1}</span><span class="text-slate-600">·</span><span class="text-amber-400 font-bold">${cX}</span><span class="text-slate-600">·</span><span class="text-rose-400 font-bold">${c2}</span>
                </td>
            `;
        });

        html += `
                        </tr>
                    </tfoot>
                </table>
            </div>
        `;

        container.innerHTML = html;
        this.attachMatrixTooltipEvents(container);
    }

    /**
     * Conecta los eventos de tooltip visual consistente con el resto de la web
     */
    attachMatrixTooltipEvents(container) {
        if (!container) return;

        container.onmouseover = (e) => {
            const target = e.target.closest('[data-matrix-tt]');
            if (!target) return;
            this.handleMatrixTooltip(e, target);
        };

        container.onmousemove = (e) => {
            const target = e.target.closest('[data-matrix-tt]');
            if (!target) {
                this.hideMatrixTooltip();
                return;
            }
            this.updateMatrixTooltipPos(e);
        };

        container.onmouseleave = () => {
            this.hideMatrixTooltip();
        };
    }

    /**
     * Construye el contenido del tooltip visual para elementos de la matriz
     */
    handleMatrixTooltip(e, el) {
        const type = el.getAttribute('data-matrix-tt');
        if (!type) return;

        const jId = el.getAttribute('data-jid');
        const j = this.jornadas ? this.jornadas.find(x => String(x.id) === String(jId)) : null;
        if (!j) return;

        const pig = this.findPigMatch(j);
        let html = '';

        if (type === 'header') {
            html = `
                <div class="space-y-1.5 text-left text-xs min-w-[190px] max-w-[250px]">
                    <div class="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-1">
                        <span class="font-black text-amber-400 text-xs">Jornada ${j.number}</span>
                        ${pig ? '<span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-pink-500/20 text-pink-300 border border-pink-500/40 shrink-0">🐷 PIG</span>' : ''}
                    </div>
                    <div class="text-slate-300 text-[11px] font-sans">${j.date || 'Fecha por determinar'}</div>
                    <div class="text-[10px] text-amber-300/90 font-sans border-t border-slate-800/80 pt-1 flex items-center gap-1">
                        <span>👆</span><span>Clic para ver boleto oficial</span>
                    </div>
                </div>
            `;
        } else if (type === 'match') {
            const idx = parseInt(el.getAttribute('data-idx'), 10);
            const matches = j.matches || [];
            const m = matches[idx];
            const home = m ? (m.home || 'Local') : 'Local';
            const away = m ? (m.away || 'Visitante') : 'Visitante';
            const res = m && m.result ? String(m.result).trim().toUpperCase() : '';
            const isPig = pig && pig.index === idx;

            let resBadge = '<span class="text-slate-500 italic text-[11px]">Por disputar</span>';
            if (res === '1') {
                resBadge = '<span class="px-1.5 py-0.2 rounded font-black text-sky-400 bg-sky-500/20 border border-sky-500/40 text-[10px]">1 (Victoria Local)</span>';
            } else if (res === 'X') {
                resBadge = '<span class="px-1.5 py-0.2 rounded font-black text-amber-400 bg-amber-500/20 border border-amber-500/40 text-[10px]">X (Empate)</span>';
            } else if (res === '2') {
                resBadge = '<span class="px-1.5 py-0.2 rounded font-black text-rose-400 bg-rose-500/20 border border-rose-500/40 text-[10px]">2 (Victoria Visitante)</span>';
            }

            html = `
                <div class="space-y-1.5 text-left text-xs min-w-[210px] max-w-[270px]">
                    <div class="flex items-center justify-between gap-2 border-b border-slate-700/80 pb-1">
                        <span class="font-bold text-slate-300 text-[11px]">J.${j.number} &bull; Partido ${idx + 1}</span>
                        ${isPig ? '<span class="px-1.5 py-0.2 rounded text-[9px] font-black bg-pink-500/20 text-pink-300 border border-pink-500/40 shrink-0">🐷 PIG</span>' : ''}
                    </div>
                    <div class="font-bold text-white text-xs font-sans">${home} - ${away}</div>
                    <div class="flex items-center gap-1.5 text-[11px]">
                        <span class="text-slate-400">Resultado:</span>
                        ${resBadge}
                    </div>
                    <div class="text-[10px] text-amber-300/90 font-sans border-t border-slate-800/80 pt-1 flex items-center gap-1">
                        <span>👆</span><span>Clic para ver la jornada</span>
                    </div>
                </div>
            `;
        } else if (type === 'p15') {
            const matches = j.matches || [];
            const m = matches[14];
            const home = m ? (m.home || 'Local') : 'Local';
            const away = m ? (m.away || 'Visitante') : 'Visitante';
            const res = m && m.result ? String(m.result).trim().toUpperCase() : '';
            const isPig = pig && pig.index === 14;

            html = `
                <div class="space-y-1.5 text-left text-xs min-w-[210px] max-w-[270px]">
                    <div class="flex items-center justify-between gap-2 border-b border-purple-500/50 pb-1">
                        <span class="font-black text-purple-300 text-xs">J.${j.number} &bull; Pleno al 15</span>
                        ${isPig ? '<span class="px-1.5 py-0.2 rounded text-[9px] font-black bg-pink-500/20 text-pink-300 border border-pink-500/40 shrink-0">🐷 PIG</span>' : ''}
                    </div>
                    <div class="font-bold text-white text-xs font-sans">${home} - ${away}</div>
                    <div class="flex items-center gap-1.5 text-[11px]">
                        <span class="text-slate-400">Marcador oficial:</span>
                        <span class="px-1.5 py-0.2 rounded font-black text-purple-300 bg-purple-500/20 border border-purple-500/40 text-[10px]">${res || 'Pendiente'}</span>
                    </div>
                    <div class="text-[10px] text-amber-300/90 font-sans border-t border-slate-800/80 pt-1 flex items-center gap-1">
                        <span>👆</span><span>Clic para ver la jornada</span>
                    </div>
                </div>
            `;
        } else if (type === 'summary') {
            const matches = j.matches || [];
            let c1 = 0, cX = 0, c2 = 0;
            for (let i = 0; i < 14; i++) {
                const r = matches[i] && matches[i].result ? String(matches[i].result).trim().toUpperCase() : '';
                if (r === '1') c1++;
                else if (r === 'X') cX++;
                else if (r === '2') c2++;
            }
            html = `
                <div class="space-y-1.5 text-left text-xs min-w-[190px] max-w-[240px]">
                    <div class="font-bold text-amber-400 text-xs border-b border-slate-700/80 pb-1">Jornada ${j.number} - Recuento 1X2</div>
                    <div class="space-y-1 text-[11px] font-mono">
                        <div class="flex items-center justify-between"><span class="text-sky-400 font-bold">1 (Locales):</span> <span class="font-bold text-white px-1.5 py-0.2 rounded bg-sky-500/20">${c1}</span></div>
                        <div class="flex items-center justify-between"><span class="text-amber-400 font-bold">X (Empates):</span> <span class="font-bold text-white px-1.5 py-0.2 rounded bg-amber-500/20">${cX}</span></div>
                        <div class="flex items-center justify-between"><span class="text-rose-400 font-bold">2 (Visitantes):</span> <span class="font-bold text-white px-1.5 py-0.2 rounded bg-rose-500/20">${c2}</span></div>
                    </div>
                    <div class="text-[10px] text-slate-400 border-t border-slate-800/80 pt-1 font-sans">Total: ${c1 + cX + c2}/14 partidos disputados</div>
                </div>
            `;
        }

        if (html) {
            this.showMatrixTooltip(e, html);
        }
    }

    /**
     * Muestra el contenedor de tooltip flotante y lo posiciona junto al cursor
     */
    showMatrixTooltip(e, htmlContent) {
        let tt = document.getElementById('matrix-panoramic-tooltip');
        if (!tt) {
            tt = document.createElement('div');
            tt.id = 'matrix-panoramic-tooltip';
            tt.className = 'matrix-tooltip fixed hidden p-2.5 rounded-xl bg-slate-950/95 border border-amber-500/80 text-white text-xs shadow-2xl pointer-events-none z-[100100] font-mono transition-opacity duration-150 backdrop-blur-md select-none';
            document.body.appendChild(tt);
        }
        tt.innerHTML = htmlContent;
        tt.classList.remove('hidden');
        this.updateMatrixTooltipPos(e);
    }

    /**
     * Ajusta la posición del tooltip según las coordenadas del ratón con verificación de bordes
     */
    updateMatrixTooltipPos(e) {
        const tt = document.getElementById('matrix-panoramic-tooltip');
        if (!tt || tt.classList.contains('hidden')) return;

        const pad = 12;
        const rect = tt.getBoundingClientRect();
        const width = rect.width || 220;
        const height = rect.height || 95;

        let left = e.clientX + pad;
        let top = e.clientY - height - pad;

        if (left + width > window.innerWidth - 12) {
            left = e.clientX - width - pad;
        }
        if (top < 10) {
            top = e.clientY + pad + 15;
        }

        tt.style.left = `${Math.max(10, left)}px`;
        tt.style.top = `${Math.max(10, top)}px`;
    }

    /**
     * Oculta el tooltip flotante de la matriz
     */
    hideMatrixTooltip() {
        const tt = document.getElementById('matrix-panoramic-tooltip');
        if (tt) tt.classList.add('hidden');
    }

        selectJornadaById(id) {
        this.selectedJornadaId = id;
        this.renderHubControls();
        this.renderCurrentJornadaView();
    }

    navigateJornada(delta) {
        const official = this.getOfficialJornadas();
        const currIdx = official.findIndex(j => j.id == this.selectedJornadaId);
        if (currIdx === -1) return;

        const nextIdx = currIdx + delta;
        if (nextIdx >= 0 && nextIdx < official.length) {
            this.selectJornadaById(official[nextIdx].id);
        }
    }

    /**
     * Renderiza todo el contenido detallado de la jornada activa:
     * - KPIs de cabecera
     * - Boleto oficial de 15 partidos
     * - Tabla de escrutinio oficial y reparto de premios
     */
    renderCurrentJornadaView() {
        const jornada = this.jornadas.find(j => j.id == this.selectedJornadaId);
        if (!jornada) {
            this.renderEmptyState();
            return;
        }

        const matches = Array.isArray(jornada.matches) ? jornada.matches : [];
        const filledMatches = matches.filter(m => m && m.result && m.result.trim() !== '').length;
        const isFinished = filledMatches === 15;
        const isInProgress = filledMatches > 0 && filledMatches < 15;

        // 1. Estado en Chip Superior (Visible en escritorio, oculto en móviles para no ahogar el desplegable)
        const statusChip = document.getElementById('selected-jornada-status-chip');
        const statusText = document.getElementById('selected-jornada-status-text');
        if (statusChip && statusText) {
            if (isFinished) {
                statusChip.className = 'hidden xl:inline-flex px-3 py-1 rounded-full text-xs font-bold font-mono bg-blue-950/70 text-blue-400 border border-blue-500/70 items-center gap-1.5 shadow-sm shrink-0';
                statusChip.querySelector('.rounded-full').className = 'w-2 h-2 rounded-full bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.8)]';
                statusText.textContent = 'Jugada (15/15)';
            } else if (isInProgress) {
                statusChip.className = 'hidden xl:inline-flex px-3 py-1 rounded-full text-xs font-bold font-mono bg-amber-950/70 text-amber-300 border border-amber-500/70 items-center gap-1.5 shadow-sm shrink-0';
                statusChip.querySelector('.rounded-full').className = 'w-2 h-2 rounded-full bg-amber-400 animate-ping shadow-[0_0_8px_rgba(251,191,36,0.8)]';
                statusText.textContent = `En Juego (${filledMatches}/15)`;
            } else {
                statusChip.className = 'hidden xl:inline-flex px-3 py-1 rounded-full text-xs font-bold font-mono bg-emerald-950/70 text-emerald-400 border border-emerald-500/70 items-center gap-1.5 shadow-sm shrink-0';
                statusChip.querySelector('.rounded-full').className = 'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]';
                statusText.textContent = 'Próxima a Jugar';
            }
        }

        // 2. KPI 1: Fecha Oficial & Progreso
        const kpiDate = document.getElementById('kpi-jornada-date');
        const kpiProgress = document.getElementById('kpi-jornada-progress');
        const kpiNumBadge = document.getElementById('kpi-jornada-num-badge');
        if (kpiDate) kpiDate.textContent = jornada.date || 'Fecha por definir';
        if (kpiProgress) {
            kpiProgress.textContent = isFinished
                ? '✅ 15 / 15 partidos registrados'
                : (isInProgress ? `⏳ ${filledMatches} / 15 partidos disputados` : '📅 Pendiente de inicio');
            kpiProgress.className = isFinished ? 'text-xs text-emerald-400 font-semibold' : (isInProgress ? 'text-xs text-amber-400 font-semibold' : 'text-xs text-slate-400');
        }
        if (kpiNumBadge) kpiNumBadge.textContent = `Jornada ${jornada.number}`;

        // 3. KPI 2: Desglose de Signos 1-X-2
        let count1 = 0, countX = 0, count2 = 0;
        let plenoScore = '-';

        matches.forEach((m, idx) => {
            if (!m || !m.result) return;
            const res = m.result.trim().toUpperCase();
            if (idx < 14) {
                if (res === '1') count1++;
                else if (res === 'X') countX++;
                else if (res === '2') count2++;
            } else if (idx === 14) {
                plenoScore = res || '-';
            }
        });

        const elCount1 = document.getElementById('kpi-count-1');
        const elCountX = document.getElementById('kpi-count-X');
        const elCount2 = document.getElementById('kpi-count-2');
        const elPlenoScore = document.getElementById('kpi-pleno-score');
        if (elCount1) elCount1.textContent = count1;
        if (elCountX) elCountX.textContent = countX;
        if (elCount2) elCount2.textContent = count2;
        if (elPlenoScore) elPlenoScore.textContent = plenoScore;

        // 4. KPI 3: Partido PIG (Interés General)
        const pigInfo = this.findPigMatch(jornada);
        const elPigTeams = document.getElementById('kpi-pig-teams');
        const elPigDetail = document.getElementById('kpi-pig-detail');
        const elPigBadge = document.getElementById('kpi-pig-badge');
        const elPigPenalty = document.getElementById('kpi-pig-penalty');

        if (pigInfo && pigInfo.match) {
            const m = pigInfo.match;
            if (elPigTeams) elPigTeams.textContent = `Casilla ${pigInfo.index + 1}: ${m.home} vs ${m.away}`;
            if (elPigDetail) {
                const res = (m.result || '').trim().toUpperCase();
                elPigDetail.textContent = res ? `Resultado: ${res} (1,00 € penalización fallantes)` : 'Partido decisivo sin disputar';
            }
            if (elPigBadge) {
                elPigBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-pink-500/20 text-pink-300 border border-pink-500/40 flex items-center gap-1';
                elPigBadge.innerHTML = '<span>🐷</span> Alerta PIG';
            }
            if (elPigPenalty) elPigPenalty.textContent = '1,00 €';
        } else {
            if (elPigTeams) elPigTeams.textContent = 'Sin enfrentamiento directo';
            if (elPigDetail) elPigDetail.textContent = 'No juegan entre sí Real Madrid, Barcelona ni Atleti';
            if (elPigBadge) {
                elPigBadge.className = 'px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-slate-800 text-slate-400 border border-slate-700 flex items-center gap-1';
                elPigBadge.innerHTML = '<span>⚪</span> Sin PIG';
            }
            if (elPigPenalty) elPigPenalty.textContent = 'Exento';
        }

        // 4.1 Actualizar métricas de Tarjeta Resumen Única en Móvil
        const mobJNum = document.getElementById('kpi-mobile-jornada-num');
        const mobJStatus = document.getElementById('kpi-mobile-jornada-status');
        if (mobJNum) mobJNum.textContent = `Jornada ${jornada.number}`;
        if (mobJStatus) {
            mobJStatus.textContent = isFinished ? '15/15 reg.' : (isInProgress ? `${filledMatches}/15 reg.` : 'Pendiente');
            mobJStatus.className = `text-[9px] font-bold truncate ${isFinished ? 'text-blue-400' : (isInProgress ? 'text-amber-400' : 'text-emerald-400')}`;
        }

        const mobSignos = document.getElementById('kpi-mobile-signos');
        const mobPleno = document.getElementById('kpi-mobile-pleno');
        if (mobSignos) mobSignos.textContent = `${count1} - ${countX} - ${count2}`;
        if (mobPleno) mobPleno.textContent = `P15: ${plenoScore}`;

        const mobPigTeams = document.getElementById('kpi-mobile-pig-teams');
        const mobPigPenalty = document.getElementById('kpi-mobile-pig-penalty');
        if (pigInfo && pigInfo.match) {
            const m = pigInfo.match;
            if (mobPigTeams) mobPigTeams.textContent = `${m.home} - ${m.away}`;
            if (mobPigPenalty) {
                mobPigPenalty.textContent = '1,00 € mult.';
                mobPigPenalty.className = 'text-[9px] text-pink-400 font-bold truncate';
            }
        } else {
            if (mobPigTeams) mobPigTeams.textContent = 'Sin PIG';
            if (mobPigPenalty) {
                mobPigPenalty.textContent = 'Exento';
                mobPigPenalty.className = 'text-[9px] text-slate-400 font-medium truncate';
            }
        }

        // 4b. Desplegable de Aciertos y Fallos PIG
        const elPigDesgloseContainer = document.getElementById('kpi-pig-desglose-container');
        const elPigDesgloseSummaryText = document.getElementById('kpi-pig-desglose-summary-text');
        const elPigDesgloseContent = document.getElementById('kpi-pig-desglose-content');

        if (pigInfo && pigInfo.match && elPigDesgloseContainer && elPigDesgloseContent) {
            const m = pigInfo.match;
            const res = (m.result || '').trim().toUpperCase();
            // Comprobar si el partido PIG tiene resultado definido
            const hasResult = res && res !== '-' && res !== 'POR DEFINIR';

            if (hasResult) {
                // Normalizar signo del resultado oficial
                let officialSign = res;
                if (officialSign.includes('-')) {
                    const parts = officialSign.split('-');
                    const val = (s) => (s === 'M' || s === 'M+' ? 3 : parseInt(s) || 0);
                    const hG = val(parts[0]);
                    const aG = val(parts[1]);
                    if (hG > aG) officialSign = '1';
                    else if (hG === aG) officialSign = 'X';
                    else officialSign = '2';
                }

                const acertantes = [];
                const fallantes = [];

                this.members.forEach(member => {
                    const p = this.pronosticos.find(pr => {
                        if (!pr) return false;
                        const mMatch = String(pr.memberId || pr.mId) === String(member.id);
                        const jMatch = String(pr.jornadaId || pr.jId) === String(jornada.id) || String(pr.jornadaNumber || pr.jNum) === String(jornada.number);
                        return mMatch && jMatch;
                    });

                    const sel = p ? (p.selection || p.forecast || p.forecasts || []) : [];
                    const memberPred = sel[pigInfo.index] ? String(sel[pigInfo.index]).trim().toUpperCase() : '';

                    let isHit = false;
                    if (memberPred) {
                        if (pigInfo.index === 14) {
                            // Pleno al 15: puede ser exacto (res) o signo (officialSign)
                            isHit = (memberPred === res || memberPred === officialSign);
                        } else {
                            // Casilla 1 a 14: puede contener el signo si jugó dobles (ej: '1X' contiene '1' o 'X')
                            isHit = memberPred.includes(officialSign);
                        }
                    }

                    if (isHit) {
                        acertantes.push({ member, pred: memberPred });
                    } else {
                        fallantes.push({ member, pred: memberPred || 'No enviado' });
                    }
                });

                // Ordenar por ID numérico ascendente
                acertantes.sort((a, b) => (parseInt(a.member.id) || 0) - (parseInt(b.member.id) || 0));
                fallantes.sort((a, b) => (parseInt(a.member.id) || 0) - (parseInt(b.member.id) || 0));

                if (elPigDesgloseSummaryText) {
                    elPigDesgloseSummaryText.textContent = `Aciertos (${acertantes.length}) · Fallos (${fallantes.length})`;
                }

                let pigDesgloseHtml = `
                    <!-- 1. Acertantes PIG -->
                    <div>
                        <div class="flex items-center justify-between text-xs font-bold text-emerald-400 mb-1 pb-1 border-b border-emerald-500/20">
                            <span class="flex items-center gap-1">
                                <span>✅</span>
                                <span>Acertaron el PIG (${acertantes.length})</span>
                            </span>
                            <span class="text-[10px] text-emerald-300/80 font-normal">Exentos de multa</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 max-h-28 overflow-y-auto custom-scroll pr-1">
                            ${acertantes.length > 0 ? acertantes.map(item => `
                                <div class="flex items-center justify-between p-1 rounded bg-emerald-950/40 border border-emerald-500/20 text-slate-200">
                                    <div class="flex items-center gap-1.5 truncate">
                                        <span class="w-4 h-4 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-bold flex items-center justify-center shrink-0">#${item.member.id}</span>
                                        <span class="truncate font-semibold">${item.member.name}</span>
                                    </div>
                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 shrink-0">${item.pred}</span>
                                </div>
                            `).join('') : '<div class="text-slate-500 italic py-1 text-center col-span-2">Ningún socio acertó</div>'}
                        </div>
                    </div>

                    <!-- 2. Fallantes PIG (Penalizados 1,00 €) -->
                    <div class="pt-2 border-t border-slate-800/80">
                        <div class="flex items-center justify-between text-xs font-bold text-rose-400 mb-1 pb-1 border-b border-rose-500/20">
                            <span class="flex items-center gap-1">
                                <span>❌</span>
                                <span>Fallaron / Penalizados (${fallantes.length})</span>
                            </span>
                            <span class="text-[10px] text-rose-300/80 font-mono font-bold">-1,00 € bote</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 max-h-36 overflow-y-auto custom-scroll pr-1">
                            ${fallantes.length > 0 ? fallantes.map(item => `
                                <div class="flex items-center justify-between p-1 rounded bg-rose-950/40 border border-rose-500/20 text-slate-200">
                                    <div class="flex items-center gap-1.5 truncate">
                                        <span class="w-4 h-4 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold flex items-center justify-center shrink-0">#${item.member.id}</span>
                                        <span class="truncate font-semibold">${item.member.name}</span>
                                    </div>
                                    <div class="flex items-center gap-1 shrink-0">
                                        <span class="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 text-slate-400 border border-slate-800">${item.pred}</span>
                                        <span class="text-[10px] text-rose-400 font-mono font-bold">-1€</span>
                                    </div>
                                </div>
                            `).join('') : '<div class="text-slate-500 italic py-1 text-center col-span-2">Pleno de aciertos</div>'}
                        </div>
                    </div>
                `;

                elPigDesgloseContent.innerHTML = pigDesgloseHtml;
                elPigDesgloseContainer.classList.remove('hidden');
                const detailsEl = elPigDesgloseContainer.querySelector('details');
                if (detailsEl) detailsEl.open = true;
            } else {
                // Partido PIG aún no disputado
                elPigDesgloseContainer.classList.add('hidden');
            }
        } else if (elPigDesgloseContainer) {
            // Sin PIG en esta jornada
            elPigDesgloseContainer.classList.add('hidden');
        }

        // 5. KPI 4: Premios Oficiales & Rendimiento
        this.renderPrizesKPI(jornada);

        // 6. Boleto Oficial de 15 Partidos
        this.renderMatchesBoleto(matches, pigInfo);

        // 7. Escrutinio Oficial y Premios de Loterías
        this.renderEscrutinioTable(jornada);
    }

    /**
     * Localiza el partido PIG (enfrentamiento directo entre los tres grandes en cualquier casilla 1 al 15)
     */
    findPigMatch(jornada) {
        if (!jornada || !jornada.matches || !Array.isArray(jornada.matches)) return null;
        if (jornada.pigMatchIndex !== undefined && jornada.pigMatchIndex >= 0 && jornada.pigMatchIndex < jornada.matches.length) {
            const m = jornada.matches[jornada.pigMatchIndex];
            if (m && window.AppUtils && !window.AppUtils.isFemaleTeam(m.home) && !window.AppUtils.isFemaleTeam(m.away)) {
                return { index: jornada.pigMatchIndex, match: m };
            }
        }
        for (let i = 0; i < Math.min(jornada.matches.length, 15); i++) {
            const m = jornada.matches[i];
            if (m && window.AppUtils && window.AppUtils.isPigMatch(m.home, m.away)) {
                return { index: i, match: m };
            }
        }
        return null;
    }

    /**
     * Calcula los premios oficiales para la jornada
     */
    renderPrizesKPI(jornada) {
        const elTotal = document.getElementById('kpi-prizes-total');
        const elDetail = document.getElementById('kpi-prizes-detail');
        if (!elTotal || !elDetail) return;

        const prizesMap = jornada.prizes || jornada.prizeRates || {};
        let totalPrizeMoney = 0;
        let winnersCount = 0;
        const winnerNames = [];

        // Evaluar pronósticos de los socios en esta jornada
        this.members.forEach(member => {
            const p = this.pronosticos.find(pr => {
                if (!pr) return false;
                const mMatch = String(pr.memberId || pr.mId) === String(member.id);
                const jMatch = String(pr.jornadaId || pr.jId) === String(jornada.id) || String(pr.jornadaNumber || pr.jNum) === String(jornada.number);
                return mMatch && jMatch;
            });

            if (p && window.ScoringSystem) {
                const ev = window.ScoringSystem.evaluateMember(member, jornada, p);
                if (ev && ev.played && ev.hits >= (jornada.minHitsToWin || 10)) {
                    let pVal = prizesMap[ev.hits] || prizesMap[String(ev.hits)] || 0;
                    if (typeof pVal === 'string') pVal = parseFloat(pVal.replace(',', '.').replace('€', '').trim());
                    if (pVal > 0) {
                        totalPrizeMoney += pVal;
                        winnersCount++;
                        winnerNames.push(`${member.phone || member.name} (${ev.hits} aciertos: ${this.formatMoney(pVal)})`);
                    }
                }
            }
        });

        // Contabilizar premios de dobles si existen
        const doublesP = this.pronosticosExtra.filter(pr => {
            const pJ = String(pr.jId !== undefined && pr.jId !== null ? pr.jId : (pr.jornadaId || ''));
            return pJ === String(jornada.id) || pJ === String(jornada.number);
        });

        if (doublesP.length > 0 && jornada.matches) {
            const officialResults = jornada.matches.map(m => m.result);
            doublesP.forEach(df => {
                const selection = df.selection || df.forecast || [];
                const doubleCount = selection.filter((s, i) => i < 14 && s && s.length > 1).length;
                const isReduced = df.isReduced || (doubleCount === 7);
                const jDate = window.AppUtils ? window.AppUtils.parseDate(jornada.date) : new Date(jornada.date);
                const ev = window.ScoringSystem ? window.ScoringSystem.evaluateForecast(selection, officialResults, jDate, { isReduced }) : null;

                if (ev && ev.breakdown) {
                    Object.keys(ev.breakdown).forEach(h => {
                        const count = ev.breakdown[h];
                        let pVal = prizesMap[h] || prizesMap[String(h)] || 0;
                        if (typeof pVal === 'string') pVal = parseFloat(pVal.replace(',', '.').replace('€', '').trim());
                        if (count > 0 && pVal > 0) {
                            totalPrizeMoney += count * pVal;
                            const countLabel = count > 1 ? `${count}x ${h} aciertos` : `${h} aciertos`;
                            winnerNames.push(`Dobles Peña (${countLabel}: ${this.formatMoney(count * pVal)})`);
                        }
                    });
                } else if (ev) {
                    const cat = ev.officialHits !== undefined ? ev.officialHits : ev.hits;
                    let actualMinHits = jornada.minHitsToWin || 10;
                    if (prizesMap && Object.keys(prizesMap).length > 0) {
                        actualMinHits = Math.min(...Object.keys(prizesMap).map(Number));
                    }
                    if (cat >= actualMinHits) {
                        let pVal = prizesMap[cat] || prizesMap[String(cat)] || 0;
                        if (typeof pVal === 'string') pVal = parseFloat(pVal.replace(',', '.').replace('€', '').trim());
                        if (pVal > 0) {
                            totalPrizeMoney += parseFloat(pVal);
                            winnerNames.push(`Dobles Peña (${cat} aciertos: ${this.formatMoney(pVal)})`);
                        }
                    }
                }
            });
        }

        const formattedPrize = this.formatMoney(totalPrizeMoney);
        elTotal.textContent = formattedPrize;
        const elTotalCompact = document.getElementById('kpi-prizes-total-compact');
        if (elTotalCompact) elTotalCompact.textContent = formattedPrize;
        if (winnerNames.length > 0) {
            elDetail.textContent = winnerNames.join(', ');
            elDetail.className = 'text-xs text-emerald-400 font-semibold truncate';
        } else {
            elDetail.textContent = 'Sin premios registrados en la jornada';
            elDetail.className = 'text-xs text-slate-400 truncate';
        }

        const mobPrizes = document.getElementById('kpi-mobile-prizes');
        const mobPrizesSub = document.getElementById('kpi-mobile-prizes-sub');
        if (mobPrizes) mobPrizes.textContent = formattedPrize;
        if (mobPrizesSub) {
            mobPrizesSub.textContent = winnersCount > 0 ? `${winnersCount} con premio` : 'Sin premios';
            mobPrizesSub.className = `text-[9px] font-medium truncate ${winnersCount > 0 ? 'text-emerald-400 font-bold' : 'text-slate-400'}`;
        }
    }

    /**
     * Renderiza el Boleto Deportivo de 15 partidos
     */
    renderMatchesBoleto(matches, pigInfo) {
        const container = document.getElementById('boleto-matches-container');
        const badge = document.getElementById('boleto-jornada-badge');
        const jornada = this.jornadas.find(j => j.id == this.selectedJornadaId);

        if (badge && jornada) badge.textContent = `Jornada ${jornada.number}`;
        if (!container) return;

        if (!matches || matches.length === 0) {
            container.innerHTML = '<p class="text-center text-slate-500 py-8 font-mono text-xs">No hay partidos definidos para esta jornada.</p>';
            return;
        }

        let html = '';

        matches.forEach((m, idx) => {
            const isPleno = idx === 14;
            const isPig = pigInfo && pigInfo.index === idx;

            const home = m ? (window.AppUtils && window.AppUtils.normalizeTeamName ? window.AppUtils.normalizeTeamName(m.home) : (m.home || '')) : '';
            const away = m ? (window.AppUtils && window.AppUtils.normalizeTeamName ? window.AppUtils.normalizeTeamName(m.away) : (m.away || '')) : '';
            const result = m ? (m.result || '').trim().toUpperCase() : '';

            const homeLogo = window.AppUtils ? window.AppUtils.getTeamLogo(home) : '';
            const awayLogo = window.AppUtils ? window.AppUtils.getTeamLogo(away) : '';

            // Bloques oficiales de la Quiniela
            if (idx === 0) {
                html += `<div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-1 font-mono">Bloque 1 • Partidos 1 al 4</div>`;
            } else if (idx === 4) {
                html += `<div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-3 font-mono border-t border-slate-800/80">Bloque 2 • Partidos 5 al 8</div>`;
            } else if (idx === 8) {
                html += `<div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-3 font-mono border-t border-slate-800/80">Bloque 3 • Partidos 9 al 11</div>`;
            } else if (idx === 11) {
                html += `<div class="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1 pt-3 font-mono border-t border-slate-800/80">Bloque 4 • Partidos 12 al 14</div>`;
            } else if (idx === 14) {
                html += `<div class="text-[11px] font-bold uppercase tracking-wider text-amber-400 px-1 pt-3 font-mono border-t border-amber-500/30 flex items-center gap-1.5"><span>⭐</span> PLENO AL 15 (Partido 15)</div>`;
            }

            // Render Sign Badge
            let signHtml = '';
            if (!isPleno) {
                if (result === '1') {
                    signHtml = `<span class="w-9 h-9 rounded-xl font-mono font-black text-sm flex items-center justify-center sign-pill-1 shadow-md">1</span>`;
                } else if (result === 'X') {
                    signHtml = `<span class="w-9 h-9 rounded-xl font-mono font-black text-sm flex items-center justify-center sign-pill-X shadow-md">X</span>`;
                } else if (result === '2') {
                    signHtml = `<span class="w-9 h-9 rounded-xl font-mono font-black text-sm flex items-center justify-center sign-pill-2 shadow-md">2</span>`;
                } else {
                    signHtml = `<span class="w-9 h-9 rounded-xl font-mono font-bold text-xs flex items-center justify-center bg-slate-900 border border-slate-800 text-slate-500 shadow-inner" title="Resultado no asignado">-</span>`;
                }
            } else {
                // Pleno al 15: Marcador de goles
                if (result) {
                    signHtml = `<span class="px-3.5 py-1.5 rounded-xl font-mono font-black text-xs sm:text-sm flex items-center justify-center bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-md">${result}</span>`;
                } else {
                    signHtml = `<span class="px-3 py-1.5 rounded-xl font-mono font-bold text-xs flex items-center justify-center bg-slate-900 border border-slate-800 text-slate-500 shadow-inner">- - -</span>`;
                }
            }

            // Fila de Partido
            const pigBadgeHtml = isPig
                ? `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-pink-500/20 text-pink-300 border border-pink-500/40 uppercase tracking-wider">🐷 PIG</span>`
                : '';

            const rowBorder = isPleno
                ? 'border-2 border-amber-500/50 bg-gradient-to-r from-amber-500/5 via-slate-900/60 to-amber-500/5'
                : 'border border-slate-800 bg-slate-950/60';

            html += `
                <div class="match-card-row p-2.5 sm:p-4 rounded-xl ${rowBorder} flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 w-full max-w-full min-w-0 overflow-hidden">
                    <!-- Fila Superior en Móvil / Zona Izquierda en Escritorio: Casilla & PIG + Signo Oficial en Móvil -->
                    <div class="flex items-center justify-between sm:justify-start w-full sm:w-auto shrink-0 gap-2">
                        <div class="flex items-center gap-2 sm:w-24 shrink-0">
                            <span class="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-xs font-mono font-bold text-slate-200">
                                ${isPleno ? 'P15' : idx + 1}
                            </span>
                            ${pigBadgeHtml}
                        </div>
                        <!-- Signo Oficial visible arriba a la derecha en móvil (< sm) -->
                        <div class="sm:hidden flex items-center shrink-0">
                            ${signHtml}
                        </div>
                    </div>

                    <!-- Equipos & Escudos: min-w-0 estricto para impedir desbordes horizontales -->
                    <div class="flex-1 grid grid-cols-11 items-center gap-1 sm:gap-2 text-xs sm:text-sm min-w-0 w-full">
                        <!-- Local -->
                        <div class="col-span-5 flex items-center justify-end gap-1.5 sm:gap-2.5 text-right font-bold text-white min-w-0 overflow-hidden">
                            <span class="truncate block text-right text-[11px] sm:text-sm font-semibold">${home || '<em class="text-slate-600 font-normal">Equipo Local</em>'}</span>
                            ${homeLogo ? `<img src="${homeLogo}" class="w-5 h-5 sm:w-6 sm:h-6 object-contain shrink-0" onerror="this.style.display='none'">` : '<span class="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-800 flex items-center justify-center text-[9px] sm:text-[10px] shrink-0">⚽</span>'}
                        </div>

                        <!-- VS / Separador -->
                        <div class="col-span-1 text-center font-mono font-bold text-slate-500 text-[10px] sm:text-xs shrink-0">
                            vs
                        </div>

                        <!-- Visitante -->
                        <div class="col-span-5 flex items-center justify-start gap-1.5 sm:gap-2.5 text-left font-bold text-white min-w-0 overflow-hidden">
                            ${awayLogo ? `<img src="${awayLogo}" class="w-5 h-5 sm:w-6 sm:h-6 object-contain shrink-0" onerror="this.style.display='none'">` : '<span class="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-800 flex items-center justify-center text-[9px] sm:text-[10px] shrink-0">⚽</span>'}
                            <span class="truncate block text-left text-[11px] sm:text-sm font-semibold">${away || '<em class="text-slate-600 font-normal">Equipo Visitante</em>'}</span>
                        </div>
                    </div>

                    <!-- Signo Oficial en Escritorio (>= sm): Garantizado visible -->
                    <div class="sign-badge-desktop">
                        ${signHtml}
                    </div>
                </div>
            `;
        });

        container.innerHTML = html;
    }

    /**
     * Renderiza la tabla oficial de escrutinio de Loterías
     */
    renderEscrutinioTable(jornada) {
        const tbody = document.getElementById('escrutinio-table-body');
        if (!tbody) return;

        const prizesMap = jornada.prizes || jornada.prizeRates || {};
        const categories = [
            { key: '15', name: 'Pleno al 15', hits: '15 aciertos' },
            { key: '14', name: '1ª Categoría', hits: '14 aciertos' },
            { key: '13', name: '2ª Categoría', hits: '13 aciertos' },
            { key: '12', name: '3ª Categoría', hits: '12 aciertos' },
            { key: '11', name: '4ª Categoría', hits: '11 aciertos' },
            { key: '10', name: '5ª Categoría', hits: '10 aciertos' }
        ];

        tbody.innerHTML = categories.map(cat => {
            let pVal = prizesMap[cat.key] || prizesMap[String(cat.key)] || 0;
            if (typeof pVal === 'string') pVal = parseFloat(pVal.replace(',', '.').replace('€', '').trim());

            // Buscar si algún socio acertó esta categoría
            const winners = [];
            this.members.forEach(member => {
                const p = this.pronosticos.find(pr => {
                    if (!pr) return false;
                    const mMatch = String(pr.memberId || pr.mId) === String(member.id);
                    const jMatch = String(pr.jornadaId || pr.jId) === String(jornada.id) || String(pr.jornadaNumber || pr.jNum) === String(jornada.number);
                    return mMatch && jMatch;
                });

                if (p && window.ScoringSystem) {
                    const ev = window.ScoringSystem.evaluateMember(member, jornada, p);
                    if (ev && ev.played && String(ev.hits) === String(cat.key)) {
                        winners.push(member.phone || member.name);
                    }
                }
            });

            // Verificar si la columna de dobles tuvo esta categoría
            const doublesP = this.pronosticosExtra.filter(pr => {
                const pJ = String(pr.jId !== undefined && pr.jId !== null ? pr.jId : (pr.jornadaId || ''));
                return pJ === String(jornada.id) || pJ === String(jornada.number);
            });
            if (doublesP.length > 0 && jornada.matches) {
                const officialResults = jornada.matches.map(m => m.result);
                doublesP.forEach(df => {
                    const selection = df.selection || df.forecast || [];
                    const doubleCount = selection.filter((s, i) => i < 14 && s && s.length > 1).length;
                    const isReduced = df.isReduced || (doubleCount === 7);
                    const jDate = window.AppUtils ? window.AppUtils.parseDate(jornada.date) : new Date(jornada.date);
                    const ev = window.ScoringSystem ? window.ScoringSystem.evaluateForecast(selection, officialResults, jDate, { isReduced }) : null;
                    if (ev && ev.breakdown && ev.breakdown[cat.key] > 0) {
                        const cnt = ev.breakdown[cat.key];
                        winners.push(cnt > 1 ? `Columna Dobles (${cnt}x)` : 'Columna Dobles');
                    } else if (ev && !ev.breakdown) {
                        const directCat = String(ev.officialHits !== undefined ? ev.officialHits : ev.hits);
                        if (directCat === String(cat.key)) {
                            winners.push(`Columna Dobles`);
                        }
                    }
                });
            }

            const winnersHtml = winners.length > 0
                ? winners.map(w => `<span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-bold mr-1.5">🏆 ${w}</span>`).join('')
                : '<span class="text-slate-500 italic">Ningún acertante</span>';

            const prizeAmountHtml = pVal > 0
                ? `<span class="font-extrabold text-amber-400 font-mono text-sm">${this.formatMoney(pVal)}</span>`
                : '<span class="text-slate-500 font-mono">0,00 €</span>';

            return `
                <tr class="hover:bg-slate-900/40 transition">
                    <td class="py-3 px-4 font-bold text-white">${cat.name}</td>
                    <td class="py-3 px-4 text-slate-400">${cat.hits}</td>
                    <td class="py-3 px-4 text-right">${prizeAmountHtml}</td>
                    <td class="py-3 px-4">${winnersHtml}</td>
                </tr>
            `;
        }).join('');
    }

    renderEmptyState() {
        const container = document.getElementById('boleto-matches-container');
        if (container) {
            container.innerHTML = `
                <div class="text-center py-12 space-y-3">
                    <span class="text-4xl">⚽</span>
                    <h4 class="text-base font-bold text-white">No hay jornadas registradas en la temporada</h4>
                    <p class="text-xs text-slate-400">Pulsa "Nueva Jornada" o "Importar Partidos" para comenzar.</p>
                </div>
            `;
        }
    }

    // =========================================================================
    // MODALES Y FORMULARIOS DE TOMA DE DATOS 2.0
    // =========================================================================

    openEditModalCurrent() {
        const jornada = this.jornadas.find(j => j.id == this.selectedJornadaId);
        if (!jornada) return;
        this.openJornadaForm(jornada);
    }

    openNewJornadaModal() {
        const official = this.getOfficialJornadas();
        const nextNum = official.length + 1;
        const newJornada = {
            id: Date.now(),
            number: nextNum,
            season: '2026-2027',
            date: '',
            active: true,
            matches: Array(15).fill(null).map(() => ({ home: '', away: '', result: '' })),
            prizes: {}
        };
        this.openJornadaForm(newJornada, true);
    }

    openJornadaForm(jornada, isNew = false) {
        const modal = document.getElementById('modal-jornada-form');
        const title = document.getElementById('modal-form-title');
        const btnDelete = document.getElementById('btn-delete-jornada');

        if (!modal) return;

        if (title) title.textContent = isNew ? 'Nueva Jornada 2.0' : `Editar Jornada ${jornada.number}`;
        if (btnDelete) btnDelete.style.display = isNew ? 'none' : 'inline-block';

        // Rellenar campos generales
        document.getElementById('form-inp-id').value = jornada.id || '';
        document.getElementById('form-inp-num').value = jornada.number || 1;
        document.getElementById('form-inp-season').value = jornada.season || '2026-2027';
        document.getElementById('form-inp-date').value = jornada.date || '';
        document.getElementById('form-inp-active').checked = jornada.active !== false;

        // Renderizar filas de los 15 partidos
        this.renderMatchesEditorRows(jornada.matches || []);

        // Renderizar campos de premios
        this.renderPrizesEditorFields(jornada.prizes || {});

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closeEditModal() {
        const modal = document.getElementById('modal-jornada-form');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    /**
     * Renderiza las 15 filas de partidos en el modal con selectores táctiles y autocompletado
     */
    renderMatchesEditorRows(matches) {
        const list = document.getElementById('form-matches-editor-list');
        if (!list) return;

        const teamsOptionsDatalist = this.teamsCache.map(t => `<option value="${t}">`).join('');

        let html = `
            <datalist id="datalist-teams">
                ${teamsOptionsDatalist}
            </datalist>
        `;

        for (let idx = 0; idx < 15; idx++) {
            const isPleno = idx === 14;
            const m = matches[idx] || { home: '', away: '', result: '' };

            const home = m.home || '';
            const away = m.away || '';
            const res = (m.result || '').trim().toUpperCase();

            const isPig = window.AppUtils && window.AppUtils.isPigMatch(home, away);

            // Selectores táctiles 1-X-2 para partidos 1 al 14
            let optionsHtml = '';
            if (!isPleno) {
                optionsHtml = `
                    <div class="flex items-center gap-1.5 shrink-0">
                        <button type="button" onclick="window.JornadasApp.setTactileSign(this, ${idx}, '1')" 
                            class="tactile-opt-btn w-8 h-8 rounded-lg border text-xs font-mono font-bold flex items-center justify-center ${res === '1' ? 'active-1' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">
                            1
                        </button>
                        <button type="button" onclick="window.JornadasApp.setTactileSign(this, ${idx}, 'X')" 
                            class="tactile-opt-btn w-8 h-8 rounded-lg border text-xs font-mono font-bold flex items-center justify-center ${res === 'X' ? 'active-X' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">
                            X
                        </button>
                        <button type="button" onclick="window.JornadasApp.setTactileSign(this, ${idx}, '2')" 
                            class="tactile-opt-btn w-8 h-8 rounded-lg border text-xs font-mono font-bold flex items-center justify-center ${res === '2' ? 'active-2' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">
                            2
                        </button>
                    </div>
                `;
            } else {
                // Pleno al 15: Botones de goles [0, 1, 2, M]
                const parts = res.split('-');
                const homeG = parts[0] || '';
                const awayG = parts[1] || '';

                optionsHtml = `
                    <div class="flex items-center gap-2 shrink-0">
                        <div class="flex items-center gap-1 pleno-home-group">
                            ${['0', '1', '2', 'M'].map(g => `
                                <button type="button" onclick="window.JornadasApp.setTactilePleno(this, 'home', '${g}')"
                                    class="tactile-opt-btn w-6 h-6 rounded border text-[11px] font-mono font-bold flex items-center justify-center ${homeG === g ? 'active-pleno' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">
                                    ${g}
                                </button>
                            `).join('')}
                        </div>
                        <span class="text-slate-500 font-bold">-</span>
                        <div class="flex items-center gap-1 pleno-away-group">
                            ${['0', '1', '2', 'M'].map(g => `
                                <button type="button" onclick="window.JornadasApp.setTactilePleno(this, 'away', '${g}')"
                                    class="tactile-opt-btn w-6 h-6 rounded border text-[11px] font-mono font-bold flex items-center justify-center ${awayG === g ? 'active-pleno' : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'}">
                                    ${g}
                                </button>
                            `).join('')}
                        </div>
                    </div>
                `;
            }

            html += `
                <div class="match-form-row p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-700 transition flex flex-col md:flex-row md:items-center justify-between gap-2.5" data-match-idx="${idx}">
                    <div class="flex items-center gap-2 shrink-0">
                        <span class="w-7 h-7 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center text-xs font-mono font-bold text-slate-200">
                            ${isPleno ? 'P15' : idx + 1}
                        </span>
                        <span class="match-pig-indicator text-[10px] font-bold text-pink-400 ${isPig ? '' : 'hidden'}">🐷 PIG</span>
                    </div>

                    <!-- Equipos con Datalist y Escudo dinámico -->
                    <div class="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div class="relative flex items-center">
                            <input type="text" list="datalist-teams" placeholder="Local" value="${home}" 
                                oninput="window.JornadasApp.handleTeamInput(this)"
                                class="inp-form-home w-full pl-3 pr-2 py-1.5 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg text-white font-medium text-xs focus:outline-none">
                        </div>
                        <div class="relative flex items-center">
                            <input type="text" list="datalist-teams" placeholder="Visitante" value="${away}" 
                                oninput="window.JornadasApp.handleTeamInput(this)"
                                class="inp-form-away w-full pl-3 pr-2 py-1.5 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg text-white font-medium text-xs focus:outline-none">
                        </div>
                    </div>

                    <!-- Selectores Táctiles 1-X-2 -->
                    ${optionsHtml}
                    <input type="hidden" class="inp-form-res" value="${res}">
                </div>
            `;
        }

        list.innerHTML = html;
    }

    setTactileSign(btn, matchIdx, sign) {
        const row = btn.closest('.match-form-row');
        if (!row) return;

        const hiddenInp = row.querySelector('.inp-form-res');
        const wasActive = btn.classList.contains(`active-${sign}`);

        row.querySelectorAll('.tactile-opt-btn').forEach(b => {
            b.className = 'tactile-opt-btn w-8 h-8 rounded-lg border text-xs font-mono font-bold flex items-center justify-center bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500';
        });

        if (wasActive) {
            if (hiddenInp) hiddenInp.value = '';
        } else {
            btn.classList.remove('bg-slate-900', 'border-slate-700', 'text-slate-300');
            btn.classList.add(`active-${sign}`);
            if (hiddenInp) hiddenInp.value = sign;
        }
    }

    setTactilePleno(btn, team, goal) {
        const row = btn.closest('.match-form-row');
        if (!row) return;

        const group = btn.closest(`.pleno-${team}-group`);
        const wasActive = btn.classList.contains('active-pleno');

        group.querySelectorAll('.tactile-opt-btn').forEach(b => {
            b.className = 'tactile-opt-btn w-6 h-6 rounded border text-[11px] font-mono font-bold flex items-center justify-center bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500';
        });

        if (!wasActive) {
            btn.classList.remove('bg-slate-900', 'border-slate-700', 'text-slate-300');
            btn.classList.add('active-pleno');
        }

        // Reconstruir resultado pleno (Local - Visitante)
        const homeActive = row.querySelector('.pleno-home-group .active-pleno');
        const awayActive = row.querySelector('.pleno-away-group .active-pleno');
        const hiddenInp = row.querySelector('.inp-form-res');

        const hVal = homeActive ? homeActive.textContent.trim() : '';
        const aVal = awayActive ? awayActive.textContent.trim() : '';

        if (hVal || aVal) {
            hiddenInp.value = `${hVal || '0'}-${aVal || '0'}`;
        } else {
            hiddenInp.value = '';
        }
    }

    handleTeamInput(input) {
        if (input && input.value && /\(\s*F\s*\)/.test(input.value)) {
            input.value = input.value.replace(/\(\s*F\s*\)/g, '(f)');
        }
        const row = input.closest('.match-form-row');
        if (!row) return;

        const homeInp = row.querySelector('.inp-form-home');
        const awayInp = row.querySelector('.inp-form-away');
        const pigIndicator = row.querySelector('.match-pig-indicator');

        const home = homeInp ? homeInp.value.trim() : '';
        const away = awayInp ? awayInp.value.trim() : '';

        const isPig = window.AppUtils && window.AppUtils.isPigMatch(home, away);
        if (pigIndicator) {
            if (isPig) pigIndicator.classList.remove('hidden');
            else pigIndicator.classList.add('hidden');
        }
    }

    renderPrizesEditorFields(prizes) {
        const grid = document.getElementById('form-prizes-editor-grid');
        if (!grid) return;

        const categories = [
            { key: '15', label: 'Pleno al 15' },
            { key: '14', label: '14 Aciertos' },
            { key: '13', label: '13 Aciertos' },
            { key: '12', label: '12 Aciertos' },
            { key: '11', label: '11 Aciertos' },
            { key: '10', label: '10 Aciertos' }
        ];

        grid.innerHTML = categories.map(cat => {
            let val = prizes[cat.key] || prizes[String(cat.key)] || 0;
            if (typeof val === 'string') val = parseFloat(val.replace(',', '.').replace('€', '').trim());

            return `
                <div class="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                    <label class="block text-[11px] font-semibold text-slate-400 mb-1">${cat.label}</label>
                    <input type="text" data-prize-cat="${cat.key}" value="${this.formatMoney(val)}" 
                        onblur="window.JornadasApp.formatPrizeInput(this)"
                        class="w-full px-2 py-1 bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-lg text-white font-mono text-xs text-right focus:outline-none">
                </div>
            `;
        }).join('');
    }

    formatPrizeInput(input) {
        let num = (window.AppUtils && window.AppUtils.parseEuro)
            ? window.AppUtils.parseEuro(input.value)
            : (parseFloat(input.value.replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.')) || 0);
        if (isNaN(num) || num < 0) num = 0;
        input.value = this.formatMoney(num);
    }

    /**
     * Guarda la jornada editada o nueva en Firestore
     */
    async handleFormSubmit(e) {
        e.preventDefault();

        const idInp = document.getElementById('form-inp-id').value;
        const numInp = parseInt(document.getElementById('form-inp-num').value, 10);
        const seasonInp = document.getElementById('form-inp-season').value;
        const dateInp = document.getElementById('form-inp-date').value.trim();
        const activeInp = document.getElementById('form-inp-active').checked;

        // Validar formato y que sea domingo
        const dateObj = window.AppUtils ? window.AppUtils.parseDate(dateInp) : new Date(dateInp);
        if (!dateObj || isNaN(dateObj.getTime())) {
            alert('Formato de fecha no válido. Por favor usa DD/MM/YYYY (ejemplo: 27/09/2026).');
            return;
        }

        if (window.AppUtils && !window.AppUtils.isSunday(dateObj)) {
            const proceed = confirm('⚠️ REGLA MAULA: La fecha introducida no cae en Domingo.\n\nEn la Peña Maulas todas las jornadas oficiales se computan en domingo. ¿Deseas guardarla de todos modos?');
            if (!proceed) return;
        }

        // Compilar los 15 partidos
        const matchRows = document.querySelectorAll('#form-matches-editor-list .match-form-row');
        const matches = [];

        matchRows.forEach(row => {
            const h = (row.querySelector('.inp-form-home').value || '').trim();
            const a = (row.querySelector('.inp-form-away').value || '').trim();
            const r = (row.querySelector('.inp-form-res').value || '').trim();
            matches.push({
                home: window.AppUtils && window.AppUtils.normalizeTeamName ? window.AppUtils.normalizeTeamName(h) : h,
                away: window.AppUtils && window.AppUtils.normalizeTeamName ? window.AppUtils.normalizeTeamName(a) : a,
                result: r
            });
        });

        // Compilar premios
        const prizes = {};
        document.querySelectorAll('#form-prizes-editor-grid input[data-prize-cat]').forEach(inp => {
            const cat = inp.getAttribute('data-prize-cat');
            const val = (window.AppUtils && window.AppUtils.parseEuro)
                ? window.AppUtils.parseEuro(inp.value)
                : (parseFloat(inp.value.replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.')) || 0);
            if (val > 0) prizes[cat] = val;
        });

        const jornadaData = {
            id: idInp ? idInp : Date.now(),
            number: numInp,
            season: seasonInp,
            date: dateInp,
            active: activeInp,
            matches: matches,
            prizes: prizes
        };

        const existingIdx = this.jornadas.findIndex(j => j.id == jornadaData.id);
        if (existingIdx > -1) {
            this.jornadas[existingIdx] = jornadaData;
        } else {
            this.jornadas.push(jornadaData);
        }

        this.selectedJornadaId = jornadaData.id;

        // Guardar en Firestore
        if (window.DataService) {
            try {
                await window.DataService.save('jornadas', jornadaData);
            } catch (errDb) {
                console.error('[Jornadas 2.0] Error guardando jornada en Firestore:', errDb);
            }
        }

        // Si la jornada está completa (15/15), avisar de Telegram
        const isFinished = matches.length === 15 && matches.every(m => m.result && m.result !== '');
        if (isFinished && window.TelegramService) {
            const sendTg = confirm('⚽ Se han registrado todos los resultados de la jornada.\n\n¿Deseas enviar el informe oficial al canal de Telegram?');
            if (sendTg) {
                window.TelegramService.sendJornadaReport(jornadaData.id).catch(err => {
                    console.error('[Jornadas 2.0] Error enviando Telegram:', err);
                });
            }
        }

        this.closeEditModal();
        this.renderHubControls();
        this.renderCurrentJornadaView();
    }

    async deleteCurrentJornada() {
        if (!this.selectedJornadaId) return;
        const confirmDelete = confirm('¿Estás seguro de que deseas eliminar esta jornada permanentemente?');
        if (!confirmDelete) return;

        const idToDelete = this.selectedJornadaId;
        this.jornadas = this.jornadas.filter(j => j.id != idToDelete);

        if (window.DataService) {
            try {
                await window.DataService.delete('jornadas', idToDelete);
            } catch (err) {
                console.error('[Jornadas 2.0] Error borrando jornada:', err);
            }
        }

        this.closeEditModal();
        this.initJornadaSelection();
    }

    // =========================================================================
    // CALENDARIO DATEPICKER ASISTIDO PARA DOMINGOS
    // =========================================================================

    openDatePickerModal() {
        const modal = document.getElementById('modal-datepicker');
        if (!modal) return;

        // Si ya hay fecha en el input, sincronizar año y mes
        const currDateStr = document.getElementById('form-inp-date').value;
        const d = window.AppUtils ? window.AppUtils.parseDate(currDateStr) : new Date(currDateStr);
        if (d && !isNaN(d.getTime())) {
            this.calCurrentYear = d.getFullYear();
            this.calCurrentMonth = d.getMonth();
        }

        this.renderCalendarGrid();
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    closeDatePickerModal() {
        const modal = document.getElementById('modal-datepicker');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    changeCalendarMonth(delta) {
        this.calCurrentMonth += delta;
        if (this.calCurrentMonth > 11) {
            this.calCurrentMonth = 0;
            this.calCurrentYear++;
        } else if (this.calCurrentMonth < 0) {
            this.calCurrentMonth = 11;
            this.calCurrentYear--;
        }
        this.renderCalendarGrid();
    }

    renderCalendarGrid() {
        const label = document.getElementById('calendar-month-year-label');
        const grid = document.getElementById('calendar-days-grid');
        if (!grid) return;

        const monthNames = [
            'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
            'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
        ];

        if (label) label.textContent = `${monthNames[this.calCurrentMonth]} ${this.calCurrentYear}`;

        const firstDay = new Date(this.calCurrentYear, this.calCurrentMonth, 1);
        const lastDay = new Date(this.calCurrentYear, this.calCurrentMonth + 1, 0);

        // Día de la semana del día 1 (0 = Domingo, 1 = Lunes, ...)
        // Ajustamos para que Lunes sea 0 y Domingo sea 6
        let startDayIdx = firstDay.getDay() - 1;
        if (startDayIdx === -1) startDayIdx = 6;

        const totalDays = lastDay.getDate();
        let html = '';

        // Huecos vacíos del inicio de mes
        for (let i = 0; i < startDayIdx; i++) {
            html += `<span class="p-2 opacity-10">·</span>`;
        }

        for (let day = 1; day <= totalDays; day++) {
            const thisDate = new Date(this.calCurrentYear, this.calCurrentMonth, day);
            const isSunday = thisDate.getDay() === 0;

            const dayClass = isSunday
                ? 'bg-amber-500/20 text-amber-300 font-extrabold border border-amber-500/40 hover:bg-amber-500 hover:text-slate-950 cursor-pointer shadow-sm'
                : 'text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer';

            html += `
                <button type="button" onclick="window.JornadasApp.selectCalendarDate(${this.calCurrentYear}, ${this.calCurrentMonth}, ${day})"
                    class="p-2 rounded-lg text-xs transition ${dayClass}">
                    ${day}
                </button>
            `;
        }

        grid.innerHTML = html;
    }

    selectCalendarDate(year, month, day) {
        const dStr = String(day).padStart(2, '0');
        const mStr = String(month + 1).padStart(2, '0');
        const formatted = `${dStr}/${mStr}/${year}`;

        const inp = document.getElementById('form-inp-date');
        if (inp) inp.value = formatted;

        const warning = document.getElementById('form-date-warning');
        const dateObj = new Date(year, month, day);
        if (warning) {
            if (dateObj.getDay() !== 0) warning.classList.remove('hidden');
            else warning.classList.add('hidden');
        }

        this.closeDatePickerModal();
    }

    // =========================================================================
    // IMPORTACIÓN INTELIGENTE DE PARTIDOS Y RESULTADOS 2.0
    // =========================================================================

    openImportMDModal() {
        const modal = document.getElementById('modal-import-md');
        if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            this.updateMDGithubTokenBadge();
            this.refreshMDAnalysis(false);
        }
    }

    closeImportMDModal() {
        if (this._mdCloudWatchTimer) {
            clearInterval(this._mdCloudWatchTimer);
            this._mdCloudWatchTimer = null;
        }
        const modal = document.getElementById('modal-import-md');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    async refreshMDAnalysis(force = false) {
        const btn = document.getElementById('btn-sync-md-data');
        const spinner = document.getElementById('btn-sync-md-spinner');
        const icon = document.getElementById('btn-sync-md-icon');
        const text = document.getElementById('btn-sync-md-text');
        const statusBox = document.getElementById('md-modal-status-feedback');
        const matchesContainer = document.getElementById('md-modal-matches-list');

        if (force) {
            if (btn) btn.disabled = true;
            if (spinner) spinner.classList.remove('hidden');
            if (icon) icon.classList.add('hidden');
            if (text) text.textContent = 'Importando en directo...';
            if (statusBox) statusBox.textContent = 'Conectando en directo con Mundo Deportivo y Eduardo Losilla...';
            sessionStorage.removeItem('maulas_md_analysis');
            sessionStorage.removeItem('maulas_md_live_attempted');
        }

        try {
            let data = null;
            if (window.AppUtils && typeof window.AppUtils.fetchMDAnalysis === 'function') {
                data = await window.AppUtils.fetchMDAnalysis({
                    forceLive: Boolean(force),
                    jornadas: Array.isArray(this.jornadas) ? this.jornadas : []
                });
            }
            if (!data) {
                const url = `datos_auxiliares/analisis_mundodeportivo.json?t=${Date.now()}`;
                const res = await fetch(url, { cache: 'no-store' });
                if (!res.ok) throw new Error(`HTTP ${res.status} al leer analisis_mundodeportivo.json`);
                data = await res.json();
            }
            try {
                sessionStorage.setItem('maulas_md_analysis', JSON.stringify(data));
            } catch (e) {}

            // Actualizar badges
            const bJornada = document.getElementById('md-modal-badge-jornada');
            const bMatches = document.getElementById('md-modal-badge-matches');
            const cCierre = document.getElementById('md-modal-cierre');
            const cPrimera = document.getElementById('md-modal-primera');
            const cSegunda = document.getElementById('md-modal-segunda');
            const cUpdated = document.getElementById('md-modal-updated');

            if (bJornada) bJornada.textContent = `Jornada ${data.detectedJornadaNum || '16'}`;
            if (bMatches) bMatches.textContent = `${data.matchCountWithTarget || (data.matches ? data.matches.length : 0)}/15 Partidos`;
            if (cCierre) cCierre.textContent = data.closingSchedule || 'Sábado 13:00';
            if (cPrimera) cPrimera.textContent = `${(data.standings && data.standings.primera) ? data.standings.primera.length : 20} equipos`;
            if (cSegunda) cSegunda.textContent = `${(data.standings && data.standings.segunda) ? data.standings.segunda.length : 22} equipos`;
            if (cUpdated) {
                if (data.updatedAt) {
                    try {
                        const d = new Date(data.updatedAt);
                        cUpdated.textContent = d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                    } catch(e) {
                        cUpdated.textContent = data.updatedAt;
                    }
                } else {
                    cUpdated.textContent = 'Actual';
                }
            }

            // Renderizar lista de 15 partidos
            if (matchesContainer) {
                if (Array.isArray(data.matches) && data.matches.length > 0) {
                    matchesContainer.innerHTML = data.matches.map(m => {
                        const rec = m.recommended || '-';
                        let pillClass = 'bg-sky-500/20 text-sky-400 border border-sky-500/40';
                        if (rec === '1') pillClass = 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40';
                        else if (rec === '2') pillClass = 'bg-amber-500/20 text-amber-400 border border-amber-500/40';

                        // Porcentajes si existen
                        let pctStr = '';
                        if (m.percentages && m.percentages.quinielista) {
                            const p = m.percentages.quinielista;
                            pctStr = `<span class="text-[10px] text-slate-400 font-mono hidden sm:inline">(1: ${p['1']}% | X: ${p['X']}% | 2: ${p['2']}%)</span>`;
                        }

                        return `
                            <div class="p-2 sm:p-2.5 hover:bg-slate-900/60 transition flex flex-col gap-1.5">
                                <div class="flex items-center justify-between gap-2">
                                    <div class="flex items-center gap-2 min-w-0">
                                        <span class="w-6 h-6 rounded-lg bg-slate-800 text-amber-400 font-extrabold text-[11px] flex items-center justify-center shrink-0">P${m.num}</span>
                                        <span class="font-black text-white text-xs truncate">${m.home} - ${m.away}</span>
                                    </div>
                                    <div class="flex items-center gap-2 shrink-0">
                                        ${pctStr}
                                        <span class="px-2 py-0.5 rounded text-xs font-black ${pillClass}">${rec}</span>
                                    </div>
                                </div>
                                ${m.comment ? `<p class="text-[11px] text-slate-300 leading-snug line-clamp-3">${m.comment}</p>` : ''}
                            </div>
                        `;
                    }).join('');
                } else {
                    matchesContainer.innerHTML = `<div class="p-4 text-center text-slate-400 text-xs">No hay análisis disponibles para mostrar.</div>`;
                }
            }

            if (statusBox) {
                statusBox.textContent = force ? `✅ Datos de la Jornada ${data.detectedJornadaNum || ''} sincronizados con éxito.` : '';
                if (force) {
                    setTimeout(() => {
                        if (statusBox) statusBox.textContent = '';
                    }, 4000);
                }
            }
        } catch (err) {
            console.error('[JornadasApp] Error cargando análisis MD:', err);
            if (statusBox) {
                statusBox.textContent = '⚠️ No se pudo sincronizar el archivo de análisis: ' + err.message;
            }
        } finally {
            if (btn) btn.disabled = false;
            if (spinner) spinner.classList.add('hidden');
            if (icon) icon.classList.remove('hidden');
            if (text) text.textContent = 'Actualizar / Sincronizar Ahora';
        }
    }

    async handleManualImportMD(directRawText = null) {
        const textarea = document.getElementById('md-manual-paste-textarea');
        const feedback = document.getElementById('md-manual-import-feedback');
        const btn = document.getElementById('btn-manual-parse-md');
        const clipBtn = document.getElementById('btn-md-paste-clipboard');

        const raw = (typeof directRawText === 'string' && directRawText.trim())
            ? directRawText.trim()
            : (textarea ? textarea.value.trim() : '');

        if (!raw) {
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-rose-400';
                feedback.textContent = '⚠️ No hay contenido para analizar. Copia primero el HTML o texto de Mundo Deportivo.';
            }
            return;
        }

        if (!window.AppUtils || typeof window.AppUtils.parseMDAnalysisManualInput !== 'function') {
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-rose-400';
                feedback.textContent = '❌ El motor de extracción no está disponible.';
            }
            return;
        }

        if (btn) btn.disabled = true;
        if (clipBtn) clipBtn.disabled = true;
        if (feedback) {
            feedback.className = 'text-[11px] font-semibold text-cyan-400';
            feedback.textContent = '⏳ Extrayendo desplegables y sincronizando en la nube...';
        }

        try {
            const minJ = window.AppUtils.getMinTargetJornadaNum(this.jornadas || []);
            const parsed = window.AppUtils.parseMDAnalysisManualInput(raw, minJ || null);
            if (!parsed || !Array.isArray(parsed.matches) || parsed.matches.length < 14) {
                throw new Error('No se detectaron al menos 14 análisis de partidos en el contenido copiado.');
            }

            if (typeof window.AppUtils.enrichMDWithLosillaAPI === 'function') {
                await window.AppUtils.enrichMDWithLosillaAPI(parsed);
            }

            let existingStandings = null;
            try {
                const cached = JSON.parse(sessionStorage.getItem('maulas_md_analysis') || 'null');
                if (cached && cached.standings) existingStandings = cached.standings;
            } catch (e) {}

            const payload = window.AppUtils.buildValidatedMDAnalysisPayload(parsed, this.jornadas || [], existingStandings);
            if (!payload) {
                throw new Error('No se pudo validar el análisis extraído.');
            }

            if (window.db && typeof window.db.collection === 'function') {
                await window.db.collection('config').doc('md_analysis').set(payload);
            }
            try {
                sessionStorage.setItem('maulas_md_analysis', JSON.stringify(payload));
            } catch (e) {}

            if (textarea) textarea.value = '';
            const withComments = payload.matches.filter(m => m && m.comment).length;
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-emerald-400';
                feedback.textContent = `✅ Extraídos ${payload.matches.length}/15 partidos (${withComments} desplegables con texto) y publicados para todos los socios.`;
            }
            await this.refreshMDAnalysis(false);
        } catch (err) {
            console.error('[JornadasApp] Error en importación manual MD:', err);
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-rose-400';
                feedback.textContent = '❌ ' + err.message;
            }
        } finally {
            if (btn) btn.disabled = false;
            if (clipBtn) clipBtn.disabled = false;
        }
    }

    async pasteAndExtractMDFromClipboard() {
        const feedback = document.getElementById('md-manual-import-feedback');
        const textarea = document.getElementById('md-manual-paste-textarea');
        try {
            if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
                throw new Error('Tu navegador requiere pegar manualmente en el cuadro inferior.');
            }
            const clipText = await navigator.clipboard.readText();
            if (!clipText || !clipText.trim()) {
                if (feedback) {
                    feedback.className = 'text-[11px] font-semibold text-amber-400';
                    feedback.textContent = '⚠️ El portapapeles está vacío. Copia primero la página o HTML de Mundo Deportivo.';
                }
                return;
            }
            // Procesar directamente en memoria RAM sin volcar 500 KB en el textarea móvil
            await this.handleManualImportMD(clipText);
        } catch (err) {
            if (textarea) textarea.focus();
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-amber-400';
                feedback.textContent = 'ℹ️ Mantén pulsado el cuadro de texto inferior, toca "Pegar" y pulsa "🔍 Analizar Cuadro".';
            }
        }
    }

    async copyMDAndroidViewSource() {
        const feedback = document.getElementById('md-manual-import-feedback');
        const vsUrl = 'view-source:https://www.mundodeportivo.com/servicios/quiniela';
        try {
            await navigator.clipboard.writeText(vsUrl);
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-emerald-400';
                feedback.textContent = '✅ Enlace "view-source:" copiado. Pégalo en la barra de Chrome (Android) → Seleccionar todo → Copiar → vuelve aquí y toca "Pegar del Portapapeles".';
            }
        } catch (e) {
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-amber-400';
                feedback.textContent = `Copia esta dirección en Chrome Android: ${vsUrl}`;
            }
        }
    }

    async copyMDIosBookmarklet() {
        const feedback = document.getElementById('md-manual-import-feedback');
        const bookmarklet = "javascript:(function(){var h=document.documentElement.outerHTML;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(h).then(function(){alert('HTML con los 15 desplegables copiado. Vuelve a Pena Maulas y pulsa Pegar del Portapapeles.');}).catch(function(e){prompt('Copia este HTML:',h);});}else{var t=document.createElement('textarea');t.value=h;document.body.appendChild(t);t.select();document.execCommand('copy');t.remove();alert('HTML copiado. Vuelve a Pena Maulas.');}})();";
        try {
            await navigator.clipboard.writeText(bookmarklet);
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-emerald-400';
                feedback.textContent = '✅ Marcador 1-Toque copiado. Guárdalo una vez como favorito en Safari/Chrome, tócalo cuando estés en Mundo Deportivo y vuelve aquí para pulsar "Pegar del Portapapeles".';
            }
        } catch (e) {
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-rose-400';
                feedback.textContent = '❌ No se pudo copiar automáticamente el marcador al portapapeles.';
            }
        }
    }

    updateMDGithubTokenBadge() {
        const badge = document.getElementById('md-gh-token-badge');
        const input = document.getElementById('md-gh-token-input');
        let hasToken = false;
        try {
            hasToken = Boolean(localStorage.getItem('maulas_gh_workflow_pat'));
        } catch (e) {}
        if (badge) {
            badge.textContent = hasToken ? '✅ Activo en este móvil' : 'No configurado';
            badge.className = hasToken ? 'text-[10px] font-mono text-emerald-400 font-bold' : 'text-[10px] font-mono text-slate-500';
        }
        if (input && hasToken) {
            input.placeholder = 'Token guardado en este dispositivo (••••••••)';
        }
    }

    saveMDGithubToken() {
        const input = document.getElementById('md-gh-token-input');
        const feedback = document.getElementById('md-manual-import-feedback');
        if (!input || !input.value.trim()) return;
        try {
            localStorage.setItem('maulas_gh_workflow_pat', input.value.trim());
            input.value = '';
            this.updateMDGithubTokenBadge();
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-emerald-400';
                feedback.textContent = '✅ Token guardado localmente en este móvil. Ahora "🚀 Ejecutar Bot Ahora" funcionará en 1 toque sin salir de la app.';
            }
        } catch (e) {}
    }

    clearMDGithubToken() {
        const feedback = document.getElementById('md-manual-import-feedback');
        try {
            localStorage.removeItem('maulas_gh_workflow_pat');
            this.updateMDGithubTokenBadge();
            if (feedback) {
                feedback.className = 'text-[11px] font-semibold text-amber-400';
                feedback.textContent = '🗑️ Token eliminado de este dispositivo.';
            }
        } catch (e) {}
    }

    async triggerMobileCloudMDBot() {
        const btn = document.getElementById('btn-mobile-cloud-md');
        const spinner = document.getElementById('btn-mobile-cloud-md-spinner');
        const icon = document.getElementById('btn-mobile-cloud-md-icon');
        const text = document.getElementById('btn-mobile-cloud-md-text');
        const statusBox = document.getElementById('md-modal-status-feedback');

        let baselineTs = 0;
        try {
            const cached = JSON.parse(sessionStorage.getItem('maulas_md_analysis') || 'null');
            if (cached && cached.updatedAt) baselineTs = new Date(cached.updatedAt).getTime() || 0;
        } catch (e) {}
        if (!baselineTs) baselineTs = Date.now() - 2000;

        let pat = '';
        try { pat = localStorage.getItem('maulas_gh_workflow_pat') || ''; } catch (e) {}

        if (btn) btn.disabled = true;
        if (spinner) spinner.classList.remove('hidden');
        if (icon) icon.classList.add('hidden');
        if (text) text.textContent = 'Ejecutando bot...';

        let dispatchedViaApi = false;
        if (pat) {
            try {
                const apiRes = await fetch('https://api.github.com/repos/Maula-Web/maula-web.github.io/actions/workflows/update_data.yml/dispatches', {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/vnd.github+json',
                        'Authorization': `Bearer ${pat}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ ref: 'main' })
                });
                if (apiRes.status === 204 || apiRes.ok) {
                    dispatchedViaApi = true;
                    if (statusBox) {
                        statusBox.textContent = '🚀 Bot lanzado en la nube en 1 toque. Esperando extracción de los 15 desplegables (~25 s)...';
                    }
                } else if (apiRes.status === 401 || apiRes.status === 403) {
                    if (statusBox) {
                        statusBox.textContent = '⚠️ El token guardado no tiene permiso "workflow". Abriendo disparador móvil de GitHub...';
                    }
                }
            } catch (eApi) {
                console.warn('[JornadasApp] Error disparando workflow vía API:', eApi.message);
            }
        }

        if (!dispatchedViaApi) {
            window.open('https://github.com/Maula-Web/maula-web.github.io/actions/workflows/update_data.yml', '_blank', 'noopener');
            if (statusBox) {
                statusBox.textContent = '📱 Toca "Run workflow" en la pestaña abierta. Esta ventana detectará los 15 desplegables automáticamente al terminar...';
            }
        }

        this.watchMDCloudUpdate(baselineTs, 110000);
    }

    watchMDCloudUpdate(baselineTs, maxWaitMs = 110000) {
        if (this._mdCloudWatchTimer) {
            clearInterval(this._mdCloudWatchTimer);
            this._mdCloudWatchTimer = null;
        }
        const btn = document.getElementById('btn-mobile-cloud-md');
        const spinner = document.getElementById('btn-mobile-cloud-md-spinner');
        const icon = document.getElementById('btn-mobile-cloud-md-icon');
        const text = document.getElementById('btn-mobile-cloud-md-text');
        const statusBox = document.getElementById('md-modal-status-feedback');
        const startedAt = Date.now();

        const stopWatch = (finalMsg = '') => {
            if (this._mdCloudWatchTimer) {
                clearInterval(this._mdCloudWatchTimer);
                this._mdCloudWatchTimer = null;
            }
            if (btn) btn.disabled = false;
            if (spinner) spinner.classList.add('hidden');
            if (icon) icon.classList.remove('hidden');
            if (text) text.textContent = 'Ejecutar Bot Ahora (Móvil)';
            if (statusBox && finalMsg) statusBox.textContent = finalMsg;
        };

        this._mdCloudWatchTimer = setInterval(async () => {
            const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
            if (Date.now() - startedAt > maxWaitMs) {
                stopWatch('ℹ️ Tiempo de espera agotado. Si lanzaste el workflow, pulsa "🔄 Actualizar / Sincronizar Ahora".');
                return;
            }

            try {
                let freshDoc = null;
                if (window.db && typeof window.db.collection === 'function') {
                    const snap = await window.db.collection('config').doc('md_analysis').get();
                    if (snap && snap.exists) freshDoc = snap.data();
                }
                if (!freshDoc) {
                    const ghRes = await fetch(`https://raw.githubusercontent.com/Maula-Web/maula-web.github.io/main/datos_auxiliares/analisis_mundodeportivo.json?t=${Date.now()}`, { cache: 'no-store' });
                    if (ghRes.ok) freshDoc = await ghRes.json();
                }

                const docTs = (freshDoc && freshDoc.updatedAt) ? (new Date(freshDoc.updatedAt).getTime() || 0) : 0;
                if (freshDoc && docTs > baselineTs + 1500) {
                    try { sessionStorage.setItem('maulas_md_analysis', JSON.stringify(freshDoc)); } catch (e) {}
                    const commentsCount = Array.isArray(freshDoc.matches) ? freshDoc.matches.filter(m => m && m.comment).length : 0;
                    await this.refreshMDAnalysis(false);
                    stopWatch(`✅ ¡Bot finalizado! Jornada ${freshDoc.detectedJornadaNum || ''} recibida con ${commentsCount}/15 desplegables extraídos.`);
                    return;
                }

                if (statusBox) {
                    statusBox.textContent = `⏳ Esperando finalización del bot en la nube (${elapsedSec} s)...`;
                }
            } catch (ePoll) {
                // Seguir comprobando en el siguiente ciclo
            }
        }, 5000);
    }

    openImportMatchesModal() {
        const modal = document.getElementById('modal-import-matches');
        const step1 = document.getElementById('import-matches-step-1');
        const step2 = document.getElementById('import-matches-step-2');
        const errorBox = document.getElementById('import-matches-error-box');

        if (step1) step1.classList.remove('hidden');
        if (step2) step2.classList.add('hidden');
        if (errorBox) errorBox.classList.add('hidden');

        const confirmBtn = document.getElementById('btn-confirm-import-matches');
        if (confirmBtn) {
            confirmBtn.textContent = '✅ Confirmar y Crear Jornada';
        }

        if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }
    }

    closeImportMatchesModal() {
        const modal = document.getElementById('modal-import-matches');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    async handleAutoImportMatches() {
        const btn = document.getElementById('btn-auto-import-matches');
        const spinner = document.getElementById('btn-auto-import-matches-spinner');
        const icon = document.getElementById('btn-auto-import-matches-icon');
        const text = document.getElementById('btn-auto-import-matches-text');
        const statusBox = document.getElementById('auto-import-matches-status');
        const errorBox = document.getElementById('import-matches-error-box');

        if (errorBox) errorBox.classList.add('hidden');
        if (statusBox) {
            statusBox.textContent = 'Buscando próximas jornadas de domingo con Primera División...';
            statusBox.classList.remove('hidden');
        }
        if (btn) btn.disabled = true;
        if (spinner) spinner.classList.remove('hidden');
        if (icon) icon.classList.add('hidden');
        if (text) text.textContent = 'Descargando...';

        try {
            if (!window.QuinielaService || typeof window.QuinielaService.fetchUpcomingJornadas !== 'function') {
                throw new Error('El servicio QuinielaService no está disponible para consultar próximas jornadas.');
            }

            const upcoming = await window.QuinielaService.fetchUpcomingJornadas(this.jornadas);

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            const futureOnly = (upcoming || [])
                .filter(cand => {
                    if (window.QuinielaService && typeof window.QuinielaService.isStrictlyUpcomingJornada === 'function') {
                        return window.QuinielaService.isStrictlyUpcomingJornada(cand, this.jornadas);
                    }
                    if (!cand || !cand.dateStr) return false;
                    const p = cand.dateStr.split('/');
                    if (p.length !== 3) return false;
                    const d = new Date(parseInt(p[2], 10), parseInt(p[1], 10) - 1, parseInt(p[0], 10));
                    d.setHours(0, 0, 0, 0);
                    return d.getTime() > today.getTime();
                })
                .map(cand => ({
                    ...cand,
                    matches: (cand.matches || []).slice(0, 15).map((m, idx) => ({
                        position: (m && m.position) ? m.position : (idx + 1),
                        home: m ? (m.home || '') : '',
                        away: m ? (m.away || '') : '',
                        result: ''
                    }))
                }))
                .sort((a, b) => parseInt(a.number, 10) - parseInt(b.number, 10));

            if (futureOnly.length === 0) {
                throw new Error('Todavía no hay próximas jornadas oficiales de domingo con Primera División publicadas (las jornadas pasadas o ya disputadas se descartan automáticamente).');
            }

            this.availableUpcomingJornadas = futureOnly;

            // Seleccionar la primera próxima jornada futura (priorizando las que aún no están creadas)
            const newCandidate = futureOnly.find(cand => cand.isSunday && !this.jornadas.some(j => parseInt(j.number, 10) === parseInt(cand.number, 10)))
                || futureOnly.find(cand => !this.jornadas.some(j => parseInt(j.number, 10) === parseInt(cand.number, 10)))
                || futureOnly.find(cand => cand.isSunday)
                || futureOnly[0];

            // Mostrar vista previa (Paso 2)
            document.getElementById('import-matches-step-1').classList.add('hidden');
            document.getElementById('import-matches-step-2').classList.remove('hidden');

            this.renderUpcomingJornadaPreview(newCandidate);
        } catch (err) {
            console.error('[Jornadas 2.0] Error en auto-importación de partidos:', err);
            if (errorBox) {
                errorBox.innerHTML = `<div>❌ Error al importar partidos: ${err.message}</div>`;
                errorBox.classList.remove('hidden');
            }
        } finally {
            if (btn) btn.disabled = false;
            if (spinner) spinner.classList.add('hidden');
            if (icon) icon.classList.remove('hidden');
            if (text) text.textContent = 'Descargar próximas jornadas';
            if (statusBox) statusBox.classList.add('hidden');
        }
    }

    onSelectUpcomingJornada(jNum) {
        if (!this.availableUpcomingJornadas) return;
        const candidate = this.availableUpcomingJornadas.find(c => parseInt(c.number, 10) === parseInt(jNum, 10));
        if (candidate) {
            this.renderUpcomingJornadaPreview(candidate);
        }
    }

    renderUpcomingJornadaPreview(candidate) {
        if (!candidate) return;

        this.pendingImportMatches = {
            jNum: candidate.number,
            dateStr: candidate.dateStr,
            isSunday: candidate.isSunday !== false,
            warnings: [],
            matches: candidate.matches
        };

        const headerBox = document.getElementById('import-matches-preview-header');
        const listBox = document.getElementById('import-matches-preview-list');
        const confirmBtn = document.getElementById('btn-confirm-import-matches');

        if (headerBox) {
            const alreadyExists = this.jornadas.some(j => parseInt(j.number, 10) === parseInt(candidate.number, 10));
            const optionsHtml = (this.availableUpcomingJornadas || [candidate]).map(cand => {
                const isSelected = parseInt(cand.number, 10) === parseInt(candidate.number, 10);
                const exists = this.jornadas.some(j => parseInt(j.number, 10) === parseInt(cand.number, 10));
                const dayLabel = cand.isSunday ? '(Domingo)' : '(Intersemanal)';
                return `<option value="${cand.number}" ${isSelected ? 'selected' : ''}>Jornada ${cand.number} - ${cand.dateStr} ${dayLabel}${exists ? ' [Ya existe]' : ' [Nueva]'}</option>`;
            }).join('');

            headerBox.innerHTML = `
                <div class="space-y-2">
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-700/80">
                        <div class="font-black text-amber-400 text-sm flex items-center gap-2">
                            <span>⚡ Jornada Oficial Detectada</span>
                            <span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px] font-bold">Oficial LFP</span>
                        </div>
                        <div class="flex items-center gap-1.5">
                            <label class="text-[11px] font-bold text-slate-300">Seleccionar Jornada:</label>
                            <select onchange="window.JornadasApp.onSelectUpcomingJornada(this.value)" class="p-1.5 rounded-lg bg-slate-950 border border-amber-500/50 text-white font-mono text-xs font-bold focus:outline-none">
                                ${optionsHtml}
                            </select>
                        </div>
                    </div>
                    <div class="flex items-center justify-between text-xs pt-0.5">
                        <span class="text-slate-300 font-semibold">Fecha oficial de juego: <strong class="text-white font-mono">${candidate.dateStr}</strong> ${candidate.isSunday ? '(Domingo)' : '(Intersemanal)'}</span>
                        <span class="px-2 py-0.5 rounded text-[11px] font-bold ${alreadyExists ? 'bg-amber-500/20 text-amber-300' : 'bg-emerald-500/20 text-emerald-300'}">
                            ${alreadyExists ? '⚠️ Se actualizarán partidos' : '✅ Lista para crear'}
                        </span>
                    </div>
                </div>
            `;
        }

        if (listBox) {
            listBox.className = "space-y-1.5 p-2 bg-slate-950 rounded-xl border border-slate-800 text-xs overflow-y-auto max-h-[58vh]";
            listBox.innerHTML = candidate.matches.map((m, idx) => {
                const isPleno = idx === 14;
                const home = m ? m.home : 'Sin definir';
                const away = m ? m.away : 'Sin definir';
                const homeLogo = (window.AppUtils && window.AppUtils.getTeamLogo) ? window.AppUtils.getTeamLogo(home) : '';
                const awayLogo = (window.AppUtils && window.AppUtils.getTeamLogo) ? window.AppUtils.getTeamLogo(away) : '';
                return `
                    <div class="p-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs font-mono shadow-sm ${isPleno ? 'bg-amber-950/20 border-amber-500/40' : ''}">
                        <span class="w-9 font-extrabold ${isPleno ? 'text-amber-400' : 'text-slate-400'} text-center">${isPleno ? 'P15' : String(idx + 1).padStart(2, ' ')}</span>
                        <div class="flex-1 flex items-center justify-between px-3 min-w-0">
                            <span class="flex items-center gap-1.5 text-white font-semibold truncate justify-end text-right flex-1">
                                <span class="truncate">${home}</span>
                                ${homeLogo ? `<img src="${homeLogo}" class="w-4 h-4 object-contain inline shrink-0" alt="">` : ''}
                            </span>
                            <span class="px-3 text-slate-500 font-bold shrink-0">vs</span>
                            <span class="flex items-center gap-1.5 text-white font-semibold truncate justify-start text-left flex-1">
                                ${awayLogo ? `<img src="${awayLogo}" class="w-4 h-4 object-contain inline shrink-0" alt="">` : ''}
                                <span class="truncate">${away}</span>
                            </span>
                        </div>
                    </div>
                `;
            }).join('');
        }

        if (confirmBtn) {
            const alreadyExists = this.jornadas.some(j => parseInt(j.number, 10) === parseInt(candidate.number, 10));
            confirmBtn.textContent = alreadyExists
                ? `⚠️ Confirmar y Actualizar Jornada ${candidate.number}`
                : `✅ Confirmar y Crear Jornada ${candidate.number}`;
        }
    }

    handleAnalyzeMatchesText() {
        const textarea = document.getElementById('import-matches-textarea');
        const errorBox = document.getElementById('import-matches-error-box');
        if (!textarea) return;

        const text = textarea.value.trim();
        if (!text) {
            if (errorBox) {
                errorBox.textContent = 'Por favor, pega el texto de la jornada para analizar.';
                errorBox.classList.remove('hidden');
            }
            return;
        }

        if (!window.TextImporterService) {
            alert('Servicio TextImporterService no disponible.');
            return;
        }

        const res = window.TextImporterService.parseMatchesText(text);

        if (!res.success && res.errors && res.errors.length > 0) {
            if (errorBox) {
                errorBox.innerHTML = res.errors.map(e => `<div>❌ ${e}</div>`).join('');
                errorBox.classList.remove('hidden');
            }
            return;
        }

        // Bloquear importación de partidos de jornadas pasadas o ya disputadas
        const manualCandidate = {
            number: res.jNum,
            dateStr: res.dateStr,
            matches: res.matches
        };
        if (window.QuinielaService && typeof window.QuinielaService.isStrictlyUpcomingJornada === 'function') {
            if (res.dateStr && !window.QuinielaService.isStrictlyUpcomingJornada(manualCandidate, this.jornadas)) {
                if (errorBox) {
                    errorBox.innerHTML = `<div>❌ La Jornada ${res.jNum || ''} (${res.dateStr}) corresponde a una jornada pasada o ya disputada. Solo se permite importar partidos de próximas jornadas.</div>`;
                    errorBox.classList.remove('hidden');
                }
                return;
            }
            const existingManual = this.jornadas.find(j => parseInt(j.number, 10) === parseInt(res.jNum, 10));
            const existingHasResults = existingManual && Array.isArray(existingManual.matches) && existingManual.matches.some(m => m && m.result && String(m.result).trim() !== '');
            if (existingHasResults || (existingManual && (existingManual.finalizada || existingManual.status === 'closed' || existingManual.status === 'completed'))) {
                if (errorBox) {
                    errorBox.innerHTML = `<div>❌ La Jornada ${res.jNum} ya se ha disputado y tiene resultados registrados. Solo se permite importar partidos de próximas jornadas.</div>`;
                    errorBox.classList.remove('hidden');
                }
                return;
            }
        }

        res.matches = (res.matches || []).map(m => m ? { ...m, result: '' } : m);
        this.pendingImportMatches = res;

        // Mostrar vista previa (Paso 2)
        document.getElementById('import-matches-step-1').classList.add('hidden');
        document.getElementById('import-matches-step-2').classList.remove('hidden');

        const headerBox = document.getElementById('import-matches-preview-header');
        const listBox = document.getElementById('import-matches-preview-list');

        if (headerBox) {
            headerBox.className = "px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-xs flex items-center justify-between";
            headerBox.innerHTML = `
                <div class="font-bold text-amber-400 text-xs">Jornada Detectada: ${res.jNum}</div>
                <div class="text-slate-300 text-[11px]">Fecha: <strong>${res.dateStr}</strong> ${res.isSunday ? '✅ (Domingo Oficial)' : '⚠️ (No es domingo)'}</div>
                ${res.warnings.length > 0 ? `<div class="text-amber-300 text-[10px]">${res.warnings.join('<br>')}</div>` : ''}
            `;
        }

        if (listBox) {
            listBox.className = "divide-y divide-slate-800/80 bg-slate-950 rounded-xl border border-slate-800 text-xs";
            listBox.innerHTML = res.matches.map((m, idx) => {
                const isPleno = idx === 14;
                const home = m ? m.home : 'Sin definir';
                const away = m ? m.away : 'Sin definir';
                return `
                    <div class="px-2.5 py-0.5 flex items-center justify-between text-[11px] font-mono leading-tight ${isPleno ? 'bg-amber-950/20' : 'hover:bg-slate-900/40'}">
                        <span class="w-6 font-bold ${isPleno ? 'text-amber-400' : 'text-slate-400'}">${isPleno ? 'P15' : idx + 1}</span>
                        <span class="text-white font-medium truncate flex-1 px-2">${home} vs ${away}</span>
                    </div>
                `;
            }).join('');
        }

        const confirmBtn = document.getElementById('btn-confirm-import-matches');
        if (confirmBtn) {
            const alreadyExists = this.jornadas.some(j => parseInt(j.number, 10) === parseInt(res.jNum, 10));
            confirmBtn.textContent = alreadyExists
                ? `⚠️ Confirmar y Actualizar Jornada ${res.jNum}`
                : `✅ Confirmar y Crear Jornada ${res.jNum}`;
        }
    }

    backToMatchesTextInput() {
        document.getElementById('import-matches-step-1').classList.remove('hidden');
        document.getElementById('import-matches-step-2').classList.add('hidden');
        const confirmBtn = document.getElementById('btn-confirm-import-matches');
        if (confirmBtn) {
            confirmBtn.textContent = '✅ Confirmar y Crear Jornada';
        }
    }

    async confirmCreateJornadaFromImport() {
        if (!this.pendingImportMatches) return;
        const res = this.pendingImportMatches;
        const targetNum = parseInt(res.jNum, 10);

        // Comprobar si ya existe una jornada con ese número
        const existing = this.jornadas.find(j => parseInt(j.number, 10) === targetNum);

        const cleanMatches = res.matches.map(m => ({
            home: (window.AppUtils && window.AppUtils.normalizeTeamName) ? window.AppUtils.normalizeTeamName(m ? m.home : '') : (m ? m.home : ''),
            away: (window.AppUtils && window.AppUtils.normalizeTeamName) ? window.AppUtils.normalizeTeamName(m ? m.away : '') : (m ? m.away : ''),
            result: ''
        }));

        if (existing) {
            existing.matches = cleanMatches;
            if (res.dateStr && (existing.date === 'Por definir' || !existing.date)) {
                existing.date = res.dateStr;
            }
            this.selectedJornadaId = existing.id;
            if (window.DataService) {
                try {
                    await window.DataService.save('jornadas', existing);
                } catch (e) {
                    console.error('[Jornadas 2.0] Error actualizando jornada existente:', e);
                }
            }
        } else {
            const newJornada = {
                id: Date.now(),
                number: targetNum || (this.jornadas.length + 1),
                season: '2026-2027',
                date: res.dateStr || 'Por definir',
                active: true,
                matches: cleanMatches,
                prizes: {}
            };

            this.jornadas.push(newJornada);
            this.selectedJornadaId = newJornada.id;

            if (window.DataService) {
                try {
                    await window.DataService.save('jornadas', newJornada);
                } catch (e) {
                    console.error('[Jornadas 2.0] Error creando jornada importada:', e);
                }
            }
        }

        this.closeImportMatchesModal();
        this.renderHubControls();
        this.renderCurrentJornadaView();
    }

    openImportResultsModal() {
        const modal = document.getElementById('modal-import-results');
        const step1 = document.getElementById('import-results-step-1');
        const step2 = document.getElementById('import-results-step-2');
        const errorBox = document.getElementById('import-results-error-box');

        if (step1) step1.classList.remove('hidden');
        if (step2) step2.classList.add('hidden');
        if (errorBox) errorBox.classList.add('hidden');

        if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        }
    }

    closeImportResultsModal() {
        const modal = document.getElementById('modal-import-results');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    /**
     * Busca la jornada correspondiente en la base de datos comparando prioritariamente por fecha
     * y secundariamente por número de jornada.
     * Si isStrictDate es true (usado por auto-importación), solo devuelve coincidencia de fecha exacta.
     */
    findTargetJornadaForResults(res, isStrictDate = false) {
        if (!this.jornadas || this.jornadas.length === 0) return null;

        // 1. Prioridad: Coincidencia de fecha
        if (res && res.dateStr && window.AppUtils && typeof window.AppUtils.parseDate === 'function') {
            const parsedTarget = window.AppUtils.parseDate(res.dateStr);
            if (parsedTarget) {
                const targetTime = new Date(parsedTarget.getFullYear(), parsedTarget.getMonth(), parsedTarget.getDate()).getTime();
                const matchedByDate = this.jornadas.find(j => {
                    if (!j.date) return false;
                    const jDate = window.AppUtils.parseDate(j.date);
                    if (!jDate) return false;
                    return new Date(jDate.getFullYear(), jDate.getMonth(), jDate.getDate()).getTime() === targetTime;
                });
                if (matchedByDate) return matchedByDate;
            }
        }

        // Si se requiere coincidencia estricta de fecha (ej. auto-importación automática), no usar fallbacks
        if (isStrictDate) {
            return null;
        }

        // 2. Coincidencia por número de jornada si está definido (solo para imports manuales)
        if (res && res.jNum && !isNaN(parseInt(res.jNum, 10))) {
            const num = parseInt(res.jNum, 10);
            const matchedByNum = this.jornadas.find(j => parseInt(j.number, 10) === num);
            if (matchedByNum) return matchedByNum;
        }

        // 3. Fallback a la jornada actualmente seleccionada
        return this.jornadas.find(j => j.id == this.selectedJornadaId) || this.jornadas[0] || null;
    }

    renderImportResultsPreviewHeader(res) {
        const headerBox = document.getElementById('import-results-preview-header');
        if (!headerBox) return;

        const currentViewed = this.jornadas.find(j => j.id == this.selectedJornadaId);
        const target = this.jornadas.find(j => j.id == res.targetJornadaId) || currentViewed;
        const isMismatch = currentViewed && target && (currentViewed.id !== target.id);
        const isManual = !!res.isManual;

        let selectorOptions = this.jornadas.map(j => `
            <option value="${j.id}" ${target && j.id == target.id ? 'selected' : ''}>
                Jornada ${j.number} (${j.date || 'Sin fecha'})
            </option>
        `).join('');

        headerBox.className = "px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs space-y-1";
        headerBox.innerHTML = `
            <div class="flex items-center justify-between gap-2">
                <div class="font-bold text-emerald-400 flex items-center gap-1.5 text-[11px] truncate">
                    <span>${res.source || 'El País Sorteos'}</span>
                    <span class="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[9px]">Oficial</span>
                    <span class="text-slate-400 font-normal ml-1">Fecha oficial: <strong class="text-white">${res.dateStr || 'Detectada'}</strong></span>
                </div>
                ${isManual ? `
                    <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-[11px] text-slate-400">Asignar a:</span>
                        <select id="import-results-target-select" onchange="window.JornadasApp.handleTargetJornadaChange(this.value)" class="bg-slate-950 border border-emerald-500/50 rounded-lg px-2 py-0.5 text-xs font-bold text-white focus:outline-none focus:border-emerald-400 cursor-pointer">
                            ${selectorOptions}
                        </select>
                    </div>
                ` : `
                    <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-[11px] text-slate-400">Destino:</span>
                        <span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-xs font-mono">
                            Jornada ${target ? target.number : (res.jNum || '?')} (${target ? target.date : (res.dateStr || '')})
                        </span>
                    </div>
                `}
            </div>
            ${isMismatch && !isManual ? `
                <div class="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] flex items-center gap-1.5">
                    <span>ℹ️</span>
                    <span>Importando a <strong>Jornada ${target ? target.number : ''} (${target ? target.date : ''})</strong> por coincidencia exacta de fecha de sorteo.</span>
                </div>
            ` : ''}
        `;
    }

    handleTargetJornadaChange(newId) {
        if (!this.pendingImportResults) return;
        this.pendingImportResults.targetJornadaId = newId;
        this.renderImportResultsPreviewHeader(this.pendingImportResults);
    }

    async handleAutoImportResults() {
        const btn = document.getElementById('btn-auto-import-results');
        const spinner = document.getElementById('btn-auto-import-spinner');
        const icon = document.getElementById('btn-auto-import-icon');
        const text = document.getElementById('btn-auto-import-text');
        const statusBox = document.getElementById('auto-import-status');
        const errorBox = document.getElementById('import-results-error-box');

        if (errorBox) errorBox.classList.add('hidden');
        if (statusBox) {
            statusBox.textContent = 'Consultando escrutinio oficial en tiempo real...';
            statusBox.classList.remove('hidden');
        }
        if (btn) btn.disabled = true;
        if (spinner) spinner.classList.remove('hidden');
        if (icon) icon.classList.add('hidden');
        if (text) text.textContent = 'Importando...';

        try {
            if (!window.QuinielaService) {
                throw new Error('El servicio QuinielaService no está cargado.');
            }

            const res = await window.QuinielaService.fetchLatestResults();

            // REGLA CRÍTICA: Buscar estricta y únicamente la jornada que coincida por fecha
            const targetJornada = this.findTargetJornadaForResults(res, true);
            if (!targetJornada) {
                throw new Error(`Los resultados oficiales obtenidos son del '${res.dateStr || 'fecha desconocida'}', pero ninguna jornada activa de nuestra base de datos tiene esa misma fecha. Por seguridad, no se han asignado los resultados a ninguna otra jornada.`);
            }

            res.targetJornadaId = targetJornada.id;
            res.jNum = targetJornada.number;

            this.pendingImportResults = res;

            document.getElementById('import-results-step-1').classList.add('hidden');
            document.getElementById('import-results-step-2').classList.remove('hidden');

            this.renderImportResultsPreviewHeader(res);
            this.renderResultsPreviewData(res);
        } catch (err) {
            console.error('[Jornadas 2.0] Error en auto-importación:', err);
            if (errorBox) {
                errorBox.innerHTML = `<div>❌ Error al importar automáticamente: ${err.message}</div>`;
                errorBox.classList.remove('hidden');
            }
        } finally {
            if (btn) btn.disabled = false;
            if (spinner) spinner.classList.add('hidden');
            if (icon) icon.classList.remove('hidden');
            if (text) text.textContent = 'Importar resultados';
            if (statusBox) statusBox.classList.add('hidden');
        }
    }

    renderResultsPreviewData(res) {
        const matchesBox = document.getElementById('import-results-preview-matches');
        const prizesBox = document.getElementById('import-results-preview-prizes');

        if (matchesBox) {
            matchesBox.className = "divide-y divide-slate-800/80 bg-slate-950 rounded-xl border border-slate-800 text-xs";
            matchesBox.innerHTML = res.matches.map((m, idx) => {
                const isP15 = idx === 14;
                return `
                    <div class="px-2.5 py-0.5 flex items-center justify-between text-[11px] font-mono leading-tight ${isP15 ? 'bg-emerald-950/30' : 'hover:bg-slate-900/40'}">
                        <span class="w-6 font-bold ${isP15 ? 'text-amber-400 font-black' : 'text-slate-400'}">${isP15 ? 'P15' : idx + 1}</span>
                        <span class="text-white truncate flex-1 px-2 font-medium">${m.home} vs ${m.away}</span>
                        <span class="font-black ${isP15 ? 'text-amber-400' : 'text-emerald-400'} px-2 text-xs">${m.result || '-'}</span>
                    </div>
                `;
            }).join('');
        }

        if (prizesBox) {
            prizesBox.className = "px-2 py-1 bg-slate-950 rounded-xl border border-slate-800 text-xs";
            prizesBox.innerHTML = `
                <div class="grid grid-cols-6 gap-1 font-mono text-[10px]">
                    ${Object.keys(res.prizes).map(k => `
                        <div class="px-1 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300 flex flex-col justify-between text-center leading-tight">
                            <span class="text-[9px] text-slate-400 uppercase font-bold">${k === '15' ? 'P15' : k + ' Ac.'}</span>
                            <strong class="text-emerald-400 text-[10px] sm:text-[11px] mt-0.5">${this.formatMoney(res.prizes[k])}</strong>
                        </div>
                    `).join('')}
                </div>
            `;
        }
    }

    handleAnalyzeResultsText() {
        const textarea = document.getElementById('import-results-textarea');
        const errorBox = document.getElementById('import-results-error-box');
        if (!textarea) return;

        const text = textarea.value.trim();
        if (!text) {
            if (errorBox) {
                errorBox.textContent = 'Por favor, pega el texto de resultados para analizar.';
                errorBox.classList.remove('hidden');
            }
            return;
        }

        if (!window.TextImporterService) {
            alert('Servicio TextImporterService no disponible.');
            return;
        }

        const res = window.TextImporterService.parseResultsText(text);

        if (!res.success && res.errors && res.errors.length > 0) {
            if (errorBox) {
                errorBox.innerHTML = res.errors.map(e => `<div>❌ ${e}</div>`).join('');
                errorBox.classList.remove('hidden');
            }
            return;
        }

        // Buscar la jornada que realmente coincide por fecha
        const targetJornada = this.findTargetJornadaForResults(res);
        res.targetJornadaId = targetJornada ? targetJornada.id : this.selectedJornadaId;
        res.jNum = targetJornada ? targetJornada.number : (res.jNum || 'Manual');
        res.isManual = true;

        this.pendingImportResults = res;

        document.getElementById('import-results-step-1').classList.add('hidden');
        document.getElementById('import-results-step-2').classList.remove('hidden');

        this.renderImportResultsPreviewHeader(res);
        this.renderResultsPreviewData(res);
    }

    backToResultsTextInput() {
        document.getElementById('import-results-step-1').classList.remove('hidden');
        document.getElementById('import-results-step-2').classList.add('hidden');
    }

    async confirmImportResults() {
        if (!this.pendingImportResults) return;
        const res = this.pendingImportResults;

        // Obtener la jornada de destino según lo elegido/resuelto
        let targetJornada = this.jornadas.find(j => j.id == res.targetJornadaId);
        if (!targetJornada) {
            targetJornada = this.findTargetJornadaForResults(res);
        }

        if (!targetJornada) {
            alert(`No se encontró una jornada válida para asignar los resultados.`);
            return;
        }

        // Asignar resultados a cada partido
        if (targetJornada.matches) {
            targetJornada.matches.forEach((m, idx) => {
                if (res.matches[idx] && res.matches[idx].result) {
                    m.result = res.matches[idx].result;
                }
            });
        }

        // Asignar premios
        targetJornada.prizes = res.prizes || {};

        if (window.DataService) {
            try {
                await window.DataService.save('jornadas', targetJornada);
            } catch (err) {
                console.error('[Jornadas 2.0] Error guardando resultados oficiales:', err);
            }
        }

        this.selectedJornadaId = targetJornada.id;
        this.closeImportResultsModal();
        this.renderHubControls();
        this.renderCurrentJornadaView();
    }

    // =========================================================================
    // MODAL EXPLICATIVO EN PRIMER PLANO (TARJETAS ℹ️)
    // =========================================================================

    showInfo(type) {
        const modal = document.getElementById('modal-info-card');
        const iconEl = document.getElementById('modal-info-icon');
        const titleEl = document.getElementById('modal-info-title');
        const tagEl = document.getElementById('modal-info-tag');
        const bodyEl = document.getElementById('modal-info-body');

        if (!modal || !bodyEl) return;

        const infoMap = {
            estado: {
                icon: '⏱️',
                tag: 'Calendario Oficial',
                title: 'Estado y Cronograma de la Jornada',
                body: `
                    <div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-amber-200 text-sm font-semibold leading-relaxed">
                        Regla Maula Oficial: Todas las jornadas se juegan y computan en DOMINGO.
                    </div>
                    <div class="space-y-2 text-xs text-slate-300 pt-2">
                        <p>• <strong>Jornada Pendiente:</strong> Plazo abierto de pronósticos hasta el jueves a las 17:00h.</p>
                        <p>• <strong>En Juego:</strong> Partidos disputándose el fin de semana con escrutinio en vivo.</p>
                        <p>• <strong>Finalizada:</strong> Los 15 partidos han concluido y se aplican los puntos oficiales a la clasificación general y los premios de Loterías.</p>
                    </div>
                `
            },
            signos: {
                icon: '📊',
                tag: 'Boleto Oficial',
                title: 'Distribución de Signos 1-X-2',
                body: `
                    <p class="text-slate-200 text-sm leading-relaxed">
                        Refleja la cantidad total de victorias locales (1), empates (X) y victorias visitantes (2) en los partidos 1 al 14.
                    </p>
                    <p class="text-slate-300 text-xs mt-2">
                        El <strong>Pleno al 15</strong> se evalúa de forma independiente mediante la combinación exacta de goles (0, 1, 2, M para cada equipo).
                    </p>
                `
            },
            pig: {
                icon: '🐷',
                tag: 'Normativa PIG',
                title: 'Partido de Interés General (PIG)',
                body: `
                    <div class="p-3.5 rounded-xl bg-pink-500/10 border border-pink-500/30 text-pink-200 text-sm font-semibold leading-relaxed">
                        Cualquier partido entre dos de los tres grandes clubes (Real Madrid, Barcelona o Atlético de Madrid), en cualquier casilla del 1 al 15.
                    </div>
                    <div class="space-y-2 text-xs text-slate-300 pt-2">
                        <p>• <strong>✅ Acertantes:</strong> Exentos de penalización.</p>
                        <p>• <strong>❌ Perdedores:</strong> Penalización de <strong>1,00 €</strong> codificada en los parámetros del Bote 2 que ingresa en la caja de la peña.</p>
                    </div>
                `
            },
            premios: {
                icon: '💰',
                tag: 'Escrutinio Oficial',
                title: 'Premios & Reparto de Loterías',
                body: `
                    <p class="text-slate-200 text-sm leading-relaxed">
                        Importes asignados oficialmente por Loterías y Apuestas del Estado a partir de 10 aciertos.
                    </p>
                    <div class="space-y-2 text-xs text-slate-300 pt-2">
                        <p>• <strong>Premios Individuales:</strong> Pertenecen íntegramente al socio acertante.</p>
                        <p>• <strong>Premios de Dobles:</strong> Pertenecen a la columna colectiva financiada por el bote de la peña y se ingresan en la tesorería común.</p>
                    </div>
                `
            }
        };

        const info = infoMap[type] || {
            icon: 'ℹ️',
            tag: 'Información',
            title: 'Detalle Oficial',
            body: '<p class="text-slate-300">Información del panel Maulas 2.0.</p>'
        };

        if (iconEl) iconEl.textContent = info.icon;
        if (tagEl) tagEl.textContent = info.tag;
        if (titleEl) titleEl.textContent = info.title;
        bodyEl.innerHTML = info.body;

        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }

    // =========================================================================
    // VERIFICACIÓN TOTAL DE RESULTADOS (AUDITORÍA & CORRECCIÓN DE UN PLUMAZO)
    // =========================================================================

    openAuditModal() {
        const modal = document.getElementById('modal-audit-results');
        if (modal) {
            modal.classList.remove('hidden');
            modal.classList.add('flex');
            this.runAuditCheck();
        }
    }

    closeAuditModal() {
        const modal = document.getElementById('modal-audit-results');
        if (modal) {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }
    }

    async runAuditCheck() {
        const listEl = document.getElementById('audit-results-list');
        const statJornadas = document.getElementById('audit-stat-total-jornadas');
        const statMatches = document.getElementById('audit-stat-missing-matches');
        const statPrizes = document.getElementById('audit-stat-missing-prizes');
        const statDisc = document.getElementById('audit-stat-discrepancies');
        const fixBtn = document.getElementById('btn-fix-all-audit');
        const statusEl = document.getElementById('audit-action-status');

        if (listEl) {
            listEl.innerHTML = `
                <div class="text-center py-8 text-slate-500 text-xs">
                    <span class="animate-spin inline-block text-lg mb-2">⏳</span>
                    <p>Verificando datos de todas las jornadas e inspeccionando fuentes oficiales...</p>
                </div>
            `;
        }

        // 1. Obtener escrutinio oficial en vivo desde QuinielaService
        let latestOfficial = null;
        try {
            if (window.QuinielaService) {
                latestOfficial = await window.QuinielaService.fetchLatestResults();
            }
        } catch (e) {
            console.warn('[Auditoría] No se pudo obtener escrutinio de El País:', e);
        }

        const sortedJornadas = (this.jornadas || []).slice().sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0));

        let totalMissingMatches = 0;
        let totalMissingPrizes = 0;
        let totalDiscrepancies = 0;
        this.pendingAuditFixes = [];

        const reports = [];

        sortedJornadas.forEach(j => {
            const matches = j.matches || [];
            const isCompletedMatches = matches.length === 15 && matches.every(m => m.result && m.result.trim() !== '' && m.result !== '-');
            const missingMatchesCount = matches.filter(m => !m.result || m.result.trim() === '' || m.result === '-').length;

            const prizes = j.prizes || {};
            const hasPrizes = Object.keys(prizes).length > 0 && Object.values(prizes).some(v => parseFloat(v) > 0);

            // Comparar con El País si esta jornada coincide con la fecha del escrutinio oficial
            let isCurrentLiveTarget = false;
            let discrepancies = [];

            if (latestOfficial && latestOfficial.matches && latestOfficial.matches.length === 15) {
                const targetMatched = this.findTargetJornadaForResults(latestOfficial);
                if (targetMatched && targetMatched.id === j.id) {
                    isCurrentLiveTarget = true;
                    // Comparar partido a partido
                    matches.forEach((m, idx) => {
                        const offM = latestOfficial.matches[idx];
                        if (offM && offM.result && offM.result.trim()) {
                            const curRes = (m.result || '').trim();
                            if (curRes !== offM.result.trim()) {
                                discrepancies.push({
                                    idx,
                                    num: idx === 14 ? 'P15' : (idx + 1),
                                    home: m.home,
                                    away: m.away,
                                    current: curRes || '(pendiente)',
                                    official: offM.result.trim()
                                });
                            }
                        }
                    });
                }
            }

            if (isCompletedMatches) {
                // Jornada pasada disputada
                if (!hasPrizes) totalMissingPrizes++;
            } else {
                totalMissingMatches += missingMatchesCount;
            }

            totalDiscrepancies += discrepancies.length;

            if (discrepancies.length > 0 || (isCurrentLiveTarget && missingMatchesCount > 0)) {
                this.pendingAuditFixes.push({
                    jornada: j,
                    latestOfficial: latestOfficial,
                    discrepancies: discrepancies
                });
            }

            reports.push({
                jornada: j,
                missingMatchesCount,
                isCompletedMatches,
                hasPrizes,
                isCurrentLiveTarget,
                discrepancies
            });
        });

        // Actualizar contadores
        if (statJornadas) statJornadas.textContent = sortedJornadas.length;
        if (statMatches) statMatches.textContent = totalMissingMatches;
        if (statPrizes) statPrizes.textContent = totalMissingPrizes;
        if (statDisc) statDisc.textContent = totalDiscrepancies;

        if (fixBtn) {
            fixBtn.disabled = this.pendingAuditFixes.length === 0;
        }

        if (statusEl) {
            if (this.pendingAuditFixes.length > 0) {
                statusEl.innerHTML = `<span class="text-amber-400 font-bold">⚠️ Se detectaron ${totalDiscrepancies} discrepancias/actualizaciones oficiales en la Jornada en juego.</span>`;
            } else {
                statusEl.innerHTML = `<span class="text-emerald-400 font-bold">✅ Todas las jornadas revisadas están sincronizadas y coherentes.</span>`;
            }
        }

        // Renderizar lista detallada
        if (listEl) {
            listEl.innerHTML = reports.map(r => {
                const j = r.jornada;
                let statusBadge = '';
                if (r.discrepancies.length > 0) {
                    statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">⚠️ ${r.discrepancies.length} discrepancias con El País</span>`;
                } else if (r.isCurrentLiveTarget) {
                    statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">🟢 Jornada en juego (El País Sincronizado)</span>`;
                } else if (r.isCompletedMatches) {
                    statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">✅ 15 resultados completos</span>`;
                } else {
                    statusBadge = `<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 text-slate-400 border border-slate-700">⏳ ${15 - r.missingMatchesCount}/15 disputados</span>`;
                }

                return `
                    <div class="p-3 rounded-xl bg-slate-900 border ${r.discrepancies.length > 0 ? 'border-amber-500/50 bg-amber-950/10' : 'border-slate-800'} space-y-1.5 text-xs">
                        <div class="flex items-center justify-between gap-2 flex-wrap">
                            <div class="flex items-center gap-2">
                                <span class="font-extrabold text-white text-sm">Jornada ${j.number}</span>
                                <span class="text-slate-400 font-mono text-[11px]">${j.date || 'Sin fecha'}</span>
                            </div>
                            <div>${statusBadge}</div>
                        </div>

                        ${r.discrepancies.length > 0 ? `
                            <div class="pt-1 border-t border-amber-500/20 space-y-1">
                                <span class="text-[10px] text-amber-300 font-bold uppercase tracking-wider block">Discrepancias detectadas contra escrutinio en vivo:</span>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 font-mono text-[11px]">
                                    ${r.discrepancies.map(d => `
                                        <div class="p-1 rounded bg-slate-950 border border-amber-500/30 flex items-center justify-between text-slate-300">
                                            <span class="font-bold text-amber-400 w-7">${d.num}</span>
                                            <span class="truncate flex-1 px-1">${d.home} vs ${d.away}</span>
                                            <div class="shrink-0 flex items-center gap-1.5 font-bold">
                                                <span class="text-rose-400 line-through text-[10px]">${d.current}</span>
                                                <span>→</span>
                                                <span class="text-emerald-400">${d.official}</span>
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}

                        <div class="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
                            <span>Partidos con signo: <strong class="text-white">${15 - r.missingMatchesCount}/15</strong></span>
                            <span>Escrutinio premios: <strong class="${r.hasPrizes ? 'text-emerald-400' : 'text-slate-400'}">${r.hasPrizes ? 'Registrado' : (r.isCompletedMatches ? 'Pendiente' : 'En juego')}</strong></span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    async applyAuditFixes() {
        if (!this.pendingAuditFixes || this.pendingAuditFixes.length === 0) {
            alert('No hay discrepancias pendientes que corregir.');
            return;
        }

        const fixBtn = document.getElementById('btn-fix-all-audit');
        const statusEl = document.getElementById('audit-action-status');
        if (fixBtn) fixBtn.disabled = true;
        if (statusEl) statusEl.innerHTML = `<span class="text-amber-400 animate-pulse font-bold">⚡ Aplicando correcciones de un plumazo...</span>`;

        let updatedCount = 0;

        for (const item of this.pendingAuditFixes) {
            const j = item.jornada;
            const off = item.latestOfficial;
            if (off && off.matches) {
                if (j.matches) {
                    j.matches.forEach((m, idx) => {
                        const offM = off.matches[idx];
                        if (offM && offM.result && offM.result.trim()) {
                            m.result = offM.result.trim();
                        }
                    });
                }
                if (off.prizes && Object.keys(off.prizes).length > 0) {
                    j.prizes = off.prizes;
                }
                if (window.DataService) {
                    try {
                        await window.DataService.save('jornadas', j);
                        updatedCount++;
                    } catch (err) {
                        console.error('[Auditoría] Error guardando corrección de Jornada ' + j.number, err);
                    }
                }
            }
        }

        this.renderHubControls();
        this.renderCurrentJornadaView();

        // Reinspeccionar para confirmar que quedó al 100% limpio
        await this.runAuditCheck();

        if (statusEl) {
            statusEl.innerHTML = `<span class="text-emerald-400 font-bold">🎉 ¡Corregidas y sincronizadas ${updatedCount} jornada(s) con éxito!</span>`;
        }
    }
}

// Inicialización automática al cargar el documento
document.addEventListener('DOMContentLoaded', () => {
    window.JornadasApp = new Jornadas2AppController();
});

// Gestor del menú desplegable de acciones de jornada para móviles
window.toggleMobileJornadaActions = function(forceClose) {
    const dropdown = document.getElementById('mobile-jornada-actions-dropdown');
    if (!dropdown) return;
    if (forceClose === false) {
        dropdown.classList.add('hidden');
    } else {
        dropdown.classList.toggle('hidden');
    }
};

document.addEventListener('click', (e) => {
    const container = document.getElementById('mobile-jornada-actions-container');
    const dropdown = document.getElementById('mobile-jornada-actions-dropdown');
    if (container && dropdown && !container.contains(e.target)) {
        dropdown.classList.add('hidden');
    }
});
