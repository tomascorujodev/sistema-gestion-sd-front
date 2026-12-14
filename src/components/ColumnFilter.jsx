import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Filter, ArrowUpNarrowWide, ArrowDownWideNarrow } from 'lucide-react';
import { filtroActivo, hoyISO, leerMonto, montoTexto } from '../acreedores';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function atajosFecha() {
    const hoy = new Date();
    const lunes = new Date(hoy);
    lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
    const domingo = new Date(lunes);
    domingo.setDate(lunes.getDate() + 6);
    const ayer = new Date(hoy);
    ayer.setDate(hoy.getDate() - 1);
    return [
        { label: 'Hoy', from: hoyISO(), to: hoyISO() },
        { label: 'Esta semana', from: iso(lunes), to: iso(domingo) },
        { label: 'Este mes', from: iso(new Date(hoy.getFullYear(), hoy.getMonth(), 1)), to: iso(new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)) },
        { label: 'Vencidas', from: '', to: iso(ayer) },
    ];
}

/**
 * Encabezado de columna con embudo, como el autofiltro de Excel: ordenar y filtrar.
 * kind: 'list' (casillas de valores), 'text' (contiene), 'date' (desde/hasta), 'range' (mín/máx).
 */
export default function ColumnFilter({ label, kind, value, options = [], onApply, sortKey, sort, onSort, align = 'left' }) {
    const [abierto, setAbierto] = useState(false);
    const [pos, setPos] = useState({ top: 0, left: 0 });
    const boton = useRef(null);
    const panel = useRef(null);
    const activo = filtroActivo(kind, value);
    const ordenado = sort?.key === sortKey ? sort.dir : null;

    // El panel es fixed (para que no lo recorte la tabla) y sigue al embudo: se
    // recalcula con cada scroll de la página o de la tabla y al cambiar el tamaño.
    // Si no entra abajo se abre hacia arriba; si el embudo sale de la vista, se cierra.
    useLayoutEffect(() => {
        if (!abierto) return;
        let cuadro = 0;
        const ubicar = () => {
            cuadro = 0;
            if (!boton.current) return;
            const r = boton.current.getBoundingClientRect();
            if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) {
                setAbierto(false);
                return;
            }
            const ancho = panel.current?.offsetWidth || 300;
            const alto = panel.current?.offsetHeight || 0;
            const abajo = r.bottom + 4;
            const arriba = r.top - 4 - alto;
            const top = abajo + alto > window.innerHeight - 8 && arriba >= 8 ? arriba : abajo;
            setPos({ top, left: Math.max(8, Math.min(r.left, window.innerWidth - ancho - 8)) });
        };
        const pedir = (e) => {
            if (e?.type === 'scroll' && panel.current?.contains(e.target)) return; // scroll de la lista del panel
            if (!cuadro) cuadro = requestAnimationFrame(ubicar);
        };
        ubicar();
        window.addEventListener('scroll', pedir, true);
        window.addEventListener('resize', pedir);
        return () => {
            window.removeEventListener('scroll', pedir, true);
            window.removeEventListener('resize', pedir);
            if (cuadro) cancelAnimationFrame(cuadro);
        };
    }, [abierto]);

    useEffect(() => {
        if (!abierto) return;
        const fuera = (e) => {
            if (!panel.current?.contains(e.target) && !boton.current?.contains(e.target)) setAbierto(false);
        };
        const tecla = (e) => { if (e.key === 'Escape') setAbierto(false); };
        document.addEventListener('mousedown', fuera);
        document.addEventListener('keydown', tecla);
        return () => {
            document.removeEventListener('mousedown', fuera);
            document.removeEventListener('keydown', tecla);
        };
    }, [abierto]);

    return (
        <div className={`ap-th ap-th--${align}`}>
            <span>{label}</span>
            {ordenado && (ordenado === 'asc' ? <ArrowUpNarrowWide size={14} /> : <ArrowDownWideNarrow size={14} />)}
            <button
                ref={boton}
                type="button"
                className={`ap-embudo ${activo ? 'ap-embudo--activo' : ''}`}
                onClick={() => setAbierto(a => !a)}
                title={activo ? `Filtrando por ${label}` : `Filtrar ${label}`}
                aria-label={`Filtrar ${label}`}
                aria-expanded={abierto}
            >
                <Filter size={14} fill={activo ? 'currentColor' : 'none'} />
            </button>

            {abierto && (
                <div ref={panel} className="ap-filtro" style={{ top: pos.top, left: pos.left }} role="dialog" aria-label={`Filtro de ${label}`}>
                    {sortKey && (
                        <div className="ap-filtro__orden">
                            <button type="button" className={ordenado === 'asc' ? 'is-on' : ''} onClick={() => { onSort(sortKey, 'asc'); setAbierto(false); }}>
                                <ArrowUpNarrowWide size={16} /> {kind === 'range' ? 'Menor a mayor' : kind === 'date' ? 'Más antiguas primero' : 'Ordenar A → Z'}
                            </button>
                            <button type="button" className={ordenado === 'desc' ? 'is-on' : ''} onClick={() => { onSort(sortKey, 'desc'); setAbierto(false); }}>
                                <ArrowDownWideNarrow size={16} /> {kind === 'range' ? 'Mayor a menor' : kind === 'date' ? 'Más nuevas primero' : 'Ordenar Z → A'}
                            </button>
                        </div>
                    )}
                    <Cuerpo kind={kind} value={value} options={options} label={label}
                        onApply={(v) => { onApply(v); setAbierto(false); }}
                        onCancel={() => setAbierto(false)} />
                </div>
            )}
        </div>
    );
}

