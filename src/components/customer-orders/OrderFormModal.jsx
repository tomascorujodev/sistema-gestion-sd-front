import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import axios from 'axios';
import { Package, Store, Search, Trash2, Lock, ShoppingCart, MessageSquarePlus } from 'lucide-react';
import { formatMoney, motivoProductosBloqueados, MEDIOS_PANEL, esFraccionado, KG_MINIMO } from './orderUtils';
import './OrderFormModal.css';

const API = import.meta.env.VITE_API_URL;
const CANALES = ['Tienda', 'WhatsApp', 'Teléfono', 'Instagram'];

const VACIO = {
    customerName: '',
    phone: '',
    email: '',
    dniOrCuit: '',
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
    // Sugerencia / rebote
    productText: '',
    quantity: '',
};

function desdePedido(o) {
    return {
        ...VACIO,
        customerName: o.customerName || '',
        phone: o.phone || '',
        email: o.email || '',
        dniOrCuit: o.dniOrCuit || '',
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

function desdeSugerencia(s, defaultBranch) {
    return {
        ...VACIO,
        customerName: s.customerName || '',
        phone: s.phone || '',
        branch: s.branch || defaultBranch || '',
        notes: s.notes || '',
        productText: s.productText || '',
        quantity: s.quantity ? String(s.quantity) : '',
    };
}

const mensajeDe = (err, porDefecto) => (typeof err.response?.data === 'string' && err.response.data) || porDefecto;

/**
 * Alta y edición de Pedidos Clientes, y alta/edición de sugerencias (rebotes).
 *
 * - order: pedido a editar (null = alta).
 * - suggestion: sugerencia a editar (abre directo en modo sugerencia).
 * - fromSuggestion: "Pasar a pedido": precarga el cliente y busca el producto pedido.
 *
 * Los productos solo se eligen del catálogo y el monto lo calcula el servidor
 * (/quote): productos, medio de pago y envío de la configuración de la tienda.
 * Un pedido web solo admite cambiar productos y medio de pago si no está pagado
 * ni esperando pago.
 */
export default function OrderFormModal({
    order, suggestion, fromSuggestion, initialMode, employees, branches, defaultBranch, onClose, onSaved, onSuggestionSaved,
}) {
    const editando = !!order;
    const esWeb = order?.salesChannel === 'Web';
    const bloqueo = esWeb ? motivoProductosBloqueados(order) : null;
    // Pedido del panel anterior al catálogo: conserva su monto hasta que se le cargan productos.
    const sinDetalle = editando && !esWeb && !(order.items?.length > 0);
    const puedeElegirModo = !editando && !suggestion && !fromSuggestion;

    const [modo, setModo] = useState(suggestion || initialMode === 'sugerencia' ? 'sugerencia' : 'pedido');
    const [form, setForm] = useState(() => (
        order ? desdePedido(order)
            : suggestion ? desdeSugerencia(suggestion, defaultBranch)
                : fromSuggestion ? desdeSugerencia(fromSuggestion, defaultBranch)
                    : { ...VACIO, branch: defaultBranch || '' }
    ));
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [quote, setQuote] = useState(null); // { amount, shippingCost } | { error }

    const set = (campo, valor) => setForm(f => ({ ...f, [campo]: valor }));
    const envio = form.deliveryMethod === 'envio';
    const esSugerencia = modo === 'sugerencia';

    const payload = useMemo(() => ({
        customerName: form.customerName,
        phone: form.phone,
        email: form.email || null,
        dniOrCuit: form.dniOrCuit || null,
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
        // null = no se tocan (pedido web bloqueado, o pedido viejo del panel al que no se le cargan productos).
        items: bloqueo || (sinDetalle && form.items.length === 0)
            ? null
            : form.items.map(i => ({ productId: i.productId, quantity: i.quantity })),
        fromSuggestionId: fromSuggestion?.id ?? null,
    }), [form, bloqueo, sinDetalle, fromSuggestion]);

    // Vista previa del total: productos, medio de pago y entrega. Sin productos no hay nada que calcular.
    const faltanProductos = !editando && form.items.length === 0;
    const claveCotizacion = JSON.stringify([payload.items, payload.paymentMode, payload.deliveryMethod]);
    useEffect(() => {
        if (esSugerencia || faltanProductos) return;
        const t = setTimeout(async () => {
            try {
                const url = editando ? `${API}/api/customerorders/${order.id}/quote` : `${API}/api/customerorders/quote`;
                const { data } = await axios.post(url, payload);
                setQuote({
                    amount: data.amount,
                    shippingCost: data.shippingCost,
                    precios: Object.fromEntries((data.items || []).map(i => [i.productId, i.unitPrice])),
                });
            } catch (err) {
                setQuote({ error: mensajeDe(err, null) });
            }
        }, 400);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [claveCotizacion, esSugerencia, faltanProductos]);

    const pasarASugerencia = (texto) => {
        setForm(f => ({ ...f, productText: texto || f.productText }));
        setModo('sugerencia');
        setError('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setSaving(true);
        try {
            if (esSugerencia) {
                const body = {
                    customerName: form.customerName,
                    phone: form.phone || null,
                    productText: form.productText,
                    quantity: form.quantity ? parseInt(form.quantity) : null,
                    notes: form.notes || null,
                    branch: form.branch,
                };
                if (suggestion) {
                    await axios.put(`${API}/api/productsuggestions/${suggestion.id}`, body);
                    onSuggestionSaved?.({ ...suggestion, ...body }, true);
                } else {
                    const { data } = await axios.post(`${API}/api/productsuggestions`, body);
                    onSuggestionSaved?.(data, false);
                }
                return;
            }
            let guardado;
            if (editando) {
                await axios.put(`${API}/api/customerorders/${order.id}`, payload);
                guardado = (await axios.get(`${API}/api/customerorders/${order.id}`)).data;
            } else {
                guardado = (await axios.post(`${API}/api/customerorders`, payload)).data;
            }
            onSaved(guardado, editando, fromSuggestion);
        } catch (err) {
            setError(mensajeDe(err, esSugerencia ? 'No se pudo guardar la sugerencia.' : 'No se pudo guardar el pedido. Verifique los datos.'));
        } finally {
            setSaving(false);
        }
    };

    const titulo = suggestion ? 'Editar sugerencia'
        : editando ? `Editar Pedido #${order.id}`
            : fromSuggestion ? 'Pasar sugerencia a pedido'
                : esSugerencia ? 'Nueva sugerencia / rebote'
                    : 'Nuevo Pedido de Cliente';

    const deshabilitado = saving || (!esSugerencia && (faltanProductos || quote?.error !== undefined));

    return (
        <div className="modal-overlay">
            <div className="modal-content ofm">
                <div className="modal-header">
                    <h2>{titulo}</h2>
                    <button onClick={onClose} className="close-btn" aria-label="Cerrar">×</button>
                </div>
                <form onSubmit={handleSubmit} className="modal-form single-column-form">
                    <div className="modal-body">
                        {puedeElegirModo && (
                            <div style={{ marginBottom: 'var(--space-3)' }}>
                                <div className="ofm-switch" role="tablist">
                                    <button type="button" role="tab" aria-selected={!esSugerencia} className={!esSugerencia ? 'is-active' : ''} onClick={() => setModo('pedido')}>
                                        <ShoppingCart size={14} /> Pedido
                                    </button>
                                    <button type="button" role="tab" aria-selected={esSugerencia} className={esSugerencia ? 'is-active' : ''} onClick={() => setModo('sugerencia')}>
                                        <MessageSquarePlus size={14} /> Sugerencia (producto que no tenemos)
                                    </button>
                                </div>
                            </div>
                        )}
                        {esWeb && (
                            <p className="ofm-note ofm-note--info">
                                Pedido de la tienda web: el monto se calcula automáticamente con los precios actuales, el cupón y el medio de pago.
                            </p>
                        )}
                        {fromSuggestion && (
                            <p className="ofm-note ofm-note--info">
                                El cliente pidió: <strong>{fromSuggestion.productText}</strong>{fromSuggestion.quantity ? ` (x${fromSuggestion.quantity})` : ''}. Elegí el producto del catálogo; al crear el pedido la sugerencia queda como Conseguido.
                            </p>
                        )}

                        {esSugerencia ? (
                            <div className="ofm-grid">
                                <div>
                                    <Cliente form={form} set={set} conExtras={false} telefonoObligatorio={false} />
                                    <div className="ofm-section">
                                        <p className="ofm-section-title">Qué pidió el cliente</p>
                                        <div className="ofm-cols-3">
                                            <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                                <label>Producto pedido *</label>
                                                <input type="text" className="input-field" required maxLength={200} placeholder="Ej.: Bolsa marca X 20 kg"
                                                    value={form.productText} onChange={e => set('productText', e.target.value)} />
                                            </div>
                                            <div className="form-group">
                                                <label>Cantidad</label>
                                                <input type="number" min="1" max="999" className="input-field"
                                                    value={form.quantity} onChange={e => set('quantity', e.target.value)} />
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div>
                                    <div className="form-group">
                                        <label>Sucursal</label>
                                        <select className="input-field" value={form.branch} onChange={e => set('branch', e.target.value)}>
                                            <option value="">Sin asignar</option>
                                            {branches.map(b => <option key={b} value={b}>{b}</option>)}
                                        </select>
                                    </div>
                                    <Notas label="Notas" placeholder="Marca, tamaño, cuándo lo necesita…"
                                        value={form.notes} onChange={v => set('notes', v)} />
                                </div>
                            </div>
                        ) : (
                            <div className="ofm-grid">
                                {/* Izquierda: cliente y productos */}
                                <div>
                                    <Cliente form={form} set={set} conExtras={esWeb} telefonoObligatorio />
                                    <ItemsEditor
                                        items={form.items}
                                        bloqueo={bloqueo}
                                        busquedaInicial={fromSuggestion?.productText || ''}
                                        precios={quote?.precios}
                                        incluirInactivos={!esWeb}
                                        aviso={sinDetalle && form.items.length === 0
                                            ? `Pedido cargado antes del catálogo ("${order.product}"): conserva su monto. Si agregás productos, el monto se recalcula con ellos.`
                                            : null}
                                        onSinResultados={puedeElegirModo ? pasarASugerencia : null}
                                        onChange={items => set('items', items)}
                                    />
                                    {!esWeb && (
                                        <Notas label="Descripción" value={form.description} onChange={v => set('description', v)} />
                                    )}
                                </div>

                                {/* Derecha: entrega, pago y datos del pedido */}
                                <div>
                                    <div className="ofm-section">
                                        <p className="ofm-section-title">
                                            Entrega
                                            <span className="ofm-switch">
                                                <button type="button" className={!envio ? 'is-active' : ''} onClick={() => set('deliveryMethod', 'retiro')}>
                                                    <Store size={14} /> Retiro
                                                </button>
                                                <button type="button" className={envio ? 'is-active' : ''} onClick={() => set('deliveryMethod', 'envio')}>
                                                    <Package size={14} /> Envío
                                                </button>
                                            </span>
                                        </p>
                                        {envio && (
                                            <div className="ofm-cols-3">
                                                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                                    <label>Calle *</label>
                                                    <input type="text" className="input-field" required value={form.addressStreet} onChange={e => set('addressStreet', e.target.value)} />
                                                </div>
                                                <div className="form-group">
                                                    <label>Número *</label>
                                                    <input type="text" className="input-field" required value={form.addressNumber} onChange={e => set('addressNumber', e.target.value)} />
                                                </div>
                                                <div className="form-group">
                                                    <label>Piso</label>
                                                    <input type="text" className="input-field" value={form.addressFloor} onChange={e => set('addressFloor', e.target.value)} />
                                                </div>
                                                <div className="form-group">
                                                    <label>Depto</label>
                                                    <input type="text" className="input-field" value={form.addressApartment} onChange={e => set('addressApartment', e.target.value)} />
                                                </div>
                                                <div className="form-group">
                                                    <label>CP *</label>
                                                    <input type="text" className="input-field" required value={form.addressZipCode} onChange={e => set('addressZipCode', e.target.value)} />
                                                </div>
                                                <div className="form-group" style={{ gridColumn: 'span 2' }}>
                                                    <label>Localidad *</label>
                                                    <input type="text" className="input-field" required value={form.addressCity} onChange={e => set('addressCity', e.target.value)} />
                                                </div>
                                                <div className="form-group">
                                                    <label>Barrio</label>
                                                    <input type="text" className="input-field" value={form.addressNeighborhood} onChange={e => set('addressNeighborhood', e.target.value)} />
                                                </div>
                                            </div>
                                        )}
                                        <p className="ofm-muted">
                                            {envio ? 'El costo de envío se calcula con la configuración de la tienda.' : 'El cliente retira en la sucursal.'}
                                        </p>
                                    </div>

                                    <div className="ofm-cols-2">
                                        <div className="form-group">
                                            <label>Sucursal {envio ? '' : '*'}</label>
                                            <select className="input-field" required={!envio} value={form.branch} onChange={e => set('branch', e.target.value)}>
                                                <option value="">{envio ? 'Sin asignar' : 'Seleccione sucursal'}</option>
                                                {branches.map(b => <option key={b} value={b}>{b}</option>)}
                                            </select>
                                        </div>
                                        <div className="form-group">
                                            <label>Encargado</label>
                                            <select className="input-field" value={form.employeeInChargeId} onChange={e => set('employeeInChargeId', e.target.value)}>
                                                <option value="">Sin asignar</option>
                                                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
                                            </select>
                                        </div>
                                        <div className="form-group">
                                            <label>Modo de pago {bloqueo && <Lock size={12} />}</label>
                                            <select className="input-field" value={form.paymentMode} disabled={!!bloqueo}
                                                onChange={e => set('paymentMode', e.target.value)}>
                                                {!MEDIOS_PANEL.includes(form.paymentMode) && <option value={form.paymentMode}>{form.paymentMode}</option>}
                                                {MEDIOS_PANEL.map(m => <option key={m} value={m}>{m}</option>)}
                                            </select>
                                        </div>
                                        {!esWeb && (
                                            <div className="form-group">
                                                <label>Canal de venta</label>
                                                <select className="input-field" value={form.salesChannel} onChange={e => set('salesChannel', e.target.value)}>
                                                    {!CANALES.includes(form.salesChannel) && <option value={form.salesChannel}>{form.salesChannel}</option>}
                                                    {CANALES.map(c => <option key={c} value={c}>{c}</option>)}
                                                </select>
                                            </div>
                                        )}
                                    </div>
                                    {!editando && (
                                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '14px', marginBottom: 'var(--space-3)' }}>
                                            <input type="checkbox" checked={form.isPaid} onChange={e => set('isPaid', e.target.checked)} />
                                            Ya está pagado
                                        </label>
                                    )}
                                    {esWeb && (
                                        <Notas label="Notas del pedido" value={form.notes} onChange={v => set('notes', v)} />
                                    )}
                                </div>
                            </div>
                        )}

                        {error && <p className="ofm-error">{error}</p>}
                    </div>

                    <div className="modal-footer">
                        {!esSugerencia && (
                            <div className="ofm-total">
                                {quote?.error !== undefined && !faltanProductos ? (
                                    <span className="ofm-total-error">{quote.error || 'No se pudo calcular el total.'}</span>
                                ) : (
                                    <>
                                        <span className="ofm-total-label">
                                            {faltanProductos
                                                ? 'Total · elegí productos para calcularlo'
                                                : `Total, se calcula solo${quote?.shippingCost > 0 ? ` · incluye envío ${formatMoney(quote.shippingCost)}` : ''}`}
                                        </span>
                                        <span className="ofm-total-value">
                                            {faltanProductos ? formatMoney(0) : quote ? formatMoney(quote.amount) : '…'}
                                        </span>
                                    </>
                                )}
                            </div>
                        )}
                        <div className="ofm-actions">
                            <button type="button" onClick={onClose} className="btn btn-secondary">Cancelar</button>
                            <button type="submit" className="btn btn-primary" disabled={deshabilitado}>
                                {saving ? 'Guardando…'
                                    : esSugerencia ? (suggestion ? 'Guardar cambios' : 'Guardar sugerencia')
                                        : editando ? 'Guardar cambios' : 'Crear pedido'}
                            </button>
                        </div>
                    </div>
                </form>
            </div>
        </div>
    );
}

const MAX_NOTAS = 200;

/**
 * Notas / descripción: tamaño fijo (no se puede agrandar) pensado para 200
 * caracteres, así no empuja ni tapa los otros campos al pasar de retiro a envío.
 * Un texto viejo más largo se muestra entero (con scroll) y solo se puede acortar.
 */
function Notas({ label, value, onChange, placeholder }) {
    const largo = value?.length ?? 0;
    return (
        <div className="form-group">
            <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{label}</span>
                <span className={`ofm-contador ${largo > MAX_NOTAS ? 'is-over' : ''}`}>{largo}/{MAX_NOTAS}</span>
            </label>
            <textarea className="input-field ofm-notas" rows={4} placeholder={placeholder}
                value={value}
                onChange={e => {
                    const v = e.target.value;
                    // Deja borrar un texto viejo largo, pero no agregarle. Lo pegado se corta en 200.
                    if (v.length <= MAX_NOTAS || v.length < largo) onChange(v);
                    else if (largo <= MAX_NOTAS) onChange(v.slice(0, MAX_NOTAS));
                }} />
        </div>
    );
}

function Cliente({ form, set, conExtras, telefonoObligatorio }) {
    return (
        <div className="ofm-cols-2">
            <div className="form-group">
                <label>Nombre del cliente *</label>
                <input type="text" className="input-field" required maxLength={150} value={form.customerName} onChange={e => set('customerName', e.target.value)} />
            </div>
            <div className="form-group">
                <label>Teléfono {telefonoObligatorio ? '*' : ''}</label>
                <input type="text" className="input-field" required={telefonoObligatorio} maxLength={30} value={form.phone} onChange={e => set('phone', e.target.value)} />
            </div>
            {conExtras && (
                <>
                    <div className="form-group">
                        <label>Email</label>
                        <input type="email" className="input-field" value={form.email} onChange={e => set('email', e.target.value)} />
                    </div>
                    <div className="form-group">
                        <label>DNI / CUIT</label>
                        <input type="text" className="input-field" value={form.dniOrCuit} onChange={e => set('dniOrCuit', e.target.value)} />
                    </div>
                </>
            )}
        </div>
    );
}

/**
 * Productos del pedido. El texto solo busca: un producto entra al pedido
 * únicamente eligiéndolo del desplegable (no se puede cargar texto libre).
 */
/**
 * incluirInactivos: pedidos del panel. "Inactivo" solo saca el producto de la
 * web; en el local se vende igual. El stock no bloquea: se avisa.
 */
function ItemsEditor({ items, bloqueo, aviso, busquedaInicial, precios, incluirInactivos, onSinResultados, onChange }) {
    const [busqueda, setBusqueda] = useState(busquedaInicial);
    const [resultados, setResultados] = useState({ texto: '', lista: [] });
    const [abierto, setAbierto] = useState(!!busquedaInicial);
    const [activo, setActivo] = useState(0);
    const ultimo = useRef(0);
    const contenedor = useRef(null);
    const inputRef = useRef(null);
    const menuRef = useRef(null);

    const texto = busqueda.trim();
    const mostrar = abierto && texto.length >= 2;
    useEffect(() => {
        if (bloqueo || texto.length < 2) return;
        const id = ++ultimo.current;
        const t = setTimeout(async () => {
            try {
                const { data } = await axios.get(`${API}/api/products`, { params: { search: texto, pageSize: 10 } });
                if (id === ultimo.current) setResultados({ texto, lista: (data.items || []).filter(p => incluirInactivos || p.isActive !== false) });
            } catch {
                if (id === ultimo.current) setResultados({ texto, lista: [] });
            }
        }, 250);
        return () => clearTimeout(t);
    }, [texto, bloqueo, incluirInactivos]);

    // Cerrar el desplegable al hacer clic afuera (el desplegable está en un portal: también cuenta como adentro).
    useEffect(() => {
        const cerrar = (e) => {
            if (contenedor.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
            setAbierto(false);
        };
        document.addEventListener('mousedown', cerrar);
        return () => document.removeEventListener('mousedown', cerrar);
    }, []);

    const vigentes = texto.length >= 2 && resultados.texto === texto ? resultados.lista : [];
    const buscando = texto.length >= 2 && resultados.texto !== texto;
    const sinResultados = texto.length >= 2 && !buscando && vigentes.length === 0;

    // El desplegable va en un portal con position: fixed, así el overflow del
    // modal no lo recorta. Se ubica pegado al buscador: abajo si entra, si no
    // arriba; se reubica al scrollear el modal o cambiar el tamaño de la ventana.
    useLayoutEffect(() => {
        if (!mostrar) return;
        const ubicar = () => {
            const input = inputRef.current;
            const menu = menuRef.current;
            if (!input || !menu) return;
            const r = input.getBoundingClientRect();
            const margen = 8;
            const abajo = window.innerHeight - r.bottom - margen;
            const arriba = r.top - margen;
            const haciaArriba = abajo < 240 && arriba > abajo;
            menu.style.left = `${r.left}px`;
            menu.style.width = `${r.width}px`;
            menu.style.maxHeight = `${Math.max(120, Math.min(320, (haciaArriba ? arriba : abajo) - 4))}px`;
            menu.style.top = haciaArriba ? 'auto' : `${r.bottom + 4}px`;
            menu.style.bottom = haciaArriba ? `${window.innerHeight - r.top + 4}px` : 'auto';
        };
        ubicar();
        const alScrollear = (e) => { if (!menuRef.current?.contains(e.target)) ubicar(); };
        window.addEventListener('scroll', alScrollear, true);
        window.addEventListener('resize', ubicar);
        return () => {
            window.removeEventListener('scroll', alScrollear, true);
            window.removeEventListener('resize', ubicar);
        };
    }, [mostrar, vigentes.length, buscando, sinResultados]);

    const agregar = (p) => {
        const existe = items.find(i => i.productId === p.id);
        onChange(existe
            ? items.map(i => i.productId === p.id ? { ...i, quantity: Math.min(99, Math.round((i.quantity + 1) * 1000) / 1000) } : i)
            : [...items, { productId: p.id, name: p.name, sku: p.sku, quantity: 1, unitPrice: p.price, stock: p.stock, isActive: p.isActive }]);
        setBusqueda('');
        setAbierto(false);
        setActivo(0);
    };

    const onKeyDown = (e) => {
        if (e.key === 'Escape') { setAbierto(false); return; }
        if (!vigentes.length) { if (e.key === 'Enter') e.preventDefault(); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo(a => Math.min(a + 1, vigentes.length - 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo(a => Math.max(a - 1, 0)); }
        else if (e.key === 'Enter') { e.preventDefault(); agregar(vigentes[Math.min(activo, vigentes.length - 1)]); }
    };

    // Unidades enteras; un fraccionado va en kg con hasta 3 decimales. Mientras
    // se escribe se guarda el texto ("1," o "0.") para no pisar lo que se tipea;
    // al salir del campo se normaliza.
    const normalizar = (i, q) => esFraccionado(i.name)
        ? Math.min(99, Math.max(KG_MINIMO, Math.round((q || 1) * 1000) / 1000))
        : Math.max(1, Math.min(99, Math.round(q) || 1));
    const escribir = (productId, texto) => onChange(items.map(i => {
        if (i.productId !== productId) return i;
        const q = parseFloat(texto.replace(',', '.'));
        return { ...i, cantidadTexto: texto, quantity: q > 0 ? normalizar(i, q) : i.quantity };
    }));
    const confirmar = (productId) => onChange(items.map(i => {
        if (i.productId !== productId) return i;
        const { cantidadTexto: _texto, ...resto } = i;
        return { ...resto, quantity: normalizar(i, i.quantity) };
    }));
    const quitar = (productId) => onChange(items.filter(i => i.productId !== productId));
    // Precio que cobra el servidor (con descuentos de sección); si todavía no cotizó, el de lista.
    const precioDe = (i) => precios?.[i.productId] ?? i.unitPrice;

    return (
        <div className="ofm-section">
            <p className="ofm-section-title">Productos *</p>
            {aviso && <p className="ofm-note ofm-note--info">{aviso}</p>}
            {bloqueo && <p className="ofm-note ofm-note--warning"><Lock size={14} /> {bloqueo}</p>}

            {!bloqueo && (
                <div className="ofm-search" ref={contenedor}>
                    <Search size={14} className="ofm-search-icon" />
                    <input
                        ref={inputRef}
                        type="text"
                        className="input-field"
                        placeholder="Buscar producto por nombre o SKU…"
                        role="combobox"
                        aria-expanded={abierto}
                        aria-autocomplete="list"
                        value={busqueda}
                        onChange={e => { setBusqueda(e.target.value); setAbierto(true); setActivo(0); }}
                        onFocus={() => setAbierto(true)}
                        onKeyDown={onKeyDown}
                    />
                    {mostrar && createPortal(
                        <div className="ofm-dropdown" role="listbox" ref={menuRef}>
                            {buscando && vigentes.length === 0 && <div className="ofm-empty">Buscando…</div>}
                            {vigentes.map((p, idx) => (
                                <button type="button" role="option" aria-selected={idx === activo} key={p.id}
                                    className={`ofm-option ${idx === activo ? 'is-active' : ''}`}
                                    onMouseEnter={() => setActivo(idx)}
                                    onClick={() => agregar(p)}>
                                    <span className="ofm-option-name">{p.name}</span>
                                    <span className="ofm-option-meta">
                                        {p.sku} · {formatMoney(p.price)} · <span className={p.stock > 0 ? '' : 'sin-stock'}>stock {p.stock}</span>
                                        {p.isActive === false && <> · <span className="ofm-tag">no se vende en la web</span></>}
                                    </span>
                                </button>
                            ))}
                            {sinResultados && (
                                <div className="ofm-empty">
                                    No hay productos que coincidan con “{texto}”.
                                    {onSinResultados && (
                                        <> ¿Es un producto que no tenemos?{' '}
                                            <button type="button" className="ofm-link" onClick={() => onSinResultados(texto)}>Cargar como sugerencia</button>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>,
                        document.body,
                    )}
                </div>
            )}

            {items.length === 0 ? (
                !aviso && <p className="ofm-muted" style={{ marginTop: 'var(--space-2)' }}>Todavía no hay productos. Buscalos y elegilos de la lista.</p>
            ) : (
                <div className="ofm-items">
                    {items.map(i => (
                        <div key={i.productId} className="ofm-item">
                            <div style={{ minWidth: 0 }}>
                                <div className="ofm-item-name">{i.name}</div>
                                <div className="ofm-item-meta">
                                    {i.sku}{precioDe(i) != null ? ` · ${formatMoney(precioDe(i))} ${esFraccionado(i.name) ? 'el kg' : 'c/u'}` : ''}
                                    {i.stock != null && i.quantity > i.stock && (
                                        <span className="sin-stock"> · {i.stock > 0 ? `solo hay ${i.stock} en stock` : 'sin stock'}</span>
                                    )}
                                </div>
                            </div>
                            {esFraccionado(i.name) ? (
                                <div className="ofm-kg">
                                    <input type="text" inputMode="decimal" className="input-field" aria-label={`Kilos de ${i.name}`} disabled={!!bloqueo}
                                        value={i.cantidadTexto ?? String(i.quantity).replace('.', ',')}
                                        onChange={e => escribir(i.productId, e.target.value)}
                                        onBlur={() => confirmar(i.productId)} />
                                    <span>kg</span>
                                </div>
                            ) : (
                                <input type="number" min="1" max="99" step="1" className="input-field" aria-label={`Cantidad de ${i.name}`} disabled={!!bloqueo}
                                    value={i.cantidadTexto ?? i.quantity}
                                    onChange={e => escribir(i.productId, e.target.value)}
                                    onBlur={() => confirmar(i.productId)} />
                            )}
                            <span className="ofm-item-subtotal">{precioDe(i) != null ? formatMoney(precioDe(i) * i.quantity) : ''}</span>
                            {!bloqueo ? (
                                <button type="button" className="icon-btn" title="Quitar" aria-label={`Quitar ${i.name}`} style={{ color: 'var(--color-text-danger)' }} onClick={() => quitar(i.productId)}>
                                    <Trash2 size={16} />
                                </button>
                            ) : <span />}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
