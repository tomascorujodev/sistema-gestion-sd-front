import { AlertTriangle } from 'lucide-react';
import '../Acreedores.css';
import MontoInput from './MontoInput';
import { centavos, pesos } from '../acreedores';
import { SIN_DIFERENCIA, ajusteDe } from '../saldoInicial';

const OPCIONES = [['', 'Sin diferencia'], ['falto', 'Faltó'], ['sobro', 'Sobró']];

/**
 * Diferencia entre lo que dejó el cierre anterior y lo que había al abrir la caja.
 * Corrige el saldo inicial y se le carga al turno anterior. `anterior`: "Mañana, 30/12" (opcional).
 */
export default function DiferenciaInicial({ base, valor, onChange, anterior = '', disabled = false }) {
    const ajuste = ajusteDe(valor);
    return (
        <div style={{ gridColumn: '1 / -1', padding: '1rem', border: '1px solid var(--color-border-strong)', borderRadius: 'var(--radius-md)' }}>
            <span className="input-label">Diferencia al abrir la caja</span>
            <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: 'var(--color-text-secondary)' }}>
                Si al empezar el turno había más o menos plata que el saldo del cierre anterior, cargala acá.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
                <div role="radiogroup" aria-label="Diferencia al abrir la caja" style={{ display: 'flex', gap: '0.5rem' }}>
                    {OPCIONES.map(([tipo, texto]) => (
                        <button key={tipo} type="button" role="radio" aria-checked={valor.tipo === tipo} disabled={disabled}
                            className={`btn ${valor.tipo === tipo ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => onChange(tipo ? { ...valor, tipo } : SIN_DIFERENCIA)}>{texto}</button>
                    ))}
                </div>
                {valor.tipo && (
                    <>
                        <div style={{ flex: '1 1 180px' }}>
                            <MontoInput value={valor.monto} onChange={(monto) => onChange({ ...valor, monto })} disabled={disabled}
                                ariaLabel={valor.tipo === 'falto' ? 'Cuánto faltó' : 'Cuánto sobró'} />
                        </div>
                        <input className="input-field" style={{ flex: '2 1 240px' }} value={valor.nota} maxLength={300} disabled={disabled}
                            aria-label="Motivo (opcional)" placeholder="Motivo (opcional)"
                            onChange={(e) => onChange({ ...valor, nota: e.target.value })} />
                    </>
                )}
            </div>
            {ajuste !== 0 && (
                <div className="notice notice--warning" role="status" style={{ margin: '0.75rem 0 0' }}>
                    <AlertTriangle size={16} style={{ verticalAlign: 'text-bottom', marginRight: '0.4rem' }} />
                    <strong>Saldo inicial editado:</strong> {pesos(base)} → {pesos(centavos(base + ajuste))}.{' '}
                    El {ajuste < 0 ? 'faltante' : 'sobrante'} de {pesos(Math.abs(ajuste))} pasa al turno anterior{anterior && ` (${anterior})`}.
                </div>
            )}
        </div>
    );
}
