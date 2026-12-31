import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, AlertTriangle, CheckCircle2, Plus, Save, ScanText, Search, Trash2, Upload } from 'lucide-react';
import LectorComprobante from './LectorComprobante';
import { aFormulario, leerComprobante, mensajeLectura } from '../lectorComprobantes';
import ConfirmationModal from './ConfirmationModal';
import MontoInput from './MontoInput';
import { API, mensajeDeError } from '../facturacion';
import { pesos, centavos, fechaCorta } from '../acreedores';
import { hoy, sumarDias } from '../fechas';
import useSucursalOperando from '../useSucursalOperando';
import usePedidosSinFactura, { textoPedido } from '../usePedidosSinFactura';
import '../Compras.css';

const TIPOS = [
    { id: 'FacturaA', label: 'Factura A' },
    { id: 'FacturaB', label: 'Factura B' },
    { id: 'FacturaC', label: 'Factura C' },
    { id: 'Remito', label: 'Remito' },
];

let siguienteClave = 1;
const renglonVacio = () => ({ clave: siguienteClave++, codigo: '', descripcion: '', producto: null, cantidad: '', costo: null, leido: false, dudoso: false, reconocido: false });

const estadoInicial = () => ({
    tipo: 'FacturaA',
    supplierId: '',
    cuit: '',
    puntoVenta: '',
    numero: '',
    fecha: hoy(),
    vencimiento: '',
    cae: '',
    bonificacion: '',
    total: null,
    remitoId: '',
    pedidoId: '',
    renglones: [renglonVacio()],
});

const soloDigitos = (s) => String(s ?? '').replace(/\D/g, '');

// Campo del formulario → clave de "dudoso" que manda la API.
const CLAVE_DUDOSO = { tipo: 'tipo', cuit: 'cuit', supplierId: 'proveedor', puntoVenta: 'numero', numero: 'numero', fecha: 'fecha', total: 'total' };
const TIPO_TEXTO = { FacturaA: 'Factura A', FacturaB: 'Factura B', FacturaC: 'Factura C', Remito: 'Remito' };
const lecturaInicial = { estado: 'inicio', nombre: '', dudosos: [], avisos: [], titulo: '', proveedor: '' };

/** Etiqueta de un campo, con "Revisar" si la lectura lo dejó dudoso. */
function Etiqueta({ texto, dudoso }) {
    return (
        <span className="compra-etiqueta">
            {texto}
            {dudoso && <span className="compra-revisar"><AlertTriangle size={12} /> Revisar</span>}
        </span>
    );
}

/**
 * Carga de una compra con productos: factura (genera deuda en Acreedores) o
 * remito (solo stock). Suma stock y actualiza el último costo de cada producto.
 * `borrador` precarga el formulario (lo usará la lectura por foto).
 */
