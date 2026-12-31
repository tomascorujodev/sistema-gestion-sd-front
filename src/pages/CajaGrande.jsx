import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Pencil, Plus, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import EgresoModal from '../components/EgresoModal';
import MontoInput from '../components/MontoInput';
import { API, mensajeDeError, fecha, fechaHora } from '../facturacion';
import { pesos } from '../acreedores';
import '../Facturacion.css';
import '../Acreedores.css';

const ORIGENES = { SaldoInicial: 'Saldo inicial', SobrePanel: 'Sobre', SobreCaja: 'Sobre', Egreso: 'Egreso' };
const POR_PAGINA = 50;

/** Con signo: "− $ 1.000,00". */
const conSigno = (n) => (n < 0 ? `− ${pesos(-n)}` : pesos(n));

/**
 * Caja Grande: la plata de los sobres controlados menos los egresos. Los sobres entran
 * solos al marcarlos Controlado (Historial de Caja y Cierres de caja).
 */
export default function CajaGrande() {
    const [caja, setCaja] = useState(null);
    const [filtro, setFiltro] = useState({ desde: '', hasta: '', tipo: '' });
    const [pagina, setPagina] = useState(1);
    const [error, setError] = useState('');
    const [modal, setModal] = useState(''); // '' | 'egreso' | 'inicial'

    const cargar = useCallback(async () => {
        try {
            const params = Object.fromEntries(Object.entries({ ...filtro, page: pagina, pageSize: POR_PAGINA }).filter(([, v]) => v));
            const { data } = await axios.get(`${API}/api/caja-grande`, { params });
            setCaja(data);
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo cargar la Caja Grande.'));
        }
    }, [filtro, pagina]);

    useEffect(() => { cargar(); }, [cargar]);

    const filtrar = (cambio) => { setFiltro({ ...filtro, ...cambio }); setPagina(1); };
    const listo = () => { setModal(''); cargar(); };
    const enMarcha = !!caja?.inicial;
    const conFechas = filtro.desde || filtro.hasta;

    return (
        <div className="container fact">
            <PageHeader
                title="Caja Grande"
                subtitle="Suma los sobres controlados y resta los egresos."
                actions={enMarcha && (
                    <button type="button" className="btn btn-primary" onClick={() => setModal('egreso')}><Plus /> Registrar egreso</button>
                )}
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
            {!caja && !error && <p className="fact-muted">Cargando…</p>}

            {caja && !enMarcha && (
                <div className="ventas-caja">
                    <header><h2>Poner en marcha la caja</h2></header>
                    <p className="fact-muted">
                        Contá la plata que hay hoy de los sobres ya controlados y cargala como saldo inicial.
                        Desde ese momento suman los sobres que marques Controlado y restan los egresos nuevos.
                        Lo anterior no se cuenta.
                    </p>
                    <div><button type="button" className="btn btn-primary" onClick={() => setModal('inicial')}>Cargar saldo inicial</button></div>
                </div>
            )}

            {enMarcha && (
                <>
                    <div className="fact-stats">
                        <div className="fact-stat">
                            <span className="fact-stat__titulo">Saldo actual</span>
                            <span className={`fact-stat__valor ${caja.saldo < 0 ? 'fact-peligro' : ''}`}>{conSigno(caja.saldo)}</span>
                            <span className="fact-muted">
                                Empezó el {fecha(caja.inicial.fecha)} con {pesos(caja.inicial.monto)}{' '}
                                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal('inicial')} aria-label="Corregir saldo inicial"><Pencil /></button>
                            </span>
                        </div>
                        <div className="fact-stat">
                            <span className="fact-stat__titulo">Entró por sobres</span>
                            <span className="fact-stat__valor fact-exito">{pesos(caja.entradas)}</span>
                            <span className="fact-muted">{conFechas ? 'En las fechas elegidas' : 'Desde que empezó'}</span>
                        </div>
                        <div className="fact-stat">
                            <span className="fact-stat__titulo">Salió por egresos</span>
                            <span className="fact-stat__valor">{pesos(caja.salidas)}</span>
                            <span className="fact-muted">{conFechas ? 'En las fechas elegidas' : 'Desde que empezó'}</span>
                        </div>
                    </div>

                    <div className="fact-filtros">
                        <label className="form-group">
                            <span className="input-label">Desde</span>
                            <input type="date" className="input-field" value={filtro.desde} onChange={(e) => filtrar({ desde: e.target.value })} />
                        </label>
                        <label className="form-group">
                            <span className="input-label">Hasta</span>
                            <input type="date" className="input-field" value={filtro.hasta} onChange={(e) => filtrar({ hasta: e.target.value })} />
                        </label>
                        <label className="form-group">
                            <span className="input-label">Movimientos</span>
                            <select className="input-field" value={filtro.tipo} onChange={(e) => filtrar({ tipo: e.target.value })}>
                                <option value="">Todos</option>
                                <option value="entradas">Entradas</option>
                                <option value="salidas">Egresos</option>
                            </select>
                        </label>
                    </div>

                    <div className="table-container">
                        <table className="data-table fact-table">
                            <thead><tr><th>Fecha</th><th>Tipo</th><th>Detalle</th><th>Importe</th><th>Saldo</th></tr></thead>
                            <tbody>
                                {caja.movimientos.length === 0 && <tr><td colSpan={5} className="empty-state">No hay movimientos.</td></tr>}
                                {caja.movimientos.map((m) => (
                                    <tr key={m.id}>
                                        <td><span className="fact-strong">{fechaHora(m.fecha)}</span>{m.usuario && <span className="fact-sub">{m.usuario}</span>}</td>
                                        <td><span className={`badge ${m.monto < 0 ? 'badge--danger' : 'badge--success'}`}>{ORIGENES[m.origen] ?? m.origen}</span></td>
                                        <td>{m.descripcion}</td>
                                        <td className={m.monto < 0 ? 'fact-peligro' : 'fact-exito'}>{conSigno(m.monto)}</td>
                                        <td className="fact-strong">{conSigno(m.saldo)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <Pagination page={caja.pagina} totalPages={caja.paginas} totalRecords={caja.total} pageSize={POR_PAGINA} onPageChange={setPagina} standalone />
                    <p className="fact-note">
                        Para corregir un movimiento, corregilo donde nació: los sobres en <Link className="fact-link" to="/admin">Historial de Caja</Link> o{' '}
                        <Link className="fact-link" to="/cierres-caja">Cierres de caja</Link>, los egresos en <Link className="fact-link" to="/cash-register-log">Registro de Caja</Link>.
                    </p>
                </>
            )}

            {modal === 'egreso' && <EgresoModal onCerrar={() => setModal('')} onGuardado={listo} />}
            {modal === 'inicial' && <SaldoInicialModal actual={caja?.inicial?.monto ?? null} onCerrar={() => setModal('')} onGuardado={listo} />}
        </div>
    );
}

function SaldoInicialModal({ actual, onCerrar, onGuardado }) {
    const [monto, setMonto] = useState(actual);
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');

    const guardar = async (e) => {
        e.preventDefault();
        if (monto === null) { setError('Cargá el monto (puede ser 0).'); return; }
        setGuardando(true);
        try {
            await axios.put(`${API}/api/caja-grande/saldo-inicial`, { monto });
            onGuardado();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo guardar el saldo inicial.'));
            setGuardando(false);
        }
    };

    return (
        <div className="modal-overlay">
            <form className="modal-content" style={{ maxWidth: '440px' }} role="dialog" aria-modal="true" aria-labelledby="inicial-title" onSubmit={guardar}>
                <div className="modal-header">
                    <h2 id="inicial-title" className="modal-title">{actual === null ? 'Saldo inicial' : 'Corregir saldo inicial'}</h2>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar" disabled={guardando}><X /></button>
                </div>
                <div className="modal-body">
                    {error && <div className="notice notice--danger" role="alert" style={{ marginBottom: '1rem' }}>{error}</div>}
                    <MontoInput value={monto} onChange={setMonto} ariaLabel="Saldo inicial" autoFocus />
                    <p className="fact-note">{actual === null ? 'La plata contada en este momento.' : 'Cambia el punto de partida: el saldo actual se recalcula.'}</p>
                </div>
                <div className="modal-footer">
                    <button type="button" className="btn btn-secondary" onClick={onCerrar} disabled={guardando}>Cancelar</button>
                    <button type="submit" className="btn btn-primary" disabled={guardando}>Guardar</button>
                </div>
            </form>
        </div>
    );
}
