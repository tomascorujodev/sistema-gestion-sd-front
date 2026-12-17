import { createContext, useState, useContext, useEffect } from 'react';
import axios from 'axios';
import { olvidarPush } from '../push';

const AuthContext = createContext(null);

// El Admin puede tener el panel instalado como app en el celular: su sesión se recuerda
// en el dispositivo hasta que vence el token (7 días). Los operadores siguen con la
// sesión de la pestaña (sessionStorage), que se borra al cerrarla.
const SESION_ADMIN = 'sd.sesionAdmin';

function vencimientoDelToken(token) {
    try {
        const datos = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
        return datos.exp ? datos.exp * 1000 : 0;
    } catch {
        return 0;
    }
}

function recordarSesion(token, userData) {
    if (userData.role !== 'Admin') return;
    try {
        localStorage.setItem(SESION_ADMIN, JSON.stringify({ token, user: userData, expiresAt: vencimientoDelToken(token) }));
    } catch {
        // Sin storage: vale solo para esta pestaña.
    }
}

function olvidarSesion() {
    try {
        localStorage.removeItem(SESION_ADMIN);
    } catch {
        // nada que borrar
    }
}

/** Si la pestaña es nueva y hay una sesión de Admin vigente en el dispositivo, la retoma. */
function retomarSesion() {
    if (sessionStorage.getItem('token')) return;
    try {
        const guardada = JSON.parse(localStorage.getItem(SESION_ADMIN) ?? 'null');
        if (!guardada) return;
        if (!guardada.token || !guardada.user || guardada.expiresAt < Date.now() + 60_000) {
            olvidarSesion();
            return;
        }
        sessionStorage.setItem('token', guardada.token);
        sessionStorage.setItem('user', JSON.stringify(guardada.user));
    } catch {
        olvidarSesion();
    }
}

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [employee, setEmployee] = useState(null);
    const [activeShift, setActiveShift] = useState(null);
    const [shiftAutoClosed, setShiftAutoClosed] = useState(false);
    const [checkingShift, setCheckingShift] = useState(false);
    const [isShiftsEnabled, setIsShiftsEnabled] = useState(true);

    useEffect(() => {
        // Setup Axios Interceptor for 401s
        const interceptor = axios.interceptors.response.use(
            response => response,
            error => {
                if (error.response?.status === 401) {
                    setUser(null);
                    setEmployee(null);
                    setActiveShift(null);
                    sessionStorage.removeItem('token');
                    sessionStorage.removeItem('user');
                    sessionStorage.removeItem('employee');
                    sessionStorage.removeItem('activeShift');
                    olvidarSesion();
                    delete axios.defaults.headers.common['Authorization'];
                    // Only redirect if not already there to avoid loops if login page itself 401s (unlikely)
                    if (window.location.pathname !== '/login') {
                        window.location.href = '/login';
                    }
                }
                return Promise.reject(error);
            }
        );

        retomarSesion();
        const token = sessionStorage.getItem('token');
        const savedUser = sessionStorage.getItem('user');
        const savedEmployee = sessionStorage.getItem('employee');
        const savedShift = sessionStorage.getItem('activeShift');

        const fetchConfig = async () => {
            try {
                const res = await axios.get(`${import.meta.env.VITE_API_URL}/api/site-config`);
                if (res.status === 200 && res.data) {
                    setIsShiftsEnabled(res.data.isShiftsEnabled !== undefined ? res.data.isShiftsEnabled : true);
                }
            } catch (err) {
                console.error("Error fetching config:", err);
            }
        };

        fetchConfig().then(() => {
            if (token && savedUser) {
                setUser(JSON.parse(savedUser));
                axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;

                if (savedEmployee) {
                    setEmployee(JSON.parse(savedEmployee));
                }
                if (savedShift) {
                    setActiveShift(JSON.parse(savedShift));
                }
            }
            setLoading(false);
        });
    }, []);

    // Check for active shift on login/refresh
    useEffect(() => {
        const checkActiveShift = async () => {
            if (isShiftsEnabled && user && user.role === 'Operator' && !activeShift) {
                setCheckingShift(true);
                try {
                    // First, trigger a cleanup of stale shifts
                    await axios.post(`${import.meta.env.VITE_API_URL}/api/shifts/check-auto-close`);

                    // Then get active shifts for this branch
                    const response = await axios.get(`${import.meta.env.VITE_API_URL}/api/shifts/current-branch`);
                    if (response.status === 200 && response.data && response.data.length > 0) {
                        const savedEmployee = sessionStorage.getItem('employee');
                        let shift = null;

                        if (savedEmployee) {
                            const empId = JSON.parse(savedEmployee).id;
                            shift = response.data.find(s => s.employeeId === empId);
                        }

                        // Fallback to the active shift even if no saved employee (station sync)
                        if (!shift) shift = response.data[0];

                        const employeeData = {
                            id: shift.employeeId,
                            name: shift.employee?.name || 'Unknown'
                        };

                        setEmployee(employeeData);
                        setActiveShift(shift);
                        sessionStorage.setItem('employee', JSON.stringify(employeeData));
                        sessionStorage.setItem('activeShift', JSON.stringify(shift));
                        console.log("Restored active session for:", employeeData.name);
                    }
                } catch (err) {
                    console.error("Error checking active shift status:", err);
                } finally {
                    setCheckingShift(false);
                }
            }
        };

        checkActiveShift();
    }, [user, activeShift, isShiftsEnabled]);

    // Auto-close shift monitoring (run more often and even if not logged in to clean up)
    useEffect(() => {
        const checkAutoClose = async () => {
            if (!isShiftsEnabled || !user) return; // Need auth to call this
            try {
                const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/shifts/check-auto-close`);
                const closedShifts = response.data.closedShifts || [];

                if (employee && activeShift) {
                    const myShiftClosed = closedShifts.find(s => s.employeeId === employee.id);
                    if (myShiftClosed) {
                        setShiftAutoClosed(true);
                        setActiveShift(null);
                        sessionStorage.removeItem('activeShift');
                    }
                }
            } catch (error) {
                console.error('Error checking auto-close:', error);
            }
        };

        // Check every 5 minutes
        const interval = setInterval(checkAutoClose, 300000);
        checkAutoClose();

        return () => clearInterval(interval);
    }, [user, employee, activeShift, isShiftsEnabled]);

    const login = async (username, password) => {
        try {
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/auth/login`, { username, password });
            const { token, role, username: userUsername, branch } = response.data;

            const userData = { username: userUsername, role, branch };
            setUser(userData);
            sessionStorage.setItem('token', token);
            sessionStorage.setItem('user', JSON.stringify(userData));
            // Otro usuario en el mismo equipo: nunca se retoma la sesión guardada de antes.
            olvidarSesion();
            recordarSesion(token, userData);
            axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
            return true;
        } catch (error) {
            console.error("Login failed", error);
            return false;
        }
    };

    const selectEmployee = async (employeeId, employeeName) => {
        try {
            // Try to start shift
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/shifts/start`, parseInt(employeeId), {
                headers: { 'Content-Type': 'application/json' }
            });

            const employeeData = { id: employeeId, name: employeeName };
            setEmployee(employeeData);
            setActiveShift(response.data);
            sessionStorage.setItem('employee', JSON.stringify(employeeData));
            sessionStorage.setItem('activeShift', JSON.stringify(response.data));
            return true;
        } catch (error) {
            // If shift already active (400), fetch it
            if (error.response && error.response.status === 400) {
                try {
                    const activeResponse = await axios.get(`${import.meta.env.VITE_API_URL}/api/shifts/active/${employeeId}`);
                    const employeeData = { id: employeeId, name: employeeName };
                    setEmployee(employeeData);
                    setActiveShift(activeResponse.data);
                    sessionStorage.setItem('employee', JSON.stringify(employeeData));
                    sessionStorage.setItem('activeShift', JSON.stringify(activeResponse.data));
                    return true;
                } catch (fetchError) {
                    console.error("Failed to fetch active shift", fetchError);
                    return false;
                }
            }
            console.error("Failed to start shift", error);
            return false;
        }
    };

    const endShift = async () => {
        if (!employee) return false;

        try {
            const response = await axios.post(`${import.meta.env.VITE_API_URL}/api/shifts/end`, parseInt(employee.id), {
                headers: { 'Content-Type': 'application/json' }
            });

            setEmployee(null);
            setActiveShift(null);
            sessionStorage.removeItem('employee');
            sessionStorage.removeItem('activeShift');
            return response.data;
        } catch (error) {
            // If shift not found (404), clear local state anyway to avoid getting stuck
            if (error.response && error.response.status === 404) {
                console.warn("Shift not found on server, clearing local state.");
                setEmployee(null);
                setActiveShift(null);
                sessionStorage.removeItem('employee');
                sessionStorage.removeItem('activeShift');
                return null; // Return null to indicate no report generated
            }

            if (error.response && error.response.status === 400 && error.response.data) {
                throw new Error(error.response.data);
            }

            console.error("Failed to end shift", error.response ? error.response.data : error);
            return false;
        }
    };

    const logout = async () => {
        // Antes de borrar el token: este dispositivo deja de recibir las push del Admin.
        if (user?.role === 'Admin') await olvidarPush();
        setUser(null);
        setEmployee(null);
        setActiveShift(null);
        sessionStorage.removeItem('token');
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('employee');
        sessionStorage.removeItem('activeShift');
        olvidarSesion();
        delete axios.defaults.headers.common['Authorization'];
    };

    return (
        <AuthContext.Provider value={{
            user,
            employee,
            activeShift,
            login,
            logout,
            selectEmployee,
            endShift,
            loading,
            checkingShift,
            shiftAutoClosed,
            setShiftAutoClosed,
            isShiftsEnabled,
            setIsShiftsEnabled
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
