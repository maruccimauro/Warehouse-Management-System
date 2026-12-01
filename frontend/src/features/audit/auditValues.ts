import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { isAuditAction, isAuditEntity } from './auditApi';

// Texto de una acción o una entidad: lo traduce la interfaz; una que todavía no conoce se
// muestra con su código. Estables entre renders: los usan columnas memorizadas.
export function useAuditActionLabel() {
  const { t } = useTranslation('audit');

  return useCallback((action: string) => (isAuditAction(action) ? t(`actions.${action}`) : action), [t]);
}

export function useAuditEntityLabel() {
  const { t } = useTranslation('audit');

  return useCallback((entity: string) => (isAuditEntity(entity) ? t(`entities.${entity}`) : entity), [t]);
}
