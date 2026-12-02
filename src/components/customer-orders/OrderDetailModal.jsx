import { Package, Store, Pencil } from 'lucide-react';
import { formatMoney, esEnvio, direccion, formatCantidad } from './orderUtils';

const etiqueta = { display: 'block', color: '#6b7280', fontSize: '0.875rem', marginBottom: '0.25rem' };
const valor = { margin: 0, fontWeight: 500, color: '#111827' };

function Campo({ titulo, children }) {
    return (
        <div>
            <strong style={etiqueta}>{titulo}</strong>
            {children}
        </div>
    );
}

export default function OrderDetailModal({ order, statusColor, onClose, onEdit }) {
    const envio = esEnvio(order);

    return (
        <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: '640px', padding: '0' }}>
                <div className="modal-header">
                    <h2>Pedido #{order.id}</h2>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                        <button className="btn btn-secondary" onClick={onEdit}>
                            <Pencil size={14} style={{ marginRight: '0.4rem' }} /> Editar
                        </button>
                        <button onClick={onClose} className="close-btn">×</button>
                    </div>
                </div>
                <div className="order-details" style={{ padding: '1.5rem 2rem 2rem', maxHeight: '75vh', overflowY: 'auto' }}>
                    {/* Entrega: lo primero que mira el que prepara el pedido */}
                    <div style={{
                        display: 'flex', gap: '0.75rem', alignItems: 'flex-start', padding: '0.875rem 1rem', borderRadius: '0.5rem', marginBottom: '1.5rem',
                        background: envio ? '#eff6ff' : '#f0fdf4', border: `1px solid ${envio ? '#bfdbfe' : '#bbf7d0'}`,
                    }}>
                        {envio ? <Package size={22} color="#1d4ed8" /> : <Store size={22} color="#15803d" />}
                        <div>
                            <div style={{ fontWeight: 700, color: envio ? '#1e40af' : '#166534' }}>
                                {envio ? 'Envío a domicilio' : `Retiro en ${order.branch || 'sucursal (sin asignar)'}`}
                            </div>
                            {envio && (
                                <div style={{ color: '#1f2937', marginTop: '0.2rem' }}>
                                    {direccion(order)}
                                    {order.shippingCost > 0 && <span style={{ color: '#4b5563' }}> · Envío {formatMoney(order.shippingCost)}</span>}
                                </div>
                            )}
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.25rem 1.5rem', marginBottom: '1.5rem' }}>
                        <Campo titulo="Cliente"><p style={valor}>{order.customerName}</p></Campo>
                        <Campo titulo="Teléfono"><p style={valor}>{order.phone}</p></Campo>
                        {order.email && <Campo titulo="Email"><p style={valor}>{order.email}</p></Campo>}
                        {order.dniOrCuit && <Campo titulo="DNI / CUIT"><p style={valor}>{order.dniOrCuit}</p></Campo>}
                        <Campo titulo="Monto"><p style={{ ...valor, fontWeight: 600 }}>{formatMoney(order.amount)}</p></Campo>
                        <Campo titulo="Producto"><p style={valor}>{order.product}</p></Campo>
                        <Campo titulo="Fecha"><p style={valor}>{new Date(order.orderDate).toLocaleString('es-AR')}</p></Campo>
                        {envio && <Campo titulo="Sucursal"><p style={valor}>{order.branch || '-'}</p></Campo>}
                        <Campo titulo="Encargado"><p style={valor}>{order.employeeInCharge?.name || 'Sin asignar'}</p></Campo>
                        <Campo titulo="Canal de Venta"><p style={valor}>{order.salesChannel}</p></Campo>
                        <Campo titulo="Modo de Pago"><p style={valor}>{order.paymentMode}</p></Campo>
                        <Campo titulo="Estado de Pago">
                            <span className={`status-badge ${order.isPaid ? 'received' : 'pending'}`} style={{ display: 'inline-block', marginTop: '0.25rem' }}>
                                {order.isPaid ? 'Pagado' : 'Pendiente'}
                            </span>
                        </Campo>
                        <Campo titulo="Estado del Pedido">
                            <span style={{ padding: '0.25rem 0.75rem', borderRadius: '9999px', backgroundColor: statusColor, color: 'white', fontWeight: 600, fontSize: '0.875rem', display: 'inline-block', marginTop: '0.25rem' }}>
                                {order.status}
                            </span>
                        </Campo>
                    </div>

                    {order.items?.length > 0 && (
                        <div style={{ marginBottom: '1.5rem' }}>
                            <strong style={{ display: 'block', color: '#374151', marginBottom: '0.5rem' }}>Productos</strong>
                            <table className="data-table" style={{ fontSize: '0.875rem' }}>
                                <thead>
                                    <tr><th>Producto</th><th style={{ textAlign: 'right' }}>Cant.</th><th style={{ textAlign: 'right' }}>Precio</th><th style={{ textAlign: 'right' }}>Subtotal</th></tr>
                                </thead>
                                <tbody>
                                    {order.items.map(i => (
                                        <tr key={i.id ?? i.productId}>
                                            <td>{i.name} <small style={{ color: '#6b7280' }}>{i.sku}</small></td>
                                            <td style={{ textAlign: 'right' }}>{formatCantidad(i.quantity, i.name)}</td>
                                            <td style={{ textAlign: 'right' }}>{formatMoney(i.unitPrice)}</td>
                                            <td style={{ textAlign: 'right' }}>{formatMoney(i.unitPrice * i.quantity)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {order.notes && (
                        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', padding: '1rem', borderRadius: '0.5rem', marginBottom: '1.5rem' }}>
                            <strong style={{ display: 'block', color: '#92400e', marginBottom: '0.25rem' }}>Notas del cliente</strong>
                            <p style={{ whiteSpace: 'pre-wrap', margin: 0, color: '#78350f' }}>{order.notes}</p>
                        </div>
                    )}

                    <div style={{ backgroundColor: '#f9fafb', padding: '1.5rem', borderRadius: '0.5rem' }}>
                        <strong style={{ display: 'block', color: '#374151', marginBottom: '0.5rem' }}>Descripción</strong>
                        <p style={{ whiteSpace: 'pre-wrap', margin: 0, color: '#4b5563', lineHeight: '1.5' }}>
                            {order.description || 'Sin descripción'}
                        </p>
                    </div>

                    {order.updatedAt && (
                        <p style={{ color: '#6b7280', fontSize: '0.8rem', marginTop: '1rem', marginBottom: 0 }}>
                            Editado{order.updatedBy ? ` por ${order.updatedBy}` : ''} el {new Date(order.updatedAt.endsWith('Z') ? order.updatedAt : order.updatedAt + 'Z').toLocaleString('es-AR')}
                        </p>
                    )}
                </div>
            </div>
        </div>
    );
}
