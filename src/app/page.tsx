"use client"

import DashboardPage from "./(dashboard)/page"
import { DashboardLayout } from "@/components/layout/dashboard-layout"

export default function HomePage() {
  return (
    <DashboardLayout title="Dashboard">
      <DashboardPage />
    </DashboardLayout>
  )
}
