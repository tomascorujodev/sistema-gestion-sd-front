import { useState, useEffect } from 'react';
import axios from 'axios';
import { DollarSign, Trash2, Edit, AlertCircle, Save, X, CheckCircle, AlertTriangle } from 'lucide-react';
import '../Products.css';
import Pagination from '../components/Pagination';
import DiferenciaInicial from '../components/DiferenciaInicial';
import LoyaltyBranchSelect from '../components/LoyaltyBranchSelect';
import { centavos } from '../acreedores';
import { API, mensajeDeError } from '../facturacion';
import { SIN_DIFERENCIA, ajusteDe, diferenciaDe, errorDiferencia, textoAjuste } from '../saldoInicial';

export default function AdminDashboard() {
    const [cashRegisters, setCashRegisters] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [editingId, setEditingId] = useState(null);
    const [filterStatus, setFilterStatus] = useState('all');
    const [filterBranch, setFilterBranch] = useState('');
    const [sucursales, setSucursales] = useState([]);
    const [diferencia, setDiferencia] = useState(SIN_DIFERENCIA);
    const [uncontrolledSum, setUncontrolledSum] = useState(0);
    const [successModal, setSuccessModal] = useState({ show: false, message: '', type: 'success' });

    // Pagination state
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);
    const [formData, setFormData] = useState({
        shift: 'Mañana',
        initialBalance: '',
        cashSales: '',
        expenses: '',
        billCount: '',
        cashWithdrawals: '',
        withdrawalEmployeeId: '',
        status: 'Pendiente'
    });

    useEffect(() => {
        fetchCashRegisters();
        fetchEmployees();
    }, [page, pageSize, filterStatus, filterBranch]);

    useEffect(() => {
        axios.get(`${API}/api/store-branches`).then(({ data }) => setSucursales(data)).catch(() => setSucursales([]));
    }, []);

    const nombreSucursal = (codigo) => sucursales.find((s) => s.code === codigo)?.name || codigo || '-';

    const fetchCashRegisters = async () => {
        try {
            setLoading(true);
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/cashregister`, {
                params: { page, pageSize, status: filterStatus, branch: filterBranch || undefined }
            });
            if (response.data.items) {
                setCashRegisters(response.data.items);
                setTotalPages(response.data.totalPages);
                setTotalRecords(response.data.totalCount);
                setUncontrolledSum(response.data.uncontrolledSum || 0);
            } else {
                setCashRegisters(response.data);
            }
            setLoading(false);
        } catch (err) {
            console.error(err);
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

    const handleDelete = async (id) => {
        if (window.confirm('¿Está seguro de eliminar este registro?')) {
            try {
                await axios.delete(`${import.meta.env.VITE_API_URL}/api/cashregister/${id}`);
                fetchCashRegisters(); // borrar también puede cambiar la diferencia del anterior
            } catch (err) {
                alert('Failed to delete entry');
            }
        }
    };

    const handleEdit = (cr) => {
        setEditingId(cr.id);
        setDiferencia(diferenciaDe(cr));
        setFormData({
            shift: cr.shift,
            branch: cr.branch || '',
            sinSucursal: !cr.branch,
            initialBalance: centavos(cr.initialBalance - (cr.initialAdjustment || 0)), // sin la diferencia
            nextShiftAdjustment: cr.nextShiftAdjustment || 0,
            cashSales: cr.cashSales,
            expenses: cr.expenses,
            billCount: cr.billCount,
            cashWithdrawals: cr.cashWithdrawals,
            withdrawalEmployeeId: cr.withdrawalEmployeeId || '',
            status: cr.status || 'Pendiente'
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelEdit = () => {
        setEditingId(null);
        setFormData({
            shift: 'Mañana',
            initialBalance: '',
            cashSales: '',
            expenses: '',
            billCount: '',
            cashWithdrawals: '',
            withdrawalEmployeeId: '',
            status: 'Pendiente'
        });
    };

    const calculateBalanceDifference = () => {
        const initial = (parseFloat(formData.initialBalance) || 0) + ajusteDe(diferencia);
        const sales = parseFloat(formData.cashSales) || 0;
        const expenses = parseFloat(formData.expenses) || 0;
        const bills = parseFloat(formData.billCount) || 0;
        const withdrawals = parseFloat(formData.cashWithdrawals) || 0;

        const expectedBalance = initial + sales - expenses;
        const actualBalance = bills + withdrawals + (formData.nextShiftAdjustment || 0);
        return (expectedBalance - actualBalance).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const calculateTotalWithdrawals = () => {
        const withdrawals = parseFloat(formData.cashWithdrawals) || 0;
        return withdrawals.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const base = parseFloat(formData.initialBalance) || 0;
        const invalida = errorDiferencia(diferencia, base);
        if (invalida) {
            setSuccessModal({ show: true, message: invalida, type: 'error' });
            return;
        }
        try {
            const data = {
                shift: formData.shift,
                branch: formData.branch || null,
                initialBalance: centavos(base + ajusteDe(diferencia)),
                initialAdjustment: ajusteDe(diferencia),
                initialAdjustmentNote: diferencia.nota,
                cashSales: parseFloat(formData.cashSales),
                expenses: parseFloat(formData.expenses),
                billCount: parseFloat(formData.billCount),
                cashWithdrawals: parseFloat(formData.cashWithdrawals),
                withdrawalEmployeeId: formData.withdrawalEmployeeId ? parseInt(formData.withdrawalEmployeeId) : null,
                status: formData.status,
                id: editingId
            };

            await axios.put(`${import.meta.env.VITE_API_URL}/api/cashregister/${editingId}`, data);

            setSuccessModal({
                show: true,
                message: 'El registro ha sido actualizado correctamente.',
                type: 'success'
            });

            setEditingId(null);
            fetchCashRegisters();
        } catch (err) {
            console.error(err);
            setSuccessModal({
                show: true,
                message: mensajeDeError(err, 'Hubo un error al actualizar el registro. Intente nuevamente.'),
                type: 'error'
            });
        }
    };

    const handlePageChange = (newPage) => {
        if (newPage >= 1 && newPage <= totalPages) {
            setPage(newPage);
        }
    };

    const handlePageSizeChange = (size) => {
        setPageSize(size);
        setPage(1);
    };

    const handleStatusChange = async (id, newStatus) => {
        try {
            await axios.put(`${import.meta.env.VITE_API_URL}/api/cashregister/${id}/status`, `"${newStatus}"`, {
                headers: { 'Content-Type': 'application/json' }
            });

            // Optimistic update
            setCashRegisters(cashRegisters.map(cr =>
                cr.id === id ? { ...cr, status: newStatus, isEdited: true } : cr
            ));

            // If status changed to/from 'Controlado', we should refresh to update the Uncontrolled Sum
            if (newStatus === 'Controlado' || newStatus !== 'Controlado') {
                fetchCashRegisters();
            } else {
                setSuccessModal({ show: true, message: 'Estado actualizado correctamente.', type: 'success' });
                setTimeout(() => setSuccessModal({ show: false, message: '', type: 'success' }), 2000);
            }

        } catch (err) {
            console.error(err);
            setSuccessModal({ show: true, message: 'Error al actualizar el estado.', type: 'error' });
        }
    };

    if (loading && !cashRegisters.length && page === 1) return <div className="loading-container">Loading...</div>;

    return (
        <div className="container">
            <div className="page-header">
                <h1>Historial de Caja</h1>
                <div style={{ fontSize: '0.9rem', color: '#64748b', marginTop: '0.5rem' }}>
                    {totalRecords} {totalRecords === 1 ? 'registro' : 'registros'} en total
                </div>
            </div>

            <div style={{ background: '#fff7ed', padding: '1rem', borderRadius: '0.5rem', border: '1px solid #ffedd5', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ background: '#fb923c', padding: '0.5rem', borderRadius: '0.375rem', color: 'white' }}>
                        <DollarSign size={20} />
                    </div>
                    <div>
                        <div style={{ fontSize: '0.875rem', color: '#9a3412', fontWeight: 600 }}>Suma de Sobres No Controlados</div>
                        <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#c2410c' }}>${uncontrolledSum.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</div>
                    </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#ea580c' }}>
                    Incluye cierres pendientes y retirados no verificados.
                </div>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
                {['all', 'Pendiente', 'Retirado', 'Controlado'].map(status => (
                    <button
                        key={status}
                        onClick={() => setFilterStatus(status)}
                        className={`btn ${filterStatus === status ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ textTransform: 'capitalize' }}
                    >
                        {status === 'all' ? 'Todos' : status}
                    </button>
                ))}
                <select className="form-select" style={{ marginLeft: 'auto', width: 'auto' }} value={filterBranch} aria-label="Filtrar por sucursal"
                    onChange={(e) => { setFilterBranch(e.target.value); setPage(1); }}>
                    <option value="">Todas las sucursales</option>
                    {sucursales.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}
                </select>
            </div>

            {editingId && (
                <div style={{ background: 'white', padding: '2rem', borderRadius: '0.5rem', boxShadow: '0 4px 6px rgba(0,0,0,0.1)', marginBottom: '2rem', border: '2px solid var(--primary-color)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Editar Cierre{!formData.sinSucursal && ` · ${nombreSucursal(formData.branch)}`}</h2>
                        <button onClick={handleCancelEdit} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6b7280' }}>
                            <X size={24} />
                        </button>
                    </div>

                    <form onSubmit={handleSubmit}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1.5rem', marginBottom: '1.5rem' }}>
                            {formData.sinSucursal && (
                                <div style={{ gridColumn: '1 / -1' }}>
                                    <label className="input-label">Sucursal * (este cierre viejo no la tiene guardada)</label>
                                    <LoyaltyBranchSelect elegida={formData.branch} sucursales={sucursales}
                                        onChange={(branch) => setFormData({ ...formData, branch })} />
                                </div>
                            )}
                            <div>
                                <label className="input-label">Turno *</label>
                                <select
                                    value={formData.shift}
                                    onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                                    className="input-field"
                                    required
                                >
                                    <option value="Mañana">Mañana</option>
                                    <option value="Tarde">Tarde</option>
                                </select>
                            </div>
                            <div>
                                <label className="input-label">Saldo Inicial (del cierre anterior) *</label>
                                <input
                                    type="number"
                                    value={formData.initialBalance}
                                    onChange={(e) => setFormData({ ...formData, initialBalance: e.target.value })}
                                    className="input-field"
                                    step="0.01"
                                    required
                                />
                            </div>
                            <div>
                                <label className="input-label">Efectivo + Cobranzas *</label>
                                <input
                                    type="number"
                                    value={formData.cashSales}
                                    onChange={(e) => setFormData({ ...formData, cashSales: e.target.value })}
                                    className="input-field"
                                    step="0.01"
                                    required
                                />
                            </div>
                            <div>
                                <label className="input-label">Egresos (Editable) *</label>
                                <input
                                    type="number"
                                    value={formData.expenses}
                                    onChange={(e) => setFormData({ ...formData, expenses: e.target.value })}
                                    className="input-field"
                                    step="0.01"
                                    required
                                    style={{ borderColor: 'var(--primary-color)', backgroundColor: '#f0f9ff' }}
                                />
                            </div>
                            <div>
                                <label className="input-label">Arqueo de Billetes *</label>
                                <input
                                    type="number"
                                    value={formData.billCount}
                                    onChange={(e) => setFormData({ ...formData, billCount: e.target.value })}
                                    className="input-field"
                                    step="0.01"
                                    required
                                />
                            </div>
                            <div>
                                <label className="input-label">Retiros en Efectivo *</label>
                                <input
                                    type="number"
                                    value={formData.cashWithdrawals}
                                    onChange={(e) => setFormData({ ...formData, cashWithdrawals: e.target.value })}
                                    className="input-field"
                                    step="0.01"
                                    required
                                />
                            </div>
                            <div>
                                <label className="input-label">Retiro Hecho Por</label>
                                <select
                                    value={formData.withdrawalEmployeeId}
                                    onChange={(e) => setFormData({ ...formData, withdrawalEmployeeId: e.target.value })}
                                    className="input-field"

                                >
                                    <option value="">Seleccionar empleado</option>
                                    {employees.map(emp => (
                                        <option key={emp.id} value={emp.id}>{emp.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="input-label">Estado</label>
                                <select
                                    value={formData.status}
                                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                                    className="input-field"
                                >
                                    <option value="Pendiente">Pendiente</option>
                                    <option value="Retirado">Retirado</option>
                                    <option value="Controlado">Controlado</option>
                                </select>
                            </div>
                            <DiferenciaInicial base={parseFloat(formData.initialBalance) || 0} valor={diferencia} onChange={setDiferencia} />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '2rem' }}>
                            <div style={{ background: '#eef2ff', padding: '1rem', borderRadius: '0.5rem', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>Diferencia Calculada</div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary-color)' }}>
                                    ${calculateBalanceDifference()}
                                </div>
                            </div>
                            <div style={{ background: '#eef2ff', padding: '1rem', borderRadius: '0.5rem', textAlign: 'center' }}>
                                <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>Total Retiros</div>
                                <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--primary-color)' }}>
                                    ${calculateTotalWithdrawals()}
                                </div>
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                            <button type="button" onClick={handleCancelEdit} className="btn btn-secondary">
                                Cancelar
                            </button>
                            <button type="submit" className="btn btn-primary">
                                <Save size={18} style={{ marginRight: '0.5rem' }} />
                                Guardar Cambios
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="table-container" style={{ overflowX: 'auto' }}>
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Sucursal</th>
                            <th>Turno</th>
                            <th>Saldo Inicial</th>
                            <th>Efectivo + Cobranzas</th>
                            <th>Egresos</th>
                            <th>Arqueo Billetes</th>
                            <th>Retiros Efectivo</th>
                            <th>Diferencia</th>
                            <th>Retiro Por</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {cashRegisters.map((item) => (
                            <tr key={item.id} style={item.isEdited ? { backgroundColor: '#fffbeb' } : {}}>
                                <td>{new Date(item.date).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })}</td>
                                <td>{nombreSucursal(item.branch)}</td>
                                <td>
                                    {item.shift}
                                    {item.createdByAdmin && <div><span className="badge badge--info">Cerrado por admin {item.createdBy}</span></div>}
                                </td>
                                <td>
                                    ${item.initialBalance.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                                    {!!item.initialAdjustment && (
                                        <div><span className="badge badge--warning" title={item.initialAdjustmentNote || undefined}>Saldo inicial editado ({textoAjuste(item.initialAdjustment)})</span></div>
                                    )}
                                </td>
                                <td>${item.cashSales.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td>${item.expenses.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td>${item.billCount.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td>${item.cashWithdrawals.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                <td style={{ color: item.balanceDifference != 0 ? '#dc2626' : '#059669', fontWeight: 600 }}>
                                    ${item.balanceDifference.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                                    {!!item.nextShiftAdjustment && (
                                        <div><span className="badge badge--warning">Corregido por el turno siguiente ({textoAjuste(item.nextShiftAdjustment)})</span></div>
                                    )}
                                </td>
                                <td>{item.withdrawalEmployee?.name || '-'}</td>
                                <td>
                                    <select
                                        value={item.status || 'Pendiente'}
                                        onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                        style={{
                                            padding: '0.25rem 0.5rem',
                                            borderRadius: '9999px',
                                            fontSize: '0.75rem',
                                            fontWeight: 600,
                                            backgroundColor: item.status === 'Controlado' ? '#dcfce7' : item.status === 'Retirado' ? '#f3f4f6' : '#fef3c7',
                                            color: item.status === 'Controlado' ? '#166534' : item.status === 'Retirado' ? '#374151' : '#92400e',
                                            border: 'none',
                                            cursor: 'pointer',
                                            outline: 'none'
                                        }}
                                    >
                                        <option value="Pendiente">Pendiente</option>
                                        <option value="Retirado">Retirado</option>
                                        <option value="Controlado">Controlado</option>
                                    </select>
                                    {item.isEdited && (
                                        <div style={{ display: 'flex', alignItems: 'center', color: '#d97706', fontSize: '0.7rem', fontWeight: 600, marginTop: '0.25rem' }}>
                                            <AlertCircle size={10} style={{ marginRight: '2px' }} /> Editado{item.lastEditedBy && ` por ${item.lastEditedBy}`}
                                        </div>
                                    )}
                                </td>
                                <td>
                                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                                        <button
                                            className="icon-btn edit-btn"
                                            onClick={() => handleEdit(item)}
                                            style={{ color: '#2563eb' }}
                                            title="Editar"
                                        >
                                            <Edit size={16} />
                                        </button>
                                        <button
                                            className="icon-btn delete-btn"
                                            onClick={() => handleDelete(item.id)}
                                            title="Eliminar"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {cashRegisters.length === 0 && (
                            <tr>
                                <td colSpan="12" style={{ textAlign: 'center', padding: '2rem', color: '#6b7280' }}>
                                    No hay registros de caja aún
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <Pagination
                page={page}
                totalPages={totalPages}
                totalRecords={totalRecords}
                pageSize={pageSize}
                pageSizeOptions={[10, 20, 50, 100]}
                onPageChange={handlePageChange}
                onPageSizeChange={handlePageSizeChange}
                standalone
            />

            {successModal.show && (
                <div className="modal-overlay" style={{ zIndex: 3000 }}>
                    <div className="modal-content" style={{ maxWidth: '400px', textAlign: 'center' }}>
                        <div className="modal-body" style={{ padding: '3rem 2rem' }}>
                            <div style={{
                                width: '64px',
                                height: '64px',
                                backgroundColor: successModal.type === 'success' ? 'var(--color-bg-success-subtle)' : 'var(--color-bg-danger-subtle)',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 1.5rem'
                            }}>
                                {successModal.type === 'success' ? (
                                    <CheckCircle size={40} color="#166534" />
                                ) : (
                                    <AlertTriangle size={40} color="#991b1b" />
                                )}
                            </div>
                            <h2 style={{
                                margin: '0 0 0.5rem 0',
                                color: '#111827'
                            }}>
                                {successModal.type === 'success' ? '¡Operación Exitosa!' : 'Error'}
                            </h2>
                            <p style={{ color: '#4b5563', marginBottom: '2rem', lineHeight: '1.5' }}>
                                {successModal.message}
                            </p>
                            <button
                                onClick={() => setSuccessModal({ ...successModal, show: false })}
                                className={`btn btn-block ${successModal.type === 'success' ? 'btn-primary' : 'btn-danger'}`}
                            >
                                Aceptar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
