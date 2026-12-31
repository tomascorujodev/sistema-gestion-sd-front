import { useEffect, useState } from 'react';
import axios from 'axios';
import { API, fecha } from './facturacion';
import { pesos } from './acreedores';

/** Pedidos del proveedor que esperan factura. `version` fuerza a pedirlos de nuevo después de guardar. */
export default function usePedidosSinFactura(supplierId, version = 0) {
    const [datos, setDatos] = useState({ clave: '', lista: [] });
    const clave = supplierId ? `${supplierId}-${version}` : '';

    useEffect(() => {
        if (!clave) return;
        let vivo = true;
        axios.get(`${API}/api/supplierorders/sin-factura`, { params: { supplierId } })
            .then(({ data }) => { if (vivo) setDatos({ clave, lista: data }); })
            .catch(() => { if (vivo) setDatos({ clave, lista: [] }); });
        return () => { vivo = false; };
    }, [clave, supplierId]);

    return datos.clave === clave ? datos.lista : [];
}

/** "#12 · 30/12/2026 · Sucursal Tucumán · $ 5.000,00" */
export const textoPedido = (p) => [`#${p.id}`, fecha(p.fecha), p.sucursal, p.monto > 0 ? pesos(p.monto) : 'sin precio'].filter(Boolean).join(' · ');
