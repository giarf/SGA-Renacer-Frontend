# SGA Renacer Frontend

Aplicación Vue 3 + Vite para gestión operativa de donaciones, compras, entidades, familias, solicitudes, inventario y cuentas.

## Asistencia en Comunidad

En **Comunidad → Asistencia**, crea un evento con nombre y fecha. La lista comienza vacía: busca personas por nombre o RUT y selecciónalas cuando lleguen. “Nueva persona” reutiliza el formulario existente y agrega a la persona creada al evento, incluso si no tiene RUT.

Cada evento admite columnas de **Sí/No**, **Texto** y **Número**, con nombres libres. Las casillas se guardan al marcarlas; texto y números al salir del campo o presionar Enter. Los encabezados muestran conteos y sumas del evento completo, aunque la tabla esté filtrada.

“Copiar enlace” permite abrir el mismo evento en otro equipo con acceso. La lista se actualiza cada tres segundos mientras está visible. Las altas repetidas no se duplican y una edición simultánea de la misma casilla muestra un conflicto para revisar el valor actual. Las ediciones de texto en curso se conservan durante las actualizaciones.

Los administradores ven y crean todos los eventos; un miembro solo ve los que le compartieron (ver [Accesos compartidos](#accesos-compartidos)). Las eliminaciones requieren confirmación en pantalla. Para habilitarlo en producción, desplegar primero el backend con las rutas `/api/asistencia/eventos` y luego este frontend.

## Accesos compartidos

Un administrador puede dar a un miembro acceso a algo puntual con el botón **Compartir**, con vencimiento opcional, y sacarlo cuando quiera desde el mismo diálogo.

- **Asistencia** y **Campañas** se comparten por registro: un miembro solo ve los eventos y campañas compartidos con él.
- **Entidades**, **Familias**, **Catálogo** y **Cuentas** se comparten como sección completa; sin eso no aparecen en el menú.
- Dentro de lo compartido, el invitado puede hacer lo mismo que un administrador, incluido borrar. Solo los administradores comparten y crean eventos o campañas.
- Usuarios y Logs son solo para administradores. La operación diaria, Solicitudes y Tareas siguen disponibles para los miembros. Sin la sección Cuentas, los formularios muestran las cuentas sin saldo.

`src/auth/accesos.ts` consulta `GET /api/accesos/mios` al navegar y al volver a la pestaña. Solo decide qué se muestra: los permisos los aplica el backend. Si la consulta falla no se muestra ninguna sección compartida. Para habilitarlo, desplegar primero el backend con las rutas `/api/accesos`.

Verificar la conversión de fechas de vencimiento con `pnpm test:vencimiento`.

## Desarrollo

La asignación automática del responsable usa un correo exacto y único o una coincidencia única de nombre y apellido con los datos de Authentik. Compara palabras completas, tolerando tildes, mayúsculas y nombres adicionales registrados. No utiliza el primer resultado de una búsqueda parcial ni el nombre de usuario como sustituto del nombre completo. Si hay homónimos o no existe coincidencia, el formulario avisa y deja el responsable sin asignar.

Los borradores conservan los datos de la operación, pero el responsable se identifica nuevamente al abrir el formulario para evitar recuperar una asignación antigua o de otra sesión. La selección manual sigue disponible para administradores.

Verificar la selección de responsables con `pnpm test:responsible` y la aplicación con `pnpm build`.

```bash
pnpm install
pnpm dev
```

## Producción

```bash
pnpm build
```

## Deploy

Nixpacks/Coolify usa `nixpacks.toml`: instala con `pnpm install --frozen-lockfile`, compila con `pnpm build` y sirve `dist` con `pnpm start` en `$PORT`.

El proyecto usa `pnpm-lock.yaml`; no mantener `package-lock.json` en este repositorio.
