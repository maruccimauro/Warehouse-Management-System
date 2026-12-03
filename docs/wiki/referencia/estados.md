# Estados

El estado de un objeto define qué operaciones admite. Esta página explica cada estado y los cambios posibles entre ellos. Un cambio no permitido se rechaza con [`INVALID_STATE_TRANSITION`](./mensajes#invalid-state-transition).

## Depósito {#warehouse}

| Desde | Hacia | Quién lo hace |
| - | - | - |
| Activo | Inactivo | Quien tiene [`warehouses.manage`](./permisos#warehouses-manage), si el depósito no tiene stock físico |
| Inactivo | Activo | Quien tiene [`warehouses.manage`](./permisos#warehouses-manage) |

Un depósito no se borra: se desactiva. Los dos cambios quedan auditados.

### Activo {#warehouse-active}

Admite todas las operaciones. Un depósito nuevo nace activo, con sus ubicaciones de sistema (RECEPCION, DESPACHO y PACKING) ya creadas.

### Inactivo {#warehouse-inactive}

No admite operaciones, como bloquear o desbloquear ubicaciones ([`WAREHOUSE_INACTIVE`](./mensajes#warehouse-inactive)). Se consulta con su historial y admite el mantenimiento de zonas y ubicaciones. Un depósito con stock físico no se desactiva ([`WAREHOUSE_NOT_EMPTY`](./mensajes#warehouse-not-empty)).

## Ubicación {#location}

| Desde | Hacia | Quién lo hace |
| - | - | - |
| Activa | Bloqueada | Quien tiene [`locations.block`](./permisos#locations-block), con un motivo |
| Bloqueada | Activa | Quien tiene [`locations.block`](./permisos#locations-block) |
| Activa | Inactiva | Quien tiene [`locations.manage`](./permisos#locations-manage), si la ubicación no tiene stock físico |
| Inactiva | Activa | Quien tiene [`locations.manage`](./permisos#locations-manage) |
| Activa | En conteo | El sistema, al iniciar un inventario físico |
| En conteo | Activa | El sistema, al aprobar o cancelar el inventario físico |

Bloqueada y en conteo no se encadenan: no se bloquea una ubicación en conteo ni se cuenta una bloqueada. Una ubicación bloqueada o en conteo tampoco se desactiva; primero vuelve a activa.

### Activa {#location-active}

Admite movimientos de entrada y de salida. Es el único estado que los admite.

### Bloqueada {#location-blocked}

No admite movimientos, por ejemplo por una estantería dañada. El bloqueo exige un motivo y queda auditado. Las ubicaciones de sistema también se pueden bloquear.

### En conteo {#location-counting}

La ubicación está dentro de un inventario físico en curso y no admite movimientos hasta que el inventario se aprueba o se cancela.

### Inactiva {#location-inactive}

La ubicación dejó de usarse. No admite movimientos y no se ofrece para operar. Una ubicación de sistema no se puede desactivar, y una con stock físico tampoco ([`LOCATION_NOT_EMPTY`](./mensajes#location-not-empty)).

## Artículo {#product}

Los cambios entre los tres estados son libres y los hace quien tiene [`catalog.manage`](./permisos#catalog-manage); quedan auditados.

### Activo {#product-active}

Admite todas las operaciones.

### Discontinuado {#product-discontinued}

No admite documentos nuevos (órdenes de compra y pedidos), pero deja terminar los abiertos para agotar el stock: la recepción de una orden aprobada, el picking, el despacho, los ajustes y el inventario físico.

### Bloqueado {#product-blocked}

No admite movimientos, salvo el inventario físico y los ajustes, que sirven para corregir.

## Proveedor {#supplier}

Los cambios entre activo e inactivo son libres y los hace quien tiene [`suppliers.manage`](./permisos#suppliers-manage); quedan auditados. Un proveedor no se borra.

### Activo {#supplier-active}

Admite órdenes de compra nuevas.

### Inactivo {#supplier-inactive}

No admite órdenes de compra nuevas y deja terminar las abiertas. Admite el mantenimiento de sus datos y de sus artículos.

## Usuario {#user}

El administrador activa y desactiva usuarios con [`users.manage`](./permisos#users-manage), en [Modificar usuario](/usuarios/modificar-usuario). Un usuario no se borra, no puede desactivarse a sí mismo y siempre queda al menos un administrador activo.

### Activo {#user-active}

Puede ingresar al sistema.

### Inactivo {#user-inactive}

No puede ingresar ([`USER_INACTIVE`](./mensajes#user-inactive)) y sus sesiones abiertas se cierran al desactivarlo.

## Posición de ajuste {#adjustment-item}

Cada posición de un [documento de ajuste](/inventario/visualizar-documento-de-ajuste) tiene su propio estado. Nace **Contabilizada** si su cantidad no supera el umbral de aprobación de su artículo, o **Pendiente** si lo supera ([ajustes que esperan aprobación](/referencia/reglas-de-negocio#ajuste-con-aprobacion)).

| Desde | Hacia | Quién lo hace |
| - | - | - |
| Pendiente | Aprobada | Otro usuario con [`inventory.adjust.approve`](./permisos#inventory-adjust-approve) que opera en el depósito, nunca quien registró el ajuste, en la [lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste) |
| Pendiente | Rechazada | El mismo, con un motivo obligatorio |

Una posición contabilizada, aprobada o rechazada no cambia más.

### Contabilizada {#adjustment-item-posted}

Se contabilizó al registrar el documento, sin pedir aprobación: el stock ya cambió y la posición tiene su operación.

### Pendiente {#adjustment-item-pending}

Superó el umbral y espera la decisión de otro usuario. No mueve stock ni lo aparta: la disponibilidad se controla recién al aprobarla.

### Aprobada {#adjustment-item-approved}

Otro usuario la aprobó y el sistema la contabilizó en una operación nueva del documento.

### Rechazada {#adjustment-item-rejected}

Otro usuario la rechazó con un motivo. No movió stock y no se puede volver a decidir; si el ajuste corresponde, se registra un documento nuevo.

## Bloqueo de stock {#stock-block}

| Desde | Hacia | Quién lo hace |
| - | - | - |
| Activo | Liberado | Quien tiene [`inventory.block`](./permisos#inventory-block), al desbloquear todo lo pendiente, en una o varias veces |

Un bloqueo nace activo con [Bloquear o desbloquear stock](/inventario/bloquear-o-desbloquear-stock) y queda auditado, igual que cada desbloqueo.

### Activo {#stock-block-active}

Le queda cantidad bloqueada: esa cantidad cuenta en el físico pero no en el disponible, y no se retira, no se transfiere ni se reserva.

### Liberado {#stock-block-released}

Ya se desbloqueó todo: no compromete stock. No vuelve a activarse; para apartar otra vez la mercadería se graba un bloqueo nuevo.
