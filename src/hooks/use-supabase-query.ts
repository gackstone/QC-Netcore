"use client"

import { useState, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import type { DatabaseTable } from "@/types"

interface UseSupabaseQueryOptions {
  table: DatabaseTable
  columns?: string
  filters?: Record<string, unknown>
  orderBy?: { column: string; ascending?: boolean }
  limit?: number
  offset?: number
}

export function useSupabaseQuery<T>(options: UseSupabaseQueryOptions) {
  const [data, setData] = useState<T[]>([])
  const [count, setCount] = useState<number>(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    const supabase = createClient()
    setIsLoading(true)
    setError(null)

    try {
      let query = supabase
        .from(options.table)
        .select(options.columns || "*", { count: "exact" })

      if (options.filters) {
        for (const [key, value] of Object.entries(options.filters)) {
          if (value !== undefined && value !== null && value !== "") {
            query = query.eq(key, value)
          }
        }
      }

      if (options.orderBy) {
        query = query.order(options.orderBy.column, {
          ascending: options.orderBy.ascending ?? false,
        })
      }

      if (options.limit) {
        query = query.range(
          options.offset || 0,
          (options.offset || 0) + options.limit - 1
        )
      }

      const { data, error, count } = await query

      if (error) throw error
      setData((data as T[]) || [])
      setCount(count || 0)
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred")
    } finally {
      setIsLoading(false)
    }
  }, [options.table, options.columns, JSON.stringify(options.filters), JSON.stringify(options.orderBy), options.limit, options.offset])

  return { data, count, isLoading, error, refetch: fetchData }
}
