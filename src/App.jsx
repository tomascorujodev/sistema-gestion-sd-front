import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationsProvider } from './context/NotificationsContext';
import Login from './pages/Login';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Products from './pages/Products';
import EntitiesManagement from './pages/EntitiesManagement';
import Orders from './pages/Orders';
import Reports from './pages/Reports';
import Maintenance from './pages/Maintenance';
import Promotions from './pages/Promotions';
import Coupons from './pages/Coupons';
import AdminDashboard from './pages/AdminDashboard';
import Design from './pages/Design';
import ShippingConfig from './pages/ShippingConfig';
import EmployeeManagement from './pages/EmployeeManagement';
import CashRegister from './pages/CashRegister';
import CashRegisterLog from './pages/CashRegisterLog';
import CajaGrande from './pages/CajaGrande';
import Proyectados from './pages/Proyectados';
import CustomerOrders from './pages/CustomerOrders';
import Branches from './pages/Branches';
import Dashboard from './pages/Dashboard';
import MaintenanceOperator from './pages/MaintenanceOperator';
import MiVetShopSync from './pages/MiVetShopSync';
import Shortages from './pages/Shortages';
import Suppliers from './pages/Suppliers';
import FoodExpirations from './pages/FoodExpirations';
import ProductClassification from './pages/ProductClassification';
import StoreBranches from './pages/StoreBranches';
import PromotionsWeb from './pages/PromotionsWeb';
import StoreSections from './pages/StoreSections';
import StoreSectionEdit from './pages/StoreSectionEdit';
import LoyaltyCounter from './pages/LoyaltyCounter';
import LoyaltyCustomers from './pages/LoyaltyCustomers';
import LoyaltyMovements from './pages/LoyaltyMovements';
import LoyaltyRedemptions from './pages/LoyaltyRedemptions';
import LoyaltyRewards from './pages/LoyaltyRewards';
import LoyaltySettings from './pages/LoyaltySettings';
import PosTerminals from './pages/PosTerminals';
import CashSessions from './pages/CashSessions';
import FiscalBranches from './pages/FiscalBranches';
import CounterDiscounts from './pages/CounterDiscounts';
import CustomerAccounts, { CustomerAccountDetail } from './pages/CustomerAccounts';
import ImportarPosberry from './pages/ImportarPosberry';
import Sales from './pages/Sales';
import SaleDetail from './pages/SaleDetail';
import Invoices from './pages/Invoices';
import CustomerProfile from './pages/CustomerProfile';
import Notificaciones from './pages/Notificaciones';

function App() {
  return (
    <AuthProvider>
      <NotificationsProvider>
      <Router>
        <Routes>
          <Route path="/login" element={<Login />} />

          <Route element={<ProtectedRoute allowedRoles={['Admin', 'Operator']} />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/products" element={<Products />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/promotions" element={<Promotions />} />
              <Route path="/coupons" element={<Coupons />} />
              <Route path="/cash-register" element={<CashRegister />} />
              <Route path="/customer-orders" element={<CustomerOrders />} />
              <Route path="/customer-orders" element={<CustomerOrders />} />
              <Route path="/maintenance-operator" element={<MaintenanceOperator />} />
              <Route path="/shortages" element={<Shortages />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/mi-vet-shop" element={<MiVetShopSync />} />
              <Route path="/vencimientos" element={<FoodExpirations />} />
              <Route path="/clasificacion" element={<ProductClassification />} />
              <Route path="/fidelizacion" element={<LoyaltyCounter />} />
              <Route path="/fidelizacion/clientes" element={<LoyaltyCustomers />} />
              <Route path="/fidelizacion/movimientos" element={<LoyaltyMovements />} />
              <Route path="/fidelizacion/canjes" element={<LoyaltyRedemptions />} />
              <Route path="/ventas" element={<Sales />} />
              <Route path="/ventas/:id" element={<SaleDetail />} />
              <Route path="/ventas/comprobante/:id" element={<SaleDetail porComprobante />} />
              <Route path="/comprobantes" element={<Invoices />} />
              <Route path="/clientes/:id" element={<CustomerProfile />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
            <Route element={<Layout />}>
              <Route path="/entities" element={<EntitiesManagement />} />
              <Route path="/maintenance" element={<Maintenance />} />
              <Route path="/employees" element={<EmployeeManagement />} />
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/cash-register-log" element={<CashRegisterLog />} />
              <Route path="/caja-grande" element={<CajaGrande />} />
              <Route path="/proyectados" element={<Proyectados />} />
              <Route path="/design" element={<Design />} />
              <Route path="/shipping" element={<ShippingConfig />} />
              <Route path="/branches" element={<Branches />} />
              <Route path="/sucursales-web" element={<StoreBranches />} />
              <Route path="/promociones-web" element={<PromotionsWeb />} />
              <Route path="/secciones-web" element={<StoreSections />} />
              <Route path="/secciones-web/:id" element={<StoreSectionEdit />} />
              <Route path="/fidelizacion/catalogo" element={<LoyaltyRewards />} />
              <Route path="/fidelizacion/configuracion" element={<LoyaltySettings />} />
              <Route path="/facturacion/cajas" element={<PosTerminals />} />
              <Route path="/cierres-caja" element={<CashSessions />} />
              <Route path="/facturacion/datos-fiscales" element={<FiscalBranches />} />
              <Route path="/facturacion/descuentos" element={<CounterDiscounts />} />
              <Route path="/facturacion/cuentas" element={<CustomerAccounts />} />
              <Route path="/facturacion/cuentas/importar" element={<ImportarPosberry />} />
              <Route path="/facturacion/cuentas/:id" element={<CustomerAccountDetail />} />
              <Route path="/notificaciones" element={<Notificaciones />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
      </NotificationsProvider>
    </AuthProvider>
  );
}

export default App;
