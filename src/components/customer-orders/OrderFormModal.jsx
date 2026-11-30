import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Package, Store, Search, Trash2, Lock } from 'lucide-react';
import { formatMoney, motivoProductosBloqueados, MEDIOS_PANEL } from './orderUtils';

const API = import.meta.env.VITE_API_URL;

const VACIO = {
    customerName: '',
    phone: '',
    email: '',
    dniOrCuit: '',
    product: '',
    productsAmount: '',
    shippingCost: '',
    description: '',
    isPaid: false,
    employeeInChargeId: '',
    paymentMode: 'Efectivo',
    salesChannel: 'Tienda',
    branch: '',
    deliveryMethod: 'retiro',
    addressStreet: '',
    addressNumber: '',
    addressFloor: '',
    addressApartment: '',
    addressCity: '',
    addressNeighborhood: '',
    addressZipCode: '',
    notes: '',
    items: [],
};

function desdePedido(o) {
    return {
        ...VACIO,
        customerName: o.customerName || '',
        phone: o.phone || '',
        email: o.email || '',
        dniOrCuit: o.dniOrCuit || '',
        product: o.product || '',
        productsAmount: String((o.amount || 0) - (o.shippingCost || 0)),
        shippingCost: o.shippingCost ? String(o.shippingCost) : '',
        description: o.description || '',
        isPaid: o.isPaid,
        employeeInChargeId: o.employeeInChargeId ? String(o.employeeInChargeId) : '',
        paymentMode: o.paymentMode || 'Efectivo',
        salesChannel: o.salesChannel || 'Tienda',
        branch: o.branch || '',
        deliveryMethod: o.deliveryMethod || 'retiro',
        addressStreet: o.addressStreet || '',
        addressNumber: o.addressNumber || '',
        addressFloor: o.addressFloor || '',
        addressApartment: o.addressApartment || '',
        addressCity: o.addressCity || '',
        addressNeighborhood: o.addressNeighborhood || '',
        addressZipCode: o.addressZipCode || '',
        notes: o.notes || '',
        items: (o.items || []).map(i => ({ productId: i.productId, name: i.name, sku: i.sku, quantity: i.quantity, unitPrice: i.unitPrice })),
    };
}

const labelStyle = { display: 'block', fontWeight: 500, marginBottom: '0.25rem' };
const seccionStyle = { border: '1px solid #e5e7eb', borderRadius: '0.5rem', padding: '1rem', marginBottom: '1rem' };
const grid2 = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem 1rem' };

/**
 * Alta y edición de pedidos. order = null → alta (pedido del panel).
 * Pedido web: el monto lo calcula el servidor (vista previa con /quote);
 * productos y medio de pago solo si no está pagado ni esperando pago.
 */
