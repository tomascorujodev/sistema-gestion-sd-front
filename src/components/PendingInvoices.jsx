import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Trash2, Search, X, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Wallet, FilterX } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import ColumnFilter from './ColumnFilter';
import {
    API, DIAS, SEMANAS, TIPO_OTRO, filtroActivo, fechaCorta, hoyISO, mensajeDeError, pesos, useMediosPago,
} from '../acreedores';
import '../Acreedores.css';

/** Al entrar: lo que falta pagar. "Quitar filtros" vuelve acá. */
const FILTROS_INICIALES = {
    tipo: [], acreedor: [], status: ['Pendiente', 'Parcial'], branch: [], acopio: [], medio: [], day: [], week: [],
    comprobante: '', concepto: '',
    due: { from: '', to: '' }, entry: { from: '', to: '' },
    total: { min: null, max: null }, paid: { min: null, max: null }, balance: { min: null, max: null },
};
const SIN_FILTROS = { ...FILTROS_INICIALES, status: [] };

/** Columnas: clave del filtro, tipo de filtro y clave de orden en el servidor. */
const COLUMNAS = [
    { id: 'due', label: 'Vencimiento', kind: 'date', sort: 'dueDate' },
    { id: 'tipo', label: 'Tipo', kind: 'list', sort: 'tipo' },
    { id: 'acreedor', label: 'Acreedor', kind: 'list', sort: 'acreedor' },
    { id: 'comprobante', label: 'Comprobante', kind: 'text', sort: 'comprobante' },
    { id: 'concepto', label: 'Concepto', kind: 'text', sort: 'concepto' },
    { id: 'branch', label: 'Sucursal', kind: 'list', sort: 'branch' },
    { id: 'status', label: 'Estado', kind: 'list', sort: 'status' },
    { id: 'acopio', label: 'Acopio', kind: 'list', sort: 'acopio' },
    { id: 'total', label: 'Importe', kind: 'range', sort: 'total', align: 'right' },
    { id: 'paid', label: 'Pagado', kind: 'range', sort: 'paid', align: 'right' },
    { id: 'balance', label: 'Saldo', kind: 'range', sort: 'balance', align: 'right' },
    { id: 'medio', label: 'Medio de pago', kind: 'list', sort: 'medio' },
    { id: 'day', label: 'Día', kind: 'list', sort: 'day' },
    { id: 'week', label: 'Semana', kind: 'list', sort: 'week' },
];

function parametros(f, q, sort, page, pageSize) {
    const p = new URLSearchParams();
    ['tipo', 'acreedor', 'status', 'branch', 'acopio', 'medio', 'day', 'week'].forEach(k => f[k].forEach(v => p.append(k, v)));
    if (f.comprobante.trim()) p.set('comprobante', f.comprobante.trim());
    if (f.concepto.trim()) p.set('concepto', f.concepto.trim());
    if (f.due.from) p.set('dueFrom', f.due.from);
    if (f.due.to) p.set('dueTo', f.due.to);
    if (f.entry.from) p.set('entryFrom', f.entry.from);
    if (f.entry.to) p.set('entryTo', f.entry.to);
    [['total', 'total'], ['paid', 'paid'], ['balance', 'balance']].forEach(([k, n]) => {
        if (f[k].min != null) p.set(`${n}Min`, f[k].min);
        if (f[k].max != null) p.set(`${n}Max`, f[k].max);
    });
    if (q.trim()) p.set('q', q.trim());
    if (sort) { p.set('sort', sort.key); p.set('dir', sort.dir); }
    if (page) { p.set('page', page); p.set('pageSize', pageSize); }
    return p;
}

/** El Operator no ve montos en la tabla: solo en "Ver detalle". */
const MONTOS = ['total', 'paid', 'balance'];

const BADGE = { Pagado: 'success', Pendiente: 'warning', Parcial: 'info' };

/** Las facturas se pueden pagar juntas si son del mismo acreedor. */
const claveAcreedor = (i) => `${i.supplierId ?? ''}|${i.otherCreditorId ?? ''}`;

