import { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, ChevronDown, Copy, Download, Moon, Send, Share, SquarePlus, Wrench, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import {
    catalogo as pedirCatalogo, copiarPreferencias, guardarPreferencias, mensajeDeError, preferencias, usuarios as pedirUsuarios
} from '../notificaciones';
import { useInstalacion } from '../instalacion';
import { usePush } from '../push';
import '../Notificaciones.css';

function Toggle({ checked, onChange, label, disabled }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            disabled={disabled}
            className={`toggle${checked ? ' toggle--on' : ''}`}
            onClick={() => onChange(!checked)}
        >
            <span className="toggle__perilla" />
        </button>
    );
}

/** Todas (null) o algunas sucursales. */
function Sucursales({ valor, opciones, onChange }) {
    const [abierto, setAbierto] = useState(false);
    const caja = useRef(null);

    useEffect(() => {
        if (!abierto) return undefined;
        const clic = (e) => { if (!caja.current?.contains(e.target)) setAbierto(false); };
        document.addEventListener('mousedown', clic);
        return () => document.removeEventListener('mousedown', clic);
    }, [abierto]);

    const elegidas = valor ?? [];
    const texto = valor === null || valor === undefined ? 'Todas'
        : elegidas.length === 0 ? 'Ninguna'
            : elegidas.length === 1 ? elegidas[0] : `${elegidas.length} sucursales`;

    const alternar = (s) => {
        const base = valor ?? opciones;
        const nuevo = base.includes(s) ? base.filter(x => x !== s) : [...base, s];
        onChange(nuevo.length === opciones.length ? null : nuevo);
    };

    return (
        <div className="sucursales-select" ref={caja}>
            <button type="button" className="sucursales-select__boton" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
                {texto} <ChevronDown />
            </button>
            {abierto && (
                <div className="sucursales-select__menu">
                    <label>
                        <input type="checkbox" checked={valor === null || valor === undefined} onChange={() => onChange(null)} />
                        Todas
                    </label>
                    {opciones.map(s => (
                        <label key={s}>
                            <input type="checkbox" checked={valor === null || valor === undefined || elegidas.includes(s)} onChange={() => alternar(s)} />
                            {s}
                        </label>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Fila "Instalar la app" según lo que permite este dispositivo. */
function InstalarApp() {
    const { estado, instalar } = useInstalacion();
    const [pasosIOS, setPasosIOS] = useState(false);

    const ayuda = {
        instalada: 'El panel ya está instalado en este dispositivo.',
        disponible: 'Agrega Street Dog Panel como acceso directo en el escritorio o la pantalla de inicio.',
        ios: 'En iPhone se agrega desde Safari: Compartir → Agregar a inicio.',
        manual: 'Desde el menú del navegador (⋮) → «Instalar Street Dog Panel» o «Agregar a la pantalla de inicio».',
    }[estado];

    return (
        <div className="notif-fila">
            <span className="aviso-icono"><Download /></span>
            <div className="notif-fila__texto">
                <div className="notif-fila__titulo">
                    Instalar la app {estado === 'instalada' && <span className="badge badge--success">Instalada</span>}
                </div>
                <div className="notif-fila__ayuda">{ayuda}</div>
            </div>
            <div className="notif-fila__control">
                {estado === 'disponible' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={instalar}>
                        <Download /> Instalar app
                    </button>
                )}
                {estado === 'ios' && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPasosIOS(true)}>Cómo instalar</button>
                )}
            </div>
            {pasosIOS && (
                <div className="modal-overlay" onClick={() => setPasosIOS(false)}>
                    <div className="modal-content instalar-ios" role="dialog" aria-modal="true" aria-labelledby="instalar-ios-titulo" onClick={e => e.stopPropagation()}>
                        <div className="modal-header">
                            <h2 id="instalar-ios-titulo">Instalar en iPhone</h2>
                            <button type="button" className="close-btn" onClick={() => setPasosIOS(false)} aria-label="Cerrar"><X /></button>
                        </div>
                        <div className="modal-body">
                            <ol className="instalar-ios__pasos">
                                <li><span className="aviso-icono"><Share /></span> Abrí el panel en <strong>Safari</strong> y tocá <strong>Compartir</strong> (abajo).</li>
                                <li><span className="aviso-icono"><SquarePlus /></span> Elegí <strong>Agregar a inicio</strong> y tocá <strong>Agregar</strong>.</li>
                                <li><span className="aviso-icono"><Download /></span> Abrí <strong>Street Dog</strong> desde la pantalla de inicio. Las push se activan desde ahí.</li>
                            </ol>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/** Fila "Notificaciones push": activar en este dispositivo y mandar una prueba. */
function ActivarPush() {
    const { estado, ocupado, activar, desactivar, probar } = usePush();
    const [mensaje, setMensaje] = useState(null);   // { tipo: 'success'|'danger', texto }

    const ayuda = {
        cargando: 'Revisando este dispositivo…',
        'no-soportado': 'Este navegador no recibe notificaciones push. Probá con Chrome, Edge o el panel instalado.',
        'ios-instalar': 'En iPhone las push solo llegan con el panel instalado: primero «Instalar la app» y abrilo desde la pantalla de inicio.',
        'servidor-apagado': 'El servidor todavía no tiene activadas las notificaciones push.',
        bloqueado: 'Las notificaciones están bloqueadas para el panel. Habilitalas desde el candado de la barra de direcciones (o Ajustes → Notificaciones en el celular).',
        inactivo: 'Recibí los avisos en el celular o la PC aunque el panel esté cerrado.',
        activo: 'Este dispositivo recibe los avisos que tienen Push activado.',
    }[estado];

    const correr = async (accion) => {
        setMensaje(null);
        try {
            await accion();
        } catch {
            setMensaje({ tipo: 'danger', texto: 'No se pudo completar. Revisá la conexión y volvé a probar.' });
        }
    };

    const enviarPrueba = () => correr(async () => {
        const r = await probar();
        setMensaje(r.sent > 0
            ? { tipo: 'success', texto: 'Prueba enviada: tiene que llegar en unos segundos.' }
            : { tipo: 'danger', texto: 'El servicio de push no aceptó la prueba. Desactivá y volvé a activar las push.' });
    });

    return (
        <div className="notif-fila">
            <span className="aviso-icono"><BellRing /></span>
            <div className="notif-fila__texto">
                <div className="notif-fila__titulo">
                    Notificaciones push {estado === 'activo' && <span className="badge badge--success">Activadas</span>}
                </div>
                <div className="notif-fila__ayuda">{ayuda}</div>
                {mensaje && <div className={`notice notice--${mensaje.tipo} notif-push__mensaje`} role="status">{mensaje.texto}</div>}
            </div>
            <div className="notif-fila__control">
                {estado === 'inactivo' && (
                    <button type="button" className="btn btn-primary btn-sm" disabled={ocupado} onClick={() => correr(activar)}>
                        <BellRing /> Activar
                    </button>
                )}
                {estado === 'activo' && (
                    <>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={ocupado} onClick={enviarPrueba}>
                            <Send /> Enviar prueba
                        </button>
                        <button type="button" className="btn btn-secondary btn-sm" disabled={ocupado} onClick={() => correr(desactivar)}>
                            Desactivar
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}

const etiquetaUsuario = (u) => (u.role === 'Admin' ? 'Mis avisos' : `Operador · ${u.branch || u.username}`);

export default function Notificaciones() {
    const [catalogo, setCatalogo] = useState(null);
    const [lista, setLista] = useState([]);
    const [seleccion, setSeleccion] = useState(null);   // id del usuario de la pestaña
    const [datos, setDatos] = useState(null);           // { user, settings, types } tal como se edita
    const [original, setOriginal] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [guardando, setGuardando] = useState(false);
    const [aviso, setAviso] = useState(null);           // { tipo: 'success'|'danger', texto }
    const [copiarA, setCopiarA] = useState('');

    useEffect(() => {
        Promise.all([pedirCatalogo(), pedirUsuarios()])
            .then(([c, u]) => {
                setCatalogo(c);
                const ordenados = [...u].sort((a, b) => (a.role === 'Admin' ? -1 : b.role === 'Admin' ? 1 : etiquetaUsuario(a).localeCompare(etiquetaUsuario(b))));
                setLista(ordenados);
                setSeleccion(ordenados[0]?.id ?? null);
            })
            .catch(err => {
                setAviso({ tipo: 'danger', texto: mensajeDeError(err, 'No se pudo cargar la configuración.') });
                setCargando(false);
            });
    }, []);

    useEffect(() => {
        if (seleccion === null) return;
        setCargando(true);
        setCopiarA('');
        preferencias(seleccion)
            .then(p => { setDatos(p); setOriginal(JSON.stringify(p)); setAviso(null); })
            .catch(err => setAviso({ tipo: 'danger', texto: mensajeDeError(err, 'No se pudo cargar la configuración.') }))
            .finally(() => setCargando(false));
    }, [seleccion]);

    const tipos = useMemo(() => new Map((catalogo?.types ?? []).map(t => [t.type, t])), [catalogo]);
    const esAdmin = datos?.user.role === 'Admin';
    const cambiado = datos && JSON.stringify(datos) !== original;
    const operadores = lista.filter(u => u.role !== 'Admin' && u.id !== seleccion);

    const grupos = useMemo(() => {
        const g = new Map();
        for (const p of datos?.types ?? []) {
            const t = tipos.get(p.type);
            if (!t) continue;
            if (!g.has(t.group)) g.set(t.group, []);
            g.get(t.group).push({ pref: p, tipo: t });
        }
        return [...g.entries()];
    }, [datos, tipos]);

    const cambiarTipo = (codigo, cambios) =>
        setDatos(d => ({ ...d, types: d.types.map(p => (p.type === codigo ? { ...p, ...cambios } : p)) }));
    const cambiarAjuste = (cambios) => setDatos(d => ({ ...d, settings: { ...d.settings, ...cambios } }));

    const restaurar = () => setDatos(d => ({
        ...d,
        settings: esAdmin
            ? { ...d.settings, quietFrom: null, quietTo: null }
            : { ...d.settings, maintenanceOnShiftStart: true, maintenanceRepeatHours: 1, maintenanceWarnOnClose: true },
        types: d.types.map(p => {
            const t = tipos.get(p.type);
            return {
                ...p,
                push: esAdmin && !!t?.defaultPushAdmin,
                inApp: esAdmin ? !!t?.defaultPanelAdmin : !!t?.defaultPanelOperator,
                branches: null,
                thresholdDays: t?.defaultDays ?? null,
            };
        }),
    }));

    const guardar = async () => {
        setGuardando(true);
        setAviso(null);
        try {
            const p = await guardarPreferencias(seleccion, { settings: datos.settings, types: datos.types });
            setDatos(p);
            setOriginal(JSON.stringify(p));
            setAviso({ tipo: 'success', texto: 'Cambios guardados.' });
        } catch (err) {
            setAviso({ tipo: 'danger', texto: mensajeDeError(err, 'No se pudieron guardar los cambios.') });
        } finally {
            setGuardando(false);
        }
    };

    const copiar = async () => {
        if (!copiarA) return;
        const destino = lista.find(u => u.id === Number(copiarA));
        setGuardando(true);
        setAviso(null);
        try {
            await copiarPreferencias(seleccion, Number(copiarA));
            setAviso({ tipo: 'success', texto: `Configuración copiada a ${etiquetaUsuario(destino)}.` });
            setCopiarA('');
        } catch (err) {
            setAviso({ tipo: 'danger', texto: mensajeDeError(err, 'No se pudo copiar la configuración.') });
        } finally {
            setGuardando(false);
        }
    };

    const silencioActivo = !!(datos?.settings.quietFrom && datos?.settings.quietTo);

    return (
        <div className="container notificaciones">
            <PageHeader
                title="Notificaciones"
                subtitle="Elegí qué avisos recibe cada usuario y dónde. Los operadores no pueden cambiar su configuración."
                actions={datos && (
                    <>
                        <button type="button" className="btn btn-ghost" onClick={restaurar} disabled={guardando}>
                            Restaurar valores por defecto
                        </button>
                        <button type="button" className="btn btn-primary" onClick={guardar} disabled={!cambiado || guardando}>
                            {guardando ? 'Guardando…' : 'Guardar cambios'}
                        </button>
                    </>
                )}
            />

            {lista.length > 0 && (
                <div className="tabs-container">
                    {lista.map(u => (
                        <button key={u.id} type="button" className={`tab-button${u.id === seleccion ? ' active' : ''}`}
                            onClick={() => setSeleccion(u.id)} disabled={guardando}>
                            {etiquetaUsuario(u)}
                        </button>
                    ))}
                </div>
            )}

            {aviso && <div className={`notice notice--${aviso.tipo}`}>{aviso.texto}</div>}
            {cambiado && <div className="notice notice--warning">Hay cambios sin guardar.</div>}

            {cargando && <div className="loading-container">Cargando…</div>}

            {!cargando && datos && (
                <>
                    {esAdmin ? (
                        <section className="card notif-card">
                            <div className="notif-card__cabecera">
                                <h2>Este dispositivo</h2>
                            </div>
                            <InstalarApp />
                            <ActivarPush />
                            <div className="notif-fila">
                                <span className="aviso-icono"><Moon /></span>
                                <div className="notif-fila__texto">
                                    <div className="notif-fila__titulo">No molestar</div>
                                    <div className="notif-fila__ayuda">En este horario no suenan las push en el celular o la PC. Los avisos quedan igual en la campana del panel.</div>
                                </div>
                                <div className="notif-fila__control">
                                    {silencioActivo && (
                                        <>
                                            De <input type="time" className="input-field notif-hora" value={datos.settings.quietFrom}
                                                onChange={e => cambiarAjuste({ quietFrom: e.target.value || null })} />
                                            a <input type="time" className="input-field notif-hora" value={datos.settings.quietTo}
                                                onChange={e => cambiarAjuste({ quietTo: e.target.value || null })} />
                                        </>
                                    )}
                                    <Toggle label="No molestar" checked={silencioActivo}
                                        onChange={on => cambiarAjuste(on ? { quietFrom: '22:00', quietTo: '08:00' } : { quietFrom: null, quietTo: null })} />
                                </div>
                            </div>
                        </section>
                    ) : (
                        <section className="card notif-card">
                            <div className="notif-card__cabecera">
                                <h2>Recordatorios de mantenimiento</h2>
                                <p>Tarjeta abajo a la derecha con las tareas de mantenimiento de la sucursal que faltan hacer.</p>
                            </div>
                            <div className="notif-fila">
                                <span className="aviso-icono"><Wrench /></span>
                                <div className="notif-fila__texto">
                                    <div className="notif-fila__titulo">Al iniciar el turno</div>
                                    <div className="notif-fila__ayuda">Muestra las tareas pendientes apenas empieza el turno.</div>
                                </div>
                                <div className="notif-fila__control">
                                    <Toggle label="Al iniciar el turno" checked={datos.settings.maintenanceOnShiftStart}
                                        onChange={v => cambiarAjuste({ maintenanceOnShiftStart: v })} />
                                </div>
                            </div>
                            <div className="notif-fila">
                                <span className="aviso-icono"><Wrench /></span>
                                <div className="notif-fila__texto">
                                    <div className="notif-fila__titulo">Repetir mientras queden tareas</div>
                                    <div className="notif-fila__ayuda">Vuelve a aparecer cada tanto hasta que estén todas hechas.</div>
                                </div>
                                <div className="notif-fila__control">
                                    <select className="input-field notif-select" value={datos.settings.maintenanceRepeatHours ?? ''}
                                        onChange={e => cambiarAjuste({ maintenanceRepeatHours: e.target.value ? Number(e.target.value) : null })}>
                                        <option value="">No repetir</option>
                                        {[1, 2, 3, 4, 6].map(h => <option key={h} value={h}>Cada {h} h</option>)}
                                    </select>
                                </div>
                            </div>
                            <div className="notif-fila">
                                <span className="aviso-icono"><Wrench /></span>
                                <div className="notif-fila__texto">
                                    <div className="notif-fila__titulo">Avisar al finalizar el turno</div>
                                    <div className="notif-fila__ayuda">Si quedan tareas sin hacer, lo avisa antes de cerrar el turno.</div>
                                </div>
                                <div className="notif-fila__control">
                                    <Toggle label="Avisar al finalizar el turno" checked={datos.settings.maintenanceWarnOnClose}
                                        onChange={v => cambiarAjuste({ maintenanceWarnOnClose: v })} />
                                </div>
                            </div>
                            {operadores.length > 0 && (
                                <div className="notif-fila notif-fila--copiar">
                                    <span className="aviso-icono"><Copy /></span>
                                    <div className="notif-fila__texto">
                                        <div className="notif-fila__titulo">Copiar a otro operador</div>
                                        <div className="notif-fila__ayuda">Copia la configuración guardada de esta pestaña. Guardá antes los cambios.</div>
                                    </div>
                                    <div className="notif-fila__control">
                                        <select className="input-field notif-select" value={copiarA} onChange={e => setCopiarA(e.target.value)}>
                                            <option value="">Elegir…</option>
                                            {operadores.map(u => <option key={u.id} value={u.id}>{etiquetaUsuario(u)}</option>)}
                                        </select>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={copiar} disabled={!copiarA || cambiado || guardando}>
                                            Copiar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    <section className="card notif-card">
                        <div className="notif-card__cabecera">
                            <h2>Qué avisos recibir</h2>
                            <p>
                                {esAdmin
                                    ? 'Push = notificación en el celular o la PC (se activa cuando el panel se instale como app). Panel = ventana abajo a la derecha y campana.'
                                    : `Panel = ventana abajo a la derecha y campana. Solo avisos de ${datos.user.branch || 'su sucursal'}; los operadores no reciben push.`}
                            </p>
                        </div>
                        <div className="table-container notif-tabla">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Aviso</th>
                                        <th>Cuándo</th>
                                        {esAdmin && <th>Sucursales</th>}
                                        {esAdmin && <th className="text-center">Push</th>}
                                        <th className="text-center">Panel</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {grupos.map(([grupo, filas]) => (
                                        <GrupoFilas key={grupo} grupo={grupo} columnas={esAdmin ? 5 : 3}>
                                            {filas.map(({ pref, tipo }) => (
                                                <tr key={pref.type}>
                                                    <td className="notif-tabla__nombre">{tipo.name}</td>
                                                    <td>
                                                        {tipo.threshold !== 'Ninguno' ? (
                                                            <span className="notif-umbral">
                                                                <input type="number" min="0" max="365" className="input-field"
                                                                    aria-label={`Días para ${tipo.name}`}
                                                                    value={pref.thresholdDays ?? ''}
                                                                    onChange={e => cambiarTipo(pref.type, { thresholdDays: e.target.value === '' ? null : Number(e.target.value) })} />
                                                                {tipo.daysLabel}
                                                            </span>
                                                        ) : <span className="notif-cuando">{tipo.when}</span>}
                                                    </td>
                                                    {esAdmin && (
                                                        <td>
                                                            <Sucursales valor={pref.branches} opciones={catalogo.branches}
                                                                onChange={b => cambiarTipo(pref.type, { branches: b })} />
                                                        </td>
                                                    )}
                                                    {esAdmin && (
                                                        <td className="text-center">
                                                            <Toggle label={`Push: ${tipo.name}`} checked={pref.push} onChange={v => cambiarTipo(pref.type, { push: v })} />
                                                        </td>
                                                    )}
                                                    <td className="text-center">
                                                        <Toggle label={`Panel: ${tipo.name}`} checked={pref.inApp} onChange={v => cambiarTipo(pref.type, { inApp: v })} />
                                                    </td>
                                                </tr>
                                            ))}
                                        </GrupoFilas>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            )}
        </div>
    );
}

function GrupoFilas({ grupo, columnas, children }) {
    return (
        <>
            <tr className="notif-tabla__grupo"><td colSpan={columnas}>{grupo}</td></tr>
            {children}
        </>
    );
}
