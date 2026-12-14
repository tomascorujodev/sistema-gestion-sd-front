import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { Search, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import LoyaltyCustomerModal from '../components/LoyaltyCustomerModal';
import { useAuth } from '../context/AuthContext';
import { API, mensajeDeError, fecha, fechaHora } from '../facturacion';
import { VENTAS, PERIODOS_CLIENTE, dinero, numero, conSigno, enlaceFila, etiquetaTipo, TIPOS_PUNTOS } from '../ventas';
import { ChipMedio, ChipPuntos } from './Sales';
import { CustomerAccountDetail } from './CustomerAccounts';
import '../Facturacion.css';

const formatearDni = (dni = '') => dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const CONDICIONES = { 1: 'Responsable Inscripto', 4: 'Exento', 5: 'Consumidor final', 6: 'Monotributo', 13: 'Monotributo social' };

function Tarjeta({ titulo, valor, detalle, tono }) {
    return (
        <div className="fact-stat">
            <span className="fact-stat__titulo">{titulo}</span>
            <strong className={`fact-stat__valor ${tono === 'peligro' ? 'fact-peligro' : tono === 'exito' ? 'fact-exito' : ''}`}>{valor}</strong>
            {detalle && <span className="fact-sub">{detalle}</span>}
        </div>
    );
}

/**
 * Ficha del cliente (Facturación v2, F3): datos, KPIs de 12 meses, compras, puntos enlazados a cada
 * venta y cuenta corriente. Figma: "Panel · Ventas y clientes · Ficha del cliente".
 */
export default function CustomerProfile() {
    const { id } = useParams();
    const { user } = useAuth();
    const isAdmin = user?.role === 'Admin';
    const [buscar, setBuscar] = useSearchParams();
    const pestana = buscar.get('pestana') ?? 'compras';
    const [f, setF] = useState(null);
    const [cliente, setCliente] = useState(null);
    const [error, setError] = useState('');
    const [modal, setModal] = useState(null);
    const [recargas, setRecargas] = useState(0);
    const recargar = () => setRecargas((n) => n + 1);

    useEffect(() => {
        let vigente = true;
        Promise.all([axios.get(`${VENTAS}/clientes/${id}/ficha`), axios.get(`${API}/api/loyalty/customers/${id}`)]).then(
            ([a, b]) => { if (vigente) { setF(a.data); setCliente(b.data); setError(''); } },
            (err) => { if (vigente) setError(mensajeDeError(err, 'No se pudo cargar el cliente.')); });
        return () => { vigente = false; };
    }, [id, recargas]);

    if (!f) {
        return (
            <div className="container fact">
                <PageHeader breadcrumb={[{ label: 'Clientes', to: '/fidelizacion/clientes' }, { label: '…' }]} title="Cliente" />
                {error ? <div className="notice notice--danger" role="alert">{error}</div> : <p className="fact-muted">Cargando…</p>}
            </div>
        );
    }

    const documento = f.dni ? `DNI ${formatearDni(f.dni)}` : f.cuit ? `CUIT ${f.cuit}` : 'Sin documento';
    const condicion = cliente?.ivaCondition ? CONDICIONES[cliente.ivaCondition] ?? null : 'Consumidor final';
    const frecuente = f.compras >= 6;
    const cuenta = f.cuenta;
    const cambiar = (p) => setBuscar(p === 'compras' ? {} : { pestana: p }, { replace: true });
    const pestanas = [['compras', `Compras · ${numero(f.compras)}`], ['puntos', 'Puntos'], ['cuenta', 'Cuenta corriente'], ['datos', 'Datos']];

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Clientes', to: '/fidelizacion/clientes' }, { label: f.nombre }]}
                title={<>{f.nombre} {frecuente && <span className="badge badge--brand ventas-titulo-chip">Cliente frecuente</span>}</>}
                subtitle={[documento, condicion, f.telefono && `Tel. ${f.telefono}`, `cliente desde ${new Date(f.creadoEn).getFullYear()}`,
                    f.sucursalFrecuente && `compra más en ${f.sucursalFrecuente}`].filter(Boolean).join(' · ')}
                actions={
                    <div className="fact-actions">
                        <button className="btn btn-secondary" onClick={() => setModal('editar')} disabled={!cliente}>Editar datos</button>
                        {isAdmin && <button className="btn btn-secondary" onClick={() => setModal('puntos')}>Ajustar puntos</button>}
                    </div>
                }
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
            {f.soloSucursal && <div className="notice notice--info">Ves las compras de tu local; los puntos y la cuenta corriente son de todos los locales.</div>}

            <div className="fact-stats ventas-stats--5">
                <Tarjeta titulo="Comprado (12 meses)" valor={dinero(f.comprado)} detalle={`${numero(f.compras)} ${f.compras === 1 ? 'compra' : 'compras'}`} />
                <Tarjeta titulo="Ticket promedio" valor={dinero(f.ticketPromedio)} detalle={`${numero(f.notasCredito)} ${f.notasCredito === 1 ? 'nota de crédito' : 'notas de crédito'}`} />
                <Tarjeta titulo="Última compra" valor={f.ultimaCompra ? fecha(f.ultimaCompra.fecha) : '—'}
                    detalle={f.ultimaCompra ? [f.ultimaCompra.branch, f.ultimaCompra.caja].filter(Boolean).join(' · ') : 'Sin compras'} />
                <Tarjeta titulo="Puntos" valor={numero(f.puntos)} tono={f.puntos > 0 ? 'exito' : null} detalle="saldo disponible" />
                <Tarjeta titulo="Cuenta corriente"
                    valor={!cuenta ? '—' : cuenta.saldo > 0 ? dinero(cuenta.saldo) : cuenta.saldo < 0 ? `${dinero(-cuenta.saldo)} a favor` : 'Al día'}
                    tono={cuenta?.saldo > 0 ? 'peligro' : cuenta ? 'exito' : null}
                    detalle={!cuenta ? 'Sin cuenta' : `${cuenta.habilitada ? 'Habilitada' : 'Deshabilitada'}${cuenta.limite > 0 ? ` · límite ${dinero(cuenta.limite)}` : ''}`} />
            </div>

            <div className="tabs-container" role="tablist">
                {pestanas.map(([k, t]) => (
                    <button key={k} role="tab" aria-selected={pestana === k} className={`tab-button${pestana === k ? ' active' : ''}`} onClick={() => cambiar(k)}>{t}</button>
                ))}
            </div>
            <div className="ventas-pestana">
                {pestana === 'compras' && <Compras id={id} />}
                {pestana === 'puntos' && <Puntos id={id} recargas={recargas} />}
                {pestana === 'cuenta' && (isAdmin
                    ? <CustomerAccountDetail customerId={id} embebido />
                    : <p className="fact-muted">{!cuenta ? 'No tiene cuenta corriente.' : `${cuenta.habilitada ? 'Cuenta habilitada' : 'Cuenta deshabilitada'} · debe ${dinero(Math.max(cuenta.saldo, 0))}${cuenta.limite > 0 ? ` · límite ${dinero(cuenta.limite)}` : ''}. Los cobros y ajustes los hace un Admin.`}</p>)}
                {pestana === 'datos' && <Datos c={cliente} />}
            </div>

            <LoyaltyCustomerModal
                isOpen={modal === 'editar'}
                customer={cliente}
                onClose={() => setModal(null)}
                onSaved={() => { setModal(null); recargar(); }}
            />
            {modal === 'puntos' && <AjustePuntos id={f.id} saldo={f.puntos} onClose={() => setModal(null)} onListo={() => { setModal(null); recargar(); }} />}
        </div>
    );
}

