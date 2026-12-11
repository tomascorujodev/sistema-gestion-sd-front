import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { AlertTriangle, Store, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { API, mensajeDeError, fecha, fechaHora, horaDe } from '../facturacion';
import '../Facturacion.css';

const TURNOS = `${API}/api/cash-sessions`;

const pesos = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dinero = (n) => (n == null ? '—' : `$ ${pesos.format(n)}`);

const ESTADOS = {
    Open: { texto: 'Abierto', badge: 'badge--warning' },
    Closed: { texto: 'Pendiente de retiro', badge: 'badge--danger' },
    Withdrawn: { texto: 'Retirado', badge: '' },
    Verified: { texto: 'Controlado', badge: 'badge--success' },
};

const MEDIOS = { Efectivo: 'Efectivo', Debito: 'Débito', Credito: 'Crédito', QrMp: 'QR / MP', Transferencia: 'Transferencia', CuentaDni: 'Cuenta DNI' };
const MOVIMIENTOS = { Expense: 'Gasto', Withdrawal: 'Retiro a caja fuerte', Deposit: 'Ingreso' };

/** Fecha local de hoy menos n días, "2026-12-11". */
const dia = (n = 0) => {
    const d = new Date(Date.now() - n * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function Diferencia({ valor, cerrado = true }) {
    if (!cerrado) return <span className="fact-muted">—</span>;
    if (valor === 0) return <span className="badge badge--success">Cuadra</span>;
    return <span className={`badge ${valor < 0 ? 'badge--danger' : 'badge--warning'}`}>{valor < 0 ? 'Falta' : 'Sobra'} {dinero(Math.abs(valor))}</span>;
}

/**
 * Cierres de los turnos de caja (docs/facturacion/F5). La caja abre el turno con un fondo,
 * registra gastos y retiros, y cierra con un conteo ciego por medio de pago. Acá se ve lo
 * esperado contra lo contado y se marca el retiro del efectivo y el control.
 */
export default function CashSessions() {
    const [turnos, setTurnos] = useState([]);
    const [filtro, setFiltro] = useState({ branch: '', desde: dia(7), hasta: dia(0), estado: '' });
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');
    const [detalle, setDetalle] = useState(null);

    const cargar = useCallback(async () => {
        setCargando(true);
        try {
            const params = Object.fromEntries(Object.entries(filtro).filter(([, v]) => v));
            const r = await axios.get(TURNOS, { params });
            setTurnos(r.data);
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar los cierres.'));
        } finally {
            setCargando(false);
        }
    }, [filtro]);

    useEffect(() => { cargar(); }, [cargar]);

    const sucursales = useMemo(() => [...new Set(turnos.map((t) => t.branch))].sort(), [turnos]);
    const pendientes = turnos.filter((t) => t.estado === 'Closed');
    const aRetirar = pendientes.reduce((s, t) => s + (t.retiro ?? 0), 0);

    async function abrir(id) {
        try {
            const r = await axios.get(`${TURNOS}/${id}`);
            setDetalle(r.data);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo abrir el cierre.'));
        }
    }

    return (
        <div className="container fact">
            <PageHeader title="Cierres de caja" subtitle="Turnos de las cajas nuevas: lo esperado contra lo contado, por medio de pago." />

            {pendientes.length > 0 && (
                <div className="notice notice--warning">
                    {pendientes.length === 1 ? 'Hay 1 cierre pendiente de retiro' : `Hay ${pendientes.length} cierres pendientes de retiro`} · {dinero(aRetirar)} en efectivo para retirar.
                </div>
            )}
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            <div className="fact-filtros">
                <label className="form-group">
                    <span className="input-label">Sucursal</span>
                    <select className="input-field" value={filtro.branch} onChange={(e) => setFiltro({ ...filtro, branch: e.target.value })}>
                        <option value="">Todas</option>
                        {[...new Set([...sucursales, filtro.branch].filter(Boolean))].map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                </label>
                <label className="form-group">
                    <span className="input-label">Desde</span>
                    <input type="date" className="input-field" value={filtro.desde} onChange={(e) => setFiltro({ ...filtro, desde: e.target.value })} />
                </label>
                <label className="form-group">
                    <span className="input-label">Hasta</span>
                    <input type="date" className="input-field" value={filtro.hasta} onChange={(e) => setFiltro({ ...filtro, hasta: e.target.value })} />
                </label>
                <label className="form-group">
                    <span className="input-label">Estado</span>
                    <select className="input-field" value={filtro.estado} onChange={(e) => setFiltro({ ...filtro, estado: e.target.value })}>
                        <option value="">Todos</option>
                        {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.texto}</option>)}
                    </select>
                </label>
            </div>

            <div className="table-container">
                <table className="data-table fact-table">
                    <thead>
                        <tr>
                            <th>Turno</th>
                            <th>Caja</th>
                            <th>Ventas</th>
                            <th>Fondo</th>
                            <th>Diferencia</th>
                            <th>A retirar</th>
                            <th>Estado</th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {cargando && <tr><td colSpan={8} className="fact-muted">Cargando…</td></tr>}
                        {!cargando && turnos.length === 0 && (
                            <tr><td colSpan={8} className="empty-state">No hay turnos en esas fechas.</td></tr>
                        )}
                        {!cargando && turnos.map((t) => {
                            const e = ESTADOS[t.estado] ?? { texto: t.estado, badge: '' };
                            const cerrado = t.estado !== 'Open' && !t.cerradoAutomatico;
                            return (
                                <tr key={t.id}>
                                    <td>
                                        <span className="fact-strong">{fecha(t.abiertoEn)} · {t.turno}</span>
                                        <span className="fact-sub">{horaDe(t.abiertoEn)} {t.abiertoPor}{t.cerradoEn && ` → ${horaDe(t.cerradoEn)} ${t.cerradoPor ?? ''}`}</span>
                                    </td>
                                    <td><span className="fact-strong">{t.caja}</span><span className="fact-sub"><Store size={12} /> {t.branch}</span></td>
                                    <td><span className="fact-strong">{dinero(t.totalVentas)}</span><span className="fact-sub">{t.ventas} {t.ventas === 1 ? 'venta' : 'ventas'}</span></td>
                                    <td>{dinero(t.fondo)}</td>
                                    <td>{t.cerradoAutomatico ? <span className="badge badge--danger">Sin conteo</span> : <Diferencia valor={t.diferencia} cerrado={cerrado} />}</td>
                                    <td>{cerrado ? dinero(t.retiro) : '—'}</td>
                                    <td><span className={`badge ${e.badge}`}>{e.texto}</span></td>
                                    <td><div className="fact-actions"><button className="btn btn-ghost btn-sm" onClick={() => abrir(t.id)}>Ver</button></div></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {detalle && <Detalle d={detalle} onCerrar={() => setDetalle(null)} onCambio={async () => { await abrir(detalle.turno.id); await cargar(); }} />}
        </div>
    );
}

function Detalle({ d, onCerrar, onCambio }) {
    const t = d.turno;
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const cerrado = t.estado !== 'Open';

    async function marcar(estado) {
        setGuardando(true);
        setError('');
        try {
            await axios.put(`${TURNOS}/${t.id}/estado`, { estado });
            await onCambio();
        } catch (err) {
            setError(mensajeDeError(err));
        } finally {
            setGuardando(false);
        }
    }

    let billetes = null;
    try { billetes = d.billetes ? Object.entries(JSON.parse(d.billetes)).sort(([a], [b]) => (a === 'monedas') - (b === 'monedas') || Number(b) - Number(a)) : null; } catch { billetes = null; }

    return (
        <div className="modal-overlay" onClick={() => !guardando && onCerrar()}>
            <div className="modal-content fact-cierre" role="dialog" aria-modal="true" aria-labelledby="cierre-title" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div>
                        <h2 id="cierre-title" className="modal-title">{t.caja} · {fecha(t.abiertoEn)} · {t.turno}</h2>
                        <p className="modal-subtitle">{t.branch} · abrió {t.abiertoPor} {fechaHora(t.abiertoEn)}{t.cerradoEn && ` · cerró ${t.cerradoPor ?? ''} ${fechaHora(t.cerradoEn)}`}</p>
                    </div>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar"><X /></button>
                </div>
                <div className="modal-body">
                    {t.cerradoAutomatico && <div className="notice notice--danger"><AlertTriangle size={16} /> Se cerró solo porque la caja abrió otro turno sin cerrar este: no hay conteo.</div>}
                    {d.cambioDespuesDelCierre && <div className="notice notice--warning"><AlertTriangle size={16} /> Llegaron ventas de contingencia después del cierre: lo esperado cambió. La diferencia de abajo ya las incluye.</div>}
                    {d.ventasSinMedios > 0 && <div className="notice notice--warning"><AlertTriangle size={16} /> {d.ventasSinMedios} ventas ({dinero(d.totalSinMedios)}) llegaron sin el detalle de pago: no están repartidas por medio.</div>}
                    {error && <div className="notice notice--danger" role="alert">{error}</div>}

                    <table className="data-table fact-table">
                        <thead><tr><th>Medio</th><th>Esperado</th><th>Contado</th><th>Diferencia</th></tr></thead>
                        <tbody>
                            {d.medios.map((m) => (
                                <tr key={m.medio}>
                                    <td className="fact-strong">{MEDIOS[m.medio] ?? m.medio}</td>
                                    <td>{dinero(m.esperadoAhora)}{m.esperadoAhora !== m.esperadoAlCerrar && <span className="fact-sub">al cerrar: {dinero(m.esperadoAlCerrar)}</span>}</td>
                                    <td>{cerrado && !t.cerradoAutomatico ? dinero(m.contado) : '—'}</td>
                                    <td><Diferencia valor={m.diferencia} cerrado={cerrado && !t.cerradoAutomatico} /></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <div className="fact-cierre__grid">
                        <dl className="fact-fields">
                            <dt>Fondo inicial</dt><dd>{dinero(t.fondo)}</dd>
                            <dt>+ Ventas en efectivo</dt><dd>{dinero(d.ventasEfectivo)}</dd>
                            <dt>+ Ingresos</dt><dd>{dinero(d.ingresos)}</dd>
                            <dt>− Gastos</dt><dd>{dinero(d.gastos)}</dd>
                            <dt>− Retiros a caja fuerte</dt><dd>{dinero(d.retiros)}</dd>
                            <dt>Queda de fondo</dt><dd>{dinero(t.fondoQueQueda)}</dd>
                            <dt>A retirar</dt><dd className="fact-strong">{dinero(t.retiro)}</dd>
                            <dt>Ventas</dt><dd>{t.ventas} · {dinero(t.totalVentas)}</dd>
                        </dl>
                        {billetes && billetes.length > 0 && (
                            <table className="data-table fact-table">
                                <thead><tr><th>Billetes</th><th>Cantidad</th><th>Importe</th></tr></thead>
                                <tbody>
                                    {billetes.map(([den, cant]) => (
                                        <tr key={den}>
                                            <td>{den === 'monedas' ? 'Monedas' : `$ ${Number(den).toLocaleString('es-AR')}`}</td>
                                            <td>{den === 'monedas' ? '—' : cant}</td>
                                            <td>{dinero(den === 'monedas' ? cant : cant * Number(den))}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>

                    <h3 className="fact-scope__title">Movimientos</h3>
                    {d.movimientos.length === 0 ? <p className="fact-muted">Sin gastos, retiros ni ingresos.</p> : (
                        <table className="data-table fact-table">
                            <thead><tr><th>Hora</th><th>Tipo</th><th>Detalle</th><th>Quién</th><th>Monto</th></tr></thead>
                            <tbody>
                                {d.movimientos.map((m) => (
                                    <tr key={m.id}>
                                        <td>{horaDe(m.momento)}</td>
                                        <td>{MOVIMIENTOS[m.tipo] ?? m.tipo}</td>
                                        <td>{[m.categoria, m.nota].filter(Boolean).join(' · ') || '—'}</td>
                                        <td>{m.usuario ?? '—'}</td>
                                        <td className="fact-strong">{m.tipo === 'Deposit' ? '+' : '−'}{dinero(m.monto)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                    {d.nota && <p className="fact-note">Nota del cajero: {d.nota}</p>}
                    {t.retiradoEn && <p className="fact-note">Retirado por {t.retiradoPor} el {fechaHora(t.retiradoEn)}.</p>}
                    {t.controladoEn && <p className="fact-note">Controlado por {t.controladoPor} el {fechaHora(t.controladoEn)}.</p>}
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={guardando}>Cerrar</button>
                    {t.estado === 'Closed' && <button type="button" className="btn btn-secondary" onClick={() => marcar('Withdrawn')} disabled={guardando}>Marcar retirado</button>}
                    {(t.estado === 'Closed' || t.estado === 'Withdrawn') && <button type="button" className="btn btn-primary" onClick={() => marcar('Verified')} disabled={guardando}>Marcar controlado</button>}
                </div>
            </div>
        </div>
    );
}
