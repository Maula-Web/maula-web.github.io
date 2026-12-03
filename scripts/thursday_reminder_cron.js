/**
 * scripts/thursday_reminder_cron.js - Cron de Recordatorio de Quiniela (Jueves)
 * =========================================================================
 * Gestiona de forma desacoplada y con deduplicación estricta en Firestore
 * los dos avisos semanales de los jueves antes del cierre (17:00h Madrid):
 *
 * 1. CANAL TELEGRAM GRUPAL ("¡¡Por fin es jueves!! 🐸..."):
 *    - Se envía desde primera hora del jueves (respetando day, hour, startDate
 *      y endDate de `config/reminder` en Firestore, hasta las 16:59h).
 *    - Deduplicación diaria estricta en `jornadas/{id}.thursdayReminderDate`
 *      y en `push_log` (`type: 'telegram_thursday_reminder'`).
 *
 * 2. CANAL PUSH MÓVIL DE ÚLTIMA HORA ("⏰ ¡Plazo cierra hoy a las 17:00!"):
 *    - Se envía en la franja previa al cierre (14:45 - 16:58 hora Madrid)
 *      únicamente a los socios activos que AÚN NO han rellenado su quiniela.
 *    - Deduplicación diaria estricta en `push_log` (`type: 'thursday_reminder_cron'`).
 *
 * Modos soportados (variable de entorno REMINDER_MODE o argumento --mode=...):
 *   - auto           : Comportamiento inteligente según hora actual en Madrid (por defecto)
 *   - send_telegram  : Envía ahora el aviso de Telegram si aún no se envió hoy
 *   - send_push      : Envía ahora el Push móvil a pendientes si aún no se envió hoy
 *   - force_telegram : Fuerza el envío de Telegram ignorando filtro diario
 *   - force_push     : Fuerza el envío de Push móvil ignorando filtro diario
 * =========================================================================
 */

const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

// 1. Inicialización de Firebase Admin
function initFirebase() {
    const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!serviceAccountRaw) {
        console.error('\n❌ ERROR: Falta la variable de entorno FIREBASE_SERVICE_ACCOUNT.');
        console.error('Por favor, genera una clave privada en Firebase Console:');
        console.error('Project Settings > Service accounts > Generate new private key');
        console.error('Y añádela en GitHub Secrets con el nombre: FIREBASE_SERVICE_ACCOUNT\n');
        process.exit(1);
    }

    let serviceAccount;
    try {
        serviceAccount = JSON.parse(serviceAccountRaw);
    } catch (e) {
        console.error('❌ Error al parsear FIREBASE_SERVICE_ACCOUNT como JSON:', e.message);
        process.exit(1);
    }

    const app = initializeApp({
        credential: cert(serviceAccount)
    });

    return {
        db: getFirestore(app),
        messaging: getMessaging(app)
    };
}

// =========================================================================
// UTILIDADES HORARIAS DETERMINISTAS (EUROPE/MADRID)
// =========================================================================
function getMadridTimeInfo(now = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
    }).formatToParts(now);

    const map = {};
    for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
    }

    const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const year = Number(map.year);
    const month = Number(map.month);
    const dayOfMonth = Number(map.day);
    let hour = Number(map.hour);
    if (hour === 24) hour = 0;
    const minute = Number(map.minute);
    const dayOfWeek = weekdayMap[map.weekday] ?? 0;

    return {
        year,
        month,
        dayOfMonth,
        dayOfWeek,
        hour,
        minute,
        hm: hour * 100 + minute,
        hhmmStr: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
        // Formato español estándar sin ceros iniciales (ej: '3/12/2026'), compatible con histórico push_log
        dateStr: `${dayOfMonth}/${month}/${year}`,
        // Formato ISO (ej: '2026-12-03') para comparaciones de rango startDate / endDate
        isoDate: `${year}-${String(month).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`
    };
}

