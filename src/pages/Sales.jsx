import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Download, Info, Search } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { mensajeDeError, fecha, horaDe } from '../facturacion';
import { VENTAS, PERIODOS, MEDIOS, dinero, numero, conSigno, medio, descargarCsv, enlaceFila, etiquetaTipo } from '../ventas';
import '../Facturacion.css';

function Tarjeta({ titulo, valor, detalle, children }) {
    return (
        <div className="fact-stat">
            <span className="fact-stat__titulo">{titulo}</span>
            <strong className="fact-stat__valor">{valor}</strong>
            {detalle && <span className="fact-sub">{detalle}</span>}
            {children}
        </div>
    );
}

/** Chip de puntos de una fila: "−2.000 / +486" (canje en rojo, ganados en verde). */
export function ChipPuntos({ canje, ganados }) {
    if (!canje && !ganados) return <span className="fact-muted">—</span>;
    return (
        <span className="ventas-puntos">
            {canje !== 0 && <span className={canje < 0 ? 'fact-peligro' : 'fact-exito'}>{conSigno(canje)}</span>}
            {canje !== 0 && ganados !== 0 && <span className="fact-muted"> / </span>}
            {ganados !== 0 && <span className={ganados > 0 ? 'fact-exito' : 'fact-peligro'}>{conSigno(ganados)}</span>}
        </span>
    );
}

/** Medio principal de una fila ("Efectivo", "Débito + 1", "Cuenta corriente"). */
export function ChipMedio({ fila }) {
    if (fila.tipo === 'ACuenta') return <span className="badge badge--info">Cuenta corriente</span>;
    if (fila.tipo === 'Canje') return <span className="badge badge--brand">Puntos</span>;
    const pagos = fila.pagos.filter((p) => p.medio !== 'Puntos');
    if (pagos.length === 0) return <span className="fact-muted">—</span>;
    const principal = [...pagos].sort((a, b) => b.monto - a.monto)[0];
    return <span className="badge">{medio(principal.medio)}{pagos.length > 1 ? ` + ${pagos.length - 1}` : ''}</span>;
}

/** Texto de las tarjetas de medios: "Débito 28 % · QR / MP 18 % · otros 13 %". */
function restoMedios(medios) {
    const resto = medios.slice(1);
    if (resto.length === 0) return 'Único medio';
    const dos = resto.slice(0, 2).map((m) => `${medio(m.medio)} ${m.porcentaje} %`);
    const otros = resto.slice(2).reduce((s, m) => s + m.porcentaje, 0);
    return [...dos, ...(otros > 0 ? [`otros ${otros} %`] : [])].join(' · ');
}

const VISTAS = [['todas', 'Todas'], ['cuenta', 'A cuenta corriente'], ['canje', 'Con canje de puntos']];

/**
 * Ventas de las cajas nuevas (Facturación v2, F3). Figma: "Panel · Ventas y clientes · Ventas".
 * El operador ve solo su local; las tarjetas resumen todo lo filtrado.
 */
