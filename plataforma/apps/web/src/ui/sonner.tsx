import { CircleCheck, OctagonAlert } from "lucide-react"
import { Toaster as Sonner } from "sonner"

/** Avisos curtos de confirmação. As cores vêm dos tokens e seguem o tema da página. */
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      icons={{ success: <CircleCheck className="size-4 text-conforme" strokeWidth={1.5} />, error: <OctagonAlert className="size-4 text-risco-texto" strokeWidth={1.5} /> }}
      toastOptions={{
        style: { background: "var(--color-elevada)", color: "var(--color-texto)", border: "1px solid var(--color-borda-controle)", borderRadius: "2px", fontFamily: "var(--font-sans)" },
      }}
    />
  )
}
