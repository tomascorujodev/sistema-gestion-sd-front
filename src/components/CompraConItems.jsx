import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { AlertCircle, Plus, Save, Search, Trash2 } from 'lucide-react';
import ConfirmationModal from './ConfirmationModal';
import MontoInput from './MontoInput';
import { API, mensajeDeError } from '../facturacion';
import { pesos, centavos, fechaCorta } from '../acreedores';
import { hoy, sumarDias } from '../fechas';
import useSucursalOperando from '../useSucursalOperando';
import '../Compras.css';

const TIPOS = [
    { id: 'FacturaA', label: 'Factura A' },
    { id: 'FacturaB', label: 'Factura B' },
    { id: 'FacturaC', label: 'Factura C' },
    { id: 'Remito', label: 'Remito' },
];

let siguienteClave = 1;
const renglonVacio = () => ({ clave: siguienteClave++, codigo: '', descripcion: '', producto: null, cantidad: '', costo: null });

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
    renglones: [renglonVacio()],
});

const soloDigitos = (s) => String(s ?? '').replace(/\D/g, '');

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

    const cambiar = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }));

    const elegirProveedor = (id) => {
        const p = proveedores.find((x) => x.id === Number(id));
        setF((x) => ({
            ...x, supplierId: id, remitoId: '',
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

    const cambiarFecha = (fecha) => setF((x) => ({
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
                items: usados.map((r) => ({
                    productId: r.producto.id,
                    supplierCode: r.codigo || null,
                    description: r.descripcion || null,
                    quantity: Number(r.cantidad),
                    unitCost: r.costo ?? null,
                })),
            });
            setListo(data);
            setF(estadoInicial());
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

            <div className="compra-tipos" role="radiogroup" aria-label="Tipo de comprobante">
                {TIPOS.map((t) => (
                    <button key={t.id} type="button" role="radio" aria-checked={f.tipo === t.id}
                        className={`compra-chip ${f.tipo === t.id ? 'is-active' : ''}`}
                        onClick={() => setF((x) => ({ ...x, tipo: t.id, remitoId: t.id === 'Remito' ? '' : x.remitoId }))}>
                        {t.label}
                    </button>
                ))}
            </div>
            <p className="compra-nota">
                {esRemito ? 'El remito suma stock pero no genera deuda. Cuando llegue la factura, cargala y vinculala a este remito.'
                    : 'La factura suma stock y queda como deuda en Acreedores pendientes.'}
            </p>

            <div className="compra-grid">
                <label className="compra-campo">
                    <span>CUIT del proveedor</span>
                    <input className="input-field" inputMode="numeric" value={f.cuit} placeholder="30-12345678-9"
                        onChange={(e) => cambiar('cuit', e.target.value)} onBlur={buscarPorCuit}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); buscarPorCuit(); } }} />
                </label>
                <label className="compra-campo compra-campo--ancho">
                    <span>Proveedor</span>
                    <select className="input-field" value={f.supplierId} onChange={(e) => elegirProveedor(e.target.value)} required>
                        <option value="">Elegir proveedor…</option>
                        {proveedores.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </label>
                <label className="compra-campo">
                    <span>Punto de venta</span>
                    <input className="input-field" inputMode="numeric" maxLength={5} value={f.puntoVenta} placeholder="0002"
                        onChange={(e) => cambiar('puntoVenta', soloDigitos(e.target.value))} required />
                </label>
                <label className="compra-campo">
                    <span>Número</span>
                    <input className="input-field" inputMode="numeric" maxLength={8} value={f.numero} placeholder="00043938"
                        onChange={(e) => cambiar('numero', soloDigitos(e.target.value))} required />
                </label>
                <label className="compra-campo">
                    <span>Fecha</span>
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
                            {sucursales.map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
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
                    <div className="compra-item" role="row" key={r.clave}>
                        <input className="input-field" aria-label="Código del proveedor" value={r.codigo} placeholder="Código"
                            onChange={(e) => cambiarRenglon(r.clave, { codigo: e.target.value })}
                            onBlur={(e) => { if (!r.producto) resolverCodigo(r.clave, e.target.value); }} />
                        <BuscadorProducto valor={r.producto} descripcion={r.descripcion} onElegir={(p) => cambiarRenglon(r.clave, { producto: p })} />
                        <input className="input-field" aria-label="Cantidad" inputMode="numeric" value={r.cantidad} placeholder="Cantidad"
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
                <label className="compra-campo">
                    <span>{esRemito ? 'Total impreso (opcional)' : 'Total de la factura'}</span>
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

            <div className="compra-acciones">
                <button type="submit" className="btn btn-primary" disabled={guardando}>
                    <Save size={18} /> {guardando ? 'Guardando…' : esRemito ? 'Guardar remito' : 'Guardar factura'}
                </button>
            </div>
        </form>
    );
}

/** Buscador de producto por nombre o SKU para un renglón. */
function BuscadorProducto({ valor, descripcion, onElegir }) {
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
                <span>{valor.name}</span><small>{valor.sku}{descripcion ? ` · "${descripcion}"` : ''}</small>
            </button>
        );
    }
    return (
        <div className="compra-buscador" ref={caja}>
            <Search size={15} className="compra-buscador__lupa" />
            <input className="input-field" aria-label="Buscar producto" value={texto} autoFocus={abierto}
                placeholder={descripcion ? `"${descripcion}"` : 'Buscar por nombre o SKU'}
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
