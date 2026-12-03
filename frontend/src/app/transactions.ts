import type { ParseKeys } from 'i18next';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { PermissionName } from '@/features/auth/permissions';
import type { HelpKey } from '@/shared/help/helpLinks';

// Registro de transacciones (ADR-016). Cada etapa agrega las suyas con el código de SAP
// cuando hay equivalente. Las propias toman el prefijo de la familia de su carpeta del menú
// con una decena de tres cifras por subgrupo (MB100 gestión, MB101 a MB103 crear, modificar
// y visualizar) o son una variante con guion de una transacción existente (SU01-1 crear,
// SU01-2 modificar, SU01-50 visualizar). Z e Y quedan para las transacciones de los usuarios.
export interface TransactionDefinition {
  code: string;
  titleKey: ParseKeys<'transactions'>;
  // Permiso de negocio que exige abrirla: el mismo que el backend controla al operar, en
  // lugar de un permiso propio por transacción como S_TCODE de SAP. Así no existe la
  // combinación "abre la pantalla pero cada grabación responde 403". null: cualquier
  // usuario con sesión (datos propios y consultas sin permiso específico).
  permission: PermissionName | null;
  // Página de la wiki de la transacción (DM-11): F1 la abre cuando el campo con foco no
  // tiene ayuda propia. Las claves de sus campos son field.<código>.<campo>.
  helpKey: HelpKey;
  // Carga diferida: cada transacción es un chunk propio que se descarga al abrirla.
  component: LazyExoticComponent<ComponentType>;
}

export type MenuNode =
  | { kind: 'folder'; id: string; labelKey: ParseKeys<'transactions'>; children: readonly MenuNode[] }
  | { kind: 'transaction'; code: string };

