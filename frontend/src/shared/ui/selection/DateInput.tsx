import { useRef, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '../icons';

interface DateInputProps {
  id: string;
  // Fecha ISO (AAAA-MM-DD) o vacío: el valor de <input type="date">, que el navegador muestra en
  // el formato regional y que viaja así a la API.
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  disabled?: boolean;
  'aria-labelledby'?: string | undefined;
  'aria-describedby'?: string | undefined;
}

// Campo de fecha de la pantalla de selección (D6 de E3): el control nativo, que valida la fecha
// y la escribe en el formato regional, con F4 y el botón de calendario abriendo el selector del
// navegador, como la ayuda de búsqueda de los otros campos. El botón queda fuera del orden de
// Tab igual que el de F4. Sin showPicker, el selector se abre con el gesto propio del navegador.
export function DateInput({
  id,
  value,
  onChange,
  required = false,
  disabled = false,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: DateInputProps) {
  const { t } = useTranslation('selection');
  const inputRef = useRef<HTMLInputElement>(null);
  const calendarLabel = t('calendar');

  const openPicker = () => {
    const input = inputRef.current;

    if (input === null || disabled) {
      return;
    }

    input.focus();

    try {
      input.showPicker();
    } catch {
      // Sin soporte o sin activación del usuario: queda el campo con foco para escribir la fecha.
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'F4' && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      event.preventDefault();
      openPicker();
    }
  };

  return (
    <div className="field-group shrink-0">
      <input
        ref={inputRef}
        id={id}
        type="date"
        className="w-40"
        min="1900-01-01"
        max="2999-12-31"
        required={required}
        disabled={disabled}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-keyshortcuts="F4"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        aria-label={calendarLabel}
        aria-controls={id}
        aria-keyshortcuts="F4"
        tabIndex={-1}
        title={calendarLabel}
        disabled={disabled}
        onClick={openPicker}
      >
        <Icon name="calendar" />
      </button>
    </div>
  );
}
