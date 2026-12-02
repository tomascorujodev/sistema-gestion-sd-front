export const MEDIOS_PANEL = ['Efectivo', 'Tarjeta', 'Transferencia'];

/** Estados que un operador puede mandar a la papelera (un Admin, cualquiera). */
export const ESTADOS_BORRABLES = ['Listo', 'Entregado', 'Cancelado'];

export const DIAS_PAPELERA = 7;

export const formatMoney = (v) =>
    '$' + (Number(v) || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const esEnvio = (o) => o.deliveryMethod === 'envio';

export function direccion(o) {
    let d = `${o.addressStreet} ${o.addressNumber}`;
    if (o.addressFloor) d += ` Piso ${o.addressFloor}`;
    if (o.addressApartment) d += ` Dpto ${o.addressApartment}`;
    d += `, ${o.addressCity}`;
    if (o.addressNeighborhood) d += `, ${o.addressNeighborhood}`;
    if (o.addressZipCode) d += ` (${o.addressZipCode})`;
    return d;
}

/** Mismas reglas que Services.PedidosPanel.MotivoProductosBloqueados en el backend. */
export function motivoProductosBloqueados(o) {
    if (o.salesChannel !== 'Web') return null;
    if (!o.items || o.items.length === 0) return 'Pedido de la tienda anterior, sin detalle de productos: no se pueden cambiar los productos ni el medio de pago.';
    if (o.isPaid) return 'El pedido ya está pagado: no se pueden cambiar los productos ni el medio de pago.';
    if (o.status === 'Esperando pago') return 'El cliente está pagando con Openpay: no se pueden cambiar los productos ni el medio de pago.';
    return null;
}
