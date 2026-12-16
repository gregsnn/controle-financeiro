/**
 * `VITE_BACKEND=api`: dados no servidor, com login. Sem a variável, os dados ficam só
 * no navegador (IndexedDB), como no site atual, até a publicação do servidor.
 */
export const API_MODE = import.meta.env.VITE_BACKEND === 'api';
