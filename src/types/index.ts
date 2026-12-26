export type TipoColumnaAsistencia = 'boolean' | 'text' | 'number';
export type EstadoCampana = 'borrador' | 'activa' | 'cerrada';
export interface Campana {
    id: number;
    nombre: string;
    fecha: string;
    descripcion: string;
    estado: EstadoCampana;
    version: number;
    totalParticipantes: number;
    sinPadrino: number;
    /** false: la campaña no trabaja con padrinos y se ocultan. Si falta, se muestran. */
    usaPadrinos?: boolean;
}
export interface CrearCampana {
    nombre: string;
    fecha: string;
    descripcion: string;
    plantilla: 'apadrinamiento' | 'personalizada';
}
export interface ApoderadoFicha { nombre: string; telefono?: string | null; parentesco?: string | null }
/** Datos de la ficha que el backend envía cuando la campaña tiene columnas de tipo 'ficha'. */
export interface FichaCampana {
    rut?: string; edad?: number; fechaNacimiento?: string; genero?: string; ocupacion?: string; telefono?: string; correo?: string;
    direccion?: string; comuna?: string; sector?: string; region?: string; redSocial?: string; anotaciones?: string; gestor?: string; gestorTelefono?: string;
    etiquetas?: string; apoderado?: ApoderadoFicha;
}
export type CampoFicha = keyof FichaCampana;
export interface ContactoCampana { id: number; nombreCompleto: string; telefono?: string | null; gestor?: string | null; ficha?: FichaCampana | null }
export type TipoColumnaCampana = TipoColumnaAsistencia | 'whatsapp' | 'ficha' | 'select' | 'rating';
export interface OpcionCampana { id: string; nombre: string }
/** enviadoA: IDs de los padrinos que ya recibieron el mensaje, cuando el ahijado tiene más de uno. */
export interface MensajeCampana { texto: string; enviado: boolean; enviadoA?: number[] }
export interface ColumnaCampana { id: number; nombre: string; tipo: TipoColumnaCampana; clave?: string | null; mensaje: string; destinatario: 'beneficiario' | 'colaborador'; version: number; opciones?: OpcionCampana[]; porPadrino?: boolean }
export interface GuardarValorCampana { valor: DatoAsistencia | MensajeCampana; version: number; columnaVersion?: number; padrinoId?: number }
export interface ValorCampana extends GuardarValorCampana { actualizadoEn: string }
export interface ParticipanteCampana {
    id: number;
    beneficiario: ContactoCampana;
    padrino?: ContactoCampana | null;
    /** Otros padrinos o madrinas además del principal (`padrino`). */
    padrinosAdicionales?: ContactoCampana[];
    version: number;
    valores: Record<string, ValorCampana>;
    /** Valores de columnas por padrino de cada padrino adicional, por id del padrino (los del principal están en `valores`). */
    valoresPadrinos?: Record<string, Record<string, ValorCampana>>;
}
export interface DetalleCampana { campana: Campana; columnas: ColumnaCampana[]; participantes: ParticipanteCampana[] }
export type DatoAsistencia = boolean | string | number | null;
export interface EventoAsistencia {
    id: number;
    nombre: string;
    fecha: string;
    descripcion: string;
    totalAsistentes: number;
}
export interface ColumnaAsistencia {
    id: number;
    nombre: string;
    tipo: TipoColumnaAsistencia;
}
export interface ValorAsistencia { valor: DatoAsistencia; version: number }
export interface PersonaAsistente {
    id: number;
    personaId: number;
    nombreCompleto: string;
    rut?: string | null;
    llegada: string;
    valores: Record<string, ValorAsistencia>;
}
export interface DetalleAsistencia {
    evento: EventoAsistencia;
    columnas: ColumnaAsistencia[];
    asistentes: PersonaAsistente[];
}

