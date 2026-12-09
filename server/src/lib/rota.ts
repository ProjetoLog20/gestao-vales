import type { Request, Response, NextFunction, RequestHandler } from 'express'
import type { Caller } from '../types.js'

// Express 4 não captura rejeição de Promise dentro de um handler async —
// sem isso, um `throw`/reject numa rota async trava a request sem resposta
// nenhuma (não cai no handler de erro central em index.ts). Toda rota async
// deste backend passa por aqui.
export function rota(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next)
  }
}

// `throw new HttpError(403, 'Sem permissão')` de dentro de uma rota —
// o handler de erro central (index.ts) usa o `.status`.
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

// `req.caller` é preenchido pelo middleware requireAuth (ver middleware/auth.ts)
// — toda rota que chega até aqui já sabe que tipo de augment usar.
declare module 'express-serve-static-core' {
  interface Request {
    caller?: Caller
  }
}
