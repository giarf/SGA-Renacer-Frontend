const ESTILOS = `
@page { margin: 12mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 10pt/1.35 system-ui, -apple-system, "Segoe UI", sans-serif; }
h1 { margin: 0 0 2px; font-size: 14pt; }
p { margin: 0 0 10px; color: #555; font-size: 9pt; }
table { width: 100%; border-collapse: collapse; }
thead { display: table-header-group; }
tr { break-inside: avoid; }
th, td { padding: 4px 6px; border: 1px solid #c9ced9; text-align: left; vertical-align: top; }
th { background: #f1f1f5; font-size: 8.5pt; font-weight: 600; }
a { color: inherit; text-decoration: none; }
ul { margin: 0; padding-left: 14px; }
`;

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const textoControl = (control: Control) => {
    if (control instanceof HTMLSelectElement) return control.value ? control.selectedOptions[0]?.text ?? '' : '';
    if (control instanceof HTMLInputElement && (control.type === 'checkbox' || control.type === 'radio')) return control.checked ? '☑' : '☐';
    return control.value;
};

/** Imprime solo las filas que la tabla está mostrando. Las columnas con `th.no-print` se omiten. */
export function imprimirTabla(tabla: HTMLTableElement, titulo: string, detalle: string) {
    const copia = tabla.cloneNode(true) as HTMLTableElement;

    // Los valores actuales de los controles no se copian al clonar.
    const originales = tabla.querySelectorAll<Control>('input, select, textarea');
    copia.querySelectorAll<Control>('input, select, textarea').forEach((control, i) => {
        control.replaceWith(originales[i] ? textoControl(originales[i]) : '');
    });
    copia.querySelectorAll('[data-print]').forEach(el => el.replaceWith(el.getAttribute('data-print') ?? ''));

    const encabezado = copia.tHead?.rows[copia.tHead.rows.length - 1];
    const omitidas = encabezado ? [...encabezado.cells].flatMap((celda, i) => celda.classList.contains('no-print') ? [i] : []) : [];
    for (const fila of [...copia.rows]) {
        if (fila.cells.length !== encabezado?.cells.length) continue;
        for (const i of [...omitidas].reverse()) fila.cells[i]?.remove();
    }

    copia.querySelectorAll('.no-print, .sr-only, svg, img').forEach(el => el.remove());
    copia.querySelectorAll('button').forEach(boton => {
        const texto = boton.textContent?.trim();
        if (!texto || /\bbtn/.test(boton.className)) boton.remove();
        else boton.replaceWith(texto);
    });

    document.querySelectorAll('iframe[data-imprimir-tabla]').forEach(el => el.remove());
    const frame = document.createElement('iframe');
    frame.dataset.imprimirTabla = '';
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.append(frame);
    const ventana = frame.contentWindow;
    const doc = frame.contentDocument;
    if (!ventana || !doc) return frame.remove();

    doc.title = titulo;
    const estilos = doc.createElement('style');
    estilos.textContent = ESTILOS;
    const h1 = doc.createElement('h1');
    h1.textContent = titulo;
    const p = doc.createElement('p');
    p.textContent = detalle;
    doc.head.append(estilos);
    doc.body.append(h1, p, doc.importNode(copia, true));

    ventana.addEventListener('afterprint', () => frame.remove());
    ventana.focus();
    ventana.print();
}