export const transactions: readonly TransactionDefinition[] = [
  {
    code: 'LS100',
    titleKey: 'titles.LS100',
    permission: 'warehouses.manage',
    helpKey: 'transaction.LS100',
    component: lazy(() =>
      import('@/features/warehouses/WarehousesTransaction').then((module) => ({ default: module.WarehousesTransaction })),
    ),
  },
  {
    code: 'LS101',
    titleKey: 'titles.LS101',
    permission: 'warehouses.manage',
    helpKey: 'transaction.LS101',
    component: lazy(() => import('@/features/warehouses/WarehouseActivityTransactions').then((module) => ({ default: module.CreateWarehouseTransaction }))),
  },
  {
    code: 'LS102',
    titleKey: 'titles.LS102',
    permission: 'warehouses.manage',
    helpKey: 'transaction.LS102',
    component: lazy(() => import('@/features/warehouses/WarehouseActivityTransactions').then((module) => ({ default: module.ChangeWarehouseTransaction }))),
  },
  {
    code: 'LS103',
    titleKey: 'titles.LS103',
    permission: null,
    helpKey: 'transaction.LS103',
    component: lazy(() => import('@/features/warehouses/WarehouseActivityTransactions').then((module) => ({ default: module.DisplayWarehouseTransaction }))),
  },
  {
    code: 'LS110',
    titleKey: 'titles.LS110',
    permission: 'locations.manage',
    helpKey: 'transaction.LS110',
    component: lazy(() => import('@/features/warehouses/ZonesTransaction').then((module) => ({ default: module.ZonesTransaction }))),
  },
  {
    code: 'LS111',
    titleKey: 'titles.LS111',
    permission: 'locations.manage',
    helpKey: 'transaction.LS111',
    component: lazy(() => import('@/features/warehouses/ZoneActivityTransactions').then((module) => ({ default: module.CreateZoneTransaction }))),
  },
  {
    code: 'LS112',
    titleKey: 'titles.LS112',
    permission: 'locations.manage',
    helpKey: 'transaction.LS112',
    component: lazy(() => import('@/features/warehouses/ZoneActivityTransactions').then((module) => ({ default: module.ChangeZoneTransaction }))),
  },
  {
    code: 'LS113',
    titleKey: 'titles.LS113',
    permission: null,
    helpKey: 'transaction.LS113',
    component: lazy(() => import('@/features/warehouses/ZoneActivityTransactions').then((module) => ({ default: module.DisplayZoneTransaction }))),
  },
  {
    code: 'LS01N',
    titleKey: 'titles.LS01N',
    permission: 'locations.manage',
    helpKey: 'transaction.LS01N',
    component: lazy(() =>
      import('@/features/warehouses/LocationTransaction').then((module) => ({ default: module.CreateLocationTransaction })),
    ),
  },
  {
    code: 'LS02N',
    titleKey: 'titles.LS02N',
    permission: 'locations.manage',
    helpKey: 'transaction.LS02N',
    component: lazy(() =>
      import('@/features/warehouses/LocationTransaction').then((module) => ({ default: module.ChangeLocationTransaction })),
    ),
  },
  {
    code: 'LS03N',
    titleKey: 'titles.LS03N',
    // Consultar: cualquier usuario; el backend limita a los depósitos que ve (REG-005).
    permission: null,
    helpKey: 'transaction.LS03N',
    component: lazy(() =>
      import('@/features/warehouses/LocationTransaction').then((module) => ({ default: module.DisplayLocationTransaction })),
    ),
  },
  {
    code: 'LS10',
    titleKey: 'titles.LS10',
    permission: 'locations.manage',
    helpKey: 'transaction.LS10',
    component: lazy(() =>
      import('@/features/warehouses/GenerateLocationsTransaction').then((module) => ({
        default: module.GenerateLocationsTransaction,
      })),
    ),
  },
  {
    code: 'LX03',
    titleKey: 'titles.LX03',
    permission: null,
    helpKey: 'transaction.LX03',
    component: lazy(() =>
      import('@/features/warehouses/LocationListTransaction').then((module) => ({ default: module.LocationListTransaction })),
    ),
  },
  {
    code: 'LS120',
    titleKey: 'titles.LS120',
    permission: 'locations.block',
    helpKey: 'transaction.LS120',
    component: lazy(() =>
      import('@/features/warehouses/LocationBlockTransaction').then((module) => ({ default: module.LocationBlockTransaction })),
    ),
  },
  {
    code: 'MMBE',
    titleKey: 'titles.MMBE',
    permission: null,
    helpKey: 'transaction.MMBE',
    component: lazy(() => import('@/features/inventory/StockListTransaction').then((module) => ({ default: module.StockListTransaction }))),
  },
  {
    code: 'MB51',
    titleKey: 'titles.MB51',
    permission: null,
    helpKey: 'transaction.MB51',
    component: lazy(() => import('@/features/inventory/MovementListTransaction').then((module) => ({ default: module.MovementListTransaction }))),
  },
  {
    code: 'SCU3',
    titleKey: 'titles.SCU3',
    permission: 'audit.view',
    helpKey: 'transaction.SCU3',
    component: lazy(() => import('@/features/audit/AuditLogListTransaction').then((module) => ({ default: module.AuditLogListTransaction }))),
  },
  {
    code: 'MB03',
    titleKey: 'titles.MB03',
    permission: null,
    helpKey: 'transaction.MB03',
    component: lazy(() => import('@/features/inventory/OperationDisplayTransaction').then((module) => ({ default: module.OperationDisplayTransaction }))),
  },
  {
    code: 'LT10',
    titleKey: 'titles.LT10',
    permission: 'inventory.transfer',
    helpKey: 'transaction.LT10',
    component: lazy(() => import('@/features/inventory/TransferStockTransaction').then((module) => ({ default: module.TransferStockTransaction }))),
  },
  {
    code: 'MB120',
    titleKey: 'titles.MB120',
    permission: 'inventory.adjust',
    helpKey: 'transaction.MB120',
    component: lazy(() => import('@/features/inventory/AdjustStockTransaction').then((module) => ({ default: module.AdjustStockTransaction }))),
  },
  {
    code: 'MB121',
    titleKey: 'titles.MB121',
    permission: null,
    helpKey: 'transaction.MB121',
    component: lazy(() => import('@/features/inventory/AdjustmentRequestListTransaction').then((module) => ({ default: module.AdjustmentRequestListTransaction }))),
  },
  {
    code: 'MB123',
    titleKey: 'titles.MB123',
    permission: null,
    helpKey: 'transaction.MB123',
    component: lazy(() => import('@/features/inventory/AdjustmentDisplayTransaction').then((module) => ({ default: module.AdjustmentDisplayTransaction }))),
  },
  {
    code: 'MB130',
    titleKey: 'titles.MB130',
    permission: 'inventory.block',
    helpKey: 'transaction.MB130',
    component: lazy(() => import('@/features/inventory/BlockStockTransaction').then((module) => ({ default: module.BlockStockTransaction }))),
  },
  {
    code: 'MBST',
    titleKey: 'titles.MBST',
    permission: 'inventory.reverse',
    helpKey: 'transaction.MBST',
    component: lazy(() => import('@/features/inventory/ReverseOperationTransaction').then((module) => ({ default: module.ReverseOperationTransaction }))),
  },
  {
    code: 'MB1C',
    titleKey: 'titles.MB1C',
    permission: 'inventory.initial_load',
    helpKey: 'transaction.MB1C',
    component: lazy(() => import('@/features/inventory/InitialLoadTransaction').then((module) => ({ default: module.InitialLoadTransaction }))),
  },
  // Datos del artículo en un depósito (DM-21), con responsables distintos: el stock mínimo,
  // el supervisor del depósito; los umbrales de ajuste, el control central (REG-024).
  {
    code: 'MB100',
    titleKey: 'titles.MB100',
    permission: 'catalog.min_stock.manage',
    helpKey: 'transaction.MB100',
    component: lazy(() =>
      import('@/features/productSettings/ProductSettingTransactions').then((module) => ({ default: module.MinStockManagementTransaction })),
    ),
  },
  {
    code: 'MB102',
    titleKey: 'titles.MB102',
    permission: 'catalog.min_stock.manage',
    helpKey: 'transaction.MB102',
    component: lazy(() =>
      import('@/features/productSettings/ProductSettingTransactions').then((module) => ({ default: module.ChangeMinStockTransaction })),
    ),
  },
  {
    code: 'MB103',
    titleKey: 'titles.MB103',
    permission: null,
    helpKey: 'transaction.MB103',
    component: lazy(() =>
      import('@/features/productSettings/ProductSettingTransactions').then((module) => ({ default: module.DisplayMinStockTransaction })),
    ),
  },
  {
    code: 'MB110',
    titleKey: 'titles.MB110',
    permission: 'inventory.thresholds.manage',
    helpKey: 'transaction.MB110',
    component: lazy(() =>
      import('@/features/productSettings/ProductSettingTransactions').then((module) => ({ default: module.AdjustmentThresholdsManagementTransaction })),
    ),
  },
  {
    code: 'MB112',
    titleKey: 'titles.MB112',
    permission: 'inventory.thresholds.manage',
    helpKey: 'transaction.MB112',
    component: lazy(() =>
      import('@/features/productSettings/ProductSettingTransactions').then((module) => ({ default: module.ChangeAdjustmentThresholdsTransaction })),
    ),
  },
  {
    code: 'MB113',
    titleKey: 'titles.MB113',
    permission: null,
    helpKey: 'transaction.MB113',
    component: lazy(() =>
      import('@/features/productSettings/ProductSettingTransactions').then((module) => ({ default: module.DisplayAdjustmentThresholdsTransaction })),
    ),
  },
  {
    code: 'MM01',
    titleKey: 'titles.MM01',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM01',
    component: lazy(() => import('@/features/catalog/ProductTransaction').then((module) => ({ default: module.CreateProductTransaction }))),
  },
  {
    code: 'MM02',
    titleKey: 'titles.MM02',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM02',
    component: lazy(() => import('@/features/catalog/ProductTransaction').then((module) => ({ default: module.ChangeProductTransaction }))),
  },
  {
    code: 'MM03',
    titleKey: 'titles.MM03',
    // Consultar: el catálogo es global, alcanza con la sesión.
    permission: null,
    helpKey: 'transaction.MM03',
    component: lazy(() => import('@/features/catalog/ProductTransaction').then((module) => ({ default: module.DisplayProductTransaction }))),
  },
  {
    code: 'MM60',
    titleKey: 'titles.MM60',
    permission: null,
    helpKey: 'transaction.MM60',
    component: lazy(() => import('@/features/catalog/ProductListTransaction').then((module) => ({ default: module.ProductListTransaction }))),
  },
  {
    code: 'MM100',
    titleKey: 'titles.MM100',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM100',
    component: lazy(() => import('@/features/catalog/CategoriesTransaction').then((module) => ({ default: module.CategoriesTransaction }))),
  },
  {
    code: 'MM101',
    titleKey: 'titles.MM101',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM101',
    component: lazy(() => import('@/features/catalog/CategoryActivityTransactions').then((module) => ({ default: module.CreateCategoryTransaction }))),
  },
  {
    code: 'MM102',
    titleKey: 'titles.MM102',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM102',
    component: lazy(() => import('@/features/catalog/CategoryActivityTransactions').then((module) => ({ default: module.ChangeCategoryTransaction }))),
  },
  {
    code: 'MM103',
    titleKey: 'titles.MM103',
    permission: null,
    helpKey: 'transaction.MM103',
    component: lazy(() => import('@/features/catalog/CategoryActivityTransactions').then((module) => ({ default: module.DisplayCategoryTransaction }))),
  },
  {
    code: 'MM110',
    titleKey: 'titles.MM110',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM110',
    component: lazy(() => import('@/features/catalog/UnitsTransaction').then((module) => ({ default: module.UnitsTransaction }))),
  },
  {
    code: 'MM111',
    titleKey: 'titles.MM111',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM111',
    component: lazy(() => import('@/features/catalog/UnitActivityTransactions').then((module) => ({ default: module.CreateUnitTransaction }))),
  },
  {
    code: 'MM112',
    titleKey: 'titles.MM112',
    permission: 'catalog.manage',
    helpKey: 'transaction.MM112',
    component: lazy(() => import('@/features/catalog/UnitActivityTransactions').then((module) => ({ default: module.ChangeUnitTransaction }))),
  },
  {
    code: 'MM113',
    titleKey: 'titles.MM113',
    permission: null,
    helpKey: 'transaction.MM113',
    component: lazy(() => import('@/features/catalog/UnitActivityTransactions').then((module) => ({ default: module.DisplayUnitTransaction }))),
  },
  {
    code: 'XK01',
    titleKey: 'titles.XK01',
    permission: 'suppliers.manage',
    helpKey: 'transaction.XK01',
    component: lazy(() => import('@/features/catalog/SupplierTransaction').then((module) => ({ default: module.CreateSupplierTransaction }))),
  },
  {
    code: 'XK02',
    titleKey: 'titles.XK02',
    permission: 'suppliers.manage',
    helpKey: 'transaction.XK02',
    component: lazy(() => import('@/features/catalog/SupplierTransaction').then((module) => ({ default: module.ChangeSupplierTransaction }))),
  },
  {
    code: 'XK03',
    titleKey: 'titles.XK03',
    permission: null,
    helpKey: 'transaction.XK03',
    component: lazy(() => import('@/features/catalog/SupplierTransaction').then((module) => ({ default: module.DisplaySupplierTransaction }))),
  },
  {
    code: 'XK100',
    titleKey: 'titles.XK100',
    permission: 'suppliers.manage',
    helpKey: 'transaction.XK100',
    component: lazy(() => import('@/features/catalog/SupplierProductsTransaction').then((module) => ({ default: module.SupplierProductsTransaction }))),
  },
  {
    code: 'XK101',
    titleKey: 'titles.XK101',
    permission: 'suppliers.manage',
    helpKey: 'transaction.XK101',
    component: lazy(() => import('@/features/catalog/SupplierProductActivityTransactions').then((module) => ({ default: module.CreateSupplierProductTransaction }))),
  },
  {
    code: 'XK102',
    titleKey: 'titles.XK102',
    permission: 'suppliers.manage',
    helpKey: 'transaction.XK102',
    component: lazy(() => import('@/features/catalog/SupplierProductActivityTransactions').then((module) => ({ default: module.ChangeSupplierProductTransaction }))),
  },
  {
    code: 'XK103',
    titleKey: 'titles.XK103',
    permission: null,
    helpKey: 'transaction.XK103',
    component: lazy(() => import('@/features/catalog/SupplierProductActivityTransactions').then((module) => ({ default: module.DisplaySupplierProductTransaction }))),
  },
  {
    code: 'SU01',
    titleKey: 'titles.SU01',
    permission: 'users.manage',
    helpKey: 'transaction.SU01',
    component: lazy(() => import('@/features/users/UserTransactions').then((module) => ({ default: module.ManageUsersTransaction }))),
  },
  {
    code: 'SU01-1',
    titleKey: 'titles.SU01-1',
    permission: 'users.manage',
    helpKey: 'transaction.SU01-1',
    component: lazy(() => import('@/features/users/UserTransactions').then((module) => ({ default: module.CreateUserTransaction }))),
  },
  {
    code: 'SU01-2',
    titleKey: 'titles.SU01-2',
    permission: 'users.manage',
    helpKey: 'transaction.SU01-2',
    component: lazy(() => import('@/features/users/UserTransactions').then((module) => ({ default: module.ChangeUserTransaction }))),
  },
  {
    code: 'SU01-50',
    titleKey: 'titles.SU01-50',
    permission: 'users.view',
    helpKey: 'transaction.SU01-50',
    component: lazy(() => import('@/features/users/UserTransactions').then((module) => ({ default: module.DisplayUserTransaction }))),
  },
  {
    code: 'SUIM',
    titleKey: 'titles.SUIM',
    permission: 'users.view',
    helpKey: 'transaction.SUIM',
    component: lazy(() => import('@/features/users/UserListTransaction').then((module) => ({ default: module.UserListTransaction }))),
  },
  {
    code: 'PFCG',
    titleKey: 'titles.PFCG',
    permission: 'users.view',
    helpKey: 'transaction.PFCG',
    component: lazy(() => import('@/features/users/RoleTransaction').then((module) => ({ default: module.DisplayRoleTransaction }))),
  },
  {
    code: 'SBWP',
    titleKey: 'titles.SBWP',
    permission: null,
    helpKey: 'transaction.SBWP',
    component: lazy(() => import('@/features/inbox/InboxTransaction').then((module) => ({ default: module.InboxTransaction }))),
  },
  {
    code: 'SU3',
    titleKey: 'titles.SU3',
    permission: null,
    helpKey: 'transaction.SU3',
    component: lazy(() =>
      import('@/features/userParameters/OwnDataTransaction').then((module) => ({ default: module.OwnDataTransaction })),
    ),
  },
];

