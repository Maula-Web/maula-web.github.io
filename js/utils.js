/**
 * Utility functions for Dates, Teams and Formats.
 * Centralizes logic used across Jornadas, RSS Import, and PDF Import.
 */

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

if (typeof window === 'undefined') {
    global.window = global;
}


// --- HIGH-PERFORMANCE STATIC LOOKUP TABLES & CACHES ---
const TEAM_LOGOS_MAP = {
    'alavés': 'escudos/primera/Deportivo-Alavés-S.A.D..png',
    'alaves': 'escudos/primera/Deportivo-Alavés-S.A.D..png',
    'almeria': 'escudos/segunda/ALMERIA.png',
    'almería': 'escudos/segunda/ALMERIA.png',
    'athletic club': 'escudos/primera/ATHLETIC_BILBAO-150x150.png',
    'athletic': 'escudos/primera/ATHLETIC_BILBAO-150x150.png',
    'atlético de madrid': 'escudos/primera/ATLÉTICO_MADRID-150x150.png?v=4',
    'at. madrid': 'escudos/primera/ATLÉTICO_MADRID-150x150.png?v=4',
    'atlético': 'escudos/primera/ATLÉTICO_MADRID-150x150.png?v=4',
    'barcelona': 'escudos/primera/BARCELONA-150x150.png',
    'real betis': 'escudos/primera/REAL-BETIS-150x150.png',
    'betis': 'escudos/primera/REAL-BETIS-150x150.png',
    'celta de vigo': 'escudos/primera/CELTA-150x150.png',
    'celta': 'escudos/primera/CELTA-150x150.png',
    'elche': 'escudos/primera/ELCHE-150x150.png',
    'espanyol': 'escudos/primera/ESPANYOL-150x150.png',
    'getafe': 'escudos/primera/GETAFE-150x150.png',
    'girona': 'escudos/segunda/Girona-FC-2022.png',
    'las palmas': 'escudos/segunda/LAS-PALMAS-150x150.png',
    'ud las palmas': 'escudos/segunda/LAS-PALMAS-150x150.png',
    'levante': 'escudos/primera/LEVANTE-150x150.png',
    'mallorca': 'escudos/segunda/MALLORCA-150x150.png',
    'osasuna': 'escudos/primera/OSASUNA-150x150.png',
    'rayo vallecano': 'escudos/primera/RAYO-VALLECANO-150x150.png',
    'rayo': 'escudos/primera/RAYO-VALLECANO-150x150.png',
    'rayo v.': 'escudos/primera/RAYO-VALLECANO-150x150.png',
    'rayo v': 'escudos/primera/RAYO-VALLECANO-150x150.png',
    'real madrid': 'escudos/primera/REAL-MADRID-150x150.png',
    'r. madrid': 'escudos/primera/REAL-MADRID-150x150.png',
    'r.madrid': 'escudos/primera/REAL-MADRID-150x150.png',
    'real sociedad': 'escudos/primera/REAL-SOCIEDAD-150x150.png',
    'r. sociedad': 'escudos/primera/REAL-SOCIEDAD-150x150.png',
    'r.sociedad': 'escudos/primera/REAL-SOCIEDAD-150x150.png',
    'sevilla': 'escudos/primera/SEVILLA-150x150.png',
    'valencia': 'escudos/primera/VALENCIA-150x150.png',
    'real valladolid': 'escudos/segunda/Real-Valladolid-CF.png',
    'valladolid': 'escudos/segunda/Real-Valladolid-CF.png',
    'r. valladolid': 'escudos/segunda/Real-Valladolid-CF.png',
    'r.valladolid': 'escudos/segunda/Real-Valladolid-CF.png',
    'villarreal': 'escudos/primera/VILLARREAL-150x150.png',
    'albacete': 'escudos/segunda/ALBACETE-150x150.png',
    'andorra': 'escudos/segunda/ANDORRA-150x150.png',
    'burgos': 'escudos/segunda/BURGOS-150x150.png',
    'cádiz': 'escudos/segunda/CADIZ-150x150.png',
    'cadiz': 'escudos/segunda/CADIZ-150x150.png',
    'castellón': 'escudos/segunda/CASTELLON-150x150.png',
    'ceuta': 'escudos/segunda/AD-Ceuta-FC-150x150.png',
    'córdoba': 'escudos/segunda/CORDOBA-150x150.png',
    'cordoba': 'escudos/segunda/CORDOBA-150x150.png',
    'cultural leonesa': 'escudos/segunda/CULTURAL-150x150.png',
    'deportivo': 'escudos/primera/DEPORTIVO-150x150.png',
    'eibar': 'escudos/segunda/EIBAR-150x150.png',
    'eldense': 'escudos/segunda/Eldense.png',
    'celta fortuna': 'escudos/segunda/CELTA-FORTUNA150x150.png',
    'celta b': 'escudos/segunda/CELTA-FORTUNA150x150.png',
    'granada': 'escudos/segunda/GRANADA-150x150.png',
    'leganés': 'escudos/segunda/LEGANES-150x150.png',
    'leganes': 'escudos/segunda/LEGANES-150x150.png',
    'málaga': 'escudos/primera/MALAGA-150x150.png',
    'malaga': 'escudos/primera/MALAGA-150x150.png',
    'racing santander': 'escudos/primera/REAL-RACING-150x150.png',
    'real oviedo': 'escudos/segunda/REAL-OVIEDO-150x150.png',
    'oviedo': 'escudos/segunda/REAL-OVIEDO-150x150.png',
    'real sporting': 'escudos/segunda/REAL-SPORTING-150x150.png',
    'sporting': 'escudos/segunda/REAL-SPORTING-150x150.png',
    'tenerife': 'escudos/segunda/CD Tenerife.png',
    'cd tenerife': 'escudos/segunda/CD Tenerife.png',
    'sabadell': 'escudos/segunda/CD Sabadell.png',
    'cd sabadell': 'escudos/segunda/CD Sabadell.png',
    'alcorcón': 'escudos/OTROS/ALCORCON.png',
    'alcorcon': 'escudos/OTROS/ALCORCON.png',
    'racing de ferrol': 'escudos/OTROS/FERROL.png',
    'racing ferrol': 'escudos/OTROS/FERROL.png',
    'ferrol': 'escudos/OTROS/FERROL.png',
    'hércules': 'escudos/OTROS/HERCULES.png',
    'hercules': 'escudos/OTROS/HERCULES.png',
    'ibiza': 'escudos/OTROS/Ibiza.png',
    'ud ibiza': 'escudos/OTROS/Ibiza.png',
    'marbella': 'escudos/OTROS/MARBELLA.png',
    'mérida': 'escudos/OTROS/Merida.png',
    'merida': 'escudos/OTROS/Merida.png',
    'ourense': 'escudos/OTROS/Ourense.png',
    'ponferradina': 'escudos/OTROS/PONFERRADINA.png',
    'real sociedad b': 'escudos/OTROS/REAL-SOCIEDAD-B.png',
    'sanse': 'escudos/OTROS/REAL-SOCIEDAD-B.png',
    'pontevedra': 'escudos/OTROS/pontevedra.png',
    'zamora': 'escudos/OTROS/zamora.png',
    // Femeninos
    'badalona (f)': 'escudos/Femeninos/Badalona (f).png',
    'badalona w. (f)': 'escudos/Femeninos/Badalona (f).png',
    'badalona w.': 'escudos/Femeninos/Badalona (f).png',
    'badalona w': 'escudos/Femeninos/Badalona (f).png',
    'badalona': 'escudos/Femeninos/Badalona (f).png',
    'levante badalona': 'escudos/Femeninos/Badalona (f).png',
    'levante badalona (f)': 'escudos/Femeninos/Badalona (f).png',
    'logroño (f)': 'escudos/Femeninos/Logroño (f).png',
    'logrono (f)': 'escudos/Femeninos/Logroño (f).png',
    'logroño': 'escudos/Femeninos/Logroño (f).png',
    'logrono': 'escudos/Femeninos/Logroño (f).png',
    'dux logroño': 'escudos/Femeninos/Logroño (f).png',
    'dux logroño (f)': 'escudos/Femeninos/Logroño (f).png',
    'dux logrono': 'escudos/Femeninos/Logroño (f).png',
    'dux logrono (f)': 'escudos/Femeninos/Logroño (f).png',
    'madrid cff (f)': 'escudos/Femeninos/Madrid CFF (f).png',
    'madrid cff': 'escudos/Femeninos/Madrid CFF (f).png',
    'madrid c.f.f. (f)': 'escudos/Femeninos/Madrid CFF (f).png',
    'madrid c.f.f.': 'escudos/Femeninos/Madrid CFF (f).png',
    'madrid cf (f)': 'escudos/Femeninos/Madrid CFF (f).png',
    'madrid cf': 'escudos/Femeninos/Madrid CFF (f).png',
    'madrid fem': 'escudos/Femeninos/Madrid CFF (f).png'
};
const TEAM_LOGOS_ENTRIES = Object.entries(TEAM_LOGOS_MAP);
const TEAM_LOGO_CACHE = new Map();

const TEAM_NORMALIZE_MAP = {
    'R Madrid': 'Real Madrid',
    'RMadrid': 'Real Madrid',
    'R. Madrid': 'Real Madrid',
    'R.Madrid': 'Real Madrid',
    'R.MADRID': 'Real Madrid',
    'R MADRID': 'Real Madrid',
    'RMADRID': 'Real Madrid',
    'BARCELONA': 'Barcelona',
    'R Sociedad': 'Real Sociedad',
    'RSociedad': 'Real Sociedad',
    'R. Sociedad': 'Real Sociedad',
    'R.Sociedad': 'Real Sociedad',
    'R Zaragoza': 'Zaragoza',
    'RZaragoza': 'Zaragoza',
    'R. Zaragoza': 'Zaragoza',
    'R.Zaragoza': 'Zaragoza',
    'Real Zaragoza': 'Zaragoza',
    'R Oviedo': 'Oviedo',
    'ROviedo': 'Oviedo',
    'R. Oviedo': 'Oviedo',
    'R.Oviedo': 'Oviedo',
    'Real Oviedo': 'Oviedo',
    'R Racing': 'Racing',
    'Racing Santander': 'Racing',
    'Racing de Santander': 'Racing',
    'R Sporting': 'Sporting',
    'RSporting': 'Sporting',
    'R. Sporting': 'Sporting',
    'R.Sporting': 'Sporting',
    'Real Sporting': 'Sporting',
    'Sporting De Gijón': 'Sporting',
    'Sporting de Gijón': 'Sporting',
    'Sporting Gijón': 'Sporting',
    'At Madrid': 'Atlético de Madrid',
    'AtMadrid': 'Atlético de Madrid',
    'At. Madrid': 'Atlético de Madrid',
    'At.Madrid': 'Atlético de Madrid',
    'Atlético': 'Atlético de Madrid',
    'Atletico': 'Atlético de Madrid',
    'Atlético de Madrid': 'Atlético de Madrid',
    'Atletico de Madrid': 'Atlético de Madrid',
    'Atlético De Madrid': 'Atlético de Madrid',
    'Atlético Madrid': 'Atlético de Madrid',
    'Atletico Madrid': 'Atlético de Madrid',
    'FC Barcelona': 'Barcelona',
    'F.C. Barcelona': 'Barcelona',
    'Barça': 'Barcelona',
    'Barca': 'Barcelona',
    'Rayo V': 'Rayo Vallecano',
    'RayoV': 'Rayo Vallecano',
    'Rayo': 'Rayo Vallecano',
    'Espanyol': 'RCD Espanyol',
    'Athletic': 'Athletic Club',
    'Ath Club': 'Athletic Club',
    'CultLeonesa': 'Cultural Leonesa',
    'Castellon': 'Castellón',
    'Alaves': 'Alavés',
    'Malaga': 'Málaga',
    'Mala': 'Málaga',
    'Cadiz': 'Cádiz',
    'Cadiz Cf': 'Cádiz',
    'Cádiz Cf': 'Cádiz',
    'Cádiz CF': 'Cádiz',
    'Cordoba': 'Córdoba',
    'Cordoba Cf': 'Córdoba',
    'Córdoba Cf': 'Córdoba',
    'Córdoba CF': 'Córdoba',
    'Albacete Balompié': 'Albacete',
    'Girona Fc': 'Girona',
    'Girona FC': 'Girona',
    'Granada Cf': 'Granada',
    'Granada CF': 'Granada',
    'Leganes': 'Leganés',
    'La Coruña': 'Deportivo',
    'Deportivo De La Coruña': 'Deportivo',
    'Deportivo de La Coruña': 'Deportivo',
    'Elda': 'Eldense',
    'Real Sociedad B.': 'Real Sociedad B',
    'Celta Fortuna': 'Celta B',
    'Badalona': 'Badalona',
    'Levante Badalona': 'Badalona',
    'Madrid Cff': 'Madrid CFF',
    'Madrid C.F.F.': 'Madrid CFF',
    'Dux Logroño': 'Logroño'
};
const TEAM_NORMALIZE_CACHE = new Map();