function getExecutionMode() {
    const cliArg = process.argv.find(a => a.startsWith('--mode='));
    if (cliArg) return cliArg.split('=')[1].trim();
    if (process.argv.includes('--force')) return 'force_both';
    const envMode = (process.env.REMINDER_MODE || '').trim();
    return envMode || 'auto';
}

// =========================================================================
// FUNCIONES AUXILIARES: TELEGRAM Y PIG
// =========================================================================
function normalizeTeamName(name) {
    if (!name) return '';
    return name.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

function getPigClub(name) {
    if (!name) return null;
    const norm = normalizeTeamName(name);
    if (/^(realmadrid|rmadrid)$/.test(norm)) return 'REAL_MADRID';
    if (/^(barcelona|fcbarcelona|barca)$/.test(norm)) return 'BARCELONA';
    if (/^(atleticomadrid|atletico|atmadrid)$/.test(norm)) return 'ATLETICO_MADRID';
    return null;
}

function hasPigMatch(matches) {
    if (!Array.isArray(matches)) return false;
    return matches.some(m => {
        if (!m || !m.home || !m.away) return false;
        const c1 = getPigClub(m.home);
        const c2 = getPigClub(m.away);
        return c1 && c2 && c1 !== c2;
    });
}

function matchesTodayMadrid(data, madridInfo) {
    if (!data) return false;
    if (data.dateStr === madridInfo.dateStr || data.dateStr === madridInfo.isoDate) return true;
    if (data.isoDate === madridInfo.isoDate) return true;
    if (data.sentAt) {
        const sentInfo = getMadridTimeInfo(new Date(data.sentAt));
        if (sentInfo.dateStr === madridInfo.dateStr) return true;
    }
    return false;
}

async function sendTelegramReminder(db, targetJornada, madridInfo, mode) {
    console.log('\n-------------------------------------------------------------');
    console.log('  📢 CANAL 1: RECORDATORIO SEMANAL DE TELEGRAM');
    console.log('-------------------------------------------------------------');

    const isForceTelegram = (mode === 'force_telegram' || mode === 'force_both');
    const isExplicitTelegram = (mode === 'send_telegram' || isForceTelegram);

    if (mode === 'send_push' || mode === 'force_push') {
        console.log(`ℹ️ Modo '${mode}' seleccionado: se omite el canal de Telegram.`);
        return;
    }

    try {
        const tgDoc = await db.collection('config').doc('telegram').get();
        if (!tgDoc.exists) {
            console.log('ℹ️ No existe configuración de Telegram en Firestore.');
            return;
        }
        const tg = tgDoc.data();
        if (!tg.enabled || !tg.reminderEnabled || !tg.token || !tg.chatId) {
            console.log('ℹ️ Recordatorios de Telegram deshabilitados en configuración.');
            return;
        }

        const remDoc = await db.collection('config').doc('reminder').get();
        const rem = remDoc.exists ? remDoc.data() : {};
        const configuredDay = (rem.day !== undefined && rem.day !== null && !Number.isNaN(Number(rem.day)))
            ? Number(rem.day)
            : 4; // Jueves por defecto
        const configuredHour = (rem.hour !== undefined && rem.hour !== null && !Number.isNaN(Number(rem.hour)))
            ? Number(rem.hour)
            : 0; // Desde las 00:00h por defecto

        // En modo automático, validar día de la semana, rango de fechas y hora configurada en Admin
        if (!isExplicitTelegram) {
            if (madridInfo.dayOfWeek !== configuredDay) {
                console.log(`ℹ️ Hoy en Madrid es día ${madridInfo.dayOfWeek} y el aviso está configurado para el día ${configuredDay}. Omitiendo Telegram.`);
                return;
            }
            if (rem.startDate && madridInfo.isoDate < String(rem.startDate).trim()) {
                console.log(`ℹ️ Fecha actual (${madridInfo.isoDate}) anterior a startDate (${rem.startDate}). Omitiendo Telegram.`);
                return;
            }
            if (rem.endDate && madridInfo.isoDate > String(rem.endDate).trim()) {
                console.log(`ℹ️ Fecha actual (${madridInfo.isoDate}) posterior a endDate (${rem.endDate}). Omitiendo Telegram.`);
                return;
            }
            if (madridInfo.hour < configuredHour || madridInfo.hm >= 1700) {
                console.log(`ℹ️ Hora actual en Madrid (${madridInfo.hhmmStr}) fuera de ventana de envío Telegram (${String(configuredHour).padStart(2, '0')}:00 - 16:59). Omitiendo Telegram.`);
                return;
            }
        }

        // Deduplicación estricta para Telegram: un único mensaje por jornada y día
        if (!isForceTelegram) {
            if (
                targetJornada.thursdayReminderDate === madridInfo.dateStr ||
                targetJornada.thursdayReminderDate === madridInfo.isoDate
            ) {
                console.log(`ℹ️ Recordatorio de Telegram para Jornada ${targetJornada.number} ya enviado hoy (${madridInfo.dateStr}). Omitiendo.`);
                return;
            }

            const tgLogSnap = await db.collection('push_log')
                .where('type', '==', 'telegram_thursday_reminder')
                .where('jornada', '==', targetJornada.number)
                .get();

            const alreadySentTelegram = !tgLogSnap.empty && tgLogSnap.docs.some(d => {
                const data = d.data();
                if (data.source === 'hotfix-flag-cleanup') return false;
                return matchesTodayMadrid(data, madridInfo);
            });

            if (alreadySentTelegram) {
                console.log(`ℹ️ Ya existe registro en push_log del recordatorio Telegram de hoy (${madridInfo.dateStr}) para Jornada ${targetJornada.number}. Omitiendo.`);
                return;
            }
        }

        let msg = rem.message || '¡¡Por fin es jueves!! 🐸\n\nNo olvidéis rellenar la quiniela de la Jornada {jornada}.\n🔗 [Peña Maulas](https://maula-web.github.io/login.html)';
        msg = msg.replace(/\{jornada\}/g, targetJornada.number);

        if (hasPigMatch(targetJornada.matches)) {
            const pigWarning = '\n\n⚠️ *¡ATENCIÓN! Esta jornada hay PIG 🐷 (Partido de Interés General).* ¡Recuerda sellar también el PIG 🐷!';
            if (msg.includes('\n🔗')) {
                msg = msg.replace('\n🔗', pigWarning + '\n🔗');
            } else {
                msg += pigWarning;
            }
        }

        console.log(`🚀 Enviando recordatorio semanal a Telegram (Jornada ${targetJornada.number})...`);
        const url = `https://api.telegram.org/bot${tg.token}/sendMessage`;
        let res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: tg.chatId,
                text: msg,
                parse_mode: 'Markdown',
                disable_web_page_preview: true
            })
        });

        let resData = await res.json();

        // Fallback automático a texto plano si algún carácter especial rompe el parseador Markdown de Telegram
        if (!resData.ok && String(resData.description || '').toLowerCase().includes('parse entities')) {
            console.warn('⚠️ Reintentando envío a Telegram sin parse_mode por formato Markdown en texto personalizado...');
            res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    chat_id: tg.chatId,
                    text: msg,
                    disable_web_page_preview: true
                })
            });
            resData = await res.json();
        }

        if (resData.ok) {
            console.log(`✅ Mensaje de Telegram enviado con éxito (Message ID: ${resData.result?.message_id}).`);

            if (targetJornada._docId) {
                await db.collection('jornadas').doc(targetJornada._docId).update({
                    thursdayReminderSent: true,
                    thursdayReminderDate: madridInfo.dateStr
                });
            }

            await db.collection('push_log').add({
                type: 'telegram_thursday_reminder',
                jornada: targetJornada.number,
                dateStr: madridInfo.dateStr,
                isoDate: madridInfo.isoDate,
                sentAt: new Date().toISOString(),
                source: isExplicitTelegram ? `manual-${mode}` : `github-actions-${process.env.GITHUB_EVENT_NAME || 'cron'}`,
                messageId: resData.result?.message_id
            });
            console.log('📝 Registro de Telegram guardado en push_log y en documento de la jornada.');
        } else {
            console.error('❌ Error al enviar mensaje a Telegram:', resData.description || resData);
        }
    } catch (err) {
        console.error('❌ Error en sendTelegramReminder:', err.message);
    }
}

