const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');

const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!serviceAccountRaw) {
    console.error('❌ Falta FIREBASE_SERVICE_ACCOUNT');
    process.exit(1);
}

let serviceAccount;
try {
    serviceAccount = JSON.parse(serviceAccountRaw);
} catch (e) {
    console.error('❌ Error parseando service account:', e.message);
    process.exit(1);
}

const app = initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore(app);

async function run() {
    console.log('🔄 Actualizando marcas de recordatorio en Firestore (ejecución manual de emergencia)...');
    const todayMadridStr = new Intl.DateTimeFormat('es-ES', {
        timeZone: 'Europe/Madrid'
    }).format(new Date());

    const snap = await db.collection('jornadas').where('active', '==', true).get();
    console.log(`Encontradas ${snap.size} jornadas activas.`);
    for (const doc of snap.docs) {
        const j = doc.data();
        await doc.ref.update({
            thursdayReminderSent: true,
            thursdayReminderDate: todayMadridStr
        });
        console.log(`✅ Jornada ${j.number || doc.id} actualizada: thursdayReminderSent=true, thursdayReminderDate=${todayMadridStr}`);
    }

    console.log('🏁 Limpieza manual completada con éxito.');
}

run().then(() => process.exit(0)).catch(err => {
    console.error('❌ Error fatal:', err);
    process.exit(1);
});
