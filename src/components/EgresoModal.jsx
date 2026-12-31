import { useEffect, useState } from 'react';
import axios from 'axios';
import { X } from 'lucide-react';
import MontoInput from './MontoInput';
import { API, mensajeDeError } from '../facturacion';
import '../Facturacion.css';
import '../Acreedores.css';

const LISTAS = [
    ['categoryId', 'Rubro', 'referenceentities?type=Category'],
    ['accountId', 'Cuenta', 'referenceentities?type=Account'],
    ['supplierId', 'Proveedor', 'suppliers'],
    ['authorizerId', 'Autorizante', 'referenceentities?type=Authorizer'],
];

/** Alta de un egreso (Registro de Caja y Caja Grande). Si la Caja Grande está en marcha, lo descuenta. */
export default function EgresoModal({ onCerrar, onGuardado }) {
    const [f, setF] = useState({ amount: null, categoryId: '', accountId: '', supplierId: '', authorizerId: '', description: '' });
    const [listas, setListas] = useState({});
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        Promise.all(LISTAS.map(([, , url]) => axios.get(`${API}/api/${url}`)))
            .then((rs) => setListas(Object.fromEntries(rs.map((r, i) => [LISTAS[i][0], r.data]))))
            .catch((err) => setError(mensajeDeError(err, 'No se pudieron cargar las listas.')));
    }, []);

    const guardar = async (e) => {
        e.preventDefault();
        if (!f.amount) { setError('Cargá el importe.'); return; }
        setGuardando(true);
        setError('');
        try {
            await axios.post(`${API}/api/expenses`, {
                amount: f.amount,
                description: f.description.trim(),
                ...Object.fromEntries(LISTAS.map(([campo]) => [campo, f[campo] ? Number(f[campo]) : null])),
            });
            onGuardado();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo registrar el egreso.'));
            setGuardando(false);
        }
    };

    return (
        <div className="modal-overlay">
            <form className="modal-content" style={{ maxWidth: '640px' }} role="dialog" aria-modal="true" aria-labelledby="egreso-title" onSubmit={guardar}>
                <div className="modal-header">
                    <h2 id="egreso-title" className="modal-title">Registrar egreso</h2>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar" disabled={guardando}><X /></button>
                </div>
                <div className="modal-body">
                    {error && <div className="notice notice--danger" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}
                    <div className="fact-form">
                        <div className="form-group fact-form__full">
                            <span className="input-label">Importe *</span>
                            <MontoInput value={f.amount} onChange={(v) => setF((x) => ({ ...x, amount: v }))} ariaLabel="Importe" autoFocus />
                            <p className="fact-note">Se registra con la fecha y hora de este momento.</p>
                        </div>
                        {LISTAS.map(([campo, label]) => (
                            <label key={campo} className="form-group">
                                <span className="input-label">{label}</span>
                                <select className="input-field" value={f[campo]} onChange={(e) => setF({ ...f, [campo]: e.target.value })}>
                                    <option value="">Sin elegir</option>
                                    {(listas[campo] ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                                </select>
                            </label>
                        ))}
                        <label className="form-group fact-form__full">
                            <span className="input-label">Descripción</span>
                            <textarea className="input-field" rows="2" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
                        </label>
                    </div>
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={guardando}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Registrar'}</button>
                </div>
            </form>
        </div>
    );
}
