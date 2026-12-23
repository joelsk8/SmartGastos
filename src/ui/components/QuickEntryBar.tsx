import { useState, type FormEvent } from 'react';
import { useApp } from '../../app/AppContext';
import { Icon } from './Icon';

/** Campo de registro rápido en Inicio: abre el formulario precargado con el texto interpretado. */
export function QuickEntryBar() {
  const { openExpenseForm } = useApp();
  const [text, setText] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    openExpenseForm(null, text.trim());
    setText('');
  };

  return (
    <form className="quick-bar" onSubmit={submit}>
      <Icon name="bolt" className="quick-bar-icon" />
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Ej: 18000 almuerzo nequi"
        aria-label="Registro rápido"
        enterKeyHint="go"
        autoComplete="off"
      />
      <button type="submit" className="button button-primary button-small">
        Registrar
      </button>
    </form>
  );
}
