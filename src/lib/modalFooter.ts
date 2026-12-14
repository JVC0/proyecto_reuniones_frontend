import { createContext } from 'react';

/** El pie del diálogo abierto, fuera de la zona que se desplaza. */
export const ModalFooterContext = createContext<HTMLElement | null>(null);
