import { useState } from 'react';
import { leerMonto, montoTexto } from '../acreedores';

/**
 * Monto en pesos, grande y con formato argentino ($ 1.234.567,89).
 * El valor es siempre un número (o null): el formato es solo para mostrar.
 */
export default function MontoInput({ value, onChange, disabled = false, autoFocus = false, ariaLabel, className = '' }) {
    // Mientras se escribe se muestra el texto tal cual; si no, el valor formateado
    // (así un cambio desde afuera, como "Pagar saldo", se ve al instante).
    const [texto, setTexto] = useState('');
    const [editando, setEditando] = useState(false);

    return (
        <div className={`ap-monto ${disabled ? 'ap-monto--disabled' : ''} ${className}`}>
            <span className="ap-monto__signo">$</span>
            <input
                type="text"
                inputMode="decimal"
                aria-label={ariaLabel}
                value={editando ? texto : montoTexto(value)}
                disabled={disabled}
                autoFocus={autoFocus}
                placeholder="0,00"
                onFocus={(e) => { setTexto(montoTexto(value)); setEditando(true); e.target.select(); }}
                onChange={(e) => {
                    const t = e.target.value.replace(/[^\d.,]/g, '');
                    setTexto(t);
                    onChange(leerMonto(t));
                }}
                onBlur={() => setEditando(false)}
            />
        </div>
    );
}
