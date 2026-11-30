# Transacciones

Cada pantalla del sistema es una transacción con un código, que la abre desde el [campo de comando](/primeros-pasos/pantalla-principal#campo-de-comando).

| Código | Título | Carpeta del menú | Permiso | Página |
| - | - | - | - | - |
| `ZW01` | Gestionar depósitos | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Gestionar depósitos](/estructura-del-deposito/depositos) |
| `ZW11` | Crear depósito | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Crear depósito](/estructura-del-deposito/crear-deposito) |
| `ZW12` | Modificar depósito | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Modificar depósito](/estructura-del-deposito/modificar-deposito) |
| `ZW13` | Visualizar depósito | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar depósito](/estructura-del-deposito/visualizar-deposito) |
| `ZW02` | Gestionar zonas | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Gestionar zonas](/estructura-del-deposito/zonas) |
| `ZW21` | Crear zona | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear zona](/estructura-del-deposito/crear-zona) |
| `ZW22` | Modificar zona | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Modificar zona](/estructura-del-deposito/modificar-zona) |
| `ZW23` | Visualizar zona | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar zona](/estructura-del-deposito/visualizar-zona) |
| `LS01N` | Crear ubicación | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear ubicación](/estructura-del-deposito/crear-ubicacion) |
| `LS02N` | Modificar ubicación | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Modificar ubicación](/estructura-del-deposito/modificar-ubicacion) |
| `LS03N` | Visualizar ubicación | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar ubicación](/estructura-del-deposito/visualizar-ubicacion) |
| `LS10` | Crear múltiples ubicaciones | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear múltiples ubicaciones](/estructura-del-deposito/crear-multiples-ubicaciones) |
| `LX03` | Lista de ubicaciones | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Lista de ubicaciones](/estructura-del-deposito/lista-de-ubicaciones) |
| `ZW05` | Bloquear o desbloquear ubicación | Logística ▸ Estructura del depósito | [`locations.block`](./permisos#locations-block) | [Bloqueo de ubicaciones](/estructura-del-deposito/bloqueo-de-ubicaciones) |
| `MMBE` | Lista de stock | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Lista de stock](/inventario/lista-de-stock) |
| `MB51` | Lista de movimientos | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Lista de movimientos](/inventario/lista-de-movimientos) |
| `MB03` | Visualizar operación | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar operación](/inventario/visualizar-operacion) |
| `LT10` | Transferir stock | Logística ▸ Inventario | [`inventory.transfer`](./permisos#inventory-transfer) | [Transferir stock](/inventario/transferir-stock) |
| `ZW04` | Gestionar stock mínimo | Logística ▸ Inventario | [`catalog.min_stock.manage`](./permisos#catalog-min-stock-manage) | [Gestionar stock mínimo](/inventario/stock-minimo) |
| `ZW42` | Modificar stock mínimo | Logística ▸ Inventario | [`catalog.min_stock.manage`](./permisos#catalog-min-stock-manage) | [Modificar stock mínimo](/inventario/modificar-stock-minimo) |
| `ZW43` | Visualizar stock mínimo | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar stock mínimo](/inventario/visualizar-stock-minimo) |
| `ZW35` | Gestionar umbrales de ajuste | Logística ▸ Inventario | [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage) | [Gestionar umbrales de ajuste](/inventario/umbrales-de-ajuste) |
| `ZW36` | Modificar umbrales de ajuste | Logística ▸ Inventario | [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage) | [Modificar umbrales de ajuste](/inventario/modificar-umbrales-de-ajuste) |
| `ZW37` | Visualizar umbrales de ajuste | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar umbrales de ajuste](/inventario/visualizar-umbrales-de-ajuste) |
| `MM01` | Crear catálogo | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear catálogo](/catalogo/crear-catalogo) |
| `MM02` | Modificar catálogo | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar catálogo](/catalogo/modificar-catalogo) |
| `MM03` | Visualizar catálogo | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar catálogo](/catalogo/visualizar-catalogo) |
| `MM60` | Lista del catálogo | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Lista del catálogo](/catalogo/lista-del-catalogo) |
| `ZW07` | Gestionar categorías | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Gestionar categorías](/catalogo/categorias) |
| `ZW71` | Crear categoría | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear categoría](/catalogo/crear-categoria) |
| `ZW72` | Modificar categoría | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar categoría](/catalogo/modificar-categoria) |
| `ZW73` | Visualizar categoría | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar categoría](/catalogo/visualizar-categoria) |
| `ZW08` | Gestionar unidades de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Gestionar unidades de medida](/catalogo/unidades-de-medida) |
| `ZW81` | Crear unidad de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear unidad de medida](/catalogo/crear-unidad-de-medida) |
| `ZW82` | Modificar unidad de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar unidad de medida](/catalogo/modificar-unidad-de-medida) |
| `ZW83` | Visualizar unidad de medida | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar unidad de medida](/catalogo/visualizar-unidad-de-medida) |
| `XK01` | Crear proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Crear proveedor](/proveedores/crear-proveedor) |
| `XK02` | Modificar proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Modificar proveedor](/proveedores/modificar-proveedor) |
| `XK03` | Visualizar proveedor | Compras ▸ Proveedores | Ninguno: cualquier usuario con sesión | [Visualizar proveedor](/proveedores/visualizar-proveedor) |
| `ZW06` | Gestionar catálogo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Gestionar catálogo del proveedor](/proveedores/catalogo-del-proveedor) |
| `ZW61` | Crear artículo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Crear artículo del proveedor](/proveedores/crear-articulo-del-proveedor) |
| `ZW62` | Modificar artículo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Modificar artículo del proveedor](/proveedores/modificar-articulo-del-proveedor) |
| `ZW63` | Visualizar artículo del proveedor | Compras ▸ Proveedores | Ninguno: cualquier usuario con sesión | [Visualizar artículo del proveedor](/proveedores/visualizar-articulo-del-proveedor) |
| `SBWP` | Bandeja de entrada | Sistema | Ninguno: cualquier usuario con sesión | [Bandeja de entrada](/primeros-pasos/bandeja-de-entrada) |
| `SU3` | Gestionar parámetros de usuario | Sistema ▸ Datos de usuario | Ninguno: cualquier usuario con sesión | [Gestionar parámetros de usuario](/datos-de-usuario/parametros-de-usuario) |
| `SU01` | Gestionar usuarios | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Gestionar usuarios](/usuarios/usuarios) |
| `ZW91` | Crear usuario | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Crear usuario](/usuarios/crear-usuario) |
| `ZW92` | Modificar usuario | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Modificar usuario](/usuarios/modificar-usuario) |
| `ZW93` | Visualizar usuario | Sistema ▸ Usuarios | [`users.view`](./permisos#users-view) | [Visualizar usuario](/usuarios/visualizar-usuario) |
| `SUIM` | Lista de usuarios | Sistema ▸ Usuarios | [`users.view`](./permisos#users-view) | [Lista de usuarios](/usuarios/lista-de-usuarios) |
| `PFCG` | Visualizar rol | Sistema ▸ Roles | [`users.view`](./permisos#users-view) | [Visualizar rol](/roles/visualizar-rol) |

