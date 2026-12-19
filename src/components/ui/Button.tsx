import * as React from "react";
import { cn } from "../../lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger" | "success" | "gold";
  size?: "sm" | "md" | "lg" | "icon";
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", ...props }, ref) => {
    const variants = {
      primary:
        "bg-[#212E61] text-white hover:bg-[#18234C] shadow-sm active:scale-[0.98]",
      secondary:
        "bg-[#263044] text-white hover:bg-[#1E2637] shadow-sm active:scale-[0.98]",
      gold:
        "bg-[#CEA663] text-[#212E61] hover:bg-[#C1964F] font-semibold shadow-sm active:scale-[0.98]",
      outline:
        "border border-[#E6EAF0] bg-white hover:bg-[#F7F8FA] text-[#212E61] hover:border-[#212E61]/35 active:scale-[0.98]",
      ghost:
        "bg-transparent hover:bg-[#EEF6F6] text-[#667085] hover:text-[#212E61]",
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
          "inline-flex items-center justify-center rounded-xl transition-all duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#212E61] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer",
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
