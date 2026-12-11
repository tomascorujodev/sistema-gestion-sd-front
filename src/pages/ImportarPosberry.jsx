import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { AlertTriangle, Search, Upload, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { API, mensajeDeError, fecha } from '../facturacion';
import '../Facturacion.css';

const POSBERRY = `${API}/api/customer-accounts/posberry`;
const pesos = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dinero = (n) => `$ ${pesos.format(n ?? 0)}`;
const formatearDni = (dni = '') => dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const sinAcentos = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Saldo con el criterio de la cuenta corriente: positivo = debe. */
function Saldo({ deuda }) {
    if (!deuda) return <span className="fact-muted">Sin saldo</span>;
    return deuda > 0 ? <span className="fact-strong fact-peligro">Debe {dinero(deuda)}</span> : <span className="fact-strong fact-exito">A favor {dinero(-deuda)}</span>;
}

const ETIQUETA = {
    vincular: { texto: 'Mismo cliente', badge: 'badge--success' },
    revisar: { texto: 'Mismo nombre', badge: 'badge--warning' },
    elegir: { texto: 'Parecidos', badge: 'badge--warning' },
    crear: { texto: 'Nuevo', badge: 'badge--info' },
    ignorar: { texto: 'Sin uso', badge: '' },
};

/** Acción inicial: lo seguro se vincula, lo nuevo se crea; lo que coincide solo por nombre queda pendiente. */
const accionInicial = (f) => (f.propuesta === 'vincular' ? 'vincular' : f.propuesta === 'crear' ? 'crear' : f.propuesta === 'ignorar' ? 'ignorar' : 'pendiente');

/**
 * Importar clientes y saldos de Posberry (F6-A). Un solo cliente por persona: cada cliente de
 * Posberry se vincula a uno de Fidelización o se crea; nada coincide solo por nombre sin que alguien
 * lo confirme. Se puede repetir: no duplica clientes ni saldos.
 */
export default function ImportarPosberry() {
    const [archivos, setArchivos] = useState({ clientes: null, saldos: null });
    const [analisis, setAnalisis] = useState(null);
    const [filas, setFilas] = useState([]);
    const [asignar, setAsignar] = useState({});
    const [pestana, setPestana] = useState('revisar');
    const [texto, setTexto] = useState('');
    const [error, setError] = useState('');
    const [ocupado, setOcupado] = useState(false);
    const [buscarPara, setBuscarPara] = useState(null);
    const [confirmar, setConfirmar] = useState(false);
    const [resultado, setResultado] = useState(null);

    const analizar = async () => {
        if (!archivos.clientes || !archivos.saldos) { setError('Elegí los dos Excel.'); return; }
        setOcupado(true);
        setError('');
        try {
            const form = new FormData();
            form.append('clientes', archivos.clientes);
            form.append('saldos', archivos.saldos);
            const { data } = await axios.post(`${POSBERRY}/analizar`, form);
            setAnalisis(data);
            setFilas(data.filas.map((f) => ({ ...f, accion: accionInicial(f), elegido: f.customerId })));
            setAsignar({});
            setResultado(null);
            setPestana(data.filas.some((f) => accionInicial(f) === 'pendiente') ? 'revisar' : 'todos');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron leer los Excel.'));
        } finally {
            setOcupado(false);
        }
    };

    const cambiar = (codigo, cambios) => setFilas((fs) => fs.map((f) => (f.codigo === codigo ? { ...f, ...cambios } : f)));

    // Deuda de cada fila: la propia más los saldos sin asignar que se le dieron a mano.
    const conSaldo = useMemo(() => filas.map((f) => {
        const extra = (analisis?.saldosSinAsignar ?? []).filter((s) => asignar[s.indice] === f.codigo);
        if (extra.length === 0) return f;
        const fechas = [f.fechaDeuda, ...extra.map((s) => s.fechaDeuda)].filter(Boolean).sort();
        return { ...f, deuda: Math.round((f.deuda + extra.reduce((a, s) => a + s.deuda, 0)) * 100) / 100, fechaDeuda: fechas[0] ?? null };
    }), [filas, asignar, analisis]);

    const pendientes = conSaldo.filter((f) => f.accion === 'pendiente' || (f.accion === 'vincular' && !f.elegido));
    const sinAsignar = (analisis?.saldosSinAsignar ?? []).filter((s) => asignar[s.indice] === undefined);
    const usar = conSaldo.filter((f) => f.accion === 'vincular' || f.accion === 'crear');
    const deudaImporta = usar.filter((f) => f.deuda > 0).reduce((a, f) => a + f.deuda, 0);
    const aFavorImporta = -usar.filter((f) => f.deuda < 0).reduce((a, f) => a + f.deuda, 0);
    const ignoradosConSaldo = conSaldo.filter((f) => f.accion === 'ignorar' && f.deuda !== 0);

    const grupos = {
        // Lo que pide una decisión: pendientes, homónimos de Posberry y CUIT inválidos.
        revisar: conSaldo.filter((f) => f.accion === 'pendiente' || (f.accion !== 'ignorar' && f.avisos.some((a) => a.includes('mismo nombre') || a.startsWith('CUIT')))),
        vincular: conSaldo.filter((f) => f.accion === 'vincular'),
        crear: conSaldo.filter((f) => f.accion === 'crear'),
        ignorar: conSaldo.filter((f) => f.accion === 'ignorar'),
        todos: conSaldo,
    };
    const t = sinAcentos(texto.trim());
    const visibles = (grupos[pestana] ?? []).filter((f) => !t || sinAcentos(`${f.razonSocial} ${f.codigo} ${f.cuit ?? ''}`).includes(t));

    const aceptarNombres = () => setFilas((fs) => fs.map((f) => (f.propuesta === 'revisar' && f.accion === 'pendiente' ? { ...f, accion: 'vincular', elegido: f.customerId } : f)));

    const importar = async () => {
        setOcupado(true);
        setError('');
        try {
            const cuerpo = conSaldo.map((f) => ({
                codigo: f.codigo,
                accion: f.accion,
                customerId: f.accion === 'vincular' ? f.elegido : null,
                dni: f.accion === 'crear' ? (f.dni || null) : null,
                nombre: f.nombre, apellido: f.apellido,
                cuit: f.cuit, ivaCondition: f.ivaCondition, domicilio: f.domicilio,
                credito: f.credito, deuda: f.deuda, fechaDeuda: f.fechaDeuda,
            }));
            const { data } = await axios.post(`${POSBERRY}/importar`, { filas: cuerpo });
            setResultado(data);
            setConfirmar(false);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo importar. No se guardó nada.'));
            setConfirmar(false);
        } finally {
            setOcupado(false);
        }
    };

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Cuentas corrientes', to: '/facturacion/cuentas' }, { label: 'Importar de Posberry' }]}
                title="Importar de Posberry"
                subtitle="Clientes y saldos de cuenta corriente. Un solo cliente por persona: se vincula al de Fidelización o se crea."
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            {resultado ? (
                <div className="fact-stat" style={{ maxWidth: 640 }}>
                    <span className="fact-stat__titulo">Importación terminada</span>
                    <strong className="fact-stat__valor">{resultado.vinculados + resultado.creados} clientes</strong>
                    <span>{resultado.vinculados} vinculados a clientes que ya existían · {resultado.creados} nuevos ({resultado.sinDocumento} sin documento, para completar)</span>
                    <span>{resultado.cuentasNuevas} cuentas corrientes nuevas · {resultado.movimientos} saldos cargados</span>
                    <span>Deuda {dinero(resultado.deuda)} · a favor {dinero(resultado.aFavor)}</span>
                    <span className="fact-sub">Si la vuelven a importar, no se duplica nada.</span>
                    <div className="fact-actions" style={{ justifyContent: 'flex-start', marginTop: '0.75rem' }}>
                        <Link className="btn btn-primary" to="/facturacion/cuentas">Ver cuentas corrientes</Link>
                    </div>
                </div>
            ) : !analisis ? (
                <div className="fact-stat" style={{ maxWidth: 720, gap: '1rem' }}>
                    <span className="fact-stat__titulo">1. Elegí los dos Excel que exporta Posberry</span>
                    <div className="fact-form">
                        <div className="form-group" style={{ margin: 0 }}>
                            <label className="input-label" htmlFor="pb-cli">Clientes (Código, Razón social, CUIT…)</label>
                            <input id="pb-cli" type="file" accept=".xlsx" className="input-field" onChange={(e) => setArchivos({ ...archivos, clientes: e.target.files[0] ?? null })} />
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                            <label className="input-label" htmlFor="pb-sal">Saldos (Cliente, Saldo, Fecha últ. venta…)</label>
                            <input id="pb-sal" type="file" accept=".xlsx" className="input-field" onChange={(e) => setArchivos({ ...archivos, saldos: e.target.files[0] ?? null })} />
                        </div>
                    </div>
                    <p className="fact-note" style={{ margin: 0 }}>
                        Todavía no se guarda nada: primero ves qué propone el sistema con cada cliente. Hacelo justo antes de dejar de usar Posberry para cuenta corriente.
                    </p>
                    <div><button className="btn btn-primary" disabled={ocupado || !archivos.clientes || !archivos.saldos} onClick={analizar}><Upload /> {ocupado ? 'Leyendo…' : 'Analizar'}</button></div>
                </div>
            ) : (
                <>
                    <div className="fact-stats fact-stats--4">
                        <div className="fact-stat"><span className="fact-stat__titulo">Deuda en Posberry</span><strong className="fact-stat__valor">{dinero(analisis.deudaTotal)}</strong><span className="fact-sub">Se importa {dinero(deudaImporta)}</span></div>
                        <div className="fact-stat"><span className="fact-stat__titulo">A favor en Posberry</span><strong className="fact-stat__valor">{dinero(analisis.aFavorTotal)}</strong><span className="fact-sub">Se importa {dinero(aFavorImporta)}</span></div>
                        <div className="fact-stat"><span className="fact-stat__titulo">Clientes que se importan</span><strong className="fact-stat__valor">{usar.length}</strong><span className="fact-sub">{grupos.vincular.length} vinculados · {grupos.crear.length} nuevos · {grupos.ignorar.length} ignorados</span></div>
                        <div className="fact-stat"><span className="fact-stat__titulo">Falta decidir</span><strong className={`fact-stat__valor ${pendientes.length + sinAsignar.length ? 'fact-peligro' : 'fact-exito'}`}>{pendientes.length + sinAsignar.length}</strong><span className="fact-sub">{pendientes.length} clientes · {sinAsignar.length} saldos</span></div>
                    </div>

                    {analisis.saldosSinAsignar.length > 0 && (
                        <div className="notice notice--warning">
                            <strong>Saldos con nombre repetido en Posberry.</strong> Elegí a qué cliente (código) va cada uno:
                            {analisis.saldosSinAsignar.map((s) => (
                                <div key={s.indice} style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                                    <span>{s.cliente} · <Saldo deuda={s.deuda} />{s.fechaDeuda && ` · últ. venta ${fecha(s.fechaDeuda)}`}</span>
                                    <select className="input-field" style={{ width: 'auto' }} value={asignar[s.indice] ?? ''} aria-label={`Código para el saldo de ${s.cliente}`}
                                        onChange={(e) => setAsignar({ ...asignar, [s.indice]: e.target.value === '' ? undefined : Number(e.target.value) })}>
                                        <option value="">Elegí el código…</option>
                                        {s.codigos.map((c) => <option key={c} value={c}>Código {c}</option>)}
                                    </select>
                                </div>
                            ))}
                        </div>
                    )}
                    {analisis.saldosCentavos > 0 && (
                        <div className="notice notice--info">{analisis.saldosCentavos} saldos de menos de $ 1 (restos de redondeo de Posberry, total {dinero(analisis.centavos)}) se toman como cero y no se cargan.</div>
                    )}
                    {ignoradosConSaldo.length > 0 && (
                        <div className="notice notice--warning"><AlertTriangle size={16} /> {ignoradosConSaldo.length} clientes ignorados tienen saldo: ese saldo no se importa.</div>
                    )}

                    <div className="table-container">
                        <div className="tabs-container fact-tabs" role="tablist">
                            {[['revisar', 'Para revisar'], ['vincular', 'Vinculados'], ['crear', 'Nuevos'], ['ignorar', 'Ignorados'], ['todos', 'Todos']].map(([id, nombre]) => (
                                <button key={id} role="tab" aria-selected={pestana === id} className={`tab-button${pestana === id ? ' active' : ''}`} onClick={() => setPestana(id)}>
                                    {nombre} <span className="tab-count">{grupos[id].length}</span>
                                </button>
                            ))}
                            <div className="fact-search fact-tabs__search">
                                <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--color-text-tertiary)' }} />
                                <input className="input-field" style={{ paddingLeft: 36 }} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en Posberry" aria-label="Buscar" />
                            </div>
                        </div>
                        {pestana === 'revisar' && conSaldo.some((f) => f.propuesta === 'revisar' && f.accion === 'pendiente') && (
                            <div style={{ padding: '0.75rem 1rem' }}>
                                <button className="btn btn-secondary btn-sm" onClick={aceptarNombres}>Vincular todos los de mismo nombre</button>
                                <span className="fact-muted" style={{ marginLeft: '0.75rem' }}>Revisalos antes: un homónimo uniría dos personas distintas.</span>
                            </div>
                        )}
                        <table className="data-table fact-table">
                            <thead><tr><th>En Posberry</th><th>Saldo</th><th>Propuesta</th><th style={{ width: '42%' }}>Qué se hace</th></tr></thead>
                            <tbody>
                                {visibles.length === 0 && <tr><td colSpan={4} className="empty-state">Nada en esta pestaña.</td></tr>}
                                {visibles.map((f) => (
                                    <tr key={f.codigo}>
                                        <td>
                                            <span className="fact-strong">{f.razonSocial}</span>
                                            <span className="fact-sub">Código {f.codigo}{f.cuit && ` · CUIT ${f.cuit}`} · {f.condicionPosberry}{f.credito ? ' · con crédito' : ''}</span>
                                            {f.avisos.map((a) => <span key={a} className="fact-sub fact-peligro">{a}</span>)}
                                        </td>
                                        <td><Saldo deuda={f.deuda} />{f.fechaDeuda && <span className="fact-sub">últ. venta {fecha(f.fechaDeuda)}</span>}</td>
                                        <td><span className={`badge ${ETIQUETA[f.propuesta]?.badge ?? ''}`}>{ETIQUETA[f.propuesta]?.texto ?? f.propuesta}</span><span className="fact-sub">{f.motivo}</span></td>
                                        <td><Accion f={f} onCambio={(c) => cambiar(f.codigo, c)} onBuscar={() => setBuscarPara(f)} /></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="fact-actions" style={{ justifyContent: 'space-between', marginTop: '1rem' }}>
                        <button className="btn btn-secondary" onClick={() => { setAnalisis(null); setFilas([]); }} disabled={ocupado}>Empezar de nuevo</button>
                        <button className="btn btn-primary" disabled={ocupado || pendientes.length > 0 || sinAsignar.length > 0} onClick={() => setConfirmar(true)}
                            title={pendientes.length || sinAsignar.length ? 'Primero decidí los pendientes' : undefined}>
                            Importar {usar.length} clientes
                        </button>
                    </div>
                </>
            )}

            {buscarPara && (
                <BuscarCliente fila={buscarPara} onCerrar={() => setBuscarPara(null)}
                    onElegido={(c) => { cambiar(buscarPara.codigo, { accion: 'vincular', elegido: c.id, candidatos: [{ customerId: c.id, dni: c.dni, cuit: null, nombre: `${c.firstName} ${c.lastName}`.trim(), motivo: 'Elegido a mano' }, ...buscarPara.candidatos.filter((x) => x.customerId !== c.id)] }); setBuscarPara(null); }} />
            )}

            {confirmar && (
                <div className="modal-overlay" onClick={() => !ocupado && setConfirmar(false)}>
                    <div className="modal-content" style={{ maxWidth: 560 }} role="dialog" aria-modal="true" aria-label="Confirmar importación" onClick={(e) => e.stopPropagation()}>
                        <div className="modal-header">
                            <div><h2>Importar de Posberry</h2><p className="modal-subtitle">Se guarda todo junto: si algo falla, no se guarda nada.</p></div>
                            <button type="button" onClick={() => setConfirmar(false)} className="close-btn" aria-label="Cerrar" disabled={ocupado}><X /></button>
                        </div>
                        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            <div className="fact-imputa">
                                <div className="fact-imputa__renglon"><span>Se vinculan a clientes existentes</span><span>{grupos.vincular.length}</span></div>
                                <div className="fact-imputa__renglon"><span>Clientes nuevos</span><span>{grupos.crear.length}</span></div>
                                <div className="fact-imputa__renglon"><span>Deuda que se carga</span><span>{dinero(deudaImporta)}</span></div>
                                <div className="fact-imputa__renglon"><span>Saldo a favor que se carga</span><span>{dinero(aFavorImporta)}</span></div>
                            </div>
                            <p className="fact-note" style={{ margin: 0 }}>A los clientes que ya existían solo se les completan datos vacíos (CUIT, condición de IVA, domicilio). Los saldos van como «Saldo inicial» con la fecha de la última venta.</p>
                        </div>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-secondary" onClick={() => setConfirmar(false)} disabled={ocupado}>Cancelar</button>
                            <button type="button" className="btn btn-primary" onClick={importar} disabled={ocupado}>{ocupado ? 'Importando…' : 'Importar'}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

/** Qué se hace con un cliente de Posberry: vincular (a un candidato o a uno buscado), crear o ignorar. */
function Accion({ f, onCambio, onBuscar }) {
    const valor = f.accion === 'vincular' ? `v:${f.elegido ?? ''}` : f.accion;
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <select className={`input-field ${f.accion === 'pendiente' ? 'fact-pendiente' : ''}`} value={valor} aria-label={`Qué hacer con ${f.razonSocial}`}
                onChange={(e) => {
                    const v = e.target.value;
                    if (v === 'buscar') { onBuscar(); return; }
                    if (v.startsWith('v:')) onCambio({ accion: 'vincular', elegido: Number(v.slice(2)) });
                    else onCambio({ accion: v });
                }}>
                {f.accion === 'pendiente' && <option value="pendiente">Elegí qué hacer…</option>}
                {f.candidatos.map((c) => (
                    <option key={c.customerId} value={`v:${c.customerId}`}>
                        Vincular con {c.nombre}{c.dni ? ` · DNI ${formatearDni(c.dni)}` : c.cuit ? ` · CUIT ${c.cuit}` : ''} ({c.motivo})
                    </option>
                ))}
                <option value="buscar">Vincular con otro cliente (buscar)…</option>
                <option value="crear">Crear cliente nuevo</option>
                <option value="ignorar">Ignorar (no se importa)</option>
            </select>
            {f.accion === 'crear' && (
                <div className="fact-form fact-form--3">
                    <input className="input-field" value={f.dni} onChange={(e) => onCambio({ dni: e.target.value.replace(/\D/g, '').slice(0, 9) })}
                        placeholder={f.cuit && !/^(20|23|24|27)/.test(f.cuit) ? 'Empresa: sin DNI' : 'DNI (opcional)'} aria-label="DNI" />
                    <input className="input-field" value={f.nombre} onChange={(e) => onCambio({ nombre: e.target.value })} placeholder="Nombre o razón social" aria-label="Nombre" />
                    <input className="input-field" value={f.apellido} onChange={(e) => onCambio({ apellido: e.target.value })} placeholder="Apellido" aria-label="Apellido" />
                </div>
            )}
        </div>
    );
}

/** Buscar un cliente de Fidelización por DNI o nombre para vincularlo a mano. */
function BuscarCliente({ fila, onCerrar, onElegido }) {
    const [texto, setTexto] = useState(fila.razonSocial.split(' ').filter((p) => p.length > 2).slice(0, 2).join(' '));
    const [resultados, setResultados] = useState([]);

    useEffect(() => {
        const t = texto.trim();
        if (t.length < 3) return;
        const id = setTimeout(async () => {
            try {
                const { data } = await axios.get(`${API}/api/loyalty/customers`, { params: { search: t, pageSize: 10 } });
                setResultados(data.items);
            } catch { setResultados([]); }
        }, 250);
        return () => clearTimeout(id);
    }, [texto]);

    const mostrar = texto.trim().length >= 3 ? resultados : [];
    return (
        <div className="modal-overlay" onClick={onCerrar}>
            <div className="modal-content" style={{ maxWidth: 560 }} role="dialog" aria-modal="true" aria-label="Buscar cliente" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div><h2>Vincular «{fila.razonSocial}»</h2><p className="modal-subtitle">Buscá al cliente de Fidelización por DNI o nombre.</p></div>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar"><X /></button>
                </div>
                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div className="fact-search">
                        <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--color-text-tertiary)' }} />
                        <input className="input-field" style={{ paddingLeft: 36 }} autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="DNI o nombre" aria-label="Buscar cliente" />
                    </div>
                    {mostrar.length === 0 ? <span className="fact-muted">{texto.trim().length < 3 ? 'Escribí al menos 3 letras.' : 'Sin resultados.'}</span> : (
                        <ul className="fact-lista">
                            {mostrar.map((c) => (
                                <li key={c.id}>
                                    <button type="button" onClick={() => onElegido(c)}>
                                        <span><strong>{c.firstName} {c.lastName}</strong> <span className="fact-muted">{c.dni ? `DNI ${formatearDni(c.dni)}` : 'Sin DNI'}</span></span>
                                        <span className="fact-muted">Vincular</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}
