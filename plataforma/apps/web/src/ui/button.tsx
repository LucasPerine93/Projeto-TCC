import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

// Variantes do DESIGN.md: um principal preenchido por tela, secundário com borda de controle.
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-sm text-sm font-medium whitespace-nowrap transition-colors duration-150 ease-[var(--ease-interface)] disabled:pointer-events-none disabled:opacity-45 aria-busy:cursor-progress [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-texto text-grafite hover:bg-white active:bg-texto-secundario",
        outline: "border border-borda-controle bg-grafite text-texto hover:border-texto hover:bg-elevada",
        ghost: "text-texto-secundario hover:bg-elevada hover:text-texto",
        link: "px-0 text-texto underline decoration-borda-controle underline-offset-4 hover:decoration-texto",
        destructive: "border border-risco-texto bg-grafite text-risco-texto hover:bg-risco hover:text-grafite",
      },
      size: {
        default: "h-9 px-3.5",
        sm: "h-8 px-3 text-[0.8125rem]",
        icon: "size-9",
        "icon-sm": "size-8",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button"
  return <Comp data-slot="button" data-variant={variant} className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { Button, buttonVariants }
