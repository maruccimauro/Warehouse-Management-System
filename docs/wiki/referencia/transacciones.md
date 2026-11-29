# Transacciones

Cada pantalla del sistema es una transacción con un código, que la abre desde el [campo de comando](/primeros-pasos/pantalla-principal#campo-de-comando).

| Código | Título | Carpeta del menú | Permiso | Página |
| - | - | - | - | - |
| `ZW01` | Gestionar depósitos | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Gestionar depósitos](/administracion/depositos) |
| `ZW11` | Crear depósito | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Crear depósito](/administracion/crear-deposito) |
| `ZW12` | Modificar depósito | Logística ▸ Estructura del depósito | [`warehouses.manage`](./permisos#warehouses-manage) | [Modificar depósito](/administracion/modificar-deposito) |
| `ZW13` | Visualizar depósito | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar depósito](/administracion/visualizar-deposito) |
| `ZW02` | Gestionar zonas | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Gestionar zonas](/administracion/zonas) |
| `ZW21` | Crear zona | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear zona](/administracion/crear-zona) |
| `ZW22` | Modificar zona | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Modificar zona](/administracion/modificar-zona) |
| `ZW23` | Visualizar zona | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar zona](/administracion/visualizar-zona) |
| `LS01N` | Crear ubicación | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear ubicación](/administracion/crear-ubicacion) |
| `LS02N` | Modificar ubicación | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Modificar ubicación](/administracion/modificar-ubicacion) |
| `LS03N` | Visualizar ubicación | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Visualizar ubicación](/administracion/visualizar-ubicacion) |
| `LS10` | Crear múltiples ubicaciones | Logística ▸ Estructura del depósito | [`locations.manage`](./permisos#locations-manage) | [Crear múltiples ubicaciones](/administracion/crear-multiples-ubicaciones) |
| `LX03` | Lista de ubicaciones | Logística ▸ Estructura del depósito | Ninguno: cualquier usuario con sesión | [Lista de ubicaciones](/administracion/lista-de-ubicaciones) |
| `ZW05` | Bloquear o desbloquear ubicación | Logística ▸ Estructura del depósito | [`locations.block`](./permisos#locations-block) | [Bloqueo de ubicaciones](/supervisor/bloqueo-de-ubicaciones) |
| `MMBE` | Lista de stock | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Lista de stock](/operario/lista-de-stock) |
| `MB51` | Lista de movimientos | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Lista de movimientos](/operario/lista-de-movimientos) |
| `MB03` | Visualizar operación | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar operación](/operario/visualizar-operacion) |
| `ZW04` | Gestionar stock mínimo | Logística ▸ Inventario | [`catalog.min_stock.manage`](./permisos#catalog-min-stock-manage) | [Gestionar stock mínimo](/supervisor/stock-minimo) |
| `ZW42` | Modificar stock mínimo | Logística ▸ Inventario | [`catalog.min_stock.manage`](./permisos#catalog-min-stock-manage) | [Modificar stock mínimo](/supervisor/modificar-stock-minimo) |
| `ZW43` | Visualizar stock mínimo | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar stock mínimo](/supervisor/visualizar-stock-minimo) |
| `ZW35` | Gestionar umbrales de ajuste | Logística ▸ Inventario | [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage) | [Gestionar umbrales de ajuste](/administracion/umbrales-de-ajuste) |
| `ZW36` | Modificar umbrales de ajuste | Logística ▸ Inventario | [`inventory.thresholds.manage`](./permisos#inventory-thresholds-manage) | [Modificar umbrales de ajuste](/administracion/modificar-umbrales-de-ajuste) |
| `ZW37` | Visualizar umbrales de ajuste | Logística ▸ Inventario | Ninguno: cualquier usuario con sesión | [Visualizar umbrales de ajuste](/administracion/visualizar-umbrales-de-ajuste) |
| `MM01` | Crear catálogo | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear catálogo](/administracion/crear-catalogo) |
| `MM02` | Modificar catálogo | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar catálogo](/administracion/modificar-catalogo) |
| `MM03` | Visualizar catálogo | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar catálogo](/administracion/visualizar-catalogo) |
| `MM60` | Lista del catálogo | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Lista del catálogo](/administracion/lista-del-catalogo) |
| `ZW07` | Gestionar categorías | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Gestionar categorías](/administracion/categorias) |
| `ZW71` | Crear categoría | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear categoría](/administracion/crear-categoria) |
| `ZW72` | Modificar categoría | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar categoría](/administracion/modificar-categoria) |
| `ZW73` | Visualizar categoría | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar categoría](/administracion/visualizar-categoria) |
| `ZW08` | Gestionar unidades de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Gestionar unidades de medida](/administracion/unidades-de-medida) |
| `ZW81` | Crear unidad de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Crear unidad de medida](/administracion/crear-unidad-de-medida) |
| `ZW82` | Modificar unidad de medida | Logística ▸ Catálogo | [`catalog.manage`](./permisos#catalog-manage) | [Modificar unidad de medida](/administracion/modificar-unidad-de-medida) |
| `ZW83` | Visualizar unidad de medida | Logística ▸ Catálogo | Ninguno: cualquier usuario con sesión | [Visualizar unidad de medida](/administracion/visualizar-unidad-de-medida) |
| `XK01` | Crear proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Crear proveedor](/compras/crear-proveedor) |
| `XK02` | Modificar proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Modificar proveedor](/compras/modificar-proveedor) |
| `XK03` | Visualizar proveedor | Compras ▸ Proveedores | Ninguno: cualquier usuario con sesión | [Visualizar proveedor](/compras/visualizar-proveedor) |
| `ZW06` | Gestionar catálogo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Gestionar catálogo del proveedor](/compras/catalogo-del-proveedor) |
| `ZW61` | Crear artículo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Crear artículo del proveedor](/compras/crear-articulo-del-proveedor) |
| `ZW62` | Modificar artículo del proveedor | Compras ▸ Proveedores | [`suppliers.manage`](./permisos#suppliers-manage) | [Modificar artículo del proveedor](/compras/modificar-articulo-del-proveedor) |
| `ZW63` | Visualizar artículo del proveedor | Compras ▸ Proveedores | Ninguno: cualquier usuario con sesión | [Visualizar artículo del proveedor](/compras/visualizar-articulo-del-proveedor) |
| `SBWP` | Bandeja de entrada | Sistema | Ninguno: cualquier usuario con sesión | [Bandeja de entrada](/primeros-pasos/bandeja-de-entrada) |
| `SU3` | Gestionar parámetros de usuario | Sistema ▸ Datos de usuario | Ninguno: cualquier usuario con sesión | [Gestionar parámetros de usuario](/primeros-pasos/parametros-de-usuario) |
| `SU01` | Gestionar usuarios | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Gestionar usuarios](/administracion/usuarios) |
| `ZW91` | Crear usuario | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Crear usuario](/administracion/crear-usuario) |
| `ZW92` | Modificar usuario | Sistema ▸ Usuarios | [`users.manage`](./permisos#users-manage) | [Modificar usuario](/administracion/modificar-usuario) |
| `ZW93` | Visualizar usuario | Sistema ▸ Usuarios | [`users.view`](./permisos#users-view) | [Visualizar usuario](/administracion/visualizar-usuario) |
| `SUIM` | Lista de usuarios | Sistema ▸ Usuarios | [`users.view`](./permisos#users-view) | [Lista de usuarios](/administracion/lista-de-usuarios) |
| `PFCG` | Visualizar rol | Sistema ▸ Roles | [`users.view`](./permisos#users-view) | [Visualizar rol](/administracion/visualizar-rol) |

