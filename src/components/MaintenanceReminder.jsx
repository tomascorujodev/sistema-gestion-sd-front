import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Wrench, X } from 'lucide-react';
import { completarTarea, FRECUENCIA, mensajeDeError, misAjustes, tareasMantenimiento } from '../notificaciones';

const VISIBLES = 4;
const HORA_MS = 3_600_000;
const clave = (turnoId) => `sd.mantenimiento.${turnoId}`;

function leerProxima(turnoId) {
    try {
        const v = sessionStorage.getItem(clave(turnoId));
        return v === null ? null : Number(v);
    } catch {
        return null;
    }
}

function guardarProxima(turnoId, ms) {
    try {
        sessionStorage.setItem(clave(turnoId), String(ms));
    } catch {
        // Sin storage: vale para esta pantalla.
    }
}

/**
 * Tarjeta "Mantenimiento pendiente" del operador (abajo a la derecha).
 * Cuándo aparece lo decide el Admin en Notificaciones: al iniciar el turno y/o cada N horas
 * mientras queden tareas. «Recordar en N h» la esconde hasta la próxima vuelta.
 */
export default function MaintenanceReminder({ turnoId }) {
    const navigate = useNavigate();
    const [ajustes, setAjustes] = useState(null);
    const [tareas, setTareas] = useState([]);
    const [visible, setVisible] = useState(false);
    const [error, setError] = useState('');
    const [marcando, setMarcando] = useState(null);

    useEffect(() => {
        misAjustes().then(setAjustes).catch(() => setAjustes(null));
    }, []);

    const repetirMs = ajustes?.maintenanceRepeatHours ? ajustes.maintenanceRepeatHours * HORA_MS : null;

    const posponer = useCallback(() => {
        guardarProxima(turnoId, repetirMs ? Date.now() + repetirMs : Number.MAX_SAFE_INTEGER);
        setVisible(false);
    }, [turnoId, repetirMs]);

    // Revisa cada minuto si ya toca mostrarla.
    useEffect(() => {
        if (!ajustes || !turnoId) return undefined;
        if (leerProxima(turnoId) === null) {
            const primera = ajustes.maintenanceOnShiftStart ? Date.now()
                : repetirMs ? Date.now() + repetirMs : Number.MAX_SAFE_INTEGER;
            guardarProxima(turnoId, primera);
        }
        let vivo = true;
        const revisar = async () => {
            if (Date.now() < (leerProxima(turnoId) ?? 0)) return;
            try {
                const t = await tareasMantenimiento();
                if (!vivo) return;
                setTareas(t);
                if (t.some(x => !x.isCompleted)) setVisible(true);
                else guardarProxima(turnoId, Date.now() + (repetirMs ?? HORA_MS));
            } catch {
                // Se reintenta en la próxima vuelta.
            }
        };
        revisar();
        const id = setInterval(revisar, 60_000);
        return () => { vivo = false; clearInterval(id); };
    }, [ajustes, turnoId, repetirMs]);

    const completar = async (tarea) => {
        setMarcando(tarea.id);
        setError('');
        try {
            await completarTarea(tarea.id);
            const t = await tareasMantenimiento();
            setTareas(t);
            if (!t.some(x => !x.isCompleted)) posponer();
        } catch (err) {
            setError(err?.response?.data?.message ?? mensajeDeError(err, 'No se pudo marcar la tarea.'));
        } finally {
            setMarcando(null);
        }
    };

    if (!visible) return null;

    const pendientes = tareas.filter(t => !t.isCompleted);
    const hechas = tareas.filter(t => t.isCompleted);
    const lista = [...pendientes, ...hechas].slice(0, VISIBLES);
    const ocultasHechas = hechas.length - lista.filter(t => t.isCompleted).length;
    const avance = tareas.length ? Math.round((hechas.length / tareas.length) * 100) : 0;

    return (
        <div className="aviso-toast aviso-toast--alta mantenimiento-card" role="status">
            <span className="aviso-icono"><Wrench /></span>
            <div className="aviso-toast__cuerpo">
                <div className="aviso-titulo">Mantenimiento pendiente</div>
                <div className="aviso-detalle">
                    Quedan {pendientes.length} de {tareas.length} tareas de este turno
                </div>
                <div className="mantenimiento-card__barra" aria-hidden="true">
                    <span style={{ width: `${avance}%` }} />
                </div>

                <ul className="mantenimiento-card__lista">
                    {lista.map(t => (
                        <li key={t.id} className={t.isCompleted ? 'hecha' : undefined}>
                            <label>
                                <input
                                    type="checkbox"
                                    checked={t.isCompleted}
                                    disabled={t.isCompleted || marcando !== null}
                                    onChange={() => completar(t)}
                                />
                                <span className="mantenimiento-card__check" aria-hidden="true"><Check /></span>
                                <span className="mantenimiento-card__tarea">{t.description}</span>
                            </label>
                            <span className={`mantenimiento-card__frecuencia${t.frequency === 'Weekly' ? ' semanal' : ''}`}>
                                {FRECUENCIA[t.frequency] ?? t.frequency}
                            </span>
                        </li>
                    ))}
                </ul>
                {ocultasHechas > 0 && <div className="aviso-meta">+{ocultasHechas} completadas</div>}
                {error && <div className="field-error">{error}</div>}

                <div className="aviso-toast__acciones">
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => { posponer(); navigate('/maintenance-operator'); }}>
                        Ir a mantenimiento
                    </button>
                    {repetirMs && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={posponer}>
                            Recordar en {ajustes.maintenanceRepeatHours} h
                        </button>
                    )}
                </div>
            </div>
            <button type="button" className="icon-btn aviso-toast__cerrar" onClick={posponer} aria-label="Cerrar recordatorio">
                <X />
            </button>
        </div>
    );
}
