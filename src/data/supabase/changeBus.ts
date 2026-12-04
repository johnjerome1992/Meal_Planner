export type ChangeTable =
  | 'meals'
  | 'pantry_items'
  | 'plan_entries'
  | 'household_settings'

type Listener = () => void

const listeners = new Map<ChangeTable, Set<Listener>>()

export const changeBus = {
  on(table: ChangeTable, listener: Listener): () => void {
    const tableListeners = listeners.get(table) ?? new Set<Listener>()
    tableListeners.add(listener)
    listeners.set(table, tableListeners)

    return () => {
      tableListeners.delete(listener)
      if (tableListeners.size === 0) {
        listeners.delete(table)
      }
    }
  },

  emit(table: ChangeTable): void {
    listeners.get(table)?.forEach((listener) => listener())
  },
}