function Compras({ id }) {
    const [periodo, setPeriodo] = useState('365');
    const [busqueda, setBusqueda] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [d, setD] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        const t = setTimeout(() => { setQ(busqueda.trim()); setPage(1); }, 350);
        return () => clearTimeout(t);
    }, [busqueda]);

    useEffect(() => {
        let vigente = true;
        const [desde, hasta] = PERIODOS_CLIENTE.find(([k]) => k === periodo)[2]();
        axios.get(VENTAS, { params: { customerId: id, desde, hasta, q: q || undefined, page, pageSize } }).then(
            ({ data }) => { if (vigente) { setD(data); setError(''); } },
            (err) => { if (vigente) setError(mensajeDeError(err, 'No se pudieron cargar las compras.')); });
        return () => { vigente = false; };
    }, [id, periodo, q, page, pageSize]);

    return (
        <>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
            <div className="fact-filtros">
                <label className="form-group">
                    <span className="input-label">Período</span>
                    <select className="input-field" value={periodo} onChange={(e) => { setPeriodo(e.target.value); setPage(1); }}>
                        {PERIODOS_CLIENTE.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select>
                </label>
                <label className="form-group fact-buscar">
                    <span className="input-label">Buscar</span>
                    <span className="fact-buscar__campo">
                        <Search size={16} />
                        <input className="input-field" placeholder="Producto comprado o número" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                    </span>
                </label>
            </div>
            <div className="table-container">
                <table className="data-table fact-table">
                    <thead><tr><th>Fecha</th><th>Comprobante</th><th>Local</th><th>Artículos</th><th>Medio</th><th style={{ textAlign: 'right' }}>Total</th><th>Puntos</th></tr></thead>
                    <tbody>
                        {!d && !error && <tr><td colSpan={7} className="fact-muted">Cargando…</td></tr>}
                        {d && d.items.length === 0 && <tr><td colSpan={7} className="empty-state">Sin compras en el período.</td></tr>}
                        {d?.items.map((x) => {
                            const tipo = etiquetaTipo(x);
                            const nc = x.tipo === 'NotaCredito';
                            return (
                                <tr key={`${x.id ?? 'n'}-${x.invoiceId ?? ''}`}>
                                    <td>{fechaHora(x.fecha)}</td>
                                    <td><Link className="fact-strong fact-link" to={enlaceFila(x)}>{x.comprobante ?? 'Sin número'}</Link>{tipo && <span className="fact-sub"><span className={`badge ${tipo.badge}`}>{tipo.texto}</span></span>}</td>
                                    <td>{x.branch}<span className="fact-sub">{x.caja ?? ''}</span></td>
                                    <td>{x.articulos ?? '—'}</td>
                                    <td>{nc ? '—' : <ChipMedio fila={x} />}</td>
                                    <td style={{ textAlign: 'right' }} className={`fact-strong ${nc ? 'fact-peligro' : ''}`}>{dinero(x.total)}</td>
                                    <td><ChipPuntos canje={x.canje} ganados={x.ganados} /></td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <Pagination page={page} totalPages={d ? Math.ceil(d.total / pageSize) : 0} totalRecords={d?.total ?? 0} pageSize={pageSize}
                    onPageChange={setPage} onPageSizeChange={(n) => { setPageSize(n); setPage(1); }} />
            </div>
            {d && <p className="fact-note">Notas de crédito en rojo, restan del total comprado. Los puntos canjeados son una bonificación: no se facturan.</p>}
        </>
    );
}

function Puntos({ id, recargas }) {
    const [d, setD] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let vigente = true;
        axios.get(`${VENTAS}/clientes/${id}/puntos`).then(
            ({ data }) => { if (vigente) { setD(data); setError(''); } },
            (err) => { if (vigente) setError(mensajeDeError(err, 'No se pudieron cargar los puntos.')); });
        return () => { vigente = false; };
    }, [id, recargas]);

    if (!d) return error ? <div className="notice notice--danger" role="alert">{error}</div> : <p className="fact-muted">Cargando…</p>;

    return (
        <>
            <div className="ventas-resumen-puntos">
                <span className="badge badge--success">Ganados 12 meses: +{numero(d.ganados)}</span>
                <span className="badge badge--brand">Canjeados: −{numero(d.canjeados)}</span>
                <span className="badge badge--danger">Restados por NC: −{numero(d.restadosNc)}</span>
            </div>
            <div className="table-container">
                <table className="data-table fact-table">
                    <thead><tr><th>Fecha</th><th>Movimiento</th><th>Venta vinculada</th><th>Local</th><th style={{ textAlign: 'right' }}>Puntos</th><th style={{ textAlign: 'right' }}>Saldo</th></tr></thead>
                    <tbody>
                        {d.movimientos.length === 0 && <tr><td colSpan={6} className="empty-state">Sin movimientos de puntos.</td></tr>}
                        {d.movimientos.map((m) => {
                            const destino = m.saleId ? `/ventas/${m.saleId}` : m.invoiceId ? `/ventas/comprobante/${m.invoiceId}` : null;
                            return (
                                <tr key={m.id}>
                                    <td>{fechaHora(m.fecha)}</td>
                                    <td><span className="fact-strong">{TIPOS_PUNTOS[m.tipo] ?? m.tipo}</span>{m.detalle && <span className="fact-sub">{m.detalle}</span>}</td>
                                    <td>
                                        {destino ? <Link className="fact-link" to={destino}>{m.comprobante ?? 'Ver venta'}</Link> : (m.comprobante ?? <span className="fact-muted">—</span>)}
                                        {m.original && <span className="fact-sub">→ {m.original}</span>}
                                    </td>
                                    <td>{m.branch ?? '—'}</td>
                                    <td style={{ textAlign: 'right' }} className={`fact-strong ${m.puntos > 0 ? 'fact-exito' : 'fact-peligro'}`}>{conSigno(m.puntos)}</td>
                                    <td style={{ textAlign: 'right' }}>{numero(m.saldo)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            {d.movimientos.length >= 300 && <p className="fact-note">Se muestran los últimos 300 movimientos.</p>}
        </>
    );
}

function Datos({ c }) {
    if (!c) return <p className="fact-muted">Cargando…</p>;
    const campos = [
        ['Nombre', `${c.firstName} ${c.lastName}`], ['DNI', c.dni ? formatearDni(c.dni) : '—'], ['CUIT', c.cuit ?? '—'],
        ['Condición de IVA', c.ivaCondition ? CONDICIONES[c.ivaCondition] ?? c.ivaCondition : 'Consumidor final'],
        ['Email', c.email ? `${c.email}${c.emailVerifiedAt ? ' (verificado)' : ' (sin verificar)'}` : '—'], ['Teléfono', c.phone ?? '—'],
        ['Nacimiento', c.birthDate ? c.birthDate.split('-').reverse().join('/') : '—'], ['Dirección', c.address ?? '—'],
        ['Tipo de cliente', c.customerType ?? '—'], ['Alta', fecha(c.createdAt)],
        ...(c.legacyPosberryCode ? [['Código Posberry', c.legacyPosberryCode]] : []),
    ];
    return (
        <dl className="fact-fields ventas-datos">
            {campos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
    );
}

/** Ajuste manual de puntos (Admin), con motivo. */
function AjustePuntos({ id, saldo, onClose, onListo }) {
    const [clave] = useState(() => crypto.randomUUID());
    const [puntos, setPuntos] = useState('');
    const [motivo, setMotivo] = useState('');
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState('');
    const n = Number.parseInt(puntos, 10) || 0;

    async function guardar() {
        setEnviando(true);
        setError('');
        try {
            await axios.post(`${API}/api/loyalty/adjustments`, { customerId: id, points: n, reason: motivo.trim(), idempotencyKey: clave });
            onListo();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo ajustar.'));
            setEnviando(false);
        }
    }

    return (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Ajustar puntos">
            <div className="modal-content">
                <div className="modal-header">
                    <h2>Ajustar puntos</h2>
                    <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><X /></button>
                </div>
                <div className="modal-body">
                    <label className="form-group">
                        <span className="input-label">Puntos (negativo para restar)</span>
                        <input className="input-field" inputMode="numeric" value={puntos} onChange={(e) => setPuntos(e.target.value.replace(/[^\d-]/g, ''))} placeholder="Ej.: 500 o -200" />
                    </label>
                    <label className="form-group">
                        <span className="input-label">Motivo</span>
                        <input className="input-field" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                    </label>
                    <div className="fact-summary">Saldo: {numero(saldo)} → <strong>{numero(saldo + n)}</strong></div>
                    {error && <div className="notice notice--danger" role="alert">{error}</div>}
                    <div className="fact-actions">
                        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
                        <button className="btn btn-primary" disabled={enviando || n === 0 || !motivo.trim() || saldo + n < 0} onClick={guardar}>{enviando ? 'Guardando…' : 'Ajustar'}</button>
                    </div>
                </div>
            </div>
        </div>
    );
}