// Basic atomic interfaces
export interface EntidadResumen {
    id: number;
    tipo?: 'PERSONA' | 'INSTITUCION';  // Legacy field, may not be returned by backend
    tipoEntidad: 'PersonaNatural' | 'Institucion';  // Actual field from backend
    identificador: string; // RUT
    rut?: string;
    nombreCompleto: string; // Nombre + Apellido or Nombre
    nombres?: string;  // Optional: First names (when fetched from detailed API)
    apellidos?: string;  // Optional: Last names (when fetched from detailed API)
    email?: string;
    correo?: string;  // Backend uses 'correo' instead of 'email'
    telefono?: string;
    direccion?: string;  // Address
    comuna?: string;     // Municipality
    region?: string;     // Region
    genero?: string;     // Gender (only for Personas)
    ocupacion?: string;
    fechaNacimiento?: string;
    fotoUrl?: string;
    etiquetas?: Etiqueta[];
    redSocial?: string;
    gestorId?: number;
    gestorNombre?: string;
    gestorRut?: string;
    anotaciones?: string;
    sector?: string;
    razonSocial?: string;
    nombreFantasia?: string;
    subtipoInstitucion?: string;
    rubro?: string;
}

export interface PersonaNatural {
    id?: number;
    rut: string;
    nombre: string;
    apellido: string;
    email: string;
    telefono?: string;
}

export interface Institucion {
    id?: number;
    rut: string;
    nombre: string;
    razonSocial: string;
    email: string;
    telefono?: string;
}

// Contract for POST /api/entidades/registrar
export interface RegistroPersonaPayload {
    rut: string;
    tipoEntidad: 'PersonaNatural'; // Fixed value for this specific case
    telefono: string;
    correo: string;
    direccion: string;
    comuna: string;
    region?: string;
    nombres: string; // Note plural 'nombres' from curl
    apellidos: string; // Note plural 'apellidos' from curl
    genero: string;
}

export interface RegistrarInstitucionPayload {
    rut: string;
    telefono?: string;
    correo?: string;
    direccion?: string;
    comuna?: string;
    region?: string;
    redSocial?: string;
    gestorId?: number;
    anotaciones?: string;
    sector?: string;
    razonSocial: string;
    nombreFantasia?: string;
    subtipoInstitucion?: string;
    rubro?: string;
}

// Contract for POST /api/entidades/actualizar
export interface ActualizarPersonaPayload {
    id: number;
    rut: string;
    correo: string;
    telefono: string;
    direccion: string;
    comuna: string;
    region?: string;
    tipoEntidad: 'PersonaNatural' | 'Institucion';
    // Persona-specific fields
    nombres?: string;
    apellidos?: string;
    genero?: string;
    ocupacion?: string;
    redSocial?: string;
    gestorId?: number;
    anotaciones?: string;
    sector?: string;
    fechaNacimiento?: string;
    // Institucion-specific fields
    nombre?: string;
}

export interface ActualizarInstitucionPayload {
    id: number;
    rut: string;
    telefono?: string;
    correo?: string;
    direccion?: string;
    comuna?: string;
    tipoEntidad: 'Institucion';
    razonSocial?: string;
    nombre?: string;
    nombreFantasia?: string;
    subtipoInstitucion?: string;
    rubro?: string;
    redSocial?: string;
    gestorId?: number;
    anotaciones?: string;
    sector?: string;
}

export type ActualizarEntidadPayload = ActualizarPersonaPayload | ActualizarInstitucionPayload;

// Contract for PUT /api/personas/editar (inline editing)
export interface PersonaEditPayload {
    id: number;
    rut: string;
    tipoEntidad: "PersonaNatural";
    telefono: string;
    correo: string;
    direccion: string;
    comuna: string;
    region?: string;
    nombres: string;
    apellidos: string;
    genero: string;
}

// Contract for POST /api/entidades/registrar (create new person)
export interface RegistrarPersonaPayload {
    rut?: string;
    tipoEntidad: "PersonaNatural";
    telefono: string;
    correo?: string;
    direccion?: string;
    comuna?: string;
    region?: string;
    nombres: string;
    apellidos: string;
    genero?: string;
    redSocial?: string;
    gestorId?: number;
    anotaciones?: string;
    sector?: string;
    ocupacion?: string;
    fechaNacimiento?: string;
}

// Contracts for POST /api/ingresos/donacion
export interface IngresoDonacionPayload {
    origenEntidadId: number;
    responsableInternoId: number;
    montoTotal: number;
    tipoTransaccion: string;
    estado: string;
    fecha: string;
    anotaciones?: string;
}

