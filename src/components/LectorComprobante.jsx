import { useEffect, useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Loader2, ScanText, Upload } from 'lucide-react';
import CamaraDocumento from './CamaraDocumento';
import { esArchivoValido } from '../lectorComprobantes';

const ACEPTA = 'image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf';

const esCelularAhora = () => typeof window !== 'undefined' && window.matchMedia?.('(max-width: 768px)').matches;
const hayCamara = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;

/** Mismo criterio que Layout.jsx: hasta 768 px es celular. */
function useEsCelular() {
    const [celular, setCelular] = useState(esCelularAhora);
    useEffect(() => {
        const mq = window.matchMedia?.('(max-width: 768px)');
        if (!mq) return;
        const cambio = (e) => setCelular(e.matches);
        mq.addEventListener('change', cambio);
        return () => mq.removeEventListener('change', cambio);
    }, []);
    return celular;
}

/**
 * Entrada de la foto o PDF para leer una factura o remito.
 * - PC: zona para arrastrar, pegar (Ctrl+V) o elegir el archivo.
 * - Celular: dos botones cuadrados (cámara dentro de la app y galería).
 * Mientras lee muestra el progreso con "Cancelar". El archivo no se guarda.
 */
export default function LectorComprobante({ leyendo, nombre, onArchivo, onCancelar, onError }) {
    const celular = useEsCelular();
    const [arrastrando, setArrastrando] = useState(false);
    const [camara, setCamara] = useState(false);
    const galeria = useRef(null);
    const sistema = useRef(null);

    const recibir = (archivo) => {
        if (!archivo) return;
        if (!esArchivoValido(archivo)) { onError('Formato no soportado: subí una foto (JPG, PNG o WebP) o un PDF.'); return; }
        onArchivo(archivo);
    };
    const desdeInput = (e) => { const a = e.target.files?.[0]; e.target.value = ''; recibir(a); };

    // Pegar una captura o un archivo con Ctrl+V (solo en PC y si no se está leyendo).
    useEffect(() => {
        if (celular || leyendo) return;
        const pegar = (e) => {
            const archivo = [...(e.clipboardData?.files || [])].find(esArchivoValido);
            if (!archivo) return;
            e.preventDefault();
            recibir(archivo);
        };
        window.addEventListener('paste', pegar);
        return () => window.removeEventListener('paste', pegar);
    });

    const inputs = (
        <>
            <input ref={galeria} type="file" accept={ACEPTA} hidden onChange={desdeInput} />
            <input ref={sistema} type="file" accept="image/*" capture="environment" hidden onChange={desdeInput} />
        </>
    );

    if (leyendo) {
        return (
            <div className="lector lector--leyendo" role="status" aria-live="polite">
                <Loader2 size={28} className="lector-girando" />
                <div className="lector-textos">
                    <strong>Leyendo {nombre || 'la foto'}…</strong>
                    <span>Suele tardar entre 1 y 3 segundos. Lo que ya escribiste no se pisa.</span>
                    <div className="lector-progreso"><i /></div>
                </div>
                <button type="button" className="btn btn-secondary" onClick={onCancelar}>Cancelar</button>
            </div>
        );
    }

    if (celular) {
        const abrirCamara = () => (hayCamara() ? setCamara(true) : sistema.current?.click());
        return (
            <div className="lector lector--celular">
                {inputs}
                <div className="lector-encabezado"><ScanText size={22} /> <strong>Cargala con una foto</strong></div>
                <p>Sacale una foto y completamos el formulario. Vos revisás antes de guardar.</p>
                <div className="lector-cuadrados">
                    <button type="button" className="lector-cuadrado lector-cuadrado--primario" aria-label="Sacar foto de la factura" onClick={abrirCamara}><Camera size={48} strokeWidth={1.75} /></button>
                    <button type="button" className="lector-cuadrado" aria-label="Elegir foto o PDF" onClick={() => galeria.current?.click()}><ImageIcon size={48} strokeWidth={1.75} /></button>
                </div>
                <div className="lector-consejos">
                    <strong>Para que se lea bien</strong>
                    <span>• La factura entera, derecha y con buena luz.</span>
                    <span>• Sacala directo: las reenviadas por WhatsApp pierden calidad y no se lee el QR.</span>
                    <span>• La foto no se guarda: se usa solo para leer los datos.</span>
                </div>
                {camara && (
                    <CamaraDocumento
                        onCerrar={() => setCamara(false)}
                        onFoto={(blob) => { setCamara(false); recibir(new File([blob], 'foto.jpg', { type: blob.type || 'image/jpeg' })); }}
                        onGaleria={() => { setCamara(false); galeria.current?.click(); }}
                        onSinCamara={() => { setCamara(false); sistema.current?.click(); }}
                    />
                )}
            </div>
        );
    }

    return (
        <div
            className={`lector lector--pc ${arrastrando ? 'is-arrastrando' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastrando(false); }}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); recibir(e.dataTransfer.files?.[0]); }}
        >
            {inputs}
            <span className="lector-icono"><ScanText size={24} /></span>
            <div className="lector-textos">
                <strong>Leer la factura o el remito desde una foto o PDF</strong>
                <span>Arrastrala acá, pegala con Ctrl+V o elegí el archivo. Completamos el formulario y vos revisás antes de guardar.</span>
                <small>La foto no se guarda: se usa solo para leer los datos y se descarta.</small>
            </div>
            <button type="button" className="btn btn-primary lector-elegir" onClick={() => galeria.current?.click()}>
                <Upload size={16} /> Elegir foto o PDF
            </button>
        </div>
    );
}
