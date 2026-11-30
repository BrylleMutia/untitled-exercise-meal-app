import { LoaderCircle, ShoppingCartPlus } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/Button";

export function GroceryAddControls({ children, button, saving, className = "" }: {
  children: ReactNode;
  button: Pick<ComponentProps<typeof Button>, "type" | "disabled" | "onClick">;
  saving: boolean;
  className?: string;
}) {
  return <div className={`@container/grocery-add min-w-0 ${className}`}>
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-2 @[24rem]/grocery-add:grid-cols-[minmax(0,1fr)_auto]">
      {children}
      <Button {...button} aria-busy={saving} className="w-full min-w-0 !px-4 @[24rem]/grocery-add:w-auto">
        {saving ? <LoaderCircle className="h-5 w-5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden />
          : <ShoppingCartPlus className="h-5 w-5 shrink-0" aria-hidden />}
        Add to list
      </Button>
    </div>
  </div>;
}
