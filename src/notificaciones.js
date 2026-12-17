// Avisos del panel: llamadas a api/notifications y ayudas de formato.
import { createElement } from 'react';
import axios from 'axios';
import {
    Bell, Box, CalendarClock, Clock, DollarSign, FileText, PackageCheck, TimerOff, TriangleAlert, Wrench
} from 'lucide-react';
import { API } from './facturacion';

export { mensajeDeError } from './facturacion';

const BASE = `${API}/api/notifications`;

export const listar = (params) => axios.get(BASE, { params }).then(r => r.data);
export const marcarLeido = (id) => axios.post(`${BASE}/${id}/read`);
export const marcarTodos = () => axios.post(`${BASE}/read-all`);
export const misAjustes = () => axios.get(`${BASE}/settings`).then(r => r.data);

// Solo Admin
export const catalogo = () => axios.get(`${BASE}/catalog`).then(r => r.data);
export const usuarios = () => axios.get(`${BASE}/users`).then(r => r.data);
export const preferencias = (userId) => axios.get(`${BASE}/preferences`, { params: { userId } }).then(r => r.data);
export const guardarPreferencias = (userId, datos) =>
    axios.put(`${BASE}/preferences`, datos, { params: { userId } }).then(r => r.data);
export const copiarPreferencias = (fromUserId, toUserId) =>
    axios.post(`${BASE}/preferences/copy`, { fromUserId, toUserId }).then(r => r.data);

// Mantenimiento (tarjeta del operador)
export const tareasMantenimiento = () =>
    axios.get(`${API}/api/dashboard/kpis`).then(r => r.data?.maintenanceTasks ?? []);
export const completarTarea = (id) => axios.post(`${API}/api/dashboard/maintenance/${id}/complete`);

const ICONOS = {
    'factura.nueva': FileText,
    'factura.por_vencer': FileText,
    'factura.vencida': FileText,
    'faltante.nuevo': TriangleAlert,
    'faltante.demorado': TriangleAlert,
    'alimento.por_vencer': CalendarClock,
    'caja.cierre': DollarSign,
    'turno.inicio': Clock,
    'turno.fin': TimerOff,
    'insumo.solicitud': Box,
    'insumo.entregado': PackageCheck,
    'mantenimiento.pendiente': Wrench,
};

/** Ícono de cada tipo de aviso. */
export const IconoAviso = ({ tipo }) => createElement(ICONOS[tipo] ?? Bell);

export const esAlta = (aviso) => aviso?.priority === 'Alta';

const horaCorta = (d) => d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** "Hace 1 min", "Hace 3 h", "Hoy 09:00", "Ayer 18:40" o "12/12 18:40". */
export function cuando(iso, ahora = new Date()) {
    if (!iso) return '';
    const d = new Date(iso);
    const min = Math.floor((ahora - d) / 60000);
    if (min < 1) return 'Recién';
    if (min < 60) return `Hace ${min} min`;
    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const dia = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dias = Math.round((hoy - dia) / 86400000);
    if (dias === 0) return min < 180 ? `Hace ${Math.floor(min / 60)} h` : `Hoy ${horaCorta(d)}`;
    if (dias === 1) return `Ayer ${horaCorta(d)}`;
    return `${d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })} ${horaCorta(d)}`;
}

/** Texto de la línea inferior: "Hace 4 min · Independencia". */
export const meta = (aviso) => [cuando(aviso.createdAt), aviso.branch].filter(Boolean).join(' · ');

export const FRECUENCIA = { Daily: 'Diaria', Weekly: 'Semanal', Monthly: 'Mensual' };
