"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"

export default function DemoSettingsPage() {
  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Business configuration</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm font-medium">Business Information</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Business Name</Label>
            <Input value="Quantum Electronics" readOnly />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Currency</Label>
              <Input value="KES" readOnly />
            </div>
            <div className="space-y-2">
              <Label>Tax Rate</Label>
              <Input value="16%" readOnly />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Address</Label>
            <Input value="Moi Avenue, Nairobi CBD" readOnly />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm font-medium">Receipt Settings</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Receipt Header</Label>
            <Input value="Quantum Electronics" readOnly />
          </div>
          <div className="space-y-2">
            <Label>Receipt Footer</Label>
            <Input value="Thank you for shopping with us!" readOnly />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm font-medium">Demo Info</CardTitle></CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            This is a demo environment. All data is stored locally in your browser.
            No real transactions are processed and no production APIs are called.
          </p>
          <Separator className="my-4" />
          <p className="text-xs text-muted-foreground">
            Quantum POS v2.0 &middot; Quantum Code Technologies
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
