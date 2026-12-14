import { useEffect, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Wallet } from 'lucide-react';
import MontoInput from './MontoInput';
import {
    API, NC_CONTADO, NC_MANUAL, centavos, fechaCorta, hoyISO, mensajeDeError, ncContado, pesos, useMediosPago,
} from '../acreedores';
import '../Acreedores.css';

/**
 * Pago de varias facturas del mismo acreedor en un paso. Cada factura lleva su medio y su
 * monto (por defecto, el saldo); la NC contado se puede aplicar a las que no la tienen.
 * Se guarda todo o nada.
 */
export default function MultiPaymentModal({ isOpen, onClose, invoices, onSuccess }) {
    const medios = useMediosPago();
    const [filas, setFilas] = useState([]);
    const [fecha, setFecha] = useState(hoyISO());
    const [notas, setNotas] = useState('');
    const [error, setError] = useState('');
    const [guardando, setGuardando] = useState(false);

    useEffect(() => {
        if (!isOpen) return;
        setFilas((invoices || []).map(i => ({ inv: i, medio: i.plannedPaymentMethod || '', monto: centavos(i.balance), nc: false })));
        setFecha(hoyISO());
        setNotas('');
        setError('');
    }, [isOpen, invoices]);

    if (!isOpen || !invoices?.length) return null;

    const nc = (f) => (f.nc ? ncContado(f.inv.totalAmount, f.inv.cashCreditNotePercentage) : 0);
    const cambiar = (id, cambios) => setFilas(fs => fs.map(f => (f.inv.id === id ? { ...f, ...cambios } : f)));

    const alternarNc = (f) => {
        const conNc = !f.nc;
        const montoNc = ncContado(f.inv.totalAmount, f.inv.cashCreditNotePercentage);
        // Si el monto estaba en el saldo completo, se ajusta para que la factura quede cancelada.
        const monto = conNc && centavos(f.monto) === centavos(f.inv.balance) ? centavos(f.inv.balance - montoNc)
            : !conNc && centavos(f.monto) === centavos(f.inv.balance - montoNc) ? centavos(f.inv.balance)
                : f.monto;
        cambiar(f.inv.id, { nc: conNc, monto });
    };

    const medioParaTodas = (m) => setFilas(fs => fs.map(f => ({ ...f, medio: m })));

    const total = centavos(filas.reduce((a, f) => a + (Number(f.monto) || 0) + nc(f), 0));
    const saldo = centavos(filas.reduce((a, f) => a + f.inv.balance, 0));
    const opciones = [...new Set([...medios, ...filas.map(f => f.inv.plannedPaymentMethod)].filter(Boolean))];

    const validar = () => {
        if (!fecha) return 'Elegí la fecha del pago.';
        for (const f of filas) {
            const nombre = f.inv.invoiceNumber || f.inv.concept;
            if (Number(f.monto) > 0 && !f.medio) return `Elegí el medio de pago de ${nombre}.`;
            if (!(Number(f.monto) > 0) && !f.nc) return `El monto de ${nombre} tiene que ser mayor a $ 0.`;
            if ((Number(f.monto) || 0) + nc(f) > f.inv.balance + 0.01) return `${nombre}: el pago supera el saldo (${pesos(f.inv.balance)}).`;
        }
        return '';
    };

    const confirmar = async (e) => {
        e.preventDefault();
        const msg = validar();
        if (msg) { setError(msg); return; }
        setGuardando(true);
        setError('');
        try {
            await axios.post(`${API}/api/supplierinvoices/payments/multi`, {
                paymentDate: fecha,
                notes: notas,
                invoices: filas.map(f => ({
                    invoiceId: f.inv.id,
                    lines: [
                        ...(f.nc ? [{ paymentMethod: NC_CONTADO, amount: 0 }] : []),
                        ...(Number(f.monto) > 0 ? [{ paymentMethod: f.medio, amount: centavos(f.monto) }] : []),
                    ],
                })),
            });
            onSuccess?.();
            onClose();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron registrar los pagos.'));
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content ap-modal ap-modal--ancho" role="dialog" aria-labelledby="ap-multi-titulo">
                <div className="modal-header">
                    <div>
                        <h2 id="ap-multi-titulo"><Wallet size={22} /> Pagar {filas.length} comprobantes</h2>
                        <p className="modal-subtitle">{invoices[0].creditorName} · saldo total {pesos(saldo)}</p>
                    </div>
                    <button type="button" onClick={onClose} className="close-btn ap-cerrar" aria-label="Cerrar">×</button>
                </div>

                <form onSubmit={confirmar} className="modal-form">
                    <div className="modal-body">
                        <div className="ap-fila-campos">
                            <label className="ap-campo">
                                Fecha del pago
                                <input type="date" className="input-field ap-input-lg" value={fecha} max={hoyISO()} onChange={e => setFecha(e.target.value)} required />
                            </label>
                            <label className="ap-campo">
                                Mismo medio para todas
                                <select className="input-field ap-input-lg" value="" onChange={e => e.target.value && medioParaTodas(e.target.value)}>
                                    <option value="">Elegí para aplicar…</option>
                                    {opciones.map(m => <option key={m} value={m}>{m}</option>)}
                                    <option value={NC_MANUAL}>Nota de crédito (monto manual)</option>
                                </select>
                            </label>
                        </div>

                        <table className="data-table ap-multi">
                            <thead>
                                <tr>
                                    <th>Comprobante</th>
                                    <th>Vence</th>
                                    <th className="ap-num">Saldo</th>
                                    <th>NC contado</th>
                                    <th>Medio</th>
                                    <th className="ap-num">Monto</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filas.map(f => {
                                    const pct = f.inv.cashCreditNotePercentage || 0;
                                    return (
                                        <tr key={f.inv.id}>
                                            <td>{f.inv.invoiceNumber || f.inv.concept}</td>
                                            <td>{fechaCorta(f.inv.dueDate)}</td>
                                            <td className="ap-num">{pesos(f.inv.balance)}</td>
                                            <td>
                                                {pct > 0 && !f.inv.hasCashCreditNote ? (
                                                    <label className="ap-check">
                                                        <input type="checkbox" checked={f.nc} onChange={() => alternarNc(f)} />
                                                        {pct}% ({pesos(ncContado(f.inv.totalAmount, pct))})
                                                    </label>
                                                ) : <span className="ap-nota">{f.inv.hasCashCreditNote ? 'Ya aplicada' : '—'}</span>}
                                            </td>
                                            <td>
                                                <select className="input-field ap-input-lg" value={f.medio} onChange={e => cambiar(f.inv.id, { medio: e.target.value })} aria-label="Medio de pago">
                                                    <option value="">Elegí…</option>
                                                    {opciones.map(m => <option key={m} value={m}>{m}</option>)}
                                                    <option value={NC_MANUAL}>Nota de crédito (monto manual)</option>
                                                </select>
                                            </td>
                                            <td><MontoInput value={f.monto} onChange={v => cambiar(f.inv.id, { monto: v })} ariaLabel="Monto" /></td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>

                        <div className={`ap-cuenta ${Math.abs(saldo - total) < 0.01 ? 'ap-cuenta--ok' : ''}`}>
                            <div><span>Se cancela ahora</span><strong>{pesos(total)}</strong></div>
                            <div><span>Queda debiendo</span><strong>{pesos(Math.max(0, centavos(saldo - total)))}</strong></div>
                        </div>

                        <label className="ap-campo">
                            Notas (opcional)
                            <textarea className="input-field ap-notas" rows={2} maxLength={300} value={notas} onChange={e => setNotas(e.target.value)} />
                            <small>{notas.length}/300</small>
                        </label>

                        {error && <div className="ap-error" role="alert"><AlertCircle size={18} /> {error}</div>}
                    </div>

                    <div className="modal-footer">
                        <button type="button" onClick={onClose} className="btn btn-secondary btn-lg">Cancelar</button>
                        <button type="submit" className="btn btn-primary btn-lg" disabled={guardando || total <= 0}>
                            {guardando ? 'Guardando…' : `Confirmar pagos por ${pesos(total)}`}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
