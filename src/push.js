// Notificaciones push en este dispositivo (solo Admin). El service worker que
// las muestra es public/sw.js; el servidor las manda con Web Push + VAPID.
import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { API } from './facturacion';
import { esIOS, estaInstalada } from './instalacion';

const BASE = `${API}/api/notifications/push`;

const soportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Clave VAPID (base64url) → bytes, como la pide pushManager.subscribe. */
function bytesDeClave(base64Url) {
    const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(base64), c => c.charCodeAt(0));
}

const registro = async () => (soportado() ? (await navigator.serviceWorker.getRegistration()) ?? null : null);

async function suscripcionActual() {
    const reg = await registro();
    return reg ? reg.pushManager.getSubscription() : null;
}

const enviarAlServidor = (sub) => axios.post(`${BASE}/subscribe`, sub.toJSON());

/**
 * Al cerrar sesión: este dispositivo deja de recibir las push del usuario.
 * Se llama antes de borrar el token (el servidor necesita saber de quién es).
 */
export async function olvidarPush() {
    try {
        const sub = await suscripcionActual();
        if (!sub) return;
        await axios.post(`${BASE}/unsubscribe`, { endpoint: sub.endpoint }, { timeout: 4000 }).catch(() => {});
        await sub.unsubscribe();
    } catch {
        // Si falla, el servidor la borra solo cuando el navegador la dé por vencida.
    }
}

/**
 * Estado de las push en este dispositivo:
 * - 'cargando'
 * - 'no-soportado': navegador sin push (o panel en desarrollo, sin service worker).
 * - 'ios-instalar': iPhone/iPad: solo hay push con el panel instalado en inicio.
 * - 'servidor-apagado': el servidor no tiene claves VAPID.
 * - 'bloqueado': el usuario negó el permiso; se cambia desde el navegador.
 * - 'inactivo' | 'activo'
 */
export function usePush() {
    const [estado, setEstado] = useState('cargando');
    const [ocupado, setOcupado] = useState(false);

    const revisar = useCallback(async () => {
        if (esIOS() && !estaInstalada()) return setEstado('ios-instalar');
        if (!soportado() || !(await registro())) return setEstado('no-soportado');
        if (Notification.permission === 'denied') return setEstado('bloqueado');
        const sub = await suscripcionActual();
        if (!sub) return setEstado('inactivo');
        // Vuelve a registrarla: si se borró en el servidor o la usaba otro Admin, queda al día.
        try {
            await enviarAlServidor(sub);
            setEstado('activo');
        } catch (e) {
            setEstado(e.response?.status === 503 ? 'servidor-apagado' : 'activo');
        }
    }, []);

    useEffect(() => { revisar(); }, [revisar]);

    const activar = async () => {
        setOcupado(true);
        try {
            const permiso = await Notification.requestPermission();
            if (permiso !== 'granted') {
                setEstado(permiso === 'denied' ? 'bloqueado' : 'inactivo');
                return;
            }
            let clave;
            try {
                clave = (await axios.get(`${BASE}/public-key`)).data.publicKey;
            } catch (e) {
                if (e.response?.status === 503) { setEstado('servidor-apagado'); return; }
                throw e;
            }
            const reg = await registro();
            let sub = await reg.pushManager.getSubscription();
            // Suscripción hecha con otra clave (se cambiaron las VAPID): hay que rehacerla.
            const actual = sub?.options?.applicationServerKey;
            if (sub && actual && btoa(String.fromCharCode(...new Uint8Array(actual))) !== btoa(String.fromCharCode(...bytesDeClave(clave)))) {
                await sub.unsubscribe();
                sub = null;
            }
            sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeClave(clave) });
            await enviarAlServidor(sub);
            setEstado('activo');
        } finally {
            setOcupado(false);
        }
    };

    const desactivar = async () => {
        setOcupado(true);
        try {
            await olvidarPush();
            setEstado('inactivo');
        } finally {
            setOcupado(false);
        }
    };

    /** Push de prueba a este dispositivo. Devuelve { sent, removed, failed }. */
    const probar = async () => {
        setOcupado(true);
        try {
            const sub = await suscripcionActual();
            const { data } = await axios.post(`${BASE}/test`, { endpoint: sub?.endpoint ?? null });
            if (data.removed > 0) setEstado('inactivo');
            return data;
        } finally {
            setOcupado(false);
        }
    };

    return { estado, ocupado, activar, desactivar, probar };
}
