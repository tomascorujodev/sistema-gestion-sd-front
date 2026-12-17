// Lectura de facturas y remitos de proveedor desde una foto o PDF.
// La foto vive solo en memoria: se achica, se manda a la API y se descarta.
// La API (POST /api/supplier-documents/scan) tampoco la guarda.
import axios from 'axios';
import { API } from './facturacion';

export const MAX_BYTES = 10 * 1024 * 1024;
const LADO_MAXIMO = 2400;
const TIPOS = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

/** El archivo sirve para leer (foto o PDF). */
export const esArchivoValido = (archivo) =>
    !!archivo && (TIPOS.includes(archivo.type) || /\.(jpe?g|png|webp|heic|heif|pdf)$/i.test(archivo.name || ''));

/**
 * Foto → JPEG de lado máximo 2400 px (alcanza para el OCR y pesa poco).
 * Un PDF pasa tal cual. Si el navegador no puede decodificar la imagen
 * (por ejemplo HEIC fuera de Safari), se manda como está y la API avisa.
 */
export async function prepararArchivo(archivo) {
    const esPdf = archivo.type === 'application/pdf' || /\.pdf$/i.test(archivo.name || '');
    if (esPdf) return archivo;
    let bitmap;
    try {
        bitmap = await createImageBitmap(archivo);
    } catch {
        return archivo;
    }
    try {
        const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * escala);
        canvas.height = Math.round(bitmap.height * escala);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9));
        canvas.width = canvas.height = 0; // libera la memoria del canvas
        return blob || archivo;
    } finally {
        bitmap.close?.();
    }
}

/** Manda el archivo a leer y devuelve el borrador de la API. */
export async function leerComprobante(archivo, signal) {
    const datos = await prepararArchivo(archivo);
    if (datos.size > MAX_BYTES) throw new Error('El archivo es demasiado grande (máximo 10 MB).');
    const { data } = await axios.post(`${API}/api/supplier-documents/scan`, datos, {
        headers: { 'Content-Type': datos.type || 'application/octet-stream' },
        signal,
        timeout: 120000,
    });
    return data;
}

/**
 * Borrador de la API → estado del formulario de compra (CompraConItems).
 * `proveedores` es la lista ya cargada (para el vencimiento por días de pago).
 */
export function aFormulario(b, proveedores, sumarDias) {
    const proveedor = proveedores.find((p) => p.id === b.supplierId);
    const fecha = b.date ? String(b.date).slice(0, 10) : '';
    const cuit = b.cuit ? `${b.cuit.slice(0, 2)}-${b.cuit.slice(2, 10)}-${b.cuit.slice(10)}` : '';
    return {
        tipo: b.documentType || null,
        supplierId: b.supplierId ? String(b.supplierId) : '',
        cuit,
        puntoVenta: b.pointOfSale ? String(b.pointOfSale).padStart(4, '0') : '',
        numero: b.number ? String(b.number).padStart(8, '0') : '',
        fecha,
        vencimiento: proveedor && fecha ? sumarDias(fecha, proveedor.paymentDueDays || 0) : '',
        cae: b.cae || '',
        total: b.total ?? null,
        renglones: (b.items || []).map((i) => ({
            codigo: i.supplierCode || '',
            descripcion: i.description || '',
            producto: i.productId ? { id: i.productId, name: i.productName, sku: i.productSku } : null,
            cantidad: i.quantity ? String(i.quantity) : '',
            costo: i.unitCost ?? null,
            dudoso: !!i.doubtful,
            reconocido: i.productMatch === 'codigo',
        })),
    };
}

/** Mensaje para mostrar si la lectura falla. */
export function mensajeLectura(err) {
    if (axios.isCancel?.(err) || err?.name === 'CanceledError' || err?.name === 'AbortError') return null;
    const d = err?.response?.data;
    if (typeof d === 'string' && d) return d;
    if (err?.isAxiosError && !err.response)
        return err.code === 'ECONNABORTED' ? 'La lectura tardó demasiado. Probá de nuevo o cargala a mano.' : 'No hay conexión con el servidor.';
    if (!err?.isAxiosError && err?.message) return err.message;
    return 'No se pudo leer el archivo. Probá con otra foto o cargala a mano.';
}
