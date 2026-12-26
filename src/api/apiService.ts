import { authService } from '../auth/authService';
import type { AnclaTarea, DestinoTarea, DetalleTarea, EdicionTarea, EstadoTarea, FiltrosTareas, NuevaTarea, NuevoResponsable, ResponsableTarea, Tarea, TipoVinculoTarea } from '../types';
import type { AjusteIngresoPayload,
    Acceso,
    MisAccesos,
    TipoAcceso,
    Campana,
    CrearCampana,
    DetalleCampana,
    EstadoCampana,
    ValorCampana,
    TipoColumnaCampana,
    OpcionCampana,
    GuardarValorCampana,
    VinculoApoderado,
    HuellaRegistrada,
    AsistenciaPorHuella,
    PersonaIdentificada,
    EventoAsistencia,
    DetalleAsistencia,
    TipoColumnaAsistencia,
    ValorAsistencia,
    EntidadResumen,
    RegistroPersonaPayload,
    RegistrarInstitucionPayload,
    ActualizarEntidadPayload,
    RegistrarPersonaPayload,
    DonacionPayload,
    CatalogoItem,
    BusquedaCodigoBarras,
    DonacionBienesPayload,
    RegistrarCatalogoPayload,
    ActualizarCatalogoPayload,
    Cuenta,
    CuentaPayload,
    CuentaMovimientosResponse,
    Familia,
    ActualizarIngresoPayload,
    CrearFamiliaPayload,
    FamiliaDePersona,
    BeneficiarioFamilia,
    Etiqueta,
    EgresoFiltros,
    EgresoPayload,
    EgresoRecurso,
    IngresoDetalleResponse,
    SolicitudPayload,
    SolicitudRegistrada,
    EntregarSolicitudPayload,
    RolPersona,
    IngresoResumen,
    CompraIngresoPayload,
    CompraBoletaMetadata,
    CompraResumen,
    Region,
    Comuna
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'https://api.familiarenacer.cl/api';
export const API_ORIGIN = API_BASE_URL.replace(/\/api\/?$/, '');

export class ApiError extends Error {
    readonly status: number;
    readonly codigo?: string;
    constructor(message: string, status: number, codigo?: string) { super(message); this.status = status; this.codigo = codigo; }
}

const buildErrorMessage = (data: any, fallback: string) => {
    if (!data) return fallback;
    if (typeof data === 'string') return data || fallback;
    return data?.mensaje || data?.error || fallback;
};

const withToken = (init?: RequestInit): RequestInit => {
    const headers = new Headers(init?.headers);
    const token = authService.accessToken;
    if (token && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`);
    return { ...init, headers };
};

/** Toda llamada a la API lleva el token de Authentik; si la API responde 401, renueva una vez y reintenta. */
export const requestJson = async <T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> => {
    const inicial = withToken(init);
    let response = await fetch(input, inicial);
    if (response.status === 401 && authService.accessToken && !new Headers(inicial.headers).has('Authorization')) {
        // La sesión puede terminar de cargarse mientras responde una petición inicial sin token.
        response = await fetch(input, withToken(init));
    }
    if (response.status === 401 && authService.state.user) {
        const renewed = await authService.renew();
        if (renewed) response = await fetch(input, withToken(init));
        if (response.status === 401) {
            void authService.expireSession();
            throw new ApiError('Tu sesión venció. Volviendo a iniciar sesión...', 401);
        }
    }
    const raw = await response.text();
    let data: any = null;

    if (raw) {
        try {
            data = JSON.parse(raw);
        } catch {
            data = raw;
        }
    }

    if (!response.ok) {
        throw new ApiError(buildErrorMessage(data, response.statusText || 'Error al comunicarse con la API'), response.status, typeof data?.codigo === 'string' ? data.codigo : undefined);
    }

    return data as T;
};

const normalizeRut = (value?: string | null, fallbackPrefix = 'SIN-RUT', id?: number) => {
    const rut = value || undefined;
    if (rut) return rut;
    return id ? `${fallbackPrefix}-${id}` : fallbackPrefix;
};

const buildNombreCompleto = (nombres?: string | null, apellidos?: string | null, fallback = 'Sin nombre') => {
    const full = `${nombres ?? ''} ${apellidos ?? ''}`.trim();
    return full || fallback;
};

const buildAssetUrl = (value?: string | null) => {
    if (!value) return undefined;
    if (/^https?:\/\//i.test(value)) return value;
    return `${API_ORIGIN}${value.startsWith('/') ? value : `/${value}`}`;
};

const mapPersona = (persona: any): EntidadResumen => {
    const rut = normalizeRut(persona?.rut ?? persona?.identificador, 'PERSONA', persona?.id);
    const nombreCompleto = persona?.nombreCompleto ?? buildNombreCompleto(persona?.nombres, persona?.apellidos, rut);
    return {
        id: persona?.id ?? 0,
        tipoEntidad: 'PersonaNatural',
        tipo: 'PERSONA',
        identificador: rut,
        rut,
        nombreCompleto,
        nombres: persona?.nombres ?? undefined,
        apellidos: persona?.apellidos ?? undefined,
        correo: persona?.correo ?? persona?.email ?? undefined,
        email: persona?.correo ?? persona?.email ?? undefined,
        telefono: persona?.telefono ?? undefined,
        direccion: persona?.direccion ?? undefined,
        comuna: persona?.comuna ?? undefined,
        region: persona?.region ?? undefined,
        genero: persona?.genero ?? undefined,
        ocupacion: persona?.ocupacion ?? undefined,
        fechaNacimiento: persona?.fechaNacimiento ?? undefined,
        redSocial: persona?.redSocial ?? undefined,
        gestorId: persona?.gestorId ?? undefined,
        gestorNombre: persona?.gestorNombre ?? undefined,
        gestorRut: persona?.gestorRut ?? undefined,
        anotaciones: persona?.anotaciones ?? undefined,
        sector: persona?.sector ?? undefined,
        fotoUrl: buildAssetUrl(persona?.fotoUrl ?? persona?.foto_url),
        etiquetas: Array.isArray(persona?.etiquetas) ? persona.etiquetas : undefined
    };
};

const mapInstitucion = (inst: any): EntidadResumen => {
    const rut = normalizeRut(inst?.rut ?? inst?.identificador, 'INST', inst?.id);
    return {
        id: inst?.id ?? 0,
        tipoEntidad: 'Institucion',
        tipo: 'INSTITUCION',
        identificador: rut,
        rut,
        nombreCompleto: inst?.nombreFantasia ?? inst?.nombre ?? inst?.razonSocial ?? `Institución ${inst?.id ?? ''}`.trim(),
        razonSocial: inst?.razonSocial ?? undefined,
        nombreFantasia: inst?.nombreFantasia ?? inst?.nombre ?? undefined,
        correo: inst?.correo ?? inst?.email ?? undefined,
        email: inst?.correo ?? inst?.email ?? undefined,
        telefono: inst?.telefono ?? undefined,
        direccion: inst?.direccion ?? undefined,
        comuna: inst?.comuna ?? undefined,
        region: inst?.region ?? undefined,
        redSocial: inst?.redSocial ?? undefined,
        gestorId: inst?.gestorId ?? undefined,
        anotaciones: inst?.anotaciones ?? undefined,
        sector: inst?.sector ?? undefined,
        subtipoInstitucion: inst?.subtipoInstitucion ?? undefined,
        rubro: inst?.rubro ?? undefined,
        etiquetas: Array.isArray(inst?.etiquetas) ? inst.etiquetas : undefined
    };
};

const mapFamilia = (raw: any): Familia => ({
    id: toNumber(raw?.id, 0),
    nombreFamilia: raw?.nombreFamilia ?? raw?.nombre_familia ?? '',
    puntosVulnerabilidad: toNumber(raw?.puntosVulnerabilidad ?? raw?.puntos_vulnerabilidad, 0),
    jefeHogarId: toNumber(raw?.jefeHogarId ?? raw?.jefe_hogar_id, 0),
    jefeHogarNombre: raw?.jefeHogarNombre ?? raw?.jefe_hogar_nombre ?? undefined,
    justificacionVulnerabilidad: raw?.justificacionVulnerabilidad ?? raw?.justificacion_vulnerabilidad ?? undefined
});

const mapBeneficiarioFamilia = (raw: any): BeneficiarioFamilia => ({
    id: toNumber(raw?.id ?? raw?.personaId ?? raw?.persona_id, 0),
    personaId: toNumber(raw?.personaId ?? raw?.persona_id ?? raw?.id, 0),
    nombres: raw?.nombres ?? '',
    apellidos: raw?.apellidos ?? undefined,
    rut: raw?.rut ?? undefined,
    correo: raw?.correo ?? raw?.email ?? undefined,
    telefono: raw?.telefono ?? undefined,
    fotoUrl: buildAssetUrl(raw?.fotoUrl ?? raw?.foto_url),
    rolFamiliar: raw?.rolFamiliar ?? raw?.rol_familiar ?? undefined,
    observaciones: raw?.observaciones ?? undefined
});

const mapEntidadGenerica = (data: any): EntidadResumen => {
    const rawTipo = data?.tipoEntidad ?? data?.tipo;
    const normalizedTipo = typeof rawTipo === 'string' ? rawTipo.toLowerCase() : '';
    if (normalizedTipo.includes('inst')) {
        return mapInstitucion(data);
    }
    return mapPersona(data);
};

const toNumber = (value: any, fallback = 0) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
};

const normalizeEgresoTipo = (value: string | undefined) => {
    if (!value) return 'Ayuda Social';
    const normalized = value.trim().toLowerCase();
    if (normalized === 'ayudasocial' || normalized === 'ayuda social') return 'Ayuda Social';
    if (normalized === 'consumointerno' || normalized === 'consumo interno') return 'Consumo Interno';
    if (normalized === 'ajuste') return 'Ajuste';
    return value;
};

const mapEgreso = (raw: any): EgresoRecurso => {
    const root = raw?.egreso ?? raw ?? {};
    const detallesRaw = raw?.detalleEgresoRecurso ?? raw?.detalle_egreso_recurso ?? raw?.detalles ?? [];
    const pecuniarioRaw = raw?.egresoPecuniario ?? raw?.egreso_pecuniario ?? raw?.pecuniario ?? null;

    const id = toNumber(root?.id ?? raw?.id);

    return {
        id,
        createdAt: root?.createdAt ?? root?.created_at ?? raw?.createdAt ?? raw?.created_at ?? undefined,
        fecha: root?.fecha ?? raw?.fecha ?? '',
        tipoEgreso: normalizeEgresoTipo(root?.tipoEgreso ?? root?.tipo_egreso ?? raw?.tipoEgreso ?? raw?.tipo_egreso ?? ''),
        montoTotal: toNumber(root?.montoTotal ?? root?.monto_total ?? raw?.montoTotal ?? raw?.monto_total, 0),
        responsableInternoId: toNumber(root?.responsableInternoId ?? root?.responsable_interno_id ?? raw?.responsableInternoId ?? raw?.responsable_interno_id, 0),
        anotaciones: root?.anotaciones ?? raw?.anotaciones ?? undefined,
        destinoEntidadId: toNumber(root?.destinoEntidadId ?? root?.destino_entidad_id ?? raw?.destinoEntidadId ?? raw?.destino_entidad_id, 0),
        propositoEspecifico: root?.propositoEspecifico ?? root?.proposito_especifico ?? raw?.propositoEspecifico ?? raw?.proposito_especifico ?? undefined,
        estado: root?.estado ?? raw?.estado ?? undefined,
        egresoPecuniario: pecuniarioRaw
            ? {
                cuentaOrigenId: toNumber(pecuniarioRaw?.cuentaOrigenId ?? pecuniarioRaw?.cuenta_origen_id, 0),
                metodoTransferencia: pecuniarioRaw?.metodoTransferencia ?? pecuniarioRaw?.metodo_transferencia ?? ''
            }
            : null,
        detalleEgresoRecurso: Array.isArray(detallesRaw)
            ? detallesRaw.map((detalle: any) => ({
                itemCatalogoId: toNumber(detalle?.itemCatalogoId ?? detalle?.item_catalogo_id, 0),
                cantidad: toNumber(detalle?.cantidad, 0),
                precioUnitarioPpp: detalle?.precioUnitarioPpp ?? detalle?.precio_unitario_ppp ?? undefined
            }))
            : []
    };
};

const mapCompraResumen = (raw: any): CompraResumen => {
    const root = raw?.ingreso ?? raw ?? {};
    const numeroDocumento =
        raw?.numeroFacturaBoleta ??
        raw?.numero_factura_boleta ??
        raw?.numeroFactura ??
        raw?.numero_factura ??
        raw?.numeroBoleta ??
        raw?.numero_boleta ??
        raw?.compra?.numeroFacturaBoleta ??
        raw?.compra?.numero_factura_boleta ??
        raw?.nombreArchivo ??
        raw?.nombre_archivo ??
        raw?.factura ??
        undefined;
    return {
        idIngreso: toNumber(raw?.idIngreso ?? raw?.id_ingreso ?? raw?.boleta_compra_id ?? root?.id ?? raw?.id, 0),
        fecha: root?.fecha ?? raw?.fecha ?? '',
        montoTotal: toNumber(root?.montoTotal ?? root?.monto_total ?? raw?.montoTotal ?? raw?.monto_total, 0),
        estado: root?.estado ?? raw?.estado ?? undefined,
        descripcion: raw?.descripcion ?? root?.anotaciones ?? undefined,
        numeroFacturaBoleta: numeroDocumento,
        tieneBoleta: Boolean(raw?.tieneBoleta ?? raw?.tiene_boleta ?? false),
        boletaEndpoint: raw?.boletaEndpoint ?? raw?.boleta_endpoint ?? undefined,
        boletaDownloadEndpoint: raw?.boletaDownloadEndpoint ?? raw?.boleta_download_endpoint ?? undefined
    };
};

const mapCompraBoletaMetadata = (raw: any, fallbackIngresoId = 0): CompraBoletaMetadata => ({
    idIngreso: toNumber(raw?.idIngreso ?? raw?.id_ingreso ?? raw?.boletaCompraId ?? raw?.boleta_compra_id, fallbackIngresoId),
    tieneBoleta: Boolean(raw?.tieneBoleta ?? raw?.tiene_boleta ?? false),
    nombre: raw?.nombre ?? raw?.nombreArchivo ?? raw?.fileName ?? raw?.filename ?? undefined,
    path: raw?.path ?? raw?.archivo ?? undefined,
    boletaEndpoint: raw?.boletaEndpoint ?? raw?.boleta_endpoint ?? undefined,
    downloadEndpoint: raw?.downloadEndpoint ?? raw?.download_endpoint ?? undefined,
    boletaDownloadEndpoint: raw?.boletaDownloadEndpoint ?? raw?.boleta_download_endpoint ?? undefined
});

const mapDetalleIngreso = (raw: any) => ({
    id: toNumber(raw?.id, 0),
    ingresoId: toNumber(raw?.ingresoId ?? raw?.ingreso_id, 0),
    itemCatalogoId: toNumber(raw?.itemCatalogoId ?? raw?.item_catalogo_id, 0),
    cantidad: toNumber(raw?.cantidad, 0),
    precioUnitarioIngreso: toNumber(raw?.precioUnitarioIngreso ?? raw?.precio_unitario_ingreso, 0)
});

const mapIngresoDetalle = (raw: any): IngresoDetalleResponse => {
    const ingreso = raw?.ingreso ?? {};
    const donacion = raw?.donacion ?? null;
    const compra = raw?.compra ?? null;
    const subvencion = raw?.subvencion ?? null;
    const pecuniario = raw?.pecuniario ?? null;
    return {
        ingreso: {
            id: toNumber(ingreso?.id, 0),
            origenEntidadId: toNumber(ingreso?.origenEntidadId ?? ingreso?.origen_entidad_id, 0),
            responsableInternoId: toNumber(ingreso?.responsableInternoId ?? ingreso?.responsable_interno_id, 0),
            solicitudId: ingreso?.solicitudId ?? ingreso?.solicitud_id ?? undefined,
            fecha: ingreso?.fecha ?? undefined,
            tipoTransaccion: ingreso?.tipoTransaccion ?? ingreso?.tipo_transaccion ?? undefined,
            montoTotal: toNumber(ingreso?.montoTotal ?? ingreso?.monto_total, 0),
            estado: ingreso?.estado ?? undefined,
            anotaciones: ingreso?.anotaciones ?? undefined,
            creadoPorId: ingreso?.creadoPorId ?? ingreso?.creado_por_id ?? undefined
        },
        donacion: donacion ? {
            ingresoId: toNumber(donacion?.ingresoId ?? donacion?.ingreso_id, 0),
            propositoEspecifico: donacion?.propositoEspecifico ?? donacion?.proposito_especifico ?? undefined,
            gestorId: donacion?.gestorId ?? donacion?.gestor_id ?? undefined
        } : null,
        compra: compra ? {
            ingresoId: toNumber(compra?.ingresoId ?? compra?.ingreso_id, 0),
            cuentaOrigenId: toNumber(compra?.cuentaOrigenId ?? compra?.cuenta_origen_id, 0),
            numeroFacturaBoleta: compra?.numeroFacturaBoleta ?? compra?.numero_factura_boleta ?? undefined,
            montoNeto: toNumber(compra?.montoNeto ?? compra?.monto_neto, 0),
            montoIva: toNumber(compra?.montoIva ?? compra?.monto_iva, 0)
        } : null,
        subvencion: subvencion ? {
            ingresoId: toNumber(subvencion?.ingresoId ?? subvencion?.ingreso_id, 0),
            nombreProyecto: subvencion?.nombreProyecto ?? subvencion?.nombre_proyecto ?? undefined,
            fechaRendicionLimite: subvencion?.fechaRendicionLimite ?? subvencion?.fecha_rendicion_limite ?? undefined
        } : null,
        pecuniario: pecuniario ? {
            ingresoId: toNumber(pecuniario?.ingresoId ?? pecuniario?.ingreso_id, 0),
            cuentaDestinoId: toNumber(pecuniario?.cuentaDestinoId ?? pecuniario?.cuenta_destino_id, 0),
            metodoTransferencia: pecuniario?.metodoTransferencia ?? pecuniario?.metodo_transferencia ?? undefined
        } : null,
        detalles: Array.isArray(raw?.detalles) ? raw.detalles.map(mapDetalleIngreso) : []
    };
};

const pruneEmpty = <T extends Record<string, any>>(obj: T): T => {
    const entries = Object.entries(obj).filter(([, value]) => value !== '' && value !== undefined && value !== null);
    return Object.fromEntries(entries) as T;
};

const campoResponsable = (responsable: NuevoResponsable) =>
    responsable === 'nadie' ? { sinResponsable: true } : { responsableId: responsable };

export const apiService = {
    getMisAccesos(): Promise<MisAccesos> {
        return requestJson(`${API_BASE_URL}/accesos/mios`, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    },
    getUsuariosParaCompartir(): Promise<{ id: number; nombre: string }[]> {
        return requestJson(`${API_BASE_URL}/accesos/usuarios`, { cache: 'no-store' });
    },
    getAccesos(tipo: TipoAcceso, recursoId: number | null): Promise<Acceso[]> {
        const query = new URLSearchParams({ tipo, ...(recursoId ? { recursoId: String(recursoId) } : {}) });
        return requestJson(`${API_BASE_URL}/accesos?${query}`, { cache: 'no-store' });
    },
    /** Comparte o, si la persona ya tenía acceso, cambia su vencimiento. */
    guardarAcceso(datos: Pick<Acceso, 'tipo' | 'recursoId' | 'usuarioId' | 'venceEn'>): Promise<Acceso> {
        return requestJson(`${API_BASE_URL}/accesos`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    quitarAcceso(id: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/accesos/${id}`, { method: 'DELETE' });
    },
    /** La API acepta como máximo 100 tareas por solicitud. */
    getTareas(consulta: FiltrosTareas & { estado: string; orden: 'reciente' | 'posicion'; limite: number; offset: number }, signal?: AbortSignal) {
        const parametros = Object.entries(consulta).map(([clave, valor]) => [clave, String(valor)]);
        return requestJson<Tarea[]>(`${API_BASE_URL}/tareas?${new URLSearchParams(parametros)}`, { signal });
    },
    getTarea(id: number) {
        return requestJson<DetalleTarea>(`${API_BASE_URL}/tareas/${id}`);
    },
    getTiposVinculoTarea() {
        return requestJson<TipoVinculoTarea[]>(`${API_BASE_URL}/tareas/tipos`);
    },
    buscarDestinosTarea(tipo: string, q: string, signal?: AbortSignal) {
        return requestJson<DestinoTarea[]>(`${API_BASE_URL}/tareas/destinos?${new URLSearchParams({ tipo, q })}`, { signal });
    },
    getDestinoTarea(id: number) {
        return requestJson<DestinoTarea>(`${API_BASE_URL}/tareas/${id}/destino`);
    },
    getResponsablesTarea() {
        return requestJson<ResponsableTarea[]>(`${API_BASE_URL}/tareas/responsables`);
    },
    crearTarea({ responsable, ...datos }: NuevaTarea) {
        return requestJson<Tarea>(`${API_BASE_URL}/tareas`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...datos, ...campoResponsable(responsable) }) });
    },
    asignarTarea(tarea: Tarea, responsable: NuevoResponsable) {
        return requestJson<Tarea>(`${API_BASE_URL}/tareas/${tarea.id}/responsable`, {
            method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...campoResponsable(responsable), version: tarea.version })
        });
    },
    eliminarTarea(id: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/tareas/${id}`, { method: 'DELETE' });
    },
    editarTarea(tarea: Tarea, datos: EdicionTarea) {
        return requestJson<Tarea>(`${API_BASE_URL}/tareas/${tarea.id}`, {
            method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ ...datos, version: tarea.version })
        });
    },
    /** Cambia el estado o solo el orden; sin ancla, la tarea queda arriba de la columna. */
    moverTarea(tarea: Tarea, estado: EstadoTarea, ancla: AnclaTarea = { antesDe: null, despuesDe: null }) {
        return requestJson<Tarea>(`${API_BASE_URL}/tareas/${tarea.id}/mover`, {
            method: 'PUT', headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ estado, version: tarea.version, antesDe: ancla.antesDe, despuesDe: ancla.despuesDe })
        });
    },
    iniciarTemporizadorTarea(id: number) {
        return requestJson<Tarea>(`${API_BASE_URL}/tareas/${id}/temporizador/iniciar`, { method: 'POST' });
    },
    detenerTemporizadorTarea(id: number) {
        return requestJson<Tarea>(`${API_BASE_URL}/tareas/${id}/temporizador/detener`, { method: 'POST' });
    },
    getCampanas(): Promise<Campana[]> {
        return requestJson(`${API_BASE_URL}/campanas`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    },
    configurarMensajeCampana(id: number, columnaId: number, datos: { mensaje: string; destinatario: 'beneficiario' | 'colaborador'; version: number }): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/columnas/${columnaId}/mensaje`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    getCampana(id: number): Promise<DetalleCampana> {
        return requestJson(`${API_BASE_URL}/campanas/${id}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    },
    crearCampana(datos: CrearCampana): Promise<{ id: number }> {
        return requestJson(`${API_BASE_URL}/campanas`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    cambiarEstadoCampana(id: number, estado: EstadoCampana, version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/estado`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ estado, version }) });
    },
    configurarUsaPadrinosCampana(id: number, usaPadrinos: boolean, version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/usa-padrinos`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ usaPadrinos, version }) });
    },
    agregarParticipanteCampana(id: number, beneficiarioId: number): Promise<{ id: number }> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/participantes`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ beneficiarioId }) });
    },
    asignarPadrino(id: number, participanteId: number, padrinoId: number | null, version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/participantes/${participanteId}/padrino`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ padrinoId, version }) });
    },
    agregarPadrinoCampana(id: number, participanteId: number, padrinoId: number, version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/participantes/${participanteId}/padrinos`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ padrinoId, version }) });
    },
    quitarPadrinoCampana(id: number, participanteId: number, padrinoId: number, version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/participantes/${participanteId}/padrinos/${padrinoId}?version=${version}`, { method: 'DELETE' });
    },
    quitarParticipanteCampana(id: number, participanteId: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/participantes/${participanteId}`, { method: 'DELETE' });
    },
    crearColumnaCampana(id: number, datos: { nombre: string; tipo: TipoColumnaCampana; campo?: string; opciones?: OpcionCampana[]; porPadrino?: boolean }): Promise<{ id: number }> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/columnas`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    configurarOpcionesCampana(id: number, columnaId: number, opciones: OpcionCampana[], version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/columnas/${columnaId}/opciones`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ opciones, version }) });
    },
    configurarPorPadrinoCampana(id: number, columnaId: number, porPadrino: boolean, version: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/columnas/${columnaId}/por-padrino`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ porPadrino, version }) });
    },
    ordenarColumnasCampana(id: number, columnas: number[]): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/orden-columnas`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ columnas }) });
    },
    eliminarColumnaCampana(id: number, columnaId: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/columnas/${columnaId}`, { method: 'DELETE' });
    },
    guardarValorCampana(id: number, participanteId: number, columnaId: number, dato: GuardarValorCampana): Promise<ValorCampana> {
        return requestJson(`${API_BASE_URL}/campanas/${id}/participantes/${participanteId}/valores/${columnaId}`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(dato) });
    },
    getEventosAsistencia(): Promise<EventoAsistencia[]> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    },
    crearEventoAsistencia(datos: Pick<EventoAsistencia, 'nombre' | 'fecha' | 'descripcion'>): Promise<{ id: number }> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    eliminarEventoAsistencia(id: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${id}`, { method: 'DELETE' });
    },
    getAsistencia(id: number): Promise<DetalleAsistencia> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${id}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    },
    agregarAsistente(eventoId: number, personaId: number): Promise<{ id: number; creada: boolean }> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${eventoId}/personas`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ personaId }) });
    },
    quitarAsistente(eventoId: number, asistenciaId: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${eventoId}/personas/${asistenciaId}`, { method: 'DELETE' });
    },
    crearColumnaAsistencia(eventoId: number, datos: { nombre: string; tipo: TipoColumnaAsistencia }): Promise<{ id: number }> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${eventoId}/columnas`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    eliminarColumnaAsistencia(eventoId: number, columnaId: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${eventoId}/columnas/${columnaId}`, { method: 'DELETE' });
    },
    guardarValorAsistencia(eventoId: number, asistenciaId: number, columnaId: number, dato: ValorAsistencia): Promise<ValorAsistencia> {
        return requestJson(`${API_BASE_URL}/asistencia/eventos/${eventoId}/personas/${asistenciaId}/valores/${columnaId}`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(dato) });
    },
    async getEntidades(tipo?: string): Promise<EntidadResumen[]> {
        const url = new URL(`${API_BASE_URL}/entidades`);
        if (tipo) {
            // Backend entity types are 'Institucion' and 'PersonaNatural'.
            // User said "Institucion" in curl example: ?tipo=Institucion
            url.searchParams.append('tipo', tipo);
        }

        const data = await requestJson<any[]>(url.toString());
        return data.map(mapEntidadGenerica);
    },

    async getPersonas(): Promise<EntidadResumen[]> {
        const personas = await requestJson<any[]>(`${API_BASE_URL}/personas`);
        return personas.map(mapPersona);
    },

    async getInstituciones(): Promise<EntidadResumen[]> {
        const instituciones = await requestJson<any[]>(`${API_BASE_URL}/instituciones`);
        return instituciones.map(mapInstitucion);
    },

    async registrarPersona(datos: RegistroPersonaPayload): Promise<number> {
        const body = pruneEmpty({ ...datos });
        const result = await requestJson<any>(`${API_BASE_URL}/personas`, {
            method: 'POST',
            // Use text/plain to avoid CORS preflight (OPTIONS 405) while backend still accepts JSON body
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(body)
        });

        if (typeof result === 'number') {
            return result;
        }

        if (result && typeof result === 'object' && 'id' in result) {
            return result.id;
        }

        // Fallback: Search by RUT to get the ID
        const personas = await this.buscarEntidades(datos.rut);
        const persona = personas.find(p => p.identificador === datos.rut); // Exact match

        if (persona) {
            return persona.id;
        }

        // Final fallback if not found immediately (maybe async eventual consistency?)
        // Throw error or return 0? Throwing allows catching in UI.
        throw new Error("Persona registrada pero no se pudo obtener el ID automáticamente. Por favor búsquela nuevamente.");
    },



    async registrarDonacion(datos: DonacionPayload): Promise<void> {
        await requestJson(`${API_BASE_URL}/ingresos/donacion`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
    },

    async buscarEntidades(query: string, tipo?: 'PersonaNatural' | 'Institucion'): Promise<EntidadResumen[]> {
        const url = new URL(`${API_BASE_URL}/entidades`);
        url.searchParams.append('q', query);
        if (tipo) url.searchParams.set('tipo', tipo);

        const data = await requestJson<any[]>(url.toString());
        return data.map(mapEntidadGenerica);
    },

    async buscarCatalogo(query: string): Promise<CatalogoItem[]> {
        const url = new URL(`${API_BASE_URL}/catalogo/buscar`);
        url.searchParams.append('q', query);

        return await requestJson<CatalogoItem[]>(url.toString());
    },

    /**
     * Busca un código de barras en el catálogo local y, si no está, en Open Food Facts.
     * 404 se devuelve como `fuente: 'no-encontrado'` (carga manual); 400 lanza ApiError con status 400.
     */
    async buscarPorCodigoBarras(codigo: string): Promise<BusquedaCodigoBarras> {
        try {
            const data = await requestJson<any>(`${API_BASE_URL}/catalogo/codigo/${encodeURIComponent(codigo)}`);
            if (data?.fuente === 'catalogo' && data.item) return { fuente: 'catalogo', item: data.item, sugerencia: null };
            if (data?.fuente === 'openfoodfacts' && data.sugerencia) return { fuente: 'openfoodfacts', item: null, sugerencia: data.sugerencia };
            return { fuente: 'no-encontrado', item: null, sugerencia: null, codigoBarras: codigo };
        } catch (e) {
            if (e instanceof ApiError && e.status === 404) return { fuente: 'no-encontrado', item: null, sugerencia: null, codigoBarras: codigo };
            throw e;
        }
    },

    async registrarDonacionBienes(datos: DonacionBienesPayload): Promise<{ id_ingreso: number }> {
        return await requestJson<{ id_ingreso: number }>(`${API_BASE_URL}/ingresos/donacion-bienes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
    },

    async registrarCompra(datos: CompraIngresoPayload): Promise<{ id_ingreso: number }> {
        return await requestJson<{ id_ingreso: number }>(`${API_BASE_URL}/ingresos/compra`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
    },

    async subirBoletaCompra(boletaCompraId: number, boleta: File): Promise<CompraBoletaMetadata> {
        const formData = new FormData();
        formData.append('boleta_compra_id', String(boletaCompraId));
        formData.append('boletaCompraId', String(boletaCompraId));
        formData.append('boleta', boleta);

        const response = await requestJson<any>(`${API_BASE_URL}/ingresos/compra/boleta`, {
            method: 'POST',
            body: formData
        });
        return mapCompraBoletaMetadata(response, boletaCompraId);
    },

    async getCompras(): Promise<CompraResumen[]> {
        const data = await requestJson<any[]>(`${API_BASE_URL}/ingresos/compras`);
        return Array.isArray(data) ? data.map(mapCompraResumen) : [];
    },

    async getCompraBoleta(ingresoId: number): Promise<CompraBoletaMetadata> {
        const data = await requestJson<any>(`${API_BASE_URL}/ingresos/compra/boleta/${ingresoId}`);
        return mapCompraBoletaMetadata(data, ingresoId);
    },



    /** Alta mínima (nombres, apellidos, teléfono) para cuando la persona buscada no existe. */
    async registrarPersonaRapida(datos: { nombres: string; apellidos: string; telefono: string }): Promise<EntidadResumen> {
        const data = await requestJson<any>(`${API_BASE_URL}/personas/rapida`, {
            method: 'POST',
            // Use text/plain to avoid CORS preflight (OPTIONS 405)
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(datos)
        });
        return mapEntidadGenerica(data);
    },

    async registrarPersonaNueva(datos: RegistrarPersonaPayload, foto?: File): Promise<{ id: number; mensaje?: string }> {
        const body = pruneEmpty({ ...datos });
        if (foto) {
            const formData = new FormData();
            Object.entries(body).forEach(([key, value]) => {
                formData.append(key, String(value));
            });
            formData.append('foto', foto);
            return await requestJson<{ id: number; mensaje?: string }>(`${API_BASE_URL}/personas`, {
                method: 'POST',
                body: formData
            });
        }

        return await requestJson<{ id: number; mensaje?: string }>(`${API_BASE_URL}/personas`, {
            method: 'POST',
            // Use text/plain to avoid CORS preflight (OPTIONS 405)
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(body)
        });
    },

    async actualizarFotoPersona(id: number, foto: File): Promise<{ fotoUrl?: string }> {
        const formData = new FormData();
        formData.append('foto', foto);
        const data = await requestJson<any>(`${API_BASE_URL}/personas/${id}/foto`, {
            method: 'POST',
            body: formData
        });
        return { fotoUrl: buildAssetUrl(data?.fotoUrl ?? data?.foto_url) };
    },

    async eliminarFotoPersona(id: number): Promise<void> {
        await requestJson(`${API_BASE_URL}/personas/${id}/foto`, { method: 'DELETE' });
    },

    async registrarInstitucionNueva(datos: RegistrarInstitucionPayload): Promise<void> {
        const body = pruneEmpty({ ...datos });
        await requestJson(`${API_BASE_URL}/instituciones`, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(body)
        });
    },

    async getPersona(id: number): Promise<EntidadResumen> {
        const persona = await requestJson<any>(`${API_BASE_URL}/personas/${id}`);
        return mapPersona(persona);
    },

    async getInstitucion(id: number): Promise<EntidadResumen> {
        const institucion = await requestJson<any>(`${API_BASE_URL}/instituciones/${id}`);
        return mapInstitucion(institucion);
    },

    async actualizarEntidad(id: number, datos: ActualizarEntidadPayload): Promise<{ mensaje: string }> {
        const endpoint = datos.tipoEntidad === 'Institucion' ? 'instituciones' : 'personas';
        const body = JSON.stringify(pruneEmpty({ ...datos }));
        return await requestJson<{ mensaje: string }>(`${API_BASE_URL}/${endpoint}/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body
        });
    },

    async getCatalogoItems(): Promise<CatalogoItem[]> {
        return await requestJson<CatalogoItem[]>(`${API_BASE_URL}/catalogo`);
    },

    async getIngresos(): Promise<IngresoResumen[]> {
        return await requestJson<IngresoResumen[]>(`${API_BASE_URL}/ingresos`);
    },

    async getIngresoById(id: number): Promise<IngresoDetalleResponse> {
        const data = await requestJson<any>(`${API_BASE_URL}/ingresos/${id}`);
        return mapIngresoDetalle(data);
    },

    async actualizarIngreso(id: number, payload: ActualizarIngresoPayload): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/ingresos/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async getCategorias(): Promise<string[]> {
        return await requestJson<string[]>(`${API_BASE_URL}/catalogo/utilitarios/categorias`);
    },

    async registrarItemCatalogo(datos: RegistrarCatalogoPayload): Promise<{ id: number; mensaje: string }> {
        return await requestJson<{ id: number; mensaje: string }>(`${API_BASE_URL}/catalogo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
    },

    async actualizarItemCatalogo(datos: ActualizarCatalogoPayload): Promise<{ mensaje: string; filasActualizadas: number }> {
        return await requestJson<{ mensaje: string; filasActualizadas: number }>(`${API_BASE_URL}/catalogo/${datos.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(datos)
        });
    },

    async eliminarPersona(id: number): Promise<void> {
        await requestJson(`${API_BASE_URL}/personas/${id}`, {
            method: 'DELETE',
        });
    },

    async eliminarInstitucion(id: number): Promise<void> {
        await requestJson(`${API_BASE_URL}/instituciones/${id}`, {
            method: 'DELETE'
        });
    },

    async getCatalogoUtilitarios(): Promise<{ categorias: string[]; unidades: string[] }> {
        return await requestJson(`${API_BASE_URL}/catalogo/utilitarios`);
    },

    async getCuentas(): Promise<Cuenta[]> {
        return await requestJson<Cuenta[]>(`${API_BASE_URL}/cuentas`);
    },

    async crearCuenta(payload: CuentaPayload): Promise<Cuenta> {
        return await requestJson<Cuenta>(`${API_BASE_URL}/cuentas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async actualizarCuenta(id: number, payload: CuentaPayload): Promise<{ mensaje: string }> {
        return await requestJson<{ mensaje: string }>(`${API_BASE_URL}/cuentas/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async getCuentaMovimientos(id: number): Promise<CuentaMovimientosResponse> {
        return await requestJson<CuentaMovimientosResponse>(`${API_BASE_URL}/cuentas/${id}/movimientos`);
    },

    async getFamilias(): Promise<Familia[]> {
        const data = await requestJson<any[]>(`${API_BASE_URL}/familias`);
        return data.map(mapFamilia);
    },

    getFamiliasDePersona(id: number): Promise<FamiliaDePersona[]> {
        return requestJson(`${API_BASE_URL}/personas/${id}/familias`);
    },

    async crearFamilia(payload: CrearFamiliaPayload): Promise<{ id: number; mensaje?: string }> {
        return await requestJson<{ id: number; mensaje?: string }>(`${API_BASE_URL}/familias`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async actualizarFamilia(id: number, payload: CrearFamiliaPayload): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/familias/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...payload, id })
        });
    },

    async getBeneficiariosFamilia(familiaId: number): Promise<BeneficiarioFamilia[]> {
        const data = await requestJson<any[]>(`${API_BASE_URL}/familias/${familiaId}/beneficiarios`);
        return data.map(mapBeneficiarioFamilia);
    },

    async agregarBeneficiarioFamilia(familiaId: number, personaId: number, rolFamiliar?: string, observaciones?: string): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/familias/${familiaId}/beneficiarios`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ personaId, rolFamiliar, observaciones })
        });
    },

    async actualizarBeneficiarioFamilia(familiaId: number, personaId: number, rolFamiliar?: string, observaciones?: string): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/familias/${familiaId}/beneficiarios/${personaId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ personaId, rolFamiliar, observaciones })
        });
    },

    async quitarBeneficiarioFamilia(familiaId: number, personaId: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/familias/${familiaId}/beneficiarios/${personaId}`, {
            method: 'DELETE'
        });
    },

    async getEtiquetas(): Promise<Etiqueta[]> {
        return await requestJson<Etiqueta[]>(`${API_BASE_URL}/etiquetas`);
    },

    async getRegiones(): Promise<Region[]> {
        return await requestJson<Region[]>(`${API_BASE_URL}/ubicaciones/regiones`);
    },

    async getComunas(regionId?: number): Promise<Comuna[]> {
        const url = new URL(`${API_BASE_URL}/ubicaciones/comunas`);
        if (regionId) url.searchParams.set('regionId', String(regionId));
        return await requestJson<Comuna[]>(url.toString());
    },

    async crearEtiqueta(payload: { nombre: string; descripcion?: string; color?: string }): Promise<{ id: number; mensaje?: string }> {
        return await requestJson<{ id: number; mensaje?: string }>(`${API_BASE_URL}/etiquetas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async eliminarEtiqueta(id: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/etiquetas/${id}`, {
            method: 'DELETE'
        });
    },

    async getEtiquetasEntidad(entidadId: number): Promise<Etiqueta[]> {
        return await requestJson<Etiqueta[]>(`${API_BASE_URL}/entidades/${entidadId}/etiquetas`);
    },

    async asignarEtiquetaEntidad(entidadId: number, etiquetaId: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/entidades/${entidadId}/etiquetas/${etiquetaId}`, { method: 'POST' });
    },

    async quitarEtiquetaEntidad(entidadId: number, etiquetaId: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/entidades/${entidadId}/etiquetas/${etiquetaId}`, { method: 'DELETE' });
    },

    async asignarEtiquetaMasiva(etiquetaId: number, entidadIds: number[]): Promise<{ mensaje?: string; asignadas?: number }> {
        return await requestJson<{ mensaje?: string; asignadas?: number }>(`${API_BASE_URL}/etiquetas/${etiquetaId}/entidades`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entidadIds })
        });
    },

    async quitarEtiquetaMasiva(etiquetaId: number, entidadIds: number[]): Promise<{ mensaje?: string; quitadas?: number }> {
        return await requestJson<{ mensaje?: string; quitadas?: number }>(`${API_BASE_URL}/etiquetas/${etiquetaId}/entidades`, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ entidadIds })
        });
    },

    async getEgresos(filtros: EgresoFiltros = {}): Promise<EgresoRecurso[]> {
        const url = new URL(`${API_BASE_URL}/egresos`);
        if (filtros.tipoEgreso) {
            url.searchParams.append('tipo_egreso', filtros.tipoEgreso);
            url.searchParams.append('tipoEgreso', filtros.tipoEgreso);
        }
        if (filtros.destinoEntidadId) {
            url.searchParams.append('destino_entidad_id', String(filtros.destinoEntidadId));
            url.searchParams.append('destinoEntidadId', String(filtros.destinoEntidadId));
        }
        const data = await requestJson<any[]>(url.toString());
        return data.map(mapEgreso);
    },

    async getEgresoById(id: number): Promise<EgresoRecurso> {
        const data = await requestJson<any>(`${API_BASE_URL}/egresos/${id}`);
        return mapEgreso(data);
    },

    /** Ajuste de entrada: sobran bienes (suma stock al PPP) o dinero (suma al saldo de la cuenta). */
    async registrarAjusteIngreso(payload: AjusteIngresoPayload): Promise<{ id_ingreso: number; mensaje?: string }> {
        return await requestJson<{ id_ingreso: number; mensaje?: string }>(`${API_BASE_URL}/ingresos/ajuste`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async crearEgreso(payload: EgresoPayload): Promise<{ id: number; mensaje?: string }> {
        return await requestJson<{ id: number; mensaje?: string }>(`${API_BASE_URL}/egresos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async actualizarEgreso(id: number, payload: EgresoPayload): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/egresos/${id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async anularIngreso(id: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/ingresos/${id}/anular`, {
            method: 'POST'
        });
    },

    async anularEgreso(id: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/egresos/${id}/anular`, {
            method: 'POST'
        });
    },

    async eliminarEgreso(id: number): Promise<void> {
        await requestJson(`${API_BASE_URL}/egresos/${id}`, {
            method: 'DELETE'
        });
    },

    async crearSolicitud(payload: SolicitudPayload): Promise<{ id: number; mensaje?: string; items_count?: number }> {
        return await requestJson<{ id: number; mensaje?: string; items_count?: number }>(`${API_BASE_URL}/solicitudes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async getSolicitudes(): Promise<SolicitudRegistrada[]> {
        return await requestJson<SolicitudRegistrada[]>(`${API_BASE_URL}/solicitudes`);
    },

    /** Entrega de una vez: crea el consumo interno con lo que salió y cierra la solicitud. */
    async entregarSolicitud(id: number, payload: EntregarSolicitudPayload): Promise<{ egresoId: number; mensaje?: string }> {
        return await requestJson<{ egresoId: number; mensaje?: string }>(`${API_BASE_URL}/solicitudes/${id}/entregar`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    },

    async cancelarSolicitud(id: number): Promise<{ mensaje?: string }> {
        return await requestJson<{ mensaje?: string }>(`${API_BASE_URL}/solicitudes/${id}/cancelar`, { method: 'POST' });
    },

    async getApoderados(id: number): Promise<VinculoApoderado[]> {
        return requestJson(`${API_BASE_URL}/personas/${id}/apoderados`);
    },
    async getPersonasACargo(id: number): Promise<VinculoApoderado[]> {
        return requestJson(`${API_BASE_URL}/personas/${id}/personas-a-cargo`);
    },
    async guardarApoderado(id: number, apoderadoId: number, datos: Pick<VinculoApoderado, 'parentesco' | 'esContactoPrincipal' | 'observaciones'>): Promise<void> {
        await requestJson(`${API_BASE_URL}/personas/${id}/apoderados/${apoderadoId}`, { method: 'PUT', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(datos) });
    },
    async quitarApoderado(id: number, apoderadoId: number): Promise<void> {
        await requestJson(`${API_BASE_URL}/personas/${id}/apoderados/${apoderadoId}`, { method: 'DELETE' });
    },
    getHuellas(personaId: number): Promise<{ dedos: string[]; huellas: HuellaRegistrada[] }> {
        return requestJson(`${API_BASE_URL}/personas/${personaId}/huellas`, { cache: 'no-store' });
    },
    registrarHuella(personaId: number, dedo: string): Promise<HuellaRegistrada> {
        return requestJson(`${API_BASE_URL}/personas/${personaId}/huellas`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ dedo }), signal: AbortSignal.timeout(150000) });
    },
    eliminarHuella(personaId: number, huellaId: number): Promise<void> {
        return requestJson(`${API_BASE_URL}/personas/${personaId}/huellas/${huellaId}`, { method: 'DELETE' });
    },
    getEstadoHuellero(): Promise<{ conectado: boolean; error?: string; codigo?: string }> {
        return requestJson(`${API_BASE_URL}/huellero/estado`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    },
    identificarHuella(opciones: { timeout?: number; signal?: AbortSignal } = {}): Promise<PersonaIdentificada> {
        const espera = AbortSignal.timeout(((opciones.timeout ?? 40) + 30) * 1000);
        return requestJson(`${API_BASE_URL}/huellero/identificar`, {
            method: 'POST', headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(opciones.timeout ? { timeout: opciones.timeout } : {}),
            signal: opciones.signal ? AbortSignal.any([opciones.signal, espera]) : espera
        });
    },
    // Una sola llamada: el backend captura, identifica y registra la asistencia.
    async registrarAsistenciaPorHuella(eventoId: number, opciones: { timeout?: number; signal?: AbortSignal } = {}): Promise<AsistenciaPorHuella> {
        const espera = AbortSignal.timeout(((opciones.timeout ?? 40) + 30) * 1000);
        const data = await requestJson<any>(`${API_BASE_URL}/asistencia/eventos/${eventoId}/huella`, {
            method: 'POST', headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify(opciones.timeout ? { timeout: opciones.timeout } : {}),
            signal: opciones.signal ? AbortSignal.any([opciones.signal, espera]) : espera
        });
        const root = data?.data ?? data ?? {};
        const p = root.persona ?? {};
        const t = root.tiempos;
        const nombre = p.nombreCompleto ?? p.nombre_completo ?? buildNombreCompleto(p.nombres, p.apellidos);
        return {
            persona: { id: Number(p.id ?? p.personaId ?? p.persona_id), nombreCompleto: nombre, rut: p.rut ?? undefined, dedo: p.dedo ?? '' },
            asistenciaId: Number(root.asistenciaId ?? root.asistencia_id ?? root.id),
            creada: Boolean(root.creada),
            puntaje: typeof root.puntaje === 'number' ? root.puntaje : undefined,
            tiempos: t ? {
                capturaMs: t.capturaMs ?? t.captura_ms, envioMs: t.envioMs ?? t.envio_ms, extraccionMs: t.extraccionMs ?? t.extraccion_ms,
                comparacionMs: t.comparacionMs ?? t.comparacion_ms, registroMs: t.registroMs ?? t.registro_ms, totalMs: t.totalMs ?? t.total_ms
            } : undefined
        };
    },
    async getRoles(tipo: 'beneficiarios' | 'colaboradores' | 'trabajadores' | 'directivos'): Promise<RolPersona[]> {
        return await requestJson<RolPersona[]>(`${API_BASE_URL}/${tipo}`);
    }
};
