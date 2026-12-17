// Fechas de calendario ("yyyy-MM-dd") para inputs type="date".
//
// No usar new Date().toISOString().split('T')[0]: da el día en UTC, y en
// Argentina desde las 21 h ya es el día siguiente.

const dosDigitos = (n) => String(n).padStart(2, '0');

const aTexto = (d) => `${d.getFullYear()}-${dosDigitos(d.getMonth() + 1)}-${dosDigitos(d.getDate())}`;

/** Hoy, en la hora local del navegador. */
export const hoy = () => aTexto(new Date());

/** El día de una fecha del server ("2026-12-16", "2026-12-16T00:00:00"). */
export const dia = (valor) => (valor ? String(valor).slice(0, 10) : hoy());

/** Día local de un instante del server ("2026-12-17T00:30:00Z" → "2026-12-16" en Argentina). */
export const diaLocal = (instante) => aTexto(new Date(instante));

/** "yyyy-MM-dd" + n días, sin pasar por UTC. */
export const sumarDias = (fecha, n) => {
    const [a, m, d] = fecha.split('-').map(Number);
    return aTexto(new Date(a, m - 1, d + n));
};
