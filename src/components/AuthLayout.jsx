import React from "react";
import Logo from "@/components/gr/Logo";

export default function AuthLayout({ title, subtitle, footer, children }) {
  return (
    <div className="gr-glass min-h-screen flex items-center justify-center px-4 py-10 text-white">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <Logo size={72} />
          </div>
          <h1 className="text-3xl font-light tracking-tight text-white">{title}</h1>
          {subtitle && <p className="text-white/50 mt-2">{subtitle}</p>}
        </div>
        <div className="gr-glass-card rounded-3xl p-8 [&_label]:text-white/80 [&_input]:bg-[#0A0F09] [&_input]:border-[#3A3A3C]/70 [&_input]:text-white">
          {children}
        </div>
        {footer && (
          <p className="text-center text-sm text-white/50 mt-6">{footer}</p>
        )}
      </div>
    </div>
  );
}
