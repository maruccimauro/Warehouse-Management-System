import { HelpLink } from '@/shared/help/HelpLink';
import { isHelpKey } from '@/shared/help/helpLinks';

// Código de movimiento con enlace a su explicación en la referencia de movimientos de la wiki
// (clave movement.NNN), cuando el código está documentado; si no, el número solo.
export function MovementCode({ code }: { code: number }) {
  const key = `movement.${String(code)}`;

  return isHelpKey(key) ? <HelpLink helpKey={key}>{code}</HelpLink> : <>{code}</>;
}
