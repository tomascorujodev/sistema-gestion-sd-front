import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import { ExternalLink, X } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { mensajeDeError, fechaHora, diaAR } from '../facturacion';
import { VENTAS, dinero, numero, conSigno, medio, estado, enlaceFila, TIPOS_PUNTOS } from '../ventas';
import '../Facturacion.css';

const cantidad = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 3 });

function Caja({ titulo, children, accion }) {
    return (
        <section className="ventas-caja">
            <header><h2>{titulo}</h2>{accion}</header>
            {children}
        </section>
    );
}

function Renglon({ etiqueta, valor, fuerte, tono }) {
    return (
        <div className={`ventas-renglon${fuerte ? ' ventas-renglon--fuerte' : ''}`}>
            <span>{etiqueta}</span>
            <span className={tono === 'exito' ? 'fact-exito' : tono === 'peligro' ? 'fact-peligro' : ''}>{valor}</span>
        </div>
    );
}

/**
 * Detalle de una venta o de un comprobante (Facturación v2, F3). Figma: "Panel · Ventas y clientes · Detalle".
 * Rutas: /ventas/:id (venta) y /ventas/comprobante/:id (NC o factura sin venta).
 */
export default function SaleDetail({ porComprobante = false }) {
    const { id } = useParams();
    const [datos, setDatos] = useState(null);
    const [error, setError] = useState('');
    const [nc, setNc] = useState(false);
    const clave = `${porComprobante ? 'c' : 'v'}${id}`;
    // Al pasar a otra venta, la anterior no se muestra mientras carga.
    const d = datos?.clave === clave ? datos.d : null;
    const [recargas, setRecargas] = useState(0);

    useEffect(() => {
        let vigente = true;
        axios.get(porComprobante ? `${VENTAS}/comprobante/${id}` : `${VENTAS}/${id}`).then(
            ({ data }) => { if (vigente) { setDatos({ clave: `${porComprobante ? 'c' : 'v'}${id}`, d: data }); setError(''); } },
            (err) => { if (vigente) setError(err?.response?.status === 404 ? 'No existe esa venta o no es de tu local.' : mensajeDeError(err, 'No se pudo cargar la venta.')); });
        return () => { vigente = false; };
    }, [id, porComprobante, recargas]);

    if (!d) {
        return (
            <div className="container fact">
                <PageHeader breadcrumb={[{ label: 'Ventas', to: '/ventas' }, { label: '…' }]} title="Venta" />
                {error ? <div className="notice notice--danger" role="alert">{error}</div> : <p className="fact-muted">Cargando…</p>}
            </div>
        );
    }

    const f = d.fila;
    const esNc = f.tipo === 'NotaCredito';
    const est = d.arca ? estado(d.arca.estado) : null;
    const suma = (tipo) => d.puntos.filter((p) => p.tipo === tipo).reduce((s, p) => s + Math.abs(p.puntos), 0);
    const chip = [
        suma('DescuentoMostrador') && `Canjeó ${numero(suma('DescuentoMostrador'))}`,
        suma('CompraMostrador') && `sumó ${numero(suma('CompraMostrador'))}`,
        suma('DevolucionCanje') && `volvieron ${numero(suma('DevolucionCanje'))}`,
        suma('DevolucionMostrador') && `se restaron ${numero(suma('DevolucionMostrador'))}`,
    ].filter(Boolean);
    const pagosPuntos = d.pagos.filter((p) => p.medio === 'Puntos').reduce((s, p) => s + p.monto, 0);
    const conDescuento = d.lineas.some((l) => l.descuento !== 0);
    const conCanje = d.lineas.some((l) => l.canje !== 0);

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Ventas', to: '/ventas' }, { label: f.comprobante ?? 'Venta' }]}
                title={d.titulo}
                subtitle={[fechaHora(f.fecha), f.branch, f.caja, f.usuario && `Cajero: ${f.usuario}`].filter(Boolean).join(' · ')}
                actions={
                    <div className="fact-actions">
                        {d.arca?.qrUrl && <a className="btn btn-secondary" href={d.arca.qrUrl} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Ver en ARCA</a>}
                        {d.puedeNotaCredito && <button className="btn btn-danger" onClick={() => setNc(true)}>Hacer nota de crédito</button>}
                    </div>
                }
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}
            {!esNc && !d.puedeNotaCredito && d.noAcreditable && d.acreditable === 0 && f.acreditado > 0 && (
                <div className="notice notice--warning">{d.noAcreditable}</div>
            )}
            {esNc && d.motivo && <div className="notice notice--info">Motivo de la nota de crédito: {d.motivo}</div>}

            <div className="ventas-detalle">
                <div className="ventas-detalle__principal">
                    <Caja titulo={esNc ? 'Lo que se devolvió' : 'Detalle'}>
                        <table className="data-table fact-table">
                            <thead>
                                <tr>
                                    <th>Producto</th><th style={{ textAlign: 'right' }}>Cant.</th><th style={{ textAlign: 'right' }}>Precio</th>
                                    {conDescuento && <th style={{ textAlign: 'right' }}>Descuento</th>}
                                    {conCanje && <th style={{ textAlign: 'right' }}>Canje</th>}
                                    <th style={{ textAlign: 'right' }}>Importe</th>
                                </tr>
                            </thead>
                            <tbody>
                                {d.lineas.map((l) => (
                                    <tr key={l.lineNumber}>
                                        <td><span className="fact-strong">{l.descripcion}</span>{l.descuentoPorcentaje > 0 && <span className="fact-sub">{cantidad(l.descuentoPorcentaje)} % de descuento</span>}</td>
                                        <td style={{ textAlign: 'right' }}>{cantidad(l.cantidad)}</td>
                                        <td style={{ textAlign: 'right' }}>{dinero(l.precioUnitario)}</td>
                                        {conDescuento && <td style={{ textAlign: 'right' }}>{l.descuento ? dinero(-l.descuento) : '—'}</td>}
                                        {conCanje && <td style={{ textAlign: 'right' }} className="fact-exito">{l.canje ? dinero(-l.canje) : '—'}</td>}
                                        <td style={{ textAlign: 'right' }} className="fact-strong">{dinero(l.total)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </Caja>

                    {!esNc && (
                        <Caja titulo="Pagos">
                            {d.pagos.length === 0 && f.tipo === 'ACuenta' && <Renglon etiqueta="Cuenta corriente" valor={dinero(f.total)} />}
                            {d.pagos.filter((p) => p.medio !== 'Puntos').map((p, i) => <Renglon key={i} etiqueta={medio(p.medio)} valor={dinero(p.monto)} />)}
                            {pagosPuntos > 0 && <Renglon etiqueta="Puntos" valor={`${numero(pagosPuntos)} (moneda del local, no se factura)`} tono="exito" />}
                            {d.efectivoRecibido > 0 && <Renglon etiqueta="Efectivo recibido" valor={dinero(d.efectivoRecibido)} />}
                            {d.vuelto > 0 && <Renglon etiqueta="Vuelto" valor={dinero(d.vuelto)} />}
                            {d.pagos.length === 0 && f.tipo !== 'ACuenta' && <p className="fact-muted">Sin pagos registrados.</p>}
                        </Caja>
                    )}

                    {(d.notasCredito.length > 0 || d.venta) && (
                        <Caja titulo={d.venta ? 'Venta original' : 'Notas de crédito'}>
                            <ul className="fact-lista">
                                {(d.venta ? [d.venta] : d.notasCredito).map((n) => (
                                    <li key={`${n.id}-${n.invoiceId}`}>
                                        <Link to={enlaceFila(n)}>
                                            <span><span className="fact-strong">{n.comprobante}</span><span className="fact-sub">{fechaHora(n.fecha)}{n.usuario ? ` · ${n.usuario}` : ''}{n.articulos ? ` · ${n.articulos}` : ''}</span></span>
                                            <span className={n.total < 0 ? 'fact-peligro fact-strong' : 'fact-strong'}>{dinero(n.total)}</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </Caja>
                    )}
                </div>

                <div className="ventas-detalle__lateral">
                    {d.arca && (
                        <Caja titulo="Autorización ARCA" accion={<span className={`badge ${est.badge}`}>{est.texto}</span>}>
                            <Renglon etiqueta={d.arca.authType === 'CAEA' ? 'CAEA' : 'CAE'} valor={d.arca.authCode ?? '—'} />
                            <Renglon etiqueta="Vence" valor={d.arca.vence ? diaAR(d.arca.vence) : '—'} />
                            <Renglon etiqueta="Comprobante" valor={`${d.arca.nombre} ${d.arca.numero}`} />
                            <Renglon etiqueta="Fecha" valor={diaAR(d.arca.fecha)} />
                            {d.arca.contingencia && <Renglon etiqueta="Contingencia" valor={d.arca.contingencia} />}
                            {d.arca.mensajes && <p className="fact-note">{d.arca.mensajes}</p>}
                        </Caja>
                    )}

                    <Caja titulo="Cliente">
                        {d.cliente ? (
                            <>
                                {d.cliente.id ? <Link className="fact-strong fact-link" to={`/clientes/${d.cliente.id}`}>{d.cliente.nombre}</Link> : <span className="fact-strong">{d.cliente.nombre}</span>}
                                <span className="fact-sub">{[d.cliente.documento, d.cliente.condicion].filter(Boolean).join(' · ') || 'Sin documento'}</span>
                                {chip.length > 0 && (
                                    <span className="badge badge--brand ventas-chip">
                                        {[...chip, d.cliente.saldo != null && `saldo ${numero(d.cliente.saldo)}`].filter(Boolean).join(' · ').replace(/^./, (x) => x.toUpperCase())}
                                    </span>
                                )}
                            </>
                        ) : <p className="fact-muted">Consumidor final sin identificar.</p>}
                    </Caja>

                    <Caja titulo={d.arca ? 'Totales e IVA' : 'Totales'}>
                        <Renglon etiqueta="Subtotal" valor={dinero(d.totales.subtotal)} />
                        {d.totales.descuentos !== 0 && <Renglon etiqueta="Descuentos" valor={dinero(-d.totales.descuentos)} />}
                        {d.totales.bonificacion !== 0 && <Renglon etiqueta="Bonificación canje de puntos" valor={dinero(-d.totales.bonificacion)} tono="exito" />}
                        {d.totales.ivas.map((v) => <Renglon key={v.alicuota} etiqueta={`Neto gravado ${cantidad(v.alicuota)} %`} valor={dinero(v.neto)} />)}
                        {d.totales.ivas.map((v) => <Renglon key={`i${v.alicuota}`} etiqueta={`IVA ${cantidad(v.alicuota)} %`} valor={dinero(v.iva)} />)}
                        <Renglon etiqueta={d.arca ? 'Total facturado' : 'Total'} valor={dinero(d.totales.total)} fuerte />
                        {d.totales.bonificacion !== 0 && (
                            <p className="fact-note">
                                {d.arca
                                    ? 'Los puntos son una bonificación: se factura solo lo pagado en dinero y el IVA se calcula sobre eso.'
                                    : 'Pagado todo con puntos: ticket de canje no fiscal, sin factura.'}
                            </p>
                        )}
                    </Caja>

                    {d.puntos.length > 0 && (
                        <Caja titulo="Puntos">
                            {d.puntos.map((p, i) => <Renglon key={i} etiqueta={TIPOS_PUNTOS[p.tipo] ?? p.tipo} valor={conSigno(p.puntos)} tono={p.puntos > 0 ? 'exito' : 'peligro'} />)}
                        </Caja>
                    )}

                    <Caja titulo="Historial">
                        <ol className="ventas-historial">
                            {d.historial.map((e, i) => <li key={i}><span className="fact-sub">{fechaHora(e.fecha)}</span>{e.texto}</li>)}
                        </ol>
                    </Caja>
                </div>
            </div>

            {nc && <ModalNotaCredito d={d} onClose={() => setNc(false)} onListo={() => { setNc(false); setRecargas((n) => n + 1); }} />}
        </div>
    );
}

/** NC total o parcial desde el panel (solo Admin): cantidades por renglón, motivo y cómo se devuelve la plata. */
function ModalNotaCredito({ d, onClose, onListo }) {
    const navigate = useNavigate();
    const [clave] = useState(() => crypto.randomUUID());
    const [cantidades, setCantidades] = useState(() => Object.fromEntries(d.lineas.map((l) => [l.lineNumber, ''])));
    const [motivo, setMotivo] = useState('');
    const [reintegro, setReintegro] = useState('Reverso');
    const [enviando, setEnviando] = useState(false);
    const [error, setError] = useState('');
    const [hecho, setHecho] = useState(null);

    const conCliente = !!d.cliente?.id;
    const parcial = useMemo(() => d.lineas.map((l) => ({ l, c: Number(String(cantidades[l.lineNumber]).replace(',', '.')) || 0 })), [d.lineas, cantidades]);
    const todo = parcial.every(({ c }) => c === 0) || parcial.every(({ l, c }) => c === l.cantidad);
    const importe = todo && parcial.every(({ c }) => c === 0) ? d.acreditable
        : parcial.reduce((s, { l, c }) => s + (l.cantidad ? (l.total * c) / l.cantidad : 0), 0);
    const invalido = parcial.some(({ l, c }) => c < 0 || c > l.cantidad);

    async function emitir() {
        setEnviando(true);
        setError('');
        try {
            const lineas = parcial.every(({ c }) => c === 0) ? null : parcial.filter(({ c }) => c > 0).map(({ l, c }) => ({ linea: l.lineNumber, cantidad: c }));
            const { data } = await axios.post(`${VENTAS}/comprobante/${d.fila.invoiceId}/nota-credito`, { idempotencyKey: clave, motivo: motivo.trim(), reintegro, lineas });
            setHecho(data);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo emitir la nota de crédito.'));
        } finally {
            setEnviando(false);
        }
    }

    return (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Nota de crédito">
            <div className="modal-content fact-cierre">
                <div className="modal-header">
                    <h2>Nota de crédito de {d.fila.comprobante}</h2>
                    <button className="icon-btn" onClick={hecho ? onListo : onClose} aria-label="Cerrar"><X /></button>
                </div>
                <div className="modal-body">
                    {hecho ? (
                        <>
                            <div className={`notice ${hecho.estado === 'Authorized' ? 'notice--success' : 'notice--warning'}`}>
                                {hecho.comprobante} por {dinero(hecho.total)} · {estado(hecho.estado).texto}{hecho.cae ? ` · CAE ${hecho.cae}` : ''}
                            </div>
                            {hecho.puntos !== 0 && <p>Puntos del cliente: {conSigno(hecho.puntos)}{hecho.saldo != null ? ` · saldo ${numero(hecho.saldo)}` : ''}.</p>}
                            {reintegro === 'CuentaCorriente' && <p>Quedó {dinero(hecho.total)} a favor en la cuenta corriente.</p>}
                            <div className="fact-actions">
                                <button className="btn btn-secondary" onClick={() => navigate(`/ventas/comprobante/${hecho.invoiceId}`)}>Ver la nota de crédito</button>
                                <button className="btn btn-primary" onClick={onListo}>Listo</button>
                            </div>
                        </>
                    ) : (
                        <>
                            <p className="fact-muted">Queda por acreditar {dinero(d.acreditable)}. Dejá las cantidades vacías para devolver todo lo que queda.</p>
                            <table className="data-table fact-table">
                                <thead><tr><th>Producto</th><th style={{ textAlign: 'right' }}>Vendido</th><th style={{ textAlign: 'right' }}>Importe</th><th style={{ width: 120 }}>Devuelve</th></tr></thead>
                                <tbody>
                                    {d.lineas.map((l) => (
                                        <tr key={l.lineNumber}>
                                            <td>{l.descripcion}</td>
                                            <td style={{ textAlign: 'right' }}>{cantidad(l.cantidad)}</td>
                                            <td style={{ textAlign: 'right' }}>{dinero(l.total)}</td>
                                            <td>
                                                <input className="input-field" inputMode="decimal" placeholder="0" value={cantidades[l.lineNumber]}
                                                    onChange={(e) => setCantidades({ ...cantidades, [l.lineNumber]: e.target.value })} aria-label={`Cantidad a devolver de ${l.descripcion}`} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <label className="form-group">
                                <span className="input-label">Motivo</span>
                                <input className="input-field" maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej.: devolución del cliente, error de carga" />
                            </label>
                            <div className="form-group">
                                <span className="input-label">La plata se devuelve</span>
                                <div className="fact-segmento">
                                    <button className={`btn btn-sm ${reintegro === 'Reverso' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setReintegro('Reverso')}>Por el mismo medio</button>
                                    <button className={`btn btn-sm ${reintegro === 'CuentaCorriente' ? 'btn-primary' : 'btn-secondary'}`} disabled={!conCliente}
                                        title={conCliente ? '' : 'La venta no tiene cliente'} onClick={() => setReintegro('CuentaCorriente')}>A favor en la cuenta corriente</button>
                                </div>
                            </div>
                            <div className="fact-summary">
                                Nota de crédito por <strong>{dinero(importe)}</strong>{todo ? ' (total)' : ' (parcial)'}.
                                {d.totales.bonificacion !== 0 && ' Los puntos canjeados vuelven al cliente en proporción; los ganados se restan.'}
                            </div>
                            {error && <div className="notice notice--danger" role="alert">{error}</div>}
                            <div className="fact-actions">
                                <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
                                <button className="btn btn-danger" disabled={enviando || !motivo.trim() || invalido} onClick={emitir}>{enviando ? 'Emitiendo…' : 'Emitir nota de crédito'}</button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