var AppUtils = (typeof window !== 'undefined' ? window.AppUtils : null) || {

    currentTeams: null, // Dynamic list from Firestore
    activeSeason: '2026-2027',

    // --- DATE HELPERS ---

    months: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],

    /**
     * Checks if a string contains a date-like month text
     */
    isDateString(str) {
        if (!str) return false;
        const low = str.toLowerCase();
        return this.months.some(m => low.includes(m));
    },

    _dateCache: new Map(),

    /**
     * Parsing flexible date strings to Date object
     * Supports: "dd/mm/yyyy", "dd de mes de yyyy", "dd mes yyyy"
     */
    parseDate(dateStr) {
        if (!dateStr) return null;
        if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? null : dateStr;
        if (typeof dateStr === 'number') return new Date(dateStr);
        if (typeof dateStr !== 'string') return null;

        const trimmed = dateStr.trim();
        if (trimmed.toLowerCase() === 'por definir') return null;

        if (this._dateCache && this._dateCache.has(trimmed)) {
            const cached = this._dateCache.get(trimmed);
            return cached ? new Date(cached.getTime()) : null;
        }

        let parsed = null;
        try {
            // 1. Try standard YYYY-MM-DD or YYYY/MM/DD (e.g. 2026-08-01, 2026-09-22)
            const isoMatch = trimmed.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
            if (isoMatch) {
                const year = parseInt(isoMatch[1], 10);
                const month = parseInt(isoMatch[2], 10) - 1;
                const day = parseInt(isoMatch[3], 10);
                return this._cacheDate(trimmed, new Date(year, month, day));
            }

            // 2. Try standard DD/MM/YYYY or DD-MM-YYYY (e.g. 16-08-2026, 23/08/2026, "domingo 04/10/2026")
            const dmyMatch = trimmed.match(/(?:^|[^\d])(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:[^\d]|$)/);
            if (dmyMatch) {
                const day = parseInt(dmyMatch[1], 10);
                const month = parseInt(dmyMatch[2], 10) - 1;
                const year = parseInt(dmyMatch[3], 10);
                return this._cacheDate(trimmed, new Date(year, month, day));
            }

            // 3. Flexible 3-part separator fallback
            if (trimmed.match(/\d+[\/-]\d+[\/-]\d+/)) {
                const parts = trimmed.split(/[\/-]/);
                if (parts.length === 3) {
                    if (parts[0].length === 4) {
                        return this._cacheDate(trimmed, new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
                    } else {
                        return this._cacheDate(trimmed, new Date(parseInt(parts[2], 10), parseInt(parts[1], 10) - 1, parseInt(parts[0], 10)));
                    }
                }
            }

            // 4. Try text format "24 de agosto de 2025"
            let clean = trimmed.toLowerCase()
                .replace(/\(.*\)/, '') // remove (text)
                .replace(/\bde\b/g, '') // remove 'de'
                .replace(/,/g, '')      // remove commas
                .replace(/\s+/g, ' ')   // normalize spaces
                .trim();

            const parts = clean.split(' ');
            if (parts.length >= 2) {
                // Find day (digits)
                const day = parseInt(parts.find(p => /^\d{1,2}$/.test(p)));
                // Find year (4 digits)
                const year = parseInt(parts.find(p => /^\d{4}$/.test(p)) || new Date().getFullYear());
                // Find month
                const monthIdx = (this.months || ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']).findIndex(m => clean.includes(m));

                if (!isNaN(day) && monthIdx !== -1) {
                    return this._cacheDate(trimmed, new Date(year, monthIdx, day));
                }
            }

            // 5. Native Date parse fallback (e.g. ISO string with time)
            const fallback = new Date(trimmed);
            if (!isNaN(fallback.getTime())) {
                return this._cacheDate(trimmed, fallback);
            }
        } catch (e) { console.warn('Date parse error', e); }
        return this._cacheDate(trimmed, null);
    },

    _cacheDate(key, d) {
        if (!this._dateCache) this._dateCache = new Map();
        if (this._dateCache.size > 500) this._dateCache.clear();
        this._dateCache.set(key, d);
        return d ? new Date(d.getTime()) : null;
    },

    /**
     * Checks if a date is Sunday (Day 0)
     */
    isSunday(dateObj) {
        return dateObj && dateObj.getDay() === 0;
    },

    /**
     * Logic to extract the Sunday date from a range like "3-4 de enero"
     */
    extractSundayFromRange(dateStr) {
        if (!dateStr) return '';

        // 1. Range across months: "31 enero - 1 febrero"
        const matchAcrossMonths = dateStr.match(/(\d{1,2})\s+([a-zñáéíóúü]+)\s*[-–]\s*(\d{1,2})\s+([a-zñáéíóúü]+)/i);
        if (matchAcrossMonths) {
            // We want the part after the hyphen: "1 de febrero"
            return `${matchAcrossMonths[3]} de ${matchAcrossMonths[4]}`;
        }

        // 2. Range within same month: "3-4 de enero"
        const matchSameMonth = dateStr.match(/(\d{1,2})[-–\/](\d{1,2})/);
        if (matchSameMonth) {
            // Replaces the range "3-4" with just "4" (Sun)
            return dateStr.replace(matchSameMonth[0], matchSameMonth[2]);
        }

        return dateStr;
    },

    // --- TEAM HELPERS ---

    /**
     * Normalizes a team name for comparison (lowercase, unaccented)
     */
    normalizeName(name) {
        if (!name) return '';
        return name.toLowerCase()
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // Remove accents
            .replace(/[^a-z0-9]/g, ""); // Remove non-alphanumeric
    },

    /**
     * Formatting: Capitalizes words and handles special spacing
     * "at. madrid" -> "At. Madrid"
     */
    formatTeamName(name) {
        if (!name) return '';
        let fixed = name.toLowerCase().trim();

        // Remove known artifacts
        fixed = fixed.replace(/\s+p$/, '').replace(/\s+jornada$/, '');

        // Capitalize
        return fixed.replace(/(?:^|\s|\.)\S/g, a => a.toUpperCase());
    },

    /**
     * Calculates the forecast deadline for a jornada.
     * Rule: Thursday 17:00 (3 days before the Sunday match).
     * @param {string|Date} dateStr - The jornada date (Sunday).
     * @returns {Date|null} The deadline Date object, or null if dateStr is invalid.
     */
    calculateDeadline(dateStr) {
        const d = dateStr instanceof Date ? dateStr : this.parseDate(dateStr);
        if (!d || isNaN(d.getTime())) return null;
        const deadline = new Date(d.getTime());
        const day = d.getDay(); // 0 = Domingo, 1 = Lunes, 2 = Martes, 3 = Miércoles, 4 = Jueves, 5 = Viernes, 6 = Sábado
        if (day === 0) {
            deadline.setDate(d.getDate() - 3); // Jueves anterior para jornada de domingo
        } else if (day === 6) {
            deadline.setDate(d.getDate() - 2); // Jueves anterior para jornada de sábado
        } else if (day === 3) {
            deadline.setDate(d.getDate() - 1); // Martes anterior para jornada de miércoles
        } else if (day === 2) {
            deadline.setDate(d.getDate() - 1); // Lunes anterior para jornada de martes
        } else if (day === 4) {
            deadline.setDate(d.getDate() - 1); // Miércoles anterior para jornada de jueves
        } else {
            deadline.setDate(d.getDate() - 1); // 1 día antes a las 17:00h
        }
        deadline.setHours(17, 0, 0, 0);
        return deadline;
    },

    /**
     * Checks if a team string is likely a 1st Division Team (LaLiga EA 2026-2027)
     * Used for filtering. Excludes women's teams (Liga F) and reserves (B/filiales).
     */
    isLaLigaTeam(name) {
        if (!name) return false;
        const lower = String(name).toLowerCase().trim();

        // 1. Excluir expresamente equipos femeninos (Liga F), filiales/reservas (B) y selecciones
        if (
            lower.includes('(f)') ||
            lower.includes('(fem)') ||
            lower.includes('femenin') ||
            lower.includes('women') ||
            lower.includes('filial') ||
            lower.includes('promesas') ||
            lower.includes('fortuna') ||
            /\b(b)\b/i.test(lower) ||
            /\s+b$/i.test(lower)
        ) {
            return false;
        }

        // 2. Lista de equipos de Primera División 2026-2027
        // Bajan: Real Oviedo, Girona, Mallorca, Valladolid, Leganés, Las Palmas, Cádiz, Granada, Almería
        // Suben: Real Racing Club, RC Deportivo, Málaga CF
        const keywords = [
            'real madrid', 'barcelona', 'atlético de madrid', 'atletico de madrid', 'at. madrid', 'at madrid', 'atlético', 'atletico',
            'sevilla', 'betis', 'real betis',
            'real sociedad', 'athletic club', 'athletic', 'valencia', 'villarreal', 'osasuna',
            'celta', 'celta de vigo', 'rayo vallecano', 'rayo', 'getafe',
            'alavés', 'alaves', 'deportivo alavés', 'deportivo alaves',
            'espanyol', 'rcd espanyol', 'elche',
            'levante', 'bilbao',
            // Ascendidos 2026-2027:
            'racing santander', 'real racing club', 'racing',
            'rc deportivo', 'deportivo de la coruña', 'deportivo de la coruna', 'deportivo',
            'málaga', 'malaga', 'málaga cf'
        ];

        const norm = this.normalizeName(name);
        return keywords.some(k => {
            const cleanK = this.normalizeName(k);
            const regex = new RegExp('(?:^|\\s|[-_/])' + cleanK.replace('.', '\\.') + '(?:$|\\s|[-_/])', 'i');
            return regex.test(norm) || norm === cleanK;
        });
    },

    /**
     * Valida si un listado de partidos contiene suficiente presencia de Primera División
     * Por defecto mínimo 5 equipos (LaLiga EA Sports estándar tiene entre 10 y 20)
     */
    hasPrimeraTeams(matches, minCount = 5) {
        if (!matches || !Array.isArray(matches) || matches.length === 0) return false;
        let count = 0;
        matches.forEach(m => {
            if (m && m.home && this.isLaLigaTeam(m.home)) count++;
            if (m && m.away && this.isLaLigaTeam(m.away)) count++;
        });
        return count >= minCount;
    },

    /**
     * Valida si una fecha (String 'DD/MM/YYYY', 'YYYY-MM-DD' o Date) corresponde a un Domingo
     */
    isSundayDate(dateInput) {
        if (!dateInput) return false;
        const dt = this.parseDate(dateInput);
        return dt ? dt.getDay() === 0 : false;
    },

    /**
     * Returns the logo path for a given team name
     * Central repository of paths
     */
    getTeamLogo(teamName) {
        if (!teamName) return '';
        const t = teamName.toLowerCase().trim();
        if (TEAM_LOGO_CACHE.has(t)) return TEAM_LOGO_CACHE.get(t);

        // 1. Direct match
        let logo = TEAM_LOGOS_MAP[t];

        // 2. Fuzzy match (contains unique keyword)
        if (!logo) {
            const fuzzyMatch = TEAM_LOGOS_ENTRIES.find(([key]) => t.includes(key) || key.includes(t));
            logo = fuzzyMatch ? fuzzyMatch[1] : '';
        }

        TEAM_LOGO_CACHE.set(t, logo);
        return logo;
    },

    /**
     * Returns true if a team name represents a female team.
     * Handles all real-world variations:
     * - Parenthesized or bracketed: "(F)", "(f)", "( F )", "(Fem)", "(fem.)", "[F]", etc.
     * - Explicit keywords: "Femenino", "Femenina", "Femení", "Fem", "Féminas"
     * - Trailing suffix: " F", " f", " - F", " / F", " F." (e.g. "R.Madrid F", "Barcelona f", "At.Madrid F")
     */
    isFemaleTeam(name) {
        if (!name) return false;
        const s = String(name).trim();
        // 1. Parentheses or brackets containing F or Fem: (F), (f), (Fem), [F], etc.
        if (/[\(\[\{]\s*f(?:em[a-z]*)?\.?\s*[\)\]\}]/i.test(s)) return true;
        // 2. Trailing F: e.g. 'R.Madrid F', 'R.Madrid f', 'At.Madrid F.', 'Madrid CCF F'
        if (/(?:[\s\-_/]+)f\.?$/i.test(s)) return true;
        // 3. Normalized text check for words: femenino, femenina, femeni, feminas, fem
        const unaccented = s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (/\b(?:femenin[oa]s?|femeni|feminas|fem)\b/i.test(unaccented)) return true;
        return false;
    },

    /**
     * Returns true if a team name represents a reserve/filial team (e.g. B, Castilla, Filial).
     * Reserve teams are not PIG.
     */
    isReserveTeam(name) {
        if (!name) return false;
        const s = String(name).trim();
        return /\b(?:[b-d]|castilla|filial|juvenil)\b/i.test(s);
    },

    /**
     * Unifies and standardizes a team name:
     * - Normalizes common abbreviations (R.Madrid -> Real Madrid, At.Madrid -> Atlético, etc.)
     * - Standardizes female teams to always end with " (f)"
     */
    normalizeTeamName(name) {
        if (!name) return '';
        const raw = String(name).trim();
        if (TEAM_NORMALIZE_CACHE.has(raw)) return TEAM_NORMALIZE_CACHE.get(raw);

        const female = this.isFemaleTeam(raw);

        // If female, strip the female tag from the base name
        let base = raw;
        if (female) {
            base = base
                .replace(/[\(\[\{]\s*f(?:em[a-z]*)?\.?\s*[\)\]\}]/gi, '')
                .replace(/(?:[\s\-_/]+)f\.?$/gi, '')
                .replace(/(?:^|\s|[\-_/])(?:femenin[oa]s?|femen[íi]|f[ée]minas|fem)(?:$|\s|[\-_/])/gi, ' ')
                .trim();
        }

        const cleanBase = base.replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
        let mapped = TEAM_NORMALIZE_MAP[base] || TEAM_NORMALIZE_MAP[cleanBase] || base;

        const result = female ? `${mapped} (f)` : mapped;
        TEAM_NORMALIZE_CACHE.set(raw, result);
        return result;
    },

    /**
     * Determines which of the 3 PIG clubs a team name corresponds to:
     * - 'REAL_MADRID'
     * - 'ATLETICO_MADRID'
     * - 'BARCELONA'
     * Returns null if not a PIG club, or if it is a female team or reserve team.
     */
    getPigClub(name) {
        if (!name || this.isFemaleTeam(name) || this.isReserveTeam(name)) return null;

        const norm = this.normalizeName(name);

        // 1. Real Madrid
        // Matches: 'realmadrid', 'rmadrid'
        if (/^(?:realmadrid|rmadrid)$/.test(norm)) {
            return 'REAL_MADRID';
        }

        // 2. Atlético de Madrid
        // Matches: 'atleticodemadrid', 'atleticomadrid', 'atmadrid', 'atletico'
        // Does NOT match: 'atleticobaleares', 'atleticosanluqueno', etc.
        if (/^(?:atletico(?:de)?madrid|atmadrid|atletico)$/.test(norm)) {
            return 'ATLETICO_MADRID';
        }

        // 3. Barcelona
        // Matches: 'barcelona', 'fcbarcelona', 'barca', 'futbolclubbarcelona'
        if (/^(?:(?:fc|futbolclub)?barcelona|barca)$/.test(norm)) {
            return 'BARCELONA';
        }

        return null;
    },

    /**
     * Checks if a match is considered "PIG" (Partido de Interés General).
     * Requirements:
     * 1. Both teams must be from the big 3: Real Madrid, Atlético de Madrid, Barcelona.
     * 2. The two teams must be distinct clubs (e.g. Real Madrid vs Barcelona, At.Madrid vs Real Madrid, etc.)
     * 3. Female teams NEVER activate PIG (e.g. Real Madrid (F) vs Barcelona (F) is NOT PIG).
     * 4. Reserve/filial teams NEVER activate PIG (e.g. Real Madrid Castilla or Celta B is NOT PIG).
     */
    isPigMatch(home, away) {
        const clubHome = this.getPigClub(home);
        const clubAway = this.getPigClub(away);
        if (!clubHome || !clubAway) return false;
        return clubHome !== clubAway;
    },

    /**
     * Returns the name to display for a member (Nickname if exists, Name otherwise)
     */
    getMemberName(member) {
        if (!member) return 'Invitado';
        // We use 'phone' field as Nickname per user request
        return (member.phone && member.phone.trim() !== '') ? member.phone : member.name;
    },

    /**
     * Formats a number as Euro currency (Spanish format: 1.234,56 €)
     */
    formatEuro(value) {
        if (value === null || value === undefined || isNaN(Number(value))) return '0,00 €';
        const num = Number(value);
        return `${num.toSpanishFormat(2)} €`;
    },

    /**
     * Formats a number in Spanish notation (1.234,56)
     */
    formatNumberEs(value, decimals = 2) {
        if (value === null || value === undefined || isNaN(Number(value))) return '0,00';
        const num = Number(value);
        return num.toSpanishFormat(decimals);
    },

    /**
     * Parses a string with Euro format back to a float
     */
    parseEuro(str) {
        if (!str) return 0;
        // Remove currency symbol, whitespace and thousand separators (points)
        // Change decimal separator (comma) to point
        const clean = str.replace(/[€\s]/g, '').replace(/\./g, '').replace(',', '.');
        const val = parseFloat(clean);
        return isNaN(val) ? 0 : val;
    },

    /**
     * Universal Toast Notification
     */
    showToast(message, type = 'info') {
        if (typeof document === 'undefined') return;
        let toast = document.getElementById('maulas-universal-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'maulas-universal-toast';
            toast.style.cssText = `
                position: fixed;
                bottom: 50px;
                left: 50%;
                transform: translateX(-50%) translateY(12px);
                padding: 8px 18px;
                border-radius: 9999px;
                font-size: 0.82rem;
                font-weight: 700;
                box-shadow: 0 10px 25px rgba(0,0,0,0.5);
                z-index: 100090;
                pointer-events: none;
                transition: opacity 0.25s ease, transform 0.25s ease;
                opacity: 0;
                display: flex;
                align-items: center;
                gap: 8px;
                backdrop-filter: blur(12px);
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            `;
            document.body.appendChild(toast);
        }

        const isLight = document.documentElement.classList.contains('light-theme');
        if (type === 'success') {
            toast.style.background = isLight ? 'rgba(236, 253, 245, 0.96)' : 'rgba(6, 78, 59, 0.94)';
            toast.style.color = isLight ? '#065f46' : '#6ee7b7';
            toast.style.border = '1px solid rgba(16, 185, 129, 0.5)';
        } else if (type === 'warn' || type === 'info') {
            toast.style.background = isLight ? 'rgba(254, 243, 199, 0.96)' : 'rgba(120, 53, 15, 0.94)';
            toast.style.color = isLight ? '#92400e' : '#fde68a';
            toast.style.border = '1px solid rgba(245, 158, 11, 0.5)';
        } else {
            toast.style.background = isLight ? 'rgba(255, 255, 255, 0.96)' : 'rgba(15, 23, 42, 0.94)';
            toast.style.color = isLight ? '#0f172a' : '#f8fafc';
            toast.style.border = '1px solid rgba(148, 163, 184, 0.3)';
        }

        toast.textContent = message;
        toast.style.opacity = '1';
        toast.style.transform = 'translateX(-50%) translateY(0)';

        if (this._toastTimer) clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateX(-50%) translateY(12px)';
        }, 3200);
    },

    // =========================================================================
    // MOTOR EN VIVO Y SINCRONIZACIÓN MULTICAPA DE ANÁLISIS MUNDO DEPORTIVO
    // =========================================================================

    areMDTeamsSimilar(teamA, teamB) {
        if (!teamA || !teamB) return false;
        const clean = s => String(s).toLowerCase()
            .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .replace(/\(f\)/gi, '')
            .replace(/[^a-z0-9]/g, '');
        const a = clean(teamA);
        const b = clean(teamB);
        if (!a || !b) return false;
        if (a === b || a.includes(b) || b.includes(a)) return true;

        const aliases = [
            ['atletico', 'atmadrid', 'atm'],
            ['realmadrid', 'rmadrid', 'madrid'],
            ['barcelona', 'barca', 'fcb'],
            ['athletic', 'athclub', 'athbilbao', 'bilbao'],
            ['realsociedad', 'rsociedad', 'laerealsociedad'],
            ['rayovallecano', 'rayo'],
            ['celta', 'celtadevigo'],
            ['espanyol', 'rcdespanyol'],
            ['valladolid', 'realvalladolid'],
            ['zaragoza', 'realzaragoza'],
            ['racing', 'racingsantander'],
            ['sporting', 'sportinggijon'],
            ['deportivo', 'depor', 'deportivolacoruna'],
            ['castellon', 'cdcastellon'],
            ['albacete', 'albacitebp'],
            ['cadiz', 'cadizcf'],
            ['cordoba', 'cordobacf'],
            ['granada', 'granadacf'],
            ['almeria', 'udalmeria'],
            ['huesca', 'sdhuesca'],
            ['burgos', 'burgoscf'],
            ['eibar', 'sdeibar'],
            ['mirandes', 'cdmirandes'],
            ['ferrol', 'racingferrol'],
            ['levante', 'udlevante'],
            ['elche', 'elchecf'],
            ['malaga', 'malagacf'],
            ['eldense', 'cdeldense'],
            ['cartagena', 'fccartagena'],
            ['tenerife', 'cdtenerife'],
            ['ceuta', 'adceuta'],
            ['andorra', 'andorrafc']
        ];
        for (const group of aliases) {
            if (group.some(al => a.includes(al)) && group.some(al => b.includes(al))) return true;
        }
        return false;
    },

    decodeMDHtmlText(raw) {
        if (!raw || typeof raw !== 'string') return '';
        return raw
            .replace(/<script[\s\S]*?<\/script>/gi, ' ')
            .replace(/<style[\s\S]*?<\/style>/gi, ' ')
            .replace(/<br\s*\/?>/gi, ' ')
            .replace(/<\/p>/gi, ' ')
            .replace(/<[^>]+>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&quot;/gi, '"')
            .replace(/&apos;|&#0*39;/gi, "'")
            .replace(/&ordm;/gi, 'º')
            .replace(/&ordf;/gi, 'ª')
            .replace(/&aacute;/gi, 'á').replace(/&eacute;/gi, 'é').replace(/&iacute;/gi, 'í').replace(/&oacute;/gi, 'ó').replace(/&uacute;/gi, 'ú')
            .replace(/&Aacute;/gi, 'Á').replace(/&Eacute;/gi, 'É').replace(/&Iacute;/gi, 'Í').replace(/&Oacute;/gi, 'Ó').replace(/&Uacute;/gi, 'Ú')
            .replace(/&ntilde;/gi, 'ñ').replace(/&Ntilde;/gi, 'Ñ')
            .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
            .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
            .replace(/\s+/g, ' ')
            .trim();
    },

    extractMDTeamsFromHeading(rawHeading, fallbackNum = null) {
        const cleanTitle = this.decodeMDHtmlText(rawHeading);
        if (!cleanTitle) return null;

        let detectedNum = fallbackNum;
        const leadNum = cleanTitle.match(/^(?:p(?:leno)?(?:\s*al)?[\.\-\s]*)?(\d{1,2})\s*[\.º°\)\-:]\s*/i);
        if (leadNum) {
            const parsedN = parseInt(leadNum[1], 10);
            if (parsedN >= 1 && parsedN <= 15) detectedNum = parsedN;
        }

        const withoutPrefix = cleanTitle.replace(/^(?:pleno\s*al\s*15|p[\.\-_ ]?15|\d{1,2})\s*[\.º°\)\-:]?\s*/i, '').trim();
        const sepMatch = withoutPrefix.match(/\s+(?:-|–|—|vs\.?)\s+|\s*-\s*/i);
        if (!sepMatch) return null;

        const parts = withoutPrefix.split(/\s+(?:–|—|vs\.?)\s+|\s*-\s*/i);
        if (parts.length < 2) return null;

        const rawHomePart = parts[0] || '';
        const rawAwayPart = parts.slice(1).join('-') || '';

        const hRankMatch = rawHomePart.match(/\((\d+)\s*º?\s*\)/);
        const aRankMatch = rawAwayPart.match(/\((\d+)\s*º?\s*\)/);

        const homeTeam = rawHomePart.replace(/\(.*?\)/g, '').trim();
        const awayTeam = rawAwayPart.replace(/\(.*?\)/g, '').trim();
        if (!homeTeam || !awayTeam || homeTeam.length > 45 || awayTeam.length > 45) return null;

        return {
            num: detectedNum,
            home: homeTeam,
            away: awayTeam,
            homeRank: hRankMatch ? (hRankMatch[1] + 'º') : '',
            awayRank: aRankMatch ? (aRankMatch[1] + 'º') : ''
        };
    },

    extractMDBlockDetails(block, num) {
        const dateMatch = block.match(/<(?:p|span|div)\b[^>]*\bclass=["'][^"']*\bdate\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:p|span|div)>/i);
        let dateStr = dateMatch ? this.decodeMDHtmlText(dateMatch[1]) : '';
        if (!dateStr) {
            const inlineSched = this.decodeMDHtmlText(block).match(/\b((?:LUNES|MARTES|MI[EÉ]RCOLES|JUEVES|VIERNES|S[AÁ]BADO|DOMINGO)\s*,?\s*\d{1,2}:\d{2})\b/i);
            if (inlineSched) dateStr = inlineSched[1].toUpperCase();
        }

        // Capturar todos los elementos .comment-element aunque estén ocultos con style="display:none", clase .closed o varios párrafos
        const commentParts = [];
        const commentRegex = /<(?:p|div|section)\b[^>]*\bclass=["'][^"']*\bcomment-element\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:p|div|section)>/gi;
        let cm;
        while ((cm = commentRegex.exec(block)) !== null) {
            const cleaned = this.decodeMDHtmlText(cm[1]);
            if (cleaned) commentParts.push(cleaned);
        }

        // Fallback para desplegables (<details>, .js-comment-all, .accordion-collapse, .collapse) cuyos párrafos <p> no lleven clase comment-element
        if (commentParts.length === 0) {
            const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
            let pm;
            while ((pm = pRegex.exec(block)) !== null) {
                const attrs = pm[1] || '';
                if (/\bclass=["'][^"']*\b(?:date|title)\b/i.test(attrs)) continue;
                const txt = this.decodeMDHtmlText(pm[2]);
                if (txt && txt.length >= 35 && !/^%\s*en\s*(?:quinielista|lae)/i.test(txt)) {
                    commentParts.push(txt);
                }
            }
        }

        const comment = commentParts.join(' ').trim();

        const qMatch = block.match(/%\s*en\s*quinielista[\s\S]{0,120}?<td[^>]*>\s*(\d+(?:[\.,]\d+)?)\s*%?\s*<\/td>\s*<td[^>]*>\s*(\d+(?:[\.,]\d+)?)\s*%?\s*<\/td>\s*<td[^>]*>\s*(\d+(?:[\.,]\d+)?)\s*%?\s*<\/td>/i);
        const lMatch = block.match(/%\s*en\s*lae[\s\S]{0,120}?<td[^>]*>\s*([^<]+?)\s*<\/td>\s*<td[^>]*>\s*([^<]+?)\s*<\/td>\s*<td[^>]*>\s*([^<]+?)\s*<\/td>/i);
        const rMatch = block.match(/probabilidad\s*real[\s\S]{0,120}?<td[^>]*>\s*(\d+(?:[\.,]\d+)?)\s*%?\s*<\/td>\s*<td[^>]*>\s*(\d+(?:[\.,]\d+)?)\s*%?\s*<\/td>\s*<td[^>]*>\s*(\d+(?:[\.,]\d+)?)\s*%?\s*<\/td>/i);

        let recommended = '';
        if (num === 15) {
            const p15RecMatches = block.match(/<td\b[^>]*\bclass=["'][^"']*\bbg-blue\b[^"']*["'][^>]*>\s*([012M])\s*<\/td>/gi) || [];
            if (p15RecMatches.length >= 2) {
                const hRec = this.decodeMDHtmlText(p15RecMatches[0]);
                const aRec = this.decodeMDHtmlText(p15RecMatches[1]);
                if (hRec && aRec) recommended = `${hRec}-${aRec}`;
            }
            if (!recommended) {
                const txtRec15 = this.decodeMDHtmlText(block).match(/(?:recomendado|pron[óo]stico)\s*:?\s*([012M]\s*-\s*[012M])/i);
                if (txtRec15) recommended = txtRec15[1].replace(/\s+/g, '').toUpperCase();
            }
        } else {
            const recRowMatch = block.match(/recomendado<\/th>([\s\S]*?)<\/tr>/i);
            if (recRowMatch) {
                const cells = recRowMatch[1].match(/<td\b[^>]*\bclass=["'][^"']*\bbg-blue\b[^"']*["'][^>]*>([\s\S]*?)<\/td>/gi) || [];
                cells.forEach(c => {
                    const val = this.decodeMDHtmlText(c);
                    if (/^[1X2]$/i.test(val)) recommended += val.toUpperCase();
                });
            }
            if (!recommended) {
                const txtRec = this.decodeMDHtmlText(block).match(/(?:recomendado|pron[óo]stico(?:\s+md)?)\s*:?\s*\b([1X2]{1,2})\b/i);
                if (txtRec) recommended = txtRec[1].toUpperCase();
            }
            if (!recommended && num < 15) {
                const pReal = rMatch ? { '1': Math.round(parseFloat(rMatch[1])), 'X': Math.round(parseFloat(rMatch[2])), '2': Math.round(parseFloat(rMatch[3])) } : null;
                const pQuin = qMatch ? { '1': Math.round(parseFloat(qMatch[1])), 'X': Math.round(parseFloat(qMatch[2])), '2': Math.round(parseFloat(qMatch[3])) } : null;
                const p = pReal || pQuin;
                if (p) {
                    const maxVal = Math.max(p['1'] || 0, p['X'] || 0, p['2'] || 0);
                    if (maxVal > 0) {
                        if (p['1'] === maxVal) recommended = '1';
                        else if (p['2'] === maxVal) recommended = '2';
                        else if (p['X'] === maxVal) recommended = 'X';
                    }
                }
            }
        }

        const parseLaeCell = (v) => {
            if (!v) return NaN;
            const cl = String(v).replace('%', '').replace(',', '.').trim();
            return cl === '-' ? NaN : Math.round(parseFloat(cl));
        };
        const lae1 = lMatch ? parseLaeCell(lMatch[1]) : NaN;
        const laeX = lMatch ? parseLaeCell(lMatch[2]) : NaN;
        const lae2 = lMatch ? parseLaeCell(lMatch[3]) : NaN;

        return {
            schedule: dateStr,
            comment,
            percentages: {
                quinielista: qMatch ? { '1': Math.round(parseFloat(qMatch[1])), 'X': Math.round(parseFloat(qMatch[2])), '2': Math.round(parseFloat(qMatch[3])) } : null,
                lae: (!isNaN(lae1) && !isNaN(laeX) && !isNaN(lae2)) ? { '1': lae1, 'X': laeX, '2': lae2 } : null,
                real: rMatch ? { '1': Math.round(parseFloat(rMatch[1])), 'X': Math.round(parseFloat(rMatch[2])), '2': Math.round(parseFloat(rMatch[3])) } : null
            },
            recommended: recommended || null
        };
    },

    parseMDAnalysisHTML(html) {
        if (!html || typeof html !== 'string') return null;

        // Detectar número de jornada (flexible ante clases extra o atributos ocultos)
        const jNumMatch = html.match(/class=["'][^"']*\bjs-num-jornada\b[^"']*["'][^>]*>\s*(\d+)\s*</i)
            || html.match(/<h[1-4]\b[^>]*\btitle-ticket\b[^>]*>[\s\S]{0,120}?Jornada\s*(?:<[^>]+>\s*)*(\d+)/i)
            || html.match(/(?:Quiniela[\s\-–:]+)?Jornada\s*(\d{1,2})\b/i)
            || html.match(/\bJ\.\s*(\d{1,2})\b/i);
        const jNum = jNumMatch ? jNumMatch[1] : null;

        // Extraer horario de cierre específico de La Quiniela dentro de su propio <header>
        let jClose = null;
        const quinielaHeader = html.match(/<header[^>]*>\s*<h[1-4][^>]*>\s*<span[^>]*>\s*LA QUINIELA\s*<\/span>[\s\S]*?<\/header>/i);
        if (quinielaHeader) {
            const cleanHdr = this.decodeMDHtmlText(quinielaHeader[0]);
            const mDay = cleanHdr.match(/((?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+\d+\s*\([^)]+\))/i);
            if (mDay) jClose = mDay[1].trim();
        }
        if (!jClose) {
            const altClose = html.match(/Horario de CIERRE[\s\S]{0,120}?de La Quiniela[\s\S]{0,600}?((?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s+\d+\s*\([^)]+\))/i);
            if (altClose) jClose = altClose[1].replace(/\s+/g, ' ').trim();
        }

        const analysisList = [];
        const seenNums = new Set();

        // ESTRATEGIA 1: Bloques <article|div|section|details class="...comment-block..."> (incluso cerrados con .closed o style="display:none")
        const blockRegex = /<(article|div|section|details)\b[^>]*\bclass=["'][^"']*\b(?:js-)?comment-block\b[^"']*["'][^>]*>([\s\S]*?)<\/\1>/gi;
        let matchArt;
        while ((matchArt = blockRegex.exec(html)) !== null) {
            const block = matchArt[2];
            const headerNumMatch = block.match(/\bdata-comment=["'](\d+)["']/i) || block.match(/\bid=["']js-comment-(\d+)["']/i);
            const titleMatch = block.match(/<(?:h[1-5]|summary|div)\b[^>]*\bclass=["'][^"']*\btitle-comment\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:h[1-5]|summary|div)>/i);
            const candidateNum = headerNumMatch ? parseInt(headerNumMatch[1], 10) : (analysisList.length + 1);

            const teamInfo = titleMatch ? this.extractMDTeamsFromHeading(titleMatch[1], candidateNum) : null;
            if (!teamInfo) continue;

            const num = (teamInfo.num >= 1 && teamInfo.num <= 15) ? teamInfo.num : candidateNum;
            if (num < 1 || num > 15 || seenNums.has(num)) continue;
            seenNums.add(num);

            const details = this.extractMDBlockDetails(block, num);
            analysisList.push({
                num,
                home: teamInfo.home,
                away: teamInfo.away,
                homeRank: teamInfo.homeRank,
                awayRank: teamInfo.awayRank,
                ...details
            });
        }

        // ESTRATEGIA 2: Anclaje directo por desplegables #js-comment-1..15 o data-comment="1..15" (si el contenedor padre cambió de etiqueta/clase)
        if (analysisList.length < 14 && (/js-comment-\d+/i.test(html) || /data-comment=["']\d+["']/i.test(html))) {
            const positions = [];
            const anchorRe = /\bdata-comment=["'](\d{1,2})["']/gi;
            let am;
            while ((am = anchorRe.exec(html)) !== null) {
                const n = parseInt(am[1], 10);
                if (n >= 1 && n <= 15) positions.push({ num: n, start: Math.max(0, am.index - 120) });
            }
            for (let i = 0; i < positions.length; i++) {
                const { num, start } = positions[i];
                if (seenNums.has(num)) continue;
                const end = (i + 1 < positions.length) ? positions[i + 1].start : Math.min(html.length, start + 12000);
                const slice = html.slice(start, end);
                const titleMatch = slice.match(/<(?:h[1-5]|summary|div)\b[^>]*\btitle-comment\b[^>]*>([\s\S]*?)<\/(?:h[1-5]|summary|div)>/i)
                    || slice.match(/<(?:h[1-5]|summary)\b[^>]*>([\s\S]*?)<\/(?:h[1-5]|summary)>/i);
                const teamInfo = titleMatch ? this.extractMDTeamsFromHeading(titleMatch[1], num) : null;
                if (!teamInfo) continue;
                seenNums.add(num);
                const details = this.extractMDBlockDetails(slice, num);
                analysisList.push({
                    num,
                    home: teamInfo.home,
                    away: teamInfo.away,
                    homeRank: teamInfo.homeRank,
                    awayRank: teamInfo.awayRank,
                    ...details
                });
            }
        }

        // ESTRATEGIA 3: Desplegables editoriales HTML5 (<details><summary>...</summary>...</details>) o acordeones (.accordion-item / encabezados numerados 1..15)
        if (analysisList.length < 14) {
            const detailsRe = /<details\b[^>]*>([\s\S]*?)<\/details>/gi;
            let dm;
            while ((dm = detailsRe.exec(html)) !== null) {
                const inner = dm[1];
                const sumMatch = inner.match(/<summary\b[^>]*>([\s\S]*?)<\/summary>/i);
                if (!sumMatch) continue;
                const teamInfo = this.extractMDTeamsFromHeading(sumMatch[1], null);
                if (!teamInfo || !teamInfo.num || teamInfo.num < 1 || teamInfo.num > 15 || seenNums.has(teamInfo.num)) continue;
                seenNums.add(teamInfo.num);
                const bodyHtml = inner.slice(sumMatch.index + sumMatch[0].length);
                const details = this.extractMDBlockDetails(bodyHtml, teamInfo.num);
                if (!details.comment) {
                    details.comment = this.decodeMDHtmlText(bodyHtml);
                }
                analysisList.push({
                    num: teamInfo.num,
                    home: teamInfo.home,
                    away: teamInfo.away,
                    homeRank: teamInfo.homeRank,
                    awayRank: teamInfo.awayRank,
                    ...details
                });
            }
        }

        if (analysisList.length < 14) {
            // Acordeones basados en encabezados numerados (<h2>/<h3>/<h4>/<button class="accordion-button"> "1. Local - Visitante")
            const headingRe = /<(h[2-4]|button|summary)\b[^>]*>([\s\S]{3,180}?)<\/\1>/gi;
            const foundHeadings = [];
            let hm;
            while ((hm = headingRe.exec(html)) !== null) {
                const plain = this.decodeMDHtmlText(hm[2]);
                if (!/^(?:pleno\s*al\s*15|p[\.\-_ ]?15|\d{1,2}\s*[\.º°\)\-:])/i.test(plain)) continue;
                const tInfo = this.extractMDTeamsFromHeading(hm[2], null);
                if (tInfo && tInfo.num >= 1 && tInfo.num <= 15 && !seenNums.has(tInfo.num)) {
                    foundHeadings.push({ teamInfo: tInfo, headerEnd: hm.index + hm[0].length, headerStart: hm.index });
                }
            }
            if (foundHeadings.length >= 14) {
                for (let i = 0; i < foundHeadings.length; i++) {
                    const cur = foundHeadings[i];
                    if (seenNums.has(cur.teamInfo.num)) continue;
                    const nextStart = (i + 1 < foundHeadings.length) ? foundHeadings[i + 1].headerStart : Math.min(html.length, cur.headerEnd + 6000);
                    const slice = html.slice(cur.headerEnd, nextStart);
                    const details = this.extractMDBlockDetails(slice, cur.teamInfo.num);
                    seenNums.add(cur.teamInfo.num);
                    analysisList.push({
                        num: cur.teamInfo.num,
                        home: cur.teamInfo.home,
                        away: cur.teamInfo.away,
                        homeRank: cur.teamInfo.homeRank,
                        awayRank: cur.teamInfo.awayRank,
                        ...details
                    });
                }
            }
        }

        if (analysisList.length < 14) return null;
        return {
            detectedJornadaNum: jNum ? String(jNum) : null,
            closingSchedule: jClose,
            matches: analysisList.sort((a, b) => a.num - b.num)
        };
    },

    parseMDAnalysisManualInput(rawInput, fallbackJornadaNum = null) {
        if (!rawInput || typeof rawInput !== 'string' || !rawInput.trim()) return null;
        // 1. Si incluye etiquetas HTML (p. ej. "Ver código fuente" Ctrl+U con desplegables ocultos), usar el extractor HTML completo
        if (/<(?:article|div|details|p|table|h2|span)\b/i.test(rawInput)) {
            const parsedHtml = this.parseMDAnalysisHTML(rawInput);
            if (parsedHtml && parsedHtml.matches && parsedHtml.matches.length >= 14) {
                if (!parsedHtml.detectedJornadaNum && fallbackJornadaNum) {
                    parsedHtml.detectedJornadaNum = String(fallbackJornadaNum);
                }
                return parsedHtml;
            }
        }

        // 2. Fallback: Texto plano copiado directamente de la página
        const lines = rawInput.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        const jMatch = rawInput.match(/(?:Jornada|J\.)\s*(\d{1,2})\b/i);
        const detectedJ = jMatch ? jMatch[1] : (fallbackJornadaNum ? String(fallbackJornadaNum) : null);

        const headerIdxs = [];
        lines.forEach((line, idx) => {
            if (/^(?:pleno\s*al\s*15|p[\.\-_ ]?15|\d{1,2}\s*[\.º°\)])\s+/i.test(line)) {
                const info = this.extractMDTeamsFromHeading(line, null);
                if (info && info.num >= 1 && info.num <= 15 && !headerIdxs.some(h => h.info.num === info.num)) {
                    headerIdxs.push({ idx, info });
                }
            }
        });

        if (headerIdxs.length < 14) return null;

        const matches = headerIdxs.map((entry, i) => {
            const endIdx = (i + 1 < headerIdxs.length) ? headerIdxs[i + 1].idx : Math.min(lines.length, entry.idx + 25);
            const sub = lines.slice(entry.idx + 1, endIdx);
            let schedule = '';
            let recommended = null;
            let quinPct = null;
            let laePct = null;
            let realPct = null;
            const commentLines = [];

            for (const sl of sub) {
                if (!schedule && /^(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\s*,?\s*\d{1,2}:\d{2}$/i.test(sl)) {
                    schedule = sl.toUpperCase();
                    continue;
                }
                const qM = sl.match(/%\s*en\s*quinielista\s+(\d+)\s+(\d+)\s+(\d+)/i);
                if (qM) { quinPct = { '1': parseInt(qM[1], 10), 'X': parseInt(qM[2], 10), '2': parseInt(qM[3], 10) }; continue; }
                const lM = sl.match(/%\s*en\s*lae\s+(\d+)\s+(\d+)\s+(\d+)/i);
                if (lM) { laePct = { '1': parseInt(lM[1], 10), 'X': parseInt(lM[2], 10), '2': parseInt(lM[3], 10) }; continue; }
                const rM = sl.match(/probabilidad\s*real\s+(\d+)\s+(\d+)\s+(\d+)/i);
                if (rM) { realPct = { '1': parseInt(rM[1], 10), 'X': parseInt(rM[2], 10), '2': parseInt(rM[3], 10) }; continue; }
                const recM = sl.match(/^recomendado\s+([1X2]{1,2}|[012M]\s*-\s*[012M])$/i);
                if (recM) { recommended = recM[1].replace(/\s+/g, '').toUpperCase(); continue; }
                if (/^(?:1\s+X\s+2|tu\s+pron[óo]stico|evoluci[óo]n\s+durante|local|visitante)$/i.test(sl)) continue;
                if (sl.length >= 25) commentLines.push(sl);
            }

            if (!recommended && entry.info.num < 15) {
                const p = realPct || quinPct;
                if (p) {
                    const mx = Math.max(p['1'] || 0, p['X'] || 0, p['2'] || 0);
                    if (mx > 0) recommended = p['1'] === mx ? '1' : (p['2'] === mx ? '2' : 'X');
                }
            }

            return {
                num: entry.info.num,
                home: entry.info.home,
                away: entry.info.away,
                homeRank: entry.info.homeRank,
                awayRank: entry.info.awayRank,
                schedule,
                comment: commentLines.join(' ').trim(),
                percentages: { quinielista: quinPct, lae: laePct, real: realPct },
                recommended
            };
        });

        return {
            detectedJornadaNum: detectedJ,
            closingSchedule: null,
            matches: matches.sort((a, b) => a.num - b.num)
        };
    },

    async enrichMDWithLosillaAPI(mdData) {
        if (!mdData || !mdData.detectedJornadaNum || !Array.isArray(mdData.matches)) return mdData;
        const jNum = mdData.detectedJornadaNum;
        try {
            const [resP, resA] = await Promise.allSettled([
                fetch(`https://api.eduardolosilla.es/v1/xml2/porcentajes?jornada=${jNum}`),
                fetch(`https://api.eduardolosilla.es/v1/xml2/analisis?jornada=${jNum}`)
            ]);
            if (resP.status === 'fulfilled' && resP.value.ok) {
                const xmlP = await resP.value.text();
                for (const m of xmlP.matchAll(/<partido\s+num="(\d+)"[^>]*porc_1="([^"]+)"\s+porc_X="([^"]+)"\s+porc_2="([^"]+)"/gi)) {
                    const num = parseInt(m[1], 10);
                    const target = mdData.matches.find(x => x.num === num);
                    if (target && (!target.percentages || !target.percentages.quinielista)) {
                        target.percentages = target.percentages || {};
                        target.percentages.quinielista = {
                            '1': Math.round(parseFloat(m[2]) || 0),
                            'X': Math.round(parseFloat(m[3]) || 0),
                            '2': Math.round(parseFloat(m[4]) || 0)
                        };
                    }
                }
            }
            if (resA.status === 'fulfilled' && resA.value.ok) {
                const xmlA = await resA.value.text();
                for (const m of xmlA.matchAll(/<partido\s+num="(\d+)"\s+uno="(\d+)"\s+equis="(\d+)"\s+dos="(\d+)"/gi)) {
                    const num = parseInt(m[1], 10);
                    const target = mdData.matches.find(x => x.num === num);
                    if (target && (!target.percentages || !target.percentages.real)) {
                        target.percentages = target.percentages || {};
                        target.percentages.real = {
                            '1': parseInt(m[2], 10) || 0,
                            'X': parseInt(m[3], 10) || 0,
                            '2': parseInt(m[4], 10) || 0
                        };
                    }
                }
            }
        } catch (e) {
            console.warn('[AppUtils] Enriquecimiento opcional Losilla omitido:', e.message);
        }
        return mdData;
    },

    buildValidatedMDAnalysisPayload(mdData, candidateJornadas = [], standings = null) {
        if (!mdData || !Array.isArray(mdData.matches) || mdData.matches.length < 14) return null;

        let weekendMatchCount = 0;
        let midweekMatchCount = 0;
        mdData.matches.forEach(m => {
            if (/s[aá]bado|domingo/i.test(m.schedule || '')) weekendMatchCount++;
            if (/martes|mi[eé]rcoles|jueves/i.test(m.schedule || '')) midweekMatchCount++;
        });

        const isMidweek = (weekendMatchCount === 0 && midweekMatchCount > 0) ||
            (Boolean(mdData.closingSchedule && /martes|mi[eé]rcoles|jueves/i.test(mdData.closingSchedule)) && weekendMatchCount === 0);

        let matchCount = 0;
        if (Array.isArray(candidateJornadas) && candidateJornadas.length > 0) {
            for (const tJornada of candidateJornadas) {
                if (!tJornada || !Array.isArray(tJornada.matches)) continue;
                let currentMatched = 0;
                tJornada.matches.forEach(tMatch => {
                    const found = mdData.matches.some(m =>
                        (this.areMDTeamsSimilar(m.home, tMatch.home) && this.areMDTeamsSimilar(m.away, tMatch.away)) ||
                        (this.areMDTeamsSimilar(m.home, tMatch.away) && this.areMDTeamsSimilar(m.away, tMatch.home))
                    );
                    if (found) currentMatched++;
                });
                if (currentMatched > matchCount) matchCount = currentMatched;
                if (currentMatched >= 8) break;
            }
        }

        const hasPrimera = this.hasPrimeraTeams(mdData.matches, 5);
        if (matchCount < 8 && !isMidweek && hasPrimera) {
            matchCount = mdData.matches.length;
        }

        const isAvailable = !isMidweek && (matchCount >= 8 || hasPrimera);

        return {
            updatedAt: new Date().toISOString(),
            available: isAvailable,
            matchCountWithTarget: matchCount,
            isMidweek,
            detectedJornadaNum: String(mdData.detectedJornadaNum),
            closingSchedule: mdData.closingSchedule || null,
            reason: isAvailable
                ? 'Análisis disponible y verificado en directo desde Mundo Deportivo.'
                : (isMidweek
                    ? 'Los análisis publicados en Mundo Deportivo corresponden a una jornada entre semana (Champions/Copa) y no a la jornada oficial de la Peña Maulas.'
                    : 'Los análisis de la próxima jornada aún no han sido publicados por Mundo Deportivo.'),
            matches: mdData.matches,
            standings: standings || { primera: [], segunda: [] }
        };
    },

    async fetchMDFromLosillaDirectAPI(preferredJornadaNum = null, existingMatches = []) {
        try {
            let jNum = preferredJornadaNum ? parseInt(preferredJornadaNum, 10) : null;
            let closingSchedule = null;

            try {
                const jMetaRes = await fetch('https://static.quinielista.es/quinielista/jornada_quiniela.json?t=' + Date.now(), { cache: 'no-store' });
                if (jMetaRes.ok) {
                    const jMeta = await jMetaRes.json();
                    const actual = jMeta && jMeta.Quiniela && jMeta.Quiniela.jornada_actual;
                    if (actual && actual.num && !jNum) {
                        jNum = parseInt(actual.num, 10);
                    }
                    if (actual && actual.fechaFinPenyas && (!jNum || parseInt(actual.num, 10) === jNum)) {
                        const dt = new Date(actual.fechaFinPenyas);
                        if (!isNaN(dt.getTime())) {
                            const dayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
                            const hh = String(dt.getHours()).padStart(2, '0');
                            const mm = String(dt.getMinutes()).padStart(2, '0');
                            closingSchedule = `${dayNames[dt.getDay()]} ${dt.getDate()} (${hh}:${mm})`;
                        }
                    }
                }
            } catch (eMeta) {}

            if (!jNum || isNaN(jNum)) return null;

            const [resP, resLae, resA, resH, resC] = await Promise.allSettled([
                fetch(`https://api.eduardolosilla.es/v1/xml2/porcentajes?jornada=${jNum}`),
                fetch(`https://api.eduardolosilla.es/v1/xml2/porcentajes_lae?jornada=${jNum}`),
                fetch(`https://api.eduardolosilla.es/v1/xml2/analisis?jornada=${jNum}`),
                fetch(`https://api.eduardolosilla.es/v1/xml2/horarios?jornada=${jNum}`),
                fetch(`https://api.eduardolosilla.es/v1/xml2/comentarios?jornada=${jNum}`)
            ]);

            const byNum = new Map();
            const ensureEntry = (n) => {
                if (!byNum.has(n)) {
                    byNum.set(n, {
                        num: n,
                        home: '',
                        away: '',
                        homeRank: '',
                        awayRank: '',
                        schedule: '',
                        comment: '',
                        percentages: { quinielista: null, lae: null, real: null },
                        recommended: null
                    });
                }
                return byNum.get(n);
            };

            if (resP.status === 'fulfilled' && resP.value.ok) {
                const xmlP = await resP.value.text();
                for (const m of xmlP.matchAll(/<partido\s+num="(\d+)"\s+local="([^"]*)"\s+visitante="([^"]*)"\s+porc_1="([^"]*)"\s+porc_X="([^"]*)"\s+porc_2="([^"]*)"/gi)) {
                    const n = parseInt(m[1], 10);
                    if (n < 1 || n > 15 || !m[2] || !m[3]) continue;
                    const entry = ensureEntry(n);
                    entry.home = m[2].trim();
                    entry.away = m[3].trim();
                    entry.percentages.quinielista = {
                        '1': Math.round(parseFloat(m[4]) || 0),
                        'X': Math.round(parseFloat(m[5]) || 0),
                        '2': Math.round(parseFloat(m[6]) || 0)
                    };
                }
            }

            if (resLae.status === 'fulfilled' && resLae.value.ok) {
                const xmlL = await resLae.value.text();
                for (const m of xmlL.matchAll(/<partido\s+num="(\d+)"\s+local="([^"]*)"\s+visitante="([^"]*)"(?:\s+porc_1="([^"]*)"\s+porc_X="([^"]*)"\s+porc_2="([^"]*)")?/gi)) {
                    const n = parseInt(m[1], 10);
                    if (n < 1 || n > 15 || !m[2] || !m[3]) continue;
                    const entry = ensureEntry(n);
                    if (!entry.home) entry.home = m[2].trim();
                    if (!entry.away) entry.away = m[3].trim();
                    if (m[4] !== undefined && m[4] !== '') {
                        entry.percentages.lae = {
                            '1': Math.round(parseFloat(m[4]) || 0),
                            'X': Math.round(parseFloat(m[5]) || 0),
                            '2': Math.round(parseFloat(m[6]) || 0)
                        };
                    }
                }
            }

            if (resA.status === 'fulfilled' && resA.value.ok) {
                const xmlA = await resA.value.text();
                for (const m of xmlA.matchAll(/<partido\s+num="(\d+)"\s+uno="(\d+)"\s+equis="(\d+)"\s+dos="(\d+)"(?:\s+base="([^"]*)")?/gi)) {
                    const n = parseInt(m[1], 10);
                    if (n < 1 || n > 15) continue;
                    const entry = ensureEntry(n);
                    entry.percentages.real = {
                        '1': parseInt(m[2], 10) || 0,
                        'X': parseInt(m[3], 10) || 0,
                        '2': parseInt(m[4], 10) || 0
                    };
                    if (n < 15 && m[5] && /^[1X2]{1,2}$/i.test(m[5].trim())) {
                        entry.recommended = m[5].trim().toUpperCase();
                    }
                }
            }

            const dayExpand = {
                'LUN': 'LUNES', 'MAR': 'MARTES', 'MIE': 'MIÉRCOLES', 'MIÉ': 'MIÉRCOLES',
                'JUE': 'JUEVES', 'VIE': 'VIERNES', 'SAB': 'SÁBADO', 'SÁB': 'SÁBADO', 'DOM': 'DOMINGO'
            };
            if (resH.status === 'fulfilled' && resH.value.ok) {
                const xmlH = await resH.value.text();
                for (const m of xmlH.matchAll(/<partido\s+num="(\d+)"\s+dia="([^"]*)"\s+hora="([^"]*)"/gi)) {
                    const n = parseInt(m[1], 10);
                    if (n < 1 || n > 15) continue;
                    const entry = ensureEntry(n);
                    const fullDay = dayExpand[(m[2] || '').toUpperCase().trim()] || (m[2] || '').toUpperCase().trim();
                    entry.schedule = fullDay && m[3] ? `${fullDay}, ${m[3].trim()}` : (fullDay || m[3] || '');
                }
            }

            if (resC.status === 'fulfilled' && resC.value.ok) {
                const xmlC = await resC.value.text();
                for (const m of xmlC.matchAll(/<partido\s+num="(\d+)"[^>]*>([\s\S]*?)<\/partido>/gi)) {
                    const n = parseInt(m[1], 10);
                    if (n < 1 || n > 15) continue;
                    const txt = this.decodeMDHtmlText(m[2].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1'));
                    if (txt) ensureEntry(n).comment = txt;
                }
            }

            const list = Array.from(byNum.values())
                .filter(e => e.home && e.away)
                .sort((a, b) => a.num - b.num);

            if (list.length < 14) return null;

            // Conservar comentarios redactados y rankings si ya estaban sincronizados para esos mismos emparejamientos
            list.forEach(item => {
                const prev = (existingMatches || []).find(pm =>
                    pm && (pm.num === item.num || (this.areMDTeamsSimilar(pm.home, item.home) && this.areMDTeamsSimilar(pm.away, item.away)))
                );
                if (prev && this.areMDTeamsSimilar(prev.home, item.home) && this.areMDTeamsSimilar(prev.away, item.away)) {
                    if (!item.comment && prev.comment) item.comment = prev.comment;
                    if (!item.homeRank && prev.homeRank) item.homeRank = prev.homeRank;
                    if (!item.awayRank && prev.awayRank) item.awayRank = prev.awayRank;
                    if (!item.recommended && prev.recommended) item.recommended = prev.recommended;
                }
                if (!item.recommended && item.num < 15) {
                    const p = item.percentages.real || item.percentages.quinielista || item.percentages.lae;
                    if (p) {
                        const mx = Math.max(p['1'] || 0, p['X'] || 0, p['2'] || 0);
                        if (mx > 0) item.recommended = p['1'] === mx ? '1' : (p['2'] === mx ? '2' : 'X');
                    }
                } else if (!item.recommended && item.num === 15) {
                    const p = item.percentages.real || item.percentages.quinielista;
                    if (p) {
                        if ((p['1'] || 0) >= 55) item.recommended = '2-1';
                        else if ((p['2'] || 0) >= 55) item.recommended = '1-2';
                        else item.recommended = '1-1';
                    }
                }
            });

            return {
                detectedJornadaNum: String(jNum),
                closingSchedule,
                matches: list
            };
        } catch (e) {
            console.warn('[AppUtils] Error en fetchMDFromLosillaDirectAPI:', e.message);
            return null;
        }
    },

    async scrapeMDLiveFromBrowser(candidateJornadas = [], existingStandings = null, existingBest = null) {
        const mdUrl = 'https://www.mundodeportivo.com/servicios/quiniela';
        const minTargetJ = this.getMinTargetJornadaNum(candidateJornadas);

        // 1. Endpoint propio en Firebase Cloud Functions (descarga el HTML crudo del servidor antes de que el JS oculte desplegables)
        try {
            const cfCtrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            const cfTimer = cfCtrl ? setTimeout(() => cfCtrl.abort(), 4500) : null;
            const cfRes = await fetch('https://europe-west1-maulasweb.cloudfunctions.net/getMDAnalysis', {
                signal: cfCtrl ? cfCtrl.signal : undefined,
                cache: 'no-store'
            });
            if (cfTimer) clearTimeout(cfTimer);
            if (cfRes.ok) {
                const cfJson = await cfRes.json();
                const parsedCf = (cfJson && cfJson.html)
                    ? this.parseMDAnalysisHTML(cfJson.html)
                    : (cfJson && cfJson.matches && cfJson.matches.length >= 14 ? cfJson : null);
                if (parsedCf && parsedCf.matches && parsedCf.matches.length >= 14) {
                    await this.enrichMDWithLosillaAPI(parsedCf);
                    const payload = this.buildValidatedMDAnalysisPayload(parsedCf, candidateJornadas, existingStandings);
                    if (payload) {
                        if (typeof window !== 'undefined' && window.db && typeof window.db.collection === 'function') {
                            try { await window.db.collection('config').doc('md_analysis').set(payload); } catch (eDb) {}
                        }
                        return payload;
                    }
                }
            }
        } catch (eCf) {
            // Continuar silenciosamente con siguientes canales
        }

        // 2. Intentos sobre HTML crudo (tolerante a desplegables cerrados .closed / style="display:none")
        const attempts = [
            {
                url: `https://api.allorigins.win/raw?url=${encodeURIComponent(mdUrl)}`,
                headers: {},
                timeoutMs: 8000
            },
            {
                url: `https://r.jina.ai/${mdUrl}`,
                headers: { 'X-Return-Format': 'html', 'X-No-Cache': 'true' },
                timeoutMs: 7000
            }
        ];

        for (const attempt of attempts) {
            try {
                const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
                const timer = ctrl ? setTimeout(() => ctrl.abort(), attempt.timeoutMs || 8000) : null;
                const res = await fetch(attempt.url, {
                    headers: attempt.headers,
                    signal: ctrl ? ctrl.signal : undefined,
                    cache: 'no-store'
                });
                if (timer) clearTimeout(timer);
                if (!res.ok) continue;

                const html = await res.text();
                const parsed = this.parseMDAnalysisHTML(html);
                if (parsed && parsed.matches && parsed.matches.length >= 14) {
                    await this.enrichMDWithLosillaAPI(parsed);
                    const payload = this.buildValidatedMDAnalysisPayload(parsed, candidateJornadas, existingStandings);
                    if (payload) {
                        if (typeof window !== 'undefined' && window.db && typeof window.db.collection === 'function') {
                            try { await window.db.collection('config').doc('md_analysis').set(payload); } catch (eDb) {}
                        }
                        return payload;
                    }
                }
            } catch (e) {
                console.warn('[AppUtils] Canal intermedio omitido:', attempt.url, e.message);
            }
        }

        // 3. Canal directo oficial CORS-abierto (Eduardo Losilla / Quinielista, proveedor real del módulo de Mundo Deportivo),
        //    conservando los textos de análisis ya sincronizados por el bot del servidor en Firestore / GitHub Raw
        const prevMatches = (existingBest && Array.isArray(existingBest.matches)) ? existingBest.matches : [];
        const directLosilla = await this.fetchMDFromLosillaDirectAPI(minTargetJ || null, prevMatches);
        if (directLosilla && directLosilla.matches && directLosilla.matches.length >= 14) {
            const payload = this.buildValidatedMDAnalysisPayload(directLosilla, candidateJornadas, existingStandings);
            if (payload) {
                const existingJ = existingBest ? (parseInt(existingBest.detectedJornadaNum, 10) || 0) : 0;
                const newJ = parseInt(payload.detectedJornadaNum, 10) || 0;
                const existingHasComments = prevMatches.filter(m => m && m.comment && m.comment.length > 20).length >= 10;
                const newHasComments = payload.matches.filter(m => m && m.comment && m.comment.length > 20).length >= 10;
                // No sobrescribir Firestore si ya teníamos los 15 comentarios narrativos de esta misma jornada y este canal solo refrescó porcentajes
                if (typeof window !== 'undefined' && window.db && typeof window.db.collection === 'function') {
                    if (newJ > existingJ || newHasComments || !existingHasComments) {
                        try { await window.db.collection('config').doc('md_analysis').set(payload); } catch (eDb) {}
                    }
                }
                return payload;
            }
        }

        return null;
    },

    getMinTargetJornadaNum(jornadas = []) {
        if (!Array.isArray(jornadas) || jornadas.length === 0) return 0;
        const sorted = jornadas
            .filter(j => j && j.active !== false && !isNaN(parseInt(j.number, 10)))
            .slice()
            .sort((a, b) => parseInt(a.number, 10) - parseInt(b.number, 10));

        const nowMs = Date.now();
        for (const j of sorted) {
            const matches = Array.isArray(j.matches) ? j.matches : [];
            const filled = matches.filter(m => {
                if (!m || m.result === undefined || m.result === null) return false;
                const r = String(m.result).trim();
                return r !== '' && r !== '-' && r.toLowerCase() !== 'por definir';
            }).length;

            if (filled < 15) {
                const dObj = j.date ? this.parseDate(j.date) : null;
                // Descartar jornadas antiguas sin rellenar cuya fecha de domingo pasó hace más de 36 horas
                if (dObj && (nowMs - dObj.getTime()) > 36 * 3600 * 1000 && filled > 0) {
                    continue;
                }
                return parseInt(j.number, 10) || 0;
            }
        }
        return 0;
    },

    async fetchMDAnalysis({ forceLive = false, jornadas = [] } = {}) {
        const minTargetJ = this.getMinTargetJornadaNum(jornadas);

        const fetchJsonWithTimeout = async (url, ms = 4000) => {
            const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
            const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
            try {
                const res = await fetch(url, { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
                if (!res.ok) return null;
                return await res.json();
            } catch (e) {
                return null;
            } finally {
                if (timer) clearTimeout(timer);
            }
        };

        const fetchFirestoreMD = async () => {
            if (typeof window === 'undefined' || !window.db || typeof window.db.collection !== 'function') return null;
            try {
                const snap = await window.db.collection('config').doc('md_analysis').get();
                return snap && snap.exists ? snap.data() : null;
            } catch (e) {
                return null;
            }
        };

        const rawGithubUrl = `https://raw.githubusercontent.com/Maula-Web/maula-web.github.io/main/datos_auxiliares/analisis_mundodeportivo.json?t=${Date.now()}`;
        const localUrl = `datos_auxiliares/analisis_mundodeportivo.json?t=${Date.now()}`;

        // 1. Consultar fuentes sincronizadas (Firestore + GitHub Raw directo de rama main + archivo local)
        const [cloudData, rawRepoData, localData] = await Promise.all([
            fetchFirestoreMD(),
            fetchJsonWithTimeout(rawGithubUrl, 4500),
            fetchJsonWithTimeout(localUrl, 3500)
        ]);

        const rawCandidates = [cloudData, rawRepoData, localData].filter(Boolean);
        const maxSeenJ = rawCandidates.reduce((mx, c) => Math.max(mx, parseInt(c.detectedJornadaNum, 10) || 0), 0);
        const minValidJornada = Math.max(minTargetJ, maxSeenJ);

        const scoreData = (d) => {
            if (!d || !Array.isArray(d.matches) || d.matches.length === 0) return -1e9;
            const jNum = parseInt(d.detectedJornadaNum, 10) || 0;
            const isStaleJornada = minValidJornada > 0 && jNum < minValidJornada;
            // Nunca premiar con availBonus una jornada ya pasada/inferior a la próxima jornada objetivo
            const availBonus = (!isStaleJornada && d.available === true && d.isMidweek !== true) ? 100000 : 0;
            const stalePenalty = isStaleJornada ? -50000 : 0;
            const ts = d.updatedAt ? (new Date(d.updatedAt).getTime() / 1e12) : 0;
            return availBonus + stalePenalty + (jNum * 100) + ts;
        };

        rawCandidates.sort((a, b) => scoreData(b) - scoreData(a));
        let best = rawCandidates[0] || null;

        const fallbackStandings = (best && best.standings && Array.isArray(best.standings.primera) && best.standings.primera.length > 0)
            ? best.standings
            : (rawCandidates.find(c => c.standings && Array.isArray(c.standings.primera) && c.standings.primera.length > 0)?.standings || { primera: [], segunda: [] });

        // 2. Disparar raspado en vivo si se fuerza manualmente, si no hay análisis disponible,
        //    o si la jornada almacenada es anterior a la próxima jornada abierta de la Peña (ej. J.25 < J.27)
        const bestJNum = best ? (parseInt(best.detectedJornadaNum, 10) || 0) : 0;
        const needsFreshJornada = !best || best.available !== true || best.isMidweek === true || (minValidJornada > 0 && bestJNum < minValidJornada);

        let shouldScrapeLive = forceLive;
        if (!shouldScrapeLive && needsFreshJornada) {
            const attemptKey = `maulas_md_live_ts_${minValidJornada || 'latest'}`;
            let recentlyAttempted = false;
            if (typeof sessionStorage !== 'undefined') {
                const lastTs = parseInt(sessionStorage.getItem(attemptKey) || '0', 10);
                if (lastTs && (Date.now() - lastTs) < 10 * 60 * 1000) {
                    recentlyAttempted = true;
                }
            }
            if (!recentlyAttempted) {
                shouldScrapeLive = true;
                try {
                    if (typeof sessionStorage !== 'undefined') {
                        sessionStorage.setItem(attemptKey, String(Date.now()));
                    }
                } catch (e) {}
            }
        }

        if (shouldScrapeLive) {
            const liveData = await this.scrapeMDLiveFromBrowser(jornadas, fallbackStandings, best);
            if (liveData) {
                const bestComments = (best && Array.isArray(best.matches)) ? best.matches.filter(m => m && m.comment).length : 0;
                const liveComments = Array.isArray(liveData.matches) ? liveData.matches.filter(m => m && m.comment).length : 0;
                const sameJornada = best && String(best.detectedJornadaNum) === String(liveData.detectedJornadaNum);
                // Si es la misma jornada y best ya tenía los textos narrativos de los desplegables, fusionar porcentajes frescos conservando textos
                if (sameJornada && bestComments > liveComments) {
                    liveData.matches = liveData.matches.map(lm => {
                        const bm = best.matches.find(x => x.num === lm.num);
                        return bm ? { ...lm, comment: lm.comment || bm.comment, homeRank: lm.homeRank || bm.homeRank, awayRank: lm.awayRank || bm.awayRank } : lm;
                    });
                }
                if (forceLive || scoreData(liveData) >= scoreData(best)) {
                    best = liveData;
                }
            }
        }

        // Si tenemos un candidato mejor que lo guardado en Firestore (ej. vino de GitHub Raw), sincronizar Firestore
        if (best && typeof window !== 'undefined' && window.db && typeof window.db.collection === 'function') {
            if (!cloudData || scoreData(best) > scoreData(cloudData)) {
                try { await window.db.collection('config').doc('md_analysis').set(best); } catch (e) {}
            }
        }

        if (best && typeof sessionStorage !== 'undefined') {
            try {
                sessionStorage.setItem('maulas_md_analysis', JSON.stringify(best));
            } catch (e) {}
        }

        return best;
    }
};

if (typeof window !== 'undefined') {
    window.AppUtils = AppUtils;
}

/**
 * Global UI Features (Clock & Connectivity Status)
 * Injected automatically since utils.js is present on all pages.
 */
if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', async () => {
    // Create Clock Element
    const clockId = 'maulas-global-clock';
    if (!document.getElementById(clockId)) {
        const clockDiv = document.createElement('div');
        clockDiv.id = clockId;
        clockDiv.style.position = 'fixed';
        clockDiv.style.bottom = '10px';
        clockDiv.style.right = '10px';
        
        const isInitialLight = (window.AppTheme && window.AppTheme.getTheme() === 'light') || document.documentElement.classList.contains('light-theme');
        if (isInitialLight) {
            clockDiv.style.background = 'rgba(255, 255, 255, 0.95)';
            clockDiv.style.color = '#334155';
            clockDiv.style.border = '1px solid #e8dfcf';
            clockDiv.style.boxShadow = '0 4px 15px rgba(120, 90, 40, 0.12)';
        } else {
            clockDiv.style.background = 'rgba(0, 0, 0, 0.7)';
            clockDiv.style.color = '#fff';
            clockDiv.style.border = 'none';
            clockDiv.style.boxShadow = '0 0 5px rgba(0,0,0,0.3)';
        }

        clockDiv.style.padding = '5px 10px';
        clockDiv.style.borderRadius = '8px';
        clockDiv.style.fontFamily = 'monospace';
        clockDiv.style.fontSize = '0.85rem';
        clockDiv.style.zIndex = '9990';
        clockDiv.style.pointerEvents = 'none'; // Click through
        clockDiv.style.userSelect = 'none';
        document.body.appendChild(clockDiv);

        // Update Function
        const updateClock = () => {
            const now = new Date();
            const dateStr = now.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
            const timeStr = now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

            // Get User Name
            let userName = 'Invitado';
            try {
                const u = JSON.parse(sessionStorage.getItem('maulas_user'));
                if (u) userName = AppUtils.getMemberName(u);
            } catch (e) { }

            const isLight = document.documentElement.classList.contains('light-theme');
            const userColor = isLight ? '#b45309' : '#ffd54f';
            const isOnline = typeof navigator !== 'undefined' ? (navigator.onLine !== false) : true;
            const statusDot = isOnline
                ? `<span title="Conectado a la nube" style="display:inline-block; width:7px; height:7px; border-radius:50%; background:#10b981; margin-right:6px; box-shadow:0 0 6px #10b981; vertical-align:middle;"></span>`
                : `<span title="Modo sin conexión (datos locales)" style="display:inline-block; width:7px; height:7px; border-radius:50%; background:#f59e0b; margin-right:4px; box-shadow:0 0 6px #f59e0b; vertical-align:middle;"></span><span style="color:#f59e0b; font-weight:800; font-size:9px; margin-right:6px; text-transform:uppercase;">Offline</span>`;

            clockDiv.innerHTML = `${statusDot}<span style="color:${userColor}; font-weight:bold; margin-right:8px;">👤 ${userName}</span><span>${dateStr} ${timeStr}</span>`;
        };

        // Listen for online / offline events
        window.addEventListener('online', () => {
            updateClock();
            if (window.AppUtils && typeof window.AppUtils.showToast === 'function') {
                window.AppUtils.showToast('🟢 Conexión restablecida con la nube', 'success');
            }
        });
        window.addEventListener('offline', () => {
            updateClock();
            if (window.AppUtils && typeof window.AppUtils.showToast === 'function') {
                window.AppUtils.showToast('🟠 Modo sin conexión (utilizando caché local)', 'info');
            }
        });

        // Start
        updateClock();
        setInterval(updateClock, 1000);
    }
});
}

// =========================================================================
// GESTOR DE VERSIONES DE LA APLICACIÓN (V1 CLÁSICA <-> PRO)
// =========================================================================
window.AppVersion = {
    PAGE_MAP: {
        inicio: { v1: 'index.html', v2: 'dashboard_2.html' },
        socios: { v1: 'socios.html', v2: 'socios_2.html' },
        bote: { v1: 'bote.html', v2: 'bote_2.html' },
        jornadas: { v1: 'jornadas.html', v2: 'jornadas_2.html' },
        pronosticos: { v1: 'pronosticos.html', v2: 'pronosticos_2.html' },
        clasificacion: { v1: 'resultados.html', v2: 'clasificacion_2.html' },
        resumen: { v1: 'resumen-temporada.html', v2: 'resumen_2.html' },
        votaciones: { v1: 'votaciones.html', v2: 'votaciones_2.html' },
        admin: { v1: 'admin.html', v2: 'admin_2.html' }
    },

    COUNTERPARTS: {
        'index.html': 'dashboard_2.html',
        'dashboard_2.html': 'index.html',
        'socios.html': 'socios_2.html',
        'socios_2.html': 'socios.html',
        'bote.html': 'bote_2.html',
        'bote_2.html': 'bote.html',
        'jornadas.html': 'jornadas_2.html',
        'jornadas_2.html': 'jornadas.html',
        'pronosticos.html': 'pronosticos_2.html',
        'pronosticos_2.html': 'pronosticos.html',
        'resultados.html': 'clasificacion_2.html',
        'clasificacion_2.html': 'resultados.html',
        'resultados_2.html': 'clasificacion_2.html',
        'resumen-temporada.html': 'resumen_2.html',
        'resumen_2.html': 'resumen-temporada.html',
        'votaciones.html': 'votaciones_2.html',
        'votaciones_2.html': 'votaciones.html',
        'admin.html': 'admin_2.html',
        'theme-editor.html': 'dashboard_2.html',
        'admin_2.html': 'admin.html'
    },

    OLD_TO_NEW: {
        'index.html': 'dashboard_2.html',
        'socios.html': 'socios_2.html',
        'bote.html': 'bote_2.html',
        'jornadas.html': 'jornadas_2.html',
        'pronosticos.html': 'pronosticos_2.html',
        'resultados.html': 'clasificacion_2.html',
        'resumen-temporada.html': 'resumen_2.html',
        'votaciones.html': 'votaciones_2.html',
        'admin.html': 'admin_2.html',
        'theme-editor.html': 'dashboard_2.html'
    },

    isFernandoLozano() {
        try {
            const userStr = sessionStorage.getItem('maulas_user') || localStorage.getItem('maulas_user');
            if (!userStr) return false;
            const u = JSON.parse(userStr);
            const uid = String(u.id || '');
            const umail = (u.email || '').toLowerCase().trim();
            const uname = (u.name || '').toLowerCase().trim();
            const uphone = (u.phone || '').toLowerCase().trim();
            return (
                uid === '6' ||
                umail === 'lozano@maulas.com' ||
                uname.includes('fernando lozano') ||
                (uname.includes('lozano') && !uname.includes('ram')) ||
                uphone.includes('lozano')
            );
        } catch (e) {
            return false;
        }
    },

    checkAccessGuard() {
        const currFile = (window.location.pathname || '').split('/').pop() || 'index.html';
        // Si se entra a una hoja vieja (como index.html), redirigir por defecto a la versión Pro
        if (this.OLD_TO_NEW[currFile]) {
            const mode = localStorage.getItem('maulas_version_mode');
            // Si no hay modo explícito o es v2, redirigir siempre a la versión Pro
            if (!mode || mode === 'v2' || !this.isFernandoLozano()) {
                window.location.replace(this.OLD_TO_NEW[currFile]);
                return true;
            }
        }
        return false;
    },

    getMode() {
        // Por defecto arranca siempre contra la versión Pro (v2)
        const stored = localStorage.getItem('maulas_version_mode');
        if (stored === 'v1' && this.isFernandoLozano()) return 'v1';
        return 'v2';
    },

    setMode(mode) {
        if (!this.isFernandoLozano()) return;
        localStorage.setItem('maulas_version_mode', mode);
        this.updateButtons(mode);
        this.updateLinks(mode);
    },

    switchMode(targetMode) {
        if (!this.isFernandoLozano()) return;
        localStorage.setItem('maulas_version_mode', targetMode);
        const currFile = window.location.pathname.split('/').pop() || '';
        const counterpart = this.COUNTERPARTS[currFile];

        if (counterpart) {
            window.location.href = counterpart;
        } else {
            this.updateButtons(targetMode);
            this.updateLinks(targetMode);
        }
    },

    updateButtons(mode) {
        document.querySelectorAll('[data-version-btn="v1"], #btn-version-v1').forEach(btn => {
            if (mode === 'v1') {
                btn.className = 'px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow';
            } else {
                btn.className = 'px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold transition text-slate-400 hover:text-white';
            }
        });
        document.querySelectorAll('[data-version-btn="v2"], #btn-version-v2').forEach(btn => {
            if (mode === 'v2') {
                btn.className = 'px-2 sm:px-2.5 py-1 rounded-lg text-xs font-bold transition bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow';
            } else {
                btn.className = 'px-2 sm:px-2.5 py-1 rounded-lg text-xs font-semibold transition text-slate-400 hover:text-white';
            }
        });
    },

    updateLinks(mode) {
        const effectiveMode = (this.isFernandoLozano() && mode === 'v1') ? 'v1' : 'v2';
        document.querySelectorAll('[data-version-link]').forEach(el => {
            const key = el.getAttribute('data-version-link');
            if (this.PAGE_MAP[key]) {
                el.href = this.PAGE_MAP[key][effectiveMode];
            }
        });
    },

    updateVisibility() {
        // El selector de versión se quita de todos los menús de la aplicación (incluyendo Fernando Lozano)
        document.documentElement.classList.add('hide-version-switcher');

        const switchers = document.querySelectorAll(
            '#version-switcher-container, #version-switcher-container-mobile, .version-switcher-wrapper, [data-version-btn], #btn-version-v1, #btn-version-v2'
        );
        switchers.forEach(el => {
            el.style.setProperty('display', 'none', 'important');
        });
    },

    injectOldPageSwitcher() {
        // Si Fernando está navegando directamente por una hoja original/clásica, ofrecerle acceso rápido a Pro
        if (!this.isFernandoLozano()) return;
        const currFile = (window.location.pathname || '').split('/').pop() || 'index.html';
        if (currFile === 'index.html') return;
        const counterpart = this.OLD_TO_NEW[currFile];
        if (!counterpart) return;

        if (document.getElementById('fernando-version-switcher')) return;

        const floatDiv = document.createElement('div');
        floatDiv.id = 'fernando-version-switcher';
        floatDiv.style.cssText = 'position:fixed; bottom:16px; right:16px; z-index:999999; background:rgba(15,23,42,0.92); border:1px solid #f59e0b; padding:6px 12px; border-radius:12px; box-shadow:0 10px 25px rgba(0,0,0,0.8); display:flex; align-items:center; gap:8px; font-family:sans-serif; font-size:12px; font-weight:bold; backdrop-filter:blur(8px);';
        floatDiv.innerHTML = `
            <span style="color:#f59e0b;">Versión:</span>
            <span style="background:#f59e0b; color:#0f172a; padding:3px 8px; border-radius:6px;">Clásica</span>
            <a href="${counterpart}" style="color:#94a3b8; text-decoration:none; padding:3px 8px; border-radius:6px; background:#1e293b; border:1px solid #334155; transition:all 0.2s;" onmouseover="this.style.color='#fff'" onmouseout="this.style.color='#94a3b8'">Ir a Pro ➔</a>
        `;
        document.body.appendChild(floatDiv);
    },

    init() {
        if (this.checkAccessGuard()) return;
        this.updateVisibility();
        const mode = this.getMode();
        this.updateButtons(mode);
        this.updateLinks(mode);
        this.injectOldPageSwitcher();
    }
};

window.AppTheme = {
    getTheme() {
        const stored = localStorage.getItem('maulas_theme_mode');
        if (stored === 'light' || stored === 'dark') return stored;
        return 'dark'; // Modo oscuro 100% intacto por defecto
    },

    setTheme(theme) {
        localStorage.setItem('maulas_theme_mode', theme);
        this.applyTheme(theme);
    },

    toggle() {
        const current = this.getTheme();
        const next = (current === 'light') ? 'dark' : 'light';
        this.setTheme(next);
    },

    applyTheme(theme) {
        const root = document.documentElement;
        const body = document.body;
        if (theme === 'light') {
            root.classList.remove('dark');
            root.classList.add('light-theme');
            if (body) {
                body.classList.remove('dark');
                body.classList.add('light-theme');
            }
        } else {
            root.classList.remove('light-theme');
            root.classList.add('dark');
            if (body) {
                body.classList.remove('light-theme');
                body.classList.add('dark');
            }
        }

        const clockDiv = document.getElementById('maulas-global-clock');
        if (clockDiv) {
            if (theme === 'light') {
                clockDiv.style.background = 'rgba(255, 255, 255, 0.95)';
                clockDiv.style.color = '#334155';
                clockDiv.style.border = '1px solid #e8dfcf';
                clockDiv.style.boxShadow = '0 4px 15px rgba(120, 90, 40, 0.12)';
            } else {
                clockDiv.style.background = 'rgba(0, 0, 0, 0.7)';
                clockDiv.style.color = '#fff';
                clockDiv.style.border = 'none';
                clockDiv.style.boxShadow = '0 0 5px rgba(0,0,0,0.3)';
            }
        }

        this.updateButtons(theme);
    },

    updateButtons(theme) {
        document.querySelectorAll('[data-theme-btn="light"], #btn-theme-light').forEach(btn => {
            const isMobile = btn.closest('#theme-switcher-container-mobile');
            if (theme === 'light') {
                btn.className = isMobile 
                    ? 'px-1.5 py-0.5 rounded text-xs font-bold transition bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow'
                    : 'px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow';
            } else {
                btn.className = isMobile
                    ? 'px-1.5 py-0.5 rounded text-xs transition text-slate-400'
                    : 'px-2 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 text-slate-400 hover:text-white';
            }
        });
        document.querySelectorAll('[data-theme-btn="dark"], #btn-theme-dark').forEach(btn => {
            const isMobile = btn.closest('#theme-switcher-container-mobile');
            if (theme === 'dark') {
                btn.className = isMobile
                    ? 'px-1.5 py-0.5 rounded text-xs font-bold transition bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow'
                    : 'px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow';
            } else {
                btn.className = isMobile
                    ? 'px-1.5 py-0.5 rounded text-xs transition text-slate-400'
                    : 'px-2 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 text-slate-400 hover:text-white';
            }
        });
    },

    init() {
        const theme = this.getTheme();
        this.applyTheme(theme);
    }
};

// =========================================================================
// GESTOR DE TAMAÑO DE TEXTO (ACCESIBILIDAD 4 NIVELES)
// normal (100% original) | medium (+12%) | large (+25%) | xlarge (+38%)
// =========================================================================
window.AppTextScale = {
    SIZES: [
        { id: 'normal', label: 'Normal (Original)', short: 'A', desc: 'Tamaño estándar original (100%)' },
        { id: 'medium', label: 'Ligero (+4%)', short: 'A+', desc: 'Mínimo realce de textos y tablas' },
        { id: 'large', label: 'Medio (+7%)', short: 'A++', desc: 'Lectura más cómoda y nítida' },
        { id: 'xlarge', label: 'Grande (+10%)', short: 'A+++', desc: 'Máximo aumento configurado (+10%)' }
    ],

    getScale() {
        const stored = localStorage.getItem('maulas_text_scale');
        if (stored && ['normal', 'medium', 'large', 'xlarge'].includes(stored)) {
            return stored;
        }
        return 'normal'; // Por defecto: versión original
    },

    setScale(scaleId) {
        if (!['normal', 'medium', 'large', 'xlarge'].includes(scaleId)) scaleId = 'normal';
        localStorage.setItem('maulas_text_scale', scaleId);
        this.applyScale(scaleId);
        this.updateUI(scaleId);
    },

    applyScale(scaleId) {
        const root = document.documentElement;
        root.classList.remove('text-size-normal', 'text-size-medium', 'text-size-large', 'text-size-xlarge');
        if (scaleId !== 'normal') {
            root.classList.add(`text-size-${scaleId}`);
        }
    },

    toggleDropdown(e) {
        if (e) {
            e.preventDefault();
            e.stopPropagation();
        }
        const dropdown = document.getElementById('text-scale-dropdown-panel');
        if (!dropdown) return;

        const isHidden = dropdown.classList.contains('hidden');
        if (isHidden) {
            // Determinar si estamos en móvil por ancho de pantalla o por el disparador pulsado
            const isMobileView = window.innerWidth < 768 || (e && e.currentTarget && e.currentTarget.id === 'btn-text-scale-trigger-mobile');
            
            if (isMobileView) {
                // En móvil: modal/panel centrado o anclado arriba con fondo fijo y z-index máximo
                dropdown.style.position = 'fixed';
                dropdown.style.top = '62px';
                dropdown.style.right = '10px';
                dropdown.style.left = 'auto';
                dropdown.style.width = 'min(300px, calc(100vw - 20px))';
                dropdown.style.maxWidth = '300px';
            } else {
                // En escritorio: posicionado relativo al trigger de escritorio
                const triggerDesktop = document.getElementById('btn-text-scale-trigger');
                if (triggerDesktop) {
                    const rect = triggerDesktop.getBoundingClientRect();
                    dropdown.style.position = 'fixed';
                    dropdown.style.top = (rect.bottom + 8) + 'px';
                    dropdown.style.right = (window.innerWidth - rect.right) + 'px';
                    dropdown.style.left = 'auto';
                    dropdown.style.width = '16rem';
                    dropdown.style.maxWidth = 'none';
                }
            }

            dropdown.classList.remove('hidden');
            dropdown.classList.add('flex');
        } else {
            dropdown.classList.add('hidden');
            dropdown.classList.remove('flex');
        }
    },

    closeDropdown() {
        const dropdown = document.getElementById('text-scale-dropdown-panel');
        if (dropdown && !dropdown.classList.contains('hidden')) {
            dropdown.classList.add('hidden');
            dropdown.classList.remove('flex');
        }
    },

    updateUI(scaleId) {
        // Actualizar indicador en los botones triggers
        const curr = this.SIZES.find(s => s.id === scaleId) || this.SIZES[0];
        document.querySelectorAll('.text-scale-trigger-label').forEach(el => {
            el.textContent = curr.short;
        });

        const mobileTrigger = document.getElementById('btn-text-scale-trigger-mobile');
        if (mobileTrigger) {
            mobileTrigger.innerHTML = `🔤 <span class="text-[9px] font-mono text-amber-500 font-bold ml-0.5">${curr.short}</span>`;
        }

        // Actualizar estados activos dentro del dropdown
        document.querySelectorAll('[data-text-scale-opt]').forEach(btn => {
            const optId = btn.getAttribute('data-text-scale-opt');
            const check = btn.querySelector('.check-indicator');
            if (optId === scaleId) {
                btn.classList.add('active-scale');
                if (check) check.style.display = 'inline';
            } else {
                btn.classList.remove('active-scale');
                if (check) check.style.display = 'none';
            }
        });
    },

    injectControls() {
        // Evitar inyección duplicada
        if (document.getElementById('text-scale-control-wrapper') || document.getElementById('text-scale-dropdown-panel')) return;

        // Buscar contenedor de tema en escritorio y móvil
        const themeDesktop = document.getElementById('theme-switcher-container');
        const themeMobile = document.getElementById('theme-switcher-container-mobile');

        const currScale = this.getScale();
        const currObj = this.SIZES.find(s => s.id === currScale) || this.SIZES[0];

        // 1. Panel Flotante Desplegable inyectado DIRECTAMENTE EN DOCUMENT.BODY
        // (De este modo ningún contenedor ancestro con display:none o overflow:hidden puede bloquearlo)
        const dropdown = document.createElement('div');
        dropdown.id = 'text-scale-dropdown-panel';
        dropdown.className = 'hidden fixed p-2 rounded-2xl border shadow-2xl z-[99999] flex-col gap-1 backdrop-blur-xl animate-in fade-in duration-200';
        dropdown.onclick = (e) => e.stopPropagation();
        dropdown.innerHTML = `
            <div class="text-scale-header px-2.5 py-1.5 border-b mb-1">
                <span class="text-[10px] font-black uppercase tracking-wider block">Tamaño de Texto</span>
                <p class="text-[11px] leading-tight mt-0.5">Adaptable a pantallas de PC, tablet y móvil.</p>
            </div>
            ${this.SIZES.map(s => `
                <button type="button" data-text-scale-opt="${s.id}" onclick="window.AppTextScale.setScale('${s.id}'); window.AppTextScale.closeDropdown();"
                        class="text-scale-item-btn w-full px-3 py-2 rounded-xl text-left text-xs font-semibold transition flex items-center justify-between border border-transparent cursor-pointer ${s.id === currScale ? 'active-scale' : ''}">
                    <div>
                        <span class="font-bold block">${s.label}</span>
                        <span class="text-[10px] opacity-75 font-normal">${s.desc}</span>
                    </div>
                    <span class="check-indicator text-amber-500 font-black text-sm" style="display:${s.id === currScale ? 'inline' : 'none'};">✓</span>
                </button>
            `).join('')}
        `;
        document.body.appendChild(dropdown);

        // 2. Disparador en Escritorio
        if (themeDesktop && themeDesktop.parentElement) {
            const wrapper = document.createElement('div');
            wrapper.id = 'text-scale-control-wrapper';
            wrapper.className = 'relative flex-shrink-0';
            wrapper.innerHTML = `
                <button type="button" id="btn-text-scale-trigger" onclick="window.AppTextScale && window.AppTextScale.toggleDropdown(event)"
                        class="px-2.5 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-inner cursor-pointer"
                        title="Cambiar tamaño de texto (Accesibilidad)">
                    <span class="text-sm">🔤</span>
                    <span class="text-scale-trigger-label font-mono text-[11px] font-black text-amber-500">${currObj.short}</span>
                    <span class="text-[9px] opacity-70">▾</span>
                </button>
            `;
            themeDesktop.parentElement.insertBefore(wrapper, themeDesktop.nextSibling);
        }

        // 3. Disparador en Móvil
        if (themeMobile && themeMobile.parentElement) {
            const mobileBtn = document.createElement('button');
            mobileBtn.id = 'btn-text-scale-trigger-mobile';
            mobileBtn.type = 'button';
            mobileBtn.onclick = (e) => this.toggleDropdown(e);
            mobileBtn.className = 'px-1.5 py-1 rounded-lg border text-[11px] font-black flex items-center justify-center gap-0.5 shadow-inner cursor-pointer select-none touch-manipulation';
            mobileBtn.title = 'Tamaño de texto';
            mobileBtn.innerHTML = `🔤 <span class="text-[9px] font-mono text-amber-500 font-bold ml-0.5">${currObj.short}</span>`;
            themeMobile.parentElement.insertBefore(mobileBtn, themeMobile.nextSibling);
        }

        // Cerrar panel al pinchar o hacer scroll fuera
        const outsideHandler = (e) => {
            const panel = document.getElementById('text-scale-dropdown-panel');
            const trigDesk = document.getElementById('btn-text-scale-trigger');
            const trigMob = document.getElementById('btn-text-scale-trigger-mobile');
            if (panel && !panel.classList.contains('hidden')) {
                if (!panel.contains(e.target) && (!trigDesk || !trigDesk.contains(e.target)) && (!trigMob || !trigMob.contains(e.target))) {
                    this.closeDropdown();
                }
            }
        };
        document.addEventListener('click', outsideHandler);
        document.addEventListener('touchend', outsideHandler);
    },

    init() {
        const scale = this.getScale();
        this.applyScale(scale);
        this.injectControls();
        this.updateUI(scale);
    }
};


// =========================================================================
// GESTOR DE MODO DE INTERFAZ: FÁCIL (ESENCIAL) VS PRO (COMPLETO)
// =========================================================================
window.AppUIMode = {
    isTargetUser() {
        // Abierto al 100% para todos los socios y usuarios de la Peña Maulas
        return true;
    },

    getMode() {
        try {
            const p = new URLSearchParams(window.location.search);
            if (p.get('modo') === 'facil' || p.get('facil') === '1') return 'easy';
            if (p.get('modo') === 'pro') return 'pro';
        } catch (e) {}
        const saved = localStorage.getItem('maulas_ui_mode');
        if (saved === 'pro') return 'pro';
        if (saved === 'easy') return 'easy';
        // Modo Fácil activado por defecto para todos los usuarios
        return 'easy';
    },

    setMode(mode) {
        const targetMode = mode === 'easy' ? 'easy' : 'pro';
        localStorage.setItem('maulas_ui_mode', targetMode);
        this.applyMode(targetMode);
        this.updateButtons(targetMode);
        try {
            window.dispatchEvent(new CustomEvent('maulas-ui-mode-changed', { detail: { mode: targetMode } }));
        } catch (e) {}
    },

    applyMode(mode) {
        const isEasy = (mode === 'easy');
        const root = document.documentElement;
        const body = document.body;

        if (isEasy) {
            root.classList.add('mode-easy');
            if (body) body.classList.add('mode-easy');
        } else {
            root.classList.remove('mode-easy');
            if (body) body.classList.remove('mode-easy');
        }

        // Asegurar que el CSS de modo fácil esté enlazado
        if (typeof document !== 'undefined' && !document.getElementById('css-mode-easy')) {
            const link = document.createElement('link');
            link.id = 'css-mode-easy';
            link.rel = 'stylesheet';
            link.href = 'css/mode-easy.css';
            document.head.appendChild(link);
        }
    },

    updateButtons(mode) {
        const isEasy = mode === 'easy';
        const dskEasy = document.getElementById('btn-ui-mode-easy');
        const dskPro = document.getElementById('btn-ui-mode-pro');
        const mobEasy = document.querySelector('#ui-mode-switcher-container-mobile [data-ui-mode-btn="easy"]');
        const mobPro = document.querySelector('#ui-mode-switcher-container-mobile [data-ui-mode-btn="pro"]');

        const activeClasses = 'px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950 shadow';
        const inactiveClasses = 'px-2 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 text-slate-400 hover:text-white';

        const mobActiveClasses = 'px-1.5 py-0.5 rounded text-xs font-bold transition bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950 shadow';
        const mobInactiveClasses = 'px-1.5 py-0.5 rounded text-xs transition text-slate-400';

        if (dskEasy && dskPro) {
            dskEasy.className = isEasy ? activeClasses : inactiveClasses;
            dskPro.className = !isEasy ? 'px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow' : inactiveClasses;
        }

        if (mobEasy && mobPro) {
            mobEasy.className = isEasy ? mobActiveClasses : mobInactiveClasses;
            mobPro.className = !isEasy ? 'px-1.5 py-0.5 rounded text-xs font-bold transition bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow' : mobInactiveClasses;
        }
    },

    injectControls() {
        if (!this.isTargetUser()) {
            const existDsk = document.getElementById('ui-mode-switcher-container');
            if (existDsk) existDsk.remove();
            const existMob = document.getElementById('ui-mode-switcher-container-mobile');
            if (existMob) existMob.remove();
            return;
        }

        if (document.getElementById('ui-mode-switcher-container')) return;

        const currentMode = this.getMode();
        const isEasy = currentMode === 'easy';

        // 1. Selector Escritorio (>= md)
        const themeDesktop = document.getElementById('theme-switcher-container');
        if (themeDesktop && themeDesktop.parentElement) {
            const container = document.createElement('div');
            container.id = 'ui-mode-switcher-container';
            container.className = 'flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-amber-500/40 text-xs font-bold shadow-inner';
            container.title = 'Modo de Interfaz (Básico vs Pro Completo)';
            container.innerHTML = `
                <button type="button" id="btn-ui-mode-easy" data-ui-mode-btn="easy" onclick="window.AppUIMode.setMode('easy')"
                        class="${isEasy ? 'px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950 shadow' : 'px-2 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 text-slate-400 hover:text-white'}"
                        title="Modo Fácil: solo datos y botones estrictamente necesarios">
                    <span>⚡</span>
                    <span class="inline">Fácil</span>
                </button>
                <button type="button" id="btn-ui-mode-pro" data-ui-mode-btn="pro" onclick="window.AppUIMode.setMode('pro')"
                        class="${!isEasy ? 'px-2 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow' : 'px-2 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1 text-slate-400 hover:text-white'}"
                        title="Modo Pro: web completa con todas las herramientas de auditoría">
                    <span>🚀</span>
                    <span class="inline">Pro</span>
                </button>
            `;
            themeDesktop.parentElement.insertBefore(container, themeDesktop);
        }

        // 2. Selector Móvil (< md)
        const themeMobile = document.getElementById('theme-switcher-container-mobile');
        if (themeMobile && themeMobile.parentElement) {
            const containerMobile = document.createElement('div');
            containerMobile.id = 'ui-mode-switcher-container-mobile';
            containerMobile.className = 'flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-amber-500/40 text-[11px] font-bold shadow-inner';
            containerMobile.title = 'Modo de Interfaz';
            containerMobile.innerHTML = `
                <button type="button" data-ui-mode-btn="easy" onclick="window.AppUIMode.setMode('easy')"
                        class="${isEasy ? 'px-1.5 py-0.5 rounded text-xs font-bold transition bg-gradient-to-r from-emerald-500 to-emerald-600 text-slate-950 shadow' : 'px-1.5 py-0.5 rounded text-xs transition text-slate-400'}"
                        title="Modo Fácil">⚡</button>
                <button type="button" data-ui-mode-btn="pro" onclick="window.AppUIMode.setMode('pro')"
                        class="${!isEasy ? 'px-1.5 py-0.5 rounded text-xs font-bold transition bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow' : 'px-1.5 py-0.5 rounded text-xs transition text-slate-400'}"
                        title="Modo Pro">🚀</button>
            `;
            themeMobile.parentElement.insertBefore(containerMobile, themeMobile);
        }
    },

    checkNavigationGuard() {
        if (!this.isTargetUser() || this.getMode() !== 'easy') return;
        try {
            const restricted = [
                'admin_2.html', 'administracion.html', 'admin.html',
                'socios_2.html', 'socios.html',
                'votaciones_2.html', 'votaciones.html',
                'resumen_2.html', 'resumen-temporada.html'
            ];
            const currFile = (window.location.pathname || '').split('/').pop() || '';
            if (restricted.includes(currFile)) {
                console.log('[Modo Fácil] Redirigiendo desde página restringida a dashboard_2.html');
                window.location.replace('dashboard_2.html?notice=modo_facil');
            }
        } catch (e) {}
    },

    init() {
        const mode = this.getMode();
        this.applyMode(mode);
        this.checkNavigationGuard();

        const onReady = () => {
            this.injectControls();
            this.updateButtons(this.getMode());
        };

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', onReady);
        } else {
            onReady();
        }
    }
};

// Inicializar de inmediato para evitar parpadeos
if (typeof window !== 'undefined' && window.location) {
    if (window.AppVersion) {
        window.AppVersion.checkAccessGuard();
        window.AppVersion.updateVisibility();
    }
    if (window.AppTheme) {
        window.AppTheme.init();
    }
    if (window.AppTextScale) {
        window.AppTextScale.applyScale(window.AppTextScale.getScale());
    }
    if (window.AppUIMode) {
        window.AppUIMode.init();
    }
}

// Inicializar al cargar el DOM
if (typeof document !== 'undefined') {
    const onDomReady = () => {
        if (window.AppVersion) window.AppVersion.init();
        if (window.AppTheme) window.AppTheme.init();
        if (window.AppTextScale) window.AppTextScale.init();
        if (window.AppUIMode) window.AppUIMode.init();

        // Auto-centrar la pestaña activa del menú en pantallas de móvil (solo el contenedor, nunca la ventana)
        try {
            if (window.innerWidth < 1024) {
                const isEasyMode = document.documentElement.classList.contains('mode-easy') || (document.body && document.body.classList.contains('mode-easy'));
                const navContainer = document.querySelector('nav .overflow-x-auto') || document.querySelector('nav .no-scrollbar');
                if (navContainer) {
                    if (isEasyMode) {
                        // En Modo Fácil, mantener siempre el menú anclado al inicio para no cortar 'Inicio'
                        navContainer.scrollLeft = 0;
                    } else {
                        const activeNavTab = document.querySelector('nav a[class*="bg-amber-500"], nav a[class*="bg-amber-500/20"]');
                        if (activeNavTab) {
                            setTimeout(() => {
                                // Si es la primera pestaña (Inicio), no desplazar
                                const firstLink = navContainer.querySelector('a');
                                if (activeNavTab === firstLink || activeNavTab.dataset.versionLink === 'dashboard') {
                                    navContainer.scrollLeft = 0;
                                    return;
                                }
                                const targetScroll = activeNavTab.offsetLeft - (navContainer.clientWidth / 2) + (activeNavTab.clientWidth / 2);
                                navContainer.scrollTo({ left: Math.max(0, targetScroll), behavior: 'smooth' });
                                if (window.scrollX !== 0 || document.documentElement.scrollLeft !== 0) {
                                    window.scrollTo({ left: 0 });
                                    document.documentElement.scrollLeft = 0;
                                }
                            }, 100);
                        }
                    }
                }
            }
        } catch (e) { }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', onDomReady);
    } else {
        onDomReady();
    }
}

// ==========================================================================
// CONTROLADOR UNIVERSAL DE TARJETAS PLEGABLES EN MÓVIL (KPIs COMPACTOS)
// ==========================================================================
if (typeof window !== 'undefined') {
    window.toggleKpiCard = function(triggerEl) {
        if (window.innerWidth >= 1024) return; // En PC siempre desplegado
        const card = triggerEl.closest('.collapsible-kpi') || triggerEl;
        if (!card) return;
        const body = card.querySelector('.collapsible-kpi-body');
        const chevron = card.querySelector('.kpi-chevron');
        if (!body) return;

        const isHidden = body.classList.contains('hidden');
        if (isHidden) {
            body.classList.remove('hidden');
            if (chevron) chevron.classList.add('rotate-180');
            card.classList.add('kpi-is-expanded');
        } else {
            body.classList.add('hidden');
            if (chevron) chevron.classList.remove('rotate-180');
            card.classList.remove('kpi-is-expanded');
        }

        // Actualizar el estado del botón maestro de la sección si existe
        const section = card.closest('section') || card.closest('.kpi-container') || card.parentElement;
        if (section) {
            const masterBtn = section.querySelector('.kpi-master-btn');
            if (masterBtn) {
                const allBodies = section.querySelectorAll('.collapsible-kpi-body');
                const anyHidden = Array.from(allBodies).some(b => b.classList.contains('hidden'));
                const masterText = masterBtn.querySelector('.kpi-master-text');
                const masterIcon = masterBtn.querySelector('.kpi-master-icon');
                if (masterText) masterText.textContent = anyHidden ? 'Desplegar todos' : 'Plegar todos';
                if (masterIcon) masterIcon.textContent = anyHidden ? '▼' : '▲';
            }
        }
    };

    window.toggleAllKpiCards = function(buttonEl) {
        const section = buttonEl.closest('section') || buttonEl.closest('.kpi-container') || buttonEl.parentElement.parentElement;
        if (!section) return;
        const cards = section.querySelectorAll('.collapsible-kpi');
        const allBodies = section.querySelectorAll('.collapsible-kpi-body');
        const anyHidden = Array.from(allBodies).some(b => b.classList.contains('hidden'));

        cards.forEach(card => {
            const body = card.querySelector('.collapsible-kpi-body');
            const chevron = card.querySelector('.kpi-chevron');
            if (!body) return;
            if (anyHidden) {
                body.classList.remove('hidden');
                if (chevron) chevron.classList.add('rotate-180');
                card.classList.add('kpi-is-expanded');
            } else {
                body.classList.add('hidden');
                if (chevron) chevron.classList.remove('rotate-180');
                card.classList.remove('kpi-is-expanded');
            }
        });

        const masterText = buttonEl.querySelector('.kpi-master-text');
        const masterIcon = buttonEl.querySelector('.kpi-master-icon');
        if (masterText) masterText.textContent = anyHidden ? 'Plegar todos' : 'Desplegar todos';
        if (masterIcon) masterIcon.textContent = anyHidden ? '▲' : '▼';
    };
}

// Exponer helpers globales de formato español
if (typeof window !== 'undefined') {
    window.formatNumberEs = AppUtils.formatNumberEs;
    window.formatEuro = AppUtils.formatEuro;
    window.formatMoney = AppUtils.formatEuro;
    window.formatCurrency = AppUtils.formatEuro;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { AppUtils };
}
