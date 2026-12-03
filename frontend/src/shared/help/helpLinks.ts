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
const ls100Page = 'estructura-del-deposito/depositos';
const ls110Page = 'estructura-del-deposito/zonas';
const ls01nPage = 'estructura-del-deposito/crear-ubicacion';
const ls02nPage = 'estructura-del-deposito/modificar-ubicacion';
const ls03nPage = 'estructura-del-deposito/visualizar-ubicacion';
const ls10Page = 'estructura-del-deposito/crear-multiples-ubicaciones';
const lx03Page = 'estructura-del-deposito/lista-de-ubicaciones';
const ls120Page = 'estructura-del-deposito/bloqueo-de-ubicaciones';
const mmbePage = 'inventario/lista-de-stock';
const mb51Page = 'inventario/lista-de-movimientos';
const mb03Page = 'inventario/visualizar-operacion';
const scu3Page = 'inventario/lista-de-auditoria';
const lt10Page = 'inventario/transferir-stock';
const mb120Page = 'inventario/ajustar-stock';
const mb121Page = 'inventario/lista-de-solicitudes-de-ajuste';
const mb123Page = 'inventario/visualizar-documento-de-ajuste';
const mb1cPage = 'inventario/cargar-stock-inicial';
const mbstPage = 'inventario/revertir-operacion';
const mb130Page = 'inventario/bloquear-o-desbloquear-stock';
const mb100Page = 'inventario/stock-minimo';
const mb102Page = 'inventario/modificar-stock-minimo';
const mb103Page = 'inventario/visualizar-stock-minimo';
const mb110Page = 'inventario/umbrales-de-ajuste';
const mb112Page = 'inventario/modificar-umbrales-de-ajuste';
const mb113Page = 'inventario/visualizar-umbrales-de-ajuste';
const mm01Page = 'catalogo/crear-catalogo';
const mm02Page = 'catalogo/modificar-catalogo';
const mm03Page = 'catalogo/visualizar-catalogo';
const mm60Page = 'catalogo/lista-del-catalogo';
const xk01Page = 'proveedores/crear-proveedor';
const xk02Page = 'proveedores/modificar-proveedor';
const xk03Page = 'proveedores/visualizar-proveedor';
const xk100Page = 'proveedores/catalogo-del-proveedor';
const ls101Page = 'estructura-del-deposito/crear-deposito';
const ls102Page = 'estructura-del-deposito/modificar-deposito';
const ls103Page = 'estructura-del-deposito/visualizar-deposito';
const ls111Page = 'estructura-del-deposito/crear-zona';
const ls112Page = 'estructura-del-deposito/modificar-zona';
const ls113Page = 'estructura-del-deposito/visualizar-zona';
const xk101Page = 'proveedores/crear-articulo-del-proveedor';
const xk102Page = 'proveedores/modificar-articulo-del-proveedor';
const xk103Page = 'proveedores/visualizar-articulo-del-proveedor';
const mm100Page = 'catalogo/categorias';
const mm101Page = 'catalogo/crear-categoria';
const mm102Page = 'catalogo/modificar-categoria';
const mm103Page = 'catalogo/visualizar-categoria';
const mm110Page = 'catalogo/unidades-de-medida';
const mm111Page = 'catalogo/crear-unidad-de-medida';
const mm112Page = 'catalogo/modificar-unidad-de-medida';
const mm113Page = 'catalogo/visualizar-unidad-de-medida';
const su01Page = 'usuarios/usuarios';
const su01CreatePage = 'usuarios/crear-usuario';
const su01ChangePage = 'usuarios/modificar-usuario';
const su01DisplayPage = 'usuarios/visualizar-usuario';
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
// Campos de la ficha de usuario (E2.14), incluidos desde un fragmento en SU01 y SU01-1 a SU01-50.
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
  'LOCATION_NOT_IN_ZONE',
  'LOCATION_BATCH_TOO_LARGE',
  'PRODUCT_NOT_FOUND',
  'SUPPLIER_NOT_FOUND',
  'SUPPLIER_PRODUCT_NOT_FOUND',
  'USER_NOT_FOUND',
  'WAREHOUSE_NOT_ASSIGNED',
  'OPERATION_NOT_FOUND',
  'ADJUSTMENT_NOT_FOUND',
  // Operaciones que escriben stock (E3.17).
  'SAME_SOURCE_AND_DESTINATION',
  'LOCATION_BLOCKED',
  'LOCATION_CAPACITY_EXCEEDED',
  'INSUFFICIENT_STOCK',
  'RESERVED_STOCK_NOT_AVAILABLE',
  'PRODUCT_NOT_OPERABLE',
  'POSTING_RESULT_UNKNOWN',
  // Revertir operación (E3.20).
  'OPERATION_NOT_REVERSIBLE',
  'OPERATION_FULLY_REVERSED',
  'REVERSAL_EXCEEDS_REMAINING',
  'NOTHING_TO_REVERSE',
  // Bloquear o desbloquear stock (E3.20).
  'STOCK_BLOCK_NOT_ACTIVE',
  'STOCK_BLOCK_RELEASE_EXCEEDS_REMAINING',
  'NOTHING_TO_UNBLOCK',
  // Lista de solicitudes de ajuste (E3.24).
  'NOTHING_TO_DECIDE',
  'ADJUSTMENT_ITEMS_FROM_SEVERAL_DOCUMENTS',
  'ADJUSTMENT_ITEM_NOT_PENDING',
  'SELF_APPROVAL_NOT_ALLOWED',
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
  stockBlock: ['active', 'released'],
  adjustmentItem: ['posted', 'pending', 'approved', 'rejected'],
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
  'inventory.adjust',
  'inventory.adjust.approve',
  'inventory.initial_load',
  'inventory.transfer',
  'inventory.reverse',
  'inventory.block',
  'suppliers.manage',
  'users.view',
  'users.manage',
  'audit.view',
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
  'transaction.LS100': ls100Page,
  'transaction.LS110': ls110Page,
  'transaction.LS01N': ls01nPage,
  'transaction.LS02N': ls02nPage,
  'transaction.LS03N': ls03nPage,
  'transaction.LS10': ls10Page,
  'transaction.LX03': lx03Page,
  'transaction.LS120': ls120Page,
  'transaction.MMBE': mmbePage,
  'transaction.MB51': mb51Page,
  'transaction.SCU3': scu3Page,
  'transaction.MB03': mb03Page,
  'transaction.LT10': lt10Page,
  'transaction.MB120': mb120Page,
  'transaction.MB121': mb121Page,
  'transaction.MB123': mb123Page,
  'transaction.MB1C': mb1cPage,
  'transaction.MBST': mbstPage,
  'transaction.MB130': mb130Page,
  'transaction.MB100': mb100Page,
  'transaction.MB102': mb102Page,
  'transaction.MB103': mb103Page,
  'transaction.MB110': mb110Page,
  'transaction.MB112': mb112Page,
  'transaction.MB113': mb113Page,
  'transaction.MM01': mm01Page,
  'transaction.MM02': mm02Page,
  'transaction.MM03': mm03Page,
  'transaction.MM60': mm60Page,
  'transaction.XK01': xk01Page,
  'transaction.XK02': xk02Page,
  'transaction.XK03': xk03Page,
  'transaction.XK100': xk100Page,
  'transaction.LS101': ls101Page,
  'transaction.LS102': ls102Page,
  'transaction.LS103': ls103Page,
  'transaction.LS111': ls111Page,
  'transaction.LS112': ls112Page,
  'transaction.LS113': ls113Page,
  'transaction.XK101': xk101Page,
  'transaction.XK102': xk102Page,
  'transaction.XK103': xk103Page,
  'transaction.MM100': mm100Page,
  'transaction.MM101': mm101Page,
  'transaction.MM102': mm102Page,
  'transaction.MM103': mm103Page,
  'transaction.MM110': mm110Page,
  'transaction.MM111': mm111Page,
  'transaction.MM112': mm112Page,
  'transaction.MM113': mm113Page,
  'transaction.SU01': su01Page,
  'transaction.SU01-1': su01CreatePage,
  'transaction.SU01-2': su01ChangePage,
  'transaction.SU01-50': su01DisplayPage,
  'transaction.SUIM': suimPage,
  'transaction.PFCG': pfcgPage,
  ...fieldLinks('LS100', ls100Page, ['code', 'name', 'address']),
  ...fieldLinks('LS110', ls110Page, ['warehouse', 'code', 'name', 'type']),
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
  ...fieldLinks('LX03', lx03Page, ['warehouse', 'zone']),
  // La ubicación toma el id del diccionario (location); el ancla de la wiki no cambia.
  'field.LX03.location': `${lx03Page}#code`,
  ...fieldLinks('LS120', ls120Page, ['warehouse', 'code', 'reason']),
  ...fieldLinks('MMBE', mmbePage, ['warehouse', 'sku', 'barcode', 'location', 'zone', 'category']),
  ...fieldLinks('MB51', mb51Page, ['warehouse', 'sku', 'location', 'movementCode', 'user']),
  // La fecha toma el id del diccionario (postedAt); el ancla de la wiki no cambia.
  'field.MB51.postedAt': `${mb51Page}#date`,
  ...fieldLinks('MB03', mb03Page, ['operation']),
  ...fieldLinks('SCU3', scu3Page, ['warehouse', 'user', 'auditAction', 'auditEntity']),
  // La fecha toma el id del diccionario (occurredAt); el ancla de la wiki es date, como en MB51.
  'field.SCU3.occurredAt': `${scu3Page}#date`,
  ...fieldLinks('LT10', lt10Page, ['warehouse', 'notes', 'sku', 'fromLocation', 'toLocation', 'quantity']),
  ...fieldLinks('MB120', mb120Page, ['warehouse', 'direction', 'reason', 'notes', 'sku', 'location', 'quantity']),
  ...fieldLinks('MB121', mb121Page, ['warehouse', 'adjustmentStatus', 'sku', 'requester', 'adjustment', 'decisionNotes']),
  ...fieldLinks('MB123', mb123Page, ['adjustment']),
  ...fieldLinks('MB1C', mb1cPage, ['warehouse', 'zone', 'notes', 'sku', 'location', 'quantity']),
  ...fieldLinks('MBST', mbstPage, ['operation', 'reason', 'reverseQuantity']),
  ...fieldLinks('MB130', mb130Page, ['warehouse', 'action', 'proposedReason', 'sku', 'location', 'quantity', 'blockReason', 'blockNotes', 'releaseQuantity']),
  ...fieldLinks('MB100', mb100Page, ['sku', ...minStockFields]),
  ...fieldLinks('MB102', mb102Page, minStockFields),
  ...fieldLinks('MB103', mb103Page, minStockFields),
  ...fieldLinks('MB110', mb110Page, ['sku', ...thresholdFields]),
  ...fieldLinks('MB112', mb112Page, thresholdFields),
  ...fieldLinks('MB113', mb113Page, thresholdFields),
  ...fieldLinks('MM01', mm01Page, productFields),
  ...fieldLinks('MM02', mm02Page, productFields),
  ...fieldLinks('MM03', mm03Page, productFields),
  ...fieldLinks('MM60', mm60Page, ['sku', 'barcode', 'category']),
  // El nombre toma el id del diccionario (productName); el ancla de la wiki no cambia.
  'field.MM60.productName': `${mm60Page}#name`,
  ...fieldLinks('XK01', xk01Page, supplierFields),
  ...fieldLinks('XK02', xk02Page, ['supplier', ...supplierFields]),
  ...fieldLinks('XK03', xk03Page, ['supplier', ...supplierFields]),
  ...fieldLinks('XK100', xk100Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('LS101', ls101Page, ['code', 'name', 'address']),
  ...fieldLinks('LS102', ls102Page, ['warehouse', 'code', 'name', 'address']),
  ...fieldLinks('LS103', ls103Page, ['warehouse', 'code', 'name', 'address']),
  ...fieldLinks('LS111', ls111Page, ['warehouse', 'code', 'name', 'type']),
  ...fieldLinks('LS112', ls112Page, ['warehouse', 'zone', 'code', 'name', 'type']),
  ...fieldLinks('LS113', ls113Page, ['warehouse', 'zone', 'code', 'name', 'type']),
  ...fieldLinks('XK101', xk101Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('XK102', xk102Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('XK103', xk103Page, ['supplier', 'product', 'supplierSku', 'leadTimeDays']),
  ...fieldLinks('MM100', mm100Page, ['name', 'parent']),
  ...fieldLinks('MM101', mm101Page, ['name', 'parent']),
  ...fieldLinks('MM102', mm102Page, ['category', 'name', 'parent']),
  ...fieldLinks('MM103', mm103Page, ['category', 'name', 'parent']),
  ...fieldLinks('MM110', mm110Page, ['code', 'name']),
  ...fieldLinks('MM111', mm111Page, ['code', 'name']),
  ...fieldLinks('MM112', mm112Page, ['unit', 'code', 'name']),
  ...fieldLinks('MM113', mm113Page, ['unit', 'code', 'name']),
  ...fieldLinks('SU01', su01Page, ['user', ...userFields]),
  ...fieldLinks('SU01-1', su01CreatePage, userFields),
  ...fieldLinks('SU01-2', su01ChangePage, ['user', ...userFields]),
  ...fieldLinks('SU01-50', su01DisplayPage, ['user', ...userFields]),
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
      states.map((state) => [`state.${entity}.${state}`, `referencia/estados#${anchor(entity)}-${anchor(state)}`]),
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