export default function Sales() {
    const [periodo, setPeriodo] = useState('hoy');
    const [rango, setRango] = useState(PERIODOS[0][2]());
    const [branch, setBranch] = useState('');
    const [medioFiltro, setMedioFiltro] = useState('');
    const [vista, setVista] = useState('todas');
    const [busqueda, setBusqueda] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [d, setD] = useState(null);
    const [cargando, setCargando] = useState(true);
    const [exportando, setExportando] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const t = setTimeout(() => { setQ(busqueda.trim()); setPage(1); }, 350);
        return () => clearTimeout(t);
    }, [busqueda]);

    const params = useCallback((extra = {}) => Object.fromEntries(Object.entries({
        desde: rango[0], hasta: rango[1], branch, q, medio: medioFiltro, vista: vista === 'todas' ? '' : vista, ...extra,
    }).filter(([, v]) => v !== '' && v != null)), [rango, branch, q, medioFiltro, vista]);

    useEffect(() => {
        let vigente = true;
        setCargando(true);
        axios.get(VENTAS, { params: params({ page, pageSize }) }).then(
            ({ data }) => { if (vigente) { setD(data); setError(''); } },
            (err) => { if (vigente) setError(mensajeDeError(err, 'No se pudieron cargar las ventas.')); },
        ).finally(() => { if (vigente) setCargando(false); });
        return () => { vigente = false; };
    }, [params, page, pageSize]);

    const elegirPeriodo = (k) => {
        setPeriodo(k);
        const p = PERIODOS.find(([c]) => c === k);
        if (p) setRango(p[2]());
        setPage(1);
    };

    async function exportar() {
        setExportando(true);
        try {
            const { data } = await axios.get(VENTAS, { params: params({ page: 1, pageSize: 5000 }) });
            descargarCsv(`ventas-${rango[0]}-a-${rango[1]}.csv`, [
                ['Fecha', (f) => fecha(f.fecha)], ['Hora', (f) => horaDe(f.fecha)], ['Tipo', (f) => etiquetaTipo(f)?.texto ?? 'Venta'],
                ['Comprobante', (f) => f.comprobante], ['Cliente', (f) => f.cliente], ['Documento', (f) => f.documento],
                ['Local', (f) => f.branch], ['Caja', (f) => f.caja], ['Cajero', (f) => f.usuario], ['Total', (f) => f.total],
                ['Medios', (f) => f.pagos.map((p) => `${medio(p.medio)} ${p.monto}`).join(' + ')],
                ['Puntos canjeados', (f) => f.canje], ['Puntos ganados', (f) => f.ganados], ['Artículos', (f) => f.articulos],
            ], data.items);
            if (data.total > data.items.length) setError(`Se exportaron las primeras ${numero(data.items.length)} de ${numero(data.total)}: achicá el período.`);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo exportar.'));
        } finally {
            setExportando(false);
        }
    }

    const r = d?.resumen;
    const fija = d?.sucursalFija;
    const principal = r?.medios[0];
    const nombrePeriodo = PERIODOS.find(([k]) => k === periodo)?.[1].toLowerCase() ?? 'en el período';

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Ventas' }, { label: 'Todas las ventas' }]}
                title="Ventas"
                subtitle="Lo vendido en las cajas: facturas, tickets a cuenta, canjes y notas de crédito."
                actions={<button className="btn btn-secondary" onClick={exportar} disabled={exportando || !d?.total}><Download size={16} /> {exportando ? 'Exportando…' : 'Exportar a Excel'}</button>}
            />

            {fija != null && (
                <div className="notice notice--info"><Info size={16} /> Vista de operador: ves las ventas, comprobantes y clientes de tu local. Notas de crédito, ajustes y configuración los hace un Admin.</div>
            )}
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            <div className="fact-stats fact-stats--4">
                <Tarjeta titulo={`Vendido ${periodo === 'hoy' ? 'hoy' : nombrePeriodo}`} valor={r ? dinero(r.vendido) : '—'}
                    detalle={r && `${numero(r.ventas)} ${r.ventas === 1 ? 'venta' : 'ventas'} · ${numero(r.notasCredito)} ${r.notasCredito === 1 ? 'nota de crédito' : 'notas de crédito'}`} />
                <Tarjeta titulo="Ticket promedio" valor={r ? dinero(r.ticketPromedio) : '—'} detalle={r && `${r.conCliente} % con cliente identificado`} />
                <Tarjeta titulo="Medios de pago" valor={principal ? `${medio(principal.medio)} ${principal.porcentaje} %` : '—'}
                    detalle={principal ? restoMedios(r.medios) : 'Sin cobros'} />
                <Tarjeta titulo={`Puntos ${periodo === 'hoy' ? 'hoy' : nombrePeriodo}`}
                    valor={r ? <><span className="fact-exito">+{numero(r.puntosGanados)}</span> / <span className="fact-peligro">−{numero(r.puntosCanjeados)}</span></> : '—'}
                    detalle="ganados / canjeados (no se facturan)" />
            </div>

            <div className="fact-filtros">
                <label className="form-group fact-buscar">
                    <span className="input-label">Buscar</span>
                    <span className="fact-buscar__campo">
                        <Search size={16} />
                        <input className="input-field" placeholder="Número, cliente, DNI o CUIT" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                    </span>
                </label>
                <label className="form-group">
                    <span className="input-label">Período</span>
                    <select className="input-field" value={periodo} onChange={(e) => elegirPeriodo(e.target.value)}>
                        {PERIODOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                        <option value="otro">Elegir fechas…</option>
                    </select>
                </label>
                {periodo === 'otro' && (
                    <>
                        <label className="form-group">
                            <span className="input-label">Desde</span>
                            <input type="date" className="input-field" value={rango[0]} onChange={(e) => { setRango([e.target.value, rango[1]]); setPage(1); }} />
                        </label>
                        <label className="form-group">
                            <span className="input-label">Hasta</span>
                            <input type="date" className="input-field" value={rango[1]} onChange={(e) => { setRango([rango[0], e.target.value]); setPage(1); }} />
                        </label>
                    </>
                )}
                <label className="form-group">
                    <span className="input-label">Local</span>
                    {fija != null ? (
                        <select className="input-field" disabled value=""><option value="">{fija} (tu local)</option></select>
                    ) : (
                        <select className="input-field" value={branch} onChange={(e) => { setBranch(e.target.value); setPage(1); }}>
                            <option value="">Todos los locales</option>
                            {(d?.sucursales ?? []).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                    )}
                </label>
                <label className="form-group">
                    <span className="input-label">Medio</span>
                    <select className="input-field" value={medioFiltro} onChange={(e) => { setMedioFiltro(e.target.value); setPage(1); }}>
                        <option value="">Todos los medios</option>
                        {Object.entries(MEDIOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select>
                </label>
            </div>

            <div className="table-container">
                <div className="tabs-container" role="tablist">
                    {VISTAS.map(([k, t]) => (
                        <button key={k} role="tab" aria-selected={vista === k} className={`tab-button${vista === k ? ' active' : ''}`} onClick={() => { setVista(k); setPage(1); }}>
                            {t}{k !== 'todas' && r && <span className="tab-count">{k === 'cuenta' ? r.aCuenta : r.conCanje}</span>}
                        </button>
                    ))}
                </div>
                <table className="data-table fact-table">
                    <thead>
                        <tr><th>Hora</th><th>Venta</th><th>Cliente</th><th>Local y caja</th><th style={{ textAlign: 'right' }}>Total</th><th>Medio</th><th>Puntos</th></tr>
                    </thead>
                    <tbody>
                        {cargando && !d && <tr><td colSpan={7} className="fact-muted">Cargando…</td></tr>}
                        {d && d.items.length === 0 && <tr><td colSpan={7} className="empty-state">No hay ventas con esos filtros.</td></tr>}
                        {d?.items.map((f) => {
                            const tipo = etiquetaTipo(f);
                            const nc = f.tipo === 'NotaCredito';
                            return (
                                <tr key={`${f.id ?? 'n'}-${f.invoiceId ?? ''}`}>
                                    <td>{horaDe(f.fecha)}{periodo !== 'hoy' && <span className="fact-sub">{fecha(f.fecha)}</span>}</td>
                                    <td>
                                        <Link className="fact-strong fact-link" to={enlaceFila(f)}>{f.comprobante ?? 'Sin número'}</Link>
                                        <span className="fact-sub">
                                            {tipo && <span className={`badge ${tipo.badge}`}>{tipo.texto}</span>} {nc && f.original ? `de ${f.original}` : f.articulos}
                                        </span>
                                    </td>
                                    <td>
                                        {f.customerId ? <Link className="fact-strong fact-link" to={`/clientes/${f.customerId}`}>{f.cliente}</Link> : <span className="fact-strong">{f.cliente}</span>}
                                        {f.documento && <span className="fact-sub">{f.documento}</span>}
                                    </td>
                                    <td>{f.branch}<span className="fact-sub">{f.caja ?? '—'}{f.usuario ? ` · ${f.usuario}` : ''}</span></td>
                                    <td style={{ textAlign: 'right' }} className={`fact-strong ${nc ? 'fact-peligro' : ''}`}>{dinero(f.total)}</td>
                                    <td>{nc ? <span className="fact-muted">—</span> : <ChipMedio fila={f} />}</td>
                                    <td><ChipPuntos canje={f.canje} ganados={f.ganados} /></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <Pagination
                    page={page}
                    totalPages={d ? Math.ceil(d.total / pageSize) : 0}
                    totalRecords={d?.total ?? 0}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
                />
            </div>
        </div>
    );
}
