import { LoaderCircle, ShoppingCartPlus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/Button";

export function GroceryAddControls({ children, button, saving, className = "" }: {
  children: ReactNode;
  button: Pick<ComponentProps<typeof Button>, "type" | "disabled" | "onClick">;
  saving: boolean;
  className?: string;
}) {
  return <div className={`flex min-w-0 flex-wrap items-start gap-2 ${className}`}>
    <div className="min-w-0 flex-[1_1_15rem]">{children}</div>
    <Button {...button} aria-busy={saving} className="min-w-0 max-w-full flex-auto !px-4">
      {saving ? <LoaderCircle className="h-5 w-5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
        : <ShoppingCartPlus className="h-5 w-5 shrink-0" aria-hidden />}
      Add to list
    </Button>
  </div>;
}
