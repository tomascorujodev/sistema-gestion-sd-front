import { useState, useEffect } from 'react';
import axios from 'axios';
import { Save, AlertCircle } from 'lucide-react';
import ConfirmationModal from './ConfirmationModal';
import CompraConItems from './CompraConItems';
import { hoy, sumarDias } from '../fechas';
import useSucursalOperando from '../useSucursalOperando';
import usePedidosSinFactura, { textoPedido } from '../usePedidosSinFactura';

export default function InvoiceUpload({ onSuccess, onAddShortage }) {
    // Initial state
    const initialState = {
        tipo: 'Compra',
        supplierId: '',
        pedidoId: '',
        otherCreditorId: '',
        concept: '',
        invoiceNumber: '',
        entryDate: hoy(),
        dueDate: '',
        totalAmount: '',
        hasShortages: false,
        stockpiled: false,
        branch: ''
    };

    const [formData, setFormData] = useState(initialState);
    const [suppliers, setSuppliers] = useState([]);
    const [acreedores, setAcreedores] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [successModal, setSuccessModal] = useState(false);
    // Un Operator carga para su sucursal; un Admin la elige.
    const { propia, sucursales } = useSucursalOperando();

    useEffect(() => {
        fetchSuppliers();
    }, []);

    const fetchSuppliers = async () => {
        try {
            const [response, otros] = await Promise.all([
                axios.get(`${import.meta.env.VITE_API_URL}/api/suppliers`),
                axios.get(`${import.meta.env.VITE_API_URL}/api/othercreditors`),
            ]);
            setSuppliers(response.data);
            setAcreedores(otros.data.filter(a => a.isActive));
        } catch (err) {
            console.error('Error fetching suppliers:', err);
            setError('Error al cargar proveedores');
        }
    };

    const esProveedor = formData.tipo === 'Proveedor';
    const pedidos = usePedidosSinFactura(esProveedor ? formData.supplierId : '');

    const handleSupplierChange = (e) => {
        const id = e.target.value;
        const lista = esProveedor ? suppliers : acreedores;
        const elegido = lista.find(s => s.id === parseInt(id));

        let dueDate = formData.dueDate;
        if (elegido && formData.entryDate) {
            dueDate = sumarDias(formData.entryDate, elegido.paymentDueDays || 0);
        }

        setFormData({
            ...formData,
            [esProveedor ? 'supplierId' : 'otherCreditorId']: id,
            pedidoId: '',
            dueDate
        });
    };

    const cambiarTipo = (tipo) => setFormData({ ...formData, tipo, supplierId: '', pedidoId: '', otherCreditorId: '', hasShortages: false, stockpiled: false });

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const { tipo: _tipo, pedidoId, ...datos } = formData;
            const payload = {
                ...datos,
                supplierId: esProveedor ? parseInt(formData.supplierId) : null,
                otherCreditorId: esProveedor ? null : parseInt(formData.otherCreditorId),
                concept: formData.concept.trim() || null,
                branch: propia || formData.branch || null,
                stockpiled: esProveedor && formData.stockpiled,
                totalAmount: parseFloat(formData.totalAmount),
                paidAmount: 0,
                status: 'Pendiente',
                entryDate: new Date(formData.entryDate).toISOString(),
                dueDate: new Date(formData.dueDate).toISOString()
            };

            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/supplierinvoices`, payload, { params: pedidoId ? { pedidoId } : {} });

            setLoading(false);
            setFormData({ ...initialState, tipo: formData.tipo, branch: formData.branch }); // Reset form; tipo y sucursal quedan

            if (payload.hasShortages && onAddShortage) {
                // Trigger shortage modal with the new invoice details
                onAddShortage(response.data);
            } else {
                // Only show success modal if NOT redirecting to shortages
                setSuccessModal(true);
            }

            if (onSuccess) onSuccess();

        } catch (err) {
            console.error('Error uploading invoice:', err);
            setError(typeof err.response?.data === 'string' ? err.response.data : 'Error al cargar la factura. Verifique los datos.');
            setLoading(false);
        }
    };

    return (
        <div className="invoice-upload-container" style={{ maxWidth: formData.tipo === 'Compra' ? '1100px' : '800px', margin: '0 auto', background: 'white', padding: '2rem', borderRadius: '0.5rem', boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)' }}>
            <ConfirmationModal
                isOpen={successModal}
                onClose={() => setSuccessModal(false)}
                onConfirm={() => setSuccessModal(false)}
                title="Factura Cargada"
                message="La factura se ha guardado correctamente en el sistema."
                confirmText="Aceptar"
                isDestructive={false}
                hideCancel={true}
            />
            <h2 style={{ marginBottom: '1.5rem', fontSize: '1.25rem', fontWeight: 600, color: '#1e293b' }}>Carga de Facturas y Remitos</h2>

            <div className="tabs-container" style={{ marginBottom: '1.5rem' }} role="radiogroup" aria-label="Tipo de acreedor">
                {[['Compra', 'Compra con productos'], ['Proveedor', 'Factura sin productos'], ['Otro acreedor', 'Gasto de otro acreedor']].map(([t, label]) => (
                    <button key={t} type="button" role="radio" aria-checked={formData.tipo === t}
                        className={`tab-button ${formData.tipo === t ? 'active' : ''}`} onClick={() => cambiarTipo(t)}>
                        {label}
                    </button>
                ))}
            </div>

            {formData.tipo === 'Compra' ? <CompraConItems onSuccess={onSuccess} /> : (<>

            {error && (
                <div style={{ padding: '1rem', background: '#fee2e2', border: '1px solid #fecaca', borderRadius: '0.5rem', color: '#991b1b', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <AlertCircle size={20} />
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="invoice-form responsive-form-grid">
                <div className="form-grid-container">
                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>{esProveedor ? 'Proveedor' : 'Acreedor'}</label>
                        <select
                            value={esProveedor ? formData.supplierId : formData.otherCreditorId}
                            onChange={handleSupplierChange}
                            required
                            className="input-field"
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                        >
                            <option value="">{esProveedor ? 'Seleccione Proveedor' : 'Seleccione Acreedor'}</option>
                            {(esProveedor ? suppliers : acreedores).map(s => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>{esProveedor ? 'Nro. Factura' : 'Nro. Comprobante (opcional)'}</label>
                        <input
                            type="text"
                            value={formData.invoiceNumber}
                            onChange={e => setFormData({ ...formData, invoiceNumber: e.target.value })}
                            required={esProveedor}
                            className="input-field"
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                        />
                    </div>

                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>Fecha Ingreso</label>
                        <input
                            type="date"
                            value={formData.entryDate}
                            onChange={e => setFormData({ ...formData, entryDate: e.target.value })}
                            required
                            className="input-field"
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                        />
                    </div>

                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>Fecha Vencimiento</label>
                        <input
                            type="date"
                            value={formData.dueDate}
                            onChange={e => setFormData({ ...formData, dueDate: e.target.value })}
                            required
                            className="input-field"
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                        />
                    </div>

                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>Importe Total</label>
                        <div style={{ position: 'relative' }}>
                            <span style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}>$</span>
                            <input
                                type="number"
                                step="0.01"
                                value={formData.totalAmount}
                                onChange={e => setFormData({ ...formData, totalAmount: e.target.value })}
                                required
                                className="input-field"
                                style={{ width: '100%', padding: '0.5rem 0.5rem 0.5rem 2rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                            />
                        </div>
                    </div>

                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>{esProveedor ? 'Concepto (opcional)' : 'Concepto'}</label>
                        <input
                            type="text"
                            value={formData.concept}
                            onChange={e => setFormData({ ...formData, concept: e.target.value })}
                            required={!esProveedor}
                            maxLength={200}
                            placeholder={esProveedor ? '' : 'Ej.: Alquiler diciembre'}
                            className="input-field"
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                        />
                    </div>

                    <div className="form-group">
                        <label style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>Sucursal</label>
                        {propia ? (
                            <input type="text" value={propia} readOnly className="input-field"
                                style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1', background: '#f1f5f9' }} />
                        ) : (
                            <select
                                value={formData.branch}
                                onChange={e => setFormData({ ...formData, branch: e.target.value })}
                                required
                                className="input-field"
                                style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}
                            >
                                <option value="">Elegir sucursal…</option>
                                {sucursales.map(s => <option key={s.id} value={s.code}>{s.name}</option>)}
                            </select>
                        )}
                    </div>
                </div>

                {pedidos.length > 0 && (
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                    <label htmlFor="factura-pedido" style={{ display: 'block', marginBottom: '0.5rem', fontWeight: 500, color: '#334155' }}>¿Es de un pedido?</label>
                    <select id="factura-pedido" className="input-field" value={formData.pedidoId}
                        onChange={e => setFormData({ ...formData, pedidoId: e.target.value })}
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '0.375rem', border: '1px solid #cbd5e1' }}>
                        <option value="">No es de un pedido</option>
                        {pedidos.map(p => <option key={p.id} value={p.id}>{textoPedido(p)}</option>)}
                    </select>
                </div>
                )}

                {esProveedor && (
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 500, color: '#334155' }}>
                        <input
                            type="checkbox"
                            checked={formData.stockpiled}
                            onChange={e => setFormData({ ...formData, stockpiled: e.target.checked })}
                            style={{ width: '1.25rem', height: '1.25rem' }}
                        />
                        En acopio
                    </label>
                    <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '0.25rem', marginLeft: '1.75rem' }}>
                        La mercadería queda guardada en el proveedor. Cuando llegue, un administrador la pasa a "Recibido" en Acreedores pendientes.
                    </p>
                </div>
                )}

                {esProveedor && (
                <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontWeight: 500, color: '#334155' }}>
                        <input
                            type="checkbox"
                            checked={formData.hasShortages}
                            onChange={e => setFormData({ ...formData, hasShortages: e.target.checked })}
                            style={{ width: '1.25rem', height: '1.25rem' }}
                        />
                        Registrar Faltantes
                    </label>
                    <p style={{ fontSize: '0.875rem', color: '#64748b', marginTop: '0.25rem', marginLeft: '1.75rem' }}>
                        Si marca esta opción, se abrirá el formulario de faltantes al guardar la factura.
                    </p>
                </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                        type="submit"
                        disabled={loading}
                        className="btn btn-primary"
                        style={{ padding: '0.75rem 1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem', opacity: loading ? 0.7 : 1 }}
                    >
                        <Save size={20} />
                        {loading ? 'Guardando...' : 'Guardar Factura'}
                    </button>
                </div>
            </form>
            </>)}
        </div>
    );
}
