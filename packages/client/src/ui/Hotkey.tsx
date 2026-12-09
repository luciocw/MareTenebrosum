/**
 * Letra do atalho dentro de um botão. Só aparece com teclado e mouse (CSS: hover + ponteiro fino);
 * no celular fica escondida e o botão continua igual.
 */
export const Hotkey = ({ letter }: { readonly letter: string | undefined }) =>
  letter === undefined ? null : (
    <kbd className="hotkey" aria-hidden="true">
      {letter}
    </kbd>
  );