export interface DonacionDetallePayload {
    propositoEspecifico?: string;
    gestorId?: number;
    numeroCertificado?: string;
}

export interface PecuniarioDestinoPayload {
    cuentaDestinoId: number;
    metodoTransferencia: string;
    comentarios?: string;
}

export interface DonacionPayload {
    ingreso: IngresoDonacionPayload;
    donacion: DonacionDetallePayload;
    pecuniario: PecuniarioDestinoPayload;
}

export interface IngresoResumen {
    id: number;
    tipo: string;
    fecha: string;
    montoTotal: number;
    estado?: string;
    descripcion?: string;
}

export interface IngresoRecursoCore {
    id?: number;
    origenEntidadId?: number;
    responsableInternoId?: number;
    solicitudId?: number;
    fecha?: string;
    tipoTransaccion?: string;
    montoTotal?: number;
    estado?: string;
    anotaciones?: string;
    creadoPorId?: number;
}

export interface IngresoDonacionDetalle {
    ingresoId?: number;
    propositoEspecifico?: string;
    gestorId?: number;
}

export interface IngresoCompraDetalle {
    ingresoId?: number;
    cuentaOrigenId?: number;
    numeroFacturaBoleta?: string;
    montoNeto?: number;
    montoIva?: number;
}

export interface IngresoSubvencionDetalle {
    ingresoId?: number;
    nombreProyecto?: string;
    fechaRendicionLimite?: string;
}

export interface IngresoPecuniarioDetalle {
    ingresoId?: number;
    cuentaDestinoId?: number;
    metodoTransferencia?: string;
}

export interface DetalleIngresoRecurso {
    id?: number;
    ingresoId?: number;
    itemCatalogoId?: number;
    cantidad?: number;
    precioUnitarioIngreso?: number;
}

export interface IngresoDetalleResponse {
    ingreso: IngresoRecursoCore;
    donacion?: IngresoDonacionDetalle | null;
    compra?: IngresoCompraDetalle | null;
    subvencion?: IngresoSubvencionDetalle | null;
    pecuniario?: IngresoPecuniarioDetalle | null;
    detalles: DetalleIngresoRecurso[];
}

export interface ActualizarIngresoPayload {
    ingreso: IngresoRecursoCore;
    donacion?: IngresoDonacionDetalle | null;
    compra?: IngresoCompraDetalle | null;
    subvencion?: IngresoSubvencionDetalle | null;
    detalles?: DetalleIngresoRecurso[];
}

// Form types for donation registration
export interface DetalleDonacion {
    tipo: 'DINERO' | 'ESPECIE';
    fecha: string; // ISO date string (YYYY-MM-DD)
    monto: number;
    descripcion: string;
}

export interface NuevoRegistro {
    entidadId: number;
    tipoEntidad: 'PERSONA' | 'INSTITUCION';
    donacion: DetalleDonacion;
}

// Contracts for catalog items and non-pecuniary donations
export interface CatalogoItem {
    id: number;
    nombre: string;
    categoria: string;
    unidadMedidaEstandar: string;
    stockActual: number;
    valorTotalStock: number;
    precioPromedioPonderado: number;
    precioReferencia: number;
    /** EAN-8 / EAN-13 / UPC-A, solo dígitos, único en el catálogo. */
    codigoBarras?: string | null;
    /** "manual" | "openfoodfacts" | "compra" | "donacion" */
    origenDatos?: string | null;
    /** ISO yyyy-mm-dd: cuándo se calculó/fijó el precio de referencia. */
    precioReferenciaFecha?: string | null;
}

// Contract for GET /api/catalogo/codigo/:codigo
export interface SugerenciaCodigoBarras {
    codigoBarras: string;
    nombre: string;
    marca: string | null;
    cantidad: string | null;
    categoria: string | null;
    imagenUrl: string | null;
}

export type BusquedaCodigoBarras =
    | { fuente: 'catalogo'; item: CatalogoItem; sugerencia: null }
    | { fuente: 'openfoodfacts'; item: null; sugerencia: SugerenciaCodigoBarras }
    /** 404 del backend (no existe en ninguna parte o Open Food Facts no respondió a tiempo). */
    | { fuente: 'no-encontrado'; item: null; sugerencia: null; codigoBarras: string };

