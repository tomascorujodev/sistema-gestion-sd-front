import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import axios from 'axios';
import { Plus, Search, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { API, mensajeDeError, fecha, horaDe, pv } from '../facturacion';
import '../Facturacion.css';

const CUENTAS = `${API}/api/customer-accounts`;

const pesos = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dinero = (n) => (n == null ? '—' : `$ ${pesos.format(n)}`);
const formatearDni = (dni = '') => dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
/** "DNI 30.123.456", "CUIT 30712345678" o "Sin documento" (clientes traídos de Posberry). */
const documento = (c) => (c.dni ? `DNI ${formatearDni(c.dni)}` : c.cuit ? `CUIT ${c.cuit}` : 'Sin documento');
const sinAcentos = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nuevaClave = () => crypto.randomUUID();
const DIAS_VENCIDA = 30;

/** "15.000,50" o "15000.5" → 15000.5 (NaN si no es un número). */
function aNumero(texto) {
    const t = String(texto ?? '').trim().replace(/\s|\$/g, '');
    if (!t) return NaN;
    return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
}
const comoTexto = (n) => pesos.format(n);

const MEDIOS = [
    ['Efectivo', 'Efectivo'], ['Debito', 'Débito'], ['Credito', 'Crédito'],
    ['QrMp', 'QR / MP'], ['Transferencia', 'Transferencia'], ['CuentaDni', 'Cuenta DNI'],
];
const TIPOS = {
    Sale: { texto: 'Venta a cuenta', badge: '' },
    Collection: { texto: 'Cobro', badge: 'badge--success' },
    OpeningBalance: { texto: 'Saldo inicial', badge: 'badge--info' },
    Adjustment: { texto: 'Ajuste', badge: 'badge--warning' },
};
/** Condición de IVA de quien tiene CUIT → letra (tabla de ARCA; monotributo recibe A). */
const CONDICIONES = [
    { id: 1, nombre: 'Responsable Inscripto', letra: 'A' },
    { id: 6, nombre: 'Responsable Monotributo', letra: 'A' },
    { id: 4, nombre: 'IVA Sujeto Exento', letra: 'B' },
    { id: 5, nombre: 'Consumidor Final', letra: 'B' },
];

function estadoDe(c) {
    if (!c.habilitada) return { texto: 'Deshabilitada', badge: '' };
    if (c.saldo <= 0) return { texto: 'Al día', badge: 'badge--success' };
    if (c.limite > 0 && c.saldo > c.limite) return { texto: 'Pasó el límite', badge: 'badge--danger' };
    if ((c.dias ?? 0) > DIAS_VENCIDA) return { texto: `Más de ${DIAS_VENCIDA} días`, badge: 'badge--danger' };
    return { texto: 'Con deuda', badge: 'badge--warning' };
}

function ultimoMovimiento(c) {
    if (!c.ultimoMovimiento) return ['—', null];
    const t = TIPOS[c.ultimoTipo]?.texto ?? 'Movimiento';
    const monto = c.ultimoMonto != null ? ` ${dinero(Math.abs(c.ultimoMonto))}` : '';
    return [`${t}${monto}`, [fecha(c.ultimoMovimiento), c.ultimaSucursal].filter(Boolean).join(' · ')];
}

/**
 * Cuentas corrientes de clientes (F6-A). La venta a cuenta sale con ticket no fiscal; la factura se
 * hace al cobrar, por lo cobrado, y cancela primero la deuda más vieja.
 * Figma: "Panel — Facturación · Cuentas corrientes".
 */
export default function CustomerAccounts() {
    const [lista, setLista] = useState([]);
    const [resumen, setResumen] = useState(null);
    const [pestana, setPestana] = useState('deuda');
    const [texto, setTexto] = useState('');
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(true);
    const [modal, setModal] = useState(null);

    const cargar = useCallback(async () => {
        try {
            const [l, r] = await Promise.all([axios.get(CUENTAS), axios.get(`${CUENTAS}/resumen`)]);
            setLista(l.data);
            setResumen(r.data);
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar las cuentas corrientes.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    const conDeuda = useMemo(() => lista.filter((c) => c.saldo > 0), [lista]);
    const deshabilitadas = useMemo(() => lista.filter((c) => !c.habilitada), [lista]);
    const base = pestana === 'deuda' ? conDeuda : pestana === 'deshabilitadas' ? deshabilitadas : lista;
    const t = sinAcentos(texto.trim());
    const visibles = t ? base.filter((c) => sinAcentos(`${c.dni} ${c.nombre}`).includes(t)) : base;

    const listo = () => { setModal(null); cargar(); };

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Facturación' }, { label: 'Cuentas corrientes' }]}
                title="Cuentas corrientes"
                subtitle="Clientes que compran a cuenta. La venta sale con ticket no fiscal; la factura se hace al cobrar, por lo que paga."
                actions={<div className="fact-actions">
                    <Link className="btn btn-secondary" to="/facturacion/cuentas/importar">Importar de Posberry</Link>
                    <button className="btn btn-primary" onClick={() => setModal({ tipo: 'habilitar' })}><Plus /> Habilitar cuenta</button>
                </div>}
            />
            <div className="notice notice--info">
                Cada cobro cancela primero la deuda más vieja. Las ventas sin internet de la caja suben solas al volver la conexión y se imputan en orden.
            </div>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            {resumen && (
                <div className="fact-stats">
                    <Tarjeta titulo="Deuda total" valor={dinero(resumen.deudaTotal)} detalle={`${resumen.conDeuda} ${resumen.conDeuda === 1 ? 'cuenta' : 'cuentas'} con deuda`} />
                    <Tarjeta titulo={`Deuda de más de ${DIAS_VENCIDA} días`} valor={dinero(resumen.deudaVencida)} tono={resumen.deudaVencida > 0 ? 'peligro' : null}
                        detalle={resumen.conDeudaVencida ? `${resumen.conDeudaVencida} ${resumen.conDeudaVencida === 1 ? 'cuenta' : 'cuentas'} · revisar` : 'Ninguna'} />
                    <Tarjeta titulo="Cobrado este mes" valor={dinero(resumen.cobradoMes)} tono="exito"
                        detalle={`${resumen.cobrosMes} ${resumen.cobrosMes === 1 ? 'cobro' : 'cobros'} con factura`} />
                </div>
            )}

            <div className="table-container">
                <div className="tabs-container fact-tabs" role="tablist">
                    {[['deuda', 'Con deuda', conDeuda.length], ['todas', 'Todas', lista.length], ['deshabilitadas', 'Deshabilitadas', deshabilitadas.length]].map(([id, nombre, n]) => (
                        <button key={id} role="tab" aria-selected={pestana === id} className={`tab-button${pestana === id ? ' active' : ''}`} onClick={() => setPestana(id)}>
                            {nombre} <span className="tab-count">{n}</span>
                        </button>
                    ))}
                    <div className="fact-search fact-tabs__search">
                        <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--color-text-tertiary)' }} />
                        <input className="input-field" style={{ paddingLeft: 36 }} value={texto} onChange={(e) => setTexto(e.target.value)}
                            placeholder="Buscar por DNI o nombre" aria-label="Buscar cliente" />
                    </div>
                </div>
                <table className="data-table fact-table">
                    <thead>
                        <tr>
                            <th>Cliente</th><th>Saldo</th><th>Límite</th><th>Deuda desde</th><th>Último movimiento</th><th>Estado</th>
                            <th style={{ textAlign: 'right' }}>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {cargando && <tr><td colSpan={7} className="fact-muted">Cargando…</td></tr>}
                        {!cargando && visibles.length === 0 && (
                            <tr><td colSpan={7} className="empty-state">
                                {texto ? `No hay cuentas con «${texto}».` : pestana === 'deuda' ? 'Nadie debe nada.' : 'No hay cuentas.'}
                            </td></tr>
                        )}
                        {visibles.map((c) => {
                            const e = estadoDe(c);
                            const [um, umSub] = ultimoMovimiento(c);
                            const usado = c.limite > 0 ? Math.round((Math.max(c.saldo, 0) / c.limite) * 100) : null;
                            return (
                                <tr key={c.customerId}>
                                    <td><Link to={`/facturacion/cuentas/${c.customerId}`} className="fact-strong">{c.nombre || 'Sin nombre'}</Link><span className="fact-sub">{documento(c)}</span></td>
                                    <td className={`fact-strong ${c.saldo <= 0 ? 'fact-exito' : e.badge === 'badge--danger' ? 'fact-peligro' : ''}`}>{dinero(c.saldo)}</td>
                                    <td>
                                        {c.limite > 0 ? dinero(c.limite) : 'Sin límite'}
                                        {usado != null && <span className={`fact-sub ${usado > 100 ? 'fact-peligro' : ''}`}>{usado > 100 ? 'pasó el límite' : `usado ${usado} %`}</span>}
                                    </td>
                                    <td>
                                        {c.deudaDesde ? fecha(c.deudaDesde) : '—'}
                                        {c.dias != null && <span className={`fact-sub ${c.dias > DIAS_VENCIDA ? 'fact-peligro' : ''}`}>{c.dias} {c.dias === 1 ? 'día' : 'días'}</span>}
                                    </td>
                                    <td>{um}{umSub && <span className="fact-sub">{umSub}</span>}</td>
                                    <td><span className={`badge ${e.badge}`}>{e.texto}</span></td>
                                    <td>
                                        <div className="fact-actions">
                                            <Link className="btn btn-ghost btn-sm" to={`/facturacion/cuentas/${c.customerId}`}>Ver</Link>
                                            <button className="btn btn-secondary btn-sm" disabled={c.saldo <= 0} onClick={() => setModal({ tipo: 'cobrar', customerId: c.customerId })}>Cobrar</button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {modal?.tipo === 'habilitar' && (
                <HabilitarModal existentes={lista} onCerrar={() => setModal(null)}
                    onElegido={(cli) => setModal({ tipo: 'editar', cuenta: { customerId: cli.id, nombre: `${cli.firstName} ${cli.lastName}`.trim(), habilitada: true, limite: 0, notas: '' } })} />
            )}
            {modal?.tipo === 'editar' && <EditarModal cuenta={modal.cuenta} onCerrar={() => setModal(null)} onListo={listo} />}
            {modal?.tipo === 'cobrar' && <CobrarCargando customerId={modal.customerId} onCerrar={() => setModal(null)} onListo={listo} />}
        </div>
    );
}

function Tarjeta({ titulo, valor, detalle, tono }) {
    return (
        <div className="fact-stat">
            <span className="fact-stat__titulo">{titulo}</span>
            <strong className={`fact-stat__valor ${tono === 'peligro' ? 'fact-peligro' : tono === 'exito' ? 'fact-exito' : ''}`}>{valor}</strong>
            <span className="fact-sub">{detalle}</span>
        </div>
    );
}

/** Detalle de una cuenta: resumen, deuda abierta y movimientos. Figma: "… · Cuenta corriente · Detalle". */
export function CustomerAccountDetail({ customerId, embebido = false }) {
    const params = useParams();
    const id = customerId ?? params.id;
    const [d, setD] = useState(null);
    const [error, setError] = useState('');
    const [filtro, setFiltro] = useState('todos');
    const [modal, setModal] = useState(null);
    const [abierto, setAbierto] = useState(null);
    const [renglones, setRenglones] = useState({});
    const [ahora, setAhora] = useState(0);
    const [recargas, setRecargas] = useState(0);
    const cargar = () => setRecargas((n) => n + 1);

    useEffect(() => {
        let vigente = true;   // si cambia el cliente antes de que responda, la respuesta vieja se ignora
        axios.get(`${CUENTAS}/${id}`).then(
            ({ data }) => { if (vigente) { setD(data); setAhora(Date.now()); setError(''); } },
            (err) => { if (vigente) setError(mensajeDeError(err, 'No se pudo cargar la cuenta.')); });
        return () => { vigente = false; };
    }, [id, recargas]);

    const verVenta = async (m) => {
        if (abierto === m.id) { setAbierto(null); return; }
        setAbierto(m.id);
        if (renglones[m.saleId]) return;
        try {
            const { data } = await axios.get(`${CUENTAS}/ventas/${m.saleId}`);
            setRenglones((r) => ({ ...r, [m.saleId]: data }));
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar los productos de la venta.'));
        }
    };

    const listo = () => { setModal(null); cargar(); };

    if (!d) {
        if (embebido) return error ? <div className="notice notice--danger" role="alert">{error}</div> : <p className="fact-muted">Cargando…</p>;
        return (
            <div className="container fact">
                <PageHeader breadcrumb={[{ label: 'Cuentas corrientes', to: '/facturacion/cuentas' }, { label: '…' }]} title="Cuenta corriente" />
                {error ? <div className="notice notice--danger" role="alert">{error}</div> : <p className="fact-muted">Cargando…</p>}
            </div>
        );
    }

    const c = d.cuenta;
    const existe = c.habilitada || d.movimientos.length > 0 || c.limite > 0;
    const usado = c.limite > 0 ? Math.round((Math.max(c.saldo, 0) / c.limite) * 100) : null;
    const ultimoCobro = d.movimientos.find((m) => m.tipo === 'Collection');
    const cuentas = {
        todos: d.movimientos,
        ventas: d.movimientos.filter((m) => m.tipo === 'Sale'),
        cobros: d.movimientos.filter((m) => m.tipo === 'Collection'),
        ajustes: d.movimientos.filter((m) => m.tipo === 'OpeningBalance' || m.tipo === 'Adjustment'),
    };
    const diasDe = (iso) => Math.floor((ahora - new Date(iso).getTime()) / 86400000);
    const masVieja = d.abierto[0];

    const acciones = (
        <div className="fact-actions">
            <button className="btn btn-secondary" onClick={() => setModal({ tipo: 'editar' })}>{existe ? 'Editar cuenta' : 'Habilitar cuenta'}</button>
            <button className="btn btn-secondary" disabled={!existe} onClick={() => setModal({ tipo: 'movimiento' })}>Saldo inicial / ajuste</button>
            <button className="btn btn-primary" disabled={c.saldo <= 0} onClick={() => setModal({ tipo: 'cobrar' })}>Cobrar</button>
        </div>
    );
    const estadoCuenta = `${!existe ? 'Sin cuenta corriente' : c.habilitada ? 'Cuenta habilitada' : 'Cuenta deshabilitada'}${c.notas ? ` · ${c.notas}` : ''}`;

    return (
        <div className={embebido ? 'fact' : 'container fact'}>
            {embebido ? (
                <div className="ventas-barra"><span className="fact-muted">{estadoCuenta}</span>{acciones}</div>
            ) : (
                <PageHeader
                    breadcrumb={[{ label: 'Cuentas corrientes', to: '/facturacion/cuentas' }, { label: c.nombre || `Cliente #${c.customerId}` }]}
                    title={c.nombre || `Cliente #${c.customerId}`}
                    subtitle={`${documento(c)} · ${estadoCuenta.charAt(0).toLowerCase()}${estadoCuenta.slice(1)}`}
                    actions={acciones}
                />
            )}
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            <div className="fact-stats fact-stats--4">
                <Tarjeta titulo="Debe" valor={dinero(c.saldo)} tono={c.saldo > 0 ? 'peligro' : 'exito'}
                    detalle={d.abierto.length ? `${d.abierto.length} ${d.abierto.length === 1 ? 'comprobante abierto' : 'comprobantes abiertos'}` : 'Al día'} />
                <Tarjeta titulo="Puede sumar" valor={c.limite > 0 ? dinero(Math.max(0, c.limite - c.saldo)) : 'Sin límite'}
                    tono={c.limite > 0 && c.saldo > c.limite ? 'peligro' : null}
                    detalle={c.limite > 0 ? `Límite ${dinero(c.limite)} · usado ${usado} %` : 'La caja no pone tope'} />
                <Tarjeta titulo="Deuda más vieja" valor={masVieja ? `${diasDe(masVieja.fecha)} días` : '—'}
                    tono={masVieja && diasDe(masVieja.fecha) > DIAS_VENCIDA ? 'peligro' : null}
                    detalle={masVieja ? `${masVieja.numero ?? 'Saldo inicial'} del ${fecha(masVieja.fecha)}` : 'No debe nada'} />
                <Tarjeta titulo="Último cobro" valor={ultimoCobro ? dinero(Math.abs(ultimoCobro.monto)) : '—'} tono={ultimoCobro ? 'exito' : null}
                    detalle={ultimoCobro ? `${fecha(ultimoCobro.fecha)} · ${ultimoCobro.detalle ?? ''}` : 'Sin cobros todavía'} />
            </div>

            <div className="table-container" style={{ marginBottom: '1.25rem' }}>
                <div className="tabs-container" role="tablist">
                    <button role="tab" aria-selected className="tab-button active">Deuda abierta <span className="tab-count">{d.abierto.length}</span></button>
                </div>
                <table className="data-table fact-table">
                    <thead><tr><th>Fecha</th><th>Comprobante</th><th>IVA</th><th>Pendiente</th><th>Antigüedad</th></tr></thead>
                    <tbody>
                        {d.abierto.length === 0 && <tr><td colSpan={5} className="empty-state">No debe nada.</td></tr>}
                        {d.abierto.map((x, i) => {
                            const dias = diasDe(x.fecha);
                            return (
                                <tr key={i}>
                                    <td>{fecha(x.fecha)}</td>
                                    <td><span className="fact-strong">{x.numero ?? 'Saldo inicial'}</span><span className="fact-sub">{x.numero ? 'Ticket no fiscal' : 'Saldo anterior o ajuste'}</span></td>
                                    <td>{x.alicuota} %</td>
                                    <td className={`fact-strong ${dias > DIAS_VENCIDA ? 'fact-peligro' : ''}`}>{dinero(x.monto)}</td>
                                    <td><span className={`badge ${dias > DIAS_VENCIDA ? 'badge--danger' : dias > 15 ? 'badge--warning' : ''}`}>{dias} {dias === 1 ? 'día' : 'días'}</span></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div className="table-container">
                <div className="tabs-container" role="tablist">
                    {[['todos', 'Todos'], ['ventas', 'Ventas a cuenta'], ['cobros', 'Cobros'], ['ajustes', 'Saldo inicial y ajustes']].map(([k, nombre]) => (
                        <button key={k} role="tab" aria-selected={filtro === k} className={`tab-button${filtro === k ? ' active' : ''}`} onClick={() => setFiltro(k)}>
                            {nombre} <span className="tab-count">{cuentas[k].length}</span>
                        </button>
                    ))}
                </div>
                <table className="data-table fact-table">
                    <thead><tr><th>Fecha</th><th>Tipo</th><th>Comprobante</th><th>Sucursal</th><th>Importe</th><th>Imputación</th><th style={{ textAlign: 'right' }}>Acciones</th></tr></thead>
                    <tbody>
                        {cuentas[filtro].length === 0 && <tr><td colSpan={7} className="empty-state">Sin movimientos.</td></tr>}
                        {cuentas[filtro].map((m) => {
                            const tipo = TIPOS[m.tipo] ?? { texto: m.tipo, badge: '' };
                            const credito = m.monto < 0;
                            const imputado = Math.abs(m.monto) - m.pendiente;
                            return [
                                <tr key={m.id}>
                                    <td>{fecha(m.fecha)}<span className="fact-sub">{horaDe(m.fecha)}</span></td>
                                    <td><span className={`badge ${tipo.badge}`}>{tipo.texto}</span></td>
                                    <td>
                                        <span className="fact-strong">{m.detalle ?? '—'}</span>
                                        <span className="fact-sub">{m.tipo === 'Sale' ? 'Ticket no fiscal' : m.tipo === 'Collection' ? 'Factura' : 'Sin factura'}</span>
                                    </td>
                                    <td>{m.sucursal ?? '—'}{m.usuario && <span className="fact-sub">{m.usuario}</span>}</td>
                                    <td className={credito ? 'fact-strong fact-exito' : ''}>{credito ? '− ' : '+ '}{dinero(Math.abs(m.monto))}</td>
                                    <td>
                                        {credito
                                            ? <>{m.pendiente > 0 ? `A favor ${dinero(m.pendiente)}` : 'Imputado completo'}{imputado > 0 && m.pendiente > 0 && <span className="fact-sub">imputado {dinero(imputado)}</span>}</>
                                            : m.pendiente > 0 ? <>Pendiente {dinero(m.pendiente)}{imputado > 0 && <span className="fact-sub">cobrado {dinero(imputado)}</span>}</> : <span className="fact-exito">Cancelado</span>}
                                    </td>
                                    <td>
                                        <div className="fact-actions">
                                            {m.tipo === 'Sale' && m.saleId && <button className="btn btn-ghost btn-sm" onClick={() => verVenta(m)}>{abierto === m.id ? 'Ocultar' : 'Ver'}</button>}
                                        </div>
                                    </td>
                                </tr>,
                                abierto === m.id && (
                                    <tr key={`${m.id}-r`} className="fact-group">
                                        <td colSpan={7}>
                                            {!renglones[m.saleId] ? 'Cargando…' : (
                                                <ul className="fact-renglones">
                                                    {renglones[m.saleId].map((r) => (
                                                        <li key={r.linea}>
                                                            <span>{r.cantidad} × {r.descripcion}{r.descuentoPorcentaje > 0 && ` (−${r.descuentoPorcentaje} %)`}</span>
                                                            <span>{dinero(r.total)}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </td>
                                    </tr>
                                ),
                            ];
                        })}
                    </tbody>
                </table>
            </div>

            {modal?.tipo === 'editar' && <EditarModal cuenta={existe ? c : { ...c, habilitada: true }} nueva={!existe} onCerrar={() => setModal(null)} onListo={listo} />}
            {modal?.tipo === 'movimiento' && <MovimientoModal cuenta={c} onCerrar={() => setModal(null)} onListo={listo} />}
            {modal?.tipo === 'cobrar' && <CobrarModal detalle={d} onCerrar={() => setModal(null)} onListo={listo} />}
        </div>
    );
}

// ---------------------------------------------------------------- modales

function Modal({ titulo, subtitulo, onCerrar, ocupado, onSubmit, children, pie, ancho = 560 }) {
    return (
        <div className="modal-overlay" onClick={() => !ocupado && onCerrar()}>
            <form className="modal-content" style={{ maxWidth: ancho }} role="dialog" aria-modal="true" aria-label={titulo}
                onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); onSubmit?.(); }}>
                <div className="modal-header">
                    <div>
                        <h2>{titulo}</h2>
                        {subtitulo && <p className="modal-subtitle">{subtitulo}</p>}
                    </div>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar" disabled={ocupado}><X /></button>
                </div>
                <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>{children}</div>
                <div className="modal-footer">{pie}</div>
            </form>
        </div>
    );
}

function Segmento({ etiqueta, opciones, valor, onCambio }) {
    return (
        <div className="form-group" style={{ margin: 0 }}>
            <span className="input-label">{etiqueta}</span>
            <div className="fact-segmento" role="radiogroup" aria-label={etiqueta}>
                {opciones.map(([v, texto]) => (
                    <button key={String(v)} type="button" role="radio" aria-checked={valor === v}
                        className={`btn ${valor === v ? 'btn-primary' : 'btn-secondary'}`} onClick={() => onCambio(v)}>{texto}</button>
                ))}
            </div>
        </div>
    );
}

/** "Habilitar cuenta": buscar el cliente del programa de puntos por DNI o nombre. */
function HabilitarModal({ existentes, onCerrar, onElegido }) {
    const [texto, setTexto] = useState('');
    const [resultados, setResultados] = useState([]);
    const [buscando, setBuscando] = useState(false);

    useEffect(() => {
        const t = texto.trim();
        if (t.length < 3) return;
        const id = setTimeout(async () => {
            setBuscando(true);
            try {
                const { data } = await axios.get(`${API}/api/loyalty/customers`, { params: { search: t, pageSize: 8 } });
                setResultados(data.items);
            } catch { setResultados([]); } finally { setBuscando(false); }
        }, 250);
        return () => clearTimeout(id);
    }, [texto]);

    const mostrar = texto.trim().length >= 3 ? resultados : [];
    const yaTiene = (id) => existentes.find((c) => c.customerId === id);

    return (
        <Modal titulo="Habilitar cuenta corriente" subtitulo="Buscá al cliente por DNI o nombre. Tiene que estar dado de alta en el programa de puntos."
            onCerrar={onCerrar} pie={<button type="button" className="btn btn-secondary" onClick={onCerrar}>Cancelar</button>}>
            <div className="fact-search">
                <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--color-text-tertiary)' }} />
                <input className="input-field" style={{ paddingLeft: 36 }} autoFocus value={texto} onChange={(e) => setTexto(e.target.value)}
                    placeholder="DNI o nombre" aria-label="Buscar cliente" />
            </div>
            {buscando && <span className="fact-muted">Buscando…</span>}
            {!buscando && texto.trim().length >= 3 && mostrar.length === 0 && <span className="fact-muted">No hay clientes con «{texto}». Se dan de alta en Fidelización → Clientes.</span>}
            {mostrar.length > 0 && (
                <ul className="fact-lista">
                    {mostrar.map((cli) => {
                        const ya = yaTiene(cli.id);
                        return (
                            <li key={cli.id}>
                                {ya ? (
                                    <Link to={`/facturacion/cuentas/${cli.id}`}>
                                        <span><strong>{cli.firstName} {cli.lastName}</strong> <span className="fact-muted">DNI {formatearDni(cli.dni)}</span></span>
                                        <span className="fact-muted">Ya tiene cuenta · ver</span>
                                    </Link>
                                ) : (
                                    <button type="button" onClick={() => onElegido(cli)}>
                                        <span><strong>{cli.firstName} {cli.lastName}</strong> <span className="fact-muted">DNI {formatearDni(cli.dni)}</span></span>
                                        <span className="fact-muted">Elegir</span>
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </Modal>
    );
}

function EditarModal({ cuenta, nueva, onCerrar, onListo }) {
    const [habilitada, setHabilitada] = useState(cuenta.habilitada);
    const [limite, setLimite] = useState(cuenta.limite ? comoTexto(cuenta.limite) : '0');
    const [notas, setNotas] = useState(cuenta.notas ?? '');
    const [error, setError] = useState('');
    const [guardando, setGuardando] = useState(false);

    const guardar = async () => {
        const l = aNumero(limite || '0');
        if (Number.isNaN(l) || l < 0) { setError('El límite no es válido (0 = sin límite).'); return; }
        setGuardando(true);
        setError('');
        try {
            await axios.put(`${CUENTAS}/${cuenta.customerId}`, { habilitada, limite: Math.round(l * 100) / 100, notas: notas.trim() || null });
            onListo();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo guardar la cuenta.'));
        } finally {
            setGuardando(false);
        }
    };

    return (
        <Modal titulo={`Cuenta corriente · ${cuenta.nombre}`} subtitulo="Quién puede comprar a cuenta y hasta cuánto." onCerrar={onCerrar} ocupado={guardando} onSubmit={guardar}
            pie={<>
                <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={guardando}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={guardando}>{nueva ? 'Habilitar' : 'Guardar'}</button>
            </>}>
            <Segmento etiqueta="Cuenta" opciones={[[true, 'Habilitada'], [false, 'Deshabilitada']]} valor={habilitada} onCambio={setHabilitada} />
            <div className="form-group" style={{ margin: 0 }}>
                <label className="input-label" htmlFor="cc-limite">Límite de deuda</label>
                <input id="cc-limite" className="input-field" inputMode="decimal" value={limite} autoFocus
                    onFocus={(e) => e.target.select()} onChange={(e) => setLimite(e.target.value.replace(/[^\d.,]/g, ''))} />
                <span className="field-hint">0 = sin límite. La caja no deja cargar a cuenta por encima.</span>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
                <label className="input-label" htmlFor="cc-notas">Notas</label>
                <input id="cc-notas" className="input-field" value={notas} maxLength={500} onChange={(e) => setNotas(e.target.value)} placeholder="Ej.: paga los viernes; autoriza su hija" />
            </div>
            <p className="fact-note" style={{ margin: 0 }}>Deshabilitar no borra la deuda: la caja ya no deja vender a cuenta, pero se puede seguir cobrando.</p>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
        </Modal>
    );
}

function MovimientoModal({ cuenta, onCerrar, onListo }) {
    const [tipo, setTipo] = useState('OpeningBalance');
    const [monto, setMonto] = useState('');
    const [fechaDeuda, setFechaDeuda] = useState('');
    const [nota, setNota] = useState('');
    const [clave] = useState(nuevaClave);
    const [error, setError] = useState('');
    const [guardando, setGuardando] = useState(false);

    const guardar = async () => {
        const m = aNumero(monto);
        if (Number.isNaN(m) || m === 0) { setError('Cargá el monto.'); return; }
        if (tipo === 'OpeningBalance' && m < 0) { setError('El saldo inicial es lo que debía: tiene que ser positivo.'); return; }
        if (!nota.trim()) { setError('Escribí el motivo.'); return; }
        setGuardando(true);
        setError('');
        try {
            await axios.post(`${CUENTAS}/${cuenta.customerId}/movimientos`, { clave, tipo, monto: Math.round(m * 100) / 100, nota: nota.trim(), fecha: fechaDeuda || null });
            onListo();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo guardar el movimiento.'));
        } finally {
            setGuardando(false);
        }
    };

    return (
        <Modal titulo={`Saldo inicial o ajuste · ${cuenta.nombre}`} subtitulo="Para pasar los saldos de Posberry o corregir un error. No genera factura."
            onCerrar={onCerrar} ocupado={guardando} onSubmit={guardar}
            pie={<>
                <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={guardando}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={guardando}>Guardar movimiento</button>
            </>}>
            <Segmento etiqueta="Tipo" opciones={[['OpeningBalance', 'Saldo inicial'], ['Adjustment', 'Ajuste (+ suma / − resta)']]} valor={tipo} onCambio={setTipo} />
            <div className="fact-form">
                <div className="form-group" style={{ margin: 0 }}>
                    <label className="input-label" htmlFor="cc-monto">Monto</label>
                    <input id="cc-monto" className="input-field" inputMode="decimal" value={monto} autoFocus placeholder={tipo === 'Adjustment' ? 'Ej.: -1.500,00' : 'Ej.: 20.000,00'}
                        onChange={(e) => setMonto(e.target.value.replace(tipo === 'Adjustment' ? /[^\d.,-]/g : /[^\d.,]/g, ''))} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                    <label className="input-label" htmlFor="cc-fecha">Fecha de la deuda</label>
                    <input id="cc-fecha" className="input-field" type="date" value={fechaDeuda} onChange={(e) => setFechaDeuda(e.target.value)} />
                    <span className="field-hint">Cuenta para la antigüedad. Vacío = hoy.</span>
                </div>
            </div>
            <div className="form-group" style={{ margin: 0 }}>
                <label className="input-label" htmlFor="cc-nota">Motivo</label>
                <input id="cc-nota" className="input-field" value={nota} maxLength={200} onChange={(e) => setNota(e.target.value)} placeholder="Ej.: saldo de Posberry al 14/10" />
            </div>
            <div className="notice notice--warning" style={{ margin: 0 }}>Queda registrado con tu usuario y no se puede borrar: para corregirlo, cargá un ajuste en contra.</div>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
        </Modal>
    );
}

/** Desde la lista: carga el detalle (deuda abierta) y abre el cobro. */
function CobrarCargando({ customerId, onCerrar, onListo }) {
    const [d, setD] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        axios.get(`${CUENTAS}/${customerId}`).then((r) => setD(r.data), (err) => setError(mensajeDeError(err, 'No se pudo cargar la cuenta.')));
    }, [customerId]);
    if (d) return <CobrarModal detalle={d} onCerrar={onCerrar} onListo={onListo} />;
    return (
        <Modal titulo="Cobrar cuenta corriente" onCerrar={onCerrar} pie={<button type="button" className="btn btn-secondary" onClick={onCerrar}>Cerrar</button>}>
            {error ? <div className="notice notice--danger" role="alert">{error}</div> : <p className="fact-muted">Cargando…</p>}
        </Modal>
    );
}

function CobrarModal({ detalle, onCerrar, onListo }) {
    const c = detalle.cuenta;
    const [monto, setMonto] = useState(comoTexto(c.saldo));
    const [medio, setMedio] = useState('Efectivo');
    const [locales, setLocales] = useState([]);
    const [sucursal, setSucursal] = useState('');
    const [receptor, setReceptor] = useState('dni');
    const [cuit, setCuit] = useState('');
    const [condicion, setCondicion] = useState(1);
    const [razon, setRazon] = useState('');
    const [clave] = useState(nuevaClave);
    const [error, setError] = useState('');
    const [hecho, setHecho] = useState(null);
    const [cobrando, setCobrando] = useState(false);

    // Solo sucursales con una caja vigente: su PV es el que factura.
    useEffect(() => {
        axios.get(`${API}/api/pos/terminals`).then(({ data }) => {
            const porLocal = new Map();
            for (const t of data) if (t.estado !== 'Revocada' && !porLocal.has(t.branch)) porLocal.set(t.branch, t.ptoVtaCae);
            const l = [...porLocal.entries()].map(([branch, ptoVta]) => ({ branch, ptoVta }));
            setLocales(l);
            setSucursal((s) => s || l[0]?.branch || '');
        }, (err) => setError(mensajeDeError(err, 'No se pudieron cargar los locales.')));
    }, []);

    const m = aNumero(monto);
    const valido = !Number.isNaN(m) && m > 0 && m <= c.saldo;
    const dniNumerico = /^\d+$/.test(c.dni ?? '');
    const letra = receptor === 'cuit' ? CONDICIONES.find((x) => x.id === condicion)?.letra : 'B';

    // Igual que el servidor: lo más viejo primero.
    const imputa = useMemo(() => {
        if (!valido) return [];
        let resta = m;
        const r = [];
        for (const x of detalle.abierto) {
            if (resta <= 0) break;
            const usa = Math.min(resta, x.monto);
            r.push({ ...x, usa, queda: Math.round((x.monto - usa) * 100) / 100 });
            resta = Math.round((resta - usa) * 100) / 100;
        }
        return r;
    }, [valido, m, detalle.abierto]);

    const cobrar = async () => {
        if (!valido) { setError(m > c.saldo ? `Debe ${dinero(c.saldo)}: no se puede cobrar más.` : 'Cargá cuánto paga.'); return; }
        if (!sucursal) { setError('No hay un local con caja para facturar.'); return; }
        let rec = null;
        if (receptor === 'cf') rec = { docTipo: 99, docNro: 0, condicionIva: 5, nombre: null, domicilio: null };
        if (receptor === 'cuit') {
            const n = Number(cuit.replace(/\D/g, ''));
            if (String(n).length !== 11) { setError('El CUIT tiene que tener 11 números.'); return; }
            rec = { docTipo: 80, docNro: n, condicionIva: condicion, nombre: razon.trim() || null, domicilio: null };
        }
        setCobrando(true);
        setError('');
        try {
            const { data } = await axios.post(`${CUENTAS}/${c.customerId}/cobros`, { clave, monto: Math.round(m * 100) / 100, medio, sucursal, receptor: rec });
            setHecho(data);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo cobrar. Si ARCA no respondió, reintentá: no se duplica.'));
        } finally {
            setCobrando(false);
        }
    };

    if (hecho) {
        return (
            <Modal titulo="Cobro registrado" onCerrar={onListo} pie={<button type="button" className="btn btn-primary" onClick={onListo}>Listo</button>}>
                <div className="fact-summary">
                    <strong>{hecho.tipo} {hecho.numero}</strong> por {dinero(hecho.total)} con CAE. La cuenta de {c.nombre} baja a {dinero(Math.max(0, c.saldo - hecho.total))}.
                </div>
                <p className="fact-note" style={{ margin: 0 }}>Para imprimirla, buscala en la caja o en Comprobantes.</p>
            </Modal>
        );
    }

    return (
        <Modal titulo={`Cobrar cuenta corriente · ${c.nombre}`} subtitulo={`Debe ${dinero(c.saldo)}. Se hace la factura por lo que paga.`}
            onCerrar={onCerrar} ocupado={cobrando} onSubmit={cobrar}
            pie={<>
                <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={cobrando}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={cobrando || !valido || !sucursal}>{cobrando ? 'Facturando…' : 'Cobrar y facturar'}</button>
            </>}>
            <div className="fact-form">
                <div className="form-group" style={{ margin: 0 }}>
                    <label className="input-label" htmlFor="cc-paga">Cuánto paga</label>
                    <input id="cc-paga" className="input-field" inputMode="decimal" value={monto} autoFocus onFocus={(e) => e.target.select()}
                        onChange={(e) => setMonto(e.target.value.replace(/[^\d.,]/g, ''))} />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                    <label className="input-label" htmlFor="cc-medio">Medio de pago</label>
                    <select id="cc-medio" className="input-field" value={medio} onChange={(e) => setMedio(e.target.value)}>
                        {MEDIOS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                    <label className="input-label" htmlFor="cc-local">Local que factura</label>
                    <select id="cc-local" className="input-field" value={sucursal} onChange={(e) => setSucursal(e.target.value)}>
                        {locales.length === 0 && <option value="">Sin cajas dadas de alta</option>}
                        {locales.map((l) => <option key={l.branch} value={l.branch}>{l.branch} · PV {pv(l.ptoVta)}</option>)}
                    </select>
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                    <label className="input-label" htmlFor="cc-rec">Comprobante</label>
                    <select id="cc-rec" className="input-field" value={receptor} onChange={(e) => setReceptor(e.target.value)}>
                        {dniNumerico && <option value="dni">Factura B · DNI {formatearDni(c.dni)}</option>}
                        <option value="cf">Factura B · consumidor final</option>
                        <option value="cuit">Con CUIT (A o B según IVA)</option>
                    </select>
                </div>
                {receptor === 'cuit' && (
                    <>
                        <div className="form-group" style={{ margin: 0 }}>
                            <label className="input-label" htmlFor="cc-cuit">CUIT</label>
                            <input id="cc-cuit" className="input-field" inputMode="numeric" value={cuit} placeholder="30-12345678-9" onChange={(e) => setCuit(e.target.value.replace(/[^\d-]/g, ''))} />
                        </div>
                        <div className="form-group" style={{ margin: 0 }}>
                            <label className="input-label" htmlFor="cc-cond">Condición de IVA</label>
                            <select id="cc-cond" className="input-field" value={condicion} onChange={(e) => setCondicion(Number(e.target.value))}>
                                {CONDICIONES.map((x) => <option key={x.id} value={x.id}>{x.nombre} (Factura {x.letra})</option>)}
                            </select>
                        </div>
                        <div className="form-group fact-form__full" style={{ margin: 0 }}>
                            <label className="input-label" htmlFor="cc-razon">Nombre o razón social</label>
                            <input id="cc-razon" className="input-field" value={razon} maxLength={200} onChange={(e) => setRazon(e.target.value)} />
                        </div>
                    </>
                )}
            </div>
            {imputa.length > 0 && (
                <div className="fact-imputa">
                    <strong>Cómo se imputa (lo más viejo primero)</strong>
                    {imputa.map((x, i) => (
                        <div key={i} className="fact-imputa__renglon">
                            <span>{x.numero ?? 'Saldo inicial'} · {fecha(x.fecha)}</span>
                            <span className={x.queda === 0 ? 'fact-exito' : ''}>{dinero(x.usa)} · {x.queda === 0 ? 'cancela' : `quedan ${dinero(x.queda)}`}</span>
                        </div>
                    ))}
                    <div className="fact-imputa__renglon"><span>Debe después del cobro</span><strong>{dinero(Math.round((c.saldo - m) * 100) / 100)}</strong></div>
                </div>
            )}
            <p className="fact-note" style={{ margin: 0 }}>
                Factura {letra} por {valido ? dinero(m) : '—'} con CAE de ARCA: un renglón «Cobranza cuenta corriente» por alícuota de lo que cancela.
                Si ARCA no responde, no se cobra: reintentá (no se duplica).
            </p>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
        </Modal>
    );
}