export default function CompraConItems({ onSuccess, borrador = null }) {
    // Precarga desde afuera (foto): el padre cambia la `key` para volver a montar con otro borrador.
    const [f, setF] = useState(() => (borrador
        ? { ...estadoInicial(), ...borrador, renglones: borrador.renglones?.length ? borrador.renglones.map((r) => ({ ...renglonVacio(), ...r })) : [renglonVacio()] }
        : estadoInicial()));
    const [proveedores, setProveedores] = useState([]);
    const [remitosDe, setRemitosDe] = useState({ proveedor: '', lista: [] });
    const [error, setError] = useState('');
    const [aviso, setAviso] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [listo, setListo] = useState(null);
    const [lectura, setLectura] = useState(lecturaInicial);
    const [revisados, setRevisados] = useState(() => new Set());
    const cancelarLectura = useRef(null);
    // Un Operator recibe en su sucursal; un Admin elige (no se comparte con la sucursal de puntos).
    const { propia, sucursales } = useSucursalOperando();
    const [elegida, setElegida] = useState('');
    const sucursal = propia || elegida;

    const esRemito = f.tipo === 'Remito';
    const vinculada = !esRemito && !!f.remitoId;
    const proveedor = proveedores.find((p) => p.id === Number(f.supplierId));

    useEffect(() => {
        axios.get(`${API}/api/suppliers`)
            .then(({ data }) => setProveedores([...data].sort((a, b) => a.name.localeCompare(b.name))))
            .catch(() => setError('No se pudieron cargar los proveedores.'));
    }, []);

    // Remitos del proveedor que todavía no tienen factura.
    useEffect(() => {
        if (!f.supplierId || esRemito) return;
        const proveedorId = f.supplierId;
        axios.get(`${API}/api/purchases`, { params: { supplierId: proveedorId, pendingRemitos: true } })
            .then(({ data }) => setRemitosDe({ proveedor: proveedorId, lista: data.items }))
            .catch(() => setRemitosDe({ proveedor: proveedorId, lista: [] }));
    }, [f.supplierId, esRemito]);
    const remitos = !esRemito && remitosDe.proveedor === f.supplierId ? remitosDe.lista : [];

    const [guardadas, setGuardadas] = useState(0);
    const pedidos = usePedidosSinFactura(esRemito ? '' : f.supplierId, guardadas);

    const revisar = (campo) => { const k = CLAVE_DUDOSO[campo]; if (k) setRevisados((r) => (r.has(k) ? r : new Set(r).add(k))); };
    const cambiar = (campo, valor) => { revisar(campo); setF((x) => ({ ...x, [campo]: valor })); };
    const dudoso = (campo) => lectura.estado === 'leido' && lectura.dudosos.includes(CLAVE_DUDOSO[campo]) && !revisados.has(CLAVE_DUDOSO[campo]);

    // ---------- lectura por foto ----------
    const vacio = (v) => v === '' || v === null || v === undefined;

    /** Completa con lo leído solo lo que está vacío: no pisa lo que ya se escribió. */
    const aplicarLectura = (b) => {
        const d = aFormulario(b, proveedores, sumarDias);
        setF((x) => {
            const usadosAntes = x.renglones.filter((r) => r.producto || r.cantidad || r.costo);
            const leidos = d.renglones.map((r) => ({ ...renglonVacio(), ...r, leido: true }));
            const fechaSinTocar = x.fecha === hoy();
            return {
                ...x,
                tipo: d.tipo || x.tipo,
                supplierId: vacio(x.supplierId) ? d.supplierId : x.supplierId,
                cuit: vacio(x.cuit) ? d.cuit : x.cuit,
                puntoVenta: vacio(x.puntoVenta) ? d.puntoVenta : x.puntoVenta,
                numero: vacio(x.numero) ? d.numero : x.numero,
                fecha: fechaSinTocar && d.fecha ? d.fecha : x.fecha,
                vencimiento: vacio(x.vencimiento) ? d.vencimiento : x.vencimiento,
                cae: vacio(x.cae) ? d.cae : x.cae,
                total: vacio(x.total) ? d.total : x.total,
                remitoId: '',
                renglones: [...usadosAntes, ...leidos].length ? [...usadosAntes, ...leidos] : [renglonVacio()],
            };
        });
    };

    const leerArchivo = async (archivo) => {
        const control = new AbortController();
        cancelarLectura.current = control;
        setError('');
        setLectura({ ...lecturaInicial, estado: 'leyendo', nombre: archivo.name && archivo.name !== 'foto.jpg' ? archivo.name : '' });
        try {
            const b = await leerComprobante(archivo, control.signal);
            aplicarLectura(b);
            setRevisados(new Set());
            const comprobante = b.pointOfSale && b.number
                ? `${TIPO_TEXTO[b.documentType] || 'Comprobante'} ${String(b.pointOfSale).padStart(4, '0')}-${String(b.number).padStart(8, '0')}`
                : (TIPO_TEXTO[b.documentType] || 'el comprobante');
            setLectura({
                estado: 'leido', nombre: '', dudosos: b.doubtful || [], avisos: b.warnings || [],
                titulo: `Leímos ${b.pointOfSale && b.number ? 'la ' : ''}${comprobante}${b.supplierName ? ` de ${b.supplierName}` : ''}`,
                proveedor: b.supplierMatch === 'cuit' ? 'Proveedor encontrado por CUIT.' : b.supplierMatch === 'nombre' ? 'Proveedor reconocido por el nombre: confirmalo.' : '',
            });
        } catch (err) {
            const m = mensajeLectura(err);
            setLectura(lecturaInicial);
            if (m) setError(m);
        } finally {
            cancelarLectura.current = null;
        }
    };

    const descartarLectura = () => {
        cancelarLectura.current?.abort();
        setLectura(lecturaInicial);
        setRevisados(new Set());
        setF(estadoInicial());
        setAviso('');
    };

    // Al salir de la pantalla, se corta una lectura en curso.
    useEffect(() => () => cancelarLectura.current?.abort(), []);

    const elegirProveedor = (id) => {
        revisar('supplierId');
        const p = proveedores.find((x) => x.id === Number(id));
        setF((x) => ({
            ...x, supplierId: id, remitoId: '', pedidoId: '',
            cuit: p?.cuit ?? x.cuit,
            vencimiento: p && x.fecha ? sumarDias(x.fecha, p.paymentDueDays || 0) : x.vencimiento,
        }));
    };

    const buscarPorCuit = async () => {
        const c = soloDigitos(f.cuit);
        if (c.length !== 11) return;
        try {
            const { data } = await axios.get(`${API}/api/suppliers/by-cuit/${c}`);
            elegirProveedor(String(data.id));
            setAviso('');
        } catch (e) {
            setAviso(e.response?.status === 404 ? 'No hay ningún proveedor con ese CUIT: elegilo de la lista o cargale el CUIT.' : mensajeDeError(e));
        }
    };

    const cambiarFecha = (fecha) => revisar('fecha') || setF((x) => ({
        ...x, fecha,
        vencimiento: proveedor && fecha ? sumarDias(fecha, proveedor.paymentDueDays || 0) : x.vencimiento,
    }));

    // Al elegir el remito que cierra la factura, sus productos pasan como renglones (sin costo).
    const elegirRemito = async (id) => {
        cambiar('remitoId', id);
        if (!id) return;
        try {
            const { data } = await axios.get(`${API}/api/purchases/${id}`);
            setF((x) => ({
                ...x, remitoId: id,
                renglones: data.items.map((i) => ({
                    ...renglonVacio(), codigo: i.supplierCode ?? '', descripcion: i.description ?? '',
                    producto: { id: i.productId, name: i.productName, sku: i.productSku }, cantidad: String(i.quantity), costo: i.unitCost,
                })),
            }));
        } catch (e) { setError(mensajeDeError(e)); }
    };

    // ---------- renglones ----------
    const cambiarRenglon = (clave, cambios) => setF((x) => ({ ...x, renglones: x.renglones.map((r) => (r.clave === clave ? { ...r, ...cambios } : r)) }));
    const agregarRenglon = () => setF((x) => ({ ...x, renglones: [...x.renglones, renglonVacio()] }));
    const quitarRenglon = (clave) => setF((x) => ({ ...x, renglones: x.renglones.length > 1 ? x.renglones.filter((r) => r.clave !== clave) : [renglonVacio()] }));

    // Código del proveedor ya conocido → producto.
    const resolverCodigo = async (clave, codigo) => {
        const c = codigo.trim();
        if (!c || !f.supplierId) return;
        try {
            const { data } = await axios.get(`${API}/api/purchases/codes`, { params: { supplierId: f.supplierId, codes: c } });
            if (data[0]) cambiarRenglon(clave, { producto: { id: data[0].productId, name: data[0].productName, sku: data[0].productSku } });
        } catch { /* se elige a mano */ }
    };

    const usados = f.renglones.filter((r) => r.producto || r.cantidad || r.costo);
    const bonif = Number(String(f.bonificacion).replace(',', '.')) || 0;
    const subtotal = useMemo(() => centavos(usados.reduce((s, r) => s + (Number(r.cantidad) || 0) * (r.costo || 0), 0)), [usados]);
    const conBonif = centavos(subtotal * (1 - bonif / 100));

    const validar = () => {
        if (!f.supplierId) return 'Elegí el proveedor.';
        if (!f.puntoVenta || !f.numero) return 'Cargá punto de venta y número del comprobante.';
        if (!esRemito && !(f.total > 0)) return 'Cargá el total de la factura.';
        if (!vinculada && usados.length === 0) return 'Cargá al menos un producto.';
        for (const r of usados) {
            if (!r.producto) return `Falta elegir el producto${r.descripcion ? ` de "${r.descripcion}"` : ''}.`;
            if (!(Number(r.cantidad) > 0) || !Number.isInteger(Number(r.cantidad))) return `La cantidad de ${r.producto.name} tiene que ser un entero mayor a 0.`;
        }
        if (bonif < 0 || bonif >= 100) return 'La bonificación va de 0 a 99,99 %.';
        if (!propia && !sucursal) return 'Elegí la sucursal que recibió la mercadería.';
        return null;
    };

    const guardar = async (e) => {
        e.preventDefault();
        const problema = validar();
        if (problema) { setError(problema); return; }
        setGuardando(true);
        setError('');
        try {
            const { data } = await axios.post(`${API}/api/purchases`, {
                supplierId: Number(f.supplierId),
                documentType: f.tipo,
                pointOfSale: Number(f.puntoVenta),
                number: Number(f.numero),
                date: f.fecha,
                dueDate: esRemito || !f.vencimiento ? null : f.vencimiento,
                cae: esRemito ? null : f.cae || null,
                branch: sucursal || null,
                discountPercent: bonif,
                total: f.total ?? 0,
                linkedRemitoId: vinculada ? Number(f.remitoId) : null,
                supplierOrderId: !esRemito && f.pedidoId ? Number(f.pedidoId) : null,
                items: usados.map((r) => ({
                    productId: r.producto.id,
                    supplierCode: r.codigo || null,
                    description: r.descripcion || null,
                    quantity: Number(r.cantidad),
                    unitCost: r.costo ?? null,
                })),
            });
            setListo(data);
            setGuardadas((n) => n + 1);
            setF(estadoInicial());
            setLectura(lecturaInicial);
            setRevisados(new Set());
            setAviso('');
            onSuccess?.();
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo guardar la compra.'));
        } finally {
            setGuardando(false);
        }
    };

    const diferencia = !esRemito && f.total > 0 && conBonif > 0 ? centavos(f.total - conBonif) : null;

    return (
        <form className="compra" onSubmit={guardar}>
            <ConfirmationModal
                isOpen={!!listo}
                onClose={() => setListo(null)}
                onConfirm={() => setListo(null)}
                title={listo?.documentType === 'Remito' ? 'Remito cargado' : 'Factura cargada'}
                message={listo ? `${listo.comprobante}: ${listo.items.length} producto(s).${listo.appliesStock ? ' Se sumó el stock.' : ''}${listo.supplierInvoiceId ? ' La deuda quedó en Acreedores pendientes.' : ''}` : ''}
                confirmText="Aceptar"
                isDestructive={false}
                hideCancel
            />

            {error && <div className="compra-alerta compra-alerta--error" role="alert"><AlertCircle size={18} /> {error}</div>}

            {lectura.estado === 'leido' ? (
                <div className="lector-resultado" role="status">
                    <ScanText size={22} />
                    <div className="lector-textos">
                        <strong>{lectura.titulo}</strong>
                        <span>{lectura.proveedor} Revisá los campos marcados en amarillo antes de guardar.</span>
                        {lectura.avisos.length > 0 && <ul>{lectura.avisos.map((a) => <li key={a}>{a}</li>)}</ul>}
                    </div>
                    <div className="lector-resultado__acciones">
                        <button type="button" className="btn btn-secondary" onClick={descartarLectura}><Upload size={16} /> Leer otra</button>
                        <button type="button" className="btn btn-secondary" onClick={descartarLectura}>Descartar lectura</button>
                    </div>
                </div>
            ) : (
                <>
                    <LectorComprobante
                        leyendo={lectura.estado === 'leyendo'}
                        nombre={lectura.nombre}
                        onArchivo={leerArchivo}
                        onCancelar={() => cancelarLectura.current?.abort()}
                        onError={setError}
                    />
                    {lectura.estado === 'inicio' && <div className="compra-separador"><span>o cargala a mano</span></div>}
                </>
            )}

            <fieldset className={`compra-formulario ${lectura.estado === 'leyendo' ? 'is-atenuado' : ''}`} disabled={lectura.estado === 'leyendo'}>

            {dudoso('tipo') && <Etiqueta texto="Tipo de comprobante" dudoso />}
            <div className="compra-tipos" role="radiogroup" aria-label="Tipo de comprobante">
                {TIPOS.map((t) => (
                    <button key={t.id} type="button" role="radio" aria-checked={f.tipo === t.id}
                        className={`compra-chip ${f.tipo === t.id ? 'is-active' : ''}`}
                        onClick={() => { revisar('tipo'); setF((x) => ({ ...x, tipo: t.id, remitoId: t.id === 'Remito' ? '' : x.remitoId })); }}>
                        {t.label}
                    </button>
                ))}
            </div>
            <p className="compra-nota">
                {esRemito ? 'El remito suma stock pero no genera deuda. Cuando llegue la factura, cargala y vinculala a este remito.'
                    : 'La factura suma stock y queda como deuda en Acreedores pendientes.'}
            </p>

            <div className="compra-grid">
                <label className={`compra-campo ${dudoso('cuit') ? 'is-dudoso' : ''}`}>
                    <Etiqueta texto="CUIT del proveedor" dudoso={dudoso('cuit')} />
                    <input className="input-field" inputMode="numeric" value={f.cuit} placeholder="30-12345678-9"
                        onChange={(e) => cambiar('cuit', e.target.value)} onBlur={buscarPorCuit}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscarPorCuit(); } }} />
                </label>
                <label className={`compra-campo compra-campo--ancho ${dudoso('supplierId') ? 'is-dudoso' : ''}`}>
                    <Etiqueta texto="Proveedor" dudoso={dudoso('supplierId')} />
                    <select className="input-field" value={f.supplierId} onChange={(e) => elegirProveedor(e.target.value)} required>
                        <option value="">Elegir proveedor…</option>
                        {proveedores.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </label>
                <label className={`compra-campo ${dudoso('puntoVenta') ? 'is-dudoso' : ''}`}>
                    <Etiqueta texto="Punto de venta" dudoso={dudoso('puntoVenta')} />
                    <input className="input-field" inputMode="numeric" maxLength={5} value={f.puntoVenta} placeholder="0002"
                        onChange={(e) => cambiar('puntoVenta', soloDigitos(e.target.value))} required />
                </label>
                <label className={`compra-campo ${dudoso('numero') ? 'is-dudoso' : ''}`}>
                    <Etiqueta texto="Número" dudoso={dudoso('numero')} />
                    <input className="input-field" inputMode="numeric" maxLength={8} value={f.numero} placeholder="00043938"
                        onChange={(e) => cambiar('numero', soloDigitos(e.target.value))} required />
                </label>
                <label className={`compra-campo ${dudoso('fecha') ? 'is-dudoso' : ''}`}>
                    <Etiqueta texto="Fecha" dudoso={dudoso('fecha')} />
                    <input className="input-field" type="date" value={f.fecha} onChange={(e) => cambiarFecha(e.target.value)} required />
                </label>
                {!esRemito && (
                    <label className="compra-campo">
                        <span>Vencimiento</span>
                        <input className="input-field" type="date" value={f.vencimiento} onChange={(e) => cambiar('vencimiento', e.target.value)} />
                    </label>
                )}
                {!esRemito && (
                    <label className="compra-campo">
                        <span>CAE (opcional)</span>
                        <input className="input-field" inputMode="numeric" maxLength={14} value={f.cae} onChange={(e) => cambiar('cae', soloDigitos(e.target.value))} />
                    </label>
                )}
                {!propia && (
                    <label className="compra-campo">
                        <span>Sucursal que recibe</span>
                        <select className="input-field" value={elegida} onChange={(e) => setElegida(e.target.value)}>
                            <option value="">Elegir sucursal…</option>
                            {sucursales.map((s) => <option key={s.id} value={s.code}>{s.name}</option>)}
                        </select>
                    </label>
                )}
                {!esRemito && remitos.length > 0 && (
                    <label className="compra-campo compra-campo--ancho">
                        <span>¿Cierra un remito ya cargado?</span>
                        <select className="input-field" value={f.remitoId} onChange={(e) => elegirRemito(e.target.value)}>
                            <option value="">No, la mercadería entra con esta factura</option>
                            {remitos.map((r) => <option key={r.id} value={r.id}>{r.comprobante} · {fechaCorta(r.date)} · {r.units} u.</option>)}
                        </select>
                    </label>
                )}
                {pedidos.length > 0 && (
                    <label className="compra-campo compra-campo--ancho">
                        <span>¿Es de un pedido?</span>
                        <select className="input-field" value={f.pedidoId} onChange={(e) => cambiar('pedidoId', e.target.value)}>
                            <option value="">No es de un pedido</option>
                            {pedidos.map((p) => <option key={p.id} value={p.id}>{textoPedido(p)}</option>)}
                        </select>
                    </label>
                )}
            </div>
            {aviso && <div className="compra-alerta compra-alerta--aviso">{aviso}</div>}
            {vinculada && <p className="compra-nota">El stock ya entró con el remito: esta factura solo genera la deuda y actualiza los costos que cargues.</p>}

            <h3 className="compra-titulo">Productos</h3>
            <div className="compra-items" role="table" aria-label="Productos del comprobante">
                <div className="compra-item compra-item--cabecera" role="row">
                    <span role="columnheader">Código prov.</span>
                    <span role="columnheader">Producto</span>
                    <span role="columnheader">Cantidad</span>
                    <span role="columnheader">Costo unitario</span>
                    <span role="columnheader">Subtotal</span>
                    <span />
                </div>
                {f.renglones.map((r) => (
                    <div className={`compra-item ${r.leido && !r.producto ? 'is-sin-producto' : ''}`} role="row" key={r.clave}>
                        <input className="input-field" aria-label="Código del proveedor" value={r.codigo} placeholder="Código"
                            onChange={(e) => cambiarRenglon(r.clave, { codigo: e.target.value })}
                            onBlur={(e) => { if (!r.producto) resolverCodigo(r.clave, e.target.value); }} />
                        <BuscadorProducto valor={r.producto} descripcion={r.descripcion} reconocido={r.reconocido} faltante={r.leido && !r.producto}
                            onElegir={(p) => cambiarRenglon(r.clave, { producto: p, reconocido: false })} />
                        <input className={`input-field ${r.leido && r.dudoso && !(Number(r.cantidad) > 0) ? 'is-dudoso' : ''}`} aria-label="Cantidad" inputMode="numeric" value={r.cantidad} placeholder="Cantidad"
                            onChange={(e) => cambiarRenglon(r.clave, { cantidad: soloDigitos(e.target.value) })} />
                        <MontoInput value={r.costo} onChange={(v) => cambiarRenglon(r.clave, { costo: v })} ariaLabel="Costo unitario" />
                        <span className="compra-item__subtotal">{pesos((Number(r.cantidad) || 0) * (r.costo || 0))}</span>
                        <button type="button" className="compra-icono" aria-label="Quitar renglón" onClick={() => quitarRenglon(r.clave)}><Trash2 size={16} /></button>
                    </div>
                ))}
            </div>
            <button type="button" className="btn btn-secondary compra-agregar" onClick={agregarRenglon}><Plus size={16} /> Agregar producto</button>

            <div className="compra-totales">
                <label className="compra-campo">
                    <span>Bonificación general %</span>
                    <input className="input-field" inputMode="decimal" value={f.bonificacion} placeholder="0"
                        onChange={(e) => cambiar('bonificacion', e.target.value.replace(/[^\d.,]/g, ''))} />
                </label>
                <label className={`compra-campo ${dudoso('total') ? 'is-dudoso' : ''}`}>
                    <Etiqueta texto={esRemito ? 'Total impreso (opcional)' : 'Total de la factura'} dudoso={dudoso('total')} />
                    <MontoInput value={f.total} onChange={(v) => cambiar('total', v)} ariaLabel="Total impreso" />
                </label>
                <div className="compra-resumen">
                    <div><span>Suma de productos</span><strong>{pesos(subtotal)}</strong></div>
                    {bonif > 0 && <div><span>Con bonificación</span><strong>{pesos(conBonif)}</strong></div>}
                    {diferencia !== null && (
                        <div className="compra-resumen__dif"><span>Diferencia con el total (IVA, percepciones)</span><strong>{pesos(diferencia)}</strong></div>
                    )}
                </div>
            </div>
            <p className="compra-nota">El costo que queda en cada producto es el unitario menos la bonificación general.</p>
            </fieldset>

            <div className="compra-acciones">
                <button type="submit" className="btn btn-primary" disabled={guardando}>
                    <Save size={18} /> {guardando ? 'Guardando…' : esRemito ? 'Guardar remito' : 'Guardar factura'}
                </button>
            </div>
        </form>
    );
}

