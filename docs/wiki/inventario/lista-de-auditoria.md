# Lista de auditoría (SCU3)

La transacción `SCU3` lista los registros de **auditoría**: cada cambio relevante del sistema, con quién lo hizo, cuándo, sobre qué objeto y los valores antes y después. Sirve para investigar una diferencia de stock, un bloqueo, un ajuste o un cambio de accesos. Exige el permiso [`audit.view`](/referencia/permisos#audit-view) y está en el menú en **Logística ▸ Inventario**, junto a la [Lista de movimientos](./lista-de-movimientos).

La auditoría no es solo de inventario: también registra los cambios de depósitos, del catálogo, de proveedores y de usuarios. Cada usuario ve solo los registros que su alcance permite ([quién ve la auditoría](/referencia/reglas-de-negocio#alcance-de-la-auditoria)). Los registros no se modifican ni se borran.

## Selección {#seleccion}

La transacción empieza con una [pantalla de selección](/primeros-pasos/pantallas-de-seleccion). Todos los criterios son opcionales: sin criterios, <kbd>F8</kbd> lista todos los registros que el usuario puede ver.

### Depósito {#warehouse}

Restringe los depósitos con un valor, un rango, varios valores o un patrón con `*`. La [ayuda de búsqueda](/primeros-pasos/ayuda-de-busqueda) (<kbd>F4</kbd>) ofrece los depósitos que el usuario consulta. Se completa con el parámetro [`LGN`](/datos-de-usuario/parametros-de-usuario#lgn).

::: info
Los cambios del catálogo, de proveedores y de usuarios no pertenecen a un depósito. Con un depósito en el criterio no aparecen: bórrelo para verlos.
:::

### Usuario {#user}

Restringe por el código del usuario que hizo el cambio, con un valor, un rango, varios valores o un patrón con `*`. La ayuda de búsqueda (<kbd>F4</kbd>) busca usuarios por código, nombre o email.

### Acción {#audit-action}

Restringe por la acción registrada, por su código (`location.blocked`) o por su texto (**Ubicación bloqueada**). La ayuda de búsqueda (<kbd>F4</kbd>) ofrece las [acciones registradas](#acciones). Un [patrón](/primeros-pasos/pantallas-de-seleccion#patrones) reúne las acciones de un mismo objeto: `user.*` son todos los cambios de usuarios.

### Entidad {#audit-entity}

Restringe por el tipo de objeto cambiado, por su código (`location`) o por su texto (**Ubicación**). La ayuda de búsqueda (<kbd>F4</kbd>) ofrece las entidades: **Operación de stock**, **Ajuste de stock**, **Bloqueo de stock**, **Ubicación**, **Depósito**, **Artículo**, **Proveedor** y **Usuario**.

### Fecha {#date}

Restringe por el día del cambio, con una fecha o un rango de fechas. La fecha se escribe o se elige en el calendario con <kbd>F4</kbd>; cada día abarca de las 00:00 a las 24:00 en la zona horaria del navegador ([fechas](/primeros-pasos/pantallas-de-seleccion#fechas)). Un rango con el desde posterior al hasta no ejecuta ([`RANGE_INVERTED`](/referencia/mensajes#range-inverted)).

## Resultado {#resultado}

La [lista](/primeros-pasos/listas) muestra un registro por fila, del más reciente al más antiguo:

| Columna | Contenido |
| - | - |
| **Fecha y hora** | Cuándo se hizo el cambio |
| **Depósito** | El depósito del cambio; vacío en los cambios que no pertenecen a un depósito |
| **Usuario** | Quién hizo el cambio; vacío si lo hizo un proceso automático del sistema |
| **Acción** | Qué se hizo, por ejemplo **Ubicación bloqueada** |
| **Entidad** | El tipo de objeto cambiado, por ejemplo **Ubicación** |
| **Objeto** | El objeto cambiado: el código de la ubicación o del depósito, el SKU del artículo, el código del usuario o el número de la operación, del ajuste o del proveedor. Un bloqueo de stock se muestra con su número |
| **Operación** | La operación de stock que generó el cambio, si la hay, con enlace a [Visualizar operación](./visualizar-operacion) |

- Se ordena solo por **Fecha y hora**, de la más reciente a la más antigua o al revés.
- La lista no cuenta el total de registros: se recorre por [páginas](/primeros-pasos/listas#paginas) hacia adelante y hacia atrás.
- La [exportación](/primeros-pasos/listas#exportar) toma hasta 5.000 registros; para el resto, restrinja la selección, por ejemplo por fecha.
- Una acción o una entidad que la pantalla no reconoce se muestra con su código.
- <kbd>F3</kbd> vuelve a la selección con los criterios cargados.

## Detalle de un registro {#detalle}

Doble clic o <kbd>Enter</kbd> en una línea abre el detalle del registro:

- **Registro**: los datos de la línea, más la **Dirección IP** del equipo desde el que se hizo el cambio y el **Identificador de la petición**, un número interno que permite encontrar el mismo cambio en los registros técnicos del sistema. Los dos quedan vacíos en un cambio que hizo un proceso automático.
- **Valores**: una fila por cada dato que el registro guarda, con su valor **Antes** y **Después** del cambio. La columna **Modificado** marca los que cambiaron. Un dato que solo existe después del cambio (por ejemplo, al crear un objeto) tiene **Antes** vacío. Los valores se muestran como se grabaron, con sus códigos (`active`, `blocked`).

<kbd>F3</kbd> vuelve a la lista en la misma página.

## Acciones registradas {#acciones}

| Acción | Cuándo se registra | Qué guarda |
| - | - | - |
| **Operación de stock registrada** | Toda operación de stock: transferencia, ajuste, carga inicial o reversión | El número y el tipo de la operación, el motivo, el documento origen, la operación revertida y la cantidad de líneas |
| **Ajuste creado** | [Ajustar stock](./ajustar-stock) | El número del ajuste, la dirección, el motivo, la cantidad de posiciones y cuántas esperan aprobación |
| **Posiciones de ajuste aprobadas** y **Posiciones de ajuste rechazadas** | La decisión sobre las posiciones de un ajuste que esperan aprobación, en la [Lista de solicitudes de ajuste](./lista-de-solicitudes-de-ajuste) | Las posiciones decididas, su estado antes y después, el motivo de la decisión y, al aprobar, la operación que las contabilizó |
| **Stock bloqueado** y **Stock desbloqueado** | [Bloquear o desbloquear stock](./bloquear-o-desbloquear-stock) | Al bloquear, la existencia, la cantidad, el motivo y las notas; al desbloquear, la cantidad desbloqueada, el total desbloqueado y el estado del bloqueo |
| **Umbrales de ajuste modificados** | [Modificar umbrales de ajuste](./modificar-umbrales-de-ajuste) | Los dos umbrales antes y después |
| **Ubicación bloqueada** y **Ubicación desbloqueada** | [Bloquear o desbloquear ubicación](/estructura-del-deposito/bloqueo-de-ubicaciones) | El estado y su motivo antes y después |
| **Depósito activado** y **Depósito desactivado** | [Modificar depósito](/estructura-del-deposito/modificar-deposito) | Si estaba activo antes y después |
| **Estado del artículo modificado** | [Modificar catálogo](/catalogo/modificar-catalogo) | El estado antes y después |
| **Proveedor activado** y **Proveedor desactivado** | [Modificar proveedor](/proveedores/modificar-proveedor) | Si estaba activo antes y después |
| **Usuario creado** | [Crear usuario](/usuarios/crear-usuario) | El código, el email, los roles y los depósitos asignados |
| **Usuario activado**, **Usuario desactivado**, **Roles modificados** y **Depósitos del usuario modificados** | [Modificar usuario](/usuarios/modificar-usuario) | El dato cambiado antes y después; los depósitos, por su identificador interno |
| **Contraseña reseteada** | [Modificar usuario](/usuarios/modificar-usuario#contrasena-inicial), al fijar una contraseña inicial | Nada más que el hecho: la contraseña nunca se guarda en la auditoría |
| **Contraseña cambiada** | El cambio de contraseña del propio usuario, [al ingresar](/primeros-pasos/ingreso#cambio-obligatorio) o desde sus [parámetros de usuario](/datos-de-usuario/parametros-de-usuario#contrasena) | Nada más que el hecho |