/** Línea que entrega el escáner al formulario (compra o donación). */
export interface LineaEscaneada {
    itemCatalogoId?: number;
    codigoBarras: string;
    nombre: string;
    categoria: string;
    unidad: string;
    cantidad: number;
    precio: number;
}

export interface ItemDonacionBienes {
    nombre: string;
    categoria: string;
    unidad: string;
    cantidad: number;
    precio: number;
    itemCatalogoId?: number;
    codigoBarras?: string;
}

// Contract for POST /api/ingresos/donacion-bienes
export interface DonacionBienesPayload {
    ingreso: {
        origenEntidadId: number;
        responsableInternoId: number;
        montoTotal: number;
        tipoTransaccion: string;        // "Donacion"
        estado: string;                 // "Cerrado"
        fecha: string;
        anotaciones?: string;
    };
    donacion: {
        propositoEspecifico?: string;
        gestorId?: number;
    };
    items: ItemDonacionBienes[];
}

// Contract for POST /api/ingresos/compra
export interface CompraDetallePayload {
    /** Si falta, el backend busca por codigoBarras y luego por nombre, o crea el ítem. */
    itemCatalogoId?: number;
    cantidad: number;
    precioUnitarioIngreso: number;
    codigoBarras?: string;
    nombre?: string;
    categoria?: string;
    unidad?: string;
}

export interface CompraIngresoPayload {
    ingreso: {
        origenEntidadId: number;
        responsableInternoId: number;
        fecha: string;
        montoTotal: number;
        tipoTransaccion: string; // "Compra"
        estado: string;
    };
    compra: {
        ingresoId: number;
        cuentaOrigenId: number;
        numeroFacturaBoleta: string;
        montoNeto: number;
        montoIva: number;
    };
    detalles: CompraDetallePayload[];
}

export interface CompraResumen {
    idIngreso: number;
    fecha: string;
    montoTotal: number;
    estado?: string;
    descripcion?: string;
    numeroFacturaBoleta?: string;
    tieneBoleta: boolean;
    boletaEndpoint?: string;
    boletaDownloadEndpoint?: string;
}

export interface CompraBoletaMetadata {
    idIngreso: number;
    tieneBoleta: boolean;
    nombre?: string;
    path?: string;
    boletaEndpoint?: string;
    downloadEndpoint?: string;
    boletaDownloadEndpoint?: string;
}

// Contracts for catalog item management
export interface RegistrarCatalogoPayload {
    nombre: string;
    categoria: string;
    unidadMedidaEstandar: string;
    precioReferencia: number;
    codigoBarras?: string | null;
}

export interface ActualizarCatalogoPayload {
    id: number;
    nombre: string;
    categoria?: string;  // Optional on update
    unidadMedidaEstandar?: string;  // Optional on update
    precioReferencia: number;
    codigoBarras?: string | null;
}

// Cuenta corriente / fondos internos
export interface Cuenta {
    id: number;
    nombre: string;
    /** null cuando el usuario no tiene la sección Cuentas: el saldo es desconocido, no cero. */
    saldoActual: number | null;
    descripcion?: string;
}

export interface CuentaPayload {
    id?: number;
    nombre: string;
    saldoActual?: number;
    descripcion?: string;
}

export interface CuentaMovimiento {
    id: number;
    origenEntidadId?: number;
    responsableInternoId?: number;
    fecha: string;
    tipoTransaccion?: string;
    montoTotal: number;
    estado?: string;
    anotaciones?: string;
    // Legacy compatibility
    descripcion?: string;
    monto?: number;
    tipo?: 'INGRESO' | 'EGRESO';
}

export interface CuentaMovimientosResponse {
    ingresos: CuentaMovimiento[];
    egresos: CuentaMovimiento[];
}

// Familias y beneficiarios
export interface Familia {
    id: number;
    nombreFamilia: string;
    puntosVulnerabilidad: number;
    jefeHogarId: number;
    jefeHogarNombre?: string;
    justificacionVulnerabilidad?: string;
}

/** Una familia de la persona consultada, con todos sus integrantes. */
export interface FamiliaDePersona { id: number; nombreFamilia: string; integrantes: { personaId: number; nombreCompleto: string; rolFamiliar?: string | null }[] }

