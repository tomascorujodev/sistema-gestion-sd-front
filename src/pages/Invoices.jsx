import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import { Download, Search } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import Pagination from '../components/Pagination';
import { mensajeDeError, diaAR, pv } from '../facturacion';
import { COMPROBANTES, PERIODOS, dinero, numero, estado, ESTADOS, descargarCsv } from '../ventas';
import '../Facturacion.css';

const TIPOS = { 1: { sigla: 'FA', nombre: 'Factura A' }, 6: { sigla: 'FB', nombre: 'Factura B' }, 3: { sigla: 'NCA', nombre: 'Nota de crédito A' }, 8: { sigla: 'NCB', nombre: 'Nota de crédito B' } };
const esNc = (t) => t === 3 || t === 8;

/**
 * Comprobantes electrónicos (FA/FB/NCA/NCB) con su estado en ARCA (Facturación v2, F3).
 * El operador ve los de su local. Los tickets no fiscales (a cuenta, canje) están en Ventas.
 */
export default function Invoices() {
    const [periodo, setPeriodo] = useState('7');
    const [rango, setRango] = useState(PERIODOS[2][2]());
    const [tipo, setTipo] = useState('');
    const [status, setStatus] = useState('');
    const [busqueda, setBusqueda] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);
    const [d, setD] = useState(null);
    const [error, setError] = useState('');

    useEffect(() => {
        const t = setTimeout(() => { setQ(busqueda.trim()); setPage(1); }, 350);
        return () => clearTimeout(t);
    }, [busqueda]);

    const params = (extra) => Object.fromEntries(Object.entries({ desde: rango[0], hasta: rango[1], cbteTipo: tipo, status, q, ...extra })
        .filter(([, v]) => v !== '' && v != null));

    useEffect(() => {
        let vigente = true;
        axios.get(COMPROBANTES, { params: params({ page, pageSize }) }).then(
            ({ data }) => { if (vigente) { setD(data); setError(''); } },
            (err) => { if (vigente) setError(mensajeDeError(err, 'No se pudieron cargar los comprobantes.')); });
        return () => { vigente = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rango, tipo, status, q, page, pageSize]);

    async function exportar() {
        try {
            // La API da hasta 100 por página: se piden de a 100, hasta 5.000.
            const data = { items: [], total: 0 };
            for (let n = 1; n <= 50; n++) {
                const r = (await axios.get(COMPROBANTES, { params: params({ page: n, pageSize: 100 }) })).data;
                data.items.push(...r.items);
                data.total = r.total;
                if (data.items.length >= r.total || r.items.length === 0) break;
            }
            descargarCsv(`comprobantes-${rango[0]}-a-${rango[1]}.csv`, [
                ['Fecha', (i) => diaAR(i.cbteFch)], ['Tipo', (i) => TIPOS[i.cbteTipo]?.nombre ?? i.cbteTipo], ['Número', (i) => i.numero],
                ['Receptor', (i) => i.receptor], ['Documento', (i) => i.docNro || ''], ['Local', (i) => i.branch], ['Estado', (i) => estado(i.status).texto],
                ['Autorización', (i) => i.authType], ['CAE / CAEA', (i) => i.authCode], ['Total', (i) => (esNc(i.cbteTipo) ? -i.impTotal : i.impTotal)],
            ], data.items);
            if (data.total > data.items.length) setError(`Se exportaron los primeros ${numero(data.items.length)} de ${numero(data.total)}: achicá el período.`);
        } catch (err) {
            setError(mensajeDeError(err, 'No se pudo exportar.'));
        }
    }

    const elegirPeriodo = (k) => {
        setPeriodo(k);
        const p = PERIODOS.find(([c]) => c === k);
        if (p) setRango(p[2]());
        setPage(1);
    };

    return (
        <div className="container fact">
            <PageHeader
                breadcrumb={[{ label: 'Ventas', to: '/ventas' }, { label: 'Comprobantes' }]}
                title="Comprobantes"
                subtitle="Facturas y notas de crédito electrónicas con su estado en ARCA."
                actions={<button className="btn btn-secondary" onClick={exportar} disabled={!d?.total}><Download size={16} /> Exportar a Excel</button>}
            />
            {error && <div className="notice notice--danger" role="alert">{error}</div>}

            <div className="fact-filtros">
                <label className="form-group fact-buscar">
                    <span className="input-label">Buscar</span>
                    <span className="fact-buscar__campo">
                        <Search size={16} />
                        <input className="input-field" placeholder="0008-00000125, número, DNI/CUIT o receptor" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
                    </span>
                </label>
                <label className="form-group">
                    <span className="input-label">Período</span>
                    <select className="input-field" value={periodo} onChange={(e) => elegirPeriodo(e.target.value)}>
                        {PERIODOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                        <option value="otro">Elegir fechas…</option>
                    </select>
                </label>
                {periodo === 'otro' && (
                    <>
                        <label className="form-group">
                            <span className="input-label">Desde</span>
                            <input type="date" className="input-field" value={rango[0]} onChange={(e) => { setRango([e.target.value, rango[1]]); setPage(1); }} />
                        </label>
                        <label className="form-group">
                            <span className="input-label">Hasta</span>
                            <input type="date" className="input-field" value={rango[1]} onChange={(e) => { setRango([rango[0], e.target.value]); setPage(1); }} />
                        </label>
                    </>
                )}
                <label className="form-group">
                    <span className="input-label">Tipo</span>
                    <select className="input-field" value={tipo} onChange={(e) => { setTipo(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        {Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t.nombre}</option>)}
                    </select>
                </label>
                <label className="form-group">
                    <span className="input-label">Estado</span>
                    <select className="input-field" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
                        <option value="">Todos</option>
                        {Object.entries(ESTADOS).map(([k, t]) => <option key={k} value={k}>{t.texto}</option>)}
                    </select>
                </label>
            </div>

            <div className="table-container">
                <table className="data-table fact-table">
                    <thead>
                        <tr><th>Fecha</th><th>Comprobante</th><th>Receptor</th><th>Local</th><th>Autorización</th><th>Estado</th><th style={{ textAlign: 'right' }}>Total</th></tr>
                    </thead>
                    <tbody>
                        {!d && !error && <tr><td colSpan={7} className="fact-muted">Cargando…</td></tr>}
                        {d && d.items.length === 0 && <tr><td colSpan={7} className="empty-state">No hay comprobantes con esos filtros.</td></tr>}
                        {d?.items.map((i) => {
                            const t = TIPOS[i.cbteTipo] ?? { sigla: i.cbteTipo, nombre: `Tipo ${i.cbteTipo}` };
                            const e = estado(i.status);
                            const destino = i.saleId ? `/ventas/${i.saleId}` : `/ventas/comprobante/${i.id}`;
                            return (
                                <tr key={i.id}>
                                    <td>{diaAR(i.cbteFch)}</td>
                                    <td><Link className="fact-strong fact-link" to={destino}>{t.sigla} {pv(i.ptoVta)}-{String(i.cbteNro).padStart(8, '0')}</Link><span className="fact-sub">{t.nombre}</span></td>
                                    <td>
                                        {i.customerId ? <Link className="fact-strong fact-link" to={`/clientes/${i.customerId}`}>{i.receptor}</Link> : <span className="fact-strong">{i.receptor || 'Consumidor final'}</span>}
                                        {i.docNro > 0 && <span className="fact-sub">{i.docNro}</span>}
                                    </td>
                                    <td>{i.branch ?? '—'}<span className="fact-sub">{i.createdBy ?? ''}</span></td>
                                    <td>{i.authType ?? '—'}<span className="fact-sub">{i.authCode ?? ''}</span></td>
                                    <td><span className={`badge ${e.badge}`}>{e.texto}</span></td>
                                    <td style={{ textAlign: 'right' }} className={`fact-strong ${esNc(i.cbteTipo) ? 'fact-peligro' : ''}`}>{dinero(esNc(i.cbteTipo) ? -i.impTotal : i.impTotal)}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
                <Pagination
                    page={page}
                    totalPages={d ? Math.ceil(d.total / pageSize) : 0}
                    totalRecords={d?.total ?? 0}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
                />
            </div>
        </div>
    );
}