export default function PendingInvoices({ onPayAction, onPayMany, onHistory }) {
    const { user } = useAuth();
    const isOperator = user?.role === 'Operator';
    const medios = useMediosPago();
    const columnas = useMemo(() => (isOperator ? COLUMNAS.filter(c => !MONTOS.includes(c.id)) : COLUMNAS), [isOperator]);

    const [filtros, setFiltros] = useState(FILTROS_INICIALES);
    const [busqueda, setBusqueda] = useState('');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState({ key: 'dueDate', dir: 'asc' });
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(50);

    const [datos, setDatos] = useState({ items: [], totalCount: 0, totalPages: 1, totals: { total: 0, paid: 0, balance: 0 } });
    const [opciones, setOpciones] = useState({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [seleccion, setSeleccion] = useState(new Map());
    const [aBorrar, setABorrar] = useState(null);

    // La búsqueda espera a que se deje de tipear.
    useEffect(() => {
        const t = setTimeout(() => setQ(busqueda), 350);
        return () => clearTimeout(t);
    }, [busqueda]);

    useEffect(() => { setPage(1); }, [filtros, q, sort, pageSize]);

    // Si llegan dos respuestas fuera de orden, vale solo la del último pedido.
    const pedido = useRef(0);
    const cargar = useCallback(async () => {
        const n = ++pedido.current;
        setLoading(true);
        setError('');
        try {
            const [lista, ops] = await Promise.all([
                axios.get(`${API}/api/supplierinvoices?${parametros(filtros, q, sort, page, pageSize)}`),
                axios.get(`${API}/api/supplierinvoices/filter-options?${parametros(filtros, q)}`),
            ]);
            if (n !== pedido.current) return;
            setDatos(lista.data);
            setOpciones(ops.data);
        } catch (err) {
            if (n === pedido.current) setError(mensajeDeError(err, 'No se pudieron cargar los pendientes.'));
        } finally {
            if (n === pedido.current) setLoading(false);
        }
    }, [filtros, q, sort, page, pageSize]);

    useEffect(() => { cargar(); }, [cargar]);

    // Valores de los autofiltros. Se vuelven a pedir después de cada edición en la
    // fila (medio, día, semana): así un valor nuevo aparece en el embudo sin recargar.
    const pedidoOpciones = useRef(0);
    const cargarOpciones = useCallback(async () => {
        const n = ++pedidoOpciones.current;
        try {
            const r = await axios.get(`${API}/api/supplierinvoices/filter-options?${parametros(filtros, q)}`);
            if (n === pedidoOpciones.current) setOpciones(r.data);
        } catch {
            // Si falla, quedan las opciones anteriores; la próxima carga las corrige.
        }
    }, [filtros, q]);

    const aplicar = (id, valor) => setFiltros(f => ({ ...f, [id]: valor }));
    const enInicio = useMemo(
        () => JSON.stringify(filtros) === JSON.stringify(FILTROS_INICIALES) && !q.trim(),
        [filtros, q]);
    const sinFiltros = !q.trim() && columnas.every(c => !filtroActivo(c.kind, filtros[c.id]));

    const planificar = async (inv, campo, valor) => {
        const antes = datos.items;
        // El acopio es true/false; el resto, texto (vacío = sin definir).
        const local = typeof valor === 'boolean' ? valor : valor || null;
        setDatos(d => ({ ...d, items: d.items.map(i => (i.id === inv.id ? { ...i, [campo]: local } : i)) }));
        try {
            await axios.patch(`${API}/api/supplierinvoices/${inv.id}`, { [campo]: typeof valor === 'boolean' ? String(valor) : valor || null });
            cargarOpciones();
        } catch (err) {
            setDatos(d => ({ ...d, items: antes }));
            setError(mensajeDeError(err, 'No se pudo guardar el cambio.'));
        }
    };

    const alternarSeleccion = (inv) => {
        const n = new Map(seleccion);
        if (n.has(inv.id)) n.delete(inv.id); else n.set(inv.id, inv);
        setSeleccion(n);
    };
    const seleccionadas = [...seleccion.values()];
    const mismoAcreedor = seleccionadas.length > 0 && new Set(seleccionadas.map(claveAcreedor)).size === 1;
    const saldoSeleccion = seleccionadas.reduce((a, i) => a + i.balance, 0);

    const borrar = async () => {
        try {
            await axios.delete(`${API}/api/supplierinvoices/${aBorrar.id}`);
            setABorrar(null);
            cargar();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo eliminar.'));
            setABorrar(null);
        }
    };

    const hoy = hoyISO();
    const editable = (inv) => inv.status !== 'Pagado' && !isOperator;

    return (
        <div className="ap">
            <div className="ap-cabecera">
                <h2>Acreedores pendientes</h2>
                <div className="ap-buscador">
                    <Search size={20} />
                    <input
                        value={busqueda}
                        onChange={e => setBusqueda(e.target.value)}
                        placeholder="Buscar factura, acreedor o concepto…"
                        aria-label="Buscar factura, acreedor o concepto"
                    />
                    {busqueda && <button type="button" onClick={() => setBusqueda('')} aria-label="Borrar búsqueda"><X size={18} /></button>}
                </div>
            </div>

            {!isOperator && datos.totals && (
                <div className="ap-totales" aria-live="polite">
                    <div><span>Comprobantes</span><strong>{datos.totalCount}</strong></div>
                    <div><span>Importe</span><strong>{pesos(datos.totals.total)}</strong></div>
                    <div><span>Pagado</span><strong>{pesos(datos.totals.paid)}</strong></div>
                    <div className="ap-totales__saldo"><span>Total a pagar (filtrado)</span><strong>{pesos(datos.totals.balance)}</strong></div>
                </div>
            )}

            <div className="ap-acciones">
                <button type="button" className="btn btn-secondary" onClick={() => { setFiltros(FILTROS_INICIALES); setBusqueda(''); }} disabled={enInicio}>
                    <FilterX size={18} /> Ver solo pendientes
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => { setFiltros(SIN_FILTROS); setBusqueda(''); }} disabled={sinFiltros}>
                    Quitar todos los filtros
                </button>
                <span style={{ flex: 1 }} />
                {!isOperator && seleccionadas.length > 0 && (
                    <>
                        <span className="ap-seleccion">
                            {seleccionadas.length} seleccionada{seleccionadas.length > 1 ? 's' : ''} · {pesos(saldoSeleccion)}
                        </span>
                        <button type="button" className="btn btn-secondary" onClick={() => setSeleccion(new Map())}>Limpiar selección</button>
                        <button type="button" className="btn btn-primary btn-lg" disabled={!mismoAcreedor}
                            title={mismoAcreedor ? '' : 'Solo se pueden pagar juntas facturas del mismo acreedor'}
                            onClick={() => onPayMany(seleccionadas, () => { setSeleccion(new Map()); cargar(); })}>
                            <Wallet size={18} /> Pagar seleccionadas
                        </button>
                    </>
                )}
            </div>

            {error && <div className="ap-error" role="alert"><AlertCircle size={18} /> {error}</div>}

            <div className="table-container ap-tabla">
                <table className="data-table">
                    <thead>
                        <tr>
                            {!isOperator && <th className="ap-col-check" aria-label="Seleccionar" />}
                            {columnas.map(c => (
                                <th key={c.id} className={c.align === 'right' ? 'ap-num' : ''}>
                                    <ColumnFilter
                                        label={c.label}
                                        kind={c.kind}
                                        value={filtros[c.id]}
                                        options={opciones[c.id] || []}
                                        onApply={(v) => aplicar(c.id, v)}
                                        sortKey={c.sort}
                                        sort={sort}
                                        onSort={(key, dir) => setSort({ key, dir })}
                                        align={c.align}
                                    />
                                </th>
                            ))}
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody className={loading ? 'ap-cargando' : ''}>
                        {datos.items.map(inv => {
                            const vencida = inv.dueDate.slice(0, 10) < hoy && inv.status !== 'Pagado';
                            return (
                                <tr key={inv.id} className={seleccion.has(inv.id) ? 'ap-fila--sel' : ''}>
                                    {!isOperator && (
                                        <td className="ap-col-check">
                                            <input type="checkbox" checked={seleccion.has(inv.id)} disabled={inv.status === 'Pagado'}
                                                onChange={() => alternarSeleccion(inv)} aria-label={`Seleccionar ${inv.invoiceNumber || inv.concept}`} />
                                        </td>
                                    )}
                                    <td className={vencida ? 'ap-vencida' : ''}>
                                        {vencida && <AlertCircle size={16} />} {fechaCorta(inv.dueDate)}
                                    </td>
                                    <td><span className={`ap-tipo ${inv.creditorType === TIPO_OTRO ? 'ap-tipo--otro' : ''}`}>{inv.creditorType}</span></td>
                                    <td>{inv.creditorName}</td>
                                    <td className="ap-nowrap">{inv.invoiceNumber || '—'}</td>
                                    <td className="ap-concepto" title={inv.concept || ''}>{inv.concept || '—'}</td>
                                    <td>{inv.branch || '—'}</td>
                                    <td><span className={`status-badge ${BADGE[inv.status] || ''}`}>{inv.status}</span></td>
                                    <td>
                                        {inv.supplierId == null ? '—' : isOperator ? (
                                            <span className={`status-badge ${inv.stockpiled ? 'warning' : 'success'}`}>{inv.stockpiled ? 'En acopio' : 'Recibido'}</span>
                                        ) : (
                                            <select className="input-field ap-select" value={inv.stockpiled ? 'si' : 'no'}
                                                onChange={e => planificar(inv, 'stockpiled', e.target.value === 'si')} aria-label="Acopio">
                                                <option value="no">Recibido</option>
                                                <option value="si">En acopio</option>
                                            </select>
                                        )}
                                    </td>
                                    {!isOperator && (
                                        <>
                                            <td className="ap-num">{pesos(inv.totalAmount)}</td>
                                            <td className="ap-num ap-pagado">{pesos(inv.paidAmount)}</td>
                                            <td className="ap-num ap-saldo">{pesos(inv.balance)}</td>
                                        </>
                                    )}
                                    <td>
                                        <select className="input-field ap-select" value={inv.plannedPaymentMethod || ''} disabled={!editable(inv)}
                                            onChange={e => planificar(inv, 'plannedPaymentMethod', e.target.value)} aria-label="Medio de pago previsto">
                                            <option value="">— Sin definir —</option>
                                            {[...new Set([...medios, inv.plannedPaymentMethod].filter(Boolean))].map(m => <option key={m} value={m}>{m}</option>)}
                                        </select>
                                    </td>
                                    <td>
                                        <select className="input-field ap-select" value={inv.assignedDay || ''} disabled={!editable(inv)}
                                            onChange={e => planificar(inv, 'assignedDay', e.target.value)} aria-label="Día">
                                            <option value="">— Día —</option>
                                            {DIAS.map(d => <option key={d} value={d}>{d}</option>)}
                                        </select>
                                    </td>
                                    <td>
                                        <select className="input-field ap-select" value={inv.assignedWeek || ''} disabled={!editable(inv)}
                                            onChange={e => planificar(inv, 'assignedWeek', e.target.value)} aria-label="Semana">
                                            <option value="">— Semana —</option>
                                            {SEMANAS.map(s => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    </td>
                                    <td>
                                        <div className="ap-botones">
                                            {inv.status !== 'Pagado' && !isOperator && (
                                                <button type="button" className="btn btn-primary" onClick={() => onPayAction(inv, cargar)}>Pagar</button>
                                            )}
                                            <button type="button" className="btn btn-secondary" onClick={() => onHistory(inv, cargar)}>{isOperator ? 'Ver detalle' : 'Pagos'}</button>
                                            {!isOperator && (
                                                <button type="button" className="btn ap-borrar" onClick={() => setABorrar(inv)} title="Eliminar" aria-label="Eliminar">
                                                    <Trash2 size={18} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {!loading && datos.items.length === 0 && (
                            <tr>
                                <td colSpan={columnas.length + (isOperator ? 1 : 2)} className="ap-sin-datos">
                                    No hay comprobantes con estos filtros.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {datos.totalCount > 0 && (
                <div className="ap-paginado">
                    <label>
                        Mostrar
                        <select value={pageSize} onChange={e => setPageSize(Number(e.target.value))} className="input-field ap-select">
                            {[20, 50, 100, 200].map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                        por página
                    </label>
                    <span>Página {page} de {datos.totalPages} ({datos.totalCount} comprobantes)</span>
                    <div className="ap-botones">
                        <button type="button" className="btn btn-secondary" onClick={() => setPage(1)} disabled={page === 1} aria-label="Primera página"><ChevronsLeft size={18} /></button>
                        <button type="button" className="btn btn-secondary" onClick={() => setPage(p => p - 1)} disabled={page === 1} aria-label="Página anterior"><ChevronLeft size={18} /></button>
                        <button type="button" className="btn btn-secondary" onClick={() => setPage(p => p + 1)} disabled={page >= datos.totalPages} aria-label="Página siguiente"><ChevronRight size={18} /></button>
                        <button type="button" className="btn btn-secondary" onClick={() => setPage(datos.totalPages)} disabled={page >= datos.totalPages} aria-label="Última página"><ChevronsRight size={18} /></button>
                    </div>
                </div>
            )}

            {aBorrar && (
                <div className="modal-overlay">
                    <div className="modal-content modal-content--confirm">
                        <div className="modal-header"><h2>Eliminar comprobante</h2></div>
                        <div className="modal-body">
                            <p>¿Eliminar <strong>{aBorrar.invoiceNumber || aBorrar.concept}</strong> de {aBorrar.creditorName} por {pesos(aBorrar.totalAmount)}?</p>
                            <p>Se borran también sus pagos. No se puede deshacer.</p>
                        </div>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-secondary btn-lg" onClick={() => setABorrar(null)}>Cancelar</button>
                            <button type="button" className="btn btn-danger btn-lg" onClick={borrar}>Eliminar</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

