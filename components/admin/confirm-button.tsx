'use client'

import { ui } from '@/components/admin/ui'

// A submit button that asks "are you sure?" before the form is sent.
export function ConfirmButton({ label, message }: { label: string; message: string }) {
  return (
    <button
      className={ui.danger}
      onClick={(e) => {
        if (!confirm(message)) e.preventDefault()
      }}
    >
      {label}
    </button>
  )
}
