import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { X } from 'lucide-react';
import { useNotifications } from '../context/NotificationsContext';
import { esAlta, IconoAviso, meta } from '../notificaciones';

const VISIBLES = 3;
const CIERRE_MS = 8000;

function Toast({ aviso, cerrar, onVer, onLeido }) {
    const alta = esAlta(aviso);

    // Las normales se van solas; las importantes quedan hasta que alguien las cierre.
    useEffect(() => {
        if (alta) return undefined;
        const t = setTimeout(() => cerrar(aviso.id), CIERRE_MS);
        return () => clearTimeout(t);
    }, [alta, cerrar, aviso.id]);

    return (
        <div className={`aviso-toast${alta ? ' aviso-toast--alta' : ''}`} role={alta ? 'alert' : 'status'}>
            <span className="aviso-icono"><IconoAviso tipo={aviso.type} /></span>
            <div className="aviso-toast__cuerpo">
                {alta && <div className="aviso-toast__importante">Importante</div>}
                <div className="aviso-titulo">{aviso.title}</div>
                <div className="aviso-detalle">{aviso.body}</div>
                <div className="aviso-meta">{meta(aviso)}</div>
                <div className="aviso-toast__acciones">
                    {aviso.url && <button type="button" className="btn btn-secondary btn-sm" onClick={onVer}>Ver</button>}
                    <button type="button" className="btn btn-ghost btn-sm" onClick={onLeido}>Marcar leída</button>
                </div>
            </div>
            <button type="button" className="icon-btn aviso-toast__cerrar" onClick={() => cerrar(aviso.id)} aria-label="Cerrar aviso">
                <X />
            </button>
        </div>
    );
}

/** Pila de avisos abajo a la derecha. Se apila encima de la tarjeta de mantenimiento (si está). */
export default function NotificationToasts({ children }) {
    const { toasts, cerrarToast, marcarLeido, setPanelAbierto } = useNotifications();
    const navigate = useNavigate();
    const visibles = toasts.slice(0, VISIBLES);
    const resto = toasts.length - visibles.length;

    if (visibles.length === 0 && !children) return null;

    return (
        <div className="avisos-pila" aria-live="polite">
            {resto > 0 && (
                <button type="button" className="avisos-pila__mas" onClick={() => setPanelAbierto(true)}>
                    +{resto} {resto === 1 ? 'aviso' : 'avisos'} más · Ver todos
                </button>
            )}
            {visibles.map(a => (
                <Toast
                    key={a.id}
                    aviso={a}
                    cerrar={cerrarToast}
                    onLeido={() => marcarLeido(a.id)}
                    onVer={() => { marcarLeido(a.id); navigate(a.url); }}
                />
            ))}
            {children}
        </div>
    );
}
