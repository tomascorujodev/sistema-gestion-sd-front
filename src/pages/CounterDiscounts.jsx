import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Plus, Search, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ConfirmationModal from '../components/ConfirmationModal';
import { API, mensajeDeError, diaAR, fecha } from '../facturacion';
import '../Facturacion.css';

const DESCUENTOS = `${API}/api/counter-discounts`;
const vacio = { name: '', percentage: '', validFrom: '', validTo: '', isActive: true, categories: [], incluidos: [], excluidos: [] };

const hoyISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Estado para mostrar a partir de activo + vigencia (DateOnly "aaaa-mm-dd"). */
function estadoDe(d, hoy) {
    if (!d.isActive) return { badge: '', texto: 'Inactivo', activo: false };
    if (d.validTo && d.validTo < hoy) return { badge: 'badge--danger', texto: 'Vencido', activo: false };
    if (d.validFrom && d.validFrom > hoy) return { badge: 'badge--warning', texto: 'Programado', activo: true };
    return { badge: 'badge--success', texto: 'Activo', activo: true };
}

function vigencia(d) {
    if (!d.validFrom && !d.validTo) return ['Siempre', null];
    if (d.validTo) return [`Hasta ${diaAR(d.validTo)}`, d.validFrom ? `desde ${diaAR(d.validFrom)}` : null];
    return [`Desde ${diaAR(d.validFrom)}`, null];
}

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Descuentos de mostrador (DECISIONES #15–#17): por familia/marca y productos sueltos, % fijo,
 * vigencia opcional. La caja los ofrece con F6. Uno ya usado no se borra ni cambia de %: se desactiva.
 * Figma: "Panel — Facturación · Descuentos de mostrador".
 */
export default function CounterDiscounts() {
    const [lista, setLista] = useState([]);
    const [familias, setFamilias] = useState([]);
    const [pestana, setPestana] = useState('activos');
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(true);
    const [form, setForm] = useState(null);
    const [errorForm, setErrorForm] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [borrar, setBorrar] = useState(null);
    const hoy = hoyISO();

    const cargar = useCallback(async () => {
        try {
            const [d, f] = await Promise.all([axios.get(DESCUENTOS), axios.get(`${API}/api/products/categories`)]);
            setLista(d.data);
            setFamilias(f.data.map((c) => c.name));
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar los descuentos.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    const activos = useMemo(() => lista.filter((d) => estadoDe(d, hoy).activo), [lista, hoy]);
    const otros = useMemo(() => lista.filter((d) => !estadoDe(d, hoy).activo), [lista, hoy]);
    const visibles = pestana === 'activos' ? activos : otros;

    // ---------------------------------------------------------------- formulario

    const productosPorId = async (ids) => {
        const r = await Promise.all(ids.map((id) => axios.get(`${API}/api/products/${id}`).then((x) => x.data).catch(() => ({ id, name: `Producto #${id}`, sku: '' }))));
        return r.map((p) => ({ id: p.id, name: p.name, sku: p.sku }));
    };

    const abrir = async (d) => {
        setErrorForm('');
        if (!d) { setForm({ ...vacio }); return; }
        const [incluidos, excluidos] = await Promise.all([productosPorId(d.includedProductIds), productosPorId(d.excludedProductIds)]);
        setForm({
            id: d.id, name: d.name, percentage: String(d.percentage), validFrom: d.validFrom ?? '', validTo: d.validTo ?? '',
            isActive: d.isActive, categories: d.categories, incluidos, excluidos, alcanzados: d.productosAlcanzados,
        });
    };

    const cuerpo = (f) => ({
        name: f.name.trim(),
        percentage: Number(String(f.percentage).replace(',', '.')),
        isActive: f.isActive,
        validFrom: f.validFrom || null,
        validTo: f.validTo || null,
        categories: f.categories,
        includedProductIds: f.incluidos.map((p) => p.id),
        excludedProductIds: f.excluidos.map((p) => p.id),
    });

    const guardar = async (e) => {
        e.preventDefault();
        setErrorForm('');
        setGuardando(true);
        try {
            if (form.id) await axios.put(`${DESCUENTOS}/${form.id}`, cuerpo(form));
            else await axios.post(DESCUENTOS, cuerpo(form));
            setForm(null);
            cargar();
        } catch (err) {
            setErrorForm(mensajeDeError(err, 'No se pudo guardar el descuento.'));
        } finally {
            setGuardando(false);
        }
    };

    // Activar/desactivar: se manda el descuento entero con el tilde cambiado.
    const alternar = async (d) => {
        try {
            await axios.put(`${DESCUENTOS}/${d.id}`, {
                name: d.name, percentage: d.percentage, isActive: !d.isActive, validFrom: d.validFrom, validTo: d.validTo,
                categories: d.categories, includedProductIds: d.includedProductIds, excludedProductIds: d.excludedProductIds,
            });
            cargar();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo cambiar el descuento.'));
        }
    };

    const eliminar = async () => {
        try {
            await axios.delete(`${DESCUENTOS}/${borrar.id}`);
            setBorrar(null);
            cargar();
        } catch (err) {
            setBorrar(null);
            setError(mensajeDeError(err, 'No se pudo borrar el descuento.'));
        }
    };

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Facturación' }, { label: 'Descuentos de mostrador' }]}
                title="Descuentos de mostrador"
                subtitle="Los que la caja puede aplicar (F6). Solo mostrador: la web usa las ofertas del producto."
                actions={<button className="btn btn-primary" onClick={() => abrir(null)}><Plus /> Nuevo descuento</button>}
            />
            <div className="notice notice--info">
                Un descuento que ya se usó en una venta no se borra ni cambia de porcentaje: se desactiva y, si hace falta, se crea otro.
            </div>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            <div className="table-container">
                <div className="tabs-container" role="tablist">
                    <button role="tab" aria-selected={pestana === 'activos'} className={`tab-button${pestana === 'activos' ? ' active' : ''}`} onClick={() => setPestana('activos')}>
                        Activos <span className="tab-count">{activos.length}</span>
                    </button>
                    <button role="tab" aria-selected={pestana === 'otros'} className={`tab-button${pestana === 'otros' ? ' active' : ''}`} onClick={() => setPestana('otros')}>
                        Inactivos y vencidos <span className="tab-count">{otros.length}</span>
                    </button>
                </div>
                <table className="data-table fact-table">
                    <thead>
                        <tr>
                            <th>Descuento</th><th>%</th><th>Alcance</th><th>Vigencia</th><th>Productos</th><th>Estado</th>
                            <th style={{ textAlign: 'right' }}>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {cargando && <tr><td colSpan={7} className="fact-muted">Cargando…</td></tr>}
                        {!cargando && visibles.length === 0 && (
                            <tr><td colSpan={7} className="empty-state">{pestana === 'activos' ? 'No hay descuentos activos.' : 'No hay descuentos inactivos ni vencidos.'}</td></tr>
                        )}
                        {visibles.map((d) => {
                            const e = estadoDe(d, hoy);
                            const [vig, vigSub] = vigencia(d);
                            const partes = [
                                d.categories.length && plural(d.categories.length, 'familia', 'familias'),
                                d.includedProductIds.length && plural(d.includedProductIds.length, 'producto suelto', 'productos sueltos'),
                                d.excludedProductIds.length && plural(d.excludedProductIds.length, 'excluido', 'excluidos'),
                            ].filter(Boolean);
                            return (
                                <tr key={d.id}>
                                    <td><span className="fact-strong">{d.name}</span><span className="fact-sub">Modificado por {d.updatedBy ?? '—'} · {fecha(d.updatedAt)}</span></td>
                                    <td className="fact-pct">{d.percentage} %</td>
                                    <td>
                                        {d.categories.length ? d.categories.join(', ') : plural(d.includedProductIds.length, 'producto suelto', 'productos sueltos')}
                                        <span className="fact-sub">{partes.join(' · ') || 'Sin alcance'}</span>
                                    </td>
                                    <td>{vig}{vigSub && <span className="fact-sub">{vigSub}</span>}</td>
                                    <td>{d.productosAlcanzados}</td>
                                    <td><span className={`badge ${e.badge}`}>{e.texto}</span></td>
                                    <td>
                                        <div className="fact-actions">
                                            <button className="btn btn-ghost btn-sm" onClick={() => abrir(d)}>Editar</button>
                                            <button className="btn btn-secondary btn-sm" onClick={() => alternar(d)}>{d.isActive ? 'Desactivar' : 'Activar'}</button>
                                            {!e.activo && <button className="btn btn-ghost btn-sm" onClick={() => setBorrar(d)}>Borrar</button>}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            {form && (
                <div className="modal-overlay" onClick={() => !guardando && setForm(null)}>
                    <form className="modal-content" style={{ maxWidth: 640 }} role="dialog" aria-modal="true" aria-labelledby="dto-title" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
                        <div className="modal-header">
                            <div>
                                <h2 id="dto-title">{form.id ? `Editar ${form.name}` : 'Nuevo descuento de mostrador'}</h2>
                                <p className="modal-subtitle">El cajero lo ve con F6 en los productos que alcanza.</p>
                            </div>
                            <button type="button" onClick={() => setForm(null)} className="close-btn" aria-label="Cerrar"><X /></button>
                        </div>
                        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <div className="form-group">
                                <label className="input-label" htmlFor="dto-name">Nombre</label>
                                <input id="dto-name" className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} required autoFocus placeholder="Ej.: Accesorios perros 15 %" />
                                <span className="field-hint">Lo ve el cajero al apretar F6.</span>
                            </div>
                            <div className="fact-form fact-form--3">
                                <div className="form-group">
                                    <label className="input-label" htmlFor="dto-pct">Porcentaje</label>
                                    <input id="dto-pct" className="input-field" inputMode="decimal" value={form.percentage} onChange={(e) => setForm({ ...form, percentage: e.target.value.replace(/[^\d.,]/g, '') })} required placeholder="15" />
                                </div>
                                <div className="form-group">
                                    <label className="input-label" htmlFor="dto-desde">Vigente desde (opcional)</label>
                                    <input id="dto-desde" className="input-field" type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} />
                                </div>
                                <div className="form-group">
                                    <label className="input-label" htmlFor="dto-hasta">Vigente hasta (opcional)</label>
                                    <input id="dto-hasta" className="input-field" type="date" value={form.validTo} onChange={(e) => setForm({ ...form, validTo: e.target.value })} />
                                </div>
                            </div>

                            <div className="fact-scope">
                                <span className="fact-scope__title">Familias o marcas completas</span>
                                <span className="fact-note" style={{ margin: 0 }}>Todos los productos de esa familia, incluidos los que se agreguen después.</span>
                                <div className="fact-pills">
                                    {form.categories.map((c) => (
                                        <span key={c} className="fact-pill">{c}<button type="button" aria-label={`Quitar ${c}`} onClick={() => setForm({ ...form, categories: form.categories.filter((x) => x !== c) })}>×</button></span>
                                    ))}
                                    <select className="input-field" style={{ width: 'auto', minWidth: 200 }} value="" aria-label="Agregar familia"
                                        onChange={(e) => e.target.value && setForm({ ...form, categories: [...form.categories, e.target.value] })}>
                                        <option value="">+ Agregar familia</option>
                                        {familias.filter((f) => !form.categories.includes(f)).map((f) => <option key={f} value={f}>{f}</option>)}
                                    </select>
                                </div>
                            </div>

                            <SelectorProductos titulo="Productos sueltos que se suman" elegidos={form.incluidos}
                                onCambio={(incluidos) => setForm({ ...form, incluidos })} />
                            <SelectorProductos titulo="Productos que se excluyen" ayuda="Aunque su familia esté incluida." elegidos={form.excluidos}
                                onCambio={(excluidos) => setForm({ ...form, excluidos })} />

                            {form.id && (
                                <label className="fact-muted" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Activo
                                </label>
                            )}
                            <div className="fact-summary">
                                {form.id
                                    ? <><strong>Hoy alcanza a {form.alcanzados} productos.</strong> Se recalcula al guardar.</>
                                    : <><strong>La cantidad de productos se calcula al guardar.</strong> Se guarda activo.</>}
                            </div>
                            {errorForm && <div className="notice notice--danger" role="alert">{errorForm}</div>}
                        </div>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
                            <button type="submit" className="btn btn-primary" disabled={guardando}>Guardar descuento</button>
                        </div>
                    </form>
                </div>
            )}

            <ConfirmationModal
                isOpen={!!borrar}
                onClose={() => setBorrar(null)}
                onConfirm={eliminar}
                title={`Borrar ${borrar?.name ?? ''}`}
                message="Solo se puede borrar si nunca se usó en una venta. Si ya se usó, queda inactivo."
                confirmText="Borrar"
                isDestructive
            />
        </div>
    );
}

/** Buscador de productos por nombre o SKU (api/products?search=) que arma una lista de elegidos. */
function SelectorProductos({ titulo, ayuda, elegidos, onCambio }) {
    const [texto, setTexto] = useState('');
    const [resultados, setResultados] = useState([]);

    useEffect(() => {
        const t = texto.trim();
        if (t.length < 2) return;
        const id = setTimeout(async () => {
            try {
                const { data } = await axios.get(`${API}/api/products`, { params: { search: t, pageSize: 8 } });
                setResultados(data.items.filter((p) => !elegidos.some((e) => e.id === p.id)));
            } catch { setResultados([]); }
        }, 250);
        return () => clearTimeout(id);
    }, [texto, elegidos]);

    // Con menos de 2 letras no se busca: se esconden los resultados anteriores.
    const mostrar = texto.trim().length >= 2 ? resultados : [];

    return (
        <div className="fact-scope">
            <span className="fact-scope__title">{titulo}</span>
            {ayuda && <span className="fact-note" style={{ margin: 0 }}>{ayuda}</span>}
            <div className="fact-search">
                <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--color-text-tertiary)' }} />
                <input className="input-field" style={{ paddingLeft: 36 }} value={texto} onChange={(e) => setTexto(e.target.value)}
                    placeholder="Buscar por nombre o SKU" aria-label={`${titulo}: buscar producto`}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); if (e.key === 'Escape') { e.stopPropagation(); setTexto(''); } }} />
                {mostrar.length > 0 && (
                    <ul className="fact-results">
                        {mostrar.map((p) => (
                            <li key={p.id}>
                                <button type="button" onClick={() => { onCambio([...elegidos, { id: p.id, name: p.name, sku: p.sku }]); setTexto(''); }}>
                                    {p.name} <span className="fact-muted">· {p.sku}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {elegidos.length > 0 ? (
                <div className="fact-pills">
                    {elegidos.map((p) => (
                        <span key={p.id} className="fact-pill">{p.name}{p.sku && ` · ${p.sku}`}
                            <button type="button" aria-label={`Quitar ${p.name}`} onClick={() => onCambio(elegidos.filter((x) => x.id !== p.id))}>×</button>
                        </span>
                    ))}
                </div>
            ) : <span className="fact-muted">Ninguno</span>}
        </div>
    );
}
