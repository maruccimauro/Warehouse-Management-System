# Transacciones

Cada pantalla del sistema es una transacción con un código, que la abre desde el [campo de comando](/primeros-pasos/pantalla-principal#campo-de-comando).

| Código | Título | Carpeta del menú | Permiso | Página |
| - | - | - | - | - |
| `LS100` | Gestionar depósitos | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Gestionar depósitos](/estructura-del-deposito/depositos) |
| `LS101` | Crear depósito | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Crear depósito](/estructura-del-deposito/crear-deposito) |
| `LS102` | Modificar depósito | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Modificar depósito](/estructura-del-deposito/modificar-deposito) |
| `LS103` | Visualizar depósito | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar depósito](/estructura-del-deposito/visualizar-deposito) |
| `LS110` | Gestionar zonas | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Gestionar zonas](/estructura-del-deposito/zonas) |
| `LS111` | Crear zona | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear zona](/estructura-del-deposito/crear-zona) |
| `LS112` | Modificar zona | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Modificar zona](/estructura-del-deposito/modificar-zona) |
| `LS113` | Visualizar zona | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar zona](/estructura-del-deposito/visualizar-zona) |
| `LS01N` | Crear ubicación | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear ubicación](/estructura-del-deposito/crear-ubicacion) |
| `LS02N` | Modificar ubicación | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Modificar ubicación](/estructura-del-deposito/modificar-ubicacion) |
| `LS03N` | Visualizar ubicación | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar ubicación](/estructura-del-deposito/visualizar-ubicacion) |
| `LS10` | Crear múltiples ubicaciones | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear múltiples ubicaciones](/estructura-del-deposito/crear-multiples-ubicaciones) |
| `LX03` | Lista de ubicaciones | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Lista de ubicaciones](/estructura-del-deposito/lista-de-ubicaciones) |
| `LS120` | Bloquear o desbloquear ubicación | Logística ▸ Estructura del depósito | [`locations.block`](./permisos#locations-block) | [Bloqueo de ubicaciones](/estructura-del-deposito/bloqueo-de-ubicaciones) |
| `MMBE` | Lista de stock | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Lista de stock](/inventario/lista-de-stock) |
| `MB51` | Lista de movimientos | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Lista de movimientos](/inventario/lista-de-movimientos) |
| `MB03` | Visualizar operación | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar operación](/inventario/visualizar-operacion) |
| `SCU3` | Lista de auditoría | Logística ▸ Inventario | [`audit.view`](./permisos#audit-view) | [Lista de auditoría](/inventario/lista-de-auditoria) |
| `LT10` | Transferir stock | Logística ▸ Inventario | [`inventory.transfer`](./permisos#inventory-transfer) | [Transferir stock](/inventario/transferir-stock) |
| `MB120` | Ajustar stock | Logística ▸ Inventario | [`inventory.adjust`](./permisos#inventory-adjust) | [Ajustar stock](/inventario/ajustar-stock) |
| `MB121` | Lista de solicitudes de ajuste | Logística ▸ Inventario | Ninguno para consultar; [`inventory.adjust.approve`](./permisos#inventory-adjust-approve) para aprobar y rechazar | [Lista de solicitudes de ajuste](/inventario/lista-de-solicitudes-de-ajuste) |
| `MB123` | Visualizar documento de ajuste | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar documento de ajuste](/inventario/visualizar-documento-de-ajuste) |
| `MB1C` | Cargar stock inicial | Logística ▸ Inventario | [`inventory.initial_load`](./permisos#inventory-initial-load) | [Cargar stock inicial](/inventario/cargar-stock-inicial) |
| `MBST` | Revertir operación | Logística ▸ Inventario | [`inventory.reverse`](./permisos#inventory-reverse) | [Revertir operación](/inventario/revertir-operacion) |
| `MB130` | Bloquear o desbloquear stock | Logística ▸ Inventario | [`inventory.block`](./permisos#inventory-block) | [Bloquear o desbloquear stock](/inventario/bloquear-o-desbloquear-stock) |
| `MB100` | Gestionar stock mínimo | Logística ▸ Inventario | [`catalog.min_stock.manage`](./permisos#catalog-min-stock-manage) | [Gestionar stock mínimo](/inventario/stock-minimo) |
| `MB102` | Modificar stock mínimo | Logística ▸ Inventario | [`catalog.min_stock.manage`](./permisos#catalog-min-stock-manage) | [Modificar stock mínimo](/inventario/modificar-stock-minimo) |
| `MB103` | Visualizar stock mínimo | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar stock mínimo](/inventario/visualizar-stock-minimo) |
| `MB110` | Gestionar umbrales de ajuste | Logística ▸ Inventario | [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage) | [Gestionar umbrales de ajuste](/inventario/umbrales-de-ajuste) |
| `MB112` | Modificar umbrales de ajuste | Logística ▸ Inventario | [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage) | [Modificar umbrales de ajuste](/inventario/modificar-umbrales-de-ajuste) |
| `MB113` | Visualizar umbrales de ajuste | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar umbrales de ajuste](/inventario/visualizar-umbrales-de-ajuste) |
| `MM01` | Crear catálogo | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear catálogo](/catalogo/crear-catalogo) |
| `MM02` | Modificar catálogo | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar catálogo](/catalogo/modificar-catalogo) |
| `MM03` | Visualizar catálogo | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar catálogo](/catalogo/visualizar-catalogo) |
| `MM60` | Lista del catálogo | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Lista del catálogo](/catalogo/lista-del-catalogo) |
| `MM100` | Gestionar categorías | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Gestionar categorías](/catalogo/categorias) |
| `MM101` | Crear categoría | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear categoría](/catalogo/crear-categoria) |
| `MM102` | Modificar categoría | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar categoría](/catalogo/modificar-categoria) |
| `MM103` | Visualizar categoría | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar categoría](/catalogo/visualizar-categoria) |
| `MM110` | Gestionar unidades de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Gestionar unidades de medida](/catalogo/unidades-de-medida) |
| `MM111` | Crear unidad de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear unidad de medida](/catalogo/crear-unidad-de-medida) |
| `MM112` | Modificar unidad de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar unidad de medida](/catalogo/modificar-unidad-de-medida) |
| `MM113` | Visualizar unidad de medida | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar unidad de medida](/catalogo/visualizar-unidad-de-medida) |
| `XK01` | Crear proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Crear proveedor](/proveedores/crear-proveedor) |
| `XK02` | Modificar proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Modificar proveedor](/proveedores/modificar-proveedor) |
| `XK03` | Visualizar proveedor | Compras ▸ Proveedores | Ninguno: cualquier usuario con sesión | [Visualizar proveedor](/proveedores/visualizar-proveedor) |
| `XK100` | Gestionar catálogo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Gestionar catálogo del proveedor](/proveedores/catalogo-del-proveedor) |
| `XK101` | Crear artículo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Crear artículo del proveedor](/proveedores/crear-articulo-del-proveedor) |
| `XK102` | Modificar artículo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Modificar artículo del proveedor](/proveedores/modificar-articulo-del-proveedor) |
| `XK103` | Visualizar artículo del proveedor | Compras ▸ Proveedores | Ninguno: cualquier usuario con sesión | [Visualizar artículo del proveedor](/proveedores/visualizar-articulo-del-proveedor) |
| `SBWP` | Bandeja de entrada | Sistema | Ninguno: cualquier usuario con sesión | [Bandeja de entrada](/primeros-pasos/bandeja-de-entrada) |
| `SU3` | Gestionar parámetros de usuario | Sistema ▸ Datos de usuario | Ninguno: cualquier usuario con sesión | [Gestionar parámetros de usuario](/datos-de-usuario/parametros-de-usuario) |
| `SU01` | Gestionar usuarios | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Gestionar usuarios](/usuarios/usuarios) |
| `SU01-1` | Crear usuario | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Crear usuario](/usuarios/crear-usuario) |
| `SU01-2` | Modificar usuario | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Modificar usuario](/usuarios/modificar-usuario) |
| `SU01-50` | Visualizar usuario | Sistema ▸ Usuarios | [`users.view`](./permisos#users-view) | [Visualizar usuario](/usuarios/visualizar-usuario) |
| `SUIM` | Lista de usuarios | Sistema ▸ Usuarios | [`users.view`](./permisos#users-view) | [Lista de usuarios](/usuarios/lista-de-usuarios) |
| `PFCG` | Visualizar rol | Sistema ▸ Roles | [`users.view`](./permisos#users-view) | [Visualizar rol](/roles/visualizar-rol) |

