import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ConfirmationModal from '../components/ConfirmationModal';
import MontoInput from '../components/MontoInput';
import { API, mensajeDeError } from '../facturacion';
import { pesos, fechaCorta } from '../acreedores';
import { hoy } from '../fechas';
import '../Facturacion.css';
import '../Acreedores.css';

const URL = `${API}/api/proyectados`;
const BADGES = { Pendiente: 'badge--warning', Pagado: 'badge--success', Facturado: '' };

/**
 * Pagos proyectados. Los carga el contador o los genera cada pedido a proveedor; el del
 * pedido se cierra solo cuando se carga su factura (la deuda pasa a Acreedores pendientes).
 */
export default function Proyectados() {
    const [datos, setDatos] = useState(null);
    const [estado, setEstado] = useState('pendientes');
    const [error, setError] = useState('');
    const [edicion, setEdicion] = useState(null); // null | {} (nuevo) | proyectado
    const [aBorrar, setABorrar] = useState(null);

    const cargar = useCallback(async () => {
        try {
            const { data } = await axios.get(URL, { params: { estado } });
            setDatos(data);
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar los proyectados.'));
        }
    }, [estado]);

    useEffect(() => { cargar(); }, [cargar]);

    const accion = async (pedido) => {
        try {
            await pedido();
            await cargar();
        } catch (err) {
            setError(mensajeDeError(err));
        }
    };
    const pagado = (p, valor) => accion(() => axios.put(`${URL}/${p.id}/pagado`, String(valor), { headers: { 'Content-Type': 'application/json' } }));
    const borrar = async () => {
        const { id } = aBorrar;
        setABorrar(null);
        await accion(() => axios.delete(`${URL}/${id}`));
    };

    const r = datos?.resumen;
    return (
        <div className="container fact">
            <ConfirmationModal isOpen={!!aBorrar} onClose={() => setABorrar(null)} onConfirm={borrar} title="Eliminar proyectado"
                message={`¿Eliminar "${aBorrar?.concepto}"?`} confirmText="Eliminar" isDestructive />
            <PageHeader
                title="Proyectados"
                subtitle="Pagos que se vienen: los que cargás y los que generan los pedidos a proveedores."
                actions={<button type="button" className="btn btn-primary" onClick={() => setEdicion({})}><Plus /> Nuevo proyectado</button>}
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            {r && (
                <div className="fact-stats">
                    <div className="fact-stat">
                        <span className="fact-stat__titulo">Total pendiente</span>
                        <span className="fact-stat__valor">{pesos(r.total)}</span>
                        {r.sinMonto > 0 && <span className="fact-muted">{r.sinMonto === 1 ? 'Hay 1 pedido sin precios: no suma' : `Hay ${r.sinMonto} pedidos sin precios: no suman`}</span>}
                    </div>
                    <div className="fact-stat">
                        <span className="fact-stat__titulo">Vencido</span>
                        <span className={`fact-stat__valor ${r.vencido > 0 ? 'fact-peligro' : ''}`}>{pesos(r.vencido)}</span>
                    </div>
                    <div className="fact-stat">
                        <span className="fact-stat__titulo">Próximos 7 días</span>
                        <span className="fact-stat__valor">{pesos(r.proximos7)}</span>
                    </div>
                </div>
            )}

            <div className="fact-filtros">
                <label className="form-group">
                    <span className="input-label">Mostrar</span>
                    <select className="input-field" value={estado} onChange={(e) => setEstado(e.target.value)}>
                        <option value="pendientes">Pendientes</option>
                        <option value="cumplidos">Pagados y facturados</option>
                        <option value="todos">Todos</option>
                    </select>
                </label>
            </div>

            <div className="table-container">
                <table className="data-table fact-table">
                    <thead><tr><th>Vence</th><th>Concepto</th><th>Sucursal</th><th>Monto</th><th>Estado</th><th /></tr></thead>
                    <tbody>
                        {!datos && !error && <tr><td colSpan={6} className="fact-muted">Cargando…</td></tr>}
                        {datos?.items.length === 0 && <tr><td colSpan={6} className="empty-state">No hay pagos proyectados.</td></tr>}
                        {datos?.items.map((p) => {
                            const pendiente = p.estado === 'Pendiente';
                            const vencido = pendiente && p.vence.slice(0, 10) < hoy();
                            return (
                                <tr key={p.id}>
                                    <td className={vencido ? 'fact-peligro' : ''}>{fechaCorta(p.vence)}{vencido && <span className="fact-sub fact-peligro">Vencido</span>}</td>
                                    <td>
                                        <span className="fact-strong">{p.pedidoId ? `Pedido #${p.pedidoId}` : p.concepto}{p.proveedor && ` · ${p.proveedor}`}</span>
                                        {p.pedidoId && pendiente && <span className="fact-sub">{p.pedidoEstado} · monto estimado</span>}
                                        {p.factura && <span className="fact-sub">Factura {p.factura}: sigue en Acreedores pendientes</span>}
                                        {p.notas && <span className="fact-sub">{p.notas}</span>}
                                    </td>
                                    <td>{p.sucursal ?? '—'}</td>
                                    <td className="fact-strong">{p.monto > 0 ? pesos(p.monto) : 'Sin precio'}</td>
                                    <td><span className={`badge ${BADGES[p.estado] ?? ''}`}>{p.estado}</span></td>
                                    <td>
                                        <div className="fact-actions">
                                            {pendiente && <button type="button" className="btn btn-secondary btn-sm" onClick={() => pagado(p, true)}><Check /> Pagado</button>}
                                            {pendiente && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdicion(p)} aria-label="Editar" title="Editar"><Pencil /></button>}
                                            {pendiente && !p.pedidoId && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setABorrar(p)} aria-label="Eliminar" title="Eliminar"><Trash2 /></button>}
                                            {p.estado === 'Pagado' && <button type="button" className="btn btn-ghost btn-sm" onClick={() => pagado(p, false)}><RotateCcw /> Volver a pendiente</button>}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
            <p className="fact-note">Marcar un pago como Pagado no descuenta de la Caja Grande: el egreso se registra aparte.</p>

            {edicion && <ProyectadoModal p={edicion} onCerrar={() => setEdicion(null)} onGuardado={() => { setEdicion(null); cargar(); }} />}
        </div>
    );
}

function ProyectadoModal({ p, onCerrar, onGuardado }) {
    const dePedido = !!p.pedidoId;
    const [f, setF] = useState({
        concepto: p.concepto ?? '', monto: p.monto ?? null, vence: p.vence?.slice(0, 10) ?? '',
        supplierId: p.supplierId ?? '', sucursal: p.sucursal ?? '', notas: p.notas ?? '',
    });
    const [proveedores, setProveedores] = useState([]);
    const [sucursales, setSucursales] = useState([]);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (dePedido) return;
        Promise.all([axios.get(`${API}/api/suppliers`), axios.get(`${API}/api/store-branches`)])
            .then(([a, b]) => { setProveedores([...a.data].sort((x, y) => x.name.localeCompare(y.name))); setSucursales(b.data); })
            .catch((err) => setError(mensajeDeError(err, 'No se pudieron cargar las listas.')));
    }, [dePedido]);

    const guardar = async (e) => {
        e.preventDefault();
        setGuardando(true);
        setError('');
        const datos = { ...f, monto: f.monto ?? 0, supplierId: f.supplierId ? Number(f.supplierId) : null };
        try {
            await (p.id ? axios.put(`${URL}/${p.id}`, datos) : axios.post(URL, datos));
            onGuardado();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo guardar.'));
            setGuardando(false);
        }
    };

    return (
        <div className="modal-overlay">
            <form className="modal-content" style={{ maxWidth: '600px' }} role="dialog" aria-modal="true" aria-labelledby="proy-title" onSubmit={guardar}>
                <div className="modal-header">
                    <h2 id="proy-title" className="modal-title">{dePedido ? `Pedido #${p.pedidoId} · ${p.proveedor}` : p.id ? 'Editar proyectado' : 'Nuevo proyectado'}</h2>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar" disabled={guardando}><X /></button>
                </div>
                <div className="modal-body">
                    {error && <div className="notice notice--danger" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}
                    {dePedido && <p className="fact-muted">El monto ({p.monto > 0 ? pesos(p.monto) : 'sin precio'}) sale del pedido. Acá podés cambiar la fecha y las notas.</p>}
                    <div className="fact-form">
                        {!dePedido && (
                            <>
                                <label className="form-group fact-form__full">
                                    <span className="input-label">Concepto *</span>
                                    <input className="input-field" value={f.concepto} maxLength={200} required autoFocus placeholder="Ej.: Alquiler enero"
                                        onChange={(e) => setF({ ...f, concepto: e.target.value })} />
                                </label>
                                <div className="form-group fact-form__full">
                                    <span className="input-label">Monto *</span>
                                    <MontoInput value={f.monto} onChange={(v) => setF((x) => ({ ...x, monto: v }))} ariaLabel="Monto" />
                                </div>
                            </>
                        )}
                        <label className={`form-group ${dePedido ? 'fact-form__full' : ''}`}>
                            <span className="input-label">Vence *</span>
                            <input type="date" className="input-field" value={f.vence} required onChange={(e) => setF({ ...f, vence: e.target.value })} />
                        </label>
                        {!dePedido && (
                            <>
                                <label className="form-group">
                                    <span className="input-label">Sucursal</span>
                                    <select className="input-field" value={f.sucursal} onChange={(e) => setF({ ...f, sucursal: e.target.value })}>
                                        <option value="">Todas</option>
                                        {sucursales.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}
                                    </select>
                                </label>
                                <label className="form-group fact-form__full">
                                    <span className="input-label">Proveedor</span>
                                    <select className="input-field" value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })}>
                                        <option value="">Ninguno</option>
                                        {proveedores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                </label>
                            </>
                        )}
                        <label className="form-group fact-form__full">
                            <span className="input-label">Notas</span>
                            <textarea className="input-field" rows="2" maxLength={500} value={f.notas} onChange={(e) => setF({ ...f, notas: e.target.value })} />
                        </label>
                    </div>
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={guardando}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" disabled={guardando}>Guardar</button>
                </div>
            </form>
        </div>
    );
}
