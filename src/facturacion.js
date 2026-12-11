// Ayudas compartidas de las pantallas de Facturación (Cajas, Datos fiscales, Descuentos de mostrador).

export const API = import.meta.env.VITE_API_URL;

/** La API devuelve el motivo en texto plano o como ProblemDetails (title/detail/errors). */
export function mensajeDeError(err, porDefecto = 'No se pudo completar la operación.') {
    const d = err?.response?.data;
    if (typeof d === 'string' && d) return d;
    if (d?.detail) return d.detail;
    if (d?.errors) return Object.values(d.errors).flat().join(' ');
    if (!err?.response) return 'No hay conexión con el servidor.';
    return porDefecto;
}

const hora = (d) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR') : '—');
export const fechaHora = (iso) => (iso ? `${fecha(iso)} ${hora(new Date(iso))}` : '—');

/** "Hace 2 min", "Hace 3 h", "Hace 13 días" o "Nunca". */
export function hace(iso) {
    if (!iso) return 'Nunca';
    const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (min < 1) return 'Recién';
    if (min < 60) return `Hace ${min} min`;
    const h = Math.round(min / 60);
    if (h < 24) return `Hace ${h} h`;
    const d = Math.round(h / 24);
    return `Hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

/** "9:41" de un vencimiento, o null si ya venció. */
export function quedan(iso, ahora = Date.now()) {
    if (!iso) return null;
    const s = Math.floor((new Date(iso).getTime() - ahora) / 1000);
    if (s <= 0) return null;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const horaDe = (iso) => (iso ? hora(new Date(iso)) : '');

export const pv = (n) => (n == null ? '—' : String(n).padStart(4, '0'));

/** "2026-12-11" → "11/12/2026" sin pasar por zona horaria (DateOnly del servidor). */
export const diaAR = (s) => (s ? s.split('-').reverse().join('/') : '');
