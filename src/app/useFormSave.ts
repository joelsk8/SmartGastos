import { useCallback, useState } from 'react';
import { errorMessage, ValidationError, type FieldErrors } from '../domain/errors';
import { useApp } from './AppContext';

/** Guardado común de los formularios: evita dobles envíos, refresca, avisa y muestra los errores por campo. */
export function useFormSave(onDone: () => void) {
  const { refresh, notify } = useApp();
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);

  const save = async (action: () => Promise<unknown>, success: string) => {
    if (saving) return;
    setSaving(true);
    try {
      await action();
      await refresh();
      notify(success);
      onDone();
    } catch (error) {
      if (error instanceof ValidationError) setErrors(error.errors);
      else notify(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  const clearError = useCallback((field: string) => setErrors(({ [field]: _removed, ...rest }) => rest), []);
  return { errors, clearError, saving, save };
}
