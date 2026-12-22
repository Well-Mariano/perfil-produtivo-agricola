/**
 * Modo Somente-Leitura (Publicação DATANE):
 * Quando compilado com VITE_READONLY=true (via `npm run build:publico`),
 * todos os botões de edição, gerenciador de culturas e rotas /editor/*
 * são completamente removidos da versão publicada.
 */
export const IS_READONLY_MODE: boolean = import.meta.env.VITE_READONLY === 'true';
