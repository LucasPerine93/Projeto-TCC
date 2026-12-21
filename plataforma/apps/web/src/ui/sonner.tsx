import { CircleCheck, OctagonAlert } from "lucide-react"
import { Toaster as Sonner } from "sonner"

/** Avisos curtos de confirmação. Portal só escuro: sem troca de tema. */
export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      icons={{ success: <CircleCheck className="size-4 text-conforme" strokeWidth={1.5} />, error: <OctagonAlert className="size-4 text-risco-texto" strokeWidth={1.5} /> }}
      toastOptions={{
        style: { background: "var(--color-elevada)", color: "var(--color-texto)", border: "1px solid var(--color-borda-controle)", borderRadius: "4px", fontFamily: "var(--font-sans)" },
      }}
    />
  )
}
