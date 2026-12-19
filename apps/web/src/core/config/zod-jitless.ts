import { config } from 'zod'

// Sem JIT: o Zod não tenta eval para validar, o que a CSP de produção (ADR-081) não permite.
// Fica num módulo próprio importado primeiro, porque os schemas do contrato rodam ao carregar.
config({ jitless: true })
