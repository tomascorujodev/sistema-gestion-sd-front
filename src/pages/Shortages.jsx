import { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { Plus, Search, Trash2, FilterX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AddShortageModal from '../components/AddShortageModal';
import ConfirmationModal from '../components/ConfirmationModal';
import ColumnFilter from '../components/ColumnFilter';
import { VACIO, filtroActivo } from '../acreedores';
import '../Acreedores.css';

const ESTADOS = ['Pendiente', 'Resuelto', 'Cancelado'];

/** Al entrar: solo lo pendiente. "Ver solo pendientes" vuelve acá. */
const FILTROS_INICIALES = {
    date: { from: '', to: '' }, branch: [], supplier: [], invoice: '', product: '',
    quantity: { min: null, max: null }, note: '', status: ['Pendiente'],
};
const SIN_FILTROS = { ...FILTROS_INICIALES, status: [] };

/** "yyyy-mm-dd" en hora local, igual que la fecha que se muestra en la tabla. */
const diaLocal = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Valor de cada columna, para filtrar, ordenar y armar las opciones. */
const VALOR = {
    date: s => diaLocal(s.date),
    branch: s => s.branch || '',
    supplier: s => s.supplier?.name || '',
    invoice: s => s.invoiceNumber || '',
    product: s => s.missingProduct || '',
    quantity: s => Number(s.quantity) || 0,
    note: s => s.note || '',
    status: s => s.status || '',
};

const COLUMNAS = [
    { id: 'date', label: 'Fecha', kind: 'date' },
    { id: 'branch', label: 'Sucursal', kind: 'list' },
    { id: 'supplier', label: 'Proveedor', kind: 'list' },
    { id: 'invoice', label: 'Factura', kind: 'text' },
    { id: 'product', label: 'Producto', kind: 'text' },
    { id: 'quantity', label: 'Cant.', kind: 'range', align: 'right' },
    { id: 'note', label: 'Nota', kind: 'text' },
    { id: 'status', label: 'Estado', kind: 'list' },
];

function pasaFiltro(col, valor, filtro) {
    if (!filtroActivo(col.kind, filtro)) return true;
    if (col.kind === 'list') return filtro.includes(valor || VACIO);
    if (col.kind === 'text') return valor.toLowerCase().includes(filtro.trim().toLowerCase());
    if (col.kind === 'date') return (!filtro.from || valor >= filtro.from) && (!filtro.to || valor <= filtro.to);
    return (filtro.min == null || valor >= filtro.min) && (filtro.max == null || valor <= filtro.max);
}

const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default function Shortages({ isSubComponent = false, initialInvoice = null }) {
    const { user } = useAuth();
    const [shortages, setShortages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [isaddModalOpen, setIsAddModalOpen] = useState(false);
    const [filtros, setFiltros] = useState(FILTROS_INICIALES);
    const [sort, setSort] = useState({ key: 'date', dir: 'desc' });

    // Confirmation Modal state
    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: null,
        isDestructive: false
    });

    // Status update handling
    const [updatingStatusId, setUpdatingStatusId] = useState(null);

    useEffect(() => {
        if (initialInvoice) {
            setIsAddModalOpen(true);
        }
    }, [initialInvoice]);

    useEffect(() => {
        fetchShortages();
    }, [user]);

    const fetchShortages = async () => {
        try {
            setLoading(true);
            const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/shortages`);
            setShortages(response.data);
            setLoading(false);
        } catch (err) {
            console.error('Error fetching shortages:', err);
            setLoading(false);
        }
    };

    const confirmDelete = (id) => {
        setConfirmModal({
            isOpen: true,
            title: 'Eliminar Faltante',
            message: '¿Está seguro de que desea eliminar este faltante? Esta acción no se puede deshacer.',
            onConfirm: () => handleDelete(id),
            isDestructive: true
        });
    };

    const handleDelete = async (id) => {
        try {
            await axios.delete(`${import.meta.env.VITE_API_URL}/api/shortages/${id}`);
            setShortages(prev => prev.filter(s => s.id !== id));
            setConfirmModal({ ...confirmModal, isOpen: false });
        } catch (err) {
            console.error('Error deleting shortage:', err);
            alert('Error al eliminar el faltante.');
        }
    };

    const handleStatusChange = async (id, newStatus) => {
        try {
            setUpdatingStatusId(id);
            await axios.put(`${import.meta.env.VITE_API_URL}/api/shortages/${id}/status`, JSON.stringify(newStatus), {
                headers: { 'Content-Type': 'application/json' }
            });
            // Update local state
            setShortages(prev => prev.map(s => s.id === id ? { ...s, status: newStatus } : s));
            setUpdatingStatusId(null);
        } catch (err) {
            console.error('Error updating status:', err);
            setUpdatingStatusId(null);
            alert('Error al actualizar el estado.');
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'Pendiente': return '#f59e0b';
            case 'Resuelto': return '#10b981';
            case 'Cancelado': return '#ef4444';
            default: return '#6b7280';
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString('es-AR');
    };

    // Opciones de las columnas con casillas: los valores que hay en la tabla.
    const opciones = useMemo(() => {
        const o = {};
        COLUMNAS.filter(c => c.kind === 'list').forEach(c => {
            const valores = new Set(shortages.map(s => VALOR[c.id](s) || VACIO));
            if (c.id === 'status') ESTADOS.forEach(e => valores.add(e));
            o[c.id] = [...valores].sort((a, b) => a.localeCompare(b, 'es'));
        });
        return o;
    }, [shortages]);

    const filteredShortages = useMemo(() => {
        const t = searchTerm.trim().toLowerCase();
        const filas = shortages.filter(s =>
            (!t ||
                VALOR.product(s).toLowerCase().includes(t) ||
                VALOR.supplier(s).toLowerCase().includes(t) ||
                VALOR.invoice(s).toLowerCase().includes(t)) &&
            COLUMNAS.every(c => pasaFiltro(c, VALOR[c.id](s), filtros[c.id]))
        );
        const signo = sort.dir === 'asc' ? 1 : -1;
        const valor = VALOR[sort.key];
        return filas.sort((a, b) => {
            const va = valor(a), vb = valor(b);
            const r = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es');
            return r * signo;
        });
    }, [shortages, searchTerm, filtros, sort]);

    const enInicio = iguales(filtros, FILTROS_INICIALES) && !searchTerm;
    const sinFiltros = iguales(filtros, SIN_FILTROS) && !searchTerm;

    if (loading) return <div className="loading-container">Cargando faltantes...</div>;

    return (
        <div className={isSubComponent ? "" : "container"}>
            <ConfirmationModal
                isOpen={confirmModal.isOpen}
                onClose={() => setConfirmModal({ ...confirmModal, isOpen: false })}
                onConfirm={confirmModal.onConfirm}
                title={confirmModal.title}
                message={confirmModal.message}
                confirmText="Confirmar"
                isDestructive={confirmModal.isDestructive}
            />

            {!isSubComponent && (
                <div className="page-header">
                    <div>
                        <h1>Faltantes de Mercadería</h1>
                        <p>Registro y seguimiento de productos faltantes</p>
                    </div>
                </div>
            )}

            <div className="filters-bar" style={{ marginBottom: '1rem', display: 'flex', gap: '1rem', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ position: 'relative', width: '100%', maxWidth: '400px' }}>
                    <input
                        type="text"
                        placeholder="Buscar por producto, proveedor o factura..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="input-field"
                        style={{ paddingLeft: '2.5rem', width: '100%' }}
                    />
                    <Search size={20} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', pointerEvents: 'none' }} />
                </div>

                {/* Always show button but maybe different style if subcomponent */}
                <button onClick={() => setIsAddModalOpen(true)} className="btn btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Plus size={20} />
                    Registrar Faltante
                </button>
            </div>

            <div className="ap-acciones">
                <button type="button" className="btn btn-secondary" onClick={() => { setFiltros(FILTROS_INICIALES); setSearchTerm(''); }} disabled={enInicio}>
                    <FilterX size={18} /> Ver solo pendientes
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => { setFiltros(SIN_FILTROS); setSearchTerm(''); }} disabled={sinFiltros}>
                    Quitar todos los filtros
                </button>
                <span style={{ flex: 1 }} />
                <span className="ap-seleccion">{filteredShortages.length} de {shortages.length} faltantes</span>
            </div>

            <div className="table-container">
                <table className="data-table">
                    <thead>
                        <tr>
                            {COLUMNAS.map(c => (
                                <th key={c.id} className={c.align === 'right' ? 'ap-num' : ''}>
                                    <ColumnFilter
                                        label={c.label}
                                        kind={c.kind}
                                        value={filtros[c.id]}
                                        options={opciones[c.id] || []}
                                        onApply={(v) => setFiltros(f => ({ ...f, [c.id]: v }))}
                                        sortKey={c.id}
                                        sort={sort}
                                        onSort={(key, dir) => setSort({ key, dir })}
                                        align={c.align}
                                    />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {filteredShortages.length > 0 ? (
                            filteredShortages.map(item => (
                                <tr key={item.id}>
                                    <td>{formatDate(item.date)}</td>
                                    <td>{item.branch}</td>
                                    <td>{item.supplier?.name || '-'}</td>
                                    <td>{item.invoiceNumber}</td>
                                    <td style={{ fontWeight: 500 }}>{item.missingProduct}</td>
                                    <td className="ap-num">{item.quantity}</td>
                                    <td style={{ maxWidth: '200px', fontSize: '0.875rem', color: '#6b7280' }}>{item.note || '-'}</td>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                            <select
                                                disabled={updatingStatusId === item.id}
                                                value={item.status}
                                                onChange={(e) => handleStatusChange(item.id, e.target.value)}
                                                style={{
                                                    padding: '0.15rem 0.25rem',
                                                    borderRadius: '0.25rem',
                                                    border: `1px solid ${getStatusColor(item.status)}`,
                                                    color: getStatusColor(item.status),
                                                    fontWeight: 600,
                                                    fontSize: '0.875rem',
                                                    cursor: updatingStatusId === item.id ? 'wait' : 'pointer'
                                                }}
                                            >
                                                {ESTADOS.map(e => <option key={e} value={e}>{e}</option>)}
                                            </select>
                                            {item.status === 'Resuelto' && (
                                                <button
                                                    onClick={() => confirmDelete(item.id)}
                                                    className="icon-btn"
                                                    title="Eliminar faltante resuelto"
                                                    style={{ color: '#ef4444' }}
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={COLUMNAS.length} className="ap-sin-datos">
                                    {shortages.length ? 'No hay faltantes con estos filtros.' : 'No se encontraron registros de faltantes.'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <AddShortageModal
                isOpen={isaddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                onSuccess={fetchShortages}
                initialData={initialInvoice}
            />
        </div>
    );
}
