import { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Trash2, Eye, Package, DollarSign, CheckCircle, Check, Store, X, Pencil } from 'lucide-react';
import '../Products.css';
import { useAuth } from '../context/AuthContext';
import OrderFormModal from '../components/customer-orders/OrderFormModal';
import OrderDetailModal from '../components/customer-orders/OrderDetailModal';
import TrashModal from '../components/customer-orders/TrashModal';
import SuggestionsTab from '../components/customer-orders/SuggestionsTab';
import { ESTADOS_BORRABLES, DIAS_PAPELERA, esEnvio, formatMoney } from '../components/customer-orders/orderUtils';

// Estados que se pueden filtrar. "Esperando pago" y "Pago vencido" los pone la tienda web (Openpay), no se eligen a mano.
const ESTADOS_FILTRO = ['Pendiente', 'En Preparación', 'Listo', 'Entregado', 'Cancelado', 'Esperando pago', 'Pago vencido'];
const ESTADOS_PAGO_WEB = ['Esperando pago', 'Pago vencido'];

export default function CustomerOrders() {
    const { user } = useAuth();
    const [orders, setOrders] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [availableBranches, setAvailableBranches] = useState([]); // NEW
    const [loading, setLoading] = useState(true);
    // null: cerrado · { order: null }: alta · { order }: edición
    // · { order: null, suggestion }: editar sugerencia · { order: null, fromSuggestion }: pasar a pedido
    const [formModal, setFormModal] = useState(null);
    const [tab, setTab] = useState('pedidos'); // pedidos | sugerencias
    const [suggestions, setSuggestions] = useState([]);
    const pendientes = suggestions.filter(s => s.status === 'Pendiente').length;
    const [trashOpen, setTrashOpen] = useState(false);
    const isAdmin = user?.role === 'Admin';
    const [filterStatus, setFilterStatus] = useState('all');
    const [filterShipping, setFilterShipping] = useState('all');
    const [filterBranch, setFilterBranch] = useState('all');

    const [viewModal, setViewModal] = useState({ show: false, order: null });
    const [paymentModal, setPaymentModal] = useState({
        show: false,
        order: null,
        paymentMethod: 'Efectivo',
        status: 'idle', // idle, loading, error
        message: ''
    });
    const [successModal, setSuccessModal] = useState({ show: false, message: '' });
    const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

    useEffect(() => {
        fetchOrders();
        fetchEmployees();
        fetchSuggestions();
    }, []);

    // Sucursales para el filtro: se derivan de los pedidos (no del endpoint
    // /api/users/branches, que es Admin-only y daba 403 a operadores).
    useEffect(() => {
        const fromOrders = orders.map(o => o.branch).filter(Boolean);
        setAvailableBranches(Array.from(new Set(['Sucursal Tucumán', 'Sucursal Independencia', ...fromOrders])));
    }, [orders]);

    const showToast = (message, type = 'success') => {
        setToast({ show: true, message, type });
        setTimeout(() => setToast({ show: false, message: '', type: 'success' }), 4000);
    };

    const fetchOrders = async () => {
        try {
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/customerorders`);
            setOrders(response.data);
            setLoading(false);
        } catch (err) {
            setLoading(false);
        }
    };

    const fetchEmployees = async () => {
        try {
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/employees`);
            setEmployees(response.data);
        } catch (err) {
            console.error(err);
        }
    };

    const fetchSuggestions = async () => {
        try {
            const { data } = await axios.get(`${import.meta.env.VITE_API_URL}/api/productsuggestions`);
            setSuggestions(data);
        } catch (err) {
            console.error(err);
        }
    };

    const handleSuggestionSaved = (s, editada) => {
        setSuggestions(prev => editada ? prev.map(x => x.id === s.id ? s : x) : [s, ...prev]);
        setFormModal(null);
        setTab('sugerencias');
        showToast(editada ? 'Sugerencia actualizada' : 'Sugerencia guardada');
    };

    const handleSuggestionStatus = async (s, status) => {
        try {
            await axios.patch(`${import.meta.env.VITE_API_URL}/api/productsuggestions/${s.id}/status`, JSON.stringify(status), {
                headers: { 'Content-Type': 'application/json' }
            });
            setSuggestions(prev => prev.map(x => x.id === s.id ? { ...x, status } : x));
        } catch {
            showToast('No se pudo cambiar el estado de la sugerencia.', 'error');
        }
    };

    const handleSuggestionDelete = async (s) => {
        try {
            await axios.delete(`${import.meta.env.VITE_API_URL}/api/productsuggestions/${s.id}`);
            setSuggestions(prev => prev.filter(x => x.id !== s.id));
            showToast('Sugerencia borrada');
        } catch {
            showToast('No se pudo borrar la sugerencia.', 'error');
        }
    };

    const handleSaved = (saved, editado, desdeSugerencia) => {
        if (desdeSugerencia) {
            setSuggestions(prev => prev.map(x => x.id === desdeSugerencia.id ? { ...x, status: 'Conseguido', convertedOrderId: saved.id } : x));
        }
        // El alta devuelve el pedido sin la nav del encargado: se completa con la lista.
        const conEncargado = {
            ...saved,
            employeeInCharge: saved.employeeInCharge ?? employees.find(e => e.id === saved.employeeInChargeId) ?? null,
        };
        setOrders(prev => editado ? prev.map(o => o.id === saved.id ? conEncargado : o) : [conEncargado, ...prev]);
        if (viewModal.show && viewModal.order?.id === saved.id) setViewModal({ show: true, order: conEncargado });
        setFormModal(null);
        showToast(editado ? 'Pedido actualizado' : 'Pedido creado');
    };

    const handleStatusChange = async (id, newStatus) => {
        if (newStatus === 'Cancelado' && !window.confirm('¿Cancelar este pedido? Se anulan los puntos de fidelización que haya generado.')) return;
        try {
            await axios.put(`${import.meta.env.VITE_API_URL}/api/customerorders/${id}/status`, `"${newStatus}"`, {
                headers: { 'Content-Type': 'application/json' }
            });
            setOrders(orders.map(o => o.id === id ? { ...o, status: newStatus } : o));
            showToast('Estado actualizado correctamente');
        } catch (err) {
            showToast('Error al actualizar el estado del pedido.', 'error');
        }
    };

    const handleBranchChange = async (order, newBranch) => {
        const prevBranch = order.branch;
        // Optimista
        setOrders(prev => prev.map(o => o.id === order.id ? { ...o, branch: newBranch } : o));
        try {
            await axios.patch(`${import.meta.env.VITE_API_URL}/api/customerorders/${order.id}/branch`, { branch: newBranch });
            showToast('Sucursal actualizada');
        } catch (err) {
            setOrders(prev => prev.map(o => o.id === order.id ? { ...o, branch: prevBranch } : o));
            showToast(typeof err.response?.data === 'string' ? err.response.data : 'Error al actualizar la sucursal.', 'error');
        }
    };

    const handleViewDetails = (order) => {
        setViewModal({ show: true, order });
    };

    const handleMarkAsPaid = async () => {
        try {
            setPaymentModal(prev => ({ ...prev, status: 'loading' }));
            await axios.post(`${import.meta.env.VITE_API_URL}/api/customerorders/${paymentModal.order.id}/pay`, {
                paymentMethod: paymentModal.paymentMethod
            });

            setOrders(orders.map(o =>
                o.id === paymentModal.order.id
                    ? { ...o, isPaid: true, paymentMode: paymentModal.paymentMethod }
                    : o
            ));

            // Close confirmation modal and show success modal
            setPaymentModal({ show: false, order: null, paymentMethod: 'Efectivo', status: 'idle', message: '' });
            setSuccessModal({ show: true, message: 'El pago ha sido registrado correctamente en el sistema.' });

        } catch (err) {
            setPaymentModal(prev => ({
                ...prev,
                status: 'error',
                message: err.response?.data || 'No se pudo registrar el pago. Verifique su conexión.'
            }));
        }
    };

    const [deleteModal, setDeleteModal] = useState({ show: false, orderId: null });

    const handleDelete = (id) => {
        setDeleteModal({ show: true, orderId: id });
    };

    const confirmDelete = async () => {
        try {
            if (!deleteModal.orderId) return;
            const id = deleteModal.orderId;
            await axios.delete(`${import.meta.env.VITE_API_URL}/api/customerorders/${id}`);
            setOrders(orders.filter(o => o.id !== id));
            showToast(`Pedido #${id} movido a la papelera`);
            setDeleteModal({ show: false, orderId: null });
        } catch (err) {
            setDeleteModal({ show: false, orderId: null });
            showToast('Error al eliminar el pedido. Verifique permisos.', 'error');
        }
    };

    const puedeBorrar = (o) => isAdmin || ESTADOS_BORRABLES.includes(o.status);

    const filteredOrders = orders.filter(o => {
        const matchesStatus = filterStatus === 'all' || o.status === filterStatus;
        const matchesShipping = filterShipping === 'all'
            ? true
            : filterShipping === 'shipping' ? esEnvio(o) : !esEnvio(o);
        const matchesBranch = filterBranch === 'all' || o.branch === filterBranch;
        return matchesStatus && matchesShipping && matchesBranch;
    });

    const getStatusColor = (status) => {
        switch (status) {
            case 'Pendiente': return '#f59e0b';
            case 'En Preparación': return '#3b82f6';
            case 'Listo': return '#10b981';
            case 'Entregado': return '#6b7280';
            case 'Cancelado': return '#dc2626';
            case 'Esperando pago': return '#d97706';
            case 'Pago vencido': return '#9ca3af';
            default: return '#6b7280';
        }
    };

    if (loading) return <div className="loading-container">Loading...</div>;

    return (
        <div className="container">
            <div className="page-header">
                <h1>Pedidos de Clientes</h1>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button className="btn btn-secondary" onClick={() => setTrashOpen(true)}>
                        <Trash2 size={16} style={{ marginRight: '0.5rem' }} />
                        Papelera
                    </button>
                    <button className="btn btn-primary" onClick={() => setFormModal({ order: null })}>
                        <Plus size={16} style={{ marginRight: '0.5rem' }} />
                        Nuevo Pedido
                    </button>
                </div>
            </div>

            <div className="tabs-container">
                <button className={`tab-button ${tab === 'pedidos' ? 'active' : ''}`} onClick={() => setTab('pedidos')}>Pedidos</button>
                <button className={`tab-button ${tab === 'sugerencias' ? 'active' : ''}`} onClick={() => setTab('sugerencias')}>
                    Sugerencias / Rebotes{pendientes > 0 ? ` (${pendientes})` : ''}
                </button>
            </div>

            {tab === 'sugerencias' ? (
                <SuggestionsTab
                    suggestions={suggestions}
                    onNew={() => setFormModal({ order: null, initialMode: 'sugerencia' })}
                    onConvert={(s) => setFormModal({ order: null, fromSuggestion: s })}
                    onEdit={(s) => setFormModal({ order: null, suggestion: s })}
                    onStatus={handleSuggestionStatus}
                    onDelete={handleSuggestionDelete}
                />
            ) : (<>
            <div style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontWeight: 600, color: '#4b5563', marginRight: '0.5rem' }}>Estado:</span>
                    {[['all', 'Todos'], ...ESTADOS_FILTRO.map(e => [e, e])].map(([valor, texto]) => (
                        <button
                            key={valor}
                            className={`btn ${filterStatus === valor ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => setFilterStatus(valor)}
                        >
                            {texto}
                        </button>
                    ))}
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <span style={{ fontWeight: 600, color: '#4b5563', marginRight: '0.5rem' }}>Entrega:</span>
                    <button
                        className={`btn ${filterShipping === 'all' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setFilterShipping('all')}
                    >
                        Todos
                    </button>
                    <button
                        className={`btn ${filterShipping === 'shipping' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setFilterShipping('shipping')}
                    >
                        Con Envío
                        <Package size={14} style={{ marginLeft: '0.5rem' }} />
                    </button>
                    <button
                        className={`btn ${filterShipping === 'pickup' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setFilterShipping('pickup')}
                    >
                        Sin Envío / Retiro
                        <Store size={14} style={{ marginLeft: '0.5rem' }} />
                    </button>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center', marginTop: '1rem' }}>
                    <span style={{ fontWeight: 600, color: '#4b5563', marginRight: '0.5rem' }}>Sucursal:</span>
                    <select
                        style={{
                            padding: '0.5rem 1rem',
                            borderRadius: '0.5rem',
                            border: '1px solid #cbd5e1',
                            background: 'white',
                            color: '#334155',
                            fontWeight: 500,
                            cursor: 'pointer',
                            outline: 'none'
                        }}
                        value={filterBranch}
                        onChange={(e) => setFilterBranch(e.target.value)}
                    >
                        <option value="all">Todas las Sucursales</option>
                        {availableBranches.map((b, index) => (
                            <option key={index} value={b}>{b}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Cliente</th>
                            <th>Teléfono</th>
                            <th>Producto</th>
                            <th>Entrega</th>
                            <th>Sucursal</th>
                            <th>Encargado</th>
                            <th>Canal</th>
                            <th>Monto</th>
                            <th>Pago</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredOrders.map((order) => (
                            <tr key={order.id}>
                                <td>{new Date(order.orderDate).toLocaleDateString('es-AR')}</td>
                                <td>{order.customerName}</td>
                                <td>{order.phone}</td>
                                <td>{order.product}</td>
                                <td>
                                    {esEnvio(order) ? (
                                        <span title="Envío a domicilio" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#1d4ed8', fontSize: '0.75rem', fontWeight: 600 }}>
                                            <Package size={14} /> Envío
                                        </span>
                                    ) : (
                                        <span title="Retiro en sucursal" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#15803d', fontSize: '0.75rem', fontWeight: 600 }}>
                                            <Store size={14} /> Retiro
                                        </span>
                                    )}
                                </td>
                                <td>
                                    <select
                                        value={order.branch || ''}
                                        onChange={(e) => handleBranchChange(order, e.target.value)}
                                        style={{
                                            padding: '0.15rem 0.25rem',
                                            borderRadius: '0.25rem',
                                            border: '1px solid #cbd5e1',
                                            fontSize: '0.75rem',
                                            fontWeight: 500,
                                            background: 'white',
                                            cursor: 'pointer'
                                        }}
                                    >
                                        <option value="">Sin asignar</option>
                                        {availableBranches.map((b, i) => (
                                            <option key={i} value={b}>{b}</option>
                                        ))}
                                    </select>
                                </td>
                                <td>{order.employeeInCharge?.name || '-'}</td>
                                <td>{order.salesChannel}</td>
                                <td style={{ fontWeight: 600 }}>{formatMoney(order.amount)}</td>
                                <td>
                                    <span className={`status-badge ${order.isPaid ? 'received' : 'pending'}`}>
                                        {order.isPaid ? 'Pagado' : 'Pendiente'}
                                    </span>
                                </td>
                                <td>
                                    <select
                                        value={order.status}
                                        onChange={(e) => handleStatusChange(order.id, e.target.value)}
                                        style={{
                                            padding: '0.15rem 0.25rem',
                                            borderRadius: '0.25rem',
                                            border: `1px solid ${getStatusColor(order.status)}`,
                                            color: getStatusColor(order.status),
                                            fontWeight: 600,
                                            fontSize: '0.75rem'
                                        }}
                                    >
                                        <option value="Pendiente">Pendiente</option>
                                        <option value="En Preparación">En Preparación</option>
                                        <option value="Listo">Listo</option>
                                        <option value="Entregado">Entregado</option>
                                        <option value="Cancelado">Cancelado</option>
                                        {ESTADOS_PAGO_WEB.includes(order.status) && (
                                            <option value={order.status} disabled>{order.status}</option>
                                        )}
                                    </select>
                                </td>
                                <td>
                                    <div className="action-buttons">
                                        {!order.isPaid && (
                                            <button
                                                className="icon-btn"
                                                title="Marcar como pagado"
                                                onClick={() => setPaymentModal({ show: true, order, paymentMethod: 'Efectivo', status: 'idle', message: '' })}
                                                style={{ backgroundColor: '#10b981', color: 'white' }}
                                            >
                                                <DollarSign size={16} />
                                            </button>
                                        )}
                                        <button className="icon-btn" title="Ver detalles" onClick={() => handleViewDetails(order)}>
                                            <Eye size={16} />
                                        </button>
                                        <button className="icon-btn" title="Editar pedido" onClick={() => setFormModal({ order })}>
                                            <Pencil size={16} />
                                        </button>
                                        {puedeBorrar(order) && (
                                            <button
                                                className="icon-btn"
                                                title="Eliminar pedido"
                                                onClick={() => handleDelete(order.id)}
                                                style={{ color: '#ef4444' }}
                                            >
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            </>)}

            {deleteModal.show && (
                <div className="modal-overlay" style={{ zIndex: 3000 }}>
                    <div className="modal-content" style={{ maxWidth: '400px' }}>
                        <div className="modal-header">
                            <h2>Mover a la papelera</h2>
                            <button onClick={() => setDeleteModal({ show: false, orderId: null })} className="close-btn">×</button>
                        </div>
                        <div className="modal-body" style={{ padding: '1.5rem', textAlign: 'center' }}>
                            <div style={{ width: '64px', height: '64px', backgroundColor: '#fee2e2', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
                                <Trash2 size={32} color="#dc2626" />
                            </div>
                            <p style={{ color: '#4b5563', marginBottom: '2rem', fontSize: '1rem', lineHeight: '1.5' }}>
                                ¿Eliminar el pedido #{deleteModal.orderId}? <br />
                                Va a la <strong>papelera</strong>: se puede restaurar durante {DIAS_PAPELERA} días y después se borra definitivamente.
                            </p>
                            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
                                <button
                                    onClick={() => setDeleteModal({ show: false, orderId: null })}
                                    className="btn btn-secondary"
                                    style={{ width: '100%' }}
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={confirmDelete}
                                    className="btn btn-danger btn-block"
                                >
                                    Eliminar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {formModal && (
                <OrderFormModal
                    key={formModal.order?.id ?? formModal.suggestion?.id ?? formModal.fromSuggestion?.id ?? 'nuevo'}
                    order={formModal.order}
                    suggestion={formModal.suggestion}
                    fromSuggestion={formModal.fromSuggestion}
                    initialMode={formModal.initialMode}
                    employees={employees}
                    branches={availableBranches}
                    defaultBranch={user?.branch || ''}
                    onClose={() => setFormModal(null)}
                    onSaved={handleSaved}
                    onSuggestionSaved={handleSuggestionSaved}
                />
            )}

            {trashOpen && (
                <TrashModal
                    isAdmin={isAdmin}
                    onClose={() => setTrashOpen(false)}
                    onRestored={fetchOrders}
                    showToast={showToast}
                />
            )}

            {viewModal.show && viewModal.order && (
                <OrderDetailModal
                    order={viewModal.order}
                    statusColor={getStatusColor(viewModal.order.status)}
                    onClose={() => setViewModal({ show: false, order: null })}
                    onEdit={() => setFormModal({ order: viewModal.order })}
                />
            )}

            {paymentModal.show && paymentModal.order && (
                <div className="modal-overlay">
                    <div className="modal-content" style={{ maxWidth: '450px' }}>
                        <div className="modal-header">
                            <h2>Confirmar Pago</h2>
                            {paymentModal.status === 'idle' && (
                                <button onClick={() => setPaymentModal({ show: false, order: null, paymentMethod: 'Efectivo', status: 'idle', message: '' })} className="close-btn">×</button>
                            )}
                        </div>

                        <div className="modal-body">
                            {paymentModal.status === 'idle' && (
                                <>
                                    <div style={{ marginBottom: '1.5rem', padding: '1.25rem', backgroundColor: '#f9fafb', borderRadius: '0.75rem', border: '1px solid #e5e7eb' }}>
                                        <div style={{ fontSize: '0.75rem', color: '#6b7280', textTransform: 'uppercase', fontWeight: 600, marginBottom: '0.5rem' }}>Detalles de Cobro</div>
                                        <p style={{ margin: '0 0 0.25rem 0', fontWeight: 700, fontSize: '1.1rem', color: '#111827' }}>{paymentModal.order.product}</p>
                                        <p style={{ margin: '0 0 0.5rem 0', color: '#4b5563' }}>Cliente: {paymentModal.order.customerName}</p>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px dashed #d1d5db' }}>
                                            <span style={{ fontWeight: 600, color: '#374151' }}>Importe:</span>
                                            <span style={{ fontWeight: 800, fontSize: '1.25rem', color: '#9D3E3C' }}>${paymentModal.order.amount.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2}) || '0.00'}</span>
                                        </div>
                                    </div>

                                    <div className="form-group">
                                        <label style={{ fontWeight: 600, marginBottom: '0.5rem', display: 'block' }}>Seleccionar Método de Pago</label>
                                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                                            {['Efectivo', 'Tarjeta', 'Transferencia', 'MercadoPago'].map(method => (
                                                <button
                                                    key={method}
                                                    type="button"
                                                    onClick={() => setPaymentModal({ ...paymentModal, paymentMethod: method })}
                                                    style={{
                                                        padding: '0.75rem',
                                                        borderRadius: '0.5rem',
                                                        border: paymentModal.paymentMethod === method ? '2px solid #9D3E3C' : '1px solid #d1d5db',
                                                        backgroundColor: paymentModal.paymentMethod === method ? '#fef2f2' : 'white',
                                                        color: paymentModal.paymentMethod === method ? '#9D3E3C' : '#374151',
                                                        fontWeight: paymentModal.paymentMethod === method ? 600 : 400,
                                                        cursor: 'pointer',
                                                        transition: 'all 0.2s'
                                                    }}
                                                >
                                                    {method}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div style={{ marginTop: '1.5rem', padding: '1rem', backgroundColor: '#fffbeb', borderRadius: '0.5rem', border: '1px solid #fde68a', display: 'flex', gap: '0.75rem' }}>
                                        <span style={{ fontSize: '1.25rem' }}>⚠️</span>
                                        <p style={{ margin: 0, fontSize: '0.875rem', color: '#92400e', lineHeight: '1.5' }}>
                                            El ingreso se registrará en la cuenta de <strong>{paymentModal.paymentMethod}</strong>.
                                        </p>
                                    </div>
                                </>
                            )}

                            {paymentModal.status === 'loading' && (
                                <div style={{ padding: '3rem 0', textAlign: 'center' }}>
                                    <div style={{ border: '4px solid #f3f3f3', borderTop: '4px solid #9D3E3C', borderRadius: '50%', width: '40px', height: '40px', animation: 'spin 1s linear infinite', margin: '0 auto 1rem' }}></div>
                                    <p style={{ color: '#6b7280' }}>Registrando pago en sistema...</p>
                                </div>
                            )}

                            {paymentModal.status === 'error' && (
                                <div style={{ padding: '2rem 0', textAlign: 'center' }}>
                                    <div style={{ width: '64px', height: '64px', backgroundColor: '#fee2e2', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
                                        <div style={{ color: '#991b1b', fontSize: '2rem' }}>✕</div>
                                    </div>
                                    <h3 style={{ margin: '0 0 0.5rem 0', color: '#111827' }}>Error de Sistema</h3>
                                    <p style={{ color: '#4b5563', marginBottom: '1.5rem' }}>{paymentModal.message}</p>
                                    <button
                                        onClick={() => setPaymentModal(prev => ({ ...prev, status: 'idle' }))}
                                        className="btn btn-primary"
                                    >
                                        Reintentar
                                    </button>
                                </div>
                            )}
                        </div>

                        {paymentModal.status === 'idle' && (
                            <div className="modal-footer">
                                <button
                                    onClick={() => setPaymentModal({ show: false, order: null, paymentMethod: 'Efectivo', status: 'idle', message: '' })}
                                    className="btn btn-secondary"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleMarkAsPaid}
                                    className="btn btn-primary"
                                    style={{ paddingLeft: '2rem', paddingRight: '2rem' }}
                                >
                                    Confirmar Pago
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {successModal.show && (
                <div className="modal-overlay" style={{ zIndex: 3000 }}>
                    <div className="modal-content" style={{ maxWidth: '400px', textAlign: 'center' }}>
                        <div className="modal-body" style={{ padding: '3rem 2rem' }}>
                            <div style={{ width: '64px', height: '64px', backgroundColor: '#dcfce7', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
                                <CheckCircle size={40} color="#166534" />
                            </div>
                            <h2 style={{ margin: '0 0 0.5rem 0', color: '#111827' }}>¡Pago Confirmado!</h2>
                            <p style={{ color: '#4b5563', marginBottom: '2rem', lineHeight: '1.5' }}>
                                {successModal.message}
                            </p>
                            <button
                                onClick={() => setSuccessModal({ show: false, message: '' })}
                                className="btn btn-primary"
                                style={{ width: '100%', padding: '0.75rem' }}
                            >
                                Aceptar
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {toast.show && (
                <div style={{
                    position: 'fixed',
                    bottom: '2rem',
                    right: '2rem',
                    backgroundColor: toast.type === 'error' ? '#fee2e2' : '#dcfce7',
                    color: toast.type === 'error' ? '#991b1b' : '#166534',
                    padding: '1rem 1.5rem',
                    borderRadius: '0.5rem',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    zIndex: 2000,
                    animation: 'slideIn 0.3s ease-out',
                    border: `1px solid ${toast.type === 'error' ? '#fecaca' : '#bbf7d0'}`
                }}>
                    {toast.type === 'error' ? <X size={18} /> : <Check size={18} />}
                    <span style={{ fontWeight: 500 }}>{toast.message}</span>
                </div>
            )}

            <style>{`
                @keyframes slideIn {
                    from { transform: translateX(100%); opacity: 0; }
                    to { transform: translateX(0); opacity: 1; }
                }
                @keyframes spin {
                    from { transform: rotate(0deg); }
                    to { transform: rotate(360deg); }
                }
            `}</style>
        </div>
    );
}
