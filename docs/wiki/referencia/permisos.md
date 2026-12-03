# Permisos y roles

Un **permiso** habilita una acción concreta, por ejemplo bloquear ubicaciones. Los permisos no se asignan uno por uno: el administrador asigna **roles**, y cada rol reúne los permisos de un puesto de trabajo. El menú muestra solo las transacciones que los permisos del usuario habilitan, y el servidor vuelve a controlar cada operación ([`FORBIDDEN`](./mensajes#forbidden)).

Esta página lista los permisos que usan las funciones disponibles hoy. Los de recepción, pedidos, picking, despacho e inventario físico se suman con esas funciones.

## Roles {#roles}

| Rol | Puesto |
| - | - |
| Administrador | Configura el sistema y puede operar en todos los depósitos. Tiene todos los permisos |
| Gerente de operaciones | Controla la operación de todos los depósitos, por encima de los supervisores: aprueba, fija los umbrales de ajuste y carga el stock inicial, sin la operación diaria ni la administración de usuarios. Tiene [`warehouses.operate_all`](#warehouses-operate-all) |
| Jefe de operaciones | Tiene los mismos permisos que el Gerente de operaciones, pero solo en los depósitos que tiene asignados |
| Supervisor | Supervisa la operación del depósito: aprueba, revierte y bloquea |
| Operador | Ejecuta las tareas del depósito |
| Compras | Gestiona proveedores y órdenes de compra |
| Auditor | Consulta la información, los usuarios, los roles y la auditoría |

## Depósitos {#depositos}

Cada usuario opera en los depósitos que tiene asignados. Consultar un depósito no asignado exige `warehouses.view_all`; operar en él, `warehouses.operate_all`.

### `warehouses.view_all` {#warehouses-view-all}

Consultar todos los depósitos, con sus zonas, ubicaciones y su información, sin tenerlos asignados. Lo tienen todos los roles, para ubicar mercadería entre depósitos.

### `warehouses.operate_all` {#warehouses-operate-all}

Operar en todos los depósitos sin tenerlos asignados. Lo tienen el Administrador y el Gerente de operaciones.

### `warehouses.manage` {#warehouses-manage}

Crear, modificar, activar y desactivar depósitos. Solo lo tiene el Administrador.

## Ubicaciones {#ubicaciones}

### `locations.manage` {#locations-manage}

Crear, modificar, activar y desactivar zonas y ubicaciones, incluida la creación de múltiples ubicaciones por rango, en los depósitos donde el usuario opera. Lo tienen el Administrador y el Supervisor.

### `locations.block` {#locations-block}

Bloquear y desbloquear ubicaciones, con un motivo. Lo tienen el Administrador y el Supervisor.

## Catálogo y proveedores {#catalogo}

Consultar el catálogo no exige permiso: alcanza con la sesión.

### `catalog.manage` {#catalog-manage}

Crear y modificar categorías, unidades de medida y los datos generales de los artículos, incluido su estado. No incluye los datos de un artículo en un depósito, que tienen sus propios permisos. Solo lo tiene el Administrador.

### `catalog.min_stock.manage` {#catalog-min-stock-manage}

Modificar el stock mínimo de un artículo en los depósitos donde el usuario opera: [Gestionar stock mínimo](/inventario/stock-minimo) y [Modificar stock mínimo](/inventario/modificar-stock-minimo). Lo tienen el Administrador y el Supervisor.

### `suppliers.manage` {#suppliers-manage}

Crear, modificar, activar y desactivar proveedores, y vincularlos con los artículos que proveen. Lo tienen el Administrador y Compras.

## Inventario {#inventario}

### `inventory.transfer` {#inventory-transfer}

Mover stock entre ubicaciones de un depósito donde el usuario opera, con [Transferir stock](/inventario/transferir-stock) y el movimiento [931](./movimientos#mov-931). Lo tienen el Administrador, el Supervisor y el Operador.

### `inventory.adjust` {#inventory-adjust}

Ajustar el stock con un motivo en los depósitos donde el usuario opera, con [Ajustar stock](/inventario/ajustar-stock) y los movimientos [551](./movimientos#mov-551), [711](./movimientos#mov-711) y [712](./movimientos#mov-712). Una posición que supera el umbral de aprobación de su artículo espera la aprobación de otro usuario. Lo tienen el Administrador y el Supervisor.

### `inventory.adjust.approve` {#inventory-adjust-approve}

Aprobar o rechazar las posiciones de ajuste que superan el umbral de aprobación de su artículo, en los depósitos donde el usuario opera, con la [Lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste). Nadie decide sobre su propio ajuste, aunque tenga este permiso. Quien lo tiene recibe en su bandeja el aviso de cada ajuste con posiciones pendientes en esos depósitos. Lo tienen el Administrador, el Gerente de operaciones, el Jefe de operaciones y el Supervisor.

### `inventory.block` {#inventory-block}

Bloquear stock en cuarentena y desbloquearlo en los depósitos donde el usuario opera, con [Bloquear o desbloquear stock](/inventario/bloquear-o-desbloquear-stock). Lo tienen el Administrador y el Supervisor.

### `inventory.reverse` {#inventory-reverse}

Revertir, por posición y por cantidad, una transferencia, un ajuste o una carga inicial en los depósitos donde el usuario opera, con [Revertir operación](/inventario/revertir-operacion). Lo tienen el Administrador y el Supervisor.

### `inventory.thresholds.manage` {#inventory-thresholds-manage}

Fijar los umbrales de aprobación de ajustes de un artículo en los depósitos donde el usuario opera: [Gestionar umbrales de ajuste](/inventario/umbrales-de-ajuste) y [Modificar umbrales de ajuste](/inventario/modificar-umbrales-de-ajuste). Es un control central: quien ajusta stock no fija su propio umbral. Lo tienen el Administrador, el Gerente de operaciones y el Jefe de operaciones.

### `inventory.initial_load` {#inventory-initial-load}

Cargar el stock inicial de los artículos en los depósitos donde el usuario opera, con [Cargar stock inicial](/inventario/cargar-stock-inicial) y el movimiento [561](./movimientos#mov-561). La carga no pasa por el umbral de aprobación de los ajustes, por eso el permiso queda reservado. Lo tienen el Administrador, el Gerente de operaciones y el Jefe de operaciones.

## Usuarios {#usuarios}

### `users.view` {#users-view}

Consultar usuarios, con sus roles y depósitos, y los roles con sus permisos: [Visualizar usuario](/usuarios/visualizar-usuario), [Lista de usuarios](/usuarios/lista-de-usuarios) y [Visualizar rol](/roles/visualizar-rol). No permite cambiar nada. Lo tienen el Administrador y el Auditor.

### `users.manage` {#users-manage}

Crear y modificar usuarios, asignar roles, depósitos y contraseñas iniciales, y activar o desactivar cuentas: [Gestionar usuarios](/usuarios/usuarios), [Crear usuario](/usuarios/crear-usuario) y [Modificar usuario](/usuarios/modificar-usuario). Incluye la consulta de usuarios y roles. Solo lo tiene el Administrador.

Nadie modifica sus propios roles, y solo se asignan o quitan roles cuyos permisos tiene quien hace el cambio.

## Auditoría {#auditoria}

### `audit.view` {#audit-view}

Consultar los registros de auditoría con la [Lista de auditoría](/inventario/lista-de-auditoria): quién cambió qué, cuándo y con qué valores antes y después. No permite cambiar nada. Qué registros ve cada usuario depende además de sus depósitos y de [`users.view`](#users-view) ([quién ve la auditoría](./reglas-de-negocio#alcance-de-la-auditoria)). Lo tienen el Administrador, el Gerente de operaciones, el Jefe de operaciones, el Supervisor y el Auditor.
