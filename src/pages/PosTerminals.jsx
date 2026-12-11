import { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Plus, Store, X, Check } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import ConfirmationModal from '../components/ConfirmationModal';
import { API, mensajeDeError, fecha, hace, quedan, horaDe, pv } from '../facturacion';
import '../Facturacion.css';

const TERMINALES = `${API}/api/pos/terminals`;
const vacio = { name: '', branch: '', ptoVtaCae: '', ptoVtaCaea: '' };

/** Estado para mostrar: un código vigente manda sobre el resto (se está por vincular). */
function estadoDe(t, ahora) {
    const resta = quedan(t.codigoVence, ahora);
    if (resta) return { tono: 'warning', texto: 'Esperando código', sub: `vence a las ${horaDe(t.codigoVence)} (quedan ${resta})` };
    if (t.estado === 'Vinculada') return { tono: 'success', texto: 'Vinculada', sub: t.enrolledAt ? `desde ${fecha(t.enrolledAt)}` : null };
    if (t.estado === 'Revocada') return { tono: 'danger', texto: 'Revocada', sub: t.revokedAt ? `el ${fecha(t.revokedAt)}` : null };
    return { tono: 'neutral', texto: 'Sin vincular', sub: null };
}

/**
 * Cajas de cada local (docs/facturacion/F4 "Alta de caja"). El Admin da de alta la caja,
 * genera un código de un solo uso (10 min) y lo escribe en la PC. Revocar la desconecta en el acto.
 * Figma: "Panel — Facturación · Cajas".
 */
