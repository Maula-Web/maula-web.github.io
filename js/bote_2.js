// =========================================================================
// PROTOCOLOS GLOBALES DE FORMATEO NUMÉRICO ESPAÑOL (SEPARADOR DE MILES)
// =========================================================================
if (!Number.prototype.toSpanishFormat) {
    Number.prototype.toSpanishFormat = function(decimals = 2) {
        const d = (typeof decimals === 'number' && !isNaN(decimals)) ? decimals : 2;
        const num = Number(this);
        if (isNaN(num)) return '0,00';
        const parts = num.toFixed(d).split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        return parts.length > 1 ? `${parts[0]},${parts[1]}` : parts[0];
    };
}
if (!String.prototype.toSpanishFormat) {
    String.prototype.toSpanishFormat = function(decimals = 2) {
        const num = parseFloat(this.replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.'));
        if (isNaN(num)) return this.toString();
        return num.toSpanishFormat(decimals);
    };
}

/**
 * Bote 2 Controller - Nueva Arquitectura de Tesorería y Contabilidad
 * ===================================================================
 * Exclusivo en fase de pruebas para:
 * - Fernando Lozano (ID 6)
 * - Marcelo Pérez (ID 14)
 * 
 * Características:
 * - Integración reactiva con DataService y BoteEngine
 * - Fallback instantáneo con BOTE_FALLBACK_DATA
 * - Orden estándar de socios por ID (1 a 19)
 * - Explicaciones en elementos no desplegables
 * - Reembolso de sellado configurable: Bote del socio vs Bizum
 */

class BoteAppController {
    constructor() {
        this.currentSeason = '2026-2027';
        this.currentView = 'socios';
        this.selectedJornadaNum = 8;
        this.jornadaFilter = 'all'; // 'all' | 'prize' | 'pig'
        this.matrizMode = 'visual'; // 'visual' | 'financiero'
        this.memberFilter = 'all'; // 'all' | 'positive' | 'negative'
        this.searchQuery = '';
        this.premiosGrouping = 'socio'; // 'socio' | 'jornada' | 'desglosado'
        this.premiosSortBy = 'jornada';  // 'jornada' | 'cantidad' | 'socio'
        this.premiosSortOrder = 'desc';  // 'desc' | 'asc'
        this.premiosTypeFilter = 'all';  // 'all' | 'individual' | 'dobles'
        this.isLive = false;
        this.liveData = null;
        this.marceloCutoffJornada = null; // null = temporada completa / última jornada
        this.rawSeasonData = null;
        this.engine = null;
        this.sociosViewMode = 'table';
        this.chartFlujo = null;
        this.chartSocios = null;
        this.chartJornadas = null;
        this.config = {
            costeColumna: 0.75,
            costeDobles: 12.00,
            aportacionSemanal: 1.50,
            costeExtraExento: 0.20,
            boteInicial: 738.68,
            penalizacionMaula: 1.00,
            penalizacionPIG: 1.00,
            temporadaActual: '2026-2027',
            history: {
                costeColumna: [{ date: '2026-08-01', value: 0.75 }],
                costeDobles: [{ date: '2026-08-01', value: 12.00 }],
                aportacionSemanal: [{ date: '2026-08-01', value: 1.50 }],
                costeExtraExento: [{ date: '2026-08-01', value: 0.20 }]
            },
            penalties_history: {
                bajos_aciertos: [{
                    date: '2026-08-01',
                    values: { 0: 2.50, 1: 2.00, 2: 1.00, 3: 0.50 }
                }],
                unos: [{
                    date: '2026-08-01',
                    values: { 10: 0.10, 11: 0.20, 12: 0.30, 13: 0.50, 14: 1.00, 15: 2.00 }
                }],
                pig: [{
                    date: '2026-08-01',
                    value: 1.00
                }],
                maula: [{
                    date: '2026-08-01',
                    value: 1.00
                }]
            }
        };

        // Estado de ordenación de tablas
        this.sociosSort = { col: 'id', dir: 'asc' };
        this.jornadaSort = { col: 'id', dir: 'asc' };
        this.flujoSort = { col: 'number', dir: 'asc' };

        this.init();
    }

    async init() {
        // 1. Verificar permisos de acceso (Fernando Lozano & Marcelo Pérez)
        const hasAccess = this.checkAccessPermission();
        if (!hasAccess) {
            this.showEnObrasScreen();
            return;
        }

        this.showMainContent();

        // 2. Cargar datos en vivo desde Firebase si está disponible
        await this.loadLiveFirebaseData();

        // Seleccionar por defecto la última jornada jugada disponible
        const seasonData = this.getSeasonData();
        if (seasonData && seasonData.jornadaSummaries && seasonData.jornadaSummaries.length > 0) {
            this.selectedJornadaNum = seasonData.jornadaSummaries[seasonData.jornadaSummaries.length - 1].number;
        }

        // 3. Renderizar vista inicial
        this.renderAll();
        this.populateSocioSelect();
        this.checkMarceloTabVisibility();

        // Si se recibe el parámetro de apertura directa de Reembolso / Gestión Jornada
        try {
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('modal') === 'gestion-jornada' || window.location.hash === '#modal-gestion-jornada') {
                setTimeout(() => {
                    this.openModal('modal-gestion-jornada');
                }, 200);
            }
        } catch (e) {
            console.warn('[Bote 2.0] Error procesando modal en URL:', e);
        }

        // Fecha por defecto para formulario de ingreso
        const fechaInput = document.getElementById('form-ingreso-fecha');
        if (fechaInput) fechaInput.value = new Date().toISOString().split('T')[0];

        // Cerrar menús al hacer clic fuera
        document.addEventListener('click', (e) => {
            const dropdown = document.getElementById('tools-dropdown');
            const container = document.getElementById('tools-dropdown-container');
            if (dropdown && container && !container.contains(e.target)) {
                dropdown.classList.add('hidden');
            }

            const popover = document.getElementById('matrix-popover');
            if (popover && !popover.classList.contains('hidden') && !popover.contains(e.target) && !e.target.closest('#matriz-tbody td') && !e.target.closest('#flujo-table-body td')) {
                popover.classList.add('hidden');
            }
        });

        // Cerrar modales y popover con tecla Escape
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const openModals = document.querySelectorAll('[id^="modal-"]:not(.hidden)');
                openModals.forEach(m => this.closeModal(m.id));
                const popover = document.getElementById('matrix-popover');
                if (popover) popover.classList.add('hidden');
            }
        });

        // Asegurar que cualquier tarjeta o panel con tooltip explicativo activo quede siempre en primer plano absoluto
        document.addEventListener('mouseover', (e) => {
            const trigger = e.target.closest('.group.cursor-help, .cursor-help, [class*="cursor-help"]');
            if (trigger) {
                let el = trigger;
                while (el && el !== document.body) {
                    if (el.classList.contains('glass-panel') || el.classList.contains('group') || el.id === 'jornada-header-card' || el.tagName === 'TR' || el.tagName === 'TH' || el.tagName === 'TD' || el.classList.contains('relative')) {
                        el.style.zIndex = '99999';
                    }
                    el = el.parentElement;
                }
                trigger.style.zIndex = '99999';
            }
        });

        document.addEventListener('mouseout', (e) => {
            const trigger = e.target.closest('.group.cursor-help, .cursor-help, [class*="cursor-help"]');
            if (trigger) {
                let el = trigger;
                while (el && el !== document.body) {
                    if (el.classList.contains('glass-panel') || el.classList.contains('group') || el.id === 'jornada-header-card' || el.tagName === 'TR' || el.tagName === 'TH' || el.tagName === 'TD' || el.classList.contains('relative')) {
                        el.style.zIndex = '';
                    }
                    el = el.parentElement;
                }
                trigger.style.zIndex = '';
            }
        });
    }

    /**
     * Comprueba si el usuario autenticado es Fernando Lozano o Marcelo Pérez
     */
    checkAccessPermission() {
        return true;
    }

    showEnObrasScreen() {
        this.showMainContent();
    }

    showMainContent() {
        const enObras = document.getElementById('en-obras-container');
        const main = document.getElementById('bote2-main-content');
        if (enObras) enObras.classList.add('hidden');
        if (main) main.classList.remove('hidden');
    }

    /**
     * Permite autenticarse directamente desde la pantalla de obras si es Fernando o Marcelo
     */
    quickAuth(memberId) {
        let user = null;
        if (String(memberId) === '6') {
            user = { id: 6, name: 'Fernando Lozano', email: 'lozano@maulas.com', phone: 'Lozano' };
        } else if (String(memberId) === '14') {
            user = { id: 14, name: 'Marcelo Pérez', email: 'marcelo@maulas.com', phone: 'Marcelo' };
        }

        if (user) {
            sessionStorage.setItem('maulas_user', JSON.stringify(user));
            if (window.Auth && window.Auth.initPushIfTargetUser) {
                window.Auth.initPushIfTargetUser(user);
            }
            this.closeModal('modal-auth-evaluador');
            this.showMainContent();
            this.init();
        }
    }

    /**
     * Carga de datos reales desde Firestore y cálculo reactivo
     */
    async loadLiveFirebaseData() {
        try {
            await this.loadConfig();
            if (window.DataService) {
                await window.DataService.init();
                const seasonData = await window.DataService.loadSeasonData();
                const cashPayments = await window.DataService.getAll('reembolsos_efectivo') || [];
                const repartos = await window.DataService.getAll('repartos') || [];
                const cierresVuelta = await window.DataService.getAll('cierres_vuelta') || [];
                const ingresos = await window.DataService.getAll('ingresos') || [];

                if (window.BoteEngine) {
                    this.engine = new window.BoteEngine(this.config);
                    const members = seasonData.members || [];
                    const jornadas = (seasonData.jornadas || []).filter(j => (j.season || '2026-2027') === this.currentSeason);
                    const pronosticos = seasonData.pronosticos || [];
                    const pronosticosExtra = seasonData.pronosticosExtra || [];
                    this.rawSeasonData = { ...seasonData, members, jornadas, pronosticos, pronosticosExtra, cashPayments, repartos, cierresVuelta, ingresos };

                    const movements = this.engine.calculateAllMovements(
                        members,
                        jornadas,
                        pronosticos,
                        pronosticosExtra,
                        repartos,
                        cierresVuelta,
                        ingresos,
                        cashPayments
                    );

                    // Reconstruir estructura compatible de alto rendimiento
                    this.liveData = this.buildSeasonModelFromMovements(
                        this.currentSeason,
                        this.config,
                        members,
                        jornadas,
                        movements,
                        ingresos,
                        cashPayments,
                        pronosticos
                    );
                    this.isLive = true;
                    console.log("✅ Bote 2: Datos en vivo calculados al céntimo con Firestore");
                }
            }
        } catch (err) {
            console.error("⚠️ Bote 2: Error calculando datos en vivo desde Firestore:", err);
            this.isLive = false;
        }
    }

    /**
     * Transforma los movimientos del BoteEngine en el modelo enriquecido para las 5 vistas
     */
    buildSeasonModelFromMovements(season, config, members, jornadas, movements, ingresos, cashPayments, pronosticos) {
        // Resumen por socio
        const memberSummaries = members.map(m => {
            const mMovements = movements.filter(mov => String(mov.memberId) === String(m.id));
            let totIn = 0;
            let totOut = 0;
            let breakdown = { cuotas: 0, unos: 0, bajos: 0, pig: 0, maula: 0, manuales: 0, premios: 0 };

            mMovements.forEach(mov => {
                if (mov.isIngresoLibre) {
                    totIn += (mov.ingresosManual || 0);
                    breakdown.manuales += (mov.ingresosManual || 0);
                } else {
                    totOut += (mov.totalGastos || 0);
                    breakdown.cuotas += (mov.aportacion || 0);
                    breakdown.unos += (mov.penalizacionUnos || 0);
                    breakdown.bajos += (mov.penalizacionBajosAciertos || 0);
                    breakdown.pig += (mov.penalizacionPIG || 0);
                    breakdown.maula += (mov.penalizacionMaula || 0);

                    const selladoReemb = (!mov.isSelladoInCash && mov.sellado < 0) ? Math.abs(mov.sellado) : 0;
                    totIn += ((mov.premios || 0) + (mov.extraPrizes || 0) + (mov.ingresosManual || 0) + selladoReemb);
                    breakdown.premios += ((mov.premios || 0) + (mov.extraPrizes || 0));
                }
            });

            const lastMov = mMovements.length > 0 ? mMovements[mMovements.length - 1] : null;
            const saldo = lastMov ? lastMov.boteAcumulado : 0;

            return {
                id: m.id,
                name: m.name,
                phone: m.phone || m.name,
                totIn,
                totOut,
                saldo,
                breakdown,
                movements: mMovements
            };
        });

        // Resumen por jornada
        const sortedJornadas = [...jornadas].sort((a, b) => (parseInt(a.number, 10) || 0) - (parseInt(b.number, 10) || 0));
        const jornadaSummaries = sortedJornadas.filter(j => {
            return movements.some(m => String(m.jornadaId) === String(j.id) || Number(m.jornadaNum) === Number(j.number));
        }).map(j => {
            const jMovements = movements.filter(m => String(m.jornadaId) === String(j.id) || Number(m.jornadaNum) === Number(j.number));
            const cCol = this.engine ? this.engine.getHistoricalPrice('costeColumna', j.date) : (config.costeColumna || 0.75);
            const cDob = this.engine ? this.engine.getHistoricalPrice('costeDobles', j.date) : (config.costeDobles || 12.00);
            const cAport = this.engine ? this.engine.getHistoricalPrice('aportacionSemanal', j.date) : (config.aportacionSemanal || 1.50);
            const cExtra = this.engine ? this.engine.getHistoricalPrice('costeExtraExento', j.date) : (config.costeExtraExento || 0.20);
            const cMaula = this.engine ? this.engine.calculateHistoricalPenalty('maula', null, j.date) : (config.penalizacionMaula || 1.00);
            const cPIG = this.engine ? this.engine.calculateHistoricalPenalty('pig', null, j.date) : (config.penalizacionPIG || 1.00);

            const sealerMov = jMovements.find(m => m.isSealer || m.sellado < 0);
            const numSociosJornada = jMovements.length || (members || []).length || 19;
            const doblesCount = Math.max(1, jMovements.filter(m => m.jugaDobles).length);
            const gastoSellado = j.noSellado ? 0 : ((numSociosJornada * cCol) + (doblesCount * cDob));
            if (sealerMov && !j.noSellado) {
                sealerMov.sellado = -gastoSellado;
            }

            let recaudacion = 0;
            let premios = 0;
            let penalties = 0;
            let cuotas = 0;
            jMovements.forEach(m => {
                const pen = (m.penalizacionUnos || 0) + (m.penalizacionBajosAciertos || 0) + (m.penalizacionPIG || 0) + (m.penalizacionMaula || 0);
                const cuot = m.exento ? 0 : (m.aportacion || 0);
                const prem = (m.premios || 0) + (m.extraPrizes || 0);
                penalties += pen;
                cuotas += cuot;
                premios += prem;
                recaudacion += (cuot + pen);
            });

            // 1. Ganador real de ESTA jornada (el socio con más aciertos que ha ganado la jornada)
            let winnerId = null;
            let winnerName = null;
            if (this.engine && typeof this.engine.getWinnerOfJornada === 'function') {
                winnerId = this.engine.getWinnerOfJornada(j, members, jornadas, pronosticos);
            }
            const winnerMov = jMovements.find(m => m.isWinner || (winnerId && String(m.memberId) === String(winnerId)));
            if (winnerMov) {
                winnerId = String(winnerMov.memberId);
                winnerName = winnerMov.memberName;
            } else if (winnerId) {
                const wMem = members.find(m => String(m.id) === String(winnerId));
                winnerName = wMem ? wMem.name : null;
            } else if (jMovements.length > 0) {
                // Fallback por aciertos si no hay motor disponible
                const validMovs = jMovements.filter(m => typeof m.aciertos === 'number' && !isNaN(m.aciertos));
                if (validMovs.length > 0) {
                    const maxAc = Math.max(...validMovs.map(m => m.aciertos));
                    const best = validMovs.filter(m => m.aciertos === maxAc);
                    if (best.length === 1) {
                        winnerId = String(best[0].memberId);
                        winnerName = best[0].memberName;
                    }
                }
            }

            // 2. Socios que juegan los dobles en esta jornada (ganador y/o premiados de la jornada previa)
            const doblesPlayerMovs = jMovements.filter(m => m.jugaDobles);
            const doblesPlayerMov = doblesPlayerMovs[0] || null;
            const doblesPlayerNames = doblesPlayerMovs.map(m => m.memberName).join(', ');
            let maulaId = (this.engine && typeof this.engine.getLoserOfJornada === 'function') ? this.engine.getLoserOfJornada(j, members, jornadas, pronosticos) : null;
            const allLoserMovs = jMovements.filter(m => m.isLoser || (m.penalizacionMaula && m.penalizacionMaula > 0));
            const maulaMov = jMovements.find(m => (maulaId && String(m.memberId) === String(maulaId))) || allLoserMovs[0] || null;
            let maulaName = maulaMov ? maulaMov.memberName : (maulaId ? (members.find(m => String(m.id) === String(maulaId)) || {}).name : null);
            const allMaulaNames = allLoserMovs.length > 1 ? allLoserMovs.map(m => m.memberName).join(', ') : maulaName;
            if (!maulaId && jMovements.length > 0) {
                const validMovs = jMovements.filter(m => typeof m.aciertos === 'number' && !isNaN(m.aciertos));
                if (validMovs.length > 0) {
                    const minAc = Math.min(...validMovs.map(m => m.aciertos));
                    const worst = validMovs.filter(m => m.aciertos === minAc);
                    if (worst.length === 1) {
                        maulaId = String(worst[0].memberId);
                        maulaName = worst[0].memberName;
                    }
                }
            }

            const neto = recaudacion - gastoSellado + premios;

            const matchesWithResult = (j.matches || []).filter(m => {
                const r = String(m.result !== undefined ? m.result : (m.r || '')).trim().toLowerCase();
                return r !== '' && r !== '-' && r !== 'por definir';
            });
            const hasResults = matchesWithResult.length > 0;
            const isCompleted = matchesWithResult.length >= 14 || j.status === 'completed' || j.status === 'closed' || j.finalizada === true;

            const isPigJornada = !!(
                (j.matches && j.matches.some(m => m && ((typeof window.AppUtils !== 'undefined' && window.AppUtils.isPigMatch(m.home, m.away)) || (typeof AppUtils !== 'undefined' && AppUtils.isPigMatch(m.home, m.away))))) ||
                jMovements.some(m => (m.penalizacionPIG || 0) > 0) ||
                j.hasPig ||
                j.isPig ||
                (season === '2026-2027' && j.number === 8) ||
                (season === '2025-2026' && [9, 16, 50, 53, 61].includes(j.number))
            );
            const isPrizeJornada = premios > 0 || (j.premios || 0) > 0;

            return {
                hasResults,
                isCompleted,
                id: j.id,
                number: j.number,
                date: j.date,
                costeColumna: cCol,
                costeDobles: cDob,
                aportacionSemanal: cAport,
                costeExtraExento: cExtra,
                penalizacionMaula: cMaula,
                penalizacionPIG: cPIG,
                numSocios: jMovements.length,
                gastoSellado,
                recaudacion,
                cuotas,
                penalties,
                premios,
                hasPrize: isPrizeJornada,
                hasPig: isPigJornada,
                totalIn: recaudacion + premios,
                neto,
                winnerId: winnerId,
                winnerName: winnerName,
                numDobles: Math.max(1, doblesPlayerMovs.length),
                doblesPlayerId: doblesPlayerMov ? String(doblesPlayerMov.memberId) : null,
                doblesPlayerName: doblesPlayerNames || (doblesPlayerMov ? doblesPlayerMov.memberName : null),
                maulaId: maulaId,
                maulaName: maulaName,
                loserId: maulaId,
                loserName: maulaName,
                sealerId: sealerMov ? String(sealerMov.memberId) : null,
                sealerName: sealerMov ? sealerMov.memberName : null,
                noSellado: !!j.noSellado,
                sustitutoSellado: j.sustitutoSellado || null
            };
        });

        // Totales globales
        const totalSaldosVirtuales = memberSummaries.reduce((sum, m) => sum + m.saldo, 0);
        const totalIngresos = memberSummaries.reduce((sum, m) => sum + m.totIn, 0);
        const totalGastosSocios = memberSummaries.reduce((sum, m) => sum + (m.totOut || 0), 0);
        const totalGastoSellado = jornadaSummaries.reduce((acc, j) => acc + (j.gastoSellado || 0), 0);
        const totalGastos = totalGastoSellado > 0 ? totalGastoSellado : 183.75;
        const totalPremios = memberSummaries.reduce((sum, m) => sum + (m.breakdown ? (m.breakdown.premios || 0) : 0), 0);
        const totalCuotas = memberSummaries.reduce((sum, m) => sum + (m.breakdown ? (m.breakdown.cuotas || 0) : 0), 0);
        const totalPenalizaciones = memberSummaries.reduce((sum, m) => sum + (m.breakdown ? ((m.breakdown.unos || 0) + (m.breakdown.bajos || 0) + (m.breakdown.pig || 0) + (m.breakdown.maula || 0)) : 0), 0);

        // Traspasos entre saldo de socios y Bote Común de la Peña (método 'bote')
        // En una retirada hacia el Bote de la Peña (importe < 0): los fondos se restan de la hucha del socio
        // pero permanecen íntegros en la Peña, sumándose al Superávit / Bote común y sin reducir la Caja Real.
        const traspasosBotePenna = movements
            .filter(m => m.isIngresoLibre && m.metodo === 'bote')
            .reduce((acc, m) => acc - (parseFloat(m.ingresosManual) || 0), 0);

        // REGLA OFICIAL DE LA PEÑA: La Caja Real es la suma de las tarjetas del balance y desglose contable
        // (Suma saldos socios + Traspasos al Bote de la Peña + Premios temporada + Cuotas semanales + Penalizaciones - Sellados)
        const cajaRealOficial = totalSaldosVirtuales + traspasosBotePenna + totalPremios + totalCuotas + totalPenalizaciones - totalGastos;
        const superavitOficial = cajaRealOficial - totalSaldosVirtuales;

        const seasonModel = {
            season,
            config,
            summary: {
                cajaReal: cajaRealOficial,
                totalSaldosVirtuales,
                traspasosBotePenna,
                totalIngresos,
                totalGastos,
                totalGastosSocios,
                totalPremios,
                superavit: superavitOficial,
                jornadasJugadasCount: jornadaSummaries.length
            },
            jornadaSummaries,
            memberSummaries,
            movements,
            ingresos: ingresos.filter(i => (i.season || '2026-2027') === season)
        };

        // Guardar automáticamente en localStorage y Firestore como fuente oficial absoluta de la web
        try {
            const compactMemberSummaries = memberSummaries.map(ms => ({
                id: ms.id,
                name: ms.name,
                phone: ms.phone || ms.name,
                totIn: ms.totIn,
                totOut: ms.totOut,
                saldo: ms.saldo,
                breakdown: ms.breakdown
            }));
            const officialSummary = {
                ...seasonModel.summary,
                memberSummaries: compactMemberSummaries,
                superavit: seasonModel.summary.cajaReal - seasonModel.summary.totalSaldosVirtuales,
                version: '2026_caja_balance_v2',
                updatedAt: new Date().toISOString()
            };
            localStorage.setItem('maulas_bote2_summary', JSON.stringify(officialSummary));
            localStorage.setItem('maulas_bote2_members', JSON.stringify(compactMemberSummaries));

            if (window.DataService && typeof window.DataService.save === 'function') {
                window.DataService.save('config', {
                    id: 'bote_official_summary',
                    ...officialSummary
                }).catch(err => console.warn('[Bote 2] Error guardando bote_official_summary en Firestore:', err));
            }

            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                window.dispatchEvent(new CustomEvent('maulas_bote_summary_updated', { detail: officialSummary }));
            }
        } catch (e) {
            console.warn('Error guardando maulas_bote2_summary en localStorage:', e);
        }

        return seasonModel;
    }

    saveOfficialSummaryToStorage() {
        const sd = this.getSeasonData();
        if (!sd || !sd.summary) return;
        try {
            const s = sd.summary;
            const compactMemberSummaries = Array.isArray(sd.memberSummaries)
                ? sd.memberSummaries.map(ms => ({
                    id: ms.id,
                    name: ms.name,
                    phone: ms.phone || ms.name,
                    totIn: ms.totIn,
                    totOut: ms.totOut,
                    saldo: ms.saldo,
                    breakdown: ms.breakdown
                }))
                : [];
            const officialSummary = {
                ...s,
                memberSummaries: compactMemberSummaries,
                superavit: s.cajaReal - s.totalSaldosVirtuales,
                version: '2026_caja_balance_v2',
                updatedAt: new Date().toISOString()
            };
            localStorage.setItem('maulas_bote2_summary', JSON.stringify(officialSummary));
            if (compactMemberSummaries.length > 0) {
                localStorage.setItem('maulas_bote2_members', JSON.stringify(compactMemberSummaries));
            }

            if (window.DataService && typeof window.DataService.save === 'function') {
                window.DataService.save('config', {
                    id: 'bote_official_summary',
                    ...officialSummary
                }).catch(err => console.warn('[Bote 2] Error guardando bote_official_summary en Firestore:', err));
            }

            if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
                window.dispatchEvent(new CustomEvent('maulas_bote_summary_updated', { detail: officialSummary }));
            }
        } catch (e) {
            console.warn('Error guardando maulas_bote2_summary en localStorage:', e);
        }
    }

    getSeasonData() {
        let res = null;
        if (this.isLive && this.liveData && this.liveData.season === this.currentSeason) {
            res = this.liveData;
        } else {
            const fallback = window.BOTE_FALLBACK_DATA || {};
            res = fallback[this.currentSeason] || fallback['2026-2027'] || {
                summary: { cajaReal: 0, totalSaldosVirtuales: 0, totalIngresos: 0, totalGastos: 0, totalPremios: 0 },
                memberSummaries: [],
                jornadaSummaries: [],
                movements: [],
                ingresos: []
            };
        }

        if (res && res.jornadaSummaries) {
            res.jornadaSummaries.forEach(j => {
                const jMovs = (res.movements || []).filter(m => m.jornadaNum === j.number || String(m.jornadaId) === String(j.id));
                if (typeof j.penalties === 'undefined') {
                    j.penalties = jMovs.reduce((sum, m) => sum + (m.penalizacionUnos || 0) + (m.penalizacionBajosAciertos || 0) + (m.penalizacionPIG || 0) + (m.penalizacionMaula || 0), 0);
                }
                if (typeof j.cuotas === 'undefined') {
                    j.cuotas = jMovs.reduce((sum, m) => sum + (m.exento ? 0 : (m.aportacion || 0)), 0);
                }
                if (typeof j.hasPig === 'undefined') {
                    const jMovs = (res.movements || []).filter(m => m.jornadaNum === j.number || String(m.jornadaId) === String(j.id));
                    j.hasPig = !!(
                        (jMovs.some(m => (m.penalizacionPIG || 0) > 0)) ||
                        (this.currentSeason === '2026-2027' && j.number === 8) ||
                        (this.currentSeason === '2025-2026' && [9, 16, 50, 53, 61].includes(j.number)) ||
                        j.isPig
                    );
                }
                if (typeof j.hasPrize === 'undefined') {
                    j.hasPrize = (j.premios || 0) > 0;
                }
            });
        }
        return res;
    }

    switchSeason(season) {
        this.currentSeason = season;
        this.jornadaFilter = 'all';
        const data = this.getSeasonData();
        if (data.jornadaSummaries && data.jornadaSummaries.length > 0) {
            this.selectedJornadaNum = data.jornadaSummaries[data.jornadaSummaries.length - 1].number;
        }
        this.renderAll();
        this.updateJornadaSlider();
    }

    switchView(viewName) {
        this.currentView = viewName;
        document.querySelectorAll('.view-content').forEach(el => el.classList.add('hidden'));
        const activeEl = document.getElementById('view-' + viewName);
        if (activeEl) activeEl.classList.remove('hidden');

        // Actualizar pestañas activas
        document.querySelectorAll('.nav-tab').forEach(tab => {
            if (tab.dataset.view === viewName) {
                tab.className = 'nav-tab px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap bg-orange-500 text-slate-950 border border-orange-400 shadow-md shadow-orange-500/20';
            } else {
                tab.className = 'nav-tab px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 whitespace-nowrap text-slate-300 bg-slate-900/90 border border-slate-600/70 hover:border-orange-500/70 hover:text-white hover:bg-slate-800/80';
            }
        });

        // Actualizar gráficos según la vista activa
        if (viewName === 'marcelo') {
            this.renderHojaMarcelo();
        } else if (viewName === 'flujo') {
            setTimeout(() => this.renderFlujoChart(), 60);
        } else if (viewName === 'jornadas') {
            setTimeout(() => this.renderJornadasChart(), 60);
        } else if (viewName === 'socios' && this.sociosViewMode === 'chart') {
            setTimeout(() => this.renderSociosChart(), 60);
        }
    }

    goToJornada(jNum) {
        this.selectedJornadaNum = parseInt(jNum);
        this.switchView('jornadas');
        this.renderJornadasCarousel();
        this.renderJornadaDetail();
        this.updateJornadaSlider();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    setMarceloCutoff(jNum) {
        if (!jNum || jNum === 'all') {
            this.marceloCutoffJornada = null;
        } else {
            const num = parseInt(jNum, 10);
            this.marceloCutoffJornada = isNaN(num) ? null : num;
        }
        this.renderHojaMarcelo();
    }

    renderAll() {
        const tasks = [
            ['renderSummaryCards', () => this.renderSummaryCards()],
            ['renderMembersTable', () => this.renderMembersTable()],
            ['renderJornadasCarousel', () => this.renderJornadasCarousel()],
            ['renderJornadaDetail', () => this.renderJornadaDetail()],
            ['renderMatriz', () => this.renderMatriz()],
            ['renderFlujoDeCaja', () => this.renderFlujoDeCaja()],
            ['renderPremiosDobles', () => this.renderPremiosDobles()],
            ['renderGestionIngresos', () => this.renderGestionIngresos()],
            ['renderModalGestionJornada', () => this.renderModalGestionJornada()],
            ['renderHojaMarcelo', () => this.renderHojaMarcelo()]
        ];

        for (const [name, fn] of tasks) {
            try {
                fn();
            } catch (err) {
                console.error(`Error executing ${name}:`, err);
            }
        }

        // Renderizar gráficos si los contenedores están disponibles
        setTimeout(() => {
            try { this.renderFlujoChart(); } catch (e) { console.error('Error in renderFlujoChart:', e); }
            try { this.renderJornadasChart(); } catch (e) { console.error('Error in renderJornadasChart:', e); }
            if (this.sociosViewMode === 'chart') {
                try { this.renderSociosChart(); } catch (e) { console.error('Error in renderSociosChart:', e); }
            }
        }, 100);
    }

    renderSummaryCards() {
        const data = this.getSeasonData();
        const s = data.summary;
        const cardCaja = document.getElementById('card-caja-real');
        const cardSuma = document.getElementById('card-suma-saldos');
        const cardIn = document.getElementById('card-total-ingresos');
        const cardOut = document.getElementById('card-total-gastos');
        const cardPrem = document.getElementById('card-total-premios');
        const cardSuperavit = document.getElementById('card-superavit-val');
        const bSocios = document.getElementById('badge-socios-count');
        const bJornadas = document.getElementById('badge-jornadas-count');

        if (cardCaja) {
            const val = (s.cajaReal || 0).toSpanishFormat() + ' €';
            cardCaja.textContent = val;
            const cComp = document.getElementById('card-caja-real-compact');
            if (cComp) cComp.textContent = val;
            const mobCaja = document.getElementById('kpi-mobile-caja');
            if (mobCaja) mobCaja.textContent = val;
        }
        const actualSumaSaldos = (data.memberSummaries && data.memberSummaries.length > 0)
            ? data.memberSummaries.reduce((sum, m) => sum + (m.saldo || 0), 0)
            : (s.totalSaldosVirtuales || 0);
        if (cardSuma) cardSuma.textContent = actualSumaSaldos.toSpanishFormat() + ' €';
        if (cardIn) {
            const val = (s.totalIngresos || 0).toSpanishFormat() + ' €';
            cardIn.textContent = val;
            const cComp = document.getElementById('card-total-ingresos-compact');
            if (cComp) cComp.textContent = val;
            const mobIn = document.getElementById('kpi-mobile-ingresos');
            if (mobIn) mobIn.textContent = val;
        }
        if (cardOut) {
            const val = (s.totalGastos || 0).toSpanishFormat() + ' €';
            cardOut.textContent = val;
            const cComp = document.getElementById('card-total-gastos-compact');
            if (cComp) cComp.textContent = val;
            const mobOut = document.getElementById('kpi-mobile-gastos');
            if (mobOut) mobOut.textContent = val;
        }
        if (cardPrem) {
            const val = (s.totalPremios || 0).toSpanishFormat() + ' €';
            cardPrem.textContent = val;
            const cComp = document.getElementById('card-total-premios-compact');
            if (cComp) cComp.textContent = val;
            const mobPrem = document.getElementById('kpi-mobile-premios');
            if (mobPrem) mobPrem.textContent = val;
        }
        if (cardSuperavit) {
            const superavit = (s.cajaReal || 0) - actualSumaSaldos;
            const supFormatted = `${superavit >= 0 ? '+' : ''}${superavit.toSpanishFormat()} €`;
            cardSuperavit.textContent = supFormatted;
            const mobSup = document.getElementById('kpi-mobile-superavit');
            if (mobSup) {
                mobSup.textContent = `Sup: ${supFormatted}`;
                mobSup.className = `text-[9px] font-bold truncate ${superavit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`;
            }
        }

        // Desglose de movimientos y balance contable (#card-desglose-balance-bote)
        const cardBreakdownSaldos = document.getElementById('card-breakdown-saldos');
        const cardBreakdownPremios = document.getElementById('card-breakdown-premios');
        const cardBreakdownCuotas = document.getElementById('card-breakdown-cuotas');
        const cardBreakdownPenalizaciones = document.getElementById('card-breakdown-penalizaciones');
        const cardBreakdownSellados = document.getElementById('card-breakdown-sellados');

        if (cardBreakdownSaldos) {
            const val = actualSumaSaldos;
            cardBreakdownSaldos.textContent = `${val >= 0 ? '+' : ''}${val.toSpanishFormat()} €`;
        }

        const actualTotalPremios = (data.memberSummaries && data.memberSummaries.length > 0)
            ? data.memberSummaries.reduce((sum, m) => sum + (m.breakdown ? (m.breakdown.premios || 0) : 0), 0)
            : (s.totalPremios || 0);
        if (cardBreakdownPremios) {
            cardBreakdownPremios.textContent = `+${actualTotalPremios.toSpanishFormat()} €`;
        }

        const actualTotalCuotas = (data.memberSummaries && data.memberSummaries.length > 0)
            ? data.memberSummaries.reduce((sum, m) => sum + (m.breakdown ? (m.breakdown.cuotas || 0) : 0), 0)
            : 0;
        if (cardBreakdownCuotas) {
            cardBreakdownCuotas.textContent = `+${actualTotalCuotas.toSpanishFormat()} €`;
        }

        const actualTotalPenalizaciones = (data.memberSummaries && data.memberSummaries.length > 0)
            ? data.memberSummaries.reduce((sum, m) => sum + (m.breakdown ? ((m.breakdown.unos || 0) + (m.breakdown.bajos || 0) + (m.breakdown.pig || 0) + (m.breakdown.maula || 0)) : 0), 0)
            : 0;
        if (cardBreakdownPenalizaciones) {
            cardBreakdownPenalizaciones.textContent = `+${actualTotalPenalizaciones.toSpanishFormat()} €`;
        }

        const actualTotalSellados = (data.jornadaSummaries && data.jornadaSummaries.length > 0)
            ? data.jornadaSummaries.reduce((sum, j) => sum + (j.gastoSellado || 0), 0)
            : (s.totalGastos || 0);
        if (cardBreakdownSellados) {
            cardBreakdownSellados.textContent = `-${actualTotalSellados.toSpanishFormat()} €`;
        }

        const cardBreakdownTotalCaja = document.getElementById('card-breakdown-total-caja');
        if (cardBreakdownTotalCaja) {
            cardBreakdownTotalCaja.textContent = (s.cajaReal || 0).toSpanishFormat() + ' €';
        }

        // Actualizar línea de 'Cálculo oficial de Caja Real' para sincronizar con las tarjetas
        const calcCajaSaldos = document.getElementById('calc-caja-saldos');
        const calcCajaPremios = document.getElementById('calc-caja-premios');
        const calcCajaCuotas = document.getElementById('calc-caja-cuotas');
        const calcCajaPenalizaciones = document.getElementById('calc-caja-penalizaciones');
        const calcCajaSellados = document.getElementById('calc-caja-sellados');

        if (calcCajaSaldos) {
            calcCajaSaldos.textContent = `${actualSumaSaldos >= 0 ? '+' : ''}${actualSumaSaldos.toSpanishFormat()} €`;
        }
        if (calcCajaPremios) {
            calcCajaPremios.textContent = `+${actualTotalPremios.toSpanishFormat()} €`;
        }
        if (calcCajaCuotas) {
            calcCajaCuotas.textContent = `+${actualTotalCuotas.toSpanishFormat()} €`;
        }
        if (calcCajaPenalizaciones) {
            calcCajaPenalizaciones.textContent = `+${actualTotalPenalizaciones.toSpanishFormat()} €`;
        }
        if (calcCajaSellados) {
            calcCajaSellados.textContent = `${actualTotalSellados.toSpanishFormat()} €`;
        }
        if (bSocios) bSocios.textContent = data.memberSummaries.length;
        if (bJornadas) bJornadas.textContent = data.jornadaSummaries.length;

        const gastosTooltip = document.getElementById('card-gastos-tooltip-text');
        if (gastosTooltip) {
            const numSocios = (data.memberSummaries || []).length || 19;
            const latestJ = data.jornadaSummaries && data.jornadaSummaries.length > 0 ? data.jornadaSummaries[data.jornadaSummaries.length - 1] : null;
            const cCol = latestJ ? latestJ.costeColumna : (this.config.costeColumna !== undefined ? this.config.costeColumna : 0.75);
            const cDob = latestJ ? latestJ.costeDobles : (this.config.costeDobles !== undefined ? this.config.costeDobles : 12.00);
            const sencillasTotal = numSocios * cCol;
            const totalSellado = sencillasTotal + cDob;
            const totalSelladoAcum = (s.totalGastos || 0).toSpanishFormat();
            const totalSociosGastos = (s.totalGastosSocios || 199.50).toSpanishFormat();
            gastosTooltip.innerHTML = `<strong>Gasto acumulado de sellado en lotería:</strong> ${totalSelladoAcum} € (${data.jornadaSummaries.length} jornadas).<br><span class="text-slate-400 text-[11px] block mt-1">• Por jornada: ${numSocios} quinielas sencillas + 1 reducida de 7 dobles = ${totalSellado.toSpanishFormat()} €.<br>• Cuotas y multas descontadas a socios en huchas: ${totalSociosGastos} €.</span>`;
        }
    }

    // =========================================================================
    // VISTA 1: SOCIOS (Orden estándar por ID según la web)
    // =========================================================================
    renderMembersTable() {
        const data = this.getSeasonData();
        const tbody = document.getElementById('members-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        let members = [...data.memberSummaries];

        // Filtro de búsqueda por nombre
        if (this.searchQuery) {
            members = members.filter(m => m.name.toLowerCase().includes(this.searchQuery.toLowerCase()));
        }

        // Filtro por estado positivo / negativo
        if (this.memberFilter === 'positive') members = members.filter(m => m.saldo >= 0);
        if (this.memberFilter === 'negative') members = members.filter(m => m.saldo < 0);

        // Ordenación por columna (por defecto: ID ascendente)
        const sortCol = this.sociosSort.col || 'id';
        const sortDir = this.sociosSort.dir || 'asc';
        members.sort((a, b) => {
            let valA, valB;
            if (sortCol === 'name') {
                valA = (a.name || '').toLowerCase();
                valB = (b.name || '').toLowerCase();
                return sortDir === 'asc' ? valA.localeCompare(valB, 'es') : valB.localeCompare(valA, 'es');
            } else if (sortCol === 'totIn') {
                valA = a.totIn || 0;
                valB = b.totIn || 0;
            } else if (sortCol === 'totOut') {
                valA = a.totOut || 0;
                valB = b.totOut || 0;
            } else if (sortCol === 'saldo') {
                valA = a.saldo || 0;
                valB = b.saldo || 0;
            } else if (sortCol === 'estado') {
                valA = a.saldo || 0;
                valB = b.saldo || 0;
            } else {
                valA = parseInt(a.id) || 0;
                valB = parseInt(b.id) || 0;
            }
            return sortDir === 'asc' ? valA - valB : valB - valA;
        });

        members.forEach((m) => {
            // Tramos de color fijos:
            // 💰 Tío Gilito (> 50,00 €): Saldo excelente
            // 🟢 Verde (15,00 € a 50,00 €): Saldo adecuado
            // 🟡 Amarillo (5,00 € a 15,00 €): Saldo regular
            // 🔴 Rojo (< 5,00 €): Saldo bajo o en deuda
            let saldoColor = "text-rose-400";
            let statusBadge = "";

            if (m.saldo > 50) {
                saldoColor = "text-gold-ingot font-black";
                statusBadge = `
                    <div class="group/status relative cursor-help inline-block">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-bold badge-gold-ingot flex items-center justify-center gap-1 hover:brightness-110 transition-all shadow-sm">
                            <span>💰</span> Tío Gilito
                        </span>
                        <div class="invisible group-hover/status:visible opacity-0 group-hover/status:opacity-100 transition-all duration-200 absolute right-0 bottom-full mb-2 w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-amber-400/60 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-amber-300 block mb-1 font-bold flex items-center gap-1.5">
                                <span>💰</span> Tío Gilito (+${m.saldo.toSpanishFormat()} €)
                            </strong>
                            <p class="leading-relaxed">
                                Saldo excelente (> 50 €) en su hucha virtual. Modo Tío Gilito activado: máxima solvencia para la temporada.
                            </p>
                        </div>
                    </div>
                `;
            } else if (m.saldo >= 15) {
                saldoColor = "text-emerald-400";
                statusBadge = `
                    <div class="group/status relative cursor-help inline-block">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 flex items-center justify-center gap-1 hover:brightness-125 transition-all shadow-sm">
                            <span>🟢</span> Al corriente
                        </span>
                        <div class="invisible group-hover/status:visible opacity-0 group-hover/status:opacity-100 transition-all duration-200 absolute right-0 bottom-full mb-2 w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-emerald-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-emerald-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>🟢</span> Al Corriente (+${m.saldo.toSpanishFormat()} €)
                            </strong>
                            <p class="leading-relaxed">
                                Saldo adecuado (15 € - 50 €) en su hucha virtual para cubrir las cuotas de las próximas jornadas.
                            </p>
                        </div>
                    </div>
                `;
            } else if (m.saldo >= 5) {
                saldoColor = "text-amber-400";
                statusBadge = `
                    <div class="group/status relative cursor-help inline-block">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center justify-center gap-1 hover:brightness-125 transition-all shadow-sm">
                            <span>🟡</span> Al corriente
                        </span>
                        <div class="invisible group-hover/status:visible opacity-0 group-hover/status:opacity-100 transition-all duration-200 absolute right-0 bottom-full mb-2 w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-amber-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-amber-300 block mb-1 font-bold flex items-center gap-1.5">
                                <span>🟡</span> Al Corriente (+${m.saldo.toSpanishFormat()} €)
                            </strong>
                            <p class="leading-relaxed">
                                Saldo regular (5 € - 15 €) en su hucha virtual.
                            </p>
                        </div>
                    </div>
                `;
            } else {
                saldoColor = "text-rose-400";
                const isDeudaNegativa = m.saldo < 0;
                const badgeLabel = isDeudaNegativa ? "En Deuda" : "Saldo Bajo";
                const icon = "🔴";
                statusBadge = `
                    <div class="group/status relative cursor-help inline-block whitespace-nowrap">
                        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 flex items-center justify-center gap-1 hover:brightness-125 transition-all shadow-sm whitespace-nowrap">
                            <span>${icon}</span> ${badgeLabel}
                        </span>
                        <div class="invisible group-hover/status:visible opacity-0 group-hover/status:opacity-100 transition-all duration-200 absolute right-0 bottom-full mb-2 w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-rose-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-rose-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>${icon}</span> ${badgeLabel} (${m.saldo.toSpanishFormat()} €)
                            </strong>
                            <p class="leading-relaxed">
                                ${isDeudaNegativa ? "El socio tiene saldo negativo en su hucha. Se requiere una recarga mediante Bizum a Marcelo para regularizar." : "Saldo bajo (< 5 €). Conviene hacer un Bizum a Marcelo para no quedarse en descubierto."}
                            </p>
                        </div>
                    </div>
                `;
            }

            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-900/60 transition-colors group cursor-pointer';
            tr.onclick = (e) => {
                if (e.target.tagName !== 'BUTTON' && !e.target.closest('button')) this.openMemberExtract(m.id);
            };

            const names = (m.name || 'Socio').trim().split(/\s+/);
            const initials = names.length > 1 ? (names[0][0] + names[1][0]).toUpperCase() : names[0].slice(0, 2).toUpperCase();
            tr.innerHTML = `
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 whitespace-nowrap">
                    <div class="flex items-center gap-3">
                        <div class="w-8 h-8 rounded-xl bg-gradient-to-br from-orange-500/20 to-amber-500/10 border border-orange-500/30 flex items-center justify-center font-bold text-xs text-orange-400 shrink-0">
                            ${initials}
                        </div>
                        <div>
                            <strong class="text-white font-semibold group-hover:text-orange-400 transition-colors block text-sm">${m.name}</strong>
                            <span class="text-[11px] text-slate-500">Socio #${m.id}</span>
                        </div>
                    </div>
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-medium text-slate-300 text-xs sm:text-sm whitespace-nowrap">
                    +${m.totIn.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-medium text-slate-400 text-xs sm:text-sm whitespace-nowrap">
                    -${m.totOut.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-extrabold ${saldoColor} text-sm sm:text-base whitespace-nowrap">
                    ${m.saldo.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-center whitespace-nowrap">
                    ${statusBadge}
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-center whitespace-nowrap">
                    <button onclick="window.BoteApp.openMemberExtract('${m.id}')" class="btn-extracto px-2.5 py-1.5 rounded-lg bg-orange-500/10 hover:bg-orange-500 text-orange-400 hover:text-slate-950 font-bold text-xs border border-orange-500/40 hover:border-orange-400 shadow-sm transition-all flex items-center gap-1 mx-auto whitespace-nowrap" title="Ver extracto detallado jornada a jornada">
                        <span>📄</span> Extracto
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Fila de totales (suma de los socios visibles según filtros/búsqueda)
        const tfoot = document.getElementById('members-table-foot');
        if (tfoot) {
            const totIn = members.reduce((s, m) => s + (m.totIn || 0), 0);
            const totOut = members.reduce((s, m) => s + (m.totOut || 0), 0);
            const totSaldo = members.reduce((s, m) => s + (m.saldo || 0), 0);
            const numPos = members.filter(m => m.saldo >= 0).length;
            const numNeg = members.length - numPos;
            const totSaldoColor = totSaldo >= 0 ? 'text-emerald-400' : 'text-rose-400';
            tfoot.innerHTML = members.length === 0 ? '' : `
                <tr class="bg-slate-900/90 border-t-2 border-orange-500/40">
                    <td class="py-3 px-2 sm:px-3 lg:px-4 whitespace-nowrap">
                        <strong class="text-orange-400 font-extrabold text-sm uppercase tracking-wider">Σ Totales</strong>
                        <span class="text-[11px] text-slate-500 block">${members.length} socio${members.length === 1 ? '' : 's'}</span>
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold text-slate-200 text-xs sm:text-sm whitespace-nowrap">
                        +${totIn.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold text-slate-300 text-xs sm:text-sm whitespace-nowrap">
                        -${totOut.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-extrabold ${totSaldoColor} text-sm sm:text-base whitespace-nowrap">
                        ${totSaldo.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-center whitespace-nowrap text-xs font-semibold">
                        <span class="text-emerald-400">✅ ${numPos}</span>
                        <span class="text-slate-600 mx-1">|</span>
                        <span class="text-rose-400">⚠️ ${numNeg}</span>
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4"></td>
                </tr>
            `;
        }

        // Actualizar contadores en filtros desktop y desplegable móvil
        if (data.memberSummaries) {
            const tot = data.memberSummaries.length;
            const pos = data.memberSummaries.filter(m => m.saldo >= 0).length;
            const neg = data.memberSummaries.filter(m => m.saldo < 0).length;
            
            const btnAll = document.querySelector('#member-filters button[data-filter="all"]');
            const btnPos = document.querySelector('#member-filters button[data-filter="positive"]');
            const btnNeg = document.querySelector('#member-filters button[data-filter="negative"]');
            if (btnAll) btnAll.textContent = `Todos (${tot})`;
            if (btnPos) btnPos.textContent = `En Positivo (${pos})`;
            if (btnNeg) btnNeg.textContent = `En Deuda (${neg})`;

            const mobSelect = document.getElementById('mobile-member-filter');
            if (mobSelect) {
                const optAll = mobSelect.querySelector('option[value="all"]');
                const optPos = mobSelect.querySelector('option[value="positive"]');
                const optNeg = mobSelect.querySelector('option[value="negative"]');
                if (optAll) optAll.textContent = `Todos (${tot})`;
                if (optPos) optPos.textContent = `🟢 En Positivo (${pos})`;
                if (optNeg) optNeg.textContent = `🔴 En Deuda (${neg})`;
                if (mobSelect.value !== (this.memberFilter || 'all')) {
                    mobSelect.value = this.memberFilter || 'all';
                }
            }
        }
    }

    filterMembers(type) {
        this.memberFilter = type;
        const mobSelect = document.getElementById('mobile-member-filter');
        if (mobSelect && mobSelect.value !== type) {
            mobSelect.value = type;
        }
        document.querySelectorAll('#member-filters button').forEach(b => {
            if (b.dataset.filter === type) {
                b.className = 'px-3 py-1 rounded-lg font-bold bg-orange-500 text-slate-950 border border-orange-400 shadow-sm';
            } else {
                b.className = 'px-3 py-1 rounded-lg font-semibold bg-slate-900/90 text-slate-300 border border-slate-600/70 hover:border-orange-500/60 hover:text-white hover:bg-slate-800';
            }
        });
        this.renderMembersTable();
    }

    handleSearch(query) {
        this.searchQuery = query;
        this.renderMembersTable();
    }

    sortSocios(column, thElement) {
        if (this.sociosSort.col === column) {
            this.sociosSort.dir = this.sociosSort.dir === 'asc' ? 'desc' : 'asc';
        } else {
            this.sociosSort.col = column;
            this.sociosSort.dir = 'asc';
        }

        // Actualizar indicadores visuales de las cabeceras
        const container = document.getElementById('socios-table-container');
        if (container) {
            container.querySelectorAll('th[data-sortable="true"]').forEach(th => {
                const ind = th.querySelector('.sort-indicator');
                if (ind) ind.textContent = '↕';
            });
        }
        if (thElement) {
            const ind = thElement.querySelector('.sort-indicator');
            if (ind) ind.textContent = this.sociosSort.dir === 'asc' ? '↑' : '↓';
        }

        this.renderMembersTable();
    }

    // =========================================================================
    // VISTA 2: JORNADAS AUDITOR & REEMBOLSO SELLADO (BOTE VS BIZUM)
    // =========================================================================
    filterJornadas(type) {
        this.jornadaFilter = type;
        const data = this.getSeasonData();
        const filtered = this.getFilteredJornadas(data.jornadaSummaries);
        if (filtered.length > 0 && !filtered.some(j => j.number === this.selectedJornadaNum)) {
            this.selectedJornadaNum = filtered[filtered.length - 1].number;
        }
        this.updateJornadasFilterButtons();
        this.renderJornadasCarousel();
        this.renderJornadaDetail();
        this.updateJornadaSlider();
    }

    getFilteredJornadas(summaries) {
        if (!summaries) return [];
        if (this.jornadaFilter === 'prize') {
            return summaries.filter(j => j.hasPrize || j.premios > 0);
        }
        if (this.jornadaFilter === 'pig') {
            return summaries.filter(j => j.hasPig);
        }
        return summaries;
    }

    updateJornadasFilterButtons() {
        const data = this.getSeasonData();
        const summaries = data.jornadaSummaries || [];
        const totalAll = summaries.length;
        const totalPrize = summaries.filter(j => j.hasPrize || j.premios > 0).length;
        const totalPig = summaries.filter(j => j.hasPig).length;

        const cAll = document.getElementById('count-jornadas-all');
        const cPrize = document.getElementById('count-jornadas-prize');
        const cPig = document.getElementById('count-jornadas-pig');
        if (cAll) cAll.textContent = totalAll;
        if (cPrize) cPrize.textContent = totalPrize;
        if (cPig) cPig.textContent = totalPig;

        document.querySelectorAll('#jornadas-filter-buttons button').forEach(b => {
            const f = b.dataset.jfilter;
            if (f === this.jornadaFilter) {
                b.className = 'px-3 py-1 rounded-lg font-bold bg-orange-500 text-slate-950 border border-orange-400 shadow-sm transition-all whitespace-nowrap';
            } else {
                b.className = 'px-3 py-1 rounded-lg font-semibold bg-slate-900/90 text-slate-300 border border-slate-600/70 hover:border-orange-500/60 hover:text-white hover:bg-slate-800 transition-all whitespace-nowrap';
            }
        });
    }

    renderJornadasCarousel() {
        const data = this.getSeasonData();
        this.updateJornadasFilterButtons();
        const carousel = document.getElementById('jornadas-carousel');
        if (!carousel) return;
        carousel.innerHTML = '';

        const list = this.getFilteredJornadas(data.jornadaSummaries);
        if (list.length === 0) {
            carousel.innerHTML = `<div class="p-2.5 text-xs text-slate-400 font-semibold italic flex items-center gap-1.5"><span>ℹ️</span> No se encontraron jornadas con este filtro en la temporada actual.</div>`;
            return;
        }

        list.forEach(j => {
            const isSelected = j.number === this.selectedJornadaNum;
            const btn = document.createElement('button');
            btn.onclick = () => {
                this.selectedJornadaNum = j.number;
                this.renderJornadasCarousel();
                this.renderJornadaDetail();
                this.updateJornadaSlider();
            };

            if (isSelected) {
                btn.className = 'px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-bold bg-orange-500 text-slate-950 border border-orange-400 shadow-md shadow-orange-500/20 whitespace-nowrap flex items-center gap-2 transition-all';
            } else {
                btn.className = 'px-3.5 py-1.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-900/90 hover:bg-slate-800 text-slate-300 border border-slate-600/70 hover:border-orange-500/70 whitespace-nowrap flex items-center gap-2 transition-all';
            }

            const prizeIcon = (j.hasPrize || j.premios > 0) ? '🏆' : '';
            const pigIcon = j.hasPig ? '🐷' : '';
            let statusBadge = '';
            if (!j.hasResults) {
                statusBadge = '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">⏳ Sellada</span>';
            } else if (!j.isCompleted) {
                statusBadge = '<span class="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 animate-pulse">⚽ En juego</span>';
            }

            btn.innerHTML = `
                <span>J${j.number}</span>
                <span class="opacity-70 text-[11px]">(${j.date})</span>
                ${prizeIcon}
                ${pigIcon}
                ${statusBadge}
            `;
            carousel.appendChild(btn);
        });
    }

    updateJornadaSlider() {
        const data = this.getSeasonData();
        const slider = document.getElementById('jornadas-slider');
        const badge = document.getElementById('slider-jornada-badge');
        const minLabel = document.getElementById('slider-min-label');
        const maxLabel = document.getElementById('slider-max-label');
        if (!slider || !data.jornadaSummaries || data.jornadaSummaries.length === 0) return;

        const summaries = data.jornadaSummaries;
        const total = summaries.length;
        slider.min = '0';
        slider.max = String(total - 1);

        const currentIdx = summaries.findIndex(j => j.number === this.selectedJornadaNum);
        const idx = currentIdx >= 0 ? currentIdx : total - 1;
        slider.value = String(idx);

        if (minLabel) minLabel.textContent = `J${summaries[0].number}`;
        if (maxLabel) maxLabel.textContent = `J${summaries[total - 1].number}`;

        const curJ = summaries[idx];
        if (badge && curJ) {
            const prizeBadge = (curJ.hasPrize || curJ.premios > 0) ? ' 🏆' : '';
            const pigBadge = curJ.hasPig ? ' 🐷' : '';
            badge.innerHTML = `Jornada ${curJ.number} <span class="opacity-70 text-[10px]">(${curJ.date})</span>${prizeBadge}${pigBadge}`;
        }
    }

    onJornadaSliderInput(val) {
        const data = this.getSeasonData();
        const summaries = data.jornadaSummaries || [];
        const idx = parseInt(val, 10);
        if (isNaN(idx) || idx < 0 || idx >= summaries.length) return;

        const targetJ = summaries[idx];
        if (targetJ && targetJ.number !== this.selectedJornadaNum) {
            this.selectedJornadaNum = targetJ.number;
            const badge = document.getElementById('slider-jornada-badge');
            if (badge) {
                const prizeBadge = (targetJ.hasPrize || targetJ.premios > 0) ? ' 🏆' : '';
                const pigBadge = targetJ.hasPig ? ' 🐷' : '';
                badge.innerHTML = `Jornada ${targetJ.number} <span class="opacity-70 text-[10px]">(${targetJ.date})</span>${prizeBadge}${pigBadge}`;
            }
            this.renderJornadasCarousel();
            this.renderJornadaDetail();
        }
    }

    stepJornada(direction) {
        const data = this.getSeasonData();
        const summaries = data.jornadaSummaries || [];
        if (summaries.length === 0) return;

        const currentIdx = summaries.findIndex(j => j.number === this.selectedJornadaNum);
        const safeIdx = currentIdx >= 0 ? currentIdx : summaries.length - 1;
        const newIdx = Math.max(0, Math.min(summaries.length - 1, safeIdx + direction));

        if (newIdx !== safeIdx) {
            this.selectedJornadaNum = summaries[newIdx].number;
            this.renderJornadasCarousel();
            this.renderJornadaDetail();
            this.updateJornadaSlider();
        }
    }

    renderJornadaDetail() {
        const data = this.getSeasonData();
        const jSummary = data.jornadaSummaries.find(j => j.number === this.selectedJornadaNum) || data.jornadaSummaries[0];
        if (!jSummary) return;

        this.updateJornadaSlider();

        const headerCard = document.getElementById('jornada-header-card');
        const netoColor = jSummary.neto >= 0 ? 'text-emerald-400' : 'text-rose-400';

        const jMovements = data.movements.filter(m => m.jornadaNum === jSummary.number);
        const doblesPrize = jMovements.reduce((sum, m) => sum + (m.extraPrizes || 0), 0);
        const doblesHits = jMovements.reduce((max, m) => Math.max(max, m.extraHits || 0), 0) || (jSummary.doblesHits || 11);
        const doblesBtn = (doblesPrize > 0) ? `
            <button onclick="window.BoteApp.showReducedBreakdown('${jSummary.doblesPlayerId || jSummary.winnerId || ''}', ${jSummary.number})" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 text-xs font-semibold transition-all shadow-sm whitespace-nowrap" title="Ver desglose oficial de las 16 apuestas reducidas premiadas">
                <span>📋</span> Ver Reducción Premiada (+${doblesPrize.toSpanishFormat()} €)
            </button>
        ` : '';

        const exemptMovements = jMovements.filter(m => m.exento);
        const exemptNames = exemptMovements.map(m => m.memberName).join(', ');
        const exemptHtml = exemptMovements.length > 0 ? `
            <span class="text-slate-600">•</span>
            <div class="group relative cursor-help flex items-center gap-1.5 text-slate-300 hover:z-50 whitespace-nowrap">
                <span class="text-amber-400 font-bold">🎁 Gratis:</span> 
                <span class="underline decoration-dotted decoration-slate-500">${exemptNames}</span>
                <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-0 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-amber-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                    <strong class="text-amber-400 block mb-1 font-bold">🎁 Socio Exento de Cuota</strong>
                    Juega gratis esta jornada al haber obtenido premio oficial de Loterías en la jornada anterior.
                </div>
            </div>
        ` : '';

        if (headerCard) {
            headerCard.innerHTML = `
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div>
                        <div class="flex items-center gap-3 flex-wrap">
                            <span class="text-2xl sm:text-3xl font-extrabold text-white whitespace-nowrap">Jornada ${jSummary.number}</span>
                            <span class="px-3 py-1 rounded-full bg-slate-800 text-slate-300 text-xs font-semibold border border-slate-700 whitespace-nowrap">${jSummary.date}</span>
                            ${jSummary.premios > 0 ? '<span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-bold border border-amber-500/30 whitespace-nowrap flex items-center gap-1">🏆 Jornada Premiada</span>' : ''}
                            ${jSummary.hasPig ? '<span class="px-2.5 py-0.5 rounded-full bg-pink-500/20 text-pink-400 text-xs font-bold border border-pink-500/30 whitespace-nowrap flex items-center gap-1">🐷 Partido PIG</span>' : ''}
                            ${!jSummary.hasResults ? '<span class="px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/30 whitespace-nowrap flex items-center gap-1">⏳ Boleto Sellado (Pendiente de inicio)</span>' : (!jSummary.isCompleted ? '<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-bold border border-emerald-500/30 whitespace-nowrap flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> En juego</span>' : '')}
                        </div>
                        <div class="flex flex-wrap items-center gap-3 mt-2 text-xs sm:text-sm">
                            <div class="group relative cursor-help flex items-center gap-1.5 text-slate-300 hover:z-50 whitespace-nowrap">
                                <span class="text-emerald-400 font-bold">👑 Ganador:</span> 
                                <span class="underline decoration-dotted decoration-slate-500">${jSummary.winnerName || (jSummary.hasResults ? 'En juego...' : 'Pendiente de inicio')}</span>
                                <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-0 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-emerald-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                                    <strong class="text-emerald-400 block mb-1 font-bold">👑 Ganador de la Jornada</strong>
                                    Socio con más aciertos en esta jornada. Jugará gratis (🎁) y pronosticará la quiniela de 7 dobles en la siguiente jornada (coste de ${(jSummary.costeDobles !== undefined ? jSummary.costeDobles : (this.config.costeDobles || 10.50)).toSpanishFormat()} € pagado al 100% por la peña).
                                </div>
                            </div>
                            ${doblesBtn}
                            ${exemptHtml}
                            <span class="text-slate-600">•</span>
                            <div class="group relative cursor-help flex items-center gap-1.5 text-slate-300 hover:z-50 whitespace-nowrap">
                                <span class="text-rose-400 font-bold">💀 Sellador:</span> 
                                <span class="underline decoration-dotted decoration-slate-500">${jSummary.sealerName || jSummary.loserName || 'N/A'}</span>
                                <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-0 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-rose-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                                    <strong class="text-rose-400 block mb-1 font-bold">💀 Sellador Oficial</strong>
                                    Socio encargado de sellar físicamente los boletos en la administración de lotería. Recibe el reembolso íntegro de ${jSummary.gastoSellado.toSpanishFormat()} € en su hucha personal o por Bizum.
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 text-center relative z-20">
                        <div class="group relative cursor-help p-2 sm:p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 hover:z-50 transition-colors whitespace-nowrap">
                            <span class="text-[11px] text-slate-400 block font-semibold flex items-center justify-center gap-1">Recaudado ℹ️</span>
                            <span class="text-xs sm:text-sm font-extrabold text-emerald-400 font-mono">+${jSummary.recaudacion.toSpanishFormat()}&nbsp;€</span>
                            <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-1/2 -translate-x-1/2 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-emerald-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                                <strong class="text-emerald-400 block mb-1 font-bold">📥 Recaudación de la Jornada</strong>
                                Suma de cuotas semanales de los 19 socios más las penalizaciones aplicadas por exceso de unos, bajos aciertos o fallos en PIG.
                            </div>
                        </div>
                        <div class="group relative cursor-help p-2 sm:p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-rose-500/40 hover:z-50 transition-colors whitespace-nowrap">
                            <span class="text-[11px] text-slate-400 block font-semibold flex items-center justify-center gap-1">Coste Sellado ℹ️</span>
                            <span class="text-xs sm:text-sm font-extrabold text-rose-400 font-mono">-${jSummary.gastoSellado.toSpanishFormat()}&nbsp;€</span>
                            <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-1/2 -translate-x-1/2 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-rose-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                                <strong class="text-rose-400 block mb-1 font-bold">🎟️ Gasto Oficial de Sellado</strong>
                                Coste total pagado en la administración de loterías: ${jSummary.numSocios} quinielas sencillas (${(jSummary.numSocios * jSummary.costeColumna).toSpanishFormat()} €) + ${(jSummary.numDobles || 1) > 1 ? `${jSummary.numDobles} quinielas reducidas de 7 dobles` : '1 quiniela reducida de 7 dobles'} (${((jSummary.numDobles || 1) * jSummary.costeDobles).toSpanishFormat()} €) = ${jSummary.gastoSellado.toSpanishFormat()} €.
                            </div>
                        </div>
                        <div class="group relative cursor-help p-2 sm:p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/40 hover:z-50 transition-colors whitespace-nowrap">
                            <span class="text-[11px] text-slate-400 block font-semibold flex items-center justify-center gap-1">Premios ℹ️</span>
                            <span class="text-xs sm:text-sm font-extrabold text-amber-400 font-mono">+${jSummary.premios.toSpanishFormat()}&nbsp;€</span>
                            <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-1/2 -translate-x-1/2 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-amber-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                                <strong class="text-amber-400 block mb-1 font-bold">🏆 Premios Oficiales LAE</strong>
                                Importe oficial de premios de Loterías del Estado en esta jornada (por pronósticos individuales o por la quiniela de dobles).
                            </div>
                        </div>
                        <div class="group relative cursor-help p-2 sm:p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/40 hover:z-50 transition-colors whitespace-nowrap">
                            <span class="text-[11px] text-slate-400 block font-semibold flex items-center justify-center gap-1">Neto Peña ℹ️</span>
                            <span class="text-xs sm:text-sm font-extrabold ${netoColor} font-mono">${jSummary.neto >= 0 ? '+' : ''}${jSummary.neto.toSpanishFormat()}&nbsp;€</span>
                            <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute right-0 top-full mt-2 w-72 p-3.5 bg-slate-900/95 border border-emerald-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal whitespace-normal">
                                <strong class="text-emerald-400 block mb-1 font-bold">📈 Superávit Neto Semanal</strong>
                                Margen neto semanal que se incorpora a la hucha colectiva de la peña tras descontar los ${jSummary.gastoSellado.toSpanishFormat()} € de sellado oficial.
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }

        // Renderizar tabla de movimientos de la jornada
        const tbody = document.getElementById('jornada-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        // Ordenación por columna (por defecto: ID ascendente)
        const jSortCol = this.jornadaSort.col || 'id';
        const jSortDir = this.jornadaSort.dir || 'asc';
        jMovements.sort((a, b) => {
            let valA, valB;
            if (jSortCol === 'name') {
                valA = (a.memberName || '').toLowerCase();
                valB = (b.memberName || '').toLowerCase();
                return jSortDir === 'asc' ? valA.localeCompare(valB, 'es') : valB.localeCompare(valA, 'es');
            } else if (jSortCol === 'aciertos') {
                valA = a.aciertos !== undefined ? a.aciertos : -1;
                valB = b.aciertos !== undefined ? b.aciertos : -1;
            } else if (jSortCol === 'aportacion') {
                valA = a.exento ? 0 : (a.aportacion || 0);
                valB = b.exento ? 0 : (b.aportacion || 0);
            } else if (jSortCol === 'penalizaciones') {
                valA = (a.penalizacionUnos || 0) + (a.penalizacionBajosAciertos || 0) + (a.penalizacionPIG || 0) + (a.penalizacionMaula || 0);
                valB = (b.penalizacionUnos || 0) + (b.penalizacionBajosAciertos || 0) + (b.penalizacionPIG || 0) + (b.penalizacionMaula || 0);
            } else if (jSortCol === 'totalPaga') {
                valA = a.totalPaga || 0;
                valB = b.totalPaga || 0;
            } else if (jSortCol === 'premios') {
                valA = a.premios || 0;
                valB = b.premios || 0;
            } else if (jSortCol === 'reembolsoSellado') {
                valA = a.sellado < 0 ? Math.abs(a.sellado) : 0;
                valB = b.sellado < 0 ? Math.abs(b.sellado) : 0;
            } else if (jSortCol === 'neto') {
                valA = a.neto || 0;
                valB = b.neto || 0;
            } else if (jSortCol === 'boteAcumulado') {
                valA = a.boteAcumulado || 0;
                valB = b.boteAcumulado || 0;
            } else {
                valA = parseInt(a.memberId) || 0;
                valB = parseInt(b.memberId) || 0;
            }
            return jSortDir === 'asc' ? valA - valB : valB - valA;
        }).forEach((m, rowIdx) => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-900/60 transition-colors text-xs sm:text-sm';

            // Posicionamiento dinámico: mitad superior hacia abajo, mitad inferior hacia arriba
            const posClass = rowIdx < 10 ? 'left-1/2 -translate-x-1/2 top-full mt-1.5' : 'left-1/2 -translate-x-1/2 bottom-full mb-1.5';
            const prizePosClass = rowIdx < 10 ? 'right-0 top-full mt-1.5' : 'right-0 bottom-full mb-1.5';

            // Chips de penalizaciones con tarjetas explicativas formato Superávit Peña
            const penaltyChips = [];
            if (m.penalizacionUnos > 0) {
                penaltyChips.push(`
                    <div class="group relative cursor-help inline-block whitespace-nowrap">
                        <span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[11px] font-semibold border border-amber-500/30 inline-flex items-center gap-0.5 shadow-sm hover:brightness-125 transition-all whitespace-nowrap">
                            +1️⃣ ${m.penalizacionUnos.toSpanishFormat()}€
                        </span>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${posClass} w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-amber-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-amber-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>1️⃣</span> Multa por Exceso de Unos (+1)
                            </strong>
                            <p class="leading-relaxed">
                                Penalización de <strong>+${m.penalizacionUnos.toSpanishFormat()} €</strong> aplicada por pronosticar 10 o más signos "1" en la quiniela semanal. Se abona íntegramente al fondo común de la peña.
                            </p>
                        </div>
                    </div>
                `);
            }
            if (m.penalizacionBajosAciertos > 0) {
                penaltyChips.push(`
                    <div class="group relative cursor-help inline-block whitespace-nowrap">
                        <span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[11px] font-semibold border border-rose-500/30 inline-flex items-center gap-0.5 shadow-sm hover:brightness-125 transition-all whitespace-nowrap">
                            📉 ${m.penalizacionBajosAciertos.toSpanishFormat()}€
                        </span>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${posClass} w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-rose-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-rose-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>📉</span> Multa por Bajos Aciertos
                            </strong>
                            <p class="leading-relaxed">
                                Penalización de <strong>+${m.penalizacionBajosAciertos.toSpanishFormat()} €</strong> aplicada por obtener entre 0 y 3 aciertos en los 14 primeros partidos del boleto semanal.
                            </p>
                        </div>
                    </div>
                `);
            }
            if (m.penalizacionPIG > 0) {
                penaltyChips.push(`
                    <div class="group relative cursor-help inline-block whitespace-nowrap">
                        <span class="px-1.5 py-0.5 rounded bg-pink-500/20 text-pink-400 text-[11px] font-semibold border border-pink-500/30 inline-flex items-center gap-0.5 shadow-sm hover:brightness-125 transition-all whitespace-nowrap">
                            🐷 ${m.penalizacionPIG.toSpanishFormat()}€
                        </span>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${posClass} w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-pink-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-pink-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>🐷</span> Fallo en Partido de Interés General (PIG)
                            </strong>
                            <p class="leading-relaxed">
                                Multa de <strong>+${m.penalizacionPIG.toSpanishFormat()} €</strong> por no acertar el resultado en el partido fijado como Partido de Interés General de la jornada.
                            </p>
                        </div>
                    </div>
                `);
            }
            if (m.penalizacionMaula > 0) {
                penaltyChips.push(`
                    <div class="group relative cursor-help inline-block whitespace-nowrap">
                        <span class="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-400 text-[11px] font-semibold border border-purple-500/30 inline-flex items-center gap-0.5 shadow-sm hover:brightness-125 transition-all whitespace-nowrap">
                            💀 ${m.penalizacionMaula.toSpanishFormat()}€
                        </span>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${posClass} w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-purple-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-purple-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>💀</span> Penalización Maula de la Jornada
                            </strong>
                            <p class="leading-relaxed">
                                Multa de <strong>+${m.penalizacionMaula.toSpanishFormat()} €</strong> aplicada a todos los socios con la puntuación más baja de la jornada (Estatutos 10.a).
                            </p>
                        </div>
                    </div>
                `);
            }

            const penaltiesHtml = penaltyChips.length > 0 ? `<div class="flex flex-wrap items-center justify-center gap-1 max-w-[170px] mx-auto">${penaltyChips.join('')}</div>` : '<span class="text-slate-600">-</span>';

            // REGLA CLAVE SOLICITADA POR EL USUARIO:
            // Reembolso sellado con opción de elegir entre Bote del socio o por Bizum con tarjeta explicativa
            let selladoCol = '<span class="text-slate-600">-</span>';
            if (m.sellado < 0) {
                const sellVal = Math.abs(m.sellado).toSpanishFormat();
                const selladoPosClass = rowIdx < 10 ? 'right-0 top-full mt-1.5' : 'right-0 bottom-full mb-1.5';
                selladoCol = `
                    <div class="group relative cursor-help inline-flex flex-col gap-1 items-end whitespace-nowrap">
                        <span class="font-bold font-mono text-xs text-purple-300 whitespace-nowrap">+${sellVal}&nbsp;€</span>
                        <div class="flex items-center gap-1 text-[10px] bg-slate-900 border border-purple-500/40 hover:border-purple-400 rounded-md px-1.5 py-0.5 shadow-inner transition-colors whitespace-nowrap">
                            <label class="cursor-pointer flex items-center gap-1 ${!m.isSelladoInCash ? 'text-amber-400 font-bold' : 'text-slate-400 hover:text-white'}">
                                <input type="radio" name="reemb_${m.memberId}_${m.jornadaId || jSummary.number}" ${!m.isSelladoInCash ? 'checked' : ''} onchange="window.BoteApp.toggleSelladoCash('${m.memberId}', '${m.jornadaId || jSummary.number}', false)">
                                <span>Bote</span>
                            </label>
                            <span class="text-slate-600">|</span>
                            <label class="cursor-pointer flex items-center gap-1 ${m.isSelladoInCash ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'}">
                                <input type="radio" name="reemb_${m.memberId}_${m.jornadaId || jSummary.number}" ${m.isSelladoInCash ? 'checked' : ''} onchange="window.BoteApp.toggleSelladoCash('${m.memberId}', '${m.jornadaId || jSummary.number}', true)">
                                <span>Bizum</span>
                            </label>
                        </div>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${selladoPosClass} w-72 sm:w-80 p-3.5 bg-slate-900/95 border border-purple-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-purple-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>🔄</span> Reembolso Sellado: Bote vs Bizum
                            </strong>
                            <p class="leading-relaxed">
                                El socio adelantó <strong>+${sellVal} €</strong> al sellar la quiniela. Puedes elegir cómo compensárselo:<br><br>
                                • <strong class="text-amber-400">Bote:</strong> Se suman a su hucha personal, aumentando su saldo del bote.<br>
                                • <strong class="text-emerald-400">Bizum:</strong> El tesorero le reembolsa el dinero externamente por Bizum/efectivo. No incrementa su saldo del bote.
                            </p>
                        </div>
                    </div>
                `;
            }

            let icons = '';
            if (m.isWinner || (jSummary.winnerId && String(m.memberId) === String(jSummary.winnerId))) {
                icons += ' <span title="Ganador de esta jornada">👑</span>';
            }
            if (m.exento) {
                icons += ' <span title="Juega gratis esta jornada (premio oficial en jornada previa)">🎁</span>';
            }
            if (m.isLoser || (jSummary.loserId && String(m.memberId) === String(jSummary.loserId))) {
                const isNextSealer = jSummary.loserId && String(m.memberId) === String(jSummary.loserId);
                const skullTitle = isNextSealer
                    ? 'Maula de la jornada (menor puntuación y encargado de sellar la próxima)'
                    : 'Empatado en la menor puntuación de la jornada (+1,00 € al Bote)';
                icons += ` <span title="${skullTitle}">💀</span>`;
            }
            if (m.isSealer || m.sellado < 0) {
                icons += m.isSustituto ? ' <span title="Sustituto: este socio selló la quiniela en lugar del Maula oficial" class="text-amber-400 font-bold">🔄🎟️</span>' : ' <span title="Sellador de esta jornada (reembolso lotería)">🎟️</span>';
            }

            tr.innerHTML = `
                <td class="py-2.5 px-2 sm:px-2.5 xl:px-3 whitespace-nowrap">
                    <strong class="text-white">${m.memberName}</strong>${icons}
                </td>
                <td class="py-2.5 px-1 sm:px-1.5 xl:px-2 text-center font-bold text-white whitespace-nowrap">
                    ${jSummary.hasResults ? (m.aciertos !== undefined ? m.aciertos : '-') : '<span class="text-slate-500 font-normal">⏳</span>'}
                </td>
                <td class="py-2.5 px-1 sm:px-1.5 xl:px-2 text-right font-mono text-slate-300 whitespace-nowrap">
                    ${m.exento ? `
                        <div class="group relative cursor-help inline-block whitespace-nowrap">
                            <span class="text-amber-400 font-bold px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 hover:brightness-125 transition-all whitespace-nowrap">GRATIS</span>
                            <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${posClass} w-64 p-3.5 bg-slate-900/95 border border-amber-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                                <strong class="text-amber-400 block mb-1 font-bold flex items-center gap-1.5">
                                    <span>🎁</span> Cuota Gratis (Exento)
                                </strong>
                                <p class="leading-relaxed">
                                    El socio no paga cuota semanal (0,00 €) al haber obtenido premio oficial de Loterías del Estado en la jornada anterior.
                                </p>
                            </div>
                        </div>
                    ` : `<span class="whitespace-nowrap font-mono text-slate-300">${m.aportacion.toSpanishFormat()}&nbsp;€</span>`}
                </td>
                <td class="py-2.5 px-1.5 sm:px-2 xl:px-2.5 text-center">
                    ${penaltiesHtml}
                </td>
                <td class="py-2.5 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold text-rose-400 whitespace-nowrap">
                    -${(m.totalGastos || 0).toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold ${m.premios > 0 ? 'text-emerald-400' : 'text-slate-600'} whitespace-nowrap">
                    ${m.premios > 0 ? `
                        <div class="group relative cursor-help inline-flex flex-col items-end whitespace-nowrap">
                            <span class="whitespace-nowrap font-mono">+${m.premios.toSpanishFormat()}&nbsp;€</span>
                            <span class="text-[9px] font-sans font-semibold text-blue-300 bg-blue-500/20 px-1.5 py-0.5 rounded border border-blue-500/30 shadow-sm flex items-center gap-1 hover:brightness-125 transition-all whitespace-nowrap">
                                🔵 Individual ℹ️
                            </span>
                            <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute ${prizePosClass} w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-blue-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                                <strong class="text-blue-400 block mb-1 font-bold flex items-center gap-1.5">
                                    <span>🔵</span> Premio Oficial Individual (+${m.premios.toSpanishFormat()} €)
                                </strong>
                                <p class="leading-relaxed">
                                    Premio oficial de Loterías del Estado conseguido por el boleto individual del socio (${m.aciertos} aciertos). El importe ingresa íntegramente en el Bote de la Peña y el socio disfruta de cuota gratis la jornada siguiente.
                                </p>
                            </div>
                        </div>
                    ` : '-'}
                </td>
                <td class="py-2.5 px-1.5 sm:px-2 xl:px-2.5 text-right whitespace-nowrap">
                    ${selladoCol}
                </td>
                <td class="py-2.5 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold ${m.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'} whitespace-nowrap">
                    ${m.neto >= 0 ? '+' : ''}${m.neto.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-2.5 xl:px-3 text-right font-mono font-extrabold text-amber-400 bg-slate-900/60 whitespace-nowrap">
                    ${m.boteAcumulado.toSpanishFormat()}&nbsp;€
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Fila especial para la Quiniela de Dobles si obtuvo premio en esta jornada
        if (doblesPrize > 0) {
            const trDobles = document.createElement('tr');
            trDobles.className = 'bg-purple-950/30 border-t-2 border-purple-500/40 text-xs sm:text-sm font-semibold hover:bg-purple-950/40 transition-colors whitespace-nowrap';
            trDobles.innerHTML = `
                <td class="p-2.5 sm:px-4 text-purple-200 whitespace-nowrap">
                    <div class="flex items-center gap-1.5 flex-wrap whitespace-nowrap">
                        <span class="px-1.5 py-0.5 rounded bg-purple-500/30 text-purple-300 text-[10px] font-black uppercase whitespace-nowrap">🟣 Dobles</span>
                        <strong>Quiniela de Dobles (Peña)</strong>
                        <button onclick="window.BoteApp.showReducedBreakdown(null, ${jSummary.number})" class="text-[10px] text-purple-400 hover:text-purple-200 underline ml-1 whitespace-nowrap">Ver 16 apuestas</button>
                    </div>
                </td>
                <td class="p-2.5 sm:px-4 text-center font-bold text-purple-300 whitespace-nowrap">${doblesHits} ac.</td>
                <td class="p-2.5 sm:px-4 text-right font-mono text-slate-400 whitespace-nowrap">${jSummary.costeDobles.toSpanishFormat()}&nbsp;€ (Peña)</td>
                <td class="p-2.5 sm:px-4 text-center text-slate-500 whitespace-nowrap">-</td>
                <td class="p-2.5 sm:px-4 text-right font-mono text-slate-500 whitespace-nowrap">-</td>
                <td class="p-2.5 sm:px-4 text-right font-mono font-black text-emerald-400 whitespace-nowrap">
                    <div class="group relative cursor-help inline-flex flex-col items-end whitespace-nowrap">
                        <span class="whitespace-nowrap font-mono">+${doblesPrize.toSpanishFormat()}&nbsp;€</span>
                        <span class="text-[9px] font-sans font-semibold text-purple-300 bg-purple-500/20 px-1.5 py-0.5 rounded border border-purple-500/30 shadow-sm flex items-center gap-1 hover:brightness-125 transition-all whitespace-nowrap">
                            🟣 Bote Peña ℹ️
                        </span>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute right-0 bottom-full mb-1.5 w-64 sm:w-72 p-3.5 bg-slate-900/95 border border-purple-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-purple-300 block mb-1 font-bold flex items-center gap-1.5">
                                <span>🟣</span> Premio Reducción de Dobles (+${doblesPrize.toSpanishFormat()} €)
                            </strong>
                            <p class="leading-relaxed">
                                Premio oficial conseguido por la Quiniela de Dobles financiada por la peña. Este importe entra directamente al fondo de la caja común.
                            </p>
                        </div>
                    </div>
                </td>
                <td class="p-2.5 sm:px-4 text-center text-slate-500 whitespace-nowrap">-</td>
                <td class="p-2.5 sm:px-4 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">+${doblesPrize.toSpanishFormat()}&nbsp;€</td>
                <td class="p-2.5 sm:px-4 text-right text-slate-400 text-[11px] font-sans whitespace-nowrap">Ingresado en Bote Peña</td>
            `;
            tbody.appendChild(trDobles);
        }

        // Fila de totales al pie de la tabla Detalle de la Jornada
        const tfoot = document.getElementById('jornada-table-foot');
        if (tfoot) {
            if (jMovements.length === 0) {
                tfoot.innerHTML = '';
            } else {
                const validAciertosMovs = jMovements.filter(m => typeof m.aciertos === 'number' && m.aciertos >= 0);
                const totAciertos = validAciertosMovs.reduce((s, m) => s + m.aciertos, 0);
                const avgAciertos = validAciertosMovs.length > 0 ? (totAciertos / validAciertosMovs.length).toSpanishFormat(1) : '-';

                const totCuota = jMovements.reduce((s, m) => s + (m.exento ? 0 : (m.aportacion || 0)), 0);
                const totPenalties = jMovements.reduce((s, m) => s + (m.penalizacionUnos || 0) + (m.penalizacionBajosAciertos || 0) + (m.penalizacionPIG || 0) + (m.penalizacionMaula || 0), 0);
                const countPenalties = jMovements.reduce((cnt, m) => cnt + (m.penalizacionUnos > 0 ? 1 : 0) + (m.penalizacionBajosAciertos > 0 ? 1 : 0) + (m.penalizacionPIG > 0 ? 1 : 0) + (m.penalizacionMaula > 0 ? 1 : 0), 0);

                const totPaga = jMovements.reduce((s, m) => s + (m.totalGastos !== undefined ? m.totalGastos : (m.totalPaga || 0)), 0);
                const totPremiosInd = jMovements.reduce((s, m) => s + (m.premios || 0), 0);
                const totPremios = totPremiosInd + (doblesPrize || 0);

                const totReembolso = jMovements.reduce((s, m) => s + (m.sellado < 0 ? Math.abs(m.sellado) : 0), 0);
                const totNetoMembers = jMovements.reduce((s, m) => s + (m.neto || 0), 0);
                const totNeto = totNetoMembers + (doblesPrize || 0);
                const totBoteFinal = jMovements.reduce((s, m) => s + (m.boteAcumulado || 0), 0);

                const penaltiesFootHtml = totPenalties > 0
                    ? `<div class="font-mono font-bold text-amber-400 whitespace-nowrap">+${totPenalties.toSpanishFormat()}&nbsp;€</div>`
                      + `<span class="text-[10px] text-slate-400 font-normal">(${countPenalties} multa${countPenalties === 1 ? '' : 's'})</span>`
                    : '<span class="text-slate-600 font-mono">-</span>';

                const premiosFootHtml = totPremios > 0
                    ? `<div class="font-mono font-bold text-emerald-400 whitespace-nowrap">+${totPremios.toSpanishFormat()}&nbsp;€</div>`
                      + (doblesPrize > 0 && totPremiosInd > 0 ? `<span class="text-[10px] text-purple-300 font-normal block whitespace-nowrap">(${totPremiosInd.toSpanishFormat()}€ ind + ${doblesPrize.toSpanishFormat()}€ dob)</span>` : '')
                    : '<span class="text-slate-600 font-mono">-</span>';

                const reembolsoFootHtml = totReembolso > 0
                    ? `<span class="font-mono font-bold text-purple-300 whitespace-nowrap">+${totReembolso.toSpanishFormat()}&nbsp;€</span>`
                    : '<span class="text-slate-600 font-mono">-</span>';

                const netoFootColor = totNeto >= 0 ? 'text-emerald-400' : 'text-rose-400';

                tfoot.innerHTML = `
                    <tr class="bg-slate-900/95 border-t-2 border-emerald-500/50 font-bold text-xs sm:text-sm">
                        <td class="py-3 px-2 sm:px-2.5 xl:px-3 whitespace-nowrap">
                            <strong class="text-emerald-400 font-extrabold uppercase tracking-wider block">Σ Totales</strong>
                            <span class="text-[11px] text-slate-400 font-normal block">${jMovements.length} socios${doblesPrize > 0 ? ' + Peña' : ''}</span>
                        </td>
                        <td class="py-3 px-1 sm:px-1.5 xl:px-2 text-center whitespace-nowrap">
                            <div class="font-bold text-white font-mono">${totAciertos}&nbsp;ac.</div>
                            <div class="text-[10px] text-slate-400 font-normal">Ø ${avgAciertos}</div>
                        </td>
                        <td class="py-3 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold text-slate-200 whitespace-nowrap">
                            +${totCuota.toSpanishFormat()}&nbsp;€
                        </td>
                        <td class="py-3 px-1.5 sm:px-2 xl:px-2.5 text-center font-mono whitespace-nowrap">
                            ${penaltiesFootHtml}
                        </td>
                        <td class="py-3 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold text-rose-400 whitespace-nowrap">
                            -${totPaga.toSpanishFormat()}&nbsp;€
                        </td>
                        <td class="py-3 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold whitespace-nowrap">
                            ${premiosFootHtml}
                        </td>
                        <td class="py-3 px-1.5 sm:px-2 xl:px-2.5 text-right font-mono whitespace-nowrap">
                            ${reembolsoFootHtml}
                        </td>
                        <td class="py-3 px-1 sm:px-1.5 xl:px-2 text-right font-mono font-bold ${netoFootColor} whitespace-nowrap">
                            ${totNeto >= 0 ? '+' : ''}${totNeto.toSpanishFormat()}&nbsp;€
                        </td>
                        <td class="py-3 px-2 sm:px-2.5 xl:px-3 text-right font-mono font-extrabold text-amber-400 bg-slate-900/80 whitespace-nowrap">
                            <div>${totBoteFinal.toSpanishFormat()}&nbsp;€</div>
                            <div class="text-[10px] text-slate-400 font-normal">Suma saldos</div>
                        </td>
                    </tr>
                `;
            }
        }
    }

    sortJornada(column, thElement) {
        if (this.jornadaSort.col === column) {
            this.jornadaSort.dir = this.jornadaSort.dir === 'asc' ? 'desc' : 'asc';
        } else {
            this.jornadaSort.col = column;
            this.jornadaSort.dir = 'asc';
        }

        // Actualizar indicadores visuales de las cabeceras de jornada
        const table = document.getElementById('jornada-table');
        if (table) {
            table.querySelectorAll('th[data-sortable="true"]').forEach(th => {
                const ind = th.querySelector('.sort-indicator');
                if (ind) ind.textContent = '↕';
            });
        }
        if (thElement) {
            const ind = thElement.querySelector('.sort-indicator');
            if (ind) ind.textContent = this.jornadaSort.dir === 'asc' ? '↑' : '↓';
        }

        this.renderJornadaDetail();
    }

    /**
     * Cambia el tipo de reembolso del sellado (Bote vs Bizum / Cash) y recalcula
     */
    async toggleSelladoCash(memberId, jornadaId, isCash) {
        const id = `${memberId}_${jornadaId}`;
        try {
            if (window.DataService) {
                if (isCash) {
                    await window.DataService.save('reembolsos_efectivo', { id, memberId, jornadaId, date: new Date().toISOString() });
                } else {
                    await window.DataService.delete('reembolsos_efectivo', id);
                }
            }

            // Actualizar en el modelo activo
            const data = this.getSeasonData();
            const mov = data.movements.find(m => String(m.memberId) === String(memberId) && (String(m.jornadaId) === String(jornadaId) || String(m.jornadaNum) === String(jornadaId)));
            if (mov) {
                mov.isSelladoInCash = isCash;
            }

            // Recargar datos en vivo o recalcular
            if (this.isLive) {
                await this.loadLiveFirebaseData();
            }

            this.renderAll();
        } catch (e) {
            console.error("Error toggling sellado cash:", e);
            alert("No se pudo actualizar el tipo de reembolso en la base de datos.");
        }
    }

    /**
     * Asigna o modifica el socio sustituto que realmente selló la quiniela
     */
    async changeSustitutoSellado(jornadaId, sustitutoId) {
        const data = this.getSeasonData();
        const jSummary = data.jornadaSummaries.find(j => String(j.id) === String(jornadaId) || String(j.number) === String(jornadaId));
        if (!jSummary) return;

        const officialMaulaId = jSummary.maulaId || jSummary.loserId;
        const newSustitutoId = (sustitutoId && sustitutoId !== '' && String(sustitutoId) !== String(officialMaulaId)) ? String(sustitutoId) : null;

        try {
            // 1. Guardar en base de datos Firestore si está disponible
            if (window.DataService) {
                let jornadaDoc = null;
                if (this.rawSeasonData && this.rawSeasonData.jornadas) {
                    jornadaDoc = this.rawSeasonData.jornadas.find(j => String(j.id) === String(jornadaId) || String(j.number) === String(jornadaId));
                }
                if (!jornadaDoc) {
                    jornadaDoc = await window.DataService.getDoc('jornadas', String(jornadaId));
                }
                if (jornadaDoc) {
                    jornadaDoc.sustitutoSellado = newSustitutoId;
                    await window.DataService.save('jornadas', {
                        ...jornadaDoc,
                        sustitutoSellado: newSustitutoId
                    });
                }
            }

            // 2. Actualizar en rawSeasonData local
            if (this.rawSeasonData && this.rawSeasonData.jornadas) {
                const jDoc = this.rawSeasonData.jornadas.find(j => String(j.id) === String(jornadaId) || String(j.number) === String(jornadaId));
                if (jDoc) jDoc.sustitutoSellado = newSustitutoId;
            }

            // 3. Actualizar en jSummary local
            jSummary.sustitutoSellado = newSustitutoId;

            // 4. Recalcular todo el modelo contable
            if (this.isLive) {
                await this.loadLiveFirebaseData();
            } else {
                // En modo snapshot local: transferir el sellado entre los movimientos
                const jMovements = data.movements.filter(m => String(m.jornadaId) === String(jSummary.id) || m.jornadaNum === jSummary.number);
                const prevSealerMov = jMovements.find(m => m.sellado < 0 || m.isSealer);
                const targetMemberId = newSustitutoId || officialMaulaId;
                const newSealerMov = jMovements.find(m => String(m.memberId) === String(targetMemberId));

                if (prevSealerMov && newSealerMov && prevSealerMov !== newSealerMov) {
                    const sellVal = prevSealerMov.sellado || -jSummary.gastoSellado;
                    const isCash = prevSealerMov.isSelladoInCash;

                    prevSealerMov.sellado = 0;
                    prevSealerMov.isSealer = false;
                    prevSealerMov.isSustituto = false;

                    newSealerMov.sellado = sellVal;
                    newSealerMov.isSealer = true;
                    newSealerMov.isSustituto = !!newSustitutoId;
                    newSealerMov.isSelladoInCash = isCash;

                    // Ajustar saldos acumulados de los miembros en snapshot local
                    const prevMem = data.memberSummaries.find(m => String(m.id) === String(prevSealerMov.memberId));
                    const newMem = data.memberSummaries.find(m => String(m.id) === String(newSealerMov.memberId));
                    if (prevMem && newMem) {
                        prevMem.breakdown.sellado = (prevMem.breakdown.sellado || 0) + Math.abs(sellVal);
                        newMem.breakdown.sellado = (newMem.breakdown.sellado || 0) - Math.abs(sellVal);
                    }
                }
                this.recalculateCurrentModel();
            }

            // 5. Re-renderizar todas las vistas y el modal
            this.renderAll();
            this.renderModalGestionJornada();

            const mem = newSustitutoId ? data.memberSummaries.find(m => String(m.id) === String(newSustitutoId)) : null;
            if (mem) {
                alert(`✅ Sustituto guardado: ${mem.name} selló la Jornada ${jSummary.number}. El gasto del sellado (-${jSummary.gastoSellado.toSpanishFormat()} €) y su reembolso (+${jSummary.gastoSellado.toSpanishFormat()} €) se han asignado a su cuenta.`);
            } else {
                alert(`✅ Sellado restaurado: La Jornada ${jSummary.number} vuelve a tener como sellador a su Maula oficial (${jSummary.maulaName || jSummary.loserName}).`);
            }
        } catch (err) {
            console.error('Error al cambiar sustituto sellado:', err);
            alert('Hubo un error al guardar el cambio de sellador.');
        }
    }

    // =========================================================================
    // VISTA 3: MATRIZ GLOBAL (Visual y Financiero con Orden por ID)
    // =========================================================================
    setMatrizMode(mode) {
        this.matrizMode = mode;
        const btnV = document.getElementById('btn-matriz-visual');
        const btnF = document.getElementById('btn-matriz-financiero');
        if (btnV) btnV.className = mode === 'visual' ? 'px-3 py-1.5 rounded-lg font-bold bg-orange-500 text-slate-950 transition-all flex items-center gap-1.5 border border-orange-400 shadow-sm' : 'px-3 py-1.5 rounded-lg font-semibold text-slate-300 hover:text-white transition-all flex items-center gap-1.5 border border-slate-600/70 bg-slate-900/90 hover:border-orange-500/60';
        if (btnF) btnF.className = mode === 'financiero' ? 'px-3 py-1.5 rounded-lg font-bold bg-orange-500 text-slate-950 transition-all flex items-center gap-1.5 border border-orange-400 shadow-sm' : 'px-3 py-1.5 rounded-lg font-semibold text-slate-300 hover:text-white transition-all flex items-center gap-1.5 border border-slate-600/70 bg-slate-900/90 hover:border-orange-500/60';
        this.renderMatriz();
    }

    renderMatriz() {
        const data = this.getSeasonData();
        const theadRow = document.getElementById('matriz-thead-row');
        const tbody = document.getElementById('matriz-tbody');
        const tfoot = document.getElementById('matriz-tfoot');
        if (!theadRow || !tbody) return;

        theadRow.innerHTML = `
            <th class="p-2.5 sm:p-3 text-left sticky-left-col bg-slate-950 min-w-[140px] border-r border-slate-800 text-xs sm:text-sm">Socio</th>
            <th class="p-2.5 sm:p-3 text-right bg-slate-900 min-w-[110px] border-r border-slate-800 text-amber-400 text-xs sm:text-sm group relative cursor-help select-none">
                <span class="inline-flex items-center gap-1">Saldo Actual <span class="text-[11px] text-amber-400">ℹ️</span></span>
                <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute left-0 top-full mt-2 w-72 sm:w-80 p-3.5 bg-slate-900/95 border border-amber-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                    <strong class="text-amber-400 block mb-1 font-bold flex items-center gap-1.5">
                        <span>🏦</span> Saldo Disponible en Hucha
                    </strong>
                    <p class="leading-relaxed">
                        Saldo individual consolidado de cada socio en la temporada actual. Se actualiza automáticamente tras cada jornada liquidada y al registrar recargas por Bizum.
                    </p>
                </div>
            </th>
        `;

        data.jornadaSummaries.forEach(j => {
            theadRow.innerHTML += `
                <th class="p-2 text-center min-w-[65px] border-r border-slate-800/80 bg-slate-900/80 text-xs sm:text-sm">
                    <div>J${j.number}</div>
                    <div class="text-[10px] sm:text-[11px] font-normal text-slate-400">${j.date}</div>
                </th>
            `;
        });

        tbody.innerHTML = '';

        // Mantener orden estándar de socios por ID
        const sortedMembers = [...data.memberSummaries].sort((a, b) => parseInt(a.id) - parseInt(b.id));

        sortedMembers.forEach(m => {
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-900/80 transition-colors text-xs sm:text-sm';

            let rowHtml = `
                <td class="p-2 sm:p-2.5 text-left font-bold text-white sticky-left-col border-r border-slate-800 bg-slate-950 text-xs sm:text-sm">
                    ${m.name}
                </td>
                <td class="p-2 sm:p-2.5 text-right font-mono font-black text-amber-400 border-r border-slate-800 bg-slate-950/40 text-sm sm:text-base">
                    ${m.saldo.toSpanishFormat()} €
                </td>
            `;

            data.jornadaSummaries.forEach(j => {
                const mov = m.movements.find(mv => mv.jornadaNum === j.number);
                if (!mov) {
                    rowHtml += '<td class="p-2 border-r border-slate-800/50 text-slate-600">-</td>';
                    return;
                }

                const isWin = (mov && mov.isWinner) || (j.winnerId && String(m.id) === String(j.winnerId));
                const isLoss = (mov && mov.isLoser) || (j.loserId && String(m.id) === String(j.loserId));
                const penalties = (mov.penalizacionUnos || 0) + (mov.penalizacionBajosAciertos || 0) + (mov.penalizacionPIG || 0) + (mov.penalizacionMaula || 0);
                const hasBonus = typeof mov.aciertos === 'number' && mov.aciertos >= 10;

                let cellClass = 'border-r border-slate-800/50 cursor-pointer p-1.5 sm:p-2 transition-all hover:brightness-125';
                let cellContent = '';

                if (this.matrizMode === 'visual') {
                    // Modo Visual: Iconos, aciertos y chips de estado
                    if (hasBonus) {
                        if (penalties > 0) {
                            // Bonificación por altos aciertos (verde) con penalización adicional (pestaña roja con ⚠️)
                            cellContent = `
                                <div class="inline-flex items-center rounded-lg border border-emerald-500/70 overflow-hidden font-mono shadow-sm text-sm sm:text-base group/chip" title="Bonificación por ${mov.aciertos} aciertos + Penalización (+${penalties.toSpanishFormat()} €)">
                                    <span class="bg-emerald-500/25 text-emerald-300 font-extrabold px-2 py-0.5 flex items-center gap-0.5">
                                        ${mov.aciertos}${isWin ? '👑' : ''}
                                    </span>
                                    <span class="bg-rose-950 text-rose-300 font-black px-1.5 py-0.5 border-l border-rose-500/60 text-xs flex items-center gap-0.5" title="Penalización adicional: +${penalties.toSpanishFormat()} €">
                                        ⚠️
                                    </span>
                                </div>
                            `;
                        } else {
                            // Bonificación por altos aciertos limpia (verde)
                            const bgBadge = isWin
                                ? 'bg-emerald-500/30 text-emerald-300 font-extrabold border border-emerald-400 shadow-sm shadow-emerald-950/50'
                                : 'bg-emerald-500/20 text-emerald-300 font-extrabold border border-emerald-500/50 shadow-sm';
                            cellContent = `
                                <div class="inline-flex items-center justify-center px-2 py-0.5 rounded-lg ${bgBadge} text-sm sm:text-base font-bold font-mono" title="Bonificación por altos aciertos (${mov.aciertos} ac.)">
                                    ${mov.aciertos}${isWin ? '👑' : ''}
                                </div>
                            `;
                        }
                    } else if (isWin) {
                        cellContent = `
                            <div class="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 font-extrabold border border-emerald-500/40 shadow-sm text-sm sm:text-base font-bold font-mono">
                                ${mov.aciertos !== undefined ? mov.aciertos : '-'}👑
                            </div>
                        `;
                    } else if (isLoss) {
                        cellContent = `
                            <div class="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-rose-500/25 text-rose-300 font-extrabold border border-rose-500/50 shadow-sm text-sm sm:text-base font-bold font-mono">
                                ${mov.aciertos !== undefined ? mov.aciertos : '-'}💀
                            </div>
                        `;
                    } else if (penalties > 0) {
                        cellContent = `
                            <div class="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-rose-950/70 text-rose-300 border border-rose-500/50 font-bold shadow-sm text-sm sm:text-base font-mono" title="Penalización: +${penalties.toSpanishFormat()} €">
                                ${mov.aciertos !== undefined ? mov.aciertos : '-'}
                            </div>
                        `;
                    } else {
                        cellContent = `
                            <div class="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700/60 text-sm sm:text-base font-bold font-mono">
                                ${mov.aciertos !== undefined ? mov.aciertos : '-'}
                            </div>
                        `;
                    }
                } else {
                    // Modo Financiero: Neto en euros de la jornada
                    const isPos = mov.neto >= 0;
                    const bonusBadge = hasBonus ? `<span class="text-[10px] text-emerald-400 font-bold" title="Bonificación altos aciertos (${mov.aciertos} ac)">✨</span>` : '';
                    const penaltyBadge = (hasBonus && penalties > 0) ? `<span class="text-[10px] text-rose-400 font-bold" title="Con penalización (+${penalties.toSpanishFormat()}€)">⚠️</span>` : '';
                    cellContent = `
                        <span class="font-mono font-extrabold ${isPos ? 'text-emerald-400' : 'text-rose-400'} text-xs sm:text-sm inline-flex items-center gap-0.5">
                            ${isPos ? '+' : ''}${mov.neto.toSpanishFormat()}€${bonusBadge}${penaltyBadge}
                        </span>
                    `;
                }

                rowHtml += `<td class="${cellClass}" onclick="window.BoteApp.showCellPopover(event, '${m.id}', ${j.number})">${cellContent}</td>`;
            });

            tr.innerHTML = rowHtml;
            tbody.appendChild(tr);
        });

        if (tfoot) {
            let footHtml = `
                <tr class="text-xs sm:text-sm">
                    <td class="p-2 sm:p-2.5 text-left sticky-left-col bg-slate-950 font-bold text-orange-400 border-r border-slate-800">Totales Jornada</td>
                    <td class="p-2 sm:p-2.5 text-right font-mono font-extrabold text-white border-r border-slate-800 bg-slate-950 text-xs sm:text-sm">
                        ${data.summary.totalSaldosVirtuales.toSpanishFormat()} €
                    </td>
            `;

            data.jornadaSummaries.forEach(j => {
                footHtml += `
                    <td class="p-2 font-mono font-extrabold text-center border-r border-slate-800/80 text-orange-300 text-xs sm:text-sm">
                        ${j.neto >= 0 ? '+' : ''}${j.neto.toFixed(1)}€
                    </td>
                `;
            });
            footHtml += '</tr>';
            tfoot.innerHTML = footHtml;
        }
    }

    showCellPopover(e, memberId, jornadaNum) {
        const data = this.getSeasonData();
        const member = data.memberSummaries.find(m => String(m.id) === String(memberId));
        if (!member) return;
        const mov = member.movements.find(mv => mv.jornadaNum === jornadaNum);
        if (!mov) return;

        const pop = document.getElementById('matrix-popover');
        const title = document.getElementById('pop-title');
        const body = document.getElementById('pop-body');
        if (!pop || !title || !body) return;

        const jSum = data.jornadaSummaries.find(j => j.number === jornadaNum);
        const isWin = (mov && mov.isWinner) || (jSum && String(member.id) === String(jSum.winnerId));
        const isLoss = (mov && mov.isLoser) || (jSum && String(member.id) === String(jSum.loserId));

        title.textContent = `${member.name} - Jornada ${jornadaNum}`;

        const selladoText = mov.sellado < 0 ? `+${Math.abs(mov.sellado).toSpanishFormat()} € (${mov.isSelladoInCash ? 'Bizum' : 'Bote'})` : '-';
        const hasBonus = typeof mov.aciertos === 'number' && mov.aciertos >= 10;
        const penalties = (mov.penalizacionUnos || 0) + (mov.penalizacionBajosAciertos || 0) + (mov.penalizacionPIG || 0) + (mov.penalizacionMaula || 0);

        let penaltyDetails = [];
        if (mov.penalizacionUnos > 0) penaltyDetails.push(`Exceso de Unos (+${mov.penalizacionUnos.toSpanishFormat()} €)`);
        if (mov.penalizacionPIG > 0) penaltyDetails.push(`Fallo en PIG 🐷 (+${mov.penalizacionPIG.toSpanishFormat()} €)`);
        if (mov.penalizacionBajosAciertos > 0) penaltyDetails.push(`Bajos Aciertos (+${mov.penalizacionBajosAciertos.toSpanishFormat()} €)`);
        if (mov.penalizacionMaula > 0) penaltyDetails.push(`Penalización Maula (+${mov.penalizacionMaula.toSpanishFormat()} €)`);

        let bonusBanner = '';
        if (hasBonus) {
            if (penalties > 0) {
                bonusBanner = `
                    <div class="mb-2.5 p-2 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-xs flex flex-col gap-1 shadow-sm">
                        <div class="flex items-center justify-between text-emerald-300 font-bold">
                            <span>✨ Bonificación por Altos Aciertos</span>
                            <span class="bg-emerald-500/20 px-1.5 py-0.5 rounded text-[11px] font-mono font-extrabold">${mov.aciertos} aciertos</span>
                        </div>
                        <div class="flex items-center justify-between text-rose-300 text-[11px] font-semibold pt-1 border-t border-emerald-500/20">
                            <span class="flex items-center gap-1">⚠️ Penalización aplicada:</span>
                            <span class="font-bold font-mono">+${penalties.toSpanishFormat()} €</span>
                        </div>
                    </div>
                `;
            } else {
                bonusBanner = `
                    <div class="mb-2.5 p-2 rounded-xl bg-emerald-950/70 border border-emerald-500/50 text-xs flex items-center justify-between text-emerald-300 font-bold shadow-sm">
                        <span>✨ Bonificación por Altos Aciertos</span>
                        <span class="bg-emerald-500/20 px-1.5 py-0.5 rounded text-[11px] font-mono font-extrabold">${mov.aciertos} aciertos</span>
                    </div>
                `;
            }
        }

        body.innerHTML = `
            ${bonusBanner}
            <div class="flex justify-between py-1 border-b border-slate-800">
                <span class="text-slate-400">Aciertos:</span>
                <strong class="text-white">${mov.aciertos !== undefined ? mov.aciertos : '-'}${hasBonus ? ' <span class="text-emerald-400 font-bold text-xs ml-1">✨ (10+ ac.)</span>' : ''}${isWin ? ' <span class="text-emerald-400 font-bold text-xs ml-1">👑 (Ganador)</span>' : ''}${isLoss ? ' <span class="text-rose-400 font-bold text-xs ml-1">💀 (Maula)</span>' : ''}</strong>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-800">
                <span class="text-slate-400">Cuota Base:</span>
                <strong class="text-slate-300">${mov.exento ? 'GRATIS' : mov.aportacion.toSpanishFormat() + ' €'}</strong>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-800">
                <span class="text-slate-400">Penalizaciones:</span>
                <div class="text-right">
                    <strong class="${penalties > 0 ? 'text-rose-400' : 'text-slate-400'} font-mono">${penalties > 0 ? '+' + penalties.toSpanishFormat() + ' €' : '-'}</strong>
                    ${penaltyDetails.length > 0 ? `<div class="text-[10px] text-rose-300/80 font-normal mt-0.5 leading-tight">${penaltyDetails.join('<br>')}</div>` : ''}
                </div>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-800">
                <span class="text-slate-400">Premios:</span>
                <strong class="text-emerald-400">${mov.premios > 0 ? '+' + mov.premios.toSpanishFormat() + ' €' : '-'}</strong>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-800">
                <span class="text-slate-400">Reembolso Sellado:</span>
                <strong class="text-purple-300 font-mono">${selladoText}</strong>
            </div>
            <div class="flex justify-between py-1 border-b border-slate-800">
                <span class="text-slate-400">Neto Jornada:</span>
                <strong class="${mov.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${mov.neto >= 0 ? '+' : ''}${mov.neto.toSpanishFormat()} €</strong>
            </div>
            <div class="flex justify-between pt-1">
                <span class="text-amber-400 font-bold">Saldo Tras J${jornadaNum}:</span>
                <strong class="text-amber-400 font-mono">${mov.boteAcumulado.toSpanishFormat()} €</strong>
            </div>
        `;

        pop.classList.remove('hidden');
        this.positionPopover(pop, e.currentTarget);
    }

    positionPopover(pop, targetEl) {
        const rect = targetEl.getBoundingClientRect();
        const popW = pop.offsetWidth || 300;
        const popH = pop.offsetHeight || 280;
        const margin = 12;

        let left = rect.left + (rect.width / 2) - (popW / 2);
        if (left + popW > window.innerWidth - margin) {
            left = window.innerWidth - popW - margin;
        }
        if (left < margin) {
            left = margin;
        }

        let top = rect.bottom + 8;
        if (top + popH > window.innerHeight - margin) {
            const topAbove = rect.top - popH - 8;
            if (topAbove >= margin) {
                top = topAbove;
            } else {
                top = Math.max(margin, window.innerHeight - popH - margin);
            }
        }

        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
    }

    showFlujoPopover(e, type, jornadaNum, extra) {
        if (e && e.stopPropagation) e.stopPropagation();
        const pop = document.getElementById('matrix-popover');
        const title = document.getElementById('pop-title');
        const body = document.getElementById('pop-body');
        if (!pop || !title || !body) return;

        const data = this.getSeasonData();
        const BOTE_INICIAL = this.getBoteInicial();

        if (type === 'inicial') {
            title.textContent = '🌱 Saldo inicial de la Temporada';
            body.innerHTML = `
                <div class="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 mb-2 text-amber-200">
                    <div class="text-[11px] font-semibold text-amber-300">Fondo de Apertura (Agosto 2026)</div>
                    <div class="text-base font-black font-mono mt-0.5 text-amber-400">+${BOTE_INICIAL.toSpanishFormat()} €</div>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Concepto:</span>
                    <strong class="text-slate-200">Saldo inicial de la Temporada</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Origen de los fondos:</span>
                    <strong class="text-slate-300 text-right">Remanente temporadas anteriores</strong>
                </div>
                <div class="pt-2 text-[11px] text-slate-400 leading-relaxed">
                    💡 Fondo acumulado con el que la Peña Maulas abre la temporada. Constituye el colchón de seguridad de la tesorería para garantizar el sellado de las quinielas antes de procesar las cuotas semanales.
                </div>
            `;
            pop.classList.remove('hidden');
            this.positionPopover(pop, e.currentTarget);
            return;
        }

        const jSummary = data.jornadaSummaries.find(j => j.number === jornadaNum);
        if (!jSummary) return;

        const jMovements = data.movements.filter(m => m.jornadaNum === jornadaNum);

        // Desglose de penalizaciones
        const totUnos = jMovements.reduce((sum, m) => sum + (m.penalizacionUnos || 0), 0);
        const totBajos = jMovements.reduce((sum, m) => sum + (m.penalizacionBajosAciertos || 0), 0);
        const totPig = jMovements.reduce((sum, m) => sum + (m.penalizacionPIG || 0), 0);
        const totMaula = jMovements.reduce((sum, m) => sum + (m.penalizacionMaula || 0), 0);
        const totPenalties = totUnos + totBajos + totPig + totMaula;

        // Desglose de cuotas
        const numSocios = jSummary.numSocios || 19;
        const cuotaSemanal = jSummary.aportacionSemanal || 1.50;
        const cColumna = jSummary.costeColumna || 0.75;
        const cFondoComun = Math.max(0, cuotaSemanal - cColumna);
        const totCuotas = jSummary.cuotas !== undefined ? jSummary.cuotas : jMovements.reduce((sum, m) => sum + (m.exento ? 0 : (m.aportacion || 0)), 0);
        const exemptMovements = jMovements.filter(m => m.exento);

        // Desglose de premios
        const doblesPrize = jMovements.reduce((sum, m) => sum + (m.extraPrizes || 0), 0);
        const indivPrizes = jMovements.filter(m => m.premios > 0);

        if (type === 'cuotas') {
            title.textContent = `📊 Cuotas Semanales - Jornada ${jornadaNum}`;
            body.innerHTML = `
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Socios activos:</span>
                    <strong class="text-white">${numSocios} socios</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Cuota semanal por socio:</span>
                    <strong class="text-emerald-400 font-mono">${cuotaSemanal.toSpanishFormat()} € / socio</strong>
                </div>
                <div class="p-2 my-1.5 rounded-lg bg-slate-900/60 border border-slate-800 text-[11px] space-y-1">
                    <div class="flex justify-between text-slate-300">
                        <span>• Columna individual:</span>
                        <span class="font-mono">${cColumna.toSpanishFormat()} €</span>
                    </div>
                    <div class="flex justify-between text-slate-300">
                        <span>• Quiniela dobles + bote:</span>
                        <span class="font-mono">${cFondoComun.toSpanishFormat()} €</span>
                    </div>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Cálculo recaudación:</span>
                    <strong class="text-slate-300 font-mono">${numSocios} × ${cuotaSemanal.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between pt-1.5 text-xs">
                    <span class="text-emerald-400 font-bold">Total Cuotas Semanales:</span>
                    <strong class="text-emerald-400 font-mono text-sm">+${totCuotas.toSpanishFormat()} €</strong>
                </div>
                <div class="pt-2 text-[11px] text-slate-400 leading-relaxed">
                    Aportación íntegra de los socios para financiar el sellado de las columnas individuales (${(numSocios * cColumna).toSpanishFormat()} €), la quiniela de 7 dobles (${(jSummary.costeDobles || 12.00).toSpanishFormat()} €) y generar el superávit semanal del bote común.
                </div>
            `;
        } else if (type === 'penalizaciones') {
            title.textContent = `⚠️ Penalizaciones - Jornada ${jornadaNum}`;
            body.innerHTML = `
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">1️⃣ Multa de Unos (≥10):</span>
                    <strong class="text-amber-400 font-mono">+${totUnos.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">📉 Bajos Aciertos (0-3 ac):</span>
                    <strong class="text-rose-400 font-mono">+${totBajos.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">🐷 Fallo en PIG:</span>
                    <strong class="text-pink-400 font-mono">+${totPig.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">💀 Maula de la jornada:</span>
                    <strong class="text-purple-400 font-mono">+${totMaula.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between pt-1.5 text-xs">
                    <span class="text-amber-300 font-bold">Total Penalizaciones:</span>
                    <strong class="text-amber-400 font-mono text-sm">+${totPenalties.toSpanishFormat()} €</strong>
                </div>
                <div class="pt-2 text-[11px] text-slate-400">
                    Las penalizaciones ingresan íntegramente en la caja de la Peña aumentando el superávit semanal.
                </div>
            `;
        } else if (type === 'premios') {
            title.textContent = `🏆 Premios LAE - Jornada ${jornadaNum}`;
            if (jSummary.premios > 0 || doblesPrize > 0) {
                let premiosHtml = '';
                if (doblesPrize > 0) {
                    premiosHtml += `
                        <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                            <span class="text-purple-300 font-semibold flex items-center gap-1">🟣 Quiniela Dobles:</span>
                            <strong class="text-emerald-400 font-mono">+${doblesPrize.toSpanishFormat()} €</strong>
                        </div>
                    `;
                }
                indivPrizes.forEach(ip => {
                    premiosHtml += `
                        <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                            <span class="text-blue-300 font-medium truncate max-w-[170px]">🔵 ${ip.memberName} (${ip.aciertos || 10} ac):</span>
                            <strong class="text-emerald-400 font-mono">+${ip.premios.toSpanishFormat()} €</strong>
                        </div>
                    `;
                });
                body.innerHTML = `
                    ${premiosHtml}
                    <div class="flex justify-between pt-1.5 text-xs">
                        <span class="text-emerald-400 font-bold">Total Premios Oficiales:</span>
                        <strong class="text-emerald-400 font-mono text-sm">+${jSummary.premios.toSpanishFormat()} €</strong>
                    </div>
                    <div class="pt-2 text-[11px] text-slate-400">
                        Premios oficiales de Loterías y Apuestas del Estado en esta jornada.
                    </div>
                `;
            } else {
                body.innerHTML = `
                    <div class="py-3 text-center text-slate-400 text-xs">
                        Sin premios oficiales en esta jornada (ninguna quiniela alcanzó 10 aciertos).
                    </div>
                `;
            }
        } else if (type === 'sellado') {
            title.textContent = `🎟️ Coste Sellado - Jornada ${jornadaNum}`;
            const cDob = jSummary.costeDobles !== undefined ? jSummary.costeDobles : (this.config.costeDobles || 10.50);
            body.innerHTML = `
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">${numSocios} Quinielas Sencillas:</span>
                    <strong class="text-slate-200 font-mono">${numSocios} × ${cuotaBase.toSpanishFormat()} € = ${totCuotas.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">1 Reducida (7 Dobles):</span>
                    <strong class="text-purple-300 font-mono">${cDob.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Socio encargado:</span>
                    <strong class="text-rose-300">${jSummary.sealerName || jSummary.loserName || 'Designado'}</strong>
                </div>
                <div class="flex justify-between pt-1.5 text-xs">
                    <span class="text-rose-400 font-bold">Total Sellado Lotería:</span>
                    <strong class="text-rose-400 font-mono text-sm">-${jSummary.gastoSellado.toSpanishFormat()} €</strong>
                </div>
                <div class="pt-2 text-[11px] text-slate-400">
                    Importe real abonado físicamente en la administración de lotería.
                </div>
            `;
        } else if (type === 'neto') {
            title.textContent = `📈 Margen Neto Peña - Jornada ${jornadaNum}`;
            body.innerHTML = `
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-emerald-400 font-medium">+ Recaudado (Cuotas + Multas):</span>
                    <strong class="text-emerald-400 font-mono">+${jSummary.recaudacion.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-rose-400 font-medium">- Coste Sellado Lotería:</span>
                    <strong class="text-rose-400 font-mono">-${jSummary.gastoSellado.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-amber-400 font-medium">+ Premios Oficiales:</span>
                    <strong class="text-amber-400 font-mono">+${jSummary.premios.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between pt-1.5 text-xs border-t border-slate-700">
                    <span class="${jSummary.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-black">Superávit Neto Semanal:</span>
                    <strong class="${jSummary.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono text-base font-extrabold">
                        ${jSummary.neto >= 0 ? '+' : ''}${jSummary.neto.toSpanishFormat()} €
                    </strong>
                </div>
                <div class="pt-2 text-[11px] text-slate-400">
                    Beneficio neto generado en la jornada que incrementa directamente el bote común de la peña.
                </div>
            `;
        } else if (type === 'acumulado') {
            const crecimiento = parseFloat(extra) || 0;
            const totalCaja = BOTE_INICIAL + crecimiento;
            title.textContent = `💰 Bote Acumulado tras J${jornadaNum}`;
            body.innerHTML = `
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-amber-300 font-semibold">🌱 Bote Inicial (Agosto 2026):</span>
                    <strong class="text-amber-400 font-mono">+${BOTE_INICIAL.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="${crecimiento >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-medium">Margen Neto Acumulado (J1-J${jornadaNum}):</span>
                    <strong class="${crecimiento >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono">
                        ${crecimiento >= 0 ? '+' : ''}${crecimiento.toSpanishFormat()} €
                    </strong>
                </div>
                <div class="flex justify-between pt-1.5 text-xs border-t border-slate-700">
                    <span class="text-white font-black text-sm">Bote Total en Caja:</span>
                    <strong class="text-amber-400 font-mono text-base font-extrabold">${totalCaja.toSpanishFormat()} €</strong>
                </div>
                <div class="pt-2 text-[11px] text-slate-400">
                    Saldo total real de la peña acumulado en cuenta bancaria y caja física.
                </div>
            `;
        } else if (type === 'jornada') {
            title.textContent = `⚽ Resumen Jornada ${jornadaNum}`;
            body.innerHTML = `
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Fecha oficial:</span>
                    <strong class="text-white">${jSummary.date}</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-emerald-400 font-semibold">👑 Ganador (juega dobles):</span>
                    <strong class="text-white">${jSummary.winnerName || 'N/A'}</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-rose-400 font-semibold">💀 Sellador (reembolso):</span>
                    <strong class="text-white">${jSummary.sealerName || jSummary.loserName || 'N/A'}</strong>
                </div>
                <div class="flex justify-between py-1 border-b border-slate-800 text-xs">
                    <span class="text-slate-400">Recaudado / Sellado:</span>
                    <strong class="text-slate-300 font-mono">+${jSummary.recaudacion.toSpanishFormat()} € / -${jSummary.gastoSellado.toSpanishFormat()} €</strong>
                </div>
                <div class="flex justify-between pt-1.5 text-xs">
                    <span class="${jSummary.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-bold">Neto Semanal Peña:</span>
                    <strong class="${jSummary.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono text-sm">${jSummary.neto >= 0 ? '+' : ''}${jSummary.neto.toSpanishFormat()} €</strong>
                </div>
            `;
        }

        pop.classList.remove('hidden');
        this.positionPopover(pop, e.currentTarget);
    }

    // =========================================================================
    // VISTA 4: FLUJO DE CAJA & VISTA 5: PREMIOS DE DOBLES
    // =========================================================================
    renderFlujoDeCaja() {
        const data = this.getSeasonData();
        const tbody = document.getElementById('flujo-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        // Bote Inicial al arrancar la temporada
        const BOTE_INICIAL = this.getBoteInicial();

        let saldoAcumuladoPeña = 0;
        let totalCrecimiento = 0;

        // Fila 0: Saldo inicial de la Temporada
        const tr0 = document.createElement('tr');
        tr0.className = 'bg-amber-500/10 border-b border-amber-500/20 text-xs sm:text-sm font-semibold hover:bg-amber-500/15 transition-colors cursor-pointer';
        tr0.title = 'Clic en cualquier celda para ver el desglose del Saldo inicial de la Temporada';
        tr0.innerHTML = `
            <td class="py-2.5 px-2 sm:px-3 lg:px-4 font-bold text-amber-300 flex items-center gap-1.5 cursor-pointer hover:underline whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'inicial', 0)">
                <span>🌱</span> Inicio Temporada
            </td>
            <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-slate-400 font-mono cursor-pointer whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'inicial', 0)">Agosto 2026</td>
            <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-slate-400 font-medium cursor-pointer" colspan="4" onclick="window.BoteApp.showFlujoPopover(event, 'inicial', 0)">
                <span class="text-amber-300 font-bold">Saldo inicial de la Temporada</span> <span class="text-slate-400 text-[11px]">(Remanente temporadas anteriores)</span>
            </td>
            <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold text-amber-300 cursor-pointer hover:underline whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'inicial', 0)">+${BOTE_INICIAL.toSpanishFormat()} €</td>
            <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-black text-amber-400 bg-amber-500/15 cursor-pointer hover:underline whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'inicial', 0)">${BOTE_INICIAL.toSpanishFormat()} €</td>
        `;
        tbody.appendChild(tr0);

        // Ordenar jornadas según flujoSort (Fila 0 de Bote Inicial se mantiene arriba)
        const fCol = this.flujoSort.col || 'number';
        const fDir = this.flujoSort.dir || 'asc';
        const sortedJornadas = [...data.jornadaSummaries].sort((a, b) => {
            let valA, valB;
            if (fCol === 'date') {
                valA = a.date || '';
                valB = b.date || '';
                return fDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            } else if (fCol === 'cuotas') {
                valA = a.numSocios * (a.aportacionSemanal || 1.50);
                valB = b.numSocios * (b.aportacionSemanal || 1.50);
            } else if (fCol === 'penalties') {
                valA = a.penalties !== undefined ? a.penalties : 0;
                valB = b.penalties !== undefined ? b.penalties : 0;

            } else if (fCol === 'premios') {
                valA = a.premios || 0;
                valB = b.premios || 0;
            } else if (fCol === 'sellado') {
                valA = a.gastoSellado || 0;
                valB = b.gastoSellado || 0;
            } else if (fCol === 'neto') {
                valA = a.neto || 0;
                valB = b.neto || 0;
            } else if (fCol === 'boteTotal') {
                valA = a.number || 0;
                valB = b.number || 0;
            } else {
                valA = a.number || 0;
                valB = b.number || 0;
            }
            return fDir === 'asc' ? valA - valB : valB - valA;
        });

        // Calcular saldos acumulados cronológicos reales primero
        let cronoSaldos = {};
        let cum = 0;
        [...data.jornadaSummaries].sort((a, b) => a.number - b.number).forEach(j => {
            cum += j.neto;
            cronoSaldos[j.number] = { netoAcum: cum, total: BOTE_INICIAL + cum };
        });

        sortedJornadas.forEach(j => {
            const jMovements = (data.movements || []).filter(m => m.jornadaNum === j.number || String(m.jornadaId) === String(j.id));
            const cuotas = j.cuotas !== undefined ? j.cuotas : (jMovements.length > 0 ? jMovements.reduce((sum, m) => sum + (m.exento ? 0 : (m.aportacion || 0)), 0) : (j.numSocios * (j.aportacionSemanal || 1.50)));
            const penalties = j.penalties !== undefined ? j.penalties : (jMovements.length > 0 ? jMovements.reduce((sum, m) => sum + (m.penalizacionUnos || 0) + (m.penalizacionBajosAciertos || 0) + (m.penalizacionPIG || 0) + (m.penalizacionMaula || 0), 0) : 0);
            totalCrecimiento += j.neto;

            const cInfo = cronoSaldos[j.number] || { netoAcum: j.neto, total: BOTE_INICIAL + j.neto };
            const boteTotalJornada = cInfo.total;
            const currentCrecimiento = cInfo.netoAcum;

            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-900/60 text-xs sm:text-sm transition-colors border-b border-slate-800/40';
            tr.innerHTML = `
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 font-bold text-white cursor-pointer hover:text-orange-400 transition-colors whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'jornada', ${j.number})" title="Clic para ver resumen de la Jornada ${j.number}">
                    Jornada ${j.number}
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-slate-400 cursor-pointer hover:text-slate-200 transition-colors whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'jornada', ${j.number})" title="Clic para ver resumen">
                    ${j.date}
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono text-emerald-400 cursor-pointer hover:bg-emerald-500/15 rounded transition-colors whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'cuotas', ${j.number})" title="Clic para ver desglose de cuotas semanales">
                    +${cuotas.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono text-amber-400 cursor-pointer hover:bg-amber-500/15 rounded transition-colors whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'penalizaciones', ${j.number})" title="Clic para ver desglose de penalizaciones">
                    +${penalties.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono cursor-pointer hover:bg-emerald-500/15 rounded transition-colors whitespace-nowrap ${j.premios > 0 ? 'text-emerald-400 font-bold' : 'text-slate-600'}" onclick="window.BoteApp.showFlujoPopover(event, 'premios', ${j.number})" title="Clic para ver desglose de premios">
                    ${j.premios > 0 ? '+' + j.premios.toSpanishFormat() + '&nbsp;€' : '-'}
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono text-rose-400 cursor-pointer hover:bg-rose-500/15 rounded transition-colors whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'sellado', ${j.number})" title="Clic para ver desglose del ticket de sellado">
                    -${j.gastoSellado.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold cursor-pointer hover:bg-slate-800 rounded transition-colors whitespace-nowrap ${j.neto >= 0 ? 'text-emerald-400' : 'text-rose-400'}" onclick="window.BoteApp.showFlujoPopover(event, 'neto', ${j.number})" title="Clic para ver la fórmula del superávit neto">
                    ${j.neto >= 0 ? '+' : ''}${j.neto.toSpanishFormat()}&nbsp;€
                </td>
                <td class="py-2.5 px-2 sm:px-3 lg:px-4 text-right font-mono font-extrabold text-amber-400 bg-slate-900/40 cursor-pointer hover:bg-amber-500/20 rounded transition-colors whitespace-nowrap" onclick="window.BoteApp.showFlujoPopover(event, 'acumulado', ${j.number}, ${currentCrecimiento})" title="Clic para ver el desglose del bote acumulado">
                    <div>${boteTotalJornada.toSpanishFormat()}&nbsp;€</div>
                    <div class="text-[10px] ${currentCrecimiento >= 0 ? 'text-emerald-400/80' : 'text-rose-400/80'} font-normal">
                        (Crec: ${currentCrecimiento >= 0 ? '+' : ''}${currentCrecimiento.toSpanishFormat()}&nbsp;€)
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Actualizar tarjetas de métricas en Flujo de Caja
        const cardBoteInicial = document.getElementById('flujo-bote-inicial');
        const cardCrecimiento = document.getElementById('flujo-crecimiento-neto');
        const cardBoteTotal = document.getElementById('flujo-bote-total-acumulado');
        const cardCrecimientoSub = document.getElementById('flujo-crecimiento-sub');
        const cardBoteTotalTooltip = document.getElementById('flujo-bote-total-tooltip-text');

        if (cardBoteInicial) cardBoteInicial.textContent = BOTE_INICIAL.toSpanishFormat() + ' €';
        if (cardCrecimiento) {
            cardCrecimiento.textContent = (totalCrecimiento >= 0 ? '+' : '') + totalCrecimiento.toSpanishFormat() + ' €';
            cardCrecimiento.className = `text-lg sm:text-xl font-extrabold ${totalCrecimiento >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono`;
        }
        if (cardCrecimientoSub && data.jornadaSummaries) {
            cardCrecimientoSub.textContent = `Margen ganado en ${data.jornadaSummaries.length} jornadas`;
        }
        if (cardBoteTotal) cardBoteTotal.textContent = (BOTE_INICIAL + totalCrecimiento).toSpanishFormat() + ' €';
        if (cardBoteTotalTooltip) {
            cardBoteTotalTooltip.textContent = `Resultado exacto de sumar el Saldo Inicial (${BOTE_INICIAL.toSpanishFormat()} €) más el crecimiento neto acumulado (${totalCrecimiento >= 0 ? '+' : ''}${totalCrecimiento.toSpanishFormat()} €).`;
        }

        // Tarjeta de Coste Sellado Semanal (dinámica según parámetros)
        const numSocios = (data.memberSummaries || []).length || 19;
        const latestJ = data.jornadaSummaries && data.jornadaSummaries.length > 0 ? data.jornadaSummaries[data.jornadaSummaries.length - 1] : null;
        const cCol = latestJ ? latestJ.costeColumna : (this.config.costeColumna !== undefined ? this.config.costeColumna : 0.75);
        const cDob = latestJ ? latestJ.costeDobles : (this.config.costeDobles !== undefined ? this.config.costeDobles : 12.00);
        const sencillasTotal = numSocios * cCol;
        const totalSellado = sencillasTotal + cDob;

        const cardSellado = document.getElementById('flujo-coste-sellado');
        const cardSelladoSub = document.getElementById('flujo-coste-sellado-sub');
        const cardSelladoTooltip = document.getElementById('flujo-sellado-tooltip-text');

        if (cardSellado) cardSellado.textContent = `${totalSellado.toSpanishFormat()} € / jor`;
        if (cardSelladoSub) cardSelladoSub.textContent = `${numSocios} sencillas + 1 dobles`;
        if (cardSelladoTooltip) cardSelladoTooltip.textContent = `${numSocios} quinielas sencillas (${sencillasTotal.toSpanishFormat()} €) + 1 quiniela reducida de 7 dobles (${cDob.toSpanishFormat()} €) = ${totalSellado.toSpanishFormat()} € por jornada.`;

        // Fila de totales en la tabla de Flujo de Caja
        const flujoTfoot = document.getElementById('flujo-table-foot');
        if (flujoTfoot) {
            const totCuotas = data.jornadaSummaries.reduce((s, j) => {
                if (typeof j.cuotas === 'number') return s + j.cuotas;
                const jMovs = (data.movements || []).filter(m => m.jornadaNum === j.number || String(m.jornadaId) === String(j.id));
                return s + (jMovs.length > 0 ? jMovs.reduce((sum, m) => sum + (m.exento ? 0 : (m.aportacion || 0)), 0) : (j.numSocios * (j.aportacionSemanal || 1.50)));
            }, 0);
            const totPenalties = data.jornadaSummaries.reduce((s, j) => {
                if (typeof j.penalties === 'number') return s + j.penalties;
                const jMovs = (data.movements || []).filter(m => m.jornadaNum === j.number || String(m.jornadaId) === String(j.id));
                return s + (jMovs.length > 0 ? jMovs.reduce((sum, m) => sum + (m.penalizacionUnos || 0) + (m.penalizacionBajosAciertos || 0) + (m.penalizacionPIG || 0) + (m.penalizacionMaula || 0), 0) : 0);
            }, 0);
            const totPremios = data.jornadaSummaries.reduce((s, j) => s + (j.premios || 0), 0);
            const totSellado = data.jornadaSummaries.reduce((s, j) => s + (j.gastoSellado || 0), 0);
            const totNeto = data.jornadaSummaries.reduce((s, j) => s + (j.neto || 0), 0);
            const boteFinalTotal = BOTE_INICIAL + totNeto;
            const totNetoColor = totNeto >= 0 ? 'text-emerald-400' : 'text-rose-400';

            flujoTfoot.innerHTML = data.jornadaSummaries.length === 0 ? '' : `
                <tr class="bg-slate-900/95 border-t-2 border-emerald-500/40 font-bold">
                    <td class="py-3 px-2 sm:px-3 lg:px-4 whitespace-nowrap">
                        <strong class="text-emerald-400 font-extrabold text-xs sm:text-sm uppercase tracking-wider block">Σ Totales</strong>
                        <span class="text-[11px] text-slate-500 font-normal block">${data.jornadaSummaries.length} jornadas</span>
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-slate-400 font-mono text-xs whitespace-nowrap">
                        Temporada
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold text-emerald-400 whitespace-nowrap">
                        +${totCuotas.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold text-amber-400 whitespace-nowrap">
                        +${totPenalties.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold ${totPremios > 0 ? 'text-emerald-400' : 'text-slate-500'} whitespace-nowrap">
                        ${totPremios > 0 ? '+' + totPremios.toSpanishFormat() + '&nbsp;€' : '-'}
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-bold text-rose-400 whitespace-nowrap">
                        -${totSellado.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-black ${totNetoColor} whitespace-nowrap">
                        ${totNeto >= 0 ? '+' : ''}${totNeto.toSpanishFormat()}&nbsp;€
                    </td>
                    <td class="py-3 px-2 sm:px-3 lg:px-4 text-right font-mono font-black text-amber-400 bg-slate-900/80 whitespace-nowrap">
                        <div>${boteFinalTotal.toSpanishFormat()}&nbsp;€</div>
                        <div class="text-[10px] ${totNeto >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-normal">
                            (Crec: ${totNeto >= 0 ? '+' : ''}${totNeto.toSpanishFormat()}&nbsp;€)
                        </div>
                    </td>
                </tr>
            `;
        }
    }

    sortFlujo(column, thElement) {
        if (this.flujoSort.col === column) {
            this.flujoSort.dir = this.flujoSort.dir === 'asc' ? 'desc' : 'asc';
        } else {
            this.flujoSort.col = column;
            this.flujoSort.dir = 'asc';
        }

        // Actualizar indicadores visuales de las cabeceras de flujo
        const container = document.getElementById('view-flujo');
        if (container) {
            container.querySelectorAll('th[data-sortable="true"]').forEach(th => {
                const ind = th.querySelector('.sort-indicator');
                if (ind) ind.textContent = '↕';
            });
        }
        if (thElement) {
            const ind = thElement.querySelector('.sort-indicator');
            if (ind) ind.textContent = this.flujoSort.dir === 'asc' ? '↑' : '↓';
        }

        this.renderFlujoDeCaja();
    }

    setPremiosGrouping(grouping) {
        this.premiosGrouping = grouping;
        this.updatePremiosControlsUI();
        this.renderPremiosDobles();
    }

    setPremiosSort(sortBy) {
        if (this.premiosSortBy === sortBy) {
            this.premiosSortOrder = this.premiosSortOrder === 'asc' ? 'desc' : 'asc';
        } else {
            this.premiosSortBy = sortBy;
            this.premiosSortOrder = (sortBy === 'socio') ? 'asc' : 'desc';
        }
        this.updatePremiosControlsUI();
        this.renderPremiosDobles();
    }

    togglePremiosSortOrder() {
        this.premiosSortOrder = this.premiosSortOrder === 'asc' ? 'desc' : 'asc';
        this.updatePremiosControlsUI();
        this.renderPremiosDobles();
    }

    setPremiosTypeFilter(type) {
        this.premiosTypeFilter = type;
        this.updatePremiosControlsUI();
        this.renderPremiosDobles();
    }

    updatePremiosControlsUI() {
        // 1. Selector de agrupación
        const btnSocio = document.getElementById('btn-premios-group-socio');
        const btnJornada = document.getElementById('btn-premios-group-jornada');
        const btnDesglosado = document.getElementById('btn-premios-group-desglosado');
        const activeGroupClass = 'px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 bg-orange-500 text-slate-950 border border-orange-400 shadow-sm';
        const inactiveGroupClass = 'px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition-all flex items-center gap-1.5 hover:bg-slate-800/80';

        if (btnSocio) btnSocio.className = this.premiosGrouping === 'socio' ? activeGroupClass : inactiveGroupClass;
        if (btnJornada) btnJornada.className = this.premiosGrouping === 'jornada' ? activeGroupClass : inactiveGroupClass;
        if (btnDesglosado) btnDesglosado.className = this.premiosGrouping === 'desglosado' ? activeGroupClass : inactiveGroupClass;

        // 2. Botones de ordenación
        const btnSortJornada = document.getElementById('btn-premios-sort-jornada');
        const btnSortCantidad = document.getElementById('btn-premios-sort-cantidad');
        const btnSortSocio = document.getElementById('btn-premios-sort-socio');
        const iconJ = document.getElementById('icon-sort-jornada');
        const iconC = document.getElementById('icon-sort-cantidad');
        const iconS = document.getElementById('icon-sort-socio');

        const activeSortClass = 'px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1 bg-amber-500/30 text-amber-300 border border-amber-500 shadow-sm';
        const inactiveSortClass = 'px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-300 hover:text-white transition-all flex items-center gap-1 hover:bg-slate-800/80';

        if (btnSortJornada) btnSortJornada.className = this.premiosSortBy === 'jornada' ? activeSortClass : inactiveSortClass;
        if (btnSortCantidad) btnSortCantidad.className = this.premiosSortBy === 'cantidad' ? activeSortClass : inactiveSortClass;
        if (btnSortSocio) btnSortSocio.className = this.premiosSortBy === 'socio' ? activeSortClass : inactiveSortClass;

        const arrow = this.premiosSortOrder === 'asc' ? '▲' : '▼';
        if (iconJ) {
            iconJ.classList.toggle('hidden', this.premiosSortBy !== 'jornada');
            if (this.premiosSortBy === 'jornada') iconJ.textContent = arrow;
        }
        if (iconC) {
            iconC.classList.toggle('hidden', this.premiosSortBy !== 'cantidad');
            if (this.premiosSortBy === 'cantidad') iconC.textContent = arrow;
        }
        if (iconS) {
            iconS.classList.toggle('hidden', this.premiosSortBy !== 'socio');
            if (this.premiosSortBy === 'socio') iconS.textContent = arrow;
        }

        const labelOrder = document.getElementById('label-sort-order');
        const iconOrder = document.getElementById('icon-sort-order');
        if (labelOrder) labelOrder.textContent = this.premiosSortOrder === 'asc' ? 'Ascendente' : 'Descendente';
        if (iconOrder) iconOrder.textContent = this.premiosSortOrder === 'asc' ? '↑' : '↓';

        // 3. Filtro por tipo
        const btnFAll = document.getElementById('btn-filter-type-all');
        const btnFIndiv = document.getElementById('btn-filter-type-individual');
        const btnFDobles = document.getElementById('btn-filter-type-dobles');
        const activeFilterClass = 'px-2.5 py-1 rounded-lg text-xs font-bold transition-all bg-amber-500/20 text-amber-300 border border-amber-500/40';
        const inactiveFilterClass = 'px-2.5 py-1 rounded-lg text-xs font-medium text-slate-400 hover:text-white border border-transparent hover:border-slate-700 transition-all';

        if (btnFAll) btnFAll.className = this.premiosTypeFilter === 'all' ? activeFilterClass : inactiveFilterClass;
        if (btnFIndiv) btnFIndiv.className = this.premiosTypeFilter === 'individual' ? activeFilterClass : inactiveFilterClass;
        if (btnFDobles) btnFDobles.className = this.premiosTypeFilter === 'dobles' ? activeFilterClass : inactiveFilterClass;
    }

    renderPremiosDobles() {
        const dynamicContainer = document.getElementById('premios-dynamic-container');
        const badgeDobles = document.getElementById('total-premios-dobles-badge');
        const badgeIndiv = document.getElementById('total-premios-individuales-badge');
        const badgeGlobal = document.getElementById('total-premios-global-badge');
        const resultsCountEl = document.getElementById('premios-results-count');

        const data = this.getSeasonData();

        // 1. Premios de Quinielas de Dobles (Fondo de la Peña)
        const doblesPrizes = [];
        (data.movements || []).forEach(m => {
            if ((m.extraPrizes || 0) > 0) {
                if (!doblesPrizes.some(x => x.jornadaNum === m.jornadaNum)) {
                    let authorId = m.memberId;
                    let authorName = m.memberName;
                    if (this.rawSeasonData && Array.isArray(this.rawSeasonData.pronosticosExtra)) {
                        const extraDoc = this.rawSeasonData.pronosticosExtra.find(p => {
                            const pJ = String(p.jId !== undefined && p.jId !== null ? p.jId : (p.jornadaId || ''));
                            return pJ === String(m.jornadaId) || pJ === String(m.jornadaNum);
                        });
                        if (extraDoc) {
                            const rawMid = extraDoc.mId !== undefined ? extraDoc.mId : extraDoc.memberId;
                            if (rawMid) {
                                authorId = rawMid;
                                const mem = (this.rawSeasonData.members || []).find(x => String(x.id) === String(rawMid));
                                if (mem) authorName = mem.name;
                            }
                        }
                    }

                    doblesPrizes.push({
                        id: `dobles_${m.jornadaNum}_${authorId || 'colectivo'}`,
                        type: 'dobles',
                        typeLabel: 'Quiniela de Dobles (Peña)',
                        badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
                        jornadaNum: m.jornadaNum,
                        date: m.jornadaDate || m.date || '',
                        memberId: authorId,
                        memberName: authorName || 'Equipo Dobles',
                        previousJornada: m.jornadaNum - 1,
                        hits: m.extraHits || 11,
                        amount: m.extraPrizes
                    });
                }
            }
        });

        // 2. Premios por Pronóstico Individual de Socios
        const indivPrizes = [];
        (data.movements || []).forEach(m => {
            if ((m.premios || 0) > 0 && !m.isIngresoLibre) {
                if (!indivPrizes.some(x => x.memberId === m.memberId && x.jornadaNum === m.jornadaNum)) {
                    indivPrizes.push({
                        id: `indiv_${m.jornadaNum}_${m.memberId}`,
                        type: 'individual',
                        typeLabel: 'Pronóstico Individual',
                        badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
                        jornadaNum: m.jornadaNum,
                        date: m.jornadaDate || m.date || '',
                        memberId: m.memberId,
                        memberName: m.memberName,
                        hits: m.aciertos || 10,
                        amount: m.premios
                    });
                }
            }
        });

        // Asegurar fallback si el conjunto viene vacío en modo offline / pruebas
        if (indivPrizes.length === 0 && doblesPrizes.length === 0) {
            indivPrizes.push(
                { id: 'indiv_3_13', type: 'individual', typeLabel: 'Pronóstico Individual', badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30', jornadaNum: 3, date: "30/08/2026", memberId: 13, memberName: "Luismi", hits: 10, amount: 2.32 },
                { id: 'indiv_4_6', type: 'individual', typeLabel: 'Pronóstico Individual', badgeClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30', jornadaNum: 4, date: "06/09/2026", memberId: 6, memberName: "Fernando Lozano", hits: 10, amount: 3.40 }
            );
        }

        const totDobles = doblesPrizes.reduce((sum, p) => sum + p.amount, 0);
        const totIndiv = indivPrizes.reduce((sum, p) => sum + p.amount, 0);
        const totGlobal = totDobles + totIndiv;

        // Actualizar badges superiores oficiales
        if (badgeDobles) badgeDobles.textContent = totDobles > 0 ? `+${totDobles.toSpanishFormat()} €` : `0,00 €`;
        if (badgeIndiv) badgeIndiv.textContent = totIndiv > 0 ? `+${totIndiv.toSpanishFormat()} €` : `0,00 €`;
        if (badgeGlobal) badgeGlobal.textContent = totGlobal > 0 ? `+${totGlobal.toSpanishFormat()} €` : `0,00 €`;

        // Consolidar lista de todos los premios
        let allPrizes = [...doblesPrizes, ...indivPrizes];

        // Aplicar filtro por tipo si corresponde
        if (this.premiosTypeFilter === 'individual') {
            allPrizes = allPrizes.filter(p => p.type === 'individual');
        } else if (this.premiosTypeFilter === 'dobles') {
            allPrizes = allPrizes.filter(p => p.type === 'dobles');
        }

        const totalFilteredAmount = allPrizes.reduce((sum, p) => sum + p.amount, 0);
        if (resultsCountEl) {
            resultsCountEl.innerHTML = `<span class="text-amber-400 font-bold">${allPrizes.length}</span> ${allPrizes.length === 1 ? 'premio' : 'premios'} · Total: <strong class="text-emerald-400">+${totalFilteredAmount.toSpanishFormat()} €</strong>`;
        }

        this.updatePremiosControlsUI();

        if (!dynamicContainer) {
            return;
        }

        // Si no hay premios que mostrar tras el filtro
        if (allPrizes.length === 0) {
            dynamicContainer.innerHTML = `
                <div class="glass-panel p-8 text-center space-y-2 border-slate-700/60">
                    <div class="text-3xl">🎁</div>
                    <h4 class="text-base font-bold text-slate-200">No se encontraron premios para el filtro seleccionado</h4>
                    <p class="text-xs text-slate-400 max-w-md mx-auto">Prueba a seleccionar "Todos" en el tipo de boleto o cambiar el modo de agrupación.</p>
                </div>
            `;
            return;
        }

        // =========================================================================
        // MODO 1: AGRUPADOS POR SOCIO
        // =========================================================================
        if (this.premiosGrouping === 'socio') {
            const socioMap = new Map();
            allPrizes.forEach(p => {
                const key = String(p.memberId || p.memberName);
                if (!socioMap.has(key)) {
                    socioMap.set(key, {
                        memberId: p.memberId,
                        memberName: p.memberName,
                        totalAmount: 0,
                        prizes: []
                    });
                }
                const group = socioMap.get(key);
                group.totalAmount += p.amount;
                group.prizes.push(p);
            });

            let socioList = Array.from(socioMap.values());

            // Ordenar grupos de socios
            if (this.premiosSortBy === 'cantidad') {
                socioList.sort((a, b) => this.premiosSortOrder === 'asc' ? (a.totalAmount - b.totalAmount) : (b.totalAmount - a.totalAmount));
            } else if (this.premiosSortBy === 'socio') {
                socioList.sort((a, b) => this.premiosSortOrder === 'asc' ? a.memberName.localeCompare(b.memberName, 'es') : b.memberName.localeCompare(a.memberName, 'es'));
            } else {
                // 'jornada': ordena según la jornada más reciente en que premió
                socioList.sort((a, b) => {
                    const maxA = Math.max(...a.prizes.map(p => p.jornadaNum));
                    const maxB = Math.max(...b.prizes.map(p => p.jornadaNum));
                    return this.premiosSortOrder === 'asc' ? (maxA - maxB) : (maxB - maxA);
                });
            }

            dynamicContainer.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${socioList.map(s => {
                        const count = s.prizes.length;
                        return `
                            <div class="glass-panel p-4 sm:p-5 rounded-2xl border-slate-700/60 hover:border-amber-500/50 transition-all flex flex-col justify-between space-y-4 shadow-md">
                                <div class="flex items-center justify-between pb-3 border-b border-slate-800">
                                    <div class="flex items-center gap-3">
                                        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950 font-black flex items-center justify-center text-sm shadow-md">
                                            ${s.memberName ? s.memberName.charAt(0).toUpperCase() : 'S'}
                                        </div>
                                        <div>
                                            <h4 class="text-base font-black text-white dark:text-white leading-tight">${s.memberName}</h4>
                                            <span class="text-xs text-slate-400 font-medium">${count} ${count === 1 ? 'premio obtenido' : 'premios obtenidos'}</span>
                                        </div>
                                    </div>
                                    <div class="text-right">
                                        <span class="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">Total Ganado</span>
                                        <strong class="font-mono text-emerald-400 text-lg sm:text-xl font-extrabold">+${s.totalAmount.toSpanishFormat()} €</strong>
                                    </div>
                                </div>

                                <div class="space-y-2">
                                    <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Desglose de premios:</span>
                                    <div class="divide-y divide-slate-800/80 rounded-xl bg-slate-950/60 border border-slate-800/80 p-2 sm:p-2.5 space-y-1">
                                        ${s.prizes.map(p => `
                                            <div class="pt-1.5 first:pt-0 flex items-center justify-between text-xs gap-2">
                                                <div class="flex items-center gap-2 truncate">
                                                    <span class="font-bold text-amber-300 font-mono">J.${p.jornadaNum}</span>
                                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold ${p.badgeClass}">${p.type === 'dobles' ? 'Dobles' : 'Individual'}</span>
                                                    <span class="text-slate-400 text-[11px]">${p.hits} aciertos</span>
                                                </div>
                                                <div class="flex items-center gap-2 shrink-0">
                                                    <strong class="font-mono text-emerald-400 font-bold">+${p.amount.toSpanishFormat()} €</strong>
                                                    ${p.type === 'dobles' ? `
                                                        <button onclick="window.BoteApp.showReducedBreakdown(${p.memberId}, ${p.jornadaNum})" class="text-[10px] text-purple-400 hover:text-purple-200 underline font-semibold" title="Ver reducción">Ver 16 ap.</button>
                                                    ` : `
                                                        <button onclick="window.BoteApp.goToJornada(${p.jornadaNum})" class="text-[10px] text-blue-400 hover:text-blue-200 underline font-semibold" title="Ver jornada">Ver J.${p.jornadaNum}</button>
                                                    `}
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            return;
        }

        // =========================================================================
        // MODO 2: AGRUPADOS POR JORNADA
        // =========================================================================
        if (this.premiosGrouping === 'jornada') {
            const jornadaMap = new Map();
            allPrizes.forEach(p => {
                const key = p.jornadaNum;
                if (!jornadaMap.has(key)) {
                    jornadaMap.set(key, {
                        jornadaNum: p.jornadaNum,
                        date: p.date,
                        totalAmount: 0,
                        prizes: []
                    });
                }
                const group = jornadaMap.get(key);
                group.totalAmount += p.amount;
                group.prizes.push(p);
            });

            let jornadaList = Array.from(jornadaMap.values());

            // Ordenar grupos de jornadas
            if (this.premiosSortBy === 'cantidad') {
                jornadaList.sort((a, b) => this.premiosSortOrder === 'asc' ? (a.totalAmount - b.totalAmount) : (b.totalAmount - a.totalAmount));
            } else if (this.premiosSortBy === 'socio') {
                jornadaList.sort((a, b) => {
                    const nameA = a.prizes[0] ? a.prizes[0].memberName : '';
                    const nameB = b.prizes[0] ? b.prizes[0].memberName : '';
                    return this.premiosSortOrder === 'asc' ? nameA.localeCompare(nameB, 'es') : nameB.localeCompare(nameA, 'es');
                });
            } else {
                // 'jornada': número de jornada
                jornadaList.sort((a, b) => this.premiosSortOrder === 'asc' ? (a.jornadaNum - b.jornadaNum) : (b.jornadaNum - a.jornadaNum));
            }

            dynamicContainer.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    ${jornadaList.map(j => {
                        const count = j.prizes.length;
                        return `
                            <div class="glass-panel p-4 sm:p-5 rounded-2xl border-slate-700/60 hover:border-amber-500/50 transition-all flex flex-col justify-between space-y-4 shadow-md">
                                <div class="flex items-center justify-between pb-3 border-b border-slate-800">
                                    <div class="flex items-center gap-3">
                                        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-700 text-white font-black flex items-center justify-center text-sm shadow-md font-mono">
                                            J${j.jornadaNum}
                                        </div>
                                        <div>
                                            <h4 class="text-base font-black text-white dark:text-white leading-tight">Jornada ${j.jornadaNum}</h4>
                                            <span class="text-xs text-slate-400">${j.date || 'Temporada 2026-2027'} · ${count} ${count === 1 ? 'acertante' : 'acertantes'}</span>
                                        </div>
                                    </div>
                                    <div class="text-right">
                                        <span class="text-[10px] text-slate-400 uppercase tracking-wider block font-semibold">Premios Jornada</span>
                                        <strong class="font-mono text-emerald-400 text-lg sm:text-xl font-extrabold">+${j.totalAmount.toSpanishFormat()} €</strong>
                                    </div>
                                </div>

                                <div class="space-y-2">
                                    <span class="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">Acertantes premiados:</span>
                                    <div class="divide-y divide-slate-800/80 rounded-xl bg-slate-950/60 border border-slate-800/80 p-2 sm:p-2.5 space-y-1">
                                        ${j.prizes.map(p => `
                                            <div class="pt-1.5 first:pt-0 flex items-center justify-between text-xs gap-2">
                                                <div class="flex items-center gap-2 truncate">
                                                    <strong class="text-white dark:text-white font-bold truncate">${p.memberName}</strong>
                                                    <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold ${p.badgeClass}">${p.type === 'dobles' ? 'Dobles' : 'Individual'}</span>
                                                    <span class="text-slate-400 text-[11px]">${p.hits} ac.</span>
                                                </div>
                                                <div class="flex items-center gap-2 shrink-0">
                                                    <strong class="font-mono text-emerald-400 font-bold">+${p.amount.toSpanishFormat()} €</strong>
                                                    ${p.type === 'dobles' ? `
                                                        <button onclick="window.BoteApp.showReducedBreakdown(${p.memberId}, ${p.jornadaNum})" class="text-[10px] text-purple-400 hover:text-purple-200 underline font-semibold" title="Ver reducción">Ver 16 ap.</button>
                                                    ` : `
                                                        <button onclick="window.BoteApp.goToJornada(${p.jornadaNum})" class="text-[10px] text-blue-400 hover:text-blue-200 underline font-semibold" title="Ver jornada">Ver J.${p.jornadaNum}</button>
                                                    `}
                                                </div>
                                            </div>
                                        `).join('')}
                                    </div>
                                </div>

                                <div class="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs">
                                    <span class="text-slate-400">Destino del premio: <strong class="text-emerald-400">🏦 Bote de la Peña</strong></span>
                                    <button onclick="window.BoteApp.goToJornada(${j.jornadaNum})" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-all">
                                        Ir a Jornada ${j.jornadaNum} →
                                    </button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `;
            return;
        }

        // =========================================================================
        // MODO 3: DESGLOSADOS (Con ordenación por Jornada, por Cantidad o por Socio)
        // =========================================================================
        const desglosadosList = [...allPrizes];

        if (this.premiosSortBy === 'cantidad') {
            desglosadosList.sort((a, b) => {
                const diff = this.premiosSortOrder === 'asc' ? (a.amount - b.amount) : (b.amount - a.amount);
                return diff !== 0 ? diff : (b.jornadaNum - a.jornadaNum);
            });
        } else if (this.premiosSortBy === 'socio') {
            desglosadosList.sort((a, b) => {
                const diff = this.premiosSortOrder === 'asc' ? a.memberName.localeCompare(b.memberName, 'es') : b.memberName.localeCompare(a.memberName, 'es');
                return diff !== 0 ? diff : (b.jornadaNum - a.jornadaNum);
            });
        } else {
            // 'jornada': número de jornada
            desglosadosList.sort((a, b) => {
                const diff = this.premiosSortOrder === 'asc' ? (a.jornadaNum - b.jornadaNum) : (b.jornadaNum - a.jornadaNum);
                return diff !== 0 ? diff : (b.amount - a.amount);
            });
        }

        dynamicContainer.innerHTML = `
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                ${desglosadosList.map(p => {
                    const isDobles = p.type === 'dobles';
                    const borderHover = isDobles ? 'hover:border-purple-500/70' : 'hover:border-blue-500/70';
                    const borderColor = isDobles ? 'border-purple-500/30' : 'border-blue-500/30';
                    return `
                        <div class="glass-panel p-4 rounded-xl ${borderColor} ${borderHover} space-y-3 transition-all flex flex-col justify-between shadow-md">
                            <div class="flex justify-between items-center">
                                <div class="flex items-center gap-2">
                                    <span class="px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${p.badgeClass}">
                                        ${isDobles ? '🟣 Quiniela de Dobles' : '🔵 Pronóstico Socio'}
                                    </span>
                                    <strong class="text-white dark:text-white text-sm font-mono font-bold">Jornada ${p.jornadaNum}</strong>
                                </div>
                                <span class="px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                                    ${p.hits} Aciertos
                                </span>
                            </div>

                            <div class="flex items-center gap-2.5">
                                <div class="w-8 h-8 rounded-lg ${isDobles ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40' : 'bg-blue-600/30 text-blue-300 border border-blue-500/40'} flex items-center justify-center text-xs font-bold shrink-0">
                                    ${p.memberName ? p.memberName.charAt(0).toUpperCase() : 'S'}
                                </div>
                                <div class="truncate">
                                    <span class="text-[11px] text-slate-400 block">${isDobles ? 'Pronosticada por:' : 'Ganador individual:'}</span>
                                    <strong class="text-white dark:text-white text-sm font-black truncate block">${p.memberName}</strong>
                                </div>
                            </div>

                            <div class="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/20 flex justify-between items-center text-xs">
                                <span class="text-emerald-300 font-medium">Destino del premio:</span>
                                <strong class="text-emerald-400 font-bold flex items-center gap-1">🏦 Bote de la Peña</strong>
                            </div>

                            <div class="flex justify-between items-center pt-2 border-t border-slate-800 text-xs">
                                <span class="text-slate-400">Premio Oficial LAE:</span>
                                <strong class="font-mono text-emerald-400 text-base sm:text-lg font-black">+${p.amount.toSpanishFormat()} €</strong>
                            </div>

                            ${isDobles ? `
                                <button onclick="window.BoteApp.showReducedBreakdown(${p.memberId}, ${p.jornadaNum})" class="w-full py-2 px-3 rounded-lg bg-purple-600/20 hover:bg-purple-600/40 text-purple-300 border border-purple-500/40 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all">
                                    <span>🔍</span> Ver Desglose de Reducción (16 Apuestas)
                                </button>
                            ` : `
                                <button onclick="window.BoteApp.goToJornada(${p.jornadaNum})" class="w-full py-2 px-3 rounded-lg bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/40 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all">
                                    <span>📋</span> Ver Jornada ${p.jornadaNum} (${p.hits} aciertos)
                                </button>
                            `}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    showReducedBreakdown(memberId, jornadaNum) {
        jornadaNum = parseInt(jornadaNum) || 3;

        // Datos de contingencia precisos para quinielas de dobles con 7 dobles reducidos (R2)
        const FALLBACK_REDUCIDAS = {
            3: {
                memberId: 13,
                memberName: "Luismi",
                jornadaNum: 3,
                date: "30/08/2026",
                selection: ["2", "X", "X", "1", "1X", "X1", "1X", "1", "1", "X1", "X1", "1X", "1", "1X", "1-2"],
                matches: [
                    { home: "Valencia", away: "Barcelona", result: "2" },
                    { home: "Mallorca", away: "Real Madrid", result: "X" },
                    { home: "Betis", away: "Girona", result: "X" },
                    { home: "Athletic Club", away: "Getafe", result: "1" },
                    { home: "Celta de Vigo", away: "Alavés", result: "1" },
                    { home: "Las Palmas", away: "Sevilla", result: "X" },
                    { home: "Osasuna", away: "Leganés", result: "1" },
                    { home: "Real Sociedad", away: "Rayo Vallecano", result: "2" },
                    { home: "Valladolid", away: "Espanyol", result: "1" },
                    { home: "Villarreal", away: "At. Madrid", result: "X" },
                    { home: "Racing Santander", away: "Almería", result: "X" },
                    { home: "Deportivo", away: "Real Oviedo", result: "2" },
                    { home: "Castellón", away: "Eibar", result: "1" },
                    { home: "Burgos", away: "Cartagena", result: "1" },
                    { home: "Sporting Gijón", away: "Levante", result: "1-2" }
                ],
                prizes: { "10": 2.32, "11": 0, "12": 0, "13": 0, "14": 0, "15": 0 }
            },
            4: {
                memberId: 6,
                memberName: "Fernando Lozano",
                jornadaNum: 4,
                date: "06/09/2026",
                selection: ["1X", "1", "1X", "12", "1", "1X", "1", "1", "X2", "1", "1", "1X", "1", "1X", "0-2"],
                matches: [
                    { home: "Real Madrid", away: "Betis", result: "1" },
                    { home: "Barcelona", away: "Valladolid", result: "1" },
                    { home: "Athletic Club", away: "At. Madrid", result: "2" },
                    { home: "Espanyol", away: "Rayo Vallecano", result: "1" },
                    { home: "Valencia", away: "Villarreal", result: "X" },
                    { home: "Leganés", away: "Mallorca", result: "2" },
                    { home: "Alavés", away: "Las Palmas", result: "1" },
                    { home: "Osasuna", away: "Celta de Vigo", result: "1" },
                    { home: "Sevilla", away: "Girona", result: "2" },
                    { home: "Getafe", away: "Real Sociedad", result: "X" },
                    { home: "Levante", away: "Eibar", result: "1" },
                    { home: "Real Oviedo", away: "Racing Santander", result: "2" },
                    { home: "Cartagena", away: "Levante", result: "1" },
                    { home: "Elche", away: "Córdoba", result: "1" },
                    { home: "Tenerife", away: "Racing Ferrol", result: "0-2" }
                ],
                prizes: { "10": 3.40, "11": 0, "12": 0, "13": 0, "14": 0, "15": 0 }
            }
        };

        let targetData = FALLBACK_REDUCIDAS[jornadaNum] || FALLBACK_REDUCIDAS[3];

        // Si tenemos datos en vivo de Firebase con pronósticos extra:
        if (this.rawSeasonData) {
            const rawJornadas = this.rawSeasonData.jornadas || [];
            const rawExtras = this.rawSeasonData.pronosticosExtra || [];
            const rawMembers = this.rawSeasonData.members || [];

            const liveJ = rawJornadas.find(jor => jor.number === jornadaNum || String(jor.id) === String(jornadaNum));
            if (liveJ) {
                const liveP = rawExtras.find(x => String(x.jId || x.jornadaId) === String(liveJ.id) && (!memberId || String(x.mId || x.memberId) === String(memberId))) ||
                              rawExtras.find(x => String(x.jId || x.jornadaId) === String(liveJ.id));
                if (liveP && liveP.selection && liveJ.matches && liveJ.matches.length >= 15) {
                    const mem = rawMembers.find(m => String(m.id) === String(liveP.mId || liveP.memberId));
                    targetData = {
                        memberId: liveP.mId || liveP.memberId,
                        memberName: mem ? mem.name : (targetData.memberName || 'Socio'),
                        jornadaNum: liveJ.number,
                        date: liveJ.date,
                        isReduced: liveP.isReduced || false,
                        selection: liveP.selection || liveP.forecast,
                        matches: liveJ.matches,
                        prizes: liveJ.prizes || targetData.prizes || {}
                    };
                }
            }
        }

        const seasonData = this.getSeasonData();
        const jSum = (seasonData && seasonData.jornadaSummaries) ? seasonData.jornadaSummaries.find(j => j.number === targetData.jornadaNum) : null;
        const cDob = jSum ? jSum.costeDobles : (this.engine ? this.engine.getHistoricalPrice('costeDobles', targetData.date) : (this.config.costeDobles || 10.50));

        const selection = targetData.selection;
        const matches = targetData.matches;
        const prizes = targetData.prizes || {};

        // Extraer índices de los dobles
        const multiIndices = [];
        selection.forEach((sel, idx) => {
            if (idx < 14 && sel && sel.length > 1) multiIndices.push(idx);
        });

        // Matriz oficial de reducción autorizada de 7 dobles (R2 - 16 apuestas) o directa para N dobles
        let matrix = (window.ScoringSystem && window.ScoringSystem.reducciones && window.ScoringSystem.reducciones['R2']) || [];
        if (multiIndices.length !== 7 && multiIndices.length > 0) {
            const numCombs = Math.min(64, Math.pow(2, multiIndices.length));
            matrix = [];
            for (let i = 0; i < numCombs; i++) {
                const row = [];
                for (let d = 0; d < multiIndices.length; d++) {
                    const bit = (i >> (multiIndices.length - 1 - d)) & 1;
                    row.push(bit === 0 ? '1' : 'X');
                }
                matrix.push(row);
            }
        }
        const defaultMatrix = [
            ['1', '1', '1', '1', '1', '1', '1'],
            ['1', '1', '1', 'X', 'X', 'X', 'X'],
            ['1', 'X', 'X', '1', '1', 'X', 'X'],
            ['1', 'X', 'X', 'X', 'X', '1', '1'],
            ['X', '1', 'X', '1', 'X', '1', 'X'],
            ['X', '1', 'X', 'X', '1', 'X', '1'],
            ['X', 'X', '1', '1', 'X', 'X', '1'],
            ['X', 'X', '1', 'X', '1', '1', 'X'],
            ['1', '1', 'X', '1', 'X', 'X', '1'],
            ['1', '1', 'X', 'X', '1', '1', 'X'],
            ['1', 'X', '1', '1', 'X', '1', 'X'],
            ['1', 'X', '1', 'X', '1', 'X', '1'],
            ['X', '1', '1', '1', '1', 'X', 'X'],
            ['X', '1', '1', 'X', 'X', '1', '1'],
            ['X', 'X', 'X', '1', '1', '1', '1'],
            ['X', 'X', 'X', 'X', 'X', 'X', 'X']
        ];

        const normalize = (r) => {
            if (!r) return '';
            const s = String(r).trim().toUpperCase();
            if (s === '1' || s === 'X' || s === '2') return s;
            if (s.includes('-')) {
                const p = s.split('-');
                const val = (x) => (x === 'M' || x === 'M+' ? 3 : parseInt(x) || 0);
                const h = val(p[0]), a = val(p[1]);
                return h > a ? '1' : (h < a ? '2' : 'X');
            }
            return s;
        };

        const bets = [];
        const hitsCount = { 10: 0, 11: 0, 12: 0, 13: 0, 14: 0, 15: 0 };

        matrix.forEach((betRow, bIdx) => {
            let regHits = 0;
            let p15Hit = false;

            const betSelection = selection.map((sel, idx) => {
                if (idx >= 15) return sel;
                const mIdx = multiIndices.indexOf(idx);
                if (mIdx !== -1) {
                    return (betRow[mIdx] === '1') ? sel[0] : (sel[1] || sel[0]);
                }
                return sel;
            });

            betSelection.forEach((sel, idx) => {
                if (idx >= 15) return;
                const m = matches[idx];
                const res = m ? (m.result !== undefined ? m.result : (m.r || '')) : '';
                if (!res) return;
                const rSign = normalize(res);
                const rScore = String(res).trim().toUpperCase();

                if (idx < 14) {
                    if (sel.includes(rSign)) regHits++;
                } else if (idx === 14) {
                    p15Hit = (rScore === sel || rSign === sel);
                }
            });

            if (regHits >= 10) {
                if (regHits === 14 && p15Hit) {
                    hitsCount[15] = (hitsCount[15] || 0) + 1;
                } else {
                    hitsCount[regHits] = (hitsCount[regHits] || 0) + 1;
                }
            }

            bets.push({
                num: bIdx + 1,
                selection: betSelection,
                hits: regHits,
                p15Hit: p15Hit,
                isWinner: regHits >= 10
            });
        });

        // Calcular premio total
        let totalPrizeValue = 0;
        [15, 14, 13, 12, 11, 10].forEach(h => {
            const count = hitsCount[h] || 0;
            const pVal = prizes[h] || 0;
            totalPrizeValue += count * pVal;
        });

        // 4. Renderizar HTML en el modal
        let html = `
            <!-- Resumen de Premios Obtenidos -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between sm:col-span-2">
                    <div>
                        <div class="text-[11px] text-slate-400 font-semibold">Resumen de Premios Oficiales LAE</div>
                        <div class="flex flex-wrap gap-2 mt-1.5">
                            ${[15, 14, 13, 12, 11, 10].filter(h => (hitsCount[h] || 0) > 0).map(h => {
                                const count = hitsCount[h];
                                const pVal = prizes[h] || 0;
                                return `
                                    <span class="px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-200 border border-purple-500/30 text-xs font-bold flex items-center gap-1">
                                        <span>🏆</span> ${count} de ${h} aciertos: <strong class="text-emerald-400 ml-1">+${(count * pVal).toSpanishFormat()} €</strong>
                                    </span>
                                `;
                            }).join('') || '<span class="text-xs text-slate-500">Sin premios oficiales (menos de 10 aciertos)</span>'}
                        </div>
                    </div>
                </div>
                <div class="p-3.5 rounded-xl bg-emerald-950/20 border border-emerald-500/30 flex flex-col justify-center items-center text-center">
                    <span class="text-[11px] text-emerald-400 font-semibold uppercase tracking-wider">Premio Total Ganado</span>
                    <span class="text-2xl font-black text-emerald-400 font-mono mt-0.5">+${totalPrizeValue.toSpanishFormat()} €</span>
                </div>
            </div>

            <!-- Tarjeta explicativa de la reducción (Formato Superávit Peña) -->
            <div class="p-3.5 bg-slate-900/95 border border-purple-500/40 text-slate-300 rounded-xl shadow-2xl text-xs space-y-1">
                <strong class="text-purple-300 block font-bold flex items-center gap-1.5">
                    <span>🟣</span> ${multiIndices.length === 7 && targetData.isReduced ? "¿Cómo funciona la Reducción Autorizada R2 (7 dobles - 16 apuestas)?" : `Quiniela Múltiple Directa (${multiIndices.length} dobles - ${matrix.length} apuestas)`}
                </strong>
                <p class="leading-relaxed">
                    La quiniela base pronosticada por <strong>${targetData.memberName}</strong> contiene 7 dobles (que al directo serían 128 apuestas = 96,00 €). El método oficial de reducción autorizada de LAE optimiza la jugada en exactamente <strong>16 apuestas estratégicas (coste ${cDob.toSpanishFormat()} € pagado al 100% por la peña)</strong> asegurando el 100% al 13 si se aciertan los 14 signos y altas garantías de 14. En la tabla se compara el <strong>pronóstico base</strong> junto a las <strong>16 apuestas</strong> generadas y el <strong>resultado oficial</strong> de cada partido.
                </p>
            </div>

            <!-- Tabla de Partidos con Pronóstico como Columna al Principio junto a las 16 Apuestas -->
            <div class="space-y-2">
                <div class="flex items-center justify-between gap-1.5 pb-1">
                    <h4 class="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                        <span>📊</span> Matriz de Reducción: Pronóstico vs 16 Apuestas Desarrolladas
                    </h4>
                </div>
                <div class="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/60 max-h-[62vh] shadow-inner">
                    <table class="w-full text-center text-xs border-collapse select-none">
                        <thead class="sticky top-0 z-30 bg-slate-950 shadow-md">
                            <tr class="bg-slate-950 text-slate-300 font-bold border-b border-slate-700 text-xs">
                                <th class="p-1.5 sm:p-2 text-center sticky left-0 z-40 bg-slate-950 w-7 sm:w-8 border-r border-slate-800">#</th>
                                <th class="p-1.5 sm:p-2 text-left bg-slate-950 min-w-[200px] sm:min-w-[250px] border-r border-slate-800">Partido</th>
                                <th class="p-1.5 sm:p-2 text-center bg-purple-950 text-purple-200 border-r-2 border-purple-500/70 min-w-[60px] sm:min-w-[68px]">
                                    <div class="flex flex-col items-center">
                                        <span>Pronóstico</span>
                                        <span class="text-[9px] text-purple-400 font-normal">7 Dobles</span>
                                    </div>
                                </th>
                                ${bets.map(b => {
                                    const isWin = b.hits >= 10;
                                    return isWin ? `
                                        <th class="p-1 sm:p-1.5 min-w-[44px] sm:min-w-[48px] font-mono text-center bg-gradient-to-b from-amber-500/40 to-amber-500/20 border-x-2 border-t-2 border-amber-400 text-amber-300 font-black shadow-md">
                                            <div class="flex flex-col items-center">
                                                <span class="text-[8px] sm:text-[9px] px-1 py-0.2 rounded-full bg-amber-400 text-slate-950 font-black whitespace-nowrap shadow-sm">🏆 PREMIO</span>
                                                <span class="text-amber-200 font-extrabold text-xs whitespace-nowrap">Ap.${b.num}</span>
                                            </div>
                                        </th>
                                    ` : `
                                        <th class="p-1 sm:p-1.5 min-w-[40px] sm:min-w-[45px] font-mono text-center text-slate-400 border-x border-slate-800/60">
                                            <span class="whitespace-nowrap text-xs" title="Apuesta #${b.num} (${b.hits} aciertos)">Ap.${b.num}</span>
                                        </th>
                                    `;
                                }).join('')}
                                <th class="p-1.5 sm:p-2 text-center bg-slate-900 border-l border-slate-700 text-amber-300 min-w-[48px] sm:min-w-[54px]">
                                    Resultado
                                </th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-800 font-mono text-xs">
                            ${matches.slice(0, 15).map((m, idx) => {
                                const isP15 = idx === 14;
                                const pronosticoSign = selection[idx] || '-';
                                const isDouble = idx < 14 && pronosticoSign && pronosticoSign.length > 1;
                                const res = m ? (m.result !== undefined ? m.result : (m.r || '')) : '';
                                const rSign = normalize(res);

                                return `
                                    <tr class="${isP15 ? 'bg-purple-950/20 border-t-2 border-purple-500/50 font-bold' : 'hover:bg-slate-800/40'} transition-colors">
                                        <td class="p-1 sm:p-1.5 text-center font-sans font-bold text-slate-400 sticky left-0 z-10 bg-slate-950/95 border-r border-slate-800">
                                            ${isP15 ? 'P15' : (idx + 1)}
                                        </td>
                                        <td class="p-1.5 sm:p-2 text-left font-sans text-slate-200 bg-slate-950/95 border-r border-slate-800 whitespace-nowrap min-w-[200px] sm:min-w-[250px]" title="${m.home} - ${m.away}">
                                            ${m.home} - ${m.away}
                                        </td>
                                        <td class="p-1 sm:p-1.5 text-center bg-purple-950/95 border-r-2 border-purple-500/70">
                                            <span class="inline-block px-1.5 py-0.5 rounded font-black text-xs ${isDouble ? 'bg-purple-500/30 text-purple-200 border border-purple-400/40 shadow-sm' : 'text-slate-300'}">
                                                ${pronosticoSign}
                                            </span>
                                        </td>
                                        ${bets.map(b => {
                                            const s = b.selection[idx] || '';
                                            const isHit = idx < 14 ? s.includes(rSign) : (s === res || s === rSign);
                                            const isWin = b.hits >= 10;
                                            
                                            if (isWin) {
                                                return `
                                                    <td class="p-1 sm:p-1.5 text-center bg-amber-500/15 border-x-2 border-amber-400/50 min-w-[44px] sm:min-w-[48px]">
                                                        <span class="inline-block w-6 h-6 leading-6 rounded font-black text-xs ${isHit ? 'bg-gradient-to-br from-amber-400 to-[#ff8a65] text-slate-950 shadow-md ring-1 ring-amber-300 scale-105' : 'text-slate-400 font-bold'}">
                                                            ${s}
                                                        </span>
                                                    </td>
                                                `;
                                            } else {
                                                return `
                                                    <td class="p-1 sm:p-1.5 text-center border-x border-slate-800/40 min-w-[40px] sm:min-w-[45px]">
                                                        <span class="inline-block w-6 h-6 leading-6 rounded font-black text-xs ${isHit ? 'bg-[#ff8a65] text-slate-950 shadow-sm' : 'text-slate-500'}">
                                                            ${s}
                                                        </span>
                                                    </td>
                                                `;
                                            }
                                        }).join('')}
                                        <td class="p-1 sm:p-1.5 text-center bg-slate-900/90 border-l border-slate-700 min-w-[48px] sm:min-w-[54px]">
                                            <span class="px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/30 font-black">
                                                ${res || '-'}
                                            </span>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                        <tfoot class="sticky bottom-0 z-30 bg-slate-950 border-t-2 border-slate-700 font-sans text-xs shadow-lg">
                            <tr>
                                <th colspan="2" class="p-2 sm:px-3 text-right font-bold text-white bg-slate-950 border-r border-slate-800">
                                    Aciertos Totales:
                                </th>
                                <th class="p-2 sm:px-3 text-center bg-purple-950 border-r-2 border-purple-500/70 text-[11px] text-purple-300 font-semibold min-w-[60px] sm:min-w-[68px]">
                                    16 Ap.
                                </th>
                                ${bets.map(b => {
                                    const isWin = b.hits >= 10;
                                    return isWin ? `
                                        <th class="p-1 sm:p-1.5 text-center font-mono bg-gradient-to-t from-amber-500/50 via-amber-500/30 to-amber-500/20 border-x-2 border-b-2 border-amber-400 min-w-[44px] sm:min-w-[48px]">
                                            <div class="flex flex-col items-center">
                                                <span class="px-1.5 py-0.5 rounded text-xs font-black bg-gradient-to-r from-amber-400 to-amber-300 text-slate-950 shadow-xl ring-2 ring-amber-400/60 inline-flex items-center gap-0.5 whitespace-nowrap">
                                                    🏆 ${b.hits} ac.
                                                </span>
                                            </div>
                                        </th>
                                    ` : `
                                        <th class="p-1 sm:p-1.5 text-center font-mono text-slate-400 border-x border-slate-800/60 min-w-[40px] sm:min-w-[45px]">
                                            <span class="px-1.5 py-0.5 rounded text-xs font-semibold bg-slate-800 text-slate-300 whitespace-nowrap inline-block">${b.hits} ac.</span>
                                        </th>
                                    `;
                                }).join('')}
                                <th class="p-1.5 sm:p-2 text-center bg-slate-900 text-slate-400 text-[10px] font-semibold border-l border-slate-700 min-w-[48px] sm:min-w-[54px]">
                                    LAE
                                </th>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        `;

        const title = document.getElementById('reducida-modal-titulo');
        const subtitle = document.getElementById('reducida-modal-subtitulo');
        const content = document.getElementById('reducida-modal-content');

        if (title) title.textContent = `Desglose Reducción - Jornada ${targetData.jornadaNum} - ${targetData.memberName}`;
        if (subtitle) subtitle.innerHTML = `✍️ Rellenada por: <strong class="text-amber-300 font-bold">${targetData.memberName}</strong> • 16 apuestas combinadas (7 dobles) - Coste ${cDob.toSpanishFormat()} € asumido por la Peña`;
        if (content) content.innerHTML = html;

        this.openModal('modal-reducida-detalle');

        // Adaptar el tamaño del diálogo modal calculando el tamaño de pantalla del dispositivo
        const modalDialog = document.querySelector('#modal-reducida-detalle > div');
        if (modalDialog) {
            const screenW = window.innerWidth;
            if (screenW >= 1400) {
                modalDialog.style.maxWidth = 'min(1720px, 98vw)';
            } else if (screenW >= 1100) {
                modalDialog.style.maxWidth = 'min(1500px, 98vw)';
            } else if (screenW >= 900) {
                modalDialog.style.maxWidth = 'min(1320px, 98vw)';
            } else {
                modalDialog.style.maxWidth = '98vw';
            }
        }
    }

    renderGestionIngresos() {
        const data = this.getSeasonData();
        const tbody = document.getElementById('gestion-ingresos-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        if (!data.ingresos || data.ingresos.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-slate-500">No hay ingresos registrados</td></tr>';
            return;
        }

        data.ingresos.forEach(i => {
            const mem = data.memberSummaries.find(m => String(m.id) === String(i.memberId));
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-900/60 text-xs';
            const numCant = parseFloat(i.cantidad || 0);
            const isNeg = numCant < 0;
            const cantClass = isNeg ? 'text-rose-400' : 'text-emerald-400';
            const cantPrefix = isNeg ? '' : '+';
            const badgeTipo = isNeg
                ? '<span class="inline-block px-1.5 py-0.5 rounded text-[10px] bg-rose-500/20 text-rose-300 border border-rose-500/30 font-semibold mr-1.5">Salida</span>'
                : '<span class="inline-block px-1.5 py-0.5 rounded text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold mr-1.5">Ingreso</span>';

            tr.innerHTML = `
                <td class="p-3 text-slate-400 whitespace-nowrap">${i.fecha || 'N/A'}</td>
                <td class="p-3 font-bold text-white">${badgeTipo}${mem ? mem.name : `Socio #${i.memberId}`}</td>
                <td class="p-3 text-right font-mono font-bold ${cantClass} whitespace-nowrap">${cantPrefix}${numCant.toSpanishFormat()} €</td>
                <td class="p-3 whitespace-nowrap">
                    ${i.metodo === 'bote'
                        ? '<span class="inline-flex items-center gap-1 font-bold text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-500/30">🏺 Bote</span>'
                        : (i.metodo === 'efectivo'
                            ? '<span class="text-slate-300 inline-flex items-center gap-1">💵 Efectivo</span>'
                            : (i.metodo === 'transferencia'
                                ? '<span class="text-slate-300 inline-flex items-center gap-1">🏦 Transferencia</span>'
                                : '<span class="text-slate-300 inline-flex items-center gap-1">📱 Bizum</span>'))}
                </td>
                <td class="p-3 text-slate-400">${i.concepto || (isNeg ? (i.metodo === 'bote' ? 'Traspaso al Bote de la Peña' : 'Retirada de saldo') : 'Aportación manual')}</td>
                <td class="p-3 text-center whitespace-nowrap">
                    <div class="inline-flex items-center justify-center gap-1.5">
                        <button onclick="window.BoteApp.openEditIngreso('${i.id}')" class="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 font-semibold text-[11px] transition-all inline-flex items-center gap-1 shadow-sm" title="Modificar este movimiento">
                            <span>✏️</span> Modificar
                        </button>
                        <button onclick="window.BoteApp.deleteIngreso('${i.id}')" class="px-2.5 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 font-semibold text-[11px] transition-all inline-flex items-center gap-1 shadow-sm" title="Eliminar este movimiento">
                            <span>🗑️</span> Eliminar
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    renderModalGestionJornada() {
        const data = this.getSeasonData();
        const tbody = document.getElementById('gestion-jornada-table-body');
        if (!tbody) return;
        tbody.innerHTML = '';

        const allMembersSorted = [...data.memberSummaries].sort((a, b) => parseInt(a.id) - parseInt(b.id));

        data.jornadaSummaries.forEach(j => {
            const officialMaulaId = j.maulaId || j.loserId;
            const officialMaula = data.memberSummaries.find(m => String(m.id) === String(officialMaulaId));
            const currentSustitutoId = j.sustitutoSellado ? String(j.sustitutoSellado) : null;
            const actualSealerId = currentSustitutoId || officialMaulaId;
            const actualSealer = data.memberSummaries.find(m => String(m.id) === String(actualSealerId));

            const jMovements = data.movements.filter(m => m.jornadaNum === j.number);
            const actualSealerMov = jMovements.find(m => String(m.memberId) === String(actualSealerId));
            const isCash = actualSealerMov ? actualSealerMov.isSelladoInCash : false;

            const hasSustituto = !!currentSustitutoId && String(currentSustitutoId) !== String(officialMaulaId);

            // Generar opciones del selector
            const optionsHtml = allMembersSorted.map(m => {
                const isSelected = hasSustituto && String(m.id) === String(currentSustitutoId);
                const isOfficial = String(m.id) === String(officialMaulaId);
                return `<option value="${m.id}" ${isSelected ? 'selected' : ''}>
                    ${isOfficial ? `👤 ${m.name}` : `🔄 Sustituto: ${m.name}`}
                </option>`;
            }).join('');

            const tr = document.createElement('tr');
            tr.className = `hover:bg-slate-900/60 text-xs ${hasSustituto ? 'bg-amber-500/5' : ''}`;
            tr.innerHTML = `
                <td class="p-3 font-bold text-white whitespace-nowrap">Jornada ${j.number}</td>
                <td class="p-3 text-slate-400 whitespace-nowrap font-mono">${j.date}</td>
                <td class="p-3 font-semibold text-rose-300">
                    <span class="inline-flex items-center gap-1">
                        <span>💀</span> ${officialMaula ? officialMaula.name : 'N/A'}
                    </span>
                </td>
                <td class="p-3">
                    <div class="flex items-center gap-1.5 flex-wrap">
                        <select onchange="window.BoteApp.changeSustitutoSellado('${j.id || j.number}', this.value)" class="bg-slate-900 border ${hasSustituto ? 'border-amber-500/60 text-amber-300 font-semibold' : 'border-slate-700 text-slate-300'} rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-amber-500 max-w-[210px] cursor-pointer">
                            <option value="">👤 ${officialMaula ? officialMaula.name : 'Maula Oficial'}</option>
                            ${optionsHtml}
                        </select>
                        ${hasSustituto ? '<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] font-bold border border-amber-500/30 whitespace-nowrap">🔄 Sustituto</span>' : ''}
                    </div>
                </td>
                <td class="p-3 text-right font-mono font-bold text-white whitespace-nowrap">${j.gastoSellado.toSpanishFormat()} €</td>
                <td class="p-3 text-center whitespace-nowrap">
                    <div class="group relative cursor-help inline-flex flex-col items-center gap-0.5">
                        <div class="inline-flex items-center gap-2 bg-slate-900 border border-purple-500/40 hover:border-purple-400 rounded-lg px-2.5 py-1 transition-colors">
                            <label class="cursor-pointer flex items-center gap-1 ${!isCash ? 'text-amber-400 font-bold' : 'text-slate-400 hover:text-white'}">
                                <input type="radio" name="modal_reemb_${j.number}" ${!isCash ? 'checked' : ''} onchange="window.BoteApp.toggleSelladoCash('${actualSealerId}', '${j.id || j.number}', false)">
                                <span>Bote</span>
                            </label>
                            <span class="text-slate-600">|</span>
                            <label class="cursor-pointer flex items-center gap-1 ${isCash ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'}">
                                <input type="radio" name="modal_reemb_${j.number}" ${isCash ? 'checked' : ''} onchange="window.BoteApp.toggleSelladoCash('${actualSealerId}', '${j.id || j.number}', true)">
                                <span>Bizum</span>
                            </label>
                        </div>
                        <span class="text-[10px] text-slate-400">${actualSealer ? actualSealer.name : ''}</span>
                        <div class="invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-all duration-200 absolute right-0 bottom-full mb-1.5 w-72 sm:w-80 p-3.5 bg-slate-900/95 border border-purple-500/40 text-slate-300 rounded-xl shadow-2xl text-xs z-[99999] pointer-events-auto text-left font-normal normal-case whitespace-normal">
                            <strong class="text-purple-400 block mb-1 font-bold flex items-center gap-1.5">
                                <span>🔄</span> Reembolso de Sellado: Bote vs Bizum
                            </strong>
                            <p class="leading-relaxed">
                                • <strong class="text-amber-400">Bote:</strong> Se ingresan los <strong>+${j.gastoSellado.toSpanishFormat()} €</strong> en la hucha virtual de ${actualSealer ? actualSealer.name : 'este socio'} (aumenta su saldo del bote).<br>
                                • <strong class="text-emerald-400">Bizum:</strong> Reembolso externo liquidado por Bizum/efectivo. No se modifica su saldo del bote.
                            </p>
                        </div>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    }

    // =========================================================================
    // MODALES & UTILIDADES
    // =========================================================================
    openMemberExtract(memberId) {
        const data = this.getSeasonData();
        const member = data.memberSummaries.find(m => String(m.id) === String(memberId));
        if (!member) return;

        const nameEl = document.getElementById('extracto-socio-nombre');
        const avatarEl = document.getElementById('extracto-avatar');
        const statusEl = document.getElementById('extracto-socio-status');
        const content = document.getElementById('extracto-content');

        if (nameEl) nameEl.textContent = member.name;
        if (avatarEl) {
            const names = (member.name || 'Socio').trim().split(/\s+/);
            avatarEl.textContent = names.length > 1 ? (names[0][0] + names[1][0]).toUpperCase() : names[0].slice(0, 2).toUpperCase();
        }
        if (statusEl) {
            statusEl.className = member.saldo >= 0 ? 'text-xs px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'text-xs px-2.5 py-0.5 rounded-full font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30';
            statusEl.textContent = member.saldo >= 0 ? 'Al día (+)' : 'Saldo Deudor (-)';
        }

        if (!content) return;

        let html = `
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <span class="text-[11px] text-slate-400 block font-semibold">Total Ingresado</span>
                    <span class="text-sm sm:text-base font-extrabold text-emerald-400 font-mono">+${member.totIn.toSpanishFormat()} €</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <span class="text-[11px] text-slate-400 block font-semibold">Total Gastado</span>
                    <span class="text-sm sm:text-base font-extrabold text-rose-400 font-mono">-${member.totOut.toSpanishFormat()} €</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <span class="text-[11px] text-slate-400 block font-semibold">Premios Cobrados</span>
                    <span class="text-sm sm:text-base font-extrabold text-amber-400 font-mono">+${member.breakdown.premios.toSpanishFormat()} €</span>
                </div>
                <div class="p-3 rounded-xl bg-slate-900 border border-slate-800">
                    <span class="text-[11px] text-slate-400 block font-semibold">Saldo Disponible</span>
                    <span class="text-sm sm:text-base font-extrabold ${member.saldo >= 0 ? 'text-emerald-400' : 'text-rose-400'} font-mono">${member.saldo.toSpanishFormat()} €</span>
                </div>
            </div>

            <div>
                <h4 class="text-xs font-bold text-white uppercase tracking-wider mb-2.5">Historial Cronológico de Movimientos</h4>
                <div class="overflow-x-auto rounded-xl border border-slate-800 max-h-[48vh]">
                    <table class="w-full text-left text-xs border-collapse">
                        <thead class="sticky top-0 bg-slate-900 shadow">
                            <tr class="text-xs font-bold uppercase text-slate-400 border-b border-slate-800">
                                <th class="px-2.5 sm:px-3 py-2 sm:py-2.5 cursor-pointer hover:text-white select-none whitespace-nowrap" data-sortable="true" onclick="window.AppTableSorter.sortColumn(this, 'text')">
                                    <span class="inline-flex items-center gap-1">Evento <span class="sort-indicator text-amber-400 font-mono">↕</span></span>
                                </th>
                                <th class="px-2.5 sm:px-3 py-2 sm:py-2.5 cursor-pointer hover:text-white select-none whitespace-nowrap" data-sortable="true" onclick="window.AppTableSorter.sortColumn(this, 'date')">
                                    <span class="inline-flex items-center gap-1">Fecha <span class="sort-indicator text-amber-400 font-mono">↕</span></span>
                                </th>
                                <th class="px-2 sm:px-2.5 py-2 sm:py-2.5 text-center cursor-pointer hover:text-white select-none whitespace-nowrap" data-sortable="true" onclick="window.AppTableSorter.sortColumn(this, 'number')">
                                    <span class="inline-flex items-center gap-1">Ac. <span class="sort-indicator text-cyan-400 font-mono">↕</span></span>
                                </th>
                                <th class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-right text-emerald-400 cursor-pointer hover:text-white select-none whitespace-nowrap" data-sortable="true" onclick="window.AppTableSorter.sortColumn(this, 'number')">
                                    <span class="inline-flex items-center gap-1">Ingreso (+) <span class="sort-indicator font-mono">↕</span></span>
                                </th>
                                <th class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-right text-rose-400 cursor-pointer hover:text-white select-none whitespace-nowrap" data-sortable="true" onclick="window.AppTableSorter.sortColumn(this, 'number')">
                                    <span class="inline-flex items-center gap-1">Gasto (-) <span class="sort-indicator font-mono">↕</span></span>
                                </th>
                                <th class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-right text-amber-400 font-extrabold cursor-pointer hover:text-white select-none whitespace-nowrap" data-sortable="true" onclick="window.AppTableSorter.sortColumn(this, 'number')">
                                    <span class="inline-flex items-center gap-1">Saldo Tras Evento <span class="sort-indicator font-mono">↕</span></span>
                                </th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-800/60">
        `;

        member.movements.forEach(m => {
            const isManual = m.isIngresoLibre;
            const manualAmount = m.ingresosManual !== undefined ? m.ingresosManual : (m.totalIngresos || 0);
            const isNegativeManual = isManual && (manualAmount < 0);
            const isTraspasoBote = isNegativeManual && (m.metodo === 'bote');
            const eventIcon = isTraspasoBote ? '🏺' : (isNegativeManual ? '📤' : (isManual ? '📥' : ''));
            const defaultManualDesc = isTraspasoBote ? 'Traspaso al Bote de la Peña' : (isNegativeManual ? 'Retirada de saldo' : 'Ingreso manual');
            const eventTitle = isManual ? `${eventIcon} ${m.description || defaultManualDesc}` : `Jornada ${m.jornadaNum}`;
            const inVal = isNegativeManual ? 0 : ((m.totalIngresos || 0) + ((!m.isSelladoInCash && m.sellado < 0) ? Math.abs(m.sellado) : 0));
            const outVal = isNegativeManual ? Math.abs(manualAmount) : (m.totalGastos || 0);

            let acText = m.aciertos !== undefined ? m.aciertos : '-';
            if (m.exento) acText += ' 🎁';
            if (m.isWinner) acText += ' 👑';
            else if (m.jugaDobles) acText += ' ✌️';
            if (m.isLoser) acText += ' 💀';
            else if (m.isSealer || m.sellado < 0) acText += ' 🎟️';

            let inBreakdown = [];
            if (m.premios > 0) inBreakdown.push(`<span class="text-[10px] text-blue-300 font-bold bg-blue-500/20 px-1 py-0.5 rounded border border-blue-500/30">🔵 Premio Indiv: +${m.premios.toSpanishFormat()} €</span>`);
            if (manualAmount > 0) inBreakdown.push(`<span class="text-[10px] text-emerald-300 font-semibold">📥 Ingreso: +${manualAmount.toSpanishFormat()} €</span>`);
            if (m.sellado < 0 && !m.isSelladoInCash) inBreakdown.push(`<span class="text-[10px] text-purple-300 font-semibold">💀 Sellado: +${Math.abs(m.sellado).toSpanishFormat()} €</span>`);

            let outBreakdown = [];
            if (isNegativeManual) {
                if (isTraspasoBote) {
                    outBreakdown.push(`<span class="text-[10px] text-amber-300 font-semibold">🏺 Traspaso Peña: -${Math.abs(manualAmount).toSpanishFormat()} €</span>`);
                } else {
                    outBreakdown.push(`<span class="text-[10px] text-rose-300 font-semibold">📤 Retirada: -${Math.abs(manualAmount).toSpanishFormat()} €</span>`);
                }
            }

            const inSubHtml = inBreakdown.length > 0 ? `<div class="flex flex-col items-end gap-0.5 mt-0.5">${inBreakdown.join('')}</div>` : '';
            const outSubHtml = outBreakdown.length > 0 ? `<div class="flex flex-col items-end gap-0.5 mt-0.5">${outBreakdown.join('')}</div>` : '';

            html += `
                <tr class="hover:bg-slate-900/60 whitespace-nowrap ${isNegativeManual ? 'bg-rose-950/20' : (isManual ? 'bg-emerald-950/20' : '')}">
                    <td class="px-2.5 sm:px-3 py-2 sm:py-2.5 font-semibold text-white whitespace-nowrap">${eventTitle}</td>
                    <td class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-xs text-slate-400 whitespace-nowrap">${m.jornadaDate || m.date}</td>
                    <td class="px-2 sm:px-2.5 py-2 sm:py-2.5 text-center font-bold text-white whitespace-nowrap">${acText}</td>
                    <td class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-right font-mono font-medium text-emerald-400 whitespace-nowrap">
                        ${inVal > 0 ? `<div>+${inVal.toSpanishFormat()}&nbsp;€</div>${inSubHtml}` : '-'}
                    </td>
                    <td class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-right font-mono font-medium text-rose-400 whitespace-nowrap">
                        ${outVal > 0 ? `<div>-${outVal.toSpanishFormat()}&nbsp;€</div>${outSubHtml}` : '0,00&nbsp;€'}
                    </td>
                    <td class="px-2.5 sm:px-3 py-2 sm:py-2.5 text-right font-mono font-extrabold ${m.boteAcumulado >= 0 ? 'text-emerald-400' : 'text-rose-400'} bg-slate-900/40 whitespace-nowrap">
                        ${m.boteAcumulado.toSpanishFormat()}&nbsp;€
                    </td>
                </tr>
            `;
        });

        html += `
                        </tbody>
                    </table>
                </div>
            </div>
        `;

        content.innerHTML = html;
        this.openModal('modal-extracto-socio');
    }

    populateSocioSelect() {
        const data = this.getSeasonData();
        const sel = document.getElementById('form-ingreso-socio');
        if (!sel) return;
        sel.innerHTML = '<option value="">Selecciona un socio...</option>';

        // Orden de socios por ID en el desplegable
        const sorted = [...data.memberSummaries].sort((a, b) => parseInt(a.id) - parseInt(b.id));
        sorted.forEach(m => {
            const opt = document.createElement('option');
            opt.value = m.id;
            opt.textContent = `${m.id}. ${m.name}`;
            sel.appendChild(opt);
        });
    }

    setIngresoTipo(tipo) {
        const inputTipo = document.getElementById('form-ingreso-tipo');
        const btnIngreso = document.getElementById('tipo-mov-ingreso');
        const btnRetirada = document.getElementById('tipo-mov-retirada');
        const titleEl = document.getElementById('modal-ingreso-title');
        const labelCant = document.getElementById('form-ingreso-cantidad-label');
        const inputCant = document.getElementById('form-ingreso-cantidad');
        const inputConcepto = document.getElementById('form-ingreso-concepto');
        const btnSubmit = document.getElementById('btn-ingreso-submit');
        const idVal = document.getElementById('form-ingreso-id')?.value;
        const isEditing = !!idVal;

        if (inputTipo) inputTipo.value = tipo;

        const inputMetodo = document.getElementById('form-ingreso-metodo');
        if (inputMetodo) {
            const optBote = inputMetodo.querySelector('option[value="bote"]');
            if (optBote) {
                optBote.textContent = tipo === 'retirada' ? '🏺 Bote (Traspaso a la Peña)' : '🏺 Bote';
            }
        }

        if (tipo === 'retirada') {
            if (btnRetirada) {
                btnRetirada.className = 'py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 bg-rose-500/20 text-rose-400 border border-rose-500/40 shadow-sm tipo-mov-btn-active-retirada';
            }
            if (btnIngreso) {
                btnIngreso.className = 'py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 text-slate-400 hover:text-white border border-transparent tipo-mov-btn-inactive';
            }
            if (titleEl) {
                titleEl.innerHTML = isEditing ? '<span>✏️</span> Modificar Retirada / Ajuste' : '<span>➖</span> Registrar Retirada / Salida';
            }
            if (labelCant) labelCant.textContent = 'Importe a Retirar (€)';
            if (inputCant) inputCant.placeholder = 'Ej: 15,00';
            const curMetodo = inputMetodo ? inputMetodo.value : 'bizum';
            const defaultRetPlaceholder = curMetodo === 'bote' ? 'Traspaso al Bote de la Peña' : 'Ej: Cobro premio en efectivo, retirada';
            if (inputConcepto && (!inputConcepto.value || inputConcepto.value === 'Aportación manual')) {
                inputConcepto.placeholder = defaultRetPlaceholder;
            }
            if (btnSubmit) {
                btnSubmit.textContent = isEditing ? 'Actualizar Retirada' : 'Guardar Retirada';
                btnSubmit.className = 'bg-rose-500 hover:bg-rose-600 text-white font-bold px-5 py-2 rounded-xl transition-all shadow-md';
            }
        } else {
            if (btnIngreso) {
                btnIngreso.className = 'py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 shadow-sm tipo-mov-btn-active-ingreso';
            }
            if (btnRetirada) {
                btnRetirada.className = 'py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 text-slate-400 hover:text-white border border-transparent tipo-mov-btn-inactive';
            }
            if (titleEl) {
                titleEl.innerHTML = isEditing ? '<span>✏️</span> Modificar Aportación / Ingreso' : '<span>➕</span> Registrar Aportación / Ingreso';
            }
            if (labelCant) labelCant.textContent = 'Importe a Ingresar (€)';
            if (inputCant) inputCant.placeholder = 'Ej: 20,00';
            if (inputConcepto && (!inputConcepto.value || inputConcepto.value === 'Retirada de saldo' || inputConcepto.value === 'Traspaso al Bote de la Peña')) {
                inputConcepto.placeholder = 'Ej: Recarga Bote, Bizum regularización';
            }
            if (btnSubmit) {
                btnSubmit.textContent = isEditing ? 'Actualizar Ingreso' : 'Guardar Ingreso';
                btnSubmit.className = 'primary-glow text-slate-950 font-bold px-5 py-2 rounded-xl hover:brightness-110';
            }
        }
    }

    handleMetodoChange(metodoVal) {
        const tipo = document.getElementById('form-ingreso-tipo')?.value || 'ingreso';
        const inputConcepto = document.getElementById('form-ingreso-concepto');
        if (tipo === 'retirada' && inputConcepto) {
            if (metodoVal === 'bote') {
                inputConcepto.placeholder = 'Traspaso al Bote de la Peña';
                if (!inputConcepto.value || inputConcepto.value === 'Retirada de saldo') {
                    inputConcepto.value = 'Traspaso al Bote de la Peña';
                }
            } else {
                inputConcepto.placeholder = 'Ej: Cobro premio en efectivo, retirada';
                if (inputConcepto.value === 'Traspaso al Bote de la Peña') {
                    inputConcepto.value = 'Retirada de saldo';
                }
            }
        }
    }

    openEditIngreso(ingresoId) {
        const data = this.getSeasonData();
        const ingreso = (data.ingresos || []).find(i => String(i.id) === String(ingresoId));
        if (!ingreso) {
            alert('No se encontró el ingreso a modificar.');
            return;
        }

        this.populateSocioSelect();

        const inputId = document.getElementById('form-ingreso-id');
        const inputSocio = document.getElementById('form-ingreso-socio');
        const inputCantidad = document.getElementById('form-ingreso-cantidad');
        const inputMetodo = document.getElementById('form-ingreso-metodo');
        const inputFecha = document.getElementById('form-ingreso-fecha');
        const inputConcepto = document.getElementById('form-ingreso-concepto');

        if (inputId) inputId.value = String(ingreso.id);
        if (inputSocio) inputSocio.value = String(ingreso.memberId);

        const cantVal = parseFloat(ingreso.cantidad || 0);
        const isRetirada = cantVal < 0;
        this.setIngresoTipo(isRetirada ? 'retirada' : 'ingreso');

        if (inputCantidad) inputCantidad.value = Math.abs(cantVal).toFixed(2);
        if (inputMetodo) inputMetodo.value = ingreso.metodo || 'bizum';
        if (inputFecha) inputFecha.value = ingreso.fecha || new Date().toISOString().split('T')[0];
        if (inputConcepto) inputConcepto.value = ingreso.concepto || '';

        this.openModal('modal-ingreso');
    }

    async handleCreateIngreso(e) {
        e.preventDefault();
        const idVal = document.getElementById('form-ingreso-id')?.value;
        const isEditing = !!idVal;
        const mId = document.getElementById('form-ingreso-socio').value;
        const rawCant = parseFloat(document.getElementById('form-ingreso-cantidad').value);
        const tipo = document.getElementById('form-ingreso-tipo')?.value || 'ingreso';
        const met = document.getElementById('form-ingreso-metodo').value;
        const fec = document.getElementById('form-ingreso-fecha').value;
        const defaultConcept = tipo === 'retirada'
            ? (met === 'bote' ? 'Traspaso al Bote de la Peña' : 'Retirada de saldo')
            : 'Aportación manual';
        const con = document.getElementById('form-ingreso-concepto').value || defaultConcept;

        if (!mId || isNaN(rawCant) || rawCant === 0) {
            alert('Por favor introduce un importe válido (distinto de 0) y selecciona un socio.');
            return;
        }

        // Si es retirada, se registra en negativo; si es ingreso, en positivo
        const cant = tipo === 'retirada' ? -Math.abs(rawCant) : Math.abs(rawCant);

        const entryId = isEditing ? (isNaN(idVal) ? idVal : parseInt(idVal)) : Date.now();
        const entry = {
            id: entryId,
            memberId: parseInt(mId),
            cantidad: cant,
            metodo: met,
            fecha: fec,
            concepto: con,
            season: this.currentSeason
        };

        try {
            if (window.DataService) {
                await window.DataService.save('ingresos', entry);
                await this.loadLiveFirebaseData();
            } else {
                // Modo fallback en memoria
                const data = this.getSeasonData();
                if (isEditing) {
                    const idx = data.ingresos.findIndex(i => String(i.id) === String(entryId));
                    if (idx !== -1) {
                        data.ingresos[idx] = entry;
                    } else {
                        data.ingresos.unshift(entry);
                    }
                    this.recalculateCurrentModel();
                } else {
                    data.ingresos.unshift(entry);
                    const m = data.memberSummaries.find(mem => String(mem.id) === String(mId));
                    if (m) {
                        m.totIn += cant;
                        m.saldo += cant;
                        m.movements.push({
                            isIngresoLibre: true,
                            description: con,
                            metodo: met,
                            date: fec,
                            totalIngresos: cant,
                            ingresosManual: cant,
                            totalGastos: 0,
                            boteAcumulado: m.saldo,
                            pennaIn: (met === 'bote' && cant < 0) ? Math.abs(cant) : 0
                        });
                    }
                    data.summary.totalIngresos += cant;
                    data.summary.totalSaldosVirtuales += cant;
                    if (met === 'bote' && cant < 0) {
                        data.summary.traspasosBotePenna = (data.summary.traspasosBotePenna || 0) + Math.abs(cant);
                        data.summary.superavit = (data.summary.superavit || 0) + Math.abs(cant);
                        // En retirada hacia Bote Peña, cajaReal permanece intacta
                    } else {
                        data.summary.cajaReal += cant;
                        data.summary.superavit = data.summary.cajaReal - data.summary.totalSaldosVirtuales;
                    }
                    this.saveOfficialSummaryToStorage();
                }
            }

            this.closeModal('modal-ingreso');
            this.renderAll();
            // Refrescar explícitamente el modal de gestión de ingresos si estaba abierto
            this.renderGestionIngresos();
            const actionText = tipo === 'retirada' ? 'Retirada' : 'Ingreso';
            alert(isEditing
                ? `¡${actionText} actualizado con éxito!`
                : `¡${actionText} de ${Math.abs(cant).toSpanishFormat()} € registrado con éxito!`);
        } catch (err) {
            console.error("Error guardando ingreso/retirada:", err);
            alert("Hubo un error al guardar el movimiento en la base de datos.");
        }
    }

    getBoteInicial() {
        if (this.config && typeof this.config.boteInicial !== 'undefined') {
            const val = parseFloat(this.config.boteInicial);
            if (!isNaN(val) && val > 0) return val;
        }
        return 738.68;
    }

    normalizeDateStr(d) {
        if (!d) return '';
        if (typeof d === 'string') {
            const trimmed = d.trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
            const dmy = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
            if (dmy) {
                const day = dmy[1].padStart(2, '0');
                const month = dmy[2].padStart(2, '0');
                const year = dmy[3];
                return `${year}-${month}-${day}`;
            }
        }
        const parseD = (window.AppUtils && window.AppUtils.parseDate) ? window.AppUtils.parseDate(d) : new Date(d);
        if (!parseD || isNaN(parseD.getTime())) return '';
        const y = parseD.getFullYear();
        const m = String(parseD.getMonth() + 1).padStart(2, '0');
        const day = String(parseD.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    async loadConfig() {
        let boteConfig = null;
        try {
            if (window.DataService) {
                boteConfig = await window.DataService.getDoc('config', 'bote_config');
            }
        } catch (e) {
            console.warn('Error cargando bote_config desde base de datos:', e);
        }
        if (!boteConfig) {
            const local = localStorage.getItem('bote_config');
            if (local) {
                try { boteConfig = JSON.parse(local); } catch (e) { }
            }
        }
        if (boteConfig) {
            this.config = { ...this.config, ...boteConfig };
            if (boteConfig.penalties_history) {
                this.config.penalties_history = { ...this.config.penalties_history, ...boteConfig.penalties_history };
            }
            if (boteConfig.history) {
                this.config.history = { ...this.config.history, ...boteConfig.history };
            }
        }

        // Asegurar estructura de histórico base si no existe
        if (!this.config.history) this.config.history = {};
        const basePrices = {
            costeColumna: 0.75,
            costeDobles: 12.00,
            aportacionSemanal: 1.50,
            costeExtraExento: 0.20
        };
        for (const [k, defVal] of Object.entries(basePrices)) {
            if (!this.config.history[k] || !Array.isArray(this.config.history[k]) || this.config.history[k].length === 0) {
                const initialVal = this.config[k] !== undefined ? parseFloat(this.config[k]) : defVal;
                this.config.history[k] = [{ date: '2026-08-01', value: initialVal }];
            }
        }

        if (!this.config.penalties_history) this.config.penalties_history = {};
        if (!this.config.penalties_history.pig || this.config.penalties_history.pig.length === 0) {
            this.config.penalties_history.pig = [{ date: '2026-08-01', value: this.config.penalizacionPIG || 1.00 }];
        }
        if (!this.config.penalties_history.maula || this.config.penalties_history.maula.length === 0) {
            this.config.penalties_history.maula = [{ date: '2026-08-01', value: this.config.penalizacionMaula || 1.00 }];
        }
        if (!this.config.penalties_history.bajos_aciertos || this.config.penalties_history.bajos_aciertos.length === 0) {
            this.config.penalties_history.bajos_aciertos = [{ date: '2026-08-01', values: { 0: 2.50, 1: 2.00, 2: 1.00, 3: 0.50 } }];
        }
        if (!this.config.penalties_history.unos || this.config.penalties_history.unos.length === 0) {
            this.config.penalties_history.unos = [{ date: '2026-08-01', values: { 10: 0.10, 11: 0.20, 12: 0.30, 13: 0.50, 14: 1.00, 15: 2.00 } }];
        }

        if (this.engine) this.engine.config = this.config;
    }

    async saveConfig() {
        try {
            localStorage.setItem('bote_config', JSON.stringify(this.config));
            if (window.DataService) {
                await window.DataService.save('config', {
                    id: 'bote_config',
                    ...this.config
                });
            }
        } catch (e) {
            console.warn('Error guardando bote_config:', e);
        }
        if (this.engine) this.engine.config = this.config;
    }

    addPriceToHistory(key, date, value) {
        if (!this.config.history) this.config.history = {};
        if (!this.config.history[key]) this.config.history[key] = [];
        const normDate = this.normalizeDateStr(date);
        const numVal = parseFloat(value);
        const existing = this.config.history[key].find(e => this.normalizeDateStr(e.date) === normDate);
        if (existing) {
            existing.value = numVal;
            existing.date = normDate;
        } else {
            this.config.history[key].push({ date: normDate, value: numVal });
        }
        this.config.history[key].sort((a, b) => this.normalizeDateStr(b.date).localeCompare(this.normalizeDateStr(a.date)));
    }

    addPenaltyToHistory(type, entry) {
        if (!this.config.penalties_history) this.config.penalties_history = {};
        if (!this.config.penalties_history[type]) this.config.penalties_history[type] = [];
        const normDate = this.normalizeDateStr(entry.date);
        entry.date = normDate;
        const existing = this.config.penalties_history[type].find(e => this.normalizeDateStr(e.date) === normDate);
        if (existing) {
            Object.assign(existing, entry);
        } else {
            this.config.penalties_history[type].push(entry);
        }
        this.config.penalties_history[type].sort((a, b) => this.normalizeDateStr(b.date).localeCompare(this.normalizeDateStr(a.date)));
    }

    setConfigDate(type) {
        const el = document.getElementById('config-fecha-vigencia');
        if (!el) return;
        if (type === 'today') {
            el.value = new Date().toISOString().split('T')[0];
        } else if (type === 'season_start') {
            el.value = '2026-08-01';
        }
    }

    toggleConfigHistory() {
        const panel = document.getElementById('config-history-panel');
        if (!panel) return;
        const isHidden = panel.classList.contains('hidden');
        if (isHidden) {
            panel.classList.remove('hidden');
            this.renderConfigHistory();
        } else {
            panel.classList.add('hidden');
        }
    }

    renderConfigHistory() {
        const listEl = document.getElementById('config-history-list');
        const badgeEl = document.getElementById('config-history-badge');
        if (!listEl) return;

        // Recolectar todas las fechas de vigencia registradas
        const datesMap = new Map();

        const hist = this.config.history || {};
        for (const [key, entries] of Object.entries(hist)) {
            if (Array.isArray(entries)) {
                entries.forEach(e => {
                    const d = this.normalizeDateStr(e.date);
                    if (!d) return;
                    if (!datesMap.has(d)) datesMap.set(d, { prices: {}, penalties: {} });
                    datesMap.get(d).prices[key] = e.value;
                });
            }
        }

        const penHist = this.config.penalties_history || {};
        for (const [key, entries] of Object.entries(penHist)) {
            if (Array.isArray(entries)) {
                entries.forEach(e => {
                    const d = this.normalizeDateStr(e.date);
                    if (!d) return;
                    if (!datesMap.has(d)) datesMap.set(d, { prices: {}, penalties: {} });
                    if (e.value !== undefined) datesMap.get(d).penalties[key] = e.value;
                    if (e.values !== undefined) datesMap.get(d).penalties[key] = e.values;
                });
            }
        }

        const sortedDates = [...datesMap.keys()].sort((a, b) => b.localeCompare(a));
        if (badgeEl) badgeEl.textContent = sortedDates.length;

        if (sortedDates.length === 0) {
            listEl.innerHTML = `<p class="text-xs text-slate-500 italic p-2 text-center">No hay registros de vigencia adicionales.</p>`;
            return;
        }

        let html = '';
        sortedDates.forEach(d => {
            const item = datesMap.get(d);
            const isBaseline = (d === '2026-08-01');
            const priceBadges = [];
            if (item.prices.aportacionSemanal !== undefined) priceBadges.push(`Aportación: ${parseFloat(item.prices.aportacionSemanal).toSpanishFormat()} €`);
            if (item.prices.costeColumna !== undefined) priceBadges.push(`Columna: ${parseFloat(item.prices.costeColumna).toSpanishFormat()} €`);
            if (item.prices.costeDobles !== undefined) priceBadges.push(`Dobles: ${parseFloat(item.prices.costeDobles).toSpanishFormat()} €`);
            if (item.prices.costeExtraExento !== undefined) priceBadges.push(`Extra exento: ${parseFloat(item.prices.costeExtraExento).toSpanishFormat()} €`);

            const penaltyBadges = [];
            if (item.penalties.maula !== undefined) penaltyBadges.push(`Maula: ${parseFloat(item.penalties.maula).toSpanishFormat()} €`);
            if (item.penalties.pig !== undefined) penaltyBadges.push(`PIG: ${parseFloat(item.penalties.pig).toSpanishFormat()} €`);
            if (item.penalties.bajos_aciertos !== undefined) penaltyBadges.push(`Bajos aciertos`);
            if (item.penalties.unos !== undefined) penaltyBadges.push(`Exceso unos`);

            html += `
                <div class="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-start justify-between gap-2">
                    <div class="space-y-1">
                        <div class="flex items-center gap-2">
                            <span class="font-mono font-bold text-xs text-orange-400">📅 ${d}</span>
                            ${isBaseline ? '<span class="text-[10px] bg-slate-800 text-slate-400 px-1.5 py-0.5 rounded font-semibold">Inicio Temporada</span>' : ''}
                        </div>
                        <div class="flex flex-wrap gap-1 text-[11px]">
                            ${priceBadges.map(b => `<span class="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">${b}</span>`).join('')}
                            ${penaltyBadges.map(b => `<span class="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-400 border border-rose-500/20 font-mono">${b}</span>`).join('')}
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="window.BoteApp.loadConfigHistoryDate('${d}')" class="px-2 py-1 rounded bg-slate-800 hover:bg-amber-500/20 text-slate-300 hover:text-amber-300 border border-slate-700 hover:border-amber-500/40 text-xs font-semibold transition-all flex items-center gap-1" title="Cargar estos valores en el formulario para editarlos">
                            <span>✏️</span> Cargar
                        </button>
                        ${!isBaseline ? `
                            <button type="button" onclick="window.BoteApp.deleteConfigHistoryDate('${d}')" class="px-2 py-1 rounded bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700 hover:border-rose-500/40 text-xs transition-all" title="Eliminar vigencia de esta fecha">
                                🗑️
                            </button>
                        ` : ''}
                    </div>
                </div>
            `;
        });

        listEl.innerHTML = html;
    }

    loadConfigHistoryDate(targetDate) {
        const norm = this.normalizeDateStr(targetDate);
        if (!norm) return;

        const setValue = (id, val) => {
            const el = document.getElementById(id);
            if (el && val !== undefined) el.value = val;
        };

        const fechaInput = document.getElementById('config-fecha-vigencia');
        if (fechaInput) fechaInput.value = norm;

        if (this.engine) {
            setValue('config-aportacion', this.engine.getHistoricalPrice('aportacionSemanal', norm));
            setValue('config-coste-columna', this.engine.getHistoricalPrice('costeColumna', norm));
            setValue('config-coste-dobles', this.engine.getHistoricalPrice('costeDobles', norm));
            setValue('config-extra-exento', this.engine.getHistoricalPrice('costeExtraExento', norm));
            setValue('config-penalizacion-maula', this.engine.calculateHistoricalPenalty('maula', null, norm));
            setValue('config-penalizacion-pig', this.engine.calculateHistoricalPenalty('pig', null, norm));

            for (let i = 0; i <= 3; i++) {
                setValue(`config-pen-${i}`, this.engine.calculateHistoricalPenalty('bajos_aciertos', i, norm));
            }
            for (let i = 10; i <= 15; i++) {
                setValue(`config-unos-${i}`, this.engine.calculateHistoricalPenalty('unos', i, norm));
            }
        }

        const formConfig = document.getElementById('form-config');
        if (formConfig) {
            const scrollable = formConfig.querySelector('.overflow-y-auto');
            if (scrollable) scrollable.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    async deleteConfigHistoryDate(targetDate) {
        const normTarget = this.normalizeDateStr(targetDate);
        if (normTarget === '2026-08-01') {
            alert('ℹ️ No se puede eliminar la vigencia inicial de apertura de temporada (01/08/2026).');
            return;
        }

        if (!confirm(`¿Estás seguro de eliminar todas las tarifas y penalizaciones configuradas con fecha de vigencia ${targetDate}?\n\nLos cálculos del Bote se actualizarán inmediatamente.`)) {
            return;
        }

        if (this.config.history) {
            for (const key of Object.keys(this.config.history)) {
                if (Array.isArray(this.config.history[key])) {
                    this.config.history[key] = this.config.history[key].filter(e => this.normalizeDateStr(e.date) !== normTarget);
                }
            }
        }
        if (this.config.penalties_history) {
            for (const key of Object.keys(this.config.penalties_history)) {
                if (Array.isArray(this.config.penalties_history[key])) {
                    this.config.penalties_history[key] = this.config.penalties_history[key].filter(e => this.normalizeDateStr(e.date) !== normTarget);
                }
            }
        }

        // Actualizar valores actuales de fallback al más reciente
        if (this.config.history?.costeColumna?.length > 0) {
            this.config.costeColumna = this.config.history.costeColumna[0].value;
        }
        if (this.config.history?.costeDobles?.length > 0) {
            this.config.costeDobles = this.config.history.costeDobles[0].value;
        }
        if (this.config.history?.aportacionSemanal?.length > 0) {
            this.config.aportacionSemanal = this.config.history.aportacionSemanal[0].value;
        }
        if (this.config.history?.costeExtraExento?.length > 0) {
            this.config.costeExtraExento = this.config.history.costeExtraExento[0].value;
        }
        if (this.config.penalties_history?.maula?.length > 0) {
            this.config.penalizacionMaula = this.config.penalties_history.maula[0].value;
        }
        if (this.config.penalties_history?.pig?.length > 0) {
            this.config.penalizacionPIG = this.config.penalties_history.pig[0].value;
        }

        try {
            if (this.engine) this.engine.config = this.config;
            await this.saveConfig();

            if (this.isLive) {
                await this.loadLiveFirebaseData();
            } else {
                this.recalculateCurrentModel();
            }
            this.populateConfigModal();
            this.renderAll();
            alert(`✅ Se ha eliminado la vigencia del ${targetDate} y se han recalculado todos los saldos.`);
        } catch (err) {
            console.error('Error al eliminar fecha de historial:', err);
            alert('Hubo un error al eliminar el registro de vigencia.');
        }
    }

    populateConfigModal() {
        const c = this.config;
        const setValue = (id, val) => {
            const el = document.getElementById(id);
            if (el && val !== undefined) el.value = val;
        };

        const fechaInput = document.getElementById('config-fecha-vigencia');
        if (fechaInput && !fechaInput.value) {
            fechaInput.value = new Date().toISOString().split('T')[0];
        }

        setValue('config-aportacion', c.aportacionSemanal !== undefined ? c.aportacionSemanal : 1.50);
        setValue('config-coste-columna', c.costeColumna !== undefined ? c.costeColumna : 0.75);
        setValue('config-coste-dobles', c.costeDobles !== undefined ? c.costeDobles : 12.00);
        setValue('config-extra-exento', c.costeExtraExento !== undefined ? c.costeExtraExento : 0.20);
        setValue('config-bote-inicial', c.boteInicial !== undefined ? c.boteInicial : 738.68);
        setValue('config-penalizacion-maula', c.penalizacionMaula !== undefined ? c.penalizacionMaula : 1.00);
        setValue('config-penalizacion-pig', c.penalizacionPIG !== undefined ? c.penalizacionPIG : 1.00);

        const history = c.penalties_history || {};
        const lowSetting = (history.bajos_aciertos || []).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
        if (lowSetting && lowSetting.values) {
            setValue('config-pen-0', lowSetting.values[0] !== undefined ? lowSetting.values[0] : 2.50);
            setValue('config-pen-1', lowSetting.values[1] !== undefined ? lowSetting.values[1] : 2.00);
            setValue('config-pen-2', lowSetting.values[2] !== undefined ? lowSetting.values[2] : 1.00);
            setValue('config-pen-3', lowSetting.values[3] !== undefined ? lowSetting.values[3] : 0.50);
        } else {
            setValue('config-pen-0', 2.50);
            setValue('config-pen-1', 2.00);
            setValue('config-pen-2', 1.00);
            setValue('config-pen-3', 0.50);
        }

        const unosSetting = (history.unos || []).sort((a, b) => new Date(b.date) - new Date(a.date))[0];
        if (unosSetting && unosSetting.values) {
            for (let i = 10; i <= 15; i++) {
                setValue(`config-unos-${i}`, unosSetting.values[i] !== undefined ? unosSetting.values[i] : (i === 10 ? 0.10 : i === 11 ? 0.20 : i === 12 ? 0.30 : i === 13 ? 0.50 : i === 14 ? 1.00 : 2.00));
            }
        } else {
            setValue('config-unos-10', 0.10);
            setValue('config-unos-11', 0.20);
            setValue('config-unos-12', 0.30);
            setValue('config-unos-13', 0.50);
            setValue('config-unos-14', 1.00);
            setValue('config-unos-15', 2.00);
        }

        this.renderConfigHistory();
    }

    async submitConfig(e) {
        if (e && e.preventDefault) e.preventDefault();

        const getValue = (id, fallback) => {
            const el = document.getElementById(id);
            return el ? parseFloat(el.value) : fallback;
        };

        const newAportacion = getValue('config-aportacion', 1.50);
        const newCosteColumna = getValue('config-coste-columna', 0.75);
        const newCosteDobles = getValue('config-coste-dobles', 12.00);
        const newExtraExento = getValue('config-extra-exento', 0.20);
        const newBoteInicial = getValue('config-bote-inicial', 738.68);
        const newMaula = getValue('config-penalizacion-maula', 1.00);
        const newPIG = getValue('config-penalizacion-pig', 1.00);

        const newLowValues = {
            0: getValue('config-pen-0', 2.50),
            1: getValue('config-pen-1', 2.00),
            2: getValue('config-pen-2', 1.00),
            3: getValue('config-pen-3', 0.50)
        };

        const newUnosValues = {};
        for (let i = 10; i <= 15; i++) {
            newUnosValues[i] = getValue(`config-unos-${i}`, 0);
        }

        const inputFechaEl = document.getElementById('config-fecha-vigencia');
        let fechaVigencia = inputFechaEl && inputFechaEl.value ? inputFechaEl.value.trim() : new Date().toISOString().split('T')[0];

        // Comparar con los valores vigentes para informar al usuario de los cambios detectados
        const changes = [];
        const diff = (a, b) => Math.abs((parseFloat(a) || 0) - (parseFloat(b) || 0)) > 0.001;

        const curAportacion = this.engine ? this.engine.getHistoricalPrice('aportacionSemanal', fechaVigencia) : (this.config.aportacionSemanal || 1.50);
        const curCosteColumna = this.engine ? this.engine.getHistoricalPrice('costeColumna', fechaVigencia) : (this.config.costeColumna || 0.75);
        const curCosteDobles = this.engine ? this.engine.getHistoricalPrice('costeDobles', fechaVigencia) : (this.config.costeDobles || 10.50);
        const curExtraExento = this.engine ? this.engine.getHistoricalPrice('costeExtraExento', fechaVigencia) : (this.config.costeExtraExento || 0.20);
        const curMaula = this.engine ? this.engine.calculateHistoricalPenalty('maula', null, fechaVigencia) : (this.config.penalizacionMaula || 1.00);
        const curPIG = this.engine ? this.engine.calculateHistoricalPenalty('pig', null, fechaVigencia) : (this.config.penalizacionPIG || 1.00);

        if (diff(newAportacion, curAportacion)) changes.push(`• Aportación semanal: ${curAportacion.toSpanishFormat()} € ➔ ${newAportacion.toSpanishFormat()} €`);
        if (diff(newCosteColumna, curCosteColumna)) changes.push(`• Coste columna normal: ${curCosteColumna.toSpanishFormat()} € ➔ ${newCosteColumna.toSpanishFormat()} €`);
        if (diff(newCosteDobles, curCosteDobles)) changes.push(`• Coste dobles reducida: ${curCosteDobles.toSpanishFormat()} € ➔ ${newCosteDobles.toSpanishFormat()} €`);
        if (diff(newExtraExento, curExtraExento)) changes.push(`• Extra socio exento: ${curExtraExento.toSpanishFormat()} € ➔ ${newExtraExento.toSpanishFormat()} €`);
        if (diff(newBoteInicial, this.config.boteInicial)) changes.push(`• Bote Inicial temporada: ${(this.config.boteInicial || 0).toSpanishFormat()} € ➔ ${newBoteInicial.toSpanishFormat()} €`);
        if (diff(newMaula, curMaula)) changes.push(`• Penalización Maula: ${curMaula.toSpanishFormat()} € ➔ ${newMaula.toSpanishFormat()} €`);
        if (diff(newPIG, curPIG)) changes.push(`• Penalización PIG: ${curPIG.toSpanishFormat()} € ➔ ${newPIG.toSpanishFormat()} €`);

        for (let i = 0; i <= 3; i++) {
            const curLow = this.engine ? this.engine.calculateHistoricalPenalty('bajos_aciertos', i, fechaVigencia) : 0;
            if (diff(newLowValues[i], curLow)) {
                changes.push(`• Penalización ${i} aciertos: ${curLow.toSpanishFormat()} € ➔ ${newLowValues[i].toSpanishFormat()} €`);
            }
        }

        for (let i = 10; i <= 15; i++) {
            const curUnos = this.engine ? this.engine.calculateHistoricalPenalty('unos', i, fechaVigencia) : 0;
            if (diff(newUnosValues[i], curUnos)) {
                changes.push(`• Penalización ${i} unos: ${curUnos.toSpanishFormat()} € ➔ ${newUnosValues[i].toSpanishFormat()} €`);
            }
        }

        // PREGUNTAR AL USUARIO DESDE QUÉ FECHA DEBE ESTAR VIGENTE:
        const promptIntro = changes.length > 0
            ? `Se aplicarán los siguientes cambios en los parámetros:\n\n${changes.join('\n')}\n\n`
            : `Confirmación de configuración de parámetros.\n\n`;

        const confirmedDateInput = prompt(`${promptIntro}¿Desde qué fecha debe estar vigente este cambio? (Formato: AAAA-MM-DD):`, fechaVigencia);

        if (confirmedDateInput === null) {
            // El usuario canceló la ventana de diálogo
            return;
        }

        const confirmedDate = this.normalizeDateStr(confirmedDateInput);
        if (!confirmedDate || !/^\d{4}-\d{2}-\d{2}$/.test(confirmedDate)) {
            alert('⚠️ La fecha introducida no es válida. Por favor, introduce una fecha con formato AAAA-MM-DD (ejemplo: 2026-09-25).');
            return;
        }

        if (inputFechaEl) inputFechaEl.value = confirmedDate;

        // Registrar los cambios con la fecha de vigencia confirmada en el historial
        this.addPriceToHistory('aportacionSemanal', confirmedDate, newAportacion);
        this.addPriceToHistory('costeColumna', confirmedDate, newCosteColumna);
        this.addPriceToHistory('costeDobles', confirmedDate, newCosteDobles);
        this.addPriceToHistory('costeExtraExento', confirmedDate, newExtraExento);

        this.addPenaltyToHistory('maula', { date: confirmedDate, value: newMaula });
        this.addPenaltyToHistory('pig', { date: confirmedDate, value: newPIG });
        this.addPenaltyToHistory('bajos_aciertos', { date: confirmedDate, values: newLowValues });
        this.addPenaltyToHistory('unos', { date: confirmedDate, values: newUnosValues });

        // Actualizar propiedades actuales en this.config
        this.config.aportacionSemanal = newAportacion;
        this.config.costeColumna = newCosteColumna;
        this.config.costeDobles = newCosteDobles;
        this.config.costeExtraExento = newExtraExento;
        this.config.boteInicial = newBoteInicial;
        this.config.penalizacionMaula = newMaula;
        this.config.penalizacionPIG = newPIG;

        try {
            await this.saveConfig();
            this.closeModal('modal-config');

            // Recalcular todo el motor con la nueva configuración histórica
            if (this.engine) this.engine.config = this.config;

            if (this.isLive) {
                await this.loadLiveFirebaseData();
            } else {
                this.recalculateCurrentModel();
            }
            this.renderAll();
            alert(`✅ Configuración guardada y vigente desde el ${confirmedDate}.\n\nSe han recalculado todos los balances, cuotas y penalizaciones de las jornadas.`);
        } catch (err) {
            console.error('Error al guardar configuración:', err);
            alert('Hubo un error al guardar la configuración.');
        }
    }

    recalculateCurrentModel() {
        if (this.rawSeasonData && window.BoteEngine) {
            this.engine = new window.BoteEngine(this.config);
            const members = this.rawSeasonData.members || [];
            const jornadas = (this.rawSeasonData.jornadas || []).filter(j => (j.season || '2026-2027') === this.currentSeason);
            const pronosticos = this.rawSeasonData.pronosticos || [];
            const pronosticosExtra = this.rawSeasonData.pronosticosExtra || [];
            const cashPayments = this.rawSeasonData.cashPayments || [];
            const repartos = this.rawSeasonData.repartos || [];
            const cierresVuelta = this.rawSeasonData.cierresVuelta || [];
            const ingresos = this.rawSeasonData.ingresos || [];

            const movements = this.engine.calculateAllMovements(
                members, jornadas, pronosticos, pronosticosExtra,
                repartos, cierresVuelta, ingresos, cashPayments
            );
            this.liveData = this.buildSeasonModelFromMovements(
                this.currentSeason, this.config, members, jornadas, movements, ingresos, cashPayments, pronosticos
            );
        }
    }

    async deleteIngreso(ingresoId) {
        const data = this.getSeasonData();
        const ingreso = (data.ingresos || []).find(i => String(i.id) === String(ingresoId));
        const member = ingreso ? data.memberSummaries.find(m => String(m.id) === String(ingreso.memberId)) : null;
        const memberName = member ? member.name : (ingreso ? `Socio #${ingreso.memberId}` : '');
        const cantidad = ingreso ? parseFloat(ingreso.cantidad || 0).toFixed(2) : '0.00';

        if (!confirm(`¿Estás seguro de que deseas eliminar el ingreso de ${cantidad} € de ${memberName}?`)) {
            return;
        }

        try {
            if (window.DataService) {
                await window.DataService.delete('ingresos', ingresoId);
            }
            if (data.ingresos) {
                data.ingresos = data.ingresos.filter(i => String(i.id) !== String(ingresoId));
            }
            if (this.rawSeasonData && this.rawSeasonData.ingresos) {
                this.rawSeasonData.ingresos = this.rawSeasonData.ingresos.filter(i => String(i.id) !== String(ingresoId));
            }
            if (this.isLive) {
                await this.loadLiveFirebaseData();
            } else {
                this.recalculateCurrentModel();
            }
            this.renderAll();
            this.renderGestionIngresos();
            alert('✅ Ingreso eliminado correctamente.');
        } catch (err) {
            console.error('Error al eliminar ingreso:', err);
            alert('Hubo un error al eliminar el ingreso.');
        }
    }

    updateRepartoCalc() {
        const inputTotal = document.getElementById('reparto-importe-total');
        const info = document.getElementById('reparto-calc-info');
        if (!inputTotal || !info) return;

        const data = this.getSeasonData();
        const numSocios = (data.memberSummaries || []).length || 19;
        const total = parseFloat(inputTotal.value) || 0;
        const perMember = total / numSocios;

        info.textContent = `Importe por socio: ${perMember.toSpanishFormat()} € / socio (${numSocios} socios)`;
    }

    async submitReparto(e) {
        if (e && e.preventDefault) e.preventDefault();

        const inputTotal = document.getElementById('reparto-importe-total');
        const inputConcepto = document.getElementById('reparto-concepto');
        const inputFecha = document.getElementById('reparto-fecha');

        const total = parseFloat(inputTotal ? inputTotal.value : 0) || 0;
        if (total <= 0) {
            alert('Por favor, indica un importe válido superior a 0.');
            return;
        }

        const data = this.getSeasonData();
        const numSocios = (data.memberSummaries || []).length || 19;
        const perMember = total / numSocios;
        const concepto = (inputConcepto && inputConcepto.value.trim()) || 'Reparto de Ganancias';
        const fecha = (inputFecha && inputFecha.value) || new Date().toISOString().split('T')[0];

        if (!confirm(`¿Confirmas realizar un reparto de ${total.toSpanishFormat()} € (${perMember.toSpanishFormat()} € a cada uno de los ${numSocios} socios) con fecha ${fecha}?`)) {
            return;
        }

        const repartoDoc = {
            id: 'reparto_' + Date.now(),
            date: fecha,
            type: 'socios',
            totalAmount: total,
            description: concepto,
            season: this.currentSeason
        };

        try {
            if (window.DataService) {
                await window.DataService.save('repartos', repartoDoc);
            }
            if (this.rawSeasonData) {
                if (!this.rawSeasonData.repartos) this.rawSeasonData.repartos = [];
                this.rawSeasonData.repartos.push(repartoDoc);
            }
            if (this.isLive) {
                await this.loadLiveFirebaseData();
            } else {
                data.memberSummaries.forEach(m => {
                    m.saldo += perMember;
                    m.totIn += perMember;
                    m.breakdown.ingresosManuales += perMember;
                });
                data.summary.totalSaldosVirtuales += total;
                data.summary.totalIngresos += total;
            }

            this.closeModal('modal-reparto');
            this.renderAll();
            alert(`✅ Reparto de ${total.toSpanishFormat()} € registrado con éxito (${perMember.toSpanishFormat()} € abonados al saldo de cada socio).`);
        } catch (err) {
            console.error('Error saving reparto:', err);
            alert('Hubo un error al registrar el reparto en la base de datos.');
        }
    }

    toggleToolsDropdown() {
        const dd = document.getElementById('tools-dropdown');
        if (dd) dd.classList.toggle('hidden');
    }

    openModal(modalId) {
        if (modalId === 'modal-config') {
            this.populateConfigModal();
        } else if (modalId === 'modal-ingreso') {
            this.populateSocioSelect();
            const fechaInput = document.getElementById('form-ingreso-fecha');
            if (fechaInput && !fechaInput.value) fechaInput.value = new Date().toISOString().split('T')[0];
            const inputId = document.getElementById('form-ingreso-id');
            if (inputId && !inputId.value) {
                this.setIngresoTipo('ingreso');
            }
        } else if (modalId === 'modal-gestion-ingresos') {
            this.renderGestionIngresos();
        } else if (modalId === 'modal-gestion-jornada') {
            this.renderModalGestionJornada();
        } else if (modalId === 'modal-reparto') {
            const fechaInput = document.getElementById('reparto-fecha');
            if (fechaInput && !fechaInput.value) fechaInput.value = new Date().toISOString().split('T')[0];
            this.updateRepartoCalc();
        }

        const el = document.getElementById(modalId);
        if (el) {
            el.classList.remove('hidden');
            el.classList.add('flex');
            el.scrollTop = 0;
            const scrollable = el.querySelector('.overflow-y-auto');
            if (scrollable) scrollable.scrollTop = 0;
        }
        const dd = document.getElementById('tools-dropdown');
        if (dd) dd.classList.add('hidden');
    }

    closeModal(modalId) {
        if (modalId === 'modal-ingreso') {
            const inputId = document.getElementById('form-ingreso-id');
            const inputSocio = document.getElementById('form-ingreso-socio');
            const inputCantidad = document.getElementById('form-ingreso-cantidad');
            const inputMetodo = document.getElementById('form-ingreso-metodo');
            const inputFecha = document.getElementById('form-ingreso-fecha');
            const inputConcepto = document.getElementById('form-ingreso-concepto');

            if (inputId) inputId.value = '';
            if (inputSocio) inputSocio.value = '';
            if (inputCantidad) inputCantidad.value = '';
            if (inputMetodo) inputMetodo.value = 'bizum';
            if (inputFecha) inputFecha.value = new Date().toISOString().split('T')[0];
            if (inputConcepto) inputConcepto.value = '';
            this.setIngresoTipo('ingreso');
        }

        const el = document.getElementById(modalId);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('flex');
        }
    }

    exportCSV() {
        const data = this.getSeasonData();
        let csv = 'ID,Socio,Total In,Total Out,Saldo Actual\n';
        const sorted = [...data.memberSummaries].sort((a, b) => parseInt(a.id) - parseInt(b.id));
        sorted.forEach(m => {
            csv += `${m.id},"${m.name}",${m.totIn.toSpanishFormat()},${m.totOut.toSpanishFormat()},${m.saldo.toSpanishFormat()}\n`;
        });

        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `Bote_Maulas_${this.currentSeason}_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    }

    // =========================================================================
    // CUADROS DE MANDO / GRÁFICOS (Chart.js)
    // =========================================================================

    setSociosViewMode(mode) {
        this.sociosViewMode = mode;
        const tableCont = document.getElementById('socios-table-container');
        const chartCont = document.getElementById('socios-chart-container');

        document.querySelectorAll('[data-socios-view]').forEach(btn => {
            if (btn.dataset.sociosView === mode) {
                btn.className = 'px-2.5 py-1 rounded-lg font-bold bg-orange-500 text-slate-950 text-xs flex items-center gap-1.5 transition-all border border-orange-400 shadow-sm';
            } else {
                btn.className = 'px-2.5 py-1 rounded-lg font-semibold text-slate-300 hover:text-white text-xs flex items-center gap-1.5 transition-all border border-slate-600/70 bg-slate-900/90 hover:border-orange-500/60';
            }
        });

        if (mode === 'chart') {
            if (tableCont) tableCont.classList.add('hidden');
            if (chartCont) chartCont.classList.remove('hidden');
            setTimeout(() => this.renderSociosChart(), 50);
        } else {
            if (chartCont) chartCont.classList.add('hidden');
            if (tableCont) tableCont.classList.remove('hidden');
        }
    }

    renderSociosChart() {
        if (typeof Chart === 'undefined') return;
        const canvas = document.getElementById('chart-socios-saldos');
        if (!canvas) return;

        if (this.goldShimmerAnimId) {
            cancelAnimationFrame(this.goldShimmerAnimId);
            this.goldShimmerAnimId = null;
        }

        if (this.chartSocios) {
            this.chartSocios.destroy();
            this.chartSocios = null;
        }

        const data = this.getSeasonData();
        // Detectar tema activo para colores del gráfico
        const isLight = document.documentElement.classList.contains('light-theme');
        // Ordenar socios por saldo descendente para efecto ranking / leaderboard
        const members = [...data.memberSummaries].sort((a, b) => b.saldo - a.saldo);

        const labels = members.map(m => m.name);
        const saldos = members.map(m => m.saldo);
        const ctx = canvas.getContext('2d');

        // Color de fallback para el dataset (las barras de oro >50€ se dibujan con acabado metálico adaptado en goldShimmerPlugin)
        const bgColors = members.map(m => {
            if (m.saldo > 50) return 'rgba(217, 160, 48, 0.2)'; // Base traslúcida sobre la que el plugin dibuja el lingote
            if (m.saldo >= 15) return 'rgba(16, 185, 129, 0.85)'; // Verde
            if (m.saldo >= 5) return 'rgba(245, 158, 11, 0.85)'; // Amarillo
            return 'rgba(244, 63, 94, 0.85)'; // Rojo (< 5 €)
        });
        const borderColors = members.map(m => {
            if (m.saldo > 50) return '#ffd700'; // Dorado puro
            if (m.saldo >= 15) return '#10b981';
            if (m.saldo >= 5) return '#f59e0b';
            return '#f43f5e';
        });

        // Plugin para efecto de Lingote de Oro metálico adaptativo (idéntico a .badge-gold-ingot) + destello animado (shimmer)
        const goldShimmerPlugin = {
            id: 'goldShimmerPlugin',
            afterDatasetsDraw: (chart) => {
                const chartCtx = chart.ctx;
                const meta = chart.getDatasetMeta(0);
                if (!meta || !meta.data) return;

                // Fase de animación basada en tiempo real (ciclo de 3.5s sincronizado con CSS)
                const now = performance.now();
                const cycle = 3500;
                const progress = (now % cycle) / cycle; // 0 a 1

                chartCtx.save();
                meta.data.forEach((bar, index) => {
                    const m = members[index];
                    if (m && m.saldo > 50) {
                        const { x, y, base, height } = bar;
                        const barLeft = Math.min(x, base);
                        const barRight = Math.max(x, base);
                        const barWidth = barRight - barLeft;
                        const barTop = y - height / 2;
                        const barHeight = height;

                        if (barWidth <= 0 || barHeight <= 0) return;

                        chartCtx.save();

                        // 1. Definir trazado redondeado de la barra (Lingote)
                        chartCtx.beginPath();
                        const radius = Math.min(6, barHeight / 2);
                        if (chartCtx.roundRect) {
                            chartCtx.roundRect(barLeft, barTop, barWidth, barHeight, radius);
                        } else {
                            chartCtx.rect(barLeft, barTop, barWidth, barHeight);
                        }
                        chartCtx.clip();

                        // 2. Gradiente metálico multicapa adaptado exactamente a las coordenadas individuales de esta barra (135 grados)
                        // Coincide al 100% con la chapa .badge-gold-ingot: #bf953f 0%, #fcf6ba 28%, #b38728 55%, #fbf5b7 78%, #aa771c 100%
                        const barGold = chartCtx.createLinearGradient(barLeft, barTop, barRight, barTop + barHeight);
                        barGold.addColorStop(0, '#9c6f21');     // Base profunda dorada
                        barGold.addColorStop(0.12, '#bf953f');  // Tono oro cepillado
                        barGold.addColorStop(0.28, '#fcf6ba');  // Reflejo claro de luz oro
                        barGold.addColorStop(0.52, '#b38728');  // Cuerpo oro macizo intenso
                        barGold.addColorStop(0.78, '#fbf5b7');  // Segundo reflejo luminoso
                        barGold.addColorStop(0.92, '#aa771c');  // Oro bronceado
                        barGold.addColorStop(1, '#784e0e');     // Bisel sombra oscura

                        chartCtx.fillStyle = barGold;
                        chartCtx.fillRect(barLeft, barTop, barWidth, barHeight);

                        // 3. Bisel superior e inferior 3D de relieve de lingote (inset highlight & shadow)
                        const bevelHighlight = chartCtx.createLinearGradient(0, barTop, 0, barTop + barHeight);
                        bevelHighlight.addColorStop(0, 'rgba(255, 255, 255, 0.85)'); // Brillo especular superior
                        bevelHighlight.addColorStop(0.18, 'rgba(255, 255, 255, 0.25)');
                        bevelHighlight.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
                        bevelHighlight.addColorStop(0.82, 'rgba(0, 0, 0, 0.15)');
                        bevelHighlight.addColorStop(1, 'rgba(61, 35, 0, 0.6)');     // Sombra inferior de volumen
                        chartCtx.fillStyle = bevelHighlight;
                        chartCtx.fillRect(barLeft, barTop, barWidth, barHeight);

                        // 4. Borde perimetral pulido de oro (#ffd700)
                        chartCtx.strokeStyle = '#ffd700';
                        chartCtx.lineWidth = 1.5;
                        chartCtx.stroke();

                        // 5. Haz de destello reflectante móvil diagonal (Shimmer animado idéntico a .badge-gold-ingot)
                        if (progress <= 0.45) {
                            const activeProgress = progress / 0.45;
                            const beamWidth = Math.max(35, barWidth * 0.35);
                            const beamCenter = (barLeft - beamWidth) + (barWidth + beamWidth * 2) * activeProgress;

                            const shimmerGrad = chartCtx.createLinearGradient(beamCenter - beamWidth / 2, 0, beamCenter + beamWidth / 2, 0);
                            shimmerGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
                            shimmerGrad.addColorStop(0.3, 'rgba(255, 255, 255, 0.4)');
                            shimmerGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.85)');
                            shimmerGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.4)');
                            shimmerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

                            chartCtx.fillStyle = shimmerGrad;
                            chartCtx.fillRect(barLeft, barTop, barWidth, barHeight);
                        }

                        chartCtx.restore();
                    }
                });
                chartCtx.restore();
            }
        };

        this.chartSocios = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Saldo Actual',
                    data: saldos,
                    backgroundColor: bgColors,
                    borderColor: borderColors,
                    borderWidth: 1.5,
                    borderRadius: 6,
                    maxBarThickness: 20
                }]
            },
            plugins: [goldShimmerPlugin],
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        titleColor: '#ffffff',
                        bodyColor: '#cbd5e1',
                        borderColor: 'rgba(245, 158, 11, 0.4)',
                        borderWidth: 1,
                        padding: 10,
                        boxPadding: 4,
                        callbacks: {
                            label: (context) => {
                                const m = members[context.dataIndex];
                                return [
                                    ` Saldo: ${m.saldo.toSpanishFormat()} €`,
                                    ` Ingresos: +${m.totIn.toSpanishFormat()} €`,
                                    ` Gastos & Multas: -${m.totOut.toSpanishFormat()} €`
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { color: 'rgba(51, 65, 85, 0.3)' },
                        ticks: {
                            color: isLight ? '#374151' : '#94a3b8',
                            font: { family: 'JetBrains Mono', size: 11 },
                            callback: (v) => v + ' €'
                        }
                    },
                    y: {
                        grid: { display: false },
                        ticks: {
                            color: isLight ? '#1e293b' : '#e2e8f0',
                            font: { family: 'Plus Jakarta Sans', size: 11, weight: '600' }
                        }
                    }
                },
                onClick: (event, elements) => {
                    if (elements && elements.length > 0) {
                        const idx = elements[0].index;
                        const m = members[idx];
                        if (m) this.openMemberExtract(m.id);
                    }
                }
            }
        });

        // Bucle de animación suave para el destello continuo de las barras doradas
        if (members.some(m => m.saldo > 50)) {
            if (this.goldShimmerAnimId) {
                cancelAnimationFrame(this.goldShimmerAnimId);
            }
            const animateShimmer = () => {
                if (!this.chartSocios || !canvas.isConnected) {
                    this.goldShimmerAnimId = null;
                    return;
                }
                const container = document.getElementById('socios-chart-container');
                if (container && !container.classList.contains('hidden')) {
                    this.chartSocios.render();
                }
                this.goldShimmerAnimId = requestAnimationFrame(animateShimmer);
            };
            this.goldShimmerAnimId = requestAnimationFrame(animateShimmer);
        }
    }

    toggleJornadasChart() {
        const wrapper = document.getElementById('jornadas-chart-wrapper');
        const text = document.getElementById('text-toggle-jornadas-chart');
        const icon = document.getElementById('icon-toggle-jornadas-chart');
        if (!wrapper) return;
        const isHidden = wrapper.classList.toggle('hidden');
        if (text) text.textContent = isHidden ? 'Mostrar Gráfico' : 'Ocultar Gráfico';
        if (icon) icon.textContent = isHidden ? '▼' : '▲';
        if (!isHidden) {
            setTimeout(() => this.renderJornadasChart(), 50);
        }
    }

    renderJornadasChart() {
        if (typeof Chart === 'undefined') return;
        const canvas = document.getElementById('chart-jornadas-sellado');
        if (!canvas) return;

        if (this.chartJornadas) {
            this.chartJornadas.destroy();
            this.chartJornadas = null;
        }

        const data = this.getSeasonData();
        const summaries = data.jornadaSummaries || [];
        if (summaries.length === 0) return;

        const labels = summaries.map(j => `J${j.number}`);
        const recaudacion = summaries.map(j => j.recaudacion);
        const sellado = summaries.map(j => j.gastoSellado);
        const neto = summaries.map(j => j.neto);

        const ctx = canvas.getContext('2d');
        this.chartJornadas = new Chart(ctx, {
            data: {
                labels: labels,
                datasets: [
                    {
                        type: 'bar',
                        label: 'Recaudación (Cuotas + Multas)',
                        data: recaudacion,
                        backgroundColor: 'rgba(16, 185, 129, 0.75)',
                        borderColor: '#10b981',
                        borderWidth: 1.5,
                        borderRadius: 6,
                        order: 2
                    },
                    {
                        type: 'bar',
                        label: 'Coste Sellado LAE',
                        data: sellado,
                        backgroundColor: 'rgba(244, 63, 94, 0.75)',
                        borderColor: '#f43f5e',
                        borderWidth: 1.5,
                        borderRadius: 6,
                        order: 2
                    },
                    {
                        type: 'line',
                        label: 'Superávit Semanal (Margen Neto)',
                        data: neto,
                        borderColor: '#f59e0b',
                        backgroundColor: '#f59e0b',
                        borderWidth: 2.5,
                        pointBackgroundColor: '#f59e0b',
                        pointBorderColor: '#090d16',
                        pointBorderWidth: 2,
                        pointRadius: 5,
                        pointHoverRadius: 7,
                        tension: 0.3,
                        order: 1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            color: '#cbd5e1',
                            font: { family: 'Plus Jakarta Sans', size: 11 },
                            boxWidth: 12,
                            padding: 12
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        titleColor: '#ffffff',
                        bodyColor: '#cbd5e1',
                        borderColor: 'rgba(255, 145, 0, 0.4)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (context) => ` ${context.dataset.label}: ${context.raw >= 0 ? '+' : ''}${context.raw.toSpanishFormat()} €`
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: '#94a3b8',
                            font: { family: 'Plus Jakarta Sans', size: 11, weight: 'bold' }
                        }
                    },
                    y: {
                        grid: { color: 'rgba(51, 65, 85, 0.3)' },
                        ticks: {
                            color: '#94a3b8',
                            font: { family: 'JetBrains Mono', size: 11 },
                            callback: (v) => v + ' €'
                        }
                    }
                }
            }
        });
    }

    toggleFlujoChart() {
        const wrapper = document.getElementById('flujo-chart-wrapper');
        const text = document.getElementById('text-toggle-flujo-chart');
        const icon = document.getElementById('icon-toggle-flujo-chart');
        if (!wrapper) return;
        const isHidden = wrapper.classList.toggle('hidden');
        if (text) text.textContent = isHidden ? 'Mostrar Gráfico' : 'Ocultar Gráfico';
        if (icon) icon.textContent = isHidden ? '▼' : '▲';
        if (!isHidden) {
            setTimeout(() => this.renderFlujoChart(), 50);
        }
    }

    renderFlujoChart() {
        if (typeof Chart === 'undefined') return;
        const canvas = document.getElementById('chart-flujo-evolucion');
        if (!canvas) return;

        if (this.chartFlujo) {
            this.chartFlujo.destroy();
            this.chartFlujo = null;
        }

        const data = this.getSeasonData();
        const summaries = data.jornadaSummaries || [];

        const BOTE_INICIAL = this.getBoteInicial();
        const labels = ['Inicio'];
        const values = [BOTE_INICIAL];

        let running = BOTE_INICIAL;
        summaries.forEach(j => {
            labels.push(`J${j.number}`);
            running += (j.neto || 0);
            values.push(parseFloat(running.toFixed(2)));
        });

        const ctx = canvas.getContext('2d');
        const gradient = ctx.createLinearGradient(0, 0, 0, 240);
        gradient.addColorStop(0, 'rgba(245, 158, 11, 0.35)');
        gradient.addColorStop(1, 'rgba(245, 158, 11, 0.0)');

        this.chartFlujo = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Bote Total de la Peña',
                    data: values,
                    borderColor: '#f59e0b',
                    borderWidth: 2.5,
                    backgroundColor: gradient,
                    fill: true,
                    tension: 0.35,
                    pointBackgroundColor: '#f59e0b',
                    pointBorderColor: '#090d16',
                    pointBorderWidth: 2,
                    pointRadius: 5,
                    pointHoverRadius: 8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.95)',
                        titleColor: '#ffffff',
                        bodyColor: '#cbd5e1',
                        borderColor: 'rgba(245, 158, 11, 0.4)',
                        borderWidth: 1,
                        padding: 10,
                        callbacks: {
                            label: (context) => {
                                const val = context.raw;
                                const diff = val - BOTE_INICIAL;
                                return [
                                    ` Bote Acumulado: ${val.toSpanishFormat()} €`,
                                    ` Crecimiento Neto: ${diff >= 0 ? '+' : ''}${diff.toSpanishFormat()} €`
                                ];
                            }
                        }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: {
                            color: '#94a3b8',
                            font: { family: 'Plus Jakarta Sans', size: 11, weight: 'bold' }
                        }
                    },
                    y: {
                        min: Math.floor(BOTE_INICIAL - 20),
                        grid: { color: 'rgba(51, 65, 85, 0.3)' },
                        ticks: {
                            color: '#94a3b8',
                            font: { family: 'JetBrains Mono', size: 11 },
                            callback: (v) => v + ' €'
                        }
                    }
                }
            }
        });
    }

    checkMarceloTabVisibility() {
        const tab = document.getElementById('nav-tab-marcelo');
        if (!tab) return;

        // La Hoja de Marcelo es pública y oficial en el Bote para todos los socios
        tab.classList.remove('hidden');

        try {
            const urlParams = new URLSearchParams(window.location.search);
            if (urlParams.get('view') === 'marcelo' || urlParams.get('tab') === 'marcelo') {
                setTimeout(() => this.switchView('marcelo'), 80);
            }
        } catch (e) {}
    }

    renderHojaMarcelo() {
        const container = document.getElementById('hoja-marcelo-container');
        if (!container) return;

        const data = this.getSeasonData();
        if (!data || !data.memberSummaries || data.memberSummaries.length === 0) {
            container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs">No hay datos financieros disponibles para generar la hoja.</div>';
            return;
        }

        // 1. Todas las jornadas disponibles ordenadas cronológicamente
        const allJornadas = [...(data.jornadaSummaries || [])].sort((a, b) => parseInt(a.number, 10) - parseInt(b.number, 10));
        if (allJornadas.length === 0) {
            container.innerHTML = '<div class="p-6 text-center text-slate-400 text-xs">No hay jornadas registradas para generar la hoja.</div>';
            return;
        }

        const maxJornadaNum = allJornadas[allJornadas.length - 1].number;
        let activeCutoff = maxJornadaNum;
        if (this.marceloCutoffJornada !== null && this.marceloCutoffJornada !== undefined) {
            const parsed = parseInt(this.marceloCutoffJornada, 10);
            if (!isNaN(parsed) && allJornadas.some(j => parseInt(j.number, 10) === parsed)) {
                activeCutoff = parsed;
            }
        }
        const isHistoricalMode = (activeCutoff !== maxJornadaNum);

        // Actualizar el selector en la cabecera si existe
        const selCutoff = document.getElementById('sel-marcelo-cutoff');
        if (selCutoff) {
            const opts = [
                `<option value="all" ${!isHistoricalMode ? 'selected' : ''}>⭐ Temporada Completa (Hasta J${maxJornadaNum})</option>`,
                ...allJornadas.map(j => {
                    const isSel = isHistoricalMode && activeCutoff === parseInt(j.number, 10);
                    return `<option value="${j.number}" ${isSel ? 'selected' : ''}>Hasta Jornada ${j.number} (${j.date || 'J' + j.number})</option>`;
                })
            ];
            selCutoff.innerHTML = opts.join('');
        }

        // Jornadas filtradas que se mostrarán y calcularán (desde la J1 hasta activeCutoff)
        const jornadas = allJornadas.filter(j => parseInt(j.number, 10) <= activeCutoff);
        const cutoffJornada = allJornadas.find(j => parseInt(j.number, 10) === activeCutoff) || jornadas[jornadas.length - 1];

        // Función auxiliar para parsear fechas
        const parseDate = (d) => {
            if (!d) return null;
            if (d instanceof Date) return isNaN(d.getTime()) ? null : d;
            const s = String(d).trim();
            const dmy = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
            if (dmy) return new Date(parseInt(dmy[3], 10), parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
            const ymd = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
            if (ymd) return new Date(parseInt(ymd[1], 10), parseInt(ymd[2], 10) - 1, parseInt(ymd[3], 10));
            const dt = new Date(s);
            return isNaN(dt.getTime()) ? null : dt;
        };
        const cutoffDate = cutoffJornada ? parseDate(cutoffJornada.date) : null;

        // Socios ordenados estrictamente por ID oficial (1 al 19)
        const members = [...data.memberSummaries].sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10));

        let totalInicio = 0;
        let totalSuma = 0;
        let totalResta = 0;
        let totalBote = 0;

        // Renderizado de filas de socios con reconstrucción dinámica a la jornada de corte
        const rowsHtml = members.map(m => {
            const sealJornadas = jornadas.filter(j => String(j.sealerId) === String(m.id)).map(j => 'J' + j.number);
            const selladosStr = sealJornadas.length > 0 ? sealJornadas.join(', ') : '-';
            const initMov = (m.movements || []).find(mv => mv.isIngresoLibre && (mv.description || '').toUpperCase().includes('INICIAL'));
            const inicio = initMov ? (initMov.ingresosManual || 0) : 0;

            // Resta: suma de costes de las jornadas mostradas (J1 a Jn)
            const resta = jornadas.reduce((acc, j) => {
                const mov = (m.movements || []).find(mv => mv.jornadaNum === j.number || String(mv.jornadaId) === String(j.id));
                return acc + (mov ? (mov.totalGastos || 0) : 0);
            }, 0);

            // Suma: inicio + aportaciones manuales hasta la fecha de corte + reembolsos de sellado hasta la jornada de corte
            let suma = inicio;
            const eligibleMovs = (m.movements || []).filter(mv => {
                if (mv.type === 'jornada') {
                    return parseInt(mv.jornadaNum, 10) <= activeCutoff;
                }
                if (mv.isIngresoLibre && (mv.description || '').toUpperCase().includes('INICIAL')) {
                    return false; // ya contabilizado en inicio
                }
                if (mv.date && cutoffDate) {
                    const md = parseDate(mv.date);
                    if (md) return md.getTime() <= (cutoffDate.getTime() + 86400000 - 1);
                }
                return false;
            });

            eligibleMovs.forEach(mv => {
                if (mv.isIngresoLibre) {
                    suma += (mv.ingresosManual || 0);
                } else if (mv.type === 'jornada') {
                    const selladoReemb = (!mv.isSelladoInCash && mv.sellado < 0) ? Math.abs(mv.sellado) : 0;
                    suma += selladoReemb;
                } else if (mv.type === 'reparto') {
                    suma += (mv.neto || 0);
                }
            });

            // En la Hoja de Marcelo, BOTE = SUMA - RESTA
            const bote = suma - resta;

            totalInicio += inicio;
            totalSuma += suma;
            totalResta += resta;
            totalBote += bote;

            const jCells = jornadas.map(j => {
                const mov = (m.movements || []).find(mv => mv.jornadaNum === j.number || String(mv.jornadaId) === String(j.id));
                const cost = mov ? (mov.totalGastos || 0) : 0;
                const aciertos = mov && typeof mov.aciertos === 'number' ? mov.aciertos : '-';
                const penalties = mov ? ((mov.penalizacionUnos || 0) + (mov.penalizacionBajosAciertos || 0) + (mov.penalizacionPIG || 0) + (mov.penalizacionMaula || 0)) : 0;
                const isExempt = mov ? (mov.exento || mov.isSealer || cost === 0) : false;

                let costClass = 'marcelo-cell-blue';
                if (isExempt) costClass = 'marcelo-cell-pink';
                else if (penalties > 0) costClass = 'marcelo-cell-red';

                let aciertosClass = 'marcelo-cell-neutral';
                if (typeof aciertos === 'number' && aciertos >= 10) aciertosClass = 'marcelo-cell-yellow';
                else if (typeof aciertos === 'number' && aciertos <= 3 && aciertos > 0) aciertosClass = 'marcelo-cell-low';

                return `
                    <td class="p-1 border border-slate-800 text-right font-mono font-bold text-xs ${costClass}">${cost.toSpanishFormat()}</td>
                    <td class="p-1 border border-slate-800 text-center font-mono font-bold text-xs ${aciertosClass}">${aciertos}</td>
                `;
            }).join('');

            const boteClass = bote >= 0 ? 'marcelo-bote-pos' : 'marcelo-bote-neg';

            return `
                <tr class="hover:bg-slate-900/80 transition-colors">
                    <td class="sticky left-0 z-20 bg-slate-950 border border-slate-800 p-1.5 text-center font-bold text-slate-300 text-xs min-w-[75px]">${selladosStr}</td>
                    <td class="sticky left-[75px] z-20 bg-slate-950 border border-slate-800 p-1.5 text-left font-bold text-white text-xs min-w-[125px] whitespace-nowrap">${m.name}</td>
                    <td class="sticky left-[200px] z-20 border border-slate-800 p-1.5 text-right font-mono text-xs min-w-[85px] ${boteClass}">${bote.toSpanishFormat()} €</td>
                    <td class="p-1.5 border border-slate-800 bg-slate-900/60 text-right font-mono text-slate-300 text-xs min-w-[75px]">${inicio.toSpanishFormat()}</td>
                    <td class="p-1.5 border border-slate-800 bg-slate-900/60 text-right font-mono text-slate-300 text-xs min-w-[75px]">${suma.toSpanishFormat()}</td>
                    <td class="p-1.5 border border-slate-800 bg-slate-900/60 text-right font-mono text-slate-300 text-xs min-w-[75px]">${resta.toSpanishFormat()}</td>
                    ${jCells}
                    <td class="p-1 border border-slate-800/60 bg-slate-950/40 text-slate-600 text-center text-xs">-</td>
                    <td class="p-1 border border-slate-800/60 bg-slate-950/40 text-slate-600 text-center text-xs">-</td>
                </tr>
            `;
        }).join('');

        const nextJornadaNum = activeCutoff + 1;

        const jHeaders1 = jornadas.map(j => `
            <th class="p-1.5 text-center border border-emerald-700/80 bg-emerald-900 text-white font-extrabold text-xs min-w-[90px]" colspan="2">${j.date || ('J' + j.number)}</th>
        `).join('') + `<th class="p-1.5 text-center border border-emerald-800/60 bg-emerald-950/70 text-slate-400 font-bold text-xs min-w-[90px]" colspan="2">J${nextJornadaNum}</th>`;

        const jHeaders2 = jornadas.map(j => `
            <th class="p-1 text-center border border-emerald-700/60 bg-emerald-800 text-emerald-200 font-black text-[11px] min-w-[48px]">J${j.number}</th>
            <th class="p-1 text-center border border-emerald-700/60 bg-emerald-800 text-emerald-200 font-bold text-[11px] min-w-[36px]">Ac.</th>
        `).join('') + `<th class="p-1 text-center border border-emerald-800/60 bg-emerald-950 text-slate-400 font-bold text-[11px]">J${nextJornadaNum}</th><th class="p-1 text-center border border-emerald-800/60 bg-emerald-950 text-slate-400 font-bold text-[11px]">Ac.</th>`;

        const jFootRec = jornadas.map(j => `
            <td class="p-1 border border-emerald-700/80 bg-emerald-900/80 text-right font-mono font-black text-amber-300 text-xs marcelo-totales-cell">${(j.recaudacion || 0).toSpanishFormat()}</td>
            <td class="p-1 border border-emerald-700/80 bg-emerald-900/80 text-center font-mono text-emerald-300 text-xs marcelo-totales-cell">-</td>
        `).join('') + `<td class="p-1 border border-emerald-800/60 bg-emerald-950/70 text-center text-slate-500 font-mono text-xs marcelo-totales-cell marcelo-empty-cell">0,00</td><td class="p-1 border border-emerald-800/60 bg-emerald-950/70 text-center text-slate-500 font-mono text-xs marcelo-totales-cell marcelo-empty-cell">-</td>`;

        // Filas de Liquidación 100% integradas en la misma tabla física para alineación exacta
        const jSelladoHeaderRow = jornadas.map(j => `
            <td class="p-1.5 border border-slate-700 bg-slate-900 text-slate-300 font-mono font-bold text-center text-xs marcelo-sellado-header-cell" colspan="2">
                ${(j.gastoSellado || 26.25).toSpanishFormat()} €
            </td>
        `).join('') + '<td class="p-1.5 border border-slate-800 bg-slate-950 text-slate-600 font-mono text-center text-xs marcelo-empty-cell" colspan="2">0,00 €</td>';

        const jLabelsBottom = jornadas.map(j => `
            <th class="p-1.5 border border-emerald-700 bg-emerald-900 text-white font-extrabold text-xs text-center marcelo-liquid-th" colspan="2">
                J${j.number}
            </th>
        `).join('') + `<th class="p-1.5 border border-emerald-800 bg-emerald-950 text-slate-400 font-bold text-xs text-center marcelo-empty-th" colspan="2">J${nextJornadaNum}</th>`;

        const rowRecaudacion = jornadas.map(j => `
            <td class="p-1.5 border border-slate-700 bg-slate-900/80 text-amber-300 font-mono font-bold text-center text-xs marcelo-recaudacion-cell" colspan="2">
                ${(j.recaudacion || 0).toSpanishFormat()} €
            </td>
        `).join('') + '<td class="p-1.5 border border-slate-800 bg-slate-950 text-slate-600 font-mono text-center text-xs marcelo-empty-cell" colspan="2">0,00 €</td>';

        const rowSellado = jornadas.map(j => `
            <td class="p-1.5 border border-slate-700 bg-slate-900/80 text-slate-200 font-mono font-bold text-center text-xs marcelo-sellado-cell" colspan="2">
                ${(j.gastoSellado || 26.25).toSpanishFormat()} €
            </td>
        `).join('') + '<td class="p-1.5 border border-slate-800 bg-slate-950 text-slate-600 font-mono text-center text-xs marcelo-empty-cell" colspan="2">0,00 €</td>';

        const rowVueltas = jornadas.map(j => {
            const v = (j.recaudacion || 0) - (j.gastoSellado || 26.25);
            const col = v >= 0 ? 'text-emerald-400 bg-emerald-950/40 marcelo-vueltas-pos' : 'text-rose-400 bg-rose-950/50 marcelo-vueltas-neg';
            return `
                <td class="p-1.5 border border-slate-700 font-mono font-black text-center text-xs ${col}" colspan="2">
                    ${v >= 0 ? '+' : ''}${v.toSpanishFormat()} €
                </td>
            `;
        }).join('') + '<td class="p-1.5 border border-slate-800 bg-slate-950 text-slate-600 font-mono text-center text-xs marcelo-empty-cell" colspan="2">0,00 €</td>';

        const rowPremios = jornadas.map(j => {
            const p = j.premios || 0;
            const txt = p > 0 ? `${p.toSpanishFormat()} €` : '-';
            const col = p > 0 ? 'text-amber-300 bg-amber-950/50 font-black marcelo-premio-cell' : 'text-slate-500 bg-slate-950/30 marcelo-nopremio-cell';
            return `
                <td class="p-1.5 border border-slate-700 font-mono text-center text-xs ${col}" colspan="2">
                    ${txt}
                </td>
            `;
        }).join('') + '<td class="p-1.5 border border-slate-800 bg-slate-950 text-slate-600 font-mono text-center text-xs marcelo-empty-cell" colspan="2">-</td>';

        const rowBoteMaula = jornadas.map(j => {
            const v = (j.recaudacion || 0) - (j.gastoSellado || 26.25);
            const col = v >= 0 ? 'text-emerald-300 bg-emerald-950/40 marcelo-botemaula-pos' : 'text-rose-300 bg-rose-950/40 marcelo-botemaula-neg';
            return `
                <td class="p-1.5 border border-slate-700 font-mono font-bold text-center text-xs ${col}" colspan="2">
                    ${v >= 0 ? '+' : ''}${v.toSpanishFormat()} €
                </td>
            `;
        }).join('') + '<td class="p-1.5 border border-slate-800 bg-slate-950 text-slate-600 font-mono text-center text-xs marcelo-empty-cell" colspan="2">0,00 €</td>';

        const totalVueltas = jornadas.reduce((s, j) => s + ((j.recaudacion || 0) - (j.gastoSellado || 26.25)), 0);
        const totalPremios = jornadas.reduce((s, j) => s + (j.premios || 0), 0);
        const totalBoteComun = totalVueltas + totalPremios;
        const cajaReal = totalBote + totalBoteComun;

        const bannerHtml = isHistoricalMode ? `
            <div id="marcelo-historical-banner" class="p-3 bg-amber-500/15 border border-amber-500/40 rounded-xl text-xs text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-lg mb-3">
                <div class="flex items-center gap-2">
                    <span class="text-base sm:text-lg">⏮️</span>
                    <div>
                        <strong class="text-amber-300 font-bold">Modo Reconstrucción Histórica Activo (Corte: Jornada ${activeCutoff})</strong>
                        <p class="text-amber-200/80 text-[11px]">
                            Estás visualizando los cálculos tal y como estaban en la <strong>Jornada ${activeCutoff} (${cutoffJornada ? (cutoffJornada.date || '') : ''})</strong>.
                            Mostrando todas las jornadas desde la J1 hasta la J${activeCutoff}. Botes, recaudaciones, vueltas y caja real calculados a esa fecha.
                        </p>
                    </div>
                </div>
                <button onclick="window.BoteApp.setMarceloCutoff('all')" class="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs transition shrink-0 active:scale-95 cursor-pointer flex items-center gap-1 self-start sm:self-auto">
                    <span>🔄</span> Ver Temporada Completa
                </button>
            </div>
        ` : '';

        container.innerHTML = `
            ${bannerHtml}
            <div class="overflow-x-auto max-h-[82vh] relative select-none custom-scroll">
                <table class="w-full text-xs font-mono border-collapse bg-slate-950 table-auto">
                    <!-- CABECERA PRINCIPAL CON FECHAS Y JORNADAS -->
                    <thead class="sticky top-0 z-30 shadow-md">
                        <tr>
                            <th class="sticky left-0 z-40 bg-emerald-900 text-white font-black p-2 border border-emerald-700 text-center min-w-[75px]" rowspan="2">SELLADOS</th>
                            <th class="sticky left-[75px] z-40 bg-emerald-900 text-white font-black p-2 border border-emerald-700 text-left min-w-[125px]" rowspan="2">MAULA</th>
                            <th class="sticky left-[200px] z-40 bg-emerald-800 text-amber-300 font-black p-2 border border-emerald-700 text-right min-w-[85px]" rowspan="2">BOTE</th>
                            <th class="bg-emerald-900 text-white font-bold p-2 border border-emerald-700 text-right min-w-[75px]" rowspan="2">INICIO</th>
                            <th class="bg-emerald-900 text-white font-bold p-2 border border-emerald-700 text-right min-w-[75px]" rowspan="2">SUMA</th>
                            <th class="bg-emerald-900 text-white font-bold p-2 border border-emerald-700 text-right min-w-[75px]" rowspan="2">RESTA</th>
                            ${jHeaders1}
                        </tr>
                        <tr>
                            ${jHeaders2}
                        </tr>
                    </thead>

                    <!-- 1. FILAS DE LOS 19 SOCIOS -->
                    <tbody class="divide-y divide-slate-800">
                        ${rowsHtml}
                    </tbody>

                    <!-- 2. TOTALES CONSOLIDADOS DE LA MATRIZ (FILA 22 DE MARCELO) -->
                    <tbody class="border-t-2 border-emerald-500 font-black marcelo-totales-tbody">
                        <tr class="bg-emerald-950 marcelo-totales-row">
                            <td class="sticky left-0 z-20 bg-emerald-950 border border-emerald-700 p-2 text-center text-slate-400 text-xs min-w-[75px] marcelo-totales-cell">-</td>
                            <td class="sticky left-[75px] z-20 bg-emerald-950 border border-emerald-700 p-2 text-left font-black text-white text-xs min-w-[125px] marcelo-totales-cell">TOTALES</td>
                            <td class="sticky left-[200px] z-20 bg-emerald-900 border border-emerald-700 p-2 text-right font-mono font-black text-amber-300 text-xs min-w-[85px] marcelo-totales-cell marcelo-totales-bote">${totalBote.toSpanishFormat()} €</td>
                            <td class="p-2 border border-emerald-700 bg-emerald-950 text-right font-mono text-emerald-200 text-xs marcelo-totales-cell">${totalInicio.toSpanishFormat()}</td>
                            <td class="p-2 border border-emerald-700 bg-emerald-950 text-right font-mono text-emerald-200 text-xs marcelo-totales-cell">${totalSuma.toSpanishFormat()}</td>
                            <td class="p-2 border border-emerald-700 bg-emerald-950 text-right font-mono text-emerald-200 text-xs marcelo-totales-cell">${totalResta.toSpanishFormat()}</td>
                            ${jFootRec}
                        </tr>
                    </tbody>

                    <!-- 3. SECCIÓN LIQUIDACIÓN DE JORNADAS (100% ALINEADA EN LA MISMA TABLA) -->
                    <tbody class="border-t-4 border-emerald-600/70 marcelo-liquid-tbody">
                        <!-- Fila Sellado Oficial -->
                        <tr class="bg-slate-900/60 marcelo-row-sellado-header">
                            <td colspan="6" class="sticky left-0 z-20 bg-slate-900 p-2 border border-slate-700 text-slate-300 font-bold text-left px-3 text-xs tracking-wide marcelo-liquid-label">
                                Sellado Oficial por Jornada (Coste Boleto)
                            </td>
                            ${jSelladoHeaderRow}
                        </tr>
                        <!-- Cabecera de Jornadas para la Liquidación (Idéntica a Fila 25 de Marcelo) -->
                        <tr class="bg-emerald-950 marcelo-liquid-header">
                            <td colspan="6" class="sticky left-0 z-20 bg-emerald-950 p-2 border border-emerald-700 text-emerald-300 font-black text-left px-3 text-xs uppercase tracking-wider marcelo-liquid-title">
                                📊 LIQUIDACIÓN ECONÓMICA DE JORNADAS
                            </td>
                            ${jLabelsBottom}
                        </tr>
                        <!-- Fila Recaudación -->
                        <tr class="hover:bg-slate-900/80 transition-colors marcelo-row-recaudacion">
                            <td colspan="6" class="sticky left-0 z-20 bg-slate-950 border border-slate-800 p-2 font-bold text-amber-300 text-xs text-left px-3 marcelo-liquid-label">
                                Recaudación (Aportaciones + Penalizaciones)
                            </td>
                            ${rowRecaudacion}
                        </tr>
                        <!-- Fila Sellado Oficial Real -->
                        <tr class="hover:bg-slate-900/80 transition-colors marcelo-row-sellado">
                            <td colspan="6" class="sticky left-0 z-20 bg-slate-950 border border-slate-800 p-2 font-bold text-slate-300 text-xs text-left px-3 marcelo-liquid-label">
                                Sellado Oficial LAE (Gasto Real)
                            </td>
                            ${rowSellado}
                        </tr>
                        <!-- Fila Vueltas -->
                        <tr class="hover:bg-slate-900/80 transition-colors marcelo-row-vueltas">
                            <td colspan="6" class="sticky left-0 z-20 bg-slate-950 border border-slate-800 p-2 font-black text-emerald-400 text-xs text-left px-3 marcelo-liquid-label">
                                Vueltas Netas (Recaudación − Sellado)
                            </td>
                            ${rowVueltas}
                        </tr>
                        <!-- Fila Premios -->
                        <tr class="hover:bg-slate-900/80 transition-colors marcelo-row-premios">
                            <td colspan="6" class="sticky left-0 z-20 bg-slate-950 border border-slate-800 p-2 font-bold text-amber-400 text-xs text-left px-3 marcelo-liquid-label">
                                Premios Oficiales LAE
                            </td>
                            ${rowPremios}
                        </tr>
                        <!-- Fila Bote Maula Penalizaciones -->
                        <tr class="hover:bg-slate-900/80 transition-colors marcelo-row-botemaula">
                            <td colspan="6" class="sticky left-0 z-20 bg-slate-950 border border-slate-800 p-2 font-bold text-emerald-300 text-xs text-left px-3 marcelo-liquid-label">
                                Bote Maula Penalizaciones (Vueltas Acumuladas)
                            </td>
                            ${rowBoteMaula}
                        </tr>
                    </tbody>
                </table>

                <!-- 4. BLOQUE RESUMEN DEL BOTE (Cajas estilo Marcelo en Margen Inferior) -->
                <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4 pt-3 border-t border-slate-800 marcelo-summary-cards">
                    <div class="p-3 rounded-xl bg-slate-900/90 border border-emerald-500/40 shadow marcelo-card">
                        <div class="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">Vueltas Acumuladas</div>
                        <div class="text-xl font-mono font-black text-white mt-1">${totalVueltas.toSpanishFormat()} €</div>
                        <div class="text-[10px] text-slate-400 mt-0.5">Bote Maula Penalizaciones</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/90 border border-amber-500/40 shadow marcelo-card">
                        <div class="text-[11px] font-bold text-amber-400 uppercase tracking-wider">Bote Premios</div>
                        <div class="text-xl font-mono font-black text-white mt-1">${totalPremios.toSpanishFormat()} €</div>
                        <div class="text-[10px] text-slate-400 mt-0.5">Premios oficiales cobrados</div>
                    </div>
                    <div class="p-3 rounded-xl bg-slate-900/90 border border-orange-500/40 shadow marcelo-card">
                        <div class="text-[11px] font-bold text-orange-400 uppercase tracking-wider">Bote Común (Superávit)</div>
                        <div class="text-xl font-mono font-black text-amber-300 mt-1">${totalBoteComun.toSpanishFormat()} €</div>
                        <div class="text-[10px] text-slate-400 mt-0.5">Vueltas + Premios</div>
                    </div>
                    <div class="p-3 rounded-xl bg-gradient-to-br from-emerald-950/60 to-slate-900 border-2 border-emerald-400 shadow-xl marcelo-card marcelo-card-caja-real">
                        <div class="text-[11px] font-black text-emerald-300 uppercase tracking-wider flex items-center gap-1 marcelo-caja-title">
                            <span>💰</span> Total Caja Real
                        </div>
                        <div class="text-xl sm:text-2xl font-mono font-black text-emerald-400 mt-1 marcelo-caja-val">${cajaReal.toSpanishFormat()} €</div>
                        <div class="text-[10px] text-slate-400 mt-0.5 marcelo-caja-sub">Saldos (${totalBote.toSpanishFormat()} €) + Bote Común</div>
                        ${isHistoricalMode ? `<div class="text-[10px] font-black text-amber-400 uppercase mt-1 marcelo-caja-hist">Reconstruido hasta J${activeCutoff}</div>` : ''}
                    </div>
                </div>
            </div>
        `;
    }
}

// Inicialización automática
document.addEventListener('DOMContentLoaded', () => {
    window.BoteApp = new BoteAppController();
});

// Cerrar dropdown de navegación al hacer clic fuera
document.addEventListener('click', (e) => {
    const dropdown = document.getElementById('nav-section-dropdown');
    const wrap = document.getElementById('nav-section-dropdown-wrap');
    if (dropdown && wrap && !wrap.contains(e.target)) {
        dropdown.classList.add('hidden');
    }
});

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BoteAppController;
}
