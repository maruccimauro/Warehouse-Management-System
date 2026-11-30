// Claves de ayuda (DM-11, E2.16): cada una apunta a una página de la wiki de usuario y, si
// corresponde, a un ancla explícita ({#...}) que no cambia con el título. La wiki se sirve en
// /docs/ del mismo host. docs/wiki/scripts/check-help-links.ts verifica que cada destino
// exista en el CI: el archivo no importa nada en tiempo de ejecución para que Node lo
// ejecute sin compilar.
//
// Convenciones de ancla (skill generar-wiki-wms):
//   transacción  página propia                     transaction.SU3
//   campo        página de la transacción #campo   field.SU3.lgn
//   estado       referencia/estados#objeto-estado   state.location.blocked
//   mensaje      referencia/mensajes#code           message.WAREHOUSE_INACTIVE
//   permiso      referencia/permisos#nombre         permission.locations.block
//   movimiento   referencia/movimientos#mov-código  movement.931

export const wikiBasePath = '/docs/';

const su3Page = 'datos-de-usuario/parametros-de-usuario';
const sbwpPage = 'primeros-pasos/bandeja-de-entrada';
const zw01Page = 'estructura-del-deposito/depositos';
const zw02Page = 'estructura-del-deposito/zonas';
const ls01nPage = 'estructura-del-deposito/crear-ubicacion';
const ls02nPage = 'estructura-del-deposito/modificar-ubicacion';
const ls03nPage = 'estructura-del-deposito/visualizar-ubicacion';
const ls10Page = 'estructura-del-deposito/crear-multiples-ubicaciones';
const lx03Page = 'estructura-del-deposito/lista-de-ubicaciones';
const zw05Page = 'estructura-del-deposito/bloqueo-de-ubicaciones';
const mmbePage = 'inventario/lista-de-stock';
const mb51Page = 'inventario/lista-de-movimientos';
const mb03Page = 'inventario/visualizar-operacion';
const lt10Page = 'inventario/transferir-stock';
const zw04Page = 'inventario/stock-minimo';
const zw42Page = 'inventario/modificar-stock-minimo';
const zw43Page = 'inventario/visualizar-stock-minimo';
const zw35Page = 'inventario/umbrales-de-ajuste';
const zw36Page = 'inventario/modificar-umbrales-de-ajuste';
const zw37Page = 'inventario/visualizar-umbrales-de-ajuste';
const mm01Page = 'catalogo/crear-catalogo';
const mm02Page = 'catalogo/modificar-catalogo';
const mm03Page = 'catalogo/visualizar-catalogo';
const mm60Page = 'catalogo/lista-del-catalogo';
const xk01Page = 'proveedores/crear-proveedor';
const xk02Page = 'proveedores/modificar-proveedor';
const xk03Page = 'proveedores/visualizar-proveedor';
const zw06Page = 'proveedores/catalogo-del-proveedor';
const zw11Page = 'estructura-del-deposito/crear-deposito';
const zw12Page = 'estructura-del-deposito/modificar-deposito';
const zw13Page = 'estructura-del-deposito/visualizar-deposito';
const zw21Page = 'estructura-del-deposito/crear-zona';
const zw22Page = 'estructura-del-deposito/modificar-zona';
const zw23Page = 'estructura-del-deposito/visualizar-zona';
const zw61Page = 'proveedores/crear-articulo-del-proveedor';
const zw62Page = 'proveedores/modificar-articulo-del-proveedor';
const zw63Page = 'proveedores/visualizar-articulo-del-proveedor';
const zw07Page = 'catalogo/categorias';
const zw71Page = 'catalogo/crear-categoria';
const zw72Page = 'catalogo/modificar-categoria';
const zw73Page = 'catalogo/visualizar-categoria';
const zw08Page = 'catalogo/unidades-de-medida';
const zw81Page = 'catalogo/crear-unidad-de-medida';
const zw82Page = 'catalogo/modificar-unidad-de-medida';
const zw83Page = 'catalogo/visualizar-unidad-de-medida';
const su01Page = 'usuarios/usuarios';
const zw91Page = 'usuarios/crear-usuario';
const zw92Page = 'usuarios/modificar-usuario';
const zw93Page = 'usuarios/visualizar-usuario';
const suimPage = 'usuarios/lista-de-usuarios';
const pfcgPage = 'roles/visualizar-rol';

// Campos de la ficha de ubicación: la misma ayuda en crear, modificar y visualizar (la wiki la
// incluye desde un solo archivo en las tres páginas, D6 de E2.12).
const locationFields = ['warehouse', 'code', 'zone', 'status', 'aisle', 'rack', 'level', 'position', 'maxUnits'] as const;

