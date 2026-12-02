import * as React from "react";
import { cn } from "../../lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg" | "icon";
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants = {
      primary:
        "bg-[#0F4C5C] text-white hover:bg-[#0B3945] shadow-sm active:scale-[0.98]",
      secondary:
        "bg-[#1E293B] text-white hover:bg-slate-800 shadow-sm active:scale-[0.98]",
      outline:
        "border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-[#1E293B] active:scale-[0.98]",
      ghost:
        "bg-transparent hover:bg-slate-100 text-[#475569] hover:text-[#1E293B]",
      danger:
        "bg-[#991B1B] text-white hover:bg-[#7F1D1D] shadow-sm active:scale-[0.98]",
      success:
        "bg-[#065F46] text-white hover:bg-[#064E3B] shadow-sm active:scale-[0.98]",
    };

    const sizes = {
      sm: "min-h-[40px] px-4 text-xs font-semibold",
      md: "min-h-[44px] px-5 text-sm font-semibold",
      lg: "min-h-[48px] px-7 text-sm font-semibold",
      icon: "min-h-[44px] min-w-[44px] p-2",
    };

    return (
      <button
        ref={ref}
        className={cn(
          "inline-flex items-center justify-center rounded-xl transition-all whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C5C] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
          variants[variant],
          sizes[size],
          className
        )}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button };
