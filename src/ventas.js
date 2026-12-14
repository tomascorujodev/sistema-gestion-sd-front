// Ayudas de las pantallas de Ventas, Comprobantes y Ficha del cliente (Facturación v2, F3).
import { API } from './facturacion';

export const VENTAS = `${API}/api/sales`;
export const COMPROBANTES = `${API}/api/invoices`;

const pesos = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const enteros = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
export const dinero = (n) => (n == null ? '—' : `${n < 0 ? '−' : ''}$ ${pesos.format(Math.abs(n))}`);
export const numero = (n) => enteros.format(n ?? 0);
/** "+486", "−2.000" o "". */
export const conSigno = (n) => (!n ? '' : `${n > 0 ? '+' : '−'}${enteros.format(Math.abs(n))}`);

export const MEDIOS = {
    Efectivo: 'Efectivo', Debito: 'Débito', Credito: 'Crédito', QrMp: 'QR / MP', Transferencia: 'Transferencia',
    CuentaDni: 'Cuenta DNI', CuentaCorriente: 'Cuenta corriente', Puntos: 'Puntos',
};
export const medio = (m) => MEDIOS[m] ?? m;

export const TIPOS_PUNTOS = {
    CompraMostrador: 'Compra en el local', CompraOnline: 'Compra online', DescuentoMostrador: 'Canje en la compra',
    DevolucionMostrador: 'Restados por nota de crédito', DevolucionCanje: 'Devueltos por nota de crédito',
    Canje: 'Canje de premio', AjusteManual: 'Ajuste', Anulacion: 'Anulación', SaldoInicialMigracion: 'Saldo inicial', HistorialFidebill: 'Historial anterior',
};

export const ESTADOS = {
    Authorized: { texto: 'Autorizado', badge: 'badge--success' },
    CaeaPending: { texto: 'CAEA sin informar', badge: 'badge--warning' },
    Pending: { texto: 'Pendiente', badge: 'badge--warning' },
    Rejected: { texto: 'Rechazado', badge: 'badge--danger' },
    CaeaRejected: { texto: 'CAEA rechazado: revisar', badge: 'badge--danger' },
};
export const estado = (s) => ESTADOS[s] ?? { texto: s ?? '—', badge: '' };

/** Fecha local de hoy menos n días, "2026-12-11". */
export const dia = (n = 0) => {
    const d = new Date(Date.now() - n * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const PERIODOS = [
    ['hoy', 'Hoy', () => [dia(0), dia(0)]],
    ['ayer', 'Ayer', () => [dia(1), dia(1)]],
    ['7', 'Últimos 7 días', () => [dia(6), dia(0)]],
    ['30', 'Últimos 30 días', () => [dia(29), dia(0)]],
    ['mes', 'Este mes', () => { const h = dia(0); return [`${h.slice(0, 8)}01`, h]; }],
];
export const PERIODOS_CLIENTE = [
    ['365', 'Últimos 12 meses', () => [dia(364), dia(0)]],
    ['90', 'Últimos 90 días', () => [dia(89), dia(0)]],
    ['30', 'Últimos 30 días', () => [dia(29), dia(0)]],
];

/** Descarga un CSV que Excel abre bien (BOM, separador ";", coma decimal). */
export function descargarCsv(nombre, columnas, filas) {
    const celda = (v) => {
        if (v == null) return '';
        const t = typeof v === 'number' ? String(v).replace('.', ',') : String(v);
        return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const texto = [columnas.map(([titulo]) => celda(titulo)).join(';'),
        ...filas.map((f) => columnas.map(([, valor]) => celda(valor(f))).join(';'))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿', texto], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Destino del detalle de una fila: la venta, o el comprobante (NC o factura sin venta). */
export const enlaceFila = (f) => (f.id ? `/ventas/${f.id}` : `/ventas/comprobante/${f.invoiceId}`);

export const etiquetaTipo = (f) => ({
    NotaCredito: { texto: 'Nota de crédito', badge: 'badge--danger' },
    ACuenta: { texto: 'A cuenta', badge: 'badge--info' },
    Cobranza: { texto: 'Cobranza', badge: 'badge--success' },
    Canje: { texto: 'Canje de puntos', badge: 'badge--brand' },
}[f.tipo]);
