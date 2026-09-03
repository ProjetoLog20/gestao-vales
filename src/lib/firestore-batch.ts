import { writeBatch, type Firestore, type WriteBatch, type DocumentReference } from 'firebase/firestore'

// Firestore limita um writeBatch a 500 operações. Uma importação de
// planilha grande (importVales) pode facilmente passar disso — esta classe
// "estoura" em lotes automaticamente (commita o lote atual e abre um novo)
// sempre que chega perto do limite, então quem grava só chama
// set/update/delete normalmente e no fim commit(), sem precisar contar.
const LIMITE_POR_LOTE = 450 // folga proposital abaixo do limite real (500)

export class LoteEscrita {
  private lote: WriteBatch
  private contador = 0

  constructor(private db: Firestore) {
    this.lote = writeBatch(db)
  }

  private async flushSeNecessario() {
    if (this.contador >= LIMITE_POR_LOTE) {
      await this.lote.commit()
      this.lote = writeBatch(this.db)
      this.contador = 0
    }
  }

  async set(ref: DocumentReference, data: Record<string, unknown>, opts?: { merge?: boolean }) {
    await this.flushSeNecessario()
    if (opts?.merge) this.lote.set(ref, data, { merge: true })
    else this.lote.set(ref, data)
    this.contador++
  }

  async update(ref: DocumentReference, data: Record<string, unknown>) {
    await this.flushSeNecessario()
    this.lote.update(ref, data)
    this.contador++
  }

  async delete(ref: DocumentReference) {
    await this.flushSeNecessario()
    this.lote.delete(ref)
    this.contador++
  }

  async commit() {
    if (this.contador > 0) await this.lote.commit()
  }
}
