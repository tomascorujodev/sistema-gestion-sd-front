// Ayudas de Acreedores pendientes (listado, pagos, carga).
import { useEffect, useState } from 'react';
import axios from 'axios';
import { API } from './facturacion';

export { API, mensajeDeError } from './facturacion';

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'];
export const SEMANAS = ['Semana 1', 'Semana 2', 'Semana 3', 'Semana 4', 'Semana 5'];

export const TIPO_PROVEEDOR = 'Proveedor';
export const TIPO_OTRO = 'Otro acreedor';
/** Valor de filtro para celdas vacías: el mismo que usa el servidor. */
export const VACIO = '(Vacías)';

export const NC_CONTADO = 'Nota de crédito contado';
export const NC_MANUAL = 'Nota de crédito';

const formato = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1234.5 → "$ 1.234,50". */
export const pesos = (n) => `$ ${formato.format(Number(n) || 0)}`;

/** Sin el signo: para inputs. */
export const montoTexto = (n) => (n === null || n === undefined || n === '' ? '' : formato.format(Number(n)));

/**
 * Texto de un monto escrito a mano → número. Acepta "1.234,56", "1234,56" y "1234.56".
 * Un solo punto con 1 o 2 decimales se toma como coma decimal; si no, los puntos son de miles.
 */
export function leerMonto(texto) {
    if (texto === null || texto === undefined) return null;
    let t = String(texto).replace(/\$|\s/g, '');
    if (!t) return null;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
    else if (/^\d+\.\d{1,2}$/.test(t)) { /* 1234.5: punto decimal */ }
    else t = t.replace(/\./g, '');
    const n = Number(t);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Redondeo a centavos (evita 0.1 + 0.2). */
export const centavos = (n) => Math.round((Number(n) || 0) * 100) / 100;

/** NC contado: importe de la factura × porcentaje / 100, a centavos (el servidor hace la misma cuenta). */
export const ncContado = (total, pct) => centavos((total * pct) / 100);

/** "2026-12-14T00:00:00" → "14/12/2026" (fecha de calendario, sin correr por zona horaria). */
export function fechaCorta(iso) {
    if (!iso) return '—';
    const [a, m, d] = iso.slice(0, 10).split('-');
    return `${d}/${m}/${a}`;
}

/** Hoy como "yyyy-mm-dd" en hora local. */
export function hoyISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** ¿La columna tiene un filtro puesto? */
export function filtroActivo(kind, value) {
    if (kind === 'list') return value?.length > 0;
    if (kind === 'text') return !!value?.trim();
    if (kind === 'date') return !!(value?.from || value?.to);
    if (kind === 'range') return value?.min != null || value?.max != null;
    return false;
}

/** Medios de pago activos (Entidades → Medios de pago). */
export function useMediosPago() {
    const [medios, setMedios] = useState([]);
    useEffect(() => {
        let vivo = true;
        axios.get(`${API}/api/referenceentities`, { params: { type: 'PaymentMethod' } })
            .then(r => { if (vivo) setMedios(r.data.filter(m => m.isActive).map(m => m.name).sort((a, b) => a.localeCompare(b))); })
            .catch(() => { if (vivo) setMedios([]); });
        return () => { vivo = false; };
    }, []);
    return medios;
}
