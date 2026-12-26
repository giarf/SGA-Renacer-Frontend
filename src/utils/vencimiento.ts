/** Valor de un input datetime-local (hora del equipo) a ISO UTC; vacío es sin vencimiento. */
export const vencimientoAIso = (local: string) => local ? new Date(local).toISOString() : null;

/** Fecha ISO UTC al formato de un input datetime-local, en la hora del equipo. */
export const vencimientoALocal = (iso: string | null) => {
    if (!iso) return '';
    const f = new Date(iso);
    const dos = (n: number) => String(n).padStart(2, '0');
    return `${f.getFullYear()}-${dos(f.getMonth() + 1)}-${dos(f.getDate())}T${dos(f.getHours())}:${dos(f.getMinutes())}`;
};
