import { useEffect, useState } from 'react';
import axios from 'axios';
import { RotateCcw, Trash2, Package, Store } from 'lucide-react';
import { formatMoney, DIAS_PAPELERA } from './orderUtils';

const API = import.meta.env.VITE_API_URL;

function diasRestantes(purgeAt) {
    const ms = new Date(purgeAt) - new Date();
    return Math.max(0, Math.ceil(ms / 86_400_000));
}

/**
 * Papelera de pedidos. Restaurar: cualquiera. Borrar ahora / vaciar: solo Admin.
 * Los pedidos se borran solos a los 7 días.
 */
export default function TrashModal({ isAdmin, onClose, onRestored, showToast }) {
    const [pedidos, setPedidos] = useState(null);
    const [confirmar, setConfirmar] = useState(null); // { tipo: 'uno', pedido } | { tipo: 'todos' }

    const cargar = async () => {
        try {
            const { data } = await axios.get(`${API}/api/customerorders/trash`);
            setPedidos(data);
        } catch {
            setPedidos([]);
            showToast('No se pudo cargar la papelera.', 'error');
        }
    };

    useEffect(() => { cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const restaurar = async (p) => {
        try {
            await axios.post(`${API}/api/customerorders/${p.id}/restore`);
            setPedidos(prev => prev.filter(x => x.id !== p.id));
            onRestored();
            showToast(`Pedido #${p.id} restaurado`);
        } catch {
            showToast('No se pudo restaurar el pedido.', 'error');
        }
    };

    const borrarDefinitivo = async () => {
        try {
            if (confirmar.tipo === 'todos') {
                await axios.delete(`${API}/api/customerorders/trash`);
                setPedidos([]);
                showToast('Papelera vaciada');
            } else {
                await axios.delete(`${API}/api/customerorders/${confirmar.pedido.id}/permanent`);
                setPedidos(prev => prev.filter(x => x.id !== confirmar.pedido.id));
                showToast(`Pedido #${confirmar.pedido.id} borrado definitivamente`);
            }
        } catch {
            showToast('No se pudo borrar. Solo un administrador puede hacerlo.', 'error');
        } finally {
            setConfirmar(null);
        }
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: '900px', padding: 0 }}>
                <div className="modal-header">
                    <h2>Papelera de pedidos</h2>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        {isAdmin && pedidos?.length > 0 && (
                            <button className="btn btn-danger" onClick={() => setConfirmar({ tipo: 'todos' })}>
                                <Trash2 size={14} style={{ marginRight: '0.4rem' }} /> Vaciar papelera
                            </button>
                        )}
                        <button onClick={onClose} className="close-btn">×</button>
                    </div>
                </div>
                <div style={{ padding: '1rem 1.5rem 1.5rem', maxHeight: '70vh', overflowY: 'auto' }}>
                    <p style={{ color: '#6b7280', fontSize: '0.875rem', marginTop: 0 }}>
                        Los pedidos eliminados quedan acá {DIAS_PAPELERA} días y después se borran definitivamente.
                    </p>
                    {pedidos === null ? (
                        <p>Cargando…</p>
                    ) : pedidos.length === 0 ? (
                        <p style={{ textAlign: 'center', color: '#6b7280', padding: '2rem 0' }}>La papelera está vacía.</p>
                    ) : (
                        <div className="table-container">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>#</th>
                                        <th>Cliente</th>
                                        <th>Producto</th>
                                        <th>Monto</th>
                                        <th>Estado</th>
                                        <th>Eliminado</th>
                                        <th>Se borra en</th>
                                        <th>Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pedidos.map(p => {
                                        const dias = diasRestantes(p.purgeAt);
                                        return (
                                            <tr key={p.id}>
                                                <td>{p.id}</td>
                                                <td>
                                                    {p.customerName}
                                                    <div style={{ fontSize: '0.75rem', color: '#6b7280', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                                                        {p.deliveryMethod === 'envio' ? <><Package size={12} /> Envío</> : <><Store size={12} /> Retiro</>}
                                                        {p.branch ? ` · ${p.branch}` : ''}
                                                    </div>
                                                </td>
                                                <td>{p.product}</td>
                                                <td>{formatMoney(p.amount)}</td>
                                                <td>{p.status}</td>
                                                <td>
                                                    {new Date(p.deletedAt).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}
                                                    {p.deletedBy && <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>por {p.deletedBy}</div>}
                                                </td>
                                                <td style={{ color: dias <= 1 ? '#b91c1c' : '#374151', fontWeight: dias <= 1 ? 600 : 400 }}>
                                                    {dias === 0 ? 'hoy' : dias === 1 ? '1 día' : `${dias} días`}
                                                </td>
                                                <td>
                                                    <div className="action-buttons">
                                                        <button className="icon-btn" title="Restaurar" onClick={() => restaurar(p)} style={{ color: '#059669' }}>
                                                            <RotateCcw size={16} />
                                                        </button>
                                                        {isAdmin && (
                                                            <button className="icon-btn" title="Borrar definitivamente" onClick={() => setConfirmar({ tipo: 'uno', pedido: p })} style={{ color: '#ef4444' }}>
                                                                <Trash2 size={16} />
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>

            {confirmar && (
                <div className="modal-overlay" style={{ zIndex: 3000 }}>
                    <div className="modal-content" style={{ maxWidth: '420px' }}>
                        <div className="modal-header">
                            <h2>Borrar definitivamente</h2>
                            <button onClick={() => setConfirmar(null)} className="close-btn">×</button>
                        </div>
                        <div className="modal-body" style={{ padding: '1.5rem', textAlign: 'center' }}>
                            <p style={{ color: '#4b5563', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                                {confirmar.tipo === 'todos'
                                    ? `¿Borrar definitivamente los ${pedidos.length} pedidos de la papelera?`
                                    : `¿Borrar definitivamente el pedido #${confirmar.pedido.id} de ${confirmar.pedido.customerName}?`}
                                <br /><strong>Esta acción no se puede deshacer.</strong>
                            </p>
                            <div style={{ display: 'flex', gap: '1rem' }}>
                                <button className="btn btn-secondary" style={{ width: '100%' }} onClick={() => setConfirmar(null)}>Cancelar</button>
                                <button className="btn btn-danger btn-block" onClick={borrarDefinitivo}>Borrar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
