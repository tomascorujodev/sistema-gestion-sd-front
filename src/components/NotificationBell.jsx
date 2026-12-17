import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, SlidersHorizontal } from 'lucide-react';
import { useNotifications } from '../context/NotificationsContext';
import { esAlta, IconoAviso, listar, meta } from '../notificaciones';

const PAGINA = 20;

/** Campana con contador + panel con el historial (No leídas / Todas). */
export default function NotificationBell({ esAdmin, className = '' }) {
    const { unread, version, panelAbierto, setPanelAbierto, marcarLeido, marcarTodos, sincronizar } = useNotifications();
    const navigate = useNavigate();
    const [pestana, setPestana] = useState('noLeidas');
    const [items, setItems] = useState([]);
    const [hayMas, setHayMas] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [error, setError] = useState('');
    const caja = useRef(null);

    const cargar = useCallback(async (antesDe) => {
        setCargando(true);
        setError('');
        try {
            const r = await listar({ unreadOnly: pestana === 'noLeidas', before: antesDe, limit: PAGINA });
            sincronizar(r.unread);
            setItems(prev => (antesDe ? [...prev, ...r.items] : r.items));
            setHayMas(r.items.length === PAGINA);
        } catch {
            setError('No se pudieron cargar los avisos.');
        } finally {
            setCargando(false);
        }
    }, [pestana, sincronizar]);

    useEffect(() => {
        if (panelAbierto) cargar();
    }, [panelAbierto, cargar, version]);

    // Cerrar con Escape o clic afuera.
    useEffect(() => {
        if (!panelAbierto) return undefined;
        const tecla = (e) => { if (e.key === 'Escape') setPanelAbierto(false); };
        const clic = (e) => { if (caja.current && !caja.current.contains(e.target)) setPanelAbierto(false); };
        document.addEventListener('keydown', tecla);
        document.addEventListener('mousedown', clic);
        return () => {
            document.removeEventListener('keydown', tecla);
            document.removeEventListener('mousedown', clic);
        };
    }, [panelAbierto, setPanelAbierto]);

    const abrir = (aviso) => {
        if (!aviso.read) marcarLeido(aviso.id);
        setPanelAbierto(false);
        if (aviso.url) navigate(aviso.url);
    };

    return (
        <div className={`campana ${className}`} ref={caja}>
            <button
                type="button"
                className="icon-btn campana__boton"
                onClick={() => setPanelAbierto(!panelAbierto)}
                aria-label={unread > 0 ? `Notificaciones: ${unread} sin leer` : 'Notificaciones'}
                aria-expanded={panelAbierto}
            >
                <Bell />
                {unread > 0 && <span className="campana__contador">{unread > 99 ? '99+' : unread}</span>}
            </button>

            {panelAbierto && (
                <div className="campana__panel" role="dialog" aria-label="Notificaciones">
                    <div className="campana__cabecera">
                        <span className="campana__titulo">Notificaciones</span>
                        {unread > 0 && (
                            <button type="button" className="link-btn" onClick={marcarTodos}>Marcar todas como leídas</button>
                        )}
                    </div>
                    <div className="tabs-container campana__pestanas">
                        <button type="button" className={`tab-button${pestana === 'noLeidas' ? ' active' : ''}`} onClick={() => setPestana('noLeidas')}>
                            No leídas {unread > 0 && <span className="tab-count">{unread}</span>}
                        </button>
                        <button type="button" className={`tab-button${pestana === 'todas' ? ' active' : ''}`} onClick={() => setPestana('todas')}>
                            Todas
                        </button>
                    </div>

                    <div className="campana__lista">
                        {error && <div className="notice notice--danger">{error}</div>}
                        {!error && items.length === 0 && !cargando && (
                            <div className="empty-state">{pestana === 'noLeidas' ? 'No tenés avisos sin leer.' : 'Todavía no hay avisos.'}</div>
                        )}
                        {items.map(a => {
                            return (
                                <button
                                    type="button"
                                    key={a.id}
                                    className={`campana__item${a.read ? '' : ' campana__item--nueva'}${esAlta(a) ? ' campana__item--alta' : ''}`}
                                    onClick={() => abrir(a)}
                                >
                                    <span className="aviso-icono"><IconoAviso tipo={a.type} /></span>
                                    <span className="campana__texto">
                                        <span className="aviso-titulo">{a.title}</span>
                                        <span className="aviso-detalle">{a.body}</span>
                                        <span className="aviso-meta">{meta(a)}</span>
                                    </span>
                                    {!a.read && <span className="campana__punto" aria-label="Sin leer" />}
                                </button>
                            );
                        })}
                        {hayMas && (
                            <button type="button" className="btn btn-ghost btn-sm btn-block" disabled={cargando}
                                onClick={() => cargar(items[items.length - 1]?.id)}>
                                {cargando ? 'Cargando…' : 'Ver anteriores'}
                            </button>
                        )}
                    </div>

                    {esAdmin && (
                        <div className="campana__pie">
                            <Link to="/notificaciones" className="link-btn" onClick={() => setPanelAbierto(false)}>
                                <SlidersHorizontal /> Preferencias
                            </Link>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
