export interface ViewHelp {
    title: string;
    intro: string;
    steps?: string[];
    tips?: string[];
}

const egresoTips = [
    'El responsable interno se asigna automáticamente con tu usuario de Authentik.',
    'Usa “Limpiar” para empezar de nuevo; el borrador se guarda mientras completas el formulario.'
];

export const viewHelp: Record<string, ViewHelp> = {
    donaciones: {
        title: 'Registrar donaciones',
        intro: 'Registra aportes en dinero (pecuniarios) o en bienes (en especie). Elige el tipo arriba.',
        steps: [
            'Pecuniaria: busca al donante por nombre o RUT, revisa el responsable, indica monto y fondo destino.',
            'En especie: identifica donador y receptor, busca cada ítem del catálogo, ingresa cantidad y precio y presiona “Agregar ítem”.',
            'Revisa el total y presiona “Registrar donación”.'
        ],
        tips: [
            'La fecha es hoy por defecto; tócala para cambiarla.',
            'Los fondos se administran en “Cuentas”.',
            'Si un ítem no existe en el catálogo puedes crearlo desde el buscador.',
            'Con “Escanear” apuntas la cámara al código de barras: confirma cantidad y precio y presiona Enter o “Agregar”; la cámara sigue abierta para el siguiente producto. Si el código ya está en la lista se suma la cantidad. Toca “Terminar” al acabar.',
            'Si un producto escaneado no está en el catálogo se sugiere su nombre (Open Food Facts) o lo escribes tú; se crea al registrar.'
        ]
    },
    compras: {
        title: 'Registrar compras',
        intro: 'Ingresa compras de inventario con su cuenta de origen, documento tributario y detalle de ítems.',
        steps: [
            'Busca el proveedor y confirma el responsable interno.',
            'Ingresa monto neto e IVA; el total se calcula solo. Elige la cuenta de origen.',
            'Adjunta la boleta si la tienes (foto, galería o PDF).',
            'Agrega cada ítem con su cantidad y precio unitario.',
            'Presiona “Registrar compra”.'
        ],
        tips: [
            'Puedes ver la boleta de la última compra justo bajo el formulario, o todas en “Logs”.',
            'Con “Escanear” apuntas la cámara al código de barras: confirma cantidad y precio y presiona Enter o “Agregar”; la cámara sigue abierta para el siguiente producto. Si el código ya está en la lista se suma la cantidad. Toca “Terminar” al acabar.',
            'La cámara necesita permiso del navegador; si no funciona, usa el ícono del teclado para escribir el código.'
        ]
    },
    ayudaSocial: {
        title: 'Entregar ayuda social',
        intro: 'Registra la salida de recursos hacia un beneficiario, ya sea dinero o bienes del inventario.',
        steps: [
            'Elige si es un egreso pecuniario o en especie.',
            'Busca al beneficiario.',
            'Pecuniario: indica monto, cuenta de origen y método de pago. En especie: agrega los ítems con su cantidad (se valorizan a precio promedio ponderado).',
            'Revisa el total y presiona “Registrar egreso”.'
        ],
        tips: egresoTips
    },
    consumoInterno: {
        title: 'Consumo interno',
        intro: 'Registra recursos usados por la propia fundación (programas, eventos, operación).',
        steps: [
            'Elige pecuniario o en especie.',
            'Indica el programa o evento y agrega una anotación si hace falta.',
            'Completa monto/cuenta o los ítems consumidos y presiona “Registrar egreso”.'
        ],
        tips: egresoTips
    },
    ajusteBienes: {
        title: 'Ajuste de bienes',
        intro: 'Corrige el stock físico cuando el inventario no coincide con lo registrado.',
        steps: [
            'Elige el tipo: Egreso si faltan unidades (descuenta stock) o Ingreso si sobran (suma stock al costo promedio).',
            'Agrega los ítems (o escanéalos) y la cantidad a ajustar.',
            'Escribe el motivo, que es obligatorio. La entidad es opcional: un ajuste es una corrección interna.'
        ]
    },
    ajustePecuniario: {
        title: 'Ajuste pecuniario',
        intro: 'Corrige el saldo de una cuenta o fondo cuando no coincide con la realidad.',
        steps: [
            'Elige el tipo: Egreso si falta dinero (descuenta saldo) o Ingreso si sobra (suma saldo).',
            'Indica monto y cuenta, y escribe el motivo, que es obligatorio.',
            'Presiona “Registrar ajuste”.'
        ]
    },
    entidades: {
        title: 'Personas e instituciones',
        intro: 'Administra a todas las personas e instituciones de la fundación desde un solo lugar.',
        steps: [
            'Cambia entre Personas e Instituciones con el selector de arriba.',
            'Busca por nombre, RUT o comuna, o identifica a alguien con el huellero.',
            'Marca personas en la tabla para asignarles etiquetas o enviarles un WhatsApp.',
            'Usa “+ Persona” o “+ Institución” para registrar nuevas.'
        ],
        tips: [
            'El botón de etiquetas junto al filtro permite crear y editar etiquetas.',
            'Un administrador puede dar acceso temporal a un miembro con “Compartir”. Dentro de esta sección, el invitado puede hacer lo mismo que un administrador, incluido borrar.'
        ]
    },
    familias: {
        title: 'Familias',
        intro: 'Agrupa personas por hogar, registra la jefatura y documenta la vulnerabilidad.',
        steps: [
            'Selecciona una familia de la lista o crea una con “Nueva familia”.',
            'Completa nombre, jefe/a de hogar, puntaje y justificación, y presiona “Guardar”.',
            'En Miembros, busca a cada persona, indica su rol (opcional) y presiona “Agregar”.'
        ],
        tips: [
            'Si una persona no existe, puedes registrarla desde el buscador.',
            'Un administrador puede dar acceso temporal a un miembro con “Compartir”. Dentro de esta sección, el invitado puede hacer lo mismo que un administrador, incluido borrar.'
        ]
    },
    asistencia: {
        title: 'Asistencia',
        intro: 'Cada encuentro tiene su propia lista. Registra a las personas a medida que llegan.',
        steps: [
            'Abre un evento. Los administradores pueden crear nuevos, por ejemplo “18 de septiembre”.',
            'En “Registrar llegada”, busca por nombre o RUT y selecciona a la persona (o a su grupo familiar).',
            'También puedes registrar con el huellero: deja el lector activo y cada huella marca la llegada.',
            'Agrega columnas (Sí/No, texto o número) para registrar datos extra, como “Recibió colación”.'
        ],
        tips: [
            'Los cambios se guardan automáticamente y la lista se comparte entre todos los equipos (se actualiza cada pocos segundos).',
            'Las columnas Sí/No muestran el total de respuestas; las numéricas, la suma.',
            'Un miembro solo ve los eventos que un administrador le compartió. En ellos puede hacer lo mismo que un administrador, incluido borrar.',
            'Con “Compartir”, un administrador elige a un miembro y, si quiere, hasta cuándo tendrá acceso; ahí mismo puede cambiar la fecha o sacarlo.',
            'Usa “Copiar enlace” para que otra persona con acceso abra la misma lista.'
        ]
    },
    campanas: {
        title: 'Campañas',
        intro: 'Relaciona beneficiarios con padrinos o madrinas y sigue cada entrega y agradecimiento.',
        steps: [
            'Abre una campaña. Los administradores pueden crear nuevas: “Apadrinamiento” trae columnas de regalos y agradecimientos; “Personalizada” parte vacía.',
            'Agrega beneficiarios y asígnales un padrino o madrina (puede ser después).',
            'Marca el avance en cada columna y usa las columnas de WhatsApp para enviar mensajes.'
        ],
        tips: [
            'Una fila por beneficiario; un mismo padrino puede apoyar a varios y un beneficiario puede tener más de un padrino (botón “Agregar otro padrino”); cada padrino aparece en su propia fila con sus datos. Los mensajes al padrino se envían a cada uno con su nombre.',
            'Los cambios se guardan por casilla. Usa “Actualizar” para ver lo que hizo el resto del equipo.',
            'Al agregar un beneficiario verás a la izquierda a sus apoderados y niños relacionados, y a la derecha a su familia, para sumarlos juntos.',
            'Si la campaña no usa padrinos (por ejemplo, una cena), quita esa columna con el basurero de su encabezado. Puedes volver a mostrarla en “Agregar columna”.',
            'En “Filtrar”, cualquier columna de tipo Número permite buscar un rango, por ejemplo folios del 1 al 50.',
            'Un miembro solo ve las campañas que un administrador le compartió. En ellas puede hacer lo mismo que un administrador, incluido borrar.',
            'Con “Compartir”, un administrador elige a un miembro y, si quiere, hasta cuándo tendrá acceso; ahí mismo puede cambiar la fecha o sacarlo.',
            'Una campaña cerrada no se puede editar; cámbiala a “Activa” para continuar.'
        ]
    },
    solicitudes: {
        title: 'Solicitudes',
        intro: 'Lo que piden los programas y talleres, y lo que se les entregó. Pedir → Entregar.',
        steps: [
            'En “Nueva solicitud” busca al solicitante, indica el programa y agrega ítems (catálogo, escáner o a mano).',
            'En “Solicitudes”, toca “Entregar”: ajusta cantidades, agrega o quita ítems según lo que sale de verdad.',
            'La entrega crea un consumo interno ligado a la solicitud y descuenta stock. Si no alcanza, registra una compra y vuelve a entregar.',
            'Si anulas ese consumo interno en Logs, la solicitud vuelve a quedar pendiente.'
        ],
        tips: [
            'Solo registra la entrega de lo que se gasta (papa, lápices, papel).',
            'Lo que sigue siendo de la fundación (olla del comedor, refrigerador de la cocina) no es consumo interno: queda en stock.',
            'Lo que se echa a perder o se pierde es un ajuste de bienes de salida, no consumo interno.'
        ]
    },
    catalogo: {
        title: 'Catálogo de ítems',
        intro: 'Gestiona los artículos, productos y recursos valorizados de la fundación.',
        tips: [
            'Haz clic en el encabezado de una columna para ordenar.',
            'PPM es el precio promedio ponderado; el valor total es stock × PPM.',
            'Usa el lápiz para editar un ítem.',
            'Puedes asignar o escanear el código de barras de cada ítem al crearlo o editarlo; el buscador también encuentra por código.',
            'El precio de referencia se recalcula con la mediana de las compras de los últimos 180 días; la fecha indica cuándo se actualizó.',
            'Un administrador puede dar acceso temporal a un miembro con “Compartir”. Dentro de esta sección, el invitado puede hacer lo mismo que un administrador, incluido borrar.'
        ]
    },
    cuentas: {
        title: 'Cuentas y fondos',
        intro: 'Administra las cuentas operativas (cuentas corrientes, caja chica, fondos especiales), sus saldos y movimientos.',
        steps: [
            'Selecciona una cuenta en la tabla para ver su detalle y movimientos recientes.',
            'Crea una cuenta nueva con el formulario lateral, o usa “Editar” para renombrar la seleccionada.'
        ],
        tips: [
            'Los saldos se actualizan en tiempo real con cada ingreso y egreso.',
            'Un administrador puede dar acceso temporal a un miembro con “Compartir”. Dentro de esta sección, el invitado puede hacer lo mismo que un administrador, incluido borrar.'
        ]
    },
    usuarios: {
        title: 'Usuarios',
        intro: 'Crea accesos al sistema y define sus permisos en Authentik.',
        steps: [
            'Usa “Nuevo usuario”, vincúlalo a la persona interna y define una contraseña temporal.',
            'Marca si pertenece a renacer-admin o renacer-puerta y guarda.',
            'Los íconos de cada fila permiten editar, cambiar contraseña, activar/desactivar y dar o quitar permisos de admin.'
        ]
    },
    logs: {
        title: 'Logs',
        intro: 'Historial de ingresos y egresos para auditoría, reportes e impresión de informes.',
        steps: [
            'Filtra por tipo, estado, programa o rango de fechas y presiona “Actualizar”.',
            'Revisa el comparativo global y la tabla de registros.',
            'Usa “Imprimir resumen” para obtener un informe.'
        ],
        tips: [
            'Diferencia = Ingresos − (egresos pecuniarios + egresos no pecuniarios + valor inventario + saldo en fondos). Debería ser cercana a cero.',
            'En “Compras y boletas” puedes abrir la boleta adjunta de cada compra.'
        ]
    },
    dashboardAi: {
        title: 'Dashboard AI',
        intro: 'Pregunta en lenguaje normal. La IA consulta asistencia, campañas, ingresos, egresos, inventario y personas, responde con cifras, tablas y gráficos, y puede hacer en el SGA todo lo que tu cuenta permite.',
        tips: [
            'Puede crear, modificar o borrar registros con tus mismos permisos, pero siempre te pide confirmación antes.',
            'Adjunta fotos, PDF o planillas (botón del clip, arrastrar o pegar): por ejemplo una boleta para registrar una compra o una planilla de personas para cargarlas.',
            'Los miembros solo obtienen respuestas sobre la operación diaria y lo que un administrador les compartió.',
            'Los gráficos se calculan en tu navegador. Para operar, la IA consulta la API con tu sesión, así que puede ver los datos de las fichas que necesite.',
            'Los chats se guardan sólo en este navegador; los archivos adjuntos, sólo mientras la página esté abierta.'
        ]
    },
    tareas: {
        title: 'Tareas',
        intro: 'Organiza el trabajo en un tablero con cuatro columnas: Por hacer, En curso, Lista para verificar y Cerrada.',
        steps: [
            'Presiona “Nueva tarea” o el botón + de Por hacer. Describe la acción y, si quieres, elige responsable, prioridad, fecha límite y registro vinculado.',
            'Arrastra la tarjeta a otra columna para cambiar su estado, o dentro de la misma para ordenarla. En el celular, mantén presionada la tarjeta antes de moverla.',
            'Toca el círculo de la tarjeta para elegir o cambiar al responsable. Un signo + indica que todavía no tiene.',
            'Toca una tarjeta para ver el detalle, editarla, abrir su registro o usar el temporizador.'
        ],
        tips: [
            'Al arrastrar, las columnas a las que no puedes mover esa tarea se ven atenuadas.',
            'Sin arrastrar: usa el menú “Mover a…” de la tarjeta, también con el teclado.',
            'El responsable puede lo mismo que quien creó la tarea: editarla, moverla, cerrarla, reasignarla y medir su tiempo. Puedes encargar tareas a administradores.',
            'Solo los administradores pueden eliminar tareas, desde el detalle.',
            'El orden de las tarjetas es el mismo para todo el equipo.',
            'Tienes un solo temporizador activo: al iniciar otro se detiene el anterior. Cerrar la tarea los detiene todos.',
            'Una tarea cerrada ya no se puede editar ni mover.',
            'Con “Lista” ves las tareas por páginas, incluido el historial de cerradas.'
        ]
    }
};
