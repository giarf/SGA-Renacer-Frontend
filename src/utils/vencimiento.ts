/** Valor de un input datetime-local (hora del equipo) a ISO UTC; vacío es sin vencimiento. */
export const vencimientoAIso = (local: string) => local ? new Date(local).toISOString() : null;

/** Revisa un input datetime-local antes de convertirlo. Una fecha a medio llenar llega vacía, pero no es "sin vencimiento". */
export const errorVencimiento = (local: string, incompleta: boolean) => {
    if (incompleta) return 'Completa la fecha y la hora del vencimiento, o bórralas para dejarlo sin vencimiento.';
    if (!local) return '';
    const fecha = new Date(local);
    if (!/^\d{4}-/.test(local) || Number.isNaN(fecha.getTime())) return 'La fecha de vencimiento no es válida. Revisa el año.';
    return fecha <= new Date() ? 'El vencimiento debe ser una fecha y hora futura.' : '';
};

/** Fecha ISO UTC al formato de un input datetime-local, en la hora del equipo. */
export const vencimientoALocal = (iso: string | null) => {
    if (!iso) return '';
    const f = new Date(iso);
    const dos = (n: number) => String(n).padStart(2, '0');
    return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}T${dos(f.getHours())}:${dos(f.getMinutes())}`;
};
