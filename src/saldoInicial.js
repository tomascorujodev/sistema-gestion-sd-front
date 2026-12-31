import { centavos, pesos } from './acreedores';

// Diferencia encontrada al abrir la caja. En el servidor va con signo: − faltó, + sobró.
export const SIN_DIFERENCIA = { tipo: '', monto: null, nota: '' };

export const ajusteDe = ({ tipo, monto }) => (tipo ? centavos((tipo === 'falto' ? -1 : 1) * (monto || 0)) : 0);

export const diferenciaDe = (cierre) => (cierre.initialAdjustment
    ? { tipo: cierre.initialAdjustment < 0 ? 'falto' : 'sobro', monto: Math.abs(cierre.initialAdjustment), nota: cierre.initialAdjustmentNote || '' }
    : SIN_DIFERENCIA);

/** −500 → "faltó $ 500,00". */
export const textoAjuste = (n) => `${n < 0 ? 'faltó' : 'sobró'} ${pesos(Math.abs(n))}`;

/** Lo que dejó un cierre para el siguiente: su arqueo, corregido si el turno siguiente contó distinto. */
export const saldoDejado = (cierre) => centavos(cierre.billCount + (cierre.nextShiftAdjustment || 0));

/** Error de la diferencia cargada, o '' si está bien. */
export function errorDiferencia(diferencia, base) {
    if (!diferencia.tipo) return '';
    if (!diferencia.monto) return 'Cargá el monto de la diferencia del saldo inicial, o elegí "Sin diferencia".';
    if (centavos(base + ajusteDe(diferencia)) < 0) return 'El faltante no puede ser mayor que el saldo que dejó el turno anterior.';
    return '';
}
