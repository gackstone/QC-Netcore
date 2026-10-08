import { create } from "zustand"

interface OfflineQueueItem {
  id: string
  table: string
  operation: "insert" | "update" | "delete"
  data: Record<string, unknown>
  timestamp: number
}

interface OfflineStore {
  isOnline: boolean
  queue: OfflineQueueItem[]
  setOnline: (online: boolean) => void
  addToQueue: (item: Omit<OfflineQueueItem, "id" | "timestamp">) => void
  processQueue: () => Promise<void>
  clearQueue: () => void
}

export const useOfflineStore = create<OfflineStore>((set, get) => ({
  isOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
  queue: [],

  setOnline: (online) => set({ isOnline: online }),

  addToQueue: (item) => {
    const queueItem: OfflineQueueItem = {
      ...item,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    }
    set({ queue: [...get().queue, queueItem] })
  },

  processQueue: async () => {
    const { queue } = get()
    if (queue.length === 0) return

    // Process queue items in order
    for (const item of queue) {
      try {
        // Dynamic import to avoid circular deps
        const { createClient } = await import("@/lib/supabase/client")
        const supabase = createClient()

        switch (item.operation) {
          case "insert":
            await supabase.from(item.table).insert(item.data)
            break
          case "update":
            await supabase.from(item.table).update(item.data).eq("id", item.data.id)
            break
          case "delete":
            await supabase.from(item.table).delete().eq("id", item.data.id)
            break
        }
      } catch (error) {
        console.error(`Failed to process queue item:`, error)
        break
      }
    }

    set({ queue: [] })
  },

  clearQueue: () => set({ queue: [] }),
}))

// Listen for online/offline events
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    useOfflineStore.getState().setOnline(true)
    useOfflineStore.getState().processQueue()
  })
  window.addEventListener("offline", () => {
    useOfflineStore.getState().setOnline(false)
  })
}