async function sendAfternoonPushReminder(db, messaging, targetJornada, madridInfo, mode) {
    console.log('\n-------------------------------------------------------------');
    console.log('  📲 CANAL 2: NOTIFICACIÓN PUSH MÓVIL DE ÚLTIMA HORA');
    console.log('-------------------------------------------------------------');

    if (mode === 'send_telegram' || mode === 'force_telegram') {
        console.log(`ℹ️ Modo '${mode}' seleccionado: se omite el canal Push móvil.`);
        return;
    }

    const isForcePush = (mode === 'force_push' || mode === 'force_both');
    const isExplicitPush = (mode === 'send_push' || isForcePush);

    if (!isExplicitPush) {
        if (madridInfo.dayOfWeek !== 4) {
            console.log(`ℹ️ Hoy no es jueves en Madrid (día ${madridInfo.dayOfWeek}). Omitiendo Push móvil.`);
            return;
        }
        // Franja previa al cierre oficial de las 17:00h: de 14:45 a 16:58 hora Madrid
        if (madridInfo.hm < 1445 || madridInfo.hm > 1658) {
            console.log(`ℹ️ Notificación Push móvil de última hora programada para la franja 14:45 - 16:58 (hora actual en Madrid: ${madridInfo.hhmmStr}). Omitiendo Push por ahora.`);
            return;
        }
    }

    const jornadaNum = targetJornada.number;

    // Deduplicación diaria estricta para Push móvil
    if (!isForcePush) {
        const alreadySentSnap = await db.collection('push_log')
            .where('type', '==', 'thursday_reminder_cron')
            .where('jornada', '==', jornadaNum)
            .get();

        const alreadySentToday = !alreadySentSnap.empty && alreadySentSnap.docs.some(d => matchesTodayMadrid(d.data(), madridInfo));

        if (alreadySentToday) {
            console.log(`ℹ️ El recordatorio Push móvil para la Jornada ${jornadaNum} ya se envió hoy (${madridInfo.dateStr}). Omitiendo para no duplicar.`);
            return;
        }
    }

    // Obtener socios que YA han enviado sus pronósticos válidos
    const jIdStr = String(targetJornada.id);
    const jNumStr = String(jornadaNum);

    const pronosticosSnap = await db.collection('pronosticos').get();
    const submittedMemberIds = new Set();
    pronosticosSnap.forEach(doc => {
        const data = doc.data();
        const pJId = String(
            data.jId !== undefined && data.jId !== null
                ? data.jId
                : (data.jornadaId !== undefined && data.jornadaId !== null ? data.jornadaId : data.jornada || '')
        );
        if (pJId === jIdStr || pJId === jNumStr) {
            const pMId = String(
                data.mId !== undefined && data.mId !== null
                    ? data.mId
                    : (data.memberId !== undefined && data.memberId !== null ? data.memberId : '')
            );
            const hasSelection = data.selection && Array.isArray(data.selection) &&
                data.selection.some(s => s && String(s).trim() !== '' && String(s) !== '-');
            if (pMId && hasSelection) {
                submittedMemberIds.add(pMId);
            }
        }
    });

    console.log(`📋 Pronósticos válidos ya recibidos para Jornada ${jornadaNum}: ${submittedMemberIds.size} socios.`);

    // Obtener socios activos pendientes
    const membersSnap = await db.collection('members').get();
    const pendingMembers = [];
    membersSnap.forEach(doc => {
        const m = doc.data();
        if (m.active === false) return;
        const mid = String(m.id || doc.id);
        if (!submittedMemberIds.has(mid)) {
            pendingMembers.push({
                id: m.id || doc.id,
                name: m.name || m.phone || `Socio ${m.id || doc.id}`
            });
        }
    });

    console.log(`⚠️ Socios que AÚN NO han rellenado (${pendingMembers.length}):`);
    pendingMembers.forEach(p => console.log(`   - [ID: ${p.id}] ${p.name}`));

    if (pendingMembers.length === 0) {
        console.log('\n🎉 ¡Todos los socios ya han enviado su quiniela! No se requiere recordatorio Push.');
        return;
    }

    // Obtener tokens FCM de los socios pendientes
    const pendingIdStrings = pendingMembers.map(p => String(p.id));
    const subsSnap = await db.collection('push_subscriptions')
        .where('permission', '==', 'granted')
        .get();

    const targetTokens = [];
    subsSnap.forEach(doc => {
        const data = doc.data();
        const mid = String(data.memberId || doc.id.replace('member_', ''));
        if (pendingIdStrings.includes(mid) && data.fcmToken) {
            targetTokens.push({
                token: data.fcmToken,
                memberId: data.memberId,
                memberName: data.memberName || `Socio ${data.memberId}`,
                docId: doc.id
            });
        }
    });

    console.log(`\n📲 Dispositivos móviles a notificar con Token FCM: ${targetTokens.length}`);

    if (targetTokens.length === 0) {
        console.log('ℹ️ Ningún socio pendiente tiene token FCM registrado en push_subscriptions.');
        return;
    }

    // Preparar y despachar mensajes FCM de alta prioridad
    const title = '⏰ ¡Plazo cierra hoy a las 17:00!';
    const body = `Jornada ${jornadaNum}: aún no has rellenado tu quiniela. ¡Te queda poco tiempo!`;

    const messages = targetTokens.map(({ token }) => ({
        token,
        notification: {
            title,
            body
        },
        data: {
            type: 'reminder',
            jornada: String(jornadaNum),
            url: 'pronosticos_2.html',
            timestamp: String(Date.now())
        },
        android: {
            priority: 'high',
            notification: {
                sound: 'default',
                channelId: 'maulas-default'
            }
        },
        apns: {
            payload: {
                aps: {
                    sound: 'default',
                    badge: 1,
                    contentAvailable: true,
                    mutableContent: true
                }
            },
            headers: {
                'apns-priority': '10',
                'apns-push-type': 'alert'
            }
        },
        webpush: {
            notification: {
                icon: '/icons/icon-192x192.png',
                badge: '/icons/favicon-32x32.png',
                requireInteraction: true,
                vibrate: [300, 100, 300, 100, 300]
            },
            headers: {
                Urgency: 'high'
            }
        }
    }));

    console.log('🚀 Enviando notificaciones push a través de Firebase Cloud Messaging...');
    const response = await messaging.sendEach(messages);

    console.log(`\n📊 RESULTADO DEL ENVÍO PUSH:`);
    console.log(`   ✅ Enviadas con éxito: ${response.successCount}`);
    console.log(`   ❌ Fallos:             ${response.failureCount}`);

    const staleDocs = [];
    response.responses.forEach((res, idx) => {
        if (!res.success) {
            const code = res.error && res.error.code;
            console.warn(`   ⚠️ Error en destinatario ${targetTokens[idx].memberName}:`, res.error && res.error.message);
            if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
                staleDocs.push(targetTokens[idx].docId);
            }
        } else {
            console.log(`   📲 Entregada a: ${targetTokens[idx].memberName}`);
        }
    });

    for (const docId of staleDocs) {
        await db.collection('push_subscriptions').doc(docId).update({
            fcmToken: null,
            permission: 'expired',
            expiredAt: new Date().toISOString()
        });
        console.log(`🧹 Marcado token caducado: ${docId}`);
    }

    await db.collection('push_log').add({
        type: 'thursday_reminder_cron',
        jornada: jornadaNum,
        dateStr: madridInfo.dateStr,
        isoDate: madridInfo.isoDate,
        pendingMembersCount: pendingMembers.length,
        tokensTargeted: targetTokens.length,
        sent: response.successCount,
        failed: response.failureCount,
        sentAt: new Date().toISOString(),
        source: isExplicitPush ? `manual-${mode}` : 'github-actions'
    });

    console.log('\n📝 Registro Push guardado en push_log de Firestore.');
}