function Pie({ onLimpiar, onCancel, onAceptar }) {
    return (
        <div className="ap-filtro__pie">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onLimpiar}>Quitar filtro</button>
            <span style={{ flex: 1 }} />
            <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>Cancelar</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={onAceptar}>Aceptar</button>
        </div>
    );
}

function Cuerpo({ kind, value, options, label, onApply, onCancel }) {
    if (kind === 'list') return <Lista value={value} options={options} label={label} onApply={onApply} onCancel={onCancel} />;
    if (kind === 'text') return <Texto value={value} onApply={onApply} onCancel={onCancel} />;
    if (kind === 'date') return <Fechas value={value} onApply={onApply} onCancel={onCancel} />;
    return <Rango value={value} onApply={onApply} onCancel={onCancel} />;
}

function Lista({ value, options, label, onApply, onCancel }) {
    // Sin filtro = todo marcado (como Excel).
    const [marcados, setMarcados] = useState(() => new Set(value?.length ? value : options));
    const [busca, setBusca] = useState('');
    const visibles = useMemo(
        () => options.filter(o => o.toLowerCase().includes(busca.trim().toLowerCase())),
        [options, busca]);
    const todosVisibles = visibles.length > 0 && visibles.every(o => marcados.has(o));

    const alternarTodos = () => {
        const n = new Set(marcados);
        visibles.forEach(o => (todosVisibles ? n.delete(o) : n.add(o)));
        setMarcados(n);
    };
    const alternar = (o) => {
        const n = new Set(marcados);
        if (n.has(o)) n.delete(o); else n.add(o);
        setMarcados(n);
    };
    const aceptar = () => {
        // Con búsqueda, como Excel: se filtra por lo visible marcado.
        const elegidos = (busca.trim() ? visibles : options).filter(o => marcados.has(o));
        onApply(elegidos.length === options.length ? [] : elegidos);
    };

    return (
        <>
            <input className="input-field ap-filtro__buscar" placeholder={`Buscar ${label.toLowerCase()}…`} value={busca}
                onChange={e => setBusca(e.target.value)} autoFocus />
            <div className="ap-filtro__lista">
                <label className="ap-check ap-check--todos">
                    <input type="checkbox" checked={todosVisibles} onChange={alternarTodos} />
                    (Seleccionar todo)
                </label>
                {visibles.map(o => (
                    <label key={o} className="ap-check">
                        <input type="checkbox" checked={marcados.has(o)} onChange={() => alternar(o)} />
                        {o}
                    </label>
                ))}
                {options.length === 0 && <div className="ap-filtro__vacio">Sin valores</div>}
            </div>
            <Pie onLimpiar={() => onApply([])} onCancel={onCancel} onAceptar={aceptar} />
        </>
    );
}

function Texto({ value, onApply, onCancel }) {
    const [t, setT] = useState(value || '');
    return (
        <form onSubmit={(e) => { e.preventDefault(); onApply(t); }}>
            <label className="ap-filtro__label">Contiene</label>
            <input className="input-field" value={t} onChange={e => setT(e.target.value)} autoFocus />
            <Pie onLimpiar={() => onApply('')} onCancel={onCancel} onAceptar={() => onApply(t)} />
        </form>
    );
}

function Fechas({ value, onApply, onCancel }) {
    const [f, setF] = useState({ from: value?.from || '', to: value?.to || '' });
    return (
        <>
            <div className="ap-filtro__atajos">
                {atajosFecha().map(a => (
                    <button key={a.label} type="button" className="btn btn-secondary btn-sm" onClick={() => onApply({ from: a.from, to: a.to })}>{a.label}</button>
                ))}
            </div>
            <div className="ap-filtro__dos">
                <label className="ap-filtro__label">Desde<input type="date" className="input-field" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></label>
                <label className="ap-filtro__label">Hasta<input type="date" className="input-field" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></label>
            </div>
            <Pie onLimpiar={() => onApply({ from: '', to: '' })} onCancel={onCancel} onAceptar={() => onApply(f)} />
        </>
    );
}

function Rango({ value, onApply, onCancel }) {
    const [r, setR] = useState({ min: montoTexto(value?.min), max: montoTexto(value?.max) });
    const aceptar = () => onApply({ min: leerMonto(r.min), max: leerMonto(r.max) });
    return (
        <form onSubmit={(e) => { e.preventDefault(); aceptar(); }}>
            <div className="ap-filtro__dos">
                <label className="ap-filtro__label">Mínimo<input inputMode="decimal" className="input-field" value={r.min} onChange={e => setR({ ...r, min: e.target.value })} autoFocus /></label>
                <label className="ap-filtro__label">Máximo<input inputMode="decimal" className="input-field" value={r.max} onChange={e => setR({ ...r, max: e.target.value })} /></label>
            </div>
            <Pie onLimpiar={() => onApply({ min: null, max: null })} onCancel={onCancel} onAceptar={aceptar} />
        </form>
    );
}