export default function PosTerminals() {
    const [cajas, setCajas] = useState([]);
    const [codigos, setCodigos] = useState([]);
    const [locales, setLocales] = useState({});
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState('');
    const [form, setForm] = useState(null);
    const [errorForm, setErrorForm] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [vincular, setVincular] = useState(null); // { caja, codigo, vence, desde }
    const [revocar, setRevocar] = useState(null);
    const [ahora, setAhora] = useState(Date.now());

    const cargar = useCallback(async () => {
        try {
            const [t, c, e] = await Promise.all([
                axios.get(TERMINALES),
                axios.get(`${API}/api/store-branches/codes`),
                axios.get(`${API}/api/arca/encabezados`).catch(() => ({ data: { locales: [] } })),
            ]);
            setCajas(t.data);
            // Sucursales posibles: las de los usuarios y las registradas en Sucursales / con cajas.
            setCodigos([...new Set([...c.data, ...e.data.locales.map((l) => l.codigo)])]);
            setLocales(Object.fromEntries(e.data.locales.map((l) => [l.codigo.toLowerCase(), l])));
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar las cajas.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    // Reloj para las cuentas regresivas; la lista se refresca cada 30 s (última conexión).
    useEffect(() => {
        const t = setInterval(() => setAhora(Date.now()), 1000);
        const r = setInterval(cargar, 30000);
        return () => { clearInterval(t); clearInterval(r); };
    }, [cargar]);

    const grupos = useMemo(() => {
        const porSucursal = new Map();
        for (const c of [...cajas].sort((a, b) => a.branch.localeCompare(b.branch) || a.name.localeCompare(b.name))) {
            if (!porSucursal.has(c.branch)) porSucursal.set(c.branch, []);
            porSucursal.get(c.branch).push(c);
        }
        return [...porSucursal.entries()];
    }, [cajas]);

    // ---------------------------------------------------------------- alta / edición

    const abrirForm = (caja) => {
        setErrorForm('');
        setForm(caja
            ? { id: caja.id, name: caja.name, branch: caja.branch, ptoVtaCae: String(caja.ptoVtaCae), ptoVtaCaea: caja.ptoVtaCaea == null ? '' : String(caja.ptoVtaCaea) }
            : { ...vacio, branch: codigos[0] || '', ptoVtaCae: pvCaeDe(codigos[0]) });
    };

    // El PV CAE es el del local: se propone el que ya usan sus otras cajas.
    const pvCaeDe = (branch) => {
        const otra = cajas.find((c) => c.branch === branch);
        return otra ? String(otra.ptoVtaCae) : '';
    };

    const guardar = async (e) => {
        e.preventDefault();
        setErrorForm('');
        setGuardando(true);
        const datos = {
            name: form.name.trim(),
            branch: form.branch,
            ptoVtaCae: Number(form.ptoVtaCae) || 0,
            ptoVtaCaea: form.ptoVtaCaea === '' ? null : Number(form.ptoVtaCaea),
        };
        try {
            if (form.id) {
                await axios.put(`${TERMINALES}/${form.id}`, datos);
                setForm(null);
            } else {
                const { data } = await axios.post(TERMINALES, datos);
                setForm(null);
                setVincular({ caja: { id: data.terminalId, name: datos.name, branch: datos.branch }, codigo: data.codigo, vence: data.vence, desde: Date.now() });
            }
            cargar();
        } catch (err) {
            setErrorForm(mensajeDeError(err, 'No se pudo guardar la caja.'));
        } finally {
            setGuardando(false);
        }
    };

    // ---------------------------------------------------------------- vincular / revocar

    const generarCodigo = async (caja) => {
        try {
            const { data } = await axios.post(`${TERMINALES}/${caja.id}/code`);
            setVincular({ caja, codigo: data.codigo, vence: data.vence, desde: Date.now() });
            cargar();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo generar el código.'));
        }
    };

    const confirmarRevocar = async () => {
        try {
            await axios.post(`${TERMINALES}/${revocar.id}/revoke`);
            setRevocar(null);
            cargar();
        } catch (err) {
            setRevocar(null);
            setError(mensajeDeError(err, 'No se pudo revocar la caja.'));
        }
    };

    const accionesDe = (c) => {
        const esperando = !!quedan(c.codigoVence, ahora);
        return (
            <div className="fact-actions">
                <button className="btn btn-ghost btn-sm" onClick={() => abrirForm(c)}>Editar</button>
                {c.estado === 'Vinculada' && !esperando && (
                    <button className="btn btn-danger btn-sm" onClick={() => setRevocar(c)}>Revocar</button>
                )}
                {esperando && <button className="btn btn-secondary btn-sm" onClick={() => generarCodigo(c)}>Generar otro código</button>}
                {!esperando && c.estado === 'SinVincular' && <button className="btn btn-primary btn-sm" onClick={() => generarCodigo(c)}>Vincular</button>}
                {!esperando && c.estado === 'Revocada' && <button className="btn btn-secondary btn-sm" onClick={() => generarCodigo(c)}>Vincular de nuevo</button>}
            </div>
        );
    };

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Facturación' }, { label: 'Cajas' }]}
                title="Cajas"
                subtitle="Las PCs que facturan en cada local. Vinculá una PC con un código de un solo uso."
                actions={<button className="btn btn-primary" onClick={() => abrirForm(null)} disabled={codigos.length === 0}><Plus /> Nueva caja</button>}
            />

            <div className="notice notice--info">
                Para vincular una PC: instalá la caja, tocá Vincular y escribí el código en la PC. Vale 10 minutos y sirve una sola vez. Revocar corta el acceso en el acto.
            </div>
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            <div className="table-container">
                <table className="data-table fact-table">
                    <thead>
                        <tr>
                            <th>Caja</th>
                            <th>Puntos de venta</th>
                            <th>Estado</th>
                            <th>Última conexión</th>
                            <th style={{ textAlign: 'right' }}>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {cargando && <tr><td colSpan={5} className="fact-muted">Cargando…</td></tr>}
                        {!cargando && cajas.length === 0 && (
                            <tr><td colSpan={5} className="empty-state">Todavía no hay cajas. Creá la primera con «Nueva caja».</td></tr>
                        )}
                        {grupos.map(([branch, lista]) => {
                            const local = locales[branch.toLowerCase()];
                            const detalle = local && !local.encabezado.completo
                                ? 'Faltan datos fiscales del local'
                                : local?.encabezado.domicilio ?? '';
                            return [
                                <tr key={`g-${branch}`} className="fact-group">
                                    <td colSpan={5}>
                                        <span className="fact-group__title"><Store /> {local?.nombre ?? branch}</span>
                                        <span className="fact-group__detail">PV CAE {pv(lista[0].ptoVtaCae)}{detalle && ` · ${detalle}`}</span>
                                    </td>
                                </tr>,
                                ...lista.map((c) => {
                                    const e = estadoDe(c, ahora);
                                    const badge = { success: 'badge--success', warning: 'badge--warning', danger: 'badge--danger', neutral: '' }[e.tono];
                                    return (
                                        <tr key={c.id}>
                                            <td><span className="fact-strong">{c.name}</span><span className="fact-sub">#{c.id}</span></td>
                                            <td>
                                                CAE {pv(c.ptoVtaCae)}
                                                <span className="fact-sub">{c.ptoVtaCaea ? `Contingencia CAEA ${pv(c.ptoVtaCaea)}` : 'Sin contingencia'}</span>
                                            </td>
                                            <td><span className={`badge ${badge}`}>{e.texto}</span>{e.sub && <span className="fact-sub">{e.sub}</span>}</td>
                                            <td>
                                                {hace(c.lastSeenAt)}
                                                {c.appVersion && <span className="fact-sub">Versión {c.appVersion}</span>}
                                            </td>
                                            <td>{accionesDe(c)}</td>
                                        </tr>
                                    );
                                }),
                            ];
                        })}
                    </tbody>
                </table>
            </div>

            {form && (
                <div className="modal-overlay" onClick={() => !guardando && setForm(null)}>
                    <form className="modal-content" role="dialog" aria-modal="true" aria-labelledby="caja-title" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
                        <div className="modal-header">
                            <div>
                                <h2 id="caja-title">{form.id ? `Editar ${form.name}` : 'Nueva caja'}</h2>
                                {!form.id && <p className="modal-subtitle">Después de guardarla vas a ver el código para vincular la PC.</p>}
                            </div>
                            <button type="button" onClick={() => setForm(null)} className="close-btn" aria-label="Cerrar"><X /></button>
                        </div>
                        <div className="modal-body fact-form">
                            <div className="form-group fact-form__full">
                                <label className="input-label" htmlFor="cj-name">Nombre</label>
                                <input id="cj-name" className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={100} required autoFocus />
                                <span className="field-hint">Para reconocerla en la lista (ej.: Mostrador fondo).</span>
                            </div>
                            <div className="form-group">
                                <label className="input-label" htmlFor="cj-branch">Sucursal</label>
                                <select id="cj-branch" className="input-field" value={form.branch} required
                                    onChange={(e) => setForm({ ...form, branch: e.target.value, ptoVtaCae: form.id ? form.ptoVtaCae : (pvCaeDe(e.target.value) || form.ptoVtaCae) })}>
                                    {codigos.map((c) => <option key={c} value={c}>{locales[c.toLowerCase()]?.nombre ?? c}</option>)}
                                </select>
                            </div>
                            <div className="form-group">
                                <label className="input-label" htmlFor="cj-cae">PV CAE</label>
                                <input id="cj-cae" className="input-field" type="number" min="1" max="99998" step="1" value={form.ptoVtaCae} onChange={(e) => setForm({ ...form, ptoVtaCae: e.target.value })} required />
                            </div>
                            <div className="form-group fact-form__full">
                                <label className="input-label" htmlFor="cj-caea">PV de contingencia (CAEA)</label>
                                <input id="cj-caea" className="input-field" type="number" min="1" max="99998" step="1" value={form.ptoVtaCaea} onChange={(e) => setForm({ ...form, ptoVtaCaea: e.target.value })} placeholder="Vacío: sin contingencia" />
                                <span className="field-hint">Uno por caja. No se puede cambiar después de facturar en contingencia.</span>
                            </div>
                            {errorForm && <div className="notice notice--danger fact-form__full" role="alert">{errorForm}</div>}
                        </div>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
                            <button type="submit" className="btn btn-primary" disabled={guardando}>{form.id ? 'Guardar' : 'Guardar y vincular'}</button>
                        </div>
                    </form>
                </div>
            )}

            {vincular && (
                <VincularModal datos={vincular} cajas={cajas} ahora={ahora} recargar={cargar}
                    onOtro={() => generarCodigo(vincular.caja)} onCerrar={() => { setVincular(null); cargar(); }} />
            )}

            <ConfirmationModal
                isOpen={!!revocar}
                onClose={() => setRevocar(null)}
                onConfirm={confirmarRevocar}
                title={`Revocar ${revocar?.name ?? ''}`}
                message="La PC deja de poder facturar en el acto. Para volver a usarla hay que vincularla con un código nuevo."
                confirmText="Revocar"
                isDestructive
            />
        </div>
    );
}

/** Código de un solo uso. Se actualiza solo (cada 3 s) para avisar cuando la PC quedó vinculada. */
function VincularModal({ datos, cajas, ahora, recargar, onOtro, onCerrar }) {
    const { caja, codigo, vence, desde } = datos;
    const resta = quedan(vence, ahora);
    const actual = cajas.find((c) => c.id === caja.id);
    const vinculada = actual?.estado === 'Vinculada' && actual.enrolledAt && new Date(actual.enrolledAt).getTime() >= desde - 60000 && !actual.codigoVence;

    useEffect(() => {
        if (vinculada || !resta) return;
        const t = setInterval(recargar, 3000);
        return () => clearInterval(t);
    }, [vinculada, resta, recargar]);

    useEffect(() => {
        const tecla = (e) => { if (e.key === 'Escape') onCerrar(); };
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onCerrar]);

    return (
        <div className="modal-overlay" onClick={onCerrar}>
            <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby="vinc-title" onClick={(e) => e.stopPropagation()}>
                <div className="modal-header">
                    <div>
                        <h2 id="vinc-title">Vincular {caja.name} · {caja.branch}</h2>
                        <p className="modal-subtitle">Escribí este código en la pantalla «Vincular esta caja» de la PC.</p>
                    </div>
                    <button type="button" onClick={onCerrar} className="close-btn" aria-label="Cerrar"><X /></button>
                </div>
                <div className="modal-body">
                    {vinculada ? (
                        <div className="notice notice--success" role="status"><Check /> La caja quedó vinculada {actual.appVersion ? `(versión ${actual.appVersion})` : ''}. Ya puede entrar un empleado del local.</div>
                    ) : (
                        <>
                            <div className="fact-code">
                                <span className="fact-code__value">{resta ? codigo : '— — — —'}</span>
                                <span className={`badge ${resta ? 'badge--warning' : 'badge--danger'}`}>
                                    {resta ? `Vence a las ${horaDe(vence)} · quedan ${resta}` : 'El código venció: generá otro'}
                                </span>
                            </div>
                            <ol className="fact-steps">
                                <li><span>1</span>En la PC del local, abrí la caja (o instalala con el instalador).</li>
                                <li><span>2</span>En «Vincular esta caja», escribí el código y tocá Vincular.</li>
                                <li><span>3</span>Entrá con tu usuario. Esta ventana se actualiza sola cuando la caja queda vinculada.</li>
                            </ol>
                            <p className="fact-note">Sirve una sola vez. Si la PC ya estaba vinculada, el código la vuelve a vincular y la sesión anterior deja de funcionar.</p>
                        </>
                    )}
                </div>
                <div className="modal-footer">
                    {!vinculada && <button type="button" className="btn btn-secondary" onClick={onOtro}>Generar otro código</button>}
                    <button type="button" className="btn btn-primary" onClick={onCerrar} autoFocus>Listo</button>
                </div>
            </div>
        </div>
    );
}