async function main() {
    console.log('\n=============================================================');
    console.log('  ⚽ PEÑA MAULAS - RECORDATORIO AUTOMÁTICO DE QUINIELA JUEVES ');
    console.log('=============================================================\n');

    const mode = getExecutionMode();
    const madridInfo = getMadridTimeInfo();
    console.log(`🕒 Hora Madrid: ${madridInfo.dateStr} ${madridInfo.hhmmStr} (día=${madridInfo.dayOfWeek}) | Modo: ${mode}`);

    if (mode === 'auto') {
        if (madridInfo.dayOfWeek !== 4) {
            console.log(`ℹ️ Hoy no es jueves en Madrid (día de la semana: ${madridInfo.dayOfWeek}). Omitiendo.`);
            return;
        }
        if (madridInfo.hm >= 1700) {
            console.log(`ℹ️ Plazo de las 17:00h ya cerrado hoy en Madrid (${madridInfo.hhmmStr}). Omitiendo.`);
            return;
        }
    }

    const { db, messaging } = initFirebase();

    // Determinar temporada activa para acotar las jornadas
    let activeSeason = '2026-2027';
    try {
        const boteCfgDoc = await db.collection('config').doc('bote_config').get();
        if (boteCfgDoc.exists && boteCfgDoc.data().temporadaActual) {
            activeSeason = boteCfgDoc.data().temporadaActual;
        }
    } catch (e) {
        // Fallback silencioso a 2026-2027
    }

    console.log(`📅 Buscando jornada activa pendiente en temporada ${activeSeason}...`);
    const jornadasSnap = await db.collection('jornadas')
        .where('active', '==', true)
        .get();

    const activeJornadas = [];
    jornadasSnap.forEach(doc => {
        const data = doc.data();
        if ((data.season || '2026-2027') === activeSeason) {
            activeJornadas.push({ ...data, _docId: doc.id });
        }
    });
    activeJornadas.sort((a, b) => (parseInt(a.number || a.id, 10) || 0) - (parseInt(b.number || b.id, 10) || 0));

    const isFinished = (j) => {
        if (j.status === 'closed' || j.status === 'completed' || j.finalizada === true) return true;
        if (!j.matches || !Array.isArray(j.matches) || j.matches.length === 0) return false;
        const filledResults = j.matches.filter(m => {
            if (!m || !m.result) return false;
            const r = String(m.result).trim().toLowerCase();
            return r !== '' && r !== '-' && r !== 'por definir';
        }).length;
        return filledResults >= 14;
    };

    let targetJornada = null;
    for (const j of activeJornadas) {
        if (!isFinished(j)) {
            targetJornada = j;
            break;
        }
    }

    if (!targetJornada) {
        console.log('ℹ️ No hay ninguna jornada activa pendiente de rellenar. Finalizando sin envíos.');
        return;
    }

    console.log(`✅ Jornada activa seleccionada: Jornada ${targetJornada.number} (Fecha: ${targetJornada.date || 'Sin fecha'})`);

    // 1. Canal Telegram grupal (desde primera hora del jueves según config/reminder)
    await sendTelegramReminder(db, targetJornada, madridInfo, mode);

    // 2. Canal Push móvil individual a pendientes (en franja previa al cierre 14:45 - 16:58)
    await sendAfternoonPushReminder(db, messaging, targetJornada, madridInfo, mode);

    console.log('\n🏁 Proceso de comprobación de jueves finalizado correctamente.\n');
}

main().catch(err => {
    console.error('❌ Error fatal en recordatorio de quiniela:', err);
    process.exit(1);
});
