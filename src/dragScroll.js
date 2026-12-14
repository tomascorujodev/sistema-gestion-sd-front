// Arrastrar con el mouse para desplazar las tablas que no entran a lo ancho.
// Un solo listener en el documento: vale para todas las tablas, también las
// que se agreguen después. En pantallas táctiles el dedo ya desplaza solo.

const UMBRAL = 5; // px que hay que mover antes de que cuente como arrastre
const INTERACTIVOS = 'input, select, textarea, button, a, label, [contenteditable="true"], [data-no-drag]';

/** Contenedor con scroll horizontal que tiene una tabla adentro, o null. */
function contenedorDesplazable(desde) {
    for (let el = desde; el && el !== document.body; el = el.parentElement) {
        if (el.scrollWidth <= el.clientWidth + 1) continue;
        const { overflowX } = getComputedStyle(el);
        if ((overflowX === 'auto' || overflowX === 'scroll') && el.querySelector('table')) return el;
    }
    return null;
}

export function activarArrastreDeTablas() {
    let arrastre = null; // { el, x, scrollLeft, movio }

    // Cursor de "mano" solo donde se puede arrastrar.
    document.addEventListener('mouseover', (e) => {
        if (arrastre) return;
        const el = contenedorDesplazable(e.target);
        document.querySelectorAll('.drag-scroll').forEach(c => { if (c !== el) c.classList.remove('drag-scroll'); });
        if (el) el.classList.add('drag-scroll');
    });

    document.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        if (e.target.closest(INTERACTIVOS)) return;
        const el = contenedorDesplazable(e.target);
        if (!el) return;
        arrastre = { el, x: e.clientX, scrollLeft: el.scrollLeft, movio: false };
    });

    document.addEventListener('pointermove', (e) => {
        if (!arrastre) return;
        const dx = e.clientX - arrastre.x;
        if (!arrastre.movio && Math.abs(dx) < UMBRAL) return;
        if (!arrastre.movio) {
            arrastre.movio = true;
            arrastre.el.classList.add('drag-scroll--activo');
            window.getSelection()?.removeAllRanges();
        }
        arrastre.el.scrollLeft = arrastre.scrollLeft - dx;
        e.preventDefault();
    });

    const terminar = () => {
        if (!arrastre) return;
        const { el, movio } = arrastre;
        el.classList.remove('drag-scroll--activo');
        arrastre = null;
        // Si hubo arrastre, el click que sigue no tiene que activar nada.
        if (movio) {
            const anular = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
            window.addEventListener('click', anular, { capture: true, once: true });
            setTimeout(() => window.removeEventListener('click', anular, { capture: true }), 0);
        }
    };
    document.addEventListener('pointerup', terminar);
    document.addEventListener('pointercancel', terminar);
}