// Carpetas del árbol por área funcional, como el menú de acceso de SAP.
export const menuTree: readonly MenuNode[] = [
  {
    kind: 'folder',
    id: 'logistics',
    labelKey: 'folders.logistics',
    children: [
      {
        kind: 'folder',
        id: 'warehouseStructure',
        labelKey: 'folders.warehouseStructure',
        children: [
          { kind: 'transaction', code: 'LS100' },
          { kind: 'transaction', code: 'LS101' },
          { kind: 'transaction', code: 'LS102' },
          { kind: 'transaction', code: 'LS103' },
          { kind: 'transaction', code: 'LS110' },
          { kind: 'transaction', code: 'LS111' },
          { kind: 'transaction', code: 'LS112' },
          { kind: 'transaction', code: 'LS113' },
          { kind: 'transaction', code: 'LS01N' },
          { kind: 'transaction', code: 'LS02N' },
          { kind: 'transaction', code: 'LS03N' },
          { kind: 'transaction', code: 'LS10' },
          { kind: 'transaction', code: 'LX03' },
          { kind: 'transaction', code: 'LS120' },
        ],
      },
      {
        kind: 'folder',
        id: 'inventory',
        labelKey: 'folders.inventory',
        children: [
          { kind: 'transaction', code: 'MMBE' },
          { kind: 'transaction', code: 'MB51' },
          { kind: 'transaction', code: 'MB03' },
          { kind: 'transaction', code: 'SCU3' },
          { kind: 'transaction', code: 'LT10' },
          { kind: 'transaction', code: 'MB120' },
          { kind: 'transaction', code: 'MB121' },
          { kind: 'transaction', code: 'MB123' },
          { kind: 'transaction', code: 'MB1C' },
          { kind: 'transaction', code: 'MBST' },
          { kind: 'transaction', code: 'MB130' },
          { kind: 'transaction', code: 'MB100' },
          { kind: 'transaction', code: 'MB102' },
          { kind: 'transaction', code: 'MB103' },
          { kind: 'transaction', code: 'MB110' },
          { kind: 'transaction', code: 'MB112' },
          { kind: 'transaction', code: 'MB113' },
        ],
      },
      {
        kind: 'folder',
        id: 'catalog',
        labelKey: 'folders.catalog',
        children: [
          { kind: 'transaction', code: 'MM01' },
          { kind: 'transaction', code: 'MM02' },
          { kind: 'transaction', code: 'MM03' },
          { kind: 'transaction', code: 'MM60' },
          { kind: 'transaction', code: 'MM100' },
          { kind: 'transaction', code: 'MM101' },
          { kind: 'transaction', code: 'MM102' },
          { kind: 'transaction', code: 'MM103' },
          { kind: 'transaction', code: 'MM110' },
          { kind: 'transaction', code: 'MM111' },
          { kind: 'transaction', code: 'MM112' },
          { kind: 'transaction', code: 'MM113' },
        ],
      },
    ],
  },
  {
    kind: 'folder',
    id: 'purchasing',
    labelKey: 'folders.purchasing',
    children: [
      {
        kind: 'folder',
        id: 'suppliers',
        labelKey: 'folders.suppliers',
        children: [
          { kind: 'transaction', code: 'XK01' },
          { kind: 'transaction', code: 'XK02' },
          { kind: 'transaction', code: 'XK03' },
          { kind: 'transaction', code: 'XK100' },
          { kind: 'transaction', code: 'XK101' },
          { kind: 'transaction', code: 'XK102' },
          { kind: 'transaction', code: 'XK103' },
        ],
      },
    ],
  },
  {
    kind: 'folder',
    id: 'system',
    labelKey: 'folders.system',
    children: [
      { kind: 'transaction', code: 'SBWP' },
      {
        kind: 'folder',
        id: 'userData',
        labelKey: 'folders.userData',
        children: [{ kind: 'transaction', code: 'SU3' }],
      },
      {
        kind: 'folder',
        id: 'users',
        labelKey: 'folders.users',
        children: [
          { kind: 'transaction', code: 'SU01' },
          { kind: 'transaction', code: 'SU01-1' },
          { kind: 'transaction', code: 'SU01-2' },
          { kind: 'transaction', code: 'SU01-50' },
          { kind: 'transaction', code: 'SUIM' },
        ],
      },
      {
        kind: 'folder',
        id: 'roles',
        labelKey: 'folders.roles',
        children: [{ kind: 'transaction', code: 'PFCG' }],
      },
    ],
  },
];

const byCode = new Map(transactions.map((transaction) => [transaction.code, transaction]));

export function findTransaction(code: string): TransactionDefinition | undefined {
  return byCode.get(code.toUpperCase());
}
