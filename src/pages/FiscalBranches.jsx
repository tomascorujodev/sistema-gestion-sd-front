import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Pencil, Store, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { API, mensajeDeError, diaAR } from '../facturacion';
import '../Facturacion.css';

// Cómo se llama cada dato en la lista "faltan" del servidor (Services/Arca/Encabezado.cs).
const CAMPOS = [
    { key: 'fiscalTradeName', label: 'Nombre de fantasía', falta: 'nombre de fantasía' },
    { key: 'fiscalAddress', label: 'Domicilio fiscal del local', falta: 'domicilio fiscal del local' },
    { key: 'fiscalPhone', label: 'Teléfono', falta: null },
    { key: 'activityStartDate', label: 'Inicio de actividades del local', falta: 'inicio de actividades del local' },
];

/**
 * Datos que imprime cada local arriba del ticket (R1.5). Se guardan en la ficha de la sucursal
 * (api/store-branches); el servidor dice qué falta (api/arca/encabezados). En producción una caja
 * no factura si su local está incompleto. Figma: "Panel — Facturación · Datos fiscales del local".
 */
export default function FiscalBranches() {
    const [locales, setLocales] = useState([]);
    const [fichas, setFichas] = useState({});
    const [entorno, setEntorno] = useState('');
    const [error, setError] = useState('');
    const [cargando, setCargando] = useState(true);
    const [form, setForm] = useState(null);
    const [errorForm, setErrorForm] = useState('');
    const [guardando, setGuardando] = useState(false);

    const cargar = useCallback(async () => {
        try {
            const [e, s] = await Promise.all([axios.get(`${API}/api/arca/encabezados`), axios.get(`${API}/api/store-branches`)]);
            setLocales(e.data.locales);
            setEntorno(e.data.entorno);
            setFichas(Object.fromEntries(s.data.map((f) => [f.id, f])));
            setError('');
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudieron cargar los datos de los locales.'));
        } finally {
            setCargando(false);
        }
    }, []);

    useEffect(() => { cargar(); }, [cargar]);

    const contribuyente = locales[0]?.encabezado;

    const abrir = (local) => {
        const f = fichas[local.storeBranchId];
        setErrorForm('');
        setForm({
            ficha: f,
            nombre: local.nombre,
            fiscalTradeName: f.fiscalTradeName ?? '',
            fiscalAddress: f.fiscalAddress ?? '',
            fiscalPhone: f.fiscalPhone ?? '',
            activityStartDate: f.activityStartDate ?? '',
        });
    };

    const guardar = async (e) => {
        e.preventDefault();
        setGuardando(true);
        setErrorForm('');
        // El endpoint guarda la ficha entera: se manda la que vino con los cuatro datos cambiados.
        const datos = {
            ...form.ficha,
            fiscalTradeName: form.fiscalTradeName.trim() || null,
            fiscalAddress: form.fiscalAddress.trim() || null,
            fiscalPhone: form.fiscalPhone.trim() || null,
            activityStartDate: form.activityStartDate || null,
        };
        try {
            await axios.put(`${API}/api/store-branches/${form.ficha.id}`, datos);
            setForm(null);
            cargar();
        } catch (err) {
            setErrorForm(mensajeDeError(err, 'No se pudieron guardar los datos.'));
        } finally {
            setGuardando(false);
        }
    };

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Facturación' }, { label: 'Datos fiscales del local' }]}
                title="Datos fiscales del local"
                subtitle="Lo que imprime cada local arriba del ticket. Sin estos datos la caja no factura en producción."
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
            {cargando && <p className="fact-muted">Cargando…</p>}

            {contribuyente && (
                <dl className="fact-contrib">
                    <div><dt>Razón social</dt><dd>{contribuyente.razonSocial}</dd></div>
                    <div><dt>CUIT</dt><dd>{contribuyente.cuitConGuiones}</dd></div>
                    <div><dt>IIBB</dt><dd>{contribuyente.iibb}</dd></div>
                    <div><dt>Condición</dt><dd>Responsable Inscripto</dd></div>
                    <p>Datos del contribuyente: iguales para todos los locales, se configuran en el servidor.</p>
                </dl>
            )}

            {locales.map((l) => {
                const e = l.encabezado;
                const ficha = fichas[l.storeBranchId];
                const faltaCampo = (c) => c.falta && e.faltan.includes(c.falta);
                const cantidad = e.faltan.length;
                return (
                    <section key={l.codigo} className="card fact-local">
                        <div className="fact-local__data">
                            <div className="fact-local__head">
                                <Store size={20} />
                                <h2>{l.nombre}</h2>
                                <span className={`badge ${e.completo ? 'badge--success' : 'badge--danger'}`}>
                                    {e.completo ? 'Completo' : `Faltan ${cantidad} ${cantidad === 1 ? 'dato' : 'datos'}`}
                                </span>
                                {ficha && <button className="btn btn-secondary btn-sm" onClick={() => abrir(l)}><Pencil /> Editar</button>}
                            </div>
                            {ficha ? (
                                <dl className="fact-fields">
                                    {CAMPOS.map((c) => {
                                        const valor = c.key === 'activityStartDate' ? diaAR(ficha[c.key]) : ficha[c.key];
                                        return (
                                            <div key={c.key}>
                                                <dt>{c.label}</dt>
                                                <dd className={faltaCampo(c) ? 'falta' : ''}>
                                                    {valor || (faltaCampo(c) ? 'Falta cargar' : <span className="fact-muted">Sin cargar (opcional)</span>)}
                                                </dd>
                                            </div>
                                        );
                                    })}
                                </dl>
                            ) : (
                                <div className="notice notice--warning">
                                    {l.nombre} tiene cajas pero no tiene ficha de sucursal. Creala en <Link to="/sucursales-web">Página Web → Sucursales</Link> con el código «{l.codigo}» y volvé acá.
                                </div>
                            )}
                            {!e.completo && (
                                <span className="fact-note">
                                    {entorno === 'homologacion'
                                        ? 'En producción las cajas de este local no van a poder facturar hasta completarlos. En homologación (pruebas) sí.'
                                        : 'Las cajas de este local no pueden facturar hasta completarlos.'}
                                    {l.cajas > 0 && ` Tiene ${l.cajas} ${l.cajas === 1 ? 'caja' : 'cajas'}.`}
                                </span>
                            )}
                        </div>
                        <div className="fact-ticket" aria-label="Vista previa del encabezado del ticket">
                            <span className="fact-ticket__label">ASÍ SALE EN EL TICKET</span>
                            <span className="fact-ticket__brand">{(ficha?.fiscalTradeName ?? e.nombreFantasia ?? '').toUpperCase()}</span>
                            <span>{e.razonSocial}</span>
                            <span>CUIT {e.cuitConGuiones} · IIBB {e.iibb}</span>
                            <span className={e.faltan.includes('domicilio fiscal del local') ? 'falta' : ''}>{ficha?.fiscalAddress ?? '¿Domicilio del local?'}</span>
                            {e.telefono && <span>Tel. {ficha?.fiscalPhone ?? e.telefono}</span>}
                            <span className={e.faltan.includes('inicio de actividades del local') ? 'falta' : ''}>
                                {ficha?.activityStartDate ? `Inicio de actividades ${diaAR(ficha.activityStartDate)}` : '¿Inicio de actividades?'}
                            </span>
                            <span>{e.condicionIva}</span>
                        </div>
                    </section>
                );
            })}

            {form && (
                <div className="modal-overlay" onClick={() => !guardando && setForm(null)}>
                    <form className="modal-content" role="dialog" aria-modal="true" aria-labelledby="fis-title" onClick={(e) => e.stopPropagation()} onSubmit={guardar}>
                        <div className="modal-header">
                            <div>
                                <h2 id="fis-title">Datos fiscales · {form.nombre}</h2>
                                <p className="modal-subtitle">Se imprimen arriba de cada ticket de este local.</p>
                            </div>
                            <button type="button" onClick={() => setForm(null)} className="close-btn" aria-label="Cerrar"><X /></button>
                        </div>
                        <div className="modal-body fact-form">
                            <div className="form-group fact-form__full">
                                <label className="input-label" htmlFor="fis-name">Nombre de fantasía</label>
                                <input id="fis-name" className="input-field" value={form.fiscalTradeName} onChange={(e) => setForm({ ...form, fiscalTradeName: e.target.value })} maxLength={100} autoFocus />
                                <span className="field-hint">Lo que sale en grande arriba del ticket.</span>
                            </div>
                            <div className="form-group">
                                <label className="input-label" htmlFor="fis-tel">Teléfono (opcional)</label>
                                <input id="fis-tel" className="input-field" value={form.fiscalPhone} onChange={(e) => setForm({ ...form, fiscalPhone: e.target.value })} maxLength={50} placeholder="Ej.: 223 345-5657" />
                            </div>
                            <div className="form-group">
                                <label className="input-label" htmlFor="fis-inicio">Inicio de actividades del local</label>
                                <input id="fis-inicio" className="input-field" type="date" value={form.activityStartDate} onChange={(e) => setForm({ ...form, activityStartDate: e.target.value })} />
                            </div>
                            <div className="form-group fact-form__full">
                                <label className="input-label" htmlFor="fis-dom">Domicilio fiscal del local</label>
                                <input id="fis-dom" className="input-field" value={form.fiscalAddress} onChange={(e) => setForm({ ...form, fiscalAddress: e.target.value })} maxLength={200} placeholder="Ej.: Independencia 4169 (7600), Mar del Plata Sur" />
                                <span className="field-hint">Como figura en ARCA para este punto de venta.</span>
                            </div>
                            {errorForm && <div className="notice notice--danger fact-form__full" role="alert">{errorForm}</div>}
                        </div>
                        <div className="modal-footer">
                            <button type="button" className="btn btn-secondary" onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
                            <button type="submit" className="btn btn-primary" disabled={guardando}>Guardar</button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