// Campos de la ficha de producto y de proveedor (E2.13), incluidos desde un fragmento en las
// páginas de su trío, como los de ubicación.
const productFields = [
  'sku',
  'name',
  'description',
  'status',
  'barcode',
  'category',
  'baseUom',
  'weightGrams',
  'lengthMm',
  'widthMm',
  'heightMm',
] as const;
// Campos de las fichas de stock mínimo y de umbrales de ajuste, incluidos desde un fragmento en
// las páginas de su gestión y de sus transacciones individuales.
const minStockFields = ['warehouse', 'product', 'minStock'] as const;
const thresholdFields = ['warehouse', 'product', 'adjustmentInThreshold', 'adjustmentOutThreshold'] as const;
const supplierFields = ['number', 'taxId', 'name', 'status', 'email', 'phone'] as const;
// Campos de la ficha de usuario (E2.14), incluidos desde un fragmento en SU01 y ZW91 a ZW93.
const userFields = ['username', 'name', 'email', 'status', 'passwordStatus', 'password', 'passwordRepeat', 'roles', 'warehouses'] as const;

function fieldLinks<const Code extends string, const Field extends string>(code: Code, page: string, fields: readonly Field[]) {
  return Object.fromEntries(fields.map((field) => [`field.${code}.${field}`, `${page}#${anchor(field)}`])) as Record<
    `field.${Code}.${Field}`,
    string
  >;
}

// Códigos de error documentados en referencia/mensajes: los que la aplicación puede mostrar
// hoy, del backend (ADR-010) y del cliente (NETWORK_ERROR, INVALID_RESPONSE).
const documentedMessageCodes = [
  'INVALID_CREDENTIALS',
  'USER_INACTIVE',
  'PASSWORD_CHANGE_REQUIRED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'TOO_MANY_REQUESTS',
  'CSRF_TOKEN_MISMATCH',
  'SESSION_REQUIRED',
  'VALIDATION_FAILED',
  'VALUE_ALREADY_EXISTS',
  'INVALID_STATE_TRANSITION',
  'WAREHOUSE_INACTIVE',
  'WAREHOUSE_NOT_EMPTY',
  'LOCATION_NOT_EMPTY',
  'CATEGORY_HIERARCHY_CYCLE',
  'CATEGORY_HIERARCHY_TOO_DEEP',
  'LAST_ADMINISTRATOR',
  'CRITICAL_ROLE_CONFIRMATION_REQUIRED',
  'SELF_DEACTIVATION_NOT_ALLOWED',
  'SYSTEM_LOCATION_NOT_ALLOWED',
  'NETWORK_ERROR',
  'SERVICE_UNAVAILABLE',
  'CONCURRENCY_CONFLICT',
  'INTERNAL_ERROR',
  'INVALID_RESPONSE',
  'NOT_FOUND',
  'IDEMPOTENCY_REQUEST_IN_PROGRESS',
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_REUSED',
  'BAD_REQUEST',
  'METHOD_NOT_ALLOWED',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'HTTP_ERROR',
  // Mensajes del cliente (E2.12): la pantalla los emite antes de llamar al servidor.
  'REQUIRED_FIELDS_MISSING',
  'VALUE_NOT_FOUND',
  'INTEGER_EXPECTED',
  'RANGE_LOW_MISSING',
  'RANGE_INVERTED',
  'PATTERN_IN_RANGE',
  'GRID_EXPORT_TRUNCATED',
  'LOCATION_NOT_FOUND',
  'LOCATION_BATCH_TOO_LARGE',
  'PRODUCT_NOT_FOUND',
  'SUPPLIER_NOT_FOUND',
  'SUPPLIER_PRODUCT_NOT_FOUND',
  'USER_NOT_FOUND',
  'WAREHOUSE_NOT_ASSIGNED',
  'OPERATION_NOT_FOUND',
  // Operaciones que escriben stock (E3.17).
  'SAME_SOURCE_AND_DESTINATION',
  'LOCATION_BLOCKED',
  'LOCATION_CAPACITY_EXCEEDED',
  'INSUFFICIENT_STOCK',
  'RESERVED_STOCK_NOT_AVAILABLE',
  'PRODUCT_NOT_OPERABLE',
  'POSTING_RESULT_UNKNOWN',
] as const;

// Códigos de movimiento de la referencia de movimientos (DM-09): los que generan las operaciones
// disponibles. La columna de código de MB51 y MB03 enlaza a su explicación.
const documentedMovementCodes = [931, 932, 551, 552, 711, 712, 561, 562] as const;

const documentedStates = {
  warehouse: ['active', 'inactive'],
  location: ['active', 'blocked', 'counting', 'inactive'],
  product: ['active', 'discontinued', 'blocked'],
  supplier: ['active', 'inactive'],
  user: ['active', 'inactive'],
} as const;

