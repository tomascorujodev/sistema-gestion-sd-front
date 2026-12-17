/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as api from '../notificaciones';
import { useAuth } from './AuthContext';

const NotificationsContext = createContext(null);

const CADA_MS = 30_000;
const MAX_TOASTS_GUARDADOS = 20;

/**
 * Avisos del panel: pide los nuevos cada 30 s (y al volver a la pestaña),
 * lleva el contador de no leídas y la pila de ventanas abajo a la derecha.
 * Al entrar no muestra ventanas de lo que ya estaba: eso queda en la campana.
 */
export function NotificationsProvider({ children }) {
    const { user } = useAuth();
    const usuario = user?.username ?? null;
    const [unread, setUnread] = useState(0);
    const [toasts, setToasts] = useState([]);
    const [version, setVersion] = useState(0);   // la campana recarga su lista cuando cambia
    const [panelAbierto, setPanelAbierto] = useState(false);
    const ultimoId = useRef(null);
    const pidiendo = useRef(false);

    const consultar = useCallback(async () => {
        if (pidiendo.current) return;
        pidiendo.current = true;
        try {
            if (ultimoId.current === null) {
                const r = await api.listar({ limit: 1 });
                ultimoId.current = r.items[0]?.id ?? 0;
                setUnread(r.unread);
                return;
            }
            const r = await api.listar({ after: ultimoId.current, limit: 50 });
            setUnread(r.unread);
            if (r.items.length > 0) {
                ultimoId.current = r.items[0].id;
                const nuevos = r.items.filter(a => !a.read);
                setToasts(prev => [...nuevos, ...prev].slice(0, MAX_TOASTS_GUARDADOS));
                setVersion(v => v + 1);
            }
        } catch {
            // Sin conexión o sesión vencida: se reintenta en la próxima vuelta.
        } finally {
            pidiendo.current = false;
        }
    }, []);

    useEffect(() => {
        // Otra sesión (o ninguna): se arranca de cero.
        ultimoId.current = null;
        setUnread(0);
        setToasts([]);
        setPanelAbierto(false);
        if (!usuario) return undefined;
        consultar();
        const id = setInterval(() => {
            if (document.visibilityState === 'visible') consultar();
        }, CADA_MS);
        const alVolver = () => { if (document.visibilityState === 'visible') consultar(); };
        document.addEventListener('visibilitychange', alVolver);
        return () => {
            clearInterval(id);
            document.removeEventListener('visibilitychange', alVolver);
        };
    }, [consultar, usuario]);

    const cerrarToast = useCallback((id) => setToasts(prev => prev.filter(t => t.id !== id)), []);

    const marcarLeido = useCallback(async (id) => {
        cerrarToast(id);
        try {
            await api.marcarLeido(id);
            setUnread(n => Math.max(0, n - 1));
            setVersion(v => v + 1);
        } catch {
            consultar();
        }
    }, [cerrarToast, consultar]);

    const marcarTodos = useCallback(async () => {
        setToasts([]);
        await api.marcarTodos();
        setUnread(0);
        setVersion(v => v + 1);
    }, []);

    /** Para que la campana corrija el contador con lo que trajo. */
    const sincronizar = useCallback((n) => setUnread(n), []);

    const valor = { unread, toasts, version, panelAbierto, setPanelAbierto, cerrarToast, marcarLeido, marcarTodos, sincronizar, actualizar: consultar };
    return <NotificationsContext.Provider value={valor}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
    const ctx = useContext(NotificationsContext);
    if (!ctx) throw new Error('useNotifications fuera de NotificationsProvider');
    return ctx;
}