export interface CrearFamiliaPayload {
    id?: number;
    nombreFamilia: string;
    puntosVulnerabilidad: number;
    jefeHogarId: number;
    justificacionVulnerabilidad?: string;
}

export interface BeneficiarioFamilia {
    id: number;
    personaId: number;
    nombres: string;
    apellidos?: string;
    rut?: string;
    correo?: string;
    telefono?: string;
    fotoUrl?: string;
    rolFamiliar?: string;
    observaciones?: string;
}

export interface Etiqueta {
    id: number;
    nombre: string;
    slug: string;
    descripcion?: string;
    color?: string;
    activa: boolean;
}

export interface Region {
    id: number;
    nombre: string;
}

export interface Comuna {
    id: number;
    regionId: number;
    nombre: string;
}

// Egresos
export type TipoEgreso = 'Ayuda Social' | 'Consumo Interno' | 'Ajuste';
export type MetodoTransferencia = 'Transferencia' | 'Efectivo' | 'Cheque';

export interface EgresoPecuniario {
    cuentaOrigenId: number;
    metodoTransferencia: MetodoTransferencia | string;
}

export interface EgresoDetalleRecurso {
    itemCatalogoId: number;
    cantidad: number;
    precioUnitarioPpp?: number;
}

export interface EgresoCore {
    id?: number;
    createdAt?: string;
    fecha: string;
    tipoEgreso: TipoEgreso | string;
    montoTotal: number;
    responsableInternoId: number;
    anotaciones?: string;
    destinoEntidadId: number;
    propositoEspecifico?: string;
    estado?: string;
}

export interface EgresoRecurso {
    id: number;
    createdAt?: string;
    fecha: string;
    tipoEgreso: TipoEgreso | string;
    montoTotal: number;
    responsableInternoId: number;
    anotaciones?: string;
    destinoEntidadId: number;
    propositoEspecifico?: string;
    estado?: string;
    egresoPecuniario?: EgresoPecuniario | null;
    detalleEgresoRecurso: EgresoDetalleRecurso[];
}

export interface AjusteIngresoPayload {
    ingreso: {
        fecha: string;
        responsableInternoId: number;
        origenEntidadId?: number;
        anotaciones: string;
        montoTotal?: number;
    };
    items?: { itemCatalogoId: number; cantidad: number }[];
    pecuniario?: { cuentaDestinoId: number; metodoTransferencia?: string };
}

export interface EgresoPayload {
    egreso: {
        fecha: string;
        tipoEgreso: TipoEgreso | string;
        montoTotal: number;
        responsableInternoId: number;
        destinoEntidadId?: number;
        anotaciones?: string;
        propositoEspecifico?: string;
    };
    pecuniario?: EgresoPecuniario;
    detalles?: EgresoDetalleRecurso[];
}

export interface EgresoFiltros {
    tipoEgreso?: string;
    destinoEntidadId?: number;
}

// Solicitudes internas
export interface SolicitudItemPayload {
    id: number;
    solicitudId: number | null;
    itemCatalogoId: number | null;
    descripcionManual: string | null;
    cantidadRequerida: number;
    cantidadEntregada: number | null;
}

export interface SolicitudPayload {
    solicitud: {
        id: number;
        solicitanteId: number;
        programa: string;
        fechaSolicitud: string;
        estado: string;
        autorizadorId: number | null;
    };
    items: SolicitudItemPayload[];
}

export interface SolicitudRegistrada {
    id: number;
    solicitanteId: number | null;
    programa: string | null;
    fechaSolicitud: string | null;
    estado: 'Pendiente' | 'Entregada' | 'Cancelada' | string | null;
    autorizadorId: number | null;
    items: SolicitudItemPayload[];
    /** Consumos internos vigentes generados al entregar. */
    egresoIds: number[];
}

export interface EntregarSolicitudPayload {
    fecha: string;
    responsableInternoId: number;
    anotaciones?: string;
    items: { itemCatalogoId: number; cantidad: number }[];
}

