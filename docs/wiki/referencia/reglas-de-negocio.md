# Reglas de negocio

Una **regla de negocio** es una condición que el sistema controla siempre, en cualquier transacción y para cualquier usuario: si una acción no la cumple, no se realiza y la barra de estado informa el mensaje que corresponde. Esta página reúne las reglas que el sistema aplica hoy, agrupadas por tema, con el motivo de cada una y los mensajes con que se informa. Cada página de transacción explica, además, los controles propios de sus campos.

| Tema | Reglas |
| - | - |
| [Acceso a los depósitos](#acceso) | [Consulta y operación por depósito](#alcance-por-deposito), [Quién ve la auditoría](#alcance-de-la-auditoria) |
| [Depósitos](#depositos) | [Un depósito inactivo no admite operaciones](#deposito-inactivo), [Una ubicación con stock no se desactiva](#ubicacion-con-stock) |
| [Datos maestros](#datos-maestros) | [Los datos maestros no se borran](#bajas-logicas), [Jerarquía de categorías](#jerarquia-de-categorias) |
| [Usuarios y seguridad](#usuarios) | [Contraseña inicial](#contrasena-inicial), [Usuario inactivo](#usuario-inactivo), [Siempre hay un administrador](#ultimo-administrador), [Sin escalada de privilegios](#sin-escalada-de-privilegios), [Roles críticos](#roles-criticos) |
| [Stock](#stock) | [Cantidades del stock](#cantidades-del-stock), [El libro de movimientos](#libro-de-movimientos), [Un documento se contabiliza completo](#documento-completo), [Ubicaciones que admiten movimientos](#ubicaciones-que-admiten-movimientos), [Reversión por posición y cantidad](#reversion), [Stock en cuarentena](#stock-en-cuarentena) |
| [Controles de inventario](#controles-de-inventario) | [Motivos de un ajuste](#motivos-de-ajuste), [Ajustes que esperan aprobación](#ajuste-con-aprobacion), [Quién fija los umbrales de ajuste](#umbrales-de-ajuste) |
| [Bandeja de entrada](#bandeja-de-entrada) | [Retención de la bandeja](#retencion-de-la-bandeja) |

## Acceso a los depósitos {#acceso}

### Consulta y operación por depósito {#alcance-por-deposito}

Un usuario opera solo en los depósitos que tiene asignados en su ficha. Con el permiso [`warehouses.operate_all`](./permisos#warehouses-operate-all) opera en todos. Consultar es distinto de operar: con [`warehouses.view_all`](./permisos#warehouses-view-all) el usuario ve los datos de todos los depósitos, para ubicar mercadería en otro, aunque no pueda modificarlos.

**Por qué:** cada depósito tiene su propio personal responsable. Ver los demás ayuda a coordinar; modificarlos no corresponde.

**Mensajes:** un depósito que el usuario no puede ver se informa como inexistente. Una acción sobre un depósito que ve pero en el que no opera se rechaza con [`WAREHOUSE_NOT_ASSIGNED`](./mensajes#warehouse-not-assigned).

### Quién ve la auditoría {#alcance-de-la-auditoria}

La [Lista de auditoría](/inventario/lista-de-auditoria) exige [`audit.view`](./permisos#audit-view), y dentro de ella cada usuario ve:

- los registros de un depósito, si puede consultar ese depósito;
- los registros que no pertenecen a un depósito (cambios del catálogo, de proveedores y de usuarios), solo si consulta todos los depósitos con [`warehouses.view_all`](./permisos#warehouses-view-all);
- los registros de cambios de usuarios, solo si además puede consultar usuarios con [`users.view`](./permisos#users-view).

Los registros de auditoría no se modifican ni se borran.

**Por qué:** la auditoría no puede mostrar lo que el resto del sistema le oculta al usuario. Un supervisor no consulta usuarios, así que tampoco ve por la auditoría los cambios de roles y depósitos de otros usuarios.

**Mensajes:** sin `audit.view`, la transacción no se abre y el servidor rechaza la consulta con [`FORBIDDEN`](./mensajes#forbidden).

## Depósitos {#depositos}

### Un depósito inactivo no admite operaciones {#deposito-inactivo}

Un depósito [inactivo](./estados#warehouse-inactive) no admite operaciones, como bloquear o desbloquear ubicaciones. Se sigue consultando con su historial y admite el mantenimiento de sus zonas y ubicaciones. Solo se desactiva cuando ninguna de sus ubicaciones tiene stock físico; la reactivación no tiene condiciones.

**Por qué:** desactivar un depósito lo saca de la operación sin perder su historia. Si conservara stock, esa mercadería quedaría inmovilizada: un depósito inactivo no admite el movimiento que la sacaría.

**Mensajes:** [`WAREHOUSE_INACTIVE`](./mensajes#warehouse-inactive), [`WAREHOUSE_NOT_EMPTY`](./mensajes#warehouse-not-empty).

### Una ubicación con stock no se desactiva {#ubicacion-con-stock}

Una ubicación pasa a [inactiva](./estados#location-inactive) solo cuando no tiene stock físico de ningún artículo. Lo reservado y lo bloqueado forman parte del stock físico, así que también lo impiden. Una ubicación que tuvo stock y quedó en cero sí se desactiva.

**Por qué:** una ubicación inactiva no admite movimientos. Si conservara stock, esa mercadería quedaría inmovilizada.

**Mensajes:** [`LOCATION_NOT_EMPTY`](./mensajes#location-not-empty).

## Datos maestros {#datos-maestros}

### Los datos maestros no se borran {#bajas-logicas}

Depósitos, usuarios, proveedores y categorías no se eliminan: se desactivan o dejan de usarse, según su [estado](./estados). El registro sigue visible en las consultas.

**Por qué:** los movimientos, las auditorías y los documentos ya registrados los nombran, y tienen que seguir leyéndose igual.

### Jerarquía de categorías {#jerarquia-de-categorias}

Las categorías forman un árbol de hasta 5 niveles, contando la categoría raíz. El nombre de una categoría es único entre las que tienen el mismo padre. Al mover una categoría se mueve con todas sus subcategorías: el padre nuevo no puede ser ella misma ni una de sus subcategorías, y la rama movida no puede pasar del nivel 5.

**Por qué:** un árbol sin ciclos y de profundidad acotada se recorre y se filtra siempre igual.

**Mensajes:** [`CATEGORY_HIERARCHY_CYCLE`](./mensajes#category-hierarchy-cycle), [`CATEGORY_HIERARCHY_TOO_DEEP`](./mensajes#category-hierarchy-too-deep). Un nombre repetido se marca en el campo **Nombre** con [`VALIDATION_FAILED`](./mensajes#validation-failed).

## Usuarios y seguridad {#usuarios}

### Contraseña inicial {#contrasena-inicial}

La contraseña que fija un administrador, al [crear el usuario](/usuarios/crear-usuario) o al [restablecerla](/usuarios/modificar-usuario#contrasena-inicial), es inicial: hasta cambiarla, el usuario no puede operar. El cambio pide la contraseña actual, no admite repetirla y exige al menos 12 caracteres. Restablecer la contraseña cierra las sesiones abiertas del usuario.

**Por qué:** solo el usuario conoce la contraseña con la que opera; la que conoce el administrador sirve únicamente para el primer ingreso.

**Mensajes:** [`PASSWORD_CHANGE_REQUIRED`](./mensajes#password-change-required).

### Usuario inactivo {#usuario-inactivo}

Un usuario [inactivo](./estados#user-inactive) no puede ingresar, y desactivarlo cierra sus sesiones abiertas. Nadie puede desactivarse a sí mismo.

**Por qué:** quien deja de trabajar en el depósito pierde el acceso en el momento, sin perder su historia.

**Mensajes:** [`USER_INACTIVE`](./mensajes#user-inactive) y [`SELF_DEACTIVATION_NOT_ALLOWED`](./mensajes#self-deactivation-not-allowed).

### Siempre hay un administrador {#ultimo-administrador}

Siempre queda al menos un usuario activo con el rol Administrador. Un cambio de roles o de estado que dejaría el sistema sin ninguno se rechaza, también cuando dos administradores se quitan el rol al mismo tiempo.

**Por qué:** sin un administrador activo nadie podría dar de alta usuarios ni asignar roles.

**Mensajes:** [`LAST_ADMINISTRATOR`](./mensajes#last-administrator).

### Sin escalada de privilegios {#sin-escalada-de-privilegios}

Nadie cambia sus propios roles. Solo se asignan o quitan roles cuyos permisos tiene quien hace el cambio, y solo se administra a un usuario cuyos permisos tiene también quien lo administra.

**Por qué:** un usuario no puede darse ni dar a otro más acceso del que tiene. Restablecer la contraseña de alguien con más permisos equivaldría a tomar su cuenta.

**Mensajes:** [`FORBIDDEN`](./mensajes#forbidden).

### Roles críticos {#roles-criticos}

Los roles **Administrador**, **Gerente de operaciones** y **Jefe de operaciones** son críticos: administran el sistema o controlan la operación por encima de los supervisores. Asignarlos a un usuario que no los tenía exige escribir una frase de confirmación al grabar la ficha, y cada asignación deja un aviso en la [bandeja de entrada](/primeros-pasos/bandeja-de-entrada#avisos) de todos los administradores activos, incluido quien la hizo.

**Por qué:** un rol crítico da mucho acceso de una vez; la frase evita asignarlo por error y el aviso permite que los demás administradores controlen la asignación.

**Mensajes:** [`CRITICAL_ROLE_CONFIRMATION_REQUIRED`](./mensajes#critical-role-confirmation-required).

## Stock {#stock}

### Cantidades del stock {#cantidades-del-stock}

Cada existencia, la cantidad de un artículo en una ubicación, tiene cuatro cantidades en la unidad base del artículo:

- **Físico**: lo que está en la ubicación. Nunca es negativo.
- **Reservado**: la parte del físico comprometida para un pedido.
- **Bloqueado**: la parte del físico en cuarentena.
- **Disponible**: físico menos reservado menos bloqueado. Es lo único que se puede retirar, reservar o bloquear.

Lo reservado y lo bloqueado forman parte del físico: juntos nunca lo superan, así que el disponible tampoco es negativo.

**Por qué:** si el sistema permitiera usar mercadería ya comprometida o en cuarentena, dos operaciones podrían contar con la misma unidad, o se despacharía mercadería que no se debe usar.

**Mensajes:** [`INSUFFICIENT_STOCK`](./mensajes#insufficient-stock) y [`RESERVED_STOCK_NOT_AVAILABLE`](./mensajes#reserved-stock-not-available).

### El libro de movimientos {#libro-de-movimientos}

Todo cambio de stock queda registrado como una operación con sus [movimientos](/referencia/movimientos), y el físico de cada existencia es la suma de sus movimientos. Los movimientos no se modifican ni se borran: un error se corrige con una **reversión**, que es otra operación con movimientos de sentido contrario. La operación original no cambia; muestra cuánto se revirtió de cada movimiento y cuánto sigue vigente.

**Por qué:** el libro es la historia del stock. Si un movimiento pudiera cambiarse o borrarse, el físico dejaría de poder explicarse y se perdería quién hizo qué y cuándo.

**Dónde se ve:** en la [Lista de stock](/inventario/lista-de-stock).

### Un documento se contabiliza completo {#documento-completo}

Un documento que mueve stock, como una [transferencia](/inventario/transferir-stock), un [ajuste](/inventario/ajustar-stock), una [carga inicial](/inventario/cargar-stock-inicial) o una [reversión](/inventario/revertir-operacion), se contabiliza con todas sus posiciones o con ninguna: si una posición no cumple una regla, no se registra ningún movimiento del documento. En un ajuste, las posiciones que [esperan aprobación](#ajuste-con-aprobacion) quedan pendientes y las demás se contabilizan juntas. Cada documento se registra una sola vez, aunque llegue repetido por un reenvío después de un corte de conexión.

**Por qué:** una tarea real, como reacomodar una estantería, no puede quedar hecha a medias en el libro, y un reenvío no puede duplicar el stock que se movió.

**Mensajes:** el de la regla que no se cumple, con el número de la posición; [`IDEMPOTENCY_REQUEST_IN_PROGRESS`](./mensajes#idempotency-request-in-progress), [`IDEMPOTENCY_KEY_REUSED`](./mensajes#idempotency-key-reused) y [`POSTING_RESULT_UNKNOWN`](./mensajes#posting-result-unknown).

### Ubicaciones que admiten movimientos {#ubicaciones-que-admiten-movimientos}

Solo una ubicación activa admite movimientos: una bloqueada, en conteo o inactiva no recibe ni entrega stock. Una ubicación con capacidad máxima no recibe más unidades que esa capacidad. Las ubicaciones de sistema (RECEPCION, PACKING y DESPACHO) solo las cargan sus propios procesos, así que no son destino de una transferencia, de un ajuste de entrada ni de una carga inicial; un ajuste de salida sí las admite, porque registra una pérdida real. Una transferencia no tiene el mismo origen y destino.

**Por qué:** una ubicación bloqueada o en conteo tiene una razón para no moverse; superar la capacidad deja mercadería que físicamente no entra, y cargar a mano una ubicación de sistema rompería el circuito de recepción y despacho.

**Mensajes:** [`LOCATION_BLOCKED`](./mensajes#location-blocked), [`LOCATION_CAPACITY_EXCEEDED`](./mensajes#location-capacity-exceeded), [`SYSTEM_LOCATION_NOT_ALLOWED`](./mensajes#system-location-not-allowed) y [`SAME_SOURCE_AND_DESTINATION`](./mensajes#same-source-and-destination).

### Reversión por posición y cantidad {#reversion}

Una operación registrada por error se corrige con una reversión, que es otra operación: la original no cambia. Se revierte por posición y por cantidad, en una o varias veces, hasta agotar el saldo de cada posición, que es lo original menos lo ya revertido. Las dos partes de una posición de transferencia (salida del origen y entrada en el destino) se revierten juntas y por la misma cantidad. Una reversión lleva siempre su motivo. Revertir una entrada retira stock, así que solo se puede revertir lo que sigue disponible en la ubicación. Una reversión no se revierte, y la operación de un documento se revierte desde su documento.

**Por qué:** el libro conserva la historia completa; corregir con otra operación deja a la vista qué se hizo, qué se corrigió, quién y por qué. Revertir por cantidad evita deshacer y volver a cargar una operación entera por un error en una parte.

**Mensajes:** [`REVERSAL_EXCEEDS_REMAINING`](./mensajes#reversal-exceeds-remaining), [`OPERATION_NOT_REVERSIBLE`](./mensajes#operation-not-reversible), [`OPERATION_FULLY_REVERSED`](./mensajes#operation-fully-reversed) e [`INSUFFICIENT_STOCK`](./mensajes#insufficient-stock).

**Dónde se ve:** en [Revertir operación](/inventario/revertir-operacion) y en [Visualizar operación](/inventario/visualizar-operacion), que muestra original, revertido y vigente por movimiento.

### Stock en cuarentena {#stock-en-cuarentena}

Un bloqueo de stock aparta una cantidad del disponible de una existencia, con un motivo, sin moverla: la mercadería sigue en su ubicación y cuenta en el físico, pero no se retira, no se transfiere ni se reserva hasta que se desbloquea. Solo se bloquea lo disponible. Con el motivo Otro, las notas son obligatorias. Bloquear y desbloquear no generan movimientos en el libro y no dependen del estado de la ubicación ni del artículo, porque no mueven stock; varios bloqueos o desbloqueos juntos se graban todos o ninguno.

**Por qué:** la mercadería dudosa (humedad, un golpe, un control de calidad pendiente) no se puede despachar ni usar, pero tampoco desapareció; apartarla sin moverla la deja a la vista y fuera del disponible hasta que se decide qué hacer.

**Mensajes:** [`INSUFFICIENT_STOCK`](./mensajes#insufficient-stock), [`RESERVED_STOCK_NOT_AVAILABLE`](./mensajes#reserved-stock-not-available), [`STOCK_BLOCK_NOT_ACTIVE`](./mensajes#stock-block-not-active) y [`STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING`](./mensajes#stock-block-release-exceeds-remaining).

**Dónde se ve:** en [Bloquear o desbloquear stock](/inventario/bloquear-o-desbloquear-stock) y en la columna **Bloqueado** de la [Lista de stock](/inventario/lista-de-stock).

## Controles de inventario {#controles-de-inventario}

### Motivos de un ajuste {#motivos-de-ajuste}

Todo [ajuste](/inventario/ajustar-stock) lleva un motivo de una lista cerrada, que depende de la dirección: una entrada es por **Sobrante** o por **Corrección**; una salida, por **Daño**, por **Pérdida** o por **Corrección**. El motivo decide el [código de movimiento](./movimientos#ajustes): 712 para las entradas, 551 para el daño y 711 para la pérdida y la corrección de salida. Un documento lleva un solo motivo.

**Por qué:** el motivo explica cada diferencia de inventario y permite separar las bajas por daño de las pérdidas y de las correcciones de carga.

**Mensajes:** [`VALIDATION_FAILED`](./mensajes#validation-failed) si el motivo no corresponde a la dirección.

### Ajustes que esperan aprobación {#ajuste-con-aprobacion}

Una posición de un ajuste cuya cantidad supera el [umbral de aprobación](/inventario/umbrales-de-ajuste) de su artículo para esa dirección en el depósito no mueve stock: queda pendiente hasta que otro usuario con el permiso `inventory.adjust.approve` la aprueba o la rechaza. Quien creó el ajuste no decide sobre él. Una cantidad igual al umbral, o un artículo sin umbral, se contabiliza en el momento. Al aprobarse, la posición se contabiliza con los mismos controles de stock y de ubicación que cualquier movimiento.

**Por qué:** un ajuste grande cambia el valor del inventario sin un documento externo que lo respalde; un segundo usuario lo revisa antes de registrarlo.

Las solicitudes se aprueban o se rechazan en la [Lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste), y quienes pueden decidirlas reciben un aviso en su bandeja de entrada.

**Mensajes:** el mensaje S de [Ajustar stock](/inventario/ajustar-stock#contabilizar) informa cuántas posiciones esperan aprobación. [`SELF_APPROVAL_NOT_ALLOWED`](./mensajes#self-approval-not-allowed) si quien registró el ajuste quiere decidirlo; [`ADJUSTMENT_ITEM_NOT_PENDING`](./mensajes#adjustment-item-not-pending) si la posición ya se decidió.

### Quién fija los umbrales de ajuste {#umbrales-de-ajuste}

Los [umbrales de ajuste](/inventario/umbrales-de-ajuste) de un artículo en un depósito los fija solo quien tiene [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage), en los depósitos donde opera. Quien ajusta stock no fija su propio umbral. Cada cambio de umbral queda auditado.

**Por qué:** el umbral es el control sobre los ajustes; quien opera no fija el control de su propia operación.

**Mensajes:** [`FORBIDDEN`](./mensajes#forbidden).

## Bandeja de entrada {#bandeja-de-entrada}

### Retención de la bandeja {#retencion-de-la-bandeja}

Cada usuario ve y marca solo los avisos de su [bandeja de entrada](/primeros-pasos/bandeja-de-entrada). Archivar un aviso lo marca leído. Los avisos archivados se borran a los 90 días de archivados; los de la carpeta **Entrada** se conservan hasta que el usuario los archiva.

**Por qué:** un aviso archivado ya fue atendido, y la bandeja no es el registro de auditoría: los cambios que originan los avisos quedan auditados aparte.

**Mensajes:** [`VALIDATION_FAILED`](./mensajes#validation-failed) si la marca incluye un aviso que no es del usuario.