export default function OrderFormModal({ order, employees, branches, defaultBranch, onClose, onSaved }) {
    const editando = !!order;
    const esWeb = order?.salesChannel === 'Web';
    const bloqueo = esWeb ? motivoProductosBloqueados(order) : null;

    const [form, setForm] = useState(() => (order ? desdePedido(order) : { ...VACIO, branch: defaultBranch || '' }));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [quote, setQuote] = useState(null); // { amount, shippingCost } | { error }

    const set = (campo, valor) => setForm(f => ({ ...f, [campo]: valor }));
    const envio = form.deliveryMethod === 'envio';

    const payload = useMemo(() => ({
        customerName: form.customerName,
        phone: form.phone,
        email: form.email || null,
        dniOrCuit: form.dniOrCuit || null,
        product: form.product,
        productsAmount: parseFloat(form.productsAmount) || 0,
        shippingCost: envio ? (parseFloat(form.shippingCost) || 0) : 0,
        description: form.description,
        salesChannel: form.salesChannel,
        isPaid: form.isPaid,
        employeeInChargeId: form.employeeInChargeId ? parseInt(form.employeeInChargeId) : null,
        paymentMode: form.paymentMode,
        branch: form.branch,
        deliveryMethod: form.deliveryMethod,
        addressStreet: form.addressStreet,
        addressNumber: form.addressNumber,
        addressFloor: form.addressFloor,
        addressApartment: form.addressApartment,
        addressCity: form.addressCity,
        addressNeighborhood: form.addressNeighborhood,
        addressZipCode: form.addressZipCode,
        notes: form.notes,
        items: esWeb && !bloqueo ? form.items.map(i => ({ productId: i.productId, quantity: i.quantity })) : null,
    }), [form, envio, esWeb, bloqueo]);

    // Vista previa del total de un pedido web: depende de productos, medio de pago y entrega.
    const claveCotizacion = esWeb ? JSON.stringify([payload.items, payload.paymentMode, payload.deliveryMethod]) : null;
    useEffect(() => {
        if (!esWeb) return;
        const t = setTimeout(async () => {
            try {
                const { data } = await axios.post(`${API}/api/customerorders/${order.id}/quote`, payload);
                setQuote({ amount: data.amount, shippingCost: data.shippingCost });
            } catch (err) {
                setQuote({ error: typeof err.response?.data === 'string' ? err.response.data : null });
            }
        }, 400);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [claveCotizacion]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            let guardado;
            if (editando) {
                await axios.put(`${API}/api/customerorders/${order.id}`, payload);
                guardado = (await axios.get(`${API}/api/customerorders/${order.id}`)).data;
            } else {
                guardado = (await axios.post(`${API}/api/customerorders`, payload)).data;
            }
            onSaved(guardado, editando);
        } catch (err) {
            setError(typeof err.response?.data === 'string' ? err.response.data : 'No se pudo guardar el pedido. Verifique los datos.');
        } finally {
            setSaving(false);
        }
    };

    const totalPanel = (parseFloat(form.productsAmount) || 0) + (envio ? (parseFloat(form.shippingCost) || 0) : 0);

    return (
        <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: '680px' }}>
                <div className="modal-header">
                    <h2>{editando ? `Editar Pedido #${order.id}` : 'Nuevo Pedido de Cliente'}</h2>
                    <button onClick={onClose} className="close-btn">×</button>
                </div>
                <form onSubmit={handleSubmit} className="modal-form">
                    <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
                        {esWeb && (
                            <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', borderRadius: '0.5rem', padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
                                Pedido de la tienda web: el monto se calcula automáticamente con los precios actuales, el cupón y el medio de pago.
                            </div>
                        )}

                        {/* Cliente */}
                        <div style={grid2}>
                            <div className="form-group">
                                <label style={labelStyle}>Nombre Cliente *</label>
                                <input type="text" className="input-field" required value={form.customerName} onChange={e => set('customerName', e.target.value)} />
                            </div>
                            <div className="form-group">
                                <label style={labelStyle}>Teléfono *</label>
                                <input type="text" className="input-field" required value={form.phone} onChange={e => set('phone', e.target.value)} />
                            </div>
                            {esWeb && (
                                <>
                                    <div className="form-group">
                                        <label style={labelStyle}>Email</label>
                                        <input type="email" className="input-field" value={form.email} onChange={e => set('email', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>DNI / CUIT</label>
                                        <input type="text" className="input-field" value={form.dniOrCuit} onChange={e => set('dniOrCuit', e.target.value)} />
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Productos */}
                        {esWeb ? (
                            <ItemsEditor
                                items={form.items}
                                bloqueo={bloqueo}
                                onChange={items => set('items', items)}
                            />
                        ) : (
                            <>
                                <div className="form-group">
                                    <label style={labelStyle}>Producto *</label>
                                    <input type="text" className="input-field" required value={form.product} onChange={e => set('product', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label style={labelStyle}>Monto de productos ($) *</label>
                                    <input type="number" step="0.01" min="0" className="input-field" required placeholder="0.00"
                                        value={form.productsAmount} onChange={e => set('productsAmount', e.target.value)} />
                                </div>
                                <div className="form-group">
                                    <label style={labelStyle}>Descripción</label>
                                    <textarea className="input-field" rows="3" value={form.description} onChange={e => set('description', e.target.value)} />
                                </div>
                            </>
                        )}

                        {/* Entrega */}
                        <div style={seccionStyle}>
                            <label style={{ ...labelStyle, marginBottom: '0.5rem' }}>Entrega</label>
                            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
                                <button type="button" className={`btn ${!envio ? 'btn-primary' : 'btn-secondary'}`} onClick={() => set('deliveryMethod', 'retiro')}>
                                    <Store size={14} style={{ marginRight: '0.4rem' }} /> Retiro en sucursal
                                </button>
                                <button type="button" className={`btn ${envio ? 'btn-primary' : 'btn-secondary'}`} onClick={() => set('deliveryMethod', 'envio')}>
                                    <Package size={14} style={{ marginRight: '0.4rem' }} /> Envío a domicilio
                                </button>
                            </div>
                            {envio && (
                                <div style={grid2}>
                                    <div className="form-group">
                                        <label style={labelStyle}>Calle *</label>
                                        <input type="text" className="input-field" required value={form.addressStreet} onChange={e => set('addressStreet', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>Número *</label>
                                        <input type="text" className="input-field" required value={form.addressNumber} onChange={e => set('addressNumber', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>Piso</label>
                                        <input type="text" className="input-field" value={form.addressFloor} onChange={e => set('addressFloor', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>Depto</label>
                                        <input type="text" className="input-field" value={form.addressApartment} onChange={e => set('addressApartment', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>Localidad *</label>
                                        <input type="text" className="input-field" required value={form.addressCity} onChange={e => set('addressCity', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>Barrio</label>
                                        <input type="text" className="input-field" value={form.addressNeighborhood} onChange={e => set('addressNeighborhood', e.target.value)} />
                                    </div>
                                    <div className="form-group">
                                        <label style={labelStyle}>Código postal *</label>
                                        <input type="text" className="input-field" required value={form.addressZipCode} onChange={e => set('addressZipCode', e.target.value)} />
                                    </div>
                                    {!esWeb && (
                                        <div className="form-group">
                                            <label style={labelStyle}>Costo de envío ($)</label>
                                            <input type="number" step="0.01" min="0" className="input-field" placeholder="0.00"
                                                value={form.shippingCost} onChange={e => set('shippingCost', e.target.value)} />
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Resto */}
                        <div style={grid2}>
                            <div className="form-group">
                                <label style={labelStyle}>Sucursal {envio ? '' : '*'}</label>
                                <select className="input-field" required={!envio} value={form.branch} onChange={e => set('branch', e.target.value)}>
                                    <option value="">{envio ? 'Sin asignar' : 'Seleccione sucursal'}</option>
                                    {branches.map(b => <option key={b} value={b}>{b}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label style={labelStyle}>Encargado</label>
                                <select className="input-field" value={form.employeeInChargeId} onChange={e => set('employeeInChargeId', e.target.value)}>
                                    <option value="">Sin asignar</option>
                                    {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label style={labelStyle}>Modo de Pago {esWeb && bloqueo && <Lock size={12} />}</label>
                                <select className="input-field" value={form.paymentMode} disabled={esWeb && !!bloqueo}
                                    onChange={e => set('paymentMode', e.target.value)}>
                                    {!MEDIOS_PANEL.includes(form.paymentMode) && <option value={form.paymentMode}>{form.paymentMode}</option>}
                                    {MEDIOS_PANEL.map(m => <option key={m} value={m}>{m}</option>)}
                                </select>
                            </div>
                            {!esWeb && (
                                <div className="form-group">
                                    <label style={labelStyle}>Canal de Venta</label>
                                    <select className="input-field" value={form.salesChannel} onChange={e => set('salesChannel', e.target.value)}>
                                        {!['Tienda', 'WhatsApp', 'Teléfono', 'Instagram'].includes(form.salesChannel) && (
                                            <option value={form.salesChannel}>{form.salesChannel}</option>
                                        )}
                                        <option value="Tienda">Tienda</option>
                                        <option value="WhatsApp">WhatsApp</option>
                                        <option value="Teléfono">Teléfono</option>
                                        <option value="Instagram">Instagram</option>
                                    </select>
                                </div>
                            )}
                            {!editando && (
                                <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <input type="checkbox" checked={form.isPaid} onChange={e => set('isPaid', e.target.checked)} />
                                        Pagado
                                    </label>
                                </div>
                            )}
                        </div>

                        {esWeb && (
                            <div className="form-group">
                                <label style={labelStyle}>Notas del pedido</label>
                                <textarea className="input-field" rows="2" maxLength={500} value={form.notes} onChange={e => set('notes', e.target.value)} />
                            </div>
                        )}

                        {/* Total */}
                        <div style={{ background: '#f9fafb', borderRadius: '0.5rem', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                            {esWeb ? (
                                quote?.error !== undefined ? (
                                    <span style={{ color: '#b91c1c', fontSize: '0.875rem' }}>{quote.error || 'No se pudo calcular el total.'}</span>
                                ) : (
                                    <>
                                        <span style={{ color: '#4b5563', fontSize: '0.875rem' }}>
                                            Se calcula automáticamente{quote?.shippingCost > 0 ? ` (incluye envío ${formatMoney(quote.shippingCost)})` : ''}
                                        </span>
                                        <strong style={{ fontSize: '1.1rem' }}>{quote ? formatMoney(quote.amount) : '…'}</strong>
                                    </>
                                )
                            ) : (
                                <>
                                    <span style={{ color: '#4b5563', fontSize: '0.875rem' }}>
                                        Total{envio && parseFloat(form.shippingCost) > 0 ? ' (productos + envío)' : ''}
                                    </span>
                                    <strong style={{ fontSize: '1.1rem' }}>{formatMoney(totalPanel)}</strong>
                                </>
                            )}
                        </div>

                        {error && <p style={{ color: '#b91c1c', marginTop: '0.75rem', marginBottom: 0 }}>{error}</p>}
                    </div>
                    <div className="modal-footer">
                        <button type="button" onClick={onClose} className="btn btn-secondary">Cancelar</button>
                        <button type="submit" className="btn btn-primary" disabled={saving || (esWeb && quote?.error !== undefined)}>
                            {saving ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear Pedido'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

/** Productos de un pedido web: buscar en el catálogo, cambiar cantidades, quitar. */
function ItemsEditor({ items, bloqueo, onChange }) {
    const [busqueda, setBusqueda] = useState('');
    const [resultados, setResultados] = useState([]);
    const ultimo = useRef(0);

    const buscar = (texto) => {
        setBusqueda(texto);
        if (texto.trim().length < 2) setResultados([]);
    };

    useEffect(() => {
        if (bloqueo || busqueda.trim().length < 2) return;
        const id = ++ultimo.current;
        const t = setTimeout(async () => {
            try {
                const { data } = await axios.get(`${API}/api/products`, { params: { search: busqueda.trim(), pageSize: 8 } });
                if (id === ultimo.current) setResultados((data.items || []).filter(p => p.isActive !== false));
            } catch {
                if (id === ultimo.current) setResultados([]);
            }
        }, 300);
        return () => clearTimeout(t);
    }, [busqueda, bloqueo]);

    const agregar = (p) => {
        const existe = items.find(i => i.productId === p.id);
        onChange(existe
            ? items.map(i => i.productId === p.id ? { ...i, quantity: i.quantity + 1 } : i)
            : [...items, { productId: p.id, name: p.name, sku: p.sku, quantity: 1, unitPrice: p.price }]);
        setBusqueda('');
        setResultados([]);
    };

    const cantidad = (productId, q) => onChange(items.map(i => i.productId === productId ? { ...i, quantity: Math.max(1, Math.min(99, q || 1)) } : i));
    const quitar = (productId) => onChange(items.filter(i => i.productId !== productId));

    return (
        <div style={seccionStyle}>
            <label style={{ ...labelStyle, marginBottom: '0.5rem' }}>Productos</label>
            {bloqueo && (
                <p style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', color: '#92400e', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '0.375rem', padding: '0.5rem 0.75rem', fontSize: '0.8rem', margin: '0 0 0.75rem' }}>
                    <Lock size={14} /> {bloqueo}
                </p>
            )}
            {items.length === 0 && <p style={{ color: '#6b7280', fontSize: '0.875rem', margin: '0 0 0.5rem' }}>Sin productos.</p>}
            {items.map(i => (
                <div key={i.productId} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.35rem 0', borderBottom: '1px solid #f3f4f6' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.name}</div>
                        <div style={{ fontSize: '0.75rem', color: '#6b7280' }}>{i.sku}</div>
                    </div>
                    <input type="number" min="1" max="99" className="input-field" style={{ width: '70px' }} disabled={!!bloqueo}
                        value={i.quantity} onChange={e => cantidad(i.productId, parseInt(e.target.value))} />
                    {!bloqueo && (
                        <button type="button" className="icon-btn" title="Quitar" style={{ color: '#ef4444' }} onClick={() => quitar(i.productId)}>
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            ))}
            {!bloqueo && (
                <div style={{ position: 'relative', marginTop: '0.75rem' }}>
                    <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
                    <input type="text" className="input-field" style={{ paddingLeft: '2rem' }} placeholder="Agregar producto (nombre o SKU)…"
                        value={busqueda} onChange={e => buscar(e.target.value)} />
                    {resultados.length > 0 && (
                        <div style={{ position: 'absolute', zIndex: 10, left: 0, right: 0, background: 'white', border: '1px solid #e5e7eb', borderRadius: '0.375rem', boxShadow: '0 4px 12px rgba(0,0,0,.08)', maxHeight: '220px', overflowY: 'auto' }}>
                            {resultados.map(p => (
                                <button type="button" key={p.id} onClick={() => agregar(p)}
                                    style={{ display: 'flex', width: '100%', justifyContent: 'space-between', gap: '0.5rem', padding: '0.5rem 0.75rem', border: 'none', background: 'none', textAlign: 'left', cursor: 'pointer', borderBottom: '1px solid #f3f4f6' }}>
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name} <small style={{ color: '#6b7280' }}>{p.sku}</small></span>
                                    <span style={{ color: p.stock > 0 ? '#374151' : '#b91c1c', whiteSpace: 'nowrap' }}>{formatMoney(p.price)} · stock {p.stock}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
