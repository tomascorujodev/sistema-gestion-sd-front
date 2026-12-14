import { useState } from 'react';
import InvoiceUpload from '../components/InvoiceUpload';
import PendingInvoices from '../components/PendingInvoices';
import PaymentModal from '../components/PaymentModal';
import MultiPaymentModal from '../components/MultiPaymentModal';
import Orders from './Orders';
import Shortages from './Shortages';
import { FileText, ClipboardList, Clock, AlertTriangle } from 'lucide-react';

export default function Suppliers() {
    const [activeTab, setActiveTab] = useState('facturas'); // facturas, pedidos, pendientes, faltantes
    // Modal de pagos: { invoice, soloHistorial, alTerminar } o { invoices, alTerminar } para varias.
    const [pago, setPago] = useState(null);
    const [pagoMultiple, setPagoMultiple] = useState(null);
    const [refreshPendingTrigger, setRefreshPendingTrigger] = useState(0);

    // State to pass to Shortages when switching from Invoice Upload
    const [shortageInvoice, setShortageInvoice] = useState(null);


    const handleAddShortage = (invoice) => {
        setShortageInvoice(invoice);
        setActiveTab('faltantes');
    };

    const tabs = [
        { id: 'facturas', label: 'Carga de Facturas', icon: <FileText size={18} /> },
        { id: 'pedidos', label: 'Pedidos Proveedores', icon: <ClipboardList size={18} /> },
        { id: 'pendientes', label: 'Acreedores Pendientes', icon: <Clock size={18} /> },
        { id: 'faltantes', label: 'Faltantes', icon: <AlertTriangle size={18} /> },
    ];

    return (
        <div className="container">
            <div className="page-header">
                <h1>Gestión de Proveedores</h1>
                <p>Administración unificada de compras, pagos y faltantes</p>
            </div>

            <div className="tabs-container">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`tab-button ${activeTab === tab.id ? 'active' : ''}`}
                    >
                        {tab.icon}
                        <span style={{ marginLeft: '0.5rem' }}>{tab.label}</span>
                    </button>
                ))}
            </div>

            <div className="tab-content">
                {activeTab === 'facturas' && (
                    <InvoiceUpload
                        onSuccess={() => setRefreshPendingTrigger(prev => prev + 1)}
                        onAddShortage={handleAddShortage}
                    />
                )}

                {activeTab === 'pedidos' && (
                    <Orders isSubComponent={true} />
                )}

                {activeTab === 'pendientes' && (
                    <PendingInvoices
                        key={refreshPendingTrigger}
                        onPayAction={(invoice, alTerminar) => setPago({ invoice, soloHistorial: false, alTerminar })}
                        onHistory={(invoice, alTerminar) => setPago({ invoice, soloHistorial: true, alTerminar })}
                        onPayMany={(invoices, alTerminar) => setPagoMultiple({ invoices, alTerminar })}
                    />
                )}

                {activeTab === 'faltantes' && (
                    <Shortages
                        isSubComponent={true}
                        initialInvoice={shortageInvoice}
                    />
                )}
            </div>

            <PaymentModal
                isOpen={!!pago}
                onClose={() => setPago(null)}
                invoice={pago?.invoice}
                soloHistorial={pago?.soloHistorial}
                onSuccess={() => pago?.alTerminar?.()}
            />

            <MultiPaymentModal
                isOpen={!!pagoMultiple}
                onClose={() => setPagoMultiple(null)}
                invoices={pagoMultiple?.invoices}
                onSuccess={() => pagoMultiple?.alTerminar?.()}
            />
        </div>
    );
}