/** Buscador de producto por nombre o SKU para un renglón. */
function BuscadorProducto({ valor, descripcion, reconocido, faltante, onElegir }) {
    const [texto, setTexto] = useState('');
    const [resultado, setResultado] = useState({ texto: '', lista: [] });
    const [abierto, setAbierto] = useState(false);
    const ultimo = useRef(0);
    const caja = useRef(null);

    useEffect(() => {
        const t = texto.trim();
        if (t.length < 2) return;
        const id = ++ultimo.current;
        const timer = setTimeout(async () => {
            try {
                const { data } = await axios.get(`${API}/api/products`, { params: { search: t, pageSize: 8 } });
                if (id === ultimo.current) setResultado({ texto: t, lista: data.items || [] });
            } catch { if (id === ultimo.current) setResultado({ texto: t, lista: [] }); }
        }, 250);
        return () => clearTimeout(timer);
    }, [texto]);
    // Con menos de 2 letras, o mientras llega la búsqueda nueva, no se muestran resultados viejos.
    const lista = resultado.texto === texto.trim() ? resultado.lista : [];

    useEffect(() => {
        const cerrar = (e) => { if (!caja.current?.contains(e.target)) setAbierto(false); };
        document.addEventListener('mousedown', cerrar);
        return () => document.removeEventListener('mousedown', cerrar);
    }, []);

    if (valor && !abierto) {
        return (
            <button type="button" className="compra-producto" onClick={() => { setAbierto(true); setTexto(''); }} title="Cambiar producto">
                <span className="compra-producto__nombre">
                    {valor.name}
                    {reconocido && <span className="compra-reconocido"><CheckCircle2 size={12} /> Reconocido</span>}
                </span>
                <small>{valor.sku}{descripcion ? ` · "${descripcion}"` : ''}</small>
            </button>
        );
    }
    return (
        <div className={`compra-buscador ${faltante ? 'is-faltante' : ''}`} ref={caja}>
            <Search size={15} className="compra-buscador__lupa" />
            <input className="input-field" aria-label="Buscar producto" value={texto} autoFocus={abierto}
                placeholder={faltante ? `Elegí el producto · "${descripcion || 'sin descripción'}"` : descripcion ? `"${descripcion}"` : 'Buscar por nombre o SKU'}
                onFocus={() => setAbierto(true)} onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); if (e.key === 'Escape') setAbierto(false); }} />
            {abierto && lista.length > 0 && (
                <ul className="compra-resultados">
                    {lista.map((p) => (
                        <li key={p.id}>
                            <button type="button" onClick={() => { onElegir({ id: p.id, name: p.name, sku: p.sku }); setAbierto(false); setTexto(''); }}>
                                {p.name} <small>· {p.sku}</small>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
