import { useEffect, useState } from 'react';
import axios from 'axios';
import { Plus, Edit, Trash2, AlertCircle } from 'lucide-react';
import ConfirmationModal from './ConfirmationModal';
import { API, mensajeDeError } from '../acreedores';

const VACIO = { name: '', cuit: '', phone: '', contactInfo: '', paymentDueDays: 0, isActive: true };

/** Entidades → Otros acreedores (alquiler, servicios, préstamos...). */
export default function OtherCreditorsTab() {
    const [acreedores, setAcreedores] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [editando, setEditando] = useState(null); // null cerrado; {} nuevo; objeto = edición
    const [form, setForm] = useState(VACIO);
    const [aBorrar, setABorrar] = useState(null);

    const cargar = async () => {
        try {
            const r = await axios.get(`${API}/api/othercreditors`);
            setAcreedores(r.data);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar los acreedores.'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { cargar(); }, []);

    const abrir = (a) => {
        setEditando(a || {});
        setForm(a ? { ...VACIO, ...a, cuit: a.cuit || '', phone: a.phone || '', contactInfo: a.contactInfo || '' } : VACIO);
        setError('');
    };

    const guardar = async (e) => {
        e.preventDefault();
        try {
            if (editando?.id) await axios.put(`${API}/api/othercreditors/${editando.id}`, { ...form, id: editando.id });
            else await axios.post(`${API}/api/othercreditors`, form);
            setEditando(null);
            cargar();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo guardar.'));
        }
    };

    const borrar = async () => {
        try {
            await axios.delete(`${API}/api/othercreditors/${aBorrar}`);
            cargar();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo eliminar.'));
        } finally {
            setABorrar(null);
        }
    };

    if (loading) return <div className="loading-container">Cargando acreedores...</div>;

    return (
        <div>
            <ConfirmationModal
                isOpen={aBorrar !== null}
                onClose={() => setABorrar(null)}
                onConfirm={borrar}
                title="Eliminar acreedor"
                message="¿Eliminar este acreedor? Si tiene pagos cargados no se puede: desactivalo."
                confirmText="Eliminar"
                isDestructive={true}
            />
            {error && !editando && <div className="error-message"><AlertCircle size={16} /> {error}</div>}
            <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
                <button className="btn btn-primary" onClick={() => abrir(null)}>
                    <Plus size={16} style={{ marginRight: '0.5rem' }} />
                    Agregar acreedor
                </button>
            </div>

            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            <th>Nombre</th>
                            <th>CUIT</th>
                            <th>Teléfono</th>
                            <th>Días de pago</th>
                            <th>Contacto</th>
                            <th>Estado</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {acreedores.map(a => (
                            <tr key={a.id}>
                                <td>{a.name}</td>
                                <td>{a.cuit || '-'}</td>
                                <td>{a.phone || '-'}</td>
                                <td>{a.paymentDueDays}</td>
                                <td>{a.contactInfo || '-'}</td>
                                <td><span className={`status-badge ${a.isActive ? 'success' : ''}`}>{a.isActive ? 'Activo' : 'Inactivo'}</span></td>
                                <td>
                                    <div className="action-buttons">
                                        <button className="icon-btn edit-btn" onClick={() => abrir(a)} aria-label="Editar"><Edit size={16} /></button>
                                        <button className="icon-btn delete-btn" onClick={() => setABorrar(a.id)} aria-label="Eliminar"><Trash2 size={16} /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {acreedores.length === 0 && (
                            <tr><td colSpan="7" style={{ textAlign: 'center', padding: '1rem', color: '#6b7280' }}>No hay acreedores cargados.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {editando && (
                <div className="modal-overlay">
                    <div className="modal-content">
                        <div className="modal-header">
                            <h2>{editando.id ? 'Editar acreedor' : 'Agregar acreedor'}</h2>
                            <button onClick={() => setEditando(null)} className="close-btn" aria-label="Cerrar">X</button>
                        </div>
                        <form onSubmit={guardar} className="modal-form">
                            <div className="modal-body">
                                {error && <div className="error-message"><AlertCircle size={16} /> {error}</div>}
                                <div className="form-group">
                                    <label>Nombre</label>
                                    <input type="text" className="input-field" value={form.name} required maxLength={200}
                                        onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Ej.: Alquiler local Independencia" />
                                </div>
                                <div className="form-group">
                                    <label>CUIT</label>
                                    <input type="text" className="input-field" value={form.cuit} onChange={e => setForm({ ...form, cuit: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label>Teléfono</label>
                                    <input type="text" className="input-field" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label>Días a pagar</label>
                                    <input type="number" min="0" className="input-field" value={form.paymentDueDays} required
                                        onChange={e => setForm({ ...form, paymentDueDays: parseInt(e.target.value) || 0 })} />
                                </div>
                                <div className="form-group">
                                    <label>Información de contacto</label>
                                    <input type="text" className="input-field" value={form.contactInfo} onChange={e => setForm({ ...form, contactInfo: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} />
                                        Activo (aparece al cargar pagos pendientes)
                                    </label>
                                </div>
                            </div>
                            <div className="modal-footer">
                                <button type="button" onClick={() => setEditando(null)} className="btn btn-secondary">Cancelar</button>
                                <button type="submit" className="btn btn-primary">Guardar</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
