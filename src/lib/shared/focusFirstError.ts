// Al enviar cualquier formulario, lleva a la persona al primer campo que falta o está mal.
export function focusFirstErrorOnSubmit() {
  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target as HTMLFormElement;
      // Se espera a que React pinte los errores de la validación.
      setTimeout(() => {
        const invalid = form.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
        if (!invalid) return;
        const focusable = 'input, textarea, button';
        const field = invalid.matches(focusable)
          ? invalid
          : invalid.parentElement?.querySelector<HTMLElement>(focusable);
        field?.focus({ preventScroll: true });
        invalid.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    },
    true,
  );
}