const documentedPermissions = [
  'warehouses.view_all',
  'warehouses.operate_all',
  'warehouses.manage',
  'locations.manage',
  'locations.block',
  'catalog.manage',
  'catalog.min_stock.manage',
  'inventory.thresholds.manage',
  'inventory.initial_load',
  'inventory.transfer',
  'suppliers.manage',
  'users.view',
  'users.manage',
] as const;

type DocumentedMessageCode = (typeof documentedMessageCodes)[number];
type DocumentedStateKey = {
  [Entity in keyof typeof documentedStates]: `state.${Entity}.${(typeof documentedStates)[Entity][number]}`;
}[keyof typeof documentedStates];
type DocumentedPermission = (typeof documentedPermissions)[number];
type DocumentedMovementCode = (typeof documentedMovementCodes)[number];

// Ancla en minúsculas con guiones: WAREHOUSE_INACTIVE -> warehouse-inactive,
// warehouses.view_all -> warehouses-view-all.
// maxUnits -> max-units.
function anchor(value: string): string {
  return value
    .replaceAll(/([a-z])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replaceAll(/[._]/g, '-');
}

const fixedLinks = {
  home: '',
  'transaction.SBWP': sbwpPage,
  'transaction.SU3': su3Page,
  'field.SU3.locale': `${su3Page}#locale`,
  'field.SU3.lgn': `${su3Page}#lgn`,
  'transaction.ZW01': zw01Page,
  'transaction.ZW02': zw02Page,
  'transaction.LS01N': ls01nPage,
  'transaction.LS02N': ls02nPage,
  'transaction.LS03N': ls03nPage,
  'transaction.LS10': ls10Page,
  'transaction.LX03': lx03Page,
  'transaction.ZW05': zw05Page,
  'transaction.MMBE': mmbePage,
  'transaction.MB51': mb51Page,
  'transaction.MB03': mb03Page,
  'transaction.LT10': lt10Page,
  'transaction.ZW04': zw04Page,
  'transaction.ZW42': zw42Page,
  'transaction.ZW43': zw43Page,
  'transaction.ZW35': zw35Page,
  'transaction.ZW36': zw36Page,
  'transaction.ZW37': zw37Page,
  'transaction.MM01': mm01Page,
  'transaction.MM02': mm02Page,
  'transaction.MM03': mm03Page,
  'transaction.MM60': mm60Page,
  'transaction.XK01': xk01Page,
  'transaction.XK02': xk02Page,
  'transaction.XK03': xk03Page,
  'transaction.ZW06': zw06Page,
  'transaction.ZW11': zw11Page,
  'transaction.ZW12': zw12Page,
  'transaction.ZW13': zw13Page,
  'transaction.ZW21': zw21Page,
  'transaction.ZW22': zw22Page,
  'transaction.ZW23': zw23Page,
  'transaction.ZW61': zw61Page,
  'transaction.ZW62': zw62Page,
  'transaction.ZW63': zw63Page,
  'transaction.ZW07': zw07Page,
  'transaction.ZW71': zw71Page,
  'transaction.ZW72': zw72Page,
  'transaction.ZW73': zw73Page,
  'transaction.ZW08': zw08Page,
  'transaction.ZW81': zw81Page,
  'transaction.ZW82': zw82Page,
  'transaction.ZW83': zw83Page,
  'transaction.SU01': su01Page,
  'transaction.ZW91': zw91Page,
  'transaction.ZW92': zw92Page,
  'transaction.ZW93': zw93Page,
  'transaction.SUIM': suimPage,
  'transaction.PFCG': pfcgPage,
  ...fieldLinks('ZW01', zw01Page, ['code', 'name', 'address']),
  ...fieldLinks('ZW02', zw02Page, ['warehouse', 'code', 'name', 'type']),
  ...fieldLinks('LS01N', ls01nPage, locationFields),
  ...fieldLinks('LS02N', ls02nPage, locationFields),
  ...fieldLinks('LS03N', ls03nPage, locationFields),
  ...fieldLinks('LS10', ls10Page, [
    'warehouse',
    'zone',
    'aislesFrom',
    'aislesTo',
    'racksFrom',
    'racksTo',
    'levelsFrom',
    'levelsTo',
    'positionsFrom',
    'positionsTo',
    'maxUnits',
  ]),
  ...fieldLinks('LX03', lx03Page, ['warehouse', 'code']),
  ...fieldLinks('ZW05', zw05Page, ['warehouse', 'code', 'reason']),
  ...fieldLinks('MMBE', mmbePage, ['warehouse', 'sku', 'barcode', 'location', 'zone', 'category']),
  ...fieldLinks('MB51', mb51Page, ['warehouse', 'sku', 'location', 'movementCode', 'user', 'date']),
  ...fieldLinks('MB03', mb03Page, ['operation']),
  ...fieldLinks('LT10', lt10Page, ['warehouse', 'notes', 'sku', 'fromLocation', 'toLocation', 'quantity']),
  ...fieldLinks('ZW04', zw04Page, ['sku', ...minStockFields]),
  ...fieldLinks('ZW42', zw42Page, minStockFields),
  ...fieldLinks('ZW43', zw43Page, minStockFields),
  ...fieldLinks('ZW35', zw35Page, ['sku', ...thresholdFields]),
  ...fieldLinks('ZW36', zw36Page, thresholdFields),
  ...fieldLinks('ZW37', zw37Page, thresholdFields),
  ...fieldLinks('MM01', mm01Page, productFields),
  ...fieldLinks('MM02', mm02Page, productFields),
  ...fieldLinks('MM03', mm03Page, productFields),
  ...fieldLinks('MM60', mm60Page, ['sku', 'name', 'barcode', 'category']),
  ...fieldLinks('XK01', xk01Page, supplierFields),
  ...fieldLinks('XK02', xk02Page, ['supplier', ...supplierFields]),
  ...fieldLinks('XK03', xk03Page, ['supplier', ...supplierFields]),
  ...fieldLinks('ZW06', zw06Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('ZW11', zw11Page, ['code', 'name', 'address']),
  ...fieldLinks('ZW12', zw12Page, ['warehouse', 'code', 'name', 'address']),
  ...fieldLinks('ZW13', zw13Page, ['warehouse', 'code', 'name', 'address']),
  ...fieldLinks('ZW21', zw21Page, ['warehouse', 'code', 'name', 'type']),
  ...fieldLinks('ZW22', zw22Page, ['warehouse', 'zone', 'code', 'name', 'type']),
  ...fieldLinks('ZW23', zw23Page, ['warehouse', 'zone', 'code', 'name', 'type']),
  ...fieldLinks('ZW61', zw61Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('ZW62', zw62Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('ZW63', zw63Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('ZW07', zw07Page, ['name', 'parent']),
  ...fieldLinks('ZW71', zw71Page, ['name', 'parent']),
  ...fieldLinks('ZW72', zw72Page, ['category', 'name', 'parent']),
  ...fieldLinks('ZW73', zw73Page, ['category', 'name', 'parent']),
  ...fieldLinks('ZW08', zw08Page, ['code', 'name']),
  ...fieldLinks('ZW81', zw81Page, ['code', 'name']),
  ...fieldLinks('ZW82', zw82Page, ['unit', 'code', 'name']),
  ...fieldLinks('ZW83', zw83Page, ['unit', 'code', 'name']),
  ...fieldLinks('SU01', su01Page, ['user', ...userFields]),
  ...fieldLinks('ZW91', zw91Page, userFields),
  ...fieldLinks('ZW92', zw92Page, ['user', ...userFields]),
  ...fieldLinks('ZW93', zw93Page, ['user', ...userFields]),
  ...fieldLinks('SUIM', suimPage, ['username', 'name', 'role', 'warehouse', 'status']),
  ...fieldLinks('PFCG', pfcgPage, ['role']),
} as const;

export type HelpKey =
  | keyof typeof fixedLinks
  | `message.${DocumentedMessageCode}`
  | DocumentedStateKey
  | `permission.${DocumentedPermission}`
  | `movement.${DocumentedMovementCode}`;

// Destino de cada clave, relativo a la base de la wiki: "página" o "página#ancla".
export const helpLinks: Readonly<Record<HelpKey, string>> = {
  ...fixedLinks,
  ...(Object.fromEntries(
    documentedMessageCodes.map((code) => [`message.${code}`, `referencia/mensajes#${anchor(code)}`]),
  ) as Record<`message.${DocumentedMessageCode}`, string>),
  ...(Object.fromEntries(
    Object.entries(documentedStates).flatMap(([entity, states]) =>
      states.map((state) => [`state.${entity}.${state}`, `referencia/estados#${entity}-${state}`]),
    ),
  ) as Record<DocumentedStateKey, string>),
  ...(Object.fromEntries(
    documentedPermissions.map((permission) => [`permission.${permission}`, `referencia/permisos#${anchor(permission)}`]),
  ) as Record<`permission.${DocumentedPermission}`, string>),
  ...(Object.fromEntries(
    documentedMovementCodes.map((code) => [`movement.${String(code)}`, `referencia/movimientos#mov-${String(code)}`]),
  ) as Record<`movement.${DocumentedMovementCode}`, string>),
};

export function isHelpKey(value: string): value is HelpKey {
  return Object.hasOwn(helpLinks, value);
}

export function helpUrl(key: HelpKey): string {
  return `${wikiBasePath}${helpLinks[key]}`;
}