// Rol-based directory responses
export interface RolPersona {
    id: number;
    personaId?: number;
    nombres: string;
    apellidos: string;
    rut: string;
    telefono?: string;
    correo?: string;
    rol?: string;
}
export interface VinculoApoderado {
    personaId: number;
    apoderadoId: number;
    nombreCompleto: string;
    telefono?: string;
    rut?: string;
    parentesco: string;
    esContactoPrincipal: boolean;
    observaciones: string;
}

export interface HuellaRegistrada {
    id: number;
    personaId: number;
    dedo: string;
    formato: string;
    calidad?: number;
    registrada: string;
}

export interface PersonaIdentificada {
    id: number;
    nombreCompleto: string;
    rut?: string;
    dedo: string;
}

export interface TiemposHuella {
    capturaMs?: number;
    envioMs?: number;
    extraccionMs?: number;
    comparacionMs?: number;
    registroMs?: number;
    totalMs?: number;
}

export interface AsistenciaPorHuella {
    persona: PersonaIdentificada;
    asistenciaId: number;
    creada: boolean;
    puntaje?: number;
    tiempos?: TiemposHuella;
}
export type EstadoTarea = 'pendiente' | 'en_curso' | 'lista_para_verificar' | 'cerrada';
export type PrioridadTarea = 'sin_prioridad' | 'baja' | 'media' | 'alta' | 'urgente';

export interface VinculoTarea {
    tipo: string;
    id: number;
}

export interface TipoVinculoTarea {
    tipo: string;
    etiqueta: string;
    requiereAdmin: boolean;
}

export interface DestinoTarea {
    id: number;
    nombre: string;
    ruta: string;
}

export interface ResponsableTarea {
    id: number;
    nombre: string;
    esAdmin: boolean;
}

/** ID del directorio, null para quien usa el sistema o 'nadie' para dejarla sin responsable. */
export type NuevoResponsable = number | null | 'nadie';

export interface NuevaTarea {
    descripcion: string;
    responsable: NuevoResponsable;
    vinculo: VinculoTarea | null;
    prioridad: PrioridadTarea;
    fechaLimite: string | null;
}

export interface EdicionTarea {
    descripcion: string;
    prioridad: PrioridadTarea;
    fechaLimite: string | null;
}

/** Tarjeta vecina que fija la posición; sin ninguna, la tarea queda arriba de la columna. */
export interface AnclaTarea {
    antesDe: number | null;
    despuesDe: number | null;
}

export interface FiltrosTareas {
    q: string;
    responsable: string;
    prioridad: string;
    mias: boolean;
}

export interface Tarea {
    id: number;
    descripcion: string;
    responsableNombre: string | null;
    esMia: boolean;
    estado: EstadoTarea;
    vinculo: VinculoTarea | null;
    version: number;
    creadaEn: string;
    puedeAsignar: boolean;
    estadosDisponibles: EstadoTarea[];
    prioridad: PrioridadTarea;
    /** Día local YYYY-MM-DD, sin hora. */
    fechaLimite: string | null;
    puedeEditar: boolean;
    puedeMover: boolean;
    puedeEliminar: boolean;
    puedeTemporizar: boolean;
    /** Total de todas las personas al momento de responder, incluido lo que está corriendo. */
    tiempoSegundos: number;
    temporizadoresActivos: number;
    miTemporizadorActivo: boolean;
}

export interface TiempoTarea {
    usuarioNombre: string;
    inicio: string;
    fin: string | null;
    segundos: number;
}

export interface EventoTarea {
    accion: EstadoTarea | 'creada' | 'asignada' | 'desasignada' | 'editada';
    actorNombre: string;
    fecha: string;
}

export interface DetalleTarea extends Tarea {
    historial: EventoTarea[];
    tiempos: TiempoTarea[];
}

export type SeccionCompartida = 'entidades' | 'familias' | 'catalogo' | 'cuentas';
export type TipoAcceso = 'evento_asistencia' | 'campana' | SeccionCompartida;

export interface MisAccesos {
    esAdmin: boolean;
    secciones: SeccionCompartida[];
    eventos: number[];
    campanas: number[];
}

export interface Acceso {
    id: number;
    tipo: TipoAcceso;
    recursoId: number | null;
    usuarioId: number;
    usuarioNombre: string;
    otorgadoPor: string;
    creadoEn: string;
    venceEn: string | null;
}
