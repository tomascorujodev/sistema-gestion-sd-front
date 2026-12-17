import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Image as ImageIcon, X, Zap } from 'lucide-react';

/**
 * Cámara a pantalla completa para fotografiar una factura o remito (estilo
 * escáner de QR, pero con un marco de hoja). Saca la foto, la muestra para
 * revisar y la entrega con onFoto(blob). No guarda nada: al cerrar se apaga la
 * cámara y se libera la imagen.
 *
 * Si el navegador no da acceso a la cámara, llama a onSinCamara() para que se
 * use la cámara del sistema (input con capture).
 */
export default function CamaraDocumento({ onFoto, onCerrar, onSinCamara, onGaleria }) {
    const video = useRef(null);
    const stream = useRef(null);
    const [listo, setListo] = useState(false);
    const [linterna, setLinterna] = useState({ soportada: false, encendida: false });
    const [foto, setFoto] = useState(null); // { blob, url }
    const [error, setError] = useState('');
    const [sinCamara, setSinCamara] = useState(false);

    const apagar = useCallback(() => {
        stream.current?.getTracks().forEach((t) => t.stop());
        stream.current = null;
    }, []);

    // Pide la cámara; el estado se actualiza en los callbacks de la promesa.
    const encender = useCallback(() => navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } },
    }).then(async (s) => {
        stream.current = s;
        const track = s.getVideoTracks()[0];
        const cap = track?.getCapabilities?.() || {};
        setLinterna({ soportada: !!cap.torch, encendida: false });
        if (video.current) {
            video.current.srcObject = s;
            await video.current.play().catch(() => {});
        }
        setListo(true);
    }, (e) => {
        apagar();
        // El input con capture necesita un toque del usuario: se ofrece un botón.
        setError(e?.name === 'NotAllowedError' || e?.name === 'SecurityError'
            ? 'No hay permiso para usar la cámara desde el panel.'
            : 'No se pudo abrir la cámara.');
        setSinCamara(true);
    }), [apagar]);

    useEffect(() => {
        encender();
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => { apagar(); document.body.style.overflow = prev; };
    }, [encender, apagar]);

    // La imagen revisada se libera al cambiar o al cerrar.
    useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);

    useEffect(() => {
        const tecla = (e) => { if (e.key === 'Escape') onCerrar(); };
        window.addEventListener('keydown', tecla);
        return () => window.removeEventListener('keydown', tecla);
    }, [onCerrar]);

    const cambiarLinterna = async () => {
        const track = stream.current?.getVideoTracks()[0];
        if (!track) return;
        const encendida = !linterna.encendida;
        try {
            await track.applyConstraints({ advanced: [{ torch: encendida }] });
            setLinterna({ soportada: true, encendida });
        } catch { setLinterna({ soportada: false, encendida: false }); }
    };

    const disparar = async () => {
        const track = stream.current?.getVideoTracks()[0];
        if (!track || !video.current) return;
        let blob = null;
        // ImageCapture (Chrome Android) saca la foto con la resolución completa del sensor.
        if ('ImageCapture' in window) {
            try { blob = await new window.ImageCapture(track).takePhoto(); } catch { blob = null; }
        }
        if (!blob) {
            const v = video.current;
            const canvas = document.createElement('canvas');
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            canvas.getContext('2d').drawImage(v, 0, 0);
            blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.92));
            canvas.width = canvas.height = 0;
        }
        if (!blob) { setError('No se pudo sacar la foto. Probá de nuevo.'); return; }
        apagar();
        setFoto({ blob, url: URL.createObjectURL(blob) });
    };

    const repetir = () => { setFoto(null); setListo(false); setError(''); encender(); };
    const usar = () => { const b = foto.blob; setFoto(null); onFoto(b); };

    return createPortal(
        <div className="camara" role="dialog" aria-modal="true" aria-label={foto ? 'Revisar la foto' : 'Foto de la factura'}>
            <div className="camara-barra">
                <button type="button" className="camara-icono" aria-label="Cerrar" onClick={onCerrar}><X size={26} /></button>
                <span className="camara-titulo">{foto ? '¿Se lee bien?' : 'Foto de la factura'}</span>
                {!foto && linterna.soportada
                    ? <button type="button" className={`camara-linterna ${linterna.encendida ? 'is-on' : ''}`} aria-label={linterna.encendida ? 'Apagar linterna' : 'Encender linterna'} aria-pressed={linterna.encendida} onClick={cambiarLinterna}><Zap size={20} /></button>
                    : <span className="camara-hueco" />}
            </div>

            {foto ? (
                <>
                    <div className="camara-revision">
                        <img src={foto.url} alt="Foto de la factura sacada" />
                    </div>
                    <ul className="camara-chequeo">
                        {['Se ve la factura entera', 'Se leen el número, la fecha y el total', 'No está movida ni con reflejos'].map((t) => (
                            <li key={t}><CheckCircle2 size={18} /> {t}</li>
                        ))}
                    </ul>
                    <div className="camara-acciones">
                        <button type="button" className="camara-boton" onClick={repetir}>Repetir</button>
                        <button type="button" className="camara-boton camara-boton--primario" onClick={usar}>Usar foto</button>
                    </div>
                </>
            ) : (
                <>
                    <video ref={video} className="camara-video" playsInline muted autoPlay />
                    <div className="camara-velo" aria-hidden="true"><div className="camara-marco"><i /><i /><i /><i /></div></div>
                    <div className="camara-indicacion">
                        <span>{error || (listo ? 'Encuadrá la factura completa dentro del marco' : 'Abriendo la cámara…')}</span>
                        <small>Con buena luz y sin sombras</small>
                        {sinCamara && <button type="button" className="camara-boton camara-boton--primario" onClick={onSinCamara}>Usar la cámara del celular</button>}
                    </div>
                    <div className="camara-pie">
                        <button type="button" className="camara-galeria" aria-label="Elegir foto o PDF" onClick={onGaleria}><ImageIcon size={24} /></button>
                        <button type="button" className="camara-disparador" aria-label="Sacar foto" onClick={disparar} disabled={!listo} />
                        <span className="camara-hueco camara-hueco--grande" />
                    </div>
                </>
            )}
        </div>,
        document.body,
    );
}
