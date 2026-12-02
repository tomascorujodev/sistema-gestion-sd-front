import { useState } from 'react';
import { ShoppingCart, Pencil, Trash2, Check, X, RotateCcw } from 'lucide-react';

const ESTADOS_SUGERENCIA = ['Pendiente', 'Conseguido', 'Descartado'];

const colorEstado = {
    Pendiente: '#f59e0b',
    Conseguido: '#10b981',
    Descartado: '#9ca3af',
};

const fecha = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });

/**
 * Sugerencias / rebotes: productos que un cliente pidió y no tenemos.
 * La lista la maneja la página (para el contador de la pestaña).
 */
export default function SuggestionsTab({ suggestions, onNew, onConvert, onEdit, onStatus, onDelete }) {
    const [filtro, setFiltro] = useState('Pendiente');
    const [borrar, setBorrar] = useState(null);

    const visibles = suggestions.filter(s => filtro === 'all' || s.status === filtro);

    return (
        <>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, color: 'var(--color-text-secondary)', marginRight: '0.5rem' }}>Estado:</span>
                {[...ESTADOS_SUGERENCIA.map(e => [e, e]), ['all', 'Todas']].map(([valor, texto]) => (
                    <button key={valor} className={`btn ${filtro === valor ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setFiltro(valor)}>
                        {texto}
                    </button>
                ))}
                <button className="btn btn-secondary" style={{ marginLeft: 'auto' }} onClick={onNew}>Nueva sugerencia</button>
            </div>

            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Cliente</th>
                            <th>Producto pedido</th>
                            <th>Cant.</th>
                            <th>Sucursal</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {visibles.length === 0 && (
                            <tr><td colSpan="7" style={{ textAlign: 'center', color: 'var(--color-text-tertiary)', padding: '2rem' }}>
                                No hay sugerencias {filtro !== 'all' ? `en estado ${filtro}` : ''}.
                            </td></tr>
                        )}
                        {visibles.map(s => (
                            <tr key={s.id}>
                                <td style={{ whiteSpace: 'nowrap' }}>{fecha(s.createdAt)}</td>
                                <td>
                                    <div style={{ fontWeight: 500 }}>{s.customerName}</div>
                                    {s.phone && <div style={{ fontSize: '0.8rem', color: 'var(--color-text-tertiary)' }}>{s.phone}</div>}
                                </td>
                                <td style={{ maxWidth: '320px' }}>
                                    <div style={{ fontWeight: 500, overflowWrap: 'anywhere' }}>{s.productText}</div>
                                    {s.notes && <div style={{ fontSize: '0.8rem', color: 'var(--color-text-tertiary)', overflowWrap: 'anywhere' }}>{s.notes}</div>}
                                </td>
                                <td>{s.quantity ?? '—'}</td>
                                <td>{s.branch || '—'}</td>
                                <td>
                                    <span style={{ color: colorEstado[s.status] ?? '#6b7280', fontWeight: 600 }}>{s.status}</span>
                                    {s.convertedOrderId && <div style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>Pedido #{s.convertedOrderId}</div>}
                                </td>
                                <td>
                                    <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                                        {s.status === 'Pendiente' && (
                                            <button className="btn btn-primary" style={{ padding: '0.25rem 0.6rem', fontSize: '0.8rem' }} title="Pasar a pedido" onClick={() => onConvert(s)}>
                                                <ShoppingCart size={14} style={{ marginRight: '0.3rem' }} /> Pasar a pedido
                                            </button>
                                        )}
                                        {s.status === 'Pendiente' ? (
                                            <>
                                                <button className="icon-btn" title="Marcar conseguido" onClick={() => onStatus(s, 'Conseguido')}><Check size={16} /></button>
                                                <button className="icon-btn" title="Descartar" onClick={() => onStatus(s, 'Descartado')}><X size={16} /></button>
                                            </>
                                        ) : (
                                            <button className="icon-btn" title="Volver a pendiente" onClick={() => onStatus(s, 'Pendiente')}><RotateCcw size={16} /></button>
                                        )}
                                        <button className="icon-btn" title="Editar" onClick={() => onEdit(s)}><Pencil size={16} /></button>
                                        <button className="icon-btn" title="Borrar" style={{ color: 'var(--color-text-danger)' }} onClick={() => setBorrar(s)}><Trash2 size={16} /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {borrar && (
                <div className="modal-overlay">
                    <div className="modal-content modal-content--confirm">
                        <div className="modal-header">
                            <h2>Borrar sugerencia</h2>
                            <button onClick={() => setBorrar(null)} className="close-btn" aria-label="Cerrar">×</button>
                        </div>
                        <div className="modal-body">
                            <p style={{ marginTop: 0 }}>¿Borrar la sugerencia de <strong>{borrar.customerName}</strong> ({borrar.productText})? No se puede deshacer.</p>
                            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
                                <button className="btn btn-secondary" onClick={() => setBorrar(null)}>Cancelar</button>
                                <button className="btn btn-danger" onClick={async () => { await onDelete(borrar); setBorrar(null); }}>Borrar</button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
