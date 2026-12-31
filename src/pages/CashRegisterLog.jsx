import { useState, useEffect } from 'react';
import axios from 'axios';
import { Plus, Trash2, CheckCircle } from 'lucide-react';
import ConfirmationModal from '../components/ConfirmationModal';
import EgresoModal from '../components/EgresoModal';
import '../Products.css';

export default function CashRegisterLog() {
    const [expenses, setExpenses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [deleteModal, setDeleteModal] = useState({ show: false, id: null });
    const [successModal, setSuccessModal] = useState({ show: false, message: '' });

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const expRes = await axios.get(`${import.meta.env.VITE_API_URL}/api/expenses`);
            setExpenses(expRes.data);
            setLoading(false);
        } catch (err) {
            console.error(err);
            setLoading(false);
        }
    };

    const handleGuardado = () => {
        fetchData();
        setIsModalOpen(false);
        setSuccessModal({ show: true, message: 'Egreso registrado correctamente.' });
    };

    const handleDelete = async () => {
        try {
            await axios.delete(`${import.meta.env.VITE_API_URL}/api/expenses/${deleteModal.id}`);
            setExpenses(expenses.filter(e => e.id !== deleteModal.id));
            setDeleteModal({ show: false, id: null });
        } catch (err) {
            alert('Error al eliminar registro');
        }
    };

    if (loading) return <div className="loading-container">Cargando registros...</div>;

    return (
        <div className="container">
            <ConfirmationModal
                isOpen={deleteModal.show}
                onClose={() => setDeleteModal({ show: false, id: null })}
                onConfirm={handleDelete}
                title="Eliminar Registro"
                message="¿Está seguro de eliminar este registro?"
                confirmText="Eliminar"
                isDestructive={true}
            />

            <div className="page-header">
                <h1>Registro de Caja</h1>
                <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
                    <Plus size={20} style={{ marginRight: '0.5rem' }} />
                    Registrar Egreso
                </button>
            </div>

            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Fecha</th>
                            <th>Rubro</th>
                            <th>Cuenta</th>
                            <th>Proveedor</th>
                            <th>Autorizante</th>
                            <th>Importe</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {expenses.map((item) => (
                            <tr key={item.id}>
                                <td>{new Date(item.date).toLocaleDateString('es-AR')}</td>
                                <td>
                                    {item.category && (
                                        <span className="badge" style={{ background: '#e0f2fe', color: '#0369a1' }}>
                                            {item.category.name}
                                        </span>
                                    )}
                                </td>
                                <td>{item.account?.name}</td>
                                <td>{item.supplier?.name}</td>
                                <td>{item.authorizer?.name}</td>
                                <td style={{ fontWeight: 600, color: '#dc2626' }}>
                                    -${item.amount.toLocaleString('es-AR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                                </td>
                                <td>
                                    <button className="icon-btn delete-btn" onClick={() => setDeleteModal({ show: true, id: item.id })}>
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {expenses.length === 0 && (
                            <tr>
                                <td colSpan="7" style={{ textAlign: 'center', padding: '2rem', color: '#6b7280' }}>
                                    No hay egresos registrados.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {isModalOpen && <EgresoModal onCerrar={() => setIsModalOpen(false)} onGuardado={handleGuardado} />}

            {successModal.show && (
                <div className="modal-overlay" style={{ zIndex: 3000 }}>
                    <div className="modal-content" style={{ maxWidth: '400px', textAlign: 'center' }}>
                        <div className="modal-body" style={{ padding: '3rem 2rem' }}>
                            <div style={{
                                width: '64px',
                                height: '64px',
                                backgroundColor: '#dcfce7',
                                borderRadius: '50%',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto 1.5rem'
                            }}>
                                <CheckCircle size={40} color="#166534" />
                            </div>
                            <h2 style={{
                                margin: '0 0 0.5rem 0',
                                color: '#111827'
                            }}>
                                ¡Operación Exitosa!
                            </h2>
                            <p style={{ color: '#4b5563', marginBottom: '2rem', lineHeight: '1.5' }}>
                                {successModal.message}
                            </p>
                            <button
                                onClick={() => setSuccessModal({ show: false, message: '' })}
                                className="btn btn-primary"
                                style={{
                                    width: '100%',
                                    padding: '0.75rem',
                                    border: 'none'
                                }}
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
