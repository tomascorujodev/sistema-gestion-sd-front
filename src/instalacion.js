// Panel instalable (PWA): registro del service worker y botón "Instalar app".
import { useEffect, useState } from 'react';

let avisoInstalacion = null;          // evento beforeinstallprompt guardado (Android / PC)
const oyentes = new Set();
const avisar = () => oyentes.forEach(f => f());

/** Se llama una vez al arrancar (main.jsx), antes de que el navegador ofrezca instalar. */
export function prepararInstalacion() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();             // el panel muestra su propio botón
        avisoInstalacion = e;
        avisar();
    });
    window.addEventListener('appinstalled', () => {
        avisoInstalacion = null;
        avisar();
    });

    // En desarrollo no: un worker registrado en localhost confunde al probar otros proyectos.
    if ('serviceWorker' in navigator && import.meta.env.PROD) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('/sw.js').catch(() => {
                // Sin worker el panel funciona igual; solo no se puede instalar ni recibir push.
            });
        });
    }
}

export const esIOS = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);   // iPad con iPadOS

export const estaInstalada = () =>
    window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

function estadoActual() {
    if (estaInstalada()) return 'instalada';
    if (avisoInstalacion) return 'disponible';
    if (esIOS()) return 'ios';
    return 'manual';
}

/**
 * Estado de la instalación en este dispositivo:
 * - 'instalada': ya se abrió como app.
 * - 'disponible': Chrome/Edge ofrece instalar; `instalar()` abre su ventana.
 * - 'ios': en iPhone/iPad hay que hacerlo desde Compartir → Agregar a inicio.
 * - 'manual': el navegador no ofreció instalar (ya instalada en otro perfil, Firefox, etc.).
 */
export function useInstalacion() {
    const [estado, setEstado] = useState(estadoActual);

    useEffect(() => {
        const actualizar = () => setEstado(estadoActual());
        oyentes.add(actualizar);
        const modo = window.matchMedia?.('(display-mode: standalone)');
        modo?.addEventListener?.('change', actualizar);
        return () => {
            oyentes.delete(actualizar);
            modo?.removeEventListener?.('change', actualizar);
        };
    }, []);

    const instalar = async () => {
        if (!avisoInstalacion) return false;
        const evento = avisoInstalacion;
        avisoInstalacion = null;
        await evento.prompt();
        const { outcome } = await evento.userChoice;
        setEstado(estadoActual());
        return outcome === 'accepted';
    };

    return { estado, instalar };
}
