import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Plus, Trash2, AlertCircle, Ban, Receipt } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import MontoInput from './MontoInput';
import {
    API, NC_CONTADO, NC_MANUAL, centavos, fechaCorta, ncContado, hoyISO, mensajeDeError, pesos, useMediosPago,
} from '../acreedores';
import '../Acreedores.css';

let siguienteId = 1;
const nuevaLinea = (medio, monto) => ({ id: siguienteId++, medio, monto });

/**
 * Pagos de un comprobante: resumen, nuevo pago (varias líneas) e historial con anulación.
 * Con soloHistorial no muestra el formulario (comprobante pagado o consulta).
 */
export default function PaymentModal({ isOpen, onClose, invoice: inicial, onSuccess, soloHistorial = false }) {
    const { user } = useAuth();
    const esAdmin = user?.role === 'Admin';
    const medios = useMediosPago();

    const [inv, setInv] = useState(inicial);
    const [pagos, setPagos] = useState([]);
    const [lineas, setLineas] = useState([]);
    const [fecha, setFecha] = useState(hoyISO());
    const [notas, setNotas] = useState('');
    const [error, setError] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [anulando, setAnulando] = useState(null);
    const [huboCambios, setHuboCambios] = useState(false);

    const cargarPagos = useCallback(async (id) => {
        try {
            const r = await axios.get(`${API}/api/supplierinvoices/${id}/payments`);
            setPagos(r.data);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo cargar el historial.'));
        }
    }, []);

    useEffect(() => {
        if (!isOpen || !inicial) return;
        setInv(inicial);
        setLineas([nuevaLinea(inicial.plannedPaymentMethod || '', centavos(inicial.balance))]);
        setFecha(hoyISO());
        setNotas('');
        setError('');
        setAnulando(null);
        setHuboCambios(false);
        cargarPagos(inicial.id);
        // En la lista del Operator la fila no trae montos: el detalle los pide aparte.
        if (inicial.balance == null) {
            let vigente = true;
            axios.get(`${API}/api/supplierinvoices/${inicial.id}`)
                .then(r => { if (vigente) setInv(r.data); })
                .catch(err => { if (vigente) setError(mensajeDeError(err, 'No se pudo cargar el detalle.')); });
            return () => { vigente = false; };
        }
    }, [isOpen, inicial, cargarPagos]);

    if (!isOpen || !inv) return null;

    const pct = inv.cashCreditNotePercentage || 0;
    const montoNc = ncContado(inv.totalAmount, pct);
    const tieneNc = inv.hasCashCreditNote || lineas.some(l => l.medio === NC_CONTADO);
    const puedeNc = pct > 0 && !tieneNc;
    const suma = centavos(lineas.reduce((a, l) => a + (Number(l.monto) || 0), 0));
    const queda = centavos(inv.balance - suma);
    const pagando = !soloHistorial && inv.status !== 'Pagado' && esAdmin;

    const cambiar = (id, campo, valor) => setLineas(ls => ls.map(l => (l.id === id ? { ...l, [campo]: valor } : l)));

    const aplicarNc = () => {
        // La NC baja lo que hay que pagar: se descuenta de la primera línea si estaba en el saldo.
        setLineas(ls => {
            const otras = ls.map((l, i) => (i === 0 && centavos(l.monto) === centavos(inv.balance)
                ? { ...l, monto: centavos(l.monto - montoNc) } : l));
            return [nuevaLinea(NC_CONTADO, montoNc), ...otras];
        });
    };

    const pagarSaldo = (id) => {
        const otras = lineas.filter(l => l.id !== id).reduce((a, l) => a + (Number(l.monto) || 0), 0);
        cambiar(id, 'monto', Math.max(0, centavos(inv.balance - otras)));
    };

    const validar = () => {
        if (!fecha) return 'Elegí la fecha del pago.';
        if (lineas.length === 0) return 'Agregá al menos un medio de pago.';
        if (lineas.some(l => !l.medio)) return 'Elegí el medio de pago de cada línea.';
        if (lineas.some(l => !(Number(l.monto) > 0))) return 'Cada monto tiene que ser mayor a $ 0.';
        if (suma > inv.balance + 0.01) return `Los pagos (${pesos(suma)}) superan el saldo (${pesos(inv.balance)}).`;
        return '';
    };

    const confirmar = async (e) => {
        e.preventDefault();
        const msg = validar();
        if (msg) { setError(msg); return; }
        setGuardando(true);
        setError('');
        try {
            await axios.post(`${API}/api/supplierinvoices/${inv.id}/payments/batch`, {
                paymentDate: fecha,
                notes: notas,
                lines: lineas.map(l => ({ paymentMethod: l.medio, amount: l.medio === NC_CONTADO ? 0 : centavos(l.monto) })),
            });
            onSuccess?.();
            onClose();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo registrar el pago.'));
        } finally {
            setGuardando(false);
        }
    };

    const anular = async (pago) => {
        setError('');
        try {
            await axios.post(`${API}/api/supplierinvoices/payments/${pago.id}/void`);
            const r = await axios.get(`${API}/api/supplierinvoices/${inv.id}`);
            setInv(r.data);
            setLineas([nuevaLinea(r.data.plannedPaymentMethod || '', centavos(r.data.balance))]);
            setHuboCambios(true);
            setAnulando(null);
            cargarPagos(inv.id);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo anular el pago.'));
        }
    };

    const cerrar = () => {
        if (huboCambios) onSuccess?.();
        onClose();
    };

    const opcionesMedio = [...new Set([...medios, inv.plannedPaymentMethod].filter(Boolean))];

    return (
        <div className="modal-overlay">
            <div className="modal-content ap-modal" role="dialog" aria-labelledby="ap-pago-titulo">
                <div className="modal-header">
                    <div>
                        <h2 id="ap-pago-titulo"><Receipt size={22} /> {pagando ? 'Registrar pago' : esAdmin ? 'Pagos' : 'Detalle'} · {inv.invoiceNumber || inv.concept}</h2>
                        <p className="modal-subtitle">{inv.creditorName} · vence {fechaCorta(inv.dueDate)}</p>
                    </div>
                    <button type="button" onClick={cerrar} className="close-btn ap-cerrar" aria-label="Cerrar">×</button>
                </div>

                <form onSubmit={confirmar} className="modal-form">
                    <div className="modal-body">
                        <div className="ap-resumen">
                            <div><span>Total</span><strong>{inv.totalAmount == null ? '…' : pesos(inv.totalAmount)}</strong></div>
                            <div><span>Pagado</span><strong className="ap-pagado">{inv.paidAmount == null ? '…' : pesos(inv.paidAmount)}</strong></div>
                            <div><span>Saldo</span><strong className="ap-saldo">{inv.balance == null ? '…' : pesos(inv.balance)}</strong></div>
                        </div>

                        {pagando && (
                            <section className="ap-seccion">
                                <div className="ap-fila-campos">
                                    <label className="ap-campo">
                                        Fecha del pago
                                        <input type="date" className="input-field ap-input-lg" value={fecha} max={hoyISO()} onChange={e => setFecha(e.target.value)} required />
                                    </label>
                                </div>

                                <h3>Medios de pago</h3>
                                {lineas.map(l => (
                                    <div key={l.id} className="ap-linea">
                                        {l.medio === NC_CONTADO ? (
                                            <div className="ap-linea__nc">Nota de crédito contado ({pct}% de {pesos(inv.totalAmount)})</div>
                                        ) : (
                                            <select className="input-field ap-input-lg" value={l.medio} onChange={e => cambiar(l.id, 'medio', e.target.value)} aria-label="Medio de pago" required>
                                                <option value="">Elegí el medio…</option>
                                                {opcionesMedio.map(m => <option key={m} value={m}>{m}</option>)}
                                                <option value={NC_MANUAL}>Nota de crédito (monto manual)</option>
                                            </select>
                                        )}
                                        <MontoInput value={l.monto} onChange={v => cambiar(l.id, 'monto', v)} disabled={l.medio === NC_CONTADO} ariaLabel="Monto" />
                                        {l.medio !== NC_CONTADO ? (
                                            <button type="button" className="btn btn-secondary" onClick={() => pagarSaldo(l.id)} title="Completar con lo que falta del saldo">Pagar saldo</button>
                                        ) : <span aria-hidden="true" />}
                                        <button type="button" className="btn ap-borrar" onClick={() => setLineas(ls => ls.filter(x => x.id !== l.id))}
                                            aria-label="Quitar línea" title="Quitar línea" disabled={lineas.length === 1}>
                                            <Trash2 size={20} />
                                        </button>
                                    </div>
                                ))}

                                <div className="ap-llenar">
                                    <button type="button" className="btn btn-secondary" onClick={() => setLineas(ls => [...ls, nuevaLinea('', null)])}>
                                        <Plus size={18} /> Agregar medio de pago
                                    </button>
                                    {puedeNc && (
                                        <button type="button" className="btn btn-secondary ap-btn-nc" onClick={aplicarNc}>
                                            Aplicar NC contado {pct}% ({pesos(montoNc)})
                                        </button>
                                    )}
                                </div>
                                {pct > 0 && inv.hasCashCreditNote && (
                                    <p className="ap-nota">La NC contado ya se aplicó a esta factura.</p>
                                )}

                                <div className={`ap-cuenta ${Math.abs(queda) < 0.01 ? 'ap-cuenta--ok' : ''}`}>
                                    <div><span>Se paga ahora</span><strong>{pesos(suma)}</strong></div>
                                    <div><span>Queda debiendo</span><strong>{pesos(Math.max(0, queda))}</strong></div>
                                </div>

                                <label className="ap-campo">
                                    Notas (opcional)
                                    <textarea className="input-field ap-notas" rows={5} maxLength={300} value={notas} onChange={e => setNotas(e.target.value)} />
                                    <small>{notas.length}/300</small>
                                </label>
                            </section>
                        )}

                        {error && <div className="ap-error" role="alert"><AlertCircle size={18} /> {error}</div>}

                        <section className="ap-seccion">
                            <h3>Historial de pagos</h3>
                            {pagos.length === 0 ? (
                                <p className="ap-nota">Todavía no hay pagos.</p>
                            ) : (
                                <table className="data-table ap-historial">
                                    <thead>
                                        <tr><th>Fecha</th><th>Medio</th><th className="ap-num">Monto</th><th>Notas</th><th /></tr>
                                    </thead>
                                    <tbody>
                                        {pagos.map(p => (
                                            <tr key={p.id} className={p.voidedAt ? 'ap-anulado' : ''}>
                                                <td>{fechaCorta(p.paymentDate)}</td>
                                                <td>{p.paymentMethod}</td>
                                                <td className="ap-num">{pesos(p.amount)}</td>
                                                <td>{p.notes || '—'}</td>
                                                <td className="ap-num">
                                                    {p.voidedAt ? (
                                                        <span className="status-badge">Anulado {p.voidedBy ? `por ${p.voidedBy}` : ''}</span>
                                                    ) : esAdmin && (anulando === p.id ? (
                                                        <span className="ap-anular">
                                                            <button type="button" className="btn btn-danger" onClick={() => anular(p)}>Sí, anular</button>
                                                            <button type="button" className="btn btn-secondary" onClick={() => setAnulando(null)}>No</button>
                                                        </span>
                                                    ) : (
                                                        <button type="button" className="btn btn-secondary ap-btn-tabla" onClick={() => setAnulando(p.id)}>
                                                            <Ban size={14} /> Anular
                                                        </button>
                                                    ))}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </section>
                    </div>

                    <div className="modal-footer">
                        <button type="button" onClick={cerrar} className="btn btn-secondary">{pagando ? 'Cancelar' : 'Cerrar'}</button>
                        {pagando && (
                            <button type="submit" className="btn btn-primary" disabled={guardando || suma <= 0}>
                                {guardando ? 'Guardando…' : `Confirmar pago de ${pesos(suma)}`}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}
